import type { PowerUp2DPlacement } from '../types';

/**
 * Difficulty table: enemies 3→14, HP ×0.85→2.10, speed ×0.88→1.38,
 * fire rate ×0.90→1.60; enemy types 3/5/7/9; bosses 5/10. Override per level below.
 */
export const BEAN_RAID_2D_CONFIG = {
  baseEnemies: 3,
  enemiesPerLevel: 1.2,
  hpBase: 0.85,
  hpPerLevel: 1.25,
  speedBase: 0.88,
  speedPerLevel: 0.5,
  fireRateBase: 0.9,
  fireRatePerLevel: 0.7,
  checkpoints: [0.34, 0.68],
  powerUpLimit: 4,
  powerUpLimitFromLevel5: 3,
  powerUpLimitFromLevel8: 2,
  checkpointProgress: [0.34, 0.68],
  movement: {
    acceleration: 18,
    friction: 14,
    coyoteSeconds: 0.1,
    jumpBufferSeconds: 0.1,
  },
  presentation: { hitStopMs: 55, landingSeconds: 0.16, runDustInterval: 0.28, dustColor: '#fbbf24' },
  powerUpDurations: { shield: 10, rage: 7, magnet: 8, slowMo: 5, megaShotDamage: 100 },
  tutorials: {
    1: 'Move with A/D, jump with W, and use J to fire.',
    2: 'Use K for a close-range kick and Space to dash through danger.',
  } as Record<number, string>,
  powerUpsByLevel: {
    1: [
      { id: 'raid_l1_shield_before_lasers', kind: 'shield', nx: 0.22, ny: 0.64, zoneLabel: 'Before laser lane' },
      { id: 'raid_l1_magnet_coin_ridge', kind: 'magnet', nx: 0.47, ny: 0.34, zoneLabel: 'Coin ridge', riskySidePath: true },
      { id: 'raid_l1_heal_checkpoint', kind: 'heal', nx: 0.68, ny: 0.72, zoneLabel: 'Checkpoint cache' },
    ],
    2: [
      { id: 'raid_l2_shield_before_mines', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Mine corridor' },
      { id: 'raid_l2_rage_wave_entry', kind: 'rage', nx: 0.54, ny: 0.62, zoneLabel: 'Wave entry' },
      { id: 'raid_l2_heal_after_wave', kind: 'heal', nx: 0.76, ny: 0.72, zoneLabel: 'After the wave' },
    ],
    3: [
      { id: 'raid_l3_shield_before_lasers', kind: 'shield', nx: 0.18, ny: 0.64, zoneLabel: 'Laser practice lane' },
      { id: 'raid_l3_slow_mo_risky_roof', kind: 'slow_mo', nx: 0.48, ny: 0.22, zoneLabel: 'Risky roof path', riskySidePath: true },
      { id: 'raid_l3_rage_wave_entry', kind: 'rage', nx: 0.78, ny: 0.62, zoneLabel: 'Heavy wave entry' },
    ],
    4: [
      { id: 'raid_l4_shield_before_mines', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Mine corridor' },
      { id: 'raid_l4_magnet_coin_ridge', kind: 'magnet', nx: 0.52, ny: 0.3, zoneLabel: 'Coin ridge', riskySidePath: true },
      { id: 'raid_l4_heal_checkpoint', kind: 'heal', nx: 0.75, ny: 0.72, zoneLabel: 'Checkpoint cache' },
    ],
    5: [
      { id: 'raid_l5_shield_boss_gate', kind: 'shield', nx: 0.23, ny: 0.64, zoneLabel: 'Mini-boss gate' },
      { id: 'raid_l5_heal_boss_staging', kind: 'heal', nx: 0.43, ny: 0.72, zoneLabel: 'Boss staging' },
      { id: 'raid_l5_mega_shot_boss_drop', kind: 'mega_shot', nx: 0.7, ny: 0.54, zoneLabel: 'Mini-boss drop', riskySidePath: true },
    ],
    6: [
      { id: 'raid_l6_shield_before_lasers', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Laser lane' },
      { id: 'raid_l6_magnet_coin_ridge', kind: 'magnet', nx: 0.53, ny: 0.3, zoneLabel: 'Coin ridge', riskySidePath: true },
      { id: 'raid_l6_heal_checkpoint', kind: 'heal', nx: 0.78, ny: 0.72, zoneLabel: 'Checkpoint cache' },
    ],
    7: [
      { id: 'raid_l7_shield_before_mines', kind: 'shield', nx: 0.18, ny: 0.64, zoneLabel: 'Mine corridor' },
      { id: 'raid_l7_rage_wave_entry', kind: 'rage', nx: 0.5, ny: 0.62, zoneLabel: 'Assassin wave entry' },
      { id: 'raid_l7_slow_mo_risky_roof', kind: 'slow_mo', nx: 0.77, ny: 0.22, zoneLabel: 'Risky roof path', riskySidePath: true },
    ],
    8: [
      { id: 'raid_l8_shield_before_lasers', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Laser lane' },
      { id: 'raid_l8_mega_shot_risky_roof', kind: 'mega_shot', nx: 0.57, ny: 0.22, zoneLabel: 'Risky roof path', riskySidePath: true },
    ],
    9: [
      { id: 'raid_l9_shield_before_mines', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Mine corridor' },
      { id: 'raid_l9_rage_wave_entry', kind: 'rage', nx: 0.58, ny: 0.62, zoneLabel: 'Shadow wave entry' },
    ],
    10: [
      { id: 'raid_l10_shield_boss_gate', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Final boss gate' },
      { id: 'raid_l10_heal_boss_staging', kind: 'heal', nx: 0.4, ny: 0.72, zoneLabel: 'Boss staging' },
      { id: 'raid_l10_mega_shot_boss_drop', kind: 'mega_shot', nx: 0.72, ny: 0.54, zoneLabel: 'Final boss drop', riskySidePath: true },
    ],
  } as Record<number, PowerUp2DPlacement[]>,
  levelOverrides: {
    1: { enemyCount: 3, enemyHpMult: 0.85, enemySpeedMult: 0.88, spawnRateMult: 0.9 },
    2: { enemyCount: 4, enemyHpMult: 0.99, enemySpeedMult: 0.94, spawnRateMult: 0.98 },
    3: { enemyCount: 5, enemyHpMult: 1.13, enemySpeedMult: 0.99, spawnRateMult: 1.06 },
    4: { enemyCount: 6, enemyHpMult: 1.27, enemySpeedMult: 1.05, spawnRateMult: 1.13 },
    5: { enemyCount: 8, enemyHpMult: 1.41, enemySpeedMult: 1.1, spawnRateMult: 1.21 },
    6: { enemyCount: 9, enemyHpMult: 1.55, enemySpeedMult: 1.16, spawnRateMult: 1.29 },
    7: { enemyCount: 10, enemyHpMult: 1.69, enemySpeedMult: 1.21, spawnRateMult: 1.37 },
    8: { enemyCount: 11, enemyHpMult: 1.83, enemySpeedMult: 1.27, spawnRateMult: 1.44 },
    9: { enemyCount: 12, enemyHpMult: 1.97, enemySpeedMult: 1.32, spawnRateMult: 1.52 },
    10: { enemyCount: 14, enemyHpMult: 2.1, enemySpeedMult: 1.38, spawnRateMult: 1.6 },
  } as Record<number, { enemyCount?: number; enemyHpMult?: number; enemySpeedMult?: number; spawnRateMult?: number }>,
} as const;
