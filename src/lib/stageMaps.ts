import { buildQuestMap } from '../games/questMaps';
import { buildRaceTrack } from '../games/raceTracks';
import { countDashCoins } from '../games/dashCourse';
import { buildOrbitMap } from '../games/orbitMaps';
import { lateGame } from '../data/levelCount';
import type { GameModeId, LevelConfig } from '../types';
import {
  getBeanRaidLevelSpec,
  getGlacierRunLevelSpec,
  getRoomEscapeLevelSpec,
} from '../data/difficultyCurves2D';

/** Pure map builders. The games and the level-select previews both read from here. */

function rng(seed: number): () => number {
  let s = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Picks `count` items spread evenly over the list. */
function spread<T>(items: T[], count: number): T[] {
  if (count >= items.length) return [...items];
  if (count <= 0) return [];
  return Array.from({ length: count }, (_, i) => items[Math.floor(((i + 0.5) * items.length) / count)]);
}

/* ------------------------------------------------------------------ */
/* Shadow Bean: side-scrolling compound                                */
/* ------------------------------------------------------------------ */

export const RAID_FLOOR_Y = 565;

type RaidChunkId =
  | 'open' | 'stairs' | 'tower' | 'bridge' | 'crates' | 'rooftops' | 'gauntlet' | 'crossfire' | 'fuel' | 'spire';

interface RaidPoint { x: number; y: number }
export interface RaidObstacleSpawn { x: number; y: number; w: number; h: number; kind: 'laser_barrier' | 'airdrop_crate' | 'cryo_mine'; hp: number }

interface RaidChunk {
  w: number;
  platforms: { x: number; y: number; w: number }[];
  hazards: { x: number; y?: number; kind: RaidObstacleSpawn['kind'] }[];
  barrels: RaidPoint[];
  foes: RaidPoint[];
  coins: RaidPoint[];
}

const F = RAID_FLOOR_Y;
const row = (x: number, y: number, n: number, gap = 42): RaidPoint[] =>
  Array.from({ length: n }, (_, i) => ({ x: x + i * gap, y }));

const RAID_CHUNKS: Record<RaidChunkId, RaidChunk> = {
  open: {
    w: 440, platforms: [], hazards: [{ x: 300, kind: 'airdrop_crate' }], barrels: [],
    foes: [{ x: 330, y: F }], coins: row(90, F - 34, 3),
  },
  stairs: {
    w: 660,
    platforms: [{ x: 60, y: 455, w: 150 }, { x: 240, y: 350, w: 150 }, { x: 430, y: 245, w: 170 }],
    hazards: [{ x: 330, kind: 'cryo_mine' }], barrels: [{ x: 560, y: F }],
    foes: [{ x: 500, y: 245 }, { x: 500, y: F }], coins: row(455, 210, 3),
  },
  tower: {
    w: 540,
    platforms: [{ x: 90, y: 435, w: 340 }, { x: 170, y: 300, w: 190 }],
    hazards: [{ x: 260, kind: 'laser_barrier' }], barrels: [{ x: 400, y: 435 }],
    foes: [{ x: 330, y: 435 }, { x: 420, y: F }], coins: row(210, 266, 3),
  },
  bridge: {
    w: 760,
    platforms: [{ x: 90, y: 430, w: 560 }],
    hazards: [{ x: 220, kind: 'laser_barrier' }, { x: 380, kind: 'cryo_mine' }, { x: 540, kind: 'laser_barrier' }],
    barrels: [], foes: [{ x: 460, y: 430 }, { x: 640, y: F }], coins: row(180, 396, 4, 110),
  },
  crates: {
    w: 520, platforms: [{ x: 300, y: 390, w: 170 }],
    hazards: [{ x: 130, kind: 'airdrop_crate' }, { x: 220, kind: 'airdrop_crate' }], barrels: [{ x: 400, y: F }],
    foes: [{ x: 370, y: 390 }, { x: 460, y: F }], coins: row(330, 356, 3),
  },
  rooftops: {
    w: 860,
    platforms: [
      { x: 50, y: 440, w: 170 }, { x: 260, y: 345, w: 170 }, { x: 470, y: 420, w: 150 }, { x: 660, y: 320, w: 170 },
    ],
    hazards: [{ x: 350, kind: 'cryo_mine' }, { x: 600, kind: 'laser_barrier' }], barrels: [{ x: 540, y: 420 }],
    foes: [{ x: 340, y: 345 }, { x: 740, y: 320 }, { x: 780, y: F }], coins: [...row(290, 311, 2), ...row(690, 286, 3)],
  },
  gauntlet: {
    w: 660, platforms: [{ x: 230, y: 420, w: 120 }, { x: 430, y: 350, w: 120 }],
    hazards: [{ x: 130, kind: 'laser_barrier' }, { x: 290, kind: 'cryo_mine' }, { x: 400, kind: 'laser_barrier' }, { x: 570, kind: 'cryo_mine' }],
    barrels: [], foes: [{ x: 490, y: 350 }, { x: 610, y: F }], coins: row(450, 316, 2),
  },
  crossfire: {
    w: 780, platforms: [{ x: 40, y: 380, w: 190 }, { x: 540, y: 380, w: 190 }, { x: 300, y: 270, w: 170 }],
    hazards: [{ x: 380, kind: 'airdrop_crate' }, { x: 500, kind: 'cryo_mine' }], barrels: [{ x: 600, y: F }],
    foes: [{ x: 640, y: 380 }, { x: 390, y: 270 }, { x: 700, y: F }], coins: row(335, 236, 3),
  },
  fuel: {
    w: 520, platforms: [{ x: 120, y: 425, w: 280 }], hazards: [{ x: 450, kind: 'cryo_mine' }],
    barrels: [{ x: 180, y: F }, { x: 260, y: F }, { x: 330, y: 425 }],
    foes: [{ x: 300, y: F }, { x: 230, y: 425 }], coins: row(160, 391, 3, 80),
  },
  spire: {
    w: 640,
    platforms: [{ x: 60, y: 450, w: 130 }, { x: 240, y: 370, w: 130 }, { x: 90, y: 265, w: 130 }, { x: 300, y: 190, w: 220 }],
    hazards: [{ x: 300, kind: 'laser_barrier' }, { x: 500, kind: 'laser_barrier' }], barrels: [{ x: 470, y: 190 }],
    foes: [{ x: 420, y: 190 }, { x: 560, y: F }], coins: row(330, 156, 4),
  },
};

const RAID_ROUTES: RaidChunkId[][] = [
  ['open', 'crates', 'open', 'tower', 'open'],
  ['open', 'stairs', 'crates', 'tower', 'open'],
  ['crates', 'bridge', 'open', 'stairs', 'gauntlet'],
  ['fuel', 'tower', 'crossfire', 'fuel', 'bridge'],
  ['crates', 'bridge', 'stairs', 'fuel'],
  ['gauntlet', 'tower', 'gauntlet', 'crossfire', 'bridge', 'crates'],
  ['fuel', 'rooftops', 'crossfire', 'fuel', 'spire', 'gauntlet'],
  ['stairs', 'rooftops', 'spire', 'rooftops', 'gauntlet', 'crossfire'],
  ['spire', 'gauntlet', 'crossfire', 'spire', 'rooftops', 'bridge', 'gauntlet'],
  ['crossfire', 'gauntlet', 'rooftops', 'fuel', 'spire', 'bridge'],
  ['crates', 'bridge', 'tower', 'open', 'spire', 'crossfire', 'bridge'],
  ['fuel', 'gauntlet', 'fuel', 'rooftops', 'bridge', 'fuel', 'crossfire'],
  ['gauntlet', 'stairs', 'crossfire', 'crates', 'bridge', 'rooftops', 'tower'],
  ['tower', 'crates', 'spire', 'gauntlet', 'stairs', 'crossfire', 'fuel'],
  ['stairs', 'crossfire', 'gauntlet', 'spire', 'bridge', 'rooftops'],
  ['rooftops', 'crossfire', 'rooftops', 'spire', 'bridge', 'crossfire', 'gauntlet'],
  ['bridge', 'gauntlet', 'bridge', 'tower', 'gauntlet', 'crossfire', 'rooftops'],
  ['crates', 'gauntlet', 'fuel', 'crossfire', 'bridge', 'stairs', 'gauntlet', 'spire'],
  ['spire', 'tower', 'rooftops', 'spire', 'crates', 'tower', 'gauntlet', 'spire'],
  ['bridge', 'spire', 'crossfire', 'gauntlet', 'rooftops', 'fuel', 'tower'],
  ['crossfire', 'crates', 'gauntlet', 'crossfire', 'tower', 'rooftops', 'fuel', 'bridge'],
  ['stairs', 'gauntlet', 'spire', 'bridge', 'rooftops', 'gauntlet', 'crossfire', 'tower'],
  ['rooftops', 'gauntlet', 'crossfire', 'tower', 'spire', 'rooftops', 'bridge', 'crossfire'],
  ['fuel', 'crossfire', 'fuel', 'spire', 'gauntlet', 'fuel', 'rooftops', 'bridge'],
  ['spire', 'crossfire', 'bridge', 'rooftops', 'gauntlet', 'crossfire', 'stairs'],
  ['rooftops', 'spire', 'crossfire', 'rooftops', 'bridge', 'spire', 'gauntlet', 'crossfire'],
  ['bridge', 'gauntlet', 'rooftops', 'bridge', 'crossfire', 'gauntlet', 'spire', 'gauntlet'],
  ['gauntlet', 'crossfire', 'gauntlet', 'fuel', 'rooftops', 'bridge', 'gauntlet', 'rooftops'],
  ['crossfire', 'rooftops', 'spire', 'crossfire', 'gauntlet', 'bridge', 'rooftops', 'crossfire'],
  ['gauntlet', 'spire', 'rooftops', 'crossfire', 'fuel', 'bridge', 'crossfire', 'rooftops'],
];

const HAZARD_SHAPE = {
  laser_barrier: { w: 30, h: 92, hp: 50 },
  airdrop_crate: { w: 56, h: 54, hp: 45 },
  cryo_mine: { w: 36, h: 16, hp: 20 },
} as const;

export interface RaidMap {
  endX: number;
  platforms: { x: number; y: number; w: number }[];
  obstacles: RaidObstacleSpawn[];
  barrels: RaidPoint[];
  foes: RaidPoint[];
  coins: RaidPoint[];
}

export function buildRaidMap(specLevel: number, hasBoss: boolean, foeCount?: number): RaidMap {
  const spec = getBeanRaidLevelSpec(specLevel);
  const map: RaidMap = { endX: 0, platforms: [], obstacles: [], barrels: [], foes: [], coins: [] };
  // A safe run-up before the first encounter
  let x = 420;
  for (const id of RAID_ROUTES[spec.level - 1]) {
    const c = RAID_CHUNKS[id];
    map.platforms.push(...c.platforms.map((p) => ({ ...p, x: p.x + x })));
    map.obstacles.push(...c.hazards.map((h) => ({ kind: h.kind, x: h.x + x, y: h.y ?? F, ...HAZARD_SHAPE[h.kind] })));
    map.barrels.push(...c.barrels.map((p) => ({ x: p.x + x, y: p.y })));
    map.foes.push(...c.foes.map((p) => ({ x: p.x + x, y: p.y })));
    map.coins.push(...c.coins.map((p) => ({ x: p.x + x, y: p.y })));
    x += c.w + 70;
  }
  map.endX = x + (hasBoss ? 900 : 320);
  map.obstacles = spread(map.obstacles, spec.hazardCount);
  const wanted = foeCount ?? spec.enemyCount;
  const placed = spread(map.foes, wanted);
  // Extra waves reinforce the ground lane
  for (let i = placed.length; i < wanted; i++) {
    placed.push({ x: 760 + ((i * 397) % Math.max(400, x - 1000)), y: F });
  }
  map.foes = placed.sort((a, b) => a.x - b.x);
  return map;
}

/* ------------------------------------------------------------------ */
/* Glacier Run: endless-scroller course                                */
/* ------------------------------------------------------------------ */

type RunSection = 'meadow' | 'climb' | 'descent' | 'islands' | 'bridge' | 'lifts' | 'crumble' | 'canyon' | 'boulders';
export type RunHazardKind = 'spike' | 'icicle' | 'crate' | 'falling_boulder' | 'sludge';

export interface RunSegment {
  x: number;
  y: number;
  w: number;
  moving: boolean;
  crumbling: boolean;
  phase: number;
  hazards: { x: number; kind: RunHazardKind }[];
  coins: { x: number; y: number; gem: boolean }[];
}

const RUN_ROUTES: RunSection[][] = [
  ['meadow', 'climb', 'meadow', 'descent'],
  ['meadow', 'bridge', 'climb', 'bridge', 'descent'],
  ['climb', 'crumble', 'meadow', 'crumble', 'descent'],
  ['climb', 'lifts', 'boulders', 'lifts', 'canyon'],
  ['boulders', 'crumble', 'climb', 'canyon'],
  ['bridge', 'islands', 'lifts', 'bridge', 'crumble', 'canyon'],
  ['descent', 'bridge', 'boulders', 'islands', 'bridge', 'crumble'],
  ['lifts', 'islands', 'canyon', 'lifts', 'crumble', 'islands'],
  ['canyon', 'lifts', 'boulders', 'crumble', 'islands', 'canyon', 'climb'],
  ['boulders', 'crumble', 'canyon', 'islands', 'lifts', 'crumble'],
  ['meadow', 'canyon', 'climb', 'canyon', 'descent', 'canyon'],
  ['climb', 'canyon', 'bridge', 'climb', 'boulders', 'islands', 'descent'],
  ['climb', 'boulders', 'crumble', 'climb', 'boulders', 'canyon'],
  ['bridge', 'canyon', 'meadow', 'islands', 'bridge', 'canyon', 'lifts'],
  ['canyon', 'islands', 'canyon', 'lifts', 'islands', 'boulders'],
  ['climb', 'islands', 'climb', 'crumble', 'climb', 'lifts', 'bridge'],
  ['descent', 'canyon', 'descent', 'bridge', 'descent', 'islands', 'canyon'],
  ['bridge', 'islands', 'bridge', 'crumble', 'bridge', 'lifts', 'canyon'],
  ['crumble', 'islands', 'boulders', 'canyon', 'crumble', 'lifts', 'bridge'],
  ['boulders', 'canyon', 'crumble', 'lifts', 'bridge', 'islands', 'canyon'],
  ['meadow', 'canyon', 'boulders', 'climb', 'canyon', 'bridge', 'islands', 'descent'],
  ['canyon', 'lifts', 'canyon', 'islands', 'canyon', 'climb', 'descent'],
  ['descent', 'boulders', 'canyon', 'descent', 'boulders', 'crumble', 'boulders'],
  ['canyon', 'boulders', 'islands', 'canyon', 'bridge', 'lifts', 'canyon'],
  ['climb', 'lifts', 'boulders', 'canyon', 'islands', 'crumble', 'bridge'],
  ['lifts', 'bridge', 'lifts', 'islands', 'crumble', 'lifts', 'canyon', 'islands'],
  ['islands', 'lifts', 'boulders', 'canyon', 'islands', 'crumble', 'bridge'],
  ['climb', 'crumble', 'bridge', 'climb', 'lifts', 'boulders', 'climb', 'crumble'],
  ['crumble', 'bridge', 'canyon', 'crumble', 'islands', 'boulders', 'crumble', 'canyon', 'lifts'],
  ['climb', 'canyon', 'boulders', 'crumble', 'bridge', 'lifts', 'islands', 'canyon', 'climb'],
];

const SECTION_SHAPE: Record<RunSection, { w: number; gap: number; drift: number; swing: number; hazards: RunHazardKind[] }> = {
  meadow: { w: 1.35, gap: 0.7, drift: 0, swing: 40, hazards: ['crate', 'spike'] },
  climb: { w: 0.95, gap: 0.8, drift: -46, swing: 24, hazards: ['spike', 'crate'] },
  descent: { w: 1.1, gap: 1.05, drift: 48, swing: 24, hazards: ['spike', 'sludge'] },
  islands: { w: 0.72, gap: 0.95, drift: 0, swing: 120, hazards: ['spike'] },
  bridge: { w: 1.5, gap: 0.75, drift: 0, swing: 20, hazards: ['icicle', 'spike', 'icicle'] },
  lifts: { w: 0.85, gap: 0.9, drift: 0, swing: 90, hazards: ['crate'] },
  crumble: { w: 0.9, gap: 0.85, drift: 0, swing: 70, hazards: ['spike'] },
  canyon: { w: 0.95, gap: 1.25, drift: 0, swing: 60, hazards: ['crate', 'spike'] },
  boulders: { w: 1.3, gap: 0.8, drift: 0, swing: 50, hazards: ['falling_boulder', 'crate', 'falling_boulder', 'sludge'] },
};

export class RunCourse {
  readonly segments: RunSegment[] = [];
  readonly finishX: number;
  private readonly spec;
  private readonly rand: () => number;
  private readonly route: RunSection[];

  constructor(
    specLevel: number,
    seed: number,
    private readonly safe = false,
    private readonly endless = false
  ) {
    this.spec = getGlacierRunLevelSpec(specLevel);
    this.rand = rng(seed);
    this.route = RUN_ROUTES[this.spec.level - 1];
    this.finishX = this.spec.stageDistanceM * 16;
    this.segments.push({ x: 0, y: 470, w: 900, moving: false, crumbling: false, phase: 0, hazards: [], coins: [
      { x: 560, y: 422, gem: false }, { x: 620, y: 422, gem: false }, { x: 680, y: 422, gem: false },
    ] });
    this.extendTo(this.finishX + 1600);
  }

  /** Past the finish the ground turns into a wide, even boss arena. */
  extendTo(x: number): void {
    let last = this.segments[this.segments.length - 1];
    while (last.x + last.w < x) {
      last = this.next(last);
      this.segments.push(last);
    }
  }

  segmentAt(x: number): RunSegment | undefined {
    return this.segments.find((s) => x >= s.x && x <= s.x + s.w);
  }

  private next(prev: RunSegment): RunSegment {
    const { spec, rand } = this;
    const start = prev.x + prev.w;
    if (!this.endless && start >= this.finishX - 200) {
      return { x: start + 80, y: 455, w: 620, moving: false, crumbling: false, phase: 0, hazards: [], coins: [] };
    }
    const progress = (start / this.finishX) % 1;
    const section = this.route[Math.floor(progress * this.route.length)];
    const shape = SECTION_SHAPE[section];
    const gap = (spec.gapMin + rand() * (spec.gapMax - spec.gapMin)) * shape.gap;
    // Upward steps always stay inside a single jump
    const rawY = prev.y + shape.drift + (rand() - 0.5) * shape.swing;
    const y = Math.round(Math.max(300, prev.y - 95, Math.min(520, rawY)));
    const w = Math.round(spec.safeZoneWidth * shape.w * (0.9 + rand() * 0.45));
    const n = this.segments.length;
    const moving = spec.movingPlatforms > 0 && (section === 'lifts' ? n % 2 === 0 : n % 9 < spec.movingPlatforms - 2);
    const crumbling = !moving && spec.crumblingPlatforms > 0 && (section === 'crumble' ? n % 3 !== 0 : n % 11 < spec.crumblingPlatforms - 2);
    const seg: RunSegment = { x: Math.round(start + gap), y, w, moving, crumbling, phase: rand() * Math.PI * 2, hazards: [], coins: [] };

    // Hazards need landing room before them and jumping room after them
    const late = lateGame(spec.level);
    const landing = spec.baseSpeed * (0.42 - late * 0.07);
    const usable = w - landing - 120 + late * 20;
    const arrived = start > this.finishX * 0.08 && !this.safe && !moving;
    if (arrived && usable > 60 && rand() < spec.hazardChance) {
      const count = usable > spec.baseSpeed * 0.95 && spec.level >= 5 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const kind = shape.hazards[(n + i) % shape.hazards.length];
        seg.hazards.push({ kind, x: seg.x + landing + (usable * (i + 0.5)) / count });
      }
    }
    const high = rand() < 0.4;
    for (let cx = seg.x + 60, i = 0; cx < seg.x + w - 50; cx += 62, i++) {
      if (seg.hazards.some((h) => Math.abs(h.x - cx) < 70)) continue;
      if (!this.safe && i % 6 > 3) continue;
      seg.coins.push({ x: cx, y: y - (high ? 112 : 48), gem: i % 5 === 3 });
    }
    return seg;
  }
}

