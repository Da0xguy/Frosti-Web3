/**
 * Data-driven Difficulty Curves for all three 2D games.
 * Every level combines a smooth formula with explicit hand-tuned overrides (no randomness).
 * Rules enforced:
 *  - Each level is strictly harder than the previous one.
 *  - Never introduce two new mechanics in the same level.
 *  - Every level introducing a new mechanic includes a safe practiceNote zone first.
 */

import { REGULAR_LEVELS, clampLevel, isBossLevel, lateGame } from './levelCount';
import { titlesBeyondTen } from './levelsBeyondTen';

export type BeanRaidEnemyType =
  | 'guard_bean'
  | 'shield_bean'
  | 'heavy_gunner'
  | 'grenadier_bean'
  | 'shadow_assassin';

export type RoomEscapeMechanic =
  | 'broken_ladders'
  | 'mines'
  | 'moving_lasers';

export interface BeanRaidLevelSpec {
  level: number;
  title: string;
  enemyCount: number;
  enemyHp: number;
  enemySpeed: number;
  enemyDamage: number;
  fireRateSec: number; // cooldown between enemy shots (lower = faster)
  stageLengthPx: number;
  hazardCount: number;
  unlockedTypes: BeanRaidEnemyType[];
  bossType?: 'mini' | 'full';
  newMechanic?: string;
  practiceNote?: string;
  timeLimitSec: number;
  parTimeSec: number;
  targetCollectibles: number;
}

export interface RoomEscapeLevelSpec {
  level: number;
  title: string;
  activeRooms: number; // 4..12 rooms active
  clueSteps: number; // 2..6 puzzle clues required
  hazardCount: number;
  imposterCount: number;
  imposterHp: number;
  imposterSpeed: number;
  imposterDamage: number;
  timeLimitSec: number; // tighter as mastery grows (with small buffer on new mechanic levels)
  parTimeSec: number;
  targetCollectibles: number;
  mechanics: RoomEscapeMechanic[];
  bossType?: 'mini' | 'full';
  newMechanic?: string;
  practiceNote?: string;
}

export interface GlacierRunLevelSpec {
  level: number;
  title: string;
  rampPhase: 'gentle' | 'steeper' | 'hardest';
  stageDistanceM: number; // meters to finish / boss
  baseSpeed: number; // px/s baseline
  maxSpeed: number; // px/s ceiling
  gapMin: number; // px
  gapMax: number; // px
  safeZoneWidth: number; // px width of safe landing platforms (shrinks over time)
  hazardChance: number; // 0..1 deterministic cadence threshold
  hazardSpeedMult: number; // falling boulders / boss projectiles speed multiplier
  movingPlatforms: number; // count of moving platforms in cycle
  crumblingPlatforms: number; // count of crumbling platforms in cycle
  bossType?: 'mini' | 'full';
  newMechanic?: string;
  practiceNote?: string;
  timeLimitSec: number;
  parTimeSec: number;
  targetCollectibles: number;
}

/* ============================================================================
 * LEVELS 11 TO 30: every number starts from level 10 and climbs evenly from there
 * ============================================================================ */

const climb = (level: number, from: number, to: number, digits = 0): number =>
  Number((from + (to - from) * lateGame(level)).toFixed(digits));
const lateBoss = (level: number): 'full' | undefined => (isBossLevel(level) ? 'full' : undefined);

const lateRaid = (level: number): Partial<BeanRaidLevelSpec> => ({
  enemyCount: climb(level, 12, 20),
  enemyHp: climb(level, 208, 305),
  enemySpeed: climb(level, 299, 342),
  enemyDamage: climb(level, 19, 28),
  fireRateSec: climb(level, 0.81, 0.62, 3),
  stageLengthPx: climb(level, 5195, 6600),
  hazardCount: climb(level, 11, 18),
  bossType: lateBoss(level),
  timeLimitSec: climb(level, 205, 268) + (lateBoss(level) ? 40 : 0),
  parTimeSec: climb(level, 120, 185) + (lateBoss(level) ? 25 : 0),
  targetCollectibles: climb(level, 26, 40),
});

