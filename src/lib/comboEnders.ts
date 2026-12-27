import { toRosterCharacterId } from '../data/characterRoster';
import type { CharacterId, RosterCharacterId } from '../types';
import type { StickmanPose } from './stickmanRenderer';

interface EnderHit {
  /** When it lands, 0..1 through the move. */
  at: number;
  reach: number;
  /** Hits behind the hero too. */
  around: boolean;
  /** Times the damage of a plain last cut. */
  power: number;
}

export interface Ender {
  name: string;
  blurb: string;
  /** Seconds. */
  dur: number;
  hits: EnderHit[];
  /** Forward speed at `u`; negative slides back. */
  push: (u: number) => number;
  /** How the body moves: height off the ground, whole turns, and pose. */
  lift: (u: number) => number;
  turn: (u: number) => number;
  pose: (u: number) => [StickmanPose, number];
  paint: (ctx: CanvasRenderingContext2D, p: number, color: string) => void;
}

const INK = '#0b1220';
const cl = (v: number): number => Math.min(1, Math.max(0, v));
const out = (v: number): number => 1 - (1 - cl(v)) ** 3;
const rnd = (i: number, s = 0): number => {
  const v = Math.sin(i * 73.1 + s * 19.7) * 43758.5;
  return v - Math.floor(v);
};
/** Up fast, hang, and down hard at `land`. */
const leap = (u: number, land: number, h: number): number => (u >= land ? 0 : h * Math.sin(Math.PI * cl(u / land) ** 0.75));

type Ctx = CanvasRenderingContext2D;
function poly(ctx: Ctx, pts: number[], fill: string, line = 3): void {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (line) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = line;
    ctx.stroke();
  }
}
function dot(ctx: Ctx, x: number, y: number, r: number, fill: string, line = 0): void {
  if (r <= 0) return;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (line) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = line;
    ctx.stroke();
  }
}
function blade(ctx: Ctx, x: number, y: number, a: number, len: number, w: number, fill: string): void {
  if (w <= 0) return;
  const c = Math.cos(a);
  const s = Math.sin(a);
  poly(ctx, [x - c * len, y - s * len, x - s * w, y + c * w, x + c * len, y + s * len, x + s * w, y - c * w], fill, 0);
}

