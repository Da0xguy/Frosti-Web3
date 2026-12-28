import { POWER_UPS } from '../data/powerUps';
import { mysticSprite, type MysticKind } from './characterArt';
import type { PowerUp2DKind } from '../types';

type Ctx = CanvasRenderingContext2D;
const INK = '#0b1220';
const TAU = Math.PI * 2;

/** The mystic yeti who carries each item. */
const CARRIER: Record<PowerUp2DKind, MysticKind> = {
  snowball: 'frost_blade', bubble: 'shield', hail: 'triple_shot', plow: 'rage', turbo: 'mega_shot', oil: 'slow_mo', wrench: 'heal',
  board: 'shield', boots: 'frost_blade', jetpack: 'rage', magnet: 'magnet', flare: 'heal',
  drones: 'triple_shot', spread: 'rage', field: 'shield', nova: 'mega_shot', bot: 'heal', tractor: 'slow_mo',
  cocoa: 'heal', lantern: 'rage', armor: 'shield', rune: 'slow_mo', horn: 'mega_shot',
  vest: 'triple_shot', adrenaline: 'rage', grenade: 'mega_shot', medkit: 'heal', crate: 'frost_blade', loot: 'magnet',
  suit: 'rage', cloak: 'slow_mo', scanner: 'mega_shot', emp: 'triple_shot', oxygen: 'heal', glove: 'magnet',
};

