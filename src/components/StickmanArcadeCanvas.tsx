import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crosshair,
  Droplets,
  Flame,
  Gamepad2,
  Gem,
  Heart,
  Home,
  KeyRound,
  Maximize2,
  Menu,
  Minimize2,
  Palette,
  Pause,
  Play,
  Radar,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Timer,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  MobileRotateOverlay,
  MobileTogglesDrawer,
  requestLandscapeOrientation,
  useMobileViewportPrefs,
} from './MobilePlayGate';
import type {
  CharacterId,
  CustomCharacterColors,
  GameModeId,
  MapId,
  RunSummary,
  YetiColorId,
  YetiObject,
} from '../types';
import {
  ARENA_MAPS,
  GAME_MODES,
  getGameModeSpec,
  getMapModeDetails,
  getMapSpec,
  YETI_COLORWAYS,
} from '../data/gameCatalog';
import { soundEngine } from '../lib/sound';
import {
  ARCHETYPE_PROFILES,
  NPC_CONFIG,
  computeBossPhase,
  npcDebugStore,
  pickArchetypeForLevel,
  type EnemyAiState,
  type EnemyArchetype,
} from '../lib/npcManager';
import { NpcDebugOverlay } from './NpcDebugOverlay';
import {
  drawArcticOutpostParallax,
  drawExtractionBunker,
  drawPowerUpIcon,
  drawRaidObstacle2D,
  drawRaidParallaxBuildings,
  drawRaidPlatformSupports,
  drawRunnerHazard2D,
  drawRunnerPlatformFoundations,
  drawStationHazard2D,
  drawStationRoomArchitecture,
  drawStickmanCharacter,
  type StickmanPose,
} from '../lib/stickmanRenderer';
import { ArenaGameOverOverlay } from './ArenaGameOverOverlay';
import { LevelSelectOverlay } from './LevelSelectOverlay';
import { LevelCompleteOverlay } from './LevelCompleteOverlay';
import { SaveStatusBadge } from './SaveStatusBadge';
import {
  computeLevelStars,
  getLevelConfig,
  getNextRegularLevelId,
  isLevelUnlocked,
  toProgressionGameKey,
} from '../data/levelConfigs';
import type {
  LevelConfig,
  LevelCompletionMetrics,
  LevelId,
  PlayerProgressDoc,
  SaveSyncStatus,
} from '../types';
import {
  getCharacterMotionProfile,
  getCharacterStatMultipliers,
  getRosterCharacter,
  toRosterCharacterId,
} from '../data/characterRoster';
import { GAME_FEEL } from '../three/gameFeel';
import { BEAN_RAID_2D_CONFIG } from '../data/beanRaid2dConfig';
import { ROOM_ESCAPE_2D_CONFIG } from '../data/roomEscape2dConfig';
import { GLACIER_RUN_2D_CONFIG } from '../data/glacierRun2dConfig';

interface StickmanArcadeCanvasProps {
  yeti: YetiObject | null;
  playerName: string;
  selectedGameMode: GameModeId;
  onChangeGameMode: (mode: GameModeId) => void;
  selectedMapId: MapId;
  onChangeMapId: (mapId: MapId) => void;
  selectedColorway: YetiColorId;
  onChangeColorway: (c: YetiColorId) => void;
  selectedCharacterId?: CharacterId;
  customColors?: CustomCharacterColors;
  autoLaunchMode: 'launcher' | 'choose_map' | 'tunnel' | null;
  onAutoLaunchHandled: () => void;
  onMintPrompt: () => void;
  onRecordRun: (summary: RunSummary) => Promise<void>;
  onShareRun: (summary: RunSummary) => void;
  onReturnHome: () => void;
  onPlayingStateChange?: (playing: boolean) => void;
  progressDoc?: PlayerProgressDoc;
  saveStatus?: SaveSyncStatus;
  onRetrySync?: () => void;
  onLevelComplete?: (
    metrics: LevelCompletionMetrics
  ) => Promise<{ coinsEarned: number; unlockedNext: string | null }>;
}

type ArcadePhase = 'MENU' | 'BRIEFING' | 'COUNTDOWN' | 'PLAYING' | 'PAUSED' | 'GAME_OVER' | 'LEVEL_COMPLETE';

const CANVAS_W = 1200;
const CANVAS_H = 675;
const RAID_FLOOR = 565;

// Side-View 3-Deck Station Map Constants (12-Room Cutaway Facility Escape)
const STATION_W = 2520;
const STATION_H = 1540;
const WING_B_CLUES_REQUIRED = 2;
const AIRLOCK_POD_X = 2245;
const AIRLOCK_POD_Y = 1420;
const DECK1_FLOOR = 460;
const DECK2_FLOOR = 940;
const DECK3_FLOOR = 1420;

function getTwoDConfig(mode: GameModeId) {
  if (mode === 'stickman_wrestling') return BEAN_RAID_2D_CONFIG;
  if (mode === 'stickman_brawl') return ROOM_ESCAPE_2D_CONFIG;
  return GLACIER_RUN_2D_CONFIG;
}

function deterministicUnit(seed: number, sequence: number): number {
  let value = (seed >>> 0) ^ Math.imul(sequence + 1, 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

interface StationRoom {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  floorY: number;
  floor: string;
  accent: string;
}

interface WallRect {
  x: number;
  y: number;
  w: number;
  h: number;
  doorId?: 'wing_b' | 'airlock';
}

interface StationLadder {
  id: string;
  x: number;
  topY: number;
  bottomY: number;
  airlockGated?: boolean;
}

interface StationCatwalk {
  x: number;
  y: number;
  w: number;
}

interface StationEdge {
  to: string;
  doorX: number;
  doorY: number;
  isLadder?: boolean;
  requires?: 'wing_b' | 'airlock';
}

const STATION_ROOMS: StationRoom[] = [
  { id: 'cryo_bay', name: 'CRYO BAY', x: 80, y: 80, w: 540, h: 380, floorY: 460, floor: '#0d2238', accent: '#38bdf8' },
  { id: 'medbay', name: 'MEDBAY', x: 680, y: 80, w: 540, h: 380, floorY: 460, floor: '#0f273d', accent: '#2dd4bf' },
  { id: 'lab', name: 'RESEARCH LAB', x: 1280, y: 80, w: 540, h: 380, floorY: 460, floor: '#132444', accent: '#60a5fa' },
  { id: 'electrical', name: 'ELECTRICAL', x: 1880, y: 80, w: 560, h: 380, floorY: 460, floor: '#251d3a', accent: '#f59e0b' },
  { id: 'quarters', name: 'CREW QUARTERS', x: 80, y: 540, w: 540, h: 400, floorY: 940, floor: '#12203b', accent: '#818cf8' },
  { id: 'cafeteria', name: 'CAFETERIA HUB', x: 680, y: 540, w: 540, h: 400, floorY: 940, floor: '#11253e', accent: '#38bdf8' },
  { id: 'reactor', name: 'REACTOR CORE', x: 1280, y: 540, w: 540, h: 400, floorY: 940, floor: '#1c1b38', accent: '#c084fc' },
  { id: 'security', name: 'SECURITY HUB', x: 1880, y: 540, w: 560, h: 400, floorY: 940, floor: '#231730', accent: '#fb7185' },
  { id: 'storage', name: 'STORAGE BAY', x: 80, y: 1020, w: 540, h: 400, floorY: 1420, floor: '#182234', accent: '#fb923c' },
  { id: 'comms', name: 'COMMS ARRAY', x: 680, y: 1020, w: 540, h: 400, floorY: 1420, floor: '#0e253f', accent: '#38bdf8' },
  { id: 'oxygen', name: 'OXYGEN PLANT', x: 1280, y: 1020, w: 540, h: 400, floorY: 1420, floor: '#0e2a35', accent: '#34d399' },
  { id: 'airlock', name: 'AIRLOCK EXIT', x: 1880, y: 1020, w: 560, h: 400, floorY: 1420, floor: '#0d2b30', accent: '#34d399' },
];

const STATION_LADDERS: StationLadder[] = [
  { id: 'lad_west', x: 350, topY: 190, bottomY: 1420 },
  { id: 'lad_hub', x: 950, topY: 190, bottomY: 1420 },
  { id: 'lad_reactor', x: 1550, topY: 190, bottomY: 1420 },
  { id: 'lad_east', x: 2160, topY: 190, bottomY: 1420, airlockGated: true },
];

const STATION_CATWALKS: StationCatwalk[] = [
  { x: 135, y: 310, w: 195 },
  { x: 760, y: 310, w: 195 },
  { x: 1365, y: 310, w: 195 },
  { x: 1965, y: 310, w: 195 },
  { x: 145, y: 785, w: 195 },
  { x: 755, y: 785, w: 195 },
  { x: 1360, y: 785, w: 195 },
  { x: 1965, y: 785, w: 195 },
  { x: 145, y: 1265, w: 195 },
  { x: 760, y: 1265, w: 195 },
  { x: 1360, y: 1265, w: 195 },
];

// Ground-level floor vents on Deck 1 (460), Deck 2 (940), Deck 3 (1420)
const STATION_VENTS = [
  { id: 'v_cryo', x: 560, y: 460, room: 'cryo_bay' },
  { id: 'v_med', x: 720, y: 460, room: 'medbay' },
  { id: 'v_lab', x: 1755, y: 460, room: 'lab' },
  { id: 'v_elec', x: 2365, y: 460, room: 'electrical' },
  { id: 'v_react', x: 1745, y: 940, room: 'reactor' },
  { id: 'v_stor', x: 140, y: 1420, room: 'storage' },
  { id: 'v_oxy', x: 1745, y: 1420, room: 'oxygen' },
];

// Side-View Deck Floor Slabs (with ladder shafts) & Vertical Bulkheads (with 160px ground doorways)
const STATION_WALLS: WallRect[] = [
  // Outer Hull (2520x1540)
  { x: 40, y: 40, w: 2440, h: 40 },
  { x: 40, y: 1420, w: 2440, h: 80 },
  { x: 40, y: 80, w: 40, h: 1340 },
  { x: 2440, y: 80, w: 40, h: 1340 },

  // Vertical Divider 1 (x: 620..680) with ground doorways (300..460, 780..940, 1260..1420)
  { x: 620, y: 80, w: 60, h: 220 },
  { x: 620, y: 540, w: 60, h: 240 },
  { x: 620, y: 1020, w: 60, h: 240 },

  // Vertical Divider 2 (x: 1220..1280) with ground doorways (300..460, 780..940, 1260..1420)
  { x: 1220, y: 80, w: 60, h: 220 },
  { x: 1220, y: 540, w: 60, h: 240 },
  { x: 1220, y: 1020, w: 60, h: 240 },

  // Vertical Divider 3 (x: 1820..1880): East Wing Blast Doors ('wing_b') & Airlock Door ('airlock')
  { x: 1820, y: 80, w: 60, h: 220 },
  { x: 1820, y: 300, w: 60, h: 160, doorId: 'wing_b' },
  { x: 1820, y: 540, w: 60, h: 240 },
  { x: 1820, y: 780, w: 60, h: 160, doorId: 'wing_b' },
  { x: 1820, y: 1020, w: 60, h: 240 },
  { x: 1820, y: 1260, w: 60, h: 160, doorId: 'airlock' },

  // Deck 1 Floor Slab (y: 460..540) broken only at Ladder Shafts (295..405, 895..1005, 1495..1605, 2105..2215)
  { x: 80, y: 460, w: 215, h: 80 },
  { x: 405, y: 460, w: 490, h: 80 },
  { x: 1005, y: 460, w: 490, h: 80 },
  { x: 1605, y: 460, w: 500, h: 80 },
  { x: 2215, y: 460, w: 225, h: 80 },

  // Deck 2 Floor Slab (y: 940..1020) broken at Ladder Shafts + gated Airlock Shaft Hatch (2105..2215)
  { x: 80, y: 940, w: 215, h: 80 },
  { x: 405, y: 940, w: 490, h: 80 },
  { x: 1005, y: 940, w: 490, h: 80 },
  { x: 1605, y: 940, w: 500, h: 80 },
  { x: 2105, y: 940, w: 110, h: 80, doorId: 'airlock' },
  { x: 2215, y: 940, w: 225, h: 80 },
];

const STATION_GRAPH: Record<string, StationEdge[]> = {
  cryo_bay: [
    { to: 'medbay', doorX: 650, doorY: 460 },
    { to: 'quarters', doorX: 350, doorY: 940, isLadder: true },
  ],
  medbay: [
    { to: 'cryo_bay', doorX: 650, doorY: 460 },
    { to: 'lab', doorX: 1250, doorY: 460 },
    { to: 'cafeteria', doorX: 950, doorY: 940, isLadder: true },
  ],
  lab: [
    { to: 'medbay', doorX: 1250, doorY: 460 },
    { to: 'electrical', doorX: 1850, doorY: 460, requires: 'wing_b' },
    { to: 'reactor', doorX: 1550, doorY: 940, isLadder: true },
  ],
  electrical: [
    { to: 'lab', doorX: 1850, doorY: 460, requires: 'wing_b' },
    { to: 'security', doorX: 2160, doorY: 940, isLadder: true },
  ],
  quarters: [
    { to: 'cryo_bay', doorX: 350, doorY: 460, isLadder: true },
    { to: 'cafeteria', doorX: 650, doorY: 940 },
    { to: 'storage', doorX: 350, doorY: 1420, isLadder: true },
  ],
  cafeteria: [
    { to: 'medbay', doorX: 950, doorY: 460, isLadder: true },
    { to: 'quarters', doorX: 650, doorY: 940 },
    { to: 'reactor', doorX: 1250, doorY: 940 },
    { to: 'comms', doorX: 950, doorY: 1420, isLadder: true },
  ],
  reactor: [
    { to: 'lab', doorX: 1550, doorY: 460, isLadder: true },
    { to: 'cafeteria', doorX: 1250, doorY: 940 },
    { to: 'security', doorX: 1850, doorY: 940, requires: 'wing_b' },
    { to: 'oxygen', doorX: 1550, doorY: 1420, isLadder: true },
  ],
  security: [
    { to: 'electrical', doorX: 2160, doorY: 460, isLadder: true },
    { to: 'reactor', doorX: 1850, doorY: 940, requires: 'wing_b' },
    { to: 'airlock', doorX: 2160, doorY: 1420, isLadder: true, requires: 'airlock' },
  ],
  storage: [
    { to: 'quarters', doorX: 350, doorY: 940, isLadder: true },
    { to: 'comms', doorX: 650, doorY: 1420 },
  ],
  comms: [
    { to: 'cafeteria', doorX: 950, doorY: 940, isLadder: true },
    { to: 'storage', doorX: 650, doorY: 1420 },
    { to: 'oxygen', doorX: 1250, doorY: 1420 },
  ],
  oxygen: [
    { to: 'reactor', doorX: 1550, doorY: 940, isLadder: true },
    { to: 'comms', doorX: 1250, doorY: 1420 },
    { to: 'airlock', doorX: 1850, doorY: 1420, requires: 'airlock' },
  ],
  airlock: [
    { to: 'oxygen', doorX: 1850, doorY: 1420, requires: 'airlock' },
    { to: 'security', doorX: 2160, doorY: 940, isLadder: true, requires: 'airlock' },
  ],
};

function getStationRoomAt(x: number, y: number): StationRoom {
  const probeY = y - 16;
  const exact = STATION_ROOMS.find((r) => x >= r.x && x <= r.x + r.w && probeY >= r.y && probeY <= r.y + r.h);
  if (exact) return exact;
  let best = STATION_ROOMS[0];
  let bestD = Infinity;
  for (const r of STATION_ROOMS) {
    const d = Math.hypot(x - (r.x + r.w * 0.5), probeY - (r.y + r.h * 0.5));
    if (d < bestD) {
      bestD = d;
      best = r;
    }
  }
  return best;
}

function getNextStationWaypoint(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  wingBOpen: boolean,
  airlockOpen: boolean
): { x: number; y: number; sameRoom: boolean; reachable: boolean; isLadder: boolean } {
  const startRoom = getStationRoomAt(fromX, fromY);
  const goalRoom = getStationRoomAt(toX, toY);
  if (startRoom.id === goalRoom.id) {
    return { x: toX, y: toY, sameRoom: true, reachable: true, isLadder: false };
  }
  const visited = new Set<string>([startRoom.id]);
  const queue: { id: string; firstDoor?: { x: number; y: number; isLadder: boolean } }[] = [{ id: startRoom.id }];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const edges = STATION_GRAPH[cur.id] || [];
    for (const edge of edges) {
      if (edge.requires === 'wing_b' && !wingBOpen) continue;
      if (edge.requires === 'airlock' && !airlockOpen) continue;
      if (visited.has(edge.to)) continue;
      const firstDoor = cur.firstDoor || {
        x: edge.doorX,
        y: edge.doorY,
        isLadder: Boolean(edge.isLadder),
      };
      if (edge.to === goalRoom.id) {
        return {
          x: firstDoor.x,
          y: firstDoor.y,
          sameRoom: false,
          reachable: true,
          isLadder: firstDoor.isLadder,
        };
      }
      visited.add(edge.to);
      queue.push({ id: edge.to, firstDoor });
    }
  }
  return {
    x: startRoom.x + startRoom.w * 0.5,
    y: startRoom.floorY,
    sameRoom: false,
    reachable: false,
    isLadder: false,
  };
}

interface FighterEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  knockVx?: number;
  knockVy?: number;
  facing: 1 | -1;
  aimY?: number;
  hp: number;
  maxHp: number;
  pose: StickmanPose;
  actionTimer: number;
  actionDuration: number;
  dashTimer: number;
  dashCooldown: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  hitCooldown: number;
  landingTimer?: number;
  runPhase?: number;
  squashX?: number;
  squashY?: number;
  squashVelX?: number;
  squashVelY?: number;
  skidTimer?: number;
  landImpactStrength?: number;
  lastStepSign?: number;
  camLeadX?: number;
  camAnchorX?: number;
  invulnTimer: number;
  flashTimer: number;
  grounded: boolean;
  jumpsLeft: number;
  stamina: number;
  finisher: number;
  shieldUntil: number;
  rageUntil: number;
  magnetUntil: number;
  dropThroughUntil: number;
  stunnedUntil: number;
  ropeBoostUntil: number;
  slowUntil?: number;
  hasHitCurrentSwing: boolean;
  id?: string;
  name?: string;
  stroke?: string;
  accent?: string;
  colorway?: YetiColorId;
  speed?: number;
  aggro?: number;
  isBoss?: boolean;
  aiCooldown?: number;
  bossPhaseCd?: number;
  bossState?: 'idle' | 'leap' | 'dash' | 'guard';
  summonedHalf?: boolean;
  patrolMinX?: number;
  patrolMaxX?: number;
  patrolTargetX?: number;
  patrolTargetY?: number;
  alertedUntil?: number;
  ventCooldown?: number;
  archetype?: EnemyArchetype;
  aiState?: EnemyAiState;
  noticeTimer?: number;
  alerted?: boolean;
  windupTimer?: number;
  windupKind?: 'shot' | 'volley' | 'leap' | 'dash' | 'support';
  supportCd?: number;
  bossPhase?: 1 | 2 | 3;
  knockResist?: number;
}

interface RaidPlatform {
  x: number;
  y: number;
  w: number;
}

interface RaidBarrel {
  id: string;
  x: number;
  y: number;
  hp: number;
}

interface RaidObstacle {
  id: string;
  x: number;
  y: number;
  targetY: number;
  vy: number;
  w: number;
  h: number;
  kind: 'laser_barrier' | 'airdrop_crate' | 'cryo_mine';
  hp: number;
  maxHp: number;
  falling?: boolean;
  hitCooldown?: number;
}

interface EscapeClue {
  id: string;
  x: number;
  y: number;
  room: string;
  label: string;
  collected: boolean;
  scanProgress: number;
}

interface StationHazard {
  id: string;
  x: number;
  y: number;
  radius: number;
  kind: 'cryo_spill' | 'shock_wire' | 'cargo_block' | 'sabotage_mine';
  hp: number;
  maxHp: number;
  cooldownUntil?: number;
}

interface Pickup2D {
  id: string;
  x: number;
  y: number;
  vy: number;
  kind: 'drop' | 'gem' | 'medkit' | 'shield' | 'rage' | 'magnet' | 'slow_mo' | 'mega_shot';
  strategic?: boolean;
  respawnSeconds?: number;
  respawnAt?: number;
  visible?: boolean;
}

interface Projectile2D {
  x: number;
  y: number;
  vx: number;
  vy: number;
  owner: 'player' | 'enemy';
  color: string;
  radius: number;
  damage?: number;
  piercing?: boolean;
  stunOnly?: boolean;
  life?: number;
}

interface Particle2D {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface FloatingBanner {
  text: string;
  subtext?: string;
  color: string;
  until: number;
}

interface RunnerPlatform {
  x: number;
  y: number;
  w: number;
  moving?: boolean;
  baseY?: number;
  movePhase?: number;
  crumbling?: boolean;
  crumbleTimer?: number;
}

interface RunnerHazard {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'spike' | 'icicle' | 'crate' | 'falling_boulder' | 'sludge';
  hp: number;
  vy?: number;
  targetY?: number;
  landed?: boolean;
}

function getMapBackdropColors(mapId: MapId) {
  if (mapId === 'volcanic_springs') {
    return {
      skyTop: '#160b14',
      skyBot: '#3b1518',
      ridgeFar: '#271219',
      ridgeNear: '#431a1c',
      floorFill: '#241418',
      floorTrim: '#fb923c',
      accent: '#fb923c',
      particle: '#fdba74',
    };
  }
  if (mapId === 'aurora_summit') {
    return {
      skyTop: '#071426',
      skyBot: '#102f44',
      ridgeFar: '#0c243b',
      ridgeNear: '#133a54',
      floorFill: '#0e283e',
      floorTrim: '#2dd4bf',
      accent: '#2dd4bf',
      particle: '#a5f3fc',
    };
  }
  if (mapId === 'orbital_rift') {
    return {
      skyTop: '#030510',
      skyBot: '#131636',
      ridgeFar: '#0c0f29',
      ridgeNear: '#1b1f47',
      floorFill: '#111633',
      floorTrim: '#818cf8',
      accent: '#818cf8',
      particle: '#c7d2fe',
    };
  }
  return {
    skyTop: '#061224',
    skyBot: '#0f2d4f',
    ridgeFar: '#0c213c',
    ridgeNear: '#13365e',
    floorFill: '#123154',
    floorTrim: '#38bdf8',
    accent: '#38bdf8',
    particle: '#bae6fd',
  };
}

function buildRaidStage(stage: number, colorwayForBoss: YetiColorId, gruntCountOverride?: number) {
  const levelEndX = 4150 + (stage - 1) * 650;
  const platforms: RaidPlatform[] = [];
  const barrels: RaidBarrel[] = [];
  const obstacles: RaidObstacle[] = [];
  const enemies: FighterEntity[] = [];
  const pickups: Pickup2D[] = [];

  for (let x = 520; x < levelEndX - 420; x += 480) {
    const h = 425 - ((Math.floor(x / 480) % 2) * 85);
    const w = 230 + (Math.floor(x / 300) % 2) * 60;
    platforms.push({ x, y: h, w });

    if (Math.random() < 0.75) {
      barrels.push({
        id: `br_${stage}_${x}`,
        x: x + w * 0.55,
        y: Math.random() < 0.45 ? h : RAID_FLOOR,
        hp: 25,
      });
    }

    const obsRoll = Math.floor(x / 480) % 3;
    if (obsRoll === 0) {
      obstacles.push({
        id: `ro_${stage}_${x}`,
        x: x + 90,
        y: RAID_FLOOR,
        targetY: RAID_FLOOR,
        vy: 0,
        w: 30,
        h: 92,
        kind: 'laser_barrier',
        hp: 50,
        maxHp: 50,
      });
    } else if (obsRoll === 1) {
      obstacles.push({
        id: `ro_${stage}_${x}`,
        x: x + w * 0.3,
        y: RAID_FLOOR,
        targetY: RAID_FLOOR,
        vy: 0,
        w: 56,
        h: 54,
        kind: 'airdrop_crate',
        hp: 45,
        maxHp: 45,
      });
    } else {
      obstacles.push({
        id: `ro_${stage}_${x}`,
        x: x + 135,
        y: RAID_FLOOR,
        targetY: RAID_FLOOR,
        vy: 0,
        w: 36,
        h: 16,
        kind: 'cryo_mine',
        hp: 20,
        maxHp: 20,
      });
    }

    const puKinds: Pickup2D['kind'][] = ['drop', 'gem', 'medkit', 'shield', 'rage', 'magnet'];
    pickups.push({
      id: `rpk_${stage}_${x}`,
      x: x + w * 0.4,
      y: h - 32,
      vy: 0,
      kind: puKinds[Math.floor(x / 480) % puKinds.length],
    });
  }

  const gruntCount = Math.max(3, gruntCountOverride ?? 6 + stage * 2);
  for (let i = 0; i < gruntCount; i++) {
    const ex = 640 + i * ((levelEndX - 1050) / gruntCount);
    const onPlat = i % 3 === 1;
    const ey = onPlat ? 425 : RAID_FLOOR;
    enemies.push({
      x: ex,
      y: ey,
      vx: 0,
      vy: 0,
      facing: -1,
      hp: 48 + stage * 14,
      maxHp: 48 + stage * 14,
      pose: 'idle',
      actionTimer: 0,
      actionDuration: 0.25,
      dashTimer: 0,
      dashCooldown: 0,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      hitCooldown: 0,
      invulnTimer: 0,
      flashTimer: 0,
      grounded: true,
      jumpsLeft: 1,
      stamina: 100,
      finisher: 0,
      shieldUntil: 0,
      rageUntil: 0,
      magnetUntil: 0,
      dropThroughUntil: 0,
      stunnedUntil: 0,
      ropeBoostUntil: 0,
      hasHitCurrentSwing: false,
      name: i % 2 === 0 ? 'Syndicate Hitman' : 'Bean Enforcer',
      stroke: i % 2 === 0 ? '#fb7185' : '#fb923c',
      accent: '#facc15',
      speed: 185 + stage * 22,
      aggro: 0.78 + stage * 0.08,
      aiCooldown: 0.7 + (i % 3) * 0.25,
      patrolMinX: ex - 160,
      patrolMaxX: ex + 160,
    });
  }

  // Hard Multi-Phase End-of-Level Syndicate Boss guarding Extraction Bunker
  enemies.push({
    x: levelEndX - 280,
    y: RAID_FLOOR,
    vx: 0,
    vy: 0,
    facing: -1,
    hp: 280 + stage * 80,
    maxHp: 280 + stage * 80,
    pose: 'guard',
    actionTimer: 0,
    actionDuration: 0.35,
    dashTimer: 0,
    dashCooldown: 0,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    hitCooldown: 0,
    invulnTimer: 0,
    flashTimer: 0,
    grounded: true,
    jumpsLeft: 1,
    stamina: 100,
    finisher: 0,
    shieldUntil: 0,
    rageUntil: 0,
    magnetUntil: 0,
    dropThroughUntil: 0,
    stunnedUntil: 0,
    ropeBoostUntil: 0,
    hasHitCurrentSwing: false,
    isBoss: true,
    name: stage === 3 ? 'Shadow Bean Overlord' : `Gate Warlord Lv.${stage}`,
    stroke: '#f43f5e',
    accent: '#fde047',
    colorway: colorwayForBoss,
    speed: 245 + stage * 22,
    aggro: 0.98,
    aiCooldown: 0.65,
    bossPhaseCd: 2.2,
    bossState: 'idle',
    summonedHalf: false,
    patrolMinX: levelEndX - 620,
    patrolMaxX: levelEndX - 110,
  });

  return { levelEndX, platforms, barrels, obstacles, enemies, pickups };
}

function buildEscapeSector(sector: number, roomCount = 4 + sector) {
  // Grounded & Catwalk-mounted clues across the 3 side-view station decks (floors 460, 940, 1420)
  const clueTemplates: { x: number; y: number; room: string; label: string }[] = [
    { x: 245, y: 424, room: 'CRYO BAY', label: 'Biometric Cryo Key' },
    { x: 1465, y: 902, room: 'REACTOR CORE', label: 'Core Override Code' },
    { x: 1095, y: 1382, room: 'COMMS ARRAY', label: 'Encrypted Uplink Chip' },
    { x: 240, y: 1228, room: 'STORAGE BAY', label: 'Cargo Vault Pass' },
    { x: 2305, y: 424, room: 'ELECTRICAL', label: 'High-Volt Breaker Key' },
    { x: 1465, y: 274, room: 'RESEARCH LAB', label: 'Cryo Access Pad' },
    { x: 2040, y: 748, room: 'SECURITY HUB', label: 'Warden Override Seal' },
    { x: 1690, y: 1382, room: 'OXYGEN PLANT', label: 'Atmos Purge Token' },
  ];
  const cluesNeeded = Math.max(2, Math.min(8, roomCount));
  const clues: EscapeClue[] = clueTemplates.slice(0, cluesNeeded).map((c, idx) => ({
    id: `clue_${sector}_${idx}`,
    x: c.x,
    y: c.y,
    room: c.room,
    label: c.label,
    collected: false,
    scanProgress: 0,
  }));

  // Grounded Imposter spawns standing on Deck 1 (460), Deck 2 (940), Deck 3 (1420)
  const imposterSpawns = [
    { x: 430, y: DECK1_FLOOR, name: 'Red Imposter' },
    { x: 1680, y: DECK1_FLOOR, name: 'Vent Stalker' },
    { x: 1660, y: DECK2_FLOOR, name: 'Reactor Phantom' },
    { x: 1080, y: DECK3_FLOOR, name: 'Comms Saboteur' },
    { x: 420, y: DECK3_FLOOR, name: 'Cargo Lurker' },
    { x: 2240, y: DECK1_FLOOR, name: 'Volt Assassin' },
    { x: 2290, y: DECK2_FLOOR, name: 'Security Enforcer' },
  ];
  const impCount = Math.min(imposterSpawns.length, 4 + sector); // 5, 6, 7 imposters
  const imposters: FighterEntity[] = imposterSpawns.slice(0, impCount).map((sp, idx) => ({
    x: sp.x,
    y: sp.y,
    vx: 0,
    vy: 0,
    knockVx: 0,
    knockVy: 0,
    facing: idx % 2 === 0 ? -1 : 1,
    hp: 105 + sector * 22,
    maxHp: 105 + sector * 22,
    pose: 'idle',
    actionTimer: 0,
    actionDuration: 0.25,
    dashTimer: 0,
    dashCooldown: 0,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    hitCooldown: 0,
    invulnTimer: 0,
    flashTimer: 0,
    grounded: true,
    jumpsLeft: 1,
    stamina: 100,
    finisher: 0,
    shieldUntil: 0,
    rageUntil: 0,
    magnetUntil: 0,
    dropThroughUntil: 0,
    stunnedUntil: 0,
    ropeBoostUntil: 0,
    hasHitCurrentSwing: false,
    name: sp.name,
    stroke: '#ef4444',
    accent: '#fb7185',
    speed: 172 + sector * 18 + (idx % 3) * 8,
    aggro: 0.85,
    aiCooldown: 0.8 + (idx % 3) * 0.25,
    bossPhaseCd: 3.5 + idx * 0.7,
    ventCooldown: 8 + idx * 2.5,
  }));

  // Hard End-of-Level Boss guarding the Airlock Escape Shuttle on Deck 3 (y = 1420)
  imposters.push({
    x: 2045,
    y: DECK3_FLOOR,
    vx: 0,
    vy: 0,
    knockVx: 0,
    knockVy: 0,
    facing: -1,
    hp: 340 + sector * 110,
    maxHp: 340 + sector * 110,
    pose: 'idle',
    actionTimer: 0,
    actionDuration: 0.3,
    dashTimer: 0,
    dashCooldown: 0,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    hitCooldown: 0,
    invulnTimer: 0,
    flashTimer: 0,
    grounded: true,
    jumpsLeft: 1,
    stamina: 100,
    finisher: 0,
    shieldUntil: 0,
    rageUntil: 0,
    magnetUntil: 0,
    dropThroughUntil: 0,
    stunnedUntil: 0,
    ropeBoostUntil: 0,
    hasHitCurrentSwing: false,
    isBoss: true,
    name: sector === 3 ? 'Apex Imposter Overlord' : `Airlock Warden Lv.${sector}`,
    stroke: '#f43f5e',
    accent: '#fde047',
    speed: 210 + sector * 18,
    aggro: 0.98,
    aiCooldown: 1.0,
    bossPhaseCd: 2.5,
    summonedHalf: false,
    ventCooldown: 999,
  });

  // Grounded Side-View Obstacles & Traps anchored on Deck 1 (460), Deck 2 (940), Deck 3 (1420)
  const hazards: StationHazard[] = [
    { id: `sh_1_${sector}`, x: 525, y: DECK1_FLOOR, radius: 42, kind: 'cryo_spill', hp: 99, maxHp: 99 },
    { id: `sh_2_${sector}`, x: 1125, y: DECK1_FLOOR, radius: 24, kind: 'cargo_block', hp: 50, maxHp: 50 },
    { id: `sh_3_${sector}`, x: 1715, y: DECK1_FLOOR, radius: 30, kind: 'shock_wire', hp: 99, maxHp: 99 },
    { id: `sh_4_${sector}`, x: 2080, y: DECK1_FLOOR, radius: 30, kind: 'shock_wire', hp: 99, maxHp: 99 },
    { id: `sh_5_${sector}`, x: 435, y: DECK2_FLOOR, radius: 42, kind: 'cryo_spill', hp: 99, maxHp: 99 },
    { id: `sh_6_${sector}`, x: 1335, y: DECK2_FLOOR, radius: 24, kind: 'cargo_block', hp: 50, maxHp: 50 },
    { id: `sh_7_${sector}`, x: 1690, y: DECK2_FLOOR, radius: 20, kind: 'sabotage_mine', hp: 20, maxHp: 20 },
    { id: `sh_8_${sector}`, x: 2050, y: DECK2_FLOOR, radius: 20, kind: 'sabotage_mine', hp: 20, maxHp: 20 },
    { id: `sh_9_${sector}`, x: 555, y: DECK3_FLOOR, radius: 24, kind: 'cargo_block', hp: 50, maxHp: 50 },
    { id: `sh_10_${sector}`, x: 1120, y: DECK3_FLOOR, radius: 42, kind: 'cryo_spill', hp: 99, maxHp: 99 },
    { id: `sh_11_${sector}`, x: 1665, y: DECK3_FLOOR, radius: 30, kind: 'shock_wire', hp: 99, maxHp: 99 },
    { id: `sh_12_${sector}`, x: 1965, y: DECK3_FLOOR, radius: 20, kind: 'sabotage_mine', hp: 20, maxHp: 20 },
  ];

  // Grounded & Catwalk Pickups
  const pickups: Pickup2D[] = [
    { id: `ep_1_${sector}`, x: 760, y: DECK2_FLOOR - 28, vy: 0, kind: 'drop' },
    { id: `ep_2_${sector}`, x: 225, y: 282, vy: 0, kind: 'shield' },
    { id: `ep_3_${sector}`, x: 880, y: DECK1_FLOOR - 28, vy: 0, kind: 'medkit' },
    { id: `ep_4_${sector}`, x: 1475, y: DECK1_FLOOR - 28, vy: 0, kind: 'gem' },
    { id: `ep_5_${sector}`, x: 2060, y: 282, vy: 0, kind: 'rage' },
    { id: `ep_6_${sector}`, x: 225, y: 757, vy: 0, kind: 'magnet' },
    { id: `ep_7_${sector}`, x: 1485, y: DECK3_FLOOR - 28, vy: 0, kind: 'shield' },
    { id: `ep_8_${sector}`, x: 2060, y: 757, vy: 0, kind: 'medkit' },
  ];

  return { clues, imposters, hazards, pickups };
}

export const StickmanArcadeCanvas: React.FC<StickmanArcadeCanvasProps> = ({
  yeti,
  playerName,
  selectedGameMode,
  onChangeGameMode,
  selectedMapId,
  onChangeMapId,
  selectedColorway,
  onChangeColorway,
  selectedCharacterId = 'lofi_yeti',
  customColors,
  autoLaunchMode,
  onAutoLaunchHandled,
  onMintPrompt,
  onRecordRun,
  onShareRun,
  onReturnHome,
  onPlayingStateChange,
  progressDoc,
  saveStatus = 'guest',
  onRetrySync,
  onLevelComplete,
}) => {
  const activeCharacterId: CharacterId = yeti?.characterId || selectedCharacterId || 'lofi_yeti';
  const activeCharacterIdRef = useRef<CharacterId>(activeCharacterId);
  activeCharacterIdRef.current = activeCharacterId;
  const activeOutfitId = yeti?.equipped.outfit || 'outfit_hoodie';
  const activeCustomColors = yeti?.customColors || customColors;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const decoyClones2DRef = useRef<Array<{ x: number; y: number; expiresAt: number }>>([]);
  const chainLaser2DRef = useRef<Array<{ points: Array<{ x: number; y: number }>; expiresAt: number }>>([]);

  const [phase, setPhase] = useState<ArcadePhase>('MENU');
  const [countdown, setCountdown] = useState(3);
  const [menuStep, setMenuStep] = useState<'game' | 'map' | 'level'>('game');
  const [selectedLevelId, setSelectedLevelId] = useState<LevelId>('1');
  const activeLevelRef = useRef<LevelConfig | null>(null);
  const [levelCompleteData, setLevelCompleteData] = useState<{
    level: LevelConfig;
    stars: 1 | 2 | 3;
    score: number;
    timeSeconds: number;
    healthLeftPct: number;
    collectiblesFound: number;
    collectiblesTarget: number;
    coinsEarned: number;
    unlockedNext: string | null;
  } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isTheaterFullscreen, setIsTheaterFullscreen] = useState(false);
  const [togglesOpen, setTogglesOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [colorPopoverOpen, setColorPopoverOpen] = useState(false);
  const {
    isPortrait,
    isLandscapeMobile,
    isMobileDevice,
    showTouchControls,
    prefs: mobilePrefs,
    updatePrefs: updateMobilePrefs,
  } = useMobileViewportPrefs();
  const [dpadKnob, setDpadKnob] = useState({ x: 0, y: 0 });
  const [dpadDirs, setDpadDirs] = useState({ left: false, right: false, up: false, down: false });
  const [muted, setMuted] = useState(soundEngine.muted);
  const [claimStatus, setClaimStatus] = useState<'idle' | 'claiming' | 'claimed'>('idle');
  const [summary, setSummary] = useState<RunSummary | null>(null);

  const [hud, setHud] = useState({
    hp: 100,
    maxHp: 100,
    finisher: 0,
    stamina: 100,
    enemyHp: 0,
    enemyMaxHp: 100,
    enemyName: '',
    score: 0,
    drops: 0,
    gems: 0,
    combo: 0,
    waveOrBout: 1,
    timeLeft: 180,
    shieldLeft: 0,
    rageLeft: 0,
    magnetLeft: 0,
    slowMoLeft: 0,
    storedSpecial: null as 'slow_mo' | 'mega_shot' | null,
    cluesFound: 0,
    cluesTotal: 3,
    currentRoom: 'CAFETERIA HUB',
    wingBOpen: false,
    airlockOpen: false,
    exitProgress: 0,
    nearClueLabel: '',
    slowMoActive: false,
  });

  const keysRef = useRef<Record<string, boolean>>({});
  const holdActionsRef = useRef<{ jab: boolean }>({ jab: false });
  const dpadPointerIdRef = useRef<number | null>(null);
  const canvasJumpPointersRef = useRef<Set<number>>(new Set());
  const canvasSlidePointersRef = useRef<Set<number>>(new Set());
  const overlayTouchModeRef = useRef(false);
  const portraitBlockedRef = useRef(false);
  const togglesOpenRef = useRef(false);
  const mobileMenuOpenRef = useRef(false);
  const autoFireRef = useRef(mobilePrefs.autoFire);

  const isTouchUI = showTouchControls;
  const activeFullscreen = isFullscreen || isTheaterFullscreen;
  const isPortraitBlocked =
    phase === 'PLAYING' && isMobileDevice && isPortrait && mobilePrefs.requireLandscape;
  const isMobileInGame = isMobileDevice && (phase === 'PLAYING' || phase === 'PAUSED');
  const dockControlsBelow = isTouchUI && !isMobileInGame && !activeFullscreen && !isLandscapeMobile;
  overlayTouchModeRef.current = Boolean(isTouchUI && (isMobileInGame || activeFullscreen || isLandscapeMobile));
  portraitBlockedRef.current = isPortraitBlocked;
  togglesOpenRef.current = togglesOpen;
  mobileMenuOpenRef.current = mobileMenuOpen;
  autoFireRef.current = mobilePrefs.autoFire;

  useEffect(() => {
    onPlayingStateChange?.(phase === 'PLAYING' || phase === 'PAUSED');
  }, [phase, onPlayingStateChange]);

  useEffect(() => {
    return () => {
      onPlayingStateChange?.(false);
    };
  }, [onPlayingStateChange]);

  useEffect(() => {
    return () => {
      onPlayingStateChange?.(false);
    };
  }, [onPlayingStateChange]);

  useEffect(() => {
    if (phase !== 'PLAYING' && phase !== 'PAUSED') {
      setMobileMenuOpen(false);
    }
  }, [phase]);

  useEffect(() => {
    if (phase !== 'COUNTDOWN') return;
    setCountdown(3);
    let remaining = 3;
    const timerId = window.setInterval(() => {
      remaining -= 1;
      if (remaining > 0) {
        setCountdown(remaining);
        return;
      }

      window.clearInterval(timerId);
      const st = stateRef.current;
      if (!st) return;
      st.phase = 'PLAYING';
      const level = activeLevelRef.current;
      const levelNum = Number(level?.id);
      const tutorial =
        levelNum > 0 && levelNum <= 2
          ? level?.game === 'beanRaid2d'
            ? BEAN_RAID_2D_CONFIG.tutorials[levelNum]
            : level?.game === 'roomEscape2d'
            ? ROOM_ESCAPE_2D_CONFIG.tutorials[levelNum]
            : level?.game === 'glacierRun2d'
            ? GLACIER_RUN_2D_CONFIG.tutorials[levelNum]
            : undefined
          : undefined;
      if (tutorial && level) {
        const key = `yeti_2d_tutorial_${level.game}_${levelNum}`;
        let alreadyShown = false;
        try {
          alreadyShown = window.localStorage.getItem(key) === 'shown';
        } catch (error) {
          console.warn('Could not read the 2D tutorial preference.', error);
        }
        if (!alreadyShown) {
          try {
            window.localStorage.setItem(key, 'shown');
          } catch (error) {
            console.warn('Could not save the 2D tutorial preference.', error);
          }
          st.banner = {
            text: `TIP · LEVEL ${levelNum}`,
            subtext: tutorial,
            color: level.themeTintHex,
            until: performance.now() + 4200,
          };
        }
      }
      setPhase('PLAYING');
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [phase]);

  const stateRef = useRef<{
    phase: ArcadePhase;
    mode: GameModeId;
    mapId: MapId;
    elapsed: number;
    timeLeft: number;
    score: number;
    drops: number;
    gems: number;
    hitsLanded: number;
    cratesSmashed: number;
    knockouts: number;
    combo: number;
    comboTimer: number;
    waveOrBout: number;
    shake: number;
    hitStopUntil: number;
    cameraX: number;
    cameraY: number;
    levelEndX: number;
    slowMoUntil: number;
    radarPingUntil: number;
    pickupSpawnTimer: number;
    airdropCooldown: number;
    runnerHeavyCd: number;
    runnerSpeed: number;
    runnerScroll: number;
    runnerPlatformOrdinal: number;
    checkpoint: { x: number; y: number; runnerScroll: number } | null;
    checkpointRespawnAvailable: boolean;
    checkpointProgress: number;
    storedSpecial: 'slow_mo' | 'mega_shot' | null;
    player: FighterEntity;
    enemies: FighterEntity[];
    raidPlatforms: RaidPlatform[];
    raidBarrels: RaidBarrel[];
    raidObstacles: RaidObstacle[];
    escapeClues: EscapeClue[];
    stationHazards: StationHazard[];
    pickups: Pickup2D[];
    projectiles: Projectile2D[];
    particles: Particle2D[];
    runnerPlatforms: RunnerPlatform[];
    runnerHazards: RunnerHazard[];
    banner: FloatingBanner | null;
    ambientFlakes: { x: number; y: number; s: number; spd: number }[];
  } | null>(null);

  const makeInitialFighter = (isPlayer: boolean, x: number, y: number): FighterEntity => ({
    x,
    y,
    vx: 0,
    vy: 0,
    facing: isPlayer ? 1 : -1,
    aimY: 0,
    hp: 100,
    maxHp: 100,
    pose: 'idle',
    actionTimer: 0,
    actionDuration: 0.2,
    dashTimer: 0,
    dashCooldown: 0,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    hitCooldown: 0,
    invulnTimer: 0,
    flashTimer: 0,
    grounded: true,
    jumpsLeft: 2,
    stamina: 100,
    finisher: isPlayer ? 30 : 0,
    shieldUntil: 0,
    rageUntil: 0,
    magnetUntil: 0,
    dropThroughUntil: 0,
    stunnedUntil: 0,
    ropeBoostUntil: 0,
    slowUntil: 0,
    hasHitCurrentSwing: false,
    colorway: isPlayer ? selectedColorway : 'classic_lofi',
  });

  const spawnParticles = (
    x: number,
    y: number,
    color: string,
    count = 10,
    speed = 240
  ) => {
    const st = stateRef.current;
    if (!st) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.85) * speed;
      st.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 50,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        color,
        size: 3 + Math.random() * 4,
      });
    }
  };

