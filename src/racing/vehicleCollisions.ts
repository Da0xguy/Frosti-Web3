import type { RacerState } from './racingTypes';
import { GAME_FEEL } from '../three/gameFeel';

export interface SolidObstacle {
  wx: number;
  wy: number;
  wz: number;
  radius: number;
  kind: 'rock' | 'pillar';
}

export interface VehicleCollisionEvent {
  type: 'car' | 'obstacle';
  a: RacerState;
  b?: RacerState;
  obstacle?: SolidObstacle;
  wx: number;
  wy: number;
  wz: number;
  normalX: number;
  normalZ: number;
  impactSpeed: number;
  intensity: number; // 0..1 normalized
  headOn: boolean;
  sideSwipe: boolean;
}

export interface CollisionConfig {
  restitution: number;
  carFriction: number;
  headOnSpeedLoss: number;
  sideSwipeGripPenalty: number;
  sideSwipeGripDuration: number;
  spinTorqueScale: number;
  separationSlop: number;
  separationPushPct: number;
  minOverlapPush: number;
  cellSize: number;
  damageEnabled: boolean;
  damageScale: number;
  minHealthSpeedMult: number;
  rockRestitution: number;
  rockSpeedLoss: number;
}

interface SphereOffset {
  x: number;
  z: number;
  r: number;
}

// 3-sphere rig along each buggy's heading axis (rear, mid, front) for OBB-like fidelity & torque
const CAR_SPHERES: SphereOffset[] = [
  { x: 0, z: -1.15, r: 1.05 },
  { x: 0, z: 0.0, r: 1.08 },
  { x: 0, z: 1.15, r: 1.02 },
];

const hashCell = (cx: number, cz: number): number => {
  // Deterministic integer spatial hash for broadphase grid
  return ((cx * 73856093) ^ (cz * 19349663)) | 0;
};

/**
 * Reusable zero-allocation spatial-grid collision solver for vehicle-to-vehicle
 * and vehicle-to-solid-obstacle contacts.
 */
export class RacingCollisionSolver {
  private readonly carGrid = new Map<number, number[]>();
  private readonly obstacleGrid = new Map<number, SolidObstacle[]>();
  private readonly bucketPool: number[][] = [];
  private poolCursor = 0;
  private readonly pairSeen = new Set<number>();
  private cachedCellSize = GAME_FEEL.collision.cellSize;

  public indexObstacles(obstacles: SolidObstacle[], cellSize = GAME_FEEL.collision.cellSize): void {
    this.obstacleGrid.clear();
    this.cachedCellSize = cellSize;
    const inv = 1 / cellSize;
    for (let i = 0; i < obstacles.length; i += 1) {
      const obs = obstacles[i];
      const minX = Math.floor((obs.wx - obs.radius) * inv);
      const maxX = Math.floor((obs.wx + obs.radius) * inv);
      const minZ = Math.floor((obs.wz - obs.radius) * inv);
      const maxZ = Math.floor((obs.wz + obs.radius) * inv);
      for (let cx = minX; cx <= maxX; cx += 1) {
        for (let cz = minZ; cz <= maxZ; cz += 1) {
          const key = hashCell(cx, cz);
          let list = this.obstacleGrid.get(key);
          if (!list) {
            list = [];
            this.obstacleGrid.set(key, list);
          }
          list.push(obs);
        }
      }
    }
  }

  public clearObstacles(): void {
    this.obstacleGrid.clear();
  }

  private getBucket(): number[] {
    if (this.poolCursor < this.bucketPool.length) {
      const b = this.bucketPool[this.poolCursor++];
      b.length = 0;
      return b;
    }
    const b: number[] = [];
    this.bucketPool.push(b);
    this.poolCursor += 1;
    return b;
  }

