import type { LevelThemeSpec } from '../types';

/** Townsfolk: the crowd along the road and the villagers in Quest. Feet stand on y = 0, a grown-up is about 120 tall. */

type Ctx = CanvasRenderingContext2D;
type Hat = 'beanie' | 'ushanka' | 'hood' | 'bun' | 'long' | 'short' | 'bald';
type Prop = 'flag' | 'scarf' | 'horn' | 'sign' | 'staff' | 'basket' | 'hammer' | 'spyglass';

interface Look {
  coat: string; trim: string; legs: string; skin: string; hair: string; hat: Hat; hatHex: string; scarf?: string; beard?: 'full' | 'long' | 'short';
  long?: boolean; apron?: string; cloak?: string; wide?: number; tall?: number; prop?: Prop; propHex?: string; old?: boolean;
}

/** Arm angles are measured from hanging straight down; positive swings outward and up. */
interface Stance {
  hop: number; crouch: number; lean: number; turn: number; tilt: number; mouth: number; blink: boolean; breath: number;
  left: [number, number]; right: [number, number];
}

const channel = (hex: string, i: number): number => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
const tone = (hex: string, to: string, k: number): string => `rgb(${[0, 1, 2].map((i) => Math.round(channel(hex, i) + (channel(to, i) - channel(hex, i)) * k)).join(',')})`;
const dark = (hex: string, k = 0.35): string => tone(hex, '#0a1020', k);
const light = (hex: string, k = 0.25): string => tone(hex, '#fff6e6', k);
const rnd = (n: number, s = 0): number => {
  const v = Math.sin(n * 127.1 + s * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

function shape(c: Ctx, fill: string | CanvasGradient, draw: () => void): void {
  c.beginPath();
  draw();
  c.closePath();
  c.fillStyle = fill;
  c.fill();
}
const oval = (c: Ctx, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, a = 0): void => {
  c.beginPath();
  c.ellipse(x, y, rx, ry, a, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
};
function rod(c: Ctx, x0: number, y0: number, x1: number, y1: number, w: number, color: string): void {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.stroke();
}
/** A strip of fur: many short tufts along a line. */
function fur(c: Ctx, x0: number, y0: number, x1: number, y1: number, r: number, hex: string): void {
  const n = Math.max(4, Math.round(Math.hypot(x1 - x0, y1 - y0) / (r * 0.7)));
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    oval(c, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k + (rnd(i, r) - 0.5) * r * 0.5, r * (0.8 + rnd(i, 3) * 0.4), r * (0.8 + rnd(i, 5) * 0.35), i % 2 ? dark(hex, 0.12) : hex);
  }
}

function arm(c: Ctx, side: -1 | 1, sx: number, sy: number, a: [number, number], look: Look, back: boolean): [number, number] {
  const sleeve = back ? dark(look.coat, 0.42) : dark(look.coat, 0.08);
  const ex = sx + Math.sin(a[0]) * 19 * side;
  const ey = sy + Math.cos(a[0]) * 19;
  const hx = ex + Math.sin(a[1]) * 18 * side;
  const hy = ey + Math.cos(a[1]) * 18;
  rod(c, sx, sy, ex, ey, 11.5, sleeve);
  rod(c, ex, ey, hx, hy, 9.5, sleeve);
  // Fold at the elbow and lit upper edge
  rod(c, ex - 2, ey - 3, ex + 2, ey + 3, 1.4, dark(look.coat, 0.5));
  rod(c, sx - 2.5, sy + 1, ex - 2.5, ey - 1, 2.2, light(look.coat, 0.18));
  const wx = hx - Math.sin(a[1]) * 2 * side;
  const wy = hy - Math.cos(a[1]) * 2;
  oval(c, wx, wy, 6, 4.4, look.trim, -a[1] * side);
  const px = hx + Math.sin(a[1]) * 4.5 * side;
  const py = hy + Math.cos(a[1]) * 4.5;
  const glove = dark(look.hatHex, 0.3);
  oval(c, px, py, 5, 5.6, glove, -a[1] * side);
  oval(c, px - 4 * side, py - 0.5, 2, 3, glove, 0.5 * side);
  return [px, py];
}

function face(c: Ctx, look: Look, s: Stance): void {
  const t = s.turn * 5;
  const skin = c.createRadialGradient(-4 + t, -5, 2, 0, 0, 17);
  skin.addColorStop(0, light(look.skin, 0.22));
  skin.addColorStop(0.65, look.skin);
  skin.addColorStop(1, tone(look.skin, '#5a2a20', 0.42));
  if (look.hat === 'long') shape(c, dark(look.hair, 0.2), () => { c.moveTo(-13, -6); c.quadraticCurveTo(-18, 14, -13, 22); c.lineTo(13, 22); c.quadraticCurveTo(18, 14, 13, -6); });
  if (look.hat === 'bun') oval(c, -10 - t, -13, 7, 7, dark(look.hair, 0.1));
  oval(c, -11.6 + t * 0.3, 1, 2.6, 3.6, tone(look.skin, '#8a4030', 0.3));
  oval(c, 11.6 + t * 0.3, 1, 2.6, 3.6, tone(look.skin, '#8a4030', 0.3));
  c.beginPath();
  c.moveTo(-11.5, -5);
  c.bezierCurveTo(-12, 6, -7, 14, 0, 14.5);
  c.bezierCurveTo(7, 14, 12, 6, 11.5, -5);
  c.bezierCurveTo(11, -16, -11, -16, -11.5, -5);
  c.fillStyle = skin;
  c.fill();
  // Cold cheeks
  oval(c, -6.4 + t, 4.2, 3.2, 2.2, 'rgba(226,84,72,0.32)');
  oval(c, 6.4 + t, 4.2, 3.2, 2.2, 'rgba(226,84,72,0.32)');
  for (const e of [-4.4, 4.4]) {
    const x = e + t;
    if (s.blink) rod(c, x - 2, -0.6, x + 2, -0.6, 1.1, tone(look.skin, '#3a1a14', 0.7));
    else {
      oval(c, x, -1, 2.5, 2, '#f7f5f2');
      oval(c, x + s.turn * 0.7, -0.9, 1.45, 1.6, look.old ? '#4d6b86' : '#3b2618');
      oval(c, x + s.turn * 0.7 + 0.5, -1.5, 0.5, 0.5, '#ffffff');
      rod(c, x - 2.6, -2.5, x + 2.6, -2.6, 1, tone(look.skin, '#2a120c', 0.65));
    }
    rod(c, x - 2.8, -5 - s.mouth * 1.4 + (e < 0 ? 0.5 : 0), x + 2.8, -5 - s.mouth * 1.4 + (e > 0 ? 0.5 : 0), look.old ? 2 : 1.5, look.old ? '#e8edf3' : dark(look.hair, 0.15));
  }
  // Nose, with its own shadow
  shape(c, tone(look.skin, '#7a3a2c', 0.24), () => { c.moveTo(t * 1.25, -1); c.quadraticCurveTo(t * 1.35 + 3.2, 4.6, t * 1.25, 4.8); c.quadraticCurveTo(t * 1.25 - 1.6, 4.6, t * 1.25, -1); });
  oval(c, t * 1.3 - 0.4, 3.2, 1.3, 1.1, light(look.skin, 0.4));
  if (look.beard) {
    const drop = look.beard === 'long' ? 34 : look.beard === 'full' ? 20 : 15.5;
    const b = c.createLinearGradient(0, 4, 0, drop);
    b.addColorStop(0, light(look.hair, 0.12));
    b.addColorStop(1, dark(look.hair, 0.25));
    shape(c, b, () => {
      c.moveTo(-11.4, 0);
      c.quadraticCurveTo(-7 + t * 0.4, 6.5, t, 6);
      c.quadraticCurveTo(7 + t * 0.4, 6.5, 11.4, 0);
      c.quadraticCurveTo(12, 11, 6, drop - 4);
      c.quadraticCurveTo(1, drop + 2, -5, drop - 4);
      c.quadraticCurveTo(-12, 11, -11.4, 0);
    });
    for (let i = -4; i <= 4; i++) rod(c, i * 2 + t * 0.4, 8 + Math.abs(i) * 0.4, i * 1.4, drop - 4 - Math.abs(i), 0.6, i % 2 ? light(look.hair, 0.35) : dark(look.hair, 0.35));
  }
  if (s.mouth > 0.15) {
    oval(c, t, 8.6, 2.6 + s.mouth * 1.7, 0.8 + s.mouth * 3, '#4a1416');
    c.fillStyle = '#f8f4ee';
    c.fillRect(t - 2.2 - s.mouth, 7.2 - s.mouth * 1.6, 4.4 + s.mouth * 2, 1.4);
  } else {
    c.strokeStyle = tone(look.skin, '#5a1a18', 0.6);
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(t - 3, 8);
    c.quadraticCurveTo(t, 9.8, t + 3, 8);
    c.stroke();
  }
  // Hair and hats
  const h = look.hatHex;
  if (look.hat === 'beanie') {
    shape(c, h, () => { c.moveTo(-13, -5); c.bezierCurveTo(-14, -22, 14, -22, 13, -5); });
    for (let i = -3; i <= 3; i++) rod(c, i * 3.6, -7, i * 2.6, -17 + Math.abs(i) * 1.2, 0.9, dark(h, 0.28));
    shape(c, light(h, 0.2), () => { c.moveTo(-13.6, -4); c.quadraticCurveTo(0, -7.5, 13.6, -4); c.lineTo(13.4, -9.4); c.quadraticCurveTo(0, -13, -13.4, -9.4); });
    fur(c, -2, -19.5, 2, -19.5, 3.4, '#eef2f7');
  } else if (look.hat === 'ushanka') {
    shape(c, h, () => { c.moveTo(-13, -5); c.bezierCurveTo(-15, -23, 15, -23, 13, -5); });
    fur(c, -12.5, -8, 12.5, -8, 3.8, light(h, 0.45));
    fur(c, -13, -6, -12, 9, 3.6, light(h, 0.38));
    fur(c, 13, -6, 12, 9, 3.6, light(h, 0.38));
  } else if (look.hat === 'hood') {
    c.strokeStyle = h;
    c.lineWidth = 8;
    c.beginPath();
    c.ellipse(0, 0, 14.5, 17, 0, Math.PI * 0.8, Math.PI * 2.2);
    c.stroke();
    for (let i = 0; i <= 11; i++) {
      const a = Math.PI * (0.8 + (i / 11) * 1.4);
      oval(c, Math.cos(a) * 12.4, Math.sin(a) * 14.4, 3, 3, i % 2 ? '#e9dfcf' : '#cfc1aa');
    }
  } else if (look.hat !== 'bald') {
    shape(c, look.hair, () => { c.moveTo(-12.6, 1); c.bezierCurveTo(-17, -21, 16, -23, 12.6, 1); c.quadraticCurveTo(11, -8, 3 + t, -9.5); c.quadraticCurveTo(-8, -9, -12.6, 1); });
    for (let i = 0; i < 6; i++) rod(c, -9 + i * 3.4, -9 - Math.sin(i) * 2, -6 + i * 3, -15, 0.7, light(look.hair, 0.3));
  }
}

function held(c: Ctx, look: Look, x: number, y: number, side: -1 | 1, t: number): void {
  const hex = look.propHex ?? look.trim;
  if (look.prop === 'flag') {
    rod(c, x, y + 9, x + side * 5, y - 42, 2.2, '#8a6a48');
    shape(c, hex, () => {
      const tx = x + side * 5;
      c.moveTo(tx, y - 42);
      for (let i = 1; i <= 5; i++) c.lineTo(tx + side * i * 6.4, y - 42 + Math.sin(t * 9 - i * 1.1) * (1 + i * 0.7));
      for (let i = 5; i >= 0; i--) c.lineTo(tx - side * 1.6 + side * i * 6.4, y - 22 + Math.sin(t * 9 - i * 1.1) * (1 + i * 0.7));
    });
  } else if (look.prop === 'scarf') {
    c.lineWidth = 6;
    c.strokeStyle = hex;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x - side * 14, y - 9 + Math.sin(t * 8) * 4, x - side * 28, y + Math.sin(t * 8 + 1) * 4);
    c.stroke();
  } else if (look.prop === 'horn') {
    shape(c, hex, () => { c.moveTo(x - side * 3, y - 2); c.lineTo(x + side * 13, y - 13); c.lineTo(x + side * 17, y - 2); });
    oval(c, x + side * 15, y - 7.5, 3, 6.4, dark(hex, 0.45), side * 0.35);
  } else if (look.prop === 'sign') {
    rod(c, x, y + 6, x, y - 18, 2.6, '#8a6a48');
    c.fillStyle = '#f3ead8';
    c.fillRect(x - 17, y - 41, 34, 24);
    c.fillStyle = hex;
    c.font = '900 13px Oxanium, sans-serif';
    c.textAlign = 'center';
    c.fillText('GO!', x, y - 24.5);
  } else if (look.prop === 'staff') {
    rod(c, x + 1, 2, x - 1, y - 48, 4, '#6b4a2c');
    rod(c, x, 0, x - 2, y - 46, 1.2, '#a5794a');
    c.strokeStyle = '#6b4a2c';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(x + 5, y - 48, 6, Math.PI, Math.PI * 2);
    c.stroke();
    const sway = Math.sin(t * 1.4) * 1.5;
    const g = c.createRadialGradient(x + 11 + sway, y - 34, 1, x + 11 + sway, y - 34, 24);
    g.addColorStop(0, 'rgba(255,214,130,0.9)');
    g.addColorStop(1, 'rgba(255,180,80,0)');
    c.fillStyle = g;
    c.fillRect(x - 13 + sway, y - 58, 48, 48);
    c.fillStyle = '#3a2a1c';
    c.fillRect(x + 6 + sway, y - 42, 10, 2.5);
    c.fillRect(x + 6 + sway, y - 28, 10, 2.5);
    c.fillStyle = '#ffe9a8';
    c.fillRect(x + 7.5 + sway, y - 39.5, 7, 11.5);
  } else if (look.prop === 'basket') {
    shape(c, '#9a6c3c', () => { c.moveTo(x - 15, y); c.lineTo(x + 15, y); c.lineTo(x + 11, y + 15); c.lineTo(x - 11, y + 15); });
    for (let i = 0; i < 3; i++) rod(c, x - 13 + i, y + 3 + i * 4, x + 13 - i, y + 3 + i * 4, 1.2, i % 2 ? '#c08d54' : '#6f4a26');
    for (const [dx, tint] of [[-9, '#d99a54'], [0, '#e8b26c'], [9, '#c98642']] as const) oval(c, x + dx, y - 1.5, 6.4, 4.4, tint);
    c.fillStyle = 'rgba(255,255,255,0.2)';
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.4 + i / 3) % 1;
      oval(c, x - 6 + i * 6 + Math.sin(t * 2 + i) * 2, y - 8 - k * 20, 2 + k * 4, 2 + k * 4, `rgba(255,255,255,${0.28 * (1 - k)})`);
    }
  } else if (look.prop === 'hammer') {
    rod(c, x - side * 2, y + 6, x + side * 5, y - 24, 3.6, '#7a5230');
    c.save();
    c.translate(x + side * 6, y - 27);
    c.rotate(side * 0.22);
    c.fillStyle = '#5b6675';
    c.fillRect(-12, -6, 24, 12);
    c.fillStyle = '#a9b6c6';
    c.fillRect(-12, -6, 24, 3);
    c.restore();
  } else if (look.prop === 'spyglass') {
    rod(c, x - side * 3, y + 1, x + side * 9, y - 5, 6, '#8a6230');
    rod(c, x + side * 9, y - 5, x + side * 19, y - 10, 4.6, '#d2a24c');
    oval(c, x + side * 19.5, y - 10.2, 1.8, 3, '#cfefff', side * -0.4);
  }
}

