import type { CharacterId, GraphicsQualityLevel, MapId, YetiColorId } from '../types';

export type RaceTrackId =
  | 'glacier_well'
  | 'blizzard_night'
  | 'aurora_summit'
  | 'ice_cave_tunnel'
  | 'frozen_lake'
  | 'volcanic_vents'
  | 'storm_canyon'
  | 'neon_arcade'
  | 'orbital_rift'
  | 'monarch_citadel';

export type RacePhase =
  | 'LEVEL_SELECT'
  | 'LOADING'
  | 'INTRO'
  | 'COUNTDOWN'
  | 'RACING'
  | 'FINISH_REPLAY'
  | 'RESULTS';

export enum RaceRunPhase {
  Intro = 'intro',
  Countdown = 'countdown',
  Racing = 'racing',
  Finishing = 'finishing',
  Results = 'results',
}

export interface RaceTrackTheme {
  id: RaceTrackId;
  name: string;
  subtitle: string;
  weatherLabel: string;
  musicTag?: string;
  fogColor: string;
  fogDensity: number;
  ambientSky: string;
  ambientGround: string;
  ambientIntensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPos: [number, number, number];
  rimColor: string;
  rimIntensity: number;
  snowTint: string;
  roadTint: string;
  snowfallRate: number;
  snowWind: [number, number];
  iceColor: string;
  lanternColor: string;
  landmarkType:
    | 'tusk_arch'
    | 'lighthouse'
    | 'ruined_tower'
    | 'blizzard_beacon'
    | 'ice_spire'
    | 'volcanic_caldera'
    | 'canyon_monolith'
    | 'neon_gantry'
    | 'orbital_ring';
  hasAurora?: boolean;
  isNightVariant?: boolean;
  hasSteamVents?: boolean;
  hasMovingObstacles?: boolean;
  hasShortcutGate?: boolean;
  lowGravity?: boolean;
}

export interface TrackZoneMarker {
  t: number;
  label: string;
  crowdCount: number;
  hasFire?: boolean;
  hasGrandstand?: boolean;
}

export type DriveSurface = 'packed' | 'loose' | 'ice' | 'offroad' | 'bridge';

export type AiPersonality = 'aggressive' | 'cautious' | 'drifter' | 'balanced';

export interface RacerState {
  id: string;
  name: string;
  isPlayer: boolean;
  characterId: CharacterId;
  colorway: YetiColorId;
  accentHex: string;
  // Spline-relative + world physics
  s: number; // progress along spline [0..totalLength)
  lateral: number; // offset from centerline (-halfW..+halfW)
  yOffset: number; // jump height above surface
  vy: number; // vertical jump velocity
  vx: number; // world X velocity (m/s)
  vz: number; // world Z velocity (m/s)
  speed: number; // forward speed in car heading frame (m/s)
  latVel: number; // lateral velocity in car heading frame (m/s)
  heading: number; // yaw angle in world space
  yawRate: number; // rad/s
  forwardAccel: number; // longitudinal accel (m/s^2) for squat/dive
  latAccel: number; // lateral accel (m/s^2) for body roll
  driftAngle: number; // slip angle during drift
  drifting: boolean;
  airborne: boolean;
  prevGroundY: number;
  bounceVel: number;
  surface: DriveSurface;
  steerInput: number;
  pitch: number; // weight transfer pitch
  roll: number; // weight transfer / banking roll
  suspensionBounce: number;
  onIce: boolean;
  onBridge: boolean;
  inTunnel: boolean;
  lap: number;
  lapsCompleted: number;
  nextCheckpointIndex: number;
  hasStartedLap: boolean;
  totalProgress: number; // lap * totalLength + s
  finished: boolean;
  finishTime: number;
  place: number;
  nitro: number; // 0..100
  nitroCooldown: number; // seconds remaining after fully emptying
  nitroActive: boolean; // currently draining tank to boost
  boostIntensity: number; // 0..1 smooth ramp-up / fall-off envelope
  slipstreaming: boolean;
  nearMissCooldown: number;
  boostTimer: number; // external pad/shortcut burst seconds
  shieldTimer: number;
  magnetTimer: number;
  hitFlash: number;
  // Physical collider & mass properties
  mass: number;
  bodyScale: number;
  length: number;
  width: number;
  health: number;
  maxHealth: number;
  jiggleAmp: number;
  jigglePhase: number;
  gripPenaltyTimer: number;
  collisionEmote: 'bump' | 'angry' | 'shove' | null;
  collisionEmoteTimer: number;
  aiShoveTimer: number;
  aiAvoidLatOffset: number;
  aiAvoidTimer: number;
  lastImpactCooldown: number;
  // AI params
  aiPersonality: AiPersonality;
  aiBaseSkill: number;
  aiPreferredLine: number;
  aiAggression: number;
  aiCornerDiscipline: number;
  aiOvertakeBias: number;
  aiErrorRate: number;
  aiErrorTimer: number;
  aiErrorSteer: number;
  aiErrorThrottle: number;
  aiPassSide: number;
  aiPassTimer: number;
  aiFinishEmote: 'cheer' | 'frustrated' | null;
  // World position cached for camera/minimap/crowd
  wx: number;
  wy: number;
  wz: number;
}

export interface MinimapSnapshot {
  outline: Array<{ x: number; z: number }>;
  racers: Array<{
    id: string;
    x: number;
    z: number;
    isPlayer: boolean;
    color: string;
    place: number;
  }>;
  pickups: Array<{ x: number; z: number; kind: string }>;
}

export interface RaceHudSnapshot {
  phase: RacePhase;
  place: number;
  totalRacers: number;
  lap: number;
  totalLaps: number;
  speedKmh: number;
  nitro: number;
  drifting: boolean;
  onIce: boolean;
  inTunnel: boolean;
  surface: DriveSurface;
  shieldSec: number;
  boostActive: boolean;
  raceTime: number;
  countdownStep: number; // 3, 2, 1, 0 (GO)
  progressPct: number;
  zoneBanner: string | null;
  quality: GraphicsQualityLevel;
  fps: number;
  coinsCollected: number;
  trackName: string;
  isReversed: boolean;
  isNight: boolean;
  mechanicLabel?: string;
  objectiveType?: string;
  timeAttackLeftSec?: number | null;
  windActive?: boolean;
  eliminatedCount?: number;
  healthPct?: number;
  damageEnabled?: boolean;
  nitroCooldownSec?: number;
  nitroLow?: boolean;
  slipstreaming?: boolean;
  boostIntensity?: number;
}

export function normalizeRaceTrackId(mapId: MapId | RaceTrackId | string): RaceTrackId {
  switch (mapId) {
    case 'blizzard_night':
    case 'aurora_summit':
    case 'ice_cave_tunnel':
    case 'frozen_lake':
    case 'volcanic_vents':
    case 'storm_canyon':
    case 'neon_arcade':
    case 'orbital_rift':
    case 'monarch_citadel':
    case 'glacier_well':
      return mapId;
    default:
      return 'glacier_well';
  }
}

export function toMapId(trackId: RaceTrackId): MapId {
  switch (trackId) {
    case 'volcanic_vents':
      return 'volcanic_springs';
    case 'aurora_summit':
    case 'blizzard_night':
    case 'ice_cave_tunnel':
      return 'aurora_summit';
    case 'orbital_rift':
    case 'neon_arcade':
    case 'monarch_citadel':
      return 'orbital_rift';
    default:
      return 'glacier_well';
  }
}