/* ------------------------------------------------------------------ */
/* Frost Station: three-deck cutaway                                   */
/* ------------------------------------------------------------------ */

export const DECK_FLOORS = [460, 940, 1420] as const;
const ROOM_GRID = [
  ['cryo_bay', 'medbay', 'lab', 'electrical'],
  ['quarters', 'cafeteria', 'reactor', 'security'],
  ['storage', 'comms', 'oxygen', 'airlock'],
] as const;
const COLUMN_X = [80, 680, 1280, 1880] as const;
const COLUMN_W = [540, 540, 540, 560] as const;

export type StationDoor = 'wing_b' | 'airlock';
export interface StationWall { x: number; y: number; w: number; h: number; doorId?: StationDoor }
export interface StationLadderSpec { id: string; x: number; topY: number; bottomY: number; airlockGated?: boolean }
export interface StationEdgeSpec { to: string; doorX: number; doorY: number; isLadder?: boolean; requires?: StationDoor }

type Shaft = 'full' | 'top' | 'bottom';
interface StationPlan {
  /** Ladder position inside each column, and which decks it joins. */
  ladders: [number, Shaft][];
  catwalkSide: 'left' | 'right' | 'both';
  start: string;
  /** The first two always sit west of the locked wing. */
  clues: string[];
}

