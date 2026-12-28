import type { LevelThemeSpec } from '../types';
import { soundEngine } from './sound';
import { hash } from './sceneryKit';
import { Lens } from './lens';
import { shot } from './surface';
import { withAlpha } from './stageBackdrops';

type Ctx = CanvasRenderingContext2D;

const sheet = (w: number, h: number): [HTMLCanvasElement, Ctx | null] => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
};

export type Graphics = 'auto' | 'full' | 'light';
const GRAPHICS_KEY = 'frosti_graphics';
export function graphicsChoice(): Graphics {
  try {
    const v = localStorage.getItem(GRAPHICS_KEY);
    return v === 'full' || v === 'light' ? v : 'auto';
  } catch {
    return 'auto';
  }
}
export function setGraphics(v: Graphics): void {
  try { localStorage.setItem(GRAPHICS_KEY, v); } catch { /* Lasts for this visit only */ }
  Cinema.choose(v);
}

/**
 * The camera lens laid over every game: glow around bright things, light
 * shafts, colour, flakes close to the glass and darker corners. It gives up
 * its costly parts by itself on devices that cannot keep pace.
 */
export class Cinema {
  private small = sheet(300, 169);
  private tiny = sheet(100, 56);
  private flake: HTMLCanvasElement | null = null;
  private flakeHex = '';
  private last = 0;
  private slow = 0;
  private hush = 1;
  /** 3 graphics card, 2 painted light, 1 no glow. Remembered between games. */
  private static quality = graphicsChoice() === 'light' ? 1 : 3;
  private static lens: Lens | null = null;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(private readonly indoors = false) {}

  draw(ctx: Ctx, theme: LevelThemeSpec | undefined, w: number, h: number, t: number): void {
    if (!theme) return;
    this.pace(t);
    // Colour comes back into the world together with the song
    this.hush += (1 - soundEngine.songReturned - this.hush) * 0.04;
    if (Cinema.quality > 2) {
      const lens = (Cinema.lens ??= new Lens(this.calm));
      if (!lens.draw(ctx, theme, w, h, t, this.hush > 0.03 ? this.hush : 0, this.indoors)) Cinema.quality = 2;
    }
    if (Cinema.quality < 3) this.paint(ctx, theme, w, h, t);
    if (Cinema.quality > 0 && !this.calm) {
      ctx.save();
      this.near(ctx, theme, w, h, t);
      ctx.restore();
    }
    shot.sun = null;
    shot.pan = 0;
    shot.rush = 0;
  }

  private paint(ctx: Ctx, theme: LevelThemeSpec, w: number, h: number, t: number): void {
    ctx.save();
    if (Cinema.quality > 1) this.glow(ctx, theme, w, h);
    if (Cinema.quality > 0 && !this.indoors) this.shafts(ctx, theme, w, h, t);
    if (this.hush > 0.03) {
      ctx.globalCompositeOperation = 'saturation';
      ctx.fillStyle = `rgba(128,128,128,${this.hush * 0.55})`;
      ctx.fillRect(0, 0, w, h);
    }
    this.colour(ctx, theme, w, h);
    ctx.restore();
  }

  /** Set while the effects are briefly off to learn whether they are what is slow. */
  private static trial: { was: number; before: number; left: number; time: number; frames: number } | null = null;
  private static settled = graphicsChoice() !== 'auto';

  static choose(v: Graphics): void {
    Cinema.quality = v === 'light' ? 1 : 3;
    Cinema.settled = v !== 'auto';
    Cinema.trial = null;
  }

  private gapNow = 0.016;

  private pace(t: number): void {
    const gap = t - this.last;
    this.last = t;
    if (gap <= 0 || gap > 0.25) return;
    this.gapNow += (gap - this.gapNow) * 0.05;
    const { trial } = Cinema;
    if (trial) {
      trial.left -= gap;
      // The first moments still carry work from before the switch
      if (trial.left < 1.6) {
        trial.time += gap;
        trial.frames += 1;
      }
      if (trial.left > 0) return;
      // Turning them off has to buy a good deal of speed, or they come straight back
      if (trial.time / Math.max(1, trial.frames) > trial.before * 0.8) Cinema.quality = trial.was;
      Cinema.trial = null;
      Cinema.settled = true;
      this.slow = 0;
      return;
    }
    if (Cinema.settled) return;
    this.slow = Math.max(0, this.slow + (gap > 0.038 ? gap : -gap * 0.7));
    if (this.slow > 3 && Cinema.quality > 1) {
      Cinema.trial = { was: Cinema.quality, before: this.gapNow, left: 2, time: 0, frames: 0 };
      Cinema.quality = 1;
    }
  }

  /** Keep only what is bright, soften it by shrinking, then lay it back on top. */
  private glow(ctx: Ctx, theme: LevelThemeSpec, w: number, h: number): void {
    const [a, actx] = this.small;
    const [b, bctx] = this.tiny;
    if (!actx || !bctx) return;
    actx.globalCompositeOperation = 'copy';
    actx.drawImage(ctx.canvas, 0, 0, a.width, a.height);
    actx.globalCompositeOperation = 'multiply';
    actx.drawImage(a, 0, 0);
    if (!theme.isNight) actx.drawImage(a, 0, 0);
    bctx.globalCompositeOperation = 'copy';
    bctx.drawImage(a, 0, 0, b.width, b.height);
    ctx.globalCompositeOperation = 'screen';
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = theme.isNight ? 0.5 : 0.24;
    ctx.drawImage(b, 0, 0, w, h);
    ctx.globalAlpha = theme.isNight ? 0.24 : 0.1;
    ctx.drawImage(b, -w * 0.05, -h * 0.05, w * 1.1, h * 1.1);
    ctx.globalAlpha = 1;
  }

