import * as THREE from 'three';
import type { CharacterRig, HeroLook, Limb } from '../lib/characterArt';
import type { FoeRole } from '../lib/foeArt';
import { SolidStage } from './stage';

/** Heroes and impostors as solid, softly lit bodies that follow the same poses as the drawn ones. */

export interface FigureSpec { look?: HeroLook | null; foe?: { body: string; accent: string; boss: boolean; seed: number; role?: FoeRole } }

const SPAN = 200;
const YAW = 0.66;
const INK = 0x0b1222;

const hex = (c: string): THREE.Color => new THREE.Color(c);
export const mix = (a: string, b: string, t: number): string => `#${hex(a).lerp(hex(b), t).getHexString()}`;
export const rnd = (i: number, s = 0): number => {
  const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

let ramp: THREE.DataTexture | null = null;
/** Shade, half light and full light with soft steps between them. */
function lightRamp(): THREE.DataTexture {
  if (ramp) return ramp;
  const n = 32;
  const data = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const s = (a: number, b: number) => THREE.MathUtils.smoothstep(t, a, b);
    const v = 74 + s(0.3, 0.52) * 100 + s(0.6, 0.86) * 81;
    data.set([v, v, v, 255], i * 4);
  }
  ramp = new THREE.DataTexture(data, n, 1);
  ramp.magFilter = ramp.minFilter = THREE.LinearFilter;
  ramp.needsUpdate = true;
  return ramp;
}

const outlineMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: { ink: { value: new THREE.Color(INK) } },
  vertexShader: `void main(){vec4 q=vec4(position,1.);vec3 n=normal;
#ifdef USE_INSTANCING
q=instanceMatrix*q;n=mat3(instanceMatrix)*n;
#endif
float big=length(modelViewMatrix[1].xyz);vec4 e=modelViewMatrix*q;vec3 v=normalize(mat3(modelViewMatrix)*n);float l=length(v.xy);if(l>.0001)e.xy+=v.xy/l*1.45*big*min(1.,l*3.);
vec4 p=projectionMatrix*e;
#ifdef USE_INSTANCING
e.z-=34.*big;vec4 far=projectionMatrix*e;p.z=far.z/far.w*p.w;
#endif
gl_Position=p;}`,
  fragmentShader: 'uniform vec3 ink;void main(){gl_FragColor=vec4(ink,1.);}',
});
const flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

type Pt = { x: number; y: number };

/** Builds one body out of parts; materials are shared by colour. */
export class Kit {
  private mats = new Map<string, THREE.Material>();

  /** One material for a whole fused part; its colours travel with the shape. */
  coat(shine: number): THREE.Material {
    const m = this.skin('#ffffff', shine, true);
    m.side = THREE.DoubleSide;
    return m;
  }
  skin(color: string, shine = 0, mixed = false): THREE.Material {
    const key = `${color}:${shine}:${mixed}`;
    let m = this.mats.get(key);
    if (!m) {
      const toon = new THREE.MeshToonMaterial({ color: hex(color), gradientMap: lightRamp(), vertexColors: mixed });
      toon.userData.shine = shine;
      toon.onBeforeCompile = (s) => {
        // A cool edge of light, and a highlight for wet or polished things
        s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float edge=1.-abs(dot(normalize(vViewPosition),normal));
outgoingLight+=vec3(.5,.72,1.)*smoothstep(.62,.95,edge)*max(0.,normal.y*.6+.55)*.3;
outgoingLight+=vec3(1.)*pow(max(0.,dot(normal,normalize(vec3(.45,.62,.64)))),46.)*${shine.toFixed(2)};
#include <opaque_fragment>`);
      };
      toon.customProgramCacheKey = () => `solid${shine}`;
      m = toon;
      this.mats.set(key, m);
    }
    return m;
  }
  glow(color: string): THREE.Material {
    let m = this.mats.get(`glow:${color}`);
    if (!m) this.mats.set(`glow:${color}`, (m = new THREE.MeshBasicMaterial({ color: hex(color) })));
    return m;
  }
  add(to: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, at: [number, number, number] = [0, 0, 0], size: [number, number, number] = [1, 1, 1], turn: [number, number, number] = [0, 0, 0], ink = true): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...at);
    m.scale.set(...size);
    m.rotation.set(...turn);
    if (ink) m.add(new THREE.Mesh(geo, outlineMat));
    to.add(m);
    return m;
  }
  ball(to: THREE.Object3D, mat: THREE.Material, at: [number, number, number], size: [number, number, number], ink = true, turn?: [number, number, number]): THREE.Mesh {
    return this.add(to, BALL, mat, at, size, turn, ink);
  }
}
const BALL = new THREE.SphereGeometry(1, 28, 20);
const LEAF = (() => {
  // A flat, pointed lock of hair that curls outward at its tip
  const g = new THREE.ConeGeometry(1, 1, 5, 3);
  g.translate(0, 0.5, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * 0.5 + p.getY(i) ** 2 * 0.24);
  g.computeVertexNormals();
  return g;
})();
export const capsule = (len: number, r0: number, r1: number): THREE.BufferGeometry => {
  // Hangs from its first joint; wider at the top than the bottom
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 8; i++) pts.push(new THREE.Vector2(Math.sin((i / 8) * Math.PI * 0.5) * r1, -len - Math.cos((i / 8) * Math.PI * 0.5) * r1));
  for (let i = 0; i <= 8; i++) pts.push(new THREE.Vector2(Math.cos((i / 8) * Math.PI * 0.5) * r0, Math.sin((i / 8) * Math.PI * 0.5) * r0));
  pts[pts.length - 1].x = 0;
  return new THREE.LatheGeometry(pts, 20);
};
export const lathe = (pts: [number, number][], n = 28): THREE.BufferGeometry => new THREE.LatheGeometry(new THREE.CatmullRomCurve3(pts.map(([r, y]) => new THREE.Vector3(r, y, 0))).getPoints(26).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), n);
const arc = (r: number, tube: number, sweep: number): THREE.BufferGeometry => new THREE.TorusGeometry(r, tube, 8, 22, sweep);

/** Locks of fur laid like roof tiles over a surface. `at` gives a point and its outward direction. */
export function fur(to: THREE.Object3D, mat: THREE.Material, count: number, at: (i: number) => { p: THREE.Vector3; n: THREE.Vector3; len: number; flow?: THREE.Vector3 } | null, light: string, dark: string): void {
  const mesh = new THREE.InstancedMesh(LEAF, mat, count);
  const line = new THREE.InstancedMesh(LEAF, outlineMat, count);
  const o = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  const basis = new THREE.Matrix4();
  let n = 0;
  for (let i = 0; i < count; i++) {
    const s = at(i);
    if (!s) continue;
    const flow = (s.flow ?? new THREE.Vector3(0, -1, 0)).clone();
    const y = flow.addScaledVector(s.n, 0.42 - flow.dot(s.n)).normalize();
    const x = new THREE.Vector3().crossVectors(y, s.n).normalize();
    if (!x.lengthSq()) x.copy(up);
    const z = new THREE.Vector3().crossVectors(x, y);
    basis.makeBasis(x, y, z);
    o.quaternion.setFromRotationMatrix(basis);
    o.position.copy(s.p);
    o.rotateY((rnd(i, 4) - 0.5) * 0.7);
    o.scale.set(s.len * 0.5, s.len, s.len * 0.3);
    o.updateMatrix();
    mesh.setMatrixAt(n, o.matrix);
    line.setMatrixAt(n, o.matrix);
    mesh.setColorAt(n, hex(light).lerp(hex(dark), rnd(i, 9) ** 2 * 0.75 + (s.n.y < -0.2 ? 0.35 : 0)));
    n += 1;
  }
  mesh.count = line.count = n;
  to.add(mesh, line);
}
/** Even spread of points over a stretched ball. */
const onBall = (i: number, n: number, r: [number, number, number], c: [number, number, number]) => {
  const y = 1 - ((i + 0.5) / n) * 2;
  const a = i * 2.39996 + rnd(i) * 0.3;
  const q = Math.sqrt(1 - y * y);
  const d = new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q);
  return { p: new THREE.Vector3(d.x * r[0] + c[0], d.y * r[1] + c[1], d.z * r[2] + c[2]), n: new THREE.Vector3(d.x / r[0], d.y / r[1], d.z / r[2]).normalize() };
};