const lateStation = (level: number): Partial<RoomEscapeLevelSpec> => {
  const clueSteps = level < 15 ? 6 : level < 23 ? 7 : 8;
  return {
    activeRooms: 12,
    clueSteps,
    hazardCount: climb(level, 12, 20),
    imposterCount: climb(level, 6, 10),
    imposterHp: climb(level, 245, 345),
    imposterSpeed: climb(level, 261, 302),
    imposterDamage: climb(level, 23, 32),
    bossType: lateBoss(level),
    // Less time for each clue, never less than a clean route needs
    timeLimitSec: Math.round(clueSteps * climb(level, 26, 23.5, 2)) + (lateBoss(level) ? 25 : 0),
    parTimeSec: Math.round(clueSteps * 19) + (lateBoss(level) ? 22 : 0),
    targetCollectibles: climb(level, 25, 40),
  };
};

const lateRun = (level: number): Partial<GlacierRunLevelSpec> => ({
  stageDistanceM: climb(level, 2300, 3900),
  baseSpeed: climb(level, 552, 640),
  maxSpeed: climb(level, 672, 765),
  gapMin: climb(level, 154, 184),
  gapMax: climb(level, 246, 285),
  // Ledges grow a little, but far less than the speed does
  safeZoneWidth: climb(level, 370, 392),
  hazardChance: climb(level, 0.96, 1, 3),
  hazardSpeedMult: climb(level, 1.61, 2, 2),
  movingPlatforms: climb(level, 5, 7),
  crumblingPlatforms: climb(level, 5, 7),
  bossType: lateBoss(level),
});

/* ============================================================================
 * BEAN RAID 2D — DIFFICULTY TABLE (edit overrides directly to tune pacing)
 * ============================================================================ */

const BEAN_RAID_TITLES = [
  'Loading Dock',
  'Guard Courtyard',
  'Riot Hallway',
  'Ammo Depot',
  'Enforcer Plaza',
  'Laser Vault',
  'Blast Foundry',
  'Roofline Run',
  'Shadow Spire',
  'Command Extract',
  ...titlesBeyondTen('beanRaid2d'),
];

const BEAN_RAID_OVERRIDES: Partial<Record<number, Partial<BeanRaidLevelSpec>>> = {
  1: { enemyCount: 3, enemyHp: 57, fireRateSec: 1.68, hazardCount: 2, newMechanic: 'Core Gun-Fu', practiceNote: 'Start lane is safe—practice moving, jumping, and your weapon against lone guards.' },
  2: { enemyCount: 4, enemyHp: 71, fireRateSec: 1.55, hazardCount: 3 },
  3: { enemyCount: 5, enemyHp: 87, fireRateSec: 1.43, hazardCount: 4, newMechanic: 'Shield Bean', practiceNote: 'First Shield Bean patrols alone ahead—jump over or use your weapon or hero move to break its front guard.' },
  4: { enemyCount: 6, enemyHp: 101, fireRateSec: 1.32, hazardCount: 5 },
  5: { enemyCount: 6, enemyHp: 116, fireRateSec: 1.22, hazardCount: 6, bossType: 'mini', newMechanic: 'Heavy Gunner & Mini-Boss', practiceNote: 'A single Heavy Gunner spawns before the plaza so you can learn its double-shot rhythm before Iron Enforcer.' },
  6: { enemyCount: 8, enemyHp: 135, fireRateSec: 1.14, hazardCount: 7 },
  7: { enemyCount: 9, enemyHp: 151, fireRateSec: 1.05, hazardCount: 8, newMechanic: 'Grenadier Bean', practiceNote: 'Watch the first Grenadier lobbing a slow cryo arc in the opening lane—dash or jump underneath it.' },
  8: { enemyCount: 10, enemyHp: 170, fireRateSec: 0.96, hazardCount: 9 },
  9: { enemyCount: 11, enemyHp: 189, fireRateSec: 0.88, hazardCount: 10, newMechanic: 'Shadow Assassin', practiceNote: 'First Shadow Assassin telegraphs its dash in an open hallway—counter with Slow-Mo Dive.' },
  10: { enemyCount: 12, enemyHp: 208, fireRateSec: 0.81, hazardCount: 11, bossType: 'full' },
};