const STATION_PLANS: StationPlan[] = [
  { ladders: [[270, 'full'], [270, 'full'], [270, 'full']], catwalkSide: 'left', start: 'cafeteria', clues: ['medbay', 'quarters'] },
  { ladders: [[380, 'top'], [270, 'full'], [160, 'bottom']], catwalkSide: 'right', start: 'medbay', clues: ['quarters', 'oxygen'] },
  { ladders: [[160, 'bottom'], [380, 'top'], [270, 'full']], catwalkSide: 'left', start: 'cryo_bay', clues: ['reactor', 'storage', 'electrical'] },
  { ladders: [[270, 'full'], [160, 'bottom'], [380, 'top']], catwalkSide: 'both', start: 'comms', clues: ['cryo_bay', 'lab', 'security'] },
  { ladders: [[380, 'full'], [160, 'top'], [270, 'full']], catwalkSide: 'right', start: 'cafeteria', clues: ['storage', 'medbay', 'electrical', 'oxygen'] },
  { ladders: [[160, 'top'], [380, 'bottom'], [160, 'top']], catwalkSide: 'both', start: 'storage', clues: ['lab', 'comms', 'security', 'cryo_bay'] },
  { ladders: [[380, 'bottom'], [160, 'full'], [380, 'top']], catwalkSide: 'left', start: 'lab', clues: ['quarters', 'oxygen', 'electrical', 'comms', 'cryo_bay'] },
  { ladders: [[160, 'top'], [270, 'bottom'], [380, 'bottom']], catwalkSide: 'both', start: 'quarters', clues: ['reactor', 'medbay', 'security', 'storage', 'lab'] },
  { ladders: [[380, 'bottom'], [380, 'top'], [160, 'bottom']], catwalkSide: 'right', start: 'oxygen', clues: ['cryo_bay', 'cafeteria', 'electrical', 'storage', 'security', 'lab'] },
  { ladders: [[160, 'top'], [380, 'bottom'], [270, 'full']], catwalkSide: 'both', start: 'medbay', clues: ['storage', 'reactor', 'security', 'cryo_bay', 'electrical', 'comms'] },
  { ladders: [[270, 'full'], [160, 'bottom'], [380, 'full']], catwalkSide: 'left', start: 'quarters', clues: ['medbay', 'oxygen', 'security', 'storage', 'lab', 'electrical'] },
  { ladders: [[160, 'top'], [380, 'full'], [270, 'bottom']], catwalkSide: 'right', start: 'comms', clues: ['cryo_bay', 'lab', 'electrical', 'quarters', 'security', 'medbay'] },
  { ladders: [[160, 'bottom'], [270, 'top'], [160, 'full']], catwalkSide: 'both', start: 'cryo_bay', clues: ['storage', 'reactor', 'electrical', 'cafeteria', 'security', 'oxygen'] },
  { ladders: [[380, 'full'], [270, 'bottom'], [160, 'top']], catwalkSide: 'left', start: 'storage', clues: ['lab', 'quarters', 'security', 'comms', 'electrical', 'cryo_bay'] },
  { ladders: [[270, 'top'], [160, 'full'], [380, 'bottom']], catwalkSide: 'both', start: 'reactor', clues: ['cryo_bay', 'storage', 'security', 'medbay', 'electrical', 'comms', 'quarters'] },
  { ladders: [[380, 'bottom'], [270, 'full'], [270, 'top']], catwalkSide: 'right', start: 'medbay', clues: ['oxygen', 'quarters', 'electrical', 'storage', 'security', 'lab', 'cafeteria'] },
  { ladders: [[160, 'full'], [380, 'top'], [160, 'bottom']], catwalkSide: 'both', start: 'oxygen', clues: ['medbay', 'quarters', 'electrical', 'comms', 'cryo_bay', 'security', 'lab'] },
  { ladders: [[380, 'top'], [160, 'bottom'], [270, 'full']], catwalkSide: 'left', start: 'cafeteria', clues: ['cryo_bay', 'oxygen', 'security', 'lab', 'storage', 'electrical', 'quarters'] },
  { ladders: [[270, 'bottom'], [160, 'top'], [380, 'full']], catwalkSide: 'right', start: 'lab', clues: ['storage', 'cafeteria', 'electrical', 'cryo_bay', 'comms', 'security', 'quarters'] },
  { ladders: [[270, 'full'], [380, 'bottom'], [380, 'top']], catwalkSide: 'both', start: 'quarters', clues: ['comms', 'lab', 'security', 'cryo_bay', 'electrical', 'oxygen', 'medbay'] },
  { ladders: [[160, 'top'], [160, 'full'], [270, 'bottom']], catwalkSide: 'left', start: 'storage', clues: ['reactor', 'cryo_bay', 'electrical', 'quarters', 'oxygen', 'security', 'medbay'] },
  { ladders: [[380, 'bottom'], [380, 'full'], [160, 'top']], catwalkSide: 'both', start: 'cryo_bay', clues: ['comms', 'quarters', 'security', 'reactor', 'electrical', 'storage', 'lab'] },
  { ladders: [[380, 'full'], [270, 'top'], [380, 'bottom']], catwalkSide: 'right', start: 'oxygen', clues: ['cryo_bay', 'cafeteria', 'electrical', 'storage', 'medbay', 'security', 'comms', 'lab'] },
  { ladders: [[270, 'top'], [270, 'bottom'], [160, 'full']], catwalkSide: 'both', start: 'medbay', clues: ['storage', 'lab', 'security', 'quarters', 'electrical', 'oxygen', 'cryo_bay', 'cafeteria'] },
  { ladders: [[160, 'bottom'], [160, 'full'], [380, 'top']], catwalkSide: 'left', start: 'comms', clues: ['quarters', 'medbay', 'electrical', 'storage', 'reactor', 'security', 'cryo_bay', 'lab'] },
  { ladders: [[160, 'full'], [160, 'bottom'], [270, 'top']], catwalkSide: 'both', start: 'lab', clues: ['comms', 'cryo_bay', 'security', 'oxygen', 'quarters', 'electrical', 'storage', 'medbay'] },
  { ladders: [[380, 'top'], [270, 'full'], [160, 'bottom']], catwalkSide: 'right', start: 'cafeteria', clues: ['lab', 'storage', 'electrical', 'cryo_bay', 'oxygen', 'security', 'quarters', 'medbay'] },
  { ladders: [[270, 'bottom'], [380, 'top'], [270, 'full']], catwalkSide: 'both', start: 'quarters', clues: ['oxygen', 'medbay', 'security', 'storage', 'lab', 'electrical', 'comms', 'cryo_bay'] },
  { ladders: [[270, 'full'], [160, 'top'], [270, 'bottom']], catwalkSide: 'left', start: 'reactor', clues: ['storage', 'cryo_bay', 'electrical', 'oxygen', 'medbay', 'security', 'comms', 'quarters'] },
  { ladders: [[160, 'top'], [270, 'full'], [380, 'bottom']], catwalkSide: 'both', start: 'storage', clues: ['medbay', 'oxygen', 'security', 'cryo_bay', 'reactor', 'electrical', 'quarters', 'lab'] },
];