  private shafts(ctx: Ctx, theme: LevelThemeSpec, w: number, h: number, t: number): void {
    ctx.globalCompositeOperation = 'screen';
    const reach = h * 1.25;
    const power = theme.isNight ? 0.1 : 0.17;
    for (let i = 0; i < 4; i++) {
      const sway = Math.sin(t * 0.16 + i * 1.7) * 0.05;
      const x = w * (0.62 + i * 0.12);
      const lean = -w * (0.3 + sway + i * 0.03);
      const wide = w * (0.05 + hash(i, 5) * 0.07);
      const g = ctx.createLinearGradient(x, 0, x + lean * 0.7, reach * 0.8);
      const a = power * (0.65 + 0.35 * Math.sin(t * 0.4 + i * 2.1));
      g.addColorStop(0, withAlpha(theme.sunHex, a));
      g.addColorStop(1, withAlpha(theme.sunHex, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x, -10);
      ctx.lineTo(x + wide * 0.5, -10);
      ctx.lineTo(x + lean + wide * 2, reach);
      ctx.lineTo(x + lean, reach);
      ctx.fill();
    }
  }

  private colour(ctx: Ctx, theme: LevelThemeSpec, w: number, h: number): void {
    ctx.globalCompositeOperation = 'soft-light';
    const tone = ctx.createLinearGradient(0, 0, 0, h);
    tone.addColorStop(0, withAlpha(theme.skyTopHex, theme.isNight ? 0.4 : 0.14));
    tone.addColorStop(0.55, withAlpha(theme.sunHex, theme.isNight ? 0.16 : 0.26));
    tone.addColorStop(1, withAlpha(theme.skyTopHex, theme.isNight ? 0.45 : 0.22));
    ctx.fillStyle = tone;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    const edge = ctx.createRadialGradient(w / 2, h * 0.54, h * 0.5, w / 2, h * 0.54, w * 0.66);
    edge.addColorStop(0, 'rgba(3,8,20,0)');
    edge.addColorStop(1, `rgba(3,8,20,${theme.isNight ? 0.5 : 0.34})`);
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, w, h);
  }

  /** Out-of-focus flakes, embers or dust that pass right by the lens. */
  private near(ctx: Ctx, theme: LevelThemeSpec, w: number, h: number, t: number): void {
    if (this.indoors) return;
    if (this.flakeHex !== theme.particleHex) {
      const [c, cctx] = sheet(64, 64);
      if (!cctx) return;
      const g = cctx.createRadialGradient(32, 32, 2, 32, 32, 32);
      g.addColorStop(0, withAlpha(theme.particleHex, 0.9));
      g.addColorStop(0.45, withAlpha(theme.particleHex, 0.45));
      g.addColorStop(1, withAlpha(theme.particleHex, 0));
      cctx.fillStyle = g;
      cctx.fillRect(0, 0, 64, 64);
      this.flake = c;
      this.flakeHex = theme.particleHex;
    }
    const rise = theme.id === 'volcanic_vents' || theme.id === 'ice_cave_tunnel';
    const storm = theme.id === 'blizzard_night' || theme.id === 'storm_canyon';
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 11; i++) {
      const size = 20 + hash(i, 11) * 46;
      const vy = (rise ? -46 : theme.id === 'orbital_space' ? 6 : 74) * (0.6 + size / 60);
      const vx = (storm ? -330 : -58) * (0.6 + size / 70);
      const x = ((((hash(i, 12) * w + t * vx + Math.sin(t * 0.8 + i) * 30) % (w + 160)) + w + 160) % (w + 160)) - 80;
      const y = ((((hash(i, 13) * h + t * vy) % (h + 160)) + h + 160) % (h + 160)) - 80;
      ctx.globalAlpha = 0.13 + hash(i, 14) * 0.15;
      ctx.drawImage(this.flake!, x, y, size, size);
    }
    // Fine flakes further off, each on its own drift
    const drift = rise ? -34 : theme.id === 'orbital_space' ? 0 : 52;
    for (let i = 0; i < 38; i++) {
      const size = 3 + hash(i, 21) * 6;
      const x = ((((hash(i, 22) * w + t * (storm ? -260 : -26) * (0.5 + size / 8) + Math.sin(t * (0.5 + hash(i, 25)) + i * 2) * 22) % w) + w) % w);
      const y = ((((hash(i, 23) * h + t * drift * (0.5 + size / 8)) % h) + h) % h);
      ctx.globalAlpha = 0.3 + 0.4 * Math.abs(Math.sin(t * 1.4 + i));
      ctx.drawImage(this.flake!, x, y, size, size);
    }
    ctx.globalAlpha = 1;
  }
}