  const showBanner = (text: string, subtext: string | undefined, color: string, ms = 1800) => {
    if (!stateRef.current) return;
    stateRef.current.banner = {
      text,
      subtext,
      color,
      until: performance.now() + ms,
    };
  };

  const initMatchState = useCallback(
    (mode: GameModeId, mapId: MapId, levelOverride?: LevelId, immediate = false) => {
      const chosenLvlId = levelOverride || selectedLevelId;
      if (levelOverride) setSelectedLevelId(levelOverride);
      const lvl = getLevelConfig(toProgressionGameKey(mode), chosenLvlId);
      activeLevelRef.current = lvl;
      setLevelCompleteData(null);

      const ambientFlakes = Array.from({ length: 42 }, () => ({
        x: Math.random() * CANVAS_W,
        y: Math.random() * CANVAS_H,
        s: 1.5 + Math.random() * 2.5,
        spd: 35 + Math.random() * 65,
      }));

      let player = makeInitialFighter(true, 180, RAID_FLOOR);
      let enemies: FighterEntity[] = [];
      let raidPlatforms: RaidPlatform[] = [];
      let raidBarrels: RaidBarrel[] = [];
      let raidObstacles: RaidObstacle[] = [];
      let escapeClues: EscapeClue[] = [];
      let stationHazards: StationHazard[] = [];
      let pickups: Pickup2D[] = [];
      let levelEndX = 4150;
      let runnerPlatforms: RunnerPlatform[] = [];

      const scaleFactor = lvl.stageLengthMult ?? 1;
      const hpMult = lvl.enemyHpMult ?? 1;
      const dmgMult = lvl.enemySpeedMult ?? 1;

      if (mode === 'stickman_wrestling') {
        const stageNum = lvl.kind === 'boss' ? 3 : lvl.kind === 'daily' ? 2 : Math.max(1, Math.min(3, Math.ceil((lvl.order || 1) / 3)));
        const bossCol: YetiColorId = lvl.kind === 'boss' ? 'golden_frost' : stageNum === 2 ? 'aurora_violet' : 'sunset_ember';
        const built = buildRaidStage(stageNum, bossCol, lvl.enemyCount);
        levelEndX = Math.max(2600, Math.round(built.levelEndX * Math.min(1.4, scaleFactor)));
        raidPlatforms = built.platforms;
        raidBarrels = built.barrels;
        raidObstacles = built.obstacles;
        const stageEnemies = lvl.kind === 'boss'
          ? built.enemies
          : built.enemies.filter((enemy) => !enemy.isBoss);
        enemies = lvl.kind === 'bonus'
          ? []
          : stageEnemies.map((en, enemyIndex) => {
              const newMax = Math.round(en.maxHp * (en.isBoss && lvl.boss ? lvl.boss.maxHp / Math.max(1, en.maxHp) : hpMult));
              const tierName = lvl.unlockedEnemyTypes[Math.min(lvl.unlockedEnemyTypes.length - 1, Math.floor(enemyIndex / 3))];
              return {
                ...en,
                hp: newMax,
                maxHp: newMax,
                name: en.isBoss && lvl.boss ? lvl.boss.name : tierName.replace(/_/g, ' '),
                speed: Math.round((en.speed || 135) * dmgMult),
                aiCooldown: (en.aiCooldown || 1) / Math.max(0.5, lvl.spawnRateMult),
              };
            });
        // Hand-placed strategic power-ups from level config
        const stratPickups: Pickup2D[] = (lvl.powerUps2D ?? lvl.powerUps).map((pu) => ({
          id: pu.id,
          x: Math.max(260, Math.min(levelEndX - 240, Math.round(pu.nx * levelEndX))),
          y: pu.riskySidePath ? RAID_FLOOR - 140 : RAID_FLOOR - 32,
          vy: 0,
          kind: pu.kind === 'heal' ? 'medkit' : pu.kind,
          strategic: true,
          respawnSeconds: pu.respawnSeconds,
        }));
        const extraCoins: Pickup2D[] = lvl.kind === 'bonus'
          ? Array.from({ length: 24 }, (_, idx) => ({
              id: `bonus_raid_${idx}`,
              x: 340 + idx * Math.round((levelEndX - 600) / 24),
              y: RAID_FLOOR - 38 - (idx % 3) * 48,
              vy: 0,
              kind: idx % 4 === 0 ? 'gem' : 'drop',
            }))
          : built.pickups.filter((pk) => pk.kind === 'drop' || pk.kind === 'gem');
        pickups = [...stratPickups, ...extraCoins];
        player = makeInitialFighter(true, 160, RAID_FLOOR);
      } else if (mode === 'stickman_brawl') {
        const sectorNum = Math.max(1, Math.min(3, Math.ceil((lvl.order || 1) / 3)));
        const built = buildEscapeSector(sectorNum, lvl.roomCount ?? 4 + sectorNum);
        const clueTarget = Math.max(
          2,
          Math.min(built.clues.length, lvl.roomCount ?? lvl.clueSteps ?? 3)
        );
        escapeClues = built.clues.slice(0, clueTarget);
        stationHazards = lvl.kind === 'bonus'
          ? []
          : built.hazards.map((hazard) => ({
              ...hazard,
              radius: Math.round(hazard.radius * (lvl.hazardDensity ?? 1)),
            }));
        const sectorEnemies = lvl.kind === 'boss'
          ? built.imposters
          : built.imposters.filter((enemy) => !enemy.isBoss);
        enemies = lvl.kind === 'bonus'
          ? []
          : sectorEnemies.map((en) => {
              const newMax = Math.round(en.maxHp * (en.isBoss && lvl.boss ? lvl.boss.maxHp / Math.max(1, en.maxHp) : hpMult));
              return {
                ...en,
                hp: newMax,
                maxHp: newMax,
                name: en.isBoss && lvl.boss ? lvl.boss.name : en.name,
                speed: Math.round((en.speed || 135) * (lvl.enemySpeedMult ?? 1)),
                aiCooldown: (en.aiCooldown || 1) / Math.max(0.5, lvl.spawnRateMult),
              };
            });
        const stratPickups: Pickup2D[] = (lvl.powerUps2D ?? lvl.powerUps).map((pu) => ({
          id: pu.id,
          x: Math.max(160, Math.min(STATION_W - 180, Math.round(pu.nx * STATION_W))),
          y: (pu.ny < 0.34 ? DECK1_FLOOR : pu.ny < 0.67 ? DECK2_FLOOR : DECK3_FLOOR) - 30,
          vy: 0,
          kind: pu.kind === 'heal' ? 'medkit' : pu.kind,
          strategic: true,
          respawnSeconds: pu.respawnSeconds,
        }));
        const extraCoins: Pickup2D[] = lvl.kind === 'bonus'
          ? Array.from({ length: 30 }, (_, idx) => ({
              id: `bonus_escape_${idx}`,
              x: 120 + idx * 78,
              y: (idx % 3 === 0 ? DECK1_FLOOR : idx % 3 === 1 ? DECK2_FLOOR : DECK3_FLOOR) - 30,
              vy: 0,
              kind: idx % 5 === 0 ? 'gem' as const : 'drop' as const,
            }))
          : built.pickups.filter((pk) => pk.kind === 'drop' || pk.kind === 'gem');
        pickups = [...stratPickups, ...extraCoins];
        player = makeInitialFighter(true, 930, DECK2_FLOOR);
      } else {
        player = makeInitialFighter(true, 240, 470);
        const targetDistance = Math.round((lvl.stageLengthMult ?? 1) * 900 * 16);
        levelEndX = targetDistance;
        runnerPlatforms = [
          { x: 0, y: 470, w: 680 },
          { x: 760, y: 440, w: 460 },
          { x: 1300, y: 390, w: 360 },
          { x: 1740, y: 470, w: 540 },
        ];
        pickups = (lvl.powerUps2D ?? lvl.powerUps).map((pu) => ({
          id: pu.id,
          x: player.x + targetDistance * pu.nx,
          y: Math.max(270, 470 - pu.ny * 180),
          vy: 0,
          kind: pu.kind === 'heal' ? 'medkit' : pu.kind,
          strategic: true,
          respawnSeconds: pu.respawnSeconds,
        }));
      }

      const heroMults = getCharacterStatMultipliers(activeCharacterIdRef.current);
      const scaledMaxHp = Math.round(100 * heroMults.maxHpMult);
      player.maxHp = scaledMaxHp;
      player.hp = scaledMaxHp;
      decoyClones2DRef.current = [];
      chainLaser2DRef.current = [];

      const totalTime = lvl.timeLimitSec || (mode === 'stickman_wrestling' ? 210 : mode === 'stickman_brawl' ? 260 : 180);

      stateRef.current = {
        phase: immediate ? 'PLAYING' : 'BRIEFING',
        mode,
        mapId,
        elapsed: 0,
        timeLeft: totalTime,
        score: 0,
        drops: 0,
        gems: 0,
        hitsLanded: 0,
        cratesSmashed: 0,
        knockouts: 0,
        combo: 0,
        comboTimer: 0,
        waveOrBout: lvl.kind === 'endless' ? 1 : Math.max(1, lvl.order || 1),
        shake: 0,
        hitStopUntil: 0,
        cameraX: mode === 'stickman_brawl' ? Math.max(0, Math.min(STATION_W - CANVAS_W, player.x - CANVAS_W * 0.5)) : 0,
        cameraY: mode === 'stickman_brawl' ? Math.max(0, Math.min(STATION_H - CANVAS_H, player.y - CANVAS_H * 0.5)) : 0,
        levelEndX,
        slowMoUntil: 0,
        radarPingUntil: performance.now() + 2600,
        pickupSpawnTimer: 4.5,
        airdropCooldown: lvl.kind === 'bonus' ? 999 : 3.6,
        runnerHeavyCd: 0,
        runnerSpeed: Math.round(370 * (0.94 + Math.min(0.4, (lvl.order || 1) * 0.03))),
        runnerScroll: 0,
        runnerPlatformOrdinal: 4,
        checkpoint: null,
        checkpointRespawnAvailable: false,
        checkpointProgress: 0,
        storedSpecial: null,
        player,
        enemies,
        raidPlatforms,
        raidBarrels,
        raidObstacles,
        escapeClues,
        stationHazards,
        pickups,
        projectiles: [],
        particles: [],
        runnerPlatforms,
        runnerHazards: [],
        banner: null,
        ambientFlakes,
      };

      soundEngine.playBell(1);
      showBanner(
        lvl.title.toUpperCase(),
        lvl.objective,
        lvl.themeTintHex || '#2dd4bf',
        2600
      );

      keysRef.current = {};
      holdActionsRef.current.jab = false;
      dpadPointerIdRef.current = null;
      canvasJumpPointersRef.current.clear();
      setDpadKnob({ x: 0, y: 0 });
      setDpadDirs({ left: false, right: false, up: false, down: false });
      setSummary(null);
      setClaimStatus('idle');
      setPhase(immediate ? 'PLAYING' : 'BRIEFING');
    },
    [selectedColorway, selectedLevelId]
  );

  const finishMatch = useCallback((victory: boolean) => {
    const st = stateRef.current;
    if (!st || st.phase === 'GAME_OVER' || st.phase === 'LEVEL_COMPLETE') return;
    const lvl = activeLevelRef.current;
    const bonusWin = Boolean(lvl?.kind === 'bonus' && st.timeLeft <= 0 && st.player.hp > 0);
    const won = victory || bonusWin;

    const cleanDrops = Math.max(1, st.drops + (won ? 8 : 2));
    const cleanGems = Math.max(1, st.gems + (won ? 5 : 1));
    const cleanScore = Math.max(50, Math.round(st.score + (won ? 400 : 0)));
    const tasksDone = Math.min(
      3,
      (st.hitsLanded >= 6 ? 1 : 0) +
        (cleanDrops >= 6 ? 1 : 0) +
        (st.knockouts >= 2 || st.cratesSmashed >= 3 ? 1 : 0)
    );
    const healthLeftPct = Math.round((Math.max(0, st.player.hp) / Math.max(1, st.player.maxHp)) * 100);
    const timeSeconds = Math.max(1, Math.round(st.elapsed));
    const collectiblesFound = st.drops + st.gems;
    const collectiblesTarget = lvl?.targetCollectibles ?? 6;

    const runSum: RunSummary = {
      score: cleanScore,
      wellDrops: cleanDrops,
      frostGems: cleanGems,
      knockouts: st.knockouts,
      survivalSeconds: timeSeconds,
      mode: 'solo',
      gameMode: st.mode,
      mapId: st.mapId,
      hitsLanded: st.hitsLanded,
      cratesSmashed: st.cratesSmashed,
      wellBanks: 0,
      tasksDone,
      rank: won ? 1 : st.player.hp <= 0 ? 4 : 2,
      totalContenders: st.mode === 'stickman_wrestling' ? 3 : 6,
      xpEarned: Math.round(cleanScore / 5) + 25 + tasksDone * 20,
      extraStatLabel:
        st.mode === 'stickman_wrestling'
          ? 'Level'
          : st.mode === 'stickman_brawl'
          ? 'Clues Found'
          : 'Distance (m)',
      extraStatValue:
        st.mode === 'stickman_run'
          ? `${Math.round(st.runnerScroll / 16)}m`
          : st.mode === 'stickman_brawl'
          ? `${st.escapeClues.filter((c) => c.collected).length}/${st.escapeClues.length}`
          : lvl?.title || `Stage ${st.waveOrBout}`,
    };
    setSummary(runSum);

    if (lvl && won) {
      const stars = Math.max(
        1,
        Math.min(
          3,
          computeLevelStars(lvl, {
            cleared: true,
            timeSec: timeSeconds,
            hpPct: healthLeftPct,
            collectiblesFound,
            collectiblesTotal: collectiblesTarget,
          })
        )
      ) as 1 | 2 | 3;
      st.phase = 'LEVEL_COMPLETE';
      setPhase('LEVEL_COMPLETE');
      setLevelCompleteData({
        level: lvl,
        stars,
        score: cleanScore,
        timeSeconds,
        healthLeftPct,
        collectiblesFound,
        collectiblesTarget,
        coinsEarned: lvl.reward.coins,
        unlockedNext: null,
      });
      soundEngine.playRoundEnd(true);
      if (onLevelComplete) {
        void onLevelComplete({
          game: toProgressionGameKey(st.mode),
          level: lvl.id,
          cleared: true,
          score: cleanScore,
          timeSec: timeSeconds,
          hpPct: healthLeftPct,
          collectiblesFound,
          collectiblesTotal: collectiblesTarget,
          stars,
          coinsEarned: lvl.reward.coins,
          dailyDate: lvl.dailyDate,
          mapId: st.mapId,
        }).then((res) => {
          setLevelCompleteData((prev) =>
            prev && prev.level.id === lvl.id
              ? { ...prev, coinsEarned: res.coinsEarned, unlockedNext: res.unlockedNext }
              : prev
          );
        });
      }
      return;
    }

    st.phase = 'GAME_OVER';
    setPhase('GAME_OVER');
    soundEngine.playRoundEnd(won);
  }, [onLevelComplete]);

  const enterFullscreenSafe = useCallback(async () => {
    const el = containerRef.current;
    if (!el || document.fullscreenElement) return true;
    try {
      await el.requestFullscreen();
      return true;
    } catch {
      return false;
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      setIsTheaterFullscreen(false);
      return;
    }
    if (isTheaterFullscreen) {
      setIsTheaterFullscreen(false);
      return;
    }
    const ok = await enterFullscreenSafe();
    if (!ok || !document.fullscreenElement) {
      setIsTheaterFullscreen(true);
    }
  }, [enterFullscreenSafe, isTheaterFullscreen]);

