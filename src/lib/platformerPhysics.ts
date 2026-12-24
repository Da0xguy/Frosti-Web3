import type { LevelConfig } from '../types';

/** Shared movement model for every 2D game, in px and seconds. */
export const PLATFORMER = {
  gravity: 1560,
  /** Falling is heavier than rising, which reads as real weight. */
  fallGravityMult: 1.32,
  /** Short hang at the crest of a jump. */
  apexSpeed: 85,
  apexGravityMult: 0.68,
  terminalSpeed: 960,
  jumpSpeed: 690,
  airJumpSpeed: 600,
  jumpReleaseMult: 0.48,
  turnBoost: 1.55,
  airControl: 0.62,
  airDrag: 0.22,
} as const;

export interface LevelPhysics {
  gravityMult: number;
  /** 1 = full traction, lower = slippery. */
  grip: number;
  windStrength: number;
  darkness: number;
  /** Laser barriers switch on and off instead of always being live. */
  pulsingLasers: boolean;
}

export function getLevelPhysics(level: LevelConfig | null): LevelPhysics {
  const mechanic = level?.signatureMechanic;
  return {
    gravityMult: mechanic === 'low_gravity_jumps' ? 0.74 : 1,
    grip: mechanic === 'thin_ice' ? 0.36 : 1,
    windStrength: mechanic === 'wind_gusts' ? level?.windStrength ?? 0.6 : 0,
    darkness: mechanic === 'night_visibility' ? 0.78 : 0,
    pulsingLasers: mechanic === 'moving_obstacles' || (level?.specLevel ?? 1) >= 6,
  };
}

/** Gusts build and fade with calm gaps between them; returns -1..1. */
export function windGust(elapsed: number): number {
  const cycle = elapsed % 9;
  if (cycle > 3.2) return 0;
  const envelope = Math.sin((cycle / 3.2) * Math.PI);
  return envelope * (Math.floor(elapsed / 9) % 2 === 0 ? -1 : 1);
}

export function isLaserLive(elapsed: number, offsetX: number): boolean {
  return (elapsed + offsetX * 0.0031) % 2.6 < 1.7;
}

/** Constant-force acceleration, so starts, stops and turns carry momentum. */
export function accelerateX(
  vx: number,
  targetVx: number,
  dt: number,
  opts: { grounded: boolean; accel: number; friction: number; airControl: number; grip: number }
): number {
  const pushing = Math.abs(targetVx) > 1;
  const reversing = pushing && Math.sign(targetVx) !== Math.sign(vx) && Math.abs(vx) > 20;
  let force: number;
  if (opts.grounded) {
    force = (pushing ? opts.accel * (reversing ? PLATFORMER.turnBoost : 1) : opts.friction) * opts.grip;
  } else {
    force = pushing ? opts.accel * PLATFORMER.airControl * opts.airControl : opts.friction * PLATFORMER.airDrag;
  }
  const step = force * dt;
  const gap = targetVx - vx;
  return Math.abs(gap) <= step ? targetVx : vx + Math.sign(gap) * step;
}

export function accelerateY(vy: number, dt: number, gravityMult = 1, fastFall = false): number {
  let g = PLATFORMER.gravity * gravityMult;
  if (Math.abs(vy) < PLATFORMER.apexSpeed) g *= PLATFORMER.apexGravityMult;
  else if (vy > 0) g *= PLATFORMER.fallGravityMult;
  if (fastFall) g += 1000;
  return Math.min(PLATFORMER.terminalSpeed * (fastFall ? 1.25 : 1), vy + g * dt);
}

/** Frame-rate independent smoothing factor. */
export const ease = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