export const live = <T extends THREE.Object3D>(o: T): T => {
  o.userData.live = true;
  return o;
};
/** Fuses everything that never moves inside a part, so each part is painted in a few strokes. */
export function fuse(part: THREE.Object3D, skin: (shine: number) => THREE.Material, glow: THREE.Material): void {
  part.updateMatrixWorld(true);
  const home = part.matrixWorld.clone().invert();
  const sets = new Map<THREE.Material, { pos: number[]; nor: number[]; col: number[] }>();
  const gone: THREE.Mesh[] = [];
  const walk = (o: THREE.Object3D) => {
    for (const c of o.children) {
      if (c.userData.live) continue;
      walk(c);
      const m = c as THREE.Mesh;
      if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh) continue;
      const mat = m.material as THREE.Material & { color?: THREE.Color };
      const to = mat === outlineMat ? outlineMat : mat.type === 'MeshToonMaterial' ? skin(mat.userData.shine ?? 0) : glow;
      const set = sets.get(to) ?? { pos: [], nor: [], col: [] };
      sets.set(to, set);
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(home, m.matrixWorld));
      const p = g.attributes.position.array;
      const n = g.attributes.normal.array;
      for (let i = 0; i < p.length; i++) {
        set.pos.push(p[i]);
        set.nor.push(n[i]);
      }
      const k = mat.color ?? new THREE.Color(INK);
      for (let i = 0; i < p.length; i += 3) set.col.push(k.r, k.g, k.b);
      g.dispose();
      gone.push(m);
    }
  };
  walk(part);
  for (const m of gone) m.removeFromParent();
  for (const [mat, set] of sets) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(set.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(set.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(set.col, 3));
    part.add(new THREE.Mesh(g, mat));
  }
}

interface Joint { a: THREE.Group; b: THREE.Group; end: THREE.Group; z: number }

export class Figure {
  readonly root = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
  readonly arms: Joint[];
  readonly legs: Joint[];
  private readonly lids: THREE.Object3D[] = [];
  private readonly loose: { o: THREE.Object3D; k: number }[] = [];
  private readonly waves: ((t: number) => void)[] = [];
  private readonly k = new Kit();

  constructor(spec: FigureSpec, held?: (k: Kit, hand: THREE.Group) => void) {
    const { look, foe } = spec;
    const joint = (z: number): Joint => {
      const j = { a: new THREE.Group(), b: new THREE.Group(), end: new THREE.Group(), z };
      this.root.add(j.a, j.b, j.end);
      return j;
    };
    // Far side first, then near
    this.arms = [joint(-13), joint(13)];
    this.legs = [joint(-6.5), joint(6.5)];
    this.root.add(this.torso, this.head);
    if (look) this.hero(look);
    else if (foe) {
      if (!foe.role || foe.role === 'impostor') this.impostor(foe);
      else if (foe.role === 'knight') this.knight(foe);
      else this.guard(foe, foe.role);
    }
    held?.(this.k, this.arms[1].end);
    // Limbs keep few finishes: matte or polished
    const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
    const finish = (shine: number) => this.k.coat(shine > 0.25 ? 0.45 : 0.1);
    const parts: THREE.Object3D[] = [this.torso, this.head, ...this.loose.map((l) => l.o), ...this.lids];
    for (const j of [...this.arms, ...this.legs]) parts.push(j.a, j.b, j.end);
    for (const l of this.loose) live(l.o);
    for (const l of this.lids) live(l);
    for (const p of parts) fuse(p, finish, glow);
  }

  private limbs(arm: { color: string; r: [number, number, number]; shine?: number }, leg: { color: string; r: [number, number, number]; shine?: number }, hand: string, foot: { color: string; kind: 'bare' | 'boot' | 'block' }, coat?: { light: string; dark: string }): void {
    const { k } = this;
    const wrap = (g: THREE.Group, len: number, r: number, seed: number) => {
      if (!coat) return;
      fur(g, k.skin('#ffffff'), 46, (i) => {
        const y = -((i + 0.5) / 46) * (len + 3);
        const a = i * 2.4 + rnd(i, seed);
        const n = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
        return { p: n.clone().multiplyScalar(r * 0.86).setY(y), n, len: 9 + rnd(i, seed + 2) * 4 };
      }, coat.light, coat.dark);
    };
    this.arms.forEach((j, i) => {
      k.add(j.a, capsule(18.5, arm.r[0], arm.r[1]), k.skin(arm.color, arm.shine));
      k.add(j.b, capsule(18.5, arm.r[1], arm.r[2]), k.skin(arm.color, arm.shine));
      wrap(j.a, 18.5, arm.r[0], i);
      wrap(j.b, 15, arm.r[1], i + 5);
      const m = k.skin(hand, 0.12);
      k.ball(j.end, m, [0, -3, 0], [6.4, 7, 5.6]);
      k.ball(j.end, m, [3.6, -1.5, 4], [2.6, 4.4, 2.6], true, [0.3, 0, 0.7]);
      for (let f = 0; f < 3; f++) k.ball(j.end, m, [5.2 - f * 0.6, -4.2 - f * 2.4, 2 - f * 2], [2.5, 2, 2.2], true);
    });
    this.legs.forEach((j, i) => {
      k.add(j.a, capsule(20, leg.r[0], leg.r[1]), k.skin(leg.color, leg.shine));
      k.add(j.b, capsule(18, leg.r[1], leg.r[2]), k.skin(leg.color, leg.shine));
      wrap(j.a, 20, leg.r[0], i + 11);
      wrap(j.b, 15, leg.r[1], i + 17);
      const m = k.skin(foot.color, foot.kind === 'bare' ? 0.12 : 0.2);
      if (foot.kind === 'block') {
        k.add(j.end, new THREE.BoxGeometry(21, 9, 12), m, [4, -0.6, 0]);
        k.add(j.end, new THREE.BoxGeometry(21.4, 1.8, 12.4), k.glow('#22d3ee'), [4, -3.4, 0], undefined, undefined, false);
      } else {
        const boot = foot.kind === 'boot';
        k.ball(j.end, m, [3.6, -0.4, 0], [boot ? 11 : 9.6, boot ? 6.6 : 5, boot ? 7 : 6.2]);
        if (boot) {
          k.add(j.end, new THREE.CylinderGeometry(7.2, 7.4, 9, 18), m, [-1, 6, 0]);
          k.add(j.end, new THREE.BoxGeometry(20, 2.6, 12), k.skin('#141a26'), [3, -4.4, 0]);
        } else for (let f = 0; f < 3; f++) k.ball(j.end, m, [11, -1.8, 3.6 - f * 3.6], [3.2, 2.9, 2.3]);
      }
    });
  }