  const handleExitToLanding = useCallback(async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    }
    setIsTheaterFullscreen(false);
    onReturnHome();
  }, [onReturnHome]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const handleStartFromMenu = useCallback(
    (levelOverride?: LevelId) => {
      setColorPopoverOpen(false);
      setMobileMenuOpen(false);
      if (isMobileDevice) {
        void requestLandscapeOrientation(containerRef.current);
      } else {
        void enterFullscreenSafe();
      }
      initMatchState(selectedGameMode, selectedMapId, levelOverride);
    },
    [enterFullscreenSafe, initMatchState, isMobileDevice, selectedGameMode, selectedMapId]
  );

  useEffect(() => {
    if (!autoLaunchMode) return;
    setMenuStep(autoLaunchMode === 'choose_map' ? 'map' : 'game');
    setPhase('MENU');
    if (stateRef.current) stateRef.current.phase = 'MENU';
    onAutoLaunchHandled();
  }, [autoLaunchMode, onAutoLaunchHandled]);

  const collectEscapeClue = useCallback((clue: EscapeClue) => {
    const st = stateRef.current;
    if (!st || clue.collected) return;
    clue.collected = true;
    clue.scanProgress = 1;
    st.cratesSmashed += 1;
    st.drops += 3;
    st.gems += 1;
    st.score += 180;
    st.player.finisher = Math.min(100, st.player.finisher + 22);
    soundEngine.playPickup('gem');
    spawnParticles(clue.x, clue.y - 20, '#fde047', 16, 220);

    const found = st.escapeClues.filter((c) => c.collected).length;
    const total = st.escapeClues.length;
    if (found === WING_B_CLUES_REQUIRED && total > WING_B_CLUES_REQUIRED) {
      soundEngine.playBoost();
      showBanner(
        `CLUE ${found}/${total}: ${clue.label.toUpperCase()}`,
        'EAST SECURITY WING UNLOCKED!',
        '#38bdf8',
        2100
      );
    } else if (found >= total) {
      soundEngine.playBell(2);
      showBanner('ALL CLUES FOUND!', 'AIRLOCK ESCAPE DOOR OPEN! DEFEAT WARDEN & ESCAPE!', '#34d399', 2600);
    } else {
      showBanner(`CLUE ${found}/${total} FOUND!`, `${clue.label} uploaded`, '#fde047', 1500);
    }
    if (found % ROOM_ESCAPE_2D_CONFIG.checkpointClues === 0) {
      st.checkpoint = { x: st.player.x, y: st.player.y, runnerScroll: st.runnerScroll };
      st.checkpointRespawnAvailable = true;
      st.checkpointProgress = found;
      showBanner('CHECKPOINT SAVED', `Clue ${found}/${total} · one rescue available.`, '#34d399', 1200);
    }
  }, []);

  // Responsive Action Triggers
  const triggerAction = useCallback(
    (action: 'jump' | 'jab' | 'heavy' | 'special' | 'powerup' | 'dash' | 'interact' | 'wave') => {
      const st = stateRef.current;
      if (!st || st.phase !== 'PLAYING') return;
      const p = st.player;
      const now = performance.now();

      if (action === 'powerup') {
        if (!st.storedSpecial) {
          showBanner('NO STORED POWER-UP', 'Find a Slow-Mo or Mega-Shot orb.', '#cbd5e1', 850);
          return;
        }
        if (st.storedSpecial === 'slow_mo') {
          const duration = getTwoDConfig(st.mode).powerUpDurations.slowMo;
          st.slowMoUntil = now + duration * 1000;
          showBanner(`SLOW-MO ACTIVE · ${duration}s`, undefined, '#22d3ee', 1000);
        } else {
          const heroPower = getCharacterStatMultipliers(activeCharacterIdRef.current).powerMult;
          st.projectiles.push({
            x: p.x + p.facing * 28,
            y: p.y - 48,
            vx: p.facing * 1080,
            vy: 0,
            owner: 'player',
            color: '#facc15',
            radius: 17,
            damage: Math.round(getTwoDConfig(st.mode).powerUpDurations.megaShotDamage * heroPower),
            piercing: true,
          });
          p.pose = 'finisher';
          p.actionTimer = 0.3;
          p.actionDuration = 0.3;
          showBanner('MEGA-SHOT!', undefined, '#facc15', 1000);
        }
        st.storedSpecial = null;
        soundEngine.playSlam();
        return;
      }

      const useCharacterSpecial = () => {
        if (p.finisher < 100) {
          showBanner('SPECIAL CHARGING', `${Math.round(p.finisher)}% · Land hits or collect clues.`, '#cbd5e1', 900);
          return;
        }
        const roster = getRosterCharacter(toRosterCharacterId(activeCharacterIdRef.current));
        const special = roster.abilities.special;
        const power = getCharacterStatMultipliers(roster.id).powerMult;
        p.finisher = 0;
        p.pose = 'finisher';
        p.actionTimer = 0.36;
        p.actionDuration = 0.36;
        p.invulnTimer = Math.max(p.invulnTimer, special.specialId === 'shell_guard' ? 3.2 : 0.45);
        st.shake = 10;
        switch (special.specialId) {
          case 'flurry_rush':
            p.vx = p.facing * 740;
            st.slowMoUntil = now + 600;
            for (const enemy of st.enemies) {
              if (Math.hypot(enemy.x - p.x, enemy.y - p.y) < 280) {
                enemy.hp -= Math.round(55 * power);
                enemy.stunnedUntil = now + 2200;
              }
            }
            break;
          case 'tusk_slam':
            for (const enemy of st.enemies) {
              if (Math.hypot(enemy.x - p.x, enemy.y - p.y) < 320) {
                enemy.hp -= Math.round(70 * power);
                enemy.vx += Math.sign(enemy.x - p.x || 1) * 400;
                enemy.stunnedUntil = now + 1800;
              }
            }
            break;
          case 'split_signature':
            decoyClones2DRef.current = [
              { x: p.x - 52, y: p.y, expiresAt: now + 4500 },
              { x: p.x + 52, y: p.y, expiresAt: now + 4500 },
            ];
            p.rageUntil = now + 3200;
            break;
          case 'tidal_wave':
            p.hp = Math.min(p.maxHp, p.hp + 30);
            for (const enemy of st.enemies) {
              if (Math.hypot(enemy.x - p.x, enemy.y - p.y) < 340) {
                enemy.hp -= Math.round(45 * power);
                enemy.vx += Math.sign(enemy.x - p.x || p.facing) * 440;
              }
            }
            break;
          case 'shell_guard':
            p.shieldUntil = now + 3200;
            break;
          case 'liquidity_burst':
            for (const enemy of st.enemies) {
              if (Math.hypot(enemy.x - p.x, enemy.y - p.y) < 380) {
                enemy.x += (p.x - enemy.x) * 0.35;
                enemy.hp -= Math.round(78 * power);
                enemy.stunnedUntil = now + 1200;
              }
            }
            break;
          case 'bubble_barrage':
            for (let shot = 0; shot < 8; shot += 1) {
              const spread = (shot - 3.5) * 0.11;
              st.projectiles.push({
                x: p.x + p.facing * 28,
                y: p.y - 48,
                vx: Math.cos(spread) * p.facing * 840,
                vy: Math.sin(spread) * 560,
                owner: 'player',
                color: '#7dd3fc',
                radius: 9,
                damage: Math.round(28 * power),
              });
            }
            break;
          case 'consensus_overload':
            st.projectiles.push({
              x: p.x + p.facing * 28,
              y: p.y - 48,
              vx: p.facing * 1100,
              vy: 0,
              owner: 'player',
              color: '#22d3ee',
              radius: 15,
              damage: Math.round(90 * power),
              piercing: true,
            });
            break;
        }
        spawnParticles(p.x, p.y - 42, roster.colors.accentHex, 22, 240);
        soundEngine.playSlam();
        showBanner(`${special.name.toUpperCase()}!`, special.description, roster.colors.accentHex, 1250);
      };

      // === SIDE-VIEW MULTI-DECK ESCAPE ACTIONS ===
      if (st.mode === 'stickman_brawl') {
        if (action === 'jump') {
          const onLadder = STATION_LADDERS.some(
            (lad) => Math.abs(p.x - lad.x) < 40 && p.y >= lad.topY && p.y <= lad.bottomY + 12
          );
          if (onLadder) return;
          if (p.grounded || p.coyoteTimer > 0 || p.jumpsLeft > 0) {
            const isFirst = p.grounded || p.coyoteTimer > 0;
            p.vy = isFirst ? -595 : -515;
            p.grounded = false;
            p.coyoteTimer = 0;
            p.jumpsLeft = isFirst ? 1 : 0;
            p.pose = 'jump';
            const mp = getCharacterMotionProfile(activeCharacterIdRef.current);
            p.squashX = 1 - 0.14 * mp.squashMult;
            p.squashY = 1 + 0.18 * mp.squashMult;
            p.squashVelX = 0;
            p.squashVelY = 0;
            soundEngine.playDash();
            spawnParticles(p.x, p.y, '#bae6fd', 5, 110);
          } else {
            p.jumpBufferTimer = getTwoDConfig(st.mode).movement.jumpBufferSeconds;
          }
          return;
        }

        if (action === 'dash') {
          if (p.stamina < 20 || p.dashCooldown > 0) return;
          p.stamina = Math.max(0, p.stamina - 22);
          p.dashTimer = 0.22;
          p.dashCooldown = 0.45;
          p.invulnTimer = Math.max(p.invulnTimer, 0.26);
          const dx =
            (keysRef.current['d'] || keysRef.current['arrowright'] ? 1 : 0) -
            (keysRef.current['a'] || keysRef.current['arrowleft'] ? 1 : 0);
          const dir = dx !== 0 ? (dx > 0 ? 1 : -1) : p.facing;
          p.facing = dir;
          p.vx = dir * 610;
          soundEngine.playDash();
          spawnParticles(p.x, p.y - 34, '#2dd4bf', 10, 170);
          return;
        }

        if (action === 'special') {
          useCharacterSpecial();
          return;
        }

        if (action === 'interact' || action === 'jab') {
          const nearClue = st.escapeClues.find(
            (c) => !c.collected && Math.hypot(c.x - p.x, c.y - (p.y - 34)) < 85
          );
          if (nearClue) {
            p.pose = 'jab';
            p.actionTimer = 0.22;
            p.actionDuration = 0.22;
            collectEscapeClue(nearClue);
            return;
          }
        }

        if (action === 'heavy' || action === 'jab') {
          if (p.hitCooldown > 0) return;
          const isHeavy = action === 'heavy';
          p.hitCooldown = isHeavy ? 0.45 : 0.26;
          p.pose = isHeavy ? 'heavy' : 'jab';
          p.actionTimer = 0.22;
          p.actionDuration = 0.22;
          st.projectiles.push({
            x: p.x + p.facing * 26,
            y: p.y - 48,
            vx: p.facing * (isHeavy ? 780 : 710),
            vy: 0,
            owner: 'player',
            color: isHeavy ? '#fbbf24' : '#2dd4bf',
            radius: isHeavy ? 11 : 8,
            damage: isHeavy ? 38 : 22,
            stunOnly: isHeavy,
            life: isHeavy ? 0.78 : 0.65,
          });
          soundEngine.playThrow();
        }
        return;
      }

      // === JUMP (Killer Bean Raid & Glacier Run) ===
      if (action === 'jump') {
        if (p.grounded || p.coyoteTimer > 0 || p.jumpsLeft > 0) {
          const isFirstJump = p.grounded || p.coyoteTimer > 0;
          p.vy = isFirstJump ? -645 : -565;
          p.grounded = false;
          p.coyoteTimer = 0;
          p.jumpsLeft = isFirstJump ? 1 : 0;
          p.dashTimer = 0;
          p.pose = 'jump';
          const mp = getCharacterMotionProfile(activeCharacterIdRef.current);
          p.squashX = 1 - 0.15 * mp.squashMult;
          p.squashY = 1 + 0.2 * mp.squashMult;
          p.squashVelX = 0;
          p.squashVelY = 0;
          soundEngine.playDash();
          spawnParticles(p.x, p.y, '#bae6fd', 6, 120);
        } else {
          p.jumpBufferTimer = getTwoDConfig(st.mode).movement.jumpBufferSeconds;
        }
        return;
      }

      if (action === 'dash') {
        if (st.mode === 'stickman_run') {
          triggerAction('jump');
          return;
        }
        // Killer Bean Slow-Motion Bullet-Time Dive!
        if (p.stamina < 18 || p.dashCooldown > 0) return;
        p.stamina = Math.max(0, p.stamina - 22);
        p.dashTimer = 0.24;
        p.dashCooldown = 0.42;
        p.actionTimer = 0.24;
        p.actionDuration = 0.24;
        p.pose = 'slide';
        p.vx = p.facing * 720;
        p.vy = Math.min(p.vy, -190);
        p.invulnTimer = Math.max(p.invulnTimer, 0.34);
        st.slowMoUntil = now + 820;
        soundEngine.playDash();
        spawnParticles(p.x, p.y - 36, '#38bdf8', 12, 180);
        showBanner('SLOW-MO BULLET DIVE!', undefined, '#38bdf8', 750);
        return;
      }

      if (st.mode === 'stickman_run') {
        if (action === 'special') {
          useCharacterSpecial();
          return;
        }
        if (action === 'heavy') {
          if (st.runnerHeavyCd > 0) return;
          st.runnerHeavyCd = 1.05;
          p.pose = 'heavy';
          p.actionTimer = 0.22;
          p.actionDuration = 0.22;
          st.projectiles.push({
            x: p.x + 28,
            y: p.y - 48,
            vx: 920,
            vy: 0,
            owner: 'player',
            color: '#fbbf24',
            radius: 14,
            damage: 58,
            piercing: true,
          });
          soundEngine.playPunch(true);
          return;
        }
        if (action === 'jab') {
          if (p.hitCooldown > 0) return;
          p.hitCooldown = 0.2;
          p.pose = 'jab';
          p.actionTimer = 0.18;
          p.actionDuration = 0.18;
          st.projectiles.push({
            x: p.x + 28,
            y: p.y - 48,
            vx: 840,
            vy: 0,
            owner: 'player',
            color: '#67e8f9',
            radius: 10,
            damage: 28,
          });
          soundEngine.playThrow();
        }
        return;
      }

      if (action === 'wave') {
        p.pose = 'wave';
        p.actionTimer = 0.65;
        p.actionDuration = 0.65;
        soundEngine.playEmote('wave');
        st.drops += 1;
        st.score += 15;
        showBanner('LOFI SALUTE! +1 DROP', undefined, '#38bdf8', 900);
        return;
      }

      // === KILLER BEAN LEVEL RAID COMBAT ===
      if (action === 'jab') {
        if (p.hitCooldown > 0) return;
        p.hitCooldown = 0.17;
        p.pose = 'jab';
        p.actionTimer = 0.16;
        p.actionDuration = 0.16;
        // Fire crisp Twin Pistol Frost Bolt
        st.projectiles.push({
          x: p.x + p.facing * 26,
          y: p.y - 54,
          vx: p.facing * 940,
          vy: (Math.random() - 0.5) * 32,
          owner: 'player',
          color: now < p.rageUntil ? '#fb923c' : '#fde047',
          radius: 7,
          damage: now < p.rageUntil ? 32 : 22,
        });
        soundEngine.playThrow();
      } else if (action === 'heavy') {
        if (p.actionTimer > 0.08) return;
        p.pose = 'heavy';
        p.actionTimer = 0.28;
        p.actionDuration = 0.28;
        p.hasHitCurrentSwing = false;
        p.vx += p.facing * 180;
        p.vy = Math.min(p.vy, -170);
        soundEngine.playPunch(true);
        // Deflect nearby enemy bullets with Gun-Fu Spin Kick!
        for (let bi = st.projectiles.length - 1; bi >= 0; bi--) {
          const pr = st.projectiles[bi];
          if (pr.owner === 'enemy' && Math.hypot(pr.x - p.x, pr.y - (p.y - 45)) < 115) {
            pr.owner = 'player';
            pr.vx = p.facing * 880;
            pr.color = '#38bdf8';
            pr.damage = 30;
            spawnParticles(pr.x, pr.y, '#38bdf8', 8, 160);
          }
        }
      } else if (action === 'special') {
        if (p.finisher < 100) {
          showBanner('NEED 100% SPECIAL CHARGE!', 'Hit enemies or barrels to charge', '#94a3b8', 900);
          return;
        }
        const roster = getRosterCharacter(toRosterCharacterId(activeCharacterIdRef.current));
        const mults = getCharacterStatMultipliers(roster.id);
        const sp = roster.abilities.special;
        p.finisher = 0;
        p.pose = 'finisher';
        p.actionTimer = 0.36;
        p.actionDuration = 0.36;
        p.invulnTimer = Math.max(p.invulnTimer, sp.specialId === 'shell_guard' ? 3.2 : 0.45);
        st.shake = 12;
        soundEngine.playSlam();

        switch (sp.specialId) {
          case 'flurry_rush': {
            p.vx = p.facing * 780;
            st.slowMoUntil = now + 500;
            spawnParticles(p.x, p.y - 36, '#7dd3fc', 22, 260);
            for (const en of st.enemies) {
              if (Math.hypot(en.x - p.x, en.y - p.y) < 260) {
                en.hp -= Math.round(52 * mults.powerMult);
                en.stunnedUntil = now + 2600;
              }
            }
            break;
          }
          case 'tusk_slam': {
            spawnParticles(p.x, p.y, '#14b8a6', 28, 300);
            for (const en of st.enemies) {
              if (Math.hypot(en.x - p.x, en.y - p.y) < 300) {
                en.hp -= Math.round(70 * mults.powerMult);
                en.vx += Math.sign(en.x - p.x || 1) * 420;
                en.stunnedUntil = now + 2000;
              }
            }
            break;
          }
          case 'split_signature': {
            decoyClones2DRef.current = [
              { x: p.x - 54, y: p.y, expiresAt: now + 5000 },
              { x: p.x + 54, y: p.y, expiresAt: now + 5000 },
            ];
            p.rageUntil = Math.max(p.rageUntil, now + 3500);
            spawnParticles(p.x, p.y - 36, '#e879f9', 24, 240);
            break;
          }
          case 'tidal_wave': {
            p.hp = Math.min(p.maxHp, p.hp + 30);
            spawnParticles(p.x, p.y - 30, '#38bdf8', 26, 260);
            for (const en of st.enemies) {
              if (Math.hypot(en.x - p.x, en.y - p.y) < 320) {
                en.vx += Math.sign(en.x - p.x || p.facing) * 520;
                en.hp -= Math.round(45 * mults.powerMult);
              }
            }
            break;
          }
          case 'shell_guard': {
            p.shieldUntil = Math.max(p.shieldUntil, now + 3200);
            spawnParticles(p.x, p.y - 36, '#facc15', 24, 220);
            break;
          }
          case 'liquidity_burst': {
            spawnParticles(p.x, p.y - 36, '#10b981', 30, 320);
            for (const en of st.enemies) {
              if (Math.hypot(en.x - p.x, en.y - p.y) < 360) {
                en.x += (p.x - en.x) * 0.45;
                en.hp -= Math.round(78 * mults.powerMult);
                en.stunnedUntil = now + 1200;
              }
            }
            break;
          }
          case 'bubble_barrage': {
            for (let i = 0; i < 10; i++) {
              const spread = (i - 4.5) * 0.09;
              st.projectiles.push({
                x: p.x + p.facing * 26,
                y: p.y - 52,
                vx: Math.cos(spread) * p.facing * 880,
                vy: Math.sin(spread) * 620,
                owner: 'player',
                color: '#7dd3fc',
                radius: 9,
                damage: Math.round(28 * mults.powerMult),
              });
            }
            spawnParticles(p.x + p.facing * 24, p.y - 50, '#fb7185', 20, 220);
            break;
          }
          case 'consensus_overload': {
            const pts: Array<{ x: number; y: number }> = [{ x: p.x, y: p.y - 46 }];
            let cx = p.x;
            let cy = p.y - 46;
            const hitSet = new Set<string>();
            for (let hop = 0; hop < 5; hop++) {
              let best: (typeof st.enemies)[number] | null = null;
              let bestD = 380;
              for (const en of st.enemies) {
                if (en.hp <= 0 || !en.id || hitSet.has(en.id)) continue;
                const d = Math.hypot(en.x - cx, en.y - 44 - cy);
                if (d < bestD) {
                  bestD = d;
                  best = en;
                }
              }
              if (best && best.id) {
                hitSet.add(best.id);
                best.hp -= Math.round(68 * mults.powerMult);
                best.flashTimer = 0.25;
                cx = best.x;
                cy = best.y - 44;
                pts.push({ x: cx, y: cy });
                spawnParticles(cx, cy, '#22d3ee', 14, 240);
              } else {
                if (hop === 0) pts.push({ x: cx + p.facing * 320, y: cy });
                break;
              }
            }
            chainLaser2DRef.current.push({ points: pts, expiresAt: now + 520 });
            break;
          }
        }
        showBanner(`${sp.name.toUpperCase()}!`, sp.description, roster.colors.accentHex, 1250);
      }
    },
    [collectEscapeClue]
  );

  const releaseJumpCut = useCallback(() => {
    const st = stateRef.current;
    if (st && st.player.vy < -220) {
      st.player.vy *= 0.64;
    }
  }, []);

  const resetTouchInputs = useCallback(() => {
    keysRef.current = {};
    holdActionsRef.current.jab = false;
    dpadPointerIdRef.current = null;
    canvasJumpPointersRef.current.clear();
    canvasSlidePointersRef.current.clear();
    setDpadKnob({ x: 0, y: 0 });
    setDpadDirs({ left: false, right: false, up: false, down: false });
  }, []);

  useEffect(() => {
    if (phase !== 'PLAYING') {
      resetTouchInputs();
    }
  }, [phase, resetTouchInputs]);

  useEffect(() => {
    const onBlur = () => resetTouchInputs();
    const onVis = () => {
      if (document.hidden) resetTouchInputs();
    };
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [resetTouchInputs]);

  // Keyboard Listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        if (stateRef.current?.phase === 'PLAYING') e.preventDefault();
      }
      if (e.repeat) {
        keysRef.current[k] = true;
        return;
      }
      keysRef.current[k] = true;

      if (k === 'escape' || k === 'p') {
        const st = stateRef.current;
        if (st && (st.phase === 'PLAYING' || st.phase === 'PAUSED')) {
          const next = st.phase === 'PLAYING' ? 'PAUSED' : 'PLAYING';
          st.phase = next;
          setPhase(next);
        }
        return;
      }

      if (stateRef.current?.phase !== 'PLAYING') return;

      if (k === 'w' || k === 'arrowup') triggerAction('jump');
      else if (k === 'j') triggerAction('jab');
      else if (k === 'k') triggerAction('heavy');
      else if (k === 'l') triggerAction('special');
      else if (k === 'q') triggerAction('powerup');
      else if (k === ' ') triggerAction('dash');
      else if (k === 'e') triggerAction('interact');
      else if (k === 'r' && stateRef.current?.mode === 'stickman_brawl') {
        const st = stateRef.current;
        st.radarPingUntil = performance.now() + 2600;
        showBanner('RADAR PING', 'Follow the marker to the next clue or airlock.', '#fde047', 1300);
      }
      else if (k === '1') triggerAction('wave');
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysRef.current[k] = false;
      if (k === 'w' || k === 'arrowup') {
        releaseJumpCut();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [releaseJumpCut, triggerAction]);

  // Main 60FPS 2D Game Loop + Canvas Renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();
    let hudSyncAcc = 0;

    const handlePlayerDamage = (dmg: number, knockX: number, knockY = 0) => {
      const st = stateRef.current;
      if (!st) return;
      const p = st.player;
      const now = performance.now();
      if (p.invulnTimer > 0) return;

      const guarding = st.mode === 'stickman_wrestling' && p.pose === 'slide';
      if (now < p.shieldUntil) {
        spawnParticles(p.x, p.y - 45, '#38bdf8', 10, 180);
        soundEngine.playDash();
        return;
      }
      st.hitStopUntil = Math.max(st.hitStopUntil, now + getTwoDConfig(st.mode).presentation.hitStopMs);
      const characterId = toRosterCharacterId(activeCharacterIdRef.current);
      const characterStats = getCharacterStatMultipliers(characterId);
      const finalDmg = guarding
        ? Math.max(2, Math.round(dmg * 0.35))
        : Math.max(1, Math.round(dmg * characterStats.damageTakenMult));
      p.hp = Math.max(0, p.hp - finalDmg);
      p.flashTimer = 0.18;
      p.invulnTimer = 0.6;
      p.vx = knockX * (characterId === 'walrus' ? 0.65 : 1);
      if (st.mode === 'stickman_brawl') p.vy = knockY !== 0 ? knockY : -180;
      p.pose = 'hurt';
      p.actionTimer = 0.22;
      p.actionDuration = 0.22;
      st.combo = 0;
      st.shake = 9;
      soundEngine.playHit();
      spawnParticles(p.x, p.y - 42, '#ef4444', 10, 180);

      if (p.hp <= 0) {
        if (st.checkpoint && st.checkpointRespawnAvailable) {
          st.checkpointRespawnAvailable = false;
          if (st.mode === 'stickman_run') {
            const rollbackDistance = Math.max(0, st.runnerScroll - st.checkpoint.runnerScroll);
            st.runnerScroll = st.checkpoint.runnerScroll;
            st.runnerPlatforms.forEach((platform) => { platform.x += rollbackDistance; });
            st.runnerHazards.forEach((hazard) => { hazard.x += rollbackDistance; });
            st.pickups.forEach((pickup) => { pickup.x += rollbackDistance; });
          }
          p.x = st.checkpoint.x;
          p.y = st.checkpoint.y;
          p.vx = 0;
          p.vy = 0;
          p.hp = Math.max(1, Math.ceil(p.maxHp * 0.5));
          p.grounded = true;
          p.jumpsLeft = 2;
          p.invulnTimer = 1.8;
          p.pose = 'hurt';
          p.actionTimer = 0.35;
          st.projectiles = [];
          st.combo = 0;
          showBanner('CHECKPOINT RESPAWN', 'Half health restored · checkpoint used.', '#34d399', 1600);
          return;
        }
        finishMatch(false);
      }
    };

    const damageEnemy = (e: FighterEntity, dmg: number, knockX: number, knockY = -140) => {
      const st = stateRef.current;
      if (!st) return;
      const now = performance.now();
      st.hitStopUntil = Math.max(st.hitStopUntil, now + getTwoDConfig(st.mode).presentation.hitStopMs);
      const heroPower = getCharacterStatMultipliers(activeCharacterIdRef.current).powerMult;
      const mult = (now < st.player.rageUntil ? 1.6 : 1) * heroPower;
      const dealt = Math.round(dmg * mult);
      e.hp = Math.max(0, e.hp - dealt);
      e.flashTimer = 0.16;
      const kr = 1 - (e.knockResist ?? (e.isBoss ? 0.72 : 0.1));
      if (st.mode === 'stickman_brawl') {
        e.knockVx = knockX * kr;
        e.vy = Math.min(e.vy, -110 * kr);
        e.alertedUntil = now + 4500;
      } else {
        e.vx = knockX * kr;
        if (knockY < -50) {
          e.vy = knockY * Math.max(0.35, kr);
          e.grounded = false;
        }
      }
      e.pose = e.hp <= 0 ? 'down' : 'hurt';
      e.aiState = e.hp <= 0 ? 'dead' : 'stunned';
      e.windupTimer = 0;
      e.actionTimer = 0.24;
      e.actionDuration = 0.24;

      st.hitsLanded += 1;
      st.combo += 1;
      st.comboTimer = 2.6;
      st.score += 30 + st.combo * 5;
      st.player.finisher = Math.min(100, st.player.finisher + 18);
      st.shake = Math.max(st.shake, 6);
      spawnParticles(e.x, e.y - 46, '#7dd3fc', 10, 210);
    };

    const spawnDropBurst = (x: number, y: number, count: number, _includePowerUp = false) => {
      const st = stateRef.current;
      if (!st) return;
      for (let i = 0; i < count; i++) {
        st.pickups.push({
          id: `pk_${Math.random().toString(36).slice(2, 8)}`,
          x: x + (Math.random() - 0.5) * 60,
          y: y - 34,
          vy: -140 - Math.random() * 90,
          kind: i === 0 && Math.random() < 0.45 ? 'gem' : 'drop',
        });
      }
    };

    const refillPlayerFullLife = (label: string, sublabel?: string) => {
      const st = stateRef.current;
      if (!st) return;
      st.player.hp = st.player.maxHp;
      spawnParticles(st.player.x, st.player.y - 46, '#4ade80', 18, 220);
      showBanner(label, sublabel || 'FULL HP RESTORED!', '#4ade80', 2200);
    };

    // Body-box collision for side-view characters (y = feetY, height = 62px)
    const collidesStationWall = (
      cx: number,
      feetY: number,
      halfW: number,
      st: NonNullable<typeof stateRef.current>,
      ignoreFloorGrates = false
    ) => {
      const cluesFound = st.escapeClues.filter((c) => c.collected).length;
      const wingBOpen = cluesFound >= WING_B_CLUES_REQUIRED;
      const airlockOpen = cluesFound >= st.escapeClues.length;
      const topY = feetY - 60;

      for (const w of STATION_WALLS) {
        if (w.doorId === 'wing_b' && wingBOpen) continue;
        if (w.doorId === 'airlock' && airlockOpen) continue;
        if (
          cx + halfW > w.x &&
          cx - halfW < w.x + w.w &&
          feetY - 2 > w.y &&
          topY < w.y + w.h
        ) {
          return true;
        }
      }
      if (!ignoreFloorGrates) {
        for (const lad of STATION_LADDERS) {
          if (lad.airlockGated && !airlockOpen) continue;
          if (Math.abs(cx - lad.x) < 55) {
            if (
              (feetY - 2 > 460 && topY < 540) ||
              (feetY - 2 > 940 && topY < 1020)
            ) {
              // When not climbing, shaft tops at 460 & 940 support deck walking!
              // Handled inside side-view ground/climb physics cleanly.
            }
          }
        }
      }
      for (const hz of st.stationHazards) {
        if (hz.kind === 'cargo_block' && hz.hp > 0) {
          const half = hz.radius * 0.82;
          if (
            cx + halfW > hz.x - half &&
            cx - halfW < hz.x + half &&
            feetY - 2 > hz.y - half * 2 &&
            topY < hz.y
          ) {
            return true;
          }
        }
      }
      return false;
    };

    const collidesStationPoint = (px: number, py: number, radius: number, st: NonNullable<typeof stateRef.current>) => {
      const cluesFound = st.escapeClues.filter((c) => c.collected).length;
      const wingBOpen = cluesFound >= WING_B_CLUES_REQUIRED;
      const airlockOpen = cluesFound >= st.escapeClues.length;
      for (const w of STATION_WALLS) {
        if (w.doorId === 'wing_b' && wingBOpen) continue;
        if (w.doorId === 'airlock' && airlockOpen) continue;
        if (
          px + radius > w.x &&
          px - radius < w.x + w.w &&
          py + radius > w.y &&
          py - radius < w.y + w.h
        ) {
          return true;
        }
      }
      return false;
    };

    const hasStationLineOfSight = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      st: NonNullable<typeof stateRef.current>
    ) => {
      const d = Math.hypot(x2 - x1, y2 - y1);
      if (d < 24) return true;
      const steps = Math.ceil(d / 24);
      for (let sIdx = 1; sIdx < steps; sIdx++) {
        const t = sIdx / steps;
        if (collidesStationPoint(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 6, st)) {
          return false;
        }
      }
      return true;
    };

    const findNearestStationDeckFloor = (y: number): number => {
      if (y <= 540) return DECK1_FLOOR;
      if (y <= 1020) return DECK2_FLOOR;
      return DECK3_FLOOR;
    };

    const isOverLadderShaft = (
      x: number,
      feetY: number,
      st: NonNullable<typeof stateRef.current>
    ): StationLadder | null => {
      const airlockOpen = st.escapeClues.filter((c) => c.collected).length >= st.escapeClues.length;
      for (const lad of STATION_LADDERS) {
        if (Math.abs(x - lad.x) < 40) {
          const maxBottom = lad.airlockGated && !airlockOpen ? DECK2_FLOOR : lad.bottomY;
          if (feetY >= lad.topY && feetY <= maxBottom + 10) {
            return lad;
          }
        }
      }
      return null;
    };

    const stepSideViewStationEntity = (
      ent: FighterEntity,
      dxStep: number,
      dyStep: number,
      halfW: number,
      isClimbing: boolean,
      dropThroughCatwalks: boolean,
      st: NonNullable<typeof stateRef.current>
    ): { blockedX: boolean; hitFloor: boolean } => {
      let blockedX = false;
      let hitFloor = false;
      const airlockOpen = st.escapeClues.filter((c) => c.collected).length >= st.escapeClues.length;

      if (Math.abs(dxStep) > 0.001) {
        const candX = Math.max(100, Math.min(STATION_W - 100, ent.x + dxStep));
        if (!collidesStationWall(candX, ent.y, halfW, st, isClimbing)) {
          ent.x = candX;
        } else {
          // Step-up grace for small floor lip / cargo nudge
          if (!collidesStationWall(candX, ent.y - 10, halfW, st, isClimbing)) {
            ent.x = candX;
          } else {
            blockedX = true;
          }
        }
      }

      const prevY = ent.y;
      const candY = ent.y + dyStep;

      if (isClimbing) {
        const lad = isOverLadderShaft(ent.x, candY, st);
        const maxBottom = lad && lad.airlockGated && !airlockOpen ? DECK2_FLOOR : DECK3_FLOOR;
        ent.y = Math.max(195, Math.min(maxBottom, candY));
        ent.x += ((lad ? lad.x : ent.x) - ent.x) * 0.25;
        return { blockedX, hitFloor: ent.y >= maxBottom };
      }

      if (dyStep >= 0) {
        // Falling or walking along decks / shafts / catwalks
        ent.y = candY;
        // 1. Check Deck 1 (460) and Deck 2 (940) slabs + safety grates across shafts
        const overShaft = STATION_LADDERS.find((l) => Math.abs(ent.x - l.x) < 46);
        const canFallDownShaft = Boolean(overShaft && dropThroughCatwalks);

        if (!canFallDownShaft && prevY <= DECK1_FLOOR + 14 && ent.y >= DECK1_FLOOR && ent.y < DECK1_FLOOR + 52) {
          ent.y = DECK1_FLOOR;
          ent.vy = 0;
          hitFloor = true;
        } else if (
          (!canFallDownShaft || (overShaft?.airlockGated && !airlockOpen)) &&
          prevY <= DECK2_FLOOR + 14 &&
          ent.y >= DECK2_FLOOR &&
          ent.y < DECK2_FLOOR + 52
        ) {
          ent.y = DECK2_FLOOR;
          ent.vy = 0;
          hitFloor = true;
        } else if (ent.y >= DECK3_FLOOR) {
          ent.y = DECK3_FLOOR;
          ent.vy = 0;
          hitFloor = true;
        }

        // 2. Check One-Way Catwalks unless dropping through
        if (!hitFloor && !dropThroughCatwalks) {
          for (const cw of STATION_CATWALKS) {
            if (ent.x >= cw.x - 10 && ent.x <= cw.x + cw.w + 10) {
              if (prevY <= cw.y + 12 && ent.y >= cw.y) {
                ent.y = cw.y;
                ent.vy = 0;
                hitFloor = true;
                break;
              }
            }
          }
        }
      } else {
        // Jumping upward: check ceiling / deck bottom slab collisions (unless inside shaft!)
        if (!collidesStationWall(ent.x, candY, halfW, st, false)) {
          ent.y = candY;
        } else {
          ent.vy = 0;
        }
      }

      return { blockedX, hitFloor };
    };

    const stepPhysics = (dt: number) => {
      const st = stateRef.current;
      if (
        !st ||
        st.phase !== 'PLAYING' ||
        portraitBlockedRef.current ||
        togglesOpenRef.current ||
        mobileMenuOpenRef.current
      )
        return;
      const now = performance.now();
      if (now < st.hitStopUntil) return;
      const p = st.player;
      const groundedAtStepStart = p.grounded;
      const preLandVy = p.vy;
      const keys = keysRef.current;
      const movementTuning = getTwoDConfig(st.mode).movement;
      const characterSpeedMult = getCharacterStatMultipliers(activeCharacterIdRef.current).speedMult;
      const motionProf = getCharacterMotionProfile(activeCharacterIdRef.current);

      const slowFactor = now < st.slowMoUntil ? 0.38 : 1;

      st.elapsed += dt;
      st.timeLeft = Math.max(0, st.timeLeft - dt);
      if (st.timeLeft <= 0) {
        finishMatch(false);
        return;
      }

      if (st.comboTimer > 0) {
        st.comboTimer -= dt;
        if (st.comboTimer <= 0) st.combo = 0;
      }
      st.shake = Math.max(0, st.shake - dt * 32);

      p.stamina = Math.min(100, p.stamina + dt * 26);
      p.hitCooldown = Math.max(0, p.hitCooldown - dt);
      p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      p.flashTimer = Math.max(0, p.flashTimer - dt);
      p.dashTimer = Math.max(0, p.dashTimer - dt);
      p.dashCooldown = Math.max(0, p.dashCooldown - dt);
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
      p.landingTimer = Math.max(0, (p.landingTimer ?? 0) - dt);
      p.skidTimer = Math.max(0, (p.skidTimer ?? 0) - dt);

      // Spring-damp squash & stretch back to (1, 1)
      let sqX = p.squashX ?? 1;
      let sqY = p.squashY ?? 1;
      let sqVX = p.squashVelX ?? 0;
      let sqVY = p.squashVelY ?? 0;
      const sqStiff = GAME_FEEL.characterMotion.squashSpringStiffness;
      const sqDamp = Math.exp(-GAME_FEEL.characterMotion.squashSpringDamping * dt);
      sqVX = (sqVX + (1 - sqX) * sqStiff * dt) * sqDamp;
      sqVY = (sqVY + (1 - sqY) * sqStiff * dt) * sqDamp;
      sqX = Math.max(0.72, Math.min(1.32, sqX + sqVX * dt));
      sqY = Math.max(0.7, Math.min(1.32, sqY + sqVY * dt));
      p.squashX = sqX;
      p.squashY = sqY;
      p.squashVelX = sqVX;
      p.squashVelY = sqVY;

      const autoAssistReady =
        autoFireRef.current &&
        (st.mode !== 'stickman_brawl' ||
          st.escapeClues.some((c) => !c.collected && Math.hypot(c.x - p.x, c.y - (p.y - 34)) < 85) ||
          st.enemies.some((e) => now >= (e.stunnedUntil || 0) && Math.hypot(e.x - p.x, e.y - p.y) < 125));
      if (holdActionsRef.current.jab || autoAssistReady) {
        triggerAction('jab');
      }

      for (const fl of st.ambientFlakes) {
        fl.y += fl.spd * dt;
        fl.x -= 22 * dt;
        if (fl.y > CANVAS_H) fl.y = -10;
        if (fl.x < -10) fl.x = CANVAS_W + 10;
      }

      st.runnerHeavyCd = Math.max(0, st.runnerHeavyCd - dt);

      // === MODE 1: KILLER BEAN-STYLE SIDE-SCROLLING LEVEL RAID ('stickman_wrestling') ===
      if (st.mode === 'stickman_wrestling') {
        const moveLeft = Boolean(keys['a'] || keys['arrowleft']);
        const moveRight = Boolean(keys['d'] || keys['arrowright']);
        const sliding = Boolean(keys['s'] || keys['arrowdown']);
        const moveDir = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);

        if (sliding && p.grounded) {
          p.dropThroughUntil = now + 180;
        }

        const playerSlowed = now < (p.slowUntil || 0);
        const maxSpeed = 375 * characterSpeedMult * (now < p.rageUntil ? 1.2 : 1) * (playerSlowed ? 0.56 : 1);
        if (p.dashTimer > 0) {
          p.vx *= Math.pow(0.24, dt);
          p.pose = 'slide';
          if (Math.random() < 0.7) spawnParticles(p.x, p.y - 36, '#38bdf8', 1, 60);
        } else {
          if (p.actionTimer > 0) p.actionTimer = Math.max(0, p.actionTimer - dt);
          const targetVx = moveDir * maxSpeed * (p.actionTimer > 0 ? 0.8 : 1);
          const isReversing =
            p.grounded &&
            moveDir !== 0 &&
            Math.sign(moveDir) !== Math.sign(p.vx) &&
            Math.abs(p.vx) > maxSpeed * GAME_FEEL.characterMotion.skidMinSpeedRatio;
          if (isReversing) {
            p.skidTimer = 0.14;
            if (Math.random() < 0.55) spawnParticles(p.x - Math.sign(p.vx) * 10, p.y - 2, '#cbd5e1', 1, 65);
          }
          const rate = p.grounded
            ? moveDir !== 0
              ? movementTuning.acceleration * motionProf.accelMult * (isReversing ? 1.25 : 1)
              : movementTuning.friction * motionProf.decelMult
            : (moveDir !== 0 ? movementTuning.acceleration : movementTuning.friction * 0.5) * motionProf.airControlMult;
          p.vx += (targetVx - p.vx) * Math.min(1, dt * rate);
          if (moveDir !== 0) p.facing = moveDir > 0 ? 1 : -1;
          if (p.actionTimer <= 0) {
            if (sliding && p.grounded) p.pose = 'slide';
            else if (!p.grounded) {
              p.pose = Math.abs(p.vy) < GAME_FEEL.characterMotion.apexVyThreshold ? 'apex' : p.vy < 0 ? 'jump' : 'fall';
            } else if ((p.landingTimer ?? 0) > 0.08 && (p.landImpactStrength ?? 0) > 0.45) p.pose = 'land';
            else if ((p.skidTimer ?? 0) > 0) p.pose = 'skid';
            else if (Math.abs(p.vx) > 45) p.pose = 'run';
            else p.pose = 'idle';
          }
        }

        if (sliding && !p.grounded) p.vy += 880 * dt;
        p.vy += 1560 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        const wasGrounded = p.grounded;
        p.grounded = false;
        if (p.vy >= 0 && now > p.dropThroughUntil) {
          for (const pl of st.raidPlatforms) {
            if (p.x >= pl.x && p.x <= pl.x + pl.w && p.y >= pl.y && p.y - p.vy * dt <= pl.y + 22) {
              p.y = pl.y;
              p.vy = 0;
              p.grounded = true;
              p.jumpsLeft = 2;
              p.coyoteTimer = movementTuning.coyoteSeconds;
            }
          }
        }
        if (p.y >= RAID_FLOOR) {
          p.y = RAID_FLOOR;
          p.vy = 0;
          p.grounded = true;
          p.jumpsLeft = 2;
          p.coyoteTimer = movementTuning.coyoteSeconds;
        }
        if (wasGrounded && !p.grounded && p.vy >= 0) p.coyoteTimer = movementTuning.coyoteSeconds;
        const checkpointProgress = p.x / Math.max(1, st.levelEndX);
        const nextRaidCheckpoint = BEAN_RAID_2D_CONFIG.checkpointProgress[st.checkpointProgress];
        if (p.grounded && nextRaidCheckpoint !== undefined && checkpointProgress >= nextRaidCheckpoint) {
          st.checkpoint = { x: p.x, y: p.y, runnerScroll: st.runnerScroll };
          st.checkpointRespawnAvailable = true;
          st.checkpointProgress += 1;
          showBanner('CHECKPOINT SAVED', 'One rescue available from here.', '#34d399', 1200);
        }

        // Dynamic Syndicate Aerial Obstacle Drops ahead of player
        st.airdropCooldown -= dt;
        if (st.airdropCooldown <= 0 && p.x < st.levelEndX - 320 && st.raidObstacles.length < 22) {
          st.airdropCooldown = Math.max(2.1, 3.8 - st.waveOrBout * 0.4);
          const dropX = Math.max(140, Math.min(st.levelEndX - 180, p.x + p.facing * (120 + Math.random() * 150)));
          const isMine = Math.random() < 0.48;
          st.raidObstacles.push({
            id: `air_${Math.random().toString(36).slice(2, 8)}`,
            x: dropX,
            y: -40,
            targetY: RAID_FLOOR,
            vy: 60,
            w: isMine ? 34 : 52,
            h: isMine ? 22 : 48,
            kind: isMine ? 'cryo_mine' : 'airdrop_crate',
            hp: isMine ? 18 : 48,
            maxHp: isMine ? 18 : 48,
            falling: true,
          });
        }

        // Step & Collide Raid Obstacles (Laser Barriers, Airdrop Crates, Cryo Mines)
        for (let oi = st.raidObstacles.length - 1; oi >= 0; oi--) {
          const obs = st.raidObstacles[oi];
          obs.hitCooldown = Math.max(0, (obs.hitCooldown || 0) - dt);
          if (obs.hp <= 0) {
            st.cratesSmashed += 1;
            st.score += 55;
            spawnParticles(obs.x, obs.y - obs.h * 0.5, obs.kind === 'laser_barrier' ? '#fb7185' : '#fbbf24', 14, 210);
            spawnDropBurst(obs.x, obs.y, 1, Math.random() < 0.25);
            st.raidObstacles.splice(oi, 1);
            continue;
          }

          if (obs.falling) {
            obs.vy += 1080 * dt;
            obs.y += obs.vy * dt;
            if (
              Math.abs(p.x - obs.x) < obs.w * 0.5 + 16 &&
              p.y > obs.y - obs.h &&
              p.y - 72 < obs.y
            ) {
              handlePlayerDamage(18, (p.x >= obs.x ? 1 : -1) * 240);
              if (now >= p.shieldUntil) {
                p.slowUntil = now + 1300;
                showBanner('AIR-DROP IMPACT! SLOWED', undefined, '#fb923c', 850);
              }
            }
            if (obs.y >= obs.targetY) {
              obs.y = obs.targetY;
              obs.vy = 0;
              obs.falling = false;
              st.shake = Math.max(st.shake, 5);
              spawnParticles(obs.x, obs.y - 8, '#fbbf24', 8, 160);
            }
          }

          if (obs.kind === 'laser_barrier') {
            if (
              Math.abs(p.x - obs.x) < obs.w * 0.5 + 15 &&
              p.y > obs.y - obs.h + 6 &&
              p.y - 72 < obs.y &&
              p.dashTimer <= 0 &&
              (obs.hitCooldown || 0) <= 0
            ) {
              obs.hitCooldown = 0.75;
              handlePlayerDamage(14, (p.x >= obs.x ? 1 : -1) * 260);
              if (now >= p.shieldUntil) {
                p.slowUntil = now + 900;
                showBanner('LASER SHOCK! SHOOT OR KICK (K)', undefined, '#fb7185', 850);
              }
            }
          } else if (obs.kind === 'airdrop_crate' && !obs.falling) {
            const halfW = obs.w * 0.5 + 16;
            const topY = obs.y - obs.h;
            if (Math.abs(p.x - obs.x) < halfW) {
              if (p.vy >= 0 && p.y >= topY && p.y - p.vy * dt <= topY + 24) {
                p.y = topY;
                p.vy = 0;
                p.grounded = true;
                p.jumpsLeft = 2;
                p.coyoteTimer = movementTuning.coyoteSeconds;
              } else if (p.y > topY + 10 && p.y - 68 < obs.y) {
                p.x = p.x < obs.x ? obs.x - halfW : obs.x + halfW;
                p.vx = 0;
              }
            }
          } else if (obs.kind === 'cryo_mine' && !obs.falling) {
            if (Math.abs(p.x - obs.x) < obs.w * 0.5 + 16 && Math.abs(p.y - obs.y) < 34) {
              handlePlayerDamage(16, (p.x >= obs.x ? 1 : -1) * 280);
              if (now >= p.shieldUntil) {
                p.vy = -340;
                p.grounded = false;
                p.slowUntil = now + 1800;
                showBanner('CRYO MINE DETONATED! SLOWED', undefined, '#38bdf8', 950);
              }
              spawnParticles(obs.x, obs.y - 12, '#38bdf8', 18, 250);
              soundEngine.playSlam();
              st.raidObstacles.splice(oi, 1);
            }
          }
        }

        if (p.grounded && p.jumpBufferTimer > 0) {
          p.jumpBufferTimer = 0;
          p.vy = -645;
          p.grounded = false;
          p.jumpsLeft = 1;
          soundEngine.playDash();
        }

        p.x = Math.max(45, Math.min(st.levelEndX + 40, p.x));
        const deadZone = GAME_FEEL.characterMotion.cameraDeadZone2D;
        const anchorX = p.camAnchorX ?? p.x;
        if (Math.abs(p.x - anchorX) > deadZone) {
          p.camAnchorX = p.x - Math.sign(p.x - anchorX) * deadZone;
        } else {
          p.camAnchorX = anchorX;
        }
        const desiredLead =
          Math.abs(p.vx) > 30
            ? Math.sign(p.vx) * Math.min(GAME_FEEL.characterMotion.cameraLookAhead2D, Math.abs(p.vx) * 0.24)
            : p.facing * GAME_FEEL.characterMotion.cameraLookAhead2D * 0.35;
        p.camLeadX = (p.camLeadX ?? 0) + (desiredLead - (p.camLeadX ?? 0)) * Math.min(1, dt * GAME_FEEL.characterMotion.cameraLookAheadRate);
        const targetCamX = Math.max(
          0,
          Math.min(st.levelEndX - CANVAS_W + 170, p.camAnchorX + p.camLeadX - 360)
        );
        st.cameraX += (targetCamX - st.cameraX) * Math.min(1, dt * 8.5);

        // Close-range Spin Kick Hitbox (K) — hits enemies, obstacles, and explosive barrels!
        if (p.pose === 'heavy' && !p.hasHitCurrentSwing && p.actionTimer < p.actionDuration * 0.78) {
          let landed = false;
          for (const e of st.enemies) {
            if (e.hp <= 0) continue;
            if (Math.abs(e.x - p.x) <= 105 && Math.abs(e.y - p.y) < 88) {
              const dmg = e.isBoss && e.bossState === 'guard' ? 18 : 34;
              damageEnemy(e, dmg, (e.x >= p.x ? 1 : -1) * 340, -240);
              landed = true;
            }
          }
          for (const obs of st.raidObstacles) {
            if (Math.abs(obs.x - p.x) <= 105 && Math.abs(obs.y - p.y) < 92) {
              obs.hp -= 40;
              landed = true;
            }
          }
          for (let bi = st.raidBarrels.length - 1; bi >= 0; bi--) {
            const br = st.raidBarrels[bi];
            if (Math.abs(br.x - p.x) <= 105 && Math.abs(br.y - p.y) < 88) {
              br.hp -= 45;
              landed = true;
              if (br.hp <= 0) {
                st.raidBarrels.splice(bi, 1);
                st.cratesSmashed += 1;
                st.score += 90;
                st.shake = 14;
                soundEngine.playSlam();
                spawnParticles(br.x, br.y - 24, '#fb923c', 22, 320);
                spawnDropBurst(br.x, br.y, 2, true);
                if (Math.hypot(p.x - br.x, p.y - br.y) < 110 && p.dashTimer <= 0) {
                  handlePlayerDamage(12, (p.x >= br.x ? 1 : -1) * 260);
                }
                for (const e of st.enemies) {
                  if (Math.hypot(e.x - br.x, e.y - br.y) < 190) {
                    damageEnemy(e, 75, (e.x >= br.x ? 1 : -1) * 320, -240);
                  }
                }
              }
            }
          }
          if (landed) {
            p.hasHitCurrentSwing = true;
            soundEngine.playPunch(true);
          }
        }

        // Enemy Syndicate AI & Tough Multi-Phase Gate Boss (archetypes, state machine, telegraphs, separation, cap)
        const eDt = dt * slowFactor;
        const raidAiStart = performance.now();
        const raidLvlOrder = activeLevelRef.current?.order ?? st.waveOrBout;
        const raidBucket = Math.floor(st.elapsed * 60);
        let activeRaidAi = 0;
        for (let i = st.enemies.length - 1; i >= 0; i--) {
          const e = st.enemies[i];
          e.flashTimer = Math.max(0, e.flashTimer - dt);
          if (e.actionTimer > 0) e.actionTimer = Math.max(0, e.actionTimer - eDt);
          e.aiCooldown = Math.max(0, (e.aiCooldown || 0) - eDt);
          e.bossPhaseCd = Math.max(0, (e.bossPhaseCd ?? 2.4) - eDt);

          if (!e.archetype) {
            const assigned = pickArchetypeForLevel(i, raidLvlOrder, Boolean(e.isBoss));
            e.archetype = assigned;
            const ap = ARCHETYPE_PROFILES[assigned];
            e.knockResist = ap.knockbackResist;
            e.noticeTimer = ap.reactionDelaySec;
            e.supportCd = 3.6;
            if (!e.isBoss && e.speed) e.speed = Math.round(e.speed * ap.speedMult);
          }
          const arch = e.archetype;
          const prof = ARCHETYPE_PROFILES[arch];

          if (e.hp <= 0) {
            e.aiState = 'dead';
            st.knockouts += 1;
            st.drops += e.isBoss ? 8 : 2;
            st.gems += e.isBoss ? 4 : 1;
            st.score += e.isBoss ? 420 : 110;
            spawnDropBurst(e.x, e.y, e.isBoss ? 4 : 2, e.isBoss || Math.random() < 0.35);
            spawnParticles(e.x, e.y - 40, e.stroke || '#fb7185', 18, 250);
            if (e.isBoss) {
              if (activeLevelRef.current?.kind === 'boss') {
                st.pickups.push({
                  id: `boss_slowshot_${activeLevelRef.current.id}`,
                  x: e.x,
                  y: e.y - 74,
                  vy: -120,
                  kind: 'mega_shot',
                  strategic: true,
                });
              }
              showBanner('GATE BOSS DEFEATED!', 'EXTRACTION EXIT UNLOCKED!', '#34d399', 2000);
            }
            st.enemies.splice(i, 1);
            continue;
          }

          const dx = p.x - e.x;
          const dist = Math.abs(dx);
          const isFar = dist > NPC_CONFIG.lodFarDist2d;
          const underCap = activeRaidAi < NPC_CONFIG.maxActiveAi2d || Boolean(e.isBoss);
          const runFullTick =
            underCap && (!isFar || (i + raidBucket) % NPC_CONFIG.staggerBuckets === 0);
          if (runFullTick) activeRaidAi += 1;

          const bossPhase = e.isBoss ? computeBossPhase(e.hp, e.maxHp) : 1;
          e.bossPhase = bossPhase;

          if (e.isBoss && bossPhase >= 2 && !e.summonedHalf) {
            e.summonedHalf = true;
            showBanner('BOSS PHASE 2!', 'Reinforcements & Cryo Mines Deployed!', '#f43f5e', 1700);
            for (let si = 0; si < 2; si++) {
              const sx = Math.max(st.levelEndX - 650, Math.min(st.levelEndX - 130, e.x + (si === 0 ? -150 : 120)));
              const addArch: EnemyArchetype = si === 0 ? 'flanker' : 'support';
              st.enemies.push({
                x: sx,
                y: RAID_FLOOR,
                vx: 0,
                vy: 0,
                facing: -1,
                hp: 65 + st.waveOrBout * 15,
                maxHp: 65 + st.waveOrBout * 15,
                pose: 'idle',
                actionTimer: 0,
                actionDuration: 0.25,
                dashTimer: 0,
                dashCooldown: 0,
                coyoteTimer: 0,
                jumpBufferTimer: 0,
                hitCooldown: 0,
                invulnTimer: 0,
                flashTimer: 0,
                grounded: true,
                jumpsLeft: 1,
                stamina: 100,
                finisher: 0,
                shieldUntil: 0,
                rageUntil: 0,
                magnetUntil: 0,
                dropThroughUntil: 0,
                stunnedUntil: 0,
                ropeBoostUntil: 0,
                hasHitCurrentSwing: false,
                id: `boss_add_${Math.random().toString(36).slice(2, 7)}`,
                name: addArch === 'support' ? 'Syndicate Medic' : 'Syndicate Flanker',
                stroke: ARCHETYPE_PROFILES[addArch].accentHex,
                accent: '#fde047',
                speed: addArch === 'flanker' ? 235 : 185,
                aggro: 1,
                aiCooldown: 0.9,
                archetype: addArch,
                aiState: 'chase',
                alerted: true,
                knockResist: ARCHETYPE_PROFILES[addArch].knockbackResist,
                supportCd: 3.0,
              });
              st.raidObstacles.push({
                id: `bm_${Math.random().toString(36).slice(2, 7)}`,
                x: sx,
                y: -30,
                targetY: RAID_FLOOR,
                vy: 80,
                w: 34,
                h: 22,
                kind: 'cryo_mine',
                hp: 18,
                maxHp: 18,
                falling: true,
              });
            }
          }

          if (e.pose === 'hurt' && e.actionTimer > 0) {
            e.aiState = 'stunned';
          } else if (dist < 780) {
            if (!e.alerted) {
              const sees = dist <= prof.sightRange * 1.45 || dist <= prof.hearingRange * 1.15;
              if (sees) {
                e.aiState = 'notice';
                e.noticeTimer = (e.noticeTimer ?? prof.reactionDelaySec) - eDt;
                if (e.noticeTimer <= 0) {
                  e.alerted = true;
                  e.aiState = 'chase';
                }
              } else {
                e.aiState = 'idle';
              }
            }
            e.facing = dx >= 0 ? 1 : -1;

            // Resolve pending attack wind-up telegraph
            if ((e.windupTimer ?? 0) > 0) {
              e.aiState = 'attack';
              e.vx *= Math.pow(0.08, eDt);
              e.windupTimer = (e.windupTimer ?? 0) - eDt;
              if (e.windupTimer <= 0) {
                if (e.windupKind === 'leap') {
                  e.bossState = 'leap';
                  e.vy = -560;
                  e.vx = e.facing * (bossPhase === 3 ? 410 : 350);
                  e.grounded = false;
                  e.pose = 'jump';
                  e.actionTimer = 0.55;
                  e.actionDuration = 0.55;
                  st.raidObstacles.push({
                    id: `bm_${Math.random().toString(36).slice(2, 7)}`,
                    x: Math.max(200, Math.min(st.levelEndX - 110, p.x + e.facing * 45)),
                    y: -35,
                    targetY: RAID_FLOOR,
                    vy: 90,
                    w: 34,
                    h: 22,
                    kind: 'cryo_mine',
                    hp: 18,
                    maxHp: 18,
                    falling: true,
                  });
                } else if (e.windupKind === 'volley') {
                  e.bossState = 'idle';
                  e.pose = 'jab';
                  e.actionTimer = 0.32;
                  e.actionDuration = 0.32;
                  const spreads = bossPhase === 3 ? [-185, -90, 0, 90, 185] : [-135, 0, 135];
                  for (const vySpread of spreads) {
                    st.projectiles.push({
                      x: e.x + e.facing * 26,
                      y: e.y - 56,
                      vx: e.facing * (bossPhase === 3 ? 650 : 590),
                      vy: vySpread,
                      owner: 'enemy',
                      color: '#f43f5e',
                      radius: 8,
                      damage: 14,
                    });
                  }
                  soundEngine.playThrow();
                } else if (e.windupKind === 'shot') {
                  e.pose = 'jab';
                  e.actionTimer = 0.24;
                  e.actionDuration = 0.24;
                  e.aiCooldown = e.isBoss ? (bossPhase === 3 ? 0.62 : 0.78) : 1.35;
                  st.projectiles.push({
                    x: e.x + e.facing * 24,
                    y: e.y - 54,
                    vx: e.facing * (e.isBoss ? 580 : 475),
                    vy: 0,
                    owner: 'enemy',
                    color: prof.accentHex,
                    radius: 7,
                    damage: e.isBoss ? 15 : 10,
                  });
                  soundEngine.playThrow();
                }
              }
            } else if (e.isBoss && e.alerted && (e.bossPhaseCd || 0) <= 0 && e.actionTimer <= 0) {
              e.bossPhaseCd = Math.max(1.5, 3.0 - bossPhase * 0.35 - st.waveOrBout * 0.2);
              const roll = Math.random();
              if (roll < 0.4) {
                e.windupTimer = 0.48;
                e.windupKind = 'leap';
                e.aiState = 'attack';
              } else if (roll < 0.78) {
                e.windupTimer = 0.44;
                e.windupKind = 'volley';
                e.aiState = 'attack';
              } else {
                e.bossState = 'guard';
                e.pose = 'slide';
                e.actionTimer = 1.2;
                e.actionDuration = 1.2;
                e.vx = 0;
              }
            } else if (e.alerted && e.actionTimer <= 0) {
              if (e.bossState === 'guard') e.bossState = 'idle';
              const hpRatio = e.maxHp > 0 ? e.hp / e.maxHp : 1;
              const wantsRetreat = prof.retreatHpRatio > 0 && hpRatio <= prof.retreatHpRatio && dist < 320;
              const desiredMin = arch === 'rusher' ? 68 : arch === 'flanker' ? 110 : arch === 'support' ? 270 : 155;
              const desiredMax = arch === 'rusher' ? 120 : arch === 'flanker' ? 210 : arch === 'support' ? 420 : 320;

              let desiredVx = 0;
              if (wantsRetreat) {
                e.aiState = 'retreat';
                desiredVx = -e.facing * (e.speed || 170) * 0.92;
                e.pose = 'run';
              } else if (dist > desiredMax) {
                e.aiState = 'chase';
                desiredVx = e.facing * (e.speed || 185);
                e.pose = 'run';
              } else if (dist < desiredMin) {
                e.aiState = 'chase';
                desiredVx = -e.facing * (e.speed || 165) * 0.72;
                e.pose = 'run';
              } else {
                e.aiState = 'chase';
                desiredVx = 0;
                e.pose = 'idle';
              }

              // Horizontal group spacing so enemies spread out instead of stacking
              if (runFullTick) {
                let sepX = 0;
                for (let j = 0; j < st.enemies.length; j++) {
                  if (j === i) continue;
                  const o = st.enemies[j];
                  const dOx = e.x - o.x;
                  if (Math.abs(dOx) < 58 && Math.abs(e.y - o.y) < 40) {
                    sepX += (dOx >= 0 ? 1 : -1) * (58 - Math.abs(dOx)) * 2.1;
                  }
                }
                desiredVx += sepX;
              }
              e.vx = e.vx * 0.72 + desiredVx * 0.28;

              // Support medic heals nearby wounded allies
              if (arch === 'support') {
                e.supportCd = (e.supportCd ?? 3.6) - eDt;
                if (e.supportCd <= 0) {
                  const wounded = st.enemies.find(
                    (other) => other !== e && other.hp > 0 && other.hp < other.maxHp && Math.abs(other.x - e.x) < 320
                  );
                  if (wounded) {
                    e.supportCd = 4.5;
                    wounded.hp = Math.min(wounded.maxHp, wounded.hp + Math.round(wounded.maxHp * 0.2));
                    spawnParticles(wounded.x, wounded.y - 44, '#34d399', 8, 130);
                  } else {
                    e.supportCd = 0.8;
                  }
                }
              }

              if ((e.aiCooldown || 0) <= 0 && dist < 660 && Math.abs(p.y - e.y) < 170) {
                e.windupTimer = e.isBoss ? 0.34 : Math.min(0.4, prof.windupSec * 0.72);
                e.windupKind = 'shot';
                e.aiState = 'attack';
                e.aiCooldown = e.isBoss ? 1.15 : 1.75;
              }
            }
          } else {
            e.aiState = 'idle';
            e.vx *= Math.pow(0.1, eDt);
            e.pose = 'idle';
          }

          const wasEnemyAirborne = !e.grounded;
          e.vy += 1560 * eDt;
          e.x += e.vx * eDt;
          e.y += e.vy * eDt;
          if (e.y >= RAID_FLOOR) {
            e.y = RAID_FLOOR;
            e.vy = 0;
            e.grounded = true;
            if (e.isBoss && e.bossState === 'leap' && wasEnemyAirborne) {
              e.bossState = 'idle';
              st.shake = Math.max(st.shake, 11);
              spawnParticles(e.x, e.y - 8, '#f43f5e', 18, 260);
              soundEngine.playSlam();
              if (Math.abs(p.x - e.x) < 145 && Math.abs(p.y - e.y) < 85) {
                handlePlayerDamage(20, (p.x >= e.x ? 1 : -1) * 310);
                if (now >= p.shieldUntil) p.slowUntil = now + 1100;
              }
            }
          }
          if (raidBucket % 10 === 0 && i === 0) {
            const states: Record<string, number> = {};
            let near = 0;
            let far = 0;
            for (const en of st.enemies) {
              const sKey = en.aiState ?? 'idle';
              states[sKey] = (states[sKey] ?? 0) + 1;
              if (Math.abs(p.x - en.x) < 420) near += 1;
              else far += 1;
            }
            npcDebugStore.publish({
              scene: 'Bean Raid 2D',
              total: st.enemies.length,
              active: activeRaidAi,
              pooled: 0,
              crowdCount: 0,
              ambientCount: 0,
              nearCount: near,
              midCount: 0,
              farCount: far,
              updateMs: performance.now() - raidAiStart,
              states,
            });
          }
          for (const pl of st.raidPlatforms) {
            if (e.vy >= 0 && e.x >= pl.x && e.x <= pl.x + pl.w && e.y >= pl.y && e.y - e.vy * eDt <= pl.y + 18) {
              e.y = pl.y;
              e.vy = 0;
              e.grounded = true;
            }
          }
          if (e.patrolMinX !== undefined && e.patrolMaxX !== undefined) {
            e.x = Math.max(e.patrolMinX, Math.min(e.patrolMaxX, e.x));
          }

          // Enemy Contact Check (Frost Shield deflects contact for 10s)
          if (Math.abs(p.x - e.x) < (e.isBoss ? 40 : 30) && Math.abs(p.y - e.y) < 62) {
            const pushDir = p.x >= e.x ? 1 : -1;
            if (now < p.shieldUntil) {
              e.vx = -pushDir * 260;
              e.x += -pushDir * 14;
              spawnParticles(p.x, p.y - 42, '#38bdf8', 10, 180);
              soundEngine.playDash();
            } else if (p.dashTimer <= 0) {
              handlePlayerDamage(e.isBoss ? 16 : 12, pushDir * 230);
            }
          }
        }

        // Check Reaching Extraction Exit Gate at End of Level -> AUTOMATIC FULL HP REFILL!
        const gateBossAlive = st.enemies.some((e) => e.isBoss);
        if (p.x >= st.levelEndX - 58) {
          if (gateBossAlive) {
            if (!st.banner || now >= st.banner.until) {
              showBanner('DEFEAT THE GATE BOSS TO EXIT!', undefined, '#f43f5e', 1100);
            }
          } else {
            st.score += 350;
            st.drops += 5;
            soundEngine.playBell(2);
            if (activeLevelRef.current?.kind === 'endless') {
              st.waveOrBout += 1;
              const nextStage = buildRaidStage(
                Math.min(3, st.waveOrBout),
                st.waveOrBout % 2 === 0 ? 'aurora_violet' : 'golden_frost',
                Math.min(24, activeLevelRef.current.enemyCount + st.waveOrBout)
              );
              st.levelEndX = nextStage.levelEndX;
              st.raidPlatforms = nextStage.platforms;
              st.raidBarrels = nextStage.barrels;
              st.raidObstacles = nextStage.obstacles;
              st.airdropCooldown = 2.6;
              st.enemies = nextStage.enemies;
              st.pickups = nextStage.pickups;
              st.projectiles = [];
              p.x = 160;
              p.y = RAID_FLOOR;
              p.vx = 0;
              p.vy = 0;
              p.slowUntil = 0;
              st.cameraX = 0;
              refillPlayerFullLife(`ENDLESS WAVE ${st.waveOrBout}`, 'Extraction cleared · next wave incoming.');
            } else if (activeLevelRef.current || st.waveOrBout >= 3) {
              finishMatch(true);
              return;
            } else {
              st.waveOrBout += 1;
              const nextStage = buildRaidStage(
                st.waveOrBout,
                st.waveOrBout === 2 ? 'aurora_violet' : 'golden_frost'
              );
              st.levelEndX = nextStage.levelEndX;
              st.raidPlatforms = nextStage.platforms;
              st.raidBarrels = nextStage.barrels;
              st.raidObstacles = nextStage.obstacles;
              st.airdropCooldown = 2.6;
              st.enemies = nextStage.enemies;
              st.pickups = nextStage.pickups;
              st.projectiles = [];
              p.x = 160;
              p.y = RAID_FLOOR;
              p.vx = 0;
              p.vy = 0;
              p.slowUntil = 0;
              st.cameraX = 0;
              refillPlayerFullLife(
                `STAGE ${st.waveOrBout}: ${st.waveOrBout === 3 ? 'FINAL HQ RAID' : 'SKYBRIDGE ASSAULT'}!`,
                'EXIT CLEARED · FULL HP RESTORED!'
              );
            }
          }
        }
      } else if (st.mode === 'stickman_brawl') {
        // === MODE 2: SIDE-VIEW 3-DECK STATION ESCAPE (GRAVITY + LADDERS + CATWALKS) ===
        const moveLeft = Boolean(keys['a'] || keys['arrowleft']);
        const moveRight = Boolean(keys['d'] || keys['arrowright']);
        const moveUp = Boolean(keys['w'] || keys['arrowup']);
        const moveDown = Boolean(keys['s'] || keys['arrowdown']);
        const dx = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);

        const activeLadder = isOverLadderShaft(p.x, p.y, st);
        const climbing = Boolean(activeLadder && (moveUp || (moveDown && p.y < DECK3_FLOOR - 4)));

        const playerSlowed = now < (p.slowUntil || 0);
        const maxSpeed = 315 * characterSpeedMult * (now < p.rageUntil ? 1.24 : 1) * (playerSlowed ? 0.54 : 1);

        if (moveDown && p.grounded && !activeLadder) {
          p.dropThroughUntil = now + 220;
        }

        if (p.dashTimer > 0) {
          p.vx *= Math.pow(0.2, dt);
          p.pose = 'slide';
          if (Math.random() < 0.65) spawnParticles(p.x, p.y - 34, '#2dd4bf', 1, 55);
        } else if (climbing) {
          if (p.actionTimer > 0) p.actionTimer = Math.max(0, p.actionTimer - dt);
          p.vx = dx * 110 * characterSpeedMult;
          p.vy = moveUp ? -285 * characterSpeedMult : moveDown ? 295 * characterSpeedMult : 0;
          if (dx !== 0) p.facing = dx > 0 ? 1 : -1;
          p.grounded = false;
          p.jumpsLeft = 1;
          if (p.actionTimer <= 0) p.pose = 'run';
        } else {
          if (p.actionTimer > 0) p.actionTimer = Math.max(0, p.actionTimer - dt);
          const isReversing =
            p.grounded &&
            dx !== 0 &&
            Math.sign(dx) !== Math.sign(p.vx) &&
            Math.abs(p.vx) > maxSpeed * GAME_FEEL.characterMotion.skidMinSpeedRatio;
          if (isReversing) {
            p.skidTimer = 0.14;
            if (Math.random() < 0.5) spawnParticles(p.x - Math.sign(p.vx) * 10, p.y - 2, '#94a3b8', 1, 55);
          }
          const rate = p.grounded
            ? dx !== 0
              ? movementTuning.acceleration * motionProf.accelMult * (isReversing ? 1.2 : 1)
              : movementTuning.friction * motionProf.decelMult
            : (dx !== 0 ? movementTuning.acceleration : movementTuning.friction * 0.45) * motionProf.airControlMult;
          p.vx += (dx * maxSpeed - p.vx) * Math.min(1, dt * rate);
          if (dx !== 0) p.facing = dx > 0 ? 1 : -1;
          p.vy += 1380 * dt;
          if (p.actionTimer <= 0) {
            if (!p.grounded) {
              p.pose = Math.abs(p.vy) < GAME_FEEL.characterMotion.apexVyThreshold ? 'apex' : p.vy < 0 ? 'jump' : 'fall';
            } else if ((p.landingTimer ?? 0) > 0.08 && (p.landImpactStrength ?? 0) > 0.45) p.pose = 'land';
            else if ((p.skidTimer ?? 0) > 0) p.pose = 'skid';
            else if (Math.abs(p.vx) > 35) p.pose = 'run';
            else p.pose = 'idle';
          }
        }

        const wasGrounded = p.grounded;
        const pStep = stepSideViewStationEntity(
          p,
          p.vx * dt,
          p.vy * dt,
          16,
          climbing,
          Boolean(moveDown || now < p.dropThroughUntil),
          st
        );
        p.grounded = pStep.hitFloor && !climbing;
        if (p.grounded) {
          p.jumpsLeft = 2;
          p.coyoteTimer = movementTuning.coyoteSeconds;
          if (p.jumpBufferTimer > 0) {
            p.jumpBufferTimer = 0;
            p.vy = -595;
            p.grounded = false;
            p.jumpsLeft = 1;
            soundEngine.playDash();
          }
        } else if (wasGrounded && p.vy >= 0) {
          p.coyoteTimer = movementTuning.coyoteSeconds;
        }

        // Step Grounded Station Floor Obstacles (Cryo Spills, Shock Wires, Cargo Blocks, Mines)
        for (let hi = st.stationHazards.length - 1; hi >= 0; hi--) {
          const hz = st.stationHazards[hi];
          if (hz.kind === 'cargo_block' && hz.hp <= 0) {
            spawnParticles(hz.x, hz.y - 22, '#fb923c', 14, 190);
            st.cratesSmashed += 1;
            st.score += 50;
            st.stationHazards.splice(hi, 1);
            continue;
          }
          const sameDeck = Math.abs(p.y - hz.y) < 32;
          const hDistX = Math.abs(p.x - hz.x);
          if (hz.kind === 'cryo_spill' && sameDeck && hDistX < hz.radius + 8) {
            if (now >= p.shieldUntil) {
              p.slowUntil = Math.max(p.slowUntil || 0, now + 1400);
            }
            if (Math.random() < 0.25) spawnParticles(p.x, p.y - 6, '#7dd3fc', 1, 55);
          } else if (hz.kind === 'shock_wire' && sameDeck && hDistX < hz.radius + 6) {
            if (p.dashTimer <= 0 && now >= (hz.cooldownUntil || 0)) {
              hz.cooldownUntil = now + 1150;
              handlePlayerDamage(12, (p.x >= hz.x ? 1 : -1) * 210, -240);
              showBanner('HIGH-VOLTAGE WIRE!', undefined, '#fde047', 850);
            }
          } else if (hz.kind === 'sabotage_mine' && sameDeck && hDistX < hz.radius + 14) {
            handlePlayerDamage(16, (p.x >= hz.x ? 1 : -1) * 250, -290);
            if (now >= p.shieldUntil) p.slowUntil = now + 1600;
            spawnParticles(hz.x, hz.y - 12, '#ef4444', 18, 220);
            soundEngine.playSlam();
            showBanner('SABOTAGE MINE DETONATED! SLOWED', undefined, '#fb7185', 950);
            st.stationHazards.splice(hi, 1);
          }
        }

        const deadZone = GAME_FEEL.characterMotion.cameraDeadZone2D;
        const anchorX = p.camAnchorX ?? p.x;
        if (Math.abs(p.x - anchorX) > deadZone) {
          p.camAnchorX = p.x - Math.sign(p.x - anchorX) * deadZone;
        } else {
          p.camAnchorX = anchorX;
        }
        const desiredLead =
          Math.abs(p.vx) > 25
            ? Math.sign(p.vx) * Math.min(GAME_FEEL.characterMotion.cameraLookAhead2D * 0.85, Math.abs(p.vx) * 0.22)
            : p.facing * GAME_FEEL.characterMotion.cameraLookAhead2D * 0.3;
        p.camLeadX = (p.camLeadX ?? 0) + (desiredLead - (p.camLeadX ?? 0)) * Math.min(1, dt * GAME_FEEL.characterMotion.cameraLookAheadRate);
        const targetCamX = Math.max(0, Math.min(STATION_W - CANVAS_W, p.camAnchorX + p.camLeadX - CANVAS_W * 0.45));
        const targetCamY = Math.max(0, Math.min(STATION_H - CANVAS_H, p.y - CANVAS_H * 0.65));
        st.cameraX += (targetCamX - st.cameraX) * Math.min(1, dt * 8);
        st.cameraY += (targetCamY - st.cameraY) * Math.min(1, dt * 7);

        const cluesFoundNow = st.escapeClues.filter((c) => c.collected).length;
        const wingBOpen = cluesFoundNow >= WING_B_CLUES_REQUIRED;
        const allCluesCollected = cluesFoundNow >= st.escapeClues.length;
        const playerRoom = getStationRoomAt(p.x, p.y);

        // Quick Proximity Scan on Clues (auto-scans within 58px OR instant on E/J)
        for (const clue of st.escapeClues) {
          if (clue.collected) continue;
          const dist = Math.hypot(clue.x - p.x, clue.y - (p.y - 34));
          if (dist < 58) {
            clue.scanProgress = Math.min(1, clue.scanProgress + dt * 1.65);
            if (clue.scanProgress >= 1) {
              collectEscapeClue(clue);
            }
          } else {
            clue.scanProgress = Math.max(0, clue.scanProgress - dt * 1.2);
          }
        }

        // Update Side-View Imposter & Airlock Warden Boss AI (Doorway + Ladder Shaft BFS!)
        for (let i = st.enemies.length - 1; i >= 0; i--) {
          const imp = st.enemies[i];
          imp.flashTimer = Math.max(0, imp.flashTimer - dt);
          if (imp.actionTimer > 0) imp.actionTimer = Math.max(0, imp.actionTimer - dt);
          imp.aiCooldown = Math.max(0, (imp.aiCooldown || 0) - dt);
          imp.hitCooldown = Math.max(0, (imp.hitCooldown || 0) - dt);
          imp.ventCooldown = Math.max(0, (imp.ventCooldown || 6) - dt);
          imp.bossPhaseCd = Math.max(0, (imp.bossPhaseCd ?? 2.8) - dt);
          imp.knockVx = (imp.knockVx || 0) * Math.pow(0.015, dt);
          if (Math.abs(imp.knockVx) < 4) imp.knockVx = 0;

          if (imp.hp <= 0) {
            st.knockouts += 1;
            st.drops += imp.isBoss ? 10 : 2;
            st.gems += imp.isBoss ? 5 : 1;
            st.score += imp.isBoss ? 480 : 150;
            spawnDropBurst(imp.x, imp.y, imp.isBoss ? 5 : 2, imp.isBoss || Math.random() < 0.45);
            spawnParticles(imp.x, imp.y - 36, '#ef4444', 18, 220);
            if (imp.isBoss) {
              if (activeLevelRef.current?.kind === 'boss') {
                st.pickups.push({
                  id: `airlock_boss_mega_${activeLevelRef.current.id}`,
                  x: imp.x,
                  y: imp.y - 74,
                  vy: -120,
                  kind: 'mega_shot',
                  strategic: true,
                });
              }
              showBanner('AIRLOCK WARDEN DEFEATED!', 'ESCAPE SHUTTLE READY!', '#34d399', 2200);
            } else if (st.stationHazards.length < 18 && Math.random() < 0.55) {
              const dropDeck = findNearestStationDeckFloor(imp.y);
              st.stationHazards.push({
                id: `sm_${Math.random().toString(36).slice(2, 7)}`,
                x: imp.x,
                y: dropDeck,
                radius: 18,
                kind: 'sabotage_mine',
                hp: 15,
                maxHp: 15,
              });
            }
            st.enemies.splice(i, 1);
            continue;
          }

          const stunned = now < imp.stunnedUntil;
          if (stunned) {
            imp.pose = 'hurt';
            imp.vx = 0;
            imp.vy += 1380 * dt;
            stepSideViewStationEntity(imp, (imp.knockVx || 0) * dt, imp.vy * dt, 16, false, false, st);
            continue;
          }

          const dist = Math.hypot(p.x - imp.x, (p.y - 34) - (imp.y - 34));
          const impRoom = getStationRoomAt(imp.x, imp.y);
          const sameDeck = Math.abs(p.y - imp.y) < 48;
          const hasLoS =
            dist < 540 && hasStationLineOfSight(imp.x, imp.y - 38, p.x, p.y - 38, st);

          let impClimbing = false;
          let impDropShaft = false;

          if (imp.isBoss) {
            const bossActive = allCluesCollected || playerRoom.id === 'airlock';
            if (imp.hp <= imp.maxHp * 0.5 && !imp.summonedHalf && bossActive) {
              imp.summonedHalf = true;
              showBanner('AIRLOCK BOSS ENRAGED!', 'Reinforcements & Sabotage Mines Deployed!', '#f43f5e', 1800);
              for (const mx of [1960, 2340]) {
                st.enemies.push({
                  x: mx,
                  y: DECK3_FLOOR,
                  vx: 0,
                  vy: 0,
                  knockVx: 0,
                  knockVy: 0,
                  facing: -1,
                  hp: 95 + st.waveOrBout * 18,
                  maxHp: 95 + st.waveOrBout * 18,
                  pose: 'idle',
                  actionTimer: 0,
                  actionDuration: 0.25,
                  dashTimer: 0,
                  dashCooldown: 0,
                  coyoteTimer: 0,
                  jumpBufferTimer: 0,
                  hitCooldown: 0,
                  invulnTimer: 0,
                  flashTimer: 0,
                  grounded: true,
                  jumpsLeft: 1,
                  stamina: 100,
                  finisher: 0,
                  shieldUntil: 0,
                  rageUntil: 0,
                  magnetUntil: 0,
                  dropThroughUntil: 0,
                  stunnedUntil: 0,
                  ropeBoostUntil: 0,
                  hasHitCurrentSwing: false,
                  id: `imp_add_${Math.random().toString(36).slice(2, 7)}`,
                  name: 'Airlock Guard',
                  stroke: '#ef4444',
                  accent: '#38bdf8',
                  speed: 195 + st.waveOrBout * 14,
                  aggro: 1,
                  aiCooldown: 1.0,
                  ventCooldown: 99,
                });
                st.stationHazards.push({
                  id: `bm_${Math.random().toString(36).slice(2, 7)}`,
                  x: mx,
                  y: DECK3_FLOOR,
                  radius: 18,
                  kind: 'sabotage_mine',
                  hp: 15,
                  maxHp: 15,
                });
              }
            }

            if (bossActive) {
              const dxP = p.x - imp.x;
              if (Math.abs(dxP) > 36) {
                imp.facing = dxP >= 0 ? 1 : -1;
                const surging = (imp.bossPhaseCd || 0) < 0.65;
                imp.vx = imp.facing * (imp.speed || 215) * (surging ? 1.45 : 1.0);
              } else {
                imp.vx = 0;
              }
              if ((imp.aiCooldown || 0) <= 0 && dist < 540 && hasLoS) {
                imp.aiCooldown = Math.max(1.05, 1.7 - st.waveOrBout * 0.18);
                imp.pose = 'jab';
                imp.actionTimer = 0.24;
                imp.actionDuration = 0.24;
                imp.facing = p.x >= imp.x ? 1 : -1;
                for (const vySpread of st.waveOrBout >= 2 ? [-135, -60, 0, 60, 135] : [-100, 0, 100]) {
                  st.projectiles.push({
                    x: imp.x + imp.facing * 24,
                    y: imp.y - 44,
                    vx: imp.facing * 480,
                    vy: vySpread,
                    owner: 'enemy',
                    color: '#f43f5e',
                    radius: 8,
                    damage: 14,
                    life: 1.35,
                  });
                }
                soundEngine.playThrow();
              }
              if ((imp.bossPhaseCd || 0) <= 0) {
                imp.bossPhaseCd = 3.4;
                if (imp.grounded && Math.random() < 0.45) {
                  imp.vy = -520;
                  imp.grounded = false;
                } else if (st.stationHazards.length < 20) {
                  st.stationHazards.push({
                    id: `bm_${Math.random().toString(36).slice(2, 7)}`,
                    x: Math.max(1930, Math.min(2380, imp.x)),
                    y: DECK3_FLOOR,
                    radius: 18,
                    kind: 'sabotage_mine',
                    hp: 15,
                    maxHp: 15,
                  });
                }
              }
            } else {
              const targetX = 2070 + Math.sin(st.elapsed * 0.9) * 110;
              const dxC = targetX - imp.x;
              imp.vx = Math.abs(dxC) > 10 ? Math.sign(dxC) * 95 : 0;
              if (Math.abs(dxC) > 10) imp.facing = dxC >= 0 ? 1 : -1;
            }
          } else {
            // Regular Side-View Imposter AI
            if (hasLoS && dist < 480) {
              imp.alertedUntil = now + 3800;
            } else if (sameDeck && dist < 290) {
              imp.alertedUntil = now + 2200;
            }

            const alerted = now < (imp.alertedUntil || 0);
            let targetX: number | null = null;
            let targetY: number | null = null;

            if (alerted) {
              const wp = getNextStationWaypoint(imp.x, imp.y, p.x, p.y, wingBOpen, allCluesCollected);
              if (wp.reachable) {
                targetX = wp.x;
                targetY = wp.y;
                if ((imp.aiCooldown || 0) <= 0 && sameDeck && dist < 440 && dist > 64 && hasLoS) {
                  imp.aiCooldown = Math.max(1.25, 2.15 - st.waveOrBout * 0.22);
                  imp.pose = 'jab';
                  imp.actionTimer = 0.2;
                  imp.actionDuration = 0.2;
                  imp.facing = p.x >= imp.x ? 1 : -1;
                  st.projectiles.push({
                    x: imp.x + imp.facing * 20,
                    y: imp.y - 44,
                    vx: imp.facing * (410 + st.waveOrBout * 28),
                    vy: 0,
                    owner: 'enemy',
                    color: '#fb7185',
                    radius: 6.5,
                    damage: 10 + st.waveOrBout * 2,
                    life: 1.25,
                  });
                  soundEngine.playThrow();
                }
                if ((imp.bossPhaseCd || 0) <= 0 && imp.grounded && st.stationHazards.length < 18) {
                  imp.bossPhaseCd = 6.2 + Math.random() * 2.5;
                  st.stationHazards.push({
                    id: `sm_${Math.random().toString(36).slice(2, 7)}`,
                    x: imp.x,
                    y: findNearestStationDeckFloor(imp.y),
                    radius: 18,
                    kind: 'sabotage_mine',
                    hp: 15,
                    maxHp: 15,
                  });
                }
              } else {
                imp.alertedUntil = 0;
              }
            }

            if (targetX === null || targetY === null) {
              const needNewPatrol =
                imp.patrolTargetX === undefined ||
                imp.patrolTargetY === undefined ||
                (Math.abs(imp.patrolTargetX - imp.x) < 28 && Math.abs(imp.patrolTargetY - imp.y) < 34) ||
                (imp.aiCooldown || 0) <= 0;

              if (needNewPatrol) {
                imp.aiCooldown = 2.6 + Math.random() * 1.8;
                const edges = (STATION_GRAPH[impRoom.id] || []).filter(
                  (e) =>
                    !(e.requires === 'wing_b' && !wingBOpen) &&
                    !(e.requires === 'airlock' && !allCluesCollected) &&
                    e.to !== 'airlock'
                );
                const candRoom =
                  Math.random() < 0.35 && edges.length > 0
                    ? STATION_ROOMS.find((r) => r.id === edges[Math.floor(Math.random() * edges.length)].to) || impRoom
                    : impRoom;
                imp.patrolTargetX = candRoom.x + 80 + Math.random() * Math.max(80, candRoom.w - 160);
                imp.patrolTargetY = candRoom.floorY;
              }

              const wp = getNextStationWaypoint(
                imp.x,
                imp.y,
                imp.patrolTargetX!,
                imp.patrolTargetY!,
                wingBOpen,
                allCluesCollected
              );
              if (wp.reachable) {
                targetX = wp.x;
                targetY = wp.y;
              } else {
                imp.patrolTargetX = undefined;
              }

              // Occasional grounded vent transfer to unlocked room far from player
              if ((imp.ventCooldown || 0) <= 0 && dist > 560) {
                imp.ventCooldown = 10 + Math.random() * 6;
                const allowedVents = STATION_VENTS.filter(
                  (v) => v.room !== 'airlock' && (v.room !== 'electrical' || wingBOpen)
                );
                if (allowedVents.length > 0) {
                  const destVent = allowedVents[Math.floor(Math.random() * allowedVents.length)];
                  spawnParticles(imp.x, imp.y - 28, '#ef4444', 10, 140);
                  imp.x = destVent.x;
                  imp.y = destVent.y;
                  imp.vy = 0;
                  imp.patrolTargetX = undefined;
                  imp.patrolTargetY = undefined;
                  spawnParticles(imp.x, imp.y - 28, '#ef4444', 12, 160);
                }
              }
            }

            if (targetX !== null && targetY !== null) {
              const spd = (imp.speed || 175) * (alerted ? 1.06 : 0.68);
              const needDeckChange = Math.abs(targetY - imp.y) > 42;
              const onTargetShaft = isOverLadderShaft(imp.x, imp.y, st);

              if (needDeckChange && onTargetShaft && Math.abs(targetX - imp.x) < 34) {
                impClimbing = true;
                impDropShaft = targetY > imp.y;
                imp.vx = 0;
                imp.vy = targetY > imp.y ? 205 : -205;
              } else {
                const dxMove = targetX - imp.x;
                if (Math.abs(dxMove) > 10) {
                  imp.facing = dxMove >= 0 ? 1 : -1;
                  imp.vx = imp.facing * spd;
                } else {
                  imp.vx = 0;
                }
              }
            } else {
              imp.vx = 0;
            }
          }

          if (!impClimbing) {
            imp.vy += 1380 * dt;
          }

          const prevX = imp.x;
          const totalVx = imp.vx + (imp.knockVx || 0);
          const stepRes = stepSideViewStationEntity(
            imp,
            totalVx * dt,
            imp.vy * dt,
            16,
            impClimbing,
            impDropShaft,
            st
          );
          imp.grounded = stepRes.hitFloor && !impClimbing;
          if (stepRes.blockedX) {
            const isAlerted = now < (imp.alertedUntil || 0);
            if (imp.grounded && isAlerted) {
              imp.vy = -515;
              imp.grounded = false;
            } else if (!isAlerted) {
              imp.patrolTargetX = undefined;
            }
          }

          if (imp.actionTimer <= 0) {
            if (!imp.grounded && !impClimbing) imp.pose = imp.vy < 0 ? 'jump' : 'fall';
            else if (impClimbing || Math.abs(imp.x - prevX) > 0.35) imp.pose = 'run';
            else imp.pose = 'idle';
          }

          if (dist < (imp.isBoss ? 52 : 44)) {
            const pushDir = p.x >= imp.x ? 1 : -1;
            if (now < p.shieldUntil) {
              imp.knockVx = -pushDir * 290;
              imp.vy = -140;
              if (imp.hitCooldown <= 0) {
                imp.hitCooldown = 0.45;
                spawnParticles(p.x, p.y - 34, '#38bdf8', 10, 180);
                soundEngine.playDash();
              }
            } else if (imp.hitCooldown <= 0) {
              imp.hitCooldown = 0.65;
              imp.pose = 'jab';
              imp.actionTimer = 0.22;
              imp.actionDuration = 0.22;
              handlePlayerDamage(imp.isBoss ? 22 : 18, pushDir * 250, -180);
            }
          }
        }

        // Check Reaching Airlock Escape Shuttle inside Room 12 (after Clues collected & Warden Boss beaten!)
        const airlockBossAlive = st.enemies.some((e) => e.isBoss);
        if (allCluesCollected && Math.abs(p.x - AIRLOCK_POD_X) < 76 && Math.abs(p.y - AIRLOCK_POD_Y) < 62) {
          if (airlockBossAlive) {
            if (!st.banner || now >= st.banner.until) {
              showBanner('DEFEAT THE AIRLOCK WARDEN TO ESCAPE!', 'Shoot with J or K!', '#f43f5e', 1100);
            }
          } else {
            st.score += 420;
            st.drops += 8;
            st.gems += 3;
            soundEngine.playBell(2);
            if (activeLevelRef.current?.kind === 'endless') {
              st.waveOrBout += 1;
              const nextSec = buildEscapeSector(Math.min(3, st.waveOrBout), 4 + st.waveOrBout);
              st.escapeClues = nextSec.clues;
              st.stationHazards = nextSec.hazards;
              st.enemies = nextSec.imposters;
              st.pickups = nextSec.pickups;
              st.projectiles = [];
              p.x = 930;
              p.y = DECK2_FLOOR;
              p.vx = 0;
              p.vy = 0;
              p.slowUntil = 0;
              st.radarPingUntil = now + 2600;
              refillPlayerFullLife(`ENDLESS SECTOR ${st.waveOrBout}`, 'Airlock cleared · next sector incoming.');
            } else if (activeLevelRef.current || st.waveOrBout >= 3) {
              finishMatch(true);
              return;
            } else {
              st.waveOrBout += 1;
              const nextSec = buildEscapeSector(st.waveOrBout);
              st.escapeClues = nextSec.clues;
              st.stationHazards = nextSec.hazards;
              st.enemies = nextSec.imposters;
              st.pickups = nextSec.pickups;
              st.projectiles = [];
              p.x = 930;
              p.y = DECK2_FLOOR;
              p.vx = 0;
              p.vy = 0;
              p.slowUntil = 0;
              st.radarPingUntil = now + 2600;
              refillPlayerFullLife(
                `SECTOR ${st.waveOrBout}: FIND ${st.escapeClues.length} CLUES!`,
                'AIRLOCK CLEARED · FULL HP RESTORED!'
              );
            }
          }
        }
      } else {
        // === MODE 3: STICKMAN GLACIER RUN (WITH DROPPED HAZARDS & END-OF-LEVEL BOSS) ===
        const playerSlowed = now < (p.slowUntil || 0);
        const turbo = now < p.rageUntil ? 1.35 : 1;
        st.runnerSpeed = Math.min(640, (370 + st.elapsed * 2.1) * characterSpeedMult * turbo * (playerSlowed ? 0.68 : 1));
        st.runnerScroll += st.runnerSpeed * dt;
        st.score += st.runnerSpeed * dt * 0.04;

        const distMeters = Math.floor(st.runnerScroll / 16);
        const runnerBossAlive = st.enemies.some((e) => e.isBoss);
        const runnerLevel = activeLevelRef.current;
        const baseTargetMeters = Math.round((runnerLevel?.stageLengthMult ?? 1) * 900);
        const targetMeters = baseTargetMeters + (runnerLevel?.kind === 'endless' ? (st.waveOrBout - 1) * 420 : 0);
        if (
          !runnerBossAlive &&
          (runnerLevel?.kind === 'boss' || runnerLevel?.kind === 'endless') &&
          distMeters >= targetMeters
        ) {
          const bossHp = runnerLevel?.boss?.maxHp ?? 240 + st.waveOrBout * 90;
          st.enemies.push({
            x: CANVAS_W + 70,
            y: 350,
            vx: 0,
            vy: 0,
            facing: -1,
            hp: bossHp,
            maxHp: bossHp,
            pose: 'idle',
            actionTimer: 0,
            actionDuration: 0.28,
            dashTimer: 0,
            dashCooldown: 0,
            coyoteTimer: 0,
            jumpBufferTimer: 0,
            hitCooldown: 0,
            invulnTimer: 0,
            flashTimer: 0,
            grounded: false,
            jumpsLeft: 1,
            stamina: 100,
            finisher: 0,
            shieldUntil: 0,
            rageUntil: 0,
            magnetUntil: 0,
            dropThroughUntil: 0,
            stunnedUntil: 0,
            ropeBoostUntil: 0,
            hasHitCurrentSwing: false,
            id: `runner_boss_${st.waveOrBout}`,
            name: runnerLevel?.boss?.name ?? `Frost Interceptor · Wave ${st.waveOrBout}`,
            stroke: '#f43f5e',
            accent: '#fbbf24',
            isBoss: true,
            aiCooldown: Math.max(0.65, 1.2 / (runnerLevel?.spawnRateMult ?? 1)),
            bossPhaseCd: 3.1,
            bossState: 'idle',
          });
          soundEngine.playBell(1);
          showBanner(
            `${runnerLevel?.kind === 'endless' ? `WAVE ${st.waveOrBout}` : `LEVEL ${runnerLevel?.id}`} BOSS: ${runnerLevel?.boss?.name ?? 'FROST INTERCEPTOR'}!`,
            'Attack pattern: dodge the charge, then strike during recovery.',
            runnerLevel?.boss?.accentHex ?? '#f43f5e',
            2200
          );
        } else if (
          !runnerBossAlive &&
          runnerLevel &&
          runnerLevel.kind !== 'boss' &&
          runnerLevel.kind !== 'endless' &&
          runnerLevel.kind !== 'bonus' &&
          distMeters >= targetMeters
        ) {
          finishMatch(true);
          return;
        }

        // Step Runner Level Boss NPC
        for (let bi = st.enemies.length - 1; bi >= 0; bi--) {
          const b = st.enemies[bi];
          b.flashTimer = Math.max(0, b.flashTimer - dt);
          if (b.actionTimer > 0) b.actionTimer = Math.max(0, b.actionTimer - dt);
          b.aiCooldown = Math.max(0, (b.aiCooldown || 0) - dt);
          b.bossPhaseCd = Math.max(0, (b.bossPhaseCd ?? 3.0) - dt);

          if (b.hp <= 0) {
            st.knockouts += 1;
            st.drops += 6;
            st.gems += 3;
            st.score += 450;
            spawnDropBurst(b.x, b.y, 4, true);
            spawnParticles(b.x, b.y - 45, '#fb7185', 24, 280);
            soundEngine.playBell(2);
            if (runnerLevel?.kind === 'boss') {
              st.pickups.push({
                id: `runner_boss_mega_${runnerLevel.id}`,
                x: b.x,
                y: b.y - 72,
                vy: 0,
                kind: 'mega_shot',
                strategic: true,
              });
            }
            st.enemies.splice(bi, 1);
            if (runnerLevel?.kind === 'endless') {
              st.waveOrBout += 1;
              refillPlayerFullLife(
                `ENDLESS WAVE ${st.waveOrBout}`,
                'Boss defeated · the next wave is approaching.'
              );
            } else if (runnerLevel || st.waveOrBout >= 3) {
              finishMatch(true);
              return;
            } else {
              st.waveOrBout += 1;
              refillPlayerFullLife(
                `LEVEL ${st.waveOrBout} UNLOCKED!`,
                'BOSS DEFEATED · FULL HP RESTORED!'
              );
            }
            continue;
          }

          const bPhase = computeBossPhase(b.hp, b.maxHp);
          b.bossPhase = bPhase;
          b.archetype = 'boss';
          b.knockResist = ARCHETYPE_PROFILES.boss.knockbackResist;

          if ((b.windupTimer ?? 0) > 0) {
            b.aiState = 'attack';
            b.windupTimer = (b.windupTimer ?? 0) - dt;
            if (b.windupTimer <= 0 && b.windupKind === 'dash') {
              b.bossState = 'dash';
            } else if (b.windupTimer <= 0 && b.windupKind === 'volley') {
              const aimVy = Math.max(-220, Math.min(220, ((p.y - 45) - (b.y - 48)) * 0.65));
              const fan = bPhase === 3 ? [-110, 0, 110] : bPhase === 2 ? [-65, 65] : [0];
              for (const fv of fan) {
                st.projectiles.push({
                  x: b.x - 28,
                  y: b.y - 48,
                  vx: -(540 + (bPhase - 1) * 45),
                  vy: aimVy + fv,
                  owner: 'enemy',
                  color: bPhase === 3 ? '#facc15' : '#f43f5e',
                  radius: 9,
                  damage: 14,
                });
              }
              soundEngine.playThrow();
            }
          } else if (b.bossState === 'dash') {
            b.aiState = 'attack';
            b.x -= (640 + (bPhase - 1) * 70) * dt;
            b.pose = 'heavy';
            if (Math.abs(b.x - p.x) < 42 && Math.abs(b.y - p.y) < 76) {
              if (now < p.shieldUntil) {
                b.bossState = 'idle';
                spawnParticles(p.x, p.y - 42, '#38bdf8', 12, 220);
                soundEngine.playDash();
              } else {
                handlePlayerDamage(18, -160);
              }
            }
            if (b.x < 170) b.bossState = 'idle';
          } else {
            b.aiState = 'chase';
            const targetX = CANVAS_W - 185;
            b.x += (targetX - b.x) * Math.min(1, dt * 3.5);
            b.y = 355 + Math.sin(st.elapsed * (2.1 + (bPhase - 1) * 0.45)) * 95;
            b.facing = -1;
            if (b.actionTimer <= 0) b.pose = 'jump';
          }

          if ((b.aiCooldown || 0) <= 0 && b.x < CANVAS_W - 40 && (b.windupTimer ?? 0) <= 0 && b.bossState !== 'dash') {
            b.aiCooldown = Math.max(0.75, 1.45 - st.waveOrBout * 0.14 - (bPhase - 1) * 0.15);
            b.pose = 'jab';
            b.actionTimer = 0.22;
            b.actionDuration = 0.22;
            b.windupTimer = bPhase === 3 ? 0.28 : 0.36;
            b.windupKind = 'volley';
            b.aiState = 'attack';
          }

          if ((b.bossPhaseCd || 0) <= 0 && b.x < CANVAS_W - 40 && (b.windupTimer ?? 0) <= 0) {
            b.bossPhaseCd = Math.max(2.0, 3.6 - st.waveOrBout * 0.24 - (bPhase - 1) * 0.3);
            if (Math.random() < (bPhase >= 2 ? 0.48 : 0.34)) {
              b.windupTimer = 0.52;
              b.windupKind = 'dash';
              b.aiState = 'attack';
              showBanner(`PHASE ${bPhase} SURGE DASH! JUMP OVER!`, undefined, '#fb923c', 850);
            } else {
              // Boss drops boulder or sludge onto track ahead of player
              const dropPlat = st.runnerPlatforms.find((pl) => pl.x + pl.w > 460) || st.runnerPlatforms[0];
              const targetY = dropPlat ? dropPlat.y : 440;
              if (Math.random() < 0.65) {
                st.runnerHazards.push({
                  id: `bb_${Math.random()}`,
                  x: 430 + Math.random() * 290,
                  y: -30,
                  w: 44,
                  h: 44,
                  kind: 'falling_boulder',
                  hp: 2,
                  vy: 45,
                  targetY,
                  landed: false,
                });
              } else if (dropPlat) {
                st.runnerHazards.push({
                  id: `bs_${Math.random()}`,
                  x: Math.max(460, Math.min(dropPlat.x + dropPlat.w - 110, 720)),
                  y: targetY,
                  w: 90,
                  h: 14,
                  kind: 'sludge',
                  hp: 99,
                });
              }
            }
          }
        }

        const sliding = Boolean(keys['s'] || keys['arrowdown']);
        if (sliding && !p.grounded) p.vy += 1100 * dt;
        p.pose = !p.grounded
          ? Math.abs(p.vy) < GAME_FEEL.characterMotion.apexVyThreshold
            ? 'apex'
            : p.vy < 0
            ? 'jump'
            : 'fall'
          : sliding
          ? 'slide'
          : (p.landingTimer ?? 0) > 0.08 && (p.landImpactStrength ?? 0) > 0.45
          ? 'land'
          : 'run';

        p.vy += 1580 * dt;
        p.y += p.vy * dt;

        for (const plat of st.runnerPlatforms) {
          plat.x -= st.runnerSpeed * dt;
          if (plat.moving && plat.baseY !== undefined) {
            plat.y =
              plat.baseY +
              Math.sin(st.elapsed * GLACIER_RUN_2D_CONFIG.platformMotion.cyclesPerSecond + (plat.movePhase || 0)) *
                GLACIER_RUN_2D_CONFIG.platformMotion.amplitude;
          }
          if (plat.crumbleTimer !== undefined) plat.crumbleTimer -= dt;
        }
        for (const hz of st.runnerHazards) {
          hz.x -= st.runnerSpeed * dt;
          if (hz.kind === 'falling_boulder' && !hz.landed) {
            hz.vy = (hz.vy || 0) + 980 * dt;
            hz.y += hz.vy * dt;
            const ty = hz.targetY ?? 450;
            if (hz.y >= ty) {
              hz.y = ty;
              hz.vy = 0;
              hz.landed = true;
              st.shake = Math.max(st.shake, 5);
              spawnParticles(hz.x + hz.w * 0.5, hz.y, '#fb923c', 8, 160);
            }
          }
        }
        for (const pk of st.pickups) pk.x -= st.runnerSpeed * dt;

        st.runnerPlatforms = st.runnerPlatforms.filter(
          (pl) => pl.x + pl.w > -120 && (pl.crumbleTimer === undefined || pl.crumbleTimer > 0)
        );
        const lastPlat = st.runnerPlatforms[st.runnerPlatforms.length - 1];
        if (lastPlat && lastPlat.x + lastPlat.w < CANVAS_W + 450) {
          const platformOrdinal = st.runnerPlatformOrdinal++;
          const runnerSeed = runnerLevel?.dailySeed ?? runnerLevel?.order ?? 1;
          const gapRoll = deterministicUnit(runnerSeed, platformOrdinal * 7);
          const heightRoll = deterministicUnit(runnerSeed, platformOrdinal * 7 + 1);
          const widthRoll = deterministicUnit(runnerSeed, platformOrdinal * 7 + 2);
          const gapFrequency = Math.max(0.5, runnerLevel?.gapFrequency ?? 1);
          const gap = (runnerBossAlive ? 65 + gapRoll * 65 : 90 + gapRoll * 125) / gapFrequency;
          const nx = lastPlat.x + lastPlat.w + gap;
          const ny = runnerBossAlive
            ? 455
            : Math.max(310, Math.min(520, lastPlat.y + (heightRoll - 0.5) * 140));
          const nw = runnerBossAlive ? 420 : 280 + widthRoll * 340;
          const movingPlatformCount = runnerLevel?.movingPlatforms ?? 0;
          const crumblingPlatformCount = runnerLevel?.crumblingPlatforms ?? 0;
          const moving = platformOrdinal % 6 < movingPlatformCount;
          const crumbling = platformOrdinal % 6 < crumblingPlatformCount;
          st.runnerPlatforms.push({
            x: nx,
            y: ny,
            w: nw,
            moving,
            baseY: ny,
            movePhase: gapRoll * Math.PI * 2,
            crumbling,
          });

          let coinIndex = 0;
          for (let px = nx + 55; px < nx + nw - 55; px += 65) {
            const coinRoll = deterministicUnit(runnerSeed, platformOrdinal * 101 + coinIndex);
            if (coinRoll < 0.7) {
              st.pickups.push({
                id: `rp_${platformOrdinal}_${coinIndex}`,
                x: px,
                y: ny - 48 - (deterministicUnit(runnerSeed, platformOrdinal * 101 + coinIndex + 40) < 0.35 ? 55 : 0),
                vy: 0,
                kind: coinRoll > 0.52 ? 'gem' : 'drop',
              });
            }
            coinIndex += 1;
          }
          const safeZoneRoll = deterministicUnit(runnerSeed, platformOrdinal * 17 + 3);
          const hazardRoll = deterministicUnit(runnerSeed, platformOrdinal * 17 + 4);
          const safeZoneChance = (runnerLevel?.safeZoneLengthMult ?? 1) * 0.28;
          const hazardChance = Math.min(0.96, 0.3 + ((runnerLevel?.hazardDensity ?? 1) - 0.7) * 0.42);
          if (!runnerBossAlive && nw > 260 && safeZoneRoll >= safeZoneChance && hazardRoll < hazardChance) {
            const roll = deterministicUnit(runnerSeed, platformOrdinal * 17 + 5);
            if (roll < 0.24) {
              st.runnerHazards.push({ id: `hz_${platformOrdinal}`, x: nx + nw * 0.55, y: ny, w: 38, h: 36, kind: 'spike', hp: 99 });
            } else if (roll < 0.46) {
              st.runnerHazards.push({ id: `hz_${platformOrdinal}`, x: nx + nw * 0.52, y: ny - 54, w: 58, h: 48, kind: 'icicle', hp: 99 });
            } else if (roll < 0.68) {
              st.runnerHazards.push({ id: `hz_${platformOrdinal}`, x: nx + nw * 0.62, y: ny, w: 44, h: 48, kind: 'crate', hp: 1 });
            } else if (roll < 0.85) {
              st.runnerHazards.push({
                id: `hz_${platformOrdinal}`,
                x: nx + nw * 0.5,
                y: -30,
                w: 44,
                h: 44,
                kind: 'falling_boulder',
                hp: 2,
                vy: 30,
                targetY: ny,
                landed: false,
              });
            } else {
              st.runnerHazards.push({ id: `hz_${platformOrdinal}`, x: nx + nw * 0.42, y: ny, w: 92, h: 14, kind: 'sludge', hp: 99 });
            }
          }
        }

        const wasGrounded = p.grounded;
        p.grounded = false;
        for (const pl of st.runnerPlatforms) {
          if (p.x >= pl.x - 14 && p.x <= pl.x + pl.w + 14 && p.vy >= 0) {
            if (p.y >= pl.y && p.y - p.vy * dt <= pl.y + 20) {
              p.y = pl.y;
              p.vy = 0;
              p.grounded = true;
              p.jumpsLeft = 2;
              p.coyoteTimer = movementTuning.coyoteSeconds;
              if (pl.crumbling && pl.crumbleTimer === undefined) {
                pl.crumbleTimer = GLACIER_RUN_2D_CONFIG.platformMotion.crumbleSeconds;
                showBanner('CRUMBLING ICE!', 'Move before the ledge gives way.', '#fbbf24', 800);
              }
              if (p.jumpBufferTimer > 0) {
                p.jumpBufferTimer = 0;
                p.vy = -645 * (playerSlowed ? 0.9 : 1);
                p.grounded = false;
                p.jumpsLeft = 1;
                soundEngine.playDash();
              }
            }
          }
        }
        if (wasGrounded && !p.grounded && p.vy >= 0) p.coyoteTimer = movementTuning.coyoteSeconds;
        const nextRunCheckpoint = GLACIER_RUN_2D_CONFIG.checkpointProgress[st.checkpointProgress];
        const runProgress = st.runnerScroll / Math.max(1, st.levelEndX);
        if (p.grounded && nextRunCheckpoint !== undefined && runProgress >= nextRunCheckpoint) {
          st.checkpoint = { x: p.x, y: p.y, runnerScroll: st.runnerScroll };
          st.checkpointRespawnAvailable = true;
          st.checkpointProgress += 1;
          showBanner('CHECKPOINT SAVED', 'One rescue available from here.', '#34d399', 1200);
        }

        if (p.y > CANVAS_H + 80) {
          handlePlayerDamage(25, 0);
          const safePlat = st.runnerPlatforms.find((pl) => pl.x + pl.w > 180) || st.runnerPlatforms[0];
          if (p.y > CANVAS_H + 80 && safePlat) {
            p.x = Math.max(180, Math.min(340, safePlat.x + 80));
            p.y = safePlat.y - 120;
            p.vy = 0;
          }
        }

        const playerTop = p.y - (sliding ? 34 : 78);
        st.runnerHazards = st.runnerHazards.filter((hz) => {
          if (hz.x + hz.w < -60) return false;
          const hzTop = hz.y - hz.h;
          const overlapX = Math.abs(p.x - (hz.x + hz.w / 2)) < hz.w / 2 + 16;
          const overlapY = p.y > hzTop + 4 && playerTop < hz.y - 4;
          if (overlapX && overlapY) {
            if (hz.kind === 'sludge') {
              if (now >= p.shieldUntil) p.slowUntil = Math.max(p.slowUntil || 0, now + 1500);
              if (Math.random() < 0.3) spawnParticles(p.x, p.y - 8, '#7dd3fc', 1, 70);
              return true;
            }
            if (hz.kind === 'crate' && now < p.rageUntil) {
              st.cratesSmashed += 1;
              st.score += 45;
              soundEngine.playPunch(true);
              spawnParticles(hz.x, hz.y - 24, '#7dd3fc', 12, 220);
              return false;
            }
            handlePlayerDamage(hz.kind === 'crate' ? 12 : 18, -140);
            if (now >= p.shieldUntil) {
              p.slowUntil = now + (hz.kind === 'crate' ? 1100 : 1350);
              p.vy = Math.min(p.vy, -230);
            }
            spawnParticles(hz.x, hz.y - 20, now < p.shieldUntil ? '#38bdf8' : '#ef4444', 10, 170);
            return false;
          }
          return true;
        });
      }

      // === PROJECTILES (Across All 3 Modes) ===
      for (let i = st.projectiles.length - 1; i >= 0; i--) {
        const pr = st.projectiles[i];
        const pDt = pr.owner === 'enemy' ? dt * slowFactor : dt;
        pr.x += pr.vx * pDt;
        pr.y += pr.vy * pDt;
        if (pr.life !== undefined) {
          pr.life -= dt;
          if (pr.life <= 0) {
            st.projectiles.splice(i, 1);
            continue;
          }
        }

        if (st.mode === 'stickman_wrestling') {
          if (pr.x < st.cameraX - 100 || pr.x > st.cameraX + CANVAS_W + 100) {
            st.projectiles.splice(i, 1);
            continue;
          }
        } else if (st.mode === 'stickman_brawl') {
          if (pr.owner === 'player') {
            let hitHazard = false;
            for (let hi = st.stationHazards.length - 1; hi >= 0; hi--) {
              const hz = st.stationHazards[hi];
              if (hz.kind === 'cargo_block') {
                const half = hz.radius * 0.85;
                if (
                  Math.abs(pr.x - hz.x) < half + 10 &&
                  pr.y >= hz.y - half * 2 - 8 &&
                  pr.y <= hz.y + 6
                ) {
                  hz.hp -= pr.damage || 22;
                  spawnParticles(pr.x, pr.y, '#fb923c', 7, 130);
                  hitHazard = true;
                  break;
                }
              } else if (
                hz.kind === 'sabotage_mine' &&
                Math.hypot(pr.x - hz.x, pr.y - (hz.y - 10)) < hz.radius + 10
              ) {
                hz.hp -= pr.damage || 22;
                spawnParticles(pr.x, pr.y, '#fb923c', 7, 130);
                if (hz.hp <= 0) {
                  spawnParticles(hz.x, hz.y - 10, '#ef4444', 14, 190);
                  st.stationHazards.splice(hi, 1);
                  st.score += 35;
                }
                hitHazard = true;
                break;
              }
            }
            if (hitHazard) {
              st.projectiles.splice(i, 1);
              continue;
            }
          }
          if (collidesStationPoint(pr.x, pr.y, 4, st)) {
            spawnParticles(pr.x, pr.y, pr.color, 5, 110);
            st.projectiles.splice(i, 1);
            continue;
          }
        } else if (pr.x < -40 || pr.x > CANVAS_W + 40) {
          st.projectiles.splice(i, 1);
          continue;
        }

        let hit = false;
        if (st.mode === 'stickman_run') {
          if (pr.owner === 'enemy') {
            if (Math.abs(pr.x - p.x) < 26 && Math.abs(pr.y - (p.y - 45)) < 44) {
              handlePlayerDamage(pr.damage || 14, -140);
              hit = true;
            }
          } else {
            for (let j = st.runnerHazards.length - 1; j >= 0; j--) {
              const hz = st.runnerHazards[j];
              if (
                (hz.kind === 'crate' || hz.kind === 'falling_boulder') &&
                Math.abs(pr.x - (hz.x + hz.w / 2)) < hz.w / 2 + 12 &&
                Math.abs(pr.y - (hz.y - hz.h / 2)) < hz.h / 2 + 16
              ) {
                hz.hp -= pr.piercing ? 2 : 1;
                if (hz.hp <= 0) {
                  st.runnerHazards.splice(j, 1);
                  st.cratesSmashed += 1;
                  st.drops += 2;
                  st.score += 65;
                  soundEngine.playPunch(true);
                  spawnParticles(hz.x + hz.w * 0.5, hz.y - 24, '#67e8f9', 14, 240);
                } else {
                  spawnParticles(pr.x, pr.y, '#fb923c', 6, 120);
                }
                if (!pr.piercing) hit = true;
                break;
              }
            }
            if (!hit || pr.piercing) {
              for (const b of st.enemies) {
                if (Math.abs(pr.x - b.x) < 38 && Math.abs(pr.y - (b.y - 48)) < 62) {
                  damageEnemy(b, pr.damage || 28, 0, 0);
                  soundEngine.playPunch(Boolean(pr.piercing));
                  if (!pr.piercing) hit = true;
                  break;
                }
              }
            }
          }
        } else if (pr.owner === 'enemy') {
          if (Math.abs(pr.x - p.x) < 26 && Math.abs(pr.y - (p.y - 45)) < 46) {
            handlePlayerDamage(pr.damage || 10, Math.sign(pr.vx) * 200);
            hit = true;
          }
        } else {
          // Player shot -> check barrels & obstacles first (in Raid)
          if (st.mode === 'stickman_wrestling') {
            for (let oi = st.raidObstacles.length - 1; oi >= 0; oi--) {
              const obs = st.raidObstacles[oi];
              if (
                Math.abs(pr.x - obs.x) < obs.w * 0.5 + 10 &&
                pr.y > obs.y - obs.h - 10 &&
                pr.y < obs.y + 8
              ) {
                obs.hp -= pr.damage || 22;
                spawnParticles(pr.x, pr.y, '#fbbf24', 6, 120);
                if (!pr.piercing) hit = true;
                break;
              }
            }
            if (!hit || pr.piercing) {
              for (let bi = st.raidBarrels.length - 1; bi >= 0; bi--) {
                const br = st.raidBarrels[bi];
                if (Math.abs(pr.x - br.x) < 24 && Math.abs(pr.y - (br.y - 25)) < 32) {
                  br.hp -= pr.damage || 22;
                  if (!pr.piercing) hit = true;
                  if (br.hp <= 0) {
                    st.raidBarrels.splice(bi, 1);
                    st.cratesSmashed += 1;
                    st.score += 90;
                    st.shake = 14;
                    soundEngine.playSlam();
                    spawnParticles(br.x, br.y - 24, '#fb923c', 22, 320);
                    spawnDropBurst(br.x, br.y, 2, true);
                    if (Math.hypot(p.x - br.x, p.y - br.y) < 110 && p.dashTimer <= 0) {
                      handlePlayerDamage(12, (p.x >= br.x ? 1 : -1) * 260);
                    }
                    for (const e of st.enemies) {
                      if (Math.hypot(e.x - br.x, e.y - br.y) < 190) {
                        damageEnemy(e, 75, (e.x >= br.x ? 1 : -1) * 320, -240);
                      }
                    }
                  }
                  break;
                }
              }
            }
          }

          if (!hit || pr.piercing) {
            for (const e of st.enemies) {
              if (Math.abs(pr.x - e.x) < 34 && Math.abs(pr.y - (e.y - 44)) < 54) {
                const rawDmg = pr.damage || 22;
                const finalDmg =
                  e.isBoss && e.bossState === 'guard' && !pr.piercing
                    ? Math.round(rawDmg * 0.5)
                    : rawDmg;
                damageEnemy(e, finalDmg, Math.sign(pr.vx) * 190, -90);
                if (st.mode === 'stickman_brawl' && pr.stunOnly) {
                  e.stunnedUntil = now + (e.isBoss ? 550 : 2800);
                  soundEngine.playDash();
                  spawnParticles(e.x, e.y - 40, '#2dd4bf', 12, 180);
                } else {
                  soundEngine.playPunch(false);
                }
                if (!pr.piercing) hit = true;
                break;
              }
            }
          }
        }
        if (hit) st.projectiles.splice(i, 1);
      }

      // === PICKUPS ===
      for (let i = st.pickups.length - 1; i >= 0; i--) {
        const pk = st.pickups[i];
        if (pk.visible === false) {
          if (pk.respawnAt && now >= pk.respawnAt) {
            pk.visible = true;
            pk.respawnAt = undefined;
          } else {
            continue;
          }
        }
        if (st.mode === 'stickman_wrestling' || st.mode === 'stickman_brawl') {
          const deckTarget =
            st.mode === 'stickman_brawl' ? findNearestStationDeckFloor(pk.y + 18) : RAID_FLOOR;
          pk.vy += 680 * dt;
          pk.y += pk.vy * dt;
          if (pk.y >= deckTarget - 16) {
            pk.y = deckTarget - 16;
            pk.vy = 0;
          }
          if (st.mode === 'stickman_wrestling') {
            for (const pl of st.raidPlatforms) {
              if (pk.vy >= 0 && pk.x >= pl.x && pk.x <= pl.x + pl.w && pk.y >= pl.y - 16 && pk.y - pk.vy * dt <= pl.y + 8) {
                pk.y = pl.y - 16;
                pk.vy = 0;
              }
            }
          } else {
            for (const cw of STATION_CATWALKS) {
              if (pk.vy >= 0 && pk.x >= cw.x && pk.x <= cw.x + cw.w && pk.y >= cw.y - 16 && pk.y - pk.vy * dt <= cw.y + 8) {
                pk.y = cw.y - 16;
                pk.vy = 0;
              }
            }
          }
        }
        if (now < p.magnetUntil) {
          const dx = p.x - pk.x;
          const dy = p.y - 36 - pk.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d < 360) {
            pk.x += (dx / d) * 480 * dt;
            pk.y += (dy / d) * 480 * dt;
          }
        }

        const isStoredSpecial = pk.kind === 'slow_mo' || pk.kind === 'mega_shot';
        if (isStoredSpecial && st.storedSpecial) continue;

        if (Math.hypot(pk.x - p.x, pk.y - (p.y - 34)) < 50) {
          if (pk.kind === 'drop') {
            st.drops += 1;
            st.score += 20;
            soundEngine.playPickup('drop');
          } else if (pk.kind === 'gem') {
            st.gems += 1;
            st.score += 45;
            soundEngine.playPickup('gem');
          } else if (pk.kind === 'medkit') {
            p.hp = Math.min(p.maxHp, p.hp + 35);
            soundEngine.playPickup('power');
            showBanner('+35 HP MEDKIT!', undefined, '#22c55e', 900);
          } else if (pk.kind === 'shield') {
            p.shieldUntil = now + getTwoDConfig(st.mode).powerUpDurations.shield * 1000;
            soundEngine.playPickup('power');
            spawnParticles(pk.x, pk.y, '#38bdf8', 14, 210);
            showBanner(`FROST SHIELD ACTIVE (${getTwoDConfig(st.mode).powerUpDurations.shield}s)`, 'Invulnerable to enemy contact!', '#38bdf8', 1100);
          } else if (pk.kind === 'rage') {
            p.rageUntil = now + getTwoDConfig(st.mode).powerUpDurations.rage * 1000;
            soundEngine.playPickup('power');
            showBanner(`YETI RAGE BOOST (${getTwoDConfig(st.mode).powerUpDurations.rage}s)`, undefined, '#fb923c', 900);
          } else if (pk.kind === 'magnet') {
            p.magnetUntil = now + getTwoDConfig(st.mode).powerUpDurations.magnet * 1000;
            soundEngine.playPickup('power');
            showBanner(`DROP MAGNET (${getTwoDConfig(st.mode).powerUpDurations.magnet}s)`, undefined, '#c084fc', 900);
          } else if (isStoredSpecial) {
            st.storedSpecial = pk.kind;
            soundEngine.playPickup('power');
            showBanner(
              `${pk.kind === 'slow_mo' ? 'SLOW-MO' : 'MEGA-SHOT'} STORED`,
              'Press Q or Use Power-Up to activate.',
              pk.kind === 'slow_mo' ? '#22d3ee' : '#facc15',
              1200
            );
          }
          spawnParticles(pk.x, pk.y, '#7dd3fc', 6, 120);
          if (pk.respawnSeconds) {
            pk.visible = false;
            pk.respawnAt = now + pk.respawnSeconds * 1000;
          } else {
            st.pickups.splice(i, 1);
          }
        }
      }

      // Velocity-synced stride phase (prevents sliding feet) + surface-matched footsteps
      const horizSpeed = st.mode === 'stickman_run' ? st.runnerSpeed : Math.abs(p.vx);
      const stride2D = GAME_FEEL.characterMotion.strideLength2D * motionProf.strideMult;
      const stepSurface: 'snow' | 'ice' | 'metal' | 'stone' =
        st.mode === 'stickman_brawl' ? 'metal' : st.mode === 'stickman_run' ? 'snow' : 'stone';
      if (p.grounded && p.pose === 'run' && horizSpeed > 25) {
        const prevPhase = p.runPhase ?? 0;
        const nextPhase = prevPhase + (horizSpeed / stride2D) * Math.PI * 2 * dt;
        p.runPhase = nextPhase;
        const curSign = Math.sin(nextPhase) >= 0 ? 1 : -1;
        if (p.lastStepSign !== undefined && p.lastStepSign !== curSign) {
          soundEngine.playFootstep(stepSurface, Math.min(1.2, horizSpeed / 360));
        }
        p.lastStepSign = curSign;
      } else if (!p.grounded) {
        p.lastStepSign = undefined;
      }

      if (!groundedAtStepStart && p.grounded) {
        const impactStrength = Math.max(0.25, Math.min(1, preLandVy / 680));
        p.landImpactStrength = impactStrength;
        p.landingTimer = getTwoDConfig(st.mode).presentation.landingSeconds * (0.75 + impactStrength * 0.65);
        p.squashX = 1 + 0.22 * impactStrength * motionProf.squashMult;
        p.squashY = 1 - 0.24 * impactStrength * motionProf.squashMult;
        p.squashVelX = 0;
        p.squashVelY = 0;
        if (impactStrength > 0.55) {
          st.shake = Math.max(st.shake, impactStrength * 4.2 * motionProf.squashMult);
        }
        soundEngine.playLand(impactStrength * motionProf.squashMult, stepSurface);
        spawnParticles(
          p.x,
          p.y - 3,
          getTwoDConfig(st.mode).presentation.dustColor,
          Math.round(5 + impactStrength * 7),
          80 + impactStrength * 55
        );
      }
      const dustInterval = getTwoDConfig(st.mode).presentation.runDustInterval;
      if (
        p.grounded &&
        p.pose === 'run' &&
        Math.floor(st.elapsed / dustInterval) !== Math.floor((st.elapsed - dt) / dustInterval)
      ) {
        spawnParticles(
          p.x - p.facing * 12,
          p.y - 2,
          getTwoDConfig(st.mode).presentation.dustColor,
          2,
          45
        );
      }

      // === PARTICLES ===
      for (let i = st.particles.length - 1; i >= 0; i--) {
        const pt = st.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          st.particles.splice(i, 1);
          continue;
        }
        pt.vy += (st.mode === 'stickman_brawl' ? 0 : 450) * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
      }
    };

    const drawScene = (nowMs: number) => {
      const st = stateRef.current;
      const mode = st ? st.mode : selectedGameMode;
      const mapId = st ? st.mapId : selectedMapId;
      const basePal = getMapBackdropColors(mapId);
      const lvlTheme = activeLevelRef.current?.theme;
      const pal = lvlTheme
        ? {
            skyTop: lvlTheme.skyTopHex,
            skyBot: lvlTheme.skyBotHex,
            ridgeFar: lvlTheme.fogHex,
            ridgeNear: lvlTheme.groundHex,
            floorFill: lvlTheme.roadHex,
            floorTrim: lvlTheme.accentHex,
            accent: lvlTheme.accentHex,
            particle: lvlTheme.particleHex,
          }
        : basePal;

      ctx.save();
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

      if (st && st.shake > 0.5) {
        ctx.translate(
          (Math.random() - 0.5) * st.shake * 1.4,
          (Math.random() - 0.5) * st.shake * 1.4
        );
      }

      if (mode === 'stickman_brawl') {
        // === SIDE-VIEW MULTI-ROOM STATION CUTAWAY ===
        ctx.fillStyle = lvlTheme ? lvlTheme.skyTopHex : '#050d1a';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

        const camX = st ? st.cameraX : 330;
        const camY = st ? st.cameraY : 430;
        ctx.save();
        ctx.translate(-camX, -camY);

        // Side-on room cutaways: tall back walls, overhead light rails and a
        // narrow deck strip establish a side view instead of a flat floor map.
        for (const r of STATION_ROOMS) {
          ctx.fillStyle = r.floor;
          ctx.fillRect(r.x, r.y, r.w, r.h);

          const wallShade = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
          wallShade.addColorStop(0, 'rgba(148, 196, 230, 0.15)');
          wallShade.addColorStop(0.72, 'rgba(7, 18, 32, 0.02)');
          wallShade.addColorStop(1, 'rgba(3, 9, 18, 0.36)');
          ctx.fillStyle = wallShade;
          ctx.fillRect(r.x, r.y, r.w, r.h);

          ctx.fillStyle = 'rgba(148, 163, 184, 0.08)';
          ctx.fillRect(r.x + 12, r.y + 12, r.w - 24, 8);
          ctx.fillStyle = r.accent;
          ctx.globalAlpha = 0.38;
          ctx.fillRect(r.x + 18, r.y + 14, 54, 4);
          ctx.fillRect(r.x + r.w - 72, r.y + 14, 54, 4);
          ctx.globalAlpha = 1;

          ctx.fillStyle = 'rgba(2, 8, 16, 0.68)';
          ctx.fillRect(r.x, r.y + r.h - 42, r.w, 42);
          ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
          ctx.fillRect(r.x, r.y + r.h - 46, r.w, 4);

          ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
          ctx.lineWidth = 1;
          for (let gx = r.x; gx < r.x + r.w; gx += 46) {
            ctx.beginPath();
            ctx.moveTo(gx, r.y + r.h - 42);
            ctx.lineTo(gx, r.y + r.h);
            ctx.stroke();
          }
          for (let gy = r.y + r.h - 42; gy < r.y + r.h; gy += 14) {
            ctx.beginPath();
            ctx.moveTo(r.x, gy);
            ctx.lineTo(r.x + r.w, gy);
            ctx.stroke();
          }

          ctx.strokeStyle = r.accent;
          ctx.lineWidth = 2;
          ctx.globalAlpha = 0.45;
          ctx.strokeRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);
          ctx.globalAlpha = 1;

          // Floor Room Watermark Label
          ctx.fillStyle = 'rgba(255,255,255,0.16)';
          ctx.font = '700 20px Oxanium, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(r.name, r.x + 20, r.y + 34);
        }

        const cluesFound = st ? st.escapeClues.filter((c) => c.collected).length : 0;
        const totalClues = st ? st.escapeClues.length : 5;
        const wingBOpen = cluesFound >= WING_B_CLUES_REQUIRED;
        const airlockOpen = cluesFound >= totalClues;
        const podX = AIRLOCK_POD_X;
        const podY = AIRLOCK_POD_Y;

        // Built Room Interiors for all 12 Frost Station rooms (side-view cutaway)
        drawStationRoomArchitecture(ctx, airlockOpen, nowMs * 0.001);

        // One-Way Elevated Mezzanine Catwalks
        for (const cw of STATION_CATWALKS) {
          ctx.fillStyle = '#0f2744';
          ctx.fillRect(cw.x, cw.y, cw.w, 10);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(cw.x, cw.y, cw.w, 3);
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cw.x + 12, cw.y + 10);
          ctx.lineTo(cw.x + 2, cw.y + 24);
          ctx.moveTo(cw.x + cw.w - 12, cw.y + 10);
          ctx.lineTo(cw.x + cw.w - 2, cw.y + 24);
          ctx.stroke();
        }

        // Ground-level Floor Vents
        for (const v of STATION_VENTS) {
          ctx.fillStyle = '#1e293b';
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 2;
          ctx.fillRect(v.x - 22, v.y - 10, 44, 10);
          ctx.strokeRect(v.x - 22, v.y - 10, 44, 10);
        }

        // Walls, Deck Floor Slabs & Locked/Unlocked Blast Doors
        for (const w of STATION_WALLS) {
          const isHorizontal = w.w > w.h;
          if (w.doorId === 'wing_b') {
            ctx.fillStyle = wingBOpen ? 'rgba(56, 189, 248, 0.14)' : 'rgba(245, 158, 11, 0.72)';
            ctx.strokeStyle = wingBOpen ? '#38bdf8' : '#fbbf24';
            ctx.lineWidth = 3;
            ctx.fillRect(w.x + 18, w.y, 24, w.h);
            ctx.strokeRect(w.x + 18, w.y, 24, w.h);
            ctx.font = '700 11px Oxanium, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#ffffff';
            ctx.fillText(wingBOpen ? 'OPEN' : `${WING_B_CLUES_REQUIRED} CLUES`, w.x + w.w / 2, w.y + w.h / 2 + 4);
            continue;
          }
          if (w.doorId === 'airlock') {
            ctx.fillStyle = airlockOpen ? 'rgba(52, 211, 153, 0.14)' : 'rgba(244, 63, 94, 0.76)';
            ctx.strokeStyle = airlockOpen ? '#34d399' : '#fb7185';
            ctx.lineWidth = 3;
            if (isHorizontal) {
              ctx.fillRect(w.x, w.y + 10, w.w, 24);
              ctx.strokeRect(w.x, w.y + 10, w.w, 24);
            } else {
              ctx.fillRect(w.x + 18, w.y, 24, w.h);
              ctx.strokeRect(w.x + 18, w.y, 24, w.h);
            }
            ctx.font = '700 11px Oxanium, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#ffffff';
            ctx.fillText(airlockOpen ? 'OPEN' : `${totalClues} CLUES`, w.x + w.w / 2, w.y + w.h / 2 + 4);
            continue;
          }

          ctx.fillStyle = '#09111e';
          ctx.fillRect(w.x, w.y, w.w, w.h);
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 2;
          ctx.strokeRect(w.x, w.y, w.w, w.h);
          if (isHorizontal && w.y >= 460) {
            ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
            ctx.fillRect(w.x, w.y, w.w, 4);
          }
        }

        // Vertical Inter-Deck Ladder Shafts (drawn over open floor gaps)
        for (const lad of STATION_LADDERS) {
          const maxB = lad.airlockGated && !airlockOpen ? DECK2_FLOOR : lad.bottomY;
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(lad.x - 16, lad.topY);
          ctx.lineTo(lad.x - 16, maxB);
          ctx.moveTo(lad.x + 16, lad.topY);
          ctx.lineTo(lad.x + 16, maxB);
          ctx.stroke();

          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 2;
          for (let ry = lad.topY + 18; ry < maxB - 8; ry += 26) {
            ctx.beginPath();
            ctx.moveTo(lad.x - 16, ry);
            ctx.lineTo(lad.x + 16, ry);
            ctx.stroke();
          }

          // Retractable shaft top grate hints at y=460 & y=940
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
          ctx.lineWidth = 3;
          [DECK1_FLOOR, DECK2_FLOOR].forEach((gy) => {
            if (gy <= maxB) {
              ctx.beginPath();
              ctx.moveTo(lad.x - 42, gy);
              ctx.lineTo(lad.x + 42, gy);
              ctx.stroke();
            }
          });
        }

        if (st) {
          // Clues inside Rooms (pedestal + pulsing terminal)
          for (const clue of st.escapeClues) {
            if (clue.collected) continue;
            const pulse = 20 + Math.sin(nowMs * 0.007) * 4;
            ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
            ctx.beginPath();
            ctx.arc(clue.x, clue.y, pulse, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#fde047';
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 2.5;
            ctx.fillRect(clue.x - 14, clue.y - 12, 28, 22);
            ctx.strokeRect(clue.x - 14, clue.y - 12, 28, 22);

            if (clue.scanProgress > 0) {
              ctx.strokeStyle = '#34d399';
              ctx.lineWidth = 4;
              ctx.beginPath();
              ctx.arc(clue.x, clue.y, 28, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clue.scanProgress);
              ctx.stroke();
            }

            ctx.font = '700 11px Oxanium, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#fef08a';
            ctx.fillText(clue.label, clue.x, clue.y - 22);
          }

          // Station Grounded Obstacles & Sabotage Traps
          for (const hz of st.stationHazards) {
            drawStationHazard2D(ctx, hz, nowMs * 0.001);
          }

          // Graphic Power-Ups (pulsing halo on strategic placements)
          for (const pk of st.pickups) {
            if (pk.visible === false) continue;
            if (pk.strategic) {
              const pulse = 18 + Math.sin(nowMs * 0.006) * 5;
              ctx.save();
              ctx.strokeStyle =
                pk.kind === 'shield' ? '#22d3ee' : pk.kind === 'rage' ? '#f97316' : pk.kind === 'magnet' ? '#c084fc' : pk.kind === 'slow_mo' ? '#22d3ee' : pk.kind === 'mega_shot' ? '#facc15' : '#34d399';
              ctx.lineWidth = 2.5;
              ctx.globalAlpha = 0.7;
              ctx.beginPath();
              ctx.arc(pk.x, pk.y, pulse, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
            drawPowerUpIcon(ctx, pk.kind, pk.x, pk.y, nowMs * 0.001);
          }

          // Side-View Grounded Imposter Stickmen & Airlock Boss NPC (y = feetY)
          for (const imp of st.enemies) {
            drawStickmanCharacter(ctx, {
              x: imp.x,
              y: imp.y,
              facing: imp.facing,
              pose: imp.pose,
              animTime: st.elapsed + imp.x * 0.01,
              actionProgress: imp.actionDuration > 0 ? 1 - imp.actionTimer / imp.actionDuration : 0,
              scale: imp.isBoss ? 1.32 : 0.96,
              isLofiYeti: false,
              imposterVisor: true,
              bossAura: Boolean(imp.isBoss),
              customStroke: imp.stroke || '#ef4444',
              customAccent: imp.accent || '#fb7185',
              hp: imp.hp,
              maxHp: imp.maxHp,
              label: nowMs < imp.stunnedUntil ? 'STUNNED!' : imp.name,
              flashHit: imp.flashTimer > 0,
              weapon: imp.isBoss ? 'blaster' : 'sword',
            });
          }

          // Grounded Player Lofi Yeti Stickman (y = feetY)
          const p = st.player;
          drawStickmanCharacter(ctx, {
            x: p.x,
            y: p.y,
            facing: p.facing,
            pose: p.pose,
            landingImpact: 1 - (p.landingTimer ?? 0) / getTwoDConfig(st.mode).presentation.landingSeconds,
            runPhase: p.runPhase,
            squashX: p.squashX ?? 1,
            squashY: p.squashY ?? 1,
            animTime: st.elapsed,
            actionProgress: p.actionDuration > 0 ? 1 - p.actionTimer / p.actionDuration : 0,
            scale: 1.04,
            isLofiYeti: true,
            characterId: activeCharacterId,
            colorwayId: selectedColorway,
            customColors: activeCustomColors,
            hatId: yeti?.equipped.hat || 'hat_goggles',
            scarfId: yeti?.equipped.scarf || 'scarf_lofi',
            outfitId: activeOutfitId,
            shielded: nowMs < p.shieldUntil,
            raged: nowMs < p.rageUntil,
            hp: p.hp,
            maxHp: p.maxHp,
            label: playerName,
            flashHit: p.flashTimer > 0,
            weapon: 'scanner',
          });
          // Dynamic 2D glow halo for active special abilities (decoy clones + chain laser)
          decoyClones2DRef.current = decoyClones2DRef.current.filter((d) => nowMs < d.expiresAt);
          for (const dc of decoyClones2DRef.current) {
            ctx.save();
            ctx.globalAlpha = 0.52;
            drawStickmanCharacter(ctx, {
              x: dc.x,
              y: dc.y,
              facing: p.facing,
              pose: 'idle',
              animTime: st.elapsed * 2,
              scale: 0.94,
              isLofiYeti: true,
              characterId: activeCharacterId,
              colorwayId: selectedColorway,
              customColors: { accentHex: '#e879f9', furHex: '#a855f7' },
              hp: 1,
              maxHp: 1,
            });
            ctx.restore();
          }
          chainLaser2DRef.current = chainLaser2DRef.current.filter((b) => nowMs < b.expiresAt);
          for (const beam of chainLaser2DRef.current) {
            if (beam.points.length < 2) continue;
            ctx.save();
            ctx.strokeStyle = '#00f5ff';
            ctx.shadowColor = '#00f5ff';
            ctx.shadowBlur = 16;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(beam.points[0].x, beam.points[0].y);
            for (let i = 1; i < beam.points.length; i++) {
              ctx.lineTo(beam.points[i].x, beam.points[i].y);
            }
            ctx.stroke();
            ctx.restore();
          }

          // Directional Radar Beacon Arrow toward nearest Clue OR Airlock Shuttle
          if (nowMs < st.radarPingUntil || airlockOpen) {
            const target = airlockOpen
              ? { x: podX, y: podY - 40, color: '#34d399' }
              : (() => {
                  let best: EscapeClue | null = null;
                  let bestD = Infinity;
                  for (const c of st.escapeClues) {
                    if (c.collected) continue;
                    const d = Math.hypot(c.x - p.x, c.y - (p.y - 34));
                    if (d < bestD) {
                      bestD = d;
                      best = c;
                    }
                  }
                  return best ? { x: best.x, y: best.y, color: '#fde047' } : null;
                })();
            if (target) {
              const ang = Math.atan2(target.y - (p.y - 38), target.x - p.x);
              const ax = p.x + Math.cos(ang) * 76;
              const ay = p.y - 38 + Math.sin(ang) * 76;
              ctx.save();
              ctx.translate(ax, ay);
              ctx.rotate(ang);
              ctx.fillStyle = target.color;
              ctx.beginPath();
              ctx.moveTo(14, 0);
              ctx.lineTo(-8, -8);
              ctx.lineTo(-4, 0);
              ctx.lineTo(-8, 8);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }
          }

          // Projectiles & Particles in Station World Space
          for (const pr of st.projectiles) {
            ctx.fillStyle = pr.color;
            ctx.beginPath();
            ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
          for (const pt of st.particles) {
            ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        } else {
          // Menu preview actor standing on Deck 2 floor
          drawStickmanCharacter(ctx, {
            x: 930,
            y: DECK2_FLOOR,
            facing: 1,
            pose: 'run',
            animTime: nowMs * 0.001,
            isLofiYeti: true,
            characterId: activeCharacterId,
            colorwayId: selectedColorway,
            customColors: activeCustomColors,
            hatId: yeti?.equipped.hat || 'hat_goggles',
            scarfId: yeti?.equipped.scarf || 'scarf_lofi',
            outfitId: activeOutfitId,
            hp: 100,
            maxHp: 100,
            label: playerName,
            scale: 1.05,
            weapon: 'scanner',
          });
        }

        ctx.restore();

        // === SIDE-VIEW CUTAWAY MINI-MAP ===
        if (st) {
          const compactMm = overlayTouchModeRef.current;
          const mmW = compactMm ? 176 : 220;
          const mmH = compactMm ? 106 : 132;
          const mmX = CANVAS_W - mmW - 14;
          const mmY = compactMm ? 74 : CANVAS_H - mmH - 16;
          const sx = mmW / STATION_W;
          const sy = mmH / STATION_H;

          ctx.save();
          ctx.fillStyle = 'rgba(4, 12, 24, 0.88)';
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(mmX, mmY, mmW, mmH, 10);
          ctx.fill();
          ctx.stroke();

          for (const r of STATION_ROOMS) {
            ctx.fillStyle = 'rgba(30, 58, 95, 0.55)';
            ctx.strokeStyle = r.accent;
            ctx.lineWidth = 1;
            ctx.fillRect(mmX + r.x * sx, mmY + r.y * sy, r.w * sx, r.h * sy);
            ctx.strokeRect(mmX + r.x * sx, mmY + r.y * sy, r.w * sx, r.h * sy);
          }
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.6)';
          ctx.lineWidth = 1.4;
          for (const lad of STATION_LADDERS) {
            ctx.beginPath();
            ctx.moveTo(mmX + lad.x * sx, mmY + lad.topY * sy);
            ctx.lineTo(mmX + lad.x * sx, mmY + (lad.airlockGated && !airlockOpen ? DECK2_FLOOR : lad.bottomY) * sy);
            ctx.stroke();
          }
          for (const c of st.escapeClues) {
            if (c.collected) continue;
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.arc(mmX + c.x * sx, mmY + c.y * sy, 3.5, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = airlockOpen ? '#34d399' : '#64748b';
          ctx.beginPath();
          ctx.arc(mmX + AIRLOCK_POD_X * sx, mmY + (AIRLOCK_POD_Y - 25) * sy, 4.5, 0, Math.PI * 2);
          ctx.fill();

          for (const imp of st.enemies) {
            if (Math.hypot(imp.x - st.player.x, imp.y - st.player.y) < 580) {
              ctx.fillStyle = '#ef4444';
              ctx.beginPath();
              ctx.arc(mmX + imp.x * sx, mmY + (imp.y - 24) * sy, 3.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(mmX + st.player.x * sx, mmY + (st.player.y - 24) * sy, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else {
        // === SIDE-SCROLLING BACKDROP (Killer Bean Raid & Glacier Run) ===
        const sky = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
        sky.addColorStop(0, pal.skyTop);
        sky.addColorStop(1, pal.skyBot);
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

        const camX = st ? st.cameraX : 0;
        const scrollRef = st ? (mode === 'stickman_run' ? st.runnerScroll : camX) : nowMs * 0.04;

        ctx.save();
        ctx.strokeStyle = pal.accent;
        ctx.globalAlpha = 0.16;
        ctx.lineWidth = 34;
        ctx.beginPath();
        ctx.moveTo(0, 120);
        for (let x = 0; x <= CANVAS_W; x += 80) {
          ctx.lineTo(x, 115 + Math.sin((x + scrollRef * 0.15) * 0.008) * 38);
        }
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = pal.ridgeFar;
        ctx.beginPath();
        ctx.moveTo(0, CANVAS_H);
        for (let x = 0; x <= CANVAS_W + 120; x += 140) {
          const h = 230 + Math.sin((x + scrollRef * 0.18) * 0.011 + 1.4) * 60;
          ctx.lineTo(x, h);
        }
        ctx.lineTo(CANVAS_W, CANVAS_H);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = pal.ridgeNear;
        ctx.beginPath();
        ctx.moveTo(0, CANVAS_H);
        for (let x = 0; x <= CANVAS_W + 100; x += 110) {
          const h = 320 + Math.cos((x + scrollRef * 0.35) * 0.014) * 52;
          ctx.lineTo(x, h);
        }
        ctx.lineTo(CANVAS_W, CANVAS_H);
        ctx.closePath();
        ctx.fill();

        if (st) {
          ctx.fillStyle = pal.particle;
          for (const fl of st.ambientFlakes) {
            ctx.globalAlpha = 0.45;
            ctx.beginPath();
            ctx.arc(fl.x, fl.y, fl.s, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }

        if (mode === 'stickman_wrestling') {
          // Parallax Skyline Towers & Syndicate Compound Buildings
          drawRaidParallaxBuildings(ctx, camX, CANVAS_W, RAID_FLOOR, pal.accent, nowMs * 0.001);

          ctx.save();
          ctx.translate(-camX, 0);

          // Warehouse Steel Columns & Spotlights
          const endX = st ? st.levelEndX : 4150;
          for (let bx = 240; bx < endX; bx += 360) {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
            ctx.fillRect(bx, 60, 26, RAID_FLOOR - 60);
            ctx.fillStyle = 'rgba(251, 191, 36, 0.07)';
            ctx.beginPath();
            ctx.moveTo(bx + 13, 80);
            ctx.lineTo(bx - 80, RAID_FLOOR);
            ctx.lineTo(bx + 106, RAID_FLOOR);
            ctx.closePath();
            ctx.fill();
          }

          // Compound Floor
          ctx.fillStyle = pal.floorFill;
          ctx.fillRect(0, RAID_FLOOR, endX + 400, CANVAS_H - RAID_FLOOR);
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(0, RAID_FLOOR, endX + 400, 6);

          if (st) {
            // Elevated Steel Catwalks with Truss Supports & Shipping Containers
            drawRaidPlatformSupports(ctx, st.raidPlatforms, RAID_FLOOR, pal.floorTrim);

            // Dropped Raid Obstacles (Laser Barriers, Airdrop Crates, Cryo Mines)
            for (const obs of st.raidObstacles) {
              drawRaidObstacle2D(ctx, obs, nowMs * 0.001);
            }

            // Explosive Barrels
            for (const br of st.raidBarrels) {
              ctx.fillStyle = '#dc2626';
              ctx.strokeStyle = '#fca5a5';
              ctx.lineWidth = 2.5;
              ctx.fillRect(br.x - 16, br.y - 48, 32, 48);
              ctx.strokeRect(br.x - 16, br.y - 48, 32, 48);
              ctx.fillStyle = '#facc15';
              ctx.fillRect(br.x - 16, br.y - 28, 32, 9);
            }

            // Armored Extraction Gatehouse Building
            const bossAlive = st.enemies.some((e) => e.isBoss);
            drawExtractionBunker(ctx, endX, RAID_FLOOR, bossAlive, nowMs * 0.001);

            for (const pk of st.pickups) {
            if (pk.visible === false) continue;
            if (pk.strategic) {
              const pulse = 18 + Math.sin(nowMs * 0.006) * 5;
              ctx.save();
              ctx.strokeStyle =
                pk.kind === 'shield' ? '#22d3ee' : pk.kind === 'rage' ? '#f97316' : pk.kind === 'magnet' ? '#c084fc' : pk.kind === 'slow_mo' ? '#22d3ee' : pk.kind === 'mega_shot' ? '#facc15' : '#34d399';
              ctx.lineWidth = 2.5;
              ctx.globalAlpha = 0.72;
              ctx.beginPath();
              ctx.arc(pk.x, pk.y, pulse, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
              drawPowerUpIcon(ctx, pk.kind, pk.x, pk.y, nowMs * 0.001);
            }

            for (const e of st.enemies) {
              // Attack wind-up telegraph ring & notice indicator
              if ((e.windupTimer ?? 0) > 0) {
                const pulseR = 28 + Math.sin(nowMs * 0.025) * 6;
                ctx.save();
                ctx.strokeStyle = e.isBoss ? '#facc15' : e.stroke || '#fb7185';
                ctx.lineWidth = e.isBoss ? 3.5 : 2.5;
                ctx.globalAlpha = 0.85;
                ctx.beginPath();
                ctx.arc(e.x, e.y - 44, pulseR, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
              } else if (e.aiState === 'notice') {
                ctx.save();
                ctx.font = 'bold 18px system-ui, sans-serif';
                ctx.fillStyle = '#fbbf24';
                ctx.textAlign = 'center';
                ctx.fillText('!', e.x, e.y - 98);
                ctx.restore();
              }
              drawStickmanCharacter(ctx, {
                x: e.x,
                y: e.y,
                facing: e.facing,
                pose: e.pose,
                animTime: st.elapsed + e.x * 0.01,
                actionProgress: e.actionDuration > 0 ? 1 - e.actionTimer / e.actionDuration : 0,
                scale: e.isBoss ? 1.38 : 1.08,
                isLofiYeti: false,
                bossAura: Boolean(e.isBoss),
                shielded: Boolean(e.isBoss && e.bossState === 'guard'),
                customStroke: e.stroke || '#fb7185',
                customAccent: e.accent || '#facc15',
                hp: e.hp,
                maxHp: e.maxHp,
                label: e.name,
                flashHit: e.flashTimer > 0,
                weapon: 'pistols',
              });
            }

            const p = st.player;
            drawStickmanCharacter(ctx, {
              x: p.x,
              y: p.y,
              facing: p.facing,
              pose: p.pose,
              landingImpact: 1 - (p.landingTimer ?? 0) / getTwoDConfig(st.mode).presentation.landingSeconds,
              runPhase: p.runPhase,
              squashX: p.squashX ?? 1,
              squashY: p.squashY ?? 1,
              animTime: st.elapsed,
              actionProgress: p.actionDuration > 0 ? 1 - p.actionTimer / p.actionDuration : 0,
              scale: 1.18,
              isLofiYeti: true,
              characterId: activeCharacterId,
              colorwayId: selectedColorway,
              customColors: activeCustomColors,
              hatId: yeti?.equipped.hat || 'hat_goggles',
              scarfId: yeti?.equipped.scarf || 'scarf_lofi',
              outfitId: activeOutfitId,
              shielded: nowMs < p.shieldUntil,
              raged: nowMs < p.rageUntil,
              finisherReady: p.finisher >= 100,
              hp: p.hp,
              maxHp: p.maxHp,
              label: playerName,
              flashHit: p.flashTimer > 0,
              weapon: 'pistols',
            });

            for (const pr of st.projectiles) {
              ctx.fillStyle = pr.color;
              ctx.beginPath();
              ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 2;
              ctx.stroke();
            }

            for (const pt of st.particles) {
              ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
              ctx.fillStyle = pt.color;
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.globalAlpha = 1;
          } else {
            drawStickmanCharacter(ctx, {
              x: 380,
              y: RAID_FLOOR,
              facing: 1,
              pose: 'idle',
              animTime: nowMs * 0.001,
              isLofiYeti: true,
              characterId: activeCharacterId,
              colorwayId: selectedColorway,
              customColors: activeCustomColors,
              hatId: yeti?.equipped.hat || 'hat_goggles',
              scarfId: yeti?.equipped.scarf || 'scarf_lofi',
              outfitId: activeOutfitId,
              hp: 100,
              maxHp: 100,
              label: playerName,
              scale: 1.24,
              weapon: 'pistols',
            });
          }

          ctx.restore();
        } else if (mode === 'stickman_run' && st) {
          drawArcticOutpostParallax(ctx, scrollRef, CANVAS_W, 412, pal.accent, nowMs * 0.001);
          drawRunnerPlatformFoundations(ctx, st.runnerPlatforms, CANVAS_H, pal.floorFill, pal.floorTrim);
          for (const hz of st.runnerHazards) {
            drawRunnerHazard2D(ctx, hz, nowMs * 0.001);
          }

          for (const pk of st.pickups) {
            if (pk.visible === false) continue;
            if (pk.strategic) {
              const pulse = 18 + Math.sin(nowMs * 0.006) * 5;
              ctx.save();
              ctx.strokeStyle =
                pk.kind === 'shield' ? '#22d3ee' : pk.kind === 'rage' ? '#f97316' : pk.kind === 'magnet' ? '#c084fc' : pk.kind === 'slow_mo' ? '#22d3ee' : pk.kind === 'mega_shot' ? '#facc15' : '#34d399';
              ctx.lineWidth = 2.5;
              ctx.globalAlpha = 0.72;
              ctx.beginPath();
              ctx.arc(pk.x, pk.y, pulse, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
            drawPowerUpIcon(ctx, pk.kind, pk.x, pk.y, nowMs * 0.001);
          }

          for (const b of st.enemies) {
            drawStickmanCharacter(ctx, {
              x: b.x,
              y: b.y,
              facing: -1,
              pose: b.pose,
              animTime: st.elapsed,
              actionProgress: b.actionDuration > 0 ? 1 - b.actionTimer / b.actionDuration : 0,
              scale: 1.38,
              isLofiYeti: false,
              bossAura: true,
              customStroke: b.stroke || '#f43f5e',
              customAccent: b.accent || '#fbbf24',
              hp: b.hp,
              maxHp: b.maxHp,
              label: b.name,
              flashHit: b.flashTimer > 0,
              weapon: 'blaster',
            });
          }

          const p = st.player;
          drawStickmanCharacter(ctx, {
            x: p.x,
            y: p.y,
            facing: p.facing,
            pose: p.pose,
            landingImpact: 1 - (p.landingTimer ?? 0) / getTwoDConfig(st.mode).presentation.landingSeconds,
            runPhase: p.runPhase,
            squashX: p.squashX ?? 1,
            squashY: p.squashY ?? 1,
            animTime: st.elapsed,
            actionProgress: p.actionDuration > 0 ? 1 - p.actionTimer / p.actionDuration : 0,
            scale: 1.18,
            isLofiYeti: true,
            characterId: activeCharacterId,
            colorwayId: selectedColorway,
            customColors: activeCustomColors,
            hatId: yeti?.equipped.hat || 'hat_goggles',
            scarfId: yeti?.equipped.scarf || 'scarf_lofi',
            outfitId: activeOutfitId,
            shielded: nowMs < p.shieldUntil,
            raged: nowMs < p.rageUntil,
            hp: p.hp,
            maxHp: p.maxHp,
            label: playerName,
            flashHit: p.flashTimer > 0,
            weapon: 'blaster',
          });

          for (const pr of st.projectiles) {
            ctx.fillStyle = pr.color;
            ctx.beginPath();
            ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          for (const pt of st.particles) {
            ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      }

      if (st && st.banner && nowMs < st.banner.until) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.font = '700 26px "Pixel Forge", Oxanium, sans-serif';
        ctx.fillStyle = '#040c18';
        ctx.fillText(st.banner.text, CANVAS_W / 2 + 2, 146);
        ctx.fillStyle = st.banner.color;
        ctx.fillText(st.banner.text, CANVAS_W / 2, 144);
        if (st.banner.subtext) {
          ctx.font = '600 14px Oxanium, sans-serif';
          ctx.fillStyle = '#e2e8f0';
          ctx.fillText(st.banner.subtext, CANVAS_W / 2, 172);
        }
        ctx.restore();
      }

      ctx.restore();
    };

    const loop = (ts: number) => {
      const dt = Math.min(0.04, (ts - lastTs) / 1000);
      lastTs = ts;

      stepPhysics(dt);
      drawScene(ts);

      hudSyncAcc += dt;
      if (hudSyncAcc >= 0.08 && stateRef.current) {
        hudSyncAcc = 0;
        const st = stateRef.current;
        const p = st.player;
        const now = performance.now();
        const boss = st.enemies.find((e) => e.isBoss);
        const cluesFound = st.escapeClues.filter((c) => c.collected).length;
        const cluesTotal = st.escapeClues.length;
        const room = getStationRoomAt(p.x, p.y).name;
        const nearClue = st.escapeClues.find(
          (c) => !c.collected && Math.hypot(c.x - p.x, c.y - (p.y - 34)) < 85
        );

        setHud({
          hp: Math.round(p.hp),
          maxHp: p.maxHp,
          finisher: Math.round(p.finisher),
          stamina: Math.round(p.stamina),
          enemyHp: boss ? Math.round(boss.hp) : 0,
          enemyMaxHp: boss ? boss.maxHp : 100,
          enemyName: boss?.name || '',
          score: Math.round(st.score),
          drops: st.drops,
          gems: st.gems,
          combo: st.combo,
          waveOrBout: st.waveOrBout,
          timeLeft: Math.ceil(st.timeLeft),
          shieldLeft: Math.max(0, Math.ceil((p.shieldUntil - now) / 1000)),
          rageLeft: Math.max(0, Math.ceil((p.rageUntil - now) / 1000)),
          magnetLeft: Math.max(0, Math.ceil((p.magnetUntil - now) / 1000)),
          slowMoLeft: Math.max(0, Math.ceil((st.slowMoUntil - now) / 1000)),
          storedSpecial: st.storedSpecial,
          cluesFound,
          cluesTotal,
          currentRoom: room,
          wingBOpen: cluesFound >= WING_B_CLUES_REQUIRED,
          airlockOpen: cluesTotal > 0 && cluesFound >= cluesTotal,
          exitProgress: Math.min(100, Math.max(0, Math.round((p.x / Math.max(1, st.levelEndX)) * 100))),
          nearClueLabel: nearClue?.label || '',
          slowMoActive: now < st.slowMoUntil,
        });
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [activeCharacterId, activeCustomColors, activeOutfitId, collectEscapeClue, finishMatch, playerName, selectedColorway, selectedGameMode, selectedMapId, yeti?.equipped.hat, yeti?.equipped.scarf]);

  const handleClaim = async () => {
    if (!summary || claimStatus !== 'idle') return;
    setClaimStatus('claiming');
    try {
      await onRecordRun(summary);
      setClaimStatus('claimed');
    } catch {
      setClaimStatus('idle');
    }
  };

  const gameSpec = getGameModeSpec(selectedGameMode);
  const mapSpec = getMapSpec(selectedMapId);
  const modes3D = GAME_MODES.filter((g) => g.dimension === '3D');
  const modes2D = GAME_MODES.filter((g) => g.dimension === '2D');

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const hpStateLabel = hud.hp > 50 ? 'STABLE' : hud.hp > 25 ? 'LOW' : 'CRITICAL';
  const enemyHpPct = Math.max(0, Math.min(100, (hud.enemyHp / Math.max(1, hud.enemyMaxHp)) * 100));

  const handleDpadPointer = (e: React.PointerEvent<HTMLDivElement>, active: boolean) => {
    e.preventDefault();
    if (!active) {
      if (dpadPointerIdRef.current === e.pointerId || e.type === 'pointercancel' || e.type === 'lostpointercapture') {
        dpadPointerIdRef.current = null;
        keysRef.current['a'] = false;
        keysRef.current['d'] = false;
        keysRef.current['w'] = false;
        keysRef.current['s'] = false;
        setDpadKnob({ x: 0, y: 0 });
        setDpadDirs({ left: false, right: false, up: false, down: false });
      }
      return;
    }

    if (e.type === 'pointerdown') {
      dpadPointerIdRef.current = e.pointerId;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure
      }
    } else if (dpadPointerIdRef.current !== e.pointerId) {
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const radius = Math.max(24, rect.width * 0.42);
    const rawX = (e.clientX - (rect.left + rect.width * 0.5)) / radius;
    const rawY = (e.clientY - (rect.top + rect.height * 0.5)) / radius;
    const mag = Math.hypot(rawX, rawY);
    const clampedX = mag > 1 ? rawX / mag : rawX;
    const clampedY = mag > 1 ? rawY / mag : rawY;

    const left = rawX < -0.22;
    const right = rawX > 0.22;
    const up = selectedGameMode === 'stickman_brawl' && rawY < -0.32;
    const down = rawY > (selectedGameMode === 'stickman_brawl' ? 0.32 : 0.44);

    keysRef.current['a'] = left;
    keysRef.current['d'] = right;
    keysRef.current['w'] = up;
    keysRef.current['s'] = down;
    setDpadKnob({ x: clampedX, y: clampedY });
    setDpadDirs({ left, right, up, down });
  };

  const renderTouchControls = (overlayMode: boolean) => {
    const padSize = overlayMode ? 'h-[116px] w-[116px]' : 'h-[132px] w-[132px]';
    const isBrawl = selectedGameMode === 'stickman_brawl';
    const isRun = selectedGameMode === 'stickman_run';
    const megaReady = hud.finisher >= 100;

    return (
      <div
        className={
          overlayMode
            ? 'pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between gap-2 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.7rem,env(safe-area-inset-bottom))] select-none mobile-game-lock'
            : 'rounded-2xl border border-sky-500/25 bg-gradient-to-b from-[#0b1a30] to-[#06101e] p-3 shadow-xl select-none touch-none mobile-game-lock'
        }
        onContextMenu={(e) => e.preventDefault()}
      >
        <div
          className={`${
            overlayMode
              ? 'flex w-full items-end justify-between gap-2'
              : 'flex items-center justify-between gap-3'
          } ${mobilePrefs.swapHands ? 'flex-row-reverse' : ''}`}
        >
          {/* LEFT THUMB ZONE: Virtual Joystick */}
          <div className="pointer-events-auto flex flex-col items-center gap-1 opacity-85">
            <div
              role="application"
              aria-label={isBrawl ? '4-way movement and ladder joystick' : 'Movement joystick'}
              onPointerDown={(e) => handleDpadPointer(e, true)}
              onPointerMove={(e) => handleDpadPointer(e, true)}
              onPointerUp={(e) => handleDpadPointer(e, false)}
              onPointerCancel={(e) => handleDpadPointer(e, false)}
              onLostPointerCapture={(e) => handleDpadPointer(e, false)}
              className={`relative ${padSize} rounded-full border-2 border-sky-400/45 bg-[#061224]/60 backdrop-blur-[2px] shadow-[inset_0_2px_12px_rgba(2,8,23,0.85)] touch-none cursor-pointer`}
            >
              <div className="pointer-events-none absolute inset-2.5 rounded-full border border-sky-300/15" />
              {isBrawl && (
                <ArrowUp
                  className={`pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 h-3.5 w-3.5 transition-colors ${
                    dpadDirs.up ? 'text-sky-300' : 'text-slate-400/80'
                  }`}
                />
              )}
              <ArrowLeft
                className={`pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 transition-colors ${
                  dpadDirs.left ? 'text-sky-300' : 'text-slate-400/80'
                }`}
              />
              <ArrowRight
                className={`pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 transition-colors ${
                  dpadDirs.right ? 'text-sky-300' : 'text-slate-400/80'
                }`}
              />
              <ArrowDown
                className={`pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 h-3.5 w-3.5 transition-colors ${
                  dpadDirs.down ? 'text-sky-300' : 'text-slate-400/80'
                }`}
              />
              <div
                className="pointer-events-none absolute left-1/2 top-1/2 h-12 w-12 -ml-6 -mt-6 rounded-full border-2 border-sky-300/85 bg-gradient-to-b from-sky-400/50 to-sky-600/35 shadow-[0_0_16px_rgba(56,189,248,0.45)] transition-transform duration-75"
                style={{
                  transform: `translate3d(${dpadKnob.x * 26}px, ${dpadKnob.y * 26}px, 0)`,
                }}
              />
            </div>
          </div>

          {/* RIGHT THUMB ZONE: Circular Multi-Touch Action Buttons */}
          <div className="pointer-events-auto flex flex-col items-end gap-2 touch-none">
            {/* Contextual Scan Clue trigger in Room Escape */}
            {isBrawl && hud.nearClueLabel && (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  triggerAction('interact');
                }}
                className="flex min-h-[44px] items-center justify-center rounded-full border-2 border-amber-200 bg-amber-400/90 px-4 text-xs font-bold text-slate-950 shadow-[0_0_18px_rgba(251,191,36,0.5)] active:scale-95 touch-none cursor-pointer"
              >
                Scan Clue
              </button>
            )}

            {hud.storedSpecial && (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  triggerAction('powerup');
                }}
                className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-amber-300 bg-amber-400/90 px-3 text-[11px] font-bold uppercase text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.45)] active:scale-95 touch-none cursor-pointer"
              >
                <Zap className="h-3.5 w-3.5" />
                Use {hud.storedSpecial === 'slow_mo' ? 'Slow-Mo' : 'Mega-Shot'} · Q
              </button>
            )}

            {/* Top Arc: Spin Kick (K), Slow-Mo Dive (Space), Mega-Shot (L) */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label={isBrawl ? 'Taser' : isRun ? 'Heavy Shot' : 'Spin Kick'}
                onPointerDown={(e) => {
                  e.preventDefault();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // noop
                  }
                  triggerAction('heavy');
                }}
                className="flex h-12 w-12 flex-col items-center justify-center rounded-full border-2 border-amber-400/65 bg-[#08162a]/70 text-[10px] font-bold leading-tight text-amber-200 backdrop-blur-[2px] active:scale-90 active:bg-amber-400 active:text-slate-950 touch-none cursor-pointer"
              >
                <span>{isBrawl ? 'Stun' : isRun ? 'Heavy' : 'Kick'}</span>
                <span className="text-[8px] opacity-70">K</span>
              </button>

              <button
                type="button"
                aria-label={isBrawl ? 'Sprint Dash' : 'Slow-Mo Dive'}
                onPointerDown={(e) => {
                  e.preventDefault();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // noop
                  }
                  triggerAction('dash');
                }}
                className="flex h-12 w-12 flex-col items-center justify-center rounded-full border-2 border-cyan-400/65 bg-[#08162a]/70 text-[10px] font-bold leading-tight text-cyan-200 backdrop-blur-[2px] active:scale-90 active:bg-cyan-400 active:text-slate-950 touch-none cursor-pointer"
              >
                <span>{isBrawl ? 'Dash' : 'Dive'}</span>
                <span className="text-[8px] opacity-70">SPC</span>
              </button>

              <button
                type="button"
                aria-label="Character special"
                onPointerDown={(e) => {
                  e.preventDefault();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // noop
                  }
                  triggerAction('special');
                }}
                className={`flex h-12 w-12 flex-col items-center justify-center rounded-full border-2 text-[10px] font-bold leading-tight backdrop-blur-[2px] active:scale-90 touch-none cursor-pointer ${
                  megaReady
                    ? 'border-amber-200 bg-amber-400/90 text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.5)]'
                    : 'border-sky-400/40 bg-[#08162a]/70 text-slate-200'
                }`}
              >
                <span>Special</span>
                <span className="text-[8px] opacity-75">L · {hud.finisher}%</span>
              </button>
            </div>

            {/* Bottom Arc: Slide (S), Twin Pistols (J), Jump (W) */}
            <div className="flex items-end gap-2.5">
              <button
                type="button"
                aria-label="Slide"
                onPointerDown={(e) => {
                  e.preventDefault();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // noop
                  }
                  keysRef.current['s'] = true;
                }}
                onPointerUp={() => {
                  keysRef.current['s'] = false;
                }}
                onPointerCancel={() => {
                  keysRef.current['s'] = false;
                }}
                onLostPointerCapture={() => {
                  keysRef.current['s'] = false;
                }}
                className="flex h-12 w-12 flex-col items-center justify-center rounded-full border-2 border-sky-400/60 bg-[#08162a]/72 text-[10px] font-bold leading-tight text-sky-100 backdrop-blur-[2px] active:scale-90 active:bg-sky-400 active:text-slate-950 touch-none cursor-pointer"
              >
                <span>Slide</span>
                <span className="text-[8px] opacity-70">S</span>
              </button>

              <button
                type="button"
                aria-label={isBrawl ? 'Zap or Clue' : isRun ? 'Blast' : 'Twin Pistols'}
                onPointerDown={(e) => {
                  e.preventDefault();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // noop
                  }
                  holdActionsRef.current.jab = true;
                  triggerAction('jab');
                }}
                onPointerUp={() => {
                  holdActionsRef.current.jab = false;
                }}
                onPointerCancel={() => {
                  holdActionsRef.current.jab = false;
                }}
                onLostPointerCapture={() => {
                  holdActionsRef.current.jab = false;
                }}
                className="flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-sky-300/80 bg-sky-500/35 text-[10px] font-bold leading-tight text-white shadow-[0_0_16px_rgba(56,189,248,0.3)] backdrop-blur-[2px] active:scale-90 active:bg-sky-400 active:text-slate-950 touch-none cursor-pointer"
              >
                <span>{isBrawl ? 'Zap' : isRun ? 'Blast' : 'Fire'}</span>
                <span className="text-[8px] opacity-80">J</span>
              </button>

              <button
                type="button"
                aria-label="Jump"
                onPointerDown={(e) => {
                  e.preventDefault();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // noop
                  }
                  triggerAction('jump');
                }}
                onPointerUp={() => releaseJumpCut()}
                onPointerCancel={() => releaseJumpCut()}
                onLostPointerCapture={() => releaseJumpCut()}
                className="flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 border-emerald-300/80 bg-emerald-500/35 text-[11px] font-bold leading-tight text-white shadow-[0_0_18px_rgba(52,211,153,0.32)] backdrop-blur-[2px] active:scale-90 active:bg-emerald-400 active:text-slate-950 touch-none cursor-pointer"
              >
                <ArrowUp className="h-4 w-4 -mb-0.5" />
                <span>Jump</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className={
        isTheaterFullscreen
          ? 'fixed inset-0 z-50 flex flex-col justify-between bg-[#040c18] overflow-hidden mobile-game-lock'
          : isMobileInGame
          ? 'flex-1 min-h-0 flex flex-col overflow-hidden bg-[#040c18] mobile-game-lock'
          : 'space-y-3 sm:space-y-4'
      }
    >
      {/* === DEDICATED MOBILE STATUS STRIP ABOVE CANVAS (hidden when using clean mobile in-game overlay) === */}
      {dockControlsBelow && phase !== 'MENU' && !isMobileInGame && (
        <div className="space-y-1.5">
          <div className="arcade-hud rounded-xl px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="min-w-[104px] max-w-[155px] flex-1 space-y-1">
                <div className="flex items-center justify-between gap-1 text-[11px] font-bold tabular-nums">
                  <span className="inline-flex items-center gap-1 text-sky-200 truncate">
                    <Heart className="h-3 w-3 text-rose-400 fill-rose-400 shrink-0" />
                    {hud.hp}
                  </span>
                  <span className="text-[10px] text-amber-300 whitespace-nowrap">
                    {selectedGameMode === 'stickman_wrestling'
                      ? `STG ${hud.waveOrBout}/3 · ${hud.exitProgress}%`
                      : selectedGameMode === 'stickman_brawl'
                      ? `CLUE ${hud.cluesFound}/${hud.cluesTotal}`
                      : `LVL ${hud.waveOrBout}/3`}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-950 border border-white/15">
                  <div
                    className={`h-full transition-all duration-150 ${
                      hpPct > 50 ? 'bg-emerald-400' : hpPct > 25 ? 'bg-amber-400' : 'bg-rose-500'
                    }`}
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 text-[11px] font-mono font-bold tabular-nums shrink-0">
                <span className="text-white">{formatTime(hud.timeLeft)}</span>
                <span className="text-sky-300">{hud.score}</span>
                <span className="inline-flex items-center gap-0.5 text-cyan-300">
                  <Droplets className="h-3 w-3" />
                  {hud.drops}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (stateRef.current) stateRef.current.phase = 'MENU';
                  setPhase('MENU');
                }}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-sky-200 active:bg-sky-500 active:text-slate-950 cursor-pointer"
                aria-label="Game Menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!stateRef.current) return;
                  const next = stateRef.current.phase === 'PLAYING' ? 'PAUSED' : 'PLAYING';
                  stateRef.current.phase = next;
                  setPhase(next);
                }}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-white active:bg-sky-500 active:text-slate-950 cursor-pointer"
                aria-label="Pause or resume"
              >
                {phase === 'PAUSED' ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>
              <NpcDebugOverlay compact />
              <button
                type="button"
                onClick={() => {
                  soundEngine.muted = !muted;
                  setMuted(soundEngine.muted);
                }}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 cursor-pointer"
                aria-label="Toggle sound"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => setTogglesOpen(true)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-400/50 bg-sky-500/15 text-sky-200 active:bg-sky-500 active:text-slate-950 cursor-pointer"
                aria-label="Open mobile control toggles"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 cursor-pointer"
                aria-label="Toggle fullscreen"
              >
                {activeFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {(hud.enemyName || (selectedGameMode === 'stickman_brawl' && hud.nearClueLabel)) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#081529]/95 px-2.5 py-1.5 text-[11px] font-bold">
              {hud.enemyName && (
                <div className="flex items-center gap-2 flex-1 min-w-[150px] tabular-nums">
                  <span className="text-rose-300 truncate">{hud.enemyName}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-950">
                    <div
                      className="h-full bg-rose-500 transition-all duration-150"
                      style={{ width: `${enemyHpPct}%` }}
                    />
                  </div>
                </div>
              )}
              {selectedGameMode === 'stickman_brawl' && hud.nearClueLabel && (
                <span className="text-amber-300">
                  Clue ready: {hud.nearClueLabel} (tap Scan Clue)
                </span>
              )}
            </div>
          )}
        </div>
      )}

      <div
        ref={containerRef}
        className={`relative w-full overflow-hidden bg-[#061224] shadow-2xl select-none ${
          activeFullscreen || isMobileInGame
            ? 'flex-1 min-h-0 rounded-none border-0 mobile-game-lock'
            : phase === 'PLAYING'
            ? 'aspect-[16/9] rounded-2xl border border-slate-800'
            : 'min-h-[460px] sm:min-h-0 sm:aspect-[16/9] rounded-2xl border border-slate-800'
        }`}
      >
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          onPointerDown={(e) => {
            if (!isTouchUI || phase !== 'PLAYING' || selectedGameMode !== 'stickman_run') return;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // noop
            }
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
            if (relX < 0.36) {
              canvasSlidePointersRef.current.add(e.pointerId);
              keysRef.current['s'] = true;
            } else {
              canvasJumpPointersRef.current.add(e.pointerId);
              triggerAction('jump');
            }
          }}
          onPointerUp={(e) => {
            if (!isTouchUI || selectedGameMode !== 'stickman_run') return;
            if (canvasSlidePointersRef.current.delete(e.pointerId) && canvasSlidePointersRef.current.size === 0) {
              keysRef.current['s'] = false;
            }
            if (canvasJumpPointersRef.current.delete(e.pointerId)) {
              releaseJumpCut();
            }
          }}
          onPointerCancel={(e) => {
            if (canvasSlidePointersRef.current.delete(e.pointerId) && canvasSlidePointersRef.current.size === 0) {
              keysRef.current['s'] = false;
            }
            if (canvasJumpPointersRef.current.delete(e.pointerId)) {
              releaseJumpCut();
            }
          }}
          onLostPointerCapture={(e) => {
            if (canvasSlidePointersRef.current.delete(e.pointerId) && canvasSlidePointersRef.current.size === 0) {
              keysRef.current['s'] = false;
            }
            if (canvasJumpPointersRef.current.delete(e.pointerId)) {
              releaseJumpCut();
            }
          }}
          className="absolute inset-0 h-full w-full block object-contain touch-none"
        />

        {/* === MOBILE IN-GAME MINIMAL CORNER HUD (single ☰ menu button + compact stats) === */}
        {phase !== 'MENU' && isMobileInGame && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] pt-[max(0.5rem,env(safe-area-inset-top))]">
            <div className="flex items-center gap-2 rounded-xl border border-sky-400/30 bg-[#061224]/75 px-2.5 py-1.5 text-[11px] font-bold tabular-nums">
              {activeLevelRef.current && (
                <>
                  <span className="text-amber-300">{activeLevelRef.current.title}</span>
                  <span className="text-slate-500">·</span>
                </>
              )}
              <Heart className="h-3.5 w-3.5 text-rose-400 fill-rose-400 shrink-0" />
              <span className="text-white">{hud.hp}</span>
              <span className="text-slate-500">·</span>
              <span className="text-sky-300 font-mono">{hud.score}</span>
              <span className="text-slate-500">·</span>
              <span className="text-slate-200 font-mono">{formatTime(hud.timeLeft)}</span>
              {selectedGameMode === 'stickman_brawl' && (
                <>
                  <span className="text-slate-500">·</span>
                  <span className="text-amber-300">{hud.cluesFound}/{hud.cluesTotal}</span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open game menu"
              className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-xl border border-sky-400/45 bg-[#061224]/82 text-white shadow-lg active:bg-sky-500 active:text-slate-950 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        )}

        {/* === MOBILE IN-GAME MENU DRAWER (Home, Toggles, Color, Fullscreen, Resume) === */}
        {mobileMenuOpen && isMobileInGame && (
          <div
            className="fixed inset-0 z-40 flex items-center justify-center bg-[#040B16]/82 backdrop-blur-sm p-[max(1rem,env(safe-area-inset-top))]"
            onClick={() => setMobileMenuOpen(false)}
          >
            <div
              className="w-full max-w-xs arcade-panel rounded-2xl p-4 space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <h3 className="font-display text-lg text-white">{gameSpec.shortLabel}</h3>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-200 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    if (stateRef.current) stateRef.current.phase = 'PLAYING';
                    setPhase('PLAYING');
                  }}
                  className="arcade-btn-primary col-span-2 inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl text-sm font-bold cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Resume
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setTogglesOpen(true);
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 text-xs font-bold text-sky-200 cursor-pointer"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Toggles
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void toggleFullscreen();
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  {activeFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                  {activeFullscreen ? 'Window' : 'Fullscreen'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    initMatchState(selectedGameMode, selectedMapId);
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restart
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void handleExitToLanding();
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  <Home className="h-3.5 w-3.5 text-sky-400" />
                  Home
                </button>
              </div>

              <div className="space-y-1.5 border-t border-slate-800 pt-2.5">
                <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                  <Palette className="h-3.5 w-3.5 text-sky-400" />
                  Color
                </span>
                <div className="grid grid-cols-5 gap-2">
                  {YETI_COLORWAYS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onChangeColorway(c.id)}
                      title={c.name}
                      aria-label={c.name}
                      className={`h-9 w-full rounded-lg border-2 cursor-pointer ${
                        selectedColorway === c.id ? 'border-white scale-105' : 'border-slate-700 opacity-80'
                      }`}
                      style={{ backgroundColor: c.skinHex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* === IN-GAME ARCADE MINI-HUD (Desktop Only) === */}
        {phase !== 'MENU' && !dockControlsBelow && !isMobileInGame && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-2 p-2 sm:p-4 bg-gradient-to-b from-[#040c18]/85 via-[#040c18]/35 to-transparent">
            {/* Left: Player HP & Mode Progress */}
            <div className="pointer-events-auto min-w-[170px] sm:min-w-[225px] arcade-hud px-2.5 sm:px-3 py-1.5 sm:py-2 space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-bold tabular-nums">
                <span className="text-sky-200 inline-flex items-center gap-1 truncate max-w-[100px] sm:max-w-none">
                  <Heart className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-rose-400 fill-rose-400 shrink-0" />
                  {playerName}
                </span>
                <span className="font-mono text-[10px] sm:text-[11px] text-slate-200">
                  {hud.hp}/{hud.maxHp} · {hpStateLabel}
                </span>
              </div>
              <div className="h-2 sm:h-2.5 w-full overflow-hidden rounded-full bg-slate-950 border border-white/15">
                <div
                  className={`h-full transition-all duration-150 ${
                    hpPct > 50 ? 'bg-emerald-400' : hpPct > 25 ? 'bg-amber-400' : 'bg-rose-500'
                  }`}
                  style={{ width: `${hpPct}%` }}
                />
              </div>

              {selectedGameMode === 'stickman_wrestling' ? (
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between text-[10px] font-bold text-amber-300 tabular-nums">
                    <span>STAGE {hud.waveOrBout}/3 · EXIT {hud.exitProgress}%</span>
                    <span>SHOT {hud.finisher}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-950">
                    <div
                      className="h-full bg-amber-400 transition-all duration-150"
                      style={{ width: `${hud.exitProgress}%` }}
                    />
                  </div>
                </div>
              ) : selectedGameMode === 'stickman_brawl' ? (
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between text-[10px] font-bold text-teal-300 tabular-nums">
                    <span>SEC {hud.waveOrBout}/3 · {hud.currentRoom}</span>
                    <span>CLUES {hud.cluesFound}/{hud.cluesTotal}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-950">
                    <div
                      className={`h-full transition-all duration-150 ${
                        hud.airlockOpen ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                      style={{ width: `${(hud.cluesFound / Math.max(1, hud.cluesTotal)) * 100}%` }}
                    />
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-300 tabular-nums">
                  <span>LVL {hud.waveOrBout}/3 · MEGA {hud.finisher}%</span>
                  {hud.combo > 1 && <span className="text-amber-300">{hud.combo}× COMBO</span>}
                </div>
              )}

              {(hud.shieldLeft > 0 || hud.rageLeft > 0 || hud.magnetLeft > 0 || hud.slowMoLeft > 0 || hud.storedSpecial) && (
                <div className="flex flex-wrap gap-x-2 gap-y-1 pt-0.5 text-[10px] font-bold">
                  {hud.shieldLeft > 0 && (
                    <span className={`flex flex-col gap-0.5 text-sky-300 ${hud.shieldLeft <= 2 ? 'animate-pulse text-white' : ''}`}>
                      <span className="inline-flex items-center gap-1"><Shield className="h-3 w-3" /> Shield {hud.shieldLeft}s</span>
                      <span className="h-1 w-full rounded bg-slate-700"><span className="block h-full rounded bg-sky-400" style={{ width: `${Math.min(100, (hud.shieldLeft / getTwoDConfig(selectedGameMode).powerUpDurations.shield) * 100)}%` }} /></span>
                    </span>
                  )}
                  {hud.rageLeft > 0 && (
                    <span className={`flex flex-col gap-0.5 text-orange-300 ${hud.rageLeft <= 2 ? 'animate-pulse text-white' : ''}`}>
                      <span className="inline-flex items-center gap-1"><Flame className="h-3 w-3" /> Rage {hud.rageLeft}s</span>
                      <span className="h-1 w-full rounded bg-slate-700"><span className="block h-full rounded bg-orange-400" style={{ width: `${Math.min(100, (hud.rageLeft / getTwoDConfig(selectedGameMode).powerUpDurations.rage) * 100)}%` }} /></span>
                    </span>
                  )}
                  {hud.magnetLeft > 0 && (
                    <span className={`flex flex-col gap-0.5 text-purple-300 ${hud.magnetLeft <= 2 ? 'animate-pulse text-white' : ''}`}>
                      <span className="inline-flex items-center gap-1"><Zap className="h-3 w-3" /> Magnet {hud.magnetLeft}s</span>
                      <span className="h-1 w-full rounded bg-slate-700"><span className="block h-full rounded bg-purple-400" style={{ width: `${Math.min(100, (hud.magnetLeft / getTwoDConfig(selectedGameMode).powerUpDurations.magnet) * 100)}%` }} /></span>
                    </span>
                  )}
                  {hud.slowMoLeft > 0 && (
                    <span className={`flex flex-col gap-0.5 text-cyan-200 ${hud.slowMoLeft <= 2 ? 'animate-pulse text-white' : ''}`}>
                      <span className="inline-flex items-center gap-1"><Timer className="h-3 w-3" /> Slow-Mo {hud.slowMoLeft}s</span>
                      <span className="h-1 w-full rounded bg-slate-700"><span className="block h-full rounded bg-cyan-400" style={{ width: `${Math.min(100, (hud.slowMoLeft / getTwoDConfig(selectedGameMode).powerUpDurations.slowMo) * 100)}%` }} /></span>
                    </span>
                  )}
                  {hud.storedSpecial && <span className="text-amber-200">Stored: {hud.storedSpecial.replace('_', ' ')} · Q</span>}
                </div>
              )}
            </div>

            {/* Center: Level, Timer, Score, Drops & Gems */}
            <div className="pointer-events-auto flex items-center gap-2.5 sm:gap-4 arcade-hud px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs tabular-nums">
              {activeLevelRef.current && (
                <>
                  <div className="hidden sm:block">
                    <span className="text-[9px] uppercase tracking-wider text-amber-300/90 block">
                      {activeLevelRef.current.kind === 'boss' ? 'Boss' : activeLevelRef.current.kind === 'daily' ? 'Daily' : activeLevelRef.current.kind === 'endless' ? 'Endless' : activeLevelRef.current.kind === 'bonus' ? 'Bonus' : 'Stage'}
                    </span>
                    <span className="font-mono text-sm font-bold text-amber-200 whitespace-nowrap">
                      {activeLevelRef.current.title}
                    </span>
                  </div>
                  <div className="hidden sm:block h-6 w-px bg-slate-700" />
                </>
              )}
              <div>
                <span className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-400 block">Time</span>
                <span className="font-mono text-sm sm:text-base font-bold text-white">{formatTime(hud.timeLeft)}</span>
              </div>
              <div className="h-5 sm:h-6 w-px bg-slate-700" />
              <div>
                <span className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-400 block">Score</span>
                <span className="font-mono text-sm sm:text-base font-bold text-sky-300">{hud.score}</span>
              </div>
              <div className="h-5 sm:h-6 w-px bg-slate-700" />
              <div className="flex items-center gap-2 sm:gap-3">
                <span className="inline-flex items-center gap-1 font-mono font-bold text-cyan-300">
                  <Droplets className="h-3.5 w-3.5" />
                  {hud.drops}
                </span>
                <span className="inline-flex items-center gap-1 font-mono font-bold text-sky-200">
                  <Gem className="h-3.5 w-3.5" />
                  {hud.gems}
                </span>
              </div>
            </div>

            {/* Right: Navigation + Gate Boss / Clue Status */}
            <div className="pointer-events-auto flex flex-col items-end gap-1.5 sm:gap-2">
              <div className="flex items-center gap-1 sm:gap-1.5">
                <button
                  type="button"
                  onClick={handleExitToLanding}
                  className="arcade-hud inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-slate-100 hover:border-sky-400 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Home className="h-3.5 w-3.5 text-sky-400" />
                  <span className="hidden sm:inline">Home</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (stateRef.current) stateRef.current.phase = 'MENU';
                    setPhase('MENU');
                  }}
                  className="arcade-hud inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-sky-200 hover:border-sky-400 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Menu className="h-3.5 w-3.5 text-sky-400" />
                  <span className="hidden sm:inline">Menu</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!stateRef.current) return;
                    const next = stateRef.current.phase === 'PLAYING' ? 'PAUSED' : 'PLAYING';
                    stateRef.current.phase = next;
                    setPhase(next);
                  }}
                  className="arcade-hud inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-white hover:border-sky-400 whitespace-nowrap shrink-0 cursor-pointer"
                  aria-label="Pause or resume"
                >
                  {phase === 'PAUSED' ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.muted = !muted;
                    setMuted(soundEngine.muted);
                  }}
                  className="arcade-hud p-1.5 text-slate-200 hover:border-sky-400 cursor-pointer"
                  aria-label="Toggle sound"
                >
                  {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setTogglesOpen(true)}
                  className="arcade-hud inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-sky-200 hover:border-sky-400 whitespace-nowrap shrink-0 cursor-pointer"
                  aria-label="Open control toggles"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400" />
                  <span className="hidden sm:inline">Toggles</span>
                </button>
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="arcade-hud p-1.5 text-slate-200 hover:border-sky-400 cursor-pointer"
                  aria-label="Toggle fullscreen"
                >
                  {activeFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                </button>
              </div>

              {hud.enemyName && (
                <div className="min-w-[165px] sm:min-w-[205px] arcade-hud border-rose-500/45 px-2.5 sm:px-3 py-1 sm:py-1.5 space-y-1">
                  <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-bold tabular-nums">
                    <span className="text-orange-200 truncate">{hud.enemyName}</span>
                    <span className="font-mono text-slate-300">
                      {hud.enemyHp}/{hud.enemyMaxHp}
                    </span>
                  </div>
                  <div className="h-1.5 sm:h-2 w-full overflow-hidden rounded-full bg-slate-950">
                    <div
                      className="h-full bg-rose-500 transition-all duration-150"
                      style={{ width: `${enemyHpPct}%` }}
                    />
                  </div>
                </div>
              )}

              {selectedGameMode === 'stickman_brawl' && hud.nearClueLabel && (
                <div className="arcade-hud border-amber-400/60 px-2.5 py-1 text-[10px] sm:text-[11px] font-bold text-amber-200">
                  {isTouchUI ? `CLUE: ${hud.nearClueLabel}` : `PRESS [E] TO ANALYZE: ${hud.nearClueLabel}`}
                </div>
              )}
            </div>
          </div>
        )}

        {/* === TRANSLUCENT TOUCH OVERLAY FOR MOBILE / FULLSCREEN === */}
        {phase === 'PLAYING' && isTouchUI && !dockControlsBelow && renderTouchControls(true)}

        {/* === GAMISH 2D LAUNCHER & LEVEL SELECT OVERLAY === */}
        {phase === 'MENU' && menuStep === 'level' && (
          <LevelSelectOverlay
            gameMode={selectedGameMode}
            stageLabel={mapSpec.name}
            progressDoc={progressDoc ?? null}
            selectedLevelId={selectedLevelId}
            saveStatus={saveStatus}
            onRetrySync={onRetrySync}
            onSelectLevel={(id) => setSelectedLevelId(id)}
            onBack={() => setMenuStep('map')}
            onPlayLevel={(lvl) => {
              setSelectedLevelId(lvl.id);
              handleStartFromMenu(lvl.id);
            }}
          />
        )}
        {phase === 'MENU' && menuStep !== 'level' && (
          <div
            className={`${
              activeFullscreen ? 'absolute' : 'relative sm:absolute'
            } inset-0 z-20 flex items-start sm:items-center justify-center bg-[#040B16]/70 p-2.5 sm:p-5 overflow-y-auto`}
          >
            <div className="w-full max-w-3xl arcade-panel rounded-xl sm:rounded-2xl bg-[#081322]/92 backdrop-blur-sm p-3.5 sm:p-6 space-y-3.5 sm:space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-sky-400/15 pb-3">
                <div className="flex items-center gap-2.5">
                  <h2 className="title-3d-game-sm text-xl sm:text-3xl leading-none">
                    {gameSpec.name}
                  </h2>
                  <span className="rounded bg-amber-500/15 border border-amber-400/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    2D Stickman
                  </span>
                  <SaveStatusBadge status={saveStatus} onRetry={onRetrySync} className="hidden sm:inline-flex" />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleExitToLanding}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-sky-400 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Home className="h-3.5 w-3.5 text-sky-400" />
                    Home
                  </button>
                  <button
                    type="button"
                    onClick={() => setMenuStep('game')}
                    className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                      menuStep === 'game'
                        ? 'bg-sky-400 text-slate-950'
                        : 'border border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                    }`}
                  >
                    1 · Game
                  </button>
                  <button
                    type="button"
                    onClick={() => setMenuStep('map')}
                    className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                      menuStep === 'map'
                        ? 'bg-sky-400 text-slate-950'
                        : 'border border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                    }`}
                  >
                    2 · Stage
                  </button>
                </div>
              </div>

              {menuStep === 'game' ? (
                <div className="space-y-4">
                  <div className="grid gap-3 grid-cols-1 md:grid-cols-3">
                    {modes2D.map((gm) => {
                      const active = gm.id === selectedGameMode;
                      const Icon =
                        gm.id === 'stickman_wrestling'
                          ? Crosshair
                          : gm.id === 'stickman_brawl'
                          ? KeyRound
                          : Flame;
                      const grad =
                        gm.id === 'stickman_wrestling'
                          ? 'from-amber-500/25 via-rose-500/10 to-slate-900'
                          : gm.id === 'stickman_brawl'
                          ? 'from-teal-500/25 via-cyan-500/10 to-slate-900'
                          : 'from-emerald-500/25 via-sky-500/10 to-slate-900';
                      const quickTag =
                        gm.id === 'stickman_wrestling'
                          ? 'Bean Gun-Fu · Reach Exit'
                          : gm.id === 'stickman_brawl'
                          ? 'Rooms · Clues · Escape'
                          : 'Cliff Runner · Blasts';
                      return (
                        <button
                          key={gm.id}
                          type="button"
                          onClick={() => {
                            onChangeGameMode(gm.id);
                            setMenuStep('map');
                          }}
                          className={`overflow-hidden text-left rounded-xl border-2 transition-all cursor-pointer min-h-[60px] ${
                            active
                              ? 'border-sky-400 bg-sky-500/15 shadow-[0_0_20px_rgba(56,189,248,0.2)]'
                              : 'border-slate-700/80 bg-slate-900/90 hover:border-sky-400/60'
                          }`}
                        >
                          <div className={`bg-gradient-to-br ${grad} px-3.5 py-2.5 md:py-3 border-b border-white/10 flex items-center justify-between`}>
                            <div className="flex items-center gap-3">
                              <Icon className="h-6 w-6 text-amber-300 shrink-0" />
                              <h3 className="font-display text-lg text-white leading-tight md:hidden">{gm.name}</h3>
                            </div>
                            <span className="rounded bg-slate-950/70 border border-amber-400/35 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                              2D
                            </span>
                          </div>
                          <div className="hidden md:block p-3.5 space-y-1.5">
                            <h3 className="font-display text-lg text-white leading-tight">{gm.name}</h3>
                            <span className="text-[11px] font-semibold text-sky-300 block">{quickTag}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-400/25 bg-sky-500/10 px-3.5 py-2.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-sky-300">
                      3D Games
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {modes3D.map((gm) => (
                        <button
                          key={gm.id}
                          type="button"
                          onClick={() => onChangeGameMode(gm.id)}
                          className="min-h-[44px] md:min-h-0 rounded-lg border border-sky-400/40 bg-[#081322] px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-400 hover:text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {gm.shortLabel}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid gap-3 grid-cols-1 md:grid-cols-2">
                    {ARENA_MAPS.map((m) => {
                      const active = m.id === selectedMapId;
                      const detail = getMapModeDetails(m.id, selectedGameMode);
                      const biomeGrad =
                        m.id === 'volcanic_springs'
                          ? 'from-orange-500/45 via-amber-500/20 to-slate-900'
                          : m.id === 'aurora_summit'
                          ? 'from-violet-500/45 via-fuchsia-500/20 to-slate-900'
                          : m.id === 'orbital_rift'
                          ? 'from-indigo-500/45 via-purple-500/20 to-slate-900'
                          : 'from-cyan-500/45 via-sky-500/20 to-slate-900';
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onChangeMapId(m.id)}
                          className={`overflow-hidden text-left rounded-xl border-2 transition-all cursor-pointer min-h-[56px] ${
                            active
                              ? 'border-sky-400 bg-sky-500/15 shadow-[0_0_20px_rgba(56,189,248,0.2)]'
                              : 'border-slate-700/80 bg-slate-900/90 hover:border-slate-500'
                          }`}
                        >
                          <div className={`h-10 w-full bg-gradient-to-r ${biomeGrad} px-3 flex items-center justify-between border-b border-white/10`}>
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-950/75" style={{ color: m.accentHex }}>
                              {detail.tag}
                            </span>
                            {active && (
                              <span className="text-[10px] font-bold uppercase text-sky-300">Selected</span>
                            )}
                          </div>
                          <div className="p-3 space-y-1">
                            <span className="font-display text-lg text-white block leading-tight">{m.name}</span>
                            <span className="hidden md:block text-[11px] font-medium text-slate-400 truncate">{m.subtitle}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1 relative">
                    {/* Mobile collapsed Color button + popover */}
                    <div className="md:hidden relative">
                      <button
                        type="button"
                        onClick={() => setColorPopoverOpen((v) => !v)}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 text-xs font-bold text-slate-200 cursor-pointer"
                      >
                        <Palette className="h-4 w-4 text-sky-400" />
                        <span>Color</span>
                      </button>
                      {colorPopoverOpen && (
                        <div className="absolute bottom-full left-0 mb-2 z-30 w-56 rounded-xl border border-sky-400/40 bg-[#081322] p-3 shadow-2xl">
                          <div className="grid grid-cols-5 gap-2">
                            {YETI_COLORWAYS.map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => {
                                  onChangeColorway(c.id);
                                  setColorPopoverOpen(false);
                                }}
                                title={c.name}
                                aria-label={c.name}
                                className={`h-8 w-8 rounded-md border-2 cursor-pointer ${
                                  selectedColorway === c.id ? 'border-white scale-105' : 'border-slate-700'
                                }`}
                                style={{ backgroundColor: c.skinHex }}
                              />
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Desktop inline swatches */}
                    <div className="hidden md:flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Yeti:</span>
                      {YETI_COLORWAYS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => onChangeColorway(c.id)}
                          title={c.name}
                          className={`h-6 w-6 rounded-md border-2 transition-transform cursor-pointer ${
                            selectedColorway === c.id
                              ? 'border-white scale-110'
                              : 'border-slate-700 opacity-75 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: c.skinHex }}
                        />
                      ))}
                    </div>

                    {!yeti && (
                      <button
                        type="button"
                        onClick={onMintPrompt}
                        className="min-h-[44px] md:min-h-0 text-xs font-bold text-sky-400 hover:text-sky-300 underline underline-offset-4 cursor-pointer"
                      >
                        Mint Lofi Yeti
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="sticky bottom-0 -mx-3.5 px-3.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-3 bg-[#081322]/96 md:static md:mx-0 md:px-0 md:pb-0 md:bg-transparent flex flex-wrap items-center justify-between gap-3 border-t border-sky-400/15">
                {!isMobileDevice && (
                  <div className="hidden md:flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-300">
                    {selectedGameMode === 'stickman_run' ? (
                      <>
                        <span><span className="arcade-kbd">W</span> Jump</span>
                        <span><span className="arcade-kbd">S</span> Slide</span>
                        <span><span className="arcade-kbd">J</span> Blast</span>
                      </>
                    ) : selectedGameMode === 'stickman_brawl' ? (
                      <>
                        <span><span className="arcade-kbd">A/D</span> Move</span>
                        <span><span className="arcade-kbd">W/S</span> Jump / Ladder</span>
                        <span><span className="arcade-kbd">E</span> Clue</span>
                        <span><span className="arcade-kbd">K</span> Stun</span>
                        <span><span className="arcade-kbd">L</span> Radar</span>
                      </>
                    ) : (
                      <>
                        <span><span className="arcade-kbd">A/D</span> Move</span>
                        <span><span className="arcade-kbd">W</span> Jump</span>
                        <span><span className="arcade-kbd">J</span> Pistols</span>
                        <span><span className="arcade-kbd">K</span> Spin Kick</span>
                        <span><span className="arcade-kbd">SPC</span> Slow-Mo</span>
                      </>
                    )}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setMenuStep('level')}
                  className="arcade-btn-primary inline-flex w-full md:w-auto min-h-[48px] items-center justify-center gap-2 rounded-xl px-6 py-2.5 text-sm font-bold uppercase tracking-wider whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Select Level
                </button>
              </div>
            </div>
          </div>
        )}

        {phase === 'BRIEFING' && activeLevelRef.current && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#040B16]/90 p-3 sm:p-5">
            <div
              className="w-full max-w-lg arcade-panel rounded-2xl p-5 sm:p-7 space-y-4"
              style={{ borderColor: `${activeLevelRef.current.themeTintHex}88` }}
              role="dialog"
              aria-modal="true"
              aria-label="Level briefing"
            >
              <div className="text-center space-y-1.5">
                <div className="flex flex-wrap items-center justify-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                  <span className="text-slate-300">
                    {activeLevelRef.current.kind === 'boss'
                      ? 'Boss briefing'
                      : activeLevelRef.current.kind === 'bonus'
                      ? 'Bonus · No penalty'
                      : activeLevelRef.current.kind === 'daily'
                      ? 'Daily challenge'
                      : `Level ${activeLevelRef.current.id} briefing`}
                  </span>
                  {activeLevelRef.current.theme?.name && (
                    <span className="rounded border border-sky-400/40 bg-sky-500/15 px-2 py-0.5 text-sky-200">
                      {activeLevelRef.current.theme.name}
                    </span>
                  )}
                  {activeLevelRef.current.difficultyRating && (
                    <span className="rounded border border-slate-600 bg-slate-800 px-2 py-0.5 font-mono text-amber-200">
                      Diff {activeLevelRef.current.difficultyRating}
                    </span>
                  )}
                </div>
                <h2 className="title-3d-game-sm mt-1 text-2xl sm:text-3xl">
                  {activeLevelRef.current.title}
                </h2>
                <p className="text-sm text-slate-100">{activeLevelRef.current.objective}</p>
                {activeLevelRef.current.mechanicLabel && (
                  <p className="inline-flex items-center rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-200">
                    Mechanic: {activeLevelRef.current.mechanicLabel}
                  </p>
                )}
                {activeLevelRef.current.introTip && (
                  <p className="text-xs text-slate-300">
                    Tip: {activeLevelRef.current.introTip}
                  </p>
                )}
                {activeLevelRef.current.mechanicIntroduced && activeLevelRef.current.practiceSection && (
                  <p className="mt-2 rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-100">
                    Practice section: learn {activeLevelRef.current.mechanicIntroduced} before the hazards intensify.
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-slate-700 bg-slate-950/75 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                  Power-ups on this route
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(activeLevelRef.current.powerUps2D ?? activeLevelRef.current.powerUps).map((powerUp) => (
                    <span
                      key={powerUp.id}
                      className="rounded-full border border-sky-400/35 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-100"
                      title={powerUp.zoneLabel}
                    >
                      {powerUp.kind.replace('_', ' ')}{powerUp.riskySidePath ? ' · side path' : ''}
                    </span>
                  ))}
                  {(activeLevelRef.current.powerUps2D ?? activeLevelRef.current.powerUps).length === 0 && (
                    <span className="text-xs text-slate-300">No power-ups on this route.</span>
                  )}
                </div>
              </div>
              {activeLevelRef.current.reward.label && (
                <p className="text-center text-xs font-semibold text-amber-200">
                  Clear reward: {activeLevelRef.current.reward.label}
                </p>
              )}
              <button
                type="button"
                onClick={() => {
                  if (stateRef.current) stateRef.current.phase = 'COUNTDOWN';
                  setPhase('COUNTDOWN');
                }}
                className="arcade-btn-primary inline-flex min-h-[48px] w-full items-center justify-center rounded-xl px-5 text-sm font-bold uppercase tracking-wider cursor-pointer"
              >
                Start · 3-2-1
              </button>
            </div>
          </div>
        )}

        {phase === 'COUNTDOWN' && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#040B16]/65" aria-live="assertive">
            <span className="font-display text-8xl font-black text-white drop-shadow-[0_0_24px_rgba(56,189,248,0.8)] animate-pulse">
              {countdown}
            </span>
          </div>
        )}

        {/* === PAUSE OVERLAY === */}
        {phase === 'PAUSED' && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#040B16]/85 p-3 sm:p-4">
            <div className="w-full max-w-sm arcade-panel rounded-2xl p-5 sm:p-6 text-center space-y-4">
              <h3 className="title-3d-game-sm text-2xl sm:text-3xl">Paused</h3>
              <p className="text-xs font-semibold text-slate-300">
                {gameSpec.shortLabel} · {mapSpec.name}
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (stateRef.current) stateRef.current.phase = 'PLAYING';
                    setPhase('PLAYING');
                  }}
                  className="arcade-btn-primary inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Resume
                </button>
                <button
                  type="button"
                  onClick={() => initMatchState(selectedGameMode, selectedMapId, selectedLevelId, true)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restart
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (stateRef.current) stateRef.current.phase = 'MENU';
                    setMenuStep('level');
                    setPhase('MENU');
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:text-white cursor-pointer"
                >
                  <Menu className="h-3.5 w-3.5" />
                  Level Select
                </button>
                <button
                  type="button"
                  onClick={() => setTogglesOpen(true)}
                  className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-bold text-sky-200 hover:border-sky-400 cursor-pointer"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400" />
                  Mobile &amp; Control Toggles
                </button>
              </div>
            </div>
          </div>
        )}

        {/* === LEVEL COMPLETE OVERLAY === */}
        {phase === 'LEVEL_COMPLETE' && levelCompleteData && (
          <LevelCompleteOverlay
            level={levelCompleteData.level}
            stars={levelCompleteData.stars}
            score={levelCompleteData.score}
            timeSec={levelCompleteData.timeSeconds}
            hpPct={levelCompleteData.healthLeftPct}
            collectiblesFound={levelCompleteData.collectiblesFound}
            collectiblesTotal={levelCompleteData.collectiblesTarget}
            coinsEarned={levelCompleteData.coinsEarned}
            unlockedNextLabel={levelCompleteData.unlockedNext}
            saveStatus={saveStatus}
            onRetrySync={onRetrySync}
            hasNextLevel={(() => {
              const gKey = toProgressionGameKey(selectedGameMode);
              const nId = getNextRegularLevelId(levelCompleteData.level.id);
              if (!nId) return false;
              return progressDoc ? isLevelUnlocked(progressDoc, gKey, nId) : true;
            })()}
            onNextLevel={() => {
              const nId = getNextRegularLevelId(levelCompleteData.level.id);
              if (nId) initMatchState(selectedGameMode, selectedMapId, nId);
            }}
            onRetry={() => initMatchState(selectedGameMode, selectedMapId, levelCompleteData.level.id, true)}
            onLevelSelect={() => {
              if (stateRef.current) stateRef.current.phase = 'MENU';
              setMenuStep('level');
              setPhase('MENU');
            }}
          />
        )}

        {/* === GAME OVER / VICTORY OVERLAY === */}
        {phase === 'GAME_OVER' && summary && (
          <ArenaGameOverOverlay
            summary={summary}
            lifeDepleted={hud.hp <= 0}
            claimStatus={claimStatus}
            levelLabel={activeLevelRef.current?.title}
            saveStatus={saveStatus}
            onRetrySync={onRetrySync}
            onLevelSelect={() => {
              if (stateRef.current) stateRef.current.phase = 'MENU';
              setMenuStep('level');
              setPhase('MENU');
            }}
            onClaimSummary={handleClaim}
            onRestart={() => initMatchState(selectedGameMode, selectedMapId, selectedLevelId, true)}
            onReturnToMenu={() => {
              if (stateRef.current) stateRef.current.phase = 'MENU';
              setMenuStep('game');
              setPhase('MENU');
            }}
            onReturnHome={handleExitToLanding}
            onShare={() => onShareRun(summary)}
          />
        )}

        {isPortraitBlocked && (
          <MobileRotateOverlay
            gameName={gameSpec.name}
            prefs={mobilePrefs}
            showTouchControls={isTouchUI}
            muted={muted}
            onUpdatePrefs={updateMobilePrefs}
            onToggleMute={() => {
              soundEngine.muted = !soundEngine.muted;
              setMuted(soundEngine.muted);
            }}
            onRotateNow={() => {
              void requestLandscapeOrientation(containerRef.current);
            }}
            onReturnMenu={() => {
              if (stateRef.current) stateRef.current.phase = 'MENU';
              setPhase('MENU');
            }}
          />
        )}

        <MobileTogglesDrawer
          open={togglesOpen}
          onClose={() => setTogglesOpen(false)}
          prefs={mobilePrefs}
          showTouchControls={isTouchUI}
          muted={muted}
          isFullscreen={activeFullscreen}
          onUpdatePrefs={updateMobilePrefs}
          onToggleMute={() => {
            soundEngine.muted = !soundEngine.muted;
            setMuted(soundEngine.muted);
          }}
          onToggleFullscreen={toggleFullscreen}
        />
      </div>

      {/* === HANDHELD GAMEPAD DECK BELOW CANVAS (PORTRAIT MOBILE / TOUCH MODE) === */}
      {phase === 'PLAYING' && dockControlsBelow && renderTouchControls(false)}

      {/* Compact Single-Row Keycap, Touch-Pad Toggle & Power-Up Console Bar (hidden on mobile during gameplay) */}
      {!activeFullscreen && !isMobileInGame && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 arcade-hud rounded-xl px-3 py-2 text-xs text-slate-300">
          <div className="hidden md:flex flex-wrap items-center gap-2.5">
            {selectedGameMode === 'stickman_run' ? (
              <>
                <span><span className="arcade-kbd">W</span> Jump ×2</span>
                <span><span className="arcade-kbd">S</span> Slide</span>
                <span><span className="arcade-kbd">J</span> Blast</span>
                <span><span className="arcade-kbd">K</span> Heavy</span>
                <span><span className="arcade-kbd">L</span> Mega</span>
              </>
            ) : selectedGameMode === 'stickman_brawl' ? (
              <>
                <span><span className="arcade-kbd">A/D</span> Decks</span>
                <span><span className="arcade-kbd">W/S</span> Jump / Climb</span>
                <span><span className="arcade-kbd">E/J</span> Analyze Clue</span>
                <span><span className="arcade-kbd">K</span> Stun Imposter</span>
                <span><span className="arcade-kbd">SPC</span> Sprint</span>
                <span><span className="arcade-kbd">L</span> <Radar className="inline h-3 w-3" /> Radar</span>
              </>
            ) : (
              <>
                <span><span className="arcade-kbd">A/D</span> Move</span>
                <span><span className="arcade-kbd">W</span> Jump ×2</span>
                <span><span className="arcade-kbd">S</span> Slide</span>
                <span><span className="arcade-kbd">J</span> Twin Pistols</span>
                <span><span className="arcade-kbd">K</span> Spin Kick</span>
                <span><span className="arcade-kbd">SPC</span> Slow-Mo Dive</span>
                <span><span className="arcade-kbd">L</span> Mega-Shot</span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1 text-sky-300">
              <Shield className="h-3.5 w-3.5" /> Shield
            </span>
            <span className="inline-flex items-center gap-1 text-orange-300">
              <Flame className="h-3.5 w-3.5" /> Rage
            </span>
            <span className="inline-flex items-center gap-1 text-purple-300">
              <Zap className="h-3.5 w-3.5" /> Magnet
            </span>
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <Heart className="h-3.5 w-3.5" /> Heal
            </span>
            <button
              type="button"
              onClick={() =>
                updateMobilePrefs({ touchControls: isTouchUI ? 'off' : 'on' })
              }
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isTouchUI
                  ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-400'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" />
              Touch Pad: {isTouchUI ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              onClick={() => setTogglesOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-sky-200 hover:border-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400" />
              Toggles
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