function person(c: Ctx, look: Look, s: Stance, t: number): void {
  const w = look.wide ?? 1;
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.scale(look.tall ?? 1, look.tall ?? 1);
  c.translate(0, -s.hop);
  const hip = -46 + s.crouch;
  const sh = -84 + s.crouch * 1.15 - s.breath;
  const lx = s.lean * 10;
  // Legs and boots
  for (const side of [-1, 1] as const) {
    const fx = side * (7 * w + s.crouch * 0.25);
    const foot = s.hop > 6 ? -3 - side * 2 : 0;
    const kx = fx + side * s.crouch * 0.45 + 1;
    const ky = (hip + foot) / 2 + 2;
    rod(c, side * 5.4 * w, hip, kx, ky, 11, side < 0 ? dark(look.legs, 0.3) : look.legs);
    rod(c, kx, ky, fx, foot - 9, 10, side < 0 ? dark(look.legs, 0.3) : look.legs);
    shape(c, side < 0 ? '#241a15' : '#38281e', () => {
      c.moveTo(fx - 6, foot - 17);
      c.lineTo(fx + 6, foot - 17);
      c.lineTo(fx + 6, foot - 6);
      c.quadraticCurveTo(fx + 12, foot - 5, fx + 11, foot);
      c.lineTo(fx - 6.5, foot);
    });
    fur(c, fx - 5, foot - 17, fx + 5, foot - 17, 2.6, look.trim);
  }
  if (look.cloak) shape(c, dark(look.cloak, 0.3), () => {
    c.moveTo(-15 * w + lx, sh - 2);
    c.quadraticCurveTo(-27 * w, hip, -21 * w + Math.sin(t * 1.3) * 2, -12);
    c.lineTo(19 * w + Math.sin(t * 1.3 + 1) * 2, -14);
    c.quadraticCurveTo(24 * w, hip, 15 * w + lx, sh - 2);
  });
  const down: [number, number] = [-1, 1].map((k) => (k < 0 ? s.left[0] : s.right[0])) as [number, number];
  const sx = 14.5 * w;
  if (down[0] < 1.2) arm(c, -1, lx - sx, sh + 5, s.left, look, true);
  // Coat
  const hem = look.long ? -16 : hip + 9;
  const flare = look.long ? 20 * w : 15.5 * w;
  const g = c.createLinearGradient(-18 * w, sh, 18 * w, hem);
  g.addColorStop(0, light(look.coat, 0.2));
  g.addColorStop(0.45, look.coat);
  g.addColorStop(1, dark(look.coat, 0.5));
  shape(c, g, () => {
    c.moveTo(lx - 7, sh - 4);
    c.quadraticCurveTo(lx - 17 * w, sh - 2, lx - 17.5 * w, sh + 9);
    c.quadraticCurveTo(-14 * w, hip - 12, -flare, hem);
    c.quadraticCurveTo(0, hem + 5, flare, hem);
    c.quadraticCurveTo(14 * w, hip - 12, lx + 17.5 * w, sh + 9);
    c.quadraticCurveTo(lx + 17 * w, sh - 2, lx + 7, sh - 4);
  });
  // Folds, seam, buttons
  const mid = lx * 0.6 + s.turn * 4;
  for (const [a, b] of [[-9, -12], [9, 11], [-4, -6]] as const) rod(c, a * w, hip - 14, b * w, hem - 1, 1.3, dark(look.coat, 0.42));
  rod(c, mid, sh + 2, s.turn * 3, hem + 1, 1.5, dark(look.coat, 0.5));
  for (let i = 0; i < 3; i++) oval(c, mid + 3, sh + 11 + i * 10, 1.5, 1.5, light(look.trim, 0.3));
  if (look.apron) {
    shape(c, look.apron, () => { c.moveTo(-9 * w + mid, sh + 13); c.lineTo(9 * w + mid, sh + 13); c.lineTo(13 * w, hem - 1); c.quadraticCurveTo(0, hem + 4, -13 * w, hem - 1); });
    rod(c, -12 * w, hip - 4, 12 * w, hip - 4, 2.4, dark(look.apron, 0.35));
    c.fillStyle = dark(look.apron, 0.2);
    c.fillRect(-7, hip + 1, 14, 9);
  } else {
    rod(c, -14.5 * w, hip - 5, 14.5 * w, hip - 5, 4, '#3a2718');
    c.fillStyle = '#d8b25c';
    c.fillRect(mid - 3, hip - 7.5, 6, 5);
  }
  fur(c, -flare + 1, hem, flare - 1, hem, 3, look.trim);
  // Neck, scarf, head
  c.save();
  c.translate(lx * 1.25 + s.turn * 2, sh - 15);
  c.rotate(s.tilt);
  rod(c, 0, 8, 0, 14, 9, tone(look.skin, '#5a2a20', 0.4));
  c.restore();
  if (look.scarf) {
    const f = Math.sin(t * 2.2) * 2;
    rod(c, lx - 5, sh + 2, lx - 8 + f, sh + 25, 6.5, dark(look.scarf, 0.25));
    rod(c, lx - 9, sh - 1, lx + 9, sh - 1, 8.5, look.scarf);
    rod(c, lx - 8, sh - 3, lx + 7, sh - 3.4, 1.8, light(look.scarf, 0.35));
  } else fur(c, lx - 10, sh - 1, lx + 10, sh - 1, 4, look.trim);
  c.save();
  c.translate(lx * 1.25 + s.turn * 2, sh - 17);
  c.rotate(s.tilt);
  face(c, look, s);
  c.restore();
  if (down[0] >= 1.2) arm(c, -1, lx - sx, sh + 5, s.left, look, false);
  const [hx, hy] = arm(c, 1, lx + sx, sh + 5, s.right, look, false);
  held(c, look, hx, hy, 1, t);
  c.restore();
}