/** The item itself, centred on the origin and about 40 units across. */
function drawItem(c: Ctx, kind: PowerUp2DKind): void {
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const fill = (color: string, lw = 2.2) => {
    c.fillStyle = color;
    c.strokeStyle = INK;
    c.lineWidth = lw;
    c.fill();
    c.stroke();
  };
  const box = (x: number, y: number, w: number, h: number, r: number, color: string) => {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    fill(color);
  };
  const ball = (x: number, y: number, rx: number, color: string, ry = rx) => {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, TAU);
    fill(color);
  };
  const poly = (pts: number[], color: string) => {
    c.beginPath();
    for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath();
    fill(color);
  };
  const stroke = (pts: number[], color: string, w: number) => {
    for (const [lw, col] of [[w + 3.4, INK], [w, color]] as const) {
      c.beginPath();
      for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
      c.strokeStyle = col;
      c.lineWidth = lw;
      c.stroke();
    }
  };
  const arc = (x: number, y: number, r: number, a: number, b: number, color: string, w: number) => {
    for (const [lw, col] of [[w + 3.4, INK], [w, color]] as const) {
      c.beginPath();
      c.arc(x, y, r, a, b);
      c.strokeStyle = col;
      c.lineWidth = lw;
      c.stroke();
    }
  };
  const cross = (x: number, y: number, s: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(x - s / 3, y - s, (s * 2) / 3, s * 2);
    c.fillRect(x - s, y - s / 3, s * 2, (s * 2) / 3);
  };
  const star = (x: number, y: number, r: number, n: number, inner: number, color: string) => {
    const pts: number[] = [];
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * TAU - Math.PI / 2;
      const q = i % 2 ? r * inner : r;
      pts.push(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    poly(pts, color);
  };

  switch (kind) {
    case 'snowball':
      stroke([-21, -9, -10, -5], '#7dd3fc', 3);
      stroke([-23, 3, -12, 3], '#7dd3fc', 3);
      stroke([-19, 14, -9, 10], '#7dd3fc', 3);
      ball(5, 2, 15, '#f1f9ff');
      arc(5, 2, 8, 0.4, 2, '#bae6fd', 2);
      break;
    case 'bubble':
      ball(0, 0, 19, '#0e7490');
      ball(0, 0, 14, '#a5f3fc');
      ball(-5, -6, 4, '#ffffff', 3);
      break;
    case 'hail':
      ball(-9, -6, 9, '#94a3b8');
      ball(8, -7, 10, '#94a3b8');
      box(-17, -7, 34, 10, 5, '#cbd5e1');
      for (const [x, y] of [[-11, 11], [0, 16], [11, 10]] as const) ball(x, y, 4, '#e0f2fe');
      break;
    case 'plow':
      box(-6, -14, 12, 14, 2, '#64748b');
      poly([-22, -4, 0, 2, 22, -4, 19, 15, 0, 20, -19, 15], '#f97316');
      stroke([-17, 5, 0, 10, 17, 5], '#fed7aa', 2);
      break;
    case 'turbo':
      box(-10, -14, 20, 32, 5, '#e11d48');
      box(-5, -21, 10, 8, 2, '#cbd5e1');
      poly([3, -9, -7, 4, -1, 4, -3, 14, 7, 0, 1, 0], '#fde047');
      break;
    case 'oil':
      box(-13, -10, 22, 26, 4, '#4c1d95');
      poly([9, -8, 21, -16, 19, -6, 9, 1], '#7c3aed');
      stroke([-8, -14, 3, -14], '#a78bfa', 3);
      c.beginPath();
      c.moveTo(-2, -5);
      c.quadraticCurveTo(9, 8, -2, 11);
      c.quadraticCurveTo(-13, 8, -2, -5);
      fill('#111827', 1.4);
      break;
    case 'wrench':
      stroke([-12, 14, 8, -6], '#cbd5e1', 7);
      arc(12, -10, 7, 0.2, 4.5, '#cbd5e1', 6);
      ball(-12, 14, 6, '#4ade80');
      break;
    case 'board':
      c.save();
      c.rotate(-0.5);
      box(-22, -7, 44, 14, 7, '#38bdf8');
      c.fillStyle = '#fde047';
      c.fillRect(-10, -6, 5, 12);
      c.fillRect(5, -6, 5, 12);
      c.restore();
      break;
    case 'boots':
      poly([-8, -18, 5, -18, 5, -4, 17, 0, 17, 8, -8, 8], '#a3e635');
      stroke([-6, 12, 14, 12, -6, 17, 14, 17, -6, 22], '#e2e8f0', 2);
      break;
    case 'jetpack':
      box(-15, -16, 13, 26, 6, '#e2e8f0');
      box(2, -16, 13, 26, 6, '#e2e8f0');
      box(-5, -10, 10, 9, 2, '#fb923c');
      poly([-14, 12, -3, 12, -8, 25], '#fde047');
      poly([3, 12, 14, 12, 9, 25], '#fde047');
      break;
    case 'magnet':
    case 'glove':
      arc(0, 1, 13, Math.PI, TAU, '#f43f5e', 9);
      stroke([-13, 1, -13, 9], '#f43f5e', 9);
      stroke([13, 1, 13, 9], '#f43f5e', 9);
      c.fillStyle = '#f8fafc';
      c.fillRect(-17.5, 7, 9, 7);
      c.fillRect(8.5, 7, 9, 7);
      if (kind === 'glove') box(-7, 6, 14, 14, 5, '#fcd34d');
      break;
    case 'flare':
      stroke([-10, 18, 4, -4], '#ef4444', 8);
      star(8, -11, 13, 8, 0.45, '#fde047');
      break;
    case 'drones':
      for (const [x, y, s] of [[0, -9, 1], [-13, 9, 0.75], [13, 9, 0.75]]) {
        c.save();
        c.translate(x, y);
        c.scale(s, s);
        poly([13, 0, -9, -9, -4, 0, -9, 9], '#38bdf8');
        ball(1, 0, 3, '#f8fafc');
        c.restore();
      }
      break;
    case 'spread':
      for (const a of [-0.5, 0, 0.5]) {
        c.save();
        c.translate(-14, 0);
        c.rotate(a);
        box(6, -4, 24, 8, 3, '#fb923c');
        c.restore();
      }
      ball(-12, 0, 9, '#475569');
      break;
    case 'field':
      c.globalAlpha = 0.85;
      ball(0, 0, 20, '#a5f3fc');
      c.globalAlpha = 1;
      poly([15, 0, -9, -9, -4, 0, -9, 9], '#0ea5e9');
      break;
    case 'nova':
      star(0, 0, 22, 10, 0.55, '#fde047');
      ball(0, 0, 8, '#ffffff');
      break;
    case 'bot':
      box(-13, -9, 26, 20, 6, '#e2e8f0');
      stroke([0, -10, 0, -17], '#94a3b8', 2.4);
      ball(0, -18, 3, '#4ade80');
      cross(0, 1, 7, '#16a34a');
      break;
    case 'tractor':
      poly([-5, -4, 5, -4, 19, 20, -19, 20], 'rgba(196,181,253,0.9)');
      ball(0, -9, 19, '#7c3aed', 7);
      ball(0, 12, 6, '#fde047');
      break;
    case 'cocoa':
      arc(12, 4, 7, -1.4, 1.5, '#dc2626', 4);
      box(-14, -8, 26, 25, 5, '#ef4444');
      ball(-1, -8, 13, '#7c2d12', 4.5);
      box(-6, -13, 7, 6, 2, '#ffffff');
      box(1, -11, 6, 5, 2, '#ffffff');
      break;
    case 'lantern':
      arc(0, -14, 7, Math.PI, TAU, '#94a3b8', 3);
      box(-11, -13, 22, 5, 2, '#475569');
      box(-9, -8, 18, 22, 3, '#fef3c7');
      c.beginPath();
      c.moveTo(0, -5);
      c.quadraticCurveTo(9, 6, 0, 11);
      c.quadraticCurveTo(-9, 6, 0, -5);
      fill('#f97316', 1.4);
      box(-11, 14, 22, 5, 2, '#475569');
      break;
    case 'armor':
      poly([-17, -15, 0, -20, 17, -15, 15, 7, 0, 20, -15, 7], '#38bdf8');
      stroke([-6, -8, 6, 0, -6, 6], '#e0f2fe', 2.4);
      break;
    case 'rune':
      poly([-11, -17, 8, -20, 17, -3, 11, 17, -10, 19, -17, 2], '#6d28d9');
      stroke([-2, 12, -2, -11, 7, -5, -2, 1, 7, 8], '#e9d5ff', 2.6);
      break;
    case 'horn':
      c.beginPath();
      c.moveTo(-19, 11);
      c.quadraticCurveTo(-2, 14, 9, -14);
      c.lineTo(21, -5);
      c.quadraticCurveTo(8, 23, -19, 16);
      c.closePath();
      fill('#fef3c7');
      ball(15, -10, 7, '#b45309', 8);
      stroke([-7, 9, -4, 17], '#f59e0b', 3);
      break;
    case 'vest':
    case 'suit':
      poly([-14, -18, -6, -18, 0, -10, 6, -18, 14, -18, 18, -4, 14, 0, 14, 19, -14, 19, -14, 0, -18, -4], kind === 'vest' ? '#1d4ed8' : '#f97316');
      if (kind === 'vest') {
        box(-10, -1, 8, 8, 2, '#93c5fd');
        box(2, -1, 8, 8, 2, '#93c5fd');
        box(-10, 9, 20, 6, 2, '#93c5fd');
      } else {
        c.fillStyle = '#fef9c3';
        c.fillRect(-13, 1, 26, 4);
        c.fillRect(-13, 10, 26, 4);
        c.fillRect(-2, -8, 4, 27);
      }
      break;
    case 'adrenaline':
      c.save();
      c.rotate(-0.8);
      box(-6, -14, 12, 25, 3, '#e0f2fe');
      c.fillStyle = '#f97316';
      c.fillRect(-4.5, -3, 9, 12.5);
      box(-9, -19, 18, 5, 2, '#475569');
      stroke([0, 13, 0, 24], '#cbd5e1', 1.8);
      c.restore();
      break;
    case 'grenade':
      ball(0, 4, 15, '#38bdf8', 16);
      box(-6, -18, 12, 9, 2, '#475569');
      stroke([6, -15, 14, -8, 14, 1], '#cbd5e1', 3);
      star(0, 5, 8, 6, 0.4, '#f0f9ff');
      break;
    case 'medkit':
      box(-7, -17, 14, 8, 3, '#475569');
      box(-19, -11, 38, 28, 5, '#f8fafc');
      cross(0, 3, 9, '#dc2626');
      break;
    case 'crate':
      box(-17, -13, 34, 31, 3, '#b45309');
      stroke([-14, -10, 14, 15], '#fcd34d', 3);
      stroke([14, -10, -14, 15], '#fcd34d', 3);
      break;
    case 'loot':
      c.beginPath();
      c.moveTo(-7, -13);
      c.quadraticCurveTo(-24, 17, 0, 18);
      c.quadraticCurveTo(24, 17, 7, -13);
      c.closePath();
      fill('#ca8a04');
      stroke([-8, -12, 8, -12], '#fef3c7', 3);
      ball(0, 5, 6, '#fde047');
      break;
    case 'cloak':
      poly([0, -21, 11, -12, 18, 19, 6, 14, 0, 19, -6, 14, -18, 19, -11, -12], '#6d28d9');
      ball(0, -7, 7, '#0b1220');
      c.fillStyle = '#e9d5ff';
      c.fillRect(-4, -8, 3, 2.4);
      c.fillRect(1.4, -8, 3, 2.4);
      break;
    case 'scanner':
      ball(0, -2, 15, '#064e3b');
      arc(0, -2, 9, -1.9, 0.2, '#4ade80', 2);
      stroke([0, -2, 10, -10], '#fde047', 2.4);
      box(-5, 13, 10, 10, 2, '#475569');
      break;
    case 'emp':
      arc(0, 0, 18, 0, TAU, '#67e8f9', 3);
      ball(0, 0, 13, '#1e3a8a');
      poly([4, -11, -7, 2, -1, 2, -4, 11, 7, -2, 1, -2], '#fde047');
      break;
    default:
      box(-10, -11, 20, 31, 9, '#22c55e');
      box(-4, -19, 8, 8, 2, '#cbd5e1');
      c.fillStyle = '#ffffff';
      c.font = '800 11px Oxanium, sans-serif';
      c.textAlign = 'center';
      c.fillText('O₂', 0, 9);
  }
}

