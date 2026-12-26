import type { CharacterId, CustomCharacterColors, LevelThemeSpec } from '../types';
import { getRosterCharacter, toRosterCharacterId } from '../data/characterRoster';
import { getHeroWeapon } from '../data/weapons';
import { blend, css, rgb } from '../lib/sceneryKit';
import { drawPowerUpIcon } from '../lib/stickmanRenderer';
import { drawBlade, drawGun } from '../lib/weaponArt';
import { ROOF, type DashItem } from './dashCourse';
import { drawHeadBack } from './rearBuggy';

type Ctx = CanvasRenderingContext2D;
const INK = '#0b1220';
const tone = (hex: string, to: string, t: number) => css(blend(rgb(hex), rgb(to), t));

function path(ctx: Ctx, pts: number[], fill: string | CanvasGradient, line = 2.6): void {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (!line) return;
  ctx.lineWidth = line;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient, line = 2.6): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (!line) return;
  ctx.lineWidth = line;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

function disc(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, line = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (!line) return;
  ctx.lineWidth = line;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

export interface RunnerLook {
  characterId: CharacterId;
  customColors?: CustomCharacterColors;
  t: number;
  /** Stride in radians. */
  stride: number;
  pose: 'run' | 'jump' | 'slide' | 'fall' | 'cheer';
  lean: number;
  /** 0..1 through a strike, or -1. */
  act: number;
  /** Which swing of the combo. */
  swing: number;
  /** 0..1 through a mid-air spin. */
  flip: number;
}

/** The hero from behind, about 125 tall, running away from the camera on y = 0. */
export function drawRunner(ctx: Ctx, r: RunnerLook): void {
  const id = toRosterCharacterId(r.characterId);
  const { colors } = getRosterCharacter(id);
  const fur = r.customColors?.furHex ?? colors.primaryHex;
  const accent = r.customColors?.accentHex ?? colors.accentHex;
  const jacket = r.customColors?.outfitHex ?? tone(colors.secondaryHex, '#0b1f3a', 0.25);
  const weapon = getHeroWeapon(id);
  const s = Math.sin(r.stride);
  const airborne = r.pose === 'jump' || r.pose === 'fall';
  const bob = r.pose === 'run' ? Math.abs(Math.cos(r.stride)) * 7 : 0;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (r.flip > 0) {
    ctx.translate(0, -60);
    ctx.rotate(r.flip * Math.PI * 2);
    ctx.translate(0, 60);
  }
  ctx.rotate(r.lean * 0.16);
  const limb = (pts: number[], w: number, color: string) => {
    for (const [lw, c] of [[w + 5, INK], [w, color]] as const) {
      ctx.lineWidth = lw;
      ctx.strokeStyle = c;
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      ctx.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]);
      ctx.stroke();
    }
  };

  if (r.pose === 'slide') {
    // Feet first, leaning back towards the camera
    limb([-10, -20, -22, -26, -20, -34], 14, fur);
    limb([12, -20, 24, -24, 24, -32], 14, fur);
    disc(ctx, 0, -20, 31, 19, jacket, 2.6);
    limb([-24, -26, -48, -18, -52, -4], 12, jacket);
    limb([24, -26, 46, -30, 50, -44], 12, jacket);
    disc(ctx, -52, -3, 8, 7, fur, 2.4);
    ctx.save();
    ctx.translate(0, -34);
    ctx.scale(0.95, 0.88);
    drawHeadBack(ctx, id, fur, colors.secondaryHex, accent, r.t, r.lean * -0.5);
    ctx.restore();
    ctx.restore();
    return;
  }

  // The leg that kicks back shows its sole and sits higher on screen
  const leg = (side: number) => {
    const k = airborne ? (r.pose === 'jump' ? 0.75 - side * 0.2 : 0.25) : r.pose === 'cheer' ? 0 : side * s;
    const lift = Math.max(0, k) * 30;
    const reach = Math.max(0, -k) * 5;
    const hip = side * 11;
    limb([hip, -40 - bob, hip + side * (5 + lift * 0.14), -24 - lift * 0.5, hip + side * 2, -7 - lift + reach], 15, fur);
    if (lift > 12) {
      disc(ctx, hip + side * 2, -8 - lift, 10, 12, tone(fur, '#0b2340', 0.32), 2.4);
      disc(ctx, hip + side * 2, -9 - lift, 5, 6, tone(fur, '#0b2340', 0.5));
    } else disc(ctx, hip + side * 2, -5 - lift + reach, 11, 8, tone(fur, '#ffffff', 0.12), 2.4);
  };
  leg(s > 0 ? -1 : 1);
  leg(s > 0 ? 1 : -1);

  ctx.translate(0, -bob);
  const arm = (side: number) => {
    const k = -side * s;
    if (r.pose === 'cheer') return limb([side * 22, -76, side * 42, -96, side * (40 + Math.sin(r.t * 9) * 6), -124], 12, jacket);
    if (airborne) return limb([side * 22, -76, side * 46, -84, side * 54, -100 + Math.sin(r.t * 20) * 3], 12, jacket);
    return limb([side * 23, -74, side * (42 + k * 3), -60 + k * 6, side * (30 - k * 3), -50 - k * 18], 12, jacket);
  };
  const striking = r.act >= 0;
  arm(-1);
  if (!striking) arm(1);

  ctx.beginPath();
  ctx.moveTo(-25, -38);
  ctx.quadraticCurveTo(-32, -70, -17, -84);
  ctx.lineTo(17, -84);
  ctx.quadraticCurveTo(32, -70, 25, -38);
  ctx.quadraticCurveTo(0, -30, -25, -38);
  ctx.closePath();
  const coat = ctx.createLinearGradient(-26, 0, 26, 0);
  coat.addColorStop(0, tone(jacket.startsWith('#') ? jacket : colors.secondaryHex, '#0b1f3a', 0.32));
  coat.addColorStop(0.4, tone(jacket.startsWith('#') ? jacket : colors.secondaryHex, '#0b1f3a', 0.1));
  coat.addColorStop(1, tone(jacket.startsWith('#') ? jacket : colors.secondaryHex, '#0b1f3a', 0.4));
  ctx.fillStyle = coat;
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // The weapon rides on the back until it is needed
  if (!striking) {
    ctx.save();
    ctx.translate(weapon.kind === 'blade' ? -17 : -20, weapon.kind === 'blade' ? -36 : -54);
    ctx.rotate(weapon.kind === 'blade' ? 0.62 : -0.55);
    ctx.scale(0.95, 0.95);
    if (weapon.kind === 'blade') drawBlade(ctx, weapon.color, weapon.look);
    else drawGun(ctx, weapon.look, weapon.color);
    ctx.restore();
  } else if (weapon.kind === 'blade') {
    const p = 1 - (1 - Math.min(1, r.act * 1.7)) ** 3;
    const dir = r.swing % 2 ? -1 : 1;
    const a = -Math.PI / 2 + dir * (-1.6 + p * 3);
    const hx = Math.cos(a) * 42;
    const hy = -78 + Math.sin(a) * 32;
    limb([dir * 20, -76, (dir * 20 + hx) / 2, -84, hx, hy], 12, jacket);
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(a + Math.PI / 2);
    ctx.scale(1.35, 1.35);
    drawBlade(ctx, weapon.color, weapon.look);
    ctx.restore();
  } else {
    const kick = Math.max(0, 1 - r.act * 4) * 8;
    limb([22, -76, 38, -84, 34, -100 + kick], 12, jacket);
    ctx.save();
    ctx.translate(34, -102 + kick);
    ctx.rotate(-Math.PI / 2);
    ctx.scale(1.1, 1.1);
    drawGun(ctx, weapon.look, weapon.color);
    ctx.restore();
  }

  box(ctx, -20, -91, 40, 12, 6, accent);
  const flap = Math.sin(r.t * 13) * 6;
  path(ctx, [5, -83, 16, -84, 27 - r.lean * 16 + flap, -52, 13 - r.lean * 16 + flap, -48], accent);
  ctx.save();
  ctx.translate(0, -108);
  ctx.rotate(r.lean * 0.1 + (r.pose === 'run' ? Math.sin(r.stride) * 0.035 : 0));
  drawHeadBack(ctx, id, fur, colors.secondaryHex, accent, r.t, -r.lean);
  ctx.restore();
  ctx.restore();
}