/** Lights whatever is on the sheet from the sun's side. */
function relight(c: Ctx, w: number, h: number, theme: LevelThemeSpec, haze: number): void {
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-atop';
  const g = c.createLinearGradient(w * 0.2, 0, w * 0.75, h);
  g.addColorStop(0, `${theme.sunHex}38`);
  g.addColorStop(0.5, `${theme.sunHex}00`);
  g.addColorStop(1, `${theme.fogHex}${theme.isNight ? 'a0' : '66'}`);
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  if (haze) {
    c.globalAlpha = haze;
    c.fillStyle = theme.fogHex;
    c.fillRect(0, 0, w, h);
  }
  c.restore();
}

// --- The crowd ---------------------------------------------------------------

const COATS = ['#b8322f', '#2f5f9e', '#c98a2b', '#3d7a58', '#7a4a86', '#8a5a3a', '#d6dde6', '#34435c', '#c25a3a', '#2f8a92'];
const SKINS = ['#f0c4a0', '#c98e66', '#8a5636', '#e2ad84', '#6b4028', '#f5d2b4', '#a86d48', '#d69e76', '#7d4b30', '#eab893'];
const HAIR = ['#3a2416', '#17120f', '#7a4a22', '#b98544', '#241812', '#9aa3ad', '#17120f', '#5a3018', '#14100e', '#c06a34'];
const HATS: Hat[] = ['beanie', 'ushanka', 'long', 'beanie', 'short', 'hood', 'bun', 'beanie', 'ushanka', 'beanie'];
const PROPS: (Prop | undefined)[] = ['flag', undefined, 'scarf', 'horn', undefined, 'flag', undefined, 'sign', undefined, 'scarf'];
const FOLK = 10;
const FRAMES = 12;
const CELL_W = 156;
const CELL_H = 190;

