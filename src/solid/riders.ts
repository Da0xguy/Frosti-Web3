import * as THREE from 'three';
import { Body } from './beasts';
import { Figure, capsule, fur, mix, rnd, type FigureSpec, type Kit } from './figure';
import { rigFor } from './stage';
import type { HeroWeapon } from '../data/weapons';

/** Heroes at the wheel and on the run, seen from behind, and the beast they chase. */

export type RigLook = Parameters<typeof rigFor>[0] & { arms?: HeroWeapon };
export interface Machine { paint: string; boss: boolean; wheel: number; steer: number; boost: boolean; brake: boolean; plow: boolean; slide: number; flip: number; squash: number; hurt: boolean }

/** A blade or a gun, held in the front hand. */
function weaponIn(w: HeroWeapon | undefined) {
  if (!w) return undefined;
  return (k: Kit, hand: THREE.Group) => {
    const g = new THREE.Group();
    hand.add(g);
    if (w.kind === 'blade') {
      const { look, color } = w;
      const steel = k.skin(mix(color, '#f4fbff', 0.62), 0.7);
      const grip = k.skin('#4a3428');
      g.rotation.z = Math.PI / 2;
      const long = look === 'trident' || look === 'lance' || look === 'halberd';
      const heavy = look === 'hammer' || look === 'axe' || look === 'cleaver' || look === 'anchor';
      k.add(g, new THREE.CylinderGeometry(1.8, 2, long || heavy ? 52 : 15, 8), grip, [0, long || heavy ? 16 : 0, 0]);
      if (look === 'hammer') k.add(g, new THREE.BoxGeometry(26, 15, 15), steel, [0, 44, 0]);
      else if (look === 'trident') for (const x of [-7, 0, 7]) k.add(g, new THREE.ConeGeometry(2.4, 20, 6), steel, [x, 50, 0]);
      else if (look === 'lance') k.add(g, new THREE.ConeGeometry(6, 34, 8), steel, [0, 56, 0]);
      else if (heavy || look === 'halberd') k.add(g, new THREE.CylinderGeometry(15, 15, 3.4, 18, 1, false, 0, Math.PI), steel, [2, 40, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
      else {
        k.add(g, new THREE.BoxGeometry(17, 3.6, 5), k.skin('#f2c14e', 0.5), [0, 8, 0]);
        k.add(g, new THREE.BoxGeometry(look === 'rapier' ? 3.4 : 7, 44, 1.8), steel, [0, 32, 0]);
        k.add(g, new THREE.ConeGeometry(look === 'rapier' ? 2.4 : 5, 11, 4), steel, [0, 59, 0], [1, 1, 0.35], [0, Math.PI / 4, 0]);
      }
      k.add(g, new THREE.BoxGeometry(2.2, 30, 2.6), k.glow(color), [0, 32, 0], [1, 1, 1], [0, 0, 0], false);
    } else {
      const shell = k.skin(mix(w.color, '#e8f1fb', 0.3), 0.4);
      const dark = k.skin('#2b364a', 0.3);
      k.add(g, new THREE.BoxGeometry(24, 10, 9), shell, [10, 3, 0]);
      k.add(g, new THREE.CylinderGeometry(4, 5, 17, 12), dark, [28, 4, 0], [1, 1, 1], [0, 0, -Math.PI / 2]);
      k.add(g, new THREE.BoxGeometry(5, 11, 6), dark, [2, -5, 0]);
      k.add(g, new THREE.SphereGeometry(5, 12, 10), k.glow(w.color), [10, 10, 0], [1, 1, 1], [0, 0, 0], false);
    }
  };
}

/** Holds one hero, turned to face down the road, and swaps the body when the look changes. */
export class Seat {
  readonly root = new THREE.Group();
  private fig: Figure | null = null;
  private key = '';
  set(look: RigLook, legs: boolean, facing = Math.PI / 2): void {
    const { arms, ...rest } = look;
    const got = rigFor(rest);
    if (!got) return;
    const key = JSON.stringify([got.spec, arms?.look ?? null]);
    if (key !== this.key) {
      this.key = key;
      this.root.clear();
      this.fig = new Figure(got.spec as FigureSpec, weaponIn(arms));
      this.root.add(this.fig.root);
      this.fig.root.traverse((o) => (o.frustumCulled = false));
    }
    const { fig } = this;
    if (!fig) return;
    // Side on, heroes keep their usual three-quarter turn
    if (facing) fig.pose(got.rig, Math.PI / 2);
    else fig.pose(got.rig);
    const k = Math.hypot(got.at.a, got.at.b);
    fig.root.scale.setScalar(k);
    fig.root.position.y = -got.at.f;
    fig.root.rotation.set(0, facing, 0);
    for (const j of fig.legs) j.a.visible = j.b.visible = j.end.visible = legs;
  }
}

const hurtMat = new THREE.MeshBasicMaterial({ color: '#ff8f8f' });

export class Rider {
  readonly root = new THREE.Group();
  private readonly pivot = new THREE.Group();
  private readonly seat = new Seat();
  private readonly gear = new Gear();
  private readonly worn = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  constructor() {
    this.root.add(this.pivot);
    this.pivot.add(this.seat.root, this.gear.root);
    this.pivot.position.y = 56;
    this.seat.root.position.y = this.gear.root.position.y = -56;
  }
  set(look: RigLook, o: { lean: number; flip: number; board: boolean; jet: boolean; hurt?: boolean }, t: number): void {
    this.worn.forEach((m, mesh) => (mesh.material = m));
    this.worn.clear();
    this.seat.set(look, true, look.pose === 'victory' ? -Math.PI / 2 : Math.PI / 2);
    this.pivot.rotation.set(-o.flip * Math.PI * 2, o.lean * -0.35, o.lean * -0.2);
    this.gear.set(o.board, o.jet, t);
    if (!o.hurt) return;
    this.seat.root.traverseVisible((n) => {
      const mesh = n as THREE.Mesh;
      if (!mesh.isMesh) return;
      this.worn.set(mesh, mesh.material);
      mesh.material = hurtMat;
    });
  }
}

class Gear extends Body {
  private readonly board = this.part([0, 2, 0]);
  private readonly pack = this.part([0, 62, 17]);
  private readonly fire = this.part([0, 44, 18]);
  constructor() {
    super();
    const { k } = this;
    k.ball(this.board, k.skin('#22c1e8', 0.5), [0, 0, 0], [17, 3.4, 52]);
    k.ball(this.board, k.skin('#fde047', 0.3), [0, 2.4, 0], [5, 2, 44]);
    for (const x of [-9, 9]) {
      k.add(this.pack, new THREE.CapsuleGeometry(7, 22, 6, 14), k.skin('#e5484d', 0.5), [x, 0, 0]);
      k.add(this.pack, new THREE.CylinderGeometry(4, 6.6, 8, 12), k.skin('#39465e', 0.4), [x, -20, 0]);
      k.add(this.fire, new THREE.ConeGeometry(6.6, 34, 10), k.glow('#ff9a3c'), [x, -20, 0], [1, 1, 1], [Math.PI, 0, 0], false);
      k.add(this.fire, new THREE.ConeGeometry(3.6, 20, 10), k.glow('#fff3b0'), [x, -13, 2], [1, 1, 1], [Math.PI, 0, 0], false);
    }
    this.seal();
  }
  set(board: boolean, jet: boolean, t: number): void {
    this.board.visible = board;
    this.pack.visible = this.fire.visible = jet;
    this.fire.scale.set(1, 0.8 + Math.sin(t * 40) * 0.25, 1);
  }
}

/** Snow buggy, about 110 wide, nose pointing down the road. */
export class Buggy extends Body {
  private readonly wheels: { hub: THREE.Group; front: boolean }[];
  private readonly shell: THREE.Group;
  private readonly fire: THREE.Group;
  private readonly stop: THREE.Group;
  private readonly blade: THREE.Group;
  private readonly seat = new Seat();
  constructor(paint: string, boss: boolean) {
    super();
    const { k } = this;
    const coat = k.skin(paint, 0.55);
    const deep = k.skin(mix(paint, '#0a1428', 0.45), 0.3);
    const pale = k.skin(mix(paint, '#ffffff', 0.72), 0.4);
    const iron = k.skin('#2a3549', 0.35);
    const chrome = k.skin('#c3cedd', 0.7);
    const s = (this.shell = this.part([0, 0, 0]));
    // Tub, nose, rear deck and arches
    k.ball(s, coat, [0, 28, -4], [38, 15, 70]);
    k.ball(s, coat, [0, 34, -50], [30, 11, 34]);
    k.ball(s, pale, [0, 41.6, -50], [7, 5, 30]);
    k.ball(s, coat, [0, 38, 44], [37, 15, 24]);
    k.ball(s, pale, [0, 49, 44], [7, 5, 19]);
    k.add(s, new THREE.BoxGeometry(76, 9, 108), iron, [0, 17, 0]);
    for (const x of [-1, 1]) {
      k.ball(s, deep, [x * 45, 36, 40], [14, 9, 27]);
      k.ball(s, deep, [x * 41, 32, -48], [12, 8, 23]);
      k.add(s, new THREE.CylinderGeometry(6.6, 7.6, 16, 14), chrome, [x * 17, 23, 68], [1, 1, 1], [Math.PI / 2, 0, 0]);
      k.ball(s, k.glow('#fff4c8'), [x * 17, 34, -80], [7, 6, 4], false);
      k.ball(s, k.glow('#c31f45'), [x * 27, 39, 64], [8, 4.6, 5], false);
      // Roll cage and spoiler stays
      k.add(s, capsule(46, 3, 3), iron, [x * 27, 84, 26], [1, 1, 1], [0.18, 0, x * 0.09]);
      k.add(s, new THREE.BoxGeometry(4, 20, 9), iron, [x * 28, 58, 62]);
    }
    k.add(s, new THREE.CapsuleGeometry(3, 50, 4, 10), iron, [0, 85, 26], [1, 1, 1], [0, 0, Math.PI / 2]);
    k.add(s, new THREE.BoxGeometry(92, 5, 20), coat, [0, 69, 64], [1, 1, 1], [-0.14, 0, 0]);
    k.add(s, new THREE.BoxGeometry(70, 9, 6), iron, [0, 19, 66]);
    k.ball(s, k.skin('#182236'), [0, 42, 6], [25, 12, 24]);
    k.ball(s, k.skin('#3a4761'), [0, 56, 26], [20, 20, 6]);
    if (boss) for (let i = 0; i < 6; i++) k.add(s, new THREE.ConeGeometry(6, 28, 7), k.skin('#eef3f9', 0.4), [i % 2 ? 46 : -46, 56, 54 - Math.floor(i / 2) * 26], [1, 1, 1], [0, 0, i % 2 ? -0.4 : 0.4]);
    this.stop = this.part([0, 0, 0], s);
    for (const x of [-1, 1]) k.ball(this.stop, k.glow('#ff6a6a'), [x * 27, 39, 66], [11, 6, 6], false);
    this.fire = this.part([0, 23, 76], s);
    for (const x of [-17, 17]) for (const [r, l, c] of [[10, 52, '#ff8a2e'], [7, 36, '#ffe066'], [4, 22, '#ffffff']] as const) k.add(this.fire, new THREE.ConeGeometry(r, l, 12), k.glow(c), [x, 0, l / 2], [1, 1, 1], [Math.PI / 2, 0, 0], false);
    this.blade = this.part([0, 0, 0]);
    k.add(this.blade, new THREE.CylinderGeometry(40, 40, 168, 20, 1, true, -0.7, 1.5), k.skin('#ff8a24', 0.4), [0, 22, -62], [1, 1, 1], [0, 0, Math.PI / 2]);
    this.wheels = ([[-49, 38, 21, false], [49, 38, 21, false], [-45, -50, 18, true], [45, -50, 18, true]] as const).map(([x, z, r, front]) => {
      const steer = new THREE.Group();
      steer.position.set(x, r, z);
      this.pivot.add(steer);
      const hub = this.part([0, 0, 0], steer);
      const w = front ? 19 : 25;
      k.add(hub, new THREE.CylinderGeometry(r, r, w, 24), k.skin('#1d2636', 0.15), [0, 0, 0], [1, 1, 1], [0, 0, Math.PI / 2]);
      k.add(hub, new THREE.CylinderGeometry(r * 0.52, r * 0.52, w + 3, 16), chrome, [0, 0, 0], [1, 1, 1], [0, 0, Math.PI / 2], false);
      for (let i = 0; i < 14; i++) k.add(hub, new THREE.BoxGeometry(w * 0.86, 3.6, 5), k.skin('#46536b'), [0, Math.cos((i / 14) * 6.283) * r, Math.sin((i / 14) * 6.283) * r], [1, 1, 1], [(i / 14) * 6.283, 0, 0], false);
      return { hub, front };
    });
    this.pivot.add(this.seat.root);
    this.seat.root.position.set(0, 12, 8);
    this.seat.root.scale.setScalar(0.92);
    this.seal();
  }
  set(m: Machine, look: RigLook, t: number): void {
    const p = this.pivot;
    p.rotation.set(-m.flip * Math.PI * 2, m.steer * -0.2 + m.slide * 2.2, m.steer * 0.05, 'YXZ');
    p.position.y = m.flip > 0 ? 46 - Math.cos(m.flip * Math.PI * 2) * 46 : 0;
    p.scale.set(1 + m.squash * 0.4, 1 - m.squash, 1);
    this.shell.position.y = Math.sin(t * 46) * 0.8;
    this.shell.rotation.z = m.steer * -0.07;
    this.fire.visible = m.boost;
    this.fire.scale.set(1, 1, 0.85 + Math.sin(t * 57) * 0.22);
    this.stop.visible = m.brake;
    this.blade.visible = m.plow;
    for (const w of this.wheels) {
      w.hub.rotation.x = -m.wheel;
      if (w.front) w.hub.parent!.rotation.y = m.steer * -0.5;
    }
    this.seat.set(look, false);
    this.seat.root.rotation.z = m.steer * -0.1 + (m.hurt ? Math.sin(t * 40) * 0.08 : 0);
  }
}

/** The shaggy giant that runs ahead and turns to throw. */
export class Beast extends Body {
  private readonly legs: THREE.Group[];
  private readonly arms: THREE.Group[];
  private readonly wings: THREE.Group[] = [];
  private readonly ice: THREE.Group;
  private readonly rage: THREE.Group;
  constructor(accent: string, winged: boolean) {
    super();
    const { k, pivot } = this;
    const dark = mix(accent, '#101a34', 0.55);
    const pale = mix(accent, '#e8f2ff', 0.55);
    const hide = k.skin(dark);
    k.ball(pivot, hide, [0, 118, 0], [76, 78, 62]);
    k.ball(pivot, hide, [0, 212, -14], [47, 44, 42]);
    const locks = (cx: number, cy: number, cz: number, r: [number, number, number], count: number, len: number, seed: number) => fur(pivot, k.skin('#ffffff'), count, (i) => {
      const y = 1 - ((i + 0.5) / count) * 1.8;
      const a = i * 2.4 + seed;
      const q = Math.sqrt(Math.max(0, 1 - y * y));
      const n = new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q);
      if (n.z < -0.62 && seed) return null;
      return { p: new THREE.Vector3(cx + n.x * r[0], cy + n.y * r[1], cz + n.z * r[2]), n, len: len * (0.8 + rnd(i, seed) * 0.5), flow: new THREE.Vector3(0, -0.9, 0.15) };
    }, mix(accent, '#ffffff', 0.35), dark);
    locks(0, 118, 0, [72, 74, 58], 300, 34, 0);
    locks(0, 214, -12, [44, 41, 39], 150, 22, 1);
    for (let i = 0; i < 4; i++) k.add(pivot, new THREE.ConeGeometry(11, 32, 6), k.skin(pale, 0.4), [0, 78 + i * 32, 64 - Math.abs(i - 1.5) * 5], [1, 1, 1], [1, 0, 0]);
    // Its face, which shows when it turns
    k.ball(pivot, k.skin(pale), [0, 200, -46], [27, 18, 16]);
    k.ball(pivot, k.skin('#3a1020'), [0, 194, -60], [15, 7, 5]);
    for (const x of [-1, 1]) {
      k.ball(pivot, k.glow('#fde047'), [x * 17, 222, -50], [8, 6, 5], false);
      k.ball(pivot, k.glow('#1a1020'), [x * 17, 222, -54.6], [3, 4, 2], false);
      k.add(pivot, new THREE.ConeGeometry(3.4, 14, 6), k.skin('#ffffff', 0.3), [x * 8, 190, -63], [1, 1, 1], [Math.PI, 0, 0]);
      k.add(pivot, new THREE.ConeGeometry(12, 66, 9), k.skin('#eef3f9', 0.4), [x * 46, 258, -12], [1, 1, 1], [0, 0, x * -0.55]);
    }
    this.rage = this.part([0, 0, 0]);
    for (const x of [-1, 1]) k.ball(this.rage, k.glow('#ff5570'), [x * 17, 222, -52], [10, 8, 6], false);
    this.legs = [-1, 1].map((x) => {
      const g = this.part([x * 35, 62, 0]);
      k.add(g, capsule(38, 24, 20), hide);
      k.ball(g, k.skin(pale), [0, -52, -8], [23, 11, 29]);
      return g;
    });
    this.arms = [-1, 1].map((x) => {
      const g = this.part([x * 72, 154, 0]);
      k.add(g, capsule(52, 22, 18), hide, [0, 0, 0], [1, 1, 1], [0, 0, x * 0.3]);
      k.add(g, capsule(40, 19, 21), hide, [x * 16, -50, 0]);
      k.ball(g, k.skin(pale), [x * 17, -98, -2], [24, 22, 23]);
      return g;
    });
    this.ice = this.part([17, -128, 0], this.arms[1]);
    k.add(this.ice, new THREE.IcosahedronGeometry(36, 0), k.skin('#bdeaff', 0.8));
    if (winged) for (const x of [-1, 1]) {
      const g = this.part([x * 44, 158, 44]);
      for (let i = 0; i < 4; i++) k.add(g, new THREE.ConeGeometry(20, 128 - i * 18, 4), k.skin(mix(pale, accent, i * 0.2)), [x * (58 - i * 4), 26 - i * 30, 4], [1, 1, 0.2], [0, 0, x * (-1.1 - i * 0.28)]);
      this.wings.push(g);
    }
    this.seal();
  }
  set(t: number, throwing: number, phase: number): void {
    const step = Math.sin(t * 9);
    const turn = Math.min(1, throwing * 3);
    this.pivot.rotation.y = turn * Math.PI * 0.86;
    this.pivot.position.y = Math.abs(step) * 12;
    this.pivot.rotation.z = step * 0.04;
    this.legs.forEach((g, i) => (g.rotation.x = step * (i ? 1 : -1) * 0.8));
    this.arms.forEach((g, i) => (g.rotation.x = i && throwing > 0 ? 2.7 * Math.min(1, throwing * 1.6) : step * (i ? -1 : 1) * 0.6));
    this.wings.forEach((g, i) => (g.rotation.y = (i ? -1 : 1) * (0.35 + step * 0.35)));
    this.ice.visible = throwing > 0;
    this.rage.visible = phase > 2;
  }
}
