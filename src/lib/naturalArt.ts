import type { LevelThemeSpec } from '../types';

/** Rock, snow, cloud and moon surfaces grown from noise. Each is painted once per world and then stamped. */

type Rgb = [number, number, number];
type Ctx = CanvasRenderingContext2D;
const N = 512;
const M = N - 1;

const rgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const cl = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const step = (a: number, b: number, v: number): number => {
  const k = cl((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};

/** Repeating noise, 512 across. `ridged` folds it into crests and gullies. */
function field(ridged: boolean, salt: number): Float32Array {
  const out = new Float32Array(N * N);
  let amp = 1;
  let total = 0;
  for (let cells = 4; cells <= 128; cells *= 2) {
    const grid = new Float32Array(cells * cells);
    for (let i = 0; i < grid.length; i++) {
      const s = Math.sin(i * 12.9898 + cells * 78.233 + salt * 37.7) * 43758.5453;
      grid[i] = s - Math.floor(s);
    }
    const size = N / cells;
    for (let y = 0; y < N; y++) {
      const gy = Math.floor(y / size);
      const v = (y / size - gy) ** 2 * (3 - 2 * (y / size - gy));
      const r0 = gy * cells;
      const r1 = ((gy + 1) % cells) * cells;
      for (let x = 0; x < N; x++) {
        const gx = Math.floor(x / size);
        const f = x / size - gx;
        const u = f * f * (3 - 2 * f);
        const gx1 = (gx + 1) % cells;
        const a = grid[r0 + gx] + (grid[r0 + gx1] - grid[r0 + gx]) * u;
        const b = grid[r1 + gx] + (grid[r1 + gx1] - grid[r1 + gx]) * u;
        const n = a + (b - a) * v;
        out[y * N + x] += amp * (ridged ? (1 - Math.abs(n * 2 - 1)) ** 1.6 : n);
      }
    }
    total += amp;
    amp *= 0.52;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

let crestMap: Float32Array | null = null;
let softMap: Float32Array | null = null;
const crest = (): Float32Array => (crestMap ??= field(true, 1));
const soft = (): Float32Array => (softMap ??= field(false, 2));

const kept = new Map<string, HTMLCanvasElement>();
function once(key: string, w: number, h: number, paint: (c: Ctx, w: number, h: number) => void): HTMLCanvasElement {
  let el = kept.get(key);
  if (el) return el;
  el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  paint(el.getContext('2d')!, w, h);
  kept.set(key, el);
  return el;
}

/** How much snow lies on the peaks. */
const SNOW: Record<string, number> = {
  dawn_village: 0.95, blizzard_night: 1, aurora_ridge: 0.8, ice_cave_tunnel: 0.35, frozen_lake: 1.05, volcanic_vents: 0, storm_canyon: 0.5,
  neon_arcade: 0.55, orbital_space: 0.12, monarch_citadel: 0.3,
};

/** A repeating mountain range, lit from the sun's side. `near` picks the closer, lower and darker one. */
export function mountains(theme: LevelThemeSpec, near: boolean): HTMLCanvasElement {
  return once(`range:${theme.id}:${near}`, 1024, 256, (c, w, h) => {
    const map = crest();
    const img = c.createImageData(w, h);
    const px = img.data;
    const fog = rgb(theme.fogHex);
    const sky = rgb(theme.skyBotHex);
    const sun = rgb(theme.sunHex);
    const air = mix(sky, fog, near ? 0.72 : 0.42);
    const rock = mix(mix(fog, [44, 48, 60], 0.45), [8, 12, 22], near ? 0.35 : 0.1);
    const rockLit = mix(mix(rock, sun, 0.42), [150, 146, 146], 0.2);
    const night = theme.isNight ? 0.34 : 0;
    const snowLit = mix(mix([250, 252, 255], sun, 0.22), rgb(theme.skyTopHex), night);
    const snowDark = mix(mix(rgb(theme.skyTopHex), [122, 150, 196], 0.55), fog, theme.isNight ? 0.35 : 0.1);
    const snow = SNOW[theme.id] ?? 0.9;
    const layers = near ? 2 : 3;
    // Front to back, so nothing hidden is ever worked out
    for (let k = layers - 1; k >= 0; k--) {
      const depth = k / layers;
      const row = 31 + k * 97 + (near ? 211 : 0);
      const far = (1 - depth) * (near ? 0.42 : 0.5);
      for (let x = 0; x < w; x++) {
        // Broad massifs with jagged crests on top
        const u = x >> 1;
        const big = map[(row & M) * N + u];
        const mid = map[((row + 60) & M) * N + ((x + k * 90) & M)];
        const tiny = map[((row + 130) & M) * N + ((x * 4) & M)];
        const tall = cl((big - 0.3) * 1.65) * 0.72 + mid * 0.24 + tiny * 0.09;
        const top = h * (0.98 - tall * (0.96 - depth * 0.42));
        for (let y = Math.max(0, Math.floor(top)); y < h; y++) {
          const i = (y * w + x) * 4;
          const over = px[i + 3] / 255;
          if (over === 1) break;
          const d = y - top;
          const sx = (x * 2 + Math.round(d * 0.7) + k * 133) & M;
          const sy = (y + k * 71 + (near ? 40 : 0)) & M;
          const at = map[sy * N + sx];
          const slope = map[((sy - 3) & M) * N + ((sx + 5) & M)] - map[((sy + 3) & M) * N + ((sx - 5) & M)];
          const lit = cl(0.5 + slope * 3.4);
          const high = 1 - (y - h * 0.05) / (h * 0.95);
          const cover = step(0.42, 0.62, high * 0.75 * snow + at * 0.42 + (d < 5 ? 0.12 : 0) - Math.abs(slope) * 0.5) * cl(snow * 1.6);
          let col = mix(rock, rockLit, lit * lit);
          col = mix(col, mix(snowDark, snowLit, step(0.28, 0.72, lit)), cover);
          const haze = cl(far + step(0.35, 1, y / h) * (0.88 - far));
          col = mix(col, air, haze);
          const edge = (d < 0 ? 1 + d : 1) * (1 - over);
          const a = edge + over;
          for (let q = 0; q < 3; q++) px[i + q] = (col[q] * edge + px[i + q] * over) / (a || 1);
          px[i + 3] = a * 255;
        }
      }
    }
    c.putImageData(img, 0, 0);
  });
}

/** The haze the foot of the mountains fades into. */
export const valley = (theme: LevelThemeSpec, near: boolean): string => {
  const c = mix(rgb(theme.skyBotHex), rgb(theme.fogHex), near ? 0.72 : 0.42);
  return `rgb(${c.map(Math.round).join(',')})`;
};

/** A repeating bank of cloud, bright on top and shaded beneath. */
export function cloudBank(theme: LevelThemeSpec): HTMLCanvasElement {
  return once(`cloud:${theme.id}`, 1024, 256, (c, w, h) => {
    const map = soft();
    const img = c.createImageData(w, h);
    const px = img.data;
    const ash = theme.id === 'volcanic_vents';
    const lit = ash ? mix(rgb(theme.accentHex), [60, 30, 26], 0.45) : mix(mix(rgb(theme.sunHex), [255, 255, 255], 0.55), rgb(theme.skyTopHex), theme.isNight ? 0.6 : 0);
    const dark = ash ? ([30, 16, 16] as Rgb) : mix(rgb(theme.skyBotHex), rgb(theme.fogHex), theme.isNight ? 0.85 : 0.5);
    const cut = theme.id === 'storm_canyon' || ash ? 0.42 : theme.id === 'blizzard_night' ? 0.46 : 0.51;
    const at = (x: number, y: number) => map[(y & M) * N + (x & M)] * 0.72 + map[((y * 2 + 90) & M) * N + ((x * 2 + 40) & M)] * 0.28;
    for (let y = 0; y < h; y++) {
      const band = Math.sin((y / h) * Math.PI) ** 0.7;
      for (let x = 0; x < w; x++) {
        const v = at(x * 2, y * 2);
        const thick = step(cut, cut + 0.17, v * (0.55 + band * 0.5));
        if (thick <= 0) continue;
        const shade = cl(0.62 + (v - at(x * 2 + 8, y * 2 - 16)) * 4.5 - thick * 0.22);
        const col = mix(dark, lit, shade);
        const i = (y * w + x) * 4;
        px[i] = col[0];
        px[i + 1] = col[1];
        px[i + 2] = col[2];
        px[i + 3] = thick * 235 * step(0, 0.16, y / h) * step(0, 0.2, 1 - y / h);
      }
    }
    c.putImageData(img, 0, 0);
  });
}

/** Light and shade only, to lay over any flat colour: broken stone, or a fine grain. */
export function surface(kind: 'stone' | 'grain'): HTMLCanvasElement {
  return once(`surface:${kind}`, 256, 256, (c, w, h) => {
    const map = kind === 'stone' ? crest() : soft();
    const k = kind === 'stone' ? 2 : 6;
    const img = c.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const sx = x * k;
        const sy = y * k;
        const at = (dx: number, dy: number) => map[((sy + dy) & M) * N + ((sx + dx) & M)];
        const here = at(0, 0);
        let v: number;
        if (kind === 'stone') {
          // Which way each point faces, from the lie of the noise at two sizes, lit from the upper right
          const nx = (at(-3, 0) - at(3, 0)) * 5 + (at(-1, 0) - at(1, 0)) * 4;
          const ny = (at(0, -3) - at(0, 3)) * 5 + (at(0, -1) - at(0, 1)) * 4;
          const long = Math.hypot(nx, ny, 1);
          const face = (nx * 0.52 - ny * 0.62 + 0.59) / long;
          // Hollows see less of the sky than the ground around them
          const around = (at(9, 0) + at(-9, 0) + at(0, 9) + at(0, -9) + at(6, 6) + at(-6, 6) + at(6, -6) + at(-6, -6)) / 8;
          v = (face - 0.56) * 0.95 - cl(around - here) * 1.7 - cl(0.36 - here) + (face > 0.93 ? (face - 0.93) * 5 : 0);
        } else {
          v = (at(4, -3) - at(-4, 3)) * 1.5;
        }
        const i = (y * w + x) * 4;
        const tone = v > 0 ? 255 : 4;
        img.data[i] = tone;
        img.data[i + 1] = tone;
        img.data[i + 2] = v > 0 ? 255 : 14;
        img.data[i + 3] = Math.min(150, Math.abs(v) * (v > 0 ? 190 : 300));
      }
    }
    c.putImageData(img, 0, 0);
  });
}

const patterns = new WeakMap<Ctx, Record<string, CanvasPattern | null>>();
/** Lays stone over the path that was just filled. */
export function textureFill(ctx: Ctx, strength = 1, kind: 'stone' | 'grain' = 'stone'): void {
  let set = patterns.get(ctx);
  if (!set) patterns.set(ctx, (set = {}));
  const p = (set[kind] ??= ctx.createPattern(surface(kind), 'repeat'));
  if (!p) return;
  const was = ctx.globalAlpha;
  ctx.globalAlpha = was * strength;
  ctx.fillStyle = p;
  ctx.fill();
  ctx.globalAlpha = was;
}

/** A round world with real ground on it. `bands` turns it into a gas giant. */
export function globe(key: string, light: string, dark: string, bands: boolean): HTMLCanvasElement {
  return once(`globe:${key}`, 288, 288, (c, w) => {
    const map = bands ? soft() : crest();
    const img = c.createImageData(w, w);
    const a = rgb(light);
    const b = rgb(dark);
    const r = w / 2 - 2;
    for (let y = 0; y < w; y++) {
      for (let x = 0; x < w; x++) {
        const nx = (x - w / 2) / r;
        const ny = (y - w / 2) / r;
        const d = nx * nx + ny * ny;
        if (d > 1.02) continue;
        const nz = Math.sqrt(Math.max(0, 1 - d));
        // Bend the surface around the ball
        const u = Math.round((Math.atan2(nx, nz + 0.001) / Math.PI) * 300 + 260);
        const v = Math.round(Math.asin(cl((ny + 1) / 2) * 2 - 1) * 150 + 240);
        const ground = bands
          ? 0.5 + 0.5 * Math.sin(v * 0.11 + map[((v * 2) & M) * N + (u & M)] * 9)
          : map[(v & M) * N + (u & M)] * 0.75 + map[((v * 3) & M) * N + ((u * 3) & M)] * 0.35;
        const sun = cl(-nx * 0.52 - ny * 0.5 + nz * 0.72 + 0.12);
        const col = mix(b, a, cl(0.25 + ground * 0.85));
        const shade = 0.07 + sun * 1.02;
        const i = (y * w + x) * 4;
        for (let q = 0; q < 3; q++) img.data[i + q] = Math.min(255, col[q] * shade + 34 * (1 - nz) ** 3 * sun);
        img.data[i + 3] = 255 * cl((1.0 - Math.sqrt(d)) * r + 0.5);
      }
    }
    c.putImageData(img, 0, 0);
  });
}

/** Coloured gas and dust for the space sky. */
export function nebula(theme: LevelThemeSpec): HTMLCanvasElement {
  return once(`nebula:${theme.id}`, 600, 338, (c, w, h) => {
    const map = soft();
    const veins = crest();
    const img = c.createImageData(w, h);
    const a = rgb(theme.accentHex);
    const b = rgb(theme.ambientHex);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const lean = y - h * 0.42 - (x - w / 2) * 0.2;
        const belt = Math.exp(-((lean / (h * 0.34)) ** 2));
        const gas = map[((y * 1.2) & M) * N + (x & M)];
        const dust = veins[((y + 77) & M) * N + ((x + 40) & M)];
        const v = cl((gas - 0.36) * 2.6) * belt;
        const col = mix(a, b, cl((map[((y + 200) & M) * N + ((x + 120) & M)] - 0.35) * 2.8));
        const i = (y * w + x) * 4;
        const hot = v * v * 0.55;
        for (let q = 0; q < 3; q++) img.data[i + q] = col[q] + (255 - col[q]) * hot;
        img.data[i + 3] = 215 * v * (1 - step(0.5, 0.75, dust) * 0.72);
      }
    }
    c.putImageData(img, 0, 0);
  });
}