const fan = (i: number): Look => ({
  coat: COATS[i], trim: i % 3 ? '#e6dccb' : '#6b5038', legs: ['#2a3246', '#4a3a2e', '#20262f'][i % 3], skin: SKINS[i], hair: HAIR[i], hat: HATS[i], hatHex: COATS[(i * 3 + 4) % 10],
  scarf: i % 2 ? COATS[(i * 7 + 1) % 10] : undefined, beard: i === 1 ? 'full' : i === 4 ? 'short' : undefined, long: i === 2 || i === 6, wide: 0.92 + rnd(i, 4) * 0.22, tall: i === 9 ? 0.72 : 0.94 + rnd(i, 6) * 0.12,
  prop: PROPS[i], propHex: COATS[(i * 3 + 1) % 10], old: i === 5,
});

/** One moment of somebody cheering. Each of them has their own way of doing it. */
function cheer(i: number, f: number): Stance {
  const a = (f / FRAMES) * Math.PI * 2;
  const style = i % 4;
  const up = Math.max(0, Math.sin(a));
  const wave = Math.sin(a * 2);
  const s: Stance = { hop: 0, crouch: 2, lean: Math.sin(a) * 0.12, turn: Math.sin(a + i) * 0.45, tilt: Math.sin(a + 1) * 0.1, mouth: 0.45 + 0.4 * Math.sin(a), blink: f === 5, breath: 0, left: [0.3, 0.5], right: [2.5, 2.8] };
  if (style === 0) {
    // Jumps with both fists up
    s.hop = up * 15;
    s.crouch = 7 * Math.max(0, -Math.sin(a));
    s.left = [2.3 + up * 0.5, 2.7 + up * 0.35];
    s.right = [2.3 + up * 0.5, 2.7 + up * 0.35];
  } else if (style === 1) {
    // Claps overhead
    s.left = [2.35, 3.5 + wave * 0.42];
    s.right = [2.35, 3.5 + wave * 0.42];
    s.hop = Math.abs(Math.sin(a)) * 4;
  } else if (style === 2) {
    // Waves one arm, the other cupped at the mouth
    s.right = [2.45 + wave * 0.18, 2.75 + wave * 0.5];
    s.left = [0.75, 3.7];
    s.mouth = 0.9;
  } else {
    // Pumps an arm
    s.right = [1.9 + up * 0.75, 3 + up * 0.1];
    s.left = [0.4 + up * 0.3, 1.5];
    s.crouch = 2 + 4 * Math.max(0, -Math.sin(a));
    s.hop = up * 6;
  }
  return s;
}

