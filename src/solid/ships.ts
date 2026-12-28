import * as THREE from 'three';
import { Body } from './beasts';
import { capsule, fur, mix, rnd } from './figure';
import { Seat, type RigLook } from './riders';

/** Everything that flies in Orbit. Heroes point right, the rest point left. */

const SPIN: [number, number, number] = [0, 0, Math.PI / 2];
const glass = () => new THREE.MeshBasicMaterial({ color: '#c8ecff', transparent: true, opacity: 0.2, depthWrite: false });

export class HeroShip extends Body {
  private readonly fire: THREE.Group;
  private readonly seat = new Seat();
  constructor(color: string) {
    super();
    const { k, pivot } = this;
    const hull = k.skin('#eef3f9', 0.6);
    const trim = k.skin(color, 0.5);
    const iron = k.skin('#33415a', 0.4);
    k.ball(pivot, hull, [4, -13, 0], [66, 18, 27]);
    k.ball(pivot, trim, [54, -14, 0], [27, 10, 15]);
    k.ball(pivot, trim, [2, -20, 0], [56, 13, 24]);
    k.add(pivot, new THREE.TorusGeometry(33, 4, 10, 32), iron, [4, -4, 0], [1, 0.72, 1], [Math.PI / 2, 0, 0]);
    for (const z of [-1, 1]) {
      // Swept wings with lights on their tips, a gun under each
      k.add(pivot, new THREE.CylinderGeometry(13, 27, 62, 4), trim, [-18, -16, z * 46], [1, 1, 0.16], [z * Math.PI / 2, 0, 0.32]);
      k.ball(pivot, k.glow(z > 0 ? '#7df1ff' : '#ff8aa0'), [-32, -14, z * 78], [6, 3, 3], false);
      k.add(pivot, new THREE.CylinderGeometry(3.4, 4.4, 58, 10), iron, [30, -23, z * 27], [1, 1, 1], SPIN);
      k.add(pivot, capsule(26, 9, 8), hull, [-30, -12, z * 17], [1, 1, 1], [0, 0, -Math.PI / 2]);
      k.add(pivot, new THREE.CylinderGeometry(9, 7, 13, 14), iron, [-60, -12, z * 17], [1, 1, 1], SPIN);
    }
    k.add(pivot, new THREE.CylinderGeometry(4, 15, 30, 4), trim, [-43, 10, 0], [1, 1, 0.2], [0, 0, 0.5]);
    this.fire = this.part([-66, -12, 0]);
    for (const z of [-17, 17]) for (const [r, l, c] of [[8.4, 46, color], [5.4, 32, '#ffffff']] as const) k.add(this.fire, new THREE.ConeGeometry(r, l, 12), k.glow(c), [-l / 2, 0, z], [1, 1, 1], SPIN, false);
    this.seal();
    pivot.add(this.seat.root);
    this.seat.root.position.set(2, -44, 0);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 26, 14, 0, Math.PI * 2, 0, Math.PI / 2), glass());
    dome.position.set(4, -5, 0);
    dome.scale.set(37, 52, 26);
    const shine = new THREE.Mesh(new THREE.TorusGeometry(31, 1.8, 6, 16, 0.9), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 }));
    shine.position.set(4, 2, 24);
    shine.rotation.z = 1.9;
    pivot.add(dome, shine);
  }
  set(look: RigLook, tilt: number, roll: number, boost: boolean, t: number): void {
    this.pivot.rotation.set(0.24 + roll, -0.38, -tilt * 0.24);
    this.fire.scale.set((boost ? 2 : 1) * (1 + Math.sin(t * 50) * 0.16), 1, 1);
    this.seat.set(look, false, 0);
  }
}

export class Drop extends Body {
  private readonly fire: THREE.Group;
  constructor(color: string) {
    super();
    const { k, pivot } = this;
    k.ball(pivot, k.skin(color, 0.7), [-2, 0, 0], [13, 11.6, 11.6]);
    k.add(pivot, new THREE.ConeGeometry(10, 18, 16), k.skin(color, 0.7), [12, 0, 0], [1, 1, 1], [0, 0, -Math.PI / 2]);
    k.ball(pivot, k.glow('#ffffff'), [3, 3, 9], [4.4, 5, 3], false);
    k.ball(pivot, k.glow('#101a2c'), [4.6, 3, 11.4], [2, 2.6, 1.6], false);
    for (const z of [-1, 1]) k.ball(pivot, k.skin('#eef3f9', 0.4), [-6, -2, z * 13], [9, 2.4, 7]);
    this.fire = this.part([-13, 0, 0]);
    k.add(this.fire, new THREE.ConeGeometry(5, 18, 10), k.glow('#fde047'), [-8, 0, 0], [1, 1, 1], SPIN, false);
    this.seal();
  }
  set(t: number): void {
    this.pivot.rotation.set(0.2, -0.4, Math.sin(t * 2) * 0.08);
    this.fire.scale.x = 1 + Math.sin(t * 40) * 0.3;
  }
}

