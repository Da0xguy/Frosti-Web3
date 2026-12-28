import * as THREE from 'three';
import { Kit, capsule, fur, fuse, lathe, live, mix, rnd, type Model } from './figure';

/** Animals, rock giants, townsfolk and other solid bodies that move by their own rules. */

const SIDE = 0.42;

/** A body made of parts that each turn on their own. */
export class Body implements Model {
  readonly root = new THREE.Group();
  /** Everything leans and turns through this one. */
  readonly pivot = new THREE.Group();
  protected readonly k = new Kit();
  private readonly parts: THREE.Object3D[] = [];
  constructor() {
    this.root.add(this.pivot);
  }
  protected part(at: [number, number, number] = [0, 0, 0], to: THREE.Object3D = this.pivot): THREE.Group {
    const g = live(new THREE.Group());
    g.position.set(...at);
    to.add(g);
    this.parts.push(g);
    return g;
  }
  protected seal(): void {
    const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
    for (const p of [...this.parts, this.pivot]) fuse(p, (shine) => this.k.coat(shine > 0.25 ? 0.45 : 0.1), glow);
  }
}

export class Wolf extends Body {
  private readonly legs: THREE.Group[];
  private readonly head: THREE.Group;
  private readonly tail: THREE.Group;
  private readonly eyes: THREE.Object3D[] = [];
  constructor() {
    super();
    const { k, pivot } = this;
    const coat = '#8a95a6';
    const deep = '#4a5464';
    const pale = '#dfe5ec';
    k.ball(pivot, k.skin(coat), [-8, 34, 0], [24, 13, 11.5]);
    k.ball(pivot, k.skin(pale), [12, 34, 0], [15, 15.5, 12.6]);
    fur(pivot, k.skin('#ffffff'), 130, (i) => {
      const y = 1 - ((i + 0.5) / 130) * 1.7;
      const a = i * 2.4;
      const q = Math.sqrt(Math.max(0, 1 - y * y));
      const n = new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q);
      return { p: new THREE.Vector3(n.x * 30 + 2, 35 + n.y * (13 + (n.x > 0 ? 3 : 0)), n.z * 12), n, len: 9 + rnd(i) * 6, flow: new THREE.Vector3(-1, -0.25, 0) };
    }, '#aab4c2', deep);
    this.legs = ([[18, 5], [18, -5], [-22, 5], [-22, -5]] as const).map(([x, z]) => {
      const g = this.part([x, 27, z]);
      k.add(g, capsule(12, x > 0 ? 5 : 6.6, 3.6), k.skin(coat));
      k.add(g, capsule(12, 3.4, 2.8), k.skin(deep), [x > 0 ? 0 : -2, -12, 0]);
      k.ball(g, k.skin(deep), [2.4, -26, 0], [5, 2.8, 3.6]);
      return g;
    });
    this.tail = this.part([-31, 38, 0]);
    k.ball(this.tail, k.skin(coat), [-13, -3, 0], [15, 6.4, 6], true, [0, 0, 0.3]);
    k.ball(this.tail, k.skin(pale), [-25, -7, 0], [6, 4, 4]);
    const h = (this.head = this.part([28, 46, 0]));
    k.ball(h, k.skin(coat), [3, 2, 0], [12.4, 11.6, 11.4]);
    k.ball(h, k.skin(pale), [11, -2.6, 0], [10.4, 5.6, 6.4]);
    k.ball(h, k.skin('#5b2130', 0.3), [12, -7.6, 0], [8, 2.2, 4.6]);
    k.ball(h, k.skin('#111722', 0.6), [21, -0.6, 0], [2.8, 2.4, 2.8]);
    for (const s of [-1, 1]) {
      k.add(h, new THREE.ConeGeometry(4.6, 13, 6), k.skin(deep), [-2, 14, s * 6], [1, 1, 0.6], [s * 0.2, 0, 0.18]);
      this.eyes.push(live(k.ball(h, k.glow('#ffd15c'), [10.4, 4.6, s * 6.2], [2.4, 1.6, 1.8], false)));
      for (let i = 0; i < 3; i++) k.add(h, new THREE.ConeGeometry(1.1, 4.4, 5), k.glow('#ffffff'), [18 - i * 3.6, -6, s * 4], [1, 1, 1], [Math.PI, 0, 0], false);
    }
    this.seal();
  }
  /** `front` turns it to face the camera. */
  set(run: number, state: string, warn: number, t: number, front = false): void {
    const leap = state === 'attack';
    const moving = front || state === 'chase' || state === 'idle';
    this.pivot.rotation.set(0, front ? -Math.PI / 2 : -SIDE, leap ? 0.22 : warn * -0.12, 'YXZ');
    this.pivot.position.y = (moving ? Math.abs(Math.sin(run)) * 4 : Math.sin(t * 2.6) * 0.7) - warn * 7;
    this.legs.forEach((g, i) => (g.rotation.z = leap ? (i < 2 ? 1 : -1) : moving ? Math.sin(run + [0, 0.6, 2.6, 3.2][i]) * 0.72 : 0));
    this.head.rotation.z = warn * -0.3 + Math.sin(run) * 0.08;
    this.tail.rotation.z = Math.sin(t * 6) * 0.2 - warn * 0.4;
    this.eyes.forEach((e) => e.scale.set(2.4 + warn * 1.6, 1.6 + warn, 1.8));
  }
}