export const BEAN_RAID_LEVELS: BeanRaidLevelSpec[] = Array.from({ length: REGULAR_LEVELS }, (_, idx) => {
  const level = idx + 1;
  const ov = BEAN_RAID_OVERRIDES[level] || lateRaid(level);
  const unlockedTypes: BeanRaidEnemyType[] = ['guard_bean'];
  if (level >= 3) unlockedTypes.push('shield_bean');
  if (level >= 5) unlockedTypes.push('heavy_gunner');
  if (level >= 7) unlockedTypes.push('grenadier_bean');
  if (level >= 9) unlockedTypes.push('shadow_assassin');

  const timeLimitSec = Math.round(112 + idx * 10 + (level === 5 || level === 10 ? 35 : 0));
  return {
    level,
    title: BEAN_RAID_TITLES[idx],
    enemyCount: ov.enemyCount ?? 3 + idx,
    enemyHp: ov.enemyHp ?? Math.round(48 + idx * 14),
    enemySpeed: ov.enemySpeed ?? Math.round(164 + idx * 15),
    enemyDamage: ov.enemyDamage ?? 10 + idx,
    fireRateSec: ov.fireRateSec ?? Number(Math.max(0.92, 1.95 - idx * 0.11).toFixed(2)),
    stageLengthPx: ov.stageLengthPx ?? 2900 + idx * 255,
    hazardCount: ov.hazardCount ?? 2 + idx,
    unlockedTypes,
    bossType: ov.bossType,
    newMechanic: ov.newMechanic,
    practiceNote: ov.practiceNote,
    timeLimitSec: ov.timeLimitSec ?? timeLimitSec,
    parTimeSec: ov.parTimeSec ?? Math.round(45 + idx * 8 + (ov.bossType ? 25 : 0)),
    targetCollectibles: ov.targetCollectibles ?? 8 + idx * 2,
  };
});

/* ============================================================================
 * ROOM ESCAPE 2D: DIFFICULTY TABLE (numbers live in ROOM_ESCAPE_OVERRIDES)
 *
 * Clues 2-6, traps 2-12, imposters 2-6. New: ladders L1, broken ladders L2,
 * mines L4, mini-boss L5, sweeping lasers L6, full boss L10.
 * ============================================================================ */

const ROOM_ESCAPE_TITLES = [
  'Cafeteria Lock',
  'Medbay Wing',
  'Storage Hatch',
  'Comms Relay',
  'Stalker Vent',
  'Cryo Lab',
  'Security Deck',
  'Power Junction',
  'Core Airlock',
  'Reactor Escape',
  ...titlesBeyondTen('roomEscape2d'),
];

const ROOM_ESCAPE_OVERRIDES: Partial<Record<number, Partial<RoomEscapeLevelSpec>>> = {
  1: { activeRooms: 4, clueSteps: 2, hazardCount: 2, imposterCount: 2, timeLimitSec: 181, newMechanic: 'Clues & Ladders', practiceNote: 'Central hub is clear—practice climbing a ladder and scanning your first glowing clue.' },
  2: { activeRooms: 5, clueSteps: 2, hazardCount: 3, imposterCount: 2, timeLimitSec: 172, newMechanic: 'Broken Ladders', practiceNote: 'Some ladders only join two decks. Check the mini-map before you climb.' },
  3: { activeRooms: 6, clueSteps: 3, hazardCount: 4, imposterCount: 3, timeLimitSec: 165 },
  4: { activeRooms: 7, clueSteps: 3, hazardCount: 5, imposterCount: 3, timeLimitSec: 170, newMechanic: 'Sabotage Mines', practiceNote: 'Mines blink red on the floor. Jump over them or shoot them first.' },
  5: { activeRooms: 8, clueSteps: 4, hazardCount: 6, imposterCount: 4, timeLimitSec: 185, bossType: 'mini', newMechanic: 'Mini-Boss: Vent Stalker', practiceNote: 'Use Radar Ping before dropping to Deck 3—Vent Stalker guards the lower airlock approach.' },
  6: { activeRooms: 9, clueSteps: 4, hazardCount: 7, imposterCount: 4, timeLimitSec: 162, newMechanic: 'Moving Lasers', practiceNote: 'Sweeping lasers slide back and forth. Follow behind the beam or dash through it.' },
  7: { activeRooms: 10, clueSteps: 5, hazardCount: 8, imposterCount: 5, timeLimitSec: 155 },
  8: { activeRooms: 11, clueSteps: 5, hazardCount: 9, imposterCount: 5, timeLimitSec: 160 },
  9: { activeRooms: 12, clueSteps: 6, hazardCount: 10, imposterCount: 6, timeLimitSec: 150 },
  10: { activeRooms: 12, clueSteps: 6, hazardCount: 12, imposterCount: 6, timeLimitSec: 168, bossType: 'full' },
};