const CLUE_LABELS: Record<string, string> = {
  cryo_bay: 'Biometric Cryo Key', medbay: 'Medic Access Chip', lab: 'Cryo Access Pad', electrical: 'High-Volt Breaker Key',
  quarters: 'Crew Passcard', cafeteria: 'Ration Locker Code', reactor: 'Core Override Code', security: 'Warden Override Seal',
  storage: 'Cargo Vault Pass', comms: 'Encrypted Uplink Chip', oxygen: 'Atmos Purge Token',
};

export interface StationHazardSpawn { x: number; y: number; radius: number; kind: 'cryo_spill' | 'shock_wire' | 'cargo_block' | 'sabotage_mine' | 'sweep_laser' }

export interface StationMap {
  ladders: StationLadderSpec[];
  catwalks: { x: number; y: number; w: number }[];
  walls: StationWall[];
  graph: Record<string, StationEdgeSpec[]>;
  start: { x: number; y: number };
  /** One in every room but the airlock; a room stays shut until its own is found. */
  clues: { x: number; y: number; room: string; roomId: string; label: string }[];
  /** How many of them open the airlock. */
  needed: number;
  foes: { x: number; y: number }[];
  hazards: StationHazardSpawn[];
  coins: { x: number; y: number }[];
}

export function ladderCrosses(l: { topY: number; bottomY: number }, floorY: number): boolean {
  return l.topY < floorY && l.bottomY > floorY;
}

