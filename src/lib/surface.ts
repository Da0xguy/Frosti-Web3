import type { LevelThemeSpec } from '../types';

type Ctx = CanvasRenderingContext2D;

/** What the games tell the camera about the frame being drawn. Positions run 0..1 across the picture. */
export const shot = {
  sun: null as { x: number; y: number } | null,
  /** Sideways speed, -1..1. */
  pan: 0,
  /** Forward speed, 0..1, and the point the road runs to. */
  rush: 0,
  eye: { x: 0.5, y: 0.4 },
};

export function placeSun(ctx: Ctx, x: number, y: number): void {
  const m = ctx.getTransform();
  shot.sun = { x: (m.a * x + m.c * y + m.e) / ctx.canvas.width, y: (m.b * x + m.d * y + m.f) / ctx.canvas.height };
}

const SHINE: Record<string, number> = {
  frozen_lake: 0.5, ice_cave_tunnel: 0.42, aurora_ridge: 0.34, neon_arcade: 0.46, orbital_space: 0.32, storm_canyon: 0.36, blizzard_night: 0.26, volcanic_vents: 0.22,
};
/** How strongly the ground of a world mirrors what stands on it. */
export const shine = (theme: LevelThemeSpec): number => SHINE[theme.id] ?? 0.22;

let copy: HTMLCanvasElement | null = null;
function snapshot(from: HTMLCanvasElement): HTMLCanvasElement | null {
  copy ??= document.createElement('canvas');
  if (copy.width !== 600) {
    copy.width = 600;
    copy.height = 338;
  }
  const c = copy.getContext('2d');
  if (!c) return null;
  c.globalCompositeOperation = 'copy';
  c.drawImage(from, 0, 0, 600, 338);
  return copy;
}

const ROWS = 9;
const ROW = 8;
/** Mirrors whatever stands on each floor into the floor itself, fading with depth. */
export function mirrorFloors(ctx: Ctx, floors: { x: number; w: number; y: number }[], strength: number, t: number): void {
  const m = ctx.getTransform();
  const { width, height } = ctx.canvas;
  const kx = 600 / width;
  const ky = 338 / height;
  const seen = floors.filter((f) => m.d * f.y + m.f < height && m.d * f.y + m.f > height * 0.2);
  if (!seen.length) return;
  const img = snapshot(ctx.canvas);
  if (!img) return;
  ctx.save();
  for (const f of seen) {
    const x0 = Math.max(f.x, -m.e / m.a);
    const x1 = Math.min(f.x + f.w, (width - m.e) / m.a);
    if (x1 - x0 < 4) continue;
    for (let i = 0; i < ROWS; i++) {
      const sway = Math.sin(t * 1.7 + i * 1.3) * i * 0.35;
      ctx.globalAlpha = strength * (1 - i / ROWS) ** 1.4;
      ctx.save();
      ctx.translate(0, f.y + i * ROW);
      ctx.scale(1, -1);
      ctx.drawImage(
        img,
        (m.a * x0 + m.e) * kx, (m.d * (f.y - (i + 1) * ROW * 1.6) + m.f) * ky, (x1 - x0) * m.a * kx, ROW * 1.6 * m.d * ky,
        x0 + sway, -ROW, x1 - x0, ROW
      );
      ctx.restore();
    }
  }
  ctx.restore();
}

/** The scenery so far, turned upside down about the horizon, as a paint for wet or icy road. */
export function skyMirror(ctx: Ctx, horizon: number, viewW: number): CanvasPattern | null {
  const img = snapshot(ctx.canvas);
  const p = img && ctx.createPattern(img, 'repeat-x');
  if (!p) return null;
  const m = ctx.getTransform();
  const scale = viewW / 600;
  // Pattern space is the picture; undo the camera's lean only roughly, the ripples hide it
  const top = (m.d * horizon + m.f) / ctx.canvas.height * 338 * scale;
  p.setTransform(new DOMMatrix([scale, 0, 0, -scale, 0, horizon + top]));
  return p;
}
