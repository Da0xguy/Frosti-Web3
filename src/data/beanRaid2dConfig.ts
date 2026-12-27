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
  powerUpLimit: 2,
  powerUpLimitFromLevel5: 2,
  powerUpLimitFromLevel8: 2,
  checkpointProgress: [0.34, 0.68],
  movement: {
    acceleration: 18,
    friction: 14,
    coyoteSeconds: 0.1,
    jumpBufferSeconds: 0.1,
  },
  presentation: { hitStopMs: 55, landingSeconds: 0.16, runDustInterval: 0.28, dustColor: '#fbbf24' },
  tutorials: {
    1: 'Move with A/D, jump with W, and use J to fire.',
    2: 'Press Space to dive in slow motion and pass through gunfire.',
  } as Record<number, string>,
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