export class Golem extends Body {
  private readonly arms: { a: THREE.Group; b: THREE.Group }[];
  private readonly legs: THREE.Group[];
  private readonly top: THREE.Group;
  private readonly heart: THREE.Group;
  constructor(core: string, crowned: boolean) {
    super();
    const { k } = this;
    const stone = (to: THREE.Object3D, x: number, y: number, z: number, r: [number, number, number], seed: number, color = '#74839a') => {
      const g = new THREE.IcosahedronGeometry(1, 1);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const q = 0.86 + rnd(Math.round(p.getX(i) * 31 + p.getY(i) * 57 + p.getZ(i) * 83), seed) * 0.26;
        p.setXYZ(i, p.getX(i) * q, p.getY(i) * q, p.getZ(i) * q);
      }
      g.computeVertexNormals();
      k.add(to, g, k.skin(color, 0.06), [x, y, z], r);
    };
    const frost = '#e9f4fd';
    this.legs = [-1, 1].map((s) => {
      const g = this.part([s * 15, 40, s * -9]);
      stone(g, 0, -11, 0, [13, 13, 13], 3 + s);
      stone(g, 2, -28, 1, [18, 13, 17], 9 + s, '#66748a');
      return g;
    });
    this.top = this.part([0, 40, 0]);
    stone(this.top, 0, 3, 0, [27, 17, 22], 7, '#5f6d83');
    stone(this.top, 0, 32, 0, [40, 30, 31], 8);
    k.ball(this.top, k.skin(frost), [-4, 56, -2], [30, 9, 24]);
    this.heart = this.part([7, 30, 28], this.top);
    k.ball(this.heart, k.skin('#0a1020'), [0, 0, 0], [14, 15, 7]);
    k.add(this.heart, new THREE.OctahedronGeometry(9, 0), k.glow(core), [0, 0, 5], [0.8, 1.2, 0.7], undefined, false);
    k.add(this.heart, new THREE.OctahedronGeometry(5, 0), k.glow('#ffffff'), [0, 0, 9], [0.7, 1.1, 0.7], undefined, false);
    stone(this.top, 12, 68, 6, [19, 16, 18], 9);
    if (!crowned) k.ball(this.top, k.skin(frost), [10, 81, 4], [15, 5, 14]);
    k.add(this.top, new THREE.BoxGeometry(24, 6, 12), k.skin('#0a1020'), [17, 69, 20], undefined, [0, 0.3, 0]);
    for (const s of [-1, 1]) k.ball(this.top, k.glow(core), [17 + s * 6, 69, 26 - s], [3, 2.2, 2], false);
    if (crowned) for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      k.add(this.top, new THREE.ConeGeometry(4.6, 30 + (i % 2) * 10, 5), k.skin(mix(core, '#ffffff', 0.35), 0.5), [12 + Math.cos(a) * 13, 92, 6 + Math.sin(a) * 13], [1, 1, 1], [Math.sin(a) * 0.32, 0, -Math.cos(a) * 0.32]);
    }
    this.arms = [-1, 1].map((s) => {
      const a = this.part([s > 0 ? 24 : -20, 40, s * 27], this.top);
      stone(a, 0, 0, 0, [15, 14, 14], 20 + s);
      stone(a, 0, -20, 0, [11.5, 14, 12], 24 + s, '#66748a');
      const b = this.part([0, -36, 0], a);
      stone(b, 0, -9, 0, [18.4, 17, 18], 28 + s);
      for (let i = 0; i < 3; i++) stone(b, 8, -20, -9 + i * 9, [6.4, 6, 5.6], 33 + i, '#66748a');
      k.ball(b, k.skin(frost), [-3, 2, 0], [12, 5, 12]);
      return { a, b };
    });
    this.seal();
  }
  set(run: number, state: string, age: number, warn: number, t: number): void {
    const slam = state === 'attack' ? Math.min(1, age / 0.12) : 0;
    const raise = state === 'tell' ? warn : state === 'attack' ? 1 - slam : 0;
    this.pivot.rotation.y = 0.24;
    this.top.position.y = 40 + Math.sin(t * 1.8) * 1.6;
    this.top.rotation.z = raise * 0.16 - slam * 0.22;
    this.legs.forEach((g, i) => (g.rotation.z = Math.sin(run + i * Math.PI) * 0.34));
    this.arms.forEach(({ a, b }, i) => {
      a.rotation.z = 0.3 + Math.sin(run + (i ? 0 : Math.PI)) * 0.26 + raise * 2.5 - slam * 0.1;
      b.rotation.z = 0.35;
    });
    this.heart.scale.setScalar(1 + Math.sin(t * 3.4) * 0.08 + warn * 0.35);
  }
}

