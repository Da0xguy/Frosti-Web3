import type { LevelThemeSpec } from '../types';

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

function range(
  ctx: Ctx, scroll: number, speed: number, w: number, h: number,
  base: number, height: number, span: number, salt: number, fill: string, cap?: string
): void {
  const pts: { x: number; y: number; peak: boolean }[] = [];
  eachTile(scroll, speed, span, w + span, (x, i) => {
    pts.push({ x, y: base - height * (0.45 + hash(i, salt) * 0.55), peak: true });
    pts.push({ x: x + span * 0.52, y: base - height * (0.12 + hash(i, salt + 5) * 0.2), peak: false });
  });
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, h);
  for (const p of pts) ctx.lineTo(p.x, p.y);
  ctx.lineTo(pts[pts.length - 1].x, h);
  ctx.closePath();
  ctx.fill();
  if (!cap) return;
  ctx.fillStyle = cap;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    if (!p.peak) continue;
    const l = pts[i - 1];
    const r = pts[i + 1];
    const k = 0.34;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + (r.x - p.x) * k, p.y + (r.y - p.y) * k);
    ctx.lineTo(p.x + (r.x - p.x) * k * 0.45, p.y + (r.y - p.y) * k * 0.72);
    ctx.lineTo(p.x, p.y + height * 0.13);
    ctx.lineTo(p.x + (l.x - p.x) * k * 0.45, p.y + (l.y - p.y) * k * 0.7);
    ctx.lineTo(p.x + (l.x - p.x) * k, p.y + (l.y - p.y) * k);
    ctx.closePath();
    ctx.fill();
  }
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

function aurora(ctx: Ctx, w: number, t: number, colors: string[]): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  colors.forEach((c, k) => {
    const top = 50 + k * 34;
    const g = ctx.createLinearGradient(0, top, 0, top + 210);
    g.addColorStop(0, withAlpha(c, 0));
    g.addColorStop(0.35, withAlpha(c, 0.26));
    g.addColorStop(1, withAlpha(c, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 40) ctx.lineTo(x, top + Math.sin(x * 0.006 + t * 0.35 + k * 1.8) * 34);
    for (let x = w; x >= 0; x -= 40) ctx.lineTo(x, top + 190 + Math.sin(x * 0.005 + t * 0.28 + k) * 46);
    ctx.closePath();
    ctx.fill();
  });
  ctx.restore();
}

function pine(ctx: Ctx, x: number, y: number, s: number, fill: string, snow: string): void {
  ctx.fillStyle = fill;
  ctx.fillRect(x - s * 0.05, y - s * 0.18, s * 0.1, s * 0.18);
  for (let k = 0; k < 3; k++) {
    const by = y - s * (0.14 + k * 0.25);
    const hw = s * (0.3 - k * 0.07);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(x - hw, by);
    ctx.lineTo(x, by - s * 0.42);
    ctx.lineTo(x + hw, by);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = snow;
    ctx.beginPath();
    ctx.moveTo(x, by - s * 0.42);
    ctx.lineTo(x + hw * 0.5, by - s * 0.21);
    ctx.lineTo(x + hw * 0.1, by - s * 0.26);
    ctx.lineTo(x - hw * 0.4, by - s * 0.19);
    ctx.closePath();
    ctx.fill();
  }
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
          ctx.fillStyle = body;
          ctx.fillRect(x + 30, ground - bh, bw, bh);
          ctx.fillStyle = snow;
          ctx.beginPath();
          ctx.moveTo(x + 18, ground - bh);
          ctx.lineTo(x + 30 + bw / 2, ground - bh - 48);
          ctx.lineTo(x + 42 + bw, ground - bh);
          ctx.closePath();
          ctx.fill();
          litWindows(ctx, x + 46, ground - bh + 16, 4, 1, i, '#ffd27a');
          ctx.fillStyle = body;
          ctx.fillRect(x + 30 + bw * 0.7, ground - bh - 48, 12, 30);
          for (let p = 0; p < 4; p++) {
            const k = (t * 0.22 + p / 4) % 1;
            ctx.fillStyle = `rgba(255,255,255,${0.2 * (1 - k)})`;
            ctx.beginPath();
            ctx.arc(x + 36 + bw * 0.7 + Math.sin(k * 5 + i) * 9, ground - bh - 52 - k * 60, 5 + k * 13, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        pine(ctx, x + 226, ground + 4, 96 + hash(i, 4) * 60, body, snow);
        pine(ctx, x + 268, ground + 4, 70 + hash(i, 5) * 40, body, snow);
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
        pine(ctx, x + 230, ground + 4, 90 + hash(i, 6) * 40, body, snow);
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
        pine(ctx, x + 210, ground + 4, 110 + hash(i, 4) * 50, body, snow);
        pine(ctx, x + 262, ground + 4, 76, body, snow);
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
          pine(ctx, x + 56, ground + 4, 110 + hash(i) * 96, body, snow);
        }
      });
  }
}

export function drawStageBackdrop(
  ctx: Ctx, theme: LevelThemeSpec, scroll: number, w: number, h: number, ground: number, t: number
): void {
  const sky = ctx.createLinearGradient(0, 0, 0, ground);
  sky.addColorStop(0, theme.skyTopHex);
  sky.addColorStop(1, theme.skyBotHex);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const cave = theme.id === 'ice_cave_tunnel';
  if (theme.isNight && !cave) stars(ctx, w, ground * 0.6, t, theme.id === 'orbital_space' ? 130 : 60);
  if (theme.id === 'orbital_space') {
    disc(ctx, 880 - scroll * 0.012, 160, 84, '#7c8cf0');
    ctx.strokeStyle = 'rgba(199,210,254,0.65)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(880 - scroll * 0.012, 160, 150, 30, -0.28, -0.25, Math.PI + 0.25);
    ctx.stroke();
  } else if (!cave) {
    disc(ctx, 930 - scroll * 0.012, theme.isNight ? 112 : 215, theme.isNight ? 30 : 44, theme.sunHex);
  }
  if (theme.id === 'aurora_ridge') aurora(ctx, w, t, ['#34d399', '#22d3ee', '#a78bfa']);
  if (theme.id === 'frozen_lake') aurora(ctx, w, t, ['#38bdf8', '#818cf8']);

  const cap = withAlpha(theme.particleHex, cave ? 0.12 : 0.5);
  range(ctx, scroll, 0.07, w, h, ground, 330, 330, 1, mixHex(theme.skyBotHex, theme.fogHex, 0.45), cap);
  range(ctx, scroll, 0.17, w, h, ground, 210, 250, 2, mixHex(theme.skyBotHex, theme.fogHex, 0.8), cap);
  landmarks(ctx, theme, scroll, w, ground, t);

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

/** Compound ground: solid deck with a lit edge and seams. */
export function drawRaidGround(ctx: Ctx, theme: LevelThemeSpec, x0: number, x1: number, floorY: number, h: number): void {
  const g = ctx.createLinearGradient(0, floorY, 0, h);
  g.addColorStop(0, mixHex(theme.fogHex, theme.groundHex, 0.24));
  g.addColorStop(1, mixHex(theme.fogHex, '#03070f', 0.6));
  ctx.fillStyle = g;
  ctx.fillRect(x0, floorY, x1 - x0, h - floorY);
  ctx.fillStyle = mixHex(theme.groundHex, theme.accentHex, 0.15);
  ctx.fillRect(x0, floorY, x1 - x0, 7);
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
