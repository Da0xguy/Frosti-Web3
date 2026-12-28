import type { CharacterRig, Limb } from './characterArt';
import { textureFill } from './naturalArt';

/** Everyone who is against you: guards, impostors, frost knights and the beasts of the north. Drawn facing right. */

type Ctx = CanvasRenderingContext2D;
export type FoeRole = 'guard' | 'shield' | 'gunner' | 'grenadier' | 'assassin' | 'impostor' | 'knight' | 'stalker';
export interface FoeSkin { role: FoeRole; body: string; accent: string; boss: boolean; seed: number }

export const roleOf = (name = ''): FoeRole =>
  /shield/i.test(name) ? 'shield' : /gunner/i.test(name) ? 'gunner' : /grenad/i.test(name) ? 'grenadier' : /assassin|shadow/i.test(name) ? 'assassin' : 'guard';

const TAU = Math.PI * 2;
let white = false;
const parts = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const blend = (a: string, b: string, k: number): string => {
  const y = parts(b);
  return `#${parts(a).map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
};
/** Everything goes pale for the instant a hit lands. */
const hue = (hex: string): string => (white ? blend(hex, '#ffffff', 0.82) : hex);
const dim = (hex: string, k = 0.4): string => blend(hex, '#060a14', k);
const lit = (hex: string, k = 0.25): string => blend(hex, '#fff4e0', k);
const rnd = (n: number, s = 0): number => {
  const v = Math.sin(n * 127.1 + s * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

function fill(c: Ctx, color: string | CanvasGradient, draw: () => void, rim = 0): void {
  c.beginPath();
  draw();
  c.closePath();
  c.fillStyle = typeof color === 'string' ? hue(color) : color;
  c.fill();
  if (rim) {
    c.strokeStyle = 'rgba(5,9,18,0.72)';
    c.lineWidth = rim;
    c.stroke();
  }
}
function oval(c: Ctx, x: number, y: number, rx: number, ry: number, color: string | CanvasGradient, a = 0, rim = 0): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, a, 0, TAU);
  c.fillStyle = typeof color === 'string' ? hue(color) : color;
  c.fill();
  if (rim) {
    c.strokeStyle = 'rgba(5,9,18,0.72)';
    c.lineWidth = rim;
    c.stroke();
  }
}
function rod(c: Ctx, pts: number[], w: number, color: string): void {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.lineWidth = w;
  c.strokeStyle = color.startsWith('#') ? hue(color) : color;
  c.stroke();
}
/** Light from the upper front, shade at the lower back. */
function shaded(c: Ctx, x0: number, y0: number, x1: number, y1: number, hex: string, up = 0.24, down = 0.5): CanvasGradient {
  const g = c.createLinearGradient(x1, y0, x0, y1);
  g.addColorStop(0, hue(lit(hex, up)));
  g.addColorStop(0.45, hue(hex));
  g.addColorStop(1, hue(dim(hex, down)));
  return g;
}
function glow(c: Ctx, x: number, y: number, r: number, hex: string, a: number): void {
  const n = Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, '0');
  const g = c.createRadialGradient(x, y, 0.5, x, y, r);
  g.addColorStop(0, hex + n);
  g.addColorStop(1, `${hex}00`);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

/** A clothed arm or leg: rounded by light, creased at the joint. */
function limb(c: Ctx, l: Limb, w: number, hex: string, creases = true): void {
  const { a, b } = l;
  // Stop short, so the glove or boot shows
  const reach = Math.hypot(l.c.x - b.x, l.c.y - b.y) || 1;
  const cut = Math.max(0.3, 1 - (w * 0.5 + 4) / reach);
  const e = { x: b.x + (l.c.x - b.x) * cut, y: b.y + (l.c.y - b.y) * cut };
  const trace = (dx = 0, dy = 0) => {
    c.beginPath();
    c.moveTo(a.x + dx, a.y + dy);
    c.quadraticCurveTo((a.x + b.x) / 2 + dx, (a.y + b.y) / 2 + dy, b.x + dx, b.y + dy);
    c.lineTo(e.x + dx, e.y + dy);
  };
  const pass = (width: number, color: string) => {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  };
  trace();
  pass(w + 2, 'rgba(5,9,18,0.72)');
  pass(w, hue(dim(hex, 0.42)));
  trace(w * 0.13, -w * 0.08);
  pass(w * 0.72, hue(hex));
  trace(w * 0.24, -w * 0.12);
  pass(w * 0.24, hue(lit(hex, 0.2)));
  if (!creases) return;
  for (const [p, q, k] of [[a, b, 0.78], [b, e, 0.14], [b, e, 0.62]] as const) {
    const x = p.x + (q.x - p.x) * k;
    const y = p.y + (q.y - p.y) * k;
    const n = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const nx = (-(q.y - p.y) / n) * w * 0.4;
    const ny = ((q.x - p.x) / n) * w * 0.4;
    rod(c, [x - nx, y - ny, x + nx * 0.4, y + ny * 0.4 + 1.5], 1.1, dim(hex, 0.6));
  }
}

function boot(c: Ctx, l: Limb, hex: string, sole: string): void {
  c.save();
  c.translate(l.c.x, l.c.y);
  const a = Math.atan2(l.c.y - l.b.y, l.c.x - l.b.x) - Math.PI / 2;
  c.rotate(Math.max(-0.9, Math.min(0.9, a * 0.7)));
  fill(c, shaded(c, -7, -10, 12, 6, hex), () => {
    c.moveTo(-6, -11);
    c.lineTo(5.4, -11);
    c.quadraticCurveTo(5.6, -3.4, 10.4, -2);
    c.quadraticCurveTo(14.4, -0.6, 13.6, 4);
    c.lineTo(-6.8, 4);
  }, 1.2);
  rod(c, [-6.6, 4.6, 13.4, 4.6], 2.6, sole);
  for (let i = 0; i < 3; i++) rod(c, [0.5 + i * 1.6, -8.4 + i * 2.6, 5.4 + i * 1.7, -8 + i * 2.6], 0.9, lit(hex, 0.4));
  c.restore();
}

function glove(c: Ctx, l: Limb, hex: string, r: number): void {
  const a = Math.atan2(l.c.y - l.b.y, l.c.x - l.b.x);
  c.save();
  c.translate(l.c.x, l.c.y);
  c.rotate(a);
  oval(c, -2.4, 0, r * 0.7, r * 1.04, dim(hex, 0.3), 0, 1);
  oval(c, 1.4, 0, r * 1.05, r * 0.92, shaded(c, -r, -r, r, r, hex), 0, 1);
  for (let i = -1; i <= 1; i++) rod(c, [r * 0.5, i * r * 0.42, r * 1.9, i * r * 0.36], 0.8, dim(hex, 0.6));
  c.restore();
}

/** Shoulders to hem, following the lean. */
function trunk(c: Ctx, rig: CharacterRig, hex: string, chest: number, waist: number, hem: number, drop: number): void {
  const { shoulder: s, hip: h } = rig;
  const puff = Math.sin(rig.time * 2.6) * 0.4;
  fill(c, shaded(c, h.x - chest, s.y, h.x + chest, h.y + drop, hex), () => {
    c.moveTo(s.x - chest * 0.5, s.y - 5);
    c.quadraticCurveTo(s.x - chest - 1, s.y - 3, s.x - chest - puff, s.y + 7);
    c.quadraticCurveTo(h.x - waist - 1, (s.y + h.y) / 2 + 5, h.x - hem, h.y + drop);
    c.quadraticCurveTo(h.x, h.y + drop + 3, h.x + hem, h.y + drop);
    c.quadraticCurveTo(h.x + waist + 1, (s.y + h.y) / 2 + 5, s.x + chest + puff, s.y + 7);
    c.quadraticCurveTo(s.x + chest + 1, s.y - 3, s.x + chest * 0.5, s.y - 5);
  }, 1.4);
}
const inTrunk = (c: Ctx, rig: CharacterRig, draw: () => void): void => {
  c.save();
  c.translate(rig.hip.x, rig.hip.y);
  c.rotate(rig.lean);
  draw();
  c.restore();
};

function cloth(c: Ctx, rig: CharacterRig, hex: string, len: number, wide: number, torn: boolean): void {
  const { shoulder: s, time: t } = rig;
  const at = (u: number, o: number) => ({
    x: s.x - 5 - u * (9 - rig.sway * 24) + o * (6 + u * wide) + Math.sin(t * 5.4 - u * 3.4 + o) * u * 4.6,
    y: s.y - 2 + u * len * (1 - Math.abs(rig.sway) * 0.28) + rig.lift * u * 18,
  });
  fill(c, shaded(c, s.x - 34, s.y, s.x + 10, s.y + len, hex, 0.12, 0.66), () => {
    for (let i = 0; i <= 7; i++) {
      const p = at(i / 7, 1);
      c.lineTo(p.x, p.y);
    }
    for (let i = 1; i < 9; i++) {
      const p = at(1, 1 - i / 4.5);
      c.lineTo(p.x, p.y - (torn ? (i % 2) * (6 + rnd(i) * 9) : Math.abs(Math.sin(i)) * 2));
    }
    for (let i = 7; i >= 0; i--) {
      const p = at(i / 7, -1);
      c.lineTo(p.x, p.y);
    }
  }, 1.2);
  for (const o of [-0.55, 0, 0.5]) {
    const p = at(0.15, o);
    const q = at(0.55, o);
    const r = at(0.92, o);
    rod(c, [p.x, p.y, q.x, q.y, r.x, r.y], 1.4, dim(hex, 0.62));
    rod(c, [p.x + 2, p.y, q.x + 2.6, q.y, r.x + 2.6, r.y], 0.9, lit(hex, 0.14));
  }
}

function furTrim(c: Ctx, x0: number, y0: number, x1: number, y1: number, r: number, hex: string): void {
  const n = Math.max(5, Math.round(Math.hypot(x1 - x0, y1 - y0) / (r * 0.55)));
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const y = y0 + ((y1 - y0) * i) / n;
    const a = (rnd(i, r) - 0.5) * 2.2;
    rod(c, [x, y - r * 0.5, x + Math.sin(a) * r, y + Math.cos(a) * r], r * 0.62, i % 3 === 0 ? dim(hex, 0.28) : i % 3 === 1 ? hex : lit(hex, 0.45));
  }
}

const SKIN = ['#e8b893', '#c08a62', '#8a5a3a', '#f0c8a6', '#6d452c'];
const HAIR = ['#3a2416', '#17120f', '#8a5a2c', '#5a5f68', '#1c1512'];

/** A human head, 13 across, looking ahead with a slight turn to us. */
function visage(c: Ctx, rig: CharacterRig, skin: string, hair: string, scar: boolean, beard: boolean): void {
  const g = c.createRadialGradient(6, -5, 2, 1, 0, 17);
  g.addColorStop(0, hue(lit(skin, 0.24)));
  g.addColorStop(0.6, hue(skin));
  g.addColorStop(1, hue(blend(skin, '#4a1f18', 0.5)));
  fill(c, g, () => {
    c.moveTo(-11, -6);
    c.bezierCurveTo(-12, 4, -8, 11, -2, 14);
    c.quadraticCurveTo(4, 17, 8.4, 13.4);
    c.quadraticCurveTo(12, 9, 12, 2);
    c.lineTo(13.4, 0);
    c.quadraticCurveTo(12.4, -4, 12, -8);
    c.bezierCurveTo(9, -17, -10, -17, -11, -6);
  }, 1.2);
  oval(c, -7.6, 1.6, 2.6, 4, blend(skin, '#7a3a2c', 0.3));
  // Cheekbone and jaw in shade
  fill(c, 'rgba(60,20,16,0.2)', () => { c.moveTo(-6, 4); c.quadraticCurveTo(0, 6, 3, 12); c.quadraticCurveTo(-4, 13, -8, 6); });
  const down = rig.mood === 'hurt' || rig.mood === 'ko';
  const shut = down || (rig.time * 0.29 + rig.facing) % 1 < 0.03;
  for (const [x, w] of [[2.4, 2.8], [9.2, 2.2]] as const) {
    fill(c, 'rgba(50,16,14,0.3)', () => c.ellipse(x, -1.6, w + 1, 2.6, 0, 0, TAU));
    if (shut) rod(c, [x - w, -1.6, x, -0.8, x + w, -1.6], 1.2, '#2a120c');
    else {
      oval(c, x, -1.6, w, 1.8, '#f3f1ec');
      oval(c, x + 0.7, -1.5, 1.3, 1.6, '#33261c');
      oval(c, x + 1.1, -2, 0.45, 0.45, '#ffffff');
      rod(c, [x - w, -2.5, x + w, -2.9], 1.1, '#2a120c');
    }
    rod(c, x < 5 ? [x - 3, -5.6, x + 2.8, -4.2] : [x - 2, -4.3, x + 2.4, -5.8], 1.8, hair);
  }
  fill(c, blend(skin, '#6a2c20', 0.28), () => { c.moveTo(6.4, -2.4); c.quadraticCurveTo(10.4, 3, 8.6, 4.2); c.quadraticCurveTo(6, 4.8, 5, 3.8); });
  if (beard) {
    fill(c, shaded(c, -8, 2, 12, 18, hair), () => { c.moveTo(-9.6, 1); c.quadraticCurveTo(-3, 8, 5.4, 6.4); c.quadraticCurveTo(9.4, 5.6, 12, 4); c.quadraticCurveTo(13, 13, 6, 18); c.quadraticCurveTo(-5, 18, -9.6, 1); });
    for (let i = 0; i < 8; i++) rod(c, [-6 + i * 2.2, 9, -5 + i * 1.8, 15.4], 0.6, i % 2 ? lit(hair, 0.3) : dim(hair, 0.4));
  }
  if (rig.mood === 'effort' || down) {
    oval(c, 6.8, 9, 3.4, 2.4, '#4a1014');
    rod(c, [4.4, 7.9, 9.2, 7.9], 1.2, '#f6f2ea');
  } else rod(c, [4, 9.6, 7, 9, 10, 9.6], 1.4, '#6a2a24');
  if (scar) rod(c, [0, -8, 3.6, -1, 3, 5], 1.1, blend(skin, '#ffd8cc', 0.6));
}

function gun(c: Ctx, x: number, y: number, hex: string): void {
  c.fillStyle = hue('#141a26');
  c.fillRect(x, y, 5, 11);
  c.fillStyle = hue(hex);
  c.fillRect(x + 0.6, y + 1.4, 1.4, 8);
}

/** Winter soldiers. What they wear tells you what they do. */
function drawGuard(c: Ctx, rig: CharacterRig, k: FoeSkin): void {
  const t = rig.time;
  const dark = k.role === 'assassin';
  const jacket = dark ? '#22232e' : blend(k.body, k.boss ? '#2a1c22' : '#39404c', k.boss ? 0.55 : 0.68);
  const pants = dark ? '#191a23' : blend('#3b4250', k.body, 0.12);
  const vest = dark ? '#14151d' : '#262d38';
  const leather = '#231b18';
  const bulk = k.role === 'gunner' ? 1.18 : k.boss ? 1.14 : dark ? 0.9 : 1;
  if (k.boss) cloth(c, rig, blend(k.body, '#1a0c12', 0.62), 66, 17, false);
  if (dark) cloth(c, rig, '#2a2233', 46, 9, true);

  limb(c, rig.backLeg, 12.5 * bulk, dim(pants, 0.36));
  boot(c, rig.backLeg, dim(leather, 0.3), '#0c0e14');
  limb(c, rig.backArm, 11 * bulk, dim(jacket, 0.38));
  glove(c, rig.backArm, dim(leather, 0.35), 4.6);
  limb(c, rig.frontLeg, 13.5 * bulk, pants);
  boot(c, rig.frontLeg, leather, '#0c0e14');
  // Knee guard
  const n = rig.frontLeg.b;
  oval(c, n.x + 2.4, n.y, 5.4, 6.4, shaded(c, n.x - 5, n.y - 6, n.x + 7, n.y + 6, vest), 0, 1.1);
  rod(c, [n.x - 1, n.y + 2, n.x + 5, n.y + 1.6], 1, lit(vest, 0.3));

  trunk(c, rig, jacket, 15.5 * bulk, 13 * bulk, (k.boss ? 17 : 14) * bulk, k.boss ? 15 : 7);
  inTrunk(c, rig, () => {
    // Load-bearing vest: plate, stitched pouches, straps, radio
    fill(c, shaded(c, -12, -34, 14, 0, vest), () => {
      c.moveTo(-10 * bulk, -33); c.lineTo(-4, -35); c.lineTo(1, -29); c.lineTo(7, -29); c.lineTo(11, -35); c.lineTo(14 * bulk, -32);
      c.lineTo(14.6 * bulk, -5); c.quadraticCurveTo(1, -2, -13 * bulk, -5);
    }, 1);
    for (let i = 0; i < 3; i++) {
      const x = -8 + i * 7.4;
      c.fillStyle = hue(lit(vest, 0.1));
      c.fillRect(x, -16, 6.4, 9.6);
      c.fillStyle = hue(dim(vest, 0.4));
      c.fillRect(x, -16, 6.4, 2.6);
      rod(c, [x + 0.4, -6.4, x + 6.2, -6.4], 0.9, '#05070c');
    }
    rod(c, [-9, -24, 13, -24], 1, dim(vest, 0.5));
    rod(c, [-9, -20.5, 13, -20.5], 1, dim(vest, 0.5));
    gun(c, 8.4, -33, '#3a4458');
    glow(c, 11, -31.6, 5, Math.sin(t * 4 + k.seed) > 0 ? '#4ade80' : '#14532d', 0.9);
    c.fillStyle = hue('#15110f');
    c.fillRect(-14 * bulk, -4, 29 * bulk, 5);
    c.fillStyle = hue('#b79a5a');
    c.fillRect(3, -4, 6, 5);
    if (k.role === 'grenadier') for (let i = 0; i < 4; i++) {
      const x = -9 + i * 6;
      const y = -31 + i * 6.4;
      oval(c, x, y, 3.3, 4, shaded(c, x - 3, y - 4, x + 3, y + 4, '#5b6b3a'), 0.3, 1);
      rod(c, [x - 1, y - 4.4, x + 2, y - 5], 1.4, '#c9ced6');
    }
    if (k.role === 'gunner') for (let i = 0; i < 9; i++) {
      c.save();
      c.translate(-12 + i * 3.1, -32 + i * 3.1);
      c.rotate(-0.78);
      c.fillStyle = hue('#d2a04a');
      c.fillRect(-1.1, -4, 2.2, 7);
      c.fillStyle = hue('#8a4a2a');
      c.fillRect(-1.1, -5.6, 2.2, 2);
      c.restore();
    }
    if (k.boss) for (let i = 0; i < 3; i++) {
      c.fillStyle = hue(['#b8322f', '#d9b23c', '#2f5f9e'][i]);
      c.fillRect(-7 + i * 4.4, -30, 3.8, 3);
      oval(c, -5.1 + i * 4.4, -25.4, 1.7, 1.7, '#e3c25c');
    }
  });
  const s = rig.shoulder;
  if (k.boss) furTrim(c, s.x - 15, s.y - 1, s.x + 13, s.y - 1, 8, '#6a5446');
  // Scarf in the unit's colour, so sides are easy to tell
  if (!k.boss) {
    const f = -rig.sway * 7;
    rod(c, [s.x - 6, s.y - 3, s.x - 14 - f, s.y + 4 + Math.sin(t * 6) * 2, s.x - 22 - f * 1.6, s.y + 7 + Math.sin(t * 6 - 1) * 4], 5, dim(k.accent, 0.35));
    rod(c, [s.x - 8, s.y - 4, s.x + 7, s.y - 3.4], 8, dim(k.accent, 0.12));
    rod(c, [s.x - 6, s.y - 6, s.x + 6, s.y - 5.6], 1.6, lit(k.accent, 0.35));
  }

  c.save();
  c.translate(rig.head.x + 0.5, rig.head.y + 3.5);
  c.rotate(rig.headTilt);
  c.scale(0.98, 0.98);
  const skin = SKIN[k.seed % 5];
  const hair = HAIR[(k.seed * 3) % 5];
  visage(c, rig, skin, k.boss ? '#5a4a42' : hair, k.boss, k.boss || k.seed % 3 === 0);
  const knit = dark ? '#14151d' : blend(k.accent, '#2a303c', 0.72);
  const mask = (hex: string) => {
    fill(c, shaded(c, -12, 2, 13, 17, hex), () => { c.moveTo(-11.4, 0); c.quadraticCurveTo(0, 5, 12.8, 1.8); c.quadraticCurveTo(13.4, 12, 7, 16.4); c.quadraticCurveTo(-6, 18, -11.4, 0); }, 1);
    for (let i = 0; i < 4; i++) rod(c, [-6 + i * 1.4, 7 + i * 2.2, 10.6 - i, 6.6 + i * 2.1], 0.7, dim(hex, 0.45));
  };
  if (k.boss) {
    // Officer's peaked cap
    fill(c, shaded(c, -16, -24, 18, -8, '#2a2f3c'), () => { c.moveTo(-13, -8); c.quadraticCurveTo(-20, -22, -6, -23); c.quadraticCurveTo(12, -28, 18, -19); c.quadraticCurveTo(16, -12, 13, -9); }, 1.2);
    rod(c, [-12.6, -9.4, 0, -11, 13, -10], 4.6, dim(k.body, 0.25));
    fill(c, '#0c0f16', () => { c.moveTo(1, -9); c.quadraticCurveTo(14, -10, 19, -4.4); c.quadraticCurveTo(9, -7, 1, -6.4); }, 0.8);
    rod(c, [4, -8.8, 12, -8.4, 17, -5.6], 1, '#8fa3bd');
    oval(c, 6, -16.6, 3.2, 3.2, '#e3c25c', 0, 0.8);
    oval(c, 6, -16.6, 1.3, 1.3, '#b8322f');
  } else if (k.role === 'shield' || k.role === 'gunner') {
    const steel = k.role === 'gunner' ? '#3b444f' : '#5b6675';
    fill(c, shaded(c, -16, -20, 16, 4, steel, 0.4), () => { c.moveTo(-14, 5); c.quadraticCurveTo(-17, -20, 0, -20); c.quadraticCurveTo(15, -20, 14.4, -6); c.lineTo(-3, -5.4); c.lineTo(-6, 5); }, 1.3);
    rod(c, [-10, -14, 0, -17.6, 8, -16], 1.4, '#c5d0de');
    rod(c, [-13.6, -4, 14, -6.6], 1.4, dim(steel, 0.5));
    if (k.role === 'shield') {
      fill(c, 'rgba(150,205,240,0.4)', () => { c.moveTo(-3, -6); c.lineTo(15, -7); c.quadraticCurveTo(18, 4, 13.6, 10); c.lineTo(0, 9); }, 1);
      rod(c, [11, -4, 14.6, 5], 1.6, 'rgba(255,255,255,0.75)');
    } else mask('#2b313c');
  } else if (k.role === 'grenadier') {
    mask('#3a4334');
    oval(c, 11.6, 9, 4.6, 4.2, shaded(c, 7, 5, 16, 13, '#59636e'), 0.2, 1);
    for (const x of [2.6, 10]) {
      oval(c, x, -1.6, 4.2, 4, '#11161f', 0, 1);
      oval(c, x + 0.4, -2, 3, 2.8, '#c98a2c');
      oval(c, x + 1.2, -3.2, 1.1, 0.8, '#ffe9b0');
    }
    fill(c, shaded(c, -14, -20, 14, -4, '#4a5540'), () => { c.moveTo(-13, 0); c.quadraticCurveTo(-17, -19, 0, -19.6); c.quadraticCurveTo(14, -19, 13.4, -6); c.lineTo(-5, -5); }, 1.2);
  } else if (dark) {
    mask('#191a24');
    fill(c, shaded(c, -18, -22, 14, 6, '#2b2436'), () => { c.moveTo(-12, 12); c.quadraticCurveTo(-20, -20, 1, -22); c.quadraticCurveTo(15, -20, 14, -7); c.quadraticCurveTo(2, -10, -3, -4); c.quadraticCurveTo(-7, 4, -5, 12); }, 1.2);
    for (const x of [2.6, 9.2]) glow(c, x, -1.6, 6, k.accent, 0.75);
  } else {
    // Knitted hat, half of them with goggles pushed down and a covered mouth
    fill(c, shaded(c, -14, -20, 14, -4, knit), () => { c.moveTo(-12.4, -3); c.bezierCurveTo(-15, -21, 14, -22, 13, -6); c.quadraticCurveTo(0, -8.4, -12.4, -3); }, 1.2);
    for (let i = 0; i < 7; i++) rod(c, [-9 + i * 3.2, -7.4, -7 + i * 2.4, -16], 0.8, dim(knit, 0.4));
    rod(c, [-12.4, -4.6, 0, -8.4, 13, -7.4], 4.6, lit(knit, 0.12));
    if (k.seed % 2) {
      mask(dim(k.accent, 0.62));
      rod(c, [-12, -2, 0, -3], 3, '#15181f');
      fill(c, '#15181f', () => c.roundRect(-1.6, -6.4, 16, 9, 4), 0.8);
      const lens = c.createLinearGradient(0, -6, 12, 3);
      lens.addColorStop(0, hue('#f7b14a'));
      lens.addColorStop(0.5, hue('#a5452a'));
      lens.addColorStop(1, hue('#2a1420'));
      fill(c, lens, () => c.roundRect(-0.2, -5.2, 13, 6.6, 3));
      rod(c, [2, -4, 5, -4.4], 1.1, 'rgba(255,255,255,0.85)');
    }
  }
  c.restore();
  limb(c, rig.frontArm, 12 * bulk, jacket);
  glove(c, rig.frontArm, leather, 5);
  // Armband
  const a = rig.frontArm;
  const m = [a.a.x + (a.b.x - a.a.x) * 0.5, a.a.y + (a.b.y - a.a.y) * 0.5];
  const d = Math.hypot(a.b.x - a.a.x, a.b.y - a.a.y) || 1;
  const w = 5.6 * bulk;
  rod(c, [m[0] - ((a.b.y - a.a.y) / d) * w, m[1] + ((a.b.x - a.a.x) / d) * w, m[0] + ((a.b.y - a.a.y) / d) * w, m[1] - ((a.b.x - a.a.x) / d) * w], 4, k.accent);
}

/** A used pressure suit, and something that is not a person looking out of it. */
function drawImpostor(c: Ctx, rig: CharacterRig, k: FoeSkin): void {
  const t = rig.time;
  const suit = blend(k.body, '#6d6a6c', 0.36);
  const hard = blend('#c7ccd4', k.body, 0.14);
  const far = dim(suit, 0.4);
  const s = rig.shoulder;
  if (k.boss) cloth(c, rig, '#2a0f1c', 60, 14, true);
  // Life-support pack with its hose
  inTrunk(c, rig, () => {
    fill(c, shaded(c, -29, -38, -9, -4, dim(hard, 0.22)), () => c.roundRect(-28, -39, 19, 35, 5), 1.3);
    rod(c, [-26, -28, -11, -28], 1.1, dim(hard, 0.6));
    rod(c, [-26, -16, -11, -16], 1.1, dim(hard, 0.6));
    glow(c, -23, -33, 6, '#fb7185', 0.5 + Math.sin(t * 5) * 0.4);
  });
  const part = (l: Limb, w: number, hex: string, leg: boolean) => {
    limb(c, l, w, hex);
    if (leg) boot(c, l, blend(hex, '#3c4250', 0.6), '#11151e');
    else glove(c, l, blend(hex, '#2b303c', 0.65), w * 0.42);
    // Joint bearings
    const mx = l.b.x + (l.c.x - l.b.x) * (leg ? 0.42 : 0.5);
    const my = l.b.y + (l.c.y - l.b.y) * (leg ? 0.42 : 0.5);
    const len = Math.hypot(l.c.x - l.b.x, l.c.y - l.b.y) || 1;
    const nx = (-(l.c.y - l.b.y) / len) * w * 0.54;
    const ny = ((l.c.x - l.b.x) / len) * w * 0.54;
    rod(c, [mx - nx, my - ny, mx + nx, my + ny], 4, dim(hard, hex === far ? 0.5 : 0.25));
    rod(c, [mx - nx, my - ny - 0.8, mx + nx, my + ny - 0.8], 1, lit(hard, 0.3));
  };
  part(rig.backLeg, 14.5, far, true);
  part(rig.backArm, 12.5, far, false);
  part(rig.frontLeg, 15.5, suit, true);
  trunk(c, rig, suit, 16, 15.4, 15, 7);
  inTrunk(c, rig, () => {
    // Hard chest unit
    fill(c, shaded(c, -11, -34, 15, -10, hard, 0.4), () => c.roundRect(-11, -33, 27, 21, 5), 1.2);
    fill(c, '#0a1018', () => c.roundRect(1, -30, 12, 9, 2));
    rod(c, [2, -25, 4, -25, 5.4, -28.4, 7, -22.6, 8.6, -25, 12, -25], 1, '#4ade80');
    for (let i = 0; i < 3; i++) oval(c, -7.4 + i * 3.6, -16.4, 1.3, 1.3, ['#fb7185', '#fbbf24', '#7dd3fc'][i]);
    rod(c, [-8, -29, -2, -29], 1.6, dim(hard, 0.4));
    // Scratches and old stains
    rod(c, [-4, -14.4, 3, -19], 0.8, dim(hard, 0.35));
    rod(c, [6, -13.6, 13, -18.6], 0.7, dim(hard, 0.35));
    fill(c, 'rgba(70,10,18,0.4)', () => c.ellipse(10, -5, 6, 3.4, 0.3, 0, TAU));
    c.fillStyle = hue('#20242e');
    c.fillRect(-15, -6, 31, 5);
    c.fillStyle = hue('#aeb6c2');
    c.fillRect(2, -6, 6, 5);
  });
  rod(c, [s.x - 14, s.y + 6, s.x - 17, s.y - 6, s.x - 6, s.y - 9], 4.4, '#2b313d');
  for (let i = 0; i < 5; i++) rod(c, [s.x - 17.6 + i * 2.2, s.y + 2 - i * 2.8, s.x - 13.6 + i * 2, s.y + 3 - i * 2.6], 0.8, '#7d8896');
  if (k.boss) {
    // It has outgrown the suit
    for (let i = 0; i < 5; i++) {
      const a = -2.7 + i * 0.42;
      const w = Math.sin(t * 2.6 + i * 1.7) * 7;
      const pts: number[] = [];
      for (let q = 0; q <= 4; q++) pts.push(s.x - 9 + Math.cos(a) * q * 10 + (w * q * q) / 14, s.y - 2 + Math.sin(a) * q * 10 + Math.cos(t * 2 + i) * q);
      rod(c, pts, 6, '#1d0a16');
      rod(c, pts, 3, '#6a1c3a');
    }
  }
  c.save();
  c.translate(rig.head.x, rig.head.y + 3);
  c.rotate(rig.headTilt);
  rod(c, [-12, 15, 0, 17.4, 12, 15], 5, dim(hard, 0.3));
  oval(c, 0, 0, 18, 18.6, shaded(c, -18, -18, 18, 18, hard, 0.45), 0, 1.4);
  c.save();
  c.beginPath();
  c.ellipse(5, -0.4, 13.4, 13.2, 0, 0, TAU);
  c.fillStyle = hue('#04070d');
  c.fill();
  c.clip();
  // The face inside: grey skin, sunken eyes, too many teeth
  const ache = rig.mood === 'hurt' || rig.mood === 'ko';
  const near = rig.mood === 'effort' ? 2 : 0;
  const pale = c.createRadialGradient(8 + near, -3, 1, 6, 2, 15);
  pale.addColorStop(0, hue('#a9b0a4'));
  pale.addColorStop(0.55, hue('#59625e'));
  pale.addColorStop(1, 'rgba(8,12,18,0)');
  oval(c, 7 + near, 1.4, 10.4, 12, pale);
  for (const x of [3 + near, 11.4 + near]) {
    oval(c, x, -2.4, 3.5, 3, '#0a0508');
    if (!ache) {
      glow(c, x + 0.4, -2.2, 7, '#ff4a3c', 0.7 + Math.sin(t * 3 + x) * 0.15);
      oval(c, x + 0.4, -2.2, 1.7, 1.5, '#ffb09a');
    } else rod(c, [x - 2, -2.4, x + 2, -1.6], 1.2, '#ff8a7a');
  }
  const gape = rig.mood === 'effort' ? 5 : 1.6 + Math.sin(t * 1.7) * 0.6;
  fill(c, '#23060c', () => { c.moveTo(0, 5.4); c.quadraticCurveTo(7, 4 - gape * 0.2, 14.6, 5.4); c.quadraticCurveTo(8, 7.4 + gape * 1.5, 0, 5.4); });
  c.strokeStyle = hue('#e6dfc8');
  c.lineWidth = 0.9;
  for (let i = 0; i < 7; i++) rod(c, [1.8 + i * 1.8, 5, 2 + i * 1.8, 6 + gape * 0.55], 1, '#e6dfc8');
  // Breath on the glass
  fill(c, `rgba(200,222,235,${0.1 + 0.08 * Math.sin(t * 1.7)})`, () => c.ellipse(9, 7, 9, 5, 0, 0, TAU));
  c.restore();
  c.beginPath();
  c.ellipse(5, -0.4, 13.4, 13.2, 0, 0, TAU);
  c.lineWidth = 2.4;
  c.strokeStyle = hue(dim(hard, 0.45));
  c.stroke();
  c.beginPath();
  c.ellipse(5, -0.4, 10.6, 10.4, 0, -2.3, -1.2);
  c.lineWidth = 2.2;
  c.strokeStyle = 'rgba(230,246,255,0.7)';
  c.stroke();
  rod(c, k.boss ? [16, -9, 9, -4, 12, 1, 5, 5] : [15, 5, 11, 8, 12, 11], 0.9, 'rgba(235,246,255,0.75)');
  if (k.boss) rod(c, [9, -4, 3, -8], 0.9, 'rgba(235,246,255,0.75)');
  oval(c, -13.4, 1, 4, 5.4, shaded(c, -17, -4, -9, 6, k.accent), 0, 1);
  c.restore();
  part(rig.frontArm, 13.5, suit, false);
}

/** Dead men in frozen armour, and the hooded things that hunt beside them. */
function drawKnight(c: Ctx, rig: CharacterRig, k: FoeSkin): void {
  const t = rig.time;
  const ghost = k.role === 'stalker';
  const steel = ghost ? '#3b3450' : '#7c8a9c';
  const under = ghost ? '#241c33' : '#343c4a';
  const eye = ghost ? '#e879f9' : '#7dd3fc';
  cloth(c, rig, ghost ? '#33234a' : '#3d5170', ghost ? 64 : 56, ghost ? 15 : 12, true);
  const leg = (l: Limb, back: boolean) => {
    const m = back ? dim(steel, 0.4) : steel;
    limb(c, l, 12.5, back ? dim(under, 0.3) : under);
    boot(c, l, m, '#10141c');
    if (ghost) return;
    const [x0, y0, x1, y1] = [l.b.x, l.b.y, l.c.x, l.c.y];
    rod(c, [x0 + 1, y0 + 3, x0 + (x1 - x0) * 0.7 + 1, y0 + (y1 - y0) * 0.7], 10, dim(m, 0.4));
    rod(c, [x0 + 2.4, y0 + 3, x0 + (x1 - x0) * 0.7 + 2.4, y0 + (y1 - y0) * 0.7], 6, m);
    rod(c, [x0 + 4, y0 + 4, x0 + (x1 - x0) * 0.6 + 4, y0 + (y1 - y0) * 0.6], 1.3, lit(m, 0.6));
    oval(c, x0 + 2, y0, 6, 6.4, shaded(c, x0 - 4, y0 - 6, x0 + 8, y0 + 6, m, 0.5), 0, 1);
  };
  leg(rig.backLeg, true);
  limb(c, rig.backArm, 11, dim(under, 0.3));
  glove(c, rig.backArm, dim(steel, 0.5), 4.8);
  leg(rig.frontLeg, false);
  trunk(c, rig, ghost ? '#2f2542' : under, 15, 12.4, ghost ? 17 : 15, ghost ? 16 : 10);
  inTrunk(c, rig, () => {
    if (ghost) {
      for (let i = 0; i < 5; i++) rod(c, [-12 + i * 1.5, -30 + i * 7, 13 - i * 0.6, -27 + i * 7], 3.2, i % 2 ? '#4a3a63' : '#3a2d50');
      return;
    }
    fill(c, shaded(c, -14, -36, 15, -8, steel, 0.55, 0.55), () => { c.moveTo(-12, -35); c.quadraticCurveTo(2, -31, 14, -35); c.quadraticCurveTo(18, -20, 12, -9); c.quadraticCurveTo(1, -5, -11, -9); c.quadraticCurveTo(-16, -22, -12, -35); }, 1.2);
    rod(c, [3.4, -32, 4, -8], 1.2, lit(steel, 0.6));
    rod(c, [-9, -17, 12, -17], 1, dim(steel, 0.5));
    // Frost creeping over the plate
    for (let i = 0; i < 9; i++) rod(c, [-10 + rnd(i) * 20, -33 + rnd(i, 2) * 8, -9 + rnd(i) * 20, -27 + rnd(i, 2) * 12], 1.2, 'rgba(226,244,255,0.5)');
    for (let i = 0; i < 4; i++) fill(c, shaded(c, -14 + i * 7, -5, -6 + i * 7, 11, steel, 0.4), () => c.roundRect(-14 + i * 7.4, -6, 7, 15, 2), 0.9);
    c.fillStyle = hue('#2a1c14');
    c.fillRect(-14, -8, 29, 4.4);
    oval(c, 3, -5.8, 3.4, 3.4, k.accent, 0, 0.9);
  });
  const s = rig.shoulder;
  if (!ghost) furTrim(c, s.x - 15, s.y - 1, s.x + 13, s.y, 8, '#aab4c2');
  c.save();
  c.translate(rig.head.x + 0.5, rig.head.y + 3);
  c.rotate(rig.headTilt);
  if (ghost) {
    fill(c, shaded(c, -18, -24, 16, 16, '#43305f'), () => { c.moveTo(-13, 17); c.quadraticCurveTo(-22, -20, 2, -25); c.quadraticCurveTo(19, -20, 16, 4); c.quadraticCurveTo(14, 14, 7, 18); }, 1.3);
    fill(c, '#08050f', () => c.ellipse(5.6, 0, 9.4, 13, -0.08, 0, TAU));
    fill(c, shaded(c, -2, -8, 14, 12, '#c9c2b4'), () => { c.moveTo(-1, -6); c.quadraticCurveTo(7, -11, 14, -5); c.quadraticCurveTo(14, 6, 8, 12); c.quadraticCurveTo(0, 6, -1, -6); }, 0.9);
    rod(c, [6.8, -8, 6, -2, 7.6, 4], 0.8, '#6a6258');
  } else {
    fill(c, shaded(c, -15, -20, 15, 16, steel, 0.6, 0.55), () => { c.moveTo(-13, 14); c.quadraticCurveTo(-17, -20, 1, -21); c.quadraticCurveTo(16, -20, 15, -3); c.lineTo(14, 9); c.quadraticCurveTo(9, 17, 2, 16); }, 1.3);
    fill(c, '#04070d', () => { c.moveTo(-2, -5); c.lineTo(15, -6); c.lineTo(14.6, -0.4); c.lineTo(9.4, 0.4); c.lineTo(8.6, 11); c.lineTo(5.6, 11); c.lineTo(5.6, 0.6); c.lineTo(-2, 0); });
    rod(c, [-1, -20, -6, -26, -14, -27], 3, dim(steel, 0.2));
    furTrim(c, -4, -22, -20 - rig.sway * -6, -22, 5, '#7d8fb0');
    rod(c, [-7, -14, 1, -17.4, 9, -15], 1.6, '#eef4fb');
    // Icicles from the rim
    for (let i = 0; i < 4; i++) fill(c, '#d8f0ff', () => { c.moveTo(-9 + i * 5, 14.4); c.lineTo(-6 + i * 5, 14.8); c.lineTo(-7.6 + i * 5, 19 + rnd(i) * 5); });
  }
  if (rig.mood !== 'ko') for (const x of [3, 10.4]) {
    glow(c, x, -2.6, 9, eye, 0.8 + Math.sin(t * 4 + x) * 0.15);
    oval(c, x, -2.6, 1.9, 1.3, '#f5fbff');
  }
  c.restore();
  limb(c, rig.frontArm, 11.5, under);
  glove(c, rig.frontArm, steel, 5);
  if (!ghost) {
    const a = rig.frontArm;
    oval(c, a.a.x + 1, a.a.y + 2, 9.6, 8.4, shaded(c, a.a.x - 9, a.a.y - 7, a.a.x + 10, a.a.y + 9, steel, 0.6), 0.2, 1.2);
    oval(c, a.a.x + 2, a.a.y + 7, 7.6, 5.4, shaded(c, a.a.x - 6, a.a.y + 2, a.a.x + 9, a.a.y + 12, dim(steel, 0.12), 0.5), 0.2, 1);
    rod(c, [a.b.x, a.b.y, a.b.x + (a.c.x - a.b.x) * 0.75, a.b.y + (a.c.y - a.b.y) * 0.75], 8, steel);
    rod(c, [a.b.x + 1, a.b.y - 2, a.b.x + (a.c.x - a.b.x) * 0.7 + 1, a.b.y + (a.c.y - a.b.y) * 0.7 - 2], 1.4, lit(steel, 0.6));
  }
}

export function drawFoe(ctx: Ctx, rig: CharacterRig, k: FoeSkin): void {
  white = rig.flash;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (k.role === 'impostor') drawImpostor(ctx, rig, k);
  else if (k.role === 'knight' || k.role === 'stalker') drawKnight(ctx, rig, k);
  else drawGuard(ctx, rig, k);
  ctx.restore();
  white = false;
}

/** Round shield of planks, iron and frost, held at the front. */
export function drawKnightShield(c: Ctx, x: number, y: number, facing: number, up: boolean): void {
  c.save();
  c.translate(x, y);
  c.scale(facing, 1);
  c.lineCap = 'round';
  if (!up) c.rotate(0.5);
  oval(c, 0, 0, 17, 37, shaded(c, -14, -34, 15, 34, up ? '#7a5a3c' : '#54453a'), 0, 2);
  for (let i = -2; i <= 2; i++) rod(c, [i * 6, -Math.sqrt(Math.max(0, 1 - (i * 6 / 17) ** 2)) * 34, i * 6, Math.sqrt(Math.max(0, 1 - (i * 6 / 17) ** 2)) * 34], 1.1, '#33231a');
  c.beginPath();
  c.ellipse(0, 0, 15.6, 35.4, 0, 0, TAU);
  c.lineWidth = 4;
  c.strokeStyle = '#76838f';
  c.stroke();
  c.beginPath();
  c.ellipse(0.8, -0.8, 15.6, 35.4, 0, -1.9, 0.4);
  c.lineWidth = 1.3;
  c.strokeStyle = '#e4edf6';
  c.stroke();
  oval(c, 1, 0, 6.4, 9.4, shaded(c, -5, -9, 8, 9, '#93a1b0', 0.6), 0, 1.4);
  for (let i = 0; i < 8; i++) oval(c, Math.cos((i / 8) * TAU) * 15.4, Math.sin((i / 8) * TAU) * 35, 1.2, 1.5, '#d5dee8');
  for (let i = 0; i < 7; i++) rod(c, [-9 + i * 3, 28 - Math.abs(i - 3) * 3, -9 + i * 3, 33 + rnd(i) * 8 - Math.abs(i - 3) * 3], 1.8, 'rgba(222,243,255,0.85)');
  c.restore();
}

/** A grey wolf in winter coat. */
export function drawWolf(c: Ctx, x: number, y: number, facing: number, run: number, state: string, warn: number, flash: boolean, t: number): void {
  white = flash;
  const leap = state === 'attack';
  const moving = state === 'chase' || state === 'idle';
  const low = warn * 9;
  const bob = moving ? Math.abs(Math.sin(run)) * 3.6 : Math.sin(t * 2.6) * 0.7;
  const bend = moving ? Math.sin(run * 1 + 0.6) * 3 : 0;
  c.save();
  c.translate(x, y);
  c.fillStyle = 'rgba(2,8,23,0.3)';
  c.beginPath();
  c.ellipse(0, 1, 44, 6.5, 0, 0, TAU);
  c.fill();
  c.scale(facing, 1);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  if (leap) c.rotate(-0.2);
  c.translate(0, -bob);
  const coat = '#7b838f';
  const back = '#3a414d';
  const belly = '#d9dcdf';
  const leg = (hx: number, phase: number, hind: boolean, far: boolean) => {
    const hex = far ? '#454c58' : hind ? '#6b737f' : '#a4aab2';
    const sw = leap ? (hind ? -0.95 : 0.95) : moving ? Math.sin(run + phase) * 0.7 : hind ? -0.06 : 0.05;
    const up = moving ? Math.max(0, Math.cos(run + phase)) * 8 : 0;
    const hy = -32 + low;
    const kx = hx + Math.sin(sw) * 12 + (hind ? 5 : -2);
    const ky = -18 + low * 0.5 - up * 0.3;
    const ax = hx + Math.sin(sw) * 20 - (hind ? 6 : 0);
    const ay = -8 + bob * 0.6 - up;
    const px = ax + (hind ? 4 : 2);
    const py = -2 + bob - up;
    rod(c, [hx, hy, kx, ky], hind ? 15 : 11, dim(hex, 0.2));
    rod(c, [hx + 1.5, hy, kx + 1.5, ky], hind ? 9 : 6.5, hex);
    rod(c, [kx, ky, ax, ay, px, py], 6.2, dim(hex, 0.25));
    rod(c, [kx + 1, ky, ax + 1, ay, px + 1, py], 3.4, far ? hex : lit(hex, 0.3));
    oval(c, px + 3, py + 0.8, 5.6, 2.9, far ? '#3b424d' : '#c5c9ce', 0, 0.9);
    for (let i = 0; i < 2; i++) rod(c, [px + 4 + i * 2.4, py + 0.2, px + 5 + i * 2.4, py + 2.4], 0.8, '#22262e');
  };
  leg(-22, Math.PI, true, true);
  leg(20, Math.PI * 1.8, false, true);
  // Brush of a tail
  const wag = moving ? Math.sin(run) * 5 : Math.sin(t * 2.2) * 3;
  for (let i = 0; i < 26; i++) {
    const u = (i % 13) / 12;
    const o = i < 13 ? 1 : -1;
    const bx = -34 - u * 25;
    const by = -42 + low + u * 14 + (wag - (leap ? 14 : 0)) * u;
    rod(c, [bx, by, bx - 9, by + 3 + o * (6.4 * Math.sin(u * 2.6 + 0.5))], 4.2, u > 0.8 ? '#23282f' : o > 0 ? '#9aa1aa' : back);
  }
  // Body, deep chest to tucked loin
  const top = -56 + low;
  const g = c.createLinearGradient(0, top - 2, 0, -22 + low);
  g.addColorStop(0, hue(back));
  g.addColorStop(0.42, hue(coat));
  g.addColorStop(0.78, hue('#b4b9bf'));
  g.addColorStop(1, hue('#8b929b'));
  fill(c, g, () => {
    c.moveTo(-37, -44 + low);
    c.quadraticCurveTo(-26, top + 2 + bend, -6, top + 5 + bend);
    c.quadraticCurveTo(12, top + 2, 26, top - 6);
    c.quadraticCurveTo(39, -46 + low, 34, -32 + low);
    c.quadraticCurveTo(26, -19 + low, 12, -23 + low);
    c.quadraticCurveTo(-6, -30 + low + bend * 0.5, -22, -28 + low);
    c.quadraticCurveTo(-38, -26 + low, -37, -44 + low);
  });
  // Coat, hair by hair
  for (let i = 0; i < 74; i++) {
    const u = rnd(i, 1);
    const v = rnd(i, 2);
    const hx = -34 + u * 64;
    const hy = top + 4 + v * 26 + bend * (1 - Math.abs(u - 0.5) * 2) + (u > 0.75 ? -4 : 0);
    const l = 6 + rnd(i, 3) * 5;
    rod(c, [hx, hy, hx - l, hy + 1.5 + v * 2.6], 1.5, v < 0.3 ? (i % 3 ? '#2d333d' : '#59616d') : v < 0.68 ? (i % 2 ? '#8e96a1' : '#646c78') : i % 2 ? belly : '#a7adb5');
  }
  // Hackles stand when it means it
  for (let i = 0; i < 30; i++) {
    const hx = -26 + i * 1.75;
    rod(c, [hx, top + 7 - i * 0.3 + bend, hx - 8 - rnd(i, 7) * 3, top + 3.5 - i * 0.3 - warn * 6 - rnd(i) * 2.5 + bend], 1.7, i % 3 ? back : '#626a76');
  }
  leg(-24, 0, true, false);
  leg(22, Math.PI * 0.8, false, false);
  // Thick neck ruff
  for (let i = 0; i < 20; i++) {
    const a = -1.2 + (i / 19) * 3;
    rod(c, [25 + Math.cos(a) * 5, -46 + low + Math.sin(a) * 6, 23 + Math.cos(a) * 14, -44 + low + Math.sin(a) * 15], 4.4, i < 6 ? back : i < 12 ? coat : belly);
  }
  // Head
  c.translate(33, -54 + low * 1.35 + (moving ? Math.sin(run * 2) * 1 : 0));
  c.rotate(leap ? -0.12 : warn * 0.2 + 0.05);
  const jaw = leap ? 1 : warn * 0.55;
  for (const [ex, hex] of [[-3, '#2b313a'], [3, '#565e6a']] as const) {
    fill(c, hex, () => { c.moveTo(ex - 6, -8); c.quadraticCurveTo(ex - 5, -20, ex - 1 - warn * 6, -24); c.quadraticCurveTo(ex + 5, -17, ex + 5, -8); }, 0.9);
    fill(c, '#a98d86', () => { c.moveTo(ex - 3, -9); c.quadraticCurveTo(ex - 2, -17, ex - 0.6 - warn * 5, -20); c.quadraticCurveTo(ex + 2.6, -15, ex + 2.6, -9); });
  }
  if (jaw > 0.05) {
    fill(c, '#5a1620', () => { c.moveTo(6, 3); c.lineTo(25, 4); c.lineTo(22, 7 + jaw * 9); c.quadraticCurveTo(12, 9 + jaw * 5, 4, 7); });
    oval(c, 15, 7 + jaw * 4.6, 6, 1.8, '#c9606c', 0.35 * jaw);
  }
  fill(c, '#b9bdc2', () => { c.moveTo(2, 6); c.quadraticCurveTo(12, 8 + jaw * 6, 23, 5 + jaw * 9); c.lineTo(22, 8 + jaw * 10); c.quadraticCurveTo(10, 13 + jaw * 6, 0, 11); }, 0.9);
  const h = c.createLinearGradient(0, -12, 4, 9);
  h.addColorStop(0, hue('#4a515d'));
  h.addColorStop(0.5, hue('#8b929c'));
  h.addColorStop(1, hue('#dcdfe2'));
  fill(c, h, () => {
    c.moveTo(-11, 6);
    c.quadraticCurveTo(-13, -11, 0, -12);
    c.quadraticCurveTo(8, -11.4, 12, -5);
    c.quadraticCurveTo(20, -4, 28, -1.4);
    c.quadraticCurveTo(30.4, 1, 28, 4);
    c.quadraticCurveTo(16, 6.6, 6, 6);
    c.quadraticCurveTo(-4, 13, -11, 6);
  }, 1);
  for (let i = 0; i < 16; i++) rod(c, [-1 + rnd(i) * 9, -8 + rnd(i, 4) * 13, -7 + rnd(i) * 9, -6 + rnd(i, 4) * 15], 1.2, i % 3 ? '#c9cdd2' : '#5d6571');
  rod(c, [13, -3.6, 25, -1], 1.6, '#5a626e');
  oval(c, 28.4, -0.4, 3, 2.5, '#0c0f14');
  oval(c, 28.8, -1.3, 1, 0.6, '#7d8792');
  if (jaw > 0.05) for (const [fx, fl] of [[24.6, 5.4], [20, 3], [16.6, 2.6], [13.4, 2.4]] as const) {
    fill(c, '#fbf7ea', () => { c.moveTo(fx - 1.4, 4); c.lineTo(fx + 1.4, 4); c.lineTo(fx + 0.4, 4 + fl); });
    fill(c, '#fbf7ea', () => { c.moveTo(fx - 2.4, 6 + jaw * 8.4); c.lineTo(fx - 0.2, 6 + jaw * 8.6); c.lineTo(fx - 1.4, 7 + jaw * 8.4 - fl); });
  }
  // Snarl lines and a pale eye
  if (warn > 0.2 || leap) for (let i = 0; i < 3; i++) rod(c, [13 + i * 3.4, -2.4, 15 + i * 3.2, 1.6], 0.9, '#3a414c');
  fill(c, '#14181f', () => { c.moveTo(3.4, -4); c.quadraticCurveTo(7, -8, 11.4, -3.4); c.quadraticCurveTo(7, -1.6, 3.4, -4); });
  oval(c, 7.8, -4.3, 2.2, 1.8, warn > 0 || leap ? '#ff6a4a' : '#e8c34a');
  oval(c, 8.1, -4.3, 0.8, 1.1, '#07090d');
  if (warn > 0 || leap) glow(c, 7.8, -4.3, 8, '#ff5a3c', 0.5);
  // Breath in the cold
  if (!leap) {
    const u = (t * 0.7 + x * 0.01) % 1;
    oval(c, 34 + u * 14, 3 - u * 5, 2 + u * 6, 1.6 + u * 4, `rgba(226,238,250,${0.26 * (1 - u)})`);
  }
  c.restore();
  white = false;
}

/** A shard of old ice with something awake inside. */
export function drawSentry(c: Ctx, x: number, y: number, warn: number, flash: boolean, t: number): void {
  white = flash;
  const heat = warn > 0 ? '#ff6b6b' : '#7dd3fc';
  c.save();
  c.translate(x, y);
  glow(c, 0, 0, 66, heat, 0.42 + warn * 0.25);
  const facet = (pts: number[], a: string, b: string, k = 1) => {
    const g = c.createLinearGradient(pts[0], pts[1], pts[4], pts[5]);
    g.addColorStop(0, hue(a));
    g.addColorStop(1, hue(b));
    c.globalAlpha = k;
    fill(c, g, () => { for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); });
    c.globalAlpha = 1;
  };
  const orbit = (front: boolean) => {
    for (let i = 0; i < 6; i++) {
      const a = t * (1.3 + warn * 6) + (i / 6) * TAU;
      if (Math.sin(a) > 0 !== front) continue;
      const r = 36 - warn * 9;
      const s = 0.72 + Math.sin(a) * 0.28;
      c.save();
      c.translate(Math.cos(a) * r, Math.sin(a) * r * 0.36 + Math.sin(t * 2 + i) * 3);
      c.rotate(a * 0.7 + i);
      c.scale(s, s);
      facet([0, -11, 4.6, -1, 0, 12, -1, 0], '#f4fbff', '#5fa6d8');
      facet([0, -11, -1, 0, 0, 12, -4.6, 1], '#9cd0f0', '#24567f');
      c.restore();
    }
  };
  orbit(false);
  c.rotate(Math.sin(t * 0.9) * 0.06);
  facet([0, -36, 9, -22, 21, -7, 2, -5], '#ffffff', '#8cc7ea');
  facet([21, -7, 14, 12, 0, 36, 2, -5], '#7dbbe2', '#1d4a72');
  facet([0, 36, -13, 13, -21, -5, 2, -5], '#3f7fae', '#123353');
  facet([-21, -5, -10, -23, 0, -36, 2, -5], '#c4e6f8', '#4b8fbf');
  rod(c, [0, -36, 2, -5, 0, 36], 1, 'rgba(255,255,255,0.65)');
  rod(c, [21, -7, 2, -5, -21, -5], 0.9, 'rgba(255,255,255,0.45)');
  rod(c, [6, 4, 9, 11, 6, 19], 0.8, 'rgba(255,255,255,0.5)');
  rod(c, [-8, 6, -12, 11, -8, 17], 0.8, 'rgba(255,255,255,0.35)');
  // The eye, deep in the ice
  glow(c, 1, -5, 24, heat, 0.9);
  fill(c, '#050a14', () => { c.moveTo(-10, -5); c.quadraticCurveTo(1, -14, 12, -5); c.quadraticCurveTo(1, 4, -10, -5); });
  oval(c, 1 + Math.sin(t * 0.8) * 2, -5, 4.2 + warn, 4.2 + warn, heat);
  oval(c, 1 + Math.sin(t * 0.8) * 2, -5, 1.3, 3.6, '#050a14');
  oval(c, 2.6 + Math.sin(t * 0.8) * 2, -6.8, 1, 1, '#ffffff');
  orbit(true);
  c.restore();
  white = false;
}

const boulders = new Map<string, HTMLCanvasElement>();
/** One stone of a golem, painted once and then stamped. */
function boulder(rx: number, ry: number, seed: number, far: boolean, snow: number): HTMLCanvasElement {
  const key = `${seed}:${far}:${snow}:${white}`;
  let el = boulders.get(key);
  if (el) return el;
  el = document.createElement('canvas');
  el.width = Math.ceil((rx * 2.6 + 8) * 2.4);
  el.height = Math.ceil((ry * 2.6 + 26) * 2.4);
  const c = el.getContext('2d')!;
  c.scale(2.4, 2.4);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const cx = rx * 1.3 + 4;
  const cy = ry * 1.3 + 4;
  const at = (i: number, k = 1) => {
    const a = (i / 11) * TAU;
    const r = (0.88 + rnd(i % 11, seed) * 0.2) * k;
    return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r];
  };
  const outline = () => {
    c.beginPath();
    for (let i = 0; i < 11; i++) c.lineTo(at(i)[0], at(i)[1]);
    c.closePath();
  };
  outline();
  c.fillStyle = shaded(c, cx - rx, cy - ry, cx + rx, cy + ry, far ? '#414c5e' : '#6b7a90', 0.34, 0.68);
  c.fill();
  if (!white) textureFill(c, 1);
  c.strokeStyle = 'rgba(5,9,18,0.7)';
  c.lineWidth = 1.3;
  c.stroke();
  // Broken faces catch the light
  for (let i = 7; i < 11; i++) {
    const [ax, ay] = at(i, 0.94);
    const [bx, by] = at(i + 1, 0.94);
    rod(c, [ax, ay, bx, by], 1.4, far ? 'rgba(190,210,235,0.3)' : 'rgba(228,240,255,0.6)');
  }
  if (snow) {
    fill(c, shaded(c, cx - rx, cy - ry, cx + rx, cy - ry * 0.4, '#e6eff9', 0.5, 0.25), () => {
      c.moveTo(cx - rx * 0.86, cy - ry * 0.34);
      c.quadraticCurveTo(cx - rx * 0.7, cy - ry * 1.12, cx, cy - ry * 1.12);
      c.quadraticCurveTo(cx + rx * 0.76, cy - ry * 1.08, cx + rx * 0.86, cy - ry * 0.4);
      for (let i = 4; i >= 0; i--) c.quadraticCurveTo(cx - rx * 0.86 + (i + 0.5) * rx * 0.36, cy - ry * (0.38 - rnd(i, seed) * 0.4), cx - rx * 0.86 + i * rx * 0.344, cy - ry * 0.52);
    });
    for (let i = 0; i < 4; i++) fill(c, '#cfeaff', () => { const ix = cx - rx * 0.6 + i * rx * 0.38; c.moveTo(ix - 1.8, cy - ry * 0.42); c.lineTo(ix + 1.8, cy - ry * 0.42); c.lineTo(ix, cy - ry * 0.3 + 6 + rnd(i, seed) * 8); });
  }
  boulders.set(key, el);
  return el;
}

/** Boulders of rock and ice held together by whatever glows inside. */
export function drawGolem(
  c: Ctx, x: number, y: number, facing: number, scale: number, run: number,
  state: string, age: number, warn: number, flash: boolean, core: string, crowned: boolean, t: number
): void {
  white = flash;
  const slam = state === 'attack' ? Math.min(1, age / 0.12) : 0;
  const raise = state === 'tell' ? warn : state === 'attack' ? 1 - slam : 0;
  const breathe = Math.sin(t * 1.8) * 1.6;
  const step = Math.sin(run) * 9;
  const angry = warn > 0 ? '#ff6b6b' : core;
  c.save();
  c.translate(x, y);
  c.fillStyle = 'rgba(2,8,23,0.36)';
  c.beginPath();
  c.ellipse(0, 2, 60 * scale, 9 * scale, 0, 0, TAU);
  c.fill();
  c.scale(facing * scale, scale);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const rock = (cx: number, cy: number, rx: number, ry: number, seed: number, far = false, snow = 0) => {
    const img = boulder(rx, ry, seed, far, snow);
    c.drawImage(img, cx - rx * 1.3 - 4, cy - ry * 1.3 - 4, rx * 2.6 + 8, ry * 2.6 + 26);
    // Light leaking through the cracks
    const n = 0.55 + Math.sin(t * 3 + seed) * 0.25 + warn * 0.4;
    c.globalAlpha = Math.min(1, n) * (far ? 0.5 : 1);
    const crack = [cx - rx * 0.4, cy - ry * 0.1, cx - rx * 0.08, cy + ry * 0.16, cx + rx * 0.02, cy + ry * 0.46, cx + rx * 0.3, cy + ry * 0.7];
    rod(c, crack, 3.4, `${angry}66`);
    rod(c, crack, 1.2, '#f2fbff');
    c.globalAlpha = 1;
  };
  const arm = (front: boolean) => {
    const sway = Math.sin(run + (front ? 0 : Math.PI)) * 0.25;
    const a = front ? 0.5 + sway + raise * 2.5 - slam * 0.1 : 0.25 - sway + raise * 2.3;
    const sx = front ? 27 : -22;
    const sy = -78 + breathe;
    const ex = sx + Math.sin(a) * 23;
    const ey = sy + Math.cos(a) * 23;
    const hx = ex + Math.sin(a + 0.35) * 27;
    const hy = ey + Math.cos(a + 0.35) * 27;
    glow(c, (ex + hx) / 2, (ey + hy) / 2, 14, angry, 0.55);
    rock(sx, sy, 13, 12, front ? 21 : 22, !front, front ? 1 : 0);
    rock(ex, ey, 11, 14, front ? 1 : 2, !front);
    rock(hx, hy, 18, 17, front ? 5 : 6, !front);
    // Knuckles
    for (let i = 0; i < 3; i++) rock(hx + Math.sin(a + 0.35) * 13 + (i - 1) * 9 * Math.cos(a), hy + Math.cos(a + 0.35) * 13 - (i - 1) * 9 * Math.sin(a), 5.6, 5.6, 30 + i, !front);
  };
  rock(-17 - step, -12, 16, 13, 3, true);
  rock(-14 - step * 0.5, -28, 11, 12, 13, true);
  rock(18 + step, -12, 17, 13, 4);
  rock(14 + step * 0.5, -28, 12, 12, 14);
  c.save();
  c.rotate(slam ? 0.2 : -raise * 0.12);
  arm(false);
  rock(0, -42 + breathe * 0.4, 27, 17, 7, true);
  rock(0, -70 + breathe, 39, 29, 8, false, 1);
  // The heart
  const pulse = 0.72 + Math.sin(t * 3.4) * 0.2 + warn * 0.4;
  fill(c, '#060b16', () => { c.moveTo(-7, -72 + breathe); c.lineTo(5, -84 + breathe); c.lineTo(19, -72 + breathe); c.lineTo(15, -58 + breathe); c.lineTo(0, -55 + breathe); });
  glow(c, 6, -70 + breathe, 34, angry, pulse);
  fill(c, '#f4fcff', () => { c.moveTo(6, -80 + breathe); c.lineTo(12, -70 + breathe); c.lineTo(6, -60 + breathe); c.lineTo(0, -70 + breathe); });
  if (crowned) for (let i = 0; i < 7; i++) {
    const cx = -6 + i * 6;
    const tall = [15, 23, 30, 38, 29, 22, 14][i];
    const g = c.createLinearGradient(cx, -112 - tall, cx, -110);
    g.addColorStop(0, hue('#ffffff'));
    g.addColorStop(0.5, hue(core));
    g.addColorStop(1, hue(dim(core, 0.55)));
    fill(c, g, () => { c.moveTo(cx - 5, -110 + breathe); c.lineTo(cx + (i - 3) * 1.8, -112 - tall + breathe); c.lineTo(cx + 5, -110 + breathe); }, 0.9);
  }
  rock(13, -106 + breathe, 18, 15, 9, false, crowned ? 0 : 1);
  // Heavy brow over burning eyes
  fill(c, '#060b16', () => { c.moveTo(8, -108 + breathe); c.lineTo(31, -108 + breathe); c.lineTo(28, -100 + breathe); c.lineTo(12, -100 + breathe); });
  for (const ex of [15, 25]) {
    glow(c, ex, -104 + breathe, 11, angry, 0.95);
    oval(c, ex, -104 + breathe, 2.5, 1.7, '#ffffff');
  }
  rod(c, [7, -110 + breathe, 20, -108 + breathe, 32, -111 + breathe], 4, '#3f4a5c');
  arm(true);
  c.restore();
  c.restore();
  white = false;
}
