import * as THREE from 'three';
import type { LevelThemeSpec } from '../types';
import { hash, worldSet, type SceneryKind } from '../lib/sceneryKit';
import { drawPowerUpIcon } from '../lib/stickmanRenderer';
import { Crowd, Mass, Sky, Stuff, landMaterial, scenery, scrap, tint } from './land';
import { Townsman, Wolf, dressFor } from './beasts';
import { Beast, Buggy, Rider, type Machine } from './riders';
import { SolidStage } from './stage';
import type { RigLook } from './riders';

/** A road seen from the driver's side of things. The camera never moves: the road is laid out around it. */

const SEG = 40;
const NEAR = 30;
const REACH = 3500;
const HEAP = 60000;

export interface RoadFrame {
  /** Where the canvas is, for landing on the same pixels. */
  ctx: CanvasRenderingContext2D;
  t: number;
  s: number;
  back: number;
  zoom: number;
  horizon: number;
  eye: number;
  pitch: number;
  camX: number;
  sky: boolean;
  half: number;
  laneW: number;
  lanes: number;
  length: number;
  lapX: (s: number) => number;
  curve: (s: number) => number;
  bendC: number;
  bendM: number;
  /** Camera heading added by steering. */
  yaw?: number;
  /** Sideways drift of the road at s, against the camera. */
  drift: (s: number) => number;
  turn: (s: number) => number;
  hill: (s: number) => number;
  road: (s: number) => number;
  bendAhead: (s: number) => number;
  /** Cracked ice has given way. */
  broken: boolean;
  hole: (s: number) => boolean;
  ice: (s: number) => boolean;
  crack: (s: number) => boolean;
  ramp: (s: number) => boolean;
  hot: { lanes: number[]; to: number; heat: number } | null;
}

/** Quads written afresh every frame. */
class Strip {
  readonly mesh: THREE.Mesh;
  private readonly pos = new Float32Array(HEAP * 3);
  private readonly nor = new Float32Array(HEAP * 3);
  private readonly tone = new Float32Array(HEAP * 3);
  private readonly kind = new Float32Array(HEAP);
  private readonly spot = new Float32Array(HEAP * 2);
  private n = 0;
  constructor(mat: THREE.Material) {
    const g = new THREE.BufferGeometry();
    for (const [name, a, size] of [['position', this.pos, 3], ['normal', this.nor, 3], ['tone', this.tone, 3], ['kind', this.kind, 1], ['spot', this.spot, 2]] as const) g.setAttribute(name, new THREE.BufferAttribute(a, size).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
  }
  clear(): void {
    this.n = 0;
  }
  point(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: THREE.Color, kind: number, u: number, v: number): void {
    const i = this.n;
    if (i >= HEAP) return;
    const j = i * 3;
    const { pos, nor, tone, spot } = this;
    pos[j] = x;
    pos[j + 1] = y;
    pos[j + 2] = z;
    nor[j] = nx;
    nor[j + 1] = ny;
    nor[j + 2] = nz;
    tone[j] = c.r;
    tone[j + 1] = c.g;
    tone[j + 2] = c.b;
    this.kind[i] = kind;
    spot[i * 2] = u;
    spot[i * 2 + 1] = v;
    this.n = i + 1;
  }
  done(): void {
    const g = this.mesh.geometry;
    g.setDrawRange(0, this.n);
    for (const a of Object.values(g.attributes)) {
      const b = a as THREE.BufferAttribute;
      b.clearUpdateRanges();
      b.addUpdateRange(0, this.n * b.itemSize);
      b.needsUpdate = true;
    }
  }
}

/** What never changes about one line across the course. */
interface Row { s: number; v: number; c: number; hill: number; road: number; /** Road height where this stretch stops. */ end: number; hole: boolean; ice: boolean; crack: boolean; ramp: boolean; /** Height and slope of the land at each step out, left then right. */ y: Float32Array; n: Float32Array }

interface Kept { root: THREE.Object3D }
/** Steps out from the road; the first two are measured from its edge. */
const OFFS = [13, 44, 330, 470, 640, 860, 1150, 1600, 2300, 3300, 5200];

export class RoadWorld {
  private readonly stage: SolidStage;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera();
  private readonly mat: THREE.ShaderMaterial;
  private readonly flat: THREE.ShaderMaterial;
  private readonly sky: Sky;
  private readonly strip: Strip;
  private readonly crowds = new Map<string, Crowd>();
  private readonly shade: Crowd;
  private readonly kept = new Map<string, Kept[]>();
  private readonly used = new Map<string, number>();
  private readonly tones: Record<'land' | 'land2' | 'shoulder' | 'kerbA' | 'kerbB' | 'road' | 'road2' | 'ice' | 'ice2' | 'rampA' | 'rampB' | 'arrow' | 'line' | 'skirt' | 'wall' | 'deep' | 'roof' | 'lava' | 'hot' | 'hotEdge' | 'crack' | 'white' | 'black', THREE.Color>;
  private readonly cave: boolean;
  private f!: RoadFrame;