/** Painted with the hero's feet at 0,0 and facing right; `p` runs 0..1 from the last hit. */
export const ENDERS: Record<RosterCharacterId, Ender> = {
  lofi_yeti: {
    name: 'Icebreaker', blurb: 'Leaps high and drives the blade into the ground. Ice bursts up all around.', dur: 0.72,
    hits: [{ at: 0.58, reach: 190, around: true, power: 1.5 }],
    push: (u) => (u < 0.58 ? 300 : 0), lift: (u) => leap(u, 0.58, 120), turn: () => 0,
    pose: (u) => (u < 0.4 ? ['jump', 0] : u < 0.58 ? ['slash3', 0.25] : ['slash3', Math.min(0.95, 0.5 + (u - 0.58))]),
    paint(ctx, p, color) {
      for (let i = 0; i < 9; i++) {
        const k = i - 4;
        if (k === 0) continue;
        const up = out(p * 4 - Math.abs(k) * 0.28) * (1 - cl((p - 0.55) / 0.45));
        const h = (126 - Math.abs(k) * 20) * up;
        if (h > 3) poly(ctx, [30 + k * 38 - 15, 2, 30 + k * 45, -h, 30 + k * 38 + 15, 2], i % 2 ? color : '#e0f2fe');
      }
    },
  },
  walrus: {
    name: 'Harbour Wheel', blurb: 'Whirls the weapon around twice, hitting everyone three times.', dur: 0.95,
    hits: [{ at: 0.22, reach: 150, around: true, power: 0.5 }, { at: 0.46, reach: 165, around: true, power: 0.5 }, { at: 0.72, reach: 210, around: true, power: 0.9 }],
    push: (u) => (u < 0.75 ? 190 : 0), lift: () => 0, turn: () => 0,
    pose: (u) => (u < 0.76 ? ['spin', (u * 2.7) % 1] : ['slash3', 0.75]),
    paint(ctx, p, color) {
      for (let i = 0; i < 3; i++) {
        const r = 215 * out(p * 1.5 - i * 0.12);
        if (r <= 0) continue;
        ctx.strokeStyle = i ? '#f0fdfa' : color;
        ctx.globalAlpha = 1 - p;
        ctx.lineWidth = (20 - i * 6) * (1 - p) + 1;
        ctx.beginPath();
        ctx.ellipse(0, -28, r, r * 0.27, 0, p * 5 + i * 2, p * 5 + i * 2 + 4.6);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      for (let i = 0; i < 12; i++) dot(ctx, (i % 2 ? 1 : -1) * (40 + out(p) * (70 + rnd(i) * 130)), -8 - rnd(i, 1) * 34 * out(p), (9 + rnd(i, 2) * 13) * (1 - p), 'rgba(226,232,240,0.9)');
    },
  },
  ika: {
    name: 'Ink Trail', blurb: 'Dashes clean through the foe. The cuts land a moment later.', dur: 0.78,
    hits: [{ at: 0.12, reach: 130, around: false, power: 0.45 }, { at: 0.66, reach: 270, around: true, power: 1.15 }],
    push: (u) => (u < 0.3 ? 1150 : 0), lift: () => 0, turn: () => 0,
    pose: (u) => (u < 0.3 ? ['slide', 0] : u < 0.62 ? ['guard', 0] : ['slash2', cl((u - 0.62) * 2.6)]),
    paint(ctx, p, color) {
      const x = -130;
      for (let i = 0; i < 7; i++) {
        const q = cl(p * 2.1 - i * 0.09);
        if (q <= 0 || q >= 1) continue;
        const a = [-0.75, 0.7, 0, -1.3, 0.35, -0.3, 1.25][i];
        const ox = x + (rnd(i) - 0.5) * 90;
        blade(ctx, ox, -56, a, 165 * out(q * 2), 11 * (1 - q), '#2a0f38');
        blade(ctx, ox, -56, a, 158 * out(q * 2), 5.5 * (1 - q), i % 2 ? '#ffffff' : color);
      }
      for (let i = 0; i < 14; i++) {
        const a = rnd(i, 3) * Math.PI * 2;
        const d = out(p) * (30 + rnd(i, 4) * 130);
        dot(ctx, x + Math.cos(a) * d, -56 + Math.sin(a) * d + p * p * 70, (4 + rnd(i, 5) * 9) * (1 - p), i % 3 ? '#2a0f38' : color);
      }
    },
  },
  scallop: {
    name: 'Pearl Vault', blurb: 'Somersaults over the top and stabs down in a fan of light.', dur: 0.76,
    hits: [{ at: 0.6, reach: 205, around: true, power: 1.45 }],
    push: (u) => (u < 0.6 ? 430 : 0), lift: (u) => leap(u, 0.6, 105), turn: (u) => cl(u / 0.52),
    pose: (u) => (u < 0.5 ? ['jump', 0] : ['slash3', cl(0.3 + (u - 0.5) * 1.4)]),
    paint(ctx, p, color) {
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI * (0.08 + (i / 8) * 0.84);
        const r = 170 * out(p * 2);
        ctx.globalAlpha = 1 - p;
        poly(ctx, [45, -4, 45 + Math.cos(a - 0.12) * r, -4 + Math.sin(a - 0.12) * r, 45 + Math.cos(a) * r * 1.12, -4 + Math.sin(a) * r * 1.12, 45 + Math.cos(a + 0.12) * r, -4 + Math.sin(a + 0.12) * r], i % 2 ? '#fff7ed' : color);
        ctx.globalAlpha = 1;
        dot(ctx, 45 + Math.cos(a) * (60 + out(p) * 165), -4 + Math.sin(a) * (60 + out(p) * 165), 8 * (1 - p), '#fffbeb', 2);
      }
    },
  },
  sui_droplet: {
    name: 'Riptide', blurb: 'Backflips out of reach and lets go of one huge jet of water.', dur: 0.8,
    hits: [{ at: 0.56, reach: 460, around: false, power: 1.3 }],
    push: (u) => (u < 0.42 ? -260 : u < 0.62 ? -90 : 0), lift: (u) => leap(u, 0.45, 80), turn: (u) => -cl(u / 0.42),
    pose: (u) => (u < 0.45 ? ['jump', 0] : ['shoot', cl((u - 0.45) * 1.7)]),
    paint(ctx, p, color) {
      const len = 460 * out(p * 3);
      const wide = 46 * (1 - cl((p - 0.35) / 0.65));
      if (wide < 1) return;
      for (const [k, tint] of [[1.25, INK], [1.08, '#0ea5e9'], [0.7, color], [0.32, '#ffffff']] as const) {
        ctx.fillStyle = tint;
        ctx.beginPath();
        ctx.moveTo(48, -58 - 7 * k);
        for (let i = 0; i <= 12; i++) ctx.lineTo(48 + (len * i) / 12, -58 - wide * k * (0.35 + (i / 12) * 0.65) - Math.sin(i * 1.6 - p * 30) * 5);
        for (let i = 12; i >= 0; i--) ctx.lineTo(48 + (len * i) / 12, -58 + wide * k * (0.35 + (i / 12) * 0.65) + Math.sin(i * 1.3 - p * 30) * 5);
        ctx.fill();
      }
      for (let i = 0; i < 12; i++) dot(ctx, 48 + len + (rnd(i) - 0.4) * 60, -58 + (rnd(i, 1) - 0.5) * wide * 3.4, (8 + rnd(i, 2) * 14) * (1 - p), i % 3 ? '#e0f2fe' : '#ffffff');
    },
  },
  cetus: {
    name: 'Depth Charge', blurb: 'Jumps and lands so hard that geysers burst up on both sides.', dur: 0.86,
    hits: [{ at: 0.6, reach: 235, around: true, power: 1.4 }],
    push: (u) => (u < 0.6 ? 170 : 0), lift: (u) => leap(u, 0.6, 145), turn: () => 0,
    pose: (u) => (u < 0.34 ? ['jump', 0] : u < 0.6 ? ['shoot', 0.3] : ['land', 0]),
    paint(ctx, p, color) {
      for (let i = 0; i < 6; i++) {
        const side = i % 2 ? 1 : -1;
        const step = Math.floor(i / 2);
        const q = cl(p * 1.9 - step * 0.22);
        const h = (150 - step * 28) * Math.sin(q * Math.PI);
        const x = side * (58 + step * 66);
        if (h < 3) continue;
        poly(ctx, [x - 22, 2, x - 13, -h * 0.75, x - 20, -h, x, -h * 0.9, x + 19, -h * 1.06, x + 13, -h * 0.72, x + 22, 2], step % 2 ? '#a7f3d0' : color);
        poly(ctx, [x - 8, 0, x - 4, -h * 0.8, x + 5, -h * 0.8, x + 8, 0], '#ecfdf5', 0);
      }
    },
  },
  blub: {
    name: 'Bubble Wheel', blurb: 'Cartwheels forward, spraying a ring of bubbles that all burst.', dur: 0.8,
    hits: [{ at: 0.3, reach: 130, around: true, power: 0.5 }, { at: 0.62, reach: 215, around: true, power: 1 }],
    push: (u) => (u < 0.6 ? 400 : 0), lift: (u) => leap(u, 0.6, 46), turn: (u) => cl(u / 0.58) * 2,
    pose: (u) => (u < 0.6 ? ['jump', 0] : ['shoot', 0.5]),
    paint(ctx, p, color) {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + p;
        const d = 40 + out(p * 1.4) * (105 + (i % 3) * 34);
        const popped = p > 0.5 + (i % 5) * 0.06;
        const r = 12 + (i % 3) * 6;
        const x = Math.cos(a) * d;
        const y = -56 + Math.sin(a) * d * 0.8;
        ctx.lineWidth = 3;
        if (!popped) {
          dot(ctx, x, y, r, 'rgba(255,255,255,0.28)');
          ctx.strokeStyle = i % 2 ? color : '#f9a8d4';
          ctx.stroke();
          dot(ctx, x - r * 0.35, y - r * 0.35, r * 0.24, '#ffffff');
        } else {
          ctx.strokeStyle = '#ffffff';
          ctx.globalAlpha = 1 - p;
          for (let k = 0; k < 6; k++) {
            ctx.beginPath();
            ctx.moveTo(x + Math.cos(k * 1.05) * r, y + Math.sin(k * 1.05) * r);
            ctx.lineTo(x + Math.cos(k * 1.05) * r * 1.7, y + Math.sin(k * 1.05) * r * 1.7);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
      }
    },
  },
  node_x: {
    name: 'Hard Fork', blurb: 'Plants both feet, takes aim and fires a beam that splits in two.', dur: 0.88,
    hits: [{ at: 0.58, reach: 540, around: false, power: 1.3 }],
    push: (u) => (u > 0.58 && u < 0.76 ? -230 : 0), lift: () => 0, turn: () => 0,
    pose: (u) => ['shoot', u < 0.56 ? 0.28 : cl(0.3 + (u - 0.56))],
    paint(ctx, p, color) {
      const w = 17 * (1 - cl((p - 0.3) / 0.7));
      const len = out(p * 4);
      if (w > 0.5) for (const [k, tint] of [[1.9, INK], [1.45, color], [0.6, '#ffffff']] as const) {
        ctx.strokeStyle = tint;
        ctx.lineWidth = w * k;
        ctx.lineJoin = 'miter';
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(52, -58);
          ctx.lineTo(52 + 170 * len, -58);
          ctx.lineTo(52 + 230 * len, -58 + side * 34 * len);
          ctx.lineTo(52 + 500 * len, -58 + side * 34 * len);
          ctx.stroke();
        }
      }
      for (let i = 0; i < 3; i++) {
        ctx.globalAlpha = 1 - p;
        ctx.strokeStyle = i % 2 ? '#f0abfc' : color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) ctx.lineTo(60 + Math.cos(k * 1.047 + p * 3) * (24 + out(p) * (40 + i * 26)), -58 + Math.sin(k * 1.047 + p * 3) * (24 + out(p) * (40 + i * 26)));
        ctx.closePath();
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
  },
};

export const getEnder = (id?: CharacterId | string): Ender => ENDERS[toRosterCharacterId(id)];

/** Shots in a row, without a pause, before a gun hero's ender. */
export const shotsToEnder = (cooldown: number): number => Math.max(3, Math.round(1.6 / cooldown));

/** An ender being played by a hero on foot. */
export class EnderRun {
  t = 0;
  private next = 0;
  constructor(readonly move: Ender) {}

  get u(): number {
    return Math.min(1, this.t / this.move.dur);
  }

  get done(): boolean {
    return this.t >= this.move.dur;
  }

  /** The hit that lands during this step, if any; `last` is the big one. */
  step(dt: number): (EnderHit & { last: boolean }) | null {
    this.t += dt;
    const hit = this.move.hits[this.next];
    if (!hit || this.u < hit.at) return null;
    this.next += 1;
    return { ...hit, last: this.next === this.move.hits.length };
  }
}

/** Turns and lifts whatever is drawn next, around the middle of the hero's body. */
export function poseEnder(ctx: Ctx, run: EnderRun | null, x: number, y: number, facing: number, scale = 1): void {
  if (!run) return;
  ctx.translate(x, y - (run.move.lift(run.u) + 50) * scale);
  ctx.rotate(run.move.turn(run.u) * Math.PI * 2 * facing);
  ctx.translate(-x, -y + 50 * scale);
}