export class Raider extends Body {
  private readonly spin: THREE.Group;
  private readonly hot: THREE.Group;
  constructor(private readonly kind: string, accent: string) {
    super();
    const { k, pivot } = this;
    const dark = k.skin(mix(accent, '#1a2544', 0.62), 0.4);
    const lit = k.skin(accent, 0.5);
    const iron = k.skin('#56657f', 0.4);
    const spin = (this.spin = this.part());
    this.hot = this.part();
    const eye = (x: number, y: number, z: number, r: number) => {
      k.ball(pivot, k.skin('#0c1224', 0.6), [x + r * 0.5, y, z - r * 0.4], [r * 1.5, r * 1.4, r * 1.2]);
      k.ball(pivot, k.glow('#ff7d92'), [x, y, z], [r, r, r], false);
      k.ball(pivot, k.glow('#fff1f2'), [x - r * 0.4, y + r * 0.2, z + r * 0.6], [r * 0.45, r * 0.45, r * 0.45], false);
      k.ball(this.hot, k.glow('#ffd0d8'), [x - 1, y, z + 1], [r * 1.5, r * 1.5, r * 1.2], false);
    };
    if (kind === 'drone') {
      k.ball(pivot, dark, [0, 0, 0], [22, 9, 14]);
      k.ball(pivot, lit, [3, 6, 0], [13, 6, 9]);
      for (const z of [-1, 1]) k.add(pivot, new THREE.ConeGeometry(9, 32, 4), lit, [8, 0, z * 21], [1, 1, 0.3], [z * 1.35, 0, -0.5]);
      eye(-15, 0, 7, 5);
    } else if (kind === 'weaver') {
      for (let i = 0; i < 4; i++) k.ball(pivot, i % 2 ? lit : dark, [-6 + i * 10, 0, 0], [13 - i * 2, 13 - i * 2, 13 - i * 2]);
      for (const y of [-1, 1]) for (const z of [-1, 1]) k.ball(spin, k.skin('#dff1ff', 0.6), [10, y * 17, z * 9], [15, 11, 1.6], true, [0, 0, y * 0.6]);
      eye(-14, 1, 8, 5);
    } else if (kind === 'turret') {
      const g = new THREE.IcosahedronGeometry(1, 1);
      k.add(pivot, g, k.skin('#6b8bb0', 0.1), [0, -8, 0], [40, 20, 28]);
      k.ball(pivot, dark, [0, 12, 0], [20, 14, 18]);
      k.add(pivot, new THREE.CylinderGeometry(5, 6, 36, 12), iron, [-26, 14, 8], [1, 1, 1], SPIN);
      k.add(pivot, new THREE.TorusGeometry(18, 3, 8, 24), lit, [0, 6, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
      eye(-6, 18, 15, 4.6);
    } else if (kind === 'sniper') {
      k.ball(pivot, dark, [8, 0, 0], [25, 14, 14]);
      k.add(pivot, new THREE.CylinderGeometry(3, 5, 46, 12), iron, [-34, 0, 0], [1, 1, 1], SPIN);
      k.add(pivot, new THREE.CylinderGeometry(5.4, 5.4, 6, 12), lit, [-54, 0, 0], [1, 1, 1], SPIN);
      for (const y of [-1, 1]) for (const z of [-1, 1]) k.add(pivot, new THREE.ConeGeometry(7, 34, 4), lit, [22, y * 19, z * 12], [1, 1, 0.3], [z * 0.5, 0, y > 0 ? -0.6 : Math.PI + 0.6]);
      eye(0, 3, 12, 6);
    } else if (kind === 'bomber') {
      k.ball(pivot, dark, [0, 0, 0], [35, 28, 28]);
      k.add(pivot, new THREE.TorusGeometry(30, 5, 10, 32), lit, [0, 2, 0], [1.1, 1, 1], [Math.PI / 2, 0, 0]);
      k.add(pivot, new THREE.ConeGeometry(10, 22, 5), lit, [6, 32, 0]);
      for (let i = 0; i < 3; i++) k.ball(pivot, k.glow('#fde047'), [-15 + i * 15, -20, 14], [5, 5, 5], false);
      for (const z of [-1, 1]) k.add(pivot, new THREE.CylinderGeometry(9, 7, 16, 12), iron, [32, -4, z * 15], [1, 1, 1], SPIN);
      eye(-22, 8, 17, 7);
    } else if (kind === 'ram') {
      k.add(pivot, new THREE.ConeGeometry(18, 46, 8), k.skin('#dbe5f0', 0.6), [-20, 0, 0], [1, 1, 1], SPIN);
      k.ball(pivot, dark, [10, 0, 0], [22, 19, 19]);
      for (const y of [-1, 1]) k.add(pivot, new THREE.ConeGeometry(8, 34, 6), lit, [22, y * 20, 0], [1, 1, 1], [0, 0, y > 0 ? -0.9 : Math.PI + 0.9]);
      eye(4, 6, 16, 5);
    } else {
      k.ball(pivot, dark, [8, 0, 0], [92, 34, 40]);
      k.ball(pivot, lit, [-30, 14, 0], [58, 22, 30]);
      k.add(pivot, new THREE.BoxGeometry(70, 24, 34), dark, [40, 36, 0]);
      k.add(pivot, new THREE.BoxGeometry(30, 14, 22), lit, [48, 54, 0]);
      for (let i = 0; i < 4; i++) k.add(pivot, new THREE.BoxGeometry(17, 13, 6), k.glow('#ffd76a'), [-10 + i * 25, -8, 37 - Math.abs(i - 1.2) * 2], [1, 1, 1], [0, 0, 0], false);
      for (const z of [-1, 1]) for (const y of [-14, 14]) k.add(pivot, new THREE.CylinderGeometry(11, 8, 22, 14), iron, [98, y, z * 17], [1, 1, 1], SPIN);
      eye(-66, 6, 22, 9);
    }
    this.seal();
  }
  set(t: number, tell: number): void {
    this.pivot.rotation.set(0.24, 0.42 + Math.sin(t * 1.4) * 0.1, this.kind === 'weaver' ? Math.sin(t * 6) * 0.25 : Math.sin(t * 2) * 0.05);
    this.pivot.position.x = tell > 0 && this.kind === 'ram' ? Math.sin(t * 60) * 2.5 : 0;
    this.spin.rotation.x = Math.sin(t * 22) * 0.5;
    this.hot.visible = tell > 0;
  }
}

/** Ice, or glowing stone in hot worlds. */
export class Chunk extends Body {
  constructor(seed: number, hot: boolean) {
    super();
    const { k, pivot } = this;
    const g = new THREE.IcosahedronGeometry(1, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const q = 0.82 + rnd(Math.round(p.getX(i) * 31 + p.getY(i) * 57 + p.getZ(i) * 83), seed) * 0.34;
      p.setXYZ(i, p.getX(i) * q, p.getY(i) * q, p.getZ(i) * q);
    }
    g.computeVertexNormals();
    k.add(pivot, g, k.skin(hot ? '#6b3a2c' : '#83aed6', hot ? 0.05 : 0.5), [0, 0, 0], [30, 30, 30]);
    for (let i = 0; i < 6; i++) {
      const a = i * 2.2 + seed;
      const b = Math.sin(i * 1.7 + seed) * 0.9;
      k.ball(pivot, hot ? k.glow('#ff8a34') : k.skin('#e9f6ff', 0.3), [Math.cos(a) * Math.cos(b) * 25, Math.sin(b) * 25, Math.sin(a) * Math.cos(b) * 25], [7, 6, 7], !hot);
    }
    this.seal();
  }
  set(r: number, spin: number): void {
    this.pivot.scale.setScalar(r / 30);
    this.pivot.rotation.set(spin * 0.7, spin, spin * 0.5);
  }
}

export class Spiker extends Body {
  private readonly hot: THREE.Group;
  constructor() {
    super();
    const { k, pivot } = this;
    k.ball(pivot, k.skin('#33425c', 0.4), [0, 0, 0], [16, 16, 16]);
    for (let i = 0; i < 14; i++) {
      const y = 1 - ((i + 0.5) / 14) * 2;
      const a = i * 2.4;
      const n = new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n));
      k.add(pivot, new THREE.ConeGeometry(3, 13, 6), k.skin('#a9b8cc', 0.5), [n.x * 19, n.y * 19, n.z * 19], [1, 1, 1], [e.x, e.y, e.z]);
    }
    this.hot = this.part();
    for (const [x, y] of [[0, 0], [11, 8], [-11, -7]] as const) k.ball(this.hot, k.glow('#ff7d92'), [x, y, x ? 9 : 15], [4, 4, 3], false);
    this.seal();
  }
  set(t: number, on: boolean): void {
    this.pivot.rotation.set(0, Math.sin(t) * 0.6, t * 0.6);
    this.hot.visible = on;
  }
}