/** Anything standing on the course, with its feet at the origin and `w` the lane width. */
export function drawDashThing(ctx: Ctx, it: DashItem, t: number, theme: LevelThemeSpec): void {
  ctx.lineJoin = 'round';
  const snow = theme.groundHex;
  const shadow = (w: number) => disc(ctx, 0, 2, w, w * 0.16, 'rgba(2,8,23,0.35)');
  switch (it.kind) {
    case 'coin': {
      ctx.save();
      ctx.scale(0.3 + Math.abs(Math.cos(t * 4 + it.s * 0.02)) * 0.7, 1);
      disc(ctx, 0, 0, 16, 16, '#92400e');
      disc(ctx, 0, 0, 14, 14, '#fbbf24');
      disc(ctx, 0, 0, 8, 8, '#fef3c7');
      ctx.restore();
      break;
    }
    case 'power': {
      const beam = ctx.createLinearGradient(0, -210, 0, 20);
      beam.addColorStop(0, 'rgba(125,211,252,0)');
      beam.addColorStop(1, 'rgba(125,211,252,0.45)');
      ctx.fillStyle = beam;
      ctx.fillRect(-26, -210, 52, 230);
      ctx.save();
      ctx.scale(1.7, 1.7);
      drawPowerUpIcon(ctx, (it.power === 'heal' ? 'medkit' : it.power) as Parameters<typeof drawPowerUpIcon>[1], 0, -8, t);
      ctx.restore();
      break;
    }
    case 'hurdle':
      shadow(52);
      for (const x of [-44, 36]) box(ctx, x, -50, 8, 50, 2, '#7c4a25');
      box(ctx, -52, -48, 104, 17, 4, '#f8fafc');
      for (let i = 0; i < 4; i++) path(ctx, [-48 + i * 27, -31, -36 + i * 27, -31, -28 + i * 27, -48, -40 + i * 27, -48], '#f43f5e', 0);
      box(ctx, -50, -22, 100, 8, 3, '#94a3b8');
      break;
    case 'beam':
      shadow(52);
      for (const x of [-52, 42]) box(ctx, x, -122, 10, 122, 3, '#475569');
      box(ctx, -56, -124, 112, 62, 6, '#1e293b');
      path(ctx, [-50, -118, 50, -118, 50, -104, -50, -104], theme.accentHex, 0);
      ctx.fillStyle = '#fde047';
      ctx.font = '900 26px Oxanium, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SLIDE', 0, -76);
      for (let i = 0; i < 8; i++) path(ctx, [-50 + i * 13, -62, -39 + i * 13, -62, -44 + i * 13, -47 - (i % 3) * 4], '#bae6fd', 1.4);
      break;
    case 'crate':
      shadow(44);
      box(ctx, -38, -62, 76, 62, 4, '#b7783f');
      ctx.strokeStyle = '#7c4a25';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(-32, -56);
      ctx.lineTo(32, -6);
      ctx.moveTo(32, -56);
      ctx.lineTo(-32, -6);
      ctx.stroke();
      box(ctx, -40, -66, 80, 10, 3, snow, 2);
      break;
    case 'wall':
      shadow(56);
      path(ctx, [-54, 0, -50, -96, -30, -150, -8, -118, 10, -172, 32, -120, 50, -138, 54, 0], '#5b9bd0');
      path(ctx, [-50, -96, -30, -150, -8, -118, -20, -40, -46, 0, -54, 0], '#b7e1fb', 0);
      path(ctx, [10, -172, 32, -120, 20, -60, 4, -100], '#e8f7ff', 0);
      path(ctx, [-54, 2, -30, -16, 6, -8, 34, -18, 56, 2], snow, 0);
      break;
    case 'boulder':
      shadow(48);
      ctx.save();
      ctx.translate(0, -44);
      ctx.rotate(-t * 7);
      disc(ctx, 0, 0, 46, 44, tone(snow, '#5b86b8', 0.35), 3);
      for (let i = 0; i < 6; i++) disc(ctx, Math.cos(i * 1.1) * 26, Math.sin(i * 1.7) * 26, 9, 6, i % 2 ? '#ffffff' : '#7ba6cc');
      ctx.restore();
      break;
    case 'wolf': {
      const hop = Math.abs(Math.sin(t * 7)) * 5;
      shadow(40);
      for (const x of [-20, 20]) box(ctx, x - 6, -22, 12, 22, 4, '#94a9c4');
      disc(ctx, 0, -34 - hop, 32, 22, '#c8d8ea', 2.8);
      path(ctx, [-24, -56 - hop, -20, -84 - hop, -6, -66 - hop], '#94a9c4');
      path(ctx, [24, -56 - hop, 20, -84 - hop, 6, -66 - hop], '#94a9c4');
      disc(ctx, 0, -52 - hop, 25, 21, '#e6eff9', 2.8);
      path(ctx, [-19, -58 - hop, -5, -54 - hop, -15, -50 - hop], '#ef4444', 1);
      path(ctx, [19, -58 - hop, 5, -54 - hop, 15, -50 - hop], '#ef4444', 1);
      disc(ctx, 0, -46 - hop, 5, 4, INK);
      path(ctx, [-12, -40 - hop, 12, -40 - hop, 6, -31 - hop, 2, -38 - hop, -3, -31 - hop], '#ffffff', 1.5);
      break;
    }
    default:
      break;
  }
}

