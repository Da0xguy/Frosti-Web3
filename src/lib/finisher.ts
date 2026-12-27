import { getRosterCharacter, toRosterCharacterId } from '../data/characterRoster';
import type { CharacterId, CustomCharacterColors, RosterCharacterId, YetiColorId } from '../types';
import { soundEngine } from './sound';
import { withAlpha } from './stageBackdrops';
import { drawStickmanCharacter } from './stickmanRenderer';

/** What a game asks for when the player lets their move go. */
export interface CutIn {
  /** The whole finishing move, or only the hero's flash of a portrait. */
  full: boolean;
  /** Ends the boss. */
  kill: boolean;
}

/** A boss with this much health left can be finished off. */
export const FINISH_AT = 0.2;

export const FINISHERS: Record<RosterCharacterId, { name: string; blurb: string }> = {
  lofi_yeti: { name: 'Last Blizzard', blurb: 'Five cuts in a whiteout, then the ice shatters.' },
  walrus: { name: 'Anchors Down', blurb: 'Drops a ship’s anchor from the clouds.' },
  ika: { name: 'Thousand Cuts', blurb: 'Lights out. Clones strike from every side.' },
  sui_droplet: { name: 'High Tide', blurb: 'One giant wave sweeps the whole stage.' },
  scallop: { name: 'Pearl Verdict', blurb: 'A giant shell snaps shut on the target.' },
  cetus: { name: 'Whale Fall', blurb: 'A whale leaps out of the deep and lands on them.' },
  blub: { name: 'The Big Pop', blurb: 'Blows them up inside a bubble, then pops it.' },
  node_x: { name: 'Final Block', blurb: 'Locks on, then fires a beam from orbit.' },
};

export const getFinisher = (id?: CharacterId | string): { name: string; blurb: string } => FINISHERS[toRosterCharacterId(id)];

type Ctx = CanvasRenderingContext2D;
const INK = '#0b1220';
/** The blow lands this far through the move. */
const HIT = 0.6;
const cl = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
const out = (v: number): number => 1 - (1 - cl(v)) ** 3;
const into = (v: number): number => cl(v) ** 3;
const rnd = (i: number, salt = 0): number => {
  const s = Math.sin(i * 91.7 + salt * 47.3) * 43758.5;
  return s - Math.floor(s);
};

function shape(ctx: Ctx, pts: number[], fill: string, line = 5): void {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (line) {
    ctx.lineWidth = line;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
}

/** A tapered streak from end to end. */
function streak(ctx: Ctx, x: number, y: number, a: number, len: number, wide: number, color: string): void {
  const c = Math.cos(a) * len;
  const s = Math.sin(a) * len;
  const nx = -Math.sin(a) * wide;
  const ny = Math.cos(a) * wide;
  shape(ctx, [x - c, y - s, x + nx, y + ny, x + c, y + s, x - nx, y - ny], color, 0);
}

function burst(ctx: Ctx, x: number, y: number, p: number, n: number, reach: number, size: number, colors: string[]): void {
  if (p <= 0 || p >= 1) return;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + rnd(i) * 0.6;
    const d = out(p) * reach * (0.45 + rnd(i, 2) * 0.65);
    const r = size * (0.5 + rnd(i, 3)) * (1 - p);
    ctx.save();
    ctx.translate(x + Math.cos(a) * d, y + Math.sin(a) * d + p * p * 90);
    ctx.rotate(a + p * 7);
    shape(ctx, [-r, 0, -r * 0.2, -r * 0.7, r, 0, 0, r * 0.7], colors[i % colors.length], 3);
    ctx.restore();
  }
}

function ringOut(ctx: Ctx, x: number, y: number, p: number, reach: number, color: string): void {
  if (p <= 0 || p >= 1) return;
  ctx.strokeStyle = withAlpha(color, 1 - p);
  ctx.lineWidth = 26 * (1 - p) + 2;
  ctx.beginPath();
  ctx.arc(x, y, out(p) * reach, 0, Math.PI * 2);
  ctx.stroke();
}

