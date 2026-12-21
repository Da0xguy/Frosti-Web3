/**
 * Shared NPC Manager & Enemy AI core (Task 3 + Task 5).
 *
 * Centralizes:
 * - Tunable NPC/AI config (`NPC_CONFIG`)
 * - Object pooling & lifecycle cleanup (`NpcManager`)
 * - Staggered AI updates & LOD tiering
 * - Enemy state machine (`idle`, `notice`, `chase`, `attack`, `retreat`, `stunned`, `dead`)
 * - Archetype profiles (`rusher`, `shooter`, `tank`, `flanker`, `support`, `boss`)
 * - Zero-allocation group separation, flanking & obstacle avoidance helpers
 * - Live debug telemetry store for `NpcDebugOverlay`
 */

export type EnemyAiState =
  | 'idle'
  | 'notice'
  | 'chase'
  | 'attack'
  | 'retreat'
  | 'stunned'
  | 'dead';

export type EnemyArchetype =
  | 'rusher'
  | 'shooter'
  | 'tank'
  | 'flanker'
  | 'support'
  | 'boss';

export type AmbientNpcActivity = 'walk' | 'sit' | 'work' | 'wave' | 'cheer';

export interface NpcConfig {
  /** Hard cap on simultaneously active AI updates per frame in 3D modes. */
  maxActiveAi3d: number;
  /** Hard cap on simultaneously active AI updates per frame in 2D modes. */
  maxActiveAi2d: number;
  /** Number of frame buckets for staggered AI ticking (2 = half update each frame). */
  staggerBuckets: number;
  /** Distance (world units in 3D / px in 2D) beyond which NPCs use cheap LOD ticks. */
  lodMidDist3d: number;
  lodFarDist3d: number;
  lodFarDist2d: number;
  /** Default sight & hearing ranges (3D game units / px). */
  defaultSightRange: number;
  defaultHearingRange: number;
  /** Short reaction delay before transitioning from notice -> chase. */
  defaultReactionDelaySec: number;
  /** Max crowd NPC counts (kept in sync with racing/arena crowd systems). */
  crowdMaxDesktop: number;
  crowdMaxMobile: number;
  /** Ambient NPC counts for village & menu scenes. */
  ambientMaxDesktop: number;
  ambientMaxMobile: number;
  /** Separation radius multiplier to prevent stacking. */
  separationStrength: number;
}

export const NPC_CONFIG: NpcConfig = {
  maxActiveAi3d: 12,
  maxActiveAi2d: 10,
  staggerBuckets: 2,
  lodMidDist3d: 65,
  lodFarDist3d: 135,
  lodFarDist2d: 920,
  defaultSightRange: 440,
  defaultHearingRange: 270,
  defaultReactionDelaySec: 0.28,
  crowdMaxDesktop: 320,
  crowdMaxMobile: 96,
  ambientMaxDesktop: 14,
  ambientMaxMobile: 8,
  separationStrength: 1.0,
};

export interface ArchetypeProfile {
  sightRange: number;
  hearingRange: number;
  reactionDelaySec: number;
  attackRange: number;
  preferredRange: number;
  windupSec: number;
  retreatHpRatio: number;
  speedMult: number;
  knockbackResist: number; // 0 = full knockback, 0.75 = heavy tank
  separationRadius: number;
  accentHex: string;
  label: string;
}