  constructor(front: HTMLCanvasElement, readonly theme: LevelThemeSpec) {
    this.stage = new SolidStage(front.width, front.height, front);
    this.mat = landMaterial(theme, 1500, REACH);
    this.flat = landMaterial(theme, 1500, REACH, true);
    this.sky = new Sky(theme);
    this.strip = new Strip(this.flat);
    this.shade = new Crowd(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#050b18', transparent: true, opacity: 0.34, depthWrite: false }), 200);
    this.shade.mesh.renderOrder = 2;
    this.scene.add(this.sky.mesh, this.strip.mesh, this.shade.mesh);
    const warm = new THREE.Color(theme.sunHex).lerp(new THREE.Color('#ffffff'), 0.55);
    this.scene.add(new THREE.HemisphereLight(new THREE.Color(theme.skyBotHex).lerp(new THREE.Color('#ffffff'), 0.62), 0x46547c, 1.2));
    const key = new THREE.DirectionalLight(warm, 1.9);
    key.position.set(60, 150, 170);
    this.scene.add(key);
    this.cave = theme.id === 'ice_cave_tunnel';
    const c = (h: string) => new THREE.Color(h);
    const g = theme.groundHex;
    const r = tint(theme.roadHex, theme.fogHex, 0.4);
    this.tones = {
      land: c(g), land2: c(tint(g, theme.fogHex, 0.1)), shoulder: c(tint(g, '#ffffff', 0.4)), kerbA: c(theme.accentHex), kerbB: c('#f3f7fc'),
      road: c(r), road2: c(tint(r, theme.fogHex, 0.1)), ice: c('#a4dcf8'), ice2: c('#8fd0f2'), rampA: c('#2f5796'), rampB: c('#26497f'), arrow: c('#fde047'),
      line: c(theme.id === 'neon_arcade' ? theme.accentHex : '#f1f5fa'), skirt: c('#33486b'), wall: c('#7ec0ea'), deep: c('#04101f'), roof: c('#2f6c9e'), lava: c('#ff7a24'),
      hot: c('#e11d48'), hotEdge: c('#ffd6de'), crack: c('#0a1c33'), white: c('#ffffff'), black: c('#101a2c'),
    };
  }

  get ok(): boolean {
    return this.stage.ok;
  }
  tooSlow(ms: number): boolean {
    return this.stage.tooSlow(ms);
  }
  dispose(): void {
    scrap(this.scene);
    this.stage.dispose();
  }

  /** A point on the course; x is measured from the middle of the road, h is height. */
  private at(s: number, x: number, h: number): [number, number, number] {
    const { f } = this;
    return [f.drift(s) + x - f.camX, h - f.eye - f.pitch * (s - f.s), -(s - f.s + f.back)];
  }
  laneX(lane: number): number {
    return (lane - (this.f.lanes - 1) / 2) * this.f.laneW;
  }
  /** False for anything behind the lens. */
  private ahead(s: number, by = 70): boolean {
    const d = s - this.f.s + this.f.back;
    return d > by && d < REACH + 200;
  }

  begin(f: RoadFrame): boolean {
    if (!this.stage.ok) return false;
    this.f = f;
    this.stage.match();
    const M = f.ctx.getTransform();
    const { width, height } = this.stage;
    const { zoom: z, horizon: hz } = f;
    const far = REACH + 900;
    const kx = 2 / width;
    const ky = 2 / height;
    // Lands every point exactly where the painted view would put it, lean and all
    this.camera.projectionMatrix.set(
      kx * M.a * z, -kx * M.c * z, -(kx * (M.a * 600 + M.c * hz + M.e) - 1), 0,
      -ky * M.b * z, ky * M.d * z, ky * (M.b * 600 + M.d * hz + M.f) - 1, 0,
      0, 0, -(far + NEAR) / (far - NEAR), (-2 * far * NEAR) / (far - NEAR),
      0, 0, -1, 0,
    );
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    this.mat.uniforms.time.value = this.flat.uniforms.time.value = f.t;
    const level = hz + f.pitch * z;
    this.sky.set(f.t, 1 - (M.b * 600 + M.d * level + M.f) / height, (f.turn(f.s) + (f.yaw ?? 0) * 0.35) * 2.4 + f.s * 0.000012, Math.atan2(M.b, M.a));
    for (const c of this.crowds.values()) c.clear();
    this.shade.clear();
    for (const list of this.kept.values()) for (const k of list) k.root.visible = false;
    this.used.clear();
    this.lay();
    this.dress();
    return true;
  }

  finish(): void {
    for (const c of this.crowds.values()) c.done();
    this.shade.done();
    this.stage.render(this.scene, this.camera);
  }

  /** Height of the land beside the road. */
  private side(s: number, x: number): number {
    const { f } = this;
    const w = Math.abs(x) - 470;
    const base = f.hill(s);
    if (w <= 0) return base;
    const k = (Math.PI * 2 * Math.max(1, Math.round(f.length / 900))) / f.length;
    const u = Math.min(1, w / 2400);
    const a = f.lapX(s) * k + (x > 0 ? 2 : 0);
    return base + u * 330 + (Math.sin(a + x * 0.0021) * 46 + Math.sin(a * 2 + x * 0.005) * 24 + Math.sin(a * 5 - x * 0.009) * 9) * Math.min(1, w / 700);
  }

  private readonly rows = new Map<number, Row>();
  private row(i: number): Row {
    const { f } = this;
    // Cracks open for good after the first lap, so those lines are looked at again
    const had = this.rows.get(i);
    if (had) return had;
    const s = i * SEG;
    const mid = s + SEG / 2;
    const n = OFFS.length;
    const y = new Float32Array(n * 2);
    const slope = new Float32Array(n * 6);
    for (let q = 0; q < 2; q++) for (let c = 0; c < n; c++) {
      const x = (q ? 1 : -1) * this.off(c);
      const dx = this.side(s, x + 40) - this.side(s, x - 40);
      const ds = this.side(s + 40, x) - this.side(s - 40, x);
      const l = Math.hypot(dx, 80, ds);
      y[q * n + c] = this.side(s, x);
      slope.set([-dx / l, 80 / l, ds / l], (q * n + c) * 3);
    }
    const r: Row = { s, v: f.lapX(s), c: f.curve(s), hill: f.hill(s), road: f.road(s), end: f.ramp(mid) ? Math.max(f.road(s), f.road(s + SEG - 0.01)) : f.road(s + SEG), hole: f.hole(mid), ice: f.ice(mid), crack: f.crack(mid), ramp: f.ramp(mid), y, n: slope };
    this.rows.set(i, r);
    return r;
  }
  private readonly off = (c: number): number => (c < 2 ? this.f.half + OFFS[c] : OFFS[c]);
  private laps = false;

  private lay(): void {
    const { f, strip, tones: T, theme, rows } = this;
    strip.clear();
    const first = Math.floor((f.s - f.back + NEAR) / SEG);
    const last = Math.floor((f.s + REACH - f.back) / SEG) + 6;
    for (const i of rows.keys()) if (i < first || (this.laps !== f.broken && i >= first)) rows.delete(i);
    this.laps = f.broken;
    const { half } = f;
    const n = OFFS.length;
    const X = (r: Row) => r.c - f.bendC - f.bendM * (r.s - f.s) - f.camX;
    const Y = (r: Row) => -f.eye - f.pitch * (r.s - f.s);
    const Z = (r: Row) => -(r.s - f.s + f.back);
    const lakes = theme.id === 'frozen_lake';
    const lavas = theme.id === 'volcanic_vents';
    const open = !this.cave || f.sky;
    for (let i = first; i < last; i++) {
      const r = this.row(i);
      const e = this.row(i + 1);
      const ax = X(r), ay = Y(r), az = Z(r), bx = X(e), by = Y(e), bz = Z(e);
      const v0 = r.v;
      const v1 = v0 + SEG;
      const pt = (far: boolean, x: number, h: number, nx: number, ny: number, nz: number, tone: THREE.Color, kind: number, u = x) => {
        if (far) strip.point(bx + x, by + h, bz, nx, ny, nz, tone, kind, u, v1);
        else strip.point(ax + x, ay + h, az, nx, ny, nz, tone, kind, u, v0);
      };
      const face = (x0: number, h0: number, x1: number, h1: number, x2: number, h2: number, x3: number, h3: number, nx: number, ny: number, nz: number, tone: THREE.Color, kind: number) => {
        pt(false, x0, h0, nx, ny, nz, tone, kind);
        pt(false, x1, h1, nx, ny, nz, tone, kind);
        pt(true, x2, h2, nx, ny, nz, tone, kind);
        pt(false, x1, h1, nx, ny, nz, tone, kind);
        pt(true, x3, h3, nx, ny, nz, tone, kind);
        pt(true, x2, h2, nx, ny, nz, tone, kind);
      };
      const flat = (x0: number, x1: number, h0: number, h1: number, tone: THREE.Color, kind: number) => face(x0, h0, x1, h0, x0, h1, x1, h1, 0, 1, 0, tone, kind);

      if (r.hole) {
        if (!e.hole) for (let x = -2600; x < 2600; x += 200) {
          // The far wall of the crevasse, first ice and then the dark
          const top = Math.max(this.side(e.s, x), e.hill);
          const top2 = Math.max(this.side(e.s, x + 200), e.hill);
          const lean = hash(x, 3) * 0.6 - 0.3;
          for (const [q, hi, hj, lo] of [[0, top, top2, e.hill - 240], [1, e.hill - 240, e.hill - 240, e.hill - 1500]] as const) for (const [px, h] of [[x, lo], [x + 200, lo], [x, hi], [x + 200, lo], [x + 200, hj], [x, hi]] as const) strip.point(bx + px, by + h, bz, q ? 0 : lean, 0.1, 0.94, q ? T.deep : T.wall, q ? Stuff.Plain : Stuff.Ice, px, h);
        }
        continue;
      }
      const kerb = (i >> 1) & 1;
      const band = (i >> 2) & 1;
      const r0 = r.road, r1 = r.end, g0 = r.hill, g1 = e.hill;

      for (let q = 0; q < 2; q++) for (let c = 1; c + 1 < (open ? n : 7); c++) {
        const side = q ? 1 : -1;
        const lava = lavas && c === 3 && i % 9 < 2;
        const lake = lakes && c > 2 && c < 7;
        const tone = lava ? T.lava : lake ? T.ice : T.land;
        const kind = lava ? Stuff.Glow : lake ? Stuff.Ice : Stuff.Snow;
        const j = q * n + c;
        const xa = side * this.off(c), xb = side * this.off(c + 1);
        const put = (far: boolean, x: number, k: number) => {
          const w = far ? e : r;
          pt(far, x, w.y[k], w.n[k * 3], w.n[k * 3 + 1], w.n[k * 3 + 2], tone, kind);
        };
        put(false, xa, j);
        put(false, xb, j + 1);
        put(true, xa, j);
        put(false, xb, j + 1);
        put(true, xb, j + 1);
        put(true, xa, j);
      }
      if (!open) for (let q = 0; q < 12; q++) {
        // The cave wraps over the road
        const a0 = (q / 12) * Math.PI, a1 = ((q + 1) / 12) * Math.PI, m = (a0 + a1) / 2;
        const bump = (hash(i, q) - 0.5) * 0.9;
        const w = (k: number, a: number) => 1 + (hash(k, Math.round(a * 9)) - 0.5) * 0.16;
        const p = (far: boolean, a: number) => {
          const z = w(far ? i + 1 : i, a);
          pt(far, Math.cos(a) * 1260 * z, (far ? g1 : g0) + Math.sin(a) * 640 * z - 4, -Math.cos(m) * 0.8 + bump * 0.4, -Math.sin(m) * 0.55 + 0.12, 0.45 + bump, T.roof, Stuff.Ice, a * 900);
        };
        p(false, a0);
        p(false, a1);
        p(true, a0);
        p(false, a1);
        p(true, a1);
        p(true, a0);
      }

      // Sides hang down where the road climbs away from the land
      for (const q of [-1, 1]) {
        if (r0 - g0 > 1 || r1 - g1 > 1) face(q * (half + 13), g0, q * (half + 13), r0, q * (half + 13), g1, q * (half + 13), r1, q, 0.1, 0.1, T.skirt, Stuff.Rock);
        flat(q * (half + 13), q * (half + 44), g0, g1, T.shoulder, Stuff.Snow);
        flat(q * half, q * (half + 13), r0 + 2, r1 + 2, kerb ? T.kerbA : T.kerbB, Stuff.Plain);
      }
      if (Math.floor(v0 / SEG) === 10) {
        for (let c = 0; c < 16; c++) flat(-half + (c * half) / 8, -half + ((c + 1) * half) / 8, r0, r1, (c + i) % 2 ? T.white : T.black, Stuff.Plain);
        continue;
      }
      const { ice, ramp } = r;
      const tone = ramp ? (kerb ? T.rampA : T.rampB) : ice ? (band ? T.ice : T.ice2) : band ? T.road : T.road2;
      const kind = ice && !ramp ? Stuff.Ice : Stuff.Road;
      const dash = i % 4 < 2 && !ramp;
      for (let l = 0; l < f.lanes; l++) {
        const c = this.laneX(l);
        const w = f.laneW / 2;
        if (ramp && kerb) {
          flat(c - w, c - 26, r0, r1, tone, kind);
          flat(c - 26, c + 26, r0, r1, T.arrow, Stuff.Plain);
          flat(c + 26, c + w, r0, r1, tone, kind);
        } else {
          const b = l < f.lanes - 1 && dash ? 3 : 0;
          flat(c - w + (l > 0 && dash ? 3 : 0), c + w - b, r0, r1, tone, kind);
          if (b) flat(c + w - 3, c + w + 3, r0, r1, T.line, Stuff.Plain);
        }
      }
      if (r.crack) for (let c = 0; c < 5; c++) {
        const cx = -half + 40 + c * (half * 0.4) + Math.sin(i * 2.1 + c * 5) * 22;
        const cy = -half + 40 + c * (half * 0.4) + Math.sin((i + 1) * 2.1 + c * 5) * 22;
        face(cx - 5, r0 + 1.5, cx + 5, r0 + 1.5, cy - 5, r1 + 1.5, cy + 5, r1 + 1.5, 0, 1, 0, T.crack, Stuff.Plain);
      }
      if (f.hot && r.s > f.s + 10 && r.s < f.hot.to) {
        const on = Math.sin(i * 0.9 + f.t * (10 + f.hot.heat * 16)) > -0.35;
        for (const lane of f.hot.lanes) {
          const m = this.laneX(lane);
          const w = f.laneW * 0.46;
          if (on) flat(m - w, m + w, r0 + 2.5, r1 + 2.5, T.hot, Stuff.Glow);
          for (const q of [-1, 1]) flat(m + q * w - 5, m + q * w + 5, r0 + 3.5, r1 + 3.5, T.hotEdge, Stuff.Glow);
        }
      }
    }
    strip.done();
  }

  /** Copies of a shape, built the first time it is asked for. */
  put(key: string, make: () => THREE.BufferGeometry, s: number, x: number, h: number, size: number | [number, number, number], o: { yaw?: number; roll?: number; pitch?: number; cap?: number } = {}): void {
    if (!this.ahead(s)) return;
    let c = this.crowds.get(key);
    if (!c) {
      c = new Crowd(make(), this.mat, o.cap ?? 90);
      this.crowds.set(key, c);
      this.scene.add(c.mesh);
    }
    const p = this.at(s, x, h);
    c.put(p[0], p[1], p[2], size, (o.yaw ?? 0) - this.f.turn(s), o.roll, (o.pitch ?? 0));
  }
  shape(key: string, build: (m: Mass) => void, s: number, x: number, h: number, size: number | [number, number, number] = 1, o: { yaw?: number; roll?: number; pitch?: number; cap?: number } = {}): void {
    this.put(key, () => {
      const m = new Mass();
      build(m);
      return m.geometry();
    }, s, x, h, size, o);
  }
  shadow(s: number, x: number, h: number, w: number, d = w * 0.6): void {
    if (!this.ahead(s) || s - this.f.s > 1800) return;
    const p = this.at(s, x, h + 3);
    this.shade.put(p[0], p[1], p[2], [w, 1, d]);
  }
  /** A jointed body; one is kept for each that is in view. */
  model<M extends Kept>(key: string, make: () => M, s: number, x: number, h: number, size: number, yaw = 0, near = 70): M | null {
    if (!this.ahead(s, near)) return null;
    const n = this.used.get(key) ?? 0;
    this.used.set(key, n + 1);
    const list = (this.kept.get(key) ?? []) as M[];
    this.kept.set(key, list);
    if (!list[n]) {
      list[n] = make();
      this.scene.add(list[n].root);
      list[n].root.traverse((o) => (o.frustumCulled = false));
    }
    const { root } = list[n];
    root.visible = true;
    root.position.set(...this.at(s, x, h));
    root.rotation.set(0, yaw - this.f.turn(s), 0);
    root.scale.setScalar(size);
    return list[n];
  }

  /** A flat picture standing in the road, for words and icons. */
  panel(key: string, w: number, h: number, paint: (c: CanvasRenderingContext2D) => void, s: number, x: number, up: number, size = 1): void {
    this.model(key, () => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      paint(c.getContext('2d')!);
      const map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      const root = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
      root.renderOrder = 3;
      return { root };
    }, s, x, up, size);
  }

