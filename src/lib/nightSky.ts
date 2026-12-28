import { SONGBOOKS } from '../data/songs';
import { hash } from './sceneryKit';

type Ctx = CanvasRenderingContext2D;
export const LIGHTS = ['#34d399', '#22d3ee', '#818cf8', '#e879f9'];
const cl = (v: number): number => Math.min(1, Math.max(0, v));

function ridge(ctx: Ctx, w: number, h: number, base: number, rise: number, salt: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, h);
  const n = 9;
  for (let i = 0; i <= n * 2; i++) {
    const peak = i % 2 ? rise * (0.55 + hash(i, salt) * 0.6) : rise * 0.12 * hash(i, salt);
    ctx.lineTo((i / (n * 2)) * w, base - peak);
  }
  ctx.lineTo(w, h);
  ctx.fill();
}

/** Night, stars and northern lights that behave like a music meter. `on` 0..1 is how awake the sky is. */
export function paintSky(ctx: Ctx, w: number, h: number, t: number, on: number, power = 1): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#030917');
  sky.addColorStop(0.6, '#0b2547');
  sky.addColorStop(1, '#1f4a73');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#e0f2fe';
  for (let i = 0; i < 130; i++) {
    ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(t * 0.7 + i));
    const r = 0.5 + hash(i, 3) * 1.1;
    ctx.fillRect(hash(i, 1) * w, hash(i, 2) * h * 0.66, r * 1.6, r * 1.6);
  }
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const bars = Math.max(26, Math.round(w / 26));
  const bw = w / bars;
  for (let i = 0; i < bars; i++) {
    const f = i / bars;
    const beat = 0.5 + 0.5 * Math.sin(t * (2.1 + (i % 5) * 0.55) + i * 0.9);
    const wave = Math.sin(f * 7 + t * 0.35) * h * 0.05;
    const foot = h * 0.6 + wave;
    const tall = h * (0.05 + on * (0.16 + beat * 0.24) * power * (0.6 + 0.4 * Math.sin(f * Math.PI)));
    const lit = cl(on * 1.6 - Math.abs(f - 0.5));
    const hex = LIGHTS[Math.min(3, Math.floor(f * 4))];
    const g = ctx.createLinearGradient(0, foot - tall, 0, foot);
    g.addColorStop(0, `${hex}00`);
    g.addColorStop(0.75, hex + Math.round(30 + lit * 150).toString(16).padStart(2, '0'));
    g.addColorStop(1, `${hex}00`);
    ctx.globalAlpha = 0.25 + lit * 0.75;
    ctx.fillStyle = g;
    ctx.fillRect(i * bw + bw * 0.12, foot - tall, bw * 0.76, tall);
    ctx.globalAlpha *= 0.3;
    ctx.fillRect((i - 1) * bw, foot - tall * 1.08, bw * 3, tall * 1.08);
  }
  ctx.restore();
}

/** Six star pictures, one per game. A star lights for every song that is back. */
export function paintSongStars(ctx: Ctx, box: { x: number; y: number; w: number; h: number }, songs: boolean[][], t: number, shown = 36): void {
  const cw = box.w / 3;
  const ch = box.h / 2;
  const size = Math.min(cw * 0.62, ch * 0.74);
  let n = 0;
  ctx.save();
  SONGBOOKS.forEach((book, b) => {
    const x0 = box.x + cw * (b % 3) + (cw - size) / 2;
    const y0 = box.y + ch * Math.floor(b / 3) + (ch - size) / 2;
    const at = book.stars.map(([x, y]): [number, number] => [x0 + x * size, y0 + y * size]);
    const lit = songs[b].map((back) => back && n++ < shown);
    ctx.lineWidth = 1.6;
    at.forEach((p, i) => {
      const next = at[i + 1];
      if (!next) return;
      const joined = lit[i] && lit[i + 1];
      ctx.strokeStyle = joined ? book.color : 'rgba(186,230,253,0.13)';
      ctx.globalAlpha = joined ? 0.75 : 1;
      ctx.beginPath();
      ctx.moveTo(...p);
      ctx.lineTo(...next);
      ctx.stroke();
    });
    at.forEach(([x, y], i) => {
      ctx.globalAlpha = 1;
      if (!lit[i]) {
        ctx.fillStyle = 'rgba(186,230,253,0.32)';
        ctx.beginPath();
        ctx.arc(x, y, 1.8, 0, 7);
        ctx.fill();
        return;
      }
      const r = Math.max(5, size * 0.055) * (1 + 0.18 * Math.sin(t * 2.6 + i + b));
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = book.color;
      ctx.beginPath();
      ctx.arc(x, y, r * 2.4, 0, 7);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const d = k % 2 ? r * 0.36 : r * 1.35;
        ctx.lineTo(x + Math.cos(k * 0.785) * d, y + Math.sin(k * 0.785) * d);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, r * 0.42, 0, 7);
      ctx.fill();
    });
  });
  ctx.restore();
}

export function paintLand(ctx: Ctx, w: number, h: number, ground: number): void {
  ridge(ctx, w, h, h * 0.7, h * 0.2, 21, '#12345a');
  ridge(ctx, w, h, h * 0.79, h * 0.15, 33, '#0d2747');
  const snow = ctx.createLinearGradient(0, ground, 0, h);
  snow.addColorStop(0, '#bcd9ef');
  snow.addColorStop(1, '#3e6a93');
  ctx.fillStyle = snow;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, ground + 14);
  ctx.quadraticCurveTo(w * 0.3, ground - 16, w * 0.6, ground + 4);
  ctx.quadraticCurveTo(w * 0.85, ground + 16, w, ground - 6);
  ctx.lineTo(w, h);
  ctx.fill();
}