type Painter = (ctx: Ctx, w: number, h: number, u: number, x: number, y: number) => void;

const PAINT: Record<RosterCharacterId, Painter> = {
  lofi_yeti(ctx, w, h, u, x, y) {
    ctx.fillStyle = `rgba(186,230,253,${0.4 * Math.sin(cl(u) * Math.PI)})`;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) {
      const px = ((rnd(i) * w * 1.4 + u * 2600 * (0.6 + rnd(i, 1))) % (w * 1.3)) - w * 0.15;
      streak(ctx, px, rnd(i, 2) * h, 0.18, 26 + rnd(i, 3) * 60, 2.5, 'rgba(255,255,255,0.8)');
    }
    const freeze = out((u - 0.1) / 0.42);
    if (u < HIT) {
      // Crystals close around the target
      for (let i = 0; i < 9; i++) {
        const k = (i - 4) / 4;
        const tall = (190 - Math.abs(k) * 90) * freeze;
        const bx = x + k * 95;
        const lean = k * 46 * freeze;
        shape(ctx, [bx - 27, y + 92, bx - 20 + lean * 0.6, y + 92 - tall * 0.7, bx + lean, y + 92 - tall * 1.25, bx + 22 + lean * 0.6, y + 92 - tall * 0.7, bx + 27, y + 92], i % 2 ? 'rgba(125,211,252,0.78)' : 'rgba(224,242,254,0.82)', 4);
      }
    }
    for (let i = 0; i < 5; i++) {
      const p = cl((u - 0.08 - i * 0.09) / 0.2);
      if (p <= 0 || p >= 1) continue;
      const a = [-0.7, 0.75, 0.05, -1.25, 0.4][i];
      streak(ctx, x, y, a, 420 * out(p), 17 * (1 - p), '#38bdf8');
      streak(ctx, x, y, a, 420 * out(p), 9 * (1 - p), '#ffffff');
    }
    const p = (u - HIT) / (1 - HIT);
    ringOut(ctx, x, y, p, 460, '#ffffff');
    burst(ctx, x, y, p, 38, 520, 40, ['#e0f2fe', '#7dd3fc', '#ffffff', '#38bdf8']);
  },

  walrus(ctx, w, h, u, x, y) {
    const fall = cl(u / HIT) ** 2;
    const p = (u - HIT) / (1 - HIT);
    const ground = y + 95;
    ctx.fillStyle = `rgba(4,12,26,${0.55 * fall})`;
    ctx.beginPath();
    ctx.ellipse(x, ground, 60 + 170 * fall, 12 + 26 * fall, 0, 0, Math.PI * 2);
    ctx.fill();
    if (p > 0) {
      // The floor cracks away from the flukes
      ctx.strokeStyle = INK;
      ctx.lineWidth = 7;
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + 0.3;
        ctx.beginPath();
        ctx.moveTo(x, ground);
        for (let s = 1; s < 5; s++) ctx.lineTo(x + Math.cos(a + (rnd(i, s) - 0.5) * 0.5) * s * 78 * out(p * 3), ground + Math.sin(a + (rnd(i, s) - 0.5) * 0.5) * s * 20 * out(p * 3));
        ctx.stroke();
      }
    }
    const ay = -520 + (ground + 500) * fall - (p > 0 ? Math.sin(cl(p * 3) * Math.PI) * 26 : 0);
    ctx.save();
    ctx.translate(x, ay);
    // Chain up into the clouds
    for (let i = 0; i < 16; i++) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 17;
      ctx.beginPath();
      ctx.ellipse(0, -372 - i * 40, i % 2 ? 6 : 15, 25, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 8;
      ctx.stroke();
    }
    const metal = ctx.createLinearGradient(-150, 0, 150, 0);
    metal.addColorStop(0, '#99f6e4');
    metal.addColorStop(0.45, '#2dd4bf');
    metal.addColorStop(1, '#115e59');
    ctx.lineWidth = 9;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.fillStyle = metal;
    ctx.beginPath();
    ctx.arc(0, -318, 38, 0, Math.PI * 2);
    ctx.arc(0, -318, 17, 0, Math.PI * 2, true);
    ctx.fill();
    ctx.stroke();
    shape(ctx, [-108, -258, 108, -258, 108, -226, -108, -226], '#5eead4', 9);
    ctx.fillStyle = metal;
    ctx.beginPath();
    ctx.moveTo(-23, -285);
    ctx.lineTo(23, -285);
    ctx.lineTo(27, -62);
    ctx.quadraticCurveTo(104, -72, 128, -146);
    ctx.lineTo(92, -140);
    ctx.lineTo(150, -218);
    ctx.lineTo(190, -122);
    ctx.lineTo(164, -134);
    ctx.quadraticCurveTo(132, -10, 0, 8);
    ctx.quadraticCurveTo(-132, -10, -164, -134);
    ctx.lineTo(-190, -122);
    ctx.lineTo(-150, -218);
    ctx.lineTo(-92, -140);
    ctx.lineTo(-128, -146);
    ctx.quadraticCurveTo(-104, -72, -27, -62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ringOut(ctx, x, ground, p, 560, '#5eead4');
    if (p > 0) for (let i = 0; i < 12; i++) {
      const side = i % 2 ? 1 : -1;
      const r = (24 + rnd(i) * 44) * (1 - p) * out(p * 4);
      ctx.fillStyle = 'rgba(226,232,240,0.9)';
      ctx.beginPath();
      ctx.arc(x + side * (60 + out(p) * (120 + rnd(i, 4) * 330)), ground - rnd(i, 5) * 60 * out(p), r, 0, Math.PI * 2);
      ctx.fill();
    }
    burst(ctx, x, ground - 20, p, 16, 430, 34, ['#94a3b8', '#cbd5e1', '#64748b']);
  },

  ika(ctx, w, h, u, x, y) {
    // Ink floods the picture and drains after the last cut
    const flood = u < HIT ? out(u / 0.16) : 1 - out((u - HIT) / 0.3);
    ctx.fillStyle = `rgba(22,6,30,${0.93 * flood})`;
    ctx.fillRect(0, 0, w, h);
    if (flood > 0.3) {
      ctx.fillStyle = 'rgba(255,241,246,0.96)';
      ctx.beginPath();
      ctx.arc(x, y, 150 * flood + Math.sin(u * 40) * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#16061e';
      ctx.beginPath();
      ctx.ellipse(x, y + 18, 46, 74, 0, 0, Math.PI * 2);
      ctx.ellipse(x, y - 66, 34, 34, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 22; i++) {
      const p = cl((u - 0.13 - i * 0.02) / 0.11);
      if (p <= 0 || p >= 1) continue;
      const a = rnd(i) * Math.PI;
      const ox = (rnd(i, 1) - 0.5) * 150;
      const oy = (rnd(i, 2) - 0.5) * 170;
      streak(ctx, x + ox, y + oy, a, 640 * out(p), 9 * (1 - p) + 2, i % 3 ? '#fb7185' : '#fdf2f8');
      // The clone that made the cut
      const r = 520 * (p * 2 - 1);
      const cx = x + ox + Math.cos(a) * r;
      const cy = y + oy + Math.sin(a) * r;
      ctx.fillStyle = '#fda4c0';
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 42, cy + Math.sin(a) * 42);
      ctx.lineTo(cx - Math.sin(a) * 17, cy + Math.cos(a) * 17);
      ctx.lineTo(cx - Math.cos(a) * 70, cy - Math.sin(a) * 70);
      ctx.lineTo(cx + Math.sin(a) * 17, cy - Math.cos(a) * 17);
      ctx.fill();
    }
    const p = (u - HIT) / (1 - HIT);
    if (p > 0 && p < 1) {
      streak(ctx, x, y, -0.5, 1100, 30 * (1 - p), '#ffffff');
      for (let i = 0; i < 30; i++) {
        const a = rnd(i, 7) * Math.PI * 2;
        const d = out(p) * (90 + rnd(i, 8) * 430);
        ctx.fillStyle = i % 4 ? '#2a0f38' : '#fb7185';
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d + p * p * 120, (10 + rnd(i, 9) * 26) * (1 - p), (7 + rnd(i, 9) * 15) * (1 - p), a, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  },

  sui_droplet(ctx, w, h, u, x) {
    // The crest reaches the target exactly on the blow, then rolls off the picture
    const front = u < HIT ? -300 + (x + 300) * into(u / HIT) ** 0.6 : x + (w + 700 - x) * into((u - HIT) / (1 - HIT)) ** 0.7;
    const water = (off: number, lift: number, fill: string | CanvasGradient, line: boolean) => {
      const f = front - off;
      const top = h * 0.16 + lift;
      ctx.beginPath();
      ctx.moveTo(f - 1900, h + 40);
      ctx.lineTo(f - 1900, h * 0.72);
      ctx.bezierCurveTo(f - 900, h * 0.7, f - 520, top + 40, f - 170, top);
      ctx.bezierCurveTo(f + 20, top - 22, f + 150, top + 60, f + 120, top + 172);
      ctx.bezierCurveTo(f + 96, top + 92, f + 10, top + 96, f - 30, top + 190);
      ctx.bezierCurveTo(f - 80, h * 0.66, f - 10, h * 0.86, f + 110, h + 40);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (line) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 7;
        ctx.stroke();
      }
    };
    const deep = ctx.createLinearGradient(0, h * 0.15, 0, h);
    deep.addColorStop(0, '#7dd3fc');
    deep.addColorStop(0.45, '#0ea5e9');
    deep.addColorStop(1, '#0c4a6e');
    water(0, 0, deep, true);
    water(120, 62, 'rgba(186,230,253,0.35)', false);
    water(270, 130, 'rgba(224,242,254,0.3)', false);
    // Foam along the lip
    for (let i = 0; i < 17; i++) {
      const k = i / 16;
      ctx.fillStyle = i % 2 ? '#ffffff' : '#e0f2fe';
      ctx.beginPath();
      ctx.arc(front - 230 + k * 350, h * 0.16 + (k > 0.7 ? (k - 0.7) * 480 : Math.sin(k * 5) * -12) + Math.sin(u * 40 + i) * 5, 17 + rnd(i) * 19, 0, Math.PI * 2);
      ctx.fill();
    }
    const p = (u - HIT) / (1 - HIT);
    if (p > 0) for (let i = 0; i < 30; i++) {
      const vx = (rnd(i) - 0.3) * 900;
      ctx.fillStyle = i % 3 ? '#bae6fd' : '#ffffff';
      ctx.beginPath();
      ctx.arc(x + vx * p, h * 0.55 - (rnd(i, 1) * 620 + 160) * p + 900 * p * p, (6 + rnd(i, 2) * 15) * (1 - p), 0, Math.PI * 2);
      ctx.fill();
    }
  },

  scallop(ctx, w, h, u, x, y) {
    const shut = into((u - 0.2) / (HIT - 0.2));
    const p = (u - HIT) / (1 - HIT);
    const grow = out(u / 0.22);
    const fade = p > 0 ? 1 - into(p * 1.1) : 1;
    ctx.save();
    ctx.globalAlpha = 0.85 * fade * grow;
    const glow = ctx.createRadialGradient(x, y, 10, x, y, 330);
    glow.addColorStop(0, '#fffbeb');
    glow.addColorStop(0.35, 'rgba(253,230,138,0.6)');
    glow.addColorStop(1, 'rgba(253,230,138,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = fade;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(x, y + side * (250 * (1 - shut) + 4));
      ctx.scale(grow, side * grow);
      const r = 235;
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      // Scalloped rim, hinge far from the target
      for (let i = 0; i < 8; i++) {
        const a0 = Math.PI - (i / 8) * Math.PI;
        const a1 = Math.PI - ((i + 1) / 8) * Math.PI;
        const m = (a0 + a1) / 2;
        ctx.quadraticCurveTo(Math.cos(m) * r * 1.13, Math.sin(m) * r * 0.86, Math.cos(a1) * r, Math.sin(a1) * r * 0.76);
      }
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 0, 0, r * 0.8);
      g.addColorStop(0, '#fff7ed');
      g.addColorStop(0.5, '#fbcfe8');
      g.addColorStop(1, '#f59e0b');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 9;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(120,53,15,0.5)';
      for (let i = 1; i < 8; i++) {
        const a = Math.PI - (i / 8) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 40, 6);
        ctx.lineTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.7);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
    ringOut(ctx, x, y, p, 520, '#fde68a');
    if (p > 0 && p < 1) for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      const d = out(p) * (260 + (i % 3) * 110);
      const r = (15 + (i % 3) * 7) * (1 - p * 0.8);
      const px = x + Math.cos(a) * d;
      const py = y + Math.sin(a) * d + p * p * 80;
      ctx.fillStyle = '#fffbeb';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f9a8d4';
      ctx.beginPath();
      ctx.arc(px + r * 0.25, py + r * 0.3, r * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  cetus(ctx, w, h, u, x, y) {
    const p = (u - HIT) / (1 - HIT);
    const go = cl(u / HIT);
    // Out of the deep on the left, over the top and down on the target
    const from = Math.max(-200, x - 760);
    const at = (k: number): [number, number] => [from + (x - from) * k, h + 260 + (y - h - 260) * k - Math.sin(k * Math.PI) * h * 0.72];
    const [bx, by] = at(go);
    const [ax, ay] = at(Math.min(1, go + 0.03));
    const [cx, cy] = at(go - 0.03);
    ctx.fillStyle = `rgba(6,60,64,${0.4 * out(u / 0.2) * (1 - cl(p))})`;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    if (p > 0) {
      ctx.beginPath();
      ctx.rect(0, 0, w, y + 130);
      ctx.clip();
    }
    ctx.translate(bx, by + cl(p) * 520);
    ctx.rotate(Math.atan2(ay - cy, ax - cx));
    ctx.scale(1.25, 1.25);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 8;
    ctx.strokeStyle = INK;
    // Tail
    const flick = Math.sin(u * 26) * 14;
    ctx.fillStyle = '#0f766e';
    ctx.beginPath();
    ctx.moveTo(-190, 0);
    ctx.quadraticCurveTo(-270, -20 + flick, -330, -84 + flick);
    ctx.quadraticCurveTo(-296, -10 + flick, -336, 70 + flick);
    ctx.quadraticCurveTo(-262, 34 + flick, -190, 18);
    ctx.fill();
    ctx.stroke();
    const skin = ctx.createLinearGradient(0, -90, 0, 90);
    skin.addColorStop(0, '#2dd4bf');
    skin.addColorStop(1, '#0f766e');
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.moveTo(-235, 4);
    ctx.bezierCurveTo(-120, -86, 60, -128, 165, -76);
    ctx.bezierCurveTo(214, -48, 212, 40, 160, 66);
    ctx.bezierCurveTo(60, 110, -120, 72, -235, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ecfeff';
    ctx.beginPath();
    ctx.moveTo(196, 14);
    ctx.bezierCurveTo(120, 26, 20, 40, -110, 44);
    ctx.bezierCurveTo(0, 92, 110, 90, 160, 66);
    ctx.quadraticCurveTo(192, 48, 196, 14);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(168 - i * 12, 26 + i * 9);
      ctx.quadraticCurveTo(70, 40 + i * 10, -30 + i * 14, 48 + i * 7);
      ctx.stroke();
    }
    ctx.fillStyle = '#115e59';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(40, 44);
    ctx.quadraticCurveTo(-4, 120, -66, 138);
    ctx.quadraticCurveTo(-44, 80, -16, 42);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(128, -16, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(133, -14, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (p > 0 && p < 1) {
      ringOut(ctx, x, y + 60, p, 620, '#a7f3d0');
      for (let i = 0; i < 9; i++) {
        const k = (i - 4) / 4;
        const tall = (420 - Math.abs(k) * 230) * Math.sin(cl(p * 1.15) * Math.PI);
        const sx = x + k * 260;
        shape(ctx, [sx - 46, y + 130, sx - 26 + k * 40, y + 130 - tall * 0.7, sx + k * 80, y + 130 - tall, sx + 30 + k * 40, y + 130 - tall * 0.66, sx + 46, y + 130], i % 2 ? '#99f6e4' : '#ecfeff', 5);
      }
      burst(ctx, x, y + 60, p, 20, 480, 26, ['#ecfeff', '#5eead4', '#99f6e4']);
    }
  },

  blub(ctx, _w, _h, u, x, y) {
    const p = (u - HIT) / (1 - HIT);
    if (p <= 0) {
      const g = out(u / 0.2) * 0.45 + into(u / HIT) * 0.75;
      const r = 215 * g;
      const wob = Math.sin(u * 46) * (3 + u * 14);
      ctx.save();
      ctx.translate(x + (u > 0.42 ? (rnd(Math.floor(u * 90)) - 0.5) * 14 : 0), y - u * 40);
      // Little bubbles hurry in to feed the big one
      for (let i = 0; i < 16; i++) {
        const k = (u * 2.6 + rnd(i)) % 1;
        const a = i * 2.4;
        const d = r + (1 - k) * 330;
        ctx.strokeStyle = '#fef9c3';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 8 + rnd(i, 1) * 16, 0, Math.PI * 2);
        ctx.stroke();
      }
      const film = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
      film.addColorStop(0, 'rgba(255,255,255,0.35)');
      film.addColorStop(0.65, 'rgba(253,224,71,0.18)');
      film.addColorStop(0.88, 'rgba(249,168,212,0.5)');
      film.addColorStop(1, 'rgba(125,211,252,0.85)');
      ctx.fillStyle = film;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(0, 0, r + wob, r - wob, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.lineCap = 'round';
      ctx.lineWidth = 15;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.74, -2.5, -1.8);
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (p >= 1) return;
    ctx.save();
    ctx.translate(x, y - 24);
    const pop = out(p * 4) * (1 + p * 0.18);
    ctx.save();
    ctx.globalAlpha = 1 - into(p);
    ctx.scale(pop, pop);
    ctx.rotate(-0.1);
    const star = (r: number): number[] => Array.from({ length: 26 }, (_, i) => {
      const a = (i / 26) * Math.PI * 2;
      return [Math.cos(a) * r * (i % 2 ? 0.7 : 1.08), Math.sin(a) * r * 0.78 * (i % 2 ? 0.7 : 1.08)];
    }).flat();
    shape(ctx, star(310), '#fb923c', 9);
    shape(ctx, star(238), '#fde047', 7);
    ctx.font = '700 128px "Pixel Forge", Oxanium, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 22;
    ctx.strokeStyle = INK;
    ctx.strokeText('POP!', 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('POP!', 0, 0);
    ctx.restore();
    for (let i = 0; i < 24; i++) {
      const a = i * 2.4;
      const d = 180 + out(p) * (170 + rnd(i) * 330);
      ctx.strokeStyle = ['#fef9c3', '#f9a8d4', '#7dd3fc'][i % 3];
      ctx.lineWidth = 6 * (1 - p);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * d, Math.sin(a) * d, (9 + rnd(i, 1) * 21) * (1 - p * 0.5), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  },

  node_x(ctx, w, h, u, x, y) {
    const p = (u - HIT) / (1 - HIT);
    const hex = (hx: number, hy: number, r: number, spin = 0) => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) ctx.lineTo(hx + Math.cos(spin + (i / 6) * Math.PI * 2) * r, hy + Math.sin(spin + (i / 6) * Math.PI * 2) * r);
      ctx.closePath();
    };
    const grid = out(u / 0.25) * (1 - cl(p));
    ctx.fillStyle = `rgba(2,12,30,${0.6 * grid})`;
    ctx.fillRect(0, 0, w, h);
    ctx.lineWidth = 2;
    for (let gy = -1; gy < 9; gy++) for (let gx = -1; gx < 14; gx++) {
      const hx = gx * 98 + (gy % 2 ? 49 : 0);
      const hy = gy * 85;
      const d = Math.hypot(hx - x, hy - y);
      // Blocks confirm inwards, one ring at a time
      const lit = d > 900 * (1 - u / HIT);
      ctx.strokeStyle = withAlpha('#22d3ee', grid * (lit ? 0.55 : 0.14));
      hex(hx, hy, 52, Math.PI / 6);
      ctx.stroke();
      if (lit && rnd(gx + 3, gy + 5) > 0.72) {
        ctx.fillStyle = withAlpha('#22d3ee', grid * 0.2);
        ctx.fill();
      }
    }
    if (p <= 0) {
      const tight = out(u / 0.45);
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = i === 1 ? '#f0abfc' : '#67e8f9';
        ctx.lineWidth = 7 - i;
        hex(x, y, (430 - i * 60) * (1 - tight) + 74 + i * 38, u * (i % 2 ? -7 : 7));
        ctx.stroke();
      }
      ctx.fillStyle = `rgba(103,232,249,${0.2 + 0.3 * tight})`;
      ctx.fillRect(x - 3, 0, 6, y);
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 3;
      for (const [sx, sy] of [[0, 0], [w, 0], [0, h], [w, h]]) {
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + (x - sx) * tight * 0.86, sy + (y - sy) * tight * 0.86);
        ctx.stroke();
      }
    } else if (p < 1) {
      const wide = 190 * out(p * 6) * (1 - into(p));
      for (const [k, c] of [[1.5, 'rgba(34,211,238,0.35)'], [1, '#67e8f9'], [0.55, '#ffffff']] as const) {
        ctx.fillStyle = c;
        ctx.fillRect(x - wide * k, -20, wide * 2 * k, y + 110);
        ctx.beginPath();
        ctx.ellipse(x, y + 88, wide * k * 1.35, wide * k * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 20; i++) {
        const a = i * 2.4;
        const d = out(p) * (160 + rnd(i) * 420);
        ctx.strokeStyle = i % 3 ? '#67e8f9' : '#f0abfc';
        ctx.lineWidth = 5;
        hex(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, (12 + rnd(i, 1) * 26) * (1 - p), p * 6);
        ctx.stroke();
      }
    }
  },
};

/** One finishing move, `u` running 0..1, aimed at a point of a w x h picture. */
export function paintFinisher(ctx: Ctx, id: CharacterId | string | undefined, w: number, h: number, u: number, x: number, y: number): void {
  if (u <= 0 || u >= 1) return;
  ctx.save();
  ctx.lineCap = 'butt';
  PAINT[toRosterCharacterId(id)](ctx, w, h, u, x, y);
  ctx.restore();
  const flash = 1 - Math.abs(u - HIT) / 0.05;
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${0.75 * flash})`;
    ctx.fillRect(0, 0, w, h);
  }
}

export interface FinisherHero {
  characterId: CharacterId;
  colorwayId: YetiColorId;
  customColors?: CustomCharacterColors;
  hatId?: string;
  scarfId?: string;
  outfitId?: string;
}

const PORTRAIT = 0.62;
const SHORT = 0.6;
const MOVE = 1.5;

/** Holds the game still while the hero's move plays over it. */
export class FinisherShow {
  private cut: CutIn | null = null;
  private hero: FinisherHero = { characterId: 'lofi_yeti', colorwayId: 'classic_lofi' };
  private at = { x: 780, y: 330 };
  private title = '';
  private t = 0;
  private struck = false;
  private key = {};
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  get playing(): boolean {
    return this.cut !== null;
  }

  /** The hero's own move and the finishing move are called out under different names. */
  play(cut: CutIn, hero: FinisherHero, x?: number, y?: number): void {
    this.cut = cut;
    this.hero = hero;
    this.at = { x: cl(x ?? 780, 260, 1000), y: cl(y ?? 330, 190, 470) };
    this.title = cut.full ? getFinisher(hero.characterId).name : getRosterCharacter(toRosterCharacterId(hero.characterId)).abilities.special.name;
    this.t = 0;
    this.struck = false;
    this.key = {};
    soundEngine.playSlash(3);
    if (cut.full) soundEngine.playBoost();
  }

  cancel(): void {
    this.cut = null;
  }

  skip(): void {
    if (this.cut?.full && this.t > PORTRAIT) this.t = Math.max(this.t, PORTRAIT + MOVE * HIT);
  }

  /** Returns the move once it has finished, so the game can deal the blow. */
  update(dt: number): CutIn | null {
    if (!this.cut) return null;
    this.t += dt;
    if (this.cut.full && !this.struck && this.t >= PORTRAIT + MOVE * HIT) {
      this.struck = true;
      soundEngine.playExplosion();
      soundEngine.playSlam();
    }
    if (this.t < (this.cut.full ? PORTRAIT + MOVE : SHORT)) return null;
    const done = this.cut;
    this.cut = null;
    return done;
  }

  draw(ctx: Ctx, w: number, h: number, time: number): void {
    if (!this.cut) return;
    const { accentHex } = getRosterCharacter(toRosterCharacterId(this.hero.characterId)).colors;
    const u = this.cut.full ? (this.t - PORTRAIT) / MOVE : 0;
    ctx.save();
    if (this.cut.full) {
      ctx.fillStyle = `rgba(3,8,20,${0.62 * out(this.t / 0.25) * (1 - into((u - 0.75) / 0.25))})`;
      ctx.fillRect(0, 0, w, h);
      if (!this.calm && u > HIT && u < HIT + 0.2) ctx.translate((Math.random() - 0.5) * 26, (Math.random() - 0.5) * 26);
      paintFinisher(ctx, this.hero.characterId, w, h, u, this.at.x, this.at.y);
    }
    ctx.restore();
    this.portrait(ctx, w, h, time, accentHex);
  }

  /** The hero sweeps across the picture on a slash of their colour. */
  private portrait(ctx: Ctx, w: number, h: number, time: number, accent: string): void {
    const len = this.cut?.full ? PORTRAIT + 0.12 : SHORT;
    const on = out(this.t / 0.14);
    const off = into((this.t - len + 0.16) / 0.16);
    if (off >= 1) return;
    const mid = h * 0.47;
    const tall = (this.cut?.full ? 150 : 112) * on * (1 - off);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, mid - tall + 34);
    ctx.lineTo(w, mid - tall - 34);
    ctx.lineTo(w, mid + tall - 34);
    ctx.lineTo(0, mid + tall + 34);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#071226');
    g.addColorStop(0.55, accent);
    g.addColorStop(1, '#ffffff');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.clip();
    for (let i = 0; i < 24; i++) {
      const sx = w * 1.2 - ((rnd(i) * w * 1.4 + this.t * 3400 * (0.5 + rnd(i, 1))) % (w * 1.5));
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillRect(sx, mid - 180 + rnd(i, 2) * 360, 190, 4);
    }
    const drift = (1 - on) * -420 + this.t * 60 + off * 500;
    drawStickmanCharacter(ctx, {
      ...this.hero, animKey: this.key, x: w * 0.27 + drift, y: mid + 415, facing: 1, pose: 'victory', weapon: 'hero', animTime: time, actionProgress: 0.5,
      scale: 4.6, isLofiYeti: true, hp: 1, maxHp: 1, hideNameplate: true,
    });
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = on * (1 - off);
    ctx.translate(w * 0.68 + (1 - on) * 300, mid + 14);
    ctx.rotate(-0.055);
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    let size = 92;
    do {
      size -= 4;
      ctx.font = `700 ${size}px "Pixel Forge", Oxanium, sans-serif`;
    } while (size > 34 && ctx.measureText(this.title).width > w * 0.52);
    ctx.lineWidth = 18;
    ctx.strokeStyle = '#030814';
    ctx.strokeText(this.title, 0, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(this.title, 0, 14);
    ctx.restore();
  }
}