type Corner = { x: number; y: number; k: number };

/** Long pieces are built between their near and far ends, so perspective stays true. */
export function drawSled(ctx: Ctx, near: Corner, far: Corner, laneW: number, express: boolean, ramp: Corner | null, t: number, theme: LevelThemeSpec, end = true): void {
  const w = laneW * 0.46;
  const h = ROOF;
  const body = express ? '#be123c' : '#1d5f94';
  const n = { l: near.x - w * near.k, r: near.x + w * near.k, b: near.y, t: near.y - h * near.k };
  const f = { l: far.x - w * far.k, r: far.x + w * far.k, b: far.y, t: far.y - h * far.k };
  // Side facing the middle of the road, then the snowy roof, then the end
  if (n.l > f.l) path(ctx, [n.l, n.b, n.l, n.t, f.l, f.t, f.l, f.b], tone(body, '#020617', 0.45), 1.5);
  if (n.r < f.r) path(ctx, [n.r, n.b, n.r, n.t, f.r, f.t, f.r, f.b], tone(body, '#020617', 0.35), 1.5);
  path(ctx, [n.l, n.t, n.r, n.t, f.r, f.t, f.l, f.t], tone(theme.groundHex, '#ffffff', 0.3), 1.5);
  // Its end is behind the camera once the runner is beside it
  if (!end) return;
  ctx.save();
  ctx.translate(near.x, near.y);
  ctx.scale(near.k, near.k);
  box(ctx, -w, -h, w * 2, h - 8, 7, body, 3);
  box(ctx, -w + 7, -h + 9, w * 2 - 14, 26, 4, tone(body, '#ffffff', 0.18), 0);
  if (express) {
    for (const x of [-26, 26]) {
      const g = ctx.createRadialGradient(x, -34, 2, x, -34, 34);
      g.addColorStop(0, 'rgba(254,249,195,0.95)');
      g.addColorStop(1, 'rgba(254,240,138,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - 34, -68, 68, 68);
      disc(ctx, x, -34, 9, 9, '#fef9c3', 2);
    }
    box(ctx, -30, -h + 12, 60, 26, 5, '#0f172a', 2);
    disc(ctx, 0, -h - 6, 7, 6, Math.sin(t * 16) > 0 ? '#fde047' : '#b45309', 2);
  } else {
    for (const y of [-64, -40]) box(ctx, -w + 10, y, w * 2 - 20, 7, 2, '#7dd3fc', 0);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '900 20px Oxanium, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FROSTI', 0, -h + 29);
  }
  box(ctx, -w - 2, -10, w * 2 + 4, 8, 4, '#334155', 2);
  ctx.restore();
  if (ramp) {
    const r = { l: ramp.x - w * ramp.k, r: ramp.x + w * ramp.k, b: ramp.y };
    path(ctx, [r.l, r.b, r.r, r.b, n.r, n.t, n.l, n.t], '#f59e0b', 2);
    for (let i = 0; i < 3; i++) {
      const u = 0.18 + i * 0.27;
      const v = u + 0.12;
      const at = (q: number, side: number) => [r.l + (n.l - r.l) * q + (r.r + (n.r - r.r) * q - r.l - (n.l - r.l) * q) * side, r.b + (n.t - r.b) * q];
      path(ctx, [...at(u, 0.15), ...at(v, 0.5), ...at(u, 0.85), ...at(u + 0.06, 0.85), ...at(v + 0.06, 0.5), ...at(u + 0.06, 0.15)], '#fff7ed', 0);
    }
  }
}

