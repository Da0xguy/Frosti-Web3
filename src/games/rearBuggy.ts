import type { HeroWeapon } from '../data/weapons';
import { drawBlade, drawGun } from '../lib/weaponArt';
import type { CharacterId, CustomCharacterColors } from '../types';
import { getRosterCharacter, toRosterCharacterId } from '../data/characterRoster';
import { blend, css, rgb } from '../lib/sceneryKit';
import type { StickmanPose } from '../lib/stickmanRenderer';

type Ctx = CanvasRenderingContext2D;

export interface RearLook {
  weapon: HeroWeapon;
  characterId: CharacterId;
  customColors?: CustomCharacterColors;
  paint: string;
  t: number;
  wheel: number;
  /** -1 hard left, 1 hard right. */
  steer: number;
  throttle: number;
  boost: boolean;
  braking?: boolean;
  boss?: boolean;
  flash?: boolean;
  pose: StickmanPose;
  /** 0..1 through the current action. */
  act: number;
}

const INK = '#0b1220';
const shade = (hex: string, to: string, t: number) => css(blend(rgb(hex), rgb(to), t));

function blob(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, line = true): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (line) ctx.stroke();
}

function shape(ctx: Ctx, pts: number[], fill: string, line = true): void {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (line) ctx.stroke();
}

/** Back of the hero's head, centred on (0, 0). */
export function drawHeadBack(ctx: Ctx, id: string, fur: string, second: string, accent: string, t: number, sway: number): void {
  const dark = shade(fur, '#0b2340', 0.28);
  if (id === 'walrus') {
    blob(ctx, 0, 0, 27, 25, fur);
    blob(ctx, 0, 9, 21, 13, dark, false);
    // Goggle strap and three tufts
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(-28, -12, 56, 11, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(-7, -12, 14, 11);
    for (const [x, h] of [[-8, 13], [0, 18], [8, 12]] as const) shape(ctx, [x - 4, -22, x + sway * 5, -22 - h, x + 4, -22], fur);
  } else if (id === 'ika') {
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 9, 12);
      ctx.quadraticCurveTo(i * 15 - sway * 8, 24, i * 14 - sway * 14 + Math.sin(t * 9 + i) * 3, 35);
      ctx.lineWidth = 9;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth = 6;
      ctx.strokeStyle = fur;
      ctx.stroke();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    shape(ctx, [-20, -20, -46, -26, -26, -46, 0, -58, 26, -46, 46, -26, 20, -20], dark);
    ctx.beginPath();
    ctx.moveTo(-25, 14);
    ctx.quadraticCurveTo(-29, -26, 0, -60);
    ctx.quadraticCurveTo(29, -26, 25, 14);
    ctx.closePath();
    ctx.fillStyle = fur;
    ctx.fill();
    ctx.stroke();
    blob(ctx, -8, -18, 4, 6, second, false);
    blob(ctx, 9, -30, 3, 5, second, false);
  } else if (id === 'sui_droplet') {
    const g = ctx.createLinearGradient(-20, -50, 20, 22);
    g.addColorStop(0, '#e0f2fe');
    g.addColorStop(0.4, fur);
    g.addColorStop(1, dark);
    ctx.beginPath();
    ctx.moveTo(sway * 8, -58);
    ctx.bezierCurveTo(9, -34, 30, -20, 29, 2);
    ctx.bezierCurveTo(28, 28, -28, 28, -29, 2);
    ctx.bezierCurveTo(-30, -20, -9, -34, sway * 8, -58);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.stroke();
    blob(ctx, -13, -8, 4, 10, 'rgba(255,255,255,0.75)', false);
  } else if (id === 'scallop') {
    shape(ctx, [-26, -26, -24, -52, -8, -38], '#eef1f7');
    shape(ctx, [26, -26, 24, -52, 8, -38], '#eef1f7');
    ctx.beginPath();
    ctx.moveTo(-14, 18);
    for (let i = 0; i <= 6; i++) {
      const a = Math.PI * (1.08 + (i / 6) * 0.84);
      ctx.quadraticCurveTo(Math.cos(a - 0.1) * 45, -4 + Math.sin(a - 0.1) * 46, Math.cos(a) * 38, -4 + Math.sin(a) * 40);
    }
    ctx.lineTo(14, 18);
    ctx.closePath();
    ctx.fillStyle = fur;
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = second;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= 5; i++) {
      const a = Math.PI * (1.14 + (i / 5) * 0.72);
      ctx.moveTo(0, 12);
      ctx.lineTo(Math.cos(a) * 34, -4 + Math.sin(a) * 36);
    }
    ctx.stroke();
  } else if (id === 'cetus') {
    blob(ctx, 0, 0, 32, 26, fur);
    blob(ctx, 0, 13, 23, 10, second, false);
    shape(ctx, [-5, -20, 0, -40, 10 + sway * 6, -44, 7, -20], dark);
    for (let i = 0; i < 4; i++) {
      const u = (t * 1.3 + i / 4) % 1;
      blob(ctx, -12 + Math.sin(i * 4) * 8 * u, -26 - u * 30, 3.4 * (1 - u) + 1, 4 * (1 - u) + 1, `rgba(186,230,253,${1 - u})`, false);
    }
  } else if (id === 'blub') {
    shape(ctx, [-24, -2, -46, -16 + Math.sin(t * 8) * 4, -42, 12, -24, 8], second);
    shape(ctx, [24, -2, 46, -16 + Math.sin(t * 8) * 4, 42, 12, 24, 8], second);
    blob(ctx, 0, 0, 27, 28, fur);
    shape(ctx, [-4, -22, -9 + sway * 8, -50, 8 + sway * 8, -42, 6, -22], second);
  } else if (id === 'node_x') {
    ctx.fillStyle = second;
    ctx.beginPath();
    ctx.roundRect(-29, -26, 58, 46, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = fur;
    ctx.beginPath();
    ctx.roundRect(-20, -18, 40, 30, 5);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = Math.sin(t * 7 - i) > 0 ? accent : '#155e75';
      ctx.fillRect(-14, -12 + i * 8, 28, 4);
    }
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(16, -26);
    ctx.lineTo(20 + sway * 5, -46);
    ctx.stroke();
    blob(ctx, 20 + sway * 5, -48, 5, 5, accent, false);
  } else {
    // Yeti: stubby horns, big round ears and a shaggy ruff
    ctx.strokeStyle = INK;
    shape(ctx, [-17, -24, -17, -44, -7, -28], second);
    shape(ctx, [17, -24, 17, -44, 7, -28], second);
    blob(ctx, -30, -6, 8, 11, second);
    blob(ctx, 30, -6, 8, 11, second);
    ctx.beginPath();
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      const low = Math.max(0, Math.sin(a));
      const r = i % 2 ? 26 + low * 2 : 33 + low * 8 + Math.sin(t * 7 + i) * 1.2;
      const x = Math.cos(a) * r - sway * (2 + low * 3);
      const y = Math.sin(a) * r * 0.98;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = fur;
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (const [x, y] of [[-13, -14], [0, -19], [12, -12], [-9, 6], [8, 8], [18, 1], [-1, 18], [-17, 14], [14, 19]] as const) {
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 2, y + 5, x - 1, y + 9);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
}

