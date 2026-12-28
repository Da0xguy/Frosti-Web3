import * as THREE from 'three';
import type { LevelThemeSpec } from '../types';
import { hash, worldSet } from '../lib/sceneryKit';
import { FigureStudio } from './figure';
import { Crowd, Mass, Sky, Stuff, landMaterial, scenery, scrap, tint } from './land';
import { SolidStage, aim } from './stage';

/** Worlds seen from the side: the line everyone walks on is z = 0 and the land runs back from it. */

export interface Stand { kind: string; x: number; y: number; z: number; size: number; flip?: boolean }
export interface SidePlan {
  x0: number;
  x1: number;
  /** Game height of the ground at x. */
  ground: (x: number) => number;
  blocks: { x: number; w: number; y: number }[];
  stands: Stand[];
  /** Repeats after this many units, for worlds that scroll for ever. */
  loop?: number;
  paved?: boolean;
  /** A small moon: the land curves away under open space. */
  moon?: boolean;
  /** Extra fixed parts, up being positive. */
  build?: (m: Mass, theme: LevelThemeSpec) => void;
}

const BACK = -260;
const FRONT = 24;

export class SideWorld {
  readonly figures: FigureStudio;
  readonly theme: LevelThemeSpec;
  private readonly stage: SolidStage;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera();
  private readonly mat: THREE.ShaderMaterial;
  private readonly sky: Sky;
  private readonly movers = new Map<string, THREE.Object3D>();
  private readonly loop: number;
  private readonly moon: boolean;

  constructor(front: HTMLCanvasElement, theme: LevelThemeSpec, plan: SidePlan) {
    this.theme = theme;
    this.loop = plan.loop ?? 0;
    this.stage = new SolidStage(front.width, front.height, front);
    this.figures = new FigureStudio(this.stage);
    this.figures.relight(theme.sunHex, theme.skyBotHex);
    this.mat = landMaterial(theme, 1700, 4700);
    this.sky = new Sky(theme, plan.moon);
    this.moon = Boolean(plan.moon);
    this.scene.add(this.sky.mesh);
    this.lay(plan);
  }

  get ok(): boolean {
    return this.stage.ok;
  }