  /** Everything that lines the course. */
  private dress(): void {
    const { f, theme } = this;
    const set = worldSet(theme);
    const STEP = 130;
    const w = f.half + 60;
    const place = (kind: SceneryKind, s: number, x: number, size: number, yaw: number) => this.put(`sc:${kind}`, () => scenery(kind, theme), s, x, this.side(s, x) - 5, size, { yaw, cap: 70 });
    for (let s = Math.ceil((f.s - f.back + 70) / STEP) * STEP; s < f.s + 3300; s += STEP) {
      const x = f.lapX(s);
      if (f.hole(s)) continue;
      const slot = Math.floor(x / STEP);
      const patch = Math.floor(x / 1690);
      const busy = x < 1500 || x > f.length - 1050 ? 2 : x % 1690 < 650 && hash(patch, 17) > 0.35 ? 1 : 0;
      for (const side of [-1, 1]) {
        const n = slot * 2 + (side > 0 ? 1 : 0);
        place(set.big[Math.floor(hash(n, 3) * set.big.length)], s, side * (740 + hash(n, 1) * 640), 1.6 + hash(n, 2) * 0.9, side * -0.5 + hash(n, 9) * 0.5);
        const watched = slot % 2 === 0 && (busy === 2 || (busy === 1 && side === (hash(patch, 18) > 0.5 ? 1 : -1)));
        if (watched) this.fans(s, side, n);
        else if (theme.id === 'neon_arcade' && n % 11 === 3) place('billboard', s, side * 450, 1, side * -0.4);
        else if (hash(n, 5) > 0.3) place(set.small[Math.floor(hash(n, 6) * set.small.length)], s, side * (Math.max(300, f.half + 90) + hash(n, 7) * 130), 0.78 + hash(n, 8) * 0.35, side * -0.5);
        if (this.cave && !f.sky) for (let q = 0; q < 2; q++) this.shape('icicle', (m) => m.put(new THREE.ConeGeometry(17, 190, 7), '#bfe6fb', Stuff.Ice, [0, -95, 0], [Math.PI, 0, 0]), s, side * (80 + hash(n, 20 + q) * 620), f.hill(s) + 640 - hash(n, 20 + q) * 60, 0.6 + hash(n, 30 + q) * 0.9, { cap: 120 });
      }
    }
    for (let i = Math.ceil((f.s - f.back + 70) / SEG); i * SEG < f.s + 2700; i++) {
      const s = i * SEG;
      if (f.hole(s)) continue;
      const slot = Math.floor(f.lapX(s) / SEG);
      const h = f.hill(s);
      if (i % 5 === 0) for (const e of [-1, 1]) this.shape('post', (m) => m.tube(4, 46, '#e2e8f0', 0, 0, 0, 0, 3.4, 8).tube(4.6, 13, theme.accentHex, 3, 0, 30, 0, 4.4, 8), s, e * (f.half + 30), f.road(s), 1, { cap: 60 });
      if (i % 9 === 0) {
        const turn = f.bendAhead(s);
        if (Math.abs(turn) > 0.00032) this.shape(`arrow${Math.sign(turn)}`, (m) => {
          const d = Math.sign(turn);
          m.box(8, 42, 8, '#334155', 0, 0, 0).box(106, 62, 9, '#111b2e', 0, 0, 40);
          for (const q of [-22, 18]) for (const e of [-1, 1]) m.box(36, 11, 3, '#fde047', 3, q * d, 65.5 + e * 9, 6, [0, 0, -e * d * 0.75]);
        }, s, -Math.sign(turn) * (f.half + 92), h, 1.05, { cap: 40 });
      }
      if (slot === 10 && !(f.sky && s < f.s + 200)) this.shape('start', (m) => {
        for (const x of [-w, w]) {
          m.tube(15, 330, '#25324a', 0, x, 0, 0, 13, 14);
          for (let y = 0; y < 5; y++) m.tube(16.4, 22, theme.accentHex, 3, x, 30 + y * 60, 0, 16, 14);
        }
        m.box(w * 2 + 40, 84, 26, '#101a30', 0, 0, 294);
        for (let c = 0; c < 26; c++) for (let r = 0; r < 2; r++) m.box((w * 2 + 40) / 26, 13, 28, (c + r) % 2 ? '#ffffff' : '#101a2c', 0, -w - 20 + (c + 0.5) * ((w * 2 + 40) / 26), 268 + r * 13);
      }, s, 0, h, 1, { cap: 4 });
      if (slot === 10 && !(f.sky && s < f.s + 200)) this.panel('name', 460, 90, (c) => {
        c.fillStyle = '#ffffff';
        c.font = 'italic 900 74px Oxanium, sans-serif';
        c.textAlign = 'center';
        c.fillText('FROSTI', 230, 68);
      }, s - 16, 0, h + 294, 0.9);
      else if (slot !== 10 && slot % 47 === 30 && !(f.sky && s < f.s + 200)) this.arch(s, h, w);
    }
  }