  private eye(x: number, y: number, z: number, r: number, o: { lid?: string; half?: number; iris?: string } = {}): void {
    const { k, head } = this;
    const g = new THREE.Group();
    g.position.set(x, y, z);
    head.add(g);
    k.ball(g, k.glow('#fbfdff'), [0, 0, 0], [r, r, r * 0.62]);
    if (o.iris) k.ball(g, k.glow(o.iris), [0.4, -0.3, r * 0.4], [r * 0.66, r * 0.66, r * 0.3], false);
    k.ball(g, k.glow('#0b1020'), [r * 0.12, -r * 0.08, r * 0.47], [r * 0.44, r * 0.5, r * 0.26], false);
    k.ball(g, k.glow('#ffffff'), [r * 0.3, r * 0.22, r * 0.72], [r * 0.15, r * 0.15, r * 0.1], false);
    const lid = new THREE.Group();
    const shell = k.add(lid, new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), k.skin(o.lid ?? '#ffffff'), [0, 0, 0], [r * 1.12, r * 1.12, r * 0.86]);
    shell.rotation.x = 0;
    lid.rotation.x = o.lid ? (o.half ?? 0.3) : -1.2;
    lid.userData.open = lid.rotation.x;
    if (!o.lid) lid.visible = false;
    g.add(lid);
    this.lids.push(lid);
  }
  private smile(y: number, z: number, r: number, wide: number, color = '#101629', tube = 0.9): THREE.Mesh {
    return this.k.add(this.head, arc(r, tube, wide), this.k.glow(color), [0, y, z], [1, 1, 1], [0, 0, -Math.PI / 2 - wide / 2], false);
  }

  private body(pts: [number, number][], color: string, flat = 0.86, shine = 0.05): THREE.Mesh {
    return this.k.add(this.torso, lathe(pts), this.k.skin(color, shine), [0, 0, 0], [1, 1, flat]);
  }

  private hero(look: HeroLook): void {
    const { k, torso, head } = this;
    const fat = look.species === 'walrus' || look.species === 'whale';
    const w = fat ? 19 : look.species === 'yeti' ? 16.5 : 14;
    const shape: [number, number][] = [[0, -9], [w * 0.62, -7], [w * 0.95, 0], [w * 1.04, 10], [w * 0.96, 22], [w * 0.8, 33], [w * 0.42, 40], [0, 42]];
    const limb = (color: string, slim = 1, shine = 0.16) => ({ color, r: [7 * slim, 6 * slim, 5.2 * slim] as [number, number, number], shine });
    const leg = (color: string, slim = 1, shine = 0.16) => ({ color, r: [8.6 * slim, 7 * slim, 6 * slim] as [number, number, number], shine });

    if (look.species === 'yeti') {
      const coat = { light: look.fur, dark: look.furShadow };
      this.body(shape, look.fur);
      fur(torso, k.skin('#ffffff'), 150, (i) => {
        const s = onBall(i, 150, [w * 1.02, 24, w * 0.9], [0, 15, 0]);
        if (look.outfitId && look.outfitId !== 'outfit_none' && s.p.y > 3) return null;
        return { ...s, len: 10 + rnd(i, 3) * 5 };
      }, coat.light, coat.dark);
      this.limbs({ color: look.fur, r: [7.4, 6.6, 5.6] }, { color: look.fur, r: [9, 7.6, 6.6] }, look.skin, { color: look.skin, kind: 'bare' }, coat);
      // Face set into a thick mane
      const deep = mix(look.skin, '#0b1c3c', 0.3);
      const pale = mix(look.skin, '#ffffff', 0.2);
      k.ball(head, k.skin(look.fur), [0, 1, -2], [22, 23, 20]);
      fur(head, k.skin('#ffffff'), 190, (i) => {
        const s = onBall(i, 190, [22, 23.5, 20], [0, 1, -2]);
        if (s.p.z > 9 && Math.abs(s.p.x) < 17 && s.p.y < 17) return null;
        const flow = new THREE.Vector3(s.p.x * 0.05, s.p.y > 12 ? 0.9 : -1, s.p.y > 12 ? 0.1 : -0.35);
        return { ...s, len: (s.p.y > 14 ? 9 : 11) + rnd(i, 3) * 5, flow };
      }, coat.light, coat.dark);
      k.ball(head, k.skin(look.skin, 0.08), [0, 1, 8], [18, 18, 13]);
      for (const s of [-1, 1]) {
        k.ball(head, k.skin(look.skin), [s * 22, 3, 0], [4, 7, 5.4]);
        k.ball(head, k.skin(deep), [s * 23.6, 3, 2.2], [2.2, 4.4, 3], false);
        k.ball(head, k.skin(deep), [s * 7.6, 11.6, 17.4], [8.4, 3, 4.6], true, [0, s * 0.3, s * -0.14]);
        this.eye(s * 7.4, 5, 17.6, 6.3, { lid: look.skin, half: 0.34 });
        k.ball(head, k.skin(deep), [s * 2.2, -1.2, 23.4], [1.5, 1.2, 1.2], false);
      }
      k.ball(head, k.skin(look.skin), [0, 0.6, 20], [5.2, 4, 4.4]);
      k.ball(head, k.skin(pale, 0.06), [0, -6.2, 16.6], [15.6, 5.2, 9]);
      k.ball(head, k.skin(mix(look.skin, '#0b1c3c', 0.12), 0.06), [0, -11.8, 14.6], [14.4, 4.8, 8.6]);
    } else if (look.species === 'walrus') {
      const dark = mix(look.skin, '#06363a', 0.35);
      this.body(shape, look.skin);
      this.limbs(limb(look.skin, 1.12), leg(look.skin, 1.16), look.skin, { color: dark, kind: 'bare' });
      k.ball(head, k.skin(look.skin, 0.14), [0, 0, 0], [22, 23, 20]);
      for (const s of [-1, 1]) {
        k.ball(head, k.skin(mix(look.skin, '#ffffff', 0.24)), [s * 7, -6.5, 17], [8.6, 7.4, 7.4]);
        k.add(head, new THREE.ConeGeometry(2.6, 19, 14), k.skin('#fff4dc', 0.3), [s * 6, -19, 18], [1, 1, 1], [Math.PI, 0, s * 0.06]);
        for (let i = 0; i < 3; i++) k.add(head, new THREE.CylinderGeometry(0.35, 0.35, 13, 5), k.glow('#0b1222'), [s * 17, -5 - i * 2.6, 20], [1, 1, 1], [0, 0, Math.PI / 2 + s * (0.12 - i * 0.16)], false);
        k.ball(head, k.glow('#e8fbff'), [s * 7, 6.4, 21.4], [3.6, 3.6, 1.2], false);
        k.ball(head, k.glow('#0b1222'), [s * 7 + 0.5, 6.2, 22.5], [1.8, 1.9, 0.8], false);
      }
      k.ball(head, k.skin('#1a2436', 0.5), [0, -1.4, 24], [4, 2.8, 2.6]);
      const glass = new THREE.CapsuleGeometry(7.6, 17, 8, 18);
      k.add(head, glass, k.skin('#e6fff9', 0.2), [0, 6.6, 14], [1, 1, 0.86], [0, 0, Math.PI / 2]);
      k.add(head, glass, k.skin('#155e75', 0.9), [0, 6.6, 16.4], [0.84, 0.9, 0.7], [0, 0, Math.PI / 2], false);
      k.add(head, new THREE.TorusGeometry(21, 2.4, 8, 30), k.skin('#1a2436'), [0, 6.6, -1], [1.06, 0.98, 1.6], [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 4; i++) k.add(head, new THREE.ConeGeometry(3.4, 13, 8), k.skin(look.accent), [0, 23 + (i === 1 ? 2 : 0), 9 - i * 6], [0.7, 1, 1], [-0.25 + i * -0.2, 0, 0]);
    } else if (look.species === 'squid') {
      this.body(shape, look.skin);
      this.limbs(limb(look.skin, 0.94, 0.3), leg(look.skin, 0.92, 0.3), look.skin, { color: look.skin, kind: 'bare' });
      k.add(head, lathe([[0, -17], [13, -15], [20, -5], [21, 6], [17, 21], [9, 34], [0, 42]]), k.skin(look.skin, 0.34));
      for (const s of [-1, 1]) k.ball(head, k.skin(mix(look.skin, '#ffffff', 0.12)), [s * 20, 17, -2], [8, 9, 3], true, [0, 0, s * -0.5]);
      k.ball(head, k.skin('#fff5f7'), [0, 0, 10], [17, 15, 11]);
      k.ball(head, k.skin(look.skin, 0.2), [0, -1.5, 12.4], [13.6, 13, 10], false);
      this.eye(0, 3.5, 20, 9.2, { iris: mix(look.skin, '#3b0415', 0.35) });
      this.smile(-6.8, 22, 3.6, 1.7);
      for (let i = 0; i < 6; i++) k.ball(head, k.skin(mix(look.skin, '#ffffff', 0.45)), [-9 + rnd(i) * 18, 17 + rnd(i, 1) * 9, 13 - rnd(i, 1) * 7], [1.3, 1.3, 1], false);
      for (let i = 0; i < 5; i++) {
        const t = k.add(torso, capsule(15, 3.4, 1.4), k.skin(look.skin, 0.2), [-9 + i * 1.5, 0, -10 + i * 5], [1, 1, 1], [0, 0, -0.5]);
        this.loose.push({ o: t, k: 0.4 });
      }
    } else if (look.species === 'droplet') {
      this.body(shape, look.skin, 0.86, 0.3);
      this.limbs(limb(look.skin, 0.9, 0.34), leg(look.skin, 0.9, 0.34), look.skin, { color: look.skin, kind: 'bare' });
      k.add(head, lathe([[0, -21], [13, -18.5], [21, -8], [22, 3], [17, 16], [8, 29], [2.4, 40], [0, 44]]), k.skin(look.skin, 0.7));
      for (const s of [-1, 1]) {
        this.eye(s * 7.6, 1, 19, 6.2);
        k.ball(head, k.skin('#ff9fbf'), [s * 13.4, -7, 15.6], [3.2, 1.7, 1.2], false, [0, s * 0.6, 0]);
      }
      this.smile(-5.4, 21, 4.6, 1.9);
      k.ball(head, k.glow('#f2fbff'), [-9, 13, 13.4], [2.2, 4.6, 1], false, [0, -0.4, -0.5]);
    } else if (look.species === 'whale') {
      this.body(shape, look.skin, 0.9, 0.16);
      const belly = mix(look.skin, '#e8fff4', 0.62);
      k.ball(torso, k.skin(belly), [0, 13, 9], [12.5, 18, 9], false);
      this.limbs(limb(look.skin, 1.1), leg(look.skin, 1.16), look.skin, { color: mix(look.skin, '#02120d', 0.25), kind: 'bare' });
      k.ball(head, k.skin(look.skin, 0.24), [0, 2, 0], [24, 24, 22]);
      k.ball(head, k.skin(belly), [0, -9, 8], [19.4, 11.5, 14.6]);
      this.smile(-1, 22.4, 13, 1.9, '#07130f', 1.2).scale.set(1, 0.7, 1);
      for (const s of [-1, 1]) {
        this.eye(s * 9, 7.4, 19, 5.2, { lid: look.skin, half: 0.36 });
        k.ball(head, k.skin(mix(look.skin, '#02120d', 0.35)), [s * 9, 13.6, 18], [5.6, 1.6, 2.4], false, [0, 0, s * -0.16]);
        k.ball(torso, k.skin(look.skin), [-28, 9, s * 7], [5, 2, 9], true, [0, s * 0.6, 0]);
      }
      for (let i = 0; i < 5; i++) k.ball(head, k.glow(mix(look.accent, '#ffffff', 0.2)), [-14 + i * 2.4, 14 + rnd(i) * 7, 9 - i * 1.4], [1.5, 1.5, 1.1], false);
      const tail = new THREE.Group();
      torso.add(tail);
      k.add(tail, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-9, 0, 0], [-19, -2, 0], [-26, 3, 0], [-28, 12, 0]].map((p) => new THREE.Vector3(...p))), 18, 5.4, 12), k.skin(look.skin, 0.2));
    } else if (look.species === 'fish') {
      this.body(shape, look.skin, 0.8, 0.3);
      k.ball(torso, k.skin('#eef8ff'), [0, 13, 7], [9.6, 18, 7], false);
      this.limbs(limb(look.skin, 0.9, 0.3), leg(look.skin, 0.9, 0.3), look.skin, { color: mix(look.skin, '#0b2447', 0.25), kind: 'bare' });
      k.ball(head, k.skin(look.skin, 0.34), [0, 0, 0], [20, 22, 21]);
      const fin = mix(look.skin, '#0b2a5a', 0.42);
      for (let i = 0; i < 3; i++) k.add(head, new THREE.ConeGeometry(5, 19 - i * 3, 8), k.skin(fin, 0.2), [0, 24 - i * 2.5, 4 - i * 8], [0.35, 1, 1], [-0.2 - i * 0.4, 0, 0]);
      for (const s of [-1, 1]) {
        this.eye(s * 7.6, 6.5, 18, 7.6, { lid: look.skin, half: 0.28 });
        for (let i = 0; i < 3; i++) k.add(head, new THREE.ConeGeometry(3.4, 13, 6), k.skin(fin), [s * 21, -1 - i * 4, -5], [1, 1, 0.35], [0, s * 0.4, s * (-1.2 - i * 0.35)]);
      }
      k.ball(head, k.skin('#f0644a', 0.5), [0, -7, 20], [10, 3.2, 5]);
      k.ball(head, k.skin('#d9452f', 0.4), [0, -11, 18.6], [8.8, 3, 5]);
      for (const s of [-1, 1]) this.loose.push({ o: k.add(torso, new THREE.ConeGeometry(7, 18, 8), k.skin(fin), [-20, 4 + s * 7, 0], [1, 1, 0.3], [0, 0, Math.PI / 2 + s * 0.7 + Math.PI]), k: 0.2 });
    } else if (look.species === 'robot') {
      const steel = '#c3cbe0';
      const iron = '#3b475c';
      k.add(torso, lathe([[0, 6], [11, 7], [14.5, 14], [16.5, 27], [12, 36], [0, 38]], 8), k.skin(steel, 0.5), [0, 0, 0], [1, 1, 0.84], [0, Math.PI / 8, 0]);
      k.add(torso, new THREE.CylinderGeometry(9.5, 11, 13, 16), k.skin(iron, 0.3), [0, 1, 0]);
      k.add(torso, new THREE.TorusGeometry(5, 1.7, 10, 24), k.skin('#1f2a3c', 0.4), [0, 23, 12.6]);
      k.ball(torso, k.glow('#67e8f9'), [0, 23, 12.6], [3.8, 3.8, 1.6], false);
      this.limbs(limb(steel, 0.86, 0.5), leg(steel, 0.86, 0.5), iron, { color: steel, kind: 'block' });
      for (const j of [...this.arms, ...this.legs]) k.ball(j.b, k.skin(iron, 0.4), [0, 0, 0], [6.6, 6.6, 7.2]);
      const box = new THREE.BoxGeometry(42, 35, 32, 6, 6, 6);
      const p = box.attributes.position;
      const v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        // Corners rounded by easing each point towards a ball
        v.set(p.getX(i) / 21, p.getY(i) / 17.5, p.getZ(i) / 16);
        const l = (Math.abs(v.x) ** 6 + Math.abs(v.y) ** 6 + Math.abs(v.z) ** 6) ** (1 / 6);
        p.setXYZ(i, (v.x / l) * 21, (v.y / l) * 17.5, (v.z / l) * 16);
      }
      box.computeVertexNormals();
      k.add(head, box, k.skin(steel, 0.5));
      k.add(head, box, k.skin('#0a1322', 0.6), [1, -0.4, 5.2], [0.78, 0.72, 0.76]);
      for (const s of [-1, 1]) {
        k.add(head, new THREE.CapsuleGeometry(1.9, 6, 4, 8), k.glow('#8bf3ff'), [s * 6, 0.6, 17.6], [1, 1, 0.5], undefined, false);
        k.add(head, new THREE.CylinderGeometry(7, 7, 4, 20), k.skin(iron, 0.3), [s * 22, 0, 0], [1, 1, 1], [0, 0, Math.PI / 2]);
      }
      this.smile(-4.4, 17.6, 3, 1.6, '#8bf3ff', 0.7);
      k.add(head, new THREE.CylinderGeometry(0.9, 0.9, 13, 8), k.skin(iron), [-8, 23, 0]);
      k.ball(head, k.glow('#38bdf8'), [-8, 30.5, 0], [3, 3, 3]);
    } else {
      // The pearl warden: a face in the shade between two fluted valves
      const plate = '#b9b6d2';
      const trim = '#f3b6a6';
      this.body(shape, look.skin);
      this.limbs(limb(look.skin, 0.95), { ...leg(plate, 1.02), shine: 0.3 }, look.skin, { color: trim, kind: 'bare' });
      const valve = (to: THREE.Object3D, at: [number, number, number], size: number, tip: number, sweep = 0.5) => {
        const g = new THREE.SphereGeometry(1, 72, 14, 0, Math.PI * 2, 0, Math.PI * sweep);
        const q = g.attributes.position;
        for (let i = 0; i < q.count; i++) {
          const a = Math.atan2(q.getZ(i), q.getX(i));
          const f = 1 + Math.cos(a * 14) * 0.055 * Math.hypot(q.getX(i), q.getZ(i));
          q.setXYZ(i, q.getX(i) * f, q.getY(i), q.getZ(i) * f);
        }
        g.computeVertexNormals();
        k.add(to, g, k.skin(plate, 0.3), at, [size, size * 0.86, size], [tip, 0, 0]);
        k.add(to, new THREE.TorusGeometry(size * 0.99, 1.4, 8, 60), k.skin(trim), at, [1, 1, 1], [Math.PI / 2 + tip, 0, 0]);
      };
      k.ball(head, k.skin('#232a5c', 0.12), [0, 0, 0], [19, 17, 18]);
      valve(head, [0, 8, -1], 23, -0.16);
      valve(head, [0, -8, -1], 19.5, Math.PI + 0.1);
      valve(torso, [-13, 20, -2], 15, 0, 0.5);
      for (const s of [-1, 1]) {
        this.eye(s * 7, 0.6, 17, 5.4, { lid: '#232a5c', half: 0.2 });
        k.add(head, new THREE.ConeGeometry(5, 11, 10), k.skin(plate), [s * 14, 25, -2], [1, 1, 0.6], [0, 0, s * -0.3]);
        const plateArm = this.arms[s > 0 ? 1 : 0].b;
        k.ball(plateArm, k.skin(plate, 0.3), [0, -8, 0], [8, 10, 7.6]);
      }
    }
    this.clothes(look, w);
  }

  private clothes(look: HeroLook, w: number): void {
    const { k, torso, head } = this;
    const id = look.outfitId;
    const color = look.outfitColor;
    if (id && id !== 'outfit_none') {
      const vest = lathe([[w * 1.13, 1], [w * 1.2, 10], [w * 1.12, 22], [w * 0.95, 33], [w * 0.62, 39]]);
      const cloth = k.skin(color, 0.04);
      (cloth as THREE.MeshToonMaterial).side = THREE.DoubleSide;
      k.add(torso, vest, cloth, [0, 0, 0], [1, 1, 0.92]);
      const trim = k.skin(mix(color, '#050b1c', 0.38));
      k.add(torso, new THREE.TorusGeometry(w * 1.12, 1.9, 8, 30), trim, [0, 1.6, 0], [1, 0.92, 1], [Math.PI / 2, 0, 0]);
      if (id === 'outfit_parka') {
        k.add(torso, new THREE.TorusGeometry(w * 0.76, 5, 10, 24), k.skin('#f7efdc'), [0, 37, 0], [1, 0.95, 1], [Math.PI / 2, 0, 0]);
        k.add(torso, new THREE.BoxGeometry(2, 32, 2), k.skin('#fde68a'), [0, 18, w * 1.06], undefined, undefined, false);
      } else if (id === 'outfit_astronaut') {
        k.add(torso, new THREE.BoxGeometry(13, 9, 3), k.skin('#1f2a44', 0.4), [0, 23, w * 0.96]);
        k.ball(torso, k.glow('#38bdf8'), [-3, 23, w * 0.96 + 2], [1.6, 1.6, 0.8], false);
        k.ball(torso, k.glow('#f87171'), [3, 23, w * 0.96 + 2], [1.6, 1.6, 0.8], false);
      } else if (id === 'outfit_cyber' || id === 'outfit_jersey') {
        for (const y of id === 'outfit_cyber' ? [9, 25] : [16]) k.add(torso, new THREE.TorusGeometry(w * (y > 20 ? 1.1 : 1.21), id === 'outfit_cyber' ? 0.9 : 2.4, 8, 30), id === 'outfit_cyber' ? k.glow('#67e8f9') : k.skin('#ffffff'), [0, y, 0], [1, 0.92, 1], [Math.PI / 2, 0, 0], false);
      } else {
        // The drop on the chest
        const drop = lathe([[0, -4], [3.6, -2.4], [3.9, 0.4], [1.8, 4], [0, 7]], 16);
        k.add(torso, drop, k.glow('#f6fbff'), [0, 19, w * 1.02], [1, 1, 0.3], undefined, false);
        k.add(torso, new THREE.TorusGeometry(w * 0.72, 3.8, 10, 24), trim, [0, 37, -1], [1, 0.95, 1], [Math.PI / 2 - 0.15, 0, 0]);
      }
      if (id !== 'outfit_jersey') {
        const pack = new THREE.CapsuleGeometry(8, 13, 6, 16);
        k.add(torso, pack, k.skin(mix(color, look.accent, 0.35)), [0, 20, -w * 1.02], [1, 1, 0.72]);
        k.ball(torso, trim, [0, 14, -w * 1.02 - 5], [5, 5, 2]);
      }
    }
    if (look.scarfId && look.scarfId !== 'scarf_none') {
      const m = k.skin(look.scarfColor);
      k.add(torso, new THREE.TorusGeometry(11, 5, 12, 26), m, [0, 39, 0], [1.05, 1, 1.05], [Math.PI / 2, 0, 0]);
      const tail = new THREE.Group();
      tail.position.set(-9, 38, -5);
      torso.add(tail);
      k.add(tail, capsule(21, 4.6, 6), m, [0, 0, 0], [1, 1, 0.4], [0, 0.5, -0.9]);
      this.loose.push({ o: tail, k: 1 });
    }
    const hat = new THREE.Group();
    const tall = { yeti: 19, walrus: 17, squid: 17, droplet: 15, whale: 21, fish: 16, robot: 17 }[look.species as string] ?? 19;
    hat.position.set(0, tall, 0);
    head.add(hat);
    const cap = (r: number, h: number, m: THREE.Material, y = 0) => k.add(hat, new THREE.SphereGeometry(1, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2), m, [0, y, 0], [r, h, r]);
    const ring = (r: number, t: number, m: THREE.Material, y = 0, ink = true) => k.add(hat, new THREE.TorusGeometry(r, t, 12, 32), m, [0, y, 0], [1, 1, 1], [Math.PI / 2, 0, 0], ink);
    switch (look.hatId) {
      case 'hat_beanie':
        cap(23, 17, k.skin(look.accent), -5);
        ring(22, 4, k.skin(mix(look.accent, '#ffffff', 0.3)), -5);
        k.ball(hat, k.skin('#f8fbff'), [0, 14, 0], [6, 6, 6]);
        break;
      case 'hat_crown': {
        const gold = k.skin('#ffd257', 0.7);
        gold.side = THREE.DoubleSide;
        k.add(hat, new THREE.CylinderGeometry(17, 15.5, 9, 28, 1, true), gold, [0, 4, 0]);
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2 + Math.PI / 2;
          k.add(hat, new THREE.ConeGeometry(5, 11, 4), gold, [Math.cos(a) * 16.4, 12, Math.sin(a) * 16.4], [1, 1, 0.5], [0, -a + Math.PI / 2, 0]);
          k.ball(hat, k.skin('#67e8f9', 0.9), [Math.cos(a) * 17, 4, Math.sin(a) * 17], [1.9, 1.9, 1.9], false);
        }
        break;
      }
      case 'hat_halo': {
        const o = live(ring(16, 1.9, k.glow('#fde68a'), 17, false));
        this.waves.push((t) => (o.position.y = 17 + Math.sin(t * 2.4) * 1.4));
        break;
      }
      case 'hat_bucket':
        k.add(hat, new THREE.CylinderGeometry(15, 19, 16, 28), k.skin('#8a5a34'), [0, 6, 0]);
        k.add(hat, new THREE.CylinderGeometry(20, 29, 4, 32), k.skin('#8a5a34'), [0, -2, 0]);
        ring(18.6, 1.5, k.skin('#4a2d18'), 1, false);
        break;
      case 'hat_ushanka':
        cap(22, 17, k.skin('#7a4a2a'), -3);
        ring(20.5, 5.4, k.skin('#f3e6c6'), -3);
        for (const s of [-1, 1]) k.ball(hat, k.skin('#f3e6c6'), [s * 22, -16, 0], [5, 12, 8]);
        break;
      case 'hat_headband':
        ring(21.4, 2.8, k.skin(look.accent), -8);
        break;
      case 'hat_visor':
        k.add(hat, new THREE.CapsuleGeometry(5.4, 24, 8, 18), k.skin('#8b5cf6', 0.9), [0, -12, 18], [1, 1, 0.8], [0, 0, Math.PI / 2]);
        ring(22, 2, k.skin('#1a2436'), -12);
        break;
      default:
    }
    this.loose.push({ o: hat, k: 0.05 });
  }

  private impostor(foe: { body: string; accent: string; boss: boolean; seed: number }): void {
    const { k, torso, head } = this;
    const suit = mix(foe.body, '#5a1f2a', 0.3);
    const shell = '#cfc9d2';
    this.body([[0, -10], [12, -8], [17, 0], [18.4, 12], [17.4, 25], [13, 35], [0, 40]], suit, 0.9);
    this.limbs({ color: suit, r: [8, 7, 6.4] }, { color: suit, r: [9.6, 8, 7] }, '#2a2f3c', { color: '#4a4450', kind: 'boot' });
    for (const j of this.arms) k.add(j.b, new THREE.TorusGeometry(6.6, 2, 8, 20), k.skin(shell), [0, -14, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    for (const j of this.legs) k.add(j.b, new THREE.TorusGeometry(7.4, 2, 8, 20), k.skin(shell), [0, -8, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    k.add(torso, new THREE.TorusGeometry(17.6, 2.4, 8, 30), k.skin('#242a38'), [0, 2, 0], [1, 0.92, 1], [Math.PI / 2, 0, 0]);
    k.add(torso, new THREE.TorusGeometry(13, 3.4, 10, 28), k.skin(shell, 0.3), [0, 36, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    k.add(torso, new THREE.BoxGeometry(14, 10, 4), k.skin('#e5e0e6', 0.3), [0, 22, 16]);
    k.add(torso, new THREE.BoxGeometry(10, 6, 1), k.glow('#0d2b23'), [0, 22, 18.4], undefined, undefined, false);
    const beat = live(k.add(torso, new THREE.BoxGeometry(8, 1, 1), k.glow('#4ade80'), [0, 22, 19.2], undefined, undefined, false));
    this.waves.push((t) => (beat.scale.y = 1 + Math.max(0, Math.sin(t * 6)) * 3));
    k.add(torso, new THREE.CapsuleGeometry(10, 15, 6, 18), k.skin(shell, 0.2), [0, 19, -20], [1.2, 1, 0.8]);
    for (const s of [-1, 1]) k.add(torso, new THREE.CylinderGeometry(3.4, 3.4, 24, 14), k.skin('#8f98a8', 0.4), [s * 9, 19, -27]);
    // What wears the suit looks out through the glass
    k.ball(head, k.skin(shell, 0.4), [0, 2, -1], [24, 24, 23]);
    k.ball(head, k.skin('#10141f', 0.2), [0, 1, 6.4], [18.6, 18, 18]);
    k.add(head, new THREE.TorusGeometry(17.6, 2, 10, 34), k.skin('#8d8795', 0.4), [0, 1, 14.6], [1.03, 1, 1]);
    const hide = '#6d7a6a';
    k.ball(head, k.skin(hide, 0.2), [0, 2, 14], [13.6, 13.4, 11.4]);
    for (const s of [-1, 1]) {
      k.ball(head, k.skin(mix(hide, '#0a0f12', 0.55)), [s * 5.6, 5, 22.6], [4.9, 4.6, 3], false);
      const e = live(k.ball(head, k.glow('#ff5148'), [s * 5.6, 4.6, 24.6], [2.7, 2.5, 1.5], false));
      k.ball(head, k.glow('#ffe3d6'), [s * 5.6, 4.8, 25.8], [1.1, 1.1, 0.8], false);
      this.waves.push((t) => e.scale.setScalar(1).set(2.7, (t + foe.seed) % 3.7 < 0.12 ? 0.3 : 2.5, 1.5));
      k.add(head, new THREE.CylinderGeometry(6.4, 6.4, 5, 20), k.skin(foe.accent), [s * 24, 1, -1], [1, 1, 1], [0, 0, Math.PI / 2]);
    }
    k.add(head, new THREE.BoxGeometry(15, 4.8, 3), k.glow('#1a0d10'), [0, -4.6, 23.6], undefined, undefined, false);
    for (let i = 0; i < 6; i++) for (const up of [1, -1]) k.add(head, new THREE.ConeGeometry(1.25, 3, 5), k.glow('#f4ecd8'), [-6 + i * 2.4, -4.6 + up * 1.5, 25.2], [1, 1, 0.7], [up > 0 ? Math.PI : 0, 0, 0], false);
    if (!foe.boss) return;
    for (let i = 0; i < 6; i++) {
      const arm = live(new THREE.Group());
      arm.position.set(-4 + i * 1.6, 26, -20);
      torso.add(arm);
      const reach = 30 + (i % 3) * 6;
      const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [-4, reach * 0.4, -8], [(i - 2.5) * 5, reach * 0.8, -10], [(i - 2.5) * 9, reach, -4]].map((p) => new THREE.Vector3(...p)));
      const g = new THREE.TubeGeometry(curve, 20, 3.4, 10);
      const p = g.attributes.position;
      for (let q = 0; q < p.count; q++) {
        // Thinner towards the tip
        const u = Math.floor(q / 11) / 20;
        const c = curve.getPointAt(Math.min(1, u));
        p.setXYZ(q, c.x + (p.getX(q) - c.x) * (1.2 - u), c.y + (p.getY(q) - c.y) * (1.2 - u), c.z + (p.getZ(q) - c.z) * (1.2 - u));
      }
      k.add(arm, g, k.skin('#7c1f3f', 0.4));
      this.waves.push((t) => arm.rotation.set(Math.sin(t * 2 + i) * 0.12, 0, Math.sin(t * 2.6 + i * 1.7) * 0.22));
    }
  }

  /** Raiders in padded coats and helmets; each job carries its own kit. */
  private guard(foe: { body: string; accent: string; boss: boolean }, role: FoeRole): void {
    const { k, torso, head } = this;
    const sly = role === 'assassin' || role === 'stalker';
    const coat = mix(foe.body, sly ? '#160c26' : '#1c2536', sly ? 0.66 : 0.6);
    const dark = '#1b2230';
    const big = foe.boss ? 1.12 : 1;
    this.body([[0, -10], [12, -9], [18 * big, -2], [17.5 * big, 10], [17.6 * big, 25], [12, 36], [0, 40]], coat, 0.86);
    this.limbs({ color: coat, r: [8 * big, 7, 6] }, { color: mix(coat, '#0a0f1a', 0.35), r: [9.4, 8, 7] }, '#262d3b', { color: '#171c27', kind: 'boot' });
    k.add(torso, new THREE.TorusGeometry(17.6 * big, 2.2, 8, 30), k.skin('#0f1420'), [0, -1, 0], [1, 0.88, 1], [Math.PI / 2, 0, 0]);
    k.add(torso, new THREE.BoxGeometry(5, 5, 3), k.skin(foe.accent, 0.5), [0, -1, 16 * big]);
    for (const j of this.legs) k.ball(j.b, k.skin(dark, 0.2), [4, 0, 0], [5.4, 7, 6.4]);
    if (sly) {
      // A hood with only the eyes showing, and tails that stream behind
      k.add(head, lathe([[14, -20], [21, -12], [24, 2], [20, 17], [9, 27], [0, 31]]), k.skin(coat), [0, 0, -2], [1, 1, 1.02], [-0.12, 0, 0]);
      k.ball(head, k.skin('#07060f'), [0, 0, 9], [16.4, 16, 14.6]);
      for (const s of [-1, 1]) k.ball(head, k.glow(foe.accent), [s * 6.4, 2.4, 22.6], [4.2, 1.7, 1.6], false, [0, 0, s * 0.32]);
      k.add(torso, new THREE.TorusGeometry(12, 5, 12, 26), k.skin(foe.accent), [0, 36, 0], [1.05, 1, 1.05], [Math.PI / 2, 0, 0]);
      for (const s of [-1, 1]) {
        const tail = new THREE.Group();
        tail.position.set(s * 6, 34, -11);
        torso.add(tail);
        k.add(tail, capsule(role === 'stalker' ? 46 : 28, 6, role === 'stalker' ? 11 : 3), k.skin(role === 'stalker' ? coat : foe.accent), [0, 0, 0], [1, 1, 0.34], [0.5, 0, s * 0.18]);
        this.loose.push({ o: tail, k: 0.9 });
      }
      return;
    }
    // Vest, pouches and collar
    k.add(torso, new THREE.BoxGeometry(27 * big, 23, 8), k.skin(dark, 0.12), [0, 20, 12.4]);
    k.add(torso, new THREE.BoxGeometry(27 * big, 24, 8), k.skin(dark, 0.12), [0, 20, -12.4]);
    for (let i = 0; i < 3; i++) k.add(torso, new THREE.BoxGeometry(6.6, 8, 5), k.skin(mix(dark, '#7c8798', 0.24)), [-8.6 + i * 8.6, 12, 18]);
    k.add(torso, new THREE.BoxGeometry(24 * big, 2.4, 1), k.glow(foe.accent), [0, 28, 16.8], undefined, undefined, false);
    k.add(torso, new THREE.TorusGeometry(12.5, 5.4, 10, 26), k.skin('#8d8f96'), [0, 37, 0], [1.05, 1, 1.05], [Math.PI / 2, 0, 0]);
    // Helmet over a wrapped face, with lit goggles
    k.ball(head, k.skin(mix(coat, '#0a0f1a', 0.3)), [0, -3, 0], [18.6, 19, 18.6]);
    k.add(head, new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.54), k.skin(mix(foe.body, '#222c3e', 0.42), 0.35), [0, 2, -1], [23, 21, 23.4]);
    k.add(head, new THREE.TorusGeometry(22.4, 1.8, 8, 34), k.skin(dark), [0, 2, -1], [1, 1.02, 1], [Math.PI / 2, 0, 0]);
    k.add(head, new THREE.CapsuleGeometry(6, 18, 8, 18), k.skin('#0c111b', 0.3), [0, 0.4, 15], [1, 1, 0.9], [0, 0, Math.PI / 2]);
    k.add(head, new THREE.CapsuleGeometry(3.7, 17, 8, 18), k.glow(foe.accent), [0, 0.4, 18.6], [1, 1, 0.9], [0, 0, Math.PI / 2], false);
    for (const s of [-1, 1]) k.add(head, new THREE.CylinderGeometry(4.8, 4.8, 5, 18), k.skin(dark), [s * 21.4, -4, 0], [1, 1, 1], [0, 0, Math.PI / 2]);
    if (role === 'shield') {
      const plate = new THREE.Group();
      this.arms[1].end.add(plate);
      k.add(plate, new THREE.BoxGeometry(6, 66, 42), k.skin(mix(foe.body, '#2c3a52', 0.4), 0.4), [15, 4, 0]);
      k.add(plate, new THREE.BoxGeometry(2, 9, 26), k.glow('#a9ecff'), [19, 22, 0], undefined, undefined, false);
      k.add(plate, new THREE.BoxGeometry(2, 4, 42), k.glow(foe.accent), [19, -14, 0], undefined, undefined, false);
    } else if (role === 'gunner') {
      k.add(torso, new THREE.BoxGeometry(26, 28, 13), k.skin('#39455a', 0.2), [0, 20, -22]);
      for (const s of [-1, 1]) k.add(torso, new THREE.CylinderGeometry(4, 4, 30, 14), k.skin('#8e9aad', 0.4), [s * 8, 22, -31]);
    } else if (role === 'grenadier') {
      for (let i = 0; i < 4; i++) k.ball(torso, k.skin(i % 2 ? '#4a7a3e' : '#8b5a2b', 0.4), [-13 + i * 8.6, 31 - i * 7, 18.5], [4.4, 5, 4.4]);
      k.add(head, new THREE.CylinderGeometry(6, 7, 10, 16), k.skin('#394456', 0.3), [0, -10, 18], [1, 1, 1], [Math.PI / 2 - 0.3, 0, 0]);
    }
    if (!foe.boss) return;
    for (const s of [-1, 1]) {
      k.ball(torso, k.skin(mix(foe.body, '#1c2536', 0.3), 0.4), [s * 20, 33, 0], [11, 8.4, 11]);
      for (let i = 0; i < 3; i++) k.add(torso, new THREE.ConeGeometry(2.8, 12, 8), k.skin('#d6dde8', 0.5), [s * (15 + i * 5), 43 - i * 2.6, 0], [1, 1, 1], [0, 0, s * -(0.15 + i * 0.3)]);
    }
    k.add(head, new THREE.BoxGeometry(3.6, 13, 34), k.skin(foe.accent), [0, 25, -3]);
    const cape = new THREE.Group();
    cape.position.set(0, 36, -13);
    torso.add(cape);
    k.add(cape, capsule(54, 15, 22), k.skin(mix(foe.accent, '#180812', 0.45)), [0, 0, 0], [1, 1, 0.2], [0.16, 0, 0]);
    this.loose.push({ o: cape, k: 0.5 });
  }

  /** Frost knights: full plate, a barred helm and a plume. */
  private knight(foe: { body: string; accent: string }): void {
    const { k, torso, head } = this;
    const steel = '#aebccd';
    const deep = '#45536a';
    this.body([[0, -9], [13, -8], [18, 0], [17, 9], [19.4, 24], [13.6, 35], [0, 39]], steel, 0.88, 0.5);
    k.add(torso, lathe([[17.4, 4], [20, -6], [22, -16]]), k.skin(mix(foe.accent, '#23304a', 0.35)), [0, 0, 0], [1, 1, 0.9]);
    k.add(torso, new THREE.TorusGeometry(17.8, 2.2, 8, 30), k.skin(foe.accent, 0.6), [0, 5, 0], [1, 0.9, 1], [Math.PI / 2, 0, 0]);
    k.add(torso, new THREE.BoxGeometry(3, 24, 2), k.skin(foe.accent, 0.6), [0, 21, 17.4]);
    this.limbs({ color: steel, r: [8, 7.2, 6.8], shine: 0.5 }, { color: deep, r: [9.4, 8.2, 7.6], shine: 0.5 }, deep, { color: steel, kind: 'boot' });
    for (const s of [-1, 1]) k.ball(torso, k.skin(steel, 0.6), [s * 19, 32, 0], [11, 9, 12]);
    for (const j of this.legs) k.ball(j.b, k.skin(steel, 0.6), [2, 0, 0], [8, 8.6, 8.6]);
    k.add(head, lathe([[17, -20], [20, -12], [21, 4], [17, 17], [7, 25], [0, 27]]), k.skin(steel, 0.6));
    k.add(head, new THREE.BoxGeometry(27, 5, 9), k.glow('#0a1222'), [0, 2, 16], undefined, undefined, false);
    for (const s of [-1, 1]) k.ball(head, k.glow('#7fe4ff'), [s * 6.4, 2, 20.6], [3.6, 1.6, 1], false);
    k.add(head, new THREE.BoxGeometry(3, 26, 5), k.skin(foe.accent, 0.6), [0, 1, 19.6]);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) k.ball(head, k.glow('#141d30'), [s * (5 + i * 3.4), -8, 18.6 - i * 1.4], [1.1, 2.6, 1], false);
    const plume = new THREE.Group();
    plume.position.set(0, 25, -2);
    head.add(plume);
    for (let i = 0; i < 5; i++) k.ball(plume, k.skin(foe.accent), [0, 5 - i * i * 0.9, -i * 6.4], [4, 8, 7]);
    this.loose.push({ o: plume, k: 0.3 });
  }

  pose(rig: CharacterRig, yaw = YAW): void {
    const seg = (g: THREE.Group, a: Pt, b: Pt, z: number) => {
      g.position.set(a.x, -a.y, z);
      g.rotation.z = Math.atan2(b.x - a.x, b.y - a.y);
    };
    const put = (j: Joint, l: Limb, foot: boolean) => {
      seg(j.a, l.a, l.b, j.z);
      seg(j.b, l.b, l.c, j.z);
      j.end.position.set(l.c.x, -l.c.y, j.z);
      const tip = j.b.rotation.z;
      j.end.rotation.z = foot ? Math.sign(tip) * Math.min(0.9, Math.max(0, Math.abs(tip) - 0.38) * 1.2) : j.b.rotation.z;
    };
    put(this.arms[0], rig.backArm, false);
    put(this.arms[1], rig.frontArm, false);
    put(this.legs[0], rig.backLeg, true);
    put(this.legs[1], rig.frontLeg, true);
    this.torso.position.set(rig.hip.x, -rig.hip.y, 0);
    this.torso.rotation.set(0, yaw, -rig.lean, 'ZYX');
    this.head.position.set(rig.head.x + 1, -rig.head.y + 3, 0);
    this.head.rotation.set(0, yaw, -rig.headTilt, 'ZYX');
    const shut = rig.mood === 'hurt' || (rig.time + 1.3) % 3.9 < 0.13;
    for (const l of this.lids) {
      l.visible = shut || l.userData.open > -1;
      l.rotation.x = shut ? 1.25 : l.userData.open;
    }
    for (const { o, k } of this.loose) o.rotation.x = (rig.sway * 0.7 + Math.sin(rig.time * 3) * 0.08) * k;
    for (const w of this.waves) w(rig.time);
  }
}

/** Anything solid that is not a hero: built once, then moved by its owner. */
export interface Model { root: THREE.Object3D }
export type Make<M extends Model> = () => M;

interface Turn { root: THREE.Object3D; flash: boolean }

/** Paints figures over the rooms, each where the drawn one would have stood. */
export class FigureStudio {
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.OrthographicCamera;
  private readonly kept = new Map<string, Model[]>();
  private readonly used = new Map<string, number>();
  private queue: Turn[] = [];

  constructor(private readonly stage: SolidStage) {
    this.camera = new THREE.OrthographicCamera(0, stage.width, 0, -stage.height, 1, 1600);
    this.camera.position.set(0, 0, 800);
    this.scene.add(new THREE.HemisphereLight(0xdcecff, 0x46547c, 1.15));
    const key = new THREE.DirectionalLight(0xfff3e0, 1.85);
    key.position.set(60, 150, 170);
    const back = new THREE.DirectionalLight(0x8fc4ff, 0.6);
    back.position.set(-150, 60, -40);
    this.scene.add(key, back);
  }

  /** Light that belongs to the world outside. */
  relight(sun: string, sky: string): void {
    (this.scene.children[0] as THREE.HemisphereLight).color.set(sky).lerp(new THREE.Color('#ffffff'), 0.62);
    (this.scene.children[1] as THREE.DirectionalLight).color.set(sun).lerp(new THREE.Color('#ffffff'), 0.5);
  }

  begin(): void {
    this.queue = [];
    this.used.clear();
  }

  /** Places the figure at the canvas's current position. False when it cannot be painted. */
  draw(ctx: CanvasRenderingContext2D, rig: CharacterRig, spec: FigureSpec): boolean {
    if (!this.stage.ok) return false;
    const m = ctx.getTransform();
    const size = Math.hypot(m.a, m.b);
    const reach = SPAN * size;
    if (m.e < -reach || m.f < -reach || m.e > this.stage.width + reach || m.f > this.stage.height + reach) return true;
    const fig = this.take(JSON.stringify(spec), () => new Figure(spec));
    fig.pose(rig);
    this.stand(fig.root, m, size, rig.flash);
    return true;
  }

  private take<M extends Model>(key: string, make: Make<M>): M {
    const n = this.used.get(key) ?? 0;
    this.used.set(key, n + 1);
    const same = (this.kept.get(key) ?? []) as M[];
    this.kept.set(key, same);
    if (!same[n]) {
      same[n] = make();
      same[n].root.matrixAutoUpdate = false;
      same[n].root.visible = false;
      this.scene.add(same[n].root);
    }
    return same[n];
  }
  private stand(root: THREE.Object3D, m: DOMMatrix, size: number, flash: boolean): void {
    root.matrix.set(m.a, -m.c, 0, m.e, -m.b, m.d, 0, -m.f, 0, 0, size, 0, 0, 0, 0, 1);
    this.queue.push({ root, flash });
  }

  /** Places a model at the canvas's current position and hands it over to be moved. */
  prop<M extends Model>(ctx: CanvasRenderingContext2D, key: string, make: Make<M>, move?: (m: M) => void, flash = false, reach = SPAN): boolean {
    if (!this.stage.ok) return false;
    const m = ctx.getTransform();
    const size = Math.hypot(m.a, m.b);
    const r = reach * size;
    if (m.e < -r || m.f < -r || m.e > this.stage.width + r || m.f > this.stage.height + r) return true;
    const it = this.take(key, make);
    move?.(it);
    this.stand(it.root, m, size, flash);
    return true;
  }

  /** One after another, so the nearer figure always covers the one before it. */
  finish(): void {
    for (const { root, flash } of this.queue) {
      root.visible = true;
      this.scene.overrideMaterial = flash ? flashMat : null;
      this.stage.render(this.scene, this.camera, true);
      root.visible = false;
    }
  }
}