const cells = new Map<string, HTMLCanvasElement>();
function fanCell(theme: LevelThemeSpec, i: number, f: number, far: boolean): HTMLCanvasElement {
  const key = `${theme.id}:${i}:${f}:${far ? 1 : 0}`;
  let el = cells.get(key);
  if (el) return el;
  const res = far ? 0.45 : 1.15;
  el = document.createElement('canvas');
  el.width = Math.round(CELL_W * res);
  el.height = Math.round(CELL_H * res);
  const c = el.getContext('2d')!;
  c.scale(res, res);
  c.translate(CELL_W / 2, CELL_H - 6);
  person(c, fan(i), cheer(i, f), (f / FRAMES) * Math.PI * 2 / 3);
  if (theme.id === 'orbital_space') {
    // Nobody stands on a moon without a helmet
    const s = cheer(i, f);
    const k = fan(i).tall ?? 1;
    c.strokeStyle = 'rgba(210,235,255,0.75)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(s.lean * 12 * k, (-102 + s.crouch * 1.15 - s.hop) * k, 23 * k, 0, Math.PI * 2);
    c.fillStyle = 'rgba(160,215,255,0.16)';
    c.fill();
    c.stroke();
  }
  relight(c, el.width, el.height, theme, far ? 0.32 : 0);
  // Themes come and go; keep only what recent ones need
  if (cells.size > 520) cells.clear();
  cells.set(key, el);
  return el;
}