export const ARCHETYPE_PROFILES: Record<EnemyArchetype, ArchetypeProfile> = {
  rusher: {
    sightRange: 420,
    hearingRange: 300,
    reactionDelaySec: 0.18,
    attackRange: 64,
    preferredRange: 18,
    windupSec: 0.34,
    retreatHpRatio: 0.0,
    speedMult: 1.24,
    knockbackResist: 0.05,
    separationRadius: 54,
    accentHex: '#fb7185',
    label: 'Rusher',
  },
  shooter: {
    sightRange: 540,
    hearingRange: 280,
    reactionDelaySec: 0.28,
    attackRange: 490,
    preferredRange: 265,
    windupSec: 0.52,
    retreatHpRatio: 0.24,
    speedMult: 0.94,
    knockbackResist: 0.12,
    separationRadius: 68,
    accentHex: '#c084fc',
    label: 'Shooter',
  },
  tank: {
    sightRange: 390,
    hearingRange: 250,
    reactionDelaySec: 0.42,
    attackRange: 84,
    preferredRange: 28,
    windupSec: 0.68,
    retreatHpRatio: 0.0,
    speedMult: 0.78,
    knockbackResist: 0.72,
    separationRadius: 76,
    accentHex: '#f59e0b',
    label: 'Tank',
  },
  flanker: {
    sightRange: 480,
    hearingRange: 320,
    reactionDelaySec: 0.2,
    attackRange: 82,
    preferredRange: 72,
    windupSec: 0.38,
    retreatHpRatio: 0.3,
    speedMult: 1.18,
    knockbackResist: 0.1,
    separationRadius: 62,
    accentHex: '#38bdf8',
    label: 'Flanker',
  },
  support: {
    sightRange: 460,
    hearingRange: 310,
    reactionDelaySec: 0.35,
    attackRange: 280,
    preferredRange: 300,
    windupSec: 0.62,
    retreatHpRatio: 0.55,
    speedMult: 0.9,
    knockbackResist: 0.15,
    separationRadius: 74,
    accentHex: '#34d399',
    label: 'Support',
  },
  boss: {
    sightRange: 820,
    hearingRange: 640,
    reactionDelaySec: 0.25,
    attackRange: 540,
    preferredRange: 190,
    windupSec: 0.65,
    retreatHpRatio: 0.0,
    speedMult: 0.96,
    knockbackResist: 0.82,
    separationRadius: 96,
    accentHex: '#facc15',
    label: 'Boss',
  },
};

/**
 * Deliberately mixes archetypes per level instead of spawning random enemies.
 */
export function pickArchetypeForLevel(
  index: number,
  levelOrder: number,
  isBoss = false
): EnemyArchetype {
  if (isBoss) return 'boss';
  if (levelOrder <= 1) {
    return index % 4 === 3 ? 'shooter' : 'rusher';
  }
  if (levelOrder <= 3) {
    const seq: EnemyArchetype[] = ['rusher', 'shooter', 'flanker', 'rusher'];
    return seq[index % seq.length];
  }
  if (levelOrder <= 6) {
    const seq: EnemyArchetype[] = ['rusher', 'flanker', 'shooter', 'tank', 'support'];
    return seq[index % seq.length];
  }
  const seq: EnemyArchetype[] = ['flanker', 'tank', 'shooter', 'support', 'rusher', 'flanker'];
  return seq[index % seq.length];
}

export function computeBossPhase(hp: number, maxHp: number): 1 | 2 | 3 {
  const ratio = maxHp > 0 ? hp / maxHp : 0;
  if (ratio > 0.66) return 1;
  if (ratio > 0.33) return 2;
  return 3;
}

/**
 * Zero-allocation separation steering helper.
 * Writes normalized push vector into `out` (`{ x, y }`).
 */
export function computeSeparation2D<T extends { x: number; y: number; hp?: number }>(
  self: T,
  others: readonly T[],
  minRadius: number,
  out: { x: number; y: number }
): void {
  let sx = 0;
  let sy = 0;
  const rSq = minRadius * minRadius;
  for (let i = 0; i < others.length; i += 1) {
    const o = others[i];
    if (o === self) continue;
    if (o.hp !== undefined && o.hp <= 0) continue;
    const dx = self.x - o.x;
    const dy = self.y - o.y;
    const dSq = dx * dx + dy * dy;
    if (dSq > 0.0001 && dSq < rSq) {
      const d = Math.sqrt(dSq);
      const strength = (minRadius - d) / minRadius;
      sx += (dx / d) * strength;
      sy += (dy / d) * strength;
    }
  }
  out.x = sx * NPC_CONFIG.separationStrength;
  out.y = sy * NPC_CONFIG.separationStrength;
}

/**
 * Zero-allocation obstacle avoidance push helper around circular props.
 */