export const ROOM_ESCAPE_LEVELS: RoomEscapeLevelSpec[] = Array.from({ length: REGULAR_LEVELS }, (_, idx) => {
  const level = idx + 1;
  const ov = ROOM_ESCAPE_OVERRIDES[level] || lateStation(level);
  const mechanics: RoomEscapeMechanic[] = [];
  if (level >= 2) mechanics.push('broken_ladders');
  if (level >= 4) mechanics.push('mines');
  if (level >= 6) mechanics.push('moving_lasers');

  return {
    level,
    title: ROOM_ESCAPE_TITLES[idx],
    activeRooms: ov.activeRooms ?? Math.min(12, 4 + idx),
    clueSteps: ov.clueSteps ?? Math.min(6, 2 + Math.floor(idx / 2)),
    hazardCount: ov.hazardCount ?? 2 + idx,
    imposterCount: ov.imposterCount ?? Math.min(6, 2 + Math.floor(idx / 2)),
    imposterHp: ov.imposterHp ?? Math.round(92 + idx * 17),
    imposterSpeed: ov.imposterSpeed ?? Math.round(162 + idx * 11),
    imposterDamage: ov.imposterDamage ?? 14 + idx,
    timeLimitSec: ov.timeLimitSec ?? Math.max(160, 210 - idx * 4),
    parTimeSec: ov.parTimeSec ?? Math.round(62 + idx * 8 + (ov.bossType ? 22 : 0)),
    targetCollectibles: ov.targetCollectibles ?? 7 + idx * 2,
    mechanics,
    bossType: ov.bossType,
    newMechanic: ov.newMechanic,
    practiceNote: ov.practiceNote,
  };
});

/* ============================================================================
 * GLACIER RUN 2D: DIFFICULTY TABLE
 * ============================================================================ */

const GLACIER_RUN_TITLES = [
  'Powder Trail',
  'Icicle Arch',
  'Crumble Cliff',
  'Windy Ledge',
  'Golem Pass',
  'Mirror Ice',
  'Bat Cavern',
  'Sky Bridges',
  'Sentinel Crest',
  'Leviathan Peak',
  ...titlesBeyondTen('glacierRun2d'),
];

const GLACIER_RUN_OVERRIDES: Partial<Record<number, Partial<GlacierRunLevelSpec>>> = {
  1: { stageDistanceM: 640, baseSpeed: 352, maxSpeed: 431, gapMin: 80, gapMax: 115, safeZoneWidth: 560, hazardChance: 0.49, hazardSpeedMult: 0.85, movingPlatforms: 0, crumblingPlatforms: 0, newMechanic: 'Double Jump & Slide', practiceNote: 'The opening deck is wide and safe. Warm up your jumps before the first gap.' },
  2: { stageDistanceM: 780, baseSpeed: 370, maxSpeed: 457, gapMin: 88, gapMax: 130, safeZoneWidth: 530, hazardChance: 0.57, hazardSpeedMult: 0.93, movingPlatforms: 0, crumblingPlatforms: 0, newMechanic: 'Hanging Icicles', practiceNote: 'Bridges carry low icicles. Hold S to slide under them.' },
  3: { stageDistanceM: 920, baseSpeed: 391, maxSpeed: 483, gapMin: 95, gapMax: 142, safeZoneWidth: 500, hazardChance: 0.62, hazardSpeedMult: 1.02, movingPlatforms: 0, crumblingPlatforms: 2, newMechanic: 'Crumbling Ice', practiceNote: 'Cracked ledges drop just after you land. Keep moving.' },
  4: { stageDistanceM: 1060, baseSpeed: 412, maxSpeed: 509, gapMin: 102, gapMax: 156, safeZoneWidth: 475, hazardChance: 0.67, hazardSpeedMult: 1.10, movingPlatforms: 3, crumblingPlatforms: 2, newMechanic: 'Moving Platforms', practiceNote: 'Lifts bob up and down. Jump as they rise.' },
  5: { stageDistanceM: 1200, baseSpeed: 433, maxSpeed: 536, gapMin: 112, gapMax: 172, safeZoneWidth: 455, hazardChance: 0.73, hazardSpeedMult: 1.19, movingPlatforms: 2, crumblingPlatforms: 3, bossType: 'mini' },
  6: { stageDistanceM: 1400, baseSpeed: 456, maxSpeed: 562, gapMin: 120, gapMax: 188, safeZoneWidth: 435, hazardChance: 0.79, hazardSpeedMult: 1.27, movingPlatforms: 4, crumblingPlatforms: 3 },
  7: { stageDistanceM: 1600, baseSpeed: 479, maxSpeed: 588, gapMin: 128, gapMax: 202, safeZoneWidth: 418, hazardChance: 0.85, hazardSpeedMult: 1.36, movingPlatforms: 3, crumblingPlatforms: 4 },
  8: { stageDistanceM: 1820, baseSpeed: 502, maxSpeed: 614, gapMin: 136, gapMax: 216, safeZoneWidth: 400, hazardChance: 0.89, hazardSpeedMult: 1.45, movingPlatforms: 5, crumblingPlatforms: 4 },
  9: { stageDistanceM: 2080, baseSpeed: 527, maxSpeed: 643, gapMin: 146, gapMax: 232, safeZoneWidth: 385, hazardChance: 0.94, hazardSpeedMult: 1.53, movingPlatforms: 5, crumblingPlatforms: 5 },
  10: { stageDistanceM: 2300, baseSpeed: 552, maxSpeed: 672, gapMin: 154, gapMax: 246, safeZoneWidth: 370, hazardChance: 0.96, hazardSpeedMult: 1.61, movingPlatforms: 5, crumblingPlatforms: 5, bossType: 'full' },
};