/** A floating heart of ice with shards circling it. */
export class Sentry extends Body {
  private readonly core: THREE.Group;
  private readonly ring: THREE.Group;
  private readonly hot: THREE.Group;
  constructor() {
    super();
    const { k } = this;
    this.core = this.part();
    k.add(this.core, new THREE.OctahedronGeometry(20, 0), k.skin('#a9dcf7', 0.8), [0, 0, 0], [0.9, 1.3, 0.9]);
    k.ball(this.core, k.skin('#0c1630', 0.6), [0, 0, 11], [10, 8, 6]);
    k.ball(this.core, k.glow('#7fe4ff'), [0, 0, 15.4], [6, 4.6, 3], false);
    k.ball(this.core, k.glow('#ffffff'), [0, 0, 18], [2.4, 2.4, 1.4], false);
    this.hot = this.part([0, 0, 0], this.core);
    k.ball(this.hot, k.glow('#ff6b6b'), [0, 0, 17], [8, 6, 4], false);
    this.ring = this.part();
    for (let i = 0; i < 6; i++) k.add(this.ring, new THREE.OctahedronGeometry(6, 0), k.skin(i % 2 ? '#d9f2ff' : '#6fb3e0', 0.6), [Math.cos((i / 6) * 6.283) * 36, Math.sin(i * 2) * 4, Math.sin((i / 6) * 6.283) * 36], [0.6, 1.7, 0.6]);
    this.seal();
  }
  set(warn: number, t: number): void {
    this.core.rotation.y = Math.sin(t) * 0.4;
    this.ring.rotation.set(0.3, t * 1.3 + warn * 5, 0);
    this.ring.scale.setScalar(1 - warn * 0.25);
    this.hot.visible = warn > 0;
  }
}

const COATS = [['#c2413b', '#f3e4c6'], ['#2f6fb0', '#e8eef7'], ['#3f8a5a', '#f1dfae'], ['#7a4fa8', '#f4d9ea'], ['#c98a2b', '#5a3420'], ['#d1577f', '#fff1f4']];
export interface Dress { coat: string; trim: string; skin: string; hair: string; long: boolean; staff: boolean; beard: boolean }
export const dressFor = (seed: number): Dress => ({
  coat: COATS[Math.floor(rnd(seed) * 6)][0], trim: COATS[Math.floor(rnd(seed) * 6)][1], skin: ['#f1c7a3', '#d9a077', '#9a6442', '#6d4330'][Math.floor(rnd(seed, 2) * 4)],
  hair: ['#2b1d18', '#7a4a2a', '#c9a35a', '#e6e8ee'][Math.floor(rnd(seed, 3) * 4)], long: rnd(seed, 4) > 0.5, staff: false, beard: rnd(seed, 5) > 0.7,
});

