import { StrikeFx } from '../lib/strikeFx';

/** Finds a spot on the course on screen; null when it is behind the camera. */
export type Projector = (s: number, lane: number, up: number) => { x: number; y: number; k: number } | null;

/** Strike effects placed by distance, lane and height, sized for how far away they are. */
export class RoadFx {
  private readonly fx = new StrikeFx();

  constructor(private readonly project: Projector) {}

  get shake(): number {
    return this.fx.shake;
  }

  set shake(v: number) {
    this.fx.shake = v;
  }

  private at(s: number, lane: number, up: number): { x: number; y: number; z: number } | null {
    const p = this.project(s, lane, up);
    return p && p.k > 0.2 ? { x: p.x, y: p.y, z: Math.min(1.3, p.k / 1.9) } : null;
  }

  slash(at: () => [number, number, number], facing: number, step: number, color: string, reach: number): void {
    const p = this.at(...at());
    if (!p) return;
    this.fx.slash(p.x, p.y, facing, step, color, reach * 1.35 * p.z, () => {
      const q = this.at(...at());
      return q ? [q.x, q.y] : [p.x, p.y];
    });
  }

  muzzle(s: number, lane: number, up: number, color: string, size = 1): void {
    const p = this.at(s, lane, up);
    if (p) this.fx.muzzle(p.x, p.y, -Math.PI / 2, color, size * 1.2 * p.z);
  }

  impact(s: number, lane: number, up: number, color: string, power = 1): void {
    const p = this.at(s, lane, up);
    if (!p) return;
    const shake = this.fx.shake;
    this.fx.impact(p.x, p.y, 1, color, power * p.z);
    this.fx.impact(p.x, p.y, -1, color, power * p.z);
    // Fights far up the road must not rattle the camera
    this.fx.shake = Math.max(shake, this.fx.shake * Math.min(1, p.z));
  }

  shards(s: number, lane: number, up: number, color: string, count = 10, speed = 240): void {
    const p = this.at(s, lane, up);
    if (p) this.fx.shards(p.x, p.y, color, Math.ceil(count * Math.min(1, p.z + 0.3)), speed * p.z * 1.3);
  }

  dust(s: number, lane: number, up: number, count: number, color: string): void {
    const p = this.at(s, lane, up);
    if (p && p.z > 0.4) this.fx.dust(p.x, p.y, count, color);
  }

  ring(s: number, lane: number, up: number, radius: number, color: string, dur = 0.4): void {
    const p = this.at(s, lane, up);
    if (p) this.fx.ring(p.x, p.y, radius * 1.4 * p.z, color, dur);
  }

  label(s: number, lane: number, up: number, text: string, color: string, size = 18): void {
    const p = this.at(s, lane, up);
    if (p) this.fx.label(p.x, p.y, text, color, Math.max(13, size * Math.min(1.15, 0.55 + p.z * 0.6)));
  }

  update(dt: number): void {
    this.fx.update(dt);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.fx.draw(ctx);
  }
}
