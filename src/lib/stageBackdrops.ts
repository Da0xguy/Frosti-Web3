import { placeSun } from './surface';
import type { LevelThemeSpec } from '../types';
import { cloudBank, globe, mountains, textureFill, textureRect, valley } from './naturalArt';
import { drawScenery, worldSet } from './sceneryKit';

/** Parallax scenery for each level theme, plus the ledges the runner lands on. */

function toRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function mixHex(a: string, b: string, t: number): string {
  const x = toRgb(a);
  const y = toRgb(b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`;
}

const mixHexTo = (a: string, b: string, t: number): string => {
  const y = toRgb(b);
  return `#${toRgb(a).map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
};

export function withAlpha(hex: string, alpha: number): string {
  return `rgba(${toRgb(hex).join(',')},${alpha})`;
}

/** Stable pseudo-random value for item `i`. */
function hash(i: number, salt = 0): number {
  const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

type Ctx = CanvasRenderingContext2D;

function eachTile(scroll: number, speed: number, span: number, w: number, draw: (x: number, i: number) => void): void {
  const pos = scroll * speed;
  const first = Math.floor(pos / span) - 1;
  for (let i = first; i * span - pos < w + span; i++) draw(i * span - pos, i);
}

/** Stamps a repeating mountain range with its foot on `base`. */
function range(ctx: Ctx, theme: LevelThemeSpec, near: boolean, scroll: number, speed: number, w: number, h: number, base: number, height: number): void {
  const img = mountains(theme, near);
  const span = near ? 1500 : 1900;
  const top = Math.round(base - height);
  eachTile(scroll, speed, span, w, (x) => ctx.drawImage(img, Math.floor(x), top, span + 1, height + 1));
  ctx.fillStyle = valley(theme, near);
  ctx.fillRect(0, base, w, Math.max(0, h - base));
}

function stars(ctx: Ctx, w: number, h: number, t: number, count: number): void {
  ctx.fillStyle = '#e8f1ff';
  for (let i = 0; i < count; i++) {
    ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(t * (0.4 + hash(i, 3)) + i));
    const s = 0.8 + hash(i, 2) * 1.6;
    ctx.fillRect(hash(i) * w, hash(i, 1) * h, s, s);
  }
  ctx.globalAlpha = 1;
}

function disc(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  const glow = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 3.6);
  glow.addColorStop(0, withAlpha(color, 0.5));
  glow.addColorStop(1, withAlpha(color, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

let ray: Map<string, HTMLCanvasElement> | null = null;
/** One soft column of light, stretched into a curtain. */
function rayOf(color: string): HTMLCanvasElement {
  ray ??= new Map();
  let el = ray.get(color);
  if (el) return el;
  el = document.createElement('canvas');
  el.width = 16;
  el.height = 128;
  const c = el.getContext('2d')!;
  const g = c.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, withAlpha(color, 0));
  g.addColorStop(0.55, withAlpha(color, 0.3));
  g.addColorStop(0.9, withAlpha(mixTo(color), 0.62));
  g.addColorStop(1, withAlpha(color, 0));
  c.fillStyle = g;
  c.fillRect(0, 0, 16, 128);
  c.globalCompositeOperation = 'destination-in';
  const side = c.createLinearGradient(0, 0, 16, 0);
  side.addColorStop(0, 'rgba(0,0,0,0)');
  side.addColorStop(0.5, '#000');
  side.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = side;
  c.fillRect(0, 0, 16, 128);
  ray.set(color, el);
  return el;
}
const mixTo = (hex: string): string => `#${toRgb(hex).map((v) => Math.round(v + (255 - v) * 0.35).toString(16).padStart(2, '0')).join('')}`;

/** Curtains of fine rays that fold and ripple. */
function aurora(ctx: Ctx, w: number, t: number, colors: string[]): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  colors.forEach((c, k) => {
    const img = rayOf(c);
    for (let x = -20; x < w + 20; x += 13) {
      const fold = Math.sin(x * 0.0052 + t * 0.16 + k * 2.1) + 0.45 * Math.sin(x * 0.0137 - t * 0.21 + k);
      const glint = 0.45 + 0.35 * Math.sin(x * 0.071 + t * 0.9 + k * 3) + 0.2 * Math.sin(x * 0.19 - t * 1.3);
      const foot = 190 + k * 34 + fold * 38;
      const tall = 130 + 70 * Math.sin(x * 0.009 + t * 0.12 + k * 1.3) + glint * 50;
      ctx.globalAlpha = Math.max(0, glint) * (0.35 + 0.4 * (0.5 + 0.5 * Math.sin(x * 0.0041 - t * 0.09 + k * 1.7)));
      ctx.drawImage(img, x + fold * 16, foot - tall, 34, tall);
    }
  });
  ctx.restore();
}

function pine(ctx: Ctx, theme: LevelThemeSpec, x: number, y: number, s: number): void {
  drawScenery(ctx, theme, 'pine', x, y, s / 290, 0.62, Math.round(x) % 2 === 0);
}

function litWindows(ctx: Ctx, x: number, y: number, cols: number, rows: number, i: number, color: string): void {
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const on = hash(i * 31 + r * 7 + c) > 0.45;
      ctx.fillStyle = on ? withAlpha(color, 0.72) : 'rgba(4,10,20,0.45)';
      ctx.fillRect(x + c * 17, y + r * 22, 9, 12);
    }
  }
}

function clouds(ctx: Ctx, theme: LevelThemeSpec, scroll: number, w: number, top: number, t: number, alpha: number): void {
  const img = cloudBank(theme);
  ctx.globalAlpha = alpha * 0.7;
  eachTile(scroll + t * 60, 0.03, 1500, w, (x) => ctx.drawImage(img, x, top - 70, 1501, 190));
  ctx.globalAlpha = alpha;
  eachTile(scroll + t * 110 + 700, 0.06, 2100, w, (x) => ctx.drawImage(img, x, top - 90, 2101, 330));
  ctx.globalAlpha = 1;
}