/** Someone from the village, about 120 tall. */
export class Townsman extends Body {
  private readonly head: THREE.Group;
  private readonly arms: THREE.Group[];
  constructor(d: Dress) {
    super();
    const { k, pivot } = this;
    const coat = k.skin(d.coat);
    const trim = k.skin(d.trim);
    for (const s of [-1, 1]) {
      k.add(pivot, capsule(d.long ? 12 : 24, 6.6, 5.4), k.skin('#2f3a4f'), [s * 7.4, d.long ? 24 : 34, 0]);
      k.ball(pivot, k.skin('#4a3223', 0.2), [s * 7.6, 5, 3], [7, 5.6, 10.6]);
    }
    k.add(pivot, lathe([[0, 84], [10, 82], [15, 74], [15.6, 58], [17, d.long ? 30 : 38], [19, d.long ? 17 : 32], [0, d.long ? 17 : 32]]), coat, [0, 0, 0], [1, 1, 0.84]);
    k.add(pivot, new THREE.TorusGeometry(d.long ? 18.6 : 18, 3.4, 8, 26), trim, [0, d.long ? 18 : 33, 0], [1, 0.84, 1], [Math.PI / 2, 0, 0]);
    k.add(pivot, new THREE.TorusGeometry(16, 1.8, 8, 26), k.skin('#3a2a20'), [0, 55, 0], [1, 0.86, 1], [Math.PI / 2, 0, 0]);
    k.add(pivot, new THREE.TorusGeometry(9.4, 4.6, 10, 22), trim, [0, 83, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    this.arms = [-1, 1].map((s) => {
      const g = this.part([s * 15, 77, 0]);
      k.add(g, capsule(17, 5.8, 5), coat);
      k.add(g, capsule(15, 5, 4.6), coat, [0, -17, 0], [1, 1, 1], [-0.25, 0, 0]);
      k.add(g, new THREE.TorusGeometry(4.8, 1.9, 8, 16), trim, [0, -30, 3.4], [1, 1, 1], [Math.PI / 2 - 0.25, 0, 0]);
      k.ball(g, k.skin('#39465e'), [0, -35, 4.4], [4.8, 5.4, 4.8]);
      if (d.staff && s > 0) k.add(g, new THREE.CylinderGeometry(1.7, 2.1, 118, 8), k.skin('#7a5536'), [3, -26, 8]);
      return g;
    });
    const h = (this.head = this.part([0, 100, 0]));
    const skin = k.skin(d.skin, 0.06);
    k.ball(h, skin, [0, 0, 1], [13, 14.4, 13]);
    k.ball(h, k.skin(d.hair), [0, 2, -3.4], [14, 14.6, 12.4]);
    for (const s of [-1, 1]) {
      k.ball(h, k.glow('#ffffff'), [s * 4.8, 1.6, 12.4], [2.9, 3.1, 1.6], false);
      k.ball(h, k.glow('#1a2233'), [s * 4.7, 1.4, 13.6], [1.6, 1.9, 1], false);
      k.ball(h, k.skin(d.hair), [s * 4.9, 6, 12.8], [3.4, 1, 1.2], false, [0, 0, s * -0.12]);
      k.ball(h, k.skin(mix(d.skin, '#e2564f', 0.35)), [s * 7.6, -3.4, 10.6], [2.4, 1.7, 1.2], false);
    }
    k.ball(h, skin, [0, -1.4, 14.2], [2.2, 2.2, 2.2]);
    if (d.beard) k.ball(h, k.skin(d.hair), [0, -9.4, 7], [9.6, 9, 7.4]);
    else k.add(h, new THREE.TorusGeometry(3.4, 0.7, 6, 14, 1.9), k.glow('#7a2a2a'), [0, -4, 12.6], [1, 1, 1], [0, 0, -Math.PI / 2 - 0.95], false);
    k.add(h, new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), k.skin(d.coat), [0, 5, -0.6], [15.2, 14, 14.8]);
    k.add(h, new THREE.TorusGeometry(14.4, 3.2, 10, 26), trim, [0, 5.6, -0.6], [1, 1, 1], [Math.PI / 2, 0, 0]);
    k.ball(h, trim, [0, 20, -0.6], [4.4, 4.4, 4.4]);
    this.seal();
  }
  set(t: number, mood: 'idle' | 'wave' | 'talk' | 'cheer'): void {
    const slow = Math.sin(t * 1.9);
    this.pivot.rotation.y = 0.45;
    this.pivot.position.y = mood === 'cheer' ? Math.abs(Math.sin(t * 6)) * 9 : slow * 0.6;
    this.head.rotation.set(mood === 'talk' ? Math.sin(t * 5) * 0.08 : 0, Math.sin(t * 0.6) * 0.3, slow * 0.04);
    this.arms[0].rotation.z = mood === 'cheer' ? -2.6 - Math.sin(t * 9) * 0.3 : -0.14;
    this.arms[1].rotation.z = mood === 'cheer' ? 2.6 + Math.sin(t * 8) * 0.3 : mood === 'wave' ? 2.5 + Math.sin(t * 8) * 0.35 : 0.14;
    this.arms[0].rotation.x = mood === 'talk' ? -0.9 + Math.sin(t * 3.4) * 0.3 : 0;
  }
}