  /**
   * Resolves all overlapping/colliding car-to-car and car-to-obstacle pairs for one substep.
   * Appends impact events to `outEvents` (no allocations when array is reused).
   */
  public resolveStep(
    racers: RacerState[],
    cfg: CollisionConfig,
    outEvents: VehicleCollisionEvent[],
    dt: number
  ): void {
    const cellSize = Math.max(6, cfg.cellSize || this.cachedCellSize);
    const inv = 1 / cellSize;

    // 1. Rebuild car broadphase spatial hash grid
    this.carGrid.clear();
    this.poolCursor = 0;
    this.pairSeen.clear();

    for (let i = 0; i < racers.length; i += 1) {
      const r = racers[i];
      const bound = Math.max(r.length, r.width) * 0.65 + 1.2;
      const minX = Math.floor((r.wx - bound) * inv);
      const maxX = Math.floor((r.wx + bound) * inv);
      const minZ = Math.floor((r.wz - bound) * inv);
      const maxZ = Math.floor((r.wz + bound) * inv);
      for (let cx = minX; cx <= maxX; cx += 1) {
        for (let cz = minZ; cz <= maxZ; cz += 1) {
          const key = hashCell(cx, cz);
          let bucket = this.carGrid.get(key);
          if (!bucket) {
            bucket = this.getBucket();
            this.carGrid.set(key, bucket);
          }
          bucket.push(i);
        }
      }
    }

    // 2. Narrowphase vehicle-to-vehicle using 3 oriented spheres per car
    for (const bucket of this.carGrid.values()) {
      const len = bucket.length;
      if (len < 2) continue;
      for (let bi = 0; bi < len; bi += 1) {
        const i = bucket[bi];
        for (let bj = bi + 1; bj < len; bj += 1) {
          const j = bucket[bj];
          const lo = i < j ? i : j;
          const hi = i < j ? j : i;
          const pairKey = (lo << 8) | hi;
          if (this.pairSeen.has(pairKey)) continue;
          this.pairSeen.add(pairKey);

          this.resolveCarPair(racers[lo], racers[hi], cfg, outEvents, dt);
        }
      }
    }

    // 3. Vehicle-to-solid-obstacle (rocks, boulders, pillars)
    if (this.obstacleGrid.size > 0) {
      const checked = new Set<SolidObstacle>();
      for (let i = 0; i < racers.length; i += 1) {
        const r = racers[i];
        checked.clear();
        const bound = Math.max(r.length, r.width) * 0.65 + 1.2;
        const minX = Math.floor((r.wx - bound) * inv);
        const maxX = Math.floor((r.wx + bound) * inv);
        const minZ = Math.floor((r.wz - bound) * inv);
        const maxZ = Math.floor((r.wz + bound) * inv);
        for (let cx = minX; cx <= maxX; cx += 1) {
          for (let cz = minZ; cz <= maxZ; cz += 1) {
            const list = this.obstacleGrid.get(hashCell(cx, cz));
            if (!list) continue;
            for (let k = 0; k < list.length; k += 1) {
              const obs = list[k];
              if (checked.has(obs)) continue;
              checked.add(obs);
              this.resolveCarObstacle(r, obs, cfg, outEvents, dt);
            }
          }
        }
      }
    }
  }