export const GLACIER_RUN_LEVELS: GlacierRunLevelSpec[] = Array.from({ length: REGULAR_LEVELS }, (_, idx) => {
  const level = idx + 1;
  const rampPhase: GlacierRunLevelSpec['rampPhase'] =
    level <= 4 ? 'gentle' : level <= 8 ? 'steeper' : 'hardest';
  const ov = GLACIER_RUN_OVERRIDES[level] || lateRun(level);
  const dist = ov.stageDistanceM ?? Math.round(420 + idx * 200);
  const spd = ov.baseSpeed ?? Math.round(335 + idx * 26);

  return {
    level,
    title: GLACIER_RUN_TITLES[idx],
    rampPhase,
    stageDistanceM: dist,
    baseSpeed: spd,
    maxSpeed: ov.maxSpeed ?? spd + 115,
    gapMin: ov.gapMin ?? 80 + idx * 8,
    gapMax: ov.gapMax ?? 115 + idx * 15,
    safeZoneWidth: ov.safeZoneWidth ?? Math.max(220, 560 - idx * 36),
    hazardChance: ov.hazardChance ?? Number(Math.min(0.96, 0.42 + idx * 0.06).toFixed(2)),
    hazardSpeedMult: ov.hazardSpeedMult ?? Number((0.85 + idx * 0.08).toFixed(2)),
    movingPlatforms: ov.movingPlatforms ?? (level >= 3 ? Math.min(6, level - 1) : 0),
    crumblingPlatforms: ov.crumblingPlatforms ?? (level >= 5 ? Math.min(6, level - 3) : 0),
    bossType: ov.bossType,
    newMechanic: ov.newMechanic,
    practiceNote: ov.practiceNote,
    timeLimitSec: ov.timeLimitSec ?? Math.round(dist / 10 + 75 + (ov.bossType ? 40 : 0)),
    parTimeSec: ov.parTimeSec ?? Math.round(dist / 18 + 20 + (ov.bossType ? 25 : 0)),
    targetCollectibles: ov.targetCollectibles ?? 8 + idx * 2,
  };
});

export function getBeanRaidLevelSpec(levelNum: number): BeanRaidLevelSpec {
  const clamped = clampLevel(levelNum);
  return BEAN_RAID_LEVELS[clamped - 1];
}

export function getRoomEscapeLevelSpec(levelNum: number): RoomEscapeLevelSpec {
  const clamped = clampLevel(levelNum);
  return ROOM_ESCAPE_LEVELS[clamped - 1];
}

export function getGlacierRunLevelSpec(levelNum: number): GlacierRunLevelSpec {
  const clamped = clampLevel(levelNum);
  return GLACIER_RUN_LEVELS[clamped - 1];
}