  private arch(s: number, h: number, w: number): void {
    const { theme } = this;
    const { id } = theme;
    this.shape('arch', (m) => {
      if (id === 'neon_arcade' || id === 'orbital_space') {
        m.put(new THREE.TorusGeometry(330, 13, 10, 60, Math.PI * 1.12), theme.accentHex, 3, [0, 60, 0], [0, 0, -Math.PI * 0.06]).put(new THREE.TorusGeometry(302, 5, 8, 60, Math.PI * 1.12), '#22d3ee', 3, [0, 60, 6], [0, 0, -Math.PI * 0.06]);
        for (const x of [-1, 1]) m.box(50, 60, 60, '#1c2740', 0, x * 324, 0);
      } else if (id === 'dawn_village' || id === 'blizzard_night') {
        for (const x of [-w, w]) m.tube(11, 292, '#6b4427', 5, x, 0, 0, 8, 10).ball(15, 8, 15, '#f6fbff', 1, x, 294);
        const flags = ['#f43f5e', '#fde047', '#38bdf8', '#4ade80'];
        for (let i = 0; i < 16; i++) {
          const u = (i + 0.5) / 16;
          const y = 282 - 4 * u * (1 - u) * 43;
          m.box((w * 2) / 16 + 2, 4, 4, '#3a2415', 5, -w + u * w * 2, y, 0, [0, 0, (u - 0.5) * -0.6 * -1]);
          m.put(new THREE.ConeGeometry(17, 36, 3), flags[i % 4], 0, [-w + u * w * 2, y - 18, 0], [Math.PI, 0, 0], [1, 1, 0.12]);
        }
      } else {
        const c = id === 'volcanic_vents' ? '#5a3a34' : id === 'monarch_citadel' ? '#7a4152' : id === 'storm_canyon' ? '#7f8da4' : '#8ccbee';
        const k = id === 'volcanic_vents' || id === 'monarch_citadel' || id === 'storm_canyon' ? 2 : 4;
        for (let i = 0; i <= 14; i++) {
          const a = (i / 14) * Math.PI;
          const r = w + 60;
          const thick = 62 + hash(i, 4) * 26 + Math.abs(Math.cos(a)) * 26;
          m.stone(thick, thick * 0.9, 58, c, k, Math.cos(a) * r, Math.sin(a) * r * 0.98 + 14, 0, i + 2);
        }
        for (const x of [-1, 1]) for (let i = 0; i < 4; i++) m.box(6, 46, 6, theme.accentHex, 3, x * (w + 4 + (i % 2) * 14), 30 + i * 52, 52, [0, 0, (i % 2 ? 1 : -1) * 0.4]);
      }
    }, s, 0, h, 1, { cap: 6 });
  }

