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
  powerUpLimit: 2,
  powerUpLimitFromLevel5: 2,
  powerUpLimitFromLevel8: 2,
  checkpointProgress: [0.3, 0.62],
  movement: {
    acceleration: 18,
    friction: 14,
    coyoteSeconds: 0.1,
    jumpBufferSeconds: 0.1,
  },
  presentation: { hitStopMs: 45, landingSeconds: 0.17, runDustInterval: 0.3, dustColor: '#e0f2fe' },
  platformMotion: { amplitude: 22, cyclesPerSecond: 1.6, crumbleSeconds: 0.9 },
  tutorials: {
    1: 'Hold W or tap Jump to clear gaps; jump height responds to how long you hold.',
    2: 'Hold S or tap Slide to duck under low hazards.',
  } as Record<number, string>,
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
