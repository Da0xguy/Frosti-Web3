import { soundEngine } from './sound';
import { withAlpha } from './stageBackdrops';

/** Where the boss is on the 1200 x 675 picture, and what it is up to. */
export interface BossView {
  x: number;
  y: number;
  /** Rough size, for the spotlight and the warning mark. */
  r: number;
  name: string;
  title: string;
  accentHex: string;
  /** 0 = nothing coming, up to 1 = the blow lands now. */
  tell: number;
  /** On screen and close enough for its entrance. */
  ready: boolean;
  dead: boolean;
  /** Hurt enough, and near enough, for a finishing move. */
  low?: boolean;
  /** The game draws its own warning over the boss. */
  marked?: boolean;
}

const ENTER = 2.4;
const FALL = 1.7;
const ease = (v: number): number => 1 - (1 - Math.min(1, Math.max(0, v))) ** 3;

/** Entrance, attack warnings and the slow-motion last hit, the same for every boss in every game. */
export class BossShow {
  private state: 'wait' | 'enter' | 'fight' | 'fall' | 'over' = 'wait';
  private t = 0;
  private at = { x: 600, y: 330, r: 90 };
  private boss: BossView | null = null;
  private warned = false;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** The world and the readouts step aside for the entrance. */
  get entering(): boolean {
    return this.state === 'enter';
  }

  /** Entrance or last hit: nothing else should be written on the picture. */
  get staged(): boolean {
    return this.state === 'enter' || (this.state === 'fall' && this.t < 1.2);
  }

  get met(): boolean {
    return this.state !== 'wait';
  }

  reset(): void {
    this.state = 'wait';
    this.boss = null;
    this.warned = false;
  }

  skip(): void {
    if (this.state === 'enter' && this.t > 0.5) this.t = Math.max(this.t, ENTER - 0.25);
  }

  /** Returns how fast the game should run: 0 frozen, 1 normal. */
  update(dt: number, view: BossView | null): number {
    this.t += dt;
    if (view) {
      this.boss = view;
      this.at = { x: Math.min(1080, Math.max(120, view.x)), y: Math.min(560, Math.max(130, view.y)), r: view.r };
    }
    // Endless runs bring another one later
    if (this.state === 'over' && view && !view.dead) this.state = 'wait';
    if (this.state === 'wait' && view?.ready && !view.dead) {
      this.state = 'enter';
      this.t = 0;
      soundEngine.bossMusic();
      soundEngine.playGrowl();
      soundEngine.playSlam();
    } else if (this.state === 'enter' && this.t >= ENTER) this.state = 'fight';
    else if (this.state === 'fight') {
      if (!view || view.dead) {
        this.state = 'fall';
        this.t = 0;
        soundEngine.playExplosion();
        soundEngine.playIceShatter();
      } else if (view.tell > 0 && !this.warned) soundEngine.playWarning();
      this.warned = (view?.tell ?? 0) > 0;
    } else if (this.state === 'fall' && this.t >= FALL) this.state = 'over';

    if (this.state === 'enter') return 0;
    if (this.state === 'fall') return this.t < 1.05 ? 0.14 : 0.14 + 0.86 * ease((this.t - 1.05) / 0.65);
    return 1;
  }

  /** Leans the camera towards the boss. Call before the game draws. */
  frame(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    if (this.calm) return;
    let lean = 0;
    if (this.state === 'enter') lean = 0.42 * ease(this.t / 0.6) * (1 - ease((this.t - ENTER + 0.35) / 0.35));
    if (this.state === 'fall') lean = 0.3 * ease(this.t / 0.18) * (1 - ease((this.t - 1.05) / 0.65));
    if (lean <= 0) return;
    const z = 1 + lean;
    // Keep the boss where it is, pulled a little to the middle, without showing past the edges
    const pull = lean / 0.42;
    const cx = this.at.x + (w * 0.5 - this.at.x) * 0.45 * pull;
    const cy = this.at.y + (h * 0.42 - this.at.y) * 0.45 * pull;
    ctx.translate(Math.min(0, Math.max(w - w * z, cx - this.at.x * z)), Math.min(0, Math.max(h - h * z, cy - this.at.y * z)));
    ctx.scale(z, z);
  }

  overlay(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    if (this.state === 'enter') this.entrance(ctx, w, h);
    else if (this.state === 'fall') this.fall(ctx, w, h);
    else if (this.state === 'fight' && this.boss && this.boss.tell > 0) this.warn(ctx, w, h, t, this.boss);
  }