/** Boss ships wear a beast's face. */
export class Dread extends Body {
  private readonly jaw: THREE.Group;
  private readonly heat: THREE.Group;
  private readonly rage: THREE.Group;
  private readonly orbit: THREE.Group;
  private readonly necks: THREE.Group[];
  constructor(accent: string, look: number) {
    super();
    const { k, pivot } = this;
    const dark = mix(accent, '#101a36', 0.7);
    const mid = k.skin(mix(accent, '#1a2544', 0.3), 0.3);
    const bone = k.skin('#eef3fa', 0.5);
    const iron = k.skin('#46546e', 0.4);
    k.ball(pivot, k.skin(dark), [12, 0, -8], [92, 92, 70]);
    fur(pivot, k.skin('#ffffff'), 420, (i) => {
      const y = 1 - ((i + 0.5) / 420) * 2;
      const a = i * 2.4;
      const q = Math.sqrt(1 - y * y);
      const n = new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q);
      return n.x < -0.35 && n.z > 0.1 ? null : { p: new THREE.Vector3(12 + n.x * 88, n.y * 88, -8 + n.z * 66), n, len: 24 + rnd(i) * 16, flow: new THREE.Vector3(0.9, -0.3, 0) };
    }, mix(accent, '#ffffff', 0.25), dark);
    k.ball(pivot, mid, [-28, 2, 20], [66, 62, 52]);
    k.ball(pivot, k.skin(mix(accent, '#ffffff', 0.35), 0.3), [-58, -22, 34], [36, 24, 28]);
    for (const [x, z] of [[-66, 58], [-14, 72]] as const) {
      k.ball(pivot, k.skin('#0a1022', 0.5), [x, 22, z], [18, 13, 8]);
      k.ball(pivot, k.glow('#ffffff'), [x - 2, 21, z + 6], [10, 7, 4], false);
      k.ball(pivot, mid, [x, 35, z + 2], [21, 7, 8], true, [0, 0, x < -40 ? -0.3 : 0.3]);
    }
    for (const y of [-1, 1]) {
      k.add(pivot, new THREE.ConeGeometry(15, 84, 9), bone, [-22, y > 0 ? 98 : -96, 0], [1, 1, 1], [0, 0, y > 0 ? 0.5 : Math.PI - 0.5]);
      k.add(pivot, new THREE.ConeGeometry(26, 116, 4), mid, [92, y * 84, 0], [1, 1, 0.24], [0, 0, y > 0 ? -0.9 : Math.PI + 0.9]);
      k.add(pivot, new THREE.CylinderGeometry(9, 12, 78, 14), iron, [-52, y * 90, 26], [1, 1, 1], SPIN);
    }
    this.jaw = this.part([-48, -34, 40]);
    k.ball(this.jaw, k.skin('#130a1c', 0.3), [0, 0, 0], [31, 13, 24]);
    for (let i = 0; i < 5; i++) k.add(this.jaw, new THREE.ConeGeometry(4, 13, 6), bone, [-24 + i * 11, 6, 22 - Math.abs(i - 2.4) * 2], [1, 1, 1], [Math.PI, 0, 0]);
    this.heat = this.part();
    k.ball(this.heat, k.glow('#fde047'), [-52, -36, 56], [24, 15, 12], false);
    for (const y of [-1, 1]) k.ball(this.heat, k.glow('#fde047'), [-94, y * 90, 26], [11, 11, 11], false);
    this.rage = this.part();
    for (const [x, z] of [[-66, 58], [-14, 72]] as const) k.ball(this.rage, k.glow('#ff5570'), [x - 2, 21, z + 7], [13, 9, 5], false);
    this.orbit = this.part();
    if (look % 3 === 1) for (let i = 0; i < 10; i++) k.add(this.orbit, new THREE.IcosahedronGeometry(14, 0), i % 2 ? k.skin(accent, 0.6) : bone, [Math.cos((i / 10) * 6.283) * 154, Math.sin((i / 10) * 6.283) * 154, 0]);
    this.necks = look % 3 === 2 ? [-1, 1].map((y) => {
      const g = this.part([0, y * 70, 0]);
      for (let i = 0; i < 6; i++) k.ball(g, i % 2 ? mid : k.skin(dark), [-18 - i * 17, y * i * 13, 0], [25 - i * 1.8, 25 - i * 1.8, 25 - i * 1.8]);
      k.ball(g, mid, [-122, y * 74, 0], [27, 18, 19]);
      k.ball(g, k.glow('#ffd0d8'), [-130, y * 74 + 5, 16], [5, 5, 4], false);
      return g;
    }) : [];
    this.seal();
  }
  set(t: number, phase: number, tell: number): void {
    this.pivot.position.y = -Math.sin(t * 1.6) * 6;
    this.pivot.rotation.set(0.06, 0.3 + Math.sin(t * 0.8) * 0.12, Math.sin(t * 1.1) * 0.03);
    this.jaw.scale.y = 0.8 + tell * 2 + Math.sin(t * 3) * 0.1;
    this.heat.visible = tell > 0;
    this.rage.visible = phase >= 3;
    this.orbit.rotation.z = t * 0.7;
    this.necks.forEach((g, i) => (g.rotation.z = Math.sin(t * 2.2 + i) * 0.14));
  }
}
