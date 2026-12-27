import { getRosterCharacter, toRosterCharacterId } from '../data/characterRoster';
import { getHeroWeapon } from '../data/weapons';
import { blend, css, hash, rgb } from '../lib/sceneryKit';
import type { StickmanPose } from '../lib/stickmanRenderer';
import { drawBlade, drawGun } from '../lib/weaponArt';
import type { CharacterId, CustomCharacterColors } from '../types';
import { VIEW_H, VIEW_W, clamp } from './engine';

type Ctx = CanvasRenderingContext2D;

/** A rival seen in a side mirror. */
export interface MirrorCar { side: -1 | 1; gap: number; color: string; name: string }

export interface CockpitLook {
  /** Snow Plow fitted to the nose. */
  plow?: boolean;
  characterId: CharacterId;
  customColors?: CustomCharacterColors;
  paint: string;
  t: number;
  /** -1 hard left, 1 hard right. */
  steer: number;
  /** 0..1 of top speed; boosts go past 1. */
  speed: number;
  kmh: number;
  /** 0..100. */
  charge: number;
  boost: boolean;
  hp: number;
  flash: boolean;
  shield: boolean;
  pose: StickmanPose;
  /** 0..1 through the current action. */
  act: number;
  mirrors: MirrorCar[];
  skyHex: string;
  groundHex: string;
}

const INK = '#0b1220';
const shade = (hex: string, to: string, t: number) => css(blend(rgb(hex), rgb(to), t));

function tube(ctx: Ctx, path: () => void, width: number, fill: string): void {
  for (const [w, c] of [[width + 6, INK], [width, fill], [width * 0.25, 'rgba(255,255,255,0.22)']] as const) {
    ctx.beginPath();
    path();
    ctx.lineWidth = w;
    ctx.strokeStyle = c;
    ctx.stroke();
  }
}

function dial(ctx: Ctx, x: number, y: number, value: number, big: string, small: string, color: string): void {
  ctx.fillStyle = '#050b16';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(x, y, 50, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  const from = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  ctx.lineCap = 'butt';
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(x, y, 39, from, from + sweep);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 39, from, from + sweep * clamp(value, 0.01, 1));
  ctx.stroke();
  ctx.lineCap = 'round';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 26px Oxanium, sans-serif';
  ctx.fillText(big, x, y + 7);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 12px Oxanium, sans-serif';
  ctx.fillText(small, x, y + 25);
}