/** A stretch of cheering people behind a barrier. `k` is screen pixels per road unit. */
export function drawCrowd(ctx: Ctx, theme: LevelThemeSpec, x: number, y: number, k: number, t: number, seed: number, depth: number): void {
  const far = depth > 0.38;
  const size = k * 1.18;
  const half = 185 * k;
  const w = CELL_W * size;
  const h = CELL_H * size;
  ctx.fillStyle = 'rgba(8,14,28,0.28)';
  ctx.beginPath();
  ctx.ellipse(x, y - 6 * k, half * 1.05, 22 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let row = k < 0.12 ? 0 : 1; row >= 0; row--) {
    const n = 6 - row;
    for (let i = 0; i < n; i++) {
      const id = seed * 13 + i * 5 + row * 31;
      const who = (Math.floor(rnd(seed, row + 1) * FOLK) + i * 3) % FOLK;
      const pace = 9 + rnd(id, 2) * 6;
      const f = Math.floor(t * pace + rnd(id, 3) * FRAMES) % FRAMES;
      const px = x - half + ((i + 0.5 + (rnd(id, 4) - 0.5) * 0.35) / n) * half * 2;
      ctx.drawImage(fanCell(theme, who, f, far), px - w / 2, y - (14 + row * 30) * k - h + 6 * size, w, h);
    }
  }
  // Barrier boards with snow along the top
  const top = y - 48 * k;
  const tall = 40 * k;
  const g = ctx.createLinearGradient(0, top, 0, top + tall);
  g.addColorStop(0, light(theme.accentHex, 0.12));
  g.addColorStop(1, dark(theme.accentHex, 0.5));
  ctx.fillStyle = g;
  ctx.fillRect(x - half, top, half * 2, tall);
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  for (let i = 0; i < 6; i++) if (i % 2) ctx.fillRect(x - half + (i * half) / 3, top + tall * 0.24, half / 3, tall * 0.5);
  ctx.fillStyle = '#2b3546';
  for (let i = 0; i <= 3; i++) ctx.fillRect(x - half + (i * half * 2) / 3 - 2.5 * k, top - 3 * k, 5 * k, tall + 11 * k);
  ctx.fillStyle = '#f4f8ff';
  ctx.beginPath();
  ctx.ellipse(x, top, half * 1.01, 4.5 * k, 0, 0, Math.PI * 2);
  ctx.fill();
}