export function paintFire(ctx: Ctx, fx: number, ground: number, s: number, t: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const warm = ctx.createRadialGradient(fx, ground - 14 * s, 4, fx, ground - 14 * s, 150 * s);
  warm.addColorStop(0, `rgba(251,146,60,${0.6 + Math.sin(t * 11) * 0.05})`);
  warm.addColorStop(1, 'rgba(251,146,60,0)');
  ctx.fillStyle = warm;
  ctx.fillRect(fx - 150 * s, ground - 170 * s, 300 * s, 320 * s);
  ctx.restore();
  ctx.strokeStyle = '#5b3a22';
  ctx.lineWidth = 5 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(fx - 15 * s, ground + 2 * s);
  ctx.lineTo(fx + 13 * s, ground - 5 * s);
  ctx.moveTo(fx + 15 * s, ground + 2 * s);
  ctx.lineTo(fx - 13 * s, ground - 5 * s);
  ctx.stroke();
  for (const [size, hex] of [[1, '#f97316'], [0.66, '#fbbf24'], [0.34, '#fff7d6']] as const) {
    const tip = Math.sin(t * 9 + size * 4) * 4 * s;
    const r = 11 * s * size;
    const top = ground - (12 + 30 * size) * s;
    ctx.fillStyle = hex;
    ctx.beginPath();
    ctx.moveTo(fx + tip, top);
    ctx.quadraticCurveTo(fx + r * 1.5, ground - 12 * s, fx, ground - 2 * s);
    ctx.quadraticCurveTo(fx - r * 1.5, ground - 12 * s, fx + tip, top);
    ctx.fill();
  }
}

export function paintNotes(ctx: Ctx, fx: number, ground: number, s: number, t: number, on: number): void {
  ctx.textAlign = 'center';
  for (let i = 0; i < 7; i++) {
    const life = (t * 0.16 + i / 7) % 1;
    ctx.globalAlpha = on * Math.sin(life * Math.PI) * 0.9;
    ctx.fillStyle = LIGHTS[i % 4];
    ctx.font = `700 ${(12 + (i % 3) * 5) * s * 0.8}px sans-serif`;
    ctx.fillText(i % 2 ? '♪' : '♫', fx + Math.sin(t + i * 2) * 26 * s, ground - (40 + life * 150) * s);
  }
  ctx.globalAlpha = 1;
}

export function paintSnowfall(ctx: Ctx, w: number, h: number, t: number): void {
  ctx.fillStyle = '#f0f9ff';
  for (let i = 0; i < 60; i++) {
    const near = 0.3 + hash(i, 7);
    ctx.globalAlpha = 0.25 + near * 0.45;
    ctx.beginPath();
    ctx.arc((((hash(i, 5) * w - t * 26 * near) % w) + w) % w, (hash(i, 6) * h + t * 46 * near) % h, near * 2.3, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

const mix = (a: number[], b: number[], k: number): string => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`;

/** The Hush, standing on `y`. `calm` 0 is the storm that stole the songs, 1 the small thing that was inside it. */
export function drawHush(ctx: Ctx, x: number, y: number, size: number, calm: number, t: number): void {
  const wob = (1 - calm) * 0.09 + 0.012;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size * (1 + Math.sin(t * (calm > 0.9 ? 4.2 : 1.4)) * 0.025));
  ctx.beginPath();
  const n = 40;
  for (let i = 0; i <= n; i++) {
    const a = Math.PI + (i / n) * Math.PI;
    const r = 1 + Math.sin(i * 1.3 + t * 2.1) * wob + Math.sin(i * 2.7 - t * 1.6) * wob * 0.7;
    ctx.lineTo(Math.cos(a) * 0.42 * r, -0.42 + Math.sin(a) * 0.58 * r);
  }
  for (let i = 0; i <= 5; i++) ctx.quadraticCurveTo(0.44 - i * 0.16 + 0.04, 0.06, 0.4 - i * 0.16, i % 2 ? -0.02 : 0.01);
  ctx.closePath();
  ctx.fillStyle = mix([5, 9, 20], [148, 134, 224], calm);
  ctx.fill();
  ctx.strokeStyle = mix([38, 62, 104], [11, 18, 32], calm);
  ctx.lineWidth = 0.028;
  ctx.stroke();
  const eye = '#f0f9ff';
  for (const side of [-1, 1]) {
    ctx.fillStyle = eye;
    ctx.beginPath();
    ctx.ellipse(side * 0.15, -0.6, 0.055 + calm * 0.02, 0.035 + calm * 0.06, side * 0.35 * (1 - calm), 0, 7);
    ctx.fill();
    if (calm > 0.5) {
      ctx.fillStyle = '#0b1220';
      ctx.beginPath();
      ctx.arc(side * 0.15 - 0.015, -0.585, 0.045, 0, 7);
      ctx.fill();
      ctx.fillStyle = 'rgba(251,113,133,0.7)';
      ctx.beginPath();
      ctx.ellipse(side * 0.26, -0.47, 0.05, 0.028, 0, 0, 7);
      ctx.fill();
    }
  }
  if (calm > 0.5) {
    ctx.strokeStyle = '#0b1220';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -0.49, 0.06, 0.25, Math.PI - 0.25);
    ctx.stroke();
    // Someone lent it headphones
    ctx.globalAlpha = cl((calm - 0.7) * 4);
    ctx.lineWidth = 0.06;
    ctx.beginPath();
    ctx.arc(0, -0.6, 0.41, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    ctx.lineWidth = 0.028;
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.ellipse(side * 0.41, -0.56, 0.075, 0.13, 0, 0, 7);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}
