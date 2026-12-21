import type { CharacterId, GraphicsQualityLevel, MapId, YetiColorId } from '../types';

export type RaceTrackId = 'glacier_well' | 'aurora_summit' | 'orbital_rift';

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
  landmarkType: 'tusk_arch' | 'lighthouse' | 'ruined_tower';
  hasAurora?: boolean;
  isNightVariant?: boolean;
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
  boostTimer: number;
  shieldTimer: number;
  magnetTimer: number;
  hitFlash: number;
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
}

export function normalizeRaceTrackId(mapId: MapId): RaceTrackId {
  if (mapId === 'aurora_summit') return 'aurora_summit';
  if (mapId === 'orbital_rift') return 'orbital_rift';
  return 'glacier_well';
}