const sprites = new Map<string, HTMLCanvasElement>();

/** A mystic yeti holding out this game's item, drawn once per size and then reused. */
export function powerSprite(kind: PowerUp2DKind, px = 144): HTMLCanvasElement {
  const key = `${kind}:${px}`;
  const hit = sprites.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(mysticSprite(CARRIER[kind], px), 0, 0);
  ctx.scale(px / 88, px / 88);
  ctx.translate(56, 58);
  ctx.beginPath();
  ctx.arc(0, 0, 27, 0, TAU);
  ctx.fillStyle = '#0b1f3a';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = POWER_UPS[kind].color;
  ctx.stroke();
  drawItem(ctx, kind);
  sprites.set(key, canvas);
  return canvas;
}

/** The snowboard under a runner's feet, seen from behind. */
export function drawBoard(ctx: Ctx, t: number): void {
  ctx.save();
  ctx.translate(0, 2 + Math.sin(t * 14) * 1.2);
  ctx.beginPath();
  ctx.ellipse(0, 0, 46, 9, 0, 0, TAU);
  ctx.fillStyle = '#38bdf8';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fde047';
  ctx.fillRect(-20, -3, 9, 6);
  ctx.fillRect(11, -3, 9, 6);
  ctx.restore();
}

/** Twin rocket flames below a flying runner. */
export function drawJets(ctx: Ctx, t: number): void {
  for (const x of [-15, 15]) {
    const h = 46 + Math.sin(t * 40 + x) * 12;
    const g = ctx.createLinearGradient(0, -62, 0, -62 + h);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, '#fde047');
    g.addColorStop(1, 'rgba(249,115,22,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, -62 + h / 2, 8, h / 2, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - 8, -98, 16, 38, 7);
    ctx.fill();
    ctx.stroke();
  }
}