export function drawPit(ctx: Ctx, near: Corner, far: Corner, laneW: number): void {
  const w = laneW * 0.47;
  const g = ctx.createLinearGradient(0, far.y, 0, near.y);
  g.addColorStop(0, '#3b82b6');
  g.addColorStop(0.35, '#0a2540');
  g.addColorStop(1, '#020812');
  path(ctx, [near.x - w * near.k, near.y, near.x + w * near.k, near.y, far.x + w * far.k, far.y, far.x - w * far.k, far.y], g, 0);
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = Math.max(1, 5 * near.k);
  ctx.beginPath();
  for (let i = 0; i <= 8; i++) ctx.lineTo(near.x + (-1 + i / 4) * w * near.k, near.y + (i % 2 ? 4 : -2) * near.k);
  ctx.stroke();
}

/** The beast that runs ahead on boss levels, seen from behind and turning to throw. */
export function drawDashBoss(ctx: Ctx, t: number, accent: string, look: number, throwing: number, flash: boolean, phase: number): void {
  const step = Math.sin(t * 9);
  const dark = flash ? '#ffffff' : tone(accent, '#0a1024', 0.6);
  const mid = flash ? '#ffffff' : tone(accent, '#dbeafe', 0.35);
  ctx.save();
  ctx.lineJoin = 'round';
  disc(ctx, 0, 3, 100, 15, 'rgba(2,8,23,0.4)');
  ctx.translate(0, -Math.abs(step) * 10);
  for (const s of [-1, 1]) box(ctx, s * 36 - 21, -58 - (s * step > 0 ? 14 : 0), 42, 60, 16, dark, 3.4);
  if (look % 2) {
    // Tail or wings by turn
    for (const s of [-1, 1]) path(ctx, [s * 54, -150, s * 168, -214 + step * 22, s * 140, -150 + step * 10, s * 156, -112, s * 58, -96], mid, 3.4);
  }
  const fur: number[] = [];
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2;
    const r = i % 2 ? 80 : 95;
    fur.push(Math.cos(a) * r, -118 + Math.sin(a) * r * 0.95);
  }
  path(ctx, fur, dark, 3.8);
  for (let i = 0; i < 4; i++) path(ctx, [-13, -64 - i * 32, 0, -94 - i * 32, 13, -64 - i * 32], mid, 2.6);
  for (const s of [-1, 1]) {
    const up = throwing > 0 && s === 1 ? throwing : 0;
    const ay = -124 - up * 92;
    ctx.lineCap = 'round';
    for (const [lw, c] of [[40, INK], [33, dark]] as const) {
      ctx.lineWidth = lw;
      ctx.strokeStyle = c;
      ctx.beginPath();
      ctx.moveTo(s * 70, -140);
      ctx.quadraticCurveTo(s * 112, -128 - up * 30, s * 104, ay + 40 + s * step * 9);
      ctx.stroke();
    }
    if (up > 0) disc(ctx, 104, ay + 8, 34, 33, '#bae6fd', 3);
  }
  disc(ctx, 0, -214, 53, 46, dark, 3.6);
  for (const s of [-1, 1]) path(ctx, [s * 26, -248, s * 62, -300, s * 50, -236], '#f1f5f9', 3);
  if (throwing > 0 || phase > 1) {
    for (const s of [-1, 1]) {
      disc(ctx, s * 19, -216, 11, 9, '#050816');
      disc(ctx, s * 19, -216, 6, 5, phase > 2 ? '#fb7185' : '#fde047');
    }
  } else for (let i = -1; i < 2; i++) path(ctx, [i * 18 - 8, -196, i * 18, -176, i * 18 + 8, -196], mid, 2);
  ctx.restore();
}

/** Snow wall that catches up after a stumble. `near` 0..1. */
export function drawAvalanche(ctx: Ctx, near: number, t: number, w: number, h: number): void {
  if (near <= 0) return;
  for (let layer = 0; layer < 3; layer++) {
    ctx.fillStyle = ['rgba(148,190,224,0.85)', 'rgba(205,228,246,0.9)', 'rgba(248,252,255,0.95)'][layer];
    ctx.beginPath();
    ctx.moveTo(-40, h + 60);
    const base = h + 60 - near * (150 - layer * 38);
    for (let i = 0; i <= 13; i++) {
      const x = -40 + (i / 13) * (w + 80);
      const edge = Math.abs(i / 13 - 0.5) * 120 * near;
      ctx.arc(x, base - edge + Math.sin(t * 7 + i * 2 + layer) * 12, 62, Math.PI, 0);
    }
    ctx.lineTo(w + 40, h + 60);
    ctx.fill();
  }
}