// --- Villagers ---------------------------------------------------------------

const OREN: Look = { coat: '#4f74ad', trim: '#e9e2d4', legs: '#3a3f4c', skin: '#e0b08c', hair: '#e8edf3', hat: 'hood', hatHex: '#8f3a34', beard: 'long', long: true, cloak: '#8f3a34', prop: 'staff', old: true };
const KORA: Look = { coat: '#a5483a', trim: '#efe3d0', legs: '#4a3a34', skin: '#a86d48', hair: '#3a2720', hat: 'bun', hatHex: '#d9a441', scarf: '#d9a441', long: true, apron: '#eadfca', wide: 1.12, tall: 0.95, prop: 'basket' };
const BORIN: Look = { coat: '#6a5a44', trim: '#c9b492', legs: '#2f3440', skin: '#d99f78', hair: '#a8562a', hat: 'bald', hatHex: '#4a3524', beard: 'full', apron: '#5a3c26', wide: 1.3, tall: 0.97, prop: 'hammer' };
const BRAM: Look = { coat: '#4b6a4a', trim: '#d8c8a8', legs: '#4a3b2c', skin: '#8a5636', hair: '#1c1512', hat: 'ushanka', hatHex: '#6b4c30', scarf: '#c8553d', cloak: '#3a4f3a', wide: 0.94, prop: 'spyglass' };
const VILLAGERS: Record<string, Look> = { walrus: OREN, scallop: KORA, cetus: BORIN, ika: BRAM };

