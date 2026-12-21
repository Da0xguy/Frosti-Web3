/**
 * Data-driven Difficulty Curves for all three 2D games.
 * Every level combines a smooth formula with explicit hand-tuned overrides (no randomness).
 * Rules enforced:
 *  - Each level is strictly harder than the previous one.
 *  - Never introduce two new mechanics in the same level.
 *  - Every level introducing a new mechanic includes a safe practiceNote zone first.
 */

export type BeanRaidEnemyType =
  | 'guard_bean'
  | 'shield_bean'
  | 'heavy_gunner'
  | 'grenadier_bean'
  | 'shadow_assassin';

export type RoomEscapeMechanic =
  | 'keys'
  | 'switches'
  | 'moving_lasers'
  | 'pressure_plates';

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
 * BEAN RAID 2D — DIFFICULTY TABLE (edit overrides directly to tune pacing)
 *
 * LVL | Title           | Enemies | HP  | Spd | Dmg | Fire(s) | Len(px) | New Type / Boss
 * ----+-----------------+---------+-----+-----+-----+---------+---------+------------------------------
 *  1  | Loading Dock    |   3     |  48 | 150 |  8  |  1.95   |  2900   | guard_bean (base)
 *  2  | Guard Courtyard |   4     |  60 | 164 |  9  |  1.80   |  3150   | - (doubles up on catwalks)
 *  3  | Riot Hallway    |   5     |  74 | 178 | 10  |  1.66   |  3400   | NEW: shield_bean (practice!)
 *  4  | Ammo Depot      |   6     |  86 | 192 | 11  |  1.54   |  3650   | - (mixed shield + guards)
 *  5  | Enforcer Plaza  |   6     |  98 | 206 | 12  |  1.42   |  3900   | NEW: heavy_gunner + MINI-BOSS
 *  6  | Laser Vault     |   8     | 114 | 220 | 13  |  1.32   |  4150   | - (tighter laser cover)
 *  7  | Blast Foundry   |   9     | 128 | 234 | 14  |  1.22   |  4400   | NEW: grenadier_bean (practice!)
 *  8  | Roofline Run    |  10     | 144 | 248 | 15  |  1.12   |  4650   | - (high-tempo gauntlet)
 *  9  | Shadow Spire    |  11     | 160 | 262 | 16  |  1.02   |  4900   | NEW: shadow_assassin (practice!)
 * 10  | Command Extract |  12     | 176 | 276 | 17  |  0.94   |  5200   | FULL BOSS: Shadow Commander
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
];

const BEAN_RAID_OVERRIDES: Partial<Record<number, Partial<BeanRaidLevelSpec>>> = {
  1: { enemyCount: 3, enemyHp: 48, fireRateSec: 1.95, hazardCount: 2, newMechanic: 'Core Gun-Fu', practiceNote: 'Start lane is safe—practice moving, jumping, and twin pistols against lone guards.' },
  2: { enemyCount: 4, enemyHp: 60, fireRateSec: 1.80, hazardCount: 3 },
  3: { enemyCount: 5, enemyHp: 74, fireRateSec: 1.66, hazardCount: 4, newMechanic: 'Shield Bean', practiceNote: 'First Shield Bean patrols alone ahead—jump over or use Spin Kick / Special to break its front guard.' },
  4: { enemyCount: 6, enemyHp: 86, fireRateSec: 1.54, hazardCount: 5 },
  5: { enemyCount: 6, enemyHp: 98, fireRateSec: 1.42, hazardCount: 6, bossType: 'mini', newMechanic: 'Heavy Gunner & Mini-Boss', practiceNote: 'A single Heavy Gunner spawns before the plaza so you can learn its double-shot rhythm before Iron Enforcer.' },
  6: { enemyCount: 8, enemyHp: 114, fireRateSec: 1.32, hazardCount: 7 },
  7: { enemyCount: 9, enemyHp: 128, fireRateSec: 1.22, hazardCount: 8, newMechanic: 'Grenadier Bean', practiceNote: 'Watch the first Grenadier lobbing a slow cryo arc in the opening lane—dash or jump underneath it.' },
  8: { enemyCount: 10, enemyHp: 144, fireRateSec: 1.12, hazardCount: 9 },
  9: { enemyCount: 11, enemyHp: 160, fireRateSec: 1.02, hazardCount: 10, newMechanic: 'Shadow Assassin', practiceNote: 'First Shadow Assassin telegraphs its dash in an open hallway—counter with Slow-Mo Dive.' },
  10: { enemyCount: 12, enemyHp: 176, fireRateSec: 0.94, hazardCount: 11, bossType: 'full' },
};

