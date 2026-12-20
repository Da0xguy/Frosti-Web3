import type { PowerUp2DPlacement } from '../types';

/**
 * Difficulty table: gentle 1–4, steeper 5–8, hardest 9–10; stage length,
 * gaps and hazards rise by formula. New hazards enter at 3/5/7/9.
 */
export const GLACIER_RUN_2D_CONFIG = {
  lengthBase: 1,
  gentlePerLevel: 0.08,
  steepPerLevel: 0.14,
  hardPerLevel: 0.19,
  gapBase: 0.7,
  gapGrowth: 0.8,
  hazardBase: 0.75,
  hazardGrowth: 1.05,
  checkpoints: [0.3, 0.62],
  powerUpLimit: 4,
  powerUpLimitFromLevel5: 3,
  powerUpLimitFromLevel8: 2,
  checkpointProgress: [0.3, 0.62],
  movement: {
    acceleration: 18,
    friction: 14,
    coyoteSeconds: 0.1,
    jumpBufferSeconds: 0.1,
  },
  presentation: { hitStopMs: 45, landingSeconds: 0.17, runDustInterval: 0.3, dustColor: '#e0f2fe' },
  powerUpDurations: { shield: 10, rage: 7, magnet: 8, slowMo: 5, megaShotDamage: 100 },
  platformMotion: { amplitude: 22, cyclesPerSecond: 1.6, crumbleSeconds: 0.9 },
  tutorials: {
    1: 'Hold W or tap Jump to clear gaps; jump height responds to how long you hold.',
    2: 'Hold S or tap Slide to duck under low hazards.',
  } as Record<number, string>,
  powerUpsByLevel: {
    1: [
      { id: 'glacier_l1_shield_before_spikes', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Before spike trail' },
      { id: 'glacier_l1_magnet_coin_line', kind: 'magnet', nx: 0.48, ny: 0.34, zoneLabel: 'Coin trail', riskySidePath: true },
      { id: 'glacier_l1_heal_safe_shelf', kind: 'heal', nx: 0.72, ny: 0.7, zoneLabel: 'Safe shelf' },
    ],
    2: [
      { id: 'glacier_l2_shield_before_icicles', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Icicle arch' },
      { id: 'glacier_l2_magnet_coin_line', kind: 'magnet', nx: 0.53, ny: 0.34, zoneLabel: 'Coin trail', riskySidePath: true },
      { id: 'glacier_l2_heal_checkpoint', kind: 'heal', nx: 0.78, ny: 0.7, zoneLabel: 'Checkpoint shelf' },
    ],
    3: [
      { id: 'glacier_l3_shield_before_crumble', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Crumbling cliff' },
      { id: 'glacier_l3_slow_mo_side_ledge', kind: 'slow_mo', nx: 0.5, ny: 0.2, zoneLabel: 'Risky side ledge', riskySidePath: true },
      { id: 'glacier_l3_magnet_coin_line', kind: 'magnet', nx: 0.78, ny: 0.34, zoneLabel: 'Coin trail', riskySidePath: true },
    ],
    4: [
      { id: 'glacier_l4_shield_before_wind', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Windy ledge' },
      { id: 'glacier_l4_heal_checkpoint', kind: 'heal', nx: 0.56, ny: 0.7, zoneLabel: 'Checkpoint shelf' },
      { id: 'glacier_l4_rage_hazard_clear', kind: 'rage', nx: 0.8, ny: 0.54, zoneLabel: 'Hazard sprint' },
    ],
    5: [
      { id: 'glacier_l5_shield_boss_gate', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Mini-boss ridge' },
      { id: 'glacier_l5_heal_boss_staging', kind: 'heal', nx: 0.42, ny: 0.7, zoneLabel: 'Boss staging' },
      { id: 'glacier_l5_mega_shot_boss_drop', kind: 'mega_shot', nx: 0.72, ny: 0.46, zoneLabel: 'Mini-boss drop', riskySidePath: true },
    ],
    6: [
      { id: 'glacier_l6_shield_before_crumble', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Crumbling bridge' },
      { id: 'glacier_l6_slow_mo_side_ledge', kind: 'slow_mo', nx: 0.57, ny: 0.2, zoneLabel: 'Risky side ledge', riskySidePath: true },
      { id: 'glacier_l6_heal_checkpoint', kind: 'heal', nx: 0.8, ny: 0.7, zoneLabel: 'Checkpoint shelf' },
    ],
    7: [
      { id: 'glacier_l7_shield_before_bats', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Bat cave' },
      { id: 'glacier_l7_magnet_coin_line', kind: 'magnet', nx: 0.56, ny: 0.34, zoneLabel: 'Coin trail', riskySidePath: true },
      { id: 'glacier_l7_rage_hazard_clear', kind: 'rage', nx: 0.8, ny: 0.54, zoneLabel: 'Hazard sprint' },
    ],
    8: [
      { id: 'glacier_l8_shield_before_bridges', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Sky bridge' },
      { id: 'glacier_l8_mega_shot_side_ledge', kind: 'mega_shot', nx: 0.58, ny: 0.2, zoneLabel: 'Risky side ledge', riskySidePath: true },
    ],
    9: [
      { id: 'glacier_l9_shield_before_sentinel', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Sentinel pass' },
      { id: 'glacier_l9_rage_hazard_clear', kind: 'rage', nx: 0.58, ny: 0.54, zoneLabel: 'Hazard sprint' },
    ],
    10: [
      { id: 'glacier_l10_shield_boss_gate', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Final boss ridge' },
      { id: 'glacier_l10_heal_boss_staging', kind: 'heal', nx: 0.42, ny: 0.7, zoneLabel: 'Boss staging' },
      { id: 'glacier_l10_mega_shot_boss_drop', kind: 'mega_shot', nx: 0.72, ny: 0.46, zoneLabel: 'Final boss drop', riskySidePath: true },
    ],
  } as Record<number, PowerUp2DPlacement[]>,
  levelOverrides: {
    1: { stageLengthMult: 1, gapFrequency: 0.7, hazardDensity: 0.75, movingPlatforms: 0, crumblingPlatforms: 0, safeZoneLengthMult: 1 },
    2: { stageLengthMult: 1.08, gapFrequency: 0.79, hazardDensity: 0.87, movingPlatforms: 0, crumblingPlatforms: 0, safeZoneLengthMult: 0.96 },
    3: { stageLengthMult: 1.16, gapFrequency: 0.88, hazardDensity: 0.98, movingPlatforms: 1, crumblingPlatforms: 0, safeZoneLengthMult: 0.92, mechanicIntroduced: 'moving platforms', practiceSection: true },
    4: { stageLengthMult: 1.24, gapFrequency: 0.97, hazardDensity: 1.1, movingPlatforms: 1, crumblingPlatforms: 0, safeZoneLengthMult: 0.88 },
    5: { stageLengthMult: 1.38, gapFrequency: 1.06, hazardDensity: 1.22, movingPlatforms: 2, crumblingPlatforms: 1, safeZoneLengthMult: 0.84, mechanicIntroduced: 'crumbling platforms', practiceSection: true },
    6: { stageLengthMult: 1.52, gapFrequency: 1.15, hazardDensity: 1.33, movingPlatforms: 2, crumblingPlatforms: 1, safeZoneLengthMult: 0.8 },
    7: { stageLengthMult: 1.66, gapFrequency: 1.24, hazardDensity: 1.45, movingPlatforms: 3, crumblingPlatforms: 2, safeZoneLengthMult: 0.76, mechanicIntroduced: 'falling icicles', practiceSection: true },
    8: { stageLengthMult: 1.8, gapFrequency: 1.33, hazardDensity: 1.57, movingPlatforms: 3, crumblingPlatforms: 2, safeZoneLengthMult: 0.7 },
    9: { stageLengthMult: 1.99, gapFrequency: 1.42, hazardDensity: 1.68, movingPlatforms: 4, crumblingPlatforms: 3, safeZoneLengthMult: 0.62, mechanicIntroduced: 'rolling boulders', practiceSection: true },
    10: { stageLengthMult: 2.13, gapFrequency: 1.5, hazardDensity: 1.8, movingPlatforms: 5, crumblingPlatforms: 4, safeZoneLengthMult: 0.52 },
  } as Record<number, { stageLengthMult?: number; gapFrequency?: number; hazardDensity?: number; movingPlatforms?: number; crumblingPlatforms?: number; safeZoneLengthMult?: number; mechanicIntroduced?: string; practiceSection?: boolean }>,
} as const;