  private entrance(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const { name = '', title = '', accentHex = '#f43f5e' } = this.boss ?? {};
    const out = ease((this.t - ENTER + 0.3) / 0.3);
    const on = ease(this.t / 0.4) * (1 - out);
    ctx.save();
    const dark = ctx.createLinearGradient(0, h * 0.4, 0, h);
    dark.addColorStop(0, 'rgba(3,8,20,0)');
    dark.addColorStop(1, `rgba(3,8,20,${0.85 * on})`);
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, 62 * on);
    ctx.fillRect(0, h - 62 * on, w, 62 * on);

    // The name slams in over a slash of the boss's colour
    const slam = ease((this.t - 0.35) / 0.28);
    if (slam > 0) {
      // Keep the name off the boss
      const y = h * (this.at.y > h * 0.64 ? 0.24 : 0.74);
      ctx.globalAlpha = slam * (1 - out);
      ctx.fillStyle = withAlpha(accentHex, 0.92);
      const wide = w * 1.1 * slam;
      ctx.beginPath();
      ctx.moveTo(-40, y + 34);
      ctx.lineTo(wide, y - 4);
      ctx.lineTo(wide, y + 6);
      ctx.lineTo(-40, y + 48);
      ctx.fill();
      ctx.translate(w / 2, y);
      const pop = 1 + (1 - slam) * 1.4;
      ctx.scale(pop, pop);
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      let size = 78;
      do {
        size -= 4;
        ctx.font = `700 ${size}px "Pixel Forge", Oxanium, sans-serif`;
      } while (size > 34 && ctx.measureText(name).width > w * 0.86);
      ctx.lineWidth = 14;
      ctx.strokeStyle = '#030814';
      ctx.strokeText(name, 0, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(name, 0, 0);
      const late = ease((this.t - 0.75) / 0.3);
      ctx.globalAlpha = late * (1 - out);
      ctx.font = '700 25px Oxanium, sans-serif';
      ctx.lineWidth = 7;
      ctx.strokeText(title, 0, 78);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillText(title, 0, 78);
    }
    ctx.restore();
    if (this.t > 0.35 && this.t < 0.5 && !this.calm) {
      ctx.fillStyle = `rgba(255,255,255,${0.5 * (1 - (this.t - 0.35) / 0.15)})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  private fall(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const { x, y } = this.at;
    const fade = 1 - ease((this.t - 0.9) / 0.6);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createRadialGradient(x, y, 10, x, y, 620);
    g.addColorStop(0, `rgba(255,255,255,${0.75 * fade})`);
    g.addColorStop(0.25, withAlpha(this.boss?.accentHex ?? '#fde047', 0.4 * fade));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Light bursting out through the cracks
    if (!this.calm) {
      ctx.fillStyle = `rgba(255,250,220,${0.36 * fade})`;
      for (let i = 0; i < 14; i++) {
        const a = i * 2.399 + this.t * 0.25;
        const len = 900 * ease(this.t / 0.5);
        const half = 0.014 + (i % 4) * 0.009;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a - half) * len, y + Math.sin(a - half) * len);
        ctx.lineTo(x + Math.cos(a + half) * len, y + Math.sin(a + half) * len);
        ctx.fill();
      }
    }
    ctx.restore();
    if (this.t < 0.16) {
      ctx.fillStyle = `rgba(255,255,255,${(this.calm ? 0.25 : 0.7) * (1 - this.t / 0.16)})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  /** A red rim and a closing ring say that something big is on its way. */
  private warn(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, b: BossView): void {
    ctx.save();
    const a = this.calm ? 0.28 : 0.22 + Math.abs(Math.sin(t * 13)) * 0.2;
    const rim = ctx.createRadialGradient(w / 2, h / 2, h * 0.52, w / 2, h / 2, w * 0.62);
    rim.addColorStop(0, 'rgba(244,63,94,0)');
    rim.addColorStop(1, `rgba(244,63,94,${a})`);
    ctx.fillStyle = rim;
    ctx.fillRect(0, 0, w, h);
    if (!b.marked && b.x > -40 && b.x < w + 40) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * (1.9 - 0.8 * Math.min(1, b.tell)), 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = '800 44px Oxanium, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 9;
      ctx.strokeStyle = '#7c2d12';
      const top = Math.max(150, b.y - b.r - 22);
      ctx.strokeText('!', b.x, top);
      ctx.fillStyle = '#fde047';
      ctx.fillText('!', b.x, top);
    }
    ctx.restore();
  }
}
