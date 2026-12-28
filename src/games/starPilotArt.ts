import { drawPowerUpIcon, drawStickmanCharacter } from '../lib/stickmanRenderer';
import { blend, css, drawScenery, hash, rgb, worldSet } from '../lib/sceneryKit';
import { globe, mountains, nebula, textureRect, valley } from '../lib/naturalArt';
import type { LevelThemeSpec } from '../types';
import { VIEW_H, VIEW_W, type StageHero } from './engine';
import { crewLabel, type CrewPick, type OrbitFoeKind, type OrbitPower } from './orbitMaps';

type Ctx = CanvasRenderingContext2D;
const INK = '#0b1220';
const tone = (hex: string, to: string, t: number) => css(blend(rgb(hex), rgb(to), t));

function path(ctx: Ctx, pts: number[], fill: string | CanvasGradient, line = 2.4): void {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (line) {
    ctx.lineWidth = line;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
}

function disc(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, line = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (line) {
    ctx.lineWidth = line;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
}

function halo(ctx: Ctx, x: number, y: number, r: number, hex: string, a: number): void {
  const g = ctx.createRadialGradient(x, y, 1, x, y, r);
  g.addColorStop(0, css(rgb(hex), a));
  g.addColorStop(1, css(rgb(hex), 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

const blendHex = (a: string, b: string, k: number): string => `#${blend(rgb(a), rgb(b), k).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

const skies = new Map<string, HTMLCanvasElement>();

/** Nebula, distant stars and a planet, painted once per world. */
function skyOf(theme: LevelThemeSpec): HTMLCanvasElement {
  const hit = skies.get(theme.id);
  if (hit) return hit;
  const el = document.createElement('canvas');
  el.width = VIEW_W;
  el.height = VIEW_H;
  const c = el.getContext('2d')!;
  const g = c.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, tone(theme.skyTopHex, '#030614', 0.72));
  g.addColorStop(0.65, tone(theme.skyBotHex, '#0a0f2c', 0.6));
  g.addColorStop(1, tone(theme.skyBotHex, '#0a0f2c', 0.28));
  c.fillStyle = g;
  c.fillRect(0, 0, VIEW_W, VIEW_H);
  c.drawImage(nebula(theme), 0, 0, VIEW_W, VIEW_H);
  for (let i = 0; i < 260; i++) {
    c.fillStyle = `rgba(255,255,255,${0.2 + hash(i, 6) * 0.6})`;
    const r = 0.5 + hash(i, 7) * 1.1;
    c.fillRect(hash(i, 4) * VIEW_W, hash(i, 5) * VIEW_H, r * 1.6, r * 1.6);
  }
  // A ringed world, lit from the upper left
  const px = 890;
  const py = 235;
  halo(c, px, py, 250, theme.accentHex, 0.28);
  const ring = (from: number, to: number) => {
    for (const [r, a] of [[196, 0.5], [214, 0.28], [178, 0.32]] as const) {
      c.strokeStyle = css(blend(rgb(theme.sunHex), rgb(theme.accentHex), 0.4), a);
      c.lineWidth = 9;
      c.beginPath();
      c.ellipse(px, py, r, r * 0.24, -0.28, from, to);
      c.stroke();
    }
  };
  ring(Math.PI, Math.PI * 2);
  c.drawImage(globe(`orbit:${theme.id}`, blendHex(theme.accentHex, theme.groundHex, 0.5), blendHex(theme.skyTopHex, theme.accentHex, 0.28), true), px - 124, py - 124, 248, 248);
  // The rings throw a shadow across it
  c.save();
  c.beginPath();
  c.arc(px, py, 122, 0, Math.PI * 2);
  c.clip();
  c.strokeStyle = 'rgba(2,4,12,0.34)';
  c.lineWidth = 15;
  c.beginPath();
  c.ellipse(px + 8, py + 22, 196, 47, -0.28, 0, Math.PI);
  c.stroke();
  c.restore();
  ring(0, Math.PI);
  skies.set(theme.id, el);
  return el;
}

export function drawSpace(ctx: Ctx, theme: LevelThemeSpec, dist: number, t: number, rush: number): void {
  ctx.drawImage(skyOf(theme), 0, 0);
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    const depth = 0.25 + hash(i, 1) * 0.9;
    const x = (((hash(i) * 1400 - dist * depth) % 1400) + 1400) % 1400 - 100;
    ctx.globalAlpha = 0.25 + depth * 0.45;
    ctx.lineWidth = depth * 1.9;
    ctx.beginPath();
    ctx.moveTo(x, hash(i, 2) * 620);
    ctx.lineTo(x + depth * (6 + rush * 60), hash(i, 2) * 620);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Frozen moon below, with this world's own landmarks
  const set = worldSet(theme);
  const peaks = mountains(theme, false);
  const slide = ((dist * 0.12) % 1500 + 1500) % 1500;
  for (let x = -slide; x < VIEW_W; x += 1500) ctx.drawImage(peaks, Math.floor(x), 452, 1501, 190);
  ctx.fillStyle = valley(theme, false);
  ctx.fillRect(0, 641, VIEW_W, VIEW_H - 641);
  for (const [layer, speed, base, scale, depth] of [[0, 0.3, 636, 0.42, 0.72], [1, 0.62, 662, 0.62, 0.35]] as const) {
    const step = 210 - layer * 20;
    const off = dist * speed;
    const from = Math.floor(off / step) - 1;
    for (let i = from; i < from + 10; i++) {
      const x = i * step - off;
      drawScenery(ctx, theme, set.big[Math.floor(hash(i, 11 + layer) * set.big.length)], x + hash(i, 13) * 90, base + 6, scale * (0.8 + hash(i, 12) * 0.5), depth, hash(i, 15) > 0.5);
    }
    const g = ctx.createLinearGradient(0, base - 14, 0, VIEW_H);
    g.addColorStop(0, tone(theme.groundHex, theme.skyBotHex, layer ? 0.3 : 0.6));
    g.addColorStop(1, tone(theme.groundHex, theme.skyTopHex, layer ? 0.65 : 0.8));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-10, VIEW_H + 10);
    for (let x = -10; x <= VIEW_W + 20; x += 24) ctx.lineTo(x, base + Math.sin((x + off) * 0.011) * 6 + Math.sin((x + off) * 0.029) * 3);
    ctx.lineTo(VIEW_W + 20, VIEW_H + 10);
    ctx.fill();
    if (layer) textureRect(ctx, 0, base + 9, VIEW_W, VIEW_H - base, 0.6, 'stone', off);
  }
  ctx.fillStyle = css(rgb(theme.particleHex), 0.55);
  for (let i = 0; i < 26; i++) {
    const x = (((hash(i, 21) * 1300 - dist * 1.35) % 1300) + 1300) % 1300 - 40;
    ctx.beginPath();
    ctx.arc(x, (hash(i, 22) * 640 + Math.sin(t + i) * 12), 1.2 + hash(i, 23) * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

export interface ShipLook { x: number; y: number; tilt: number; roll: number; t: number; color: string; boost: boolean; flash: boolean; hurt: boolean; ghost?: boolean }

const keys = new Map<string, object>();
const keyFor = (id: string) => {
  if (!keys.has(id)) keys.set(id, {});
  return keys.get(id)!;
};

/** The hero's own ship: they sit in the bubble, so you always see who is flying. */
export function drawShip(ctx: Ctx, hero: StageHero, s: ShipLook): void {
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.tilt * 0.22);
  ctx.scale(1, Math.cos(s.roll));
  if (s.ghost) ctx.globalAlpha *= 0.55;
  ctx.lineJoin = 'round';
  const flame = 26 + Math.sin(s.t * 50) * 6 + (s.boost ? 34 : 0);
  for (const [w, c] of [[1, s.color], [0.62, '#ffffff']] as const) {
    ctx.fillStyle = c;
    for (const y of [-2, 15]) {
      ctx.beginPath();
      ctx.moveTo(-50, y - 7 * w);
      ctx.quadraticCurveTo(-60 - flame * w * 0.5, y - 5 * w, -54 - flame * w, y);
      ctx.quadraticCurveTo(-60 - flame * w * 0.5, y + 5 * w, -50, y + 7 * w);
      ctx.fill();
    }
  }
  // Far wing, pilot, then the hull in front of them
  path(ctx, [-34, 0, -58, -30, -36, -30, 2, -2], tone(s.color, '#0b1220', 0.5));
  ctx.save();
  ctx.beginPath();
  ctx.rect(-60, -90, 130, 92);
  ctx.clip();
  drawStickmanCharacter(ctx, {
    x: 2, y: 44, facing: 1, pose: s.hurt ? 'hurt' : 'idle', animTime: s.t, scale: 0.78, isLofiYeti: true,
    characterId: hero.characterId, colorwayId: hero.colorwayId, customColors: hero.customColors, hatId: 'hat_none', scarfId: hero.scarfId, outfitId: hero.outfitId,
    hp: 1, maxHp: 1, hideNameplate: true, animKey: s.ghost ? undefined : keyFor(hero.characterId),
  });
  ctx.restore();
  const hull = ctx.createLinearGradient(0, -12, 0, 30);
  hull.addColorStop(0, '#f8fafc');
  hull.addColorStop(0.45, '#cbd5e1');
  hull.addColorStop(1, '#64748b');
  ctx.beginPath();
  ctx.moveTo(-52, -8);
  ctx.quadraticCurveTo(-20, -4, 28, -3);
  ctx.quadraticCurveTo(64, 2, 78, 12);
  ctx.quadraticCurveTo(50, 30, 4, 30);
  ctx.quadraticCurveTo(-38, 32, -54, 20);
  ctx.closePath();
  ctx.fillStyle = s.flash ? '#ffffff' : hull;
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = INK;
  ctx.stroke();
  path(ctx, [-52, 6, 46, 6, 60, 14, 40, 18, -52, 16], s.color, 0);
  path(ctx, [-20, 18, -52, 44, -26, 44, 20, 24], s.color);
  path(ctx, [30, 18, 84, 16, 84, 23, 30, 26], '#334155', 2);
  disc(ctx, -30, 11, 5, 5, '#ffffff', 2);
  // Glass dome over the pilot
  ctx.beginPath();
  ctx.ellipse(6, -6, 38, 50, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = 'rgba(186,230,253,0.13)';
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = 'rgba(224,242,254,0.85)';
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  ctx.ellipse(6, -8, 31, 41, 0, Math.PI * 1.1, Math.PI * 1.38);
  ctx.stroke();
  ctx.restore();
}

/** Small droplet ships that fly and shoot with you. */
export function drawWingman(ctx: Ctx, x: number, y: number, t: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  path(ctx, [-12, -4, -22 - Math.sin(t * 40) * 4, 0, -12, 4], '#fde047', 0);
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.bezierCurveTo(6, -13, -13, -12, -13, 0);
  ctx.bezierCurveTo(-13, 12, 6, 13, 18, 0);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = INK;
  ctx.stroke();
  disc(ctx, 0, -2, 4.5, 5, '#ffffff', 1.4);
  disc(ctx, 1.6, -2, 2, 2.6, INK);
  ctx.restore();
}

export function drawOrbitFoe(ctx: Ctx, kind: OrbitFoeKind, x: number, y: number, t: number, accent: string, flash: boolean, tell: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = 'round';
  const body = flash ? '#ffffff' : tone(accent, '#111a35', 0.55);
  const light = flash ? '#ffffff' : accent;
  const eye = (ex: number, ey: number, r: number) => {
    halo(ctx, ex, ey, r * 3, '#fb7185', 0.5);
    disc(ctx, ex, ey, r, r, '#fda4af');
    disc(ctx, ex - r * 0.25, ey - r * 0.25, r * 0.45, r * 0.45, '#ffffff');
  };
  if (kind === 'drone') {
    path(ctx, [-26, 2, 2, -17, 26, -8, 16, 2, 26, 12, 2, 19], body);
    path(ctx, [-26, 2, 2, -17, 6, -4, -8, 2], light);
    eye(-6, 2, 5);
  } else if (kind === 'weaver') {
    ctx.rotate(Math.sin(t * 6) * 0.25);
    disc(ctx, 0, 0, 21, 15, body, 2.4);
    for (const s of [-1, 1]) path(ctx, [-4, s * 11, 20, s * (24 + Math.sin(t * 16) * 5), 14, s * 6], light);
    eye(-9, 0, 5);
  } else if (kind === 'turret') {
    path(ctx, [-42, 8, -30, -14, -4, -24, 28, -16, 44, 6, 26, 26, -10, 32, -34, 24], flash ? '#ffffff' : '#5b86b8');
    path(ctx, [-30, -14, -4, -24, 6, -4, -20, 4], '#a9d4f5', 0);
    disc(ctx, 0, -20, 17, 14, body, 2.4);
    path(ctx, [-8, -26, -38, -29, -38, -19, -8, -16], light);
    eye(2, -21, 4.5);
  } else if (kind === 'sniper') {
    path(ctx, [-20, -4, 22, -20, 32, 0, 22, 20, -20, 4], body);
    path(ctx, [-54, -3, -18, -5, -18, 5, -54, 3], light);
    path(ctx, [8, -14, 28, -34, 26, -12], light);
    path(ctx, [8, 14, 28, 34, 26, 12], light);
    eye(4, 0, 6 + tell * 4);
  } else if (kind === 'bomber') {
    disc(ctx, 0, 0, 34, 29, body, 2.6);
    path(ctx, [-20, -23, 0, -36, 22, -22, 14, -14, -12, -15], light);
    for (let i = 0; i < 3; i++) disc(ctx, -14 + i * 15, 18, 6, 6, Math.sin(t * 9 + i) > 0 ? '#fde047' : '#b45309', 1.6);
    eye(-14, -3, 7);
  } else if (kind === 'ram') {
    if (tell > 0) ctx.translate(Math.sin(t * 60) * 2.5, 0);
    path(ctx, [-38, 0, -10, -19, 28, -22, 20, 0, 28, 22, -10, 19], body);
    path(ctx, [-38, 0, -10, -19, -6, 0, -10, 19], tell > 0 ? '#fb7185' : light);
    eye(6, 0, 6);
  } else {
    path(ctx, [-84, 4, -46, -40, 40, -54, 92, -26, 92, 30, 40, 56, -46, 44], body, 3);
    path(ctx, [-84, 4, -46, -40, 40, -54, 20, -24, -40, -12], light);
    for (let i = 0; i < 3; i++) path(ctx, [-24 + i * 34, 8, 0 + i * 34, 8, 0 + i * 34, 28, -24 + i * 34, 28], Math.sin(t * 5 + i) > 0 ? '#fde047' : '#1e293b', 2);
    eye(-46, 2, 9);
  }
  ctx.restore();
}

export function drawIceRock(ctx: Ctx, x: number, y: number, r: number, spin: number, seed: number, hot: boolean): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  const pts: number[] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const q = r * (0.8 + hash(seed, i) * 0.35);
    pts.push(Math.cos(a) * q, Math.sin(a) * q);
  }
  path(ctx, pts, hot ? '#5b2a1c' : '#5b86b8');
  path(ctx, [pts[8], pts[9], pts[10], pts[11], pts[12], pts[13], 0, 0], hot ? '#f97316' : '#dff2ff', 0);
  path(ctx, [pts[12], pts[13], pts[14], pts[15], 0, 0], hot ? '#b9441a' : '#a9d4f5', 0);
  ctx.restore();
}

export function drawSpaceMine(ctx: Ctx, x: number, y: number, t: number): void {
  const on = Math.sin(t * 7 + x * 0.01) > 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(t);
  ctx.fillStyle = '#475569';
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-2.5, -23, 5, 12);
  }
  if (on) halo(ctx, 0, 0, 34, '#fb7185', 0.5);
  disc(ctx, 0, 0, 15, 15, '#1e293b', 2.4);
  disc(ctx, 0, 0, 6, 6, on ? '#fda4af' : '#881337');
  ctx.restore();
}

export function drawLaserWall(ctx: Ctx, x: number, gapY: number, gap: number, t: number): void {
  const bar = (y0: number, y1: number) => {
    if (y1 - y0 < 8) return;
    for (const [w, c] of [[26, 'rgba(251,113,133,0.22)'], [11, 'rgba(251,113,133,0.75)'], [4, '#fff1f2']] as const) {
      ctx.fillStyle = c;
      const f = w * (0.88 + Math.sin(t * 40) * 0.12);
      ctx.fillRect(x - f / 2, y0, f, y1 - y0);
    }
  };
  bar(76, gapY - gap / 2);
  bar(gapY + gap / 2, 634);
  for (const [y, d] of [[gapY - gap / 2, -1], [gapY + gap / 2, 1]] as const) {
    path(ctx, [x - 20, y + d * 22, x - 13, y, x + 13, y, x + 20, y + d * 22], '#334155');
    disc(ctx, x, y + d * 10, 5, 5, '#fda4af', 1.6);
  }
}

export function drawWell(ctx: Ctx, x: number, y: number, t: number, accent: string): void {
  halo(ctx, x, y, 165, accent, 0.32);
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate(t * (1.6 + i * 0.3) + i * 1.3);
    ctx.strokeStyle = css(rgb(i % 2 ? '#ffffff' : accent), 0.65 - i * 0.09);
    ctx.lineWidth = 5 - i * 0.7;
    ctx.beginPath();
    ctx.ellipse(0, 0, 42 + i * 19, 24 + i * 12, 0, 0, Math.PI * 1.35);
    ctx.stroke();
    ctx.restore();
  }
  disc(ctx, 0, 0, 34, 34, '#02030a');
  ctx.restore();
}

export function drawCrewGate(ctx: Ctx, x: number, picks: [CrewPick, CrewPick], t: number, top: number, bottom: number): void {
  const mid = (top + bottom) / 2;
  picks.forEach((p, i) => {
    const y0 = i ? mid + 6 : top;
    const y1 = i ? bottom : mid - 6;
    const good = p.value > 0;
    const glow = 0.36 + Math.sin(t * 5 + i) * 0.07;
    ctx.fillStyle = good ? `rgba(56,189,248,${glow})` : `rgba(244,63,94,${glow})`;
    ctx.fillRect(x - 34, y0, 68, y1 - y0);
    ctx.fillStyle = good ? '#e0f2fe' : '#ffe4e6';
    ctx.fillRect(x - 40, y0 - 5, 80, 9);
    ctx.fillRect(x - 40, y1 - 4, 80, 9);
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.font = '900 50px Oxanium, sans-serif';
    ctx.lineWidth = 9;
    ctx.strokeStyle = good ? '#0c4a6e' : '#881337';
    ctx.strokeText(crewLabel(p), x, (y0 + y1) / 2 + 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(crewLabel(p), x, (y0 + y1) / 2 + 8);
    ctx.font = '800 17px Oxanium, sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeText('CREW', x, (y0 + y1) / 2 + 34);
    ctx.fillText('CREW', x, (y0 + y1) / 2 + 34);
  });
}

export function drawSpaceCoin(ctx: Ctx, x: number, y: number, t: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(0.35 + Math.abs(Math.cos(t * 4 + x * 0.012)) * 0.65, 1);
  for (const [r, c] of [[13, '#92400e'], [11.5, '#fbbf24'], [6.5, '#fef3c7']] as const) disc(ctx, 0, 0, r, r, c);
  ctx.restore();
}

export const drawFloatingYeti = (ctx: Ctx, kind: OrbitPower, x: number, y: number, t: number): void => {
  halo(ctx, x, y, 62, '#7dd3fc', 0.35 + Math.sin(t * 4) * 0.1);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.45, 1.45);
  drawPowerUpIcon(ctx, kind, 0, 0, t);
  ctx.restore();
};

/** Jump gate at the end of a flight. */
export function drawWarpGate(ctx: Ctx, x: number, t: number, accent: string): void {
  halo(ctx, x, 360, 260, accent, 0.4);
  for (let i = 0; i < 6; i++) {
    ctx.strokeStyle = css(rgb(i % 2 ? '#ffffff' : accent), 0.9 - i * 0.13);
    ctx.lineWidth = 12 - i * 1.6;
    ctx.beginPath();
    ctx.ellipse(x, 360, 78 - i * 11, 226 - i * 30 + Math.sin(t * 6 + i) * 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/** Boss ships wear a beast's face. `phase` 1 to 3 opens the armour. */
export function drawBossShip(ctx: Ctx, x: number, y: number, t: number, accent: string, look: number, phase: number, flash: boolean, tell: number): void {
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 1.6) * 6);
  ctx.lineJoin = 'round';
  const dark = flash ? '#ffffff' : tone(accent, '#0a1024', 0.72);
  const mid = flash ? '#ffffff' : tone(accent, '#111a35', 0.4);
  halo(ctx, 0, 0, 250, accent, 0.25);
  if (look % 3 === 1) {
    for (let i = 0; i < 10; i++) {
      const a = t * 0.7 + (i / 10) * Math.PI * 2;
      disc(ctx, Math.cos(a) * 150, Math.sin(a) * 150, 13, 13, i % 2 ? accent : '#e2e8f0', 2.4);
    }
  } else if (look % 3 === 2) {
    // Necks that sway around the core
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) disc(ctx, -20 - i * 15, s * (72 + i * 14 + Math.sin(t * 2.2 + i * 0.6) * 14), 25 - i * 1.7, 25 - i * 1.7, i % 2 ? mid : dark, 2.6);
  }
  for (const s of [-1, 1]) {
    path(ctx, [30, s * 50, 128, s * 128, 150, s * 88, 96, s * 34], mid, 3);
    path(ctx, [-20, s * 66, -88, s * 84, -88, s * 97, -14, s * 88], '#334155', 3);
    disc(ctx, -88, s * 90, 9, 10, tell > 0 ? '#fde047' : '#94a3b8', 2);
    path(ctx, [-34, s * 70, -74, s * 142, -6, s * 92], flash ? '#ffffff' : '#e8eef8', 3);
  }
  // Shaggy armoured head
  const fur: number[] = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const r = (i % 2 ? 92 : 108) + Math.sin(t * 4 + i) * 2;
    fur.push(Math.cos(a) * r * 1.05, Math.sin(a) * r);
  }
  path(ctx, fur, dark, 3.4);
  disc(ctx, -20, 4, 72, 64, mid, 3);
  const glow = 10 + phase * 2 + Math.sin(t * 6) * 2;
  for (const [ex, ey] of [[-58, -16], [-6, -18]] as const) {
    halo(ctx, ex, ey, 46, phase === 3 ? '#fb7185' : accent, 0.75);
    path(ctx, [ex - 20, ey - 12, ex + 20, ey - 3, ex + 13, ey + 12, ex - 15, ey + 9], INK);
    disc(ctx, ex - 1, ey + 2, glow * 0.75, glow * 0.6, phase === 3 ? '#fda4af' : '#ffffff');
  }
  const open = 8 + tell * 30;
  ctx.beginPath();
  ctx.ellipse(-34, 36, 34, open, 0, 0, Math.PI * 2);
  ctx.fillStyle = tell > 0 ? '#fde047' : '#050816';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();
  for (const fx of [-56, -40, -26, -12]) path(ctx, [fx - 6, 36 - open * 0.8, fx + 6, 36 - open * 0.8, fx, 36 - open * 0.8 + 14], '#ffffff', 1.5);
  if (phase > 1) {
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < phase * 2; i++) {
      const a = i * 1.7 + 0.4;
      ctx.moveTo(Math.cos(a) * 60, Math.sin(a) * 58);
      ctx.lineTo(Math.cos(a + 0.12) * 80, Math.sin(a + 0.12) * 76);
      ctx.lineTo(Math.cos(a - 0.05) * 98, Math.sin(a - 0.05) * 94);
    }
    ctx.stroke();
  }
  ctx.restore();
}