function cellOf(room: string): { deck: number; col: number } {
  for (let deck = 0; deck < 3; deck++) {
    const col = (ROOM_GRID[deck] as readonly string[]).indexOf(room);
    if (col >= 0) return { deck, col };
  }
  return { deck: 1, col: 1 };
}

export function buildStationMap(specLevel: number, foeCount?: number): StationMap {
  const spec = getRoomEscapeLevelSpec(specLevel);
  const plan = STATION_PLANS[spec.level - 1];

  const ladders: StationLadderSpec[] = plan.ladders.map(([offset, span], col) => ({
    id: `lad_${col}`,
    x: COLUMN_X[col] + offset,
    topY: span === 'bottom' ? 700 : 190,
    bottomY: span === 'top' ? 940 : 1420,
  }));
  ladders.push({ id: 'lad_east', x: 2160, topY: 190, bottomY: 1420, airlockGated: true });

  // Ledges hang beside each ladder, plus an upper tier on the later maps
  const catwalks: StationMap['catwalks'] = [];
  for (let deck = 0; deck < 3; deck++) {
    for (let col = 0; col < 4; col++) {
      if (deck === 2 && col === 3) continue;
      const lad = ladders[col].x;
      const left = COLUMN_X[col] + 20;
      const right = COLUMN_X[col] + COLUMN_W[col] - 20;
      const y = DECK_FLOORS[deck] - 150;
      const side = plan.catwalkSide === 'both' ? ((deck + col) % 2 === 0 ? 'left' : 'right') : plan.catwalkSide;
      const x0 = side === 'left' ? Math.max(left, lad - 215) : lad + 24;
      const x1 = side === 'left' ? lad - 24 : Math.min(right, lad + 215);
      if (x1 - x0 > 80) catwalks.push({ x: x0, y, w: x1 - x0 });
      if (plan.catwalkSide === 'both') {
        const ox0 = side === 'left' ? lad + 60 : Math.max(left, lad - 230);
        const ox1 = side === 'left' ? Math.min(right, lad + 230) : lad - 60;
        if (ox1 - ox0 > 80) catwalks.push({ x: ox0, y: y - 75, w: ox1 - ox0 });
      }
    }
  }

  const walls: StationWall[] = [
    { x: 40, y: 40, w: 2440, h: 40 },
    { x: 40, y: 1420, w: 2440, h: 80 },
    { x: 40, y: 80, w: 40, h: 1340 },
    { x: 2440, y: 80, w: 40, h: 1340 },
  ];
  [620, 1220, 1820].forEach((x, i) => {
    [[80, 220], [540, 240], [1020, 240]].forEach(([y, h], deck) => {
      walls.push({ x, y, w: 60, h });
      if (i === 2) walls.push({ x, y: y + h, w: 60, h: 160, doorId: deck === 2 ? 'airlock' : 'wing_b' });
    });
  });
  for (const floorY of [DECK_FLOORS[0], DECK_FLOORS[1]]) {
    let x = 80;
    for (const l of [...ladders].sort((a, b) => a.x - b.x)) {
      if (!ladderCrosses(l, floorY)) continue;
      walls.push({ x, y: floorY, w: l.x - 55 - x, h: 80 });
      if (l.airlockGated && floorY === DECK_FLOORS[1]) walls.push({ x: l.x - 55, y: floorY, w: 110, h: 80, doorId: 'airlock' });
      x = l.x + 55;
    }
    walls.push({ x, y: floorY, w: 2440 - x, h: 80 });
  }

  const graph: StationMap['graph'] = {};
  for (let deck = 0; deck < 3; deck++) {
    for (let col = 0; col < 4; col++) {
      const edges: StationEdgeSpec[] = [];
      const gate = (east: number): StationDoor | undefined => (east === 3 ? (deck === 2 ? 'airlock' : 'wing_b') : undefined);
      if (col > 0) edges.push({ to: ROOM_GRID[deck][col - 1], doorX: COLUMN_X[col] - 30, doorY: DECK_FLOORS[deck], requires: gate(col) });
      if (col < 3) edges.push({ to: ROOM_GRID[deck][col + 1], doorX: COLUMN_X[col + 1] - 30, doorY: DECK_FLOORS[deck], requires: gate(col + 1) });
      const l = ladders[col];
      const airlock = (lower: number): StationDoor | undefined => (l.airlockGated && lower === 2 ? 'airlock' : undefined);
      if (deck > 0 && ladderCrosses(l, DECK_FLOORS[deck - 1])) {
        edges.push({ to: ROOM_GRID[deck - 1][col], doorX: l.x, doorY: DECK_FLOORS[deck - 1], isLadder: true, requires: airlock(deck) });
      }
      if (deck < 2 && ladderCrosses(l, DECK_FLOORS[deck])) {
        edges.push({ to: ROOM_GRID[deck + 1][col], doorX: l.x, doorY: DECK_FLOORS[deck + 1], isLadder: true, requires: airlock(deck + 1) });
      }
      graph[ROOM_GRID[deck][col]] = edges;
    }
  }

  const startCell = cellOf(plan.start);
  const start = { x: COLUMN_X[startCell.col] + 90, y: DECK_FLOORS[startCell.deck] };

  const everyRoom = ROOM_GRID.flat().filter((room) => room !== 'airlock');
  const clues = [...new Set([...plan.clues, ...everyRoom])].map((room, i) => {
    const { deck, col } = cellOf(room);
    const ledge = catwalks.find((c) => c.y === DECK_FLOORS[deck] - 150 && c.x >= COLUMN_X[col] && c.x < COLUMN_X[col] + COLUMN_W[col]);
    // Every other clue is up on a ledge
    const raised = i % 2 === 1 && i < plan.clues.length && ledge;
    return {
      x: raised ? ledge.x + ledge.w * 0.45 : COLUMN_X[col] + COLUMN_W[col] - 90,
      y: raised ? ledge.y - 36 : DECK_FLOORS[deck] - 38,
      room: room.replace(/_/g, ' ').toUpperCase(),
      roomId: room,
      label: CLUE_LABELS[room],
    };
  });

  const rand = rng(4100 + spec.level);
  const freeX = (col: number, slot: number): number => {
    // Keep traps off ladders so every climb starts and ends safely
    const x = COLUMN_X[col] + 110 + slot * 170 + rand() * 40;
    return Math.abs(x - ladders[col].x) < 75 ? ladders[col].x + (slot === 0 ? -95 : 95) : x;
  };

  const foeRooms = plan.clues
    .concat(['reactor', 'lab', 'comms', 'storage', 'security', 'quarters', 'electrical', 'cryo_bay', 'oxygen', 'medbay', 'cafeteria'])
    .filter((room, i, all) => all.indexOf(room) === i && room !== plan.start);
  const foes = foeRooms.slice(0, foeCount ?? spec.imposterCount).map((room, i) => {
    const { deck, col } = cellOf(room);
    return { x: freeX(col, 1 + (i % 2)), y: DECK_FLOORS[deck] };
  });

  const kinds: StationHazardSpawn['kind'][] = spec.level >= 6
    ? ['sweep_laser', 'shock_wire', 'cryo_spill', 'sabotage_mine', 'cargo_block']
    : spec.level >= 4
    ? ['shock_wire', 'cryo_spill', 'sabotage_mine', 'cargo_block']
    : ['cryo_spill', 'cargo_block', 'shock_wire'];
  const radius = { cryo_spill: 42, shock_wire: 28, cargo_block: 24, sabotage_mine: 20, sweep_laser: 95 } as const;
  const cells: { deck: number; col: number }[] = [];
  for (let deck = 0; deck < 3; deck++) {
    for (let col = 0; col < 4; col++) {
      if (ROOM_GRID[deck][col] !== plan.start && !(deck === 2 && col === 3)) cells.push({ deck, col });
    }
  }
  const order = cells.map((c) => ({ c, k: rand() })).sort((a, b) => a.k - b.k).map((o) => o.c);
  const hazards: StationHazardSpawn[] = Array.from({ length: spec.hazardCount }, (_, i) => {
    const { deck, col } = order[i % order.length];
    const kind = kinds[i % kinds.length];
    return { x: freeX(col, i < order.length ? 1 : 0), y: DECK_FLOORS[deck], kind, radius: radius[kind] };
  });

  const coins = catwalks.filter((_, i) => i % 2 === 0).flatMap((c) => [
    { x: c.x + c.w * 0.3, y: c.y - 26 },
    { x: c.x + c.w * 0.7, y: c.y - 26 },
  ]);
  return { ladders, catwalks, walls, graph, start, clues, needed: spec.clueSteps, foes, hazards, coins };
}