export function computeObstacleAvoid2D(
  x: number,
  y: number,
  obstacles: readonly { x: number; y: number; radius?: number }[],
  clearance: number,
  out: { x: number; y: number }
): void {
  let ax = 0;
  let ay = 0;
  for (let i = 0; i < obstacles.length; i += 1) {
    const ob = obstacles[i];
    const rad = (ob.radius ?? 22) + clearance;
    const dx = x - ob.x;
    const dy = y - ob.y;
    const dSq = dx * dx + dy * dy;
    if (dSq > 0.01 && dSq < rad * rad) {
      const d = Math.sqrt(dSq);
      const w = (rad - d) / rad;
      ax += (dx / d) * w * 1.4;
      ay += (dy / d) * w * 1.4;
    }
  }
  out.x = ax;
  out.y = ay;
}

/**
 * Reusable generic pool + staggered scheduler for NPC records (zero alloc per tick).
 */
export class NpcManager<T> {
  private readonly factory: () => T;
  private readonly resetFn: (item: T) => void;
  private readonly pool: T[] = [];
  public readonly active: T[] = [];
  public frameCounter = 0;
  public lastUpdateMs = 0;

  constructor(factory: () => T, resetFn: (item: T) => void, prewarm = 0) {
    this.factory = factory;
    this.resetFn = resetFn;
    for (let i = 0; i < prewarm; i += 1) {
      this.pool.push(factory());
    }
  }

  acquire(): T {
    const item = this.pool.length > 0 ? this.pool.pop()! : this.factory();
    this.resetFn(item);
    this.active.push(item);
    return item;
  }

  releaseAt(index: number): void {
    const last = this.active.length - 1;
    if (index < 0 || index > last) return;
    const item = this.active[index];
    this.active[index] = this.active[last];
    this.active.pop();
    this.pool.push(item);
  }

  shouldUpdateIndex(index: number, staggerBuckets = NPC_CONFIG.staggerBuckets): boolean {
    if (staggerBuckets <= 1) return true;
    return (index + this.frameCounter) % staggerBuckets === 0;
  }

  beginTick(): number {
    this.frameCounter += 1;
    return typeof performance !== 'undefined' ? performance.now() : 0;
  }

  endTick(startedAt: number): number {
    const now = typeof performance !== 'undefined' ? performance.now() : startedAt;
    this.lastUpdateMs = Math.max(0, now - startedAt);
    return this.lastUpdateMs;
  }

  get pooledCount(): number {
    return this.pool.length;
  }

  clear(): void {
    while (this.active.length > 0) {
      this.pool.push(this.active.pop()!);
    }
  }

  dispose(): void {
    this.active.length = 0;
    this.pool.length = 0;
  }
}

export interface NpcDebugSnapshot {
  scene: string;
  total: number;
  active: number;
  pooled: number;
  crowdCount: number;
  ambientCount: number;
  nearCount: number;
  midCount: number;
  farCount: number;
  updateMs: number;
  states: Record<string, number>;
  updatedAt: number;
}

const EMPTY_SNAPSHOT: NpcDebugSnapshot = {
  scene: 'Idle',
  total: 0,
  active: 0,
  pooled: 0,
  crowdCount: 0,
  ambientCount: 0,
  nearCount: 0,
  midCount: 0,
  farCount: 0,
  updateMs: 0,
  states: {},
  updatedAt: 0,
};

let latestSnapshot: NpcDebugSnapshot = EMPTY_SNAPSHOT;
let debugOpen = false;
const listeners = new Set<() => void>();

export const npcDebugStore = {
  publish(next: Omit<NpcDebugSnapshot, 'updatedAt'>) {
    latestSnapshot = {
      ...next,
      updatedAt: typeof performance !== 'undefined' ? performance.now() : Date.now(),
    };
    listeners.forEach((cb) => cb());
  },
  getSnapshot(): NpcDebugSnapshot {
    return latestSnapshot;
  },
  isOpen(): boolean {
    return debugOpen;
  },
  setOpen(open: boolean) {
    debugOpen = open;
    listeners.forEach((cb) => cb());
  },
  toggle() {
    debugOpen = !debugOpen;
    listeners.forEach((cb) => cb());
  },
  subscribe(cb: () => void): () => void {
    listeners.add(cb);
    return () => {
      listeners.delete(cb);
    };
  },
};