  /** Townsfolk along the barrier: real bodies up close, simple ones behind. */
  private fans(s: number, side: number, n: number): void {
    const { f } = this;
    const x = side * Math.max(410, f.half + 170);
    const h = f.hill(s);
    const yaw = side * -0.7;
    this.shape('barrier', (m) => {
      m.box(196, 34, 9, '#f2f6fb', 0, 0, 12);
      for (let i = 0; i < 4; i++) m.box(25, 34, 10, '#ef4444', 0, -73 + i * 49, 12);
      for (const q of [-88, 88]) m.box(9, 52, 20, '#46546c', 0, q, 0);
    }, s, x - side * 62, h, 1, { yaw: side * -1.35, cap: 40 });
    const near = s - f.s < 900;
    for (let i = 0; i < 5; i++) {
      const seed = n * 7 + i;
      const px = x + side * (Math.floor(i / 3) * 62) + (hash(seed, 2) - 0.5) * 20;
      const ps = s + ((i % 3) - 1) * 58 + (hash(seed, 1) - 0.5) * 24;
      const hop = Math.max(0, Math.sin(f.t * (6 + hash(seed) * 3) + seed)) * 12;
      const size = 0.92 + hash(seed, 3) * 0.2;
      const type = Math.floor(hash(seed, 6) * 6);
      if (near && i < 3 && (this.used.get(`fan${type}`) ?? 0) < 3) {
        this.model(`fan${type}`, () => new Townsman(dressFor(type + 3)), ps, px, h, size, yaw)?.set(f.t + seed, hash(seed, 4) > 0.2 ? 'cheer' : 'wave');
        continue;
      }
      const d = dressFor(type + 3);
      this.shape(`far${type}:${seed % 2}`, (m) => {
        m.tube(17, 62, d.coat, 0, 0, 20, 0, 9, 10).ball(13, 14, 13, d.skin, 0, 0, 98).ball(15, 12, 15, d.coat, 0, 0, 106, -2).ball(4.6, 4.6, 4.6, d.trim, 0, 0, 119);
        for (const q of [-1, 1]) m.box(9, 22, 9, '#2f3a4f', 0, q * 7, 0).put(new THREE.CapsuleGeometry(5.6, 26, 3, 8), d.coat, 0, [q * 21, seed % 2 ? 94 : 62, 0], [0, 0, q * (seed % 2 ? -0.5 : 0.35)]).ball(5, 5, 5, d.skin, 0, q * (seed % 2 ? 30 : 27), seed % 2 ? 114 : 43);
      }, ps, px, h + hop, size, { yaw, cap: 60 });
    }
  }

  // ---- things both games use ----

