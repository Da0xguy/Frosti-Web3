import type { Ender } from './comboEnders';

type Ctx = CanvasRenderingContext2D;

interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; kind: 'spark' | 'puff' | 'shard' | 'shell'; spin: number }
interface Slash { x: number; y: number; follow?: () => [number, number]; facing: number; step: number; reach: number; color: string; age: number; dur: number }
interface Flash { x: number; y: number; angle: number; size: number; color: string; age: number }
interface Ring { x: number; y: number; radius: number; color: string; age: number; dur: number }
interface Label { x: number; y: number; text: string; color: string; age: number; size: number }

/** Sweep of each blade move, measured from straight ahead; negative is up. */
const SWEEPS: Record<number, [number, number]> = {
  1: [-1.9, 0.85],
  2: [1.05, -1.75],
  3: [-2.7, 1.25],
  4: [-Math.PI, Math.PI],
};

const fadeOut = (p: number) => 1 - p * p;

/** Everything a strike leaves behind: blade trails, muzzle flashes, sparks, casings and damage numbers. */
export class StrikeFx {
  shake = 0;
  private sparks: Spark[] = [];
  private slashes: Slash[] = [];
  private flashes: Flash[] = [];
  private rings: Ring[] = [];
  private labels: Label[] = [];
  private enders: { move: Ender; x: number; y: number; facing: number; color: string; age: number }[] = [];

  clear(): void {
    this.sparks = [];
    this.slashes = [];
    this.flashes = [];
    this.rings = [];
    this.labels = [];
    this.enders = [];
    this.shake = 0;
  }

  /** Crescent that trails the blade. Step 4 is a full spin. */
  slash(x: number, y: number, facing: number, step: number, color: string, reach = 92, follow?: () => [number, number]): void {
    this.slashes.push({ x, y, facing, step, color, reach, follow, age: 0, dur: step === 4 ? 0.26 : 0.2 + step * 0.015 });
  }

  /** The burst a hero's combo ender leaves on the spot. */
  ender(move: Ender, x: number, y: number, facing: number, color: string): void {
    this.enders.push({ move, x, y, facing, color, age: 0 });
  }

  /** Flash at the barrel, a puff of smoke and an ejected casing. */
  muzzle(x: number, y: number, angle: number, color: string, size = 1): void {
    this.flashes.push({ x, y, angle, size, color, age: 0 });
    for (let i = 0; i < 4; i++) {
      const a = angle + (Math.random() - 0.5) * 0.7;
      const v = 90 + Math.random() * 190;
      this.add('puff', x, y, Math.cos(a) * v, Math.sin(a) * v - 20, 0.22 + Math.random() * 0.16, 4 * size, 'rgba(226,232,240,0.5)');
    }
    const back = Math.cos(angle) >= 0 ? -1 : 1;
    this.add('shell', x + back * 14, y - 3, back * (70 + Math.random() * 60), -190 - Math.random() * 80, 0.7, 3.4, '#fbbf24');
  }

  /** Impact spray thrown along the direction of the blow. */
  impact(x: number, y: number, dir: number, color: string, power = 1): void {
    const n = Math.round(7 + power * 7);
    for (let i = 0; i < n; i++) {
      const a = (Math.random() - 0.5) * 1.7;
      const v = (170 + Math.random() * 330) * (0.7 + power * 0.4);
      this.add('spark', x, y, Math.cos(a) * v * dir, Math.sin(a) * v - 60, 0.16 + Math.random() * 0.24, 1.6 + Math.random() * 1.8, i % 3 ? color : '#ffffff');
    }
    this.rings.push({ x, y, radius: 22 + power * 18, color, age: 0, dur: 0.18 });
    this.shake = Math.max(this.shake, 3 + power * 5);
  }

  shards(x: number, y: number, color: string, count = 10, speed = 240): void {
    for (let i = 0; i < count; i++) {
      const a = -Math.PI * Math.random();
      const v = speed * (0.4 + Math.random() * 0.8);
      this.add('shard', x, y, Math.cos(a) * v, Math.sin(a) * v, 0.45 + Math.random() * 0.4, 3 + Math.random() * 5, color);
    }
  }

  dust(x: number, y: number, count: number, color: string, push = 0): void {
    for (let i = 0; i < count; i++) {
      this.add('puff', x + (Math.random() - 0.5) * 18, y, push + (Math.random() - 0.5) * 90, -14 - Math.random() * 60, 0.3 + Math.random() * 0.35, 3 + Math.random() * 5, color);
    }
  }

  ring(x: number, y: number, radius: number, color: string, dur = 0.4): void {
    this.rings.push({ x, y, radius, color, age: 0, dur });
  }

  label(x: number, y: number, text: string, color: string, size = 18): void {
    if (this.labels.length > 14) this.labels.shift();
    this.labels.push({ x: x + (Math.random() - 0.5) * 16, y, text, color, size, age: 0 });
  }

  update(dt: number): void {
    this.shake = Math.max(0, this.shake - dt * 34);
    for (const s of this.sparks) {
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.spin += dt * 14;
      if (s.kind === 'puff') {
        s.vx *= 1 - 3.4 * dt;
        s.vy *= 1 - 2.4 * dt;
      } else {
        s.vy += (s.kind === 'spark' ? 560 : 980) * dt;
      }
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);
    for (const list of [this.slashes, this.flashes, this.rings, this.labels, this.enders]) for (const e of list) e.age += dt;
    this.slashes = this.slashes.filter((s) => s.age < s.dur);
    this.flashes = this.flashes.filter((f) => f.age < 0.075);
    this.rings = this.rings.filter((r) => r.age < r.dur);
    this.labels = this.labels.filter((l) => l.age < 0.75);
    this.enders = this.enders.filter((e) => e.age < 0.5);
  }