let stage: HTMLCanvasElement | null = null;

/** Somebody who lives here. They breathe, blink, look at you, wave you over and talk with their hands. */
export function drawVillager(ctx: Ctx, theme: LevelThemeSpec, look: string, x: number, y: number, facing: 1 | -1, t: number, mood: 'idle' | 'wave' | 'talk'): void {
  const who = VILLAGERS[look] ?? OREN;
  const seed = x * 0.013;
  const time = t + seed;
  const quick = Math.sin(time * 5.2);
  const slow = Math.sin(time * 0.9);
  const s: Stance = {
    hop: 0, crouch: 1 + slow * 0.8, lean: slow * 0.09, turn: 0.55 + Math.sin(time * 0.37) * 0.3, tilt: Math.sin(time * 0.6) * 0.05, mouth: 0, blink: (time * 0.31) % 1 < 0.035, breath: Math.sin(time * 1.9) * 0.9,
    left: [0.22 + slow * 0.05, 0.12], right: [0.3, 0.75],
  };
  if (who.prop === 'basket') { s.left = [0.28, -0.75]; s.right = [0.2, 0.25 - 0.85]; }
  if (who.prop === 'staff') s.right = [0.5, 1.15];
  if (who.prop === 'hammer') s.right = [0.4, 1.5 + slow * 0.05];
  if (who.prop === 'spyglass') s.right = mood === 'idle' && Math.sin(time * 0.33) > 0.2 ? [1.1, 2.75] : [0.35, 1];
  if (mood === 'wave') { s.left = [2.35 + quick * 0.08, 2.75 + quick * 0.42]; s.mouth = 0.3; s.tilt += 0.06; }
  if (mood === 'talk') {
    s.mouth = Math.max(0, Math.sin(time * 11) * 0.4 + Math.sin(time * 17) * 0.3 + 0.2);
    s.left = [0.7 + Math.sin(time * 2.6) * 0.25, 1.7 + Math.sin(time * 3.4) * 0.45];
    s.tilt = Math.sin(time * 2.6) * 0.07;
    s.lean += 0.12;
  }
  const res = 2;
  if (!stage) {
    stage = document.createElement('canvas');
    stage.width = 170 * res;
    stage.height = 200 * res;
  }
  const c = stage.getContext('2d')!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, stage.width, stage.height);
  c.scale(res, res);
  c.translate(85, 192);
  person(c, who, s, time);
  relight(c, stage.width, stage.height, theme, 0);
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(6,12,26,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 27, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.scale(facing, 1);
  ctx.drawImage(stage, -85, -192, 170, 200);
  ctx.restore();
}