  coin(s: number, lane: number, h: number): void {
    this.shape('coin', (m) => m.put(new THREE.CylinderGeometry(17, 17, 5, 22), '#f7b52b', 0, [0, 0, 0], [Math.PI / 2, 0, 0]).put(new THREE.TorusGeometry(15.6, 2.6, 8, 24), '#ffd75e', 0, [0, 0, 0]).put(new THREE.CylinderGeometry(9.6, 9.6, 7, 6), '#fff0b0', 3, [0, 0, 0], [Math.PI / 2, 0, 0]), s, this.laneX(lane), h, 1, { yaw: this.f.t * 4 + s * 0.02, cap: 140 });
  }
  power(kind: Parameters<typeof drawPowerUpIcon>[1], s: number, lane: number, h: number): void {
    this.panel(`power:${kind}`, 160, 260, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 260);
      g.addColorStop(0, 'rgba(125,211,252,0)');
      g.addColorStop(1, 'rgba(125,211,252,0.5)');
      c.fillStyle = g;
      c.fillRect(48, 0, 64, 260);
      c.translate(80, 186);
      c.scale(3, 3);
      drawPowerUpIcon(c, kind, 0, 0, 0);
    }, s, this.laneX(lane), h + Math.sin(this.f.t * 3 + s) * 5, 0.86);
    this.shape('ring', (m) => m.put(new THREE.TorusGeometry(36, 3.4, 8, 30), '#8fe3ff', 3, [0, 3, 0], [Math.PI / 2, 0, 0]), s, this.laneX(lane), h + 1);
  }
  /** An item box: a bright ice cube, turning on one corner. */
  itemBox(s: number, lane: number, h: number, color: string): void {
    const x = this.laneX(lane);
    const { t } = this.f;
    const up = h + 46 + Math.sin(t * 3 + lane) * 5;
    this.shadow(s, x, h, 30);
    this.shape(`ibox:${color}`, (m) => {
      m.box(46, 46, 46, color, 4, 0, -23);
      for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(54, 6, 6, '#ffffff', 3, 0, a * 24 - 3, b * 24).box(6, 54, 6, '#ffffff', 3, a * 24, -27, b * 24).box(6, 6, 54, '#ffffff', 3, a * 24, b * 24 - 3, 0);
    }, s, x, up, 1, { yaw: t * 1.6 + lane, cap: 40 });
    this.panel('ask', 64, 80, (c) => {
      c.font = '900 76px Oxanium, sans-serif';
      c.textAlign = 'center';
      c.lineJoin = 'round';
      c.lineWidth = 12;
      c.strokeStyle = '#0b1f3a';
      c.strokeText('?', 32, 66);
      c.fillStyle = '#ffffff';
      c.fillText('?', 32, 66);
    }, s - 40, x, up - 24, 0.62);
  }
  snowball(s: number, lane: number, h: number): void {
    const x = this.laneX(lane);
    this.shadow(s, x, h, 26);
    this.shape('snowball', (m) => m.stone(25, 25, 25, '#f4faff', 1, 0, 0, 0, 5, 2).put(new THREE.TorusGeometry(25, 3, 6, 24), '#7dd3fc', 3, [0, 0, 0], [0, Math.PI / 2, 0]), s, x, h + 26, 1, { pitch: -this.f.t * 14, cap: 12 });
  }
  /** Things that stand in a lane, for both the race and the chase. */
  block(kind: string, s: number, lane: number, h: number, o: { roll?: number; live?: boolean; shift?: number } = {}): void {
    const { theme, f } = this;
    const x = this.laneX(lane) + (o.shift ?? 0);
    const snow = '#f3f9ff';
    const wide = kind === 'wall' ? 60 : kind === 'boost' || kind === 'gate' || kind === 'vent' ? 0 : 50;
    if (wide) this.shadow(s, x, h, wide);
    const put = (build: (m: Mass) => void, up = 0, opt: { yaw?: number; roll?: number; pitch?: number } = {}) => this.shape(`b:${kind}`, build, s, x, h + up, 1, opt);
    switch (kind) {
      case 'rock': put((m) => m.stone(42, 44, 34, '#6e93bd', 2, 0, 26, 0, 3, 1).stone(22, 24, 20, '#86a9cf', 2, 27, 12, 14, 8).ball(26, 9, 20, snow, 1, -3, 62)); break;
      case 'barrel': put((m) => {
        m.tube(24, 62, '#ea6a1c', 0, 0, 0, 0, 24, 20);
        for (const y of [8, 38]) m.tube(24.8, 10, '#fde047', 0, 0, y, 0, 24.8, 20);
        for (const y of [0, 27, 57]) m.tube(26, 4, '#8a3208', 0, 0, y, 0, 26, 20);
      }); break;
      case 'roller': put((m) => {
        m.put(new THREE.CylinderGeometry(24, 24, 70, 20), '#ea6a1c', 0, [0, 0, 0], [Math.PI / 2, 0, 0]);
        for (const z of [-20, 20]) m.put(new THREE.CylinderGeometry(24.8, 24.8, 10, 20), '#fde047', 0, [0, 0, z], [Math.PI / 2, 0, 0]);
        for (let i = 0; i < 4; i++) m.box(6, 50, 72, '#8a3208', 0, 0, -25, 0, [0, 0, (i * Math.PI) / 4]);
      }, 25, { roll: -(o.roll ?? 0) }); break;
      case 'log': put((m) => m.put(new THREE.CylinderGeometry(15, 16, 100, 14), '#7c4e2c', 5, [0, 15, 0], [0, 0, Math.PI / 2]).put(new THREE.CylinderGeometry(13, 13, 101, 14), '#d2a874', 5, [0, 15, 0], [0, 0, Math.PI / 2]).put(new THREE.CapsuleGeometry(9, 78, 4, 10), snow, 1, [0, 27, 0], [0, 0, Math.PI / 2])); break;
      case 'boost': for (let i = 0; i < 3; i++) {
        const lit = (f.t * 5 + 3 - i) % 3 < 1;
        this.shape(`boost${lit}`, (m) => {
          m.box(84, 3, 42, '#0b3a58', 0, 0, 0);
          for (const e of [-1, 1]) m.box(42, 4, 13, lit ? '#e0fbff' : '#12c2e0', 3, e * 15, 1, 0, [0, e * -0.7, 0]);
        }, s + i * 42 - 42, x, h, 1, { cap: 60 });
      } break;
      case 'gate': put((m) => m.put(new THREE.TorusGeometry(60, 8, 10, 40), '#e879f9', 3, [0, 58, 0]).put(new THREE.TorusGeometry(48, 2.6, 8, 40), '#ffffff', 3, [0, 58, 3])); break;
      case 'vent':
        this.shape(`vent${Boolean(o.live)}`, (m) => m.tube(42, 12, '#3a3030', 2, 0, 0, 0, 34, 14).tube(28, 13, o.live ? '#ff9a3c' : '#7c2d12', 3, 0, 0, 0, 26, 14), s, x, h);
        if (o.live) for (let i = 0; i < 7; i++) {
          const u = (f.t * 2.2 + i / 7) % 1;
          this.shape(`fire${i % 2}`, (m) => m.ball(20, 24, 20, i % 2 ? '#ff8a2e' : '#ffe0a0', 3, 0, 0), s, x + Math.sin(i * 2 + f.t * 5) * 12, h + 12 + u * 170, (0.5 + u) * (1.15 - u));
        }
        break;
      case 'hurdle': put((m) => {
        for (const q of [-46, 46]) m.box(9, 52, 9, '#7c4a25', 5, q, 0).box(9, 6, 44, '#7c4a25', 5, q, 0);
        m.box(108, 18, 8, '#f8fafc', 0, 0, 32).box(102, 8, 6, '#94a3b8', 0, 0, 14);
        for (let i = 0; i < 4; i++) m.box(13, 18, 9, '#f43f5e', 0, -38 + i * 26, 32);
        m.box(110, 5, 11, snow, 1, 0, 49);
      }); break;
      case 'beam': put((m) => {
        for (const q of [-52, 52]) m.tube(7, 124, '#52627c', 0, q, 0, 0, 6, 10);
        m.box(120, 60, 26, '#1f2b42', 0, 0, 64).box(122, 13, 28, theme.accentHex, 3, 0, 108).box(124, 8, 30, snow, 1, 0, 123);
        for (let i = 0; i < 8; i++) m.put(new THREE.ConeGeometry(5, 20 + (i % 3) * 7, 6), '#c4eafd', 4, [-48 + i * 13.7, 54 - (i % 3) * 3, 6], [Math.PI, 0, 0]);
      });
        this.panel('slide', 128, 40, (c) => {
          c.fillStyle = '#fde047';
          c.font = '900 38px Oxanium, sans-serif';
          c.textAlign = 'center';
          c.fillText('SLIDE', 64, 33);
        }, s - 15, x, h + 69, 0.78);
        break;
      case 'crate': put((m) => {
        m.box(74, 60, 62, '#b98049', 5, 0, 0);
        for (const q of [-33, 33]) m.box(9, 62, 66, '#7c4d2a', 5, q, 0);
        for (const y of [0, 52]) m.box(78, 9, 66, '#7c4d2a', 5, 0, y);
        m.box(82, 8, 4, '#7c4d2a', 5, 0, 27, 32, [0, 0, 0.7]).box(76, 7, 64, snow, 1, 0, 60);
      }); break;
      case 'wall': put((m) => {
        for (const [q, t, r, z] of [[-34, 142, 27, 0], [8, 176, 30, -8], [40, 130, 22, 4], [-10, 96, 24, 20], [27, 78, 18, 22]] as const) m.tube(r, t * 0.72, '#8ecbf0', 4, q, 0, z, r * 0.8, 6).put(new THREE.ConeGeometry(r * 0.8, t * 0.3, 6), '#e2f5ff', 4, [q, t * 0.87, z]);
        m.ball(62, 14, 40, snow, 1, 0, 2);
      }); break;
      case 'boulder': put((m) => m.stone(46, 46, 46, '#9fb6d0', 2, 0, 0, 0, 4, 2).ball(24, 12, 24, snow, 1, 6, 36).ball(16, 20, 10, snow, 1, -18, -14, 36), 44, { pitch: f.t * 7 }); break;
      case 'mine': put((m) => m.tube(28, 9, '#22304a', 0, 0, 0, 0, 24, 16).put(new THREE.SphereGeometry(20, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#33466a', 0, [0, 8, 0]).ball(8, 8, 8, '#7df1ff', 3, 0, 27)); break;
      case 'slick': put((m) => m.put(new THREE.CylinderGeometry(58, 62, 3, 24), '#14122a', 4, [0, 1.5, 0]).put(new THREE.CylinderGeometry(24, 26, 3, 18), '#14122a', 4, [40, 1.5, 24]).put(new THREE.TorusGeometry(30, 3, 6, 26), '#a78bfa', 3, [-4, 2, 0], [Math.PI / 2, 0, 0], [1, 1, 0.5]).put(new THREE.TorusGeometry(16, 2.4, 6, 20), '#38bdf8', 3, [2, 2, 4], [Math.PI / 2, 0, 0], [1, 1, 0.5])); break;
      default: break;
    }
  }
  pick(label: string, good: boolean, s: number, lane: number, h: number): void {
    this.panel(`pick:${label}`, 190, 184, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 184);
      g.addColorStop(0, good ? 'rgba(56,189,248,0.82)' : 'rgba(244,63,94,0.82)');
      g.addColorStop(1, good ? 'rgba(14,116,214,0.4)' : 'rgba(190,18,60,0.4)');
      c.fillStyle = g;
      c.fillRect(4, 8, 182, 176);
      c.textAlign = 'center';
      c.lineJoin = 'round';
      c.lineWidth = 12;
      c.strokeStyle = good ? '#0c4a6e' : '#881337';
      c.fillStyle = '#ffffff';
      c.font = '900 82px Oxanium, sans-serif';
      c.strokeText(label, 95, 126);
      c.fillText(label, 95, 126);
    }, s, this.laneX(lane), h);
    this.shape(`frame${good}`, (m) => {
      for (const q of [-91, 91]) m.tube(6, 184, '#dbe4ef', 0, q, 0, 0, 6, 10);
      m.box(196, 12, 12, good ? '#bfe9ff' : '#ffc9d2', 3, 0, 178);
    }, s, this.laneX(lane), h);
  }
  bolt(s: number, lane: number, h: number, color: string, r: number): void {
    this.shape(`bolt:${color}`, (m) => m.ball(1, 1, 1, '#ffffff', 3, 0, 0).ball(1.7, 0.7, 2.6, color, 3, 0, 0, 1.2), s, this.laneX(lane), h, Math.max(5, r) * 1.3, { cap: 40 });
  }
  wolf(s: number, lane: number, h: number): void {
    this.shadow(s, this.laneX(lane), h, 34, 44);
    this.model('wolf', () => new Wolf(), s, this.laneX(lane), h, 1.15)?.set(this.f.t * 12 + s, 'chase', 0, this.f.t, true);
  }
  /** A curling wave right across the road. */
  tide(s: number, h: number, half: number): void {
    this.shape('tide', (m) => {
      for (let i = 0; i < 15; i++) {
        const u = i / 14 - 0.5;
        const t = 150 + hash(i, 3) * 60;
        m.stone(0.075, t, 46, '#3aa7e4', 4, u, t * 0.4, 0, i + 1, 2).ball(0.06, 26, 40, '#f2fbff', 1, u, t * 0.98 + 26, 22);
      }
    }, s, 0, h + Math.sin(this.f.t * 12) * 6, [half * 2, 1, 1], { cap: 2 });
  }

  buggy(key: string, m: Machine, s: number, lane: number, h: number, ground: number, over: boolean, size: number, look: RigLook): void {
    const x = this.laneX(lane);
    if (over) this.shadow(s, x, ground, 66 * size * Math.max(0.35, 1 - (h - ground) / 300));
    this.model(`buggy:${key}`, () => new Buggy(m.paint, m.boss), s, x, h, size)?.set(m, look, this.f.t);
  }
  runner(key: string, look: RigLook, s: number, lane: number, h: number, ground: number, size: number, o: { lean: number; flip: number; board: boolean; jet: boolean; hurt?: boolean }): void {
    const x = this.laneX(lane);
    this.shadow(s, x, ground, 40 * Math.max(0.4, 1 - (h - ground) / 260));
    this.model(`runner:${key}`, () => new Rider(), s, x, h, size)?.set(look, o, this.f.t);
  }
  beast(accent: string, look: number, s: number, lane: number, h: number, throwing: number, phase: number): void {
    this.shadow(s, this.laneX(lane), h, 105);
    this.model(`beast:${accent}:${look % 2}`, () => new Beast(accent, look % 2 === 1), s, this.laneX(lane), h, 1.05)?.set(this.f.t, throwing, phase);
  }

  /** Sleds are made of cars, so they follow the bends. `from` to `to` along the course. */
  sled(from: number, to: number, lane: number, ground: (s: number) => number, express: boolean, ramp: number, roof: number): void {
    const x = this.laneX(lane);
    const w = this.f.laneW * 0.92;
    const n = Math.max(1, Math.round((to - from) / 190));
    const step = (to - from) / n;
    const body = express ? '#c2184a' : '#2670ad';
    for (let i = 0; i < n; i++) {
      const a = from + i * step;
      const b = a + step;
      if (b - this.f.s + this.f.back < 40) continue;
      // Origin sits at the far end, so a car beside the camera still counts as ahead
      const lean = Math.atan2(ground(b) - ground(a) - this.f.pitch * step, step);
      this.shape(`car:${express}:${i === 0}`, (m) => {
        m.box(w - 6, roof - 22, 0.97, body, 0, 0, 14, 0.5).box(w, 9, 0.98, '#2b3850', 0, 0, 8, 0.5).box(w, 10, 0.985, '#f4f9ff', 1, 0, roof - 9, 0.5);
        for (const e of [-1, 1]) {
          m.box(8, 12, 0.98, '#8fa1bb', 0, e * w * 0.36, 0, 0.5);
          for (let q = 0; q < 3; q++) m.box(3, 30, 0.2, express ? '#ffe7a8' : '#a9e4ff', 3, e * (w / 2 - 2.6), roof - 56, 0.2 + q * 0.3);
          m.box(3, 7, 0.97, express ? '#fde047' : '#7dd3fc', 3, e * (w / 2 - 2.6), 26, 0.5);
        }
        if (i > 0) return;
        m.box(w - 18, 30, 0.02, express ? '#101a30' : '#174f80', 0, 0, roof - 48, 0.99);
        for (const e of [-1, 1]) m.box(20, 18, 0.03, express ? '#fff7c2' : '#7dd3fc', 3, e * 27, 26, 0.99);
        if (express) m.ball(8, 8, 0.05, '#fde047', 3, 0, roof + 6, 0.94);
      }, b, x, ground(b), [1, 1, step], { pitch: lean, cap: 60 });
    }
    if (ramp > 0 && from - this.f.s + this.f.back > 40) {
      this.shape('wedge', (m) => {
        const L = Math.hypot(ramp, roof);
        const a = Math.atan2(roof, ramp);
        m.put(new THREE.BoxGeometry(w, 7, L), '#f59e0b', 0, [0, roof / 2 - 3, ramp / 2], [a, 0, 0]);
        for (let i = 0; i < 3; i++) for (const e of [-1, 1]) m.put(new THREE.BoxGeometry(w * 0.42, 8, 13), '#fff7ed', 3, [e * w * 0.17, roof * (0.24 + i * 0.27) - 2.4, ramp * (0.76 - i * 0.27)], [a, e * -0.6, 0]);
        for (const e of [-1, 1]) m.box(6, roof * 0.5, 7, '#7c4a12', 0, e * w * 0.42, 0, ramp * 0.45);
      }, from, x, ground(from), 1, { cap: 20 });
    }
  }
  pit(from: number, to: number, lane: number, ground: (s: number) => number): void {
    const x = this.laneX(lane);
    const w = this.f.laneW * 0.94;
    const mid = (from + to) / 2;
    if (mid - this.f.s + this.f.back < 90) return;
    const lean = Math.atan2(ground(to) - ground(from) - this.f.pitch * (to - from), to - from);
    this.shape('pit', (m) => {
      m.box(w, 1.5, 1, '#030b16', 3, 0, 1).box(w, 1.2, 0.24, '#3f8dc4', 4, 0, 2, -0.38).box(w, 1.2, 0.14, '#1a4c78', 4, 0, 2, -0.2);
      for (const e of [-1, 1]) m.box(7, 6, 1.04, '#e6f5ff', 1, (e * w) / 2, 0);
      for (const e of [-1, 1]) m.box(w + 6, 7, 0.05, '#e6f5ff', 1, 0, 0, e * 0.51);
    }, mid, x, ground(mid), [1, 1, to - from], { pitch: lean, cap: 20 });
  }
  finishLine(s: number, h: number, w: number): void {
    this.shape('finish', (m) => {
      for (const x of [-w, w]) {
        m.tube(10, 300, '#e2e8f0', 0, x, 0, 0, 9, 12);
        for (let y = 0; y < 5; y++) m.tube(11, 26, this.theme.accentHex, 3, x, 20 + y * 58, 0, 10.6, 12);
      }
      for (let r = 0; r < 4; r++) for (let c = 0; c < 20; c++) m.box(w / 10, 19, 8, (r + c) % 2 ? '#0f172a' : '#ffffff', 0, -w + (c + 0.5) * (w / 10), 242 + r * 19);
    }, s, 0, h, 1, { cap: 2 });
  }
}