  private resolveCarPair(
    a: RacerState,
    b: RacerState,
    cfg: CollisionConfig,
    outEvents: VehicleCollisionEvent[],
    dt: number
  ): void {
    // Skip vertically separated cars jumping clearly over each other
    if (Math.abs(a.wy - b.wy) > 2.4) return;

    // Fast bounding-circle reject
    const dxCenter = b.wx - a.wx;
    const dzCenter = b.wz - a.wz;
    const maxDist = (a.length + b.length) * 0.55 + 0.6;
    if (dxCenter * dxCenter + dzCenter * dzCenter > maxDist * maxDist) return;

    const sinA = Math.sin(a.heading);
    const cosA = Math.cos(a.heading);
    const sinB = Math.sin(b.heading);
    const cosB = Math.cos(b.heading);

    // Find deepest sphere-pair contact
    let bestPen = 0;
    let bestNx = 1;
    let bestNz = 0;
    let bestCx = (a.wx + b.wx) * 0.5;
    let bestCz = (a.wz + b.wz) * 0.5;

    for (let si = 0; si < CAR_SPHERES.length; si += 1) {
      const sa = CAR_SPHERES[si];
      const scaleA = a.bodyScale || 1;
      const ax = a.wx + sinA * (sa.z * scaleA);
      const az = a.wz + cosA * (sa.z * scaleA);
      const ra = sa.r * scaleA;

      for (let sj = 0; sj < CAR_SPHERES.length; sj += 1) {
        const sb = CAR_SPHERES[sj];
        const scaleB = b.bodyScale || 1;
        const bx = b.wx + sinB * (sb.z * scaleB);
        const bz = b.wz + cosB * (sb.z * scaleB);
        const rb = sb.r * scaleB;

        const dx = bx - ax;
        const dz = bz - az;
        const distSq = dx * dx + dz * dz;
        const rSum = ra + rb;
        if (distSq >= rSum * rSum) continue;

        const dist = Math.sqrt(Math.max(0.0001, distSq));
        const pen = rSum - dist;
        if (pen > bestPen) {
          bestPen = pen;
          if (dist > 0.001) {
            bestNx = dx / dist;
            bestNz = dz / dist;
          } else {
            // Deterministic fallback normal when dead-centered
            bestNx = cosA;
            bestNz = -sinA;
          }
          bestCx = ax + bestNx * (ra - pen * 0.5);
          bestCz = az + bestNz * (ra - pen * 0.5);
        }
      }
    }

    if (bestPen <= 0) return;

    const invMassA = 1 / Math.max(250, a.mass || 1000);
    const invMassB = 1 / Math.max(250, b.mass || 1000);
    const invMassSum = invMassA + invMassB;

    // 1. Positional separation + gentle push-apart so cars never stick inside each other
    const sepMag =
      Math.max(bestPen - cfg.separationSlop, 0) * cfg.separationPushPct +
      (bestPen > 0.35 ? cfg.minOverlapPush * Math.min(1, dt * 30) : 0);
    const corrA = sepMag * (invMassA / invMassSum);
    const corrB = sepMag * (invMassB / invMassSum);
    a.wx -= bestNx * corrA;
    a.wz -= bestNz * corrA;
    b.wx += bestNx * corrB;
    b.wz += bestNz * corrB;

    // 2. Impulse exchange based on mass, relative velocity & contact normal
    const rvx = b.vx - a.vx;
    const rvz = b.vz - a.vz;
    const velAlongNormal = rvx * bestNx + rvz * bestNz;

    if (velAlongNormal > 0) return;

    const impactSpeed = -velAlongNormal;
    const e = impactSpeed < 2.2 ? 0.08 : cfg.restitution;
    const jNormal = (-(1 + e) * velAlongNormal) / invMassSum;
    const impX = jNormal * bestNx;
    const impZ = jNormal * bestNz;

    a.vx -= impX * invMassA;
    a.vz -= impZ * invMassA;
    b.vx += impX * invMassB;
    b.vz += impZ * invMassB;

    // 3. Tangential friction (side-swipe speed bleed)
    const tx = -bestNz;
    const tz = bestNx;
    const velAlongTangent = rvx * tx + rvz * tz;
    const jTangentMax = jNormal * cfg.carFriction;
    const jTangent = Math.max(
      -jTangentMax,
      Math.min(jTangentMax, -velAlongTangent / invMassSum)
    );
    const tImpX = jTangent * tx;
    const tImpZ = jTangent * tz;
    a.vx -= tImpX * invMassA;
    a.vz -= tImpZ * invMassA;
    b.vx += tImpX * invMassB;
    b.vz += tImpZ * invMassB;

    // Classify head-on vs side-swipe
    const fwdDot = sinA * sinB + cosA * cosB;
    const aFaceN = sinA * bestNx + cosA * bestNz;
    const bFaceN = -(sinB * bestNx + cosB * bestNz);
    const headOn = fwdDot < -0.45 && aFaceN > 0.55 && bFaceN > 0.55;
    const sideSwipe = !headOn && Math.abs(velAlongTangent) > 4.0;

    // Head-on hits bleed noticeably more forward momentum
    if (headOn && impactSpeed > 4.0) {
      const headLoss = Math.max(0.58, 1 - cfg.headOnSpeedLoss * Math.min(1.2, impactSpeed / 24));
      a.vx *= headLoss;
      a.vz *= headLoss;
      b.vx *= headLoss;
      b.vz *= headLoss;
    }

    // 4. Spin torque for off-center hits so cars fishtail & rotate
    const rAx = bestCx - a.wx;
    const rAz = bestCz - a.wz;
    const rBx = bestCx - b.wx;
    const rBz = bestCz - b.wz;
    const crossA = rAx * (-impZ) - rAz * (-impX);
    const crossB = rBx * impZ - rBz * impX;
    const inertiaA = Math.max(450, a.mass * 1.4);
    const inertiaB = Math.max(450, b.mass * 1.4);
    const yawKickA = Math.max(-2.8, Math.min(2.8, (crossA / inertiaA) * cfg.spinTorqueScale));
    const yawKickB = Math.max(-2.8, Math.min(2.8, (crossB / inertiaB) * cfg.spinTorqueScale));
    a.yawRate += yawKickA;
    b.yawRate += yawKickB;

    // Brief grip penalty after side swipes so cars wobble realistically
    if (sideSwipe || impactSpeed > 6.5) {
      a.gripPenaltyTimer = Math.max(a.gripPenaltyTimer, cfg.sideSwipeGripDuration);
      b.gripPenaltyTimer = Math.max(b.gripPenaltyTimer, cfg.sideSwipeGripDuration);
    }

    // Aggressive rivals shove back with a lateral kick
    if (!a.isPlayer && a.aiPersonality === 'aggressive' && impactSpeed > 3.5 && a.aiShoveTimer <= 0) {
      a.aiShoveTimer = 1.6;
      b.vx += bestNx * 4.2 * (b.isPlayer ? 0.85 : 1.0);
      b.vz += bestNz * 4.2 * (b.isPlayer ? 0.85 : 1.0);
      a.collisionEmote = 'shove';
      a.collisionEmoteTimer = 1.3;
    } else if (!b.isPlayer && b.aiPersonality === 'aggressive' && impactSpeed > 3.5 && b.aiShoveTimer <= 0) {
      b.aiShoveTimer = 1.6;
      a.vx -= bestNx * 4.2 * (a.isPlayer ? 0.85 : 1.0);
      a.vz -= bestNz * 4.2 * (a.isPlayer ? 0.85 : 1.0);
      b.collisionEmote = 'shove';
      b.collisionEmoteTimer = 1.3;
    }

    const intensity = Math.max(0, Math.min(1, impactSpeed / 26));
    if (impactSpeed > 1.6) {
      outEvents.push({
        type: 'car',
        a,
        b,
        wx: bestCx,
        wy: (a.wy + b.wy) * 0.5 + 0.85,
        wz: bestCz,
        normalX: bestNx,
        normalZ: bestNz,
        impactSpeed,
        intensity,
        headOn,
        sideSwipe,
      });
    }
  }