/** Snow buggy seen from behind: 110 wide, standing on y = 0. */
export function drawRearBuggy(ctx: Ctx, look: RearLook): void {
  const { t, steer, paint } = look;
  const id = toRosterCharacterId(look.characterId);
  const { colors } = getRosterCharacter(id);
  const custom = look.customColors;
  const fur = custom?.furHex ?? colors.primaryHex;
  const accent = custom?.accentHex ?? colors.accentHex;
  const jacket = custom?.outfitHex ?? shade(colors.secondaryHex, '#0b1f3a', 0.25);
  const jitter = Math.sin(t * 46) * Math.min(1, look.throttle) * 1.1;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;

  // Front tyres peek out and turn with the wheel
  for (const x of [-37, 37]) {
    ctx.save();
    ctx.translate(x + steer * 7, -24);
    ctx.fillStyle = '#0b1220';
    ctx.beginPath();
    ctx.roundRect(-8 - Math.abs(steer) * 3, -16, 16 + Math.abs(steer) * 6, 32, 6);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(0, jitter);
  ctx.rotate(steer * 0.055);

  // Hood ahead of the driver
  shape(ctx, [-30, -46, -22, -60, 22, -60, 30, -46], shade(paint, '#ffffff', 0.25));

  // Driver
  const lean = steer * 7;
  ctx.save();
  ctx.translate(lean, 0);
  ctx.beginPath();
  ctx.moveTo(-31, -34);
  ctx.quadraticCurveTo(-33, -70, -12, -73);
  ctx.lineTo(12, -73);
  ctx.quadraticCurveTo(33, -70, 31, -34);
  ctx.closePath();
  ctx.fillStyle = jacket;
  ctx.fill();
  ctx.stroke();
  const arm = (x: number, y: number, ex: number, ey: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(ex, ey);
    ctx.lineWidth = 17;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 12;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    blob(ctx, ex, ey, 8, 8, fur);
  };
  const { weapon } = look;
  const swinging = look.pose.startsWith('slash') || look.pose === 'spin';
  if (look.pose === 'victory') {
    const wave = Math.sin(t * 9) * 7;
    arm(-24, -60, -42 + wave, -112, jacket);
    arm(24, -60, 42 - wave, -112, jacket);
  } else if (swinging) {
    // The blade sweeps from one side of the buggy to the other
    const p = Math.min(1, look.act * 1.7);
    const ease = 1 - (1 - p) ** 3;
    const dir = look.pose === 'slash2' ? -1 : 1;
    const a = look.pose === 'spin' ? look.act * Math.PI * 2 : -Math.PI / 2 + dir * (-1.7 + ease * 3.1);
    const hx = Math.cos(a) * 40;
    const hy = -62 + Math.sin(a) * 30;
    arm(dir * 20, -60, hx, hy, jacket);
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(a);
    ctx.rotate(Math.PI / 2);
    ctx.scale(1.45, 1.45);
    if (weapon.kind === 'blade') drawBlade(ctx, weapon.color, weapon.look);
    ctx.restore();
  } else if (look.pose === 'shoot') {
    const kick = Math.max(0, 1 - look.act * 4) * 8;
    arm(22, -60, 34, -84 + kick, jacket);
    ctx.save();
    ctx.translate(34, -86 + kick);
    ctx.rotate(-Math.PI / 2);
    if (weapon.kind === 'gun') drawGun(ctx, weapon.look, weapon.color);
    else drawBlade(ctx, weapon.color, weapon.look);
    ctx.restore();
  }
  // Scarf tails stream back towards the camera
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(-20, -80, 40, 12, 6);
  ctx.fill();
  ctx.stroke();
  const flap = Math.sin(t * 13) * 5;
  shape(ctx, [6, -72, 17, -73, 25 - steer * 14 + flap, -44, 12 - steer * 14 + flap, -42], accent);
  ctx.save();
  ctx.translate(lean * 0.35, -98 + (look.pose === 'hurt' ? Math.sin(t * 40) * 3 : 0));
  ctx.rotate(steer * 0.1);
  drawHeadBack(ctx, id, fur, colors.secondaryHex, accent, t, -steer);
  ctx.restore();
  ctx.restore();

  // Roll cage and spoiler
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-41, -36);
  ctx.lineTo(-37, -66);
  ctx.moveTo(41, -36);
  ctx.lineTo(37, -66);
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;

  const g = ctx.createLinearGradient(0, -52, 0, -12);
  g.addColorStop(0, shade(paint, '#ffffff', 0.38));
  g.addColorStop(0.5, paint);
  g.addColorStop(1, shade(paint, '#020617', 0.5));
  ctx.beginPath();
  ctx.moveTo(-46, -44);
  ctx.quadraticCurveTo(0, -56, 46, -44);
  ctx.lineTo(43, -16);
  ctx.quadraticCurveTo(0, -9, -43, -16);
  ctx.closePath();
  ctx.fillStyle = look.flash ? '#ffffff' : g;
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-8, -50, 6, 32);
  ctx.fillRect(3, -50, 6, 32);
  // Tail lights brighten under braking
  for (const x of [-37, 25]) {
    ctx.fillStyle = look.braking ? '#ff5a5a' : '#9f1239';
    ctx.beginPath();
    ctx.roundRect(x, -40, 12, 9, 3);
    ctx.fill();
    ctx.stroke();
    if (look.braking) {
      ctx.fillStyle = 'rgba(255,70,70,0.3)';
      ctx.beginPath();
      ctx.arc(x + 6, -36, 20, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.roundRect(-36, -17, 72, 9, 4);
  ctx.fill();
  ctx.stroke();
  for (const x of [-19, 19]) {
    blob(ctx, x, -24, 7.5, 7.5, '#475569');
    blob(ctx, x, -24, 4, 4, '#0b1220', false);
    if (!look.boost) continue;
    for (const [r, c] of [[15, '#f97316'], [10, '#fde047'], [5, '#ffffff']] as const) {
      const f = r * (0.85 + Math.sin(t * 57 + x + r) * 0.2);
      blob(ctx, x, -23 + f * 0.35, f * 0.8, f, c, false);
    }
  }
  if (look.boss) {
    for (const x of [-42, -24, 24, 42]) shape(ctx, [x - 6, -46, x + Math.sign(x) * 5, -72, x + 6, -44], '#f1f5f9');
  }
  ctx.restore();

  // Rear tyres: the tread scrolls so speed reads from behind
  for (const x of [-47, 47]) {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(x - 13, -40, 26, 41, 8);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#475569';
    const roll = ((look.wheel * 7) % 9 + 9) % 9;
    for (let y = -49 + roll; y < 4; y += 9) {
      ctx.fillRect(x - 11, y, 9, 4);
      ctx.fillRect(x + 2, y + 4, 9, 4);
    }
    ctx.restore();
  }
  ctx.restore();
}