function mirror(ctx: Ctx, side: -1 | 1, car: MirrorCar | undefined, look: CockpitLook): void {
  const x = side < 0 ? 104 : VIEW_W - 104;
  const y = 392;
  tube(ctx, () => { ctx.moveTo(x + side * 50, y + 10); ctx.lineTo(x + side * 84, y + 30); }, 10, '#334155');
  const close = car ? clamp(1 - car.gap / 700, 0, 1) : 0;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x - 76, y - 44, 152, 88, 22);
  ctx.save();
  ctx.clip();
  const g = ctx.createLinearGradient(0, y - 44, 0, y + 44);
  g.addColorStop(0, look.skyHex);
  g.addColorStop(0.45, shade(look.skyHex, '#ffffff', 0.25));
  g.addColorStop(0.46, look.groundHex);
  g.addColorStop(1, shade(look.groundHex, '#0b1220', 0.35));
  ctx.fillStyle = g;
  ctx.fillRect(x - 76, y - 44, 152, 88);
  ctx.fillStyle = 'rgba(30,41,59,0.6)';
  ctx.beginPath();
  ctx.moveTo(x - 6, y - 5);
  ctx.lineTo(x + 6, y - 5);
  ctx.lineTo(x + 62, y + 44);
  ctx.lineTo(x - 62, y + 44);
  ctx.fill();
  if (car) {
    // Rivals grow in the glass as they close in
    ctx.translate(x, y + 2 + close * 32);
    ctx.scale(0.3 + close * 0.85, 0.3 + close * 0.85);
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    const box = (l: number, t: number, w: number, h: number, r: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(l, t, w, h, r);
      ctx.fill();
      ctx.stroke();
    };
    box(-46, -30, 20, 32, 6, '#1e293b');
    box(26, -30, 20, 32, 6, '#1e293b');
    box(-15, -62, 30, 30, 14, shade(car.color, '#ffffff', 0.35));
    box(-36, -36, 72, 28, 10, car.color);
    for (const l of [-24, 24]) {
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.arc(l, -22, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(x - 76, y - 44, 152, 88, 22);
  ctx.lineWidth = 8;
  ctx.strokeStyle = close > 0.6 && Math.sin(look.t * 14) > 0 ? '#fb7185' : '#1e293b';
  ctx.stroke();
  ctx.restore();
  if (!car) return;
  ctx.font = '700 15px Oxanium, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(4,10,22,0.85)';
  ctx.strokeText(car.name, x, y + 66);
  ctx.fillStyle = close > 0.6 ? '#fecdd3' : '#e2e8f0';
  ctx.fillText(car.name, x, y + 66);
}

/** Everything the driver sees of their own buggy: glass, cage, hood, dash, wheel and hands. */
export function drawCockpit(ctx: Ctx, look: CockpitLook): void {
  const { t, steer, paint } = look;
  const { colors } = getRosterCharacter(toRosterCharacterId(look.characterId));
  const fur = look.customColors?.furHex ?? colors.primaryHex;
  const sleeve = look.customColors?.outfitHex ?? shade(colors.secondaryHex, '#0b1f3a', 0.25);
  const weapon = getHeroWeapon(look.characterId);
  const jitter = Math.sin(t * 46) * Math.min(1.4, look.speed) * 1.5;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (look.shield || look.flash) {
    const g = ctx.createRadialGradient(VIEW_W / 2, 300, 260, VIEW_W / 2, 300, 720);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, look.flash ? 'rgba(244,63,94,0.75)' : 'rgba(56,189,248,0.6)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  // The windscreen cracks as the buggy takes damage
  const cracks = look.hp < 0.2 ? 3 : look.hp < 0.4 ? 2 : look.hp < 0.6 ? 1 : 0;
  for (let c = 0; c < cracks; c++) {
    const [cx, cy] = [[905, 290], [290, 250], [720, 190]][c];
    ctx.strokeStyle = 'rgba(240,249,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + hash(i, c) * 0.5;
      const r = 40 + hash(i, c + 5) * 90;
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * r * 0.5, cy + Math.sin(a) * r * 0.5);
      ctx.lineTo(cx + Math.cos(a + 0.22) * r, cy + Math.sin(a + 0.22) * r);
    }
    ctx.stroke();
  }

  ctx.translate(0, jitter);

  if (look.plow) {
    // The Snow Plow's blade stands just ahead of the hood
    ctx.beginPath();
    ctx.moveTo(330, 540);
    ctx.quadraticCurveTo(600, 446, 870, 540);
    ctx.lineTo(842, 580);
    ctx.quadraticCurveTo(600, 500, 358, 580);
    ctx.closePath();
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = INK;
    for (let i = -3; i <= 3; i++) ctx.fillRect(592 + i * 66, 506 + i * i * 4, 16, 20);
  }

  // Hood
  ctx.save();
  ctx.translate(-steer * 12, 0);
  const g = ctx.createLinearGradient(0, 512, 0, 620);
  g.addColorStop(0, shade(paint, '#ffffff', 0.4));
  g.addColorStop(1, shade(paint, '#020617', 0.35));
  ctx.beginPath();
  ctx.moveTo(290, 640);
  ctx.quadraticCurveTo(350, 540, 440, 526);
  ctx.quadraticCurveTo(600, 506, 760, 526);
  ctx.quadraticCurveTo(850, 540, 910, 640);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const d of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(600 + d * 14, 517);
    ctx.lineTo(600 + d * 40, 518);
    ctx.lineTo(600 + d * 62, 640);
    ctx.lineTo(600 + d * 22, 640);
    ctx.fill();
  }
  ctx.restore();

  // Gun heroes keep theirs mounted on the hood
  if (weapon.kind === 'gun') {
    const kick = look.pose === 'shoot' ? Math.max(0, 1 - look.act * 3) * 26 : 0;
    ctx.save();
    ctx.translate(790 - steer * 12, 566 + kick);
    ctx.rotate(-Math.PI / 2 - 0.12);
    ctx.scale(3.4, 3.4);
    drawGun(ctx, weapon.look, weapon.color);
    ctx.restore();
  }

  // Roll cage
  for (const d of [-1, 1]) {
    const x = (v: number) => VIEW_W / 2 + d * v;
    tube(ctx, () => { ctx.moveTo(x(606), 660); ctx.quadraticCurveTo(x(590), 220, x(452), -20); }, 26, '#263449');
  }
  for (const side of [-1, 1] as const) {
    mirror(ctx, side, look.mirrors.filter((m) => m.side === side).sort((a, b) => a.gap - b.gap)[0], look);
  }

  // Dashboard
  const dash = ctx.createLinearGradient(0, 570, 0, VIEW_H);
  dash.addColorStop(0, '#2a3b55');
  dash.addColorStop(0.18, '#172338');
  dash.addColorStop(1, '#080f1c');
  ctx.beginPath();
  ctx.moveTo(-20, VIEW_H + 20);
  ctx.lineTo(-20, 590);
  ctx.quadraticCurveTo(300, 562, 430, 580);
  ctx.quadraticCurveTo(600, 604, 770, 580);
  ctx.quadraticCurveTo(900, 562, VIEW_W + 20, 590);
  ctx.lineTo(VIEW_W + 20, VIEW_H + 20);
  ctx.closePath();
  ctx.fillStyle = dash;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = INK;
  ctx.stroke();
  dial(ctx, 376, 628, look.speed / 1.42, String(Math.round(look.kmh)), 'km/h', look.boost ? '#fb923c' : '#38bdf8');
  dial(ctx, 824, 628, look.charge / 100, String(Math.floor(look.charge)), 'NITRO', look.charge >= 25 ? '#fbbf24' : '#64748b');

  // Wheel and hands turn together
  const swinging = weapon.kind === 'blade' && (look.pose.startsWith('slash') || look.pose === 'spin');
  const turn = steer * 0.85;
  const cx = 600;
  const cy = 676;
  const grip = (a: number): [number, number] => [cx + Math.sin(a + turn) * 118, cy - Math.cos(a + turn) * 104];
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, 0.88);
  ctx.rotate(turn);
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#334155';
  ctx.beginPath();
  for (const a of [0, Math.PI]) {
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * 112, Math.sin(a) * 112);
  }
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 112);
  ctx.stroke();
  for (const [w, c] of [[30, INK], [22, '#1e293b'], [5, 'rgba(255,255,255,0.25)']] as const) {
    ctx.lineWidth = w;
    ctx.strokeStyle = c;
    ctx.beginPath();
    ctx.arc(0, 0, 118, 0, Math.PI * 2);
    ctx.stroke();
  }
  // A coloured mark at the top shows how far the wheel is turned
  ctx.lineWidth = 22;
  ctx.lineCap = 'butt';
  ctx.strokeStyle = paint;
  ctx.beginPath();
  ctx.arc(0, 0, 118, -Math.PI / 2 - 0.1, -Math.PI / 2 + 0.1);
  ctx.stroke();
  ctx.lineCap = 'round';
  ctx.fillStyle = paint;
  ctx.beginPath();
  ctx.arc(0, 0, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const arm = (sx: number, sy: number, ex: number, ey: number, size = 1) => {
    tube(ctx, () => { ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); }, 44 * size, sleeve);
    ctx.fillStyle = fur;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(ex, ey, 30 * size, 26 * size, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const f of [-11, 0, 11]) {
      ctx.moveTo(ex + f * size, ey - 20 * size);
      ctx.lineTo(ex + f * size, ey - 7 * size);
    }
    ctx.stroke();
  };
  const [lx, ly] = grip(-1.05);
  arm(410, 730, lx, ly);
  if (swinging) {
    const p = Math.min(1, look.act * 1.7);
    const ease = 1 - (1 - p) ** 3;
    const dir = look.pose === 'slash2' ? -1 : 1;
    const a = look.pose === 'spin' ? look.act * Math.PI * 2 : -Math.PI / 2 + dir * (-1.5 + ease * 2.8);
    const hx = 600 + Math.cos(a) * 250;
    const hy = 580 + Math.sin(a) * 150;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(a + Math.PI / 2);
    ctx.scale(4.6, 4.6);
    drawBlade(ctx, weapon.color, weapon.look);
    ctx.restore();
    arm(800, 760, hx, hy, 1.1);
  } else {
    const [rx, ry] = grip(1.05);
    arm(790, 730, rx, ry);
  }
  ctx.restore();
}