function flock(ctx: Ctx, w: number, t: number, color: string, count: number, y0: number): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const x = ((t * 34 + i * 38 + hash(i) * 30) % (w + 300)) - 120;
    const y = y0 + Math.sin(t * 0.8 + i) * 12 + (i % 3) * 20;
    const f = Math.sin(t * 9 + i * 1.3) * 6;
    ctx.moveTo(x - 11, y - f);
    ctx.quadraticCurveTo(x - 4, y - 5, x, y);
    ctx.quadraticCurveTo(x + 4, y - 5, x + 11, y - f);
  }
  ctx.stroke();
}

/** One huge sight per world, far enough away to stay in view for a while. */
function wonder(ctx: Ctx, theme: LevelThemeSpec, scroll: number, w: number, ground: number, t: number): void {
  const far = mixHex(theme.skyBotHex, theme.fogHex, 0.62);
  const lit = withAlpha(theme.accentHex, 0.85);
  eachTile(scroll, 0.12, 1500, w, (x0, i) => {
    const x = x0 + 620;
    ctx.save();
    ctx.translate(x, ground);
    ctx.fillStyle = far;
    if (theme.id === 'dawn_village') {
      // Lodge castle on a hill, with hot-air balloons drifting past
      ctx.beginPath();
      ctx.moveTo(-260, 0);
      ctx.quadraticCurveTo(-90, -130, 0, -136);
      ctx.quadraticCurveTo(110, -130, 280, 0);
      ctx.fill();
      textureFill(ctx, 0.6);
      for (const [bx, bw, bh] of [[-74, 34, 92], [-34, 62, 70], [34, 38, 118]] as const) {
        ctx.fillStyle = far;
        ctx.fillRect(bx, -130 - bh, bw, bh + 10);
        ctx.beginPath();
        ctx.moveTo(bx - 8, -130 - bh);
        ctx.lineTo(bx + bw / 2, -176 - bh);
        ctx.lineTo(bx + bw + 8, -130 - bh);
        ctx.fill();
        ctx.fillStyle = '#ffd98a';
        for (let k = 0; k < 3; k++) ctx.fillRect(bx + bw / 2 - 4, -118 - bh + k * 24, 8, 11);
      }
      for (const [k, tint] of [[0, '#f43f5e'], [1, '#38bdf8'], [2, '#facc15']] as const) {
        const bx = -330 + k * 300 + Math.sin(t * 0.18 + k * 2 + i) * 50;
        const by = -330 + (k % 2) * 74 + Math.sin(t * 0.5 + k) * 10;
        ctx.fillStyle = tint;
        ctx.beginPath();
        ctx.arc(bx, by, 32, Math.PI * 0.9, Math.PI * 2.1);
        ctx.lineTo(bx + 8, by + 44);
        ctx.lineTo(bx - 8, by + 44);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath();
        ctx.ellipse(bx, by, 10, 32, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#5b3a20';
        ctx.fillRect(bx - 8, by + 52, 16, 11);
      }
    } else if (theme.id === 'aurora_ridge' || theme.id === 'blizzard_night') {
      // Yeti carved into the mountainside, or a watch light sweeping the storm
      if (theme.id === 'aurora_ridge') {
        ctx.beginPath();
        ctx.moveTo(-230, 0);
        ctx.lineTo(-190, -160);
        ctx.quadraticCurveTo(-150, -250, -92, -262);
        ctx.quadraticCurveTo(-96, -350, 0, -356);
        ctx.quadraticCurveTo(96, -350, 92, -262);
        ctx.quadraticCurveTo(150, -250, 190, -160);
        ctx.lineTo(230, 0);
        ctx.fill();
        textureFill(ctx, 0.75);
        ctx.fillStyle = 'rgba(3,10,22,0.35)';
        ctx.beginPath();
        ctx.ellipse(0, -284, 58, 48, 0, 0, Math.PI * 2);
        ctx.fill();
        for (const ex of [-22, 22]) disc(ctx, ex, -292, 7, theme.accentHex);
      } else {
        ctx.fillRect(-20, -230, 40, 230);
        ctx.fillRect(-32, -262, 64, 34);
        const a = Math.sin(t * 0.5 + i);
        const g = ctx.createLinearGradient(0, 0, a * 700, 0);
        g.addColorStop(0, 'rgba(255,240,190,0.5)');
        g.addColorStop(1, 'rgba(255,240,190,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, -246);
        ctx.lineTo(a * 700, -330);
        ctx.lineTo(a * 700, -170);
        ctx.fill();
        disc(ctx, 0, -246, 10, '#fff1c2');
      }
    } else if (theme.id === 'storm_canyon' || theme.id === 'ice_cave_tunnel') {
      // Waterfall between two cliffs
      ctx.beginPath();
      ctx.moveTo(-250, 0);
      ctx.lineTo(-214, -300);
      ctx.lineTo(-60, -326);
      ctx.lineTo(-40, 0);
      ctx.moveTo(44, 0);
      ctx.lineTo(58, -310);
      ctx.lineTo(210, -288);
      ctx.lineTo(262, 0);
      ctx.fill();
      textureFill(ctx, 0.85);
      const g = ctx.createLinearGradient(0, -310, 0, 0);
      g.addColorStop(0, 'rgba(224,247,255,0.85)');
      g.addColorStop(1, 'rgba(150,215,245,0.4)');
      ctx.fillStyle = g;
      ctx.fillRect(-58, -304, 114, 304);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      for (let k = 0; k < 16; k++) ctx.fillRect(-52 + hash(k, 31) * 100, -304 + ((t * (190 + hash(k) * 120) + k * 60) % 290), 3, 34);
      for (let k = 0; k < 6; k++) {
        ctx.fillStyle = 'rgba(235,250,255,0.28)';
        ctx.beginPath();
        ctx.arc(-60 + k * 24, -4 + Math.sin(t * 2 + k) * 4, 30, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (theme.id === 'frozen_lake') {
      // Tall ship locked in the ice
      drawScenery(ctx, theme, 'ship', 0, -14, 1.35, 0.5);
      drawScenery(ctx, theme, 'berg', -330, -6, 1.5, 0.55);
      drawScenery(ctx, theme, 'berg', 320, -6, 1.1, 0.55, true);
    } else if (theme.id === 'neon_arcade') {
      // Ferris wheel
      ctx.strokeStyle = lit;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, -190, 142, 0, Math.PI * 2);
      ctx.moveTo(-84, 0);
      ctx.lineTo(0, -190);
      ctx.lineTo(84, 0);
      ctx.stroke();
      ctx.lineWidth = 2;
      for (let k = 0; k < 12; k++) {
        const a = t * 0.22 + (k / 12) * Math.PI * 2;
        const px = Math.cos(a) * 142;
        const py = -190 + Math.sin(a) * 142;
        ctx.beginPath();
        ctx.moveTo(0, -190);
        ctx.lineTo(px, py);
        ctx.stroke();
        ctx.fillStyle = ['#22d3ee', '#fde047', '#f472b6'][k % 3];
        ctx.fillRect(px - 10, py, 20, 15);
      }
    } else if (theme.id === 'volcanic_vents') {
      // Fire fountain
      for (let k = 0; k < 34; k++) {
        const u = (t * 0.55 + hash(k, 41)) % 1;
        const vx = (hash(k, 42) - 0.5) * 300;
        ctx.fillStyle = k % 3 ? `rgba(255,120,30,${1 - u})` : `rgba(255,224,130,${1 - u})`;
        ctx.beginPath();
        ctx.arc(vx * u, -250 - 420 * u + 520 * u * u, 7 * (1 - u) + 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgb(30,14,12)';
      ctx.beginPath();
      ctx.moveTo(-310, 0);
      ctx.lineTo(-54, -250);
      ctx.lineTo(54, -250);
      ctx.lineTo(310, 0);
      ctx.fill();
      textureFill(ctx, 0.9);
      ctx.fillStyle = 'rgba(255,120,30,0.9)';
      for (const [dx, bw] of [[-24, 14], [10, 22]] as const) {
        ctx.beginPath();
        ctx.moveTo(dx, -250);
        ctx.quadraticCurveTo(dx - 30, -130, dx - 10 + Math.sin(t) * 3, 0);
        ctx.lineTo(dx + bw, 0);
        ctx.quadraticCurveTo(dx + bw - 26, -130, dx + bw, -250);
        ctx.fill();
      }
    } else if (theme.id === 'orbital_space') {
      // Launch tower with a rocket leaving now and then
      const u = (t * 0.07 + hash(i, 51)) % 1;
      const y = u < 0.35 ? 0 : -((u - 0.35) ** 2) * 2400;
      if (y < 0) {
        const g = ctx.createLinearGradient(0, y, 0, y + 170);
        g.addColorStop(0, 'rgba(255,214,130,0.95)');
        g.addColorStop(1, 'rgba(255,120,60,0)');
        ctx.fillStyle = g;
        ctx.fillRect(-13, y, 26, 170);
      }
      drawScenery(ctx, theme, 'rocket', 0, y, 0.85, 0.3);
      drawScenery(ctx, theme, 'dome', -250, 0, 0.95, 0.5);
      drawScenery(ctx, theme, 'dish', 230, 0, 0.9, 0.5);
    } else {
      // Fortress keep under a burning eye
      ctx.fillStyle = far;
      for (const [bx, bw, bh] of [[-240, 74, 170], [-150, 96, 240], [-46, 92, 330], [58, 96, 236], [166, 74, 164]] as const) {
        ctx.fillRect(bx, -bh, bw, bh);
        ctx.beginPath();
        ctx.moveTo(bx - 8, -bh);
        ctx.lineTo(bx + bw / 2, -bh - 76);
        ctx.lineTo(bx + bw + 8, -bh);
        ctx.fill();
      }
      ctx.fillStyle = '#ffae6b';
      for (let k = 0; k < 22; k++) ctx.fillRect(-226 + (k % 11) * 42, -60 - Math.floor(k / 11) * 62, 7, 14);
      const pulse = 0.75 + Math.sin(t * 1.7) * 0.25;
      disc(ctx, 0, -440, 22 * pulse + 6, theme.accentHex);
      ctx.fillStyle = '#1a060e';
      ctx.beginPath();
      ctx.ellipse(Math.sin(t * 0.6) * 6, -440, 5, 20, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });
}

/** Rows of detailed scenery between the far landmarks and the playfield. */
function midground(ctx: Ctx, theme: LevelThemeSpec, scroll: number, w: number, ground: number): void {
  const set = worldSet(theme).big;
  for (const [speed, span, size, depth, salt, drop] of [[0.3, 230, 0.62, 0.8, 61, 6], [0.56, 390, 1.02, 0.45, 71, 16]] as const) {
    eachTile(scroll, speed, span, w + 200, (x, i) => {
      if (hash(i, salt) < 0.16) return;
      const kind = set[Math.floor(hash(i, salt + 1) * set.length)];
      drawScenery(ctx, theme, kind, x + hash(i, salt + 2) * span * 0.6, ground + drop, size * (0.8 + hash(i, salt + 3) * 0.45), depth, i % 2 === 0);
    });
  }
}

/** Snow, embers, rain or spores drifting in front of everything. */
export function drawWeather(ctx: Ctx, theme: LevelThemeSpec, scroll: number, w: number, h: number, t: number): void {
  const { id } = theme;
  const storm = id === 'blizzard_night';
  const rain = id === 'storm_canyon';
  const up = id === 'volcanic_vents' || id === 'ice_cave_tunnel' || id === 'aurora_ridge';
  const count = storm ? 120 : rain ? 0 : 64;
  ctx.fillStyle = withAlpha(theme.particleHex, 0.8);
  for (let i = 0; i < count; i++) {
    const near = 0.35 + hash(i, 83);
    const speed = (up ? -34 : id === 'orbital_space' ? 5 : storm ? 170 : 58) * near;
    const y = (((hash(i, 81) * h + t * speed) % h) + h) % h;
    const x = (((hash(i, 82) * (w + 80) - scroll * near * 0.8 - t * (storm ? 210 : 16) * near + Math.sin(t + i) * 16) % (w + 80)) + w + 80) % (w + 80) - 40;
    ctx.globalAlpha = up ? 0.35 + 0.5 * Math.abs(Math.sin(t * 2 + i)) : 0.35 + near * 0.4;
    ctx.beginPath();
    ctx.arc(x, y, near * (up ? 2.3 : 3.1), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Dark shapes that slide past close to the lens. */
export function drawForeground(ctx: Ctx, theme: LevelThemeSpec, scroll: number, w: number, h: number): void {
  const set = worldSet(theme).small;
  eachTile(scroll, 1.35, 980, w + 400, (x, i) => {
    if (hash(i, 91) < 0.3) return;
    drawScenery(ctx, theme, set[Math.floor(hash(i, 92) * set.length)], x + hash(i, 93) * 300, h + 130, 1.15, -1, i % 2 === 0);
  });
}

/** Landmarks standing in the middle distance; every theme has its own silhouette. */
function landmarks(ctx: Ctx, theme: LevelThemeSpec, scroll: number, w: number, ground: number, t: number): void {
  const body = mixHex(theme.fogHex, '#050b16', 0.35);
  const edge = withAlpha(theme.accentHex, 0.55);
  const snow = withAlpha(theme.particleHex, 0.8);
  switch (theme.id) {
    case 'dawn_village':
      eachTile(scroll, 0.42, 300, w, (x, i) => {
        if (hash(i, 9) < 0.55) {
          const bw = 104 + hash(i) * 40;
          const bh = 56 + hash(i, 1) * 26;
          drawScenery(ctx, theme, 'cabin', x + 30 + bw / 2, ground + 3, (bw + 24) / 270, 0.55, true);
          for (let p = 0; p < 4; p++) {
            const k = (t * 0.22 + p / 4) % 1;
            ctx.fillStyle = `rgba(255,255,255,${0.2 * (1 - k)})`;
            ctx.beginPath();
            ctx.arc(x + 36 + bw * 0.7 + Math.sin(k * 5 + i) * 9, ground - bh - 52 - k * 60, 5 + k * 13, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        pine(ctx, theme, x + 226, ground + 4, 96 + hash(i, 4) * 60);
        pine(ctx, theme, x + 268, ground + 4, 70 + hash(i, 5) * 40);
      });
      break;
    case 'storm_canyon':
      eachTile(scroll, 0.42, 430, w, (x, i) => {
        // Radio pylons strung with cables
        const h = 210 + hash(i) * 70;
        ctx.strokeStyle = body;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(x + 60, ground);
        ctx.lineTo(x + 92, ground - h);
        ctx.lineTo(x + 124, ground);
        for (let k = 1; k < 5; k++) {
          const y = ground - (h * k) / 5;
          const d = 32 * (1 - k / 5);
          ctx.moveTo(x + 92 - d, y);
          ctx.lineTo(x + 92 + d, y);
        }
        ctx.moveTo(x + 50, ground - h + 24);
        ctx.lineTo(x + 134, ground - h + 24);
        ctx.stroke();
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 134, ground - h + 24);
        ctx.quadraticCurveTo(x + 310, ground - 130 + Math.sin(t * 1.6 + i) * 9, x + 480, ground - 235);
        ctx.stroke();
        ctx.fillStyle = Math.sin(t * 4 + i) > 0 ? '#fb7185' : '#5b1420';
        ctx.beginPath();
        ctx.arc(x + 92, ground - h - 5, 5, 0, Math.PI * 2);
        ctx.fill();
        pine(ctx, theme, x + 230, ground + 4, 90 + hash(i, 6) * 40);
      });
      break;
    case 'neon_arcade':
      eachTile(scroll, 0.42, 210, w, (x, i) => {
        const bh = 130 + hash(i) * 210;
        const bw = 104 + hash(i, 1) * 56;
        ctx.fillStyle = body;
        ctx.fillRect(x, ground - bh, bw, bh);
        ctx.strokeStyle = i % 2 === 0 ? edge : withAlpha('#22d3ee', 0.6);
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x, ground - bh, bw, bh);
        litWindows(ctx, x + 14, ground - bh + 18, Math.floor((bw - 24) / 17), Math.floor((bh - 40) / 22), i, i % 3 === 0 ? '#22d3ee' : theme.accentHex);
        if (i % 3 === 0) {
          ctx.fillStyle = withAlpha(theme.accentHex, 0.55 + 0.4 * Math.sin(t * 3 + i));
          ctx.fillRect(x + bw * 0.5 - 5, ground - bh - 58, 10, 58);
          ctx.beginPath();
          ctx.arc(x + bw * 0.5, ground - bh - 66, 11, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      break;
    case 'volcanic_vents':
      eachTile(scroll, 0.3, 760, w, (x, i) => {
        const h = 250 + hash(i) * 60;
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.moveTo(x, ground);
        ctx.lineTo(x + 230, ground - h);
        ctx.lineTo(x + 330, ground - h);
        ctx.lineTo(x + 580, ground);
        ctx.closePath();
        ctx.fill();
        const pulse = 0.6 + 0.3 * Math.sin(t * 1.8 + i);
        const g = ctx.createRadialGradient(x + 280, ground - h, 6, x + 280, ground - h, 170);
        g.addColorStop(0, `rgba(255,150,60,${pulse})`);
        g.addColorStop(1, 'rgba(255,90,20,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x + 100, ground - h - 170, 360, 340);
        ctx.strokeStyle = `rgba(255,140,50,${pulse})`;
        ctx.lineWidth = 7;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(x + 282, ground - h);
        ctx.lineTo(x + 262, ground - h * 0.72);
        ctx.lineTo(x + 304, ground - h * 0.5);
        ctx.lineTo(x + 280, ground - h * 0.2);
        ctx.lineTo(x + 330, ground);
        ctx.stroke();
        for (let p = 0; p < 6; p++) {
          const k = (t * 0.13 + p / 6) % 1;
          ctx.fillStyle = `rgba(48,26,30,${0.5 * (1 - k)})`;
          ctx.beginPath();
          ctx.arc(x + 280 + k * 120 + Math.sin(p * 3) * 14, ground - h - 10 - k * 150, 20 + k * 44, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      break;
    case 'ice_cave_tunnel':
      eachTile(scroll, 0.42, 150, w, (x, i) => {
        const len = 90 + hash(i) * 170;
        const g = ctx.createLinearGradient(0, 0, 0, len);
        g.addColorStop(0, body);
        g.addColorStop(1, withAlpha(theme.accentHex, 0.55));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x - 24, 0);
        ctx.lineTo(x + 44, 0);
        ctx.lineTo(x + 14 + hash(i, 1) * 16, len);
        ctx.closePath();
        ctx.fill();
        const ch = 46 + hash(i, 2) * 96;
        ctx.fillStyle = withAlpha(theme.accentHex, 0.2 + 0.12 * Math.sin(t * 1.4 + i));
        ctx.strokeStyle = edge;
        ctx.lineWidth = 1.5;
        for (const [dx, k] of [[70, 1], [92, 0.62], [50, 0.5]] as const) {
          ctx.beginPath();
          ctx.moveTo(x + dx - 11, ground);
          ctx.lineTo(x + dx - 7, ground - ch * k * 0.8);
          ctx.lineTo(x + dx, ground - ch * k);
          ctx.lineTo(x + dx + 9, ground - ch * k * 0.72);
          ctx.lineTo(x + dx + 11, ground);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      });
      break;
    case 'aurora_ridge':
      eachTile(scroll, 0.42, 340, w, (x, i) => {
        // Floating obelisks
        const bob = Math.sin(t * 0.9 + i * 1.7) * 9;
        const y = ground - 150 - hash(i) * 70 + bob;
        const h = 78 + hash(i, 1) * 46;
        ctx.fillStyle = body;
        ctx.strokeStyle = theme.accentHex;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 90, y - h / 2);
        ctx.lineTo(x + 112, y - h * 0.18);
        ctx.lineTo(x + 101, y + h / 2);
        ctx.lineTo(x + 78, y + h * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = withAlpha(theme.accentHex, 0.16);
        ctx.beginPath();
        ctx.ellipse(x + 95, ground - 4, 40, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        pine(ctx, theme, x + 210, ground + 4, 110 + hash(i, 4) * 50);
        pine(ctx, theme, x + 262, ground + 4, 76);
      });
      break;
    case 'frozen_lake':
      ctx.fillStyle = withAlpha(theme.accentHex, 0.13);
      ctx.fillRect(0, ground - 58, w, 64);
      ctx.strokeStyle = withAlpha('#ffffff', 0.2);
      ctx.lineWidth = 1.5;
      eachTile(scroll, 0.42, 280, w, (x, i) => {
        ctx.beginPath();
        ctx.moveTo(x, ground - 40);
        ctx.lineTo(x + 70, ground - 26);
        ctx.lineTo(x + 150, ground - 44);
        ctx.moveTo(x + 70, ground - 26);
        ctx.lineTo(x + 104, ground - 6);
        ctx.stroke();
        const s = 60 + hash(i) * 80;
        ctx.fillStyle = mixHex(theme.groundHex, theme.fogHex, 0.35);
        ctx.beginPath();
        ctx.moveTo(x + 150, ground - 44);
        ctx.lineTo(x + 178, ground - 44 - s);
        ctx.lineTo(x + 208, ground - 44 - s * 0.62);
        ctx.lineTo(x + 240, ground - 44);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = withAlpha(theme.accentHex, 0.28);
        ctx.beginPath();
        ctx.moveTo(x + 178, ground - 44 - s);
        ctx.lineTo(x + 208, ground - 44 - s * 0.62);
        ctx.lineTo(x + 240, ground - 44);
        ctx.lineTo(x + 192, ground - 44);
        ctx.closePath();
        ctx.fill();
      });
      break;
    case 'orbital_space':
      eachTile(scroll, 0.42, 460, w, (x, i) => {
        const y = ground - 210 - hash(i) * 80;
        ctx.fillStyle = body;
        ctx.strokeStyle = edge;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(x + 130, y, 84, 20, -0.12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillRect(x + 116, y - 46, 28, 92);
        ctx.strokeRect(x + 116, y - 46, 28, 92);
        ctx.fillStyle = withAlpha('#60a5fa', 0.4);
        ctx.fillRect(x + 10, y - 15, 74, 30);
        ctx.fillRect(x + 176, y - 15, 74, 30);
        ctx.fillStyle = Math.sin(t * 3 + i) > 0.2 ? '#fde68a' : '#475569';
        ctx.fillRect(x + 126, y - 52, 8, 6);
        const rock = 26 + hash(i, 2) * 26;
        ctx.fillStyle = body;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + t * 0.06;
          const r = rock * (0.75 + hash(i * 9 + k) * 0.35);
          ctx.lineTo(x + 350 + Math.cos(a) * r, y + 90 + Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
      break;
    case 'monarch_citadel':
      eachTile(scroll, 0.42, 250, w, (x, i) => {
        const h = 170 + hash(i) * 150;
        ctx.fillStyle = body;
        ctx.fillRect(x + 20, ground - h, 60, h);
        ctx.beginPath();
        ctx.moveTo(x + 10, ground - h);
        ctx.lineTo(x + 50, ground - h - 92);
        ctx.lineTo(x + 90, ground - h);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(x + 80, ground - 104, 175, 104);
        for (let k = 0; k < 7; k++) ctx.fillRect(x + 84 + k * 25, ground - 119, 14, 16);
        litWindows(ctx, x + 38, ground - h + 24, 2, Math.floor(h / 34), i, '#ff8a5c');
        ctx.fillStyle = theme.accentHex;
        ctx.beginPath();
        ctx.moveTo(x + 160, ground - 98);
        ctx.lineTo(x + 194, ground - 98);
        ctx.lineTo(x + 194 + Math.sin(t * 2 + i) * 3, ground - 32);
        ctx.lineTo(x + 177, ground - 46);
        ctx.lineTo(x + 160 + Math.sin(t * 2 + i) * 3, ground - 32);
        ctx.closePath();
        ctx.fill();
      });
      break;
    default:
      // Blizzard night: dense timberline with a lone lodge
      eachTile(scroll, 0.42, 120, w, (x, i) => {
        if (i % 6 === 0) {
          ctx.fillStyle = body;
          ctx.fillRect(x + 4, ground - 52, 104, 52);
          ctx.fillStyle = snow;
          ctx.beginPath();
          ctx.moveTo(x - 6, ground - 52);
          ctx.lineTo(x + 56, ground - 98);
          ctx.lineTo(x + 118, ground - 52);
          ctx.closePath();
          ctx.fill();
          litWindows(ctx, x + 22, ground - 36, 4, 1, i, '#ffc66b');
        } else {
          pine(ctx, theme, x + 56, ground + 4, 110 + hash(i) * 96);
        }
      });
  }
}

export function drawStageBackdrop(
  ctx: Ctx, theme: LevelThemeSpec, scroll: number, w: number, h: number, ground: number, t: number
): void {
  const sky = ctx.createLinearGradient(0, 0, 0, ground);
  sky.addColorStop(0, theme.skyTopHex);
  sky.addColorStop(0.62, theme.skyBotHex);
  sky.addColorStop(1, mixHex(theme.skyBotHex, theme.sunHex, theme.isNight ? 0.16 : 0.42));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const cave = theme.id === 'ice_cave_tunnel';
  if (theme.isNight && !cave) stars(ctx, w, ground * 0.6, t, theme.id === 'orbital_space' ? 130 : 60);
  if (theme.id === 'orbital_space') {
    placeSun(ctx, 880 - scroll * 0.012, 160);
    disc(ctx, 880 - scroll * 0.012, 160, 78, '#4c5cc0');
    ctx.drawImage(globe('giant', '#c7d2fe', '#4338ca', true), 794 - scroll * 0.012, 74, 172, 172);
    ctx.strokeStyle = 'rgba(199,210,254,0.65)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(880 - scroll * 0.012, 160, 150, 30, -0.28, -0.25, Math.PI + 0.25);
    ctx.stroke();
  } else if (!cave) {
    const sx = 930 - scroll * 0.012;
    const sy = theme.isNight ? 112 : 215;
    placeSun(ctx, sx, sy);
    // Light spreads through the air along the horizon
    const air = ctx.createRadialGradient(sx, sy + 40, 10, sx, sy + 40, 620);
    air.addColorStop(0, withAlpha(theme.sunHex, theme.isNight ? 0.24 : 0.55));
    air.addColorStop(0.35, withAlpha(theme.sunHex, theme.isNight ? 0.08 : 0.2));
    air.addColorStop(1, withAlpha(theme.sunHex, 0));
    ctx.fillStyle = air;
    ctx.fillRect(0, 0, w, ground);
    if (theme.isNight) ctx.drawImage(globe(`moon:${theme.id}`, theme.sunHex, mixHexTo(theme.sunHex, theme.skyTopHex, 0.5), false), sx - 34, sy - 34, 68, 68);
    else disc(ctx, sx, sy, 36, theme.sunHex);
  }
  if (theme.id === 'aurora_ridge') aurora(ctx, w, t, ['#34d399', '#22d3ee', '#a78bfa']);
  if (theme.id === 'frozen_lake') aurora(ctx, w, t, ['#38bdf8', '#818cf8']);

  if (!cave && theme.id !== 'orbital_space') {
    clouds(ctx, theme, scroll, w, Math.max(20, ground - 440), t, theme.isNight ? 0.72 : 0.9);
  }
  if (theme.isNight && !cave) {
    // A shooting star every few seconds
    const u = (t % 7) / 0.9;
    if (u < 1) {
      const sx = 200 + hash(Math.floor(t / 7), 11) * (w - 400) + u * 260;
      const sy = 40 + hash(Math.floor(t / 7), 12) * 90 + u * 90;
      const g = ctx.createLinearGradient(sx - 90, sy - 31, sx, sy);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(1, `rgba(255,255,255,${1 - u})`);
      ctx.strokeStyle = g;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sx - 90, sy - 31);
      ctx.lineTo(sx, sy);
      ctx.stroke();
    }
  }
  range(ctx, theme, false, scroll, 0.07, w, h, ground, 372);
  wonder(ctx, theme, scroll, w, ground, t);
  range(ctx, theme, true, scroll, 0.17, w, h, ground, 210);
  landmarks(ctx, theme, scroll, w, ground, t);
  if (theme.id === 'dawn_village' || theme.id === 'frozen_lake') flock(ctx, w, t, 'rgba(20,34,58,0.6)', 9, Math.max(40, ground - 380));
  else if (theme.id === 'monarch_citadel' || cave) flock(ctx, w, t * 1.7, 'rgba(6,8,18,0.75)', 12, Math.max(40, ground - 330));
  midground(ctx, theme, scroll, w, ground);

  // Ground haze separates the scenery from the playfield
  const haze = ctx.createLinearGradient(0, ground - 170, 0, ground);
  haze.addColorStop(0, withAlpha(theme.fogHex, 0));
  haze.addColorStop(1, withAlpha(theme.fogHex, 0.72));
  ctx.fillStyle = haze;
  ctx.fillRect(0, ground - 170, w, h - ground + 170);

  if (theme.id === 'storm_canyon') {
    ctx.strokeStyle = withAlpha(theme.particleHex, 0.28);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 70; i++) {
      const x = (hash(i) * w * 1.3 - t * 260 - scroll * 0.6) % (w + 80);
      const rx = x < -40 ? x + w + 80 : x;
      const ry = (hash(i, 1) * h + t * 760) % h;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 7, ry + 22);
    }
    ctx.stroke();
    const flash = Math.sin(t * 0.9) * Math.sin(t * 7.3);
    if (flash > 0.93) {
      ctx.fillStyle = 'rgba(226,240,255,0.16)';
      ctx.fillRect(0, 0, w, h);
    }
  }
}

/** Light cannot reach under an overhang: darkness that fades away below it. */
export function occlude(ctx: Ctx, x: number, y: number, w: number, depth = 54): void {
  const g = ctx.createLinearGradient(0, y, 0, y + depth);
  g.addColorStop(0, 'rgba(2,6,16,0.5)');
  g.addColorStop(0.35, 'rgba(2,6,16,0.2)');
  g.addColorStop(1, 'rgba(2,6,16,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, depth);
}

/** Compound ground: solid deck with a lit edge and seams. */
export function drawRaidGround(ctx: Ctx, theme: LevelThemeSpec, x0: number, x1: number, floorY: number, h: number): void {
  const g = ctx.createLinearGradient(0, floorY, 0, h);
  g.addColorStop(0, mixHex(theme.fogHex, theme.groundHex, 0.24));
  g.addColorStop(1, mixHex(theme.fogHex, '#03070f', 0.6));
  ctx.fillStyle = g;
  ctx.fillRect(x0, floorY, x1 - x0, h - floorY);
  textureRect(ctx, x0, floorY, x1 - x0, h - floorY, 0.85);
  ctx.fillStyle = mixHex(theme.groundHex, theme.accentHex, 0.08);
  ctx.beginPath();
  ctx.moveTo(x0, floorY);
  ctx.lineTo(x1, floorY);
  for (let x = Math.floor(x1 / 26) * 26; x > x0 - 26; x -= 26) ctx.lineTo(x, floorY + 9 + Math.abs(Math.sin(x * 0.37)) * 7);
  ctx.fill();
  occlude(ctx, x0, floorY + 12, x1 - x0);
  ctx.fillStyle = 'rgba(3,8,16,0.35)';
  for (let x = Math.ceil(x0 / 120) * 120; x < x1; x += 120) {
    ctx.fillRect(x, floorY + 7, 3, h);
    ctx.fillRect(x + 30, floorY + 30, 60, 4);
  }
}

export function drawLampPost(ctx: Ctx, x: number, floorY: number, accent: string): void {
  const g = ctx.createLinearGradient(0, floorY - 178, 0, floorY);
  g.addColorStop(0, withAlpha(accent, 0.24));
  g.addColorStop(1, withAlpha(accent, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x + 24, floorY - 178);
  ctx.lineTo(x - 50, floorY);
  ctx.lineTo(x + 124, floorY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#142238';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x, floorY);
  ctx.lineTo(x, floorY - 170);
  ctx.quadraticCurveTo(x, floorY - 186, x + 32, floorY - 184);
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.fillRect(x + 14, floorY - 183, 26, 7);
}

/** Snow-capped cliffs, floating lifts and cracked ledges for Glacier Run. */
export function drawRunnerLedges(
  ctx: Ctx,
  ledges: { x: number; y: number; w: number; moving?: boolean; crumbling?: boolean; crumbleTimer?: number }[],
  h: number, theme: LevelThemeSpec, t: number
): void {
  const rockTop = mixHex(theme.fogHex, theme.groundHex, 0.3);
  const rockLow = mixHex(theme.fogHex, '#03070f', 0.62);
  for (const l of ledges) {
    if (l.x > 1260 || l.x + l.w < -60) continue;
    const falling = l.crumbleTimer !== undefined;
    const x = l.x + (falling ? Math.sin(t * 70) * 2.4 : 0);
    const { y, w } = l;
    const g = ctx.createLinearGradient(0, y, 0, y + 200);
    g.addColorStop(0, rockTop);
    g.addColorStop(1, rockLow);
    ctx.fillStyle = g;
    ctx.beginPath();
    if (l.moving) {
      ctx.moveTo(x, y + 6);
      ctx.lineTo(x + w, y + 6);
      ctx.lineTo(x + w * 0.84, y + 40);
      ctx.lineTo(x + w * 0.58, y + 66);
      ctx.lineTo(x + w * 0.36, y + 54);
      ctx.lineTo(x + w * 0.14, y + 36);
    } else {
      ctx.moveTo(x, y + 6);
      ctx.lineTo(x + w, y + 6);
      ctx.lineTo(x + w - 12, y + 70);
      ctx.lineTo(x + w - 3, y + 130);
      ctx.lineTo(x + w - 18, h + 10);
      ctx.lineTo(x + 18, h + 10);
      ctx.lineTo(x + 4, y + 120);
      ctx.lineTo(x + 13, y + 60);
    }
    ctx.closePath();
    ctx.fill();

    if (!l.moving) {
      ctx.strokeStyle = 'rgba(3,8,18,0.32)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let sx = 46; sx < w - 40; sx += 96) {
        ctx.moveTo(x + sx, y + 28);
        ctx.lineTo(x + sx + 16, y + 74);
        ctx.lineTo(x + sx + 4, y + 120);
      }
      ctx.stroke();
    } else {
      const glow = 0.5 + 0.3 * Math.sin(t * 7 + l.w);
      ctx.fillStyle = withAlpha(theme.accentHex, glow);
      ctx.beginPath();
      ctx.ellipse(x + w * 0.5, y + 74, w * 0.2, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Snow cap with drips over the lip
    ctx.fillStyle = l.crumbling ? mixHex(theme.groundHex, '#fbbf24', 0.25) : mixHex(theme.groundHex, '#ffffff', 0.35);
    ctx.beginPath();
    ctx.moveTo(x - 5, y + 9);
    ctx.quadraticCurveTo(x - 5, y - 1, x + 9, y);
    ctx.lineTo(x + w - 9, y);
    ctx.quadraticCurveTo(x + w + 5, y - 1, x + w + 5, y + 9);
    const drips = Math.max(3, Math.round(w / 38));
    for (let k = drips; k > 0; k--) {
      const cx = x + (w * (k - 0.5)) / drips;
      ctx.quadraticCurveTo(cx, y + 12 + hash(k, Math.round(w)) * 17, x + (w * (k - 1)) / drips, y + 9);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = withAlpha(theme.accentHex, 0.55);
    ctx.fillRect(x + 8, y, w - 16, 2);

    if (l.crumbling) {
      ctx.strokeStyle = falling ? '#ef4444' : '#92400e';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (const k of [0.22, 0.5, 0.76]) {
        ctx.moveTo(x + w * k, y + 1);
        ctx.lineTo(x + w * k + 9, y + 15);
        ctx.lineTo(x + w * k - 3, y + 28);
        ctx.lineTo(x + w * k + 8, y + 46);
      }
      ctx.stroke();
    }
  }
}

/** Darkness with a pool of light around the player. */
export function drawNightVeil(ctx: Ctx, x: number, y: number, w: number, h: number, darkness: number): void {
  const g = ctx.createRadialGradient(x, y, 120, x, y, 520);
  g.addColorStop(0, 'rgba(2,6,16,0)');
  g.addColorStop(0.55, `rgba(2,6,16,${darkness * 0.62})`);
  g.addColorStop(1, `rgba(2,6,16,${darkness})`);
  ctx.fillStyle = g;
  ctx.fillRect(-20, -20, w + 40, h + 40);
}

/** Streaks that show which way a gust is pushing. */
export function drawGust(ctx: Ctx, gust: number, w: number, h: number, t: number): void {
  if (Math.abs(gust) < 0.05) return;
  const dir = Math.sign(gust);
  ctx.strokeStyle = `rgba(226,240,255,${Math.min(0.5, Math.abs(gust) * 0.6)})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 26; i++) {
    const p = (hash(i) + t * (0.9 + hash(i, 1) * 0.7)) % 1;
    const x = dir > 0 ? p * (w + 200) - 100 : w + 100 - p * (w + 200);
    const y = hash(i, 2) * h;
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - dir * 45, y + 7, x - dir * (80 + hash(i, 3) * 70), y);
  }
  ctx.stroke();
}

/** Worn wall plates, ceiling light, and a window onto the mountains outside. */
export function drawStationWall(ctx: Ctx, theme: LevelThemeSpec, x: number, y: number, w: number, h: number, accent: string, camX: number, t: number): void {
  textureRect(ctx, x, y, w, h - 42, 0.7, 'grain');
  // Bolted plates, each catching the light on one edge
  for (let i = 0; i <= 4; i++) {
    const px = Math.round(x + (w * i) / 4);
    ctx.fillStyle = 'rgba(2,6,14,0.45)';
    ctx.fillRect(px - 1, y, 3, h - 42);
    ctx.fillStyle = 'rgba(214,232,255,0.1)';
    ctx.fillRect(px + 2, y, 1.5, h - 42);
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = 'rgba(3,8,16,0.55)';
      ctx.fillRect(px + 7, y + 44 + k * 88, 4, 4);
      // Rust running down from the bolts
      ctx.fillStyle = 'rgba(120,62,28,0.13)';
      ctx.fillRect(px + 7.5, y + 48 + k * 88, 3, 16 + hash(i + k * 5, x) * 34);
    }
  }
  ctx.fillStyle = 'rgba(2,6,14,0.4)';
  ctx.fillRect(x, y + h * 0.56, w, 3);
  ctx.fillStyle = 'rgba(214,232,255,0.09)';
  ctx.fillRect(x, y + h * 0.56 + 3, w, 1.5);
  // Window
  const wx = x + w * 0.3;
  const wy = y + 52;
  const ww = w * 0.4;
  const wh = 92;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(wx, wy, ww, wh, 16);
  ctx.clip();
  const sky = ctx.createLinearGradient(0, wy, 0, wy + wh);
  sky.addColorStop(0, theme.skyTopHex);
  sky.addColorStop(1, theme.skyBotHex);
  ctx.fillStyle = sky;
  ctx.fillRect(wx, wy, ww, wh);
  ctx.drawImage(cloudBank(theme), wx - 300 + (camX * 0.06) % 200, wy - 26, 900, 90);
  ctx.drawImage(mountains(theme, false), wx - 420 + (camX * 0.12) % 400, wy + 8, 760, 96);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  for (let i = 0; i < 22; i++) {
    const fx = wx + ((hash(i, 3) * ww + t * (14 + hash(i, 4) * 20)) % ww);
    const fy = wy + ((hash(i, 5) * wh + t * (18 + hash(i, 6) * 26)) % wh);
    ctx.fillRect(fx, fy, 2, 2);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath();
  ctx.moveTo(wx + ww * 0.16, wy);
  ctx.lineTo(wx + ww * 0.34, wy);
  ctx.lineTo(wx + ww * 0.2, wy + wh);
  ctx.lineTo(wx + ww * 0.02, wy + wh);
  ctx.fill();
  ctx.restore();
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#1b2638';
  ctx.beginPath();
  ctx.roundRect(wx, wy, ww, wh, 16);
  ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(190,212,240,0.4)';
  ctx.beginPath();
  ctx.roundRect(wx - 3, wy - 3, ww + 6, wh + 6, 18);
  ctx.stroke();
  // Two ceiling lamps, one of them tired
  for (const [i, at] of [0.16, 0.84].entries()) {
    const lx = x + w * at;
    const on = i && Math.sin(t * 23 + x) * Math.sin(t * 3.1 + x) > 0.82 ? 0.35 : 1;
    const cone = ctx.createLinearGradient(0, y + 20, 0, y + h - 42);
    cone.addColorStop(0, withAlpha('#fff3d6', 0.26 * on));
    cone.addColorStop(1, withAlpha(accent, 0.02));
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(lx - 20, y + 24);
    ctx.lineTo(lx + 20, y + 24);
    ctx.lineTo(lx + 98, y + h - 42);
    ctx.lineTo(lx - 98, y + h - 42);
    ctx.fill();
    ctx.fillStyle = '#1b2638';
    ctx.fillRect(lx - 26, y + 12, 52, 9);
    ctx.fillStyle = `rgba(255,246,222,${0.95 * on})`;
    ctx.fillRect(lx - 21, y + 21, 42, 4);
  }
}
