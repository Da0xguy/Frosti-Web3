/**
 * Difficulty table: 2→6 puzzle steps, 125→62 seconds (boss time included),
 * hazard density ×0.75→1.80; rooms/checkpoints and mechanics are tuned per level.
 */
export const ROOM_ESCAPE_2D_CONFIG = {
  baseClueSteps: 2,
  clueStepsEveryLevels: 2,
  maxClueSteps: 6,
  timerBaseSec: 125,
  timerPerLevelSec: 14,
  hazardBase: 0.75,
  hazardPerLevel: 1.05,
  checkpointRooms: [3, 7, 10],
  powerUpLimit: 2,
  powerUpLimitFromLevel5: 2,
  powerUpLimitFromLevel8: 2,
  checkpointClues: 1,
  movement: {
    acceleration: 18,
    friction: 14,
    coyoteSeconds: 0.1,
    jumpBufferSeconds: 0.1,
  },
  presentation: { hitStopMs: 50, landingSeconds: 0.15, runDustInterval: 0.32, dustColor: '#7dd3fc' },
  tutorials: {
    1: 'Each room locks behind you. Find its clue to open the doors: walk up to it or press E.',
    2: 'Use J to fire, K for a heavy stun, and L to reveal the next clue.',
  } as Record<number, string>,
  levelOverrides: {
    1: { clueSteps: 2, timeLimitSec: 125, hazardDensity: 0.75, roomCount: 4 },
    2: { clueSteps: 2, timeLimitSec: 118, hazardDensity: 0.87, roomCount: 5, mechanicIntroduced: 'keys', practiceSection: true },
    3: { clueSteps: 3, timeLimitSec: 110, hazardDensity: 0.98, roomCount: 6 },
    4: { clueSteps: 3, timeLimitSec: 103, hazardDensity: 1.1, roomCount: 7, mechanicIntroduced: 'switches', practiceSection: true },
    5: { clueSteps: 4, timeLimitSec: 96, hazardDensity: 1.22, roomCount: 8 },
    6: { clueSteps: 4, timeLimitSec: 88, hazardDensity: 1.33, roomCount: 9 },
    7: { clueSteps: 5, timeLimitSec: 81, hazardDensity: 1.45, roomCount: 10, mechanicIntroduced: 'moving lasers', practiceSection: true },
    8: { clueSteps: 5, timeLimitSec: 74, hazardDensity: 1.57, roomCount: 11 },
    9: { clueSteps: 6, timeLimitSec: 67, hazardDensity: 1.68, roomCount: 12, mechanicIntroduced: 'pressure plates', practiceSection: true },
    10: { clueSteps: 6, timeLimitSec: 62, hazardDensity: 1.8, roomCount: 12 },
  } as Record<number, { clueSteps?: number; timeLimitSec?: number; hazardDensity?: number; roomCount?: number; mechanicIntroduced?: string; practiceSection?: boolean }>,
} as const;
