import { REGULAR_LEVELS, clampLevel, isBossLevel, lateGame } from './levelCount';
import { bossBeyondTen, titlesBeyondTen } from './levelsBeyondTen';
import type {
  BossConfig,
  GameModeId,
  GameProgress,
  LevelConfig,
  LevelId,
  LevelKind,
  LevelSummaryRow,
  PlayerProgressDoc,
  PowerUp2DPlacement,
  PowerUpPlacement,
  ProgressionGameKey,
  SpecialLevelId,
} from '../types';
import { BEAN_RAID_2D_CONFIG } from './beanRaid2dConfig';
import { ROOM_ESCAPE_2D_CONFIG } from './roomEscape2dConfig';
import { GLACIER_RUN_2D_CONFIG } from './glacierRun2dConfig';
import { getBeanRaidLevelSpec, getGlacierRunLevelSpec, getRoomEscapeLevelSpec } from './difficultyCurves2D';
import { GAME_LEVEL_BLUEPRINTS, LEVEL_THEMES } from './levelThemesAndVariety';
import { countStageCoins } from '../lib/stageMaps';
import { readJourney } from './journey';
import { buildRaceTrack, getRaceSpec } from '../games/raceTracks';
import { buildQuestMap, getQuestSpec } from '../games/questMaps';
import { buildOrbitMap, getOrbitSpec } from '../games/orbitMaps';
import { DashCourse, PER_M } from '../games/dashCourse';

export const PROGRESSION_GAME_KEYS: ProgressionGameKey[] = [
  'frostwell3d',
  'buggy3d',
  'shooter3d',
  'beanRaid2d',
  'roomEscape2d',
  'glacierRun2d',
];

export const SPECIAL_LEVEL_IDS: SpecialLevelId[] = [
  'bonus_1',
  'bonus_2',
  'bonus_3',
  'endless',
  'daily',
];

export const GAME_MODE_TO_KEY: Record<GameModeId, ProgressionGameKey> = {
  frostwell_quest: 'frostwell3d',
  car_racing: 'buggy3d',
  shooting: 'shooter3d',
  stickman_wrestling: 'beanRaid2d',
  stickman_brawl: 'roomEscape2d',
  stickman_run: 'glacierRun2d',
};

export const KEY_TO_GAME_MODE: Record<ProgressionGameKey, GameModeId> = {
  frostwell3d: 'frostwell_quest',
  buggy3d: 'car_racing',
  shooter3d: 'shooting',
  beanRaid2d: 'stickman_wrestling',
  roomEscape2d: 'stickman_brawl',
  glacierRun2d: 'stickman_run',
};

export const GAME_KEY_LABELS: Record<ProgressionGameKey, string> = {
  frostwell3d: 'Frosti Quest',
  buggy3d: 'Frosti Drift',
  shooter3d: 'Frosti Orbit',
  beanRaid2d: 'Frosti Strike',
  roomEscape2d: 'Frosti Station',
  glacierRun2d: 'Frosti Dash',
};

/** Safe migration for legacy 'survival' / 'survival3d' save keys. */
export function migrateGameModeId(raw?: string | null): GameModeId {
  if (raw === 'survival' || raw === 'survival3d' || raw === 'frostwell3d' || !raw) {
    return 'frostwell_quest';
  }
  const valid: GameModeId[] = [
    'frostwell_quest',
    'car_racing',
    'shooting',
    'stickman_brawl',
    'stickman_wrestling',
    'stickman_run',
  ];
  return valid.includes(raw as GameModeId) ? (raw as GameModeId) : 'frostwell_quest';
}

export function migrateProgressionGameKey(raw?: string | null): ProgressionGameKey {
  if (raw === 'survival3d' || raw === 'survival' || !raw) return 'frostwell3d';
  if ((PROGRESSION_GAME_KEYS as string[]).includes(raw)) return raw as ProgressionGameKey;
  return 'frostwell3d';
}

export function toProgressionGameKey(modeOrKey: GameModeId | ProgressionGameKey | string): ProgressionGameKey {
  if (modeOrKey === 'survival3d' || modeOrKey === 'survival') return 'frostwell3d';
  if ((PROGRESSION_GAME_KEYS as string[]).includes(modeOrKey)) {
    return modeOrKey as ProgressionGameKey;
  }
  return GAME_MODE_TO_KEY[modeOrKey as GameModeId] || 'frostwell3d';
}