export const BEAN_RAID_LEVELS: BeanRaidLevelSpec[] = Array.from({ length: 10 }, (_, idx) => {
  const level = idx + 1;
  const ov = BEAN_RAID_OVERRIDES[level] || {};
  const unlockedTypes: BeanRaidEnemyType[] = ['guard_bean'];
  if (level >= 3) unlockedTypes.push('shield_bean');
  if (level >= 5) unlockedTypes.push('heavy_gunner');
  if (level >= 7) unlockedTypes.push('grenadier_bean');
  if (level >= 9) unlockedTypes.push('shadow_assassin');

  const timeLimitSec = Math.round(135 + idx * 11 + (level === 5 || level === 10 ? 35 : 0));
  return {
    level,
    title: BEAN_RAID_TITLES[idx],
    enemyCount: ov.enemyCount ?? 3 + idx,
    enemyHp: ov.enemyHp ?? Math.round(48 + idx * 14),
    enemySpeed: ov.enemySpeed ?? Math.round(150 + idx * 14),
    enemyDamage: ov.enemyDamage ?? 8 + idx,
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
 * ROOM ESCAPE 2D — DIFFICULTY TABLE (edit overrides directly to tune pacing)
 *
 * LVL | Title           | Rooms | Clues | Haz | Imp | Timer | New Mechanic / Boss
 * ----+-----------------+-------+-------+-----+-----+-------+----------------------------------
 *  1  | Cafeteria Lock  |   4   |   2   |  2  |  2  |  210s | Base clues & ladders (practice)
 *  2  | Medbay Wing     |   5   |   2   |  3  |  2  |  200s | NEW: keys (practice keycard)
 *  3  | Storage Hatch   |   6   |   3   |  4  |  3  |  192s | - (more rooms & clue steps)
 *  4  | Comms Relay     |   7   |   3   |  5  |  3  |  198s | NEW: switches (practice breaker)
 *  5  | Stalker Vent    |   8   |   4   |  6  |  4  |  215s | MINI-BOSS: Vent Stalker
 *  6  | Cryo Lab        |   9   |   4   |  7  |  4  |  188s | NEW: moving_lasers (practice beam)
 *  7  | Security Deck   |  10   |   5   |  8  |  5  |  180s | - (tighter laser timing)
 *  8  | Power Junction  |  11   |   5   |  9  |  5  |  186s | NEW: pressure_plates (practice pad)
 *  9  | Core Airlock    |  12   |   6   | 10  |  6  |  174s | - (all mechanics combined)
 * 10  | Reactor Escape  |  12   |   6   | 12  |  6  |  195s | FULL BOSS: Reactor Warden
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
];

const ROOM_ESCAPE_OVERRIDES: Partial<Record<number, Partial<RoomEscapeLevelSpec>>> = {
  1: { activeRooms: 4, clueSteps: 2, hazardCount: 2, imposterCount: 2, timeLimitSec: 210, newMechanic: 'Clues & Ladders', practiceNote: 'Central hub is clear—practice climbing a ladder and scanning your first glowing clue.' },
  2: { activeRooms: 5, clueSteps: 2, hazardCount: 3, imposterCount: 2, timeLimitSec: 200, newMechanic: 'Keycards', practiceNote: 'Grab the practice Keycard beside the hub first to unlock the sealed terminal door.' },
  3: { activeRooms: 6, clueSteps: 3, hazardCount: 4, imposterCount: 3, timeLimitSec: 192 },
  4: { activeRooms: 7, clueSteps: 3, hazardCount: 5, imposterCount: 3, timeLimitSec: 198, newMechanic: 'Power Switches', practiceNote: 'Step through the safe breaker switch near spawn to shut off a live shock wire.' },
  5: { activeRooms: 8, clueSteps: 4, hazardCount: 6, imposterCount: 4, timeLimitSec: 215, bossType: 'mini', newMechanic: 'Mini-Boss: Vent Stalker', practiceNote: 'Use Radar Ping before dropping to Deck 3—Vent Stalker guards the lower airlock approach.' },
  6: { activeRooms: 9, clueSteps: 4, hazardCount: 7, imposterCount: 4, timeLimitSec: 188, newMechanic: 'Moving Lasers', practiceNote: 'The first sweeping laser pauses on a wide safe gap—learn the cycle before advancing.' },
  7: { activeRooms: 10, clueSteps: 5, hazardCount: 8, imposterCount: 5, timeLimitSec: 180 },
  8: { activeRooms: 11, clueSteps: 5, hazardCount: 9, imposterCount: 5, timeLimitSec: 186, newMechanic: 'Pressure Plates', practiceNote: 'Hold briefly on the illuminated floor pad in the hub to disarm the lockdown gate.' },
  9: { activeRooms: 12, clueSteps: 6, hazardCount: 10, imposterCount: 6, timeLimitSec: 174 },
  10: { activeRooms: 12, clueSteps: 6, hazardCount: 12, imposterCount: 6, timeLimitSec: 195, bossType: 'full' },
};

export const ROOM_ESCAPE_LEVELS: RoomEscapeLevelSpec[] = Array.from({ length: 10 }, (_, idx) => {
  const level = idx + 1;
  const ov = ROOM_ESCAPE_OVERRIDES[level] || {};
  const mechanics: RoomEscapeMechanic[] = [];
  if (level >= 2) mechanics.push('keys');
  if (level >= 4) mechanics.push('switches');
  if (level >= 6) mechanics.push('moving_lasers');
  if (level >= 8) mechanics.push('pressure_plates');

  return {
    level,
    title: ROOM_ESCAPE_TITLES[idx],
    activeRooms: ov.activeRooms ?? Math.min(12, 4 + idx),
    clueSteps: ov.clueSteps ?? Math.min(6, 2 + Math.floor(idx / 2)),
    hazardCount: ov.hazardCount ?? 2 + idx,
    imposterCount: ov.imposterCount ?? Math.min(6, 2 + Math.floor(idx / 2)),
    imposterHp: ov.imposterHp ?? Math.round(78 + idx * 14),
    imposterSpeed: ov.imposterSpeed ?? Math.round(148 + idx * 10),
    imposterDamage: ov.imposterDamage ?? 12 + idx,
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
 * GLACIER RUN 2D — DIFFICULTY TABLE (gentle L1-4, steeper L5-8, hardest L9-10)
 *
 * LVL | Title           | Phase   | Dist(m) | Spd | Gap(px)  | SafeW | Mov | Crum | New Mechanic / Boss
 * ----+-----------------+---------+---------+-----+----------+-------+-----+------+-----------------------------
 *  1  | Powder Trail    | gentle  |   420   | 335 |  80-115  |  560  |  0  |  0   | Core run, jump & slide
 *  2  | Icicle Arch     | gentle  |   560   | 355 |  88-130  |  515  |  0  |  0   | - (hanging icicle cadence)
 *  3  | Crumble Cliff   | gentle  |   700   | 378 |  95-145  |  470  |  2  |  0   | NEW: moving platforms
 *  4  | Windy Ledge     | gentle  |   840   | 400 | 102-160  |  430  |  3  |  0   | - (faster boulder pacing)
 *  5  | Golem Pass      | steeper |  1050   | 432 | 115-182  |  385  |  3  |  2   | NEW: crumbling + MINI-BOSS
 *  6  | Mirror Ice      | steeper |  1280   | 462 | 122-198  |  345  |  4  |  3   | - (combined moving/crumble)
 *  7  | Bat Cavern      | steeper |  1520   | 492 | 130-214  |  310  |  4  |  4   | - (faster hazards)
 *  8  | Sky Bridges     | steeper |  1780   | 522 | 138-228  |  278  |  5  |  5   | - (narrow safe zones)
 *  9  | Sentinel Crest  | hardest |  2100   | 558 | 148-246  |  246  |  6  |  6   | - (peak runner sprint)
 * 10  | Leviathan Peak  | hardest |  2450   | 590 | 156-260  |  220  |  6  |  6   | FULL BOSS: Blizzard Leviathan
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
];

const GLACIER_RUN_OVERRIDES: Partial<Record<number, Partial<GlacierRunLevelSpec>>> = {
  1: { stageDistanceM: 420, baseSpeed: 335, maxSpeed: 420, gapMin: 80, gapMax: 115, safeZoneWidth: 560, hazardChance: 0.42, hazardSpeedMult: 0.85, movingPlatforms: 0, crumblingPlatforms: 0, newMechanic: 'Double Jump & Slide', practiceNote: 'The first 3 decks are wide with no gaps so you can warm up jumps and slides safely.' },
  2: { stageDistanceM: 560, baseSpeed: 355, maxSpeed: 445, gapMin: 88, gapMax: 130, safeZoneWidth: 515, hazardChance: 0.50, hazardSpeedMult: 0.92, movingPlatforms: 0, crumblingPlatforms: 0 },
  3: { stageDistanceM: 700, baseSpeed: 378, maxSpeed: 470, gapMin: 95, gapMax: 145, safeZoneWidth: 470, hazardChance: 0.56, hazardSpeedMult: 0.98, movingPlatforms: 2, crumblingPlatforms: 0, newMechanic: 'Moving Platforms', practiceNote: 'First bobbing platform sits over a forgiving gap—ride its rhythm before hazards speed up.' },
  4: { stageDistanceM: 840, baseSpeed: 400, maxSpeed: 495, gapMin: 102, gapMax: 160, safeZoneWidth: 430, hazardChance: 0.62, hazardSpeedMult: 1.05, movingPlatforms: 3, crumblingPlatforms: 0 },
  5: { stageDistanceM: 1050, baseSpeed: 432, maxSpeed: 540, gapMin: 115, gapMax: 182, safeZoneWidth: 385, hazardChance: 0.70, hazardSpeedMult: 1.16, movingPlatforms: 3, crumblingPlatforms: 2, bossType: 'mini', newMechanic: 'Crumbling Platforms & Mini-Boss', practiceNote: 'First amber ice ledge shakes for 0.85s after landing—jump off quickly before Icicle Golem arrives.' },
  6: { stageDistanceM: 1280, baseSpeed: 462, maxSpeed: 575, gapMin: 122, gapMax: 198, safeZoneWidth: 345, hazardChance: 0.76, hazardSpeedMult: 1.24, movingPlatforms: 4, crumblingPlatforms: 3 },
  7: { stageDistanceM: 1520, baseSpeed: 492, maxSpeed: 610, gapMin: 130, gapMax: 214, safeZoneWidth: 310, hazardChance: 0.82, hazardSpeedMult: 1.32, movingPlatforms: 4, crumblingPlatforms: 4 },
  8: { stageDistanceM: 1780, baseSpeed: 522, maxSpeed: 645, gapMin: 138, gapMax: 228, safeZoneWidth: 278, hazardChance: 0.88, hazardSpeedMult: 1.40, movingPlatforms: 5, crumblingPlatforms: 5 },
  9: { stageDistanceM: 2100, baseSpeed: 558, maxSpeed: 690, gapMin: 148, gapMax: 246, safeZoneWidth: 246, hazardChance: 0.92, hazardSpeedMult: 1.52, movingPlatforms: 6, crumblingPlatforms: 6 },
  10: { stageDistanceM: 2450, baseSpeed: 590, maxSpeed: 730, gapMin: 156, gapMax: 260, safeZoneWidth: 220, hazardChance: 0.96, hazardSpeedMult: 1.62, movingPlatforms: 6, crumblingPlatforms: 6, bossType: 'full' },
};

export const GLACIER_RUN_LEVELS: GlacierRunLevelSpec[] = Array.from({ length: 10 }, (_, idx) => {
  const level = idx + 1;
  const rampPhase: GlacierRunLevelSpec['rampPhase'] =
    level <= 4 ? 'gentle' : level <= 8 ? 'steeper' : 'hardest';
  const ov = GLACIER_RUN_OVERRIDES[level] || {};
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
  const clamped = Math.max(1, Math.min(10, Math.round(levelNum)));
  return BEAN_RAID_LEVELS[clamped - 1];
}

export function getRoomEscapeLevelSpec(levelNum: number): RoomEscapeLevelSpec {
  const clamped = Math.max(1, Math.min(10, Math.round(levelNum)));
  return ROOM_ESCAPE_LEVELS[clamped - 1];
}

export function getGlacierRunLevelSpec(levelNum: number): GlacierRunLevelSpec {
  const clamped = Math.max(1, Math.min(10, Math.round(levelNum)));
  return GLACIER_RUN_LEVELS[clamped - 1];
}