  private lay(plan: SidePlan): void {
    const { theme } = this;
    const L = plan.loop ?? 0;
    const wave = L ? (Math.PI * 2) / L : 0;
    // Hills made of a few long waves, so a looping land meets itself
    const swell = (x: number, k: number, s: number) => Math.sin(L ? x * wave * Math.max(1, Math.round((k * L) / (Math.PI * 2))) + s : x * k + s);
    const level = (x: number) => {
      let y = 0;
      for (let i = -2; i <= 2; i++) y += plan.ground(x + i * 190);
      return -y / 5;
    };
    const land = (x: number, z: number) => {
      const u = Math.min(1, Math.max(0, (BACK - z) / 2500));
      const hill = swell(x, 0.0031, z * 0.0024) * 60 + swell(x, 0.0072, z * 0.004 + 2) * 34 + swell(x, 0.0157, z * 0.007 + 4) * 15;
      return level(x) - 34 + (plan.moon ? -(u ** 1.25) * 780 : u * 250) + hill * Math.min(1, u * 5) * (0.55 + u);
    };
    const pale = theme.groundHex;
    const rock = tint(tint(theme.fogHex, '#8593a8', 0.5), theme.groundHex, 0.1);
    const m = new Mass();

    // The land behind
    const rows = Array.from({ length: 21 }, (_, i) => BACK - 2500 * (i / 20) ** 1.7);
    const x0 = plan.x0 - 1700;
    const cols = Math.ceil((plan.x1 + 1700 - x0) / 105);
    const pos: number[] = [];
    const idx: number[] = [];
    for (let r = 0; r < rows.length; r++) for (let c = 0; c <= cols; c++) pos.push(x0 + c * 105, land(x0 + c * 105, rows[r]), rows[r]);
    for (let r = 0; r + 1 < rows.length; r++) for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      idx.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1);
    }
    const far = new THREE.BufferGeometry();
    far.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    far.setIndex(idx);
    far.computeVertexNormals();
    m.put(far, tint(pale, theme.skyBotHex, 0.16), Stuff.Snow, [0, 0, 0]);
    // Its edge falls away, so chasms look deep
    const lip = new THREE.PlaneGeometry(cols * 105, 900, cols, 1);
    const lp = lip.attributes.position;
    for (let i = 0; i < lp.count; i++) {
      const x = lp.getX(i) + x0 + (cols * 105) / 2;
      const y = land(x, BACK);
      lp.setXYZ(i, x, lp.getY(i) > 0 ? y : y - 900, BACK);
    }
    m.put(lip, tint(rock, theme.fogHex, 0.5), Stuff.Rock, [0, 0, 0]);

    for (const b of plan.blocks) this.block(m, b, rock, pale, Boolean(plan.paved));
    plan.build?.(m, theme);
    const body = new THREE.Mesh(m.geometry(), this.mat);
    body.frustumCulled = false;
    this.scene.add(body);

    // Scenery: what the game asks for, then a growing wood behind it
    const all: Stand[] = [...plan.stands];
    const { big } = worldSet(theme);
    const span = L || plan.x1 - plan.x0 + 1400;
    const from = L ? 0 : plan.x0 - 700;
    for (let i = 0; i < span / 125; i++) {
      const x = from + i * 125 + hash(i, 201) * 110;
      const z = -390 - hash(i, 202) ** 1.4 * 1500;
      const s = { kind: big[Math.floor(hash(i, 203) * big.length)], x, y: -land(x, z), z, size: (0.95 + hash(i, 204) * 0.55) * (plan.moon ? 0.5 : 1), flip: hash(i, 205) > 0.5 };
      all.push(s);
      if (L && x < 2800) all.push({ ...s, x: x + L });
      if (L && x > L - 1500) all.push({ ...s, x: x - L });
    }
    const kinds = new Map<string, Stand[]>();
    for (const s of all) kinds.set(s.kind, [...(kinds.get(s.kind) ?? []), s]);
    for (const [kind, list] of kinds) {
      const c = new Crowd(scenery(kind, theme), this.mat, list.length);
      list.forEach((s, i) => c.put(s.x, -s.y - 3, s.z, s.size, (s.flip ? -0.3 : 0.24) + (hash(i, 7) - 0.5) * 0.5));
      c.done();
      this.scene.add(c.mesh);
    }
    const shade = new Crowd(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2) as THREE.BufferGeometry, new THREE.MeshBasicMaterial({ color: tint(theme.skyTopHex, '#050b18', 0.5), transparent: true, opacity: 0.3, depthWrite: false }), all.length);
    for (const s of all) shade.put(s.x - 22 * s.size, -s.y + 3, s.z - 8, [100 * s.size, 1, 42 * s.size]);
    shade.done();
    this.scene.add(shade.mesh);
  }

  /** A length of ground with a broken rock face and a thick lip of snow. */
  private block(m: Mass, b: { x: number; w: number; y: number }, rock: string, pale: string, paved: boolean): void {
    const deep = 560;
    const nx = Math.max(2, Math.round(b.w / 34));
    const face = new THREE.PlaneGeometry(b.w, deep, nx, 15);
    const p = face.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const q = Math.round((x + b.w / 2) / 34);
      const r = Math.round((deep / 2 - y) / 37);
      const edge = r === 0 || q === 0 || q === nx;
      p.setZ(i, edge ? 0 : (hash(q + r * 57, b.x) - 0.62) * 44);
      if (!edge) p.setX(i, x + (hash(q, r + 3) - 0.5) * 16);
    }
    face.computeVertexNormals();
    m.put(face, rock, Stuff.Rock, [b.x + b.w / 2, -b.y - deep / 2, FRONT]);
    for (const s of [0, 1]) m.box(3, deep, FRONT - BACK, rock, Stuff.Rock, b.x + s * b.w, -b.y - deep, (FRONT + BACK) / 2);
    const top = new THREE.PlaneGeometry(b.w, FRONT - BACK, Math.max(1, Math.round(b.w / 60)), 6).rotateX(-Math.PI / 2);
    const t = top.attributes.position;
    for (let i = 0; i < t.count; i++) {
      const z = t.getZ(i) + (FRONT + BACK) / 2;
      if (z < -90) t.setY(i, hash(i, 31) * 13 * Math.min(1, (-90 - z) / 80));
    }
    top.computeVertexNormals();
    m.put(top, pale, Stuff.Snow, [b.x + b.w / 2, -b.y, (FRONT + BACK) / 2]);
    if (paved) {
      const { theme } = this;
      const slab = tint(theme.roadHex, theme.fogHex, 0.58);
      m.box(b.w, 3, 124, slab, Stuff.Road, b.x + b.w / 2, -b.y - 1.6, -40);
      for (const z of [-104, 20]) m.box(b.w, 5, 5, theme.accentHex, Stuff.Glow, b.x + b.w / 2, -b.y - 2, z);
      m.box(b.w, 34, 8, tint(slab, '#0b1220', 0.45), Stuff.Rock, b.x + b.w / 2, -b.y - 37, FRONT);
      for (let x = b.x + 60; x < b.x + b.w; x += 150) m.box(64, 1.4, 6, '#ffffff', Stuff.Plain, x, -b.y + 1.6, -42);
      return;
    }
    // Snow curls over the edge and ice hangs from it
    const lip = new THREE.CylinderGeometry(14, 14, b.w + 14, 8, Math.max(2, Math.round(b.w / 26))).rotateZ(Math.PI / 2);
    const l = lip.attributes.position;
    for (let i = 0; i < l.count; i++) {
      const k = 1 + (hash(Math.round(l.getX(i) / 13), 5) - 0.4) * 0.8;
      if (l.getY(i) < 0) l.setY(i, l.getY(i) * k * 1.25);
      l.setZ(i, l.getZ(i) * (0.8 + k * 0.2));
    }
    lip.computeVertexNormals();
    m.put(lip, tint(pale, '#ffffff', 0.3), Stuff.Snow, [b.x + b.w / 2, -b.y - 12.4, FRONT - 3]);
    for (let x = b.x + 20; x < b.x + b.w - 10; x += 38) {
      if (hash(x, 8) < 0.45) continue;
      const h = 20 + hash(x, 9) * 48;
      m.put(new THREE.ConeGeometry(4 + hash(x, 3) * 3, h, 6), '#bfe6fb', Stuff.Ice, [x + hash(x, 6) * 20, -b.y - 22 - h / 2, FRONT + 6], [Math.PI, 0, 0]);
    }
  }

  /** A part that moves or comes and goes; made on first use and hidden unless placed again. */
  part(key: string, make: (m: Mass) => void, x: number, y: number, z = 0, roll = 0, size = 1): void {
    let o = this.movers.get(key);
    if (!o) {
      const m = new Mass();
      make(m);
      o = new THREE.Mesh(m.geometry(), this.mat);
      this.movers.set(key, o);
      this.scene.add(o);
    }
    o.visible = true;
    o.position.set(x, -y, z);
    o.rotation.z = -roll;
    o.scale.setScalar(size);
  }

  hide(key: string): void {
    const o = this.movers.get(key);
    if (o) o.visible = false;
  }

  /** Looks at what the game's canvas shows. `slide` moves the land for games without a camera of their own. */
  draw(ctx: CanvasRenderingContext2D, time: number, slide = 0): boolean {
    if (!this.stage.ok) return false;
    this.stage.match();
    const at = aim(this.camera, ctx, this.stage, 6200);
    if (this.loop) this.camera.position.x = at.w / 2 + at.x + (((slide % this.loop) + this.loop) % this.loop);
    this.mat.uniforms.time.value = time;
    this.sky.set(time, this.moon ? 0.13 : 0.5 + 70 / at.h, (this.loop ? slide : at.x) * 0.0011);
    for (const o of this.movers.values()) o.visible = false;
    this.figures.begin();
    return true;
  }

  finish(): void {
    this.stage.render(this.scene, this.camera);
    this.figures.finish();
  }

  tooSlow(ms: number): boolean {
    return this.stage.tooSlow(ms);
  }

  dispose(): void {
    scrap(this.scene);
    this.stage.dispose();
  }
}
