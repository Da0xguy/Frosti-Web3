import type { PowerUp2DPlacement } from '../types';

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
  powerUpDurations: { shield: 10, rage: 7, magnet: 8, slowMo: 5, megaShotDamage: 100 },
  movement: {
    acceleration: 18,
    friction: 14,
    coyoteSeconds: 0.1,
    jumpBufferSeconds: 0.1,
  },
  presentation: { hitStopMs: 50, landingSeconds: 0.15, runDustInterval: 0.32, dustColor: '#7dd3fc' },
  tutorials: {
    1: 'Move with A/D, climb ladders with W/S, and press E near a clue.',
    2: 'Use J to fire, K for a heavy stun, and L to reveal the next clue.',
  } as Record<number, string>,
  powerUpsByLevel: {
    1: [
      { id: 'escape_l1_shield_before_wires', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Before shock wires' },
      { id: 'escape_l1_magnet_coin_catwalk', kind: 'magnet', nx: 0.47, ny: 0.34, zoneLabel: 'Coin catwalk', riskySidePath: true },
      { id: 'escape_l1_heal_after_clue', kind: 'heal', nx: 0.72, ny: 0.72, zoneLabel: 'After first clue' },
    ],
    2: [
      { id: 'escape_l2_shield_before_vents', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Vent passage' },
      { id: 'escape_l2_rage_before_guard', kind: 'rage', nx: 0.52, ny: 0.54, zoneLabel: 'Guard encounter' },
      { id: 'escape_l2_heal_after_checkpoint', kind: 'heal', nx: 0.76, ny: 0.72, zoneLabel: 'After checkpoint' },
    ],
    3: [
      { id: 'escape_l3_shield_before_lasers', kind: 'shield', nx: 0.18, ny: 0.64, zoneLabel: 'Laser practice room' },
      { id: 'escape_l3_slow_mo_side_duct', kind: 'slow_mo', nx: 0.49, ny: 0.2, zoneLabel: 'Risky service duct', riskySidePath: true },
      { id: 'escape_l3_magnet_coin_catwalk', kind: 'magnet', nx: 0.78, ny: 0.34, zoneLabel: 'Coin catwalk', riskySidePath: true },
    ],
    4: [
      { id: 'escape_l4_shield_before_wires', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Wire corridor' },
      { id: 'escape_l4_heal_after_checkpoint', kind: 'heal', nx: 0.55, ny: 0.72, zoneLabel: 'After checkpoint' },
      { id: 'escape_l4_rage_before_guard', kind: 'rage', nx: 0.78, ny: 0.54, zoneLabel: 'Guard encounter' },
    ],
    5: [
      { id: 'escape_l5_shield_boss_gate', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Mini-boss gate' },
      { id: 'escape_l5_heal_boss_staging', kind: 'heal', nx: 0.42, ny: 0.72, zoneLabel: 'Boss staging' },
      { id: 'escape_l5_mega_shot_boss_drop', kind: 'mega_shot', nx: 0.7, ny: 0.48, zoneLabel: 'Mini-boss drop', riskySidePath: true },
    ],
    6: [
      { id: 'escape_l6_shield_before_lasers', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Laser corridor' },
      { id: 'escape_l6_slow_mo_side_duct', kind: 'slow_mo', nx: 0.58, ny: 0.2, zoneLabel: 'Risky service duct', riskySidePath: true },
      { id: 'escape_l6_heal_after_checkpoint', kind: 'heal', nx: 0.8, ny: 0.72, zoneLabel: 'After checkpoint' },
    ],
    7: [
      { id: 'escape_l7_shield_before_wires', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Wire corridor' },
      { id: 'escape_l7_rage_before_guard', kind: 'rage', nx: 0.55, ny: 0.54, zoneLabel: 'Hunter encounter' },
      { id: 'escape_l7_magnet_coin_catwalk', kind: 'magnet', nx: 0.8, ny: 0.32, zoneLabel: 'Coin catwalk', riskySidePath: true },
    ],
    8: [
      { id: 'escape_l8_shield_before_lasers', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Laser corridor' },
      { id: 'escape_l8_mega_shot_side_duct', kind: 'mega_shot', nx: 0.6, ny: 0.2, zoneLabel: 'Risky service duct', riskySidePath: true },
    ],
    9: [
      { id: 'escape_l9_shield_before_wires', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Wire corridor' },
      { id: 'escape_l9_rage_before_guard', kind: 'rage', nx: 0.58, ny: 0.54, zoneLabel: 'Drone encounter' },
    ],
    10: [
      { id: 'escape_l10_shield_boss_gate', kind: 'shield', nx: 0.2, ny: 0.64, zoneLabel: 'Final boss gate' },
      { id: 'escape_l10_heal_boss_staging', kind: 'heal', nx: 0.42, ny: 0.72, zoneLabel: 'Boss staging' },
      { id: 'escape_l10_mega_shot_boss_drop', kind: 'mega_shot', nx: 0.72, ny: 0.48, zoneLabel: 'Final boss drop', riskySidePath: true },
    ],
  } as Record<number, PowerUp2DPlacement[]>,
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