export function getTodayUtcDateString(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function hashDateSeed(dateStr: string, game: ProgressionGameKey): number {
  const input = `${dateStr}:${game}:yeti_flurry_daily_v1`;
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const ENEMY_TIERS: Record<ProgressionGameKey, { base: string[]; l3: string; l5: string; l7: string; l9: string }> = {
  frostwell3d: {
    base: ['frost_wolf', 'ice_sentry'],
    l3: 'pass_warden',
    l5: 'crystal_golem',
    l7: 'storm_stalker',
    l9: 'frost_guardian',
  },
  buggy3d: {
    base: ['drift_bot'],
    l3: 'hazard_barrel',
    l5: 'turbo_phantom',
    l7: 'cryo_spinner',
    l9: 'slipstream_ace',
  },
  shooter3d: {
    base: ['cryo_drone'],
    l3: 'strafe_turret',
    l5: 'shield_drone',
    l7: 'frost_sniper',
    l9: 'nova_core',
  },
  beanRaid2d: {
    base: ['guard_bean'],
    l3: 'shield_bean',
    l5: 'heavy_gunner',
    l7: 'grenadier_bean',
    l9: 'shadow_assassin',
  },
  roomEscape2d: {
    base: ['vent_scout'],
    l3: 'laser_sweeper',
    l5: 'imposter_brute',
    l7: 'cloaked_hunter',
    l9: 'reactor_drone',
  },
  glacierRun2d: {
    base: ['ice_slime'],
    l3: 'icicle_dropper',
    l5: 'frost_charger',
    l7: 'snow_bat',
    l9: 'glacier_sentinel',
  },
};

function getUnlockedEnemies(game: ProgressionGameKey, levelNum: number): string[] {
  const tier = ENEMY_TIERS[game];
  const out = [...tier.base];
  if (levelNum >= 3) out.push(tier.l3);
  if (levelNum >= 5) out.push(tier.l5);
  if (levelNum >= 7) out.push(tier.l7);
  if (levelNum >= 9) out.push(tier.l9);
  return out;
}

const BOSS_SPECS: Record<ProgressionGameKey, { mid: BossConfig; final: BossConfig }> = {
  frostwell3d: {
    mid: {
      id: 'crystal_golem_alpha',
      name: 'Hollow Warden',
      title: 'Keeper of Crystal Hollow',
      maxHp: 420,
      phases: 2,
      attackPatterns: ['Ice Ring Slam', 'Crystal Shard'],
      accentHex: '#38bdf8',
    },
    final: {
      id: 'glacial_overlord',
      name: 'Glacial Overlord',
      title: 'Mini-Boss · Sovereign of the Well',
      maxHp: 780,
      phases: 3,
      attackPatterns: ['Frost Meteor Nova', 'Stalker Summon', 'Charge Rush'],
      accentHex: '#f43f5e',
    },
  },
  buggy3d: {
    mid: {
      id: 'turbo_phantom',
      name: 'Turbo Phantom',
      title: 'Slipstream Boss Rival',
      maxHp: 300,
      phases: 2,
      attackPatterns: ['Nitro Surge', 'Cryo Mine Drop'],
      accentHex: '#a855f7',
    },
    final: {
      id: 'drift_monarch',
      name: 'Drift Monarch',
      title: 'Apex Circuit Boss',
      maxHp: 520,
      phases: 3,
      attackPatterns: ['Apex Cutback', 'EMP Shockwave', 'Triple Boost'],
      accentHex: '#f59e0b',
    },
  },
  shooter3d: {
    mid: {
      id: 'cryo_interceptor',
      name: 'Cryo Interceptor',
      title: 'First Ship of the Fleet',
      maxHp: 1400,
      phases: 2,
      attackPatterns: ['Fan Volley', 'Ring Burst'],
      accentHex: '#22d3ee',
    },
    final: {
      id: 'orbital_sentinel',
      name: 'Orbital Sentinel',
      title: 'Eye of the Fleet',
      maxHp: 2200,
      phases: 3,
      attackPatterns: ['Fan Volley', 'Ring Burst', 'Spiral Storm'],
      accentHex: '#f43f5e',
    },
  },
  beanRaid2d: {
    mid: {
      id: 'iron_enforcer',
      name: 'Iron Enforcer',
      title: 'Compound Mid-Boss',
      maxHp: 360,
      phases: 2,
      attackPatterns: ['Riot Shot', 'Flashbang Dash'],
      accentHex: '#fb923c',
    },
    final: {
      id: 'shadow_commander',
      name: 'Shadow Commander',
      title: 'Extraction Boss',
      maxHp: 640,
      phases: 3,
      attackPatterns: ['Twin Burst', 'Air Strike', 'Shadow Teleport'],
      accentHex: '#ef4444',
    },
  },
  roomEscape2d: {
    mid: {
      id: 'vent_stalker',
      name: 'Vent Stalker',
      title: 'Station Alpha Imposter',
      maxHp: 340,
      phases: 2,
      attackPatterns: ['Vent Ambush', 'Lights Out Pulse'],
      accentHex: '#c084fc',
    },
    final: {
      id: 'reactor_warden',
      name: 'Reactor Warden',
      title: 'Airlock Guardian Boss',
      maxHp: 600,
      phases: 3,
      attackPatterns: ['Thermal Sweep', 'Lockdown Surge', 'Clone Decoy'],
      accentHex: '#f43f5e',
    },
  },
  glacierRun2d: {
    mid: {
      id: 'icicle_golem',
      name: 'Icicle Golem',
      title: 'Ridge Crusher',
      maxHp: 620,
      phases: 2,
      attackPatterns: ['Boulder Throw', 'Double Throw'],
      accentHex: '#38bdf8',
    },
    final: {
      id: 'blizzard_leviathan',
      name: 'Blizzard Leviathan',
      title: 'Summit Boss',
      maxHp: 1400,
      phases: 3,
      attackPatterns: ['Boulder Throw', 'Double Throw', 'Fast Throw'],
      accentHex: '#f59e0b',
    },
  },
};

const LEVEL_TITLES: Record<ProgressionGameKey, string[]> = {
  frostwell3d: [
    'Embers of Frostwell',
    'Gather Before the Storm',
    'Span the Frozen Stream',
    'A Cub in the Pines',
    'Walk on Mirror Ice',
    'Echoes of Crystal Hollow',
    'Howling Pass Trial',
    'Ruined Watchtower',
    'The Frost Guardian',
    'Light the Beacon',
    ...titlesBeyondTen('frostwell3d'),
  ],
  buggy3d: [
    'Coastal Warmup',
    'Glacier Bend',
    'Barrel Chicane',
    'Ice Switchback',
    'Phantom Cup',
    'Canyon Hairpin',
    'Spinner Gauntlet',
    'Aurora Sprint',
    'Slipstream Trial',
    'Monarch Grand Prix',
    ...titlesBeyondTen('buggy3d'),
  ],
  shooter3d: [
    'First Flight',
    'Weaver Waves',
    'Ice Belt',
    'Gun Rocks',
    'The Interceptor',
    'Laser Row',
    'Pincer Sky',
    'Red Line',
    'Dark Pull',
    'The Sentinel',
    ...titlesBeyondTen('shooter3d'),
  ],
  beanRaid2d: [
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
  ],
  roomEscape2d: [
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
  ],
  glacierRun2d: [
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
  ],
};

/**
 * Strategic power-up placements. Pickups are scarce on purpose: one or two per level,
 * a heal before a boss, and slow respawns in endless runs.
 */
function buildHandPlacedPowerUps(
  game: ProgressionGameKey,
  levelNum: number,
  kind: LevelKind
): PowerUpPlacement[] {
  if (game === 'frostwell3d' || game === 'buggy3d') {
    const spots: { kind: PowerUpPlacement['kind']; x: number }[] =
      game === 'frostwell3d'
        ? buildQuestMap(levelNum).powers
        : buildRaceTrack(levelNum, kind === 'bonus').features.flatMap((f) => (f.power ? [{ kind: f.power, x: f.x }] : []));
    const length = game === 'frostwell3d' ? buildQuestMap(levelNum).length : buildRaceTrack(levelNum).length;
    return spots.map((p, i) => ({ id: `pu_${game}_${i}`, kind: p.kind, nx: p.x / length, ny: 0.5, zoneLabel: 'On the route' }));
  }
  if (game === 'shooter3d' || game === 'glacierRun2d') {
    const found = new Set<PowerUpPlacement['kind']>();
    if (game === 'shooter3d') buildOrbitMap(levelNum, kind === 'bonus').spawns.forEach((s) => s.kind === 'power' && found.add(s.power));
    else {
      const seed = GAME_LEVEL_BLUEPRINTS.glacierRun2d[levelNum - 1].layoutSeed;
      const course = new DashCourse(levelNum, kind === 'bonus' ? undefined : seed, kind === 'bonus');
      course.extendTo(course.finishS);
      course.items.forEach((i) => i.power && found.add(i.power));
    }
    return [...found].map((k, i) => ({ id: `pu_${game}_${i}`, kind: k, nx: 0.5, ny: 0.5, zoneLabel: 'On the route' }));
  }
  const is2D = true;

  if (kind === 'bonus') {
    return [
      { id: 'pu_mag_bonus_1', kind: 'magnet', nx: is2D ? 0.14 : 0.34, ny: is2D ? 0.62 : 0.42, zoneLabel: 'Coin Strip Entry' },
    ];
  }

  if (kind === 'endless') {
    return [
      { id: 'pu_end_heal', kind: 'heal', nx: is2D ? 0.22 : 0.5, ny: is2D ? 0.68 : 0.72, zoneLabel: 'Safe Alcove', respawnSeconds: 45 },
      { id: 'pu_end_shield', kind: 'shield', nx: is2D ? 0.48 : 0.28, ny: is2D ? 0.5 : 0.48, zoneLabel: 'West Barrier', respawnSeconds: 50 },
    ];
  }

  if (is2D) {
    if (kind === 'boss') {
      return [
        { id: 'pu_b_heal', kind: 'heal', nx: 0.16, ny: 0.74, zoneLabel: 'Before Boss Gate' },
        { id: 'pu_b_shield', kind: 'shield', nx: 0.38, ny: 0.52, zoneLabel: 'Boss Arena Entry' },
        { id: 'pu_b_rage', kind: 'rage', nx: 0.66, ny: 0.44, zoneLabel: 'Boss Phase Surge' },
      ];
    }
    const list: PowerUpPlacement[] = [
      { id: 'pu_2d_shield', kind: 'shield', nx: 0.24, ny: 0.64, zoneLabel: 'Pre-Hazard Corridor' },
      { id: 'pu_2d_magnet', kind: 'magnet', nx: 0.46, ny: 0.34, zoneLabel: 'High Coin Route', riskySidePath: true },
    ];
    if (levelNum <= 6) {
      list.push({ id: 'pu_2d_heal', kind: 'heal', nx: 0.62, ny: 0.72, zoneLabel: 'After Checkpoint' });
    }
    if (levelNum <= 4 || levelNum === 7 || levelNum === 9) {
      list.push({ id: 'pu_2d_rage', kind: 'rage', nx: 0.78, ny: 0.54, zoneLabel: 'Big Wave Entry' });
    }
    return list.slice(0, levelNum >= 8 ? 2 : levelNum >= 5 ? 3 : 4);
  }

  // 3D Arena (Survival & Shooter)
  if (kind === 'boss') {
    return [
      { id: 'pu_3d_heal', kind: 'heal', nx: 0.5, ny: 0.74, zoneLabel: 'Pre-Boss Staging' },
      { id: 'pu_3d_shield', kind: 'shield', nx: 0.28, ny: 0.52, zoneLabel: 'Boss Arena West' },
      { id: 'pu_3d_rage', kind: 'rage', nx: 0.72, ny: 0.52, zoneLabel: 'Boss Arena East' },
    ];
  }
  const placements: PowerUpPlacement[] = [
    { id: 'pu_3d_shield', kind: 'shield', nx: 0.26, ny: 0.38, zoneLabel: 'Before Hazard Arc' },
    { id: 'pu_3d_rage', kind: 'rage', nx: 0.74, ny: 0.4, zoneLabel: 'Wave Start Flank' },
  ];
  if (levelNum <= 7) {
    placements.push({ id: 'pu_3d_heal', kind: 'heal', nx: 0.5, ny: 0.76, zoneLabel: 'Safe South Checkpoint' });
  }
  if (levelNum <= 5) {
    placements.push({ id: 'pu_3d_magnet', kind: 'magnet', nx: 0.5, ny: 0.22, zoneLabel: 'Outer Drop Alcove', riskySidePath: true });
  }
  return placements.slice(0, levelNum >= 8 ? 2 : levelNum >= 5 ? 3 : 4);
}

function getConfigured2DPowerUps(
  game: ProgressionGameKey,
  levelNum: number
): PowerUp2DPlacement[] | undefined {
  // Later levels reuse the ten pickup lists, on their own maps
  const row = ((levelNum - 1) % 10) + 1;
  const base =
    game === 'beanRaid2d' ? BEAN_RAID_2D_CONFIG.powerUpsByLevel[row]
    : game === 'roomEscape2d' ? ROOM_ESCAPE_2D_CONFIG.powerUpsByLevel[row]
    : game === 'glacierRun2d' ? GLACIER_RUN_2D_CONFIG.powerUpsByLevel[row]
    : undefined;
  if (!base) return undefined;
  // One helper from the level's own list (a heal before bosses) plus one weapon from level 3 on
  const boss = isBossLevel(levelNum);
  const helper = boss ? base.filter((p) => p.kind === 'heal').slice(0, 1) : [base[levelNum % base.length]];
  if (levelNum < 3) return helper;
  return [...helper, { id: `pu_weapon_${levelNum}`, kind: levelNum % 2 ? 'frost_blade' : 'triple_shot', nx: 0.55, ny: 0.62, zoneLabel: 'Weapon Cache' }];
}

function buildRegularLevel(game: ProgressionGameKey, num: number): LevelConfig {
  const isBoss = isBossLevel(num);
  const kind: LevelKind = isBoss ? 'boss' : 'regular';
  const idx = num - 1;
  const title = LEVEL_TITLES[game][idx];
  const gameMode = KEY_TO_GAME_MODE[game];
  const t = Math.min(1, idx / 9) + lateGame(num) * 0.6; // 0..1 over ten levels, then a slower climb

  const boss = isBoss
    ? num === 5
      ? BOSS_SPECS[game].mid
      : num === 10
      ? BOSS_SPECS[game].final
      : bossBeyondTen(game, num)
    : undefined;

  const baseScale = 1 + t * 1.15;
  const bossBump = isBoss ? 1.18 : 1;

  const bp = GAME_LEVEL_BLUEPRINTS[game][idx];
  const theme = LEVEL_THEMES[bp.themeId];
  const themeTintHex = theme.accentHex;
  const themeTintLabel = theme.name;

  const rewardCoins = 40 + num * 18 + (isBoss ? 120 : 0);
  const reward = isBoss
    ? num === 5
      ? {
          coins: rewardCoins,
          badge: `${game}_boss_5`,
          cosmeticId: 'scarf_aurora',
          label: `${boss?.name} Slayer Badge`,
        }
      : num > 10
      ? {
          coins: rewardCoins + num * 6,
          badge: `${game}_boss_${num}`,
          label: num === REGULAR_LEVELS ? `${GAME_KEY_LABELS[game]} Legend` : `${boss?.name} Slayer Badge`,
        }
      : {
          coins: rewardCoins,
          badge: `${game}_master_10`,
          colorwayId: 'golden_frost' as const,
          label: `Golden Frost + ${GAME_KEY_LABELS[game]} Master`,
        }
    : { coins: rewardCoins };

  const powerUps = buildHandPlacedPowerUps(game, num, kind);
  const powerUps2D = getConfigured2DPowerUps(game, num);

  if (game === 'buggy3d') {
    const spec = getRaceSpec(num);
    const { laps, timeLimitSec } = spec;
    const checkpoints = 4;
    return {
      game,
      gameMode,
      id: String(num) as LevelId,
      order: num,
      kind,
      title,
      objective:
        spec.goal === 'boss'
          ? `Beat ${boss!.name} over ${laps} laps, or wreck it`
          : spec.goal === 'clock'
          ? `${laps} laps against the clock. Checkpoints add time`
          : spec.goal === 'knockout'
          ? `${laps} laps. The last racer each lap is out`
          : spec.goal === 'coins'
          ? `Collect ${spec.coinGoal} coins, then finish ${laps} laps`
          : `Finish in the top 3 over ${laps} laps`,
      objectiveType: bp.objectiveType,
      signatureMechanic: bp.mechanic,
      mechanicLabel: bp.mechanicLabel,
      introTip: bp.introTip,
      difficultyRating: bp.difficulty,
      layoutId: bp.layoutId,
      layoutSeed: bp.layoutSeed,
      theme,
      landmarks: bp.landmarks,
      hazards: bp.hazards,
      raceTrackKey: bp.raceTrackKey,
      windStrength: bp.windStrength,
      iceCoverage: bp.iceCoverage,
      isReversedTrack: Boolean(bp.isReversedTrack),
      isNightLevel: Boolean(theme.isNight),
      themeTintHex,
      themeTintLabel,
      enemyCount: spec.rivals,
      enemyHpMult: Number((baseScale * bossBump).toFixed(2)),
      enemySpeedMult: Number((0.88 + t * 0.42 + (isBoss ? 0.08 : 0)).toFixed(2)),
      // Longer grids and races land more hits, so each one costs a little less
      enemyDamageMult: Number((num <= 10 ? 0.95 + t * 0.55 : ((1.42 - lateGame(num) * 0.12) * 3) / laps * (spec.rivals > 6 ? 0.88 : 1)).toFixed(2)),
      spawnRateMult: Number((0.9 + t * 0.5).toFixed(2)),
      waveCount: laps,
      unlockedEnemyTypes: getUnlockedEnemies(game, num),
      laps,
      checkpoints,
      timeLimitSec,
      obstacleCount: buildRaceTrack(num).features.filter((f) => ['rock', 'barrel', 'log', 'vent'].includes(f.kind)).length,
      specLevel: num,
      mechanicIntroduced: spec.twist,
      parTimeSec: spec.parTimeSec,
      targetCollectibles: spec.coinGoal,
      minClearTimeSec: 12,
      maxPlausibleScore: 14000 + num * 1500 + (isBoss ? 2500 : 0),
      powerUps,
      boss,
      unlockRequirement: num === 1 ? undefined : { type: 'level_complete', level: num - 1 },
      reward,
    };
  }

  if (game === 'frostwell3d') {
    const spec = getQuestSpec(num);
    const map = buildQuestMap(num);
    return {
      game,
      gameMode,
      id: String(num) as LevelId,
      order: num,
      kind,
      title,
      objective: map.goals.filter((g) => g.kind !== 'talk').slice(0, 3).map((g) => g.label).join(', then '),
      objectiveType: bp.objectiveType,
      signatureMechanic: bp.mechanic,
      mechanicLabel: bp.mechanicLabel,
      introTip: bp.introTip,
      difficultyRating: bp.difficulty,
      layoutId: bp.layoutId,
      layoutSeed: bp.layoutSeed,
      theme,
      landmarks: bp.landmarks,
      hazards: bp.hazards,
      windStrength: bp.windStrength,
      isNightLevel: Boolean(theme.isNight),
      themeTintHex,
      themeTintLabel,
      enemyCount: map.foes.length,
      enemyHpMult: Number((spec.foeHp / 52).toFixed(2)),
      enemySpeedMult: spec.foeSpeed,
      enemyDamageMult: Number((spec.foeDamage / 11).toFixed(2)),
      spawnRateMult: 1,
      waveCount: 1,
      unlockedEnemyTypes: getUnlockedEnemies(game, num),
      specLevel: num,
      mechanicIntroduced: spec.twist,
      timeLimitSec: spec.timeLimitSec,
      parTimeSec: spec.parTimeSec,
      targetCollectibles: Math.round(map.coins.length * 0.8),
      minClearTimeSec: 12,
      maxPlausibleScore: 16000 + num * 1800 + (isBoss ? 5000 : 0),
      powerUps,
      boss,
      unlockRequirement: num === 1 ? undefined : { type: 'level_complete', level: num - 1 },
      reward,
    };
  }

  if (game === 'shooter3d') {
    const spec = getOrbitSpec(num);
    const map = buildOrbitMap(num);
    return {
      game,
      gameMode,
      id: String(num) as LevelId,
      order: num,
      kind,
      title,
      objective:
        spec.goal === 'boss'
          ? `Fly to ${boss!.name} and bring it down`
          : spec.goal === 'hunt'
          ? `Shoot down ${spec.huntGoal} foes, then reach the star gate`
          : spec.goal === 'coins'
          ? `Collect ${spec.coinGoal} coins, then reach the star gate`
          : 'Fly to the star gate in one piece',
      objectiveType: bp.objectiveType,
      signatureMechanic: bp.mechanic,
      mechanicLabel: bp.mechanicLabel,
      introTip: bp.introTip,
      difficultyRating: bp.difficulty,
      layoutId: bp.layoutId,
      layoutSeed: bp.layoutSeed,
      theme,
      landmarks: bp.landmarks,
      hazards: bp.hazards,
      isNightLevel: Boolean(theme.isNight),
      themeTintHex,
      themeTintLabel,
      enemyCount: map.foeCount,
      enemyHpMult: Number(spec.foeHp.toFixed(2)),
      enemySpeedMult: Number((spec.shotSpeed / 250).toFixed(2)),
      enemyDamageMult: Number((spec.foeDamage / 10).toFixed(2)),
      spawnRateMult: 1,
      waveCount: 1,
      unlockedEnemyTypes: getUnlockedEnemies(game, num),
      specLevel: num,
      mechanicIntroduced: spec.twist,
      timeLimitSec: spec.timeLimitSec,
      parTimeSec: spec.parTimeSec,
      targetCollectibles: spec.coinGoal,
      minClearTimeSec: 12,
      maxPlausibleScore: 45000 + num * 5000,
      powerUps,
      boss,
      unlockRequirement: num === 1 ? undefined : { type: 'level_complete', level: num - 1 },
      reward,
    };
  }

  // 2D games: every number comes from the per-level difficulty tables
  const raid = getBeanRaidLevelSpec(num);
  const station = getRoomEscapeLevelSpec(num);
  const run = getGlacierRunLevelSpec(num);
  const spec = game === 'beanRaid2d' ? raid : game === 'roomEscape2d' ? station : run;
  const enemyCount = game === 'beanRaid2d' ? raid.enemyCount : game === 'roomEscape2d' ? station.imposterCount : 0;
  const clueSteps = game === 'roomEscape2d' ? station.clueSteps : undefined;
  // The course sets the running speed, so a clean run always takes about this long
  const runTime = Math.round((run.stageDistanceM * PER_M * 2) / (run.baseSpeed + run.maxSpeed) + 4 + (isBoss ? 25 : 0));

  return {
    game,
    gameMode,
    id: String(num) as LevelId,
    order: num,
    kind,
    title,
    objective: isBoss
      ? game === 'glacierRun2d' ? `Catch ${boss!.name}, beat it, then reach the flag` : `Clear the stage and defeat ${boss!.name}`
      : game === 'roomEscape2d'
      ? `Solve ${clueSteps} clues and escape through the airlock`
      : game === 'glacierRun2d'
      ? `Outrun the avalanche for ${run.stageDistanceM} m`
      : `Clear ${enemyCount} guards and reach the exit`,
    objectiveType: bp.objectiveType,
    signatureMechanic: bp.mechanic,
    mechanicLabel: bp.mechanicLabel,
    introTip: bp.introTip,
    difficultyRating: bp.difficulty,
    layoutId: bp.layoutId,
    layoutSeed: bp.layoutSeed,
    theme,
    landmarks: bp.landmarks,
    hazards: bp.hazards,
    windStrength: bp.windStrength,
    iceCoverage: bp.iceCoverage,
    isNightLevel: Boolean(theme.isNight),
    themeTintHex,
    themeTintLabel,
    enemyCount,
    enemyHpMult: Number((raid.enemyHp / 48).toFixed(2)),
    enemySpeedMult: Number((raid.enemySpeed / 150).toFixed(2)),
    enemyDamageMult: Number((raid.enemyDamage / 8).toFixed(2)),
    spawnRateMult: Number((1.95 / raid.fireRateSec).toFixed(2)),
    waveCount: 1,
    unlockedEnemyTypes: getUnlockedEnemies(game, num),
    specLevel: num,
    mechanicIntroduced: spec.newMechanic,
    practiceSection: game !== 'glacierRun2d' && Boolean(spec.newMechanic && spec.practiceNote),
    clueSteps,
    timeLimitSec: game === 'glacierRun2d' ? Math.round(runTime * 1.6 + 40) : spec.timeLimitSec,
    parTimeSec: game === 'glacierRun2d' ? runTime : spec.parTimeSec,
    targetCollectibles: coinGoal(game, num, game === 'glacierRun2d' ? (isBoss ? 0.4 : 0.55) : 0.8, bp.layoutSeed),
    minClearTimeSec: 6,
    maxPlausibleScore: (game === 'glacierRun2d' ? 30000 + num * 3000 : 9000 + num * 1600) + (isBoss ? 4000 : 0),
    powerUps,
    powerUps2D,
    boss,
    unlockRequirement: num === 1 ? undefined : { type: 'level_complete', level: num - 1 },
    reward,
  };
}

/** Share of a level's coins that counts as a full haul. */
function coinGoal(game: ProgressionGameKey, level: number, share: number, seed?: number, bonus = false): number {
  if (game === 'buggy3d') return Math.round(buildRaceTrack(level, bonus).coinCount * share);
  if (game === 'frostwell3d') {
    const map = buildQuestMap(level);
    const extra = map.blocks.reduce((n, b) => n + Math.max(0, Math.ceil((b.w - 140) / 130)), 0);
    return Math.round((map.coins.length + (bonus ? extra : 0)) * Math.min(share, 0.75));
  }
  if (game === 'shooter3d') return Math.round(buildOrbitMap(level, bonus).coinCount * share);
  return Math.max(1, Math.round(countStageCoins(game, level, seed, bonus) * share));
}

function buildSpecialLevels(game: ProgressionGameKey): LevelConfig[] {
  const gameMode = KEY_TO_GAME_MODE[game];
  const bonusDefs: { id: SpecialLevelId; reqLevel: number; title: string; rewardCoins: number; badge: string }[] = [
    { id: 'bonus_1', reqLevel: 3, title: 'Coin Vault I', rewardCoins: 180, badge: 'treasure_scout' },
    { id: 'bonus_2', reqLevel: 6, title: 'Coin Vault II', rewardCoins: 260, badge: 'treasure_hunter' },
    { id: 'bonus_3', reqLevel: 9, title: 'Coin Vault III', rewardCoins: 360, badge: 'treasure_legend' },
  ];

  const bonuses: LevelConfig[] = bonusDefs.map((b, i) => ({
    game,
    gameMode,
    id: b.id,
    order: REGULAR_LEVELS + 1 + i,
    kind: 'bonus',
    title: b.title,
    objective: 'No-penalty bonus! Collect every coin & drop',
    themeTintHex: ['#22d3ee', '#34d399', '#fbbf24'][i],
    themeTintLabel: ['Aurora Mint', 'Glacier Emerald', 'Golden Rush'][i],
    enemyCount: 0,
    enemyHpMult: 0.5,
    enemySpeedMult: 0.5,
    enemyDamageMult: 0,
    spawnRateMult: 0,
    waveCount: 1,
    unlockedEnemyTypes: [],
    laps: game === 'buggy3d' ? 1 : undefined,
    checkpoints: game === 'buggy3d' ? 4 : undefined,
    specLevel: b.reqLevel,
    clueSteps: game === 'roomEscape2d' ? 2 : undefined,
    timeLimitSec: [60, 75, 95][i],
    parTimeSec: [48, 62, 80][i],
    targetCollectibles: coinGoal(game, b.reqLevel, 0.9, undefined, true),
    minClearTimeSec: 4,
    maxPlausibleScore: 8000 + i * 2500,
    powerUps: buildHandPlacedPowerUps(game, 1, 'bonus'),
    unlockRequirement: { type: 'level_complete', level: b.reqLevel },
    reward: {
      coins: b.rewardCoins,
      badge: b.badge,
      cosmeticId: ['scarf_aurora', 'hat_crown', 'outfit_cyber'][i],
      colorwayId: i === 2 ? 'golden_frost' : undefined,
      label: `${b.title} +${b.rewardCoins} Coins`,
    },
  }));

  const endless: LevelConfig = {
    game,
    gameMode,
    id: 'endless',
    order: REGULAR_LEVELS + 4,
    kind: 'endless',
    title: 'Endless Challenge',
    objective: 'Survive infinite escalating waves for leaderboard glory',
    themeTintHex: '#a855f7',
    themeTintLabel: 'Void Infinite',
    enemyCount: 8,
    enemyHpMult: 1.5,
    enemySpeedMult: 1.18,
    enemyDamageMult: 1.25,
    spawnRateMult: 1.35,
    waveCount: 99,
    unlockedEnemyTypes: getUnlockedEnemies(game, 10),
    laps: game === 'buggy3d' ? 99 : undefined,
    checkpoints: game === 'buggy3d' ? 6 : undefined,
    specLevel: game === 'frostwell3d' ? 10 : game === 'shooter3d' ? 8 : 5,
    clueSteps: game === 'roomEscape2d' ? 4 : undefined,
    timeLimitSec: 900,
    parTimeSec: 120,
    targetCollectibles: 25,
    minClearTimeSec: 5,
    maxPlausibleScore: 150000,
    powerUps: buildHandPlacedPowerUps(game, 10, 'endless'),
    unlockRequirement: { type: 'level_complete', level: 10 },
    reward: {
      coins: 120,
      badge: `${game}_endless_runner`,
      cosmeticId: 'hat_crown',
      label: 'Endless Crown Badge',
    },
  };

  return [...bonuses, endless];
}

const STATIC_CONFIGS: Record<ProgressionGameKey, LevelConfig[]> = {
  frostwell3d: [...Array.from({ length: REGULAR_LEVELS }, (_, i) => buildRegularLevel('frostwell3d', i + 1)), ...buildSpecialLevels('frostwell3d')],
  buggy3d: [...Array.from({ length: REGULAR_LEVELS }, (_, i) => buildRegularLevel('buggy3d', i + 1)), ...buildSpecialLevels('buggy3d')],
  shooter3d: [...Array.from({ length: REGULAR_LEVELS }, (_, i) => buildRegularLevel('shooter3d', i + 1)), ...buildSpecialLevels('shooter3d')],
  beanRaid2d: [...Array.from({ length: REGULAR_LEVELS }, (_, i) => buildRegularLevel('beanRaid2d', i + 1)), ...buildSpecialLevels('beanRaid2d')],
  roomEscape2d: [...Array.from({ length: REGULAR_LEVELS }, (_, i) => buildRegularLevel('roomEscape2d', i + 1)), ...buildSpecialLevels('roomEscape2d')],
  glacierRun2d: [...Array.from({ length: REGULAR_LEVELS }, (_, i) => buildRegularLevel('glacierRun2d', i + 1)), ...buildSpecialLevels('glacierRun2d')],
};

/**
 * At-a-glance level summary table showing theme, layout, objective, mechanic, and difficulty.
 */
export const LEVEL_SUMMARY_TABLE: LevelSummaryRow[] = PROGRESSION_GAME_KEYS.flatMap((game) =>
  STATIC_CONFIGS[game]
    .filter((lvl) => lvl.kind === 'regular' || lvl.kind === 'boss')
    .map((lvl) => ({
      game,
      level: lvl.id,
      title: lvl.title,
      layoutId: lvl.layoutId ?? `${game}_${lvl.id}`,
      theme: lvl.theme?.name ?? lvl.themeTintLabel,
      objectiveType: lvl.objectiveType ?? 'survival',
      mechanic: lvl.mechanicLabel ?? lvl.signatureMechanic ?? 'Classic',
      difficulty: lvl.difficultyRating ?? lvl.order,
      boss: lvl.boss?.name,
    }))
);

export function getLevelSummaryTable(game?: ProgressionGameKey): LevelSummaryRow[] {
  return game ? LEVEL_SUMMARY_TABLE.filter((row) => row.game === game) : LEVEL_SUMMARY_TABLE;
}

export function getDailyLevelConfig(
  game: ProgressionGameKey,
  dateStr = getTodayUtcDateString()
): LevelConfig {
  const seed = hashDateSeed(dateStr, game);
  const rand = seededRand(seed);
  const tierLevel = 3 + Math.floor(rand() * 7); // 3..9 difficulty band
  const base = buildRegularLevel(game, tierLevel);
  return {
    ...base,
    id: 'daily',
    order: REGULAR_LEVELS + 5,
    kind: 'daily',
    title: `Daily Run (${dateStr.slice(5)})`,
    objective: `Same seeded challenge for all players · ${base.objective}`,
    themeTintHex: '#22d3ee',
    themeTintLabel: 'Daily Cyan',
    enemyCount: Math.max(4, Math.round(base.enemyCount * (0.9 + rand() * 0.3))),
    enemyHpMult: Number((base.enemyHpMult * (0.95 + rand() * 0.25)).toFixed(2)),
    enemySpeedMult: Number((base.enemySpeedMult * (0.95 + rand() * 0.18)).toFixed(2)),
    unlockRequirement: undefined,
    maxPlausibleScore: 32000,
    minClearTimeSec: 6,
    reward: {
      coins: 150,
      badge: `daily_${dateStr}`,
      label: 'Daily Challenge Bonus (+150 Coins)',
    },
    dailyDate: dateStr,
    dailySeed: seed,
  };
}

export function getLevelsForGame(
  modeOrKey: GameModeId | ProgressionGameKey,
  dateStr = getTodayUtcDateString()
): LevelConfig[] {
  const game = toProgressionGameKey(modeOrKey);
  return [...STATIC_CONFIGS[game], getDailyLevelConfig(game, dateStr)];
}

export function getLevelConfig(
  modeOrKey: GameModeId | ProgressionGameKey,
  levelId: LevelId,
  dateStr = getTodayUtcDateString()
): LevelConfig {
  const game = toProgressionGameKey(modeOrKey);
  if (levelId === 'daily') {
    return getDailyLevelConfig(game, dateStr);
  }
  const found = STATIC_CONFIGS[game].find((l) => l.id === levelId);
  return found || STATIC_CONFIGS[game][0];
}

export function getNextRegularLevelId(levelId: LevelId): LevelId | null {
  const n = Number(levelId);
  if (!Number.isInteger(n) || n < 1 || n >= REGULAR_LEVELS) return null;
  return String(n + 1) as LevelId;
}

const STAR_HEALTH_PCT = 60;

/** Time that also earns the third star; none where the course sets the speed. */
const starTime = (config: LevelConfig): number | null => (config.game === 'glacierRun2d' || config.game === 'shooter3d' ? null : config.parTimeSec);

export const thirdStarGoal = (config: LevelConfig): string =>
  starTime(config) === null ? `${STAR_HEALTH_PCT}% health` : `${STAR_HEALTH_PCT}% health or ${config.parTimeSec}s`;

/** The most useful thing to do differently for the next star. */
export function nextStarHint(level: LevelConfig, run: { stars: number; coins: number }): string | null {
  if (run.stars >= 3 || run.stars < 1) return null;
  const goal = level.kind === 'bonus' ? Math.ceil(level.targetCollectibles * (run.stars === 1 ? 0.5 : 0.85)) : level.targetCollectibles;
  const need = goal - run.coins;
  if (need > 0) return `${need} more ${need === 1 ? 'coin' : 'coins'} for the next star`;
  return level.kind === 'bonus' ? null : `Finish with ${thirdStarGoal(level)} for the next star`;
}

export function computeLevelStars(
  config: LevelConfig,
  metrics: {
    cleared: boolean;
    timeSec: number;
    hpPct: number;
    collectiblesFound: number;
    collectiblesTotal: number;
  }
): number {
  if (!metrics.cleared) return 0;
  if (config.kind === 'bonus') {
    const ratio = metrics.collectiblesTotal > 0 ? metrics.collectiblesFound / metrics.collectiblesTotal : 0;
    if (ratio >= 0.85) return 3;
    if (ratio >= 0.5) return 2;
    return 1;
  }
  // One star each: clearing it, reaching the coin goal, and finishing healthy or fast
  const coins = metrics.collectiblesFound >= config.targetCollectibles;
  const strong = metrics.hpPct >= STAR_HEALTH_PCT || (starTime(config) !== null && metrics.timeSec <= config.parTimeSec);
  return 1 + (coins ? 1 : 0) + (strong ? 1 : 0);
}

export function createEmptyGameProgress(): GameProgress {
  return {
    highestLevel: 1,
    levels: {},
  };
}

export function createDefaultPlayerProgress(walletAddress = 'guest'): PlayerProgressDoc {
  const now = new Date().toISOString();
  return {
    walletAddress: walletAddress.toLowerCase(),
    createdAt: now,
    lastLogin: now,
    selectedYeti: 'lofi_yeti',
    unlockedYetis: ['lofi_yeti'],
    selectedCharacter: 'lofi_yeti',
    unlockedCharacters: ['lofi_yeti'],
    coins: 100,
    progress: {
      frostwell3d: createEmptyGameProgress(),
      buggy3d: createEmptyGameProgress(),
      shooter3d: createEmptyGameProgress(),
      beanRaid2d: createEmptyGameProgress(),
      roomEscape2d: createEmptyGameProgress(),
      glacierRun2d: createEmptyGameProgress(),
    },
    achievements: [],
    dailyChallenge: {
      lastDate: '',
      score: 0,
    },
  };
}

/**
 * Safely migrates any legacy saved PlayerProgressDoc (maps old 'survival3d' records
 * into 'frostwell3d' so existing players never lose stars or crash on load).
 */
export function migrateProgressDoc(raw: Partial<PlayerProgressDoc> | null | undefined): PlayerProgressDoc {
  const base = createDefaultPlayerProgress(raw?.walletAddress || 'guest');
  if (!raw || typeof raw !== 'object') return base;
  const rawProgress = (raw.progress || {}) as Record<string, GameProgress | undefined>;
  const legacySurv = rawProgress['survival3d'];
  const nextFrost = rawProgress['frostwell3d'] || legacySurv || createEmptyGameProgress();
  return {
    ...base,
    ...raw,
    progress: {
      frostwell3d: {
        highestLevel: clampLevel(Number(nextFrost.highestLevel)),
        levels: nextFrost.levels && typeof nextFrost.levels === 'object' ? { ...nextFrost.levels } : {},
      },
      buggy3d: rawProgress['buggy3d'] || createEmptyGameProgress(),
      shooter3d: rawProgress['shooter3d'] || createEmptyGameProgress(),
      beanRaid2d: rawProgress['beanRaid2d'] || createEmptyGameProgress(),
      roomEscape2d: rawProgress['roomEscape2d'] || createEmptyGameProgress(),
      glacierRun2d: rawProgress['glacierRun2d'] || createEmptyGameProgress(),
    },
    achievements: Array.isArray(raw.achievements) ? [...raw.achievements] : [],
    dailyChallenge: raw.dailyChallenge || base.dailyChallenge,
    frostwellQuest: raw.frostwellQuest,
    journey: readJourney(raw.journey),
  };
}

export function isLevelUnlocked(
  doc: PlayerProgressDoc | null | undefined,
  modeOrKey: GameModeId | ProgressionGameKey,
  levelId: LevelId
): boolean {
  if (levelId === '1' || levelId === 'daily') return true;
  if (!doc) return false;
  const game = toProgressionGameKey(modeOrKey);
  const gp = doc.progress?.[game];
  if (!gp) return false;

  if (levelId === 'bonus_1') return Boolean(gp.levels['3']);
  if (levelId === 'bonus_2') return Boolean(gp.levels['6']);
  if (levelId === 'bonus_3') return Boolean(gp.levels['9']);
  if (levelId === 'endless') return Boolean(gp.levels['10']);

  const n = Number(levelId);
  if (Number.isInteger(n) && n >= 2 && n <= REGULAR_LEVELS) {
    return gp.highestLevel >= n || Boolean(gp.levels[String(n - 1)]);
  }
  return false;
}

export function getTotalProgressStats(doc: PlayerProgressDoc | null | undefined): {
  levelsCompleted: number;
  totalRegularLevels: number;
  totalStars: number;
  maxStars: number;
  perGame: Record<ProgressionGameKey, { completed: number; stars: number; highestLevel: number }>;
} {
  const perGame = {} as Record<ProgressionGameKey, { completed: number; stars: number; highestLevel: number }>;
  let levelsCompleted = 0;
  let totalStars = 0;

  for (const key of PROGRESSION_GAME_KEYS) {
    const gp = doc?.progress?.[key];
    let completed = 0;
    let stars = 0;
    if (gp?.levels) {
      for (let i = 1; i <= REGULAR_LEVELS; i += 1) {
        const rec = gp.levels[String(i)];
        if (rec && rec.stars > 0) {
          completed += 1;
          stars += Math.min(3, rec.stars);
        }
      }
    }
    perGame[key] = {
      completed,
      stars,
      highestLevel: gp?.highestLevel || 1,
    };
    levelsCompleted += completed;
    totalStars += stars;
  }

  return {
    levelsCompleted,
    totalRegularLevels: PROGRESSION_GAME_KEYS.length * REGULAR_LEVELS,
    totalStars,
    maxStars: PROGRESSION_GAME_KEYS.length * REGULAR_LEVELS * 3,
    perGame,
  };
}

export function validateLevelCompletionBounds(
  config: LevelConfig,
  payload: { score: number; timeSec: number }
): { ok: boolean; reason?: string } {
  if (!Number.isFinite(payload.score) || payload.score < 0 || payload.score > config.maxPlausibleScore) {
    return { ok: false, reason: `Score out of plausible range (0–${config.maxPlausibleScore})` };
  }
  if (!Number.isFinite(payload.timeSec) || payload.timeSec < config.minClearTimeSec) {
    return { ok: false, reason: `Clear time too short (min ${config.minClearTimeSec}s)` };
  }
  if (config.kind !== 'endless' && payload.timeSec > config.timeLimitSec + 45) {
    return { ok: false, reason: `Clear time exceeds level limit` };
  }
  return { ok: true };
}