/** Distance along the level used by both the HUD and the level map. */
export function describeStage(mode: GameModeId, level: LevelConfig): { label: string; value: string }[] {
  const n = level.specLevel ?? 1;
  if (mode === 'car_racing') {
    const { spec, zones } = buildRaceTrack(n, level.kind === 'bonus');
    return [
      { label: 'Laps', value: level.kind === 'endless' ? 'Endless' : level.kind === 'bonus' ? '1' : String(spec.laps) },
      { label: 'Rivals', value: level.kind === 'bonus' ? '0' : String(spec.rivals) },
      { label: 'Crevasses', value: String(zones.filter((z) => z.kind !== 'ice').length) },
    ];
  }
  if (mode === 'frostwell_quest') {
    const map = buildQuestMap(n);
    return [
      { label: 'Foes', value: level.kind === 'endless' ? 'Endless' : level.kind === 'bonus' ? '0' : String(map.foes.length) },
      { label: 'Route', value: `${Math.round(map.length / 16)} m` },
      { label: 'Climb', value: `${Math.round((560 - map.topY) / 16)} m` },
    ];
  }
  if (mode === 'stickman_wrestling') {
    const s = getBeanRaidLevelSpec(n);
    return [
      { label: 'Guards', value: String(level.enemyCount) },
      { label: 'Guard HP', value: String(s.enemyHp) },
      { label: 'Traps', value: String(level.kind === 'bonus' ? 0 : s.hazardCount) },
    ];
  }
  if (mode === 'stickman_brawl') {
    const s = getRoomEscapeLevelSpec(n);
    return [
      { label: 'Clues', value: String(s.clueSteps) },
      { label: 'Imposters', value: String(level.kind === 'bonus' ? 0 : s.imposterCount) },
      { label: 'Traps', value: String(level.kind === 'bonus' ? 0 : s.hazardCount) },
    ];
  }
  if (mode === 'shooting') {
    const { spec, foeCount } = buildOrbitMap(n, level.kind === 'bonus');
    return [
      { label: 'Foes', value: level.kind === 'endless' ? 'Endless' : String(foeCount) },
      { label: 'Foe strength', value: `×${spec.foeHp.toFixed(1)}` },
      { label: 'Flight', value: level.kind === 'endless' ? 'Endless' : `${spec.parTimeSec}s` },
    ];
  }
  const s = getGlacierRunLevelSpec(n);
  return [
    { label: 'Distance', value: level.kind === 'endless' ? 'Endless' : `${level.kind === 'bonus' ? 620 : s.stageDistanceM} m` },
    { label: 'Start speed', value: `${Math.round(s.baseSpeed / 16)} m/s` },
    { label: 'Top speed', value: `${Math.round(s.maxSpeed / 16)} m/s` },
  ];
}

/** Coins laid out on a level, so star goals match what is really there. */
export function countStageCoins(game: 'beanRaid2d' | 'roomEscape2d' | 'glacierRun2d', specLevel: number, seed = 5000 + specLevel, bonus = false): number {
  if (game === 'beanRaid2d') return buildRaidMap(specLevel, false).coins.length + (bonus ? 24 : 0);
  if (game === 'roomEscape2d') return buildStationMap(specLevel).coins.length + (bonus ? 30 : 0);
  return countDashCoins(specLevel, seed, bonus);
}