  private resolveCarObstacle(
    r: RacerState,
    obs: SolidObstacle,
    cfg: CollisionConfig,
    outEvents: VehicleCollisionEvent[],
    _dt: number
  ): void {
    const scale = r.bodyScale || 1;
    const sinR = Math.sin(r.heading);
    const cosR = Math.cos(r.heading);

    // Quick bounding reject
    const dxC = r.wx - obs.wx;
    const dzC = r.wz - obs.wz;
    const maxR = obs.radius + r.length * 0.65;
    if (dxC * dxC + dzC * dzC > maxR * maxR) return;

    let bestPen = 0;
    let bestNx = 1;
    let bestNz = 0;
    let bestCx = obs.wx;
    let bestCz = obs.wz;

    for (let si = 0; si < CAR_SPHERES.length; si += 1) {
      const s = CAR_SPHERES[si];
      const sx = r.wx + sinR * (s.z * scale);
      const sz = r.wz + cosR * (s.z * scale);
      const sr = s.r * scale;
      const dx = sx - obs.wx;
      const dz = sz - obs.wz;
      const distSq = dx * dx + dz * dz;
      const rSum = sr + obs.radius;
      if (distSq >= rSum * rSum) continue;
      const dist = Math.sqrt(Math.max(0.0001, distSq));
      const pen = rSum - dist;
      if (pen > bestPen) {
        bestPen = pen;
        bestNx = dx / dist;
        bestNz = dz / dist;
        bestCx = obs.wx + bestNx * obs.radius;
        bestCz = obs.wz + bestNz * obs.radius;
      }
    }

    if (bestPen <= 0) return;

    // Separate completely outside rock/pillar so car never passes through
    r.wx += bestNx * (bestPen + 0.02);
    r.wz += bestNz * (bestPen + 0.02);

    const vn = r.vx * bestNx + r.vz * bestNz;
    if (vn >= 0) return;

    const tx = -bestNz;
    const tz = bestNx;
    const vt = r.vx * tx + r.vz * tz;
    const impactSpeed = -vn;
    const bounceVn = impactSpeed * cfg.rockRestitution;
    const slideVt = vt * Math.max(0.55, 1 - cfg.rockSpeedLoss * Math.min(1, impactSpeed / 22));

    r.vx = tx * slideVt + bestNx * bounceVn;
    r.vz = tz * slideVt + bestNz * bounceVn;

    // Off-center glancing yaw deflect
    const rx = bestCx - r.wx;
    const rz = bestCz - r.wz;
    const cross = rx * (bestNz * impactSpeed) - rz * (bestNx * impactSpeed);
    r.yawRate += Math.max(-2.2, Math.min(2.2, (cross / Math.max(500, r.mass)) * 0.14));

    if (impactSpeed > 2.0) {
      outEvents.push({
        type: 'obstacle',
        a: r,
        obstacle: obs,
        wx: bestCx,
        wy: r.wy + 0.8,
        wz: bestCz,
        normalX: bestNx,
        normalZ: bestNz,
        impactSpeed,
        intensity: Math.max(0, Math.min(1, impactSpeed / 24)),
        headOn: impactSpeed > 14,
        sideSwipe: impactSpeed <= 14,
      });
    }
  }
}