  /** Draws in world space; `mirrored` keeps text readable when the world is flipped. */
  draw(ctx: Ctx, mirrored = false): void {
    ctx.save();
    ctx.lineCap = 'round';
    for (const s of this.sparks) {
      const k = Math.max(0, s.life / s.max);
      ctx.globalAlpha = s.kind === 'puff' ? k * 0.7 : Math.min(1, k * 1.8);
      ctx.fillStyle = s.color;
      if (s.kind === 'spark') {
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.size * k + 0.6;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - s.vx * 0.032, s.y - s.vy * 0.032);
        ctx.stroke();
      } else if (s.kind === 'puff') {
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * (1.7 - k * 0.8), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.spin);
        if (s.kind === 'shell') ctx.fillRect(-s.size, -s.size * 0.4, s.size * 2, s.size * 0.8);
        else {
          ctx.beginPath();
          ctx.moveTo(-s.size, s.size * 0.5);
          ctx.lineTo(0, -s.size);
          ctx.lineTo(s.size * 0.8, s.size * 0.6);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    for (const r of this.rings) {
      const p = r.age / r.dur;
      ctx.globalAlpha = fadeOut(p) * 0.9;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 1 + (1 - p) * 6;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius * (0.3 + 0.7 * Math.sqrt(p)), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const s of this.slashes) this.drawSlash(ctx, s);
    for (const e of this.enders) {
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.scale(e.facing < 0 ? -1 : 1, 1);
      ctx.lineCap = 'butt';
      ctx.lineJoin = 'round';
      e.move.paint(ctx, e.age / 0.5, e.color);
      ctx.restore();
    }
    for (const f of this.flashes) this.drawFlash(ctx, f);
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    for (const l of this.labels) {
      const pop = l.age < 0.1 ? 0.7 + l.age * 5 : 1.2 - Math.min(0.2, (l.age - 0.1) * 1.6);
      ctx.save();
      ctx.translate(l.x, l.y - l.age * 62);
      ctx.scale(mirrored ? -pop : pop, pop);
      ctx.globalAlpha = Math.min(1, (0.75 - l.age) * 4);
      ctx.font = `800 ${l.size}px Oxanium, sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(4,10,22,0.85)';
      ctx.strokeText(l.text, 0, 0);
      ctx.fillStyle = l.color;
      ctx.fillText(l.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  private add(kind: Spark['kind'], x: number, y: number, vx: number, vy: number, life: number, size: number, color: string): void {
    if (this.sparks.length > 260) this.sparks.shift();
    this.sparks.push({ kind, x, y, vx, vy, life, max: life, size, color, spin: Math.random() * 6 });
  }

  private drawSlash(ctx: Ctx, s: Slash): void {
    const [x, y] = s.follow ? s.follow() : [s.x, s.y];
    const p = s.age / s.dur;
    const [from, to] = SWEEPS[s.step] ?? SWEEPS[1];
    // The edge races ahead, the tail catches up while it fades
    const head = from + (to - from) * (1 - (1 - Math.min(1, p * 1.9)) ** 3);
    const tail = from + (to - from) * Math.max(0, p * 1.35 - 0.35);
    const n = 16;
    const ribbon = (outer: number, thick: number) => {
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const a = tail + ((head - tail) * i) / n;
        ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer * 0.86);
      }
      for (let i = n; i >= 0; i--) {
        const u = i / n;
        const a = tail + (head - tail) * u;
        const r = outer - thick * Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.04)) * (0.35 + u * 0.65);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.86);
      }
      ctx.closePath();
      ctx.fill();
    };
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s.facing < 0 ? -1 : 1, 1);
    // A dark brush stroke underneath keeps the arc readable on bright snow
    ctx.globalAlpha = fadeOut(p) * 0.85;
    ctx.fillStyle = '#0b1f3a';
    ribbon(s.reach * 1.03, s.reach * 0.42);
    ctx.globalAlpha = fadeOut(p);
    ctx.fillStyle = s.color;
    ribbon(s.reach, s.reach * 0.33);
    // Loose bristles trail behind the edge
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(0, 0, s.reach * (0.52 - i * 0.07), s.reach * (0.45 - i * 0.06), 0, Math.min(tail, head) + i * 0.25, Math.max(tail, head) - i * 0.2);
      if (Math.abs(head - tail) > 0.6) ctx.stroke();
    }
    ctx.globalAlpha = fadeOut(p) * 0.95;
    ctx.fillStyle = '#ffffff';
    ribbon(s.reach * 0.985, s.reach * 0.15);
    ctx.restore();
  }

  private drawFlash(ctx: Ctx, f: Flash): void {
    const k = 1 - f.age / 0.075;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.angle);
    ctx.scale(f.size * (0.7 + k * 0.5), f.size * (0.5 + k * 0.6));
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(8, 0, 1, 8, 0, 34);
    glow.addColorStop(0, 'rgba(255,244,200,0.95)');
    glow.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-28, -36, 74, 72);
    for (const [len, wide, tint] of [[40, 11, f.color], [26, 6, '#ffffff']] as const) {
      ctx.fillStyle = tint;
      ctx.beginPath();
      ctx.moveTo(-3, 0);
      ctx.lineTo(8, -wide);
      ctx.lineTo(13, -wide * 0.35);
      ctx.lineTo(len, 0);
      ctx.lineTo(13, wide * 0.35);
      ctx.lineTo(8, wide);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}