/** Gives a painted piece weight: light from the sun's side, texture, and shade where it meets the ground. */
export function weather(el: HTMLCanvasElement, stone: boolean): void {
  const over = document.createElement('canvas');
  over.width = el.width;
  over.height = el.height;
  const o = over.getContext('2d')!;
  o.drawImage(el, 0, 0);
  o.globalCompositeOperation = 'source-in';
  const p = o.createPattern(surface(stone ? 'stone' : 'grain'), 'repeat')!;
  o.fillStyle = p;
  o.fillRect(0, 0, el.width, el.height);
  const c = el.getContext('2d')!;
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = stone ? 0.95 : 0.6;
  c.drawImage(over, 0, 0);
  o.globalCompositeOperation = 'source-over';
  o.clearRect(0, 0, el.width, el.height);
  o.drawImage(el, 0, 0);
  o.globalCompositeOperation = 'source-in';
  const g = o.createLinearGradient(el.width * 0.85, 0, el.width * 0.15, el.height);
  g.addColorStop(0, 'rgba(255,240,214,0.2)');
  g.addColorStop(0.45, 'rgba(255,240,214,0)');
  g.addColorStop(1, 'rgba(6,12,30,0.42)');
  o.fillStyle = g;
  o.fillRect(0, 0, el.width, el.height);
  c.globalAlpha = 1;
  c.drawImage(over, 0, 0);
  c.restore();
}

/** Lays texture over a plain box. `shift` slides it along with moving ground. */
export function textureRect(ctx: Ctx, x: number, y: number, w: number, h: number, strength = 1, kind: 'stone' | 'grain' = 'stone', shift = 0): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.translate(-(shift % 256), 0);
  textureFill(ctx, strength, kind);
  ctx.restore();
}
