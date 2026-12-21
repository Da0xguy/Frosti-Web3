import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  Pause,
  Shield,
  Zap,
  Droplets,
  Gem,
  Users,
  User,
  Sparkles,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Snowflake,
  Wind,
  CheckCircle2,
  Target,
  Hand,
  Music,
  Car,
  Crosshair,
  ChevronLeft,
  Menu,
  Maximize2,
  Minimize2,
  Heart,
  Magnet,
  Flame,
  Home,
  Axe,
  Swords,
  Gamepad2,
  SlidersHorizontal,
  Palette,
  X,
} from 'lucide-react';
import {
  GameDebugOverlay,
  MobileRotateOverlay,
  MobileTogglesDrawer,
  requestLandscapeOrientation,
  useMobileViewportPrefs,
  type GameDebugInfo,
} from './MobilePlayGate';
import type {
  ArenaTaskProgress,
  CharacterId,
  CustomCharacterColors,
  GameModeId,
  GraphicsQualityLevel,
  MapId,
  RunSummary,
  TunnelRoomSnapshot,
  WellImpactState,
  YetiColorId,
  YetiEmoteKind,
  YetiObject,
} from '../types';
import {
  getCharacterMotionProfile,
  getCharacterStatMultipliers,
  getRosterCharacter,
  toRosterCharacterId,
} from '../data/characterRoster';
import {
  FpsQualityMonitor,
  GRAPHICS_QUALITY_PRESETS,
  createPostPipeline,
  getProceduralIceNormalMap,
  type PostPipeline,
} from '../three/graphicsPipeline';
import { GAME_FEEL } from '../three/gameFeel';
import { soundEngine } from '../lib/sound';
import { COSMETICS_CATALOG } from '../data/moveContracts';
import {
  ARENA_CENTER_X,
  ARENA_CENTER_Y,
  ARENA_H,
  ARENA_INITIAL_RING_RADIUS,
  ARENA_MAPS,
  ARENA_W,
  GAME_MODES,
  RACE_BOUNDS,
  WELL_RITUAL_RADIUS,
  YETI_COLORWAYS,
  getActiveMapLayoutSeed,
  getDistanceToRaceTrack,
  getGameModeSpec,
  getMapModeDetails,
  getMapObstacles,
  getMapSpec,
  getRaceTrackObstacles,
  getRaceTrackWaypoints,
  getShooterGalleryLayout,
  getSurvivalQuestLayout,
  getYetiColorway,
  resolveArenaObstacleCollision,
  resolveRaceObstacleCollision,
  rotateMapLayoutSeed,
  setActiveMapLayoutSeed,
} from '../data/gameCatalog';
import { animateYetiWalk, buildYetiRig, type YetiRigParts } from '../three/yetiBuilder';
import {
  buildArcticEnvironment,
  type ArenaEnvironmentHandles,
} from '../three/arenaEnvironment';
import { ArenaCrowdAudio, type CrowdEventKind } from '../racing/crowdAndVfx';
import {
  ARCHETYPE_PROFILES,
  NPC_CONFIG,
  computeBossPhase,
  computeObstacleAvoid2D,
  computeSeparation2D,
  npcDebugStore,
  pickArchetypeForLevel,
  type EnemyAiState,
  type EnemyArchetype,
} from '../lib/npcManager';
import { NpcDebugOverlay } from './NpcDebugOverlay';
import {
  animateYetiKart,
  buildAimReticle,
  buildHealthBar3D,
  buildShooterTargetMesh,
  buildYetiKartRig,
  updateHealthBar3D,
  type HealthBar3D,
  type ShooterTargetMesh,
  type YetiKartRigParts,
} from '../three/kartAndShooter';
import {
  animateEscapePortal,
  animateQuestMonster,
  animateWaystoneRelic,
  animateWeaponPod,
  buildEscapePortalMesh,
  buildHeldWeaponMesh,
  buildQuestMonsterMesh,
  buildWaystoneRelicMesh,
  buildWeaponPodMesh,
  getQuestWeaponSpec,
  pickRandomQuestWeapon,
  type EscapePortalRig,
  type QuestMonsterKind,
  type QuestMonsterRig,
  type QuestWeaponKind,
  type WaystoneRelicRig,
  type WeaponPodRig,
} from '../three/questEntities';
import { ArenaMiniMap, type MiniMapDot } from './ArenaMiniMap';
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

type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER' | 'LEVEL_COMPLETE';
type PlayMode = 'solo' | 'tunnel';
type LauncherStep = 'choose_game' | 'choose_map' | 'choose_level';

interface YetiArenaCanvasProps {
  yeti: YetiObject | null;
  playerName: string;
  selectedGameMode: GameModeId;
  onChangeGameMode: (gm: GameModeId) => void;
  selectedMapId: MapId;
  onChangeMapId: (mapId: MapId) => void;
  selectedColorway: YetiColorId;
  onChangeColorway: (colorway: YetiColorId) => void;
  selectedCharacterId?: CharacterId;
  customColors?: CustomCharacterColors;
  wellImpact: WellImpactState;
  onWellImpactUpdate: (wi: WellImpactState) => void;
  autoLaunchMode?: 'launcher' | 'choose_map' | 'tunnel' | null;
  onAutoLaunchHandled?: () => void;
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

const W = ARENA_W;
const H = ARENA_H;
const WORLD_SCALE = 1 / 25;

// Pre-allocated math helpers (zero GC inside animation loop)
const _v3A = new THREE.Vector3();
const _v3B = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function toWorldX(lx: number): number {
  return (lx - ARENA_CENTER_X) * WORLD_SCALE;
}
function toWorldZ(ly: number): number {
  return (ly - ARENA_CENTER_Y) * WORLD_SCALE;
}

function nudgeOutsideObstacles(
  lx: number,
  ly: number,
  clearance: number,
  mapId: MapId,
  gameMode: GameModeId = 'frostwell_quest'
): { x: number; y: number } {
  const res = resolveArenaObstacleCollision(lx, ly, 0, 0, clearance, mapId, gameMode);
  return {
    x: Math.max(60, Math.min(W - 60, res.x)),
    y: Math.max(60, Math.min(H - 60, res.y)),
  };
}

interface LocalYeti {
  id: string;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  score: number;
  wellDrops: number;
  carriedDrops: number;
  frostGems: number;
  knockouts: number;
  isBot: boolean;
  characterId?: CharacterId;
  hat: string;
  scarf: string;
  outfit?: string;
  trail: string;
  colorway: YetiColorId;
  dashCd: number;
  dashTime: number;
  throwCd: number;
  throwPulse: number;
  shieldUntil: number;
  boostUntil: number;
  hurtUntil: number;
  facingX: number;
  facingY: number;
  eliminated: boolean;
  emote: YetiEmoteKind;
  emoteUntil: number;
  gatherAtWellUntil?: number;
  magnetUntil: number;
  tripleUntil: number;
  rageUntil?: number;
  weaponKind?: 'standard' | QuestWeaponKind;
  weaponAmmo?: number;
  weaponUntil?: number;
}

interface Pickup {
  id: string;
  kind: 'drop' | 'gem' | 'shield' | 'boost' | 'magnet' | 'triple' | 'medkit' | 'rage';
  x: number;
  y: number;
  bobOffset: number;
  respawnAt?: number;
  strategicKind?: 'shield' | 'rage' | 'magnet' | 'heal' | 'slow_mo' | 'mega_shot';
  riskySidePath?: boolean;
  respawnSeconds?: number;
}

type DestructiblePropKind = 'ice_pillar' | 'frozen_barrel' | 'ice_crate';

interface CrateProp {
  id: string;
  x: number;
  y: number;
  hp: number;
  maxHp?: number;
  kind?: DestructiblePropKind;
  radius?: number;
  hitFlashUntil?: number;
}

interface Snowball {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ttl: number;
  isBlaster?: boolean;
  isEnemyOrb?: boolean;
  damage?: number;
  weaponKind?: QuestWeaponKind;
  piercing?: boolean;
  hitIds?: string[];
}

interface IcicleHazard {
  id: string;
  x: number;
  y: number;
  radius: number;
  timer: number;
  maxTimer: number;
}

interface BeaconState {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  timeLeft: number;
  nextIn: number;
  tickAccum: number;
}

interface KartRacer {
  id: string;
  name: string;
  isBot: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number; // radians, 0 = +X, PI/2 = +Y
  speed: number;
  steerInput: number;
  nitro: number; // 0..100
  boostUntil: number;
  shieldUntil: number;
  tripleUntil: number;
  magnetUntil: number;
  rageUntil?: number;
  missiles: number;
  stunUntil: number;
  hopHeight: number;
  hopVel: number;
  rampCdUntil: number;
  lap: number; // 1..3
  nextWp: number;
  nextCheckpoint: number; // 1..4
  checkpointsCleared: number;
  totalProgress: number;
  colorway: YetiColorId;
  characterId?: CharacterId;
  hat: string;
  scarf: string;
  outfit?: string;
  finished: boolean;
  finishTime: number;
  dropsCollected: number;
  gemsCollected: number;
  score: number;
  aiSpeedBias: number;
  aiLaneOffset: number;
}

interface ShooterEnemy {
  id: string;
  kind: 'drone' | 'bullseye' | 'yeti_rival' | 'boss_yeti';
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  fireCd: number;
  orbitAngle: number;
  colorway: YetiColorId;
  characterId?: CharacterId;
  archetype?: EnemyArchetype;
  aiState?: EnemyAiState;
  noticeTimer?: number;
  alerted?: boolean;
  windupTimer?: number;
  windupKind?: 'shot' | 'volley' | 'support' | 'slam';
  flankSign?: number;
  retreatTimer?: number;
  supportCd?: number;
  stunTimer?: number;
  bossPhase?: 1 | 2 | 3;
  knockResist?: number;
}

interface QuestMonster {
  id: string;
  kind: QuestMonsterKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  speed: number;
  radius: number;
  attackCd: number;
  fireCd: number;
  slamCd?: number;
  slowUntil?: number;
  minionsSummoned?: boolean;
  phase3Summoned?: boolean;
  facingX: number;
  facingY: number;
  hitUntil: number;
  archetype?: EnemyArchetype;
  aiState?: EnemyAiState;
  noticeTimer?: number;
  alerted?: boolean;
  windupTimer?: number;
  windupKind?: 'melee' | 'orb' | 'slam' | 'support';
  flankSign?: number;
  retreatTimer?: number;
  supportCd?: number;
  stunTimer?: number;
  bossPhase?: 1 | 2 | 3;
  knockResist?: number;
}

interface WeaponPod {
  id: string;
  kind: QuestWeaponKind;
  x: number;
  y: number;
  expiresAt?: number;
}

interface WaystoneRelic {
  id: string;
  index: number;
  x: number;
  y: number;
  radius: number;
  charge: number;
  completed: boolean;
}

interface EscapePortal {
  open: boolean;
  x: number;
  y: number;
  radius: number;
  extractProgress: number;
}

interface BurstParticle3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface ShockwaveRing3D {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

function getCosmeticColor(id: string, fallback: string): string {
  return COSMETICS_CATALOG.find((c) => c.id === id)?.colorHex || fallback;
}

function createTasksForMode(gm: GameModeId): ArenaTaskProgress[] {
  if (gm === 'car_racing') {
    return [
      {
        id: 'race_laps',
        title: 'Complete 3 Circuit Laps',
        progress: 0,
        target: 3,
        rewardGems: 8,
        completed: false,
      },
      {
        id: 'race_pads',
        title: 'Hit 4 Track Boost Pads',
        progress: 0,
        target: 4,
        rewardGems: 5,
        completed: false,
      },
      {
        id: 'race_podium',
        title: 'Finish Top 2 on Podium',
        progress: 0,
        target: 1,
        rewardGems: 7,
        completed: false,
      },
    ];
  }
  if (gm === 'shooting') {
    return [
      {
        id: 'shoot_elims',
        title: 'Shatter 10 Targets / Drones',
        progress: 0,
        target: 10,
        rewardGems: 6,
        completed: false,
      },
      {
        id: 'shoot_combo',
        title: 'Reach 4x Combo Streak',
        progress: 0,
        target: 4,
        rewardGems: 5,
        completed: false,
      },
      {
        id: 'shoot_bull',
        title: 'Hit 3 Ice Bullseyes',
        progress: 0,
        target: 3,
        rewardGems: 6,
        completed: false,
      },
    ];
  }
  return [
    {
      id: 'task_relics',
      title: 'Awaken 3 Waystones',
      progress: 0,
      target: 3,
      rewardGems: 5,
      completed: false,
    },
    {
      id: 'task_monsters',
      title: 'Slay 10 Monsters',
      progress: 0,
      target: 10,
      rewardGems: 5,
      completed: false,
    },
    {
      id: 'task_escape',
      title: 'Reach Escape Portal',
      progress: 0,
      target: 1,
      rewardGems: 8,
      completed: false,
    },
  ];
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

function getPowerUpRadarColor(kind: string): string {
  if (kind === 'shield') return '#22d3ee';
  if (kind === 'rage') return '#f97316';
  if (kind === 'magnet') return '#f43f5e';
  if (kind === 'triple' || kind === 'mega_shot') return '#fbbf24';
  if (kind === 'slow_mo') return '#22d3ee';
  if (kind === 'medkit' || kind === 'heal') return '#34d399';
  return '#2dd4bf';
}

export const YetiArenaCanvas: React.FC<YetiArenaCanvasProps> = ({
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
  wellImpact,
  onWellImpactUpdate,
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
  const mountRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const onLevelCompleteRef = useRef(onLevelComplete);
  onLevelCompleteRef.current = onLevelComplete;

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [launcherStep, setLauncherStep] = useState<LauncherStep>('choose_game');
  const [playMode, setPlayMode] = useState<PlayMode>('solo');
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
    isNewBest?: boolean;
  } | null>(null);
  const [bossHud, setBossHud] = useState<{
    name: string;
    hp: number;
    maxHp: number;
    phase: number;
  } | null>(null);
  const [muted, setMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isTheaterFullscreen, setIsTheaterFullscreen] = useState(false);
  const activeFullscreen = isFullscreen || isTheaterFullscreen;
  const {
    isPortrait,
    isLandscapeMobile,
    isMobileDevice,
    showTouchControls,
    prefs: mobilePrefs,
    updatePrefs: updateMobilePrefs,
  } = useMobileViewportPrefs();
  const [togglesOpen, setTogglesOpen] = useState(false);
  const [debugEnabled, setDebugEnabled] = useState(false);
  const [debugInfo, setDebugInfo] = useState<GameDebugInfo>({
    stage: 'creating renderer',
    fps: 0,
    frameTimeMs: 0,
    physicsStepMs: 0,
    canvasSize: '0 x 0',
    lastError: null,
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [colorPopoverOpen, setColorPopoverOpen] = useState(false);
  const [padKnob, setPadKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const padPointerIdRef = useRef<number | null>(null);
  const isPortraitBlocked =
    gameState === 'PLAYING' && isMobileDevice && isPortrait && mobilePrefs.requireLandscape;
  const isMobileInGame = isMobileDevice && (gameState === 'PLAYING' || gameState === 'PAUSED');
  const [tunnelConnected, setTunnelConnected] = useState(false);
  const [tunnelPlayersCount, setTunnelPlayersCount] = useState(1);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [lifeDepleted, setLifeDepleted] = useState(false);
  const [claimStatus, setClaimStatus] = useState<'idle' | 'claiming' | 'claimed'>('idle');
  const [webglFallback, setWebglFallback] = useState(false);
  const [tasks, setTasks] = useState<ArenaTaskProgress[]>(() => createTasksForMode(selectedGameMode));
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const [hud, setHud] = useState({
    score: 0,
    wellDrops: 0,
    carriedDrops: 0,
    frostGems: 0,
    hp: 100,
    maxHp: 100,
    timeLeft: 150,
    wave: 1,
    shieldSec: 0,
    boostSec: 0,
    magnetSec: 0,
    tripleSec: 0,
    shieldActive: false,
    boostActive: false,
    dashReady: true,
    beaconActive: false,
    nearWell: false,
    blessingLeft: 0,
    ritualReady: true,
    // Racing telemetry
    lap: 1,
    totalLaps: 3,
    checkpoint: 0,
    totalCheckpoints: 4,
    racePos: 1,
    speedKmh: 0,
    nitroPct: 100,
    carMissiles: 0,
    countdown: 0,
    offRoad: false,
    // Shooter telemetry
    elims: 0,
    combo: 1,
    novaReady: true,
    // Survival Escape Quest telemetry
    relicsDone: 0,
    totalRelics: 3,
    escapeOpen: false,
    extractPct: 0,
    relicChargePct: 0,
    squadAlive: 5,
    squadTotal: 5,
    monstersAlive: 0,
    monstersSlain: 0,
    activeWeapon: 'standard' as 'standard' | QuestWeaponKind,
    weaponAmmo: 0,
    weaponSec: 0,
    specialReady: true,
    specialCdSec: 0,
  });
  const [specialBanner, setSpecialBanner] = useState<string | null>(null);
  const [qualityNotice, setQualityNotice] = useState<string | null>(null);

  const [minimapData, setMinimapData] = useState<{
    dots: MiniMapDot[];
    ringRadius: number;
    playerAngle: number;
    nextCheckpoint: number;
    checkpointsCleared: number;
  }>({
    dots: [],
    ringRadius: ARENA_INITIAL_RING_RADIUS,
    playerAngle: 0,
    nextCheckpoint: 1,
    checkpointsCleared: 0,
  });

  // Refs synced for 3D render loop
  const keysRef = useRef<Record<string, boolean>>({});
  const pointerDownRef = useRef(false);
  const touchFireHeldRef = useRef(false);
  const aimLogicalRef = useRef({ x: ARENA_CENTER_X, y: ARENA_CENTER_Y - 120 });
  const touchDirRef = useRef({ dx: 0, dy: 0 });
  const portraitBlockedRef = useRef(false);
  const togglesOpenRef = useRef(false);
  const mobileMenuOpenRef = useRef(false);
  const touchLookYawRef = useRef(0);
  const lookPointerRef = useRef<{ id: number; lastX: number; lastY: number } | null>(null);
  const autoFireRef = useRef(false);
  const isMobileDeviceRef = useRef(false);
  const mutedRef = useRef(false);
  const arenaCrowdAudioRef = useRef<ArenaCrowdAudio | null>(null);
  const pendingCrowdEventRef = useRef<{
    kind: CrowdEventKind;
    worldPos: THREE.Vector3;
    radius: number;
    intensity: number;
    confetti?: boolean;
  } | null>(null);
  const crowdFocusVecRef = useRef(new THREE.Vector3());
  const lastArenaBlessingRef = useRef(false);
  const gameStateRef = useRef<GameState>('TITLE_MENU');
  const gameModeRef = useRef<GameModeId>(selectedGameMode);
  const playModeRef = useRef<PlayMode>('solo');
  const [layoutSeed, setLayoutSeed] = useState<number>(() => getActiveMapLayoutSeed(selectedMapId));
  const layoutSeedRef = useRef<number>(layoutSeed);
  const mapIdRef = useRef<MapId>(selectedMapId);
  const mapDirtyRef = useRef(true);
  const colorwayRef = useRef<YetiColorId>(selectedColorway);
  const characterIdRef = useRef<CharacterId>(yeti?.characterId || selectedCharacterId || 'lofi_yeti');
  const customColorsRef = useRef<CustomCharacterColors | undefined>(yeti?.customColors || customColors);
  const yetiPropRef = useRef<YetiObject | null>(yeti);
  const wellImpactRef = useRef<WellImpactState>(wellImpact);
  const rigVersionDirtyRef = useRef(true);
  const graphicsQualityRef = useRef<GraphicsQualityLevel>(mobilePrefs.graphicsQuality);
  graphicsQualityRef.current = mobilePrefs.graphicsQuality;
  const specialCdUntilRef = useRef<number>(0);
  const dashBufferUntilRef = useRef<number>(0);
  const specialBufferUntilRef = useRef<number>(0);
  const throwBufferRef = useRef<{
    expiresAt: number;
    aimX?: number;
    aimY?: number;
  } | null>(null);
  const shellReflectUntilRef = useRef<number>(0);
  const decoyClonesRef = useRef<Array<{ x: number; y: number; expiresAt: number }>>([]);
  const laserBeamsRef = useRef<Array<{ points: Array<{ x: number; y: number }>; expiresAt: number }>>([]);
  const updateMobilePrefsRef = useRef(updateMobilePrefs);
  updateMobilePrefsRef.current = updateMobilePrefs;

  const wsRef = useRef<WebSocket | null>(null);
  const tunnelPlayerIdRef = useRef<string>('');
  const tunnelSnapshotRef = useRef<TunnelRoomSnapshot | null>(null);
  const tunnelStartTimeRef = useRef<number>(0);

  const simRef = useRef({
    timeLeft: 180,
    elapsed: 0,
    ringRadius: ARENA_INITIAL_RING_RADIUS,
    shake: 0,
    hitsLanded: 0,
    cratesSmashed: 0,
    wellBanks: 0,
    beaconTicks: 0,
    tasks: createTasksForMode('frostwell_quest'),
    entities: [] as LocalYeti[],
    pickups: [] as Pickup[],
    crates: [] as CrateProp[],
    snowballs: [] as Snowball[],
    hazards: [] as IcicleHazard[],
    beacon: {
      active: false,
      x: ARENA_CENTER_X,
      y: ARENA_CENTER_Y,
      radius: 64,
      timeLeft: 0,
      nextIn: 7.5,
      tickAccum: 0,
    } as BeaconState,
    nextHazardIn: 4.2,
    blessingUntil: 0,
    ritualCooldownUntil: 0,
    lastTunnelBlessingUntil: 0,
    // Survival Co-op Monster Escape Quest state
    monsters: [] as QuestMonster[],
    relics: [] as WaystoneRelic[],
    weaponPods: [] as WeaponPod[],
    strategicPodStage: 0,
    lootDropCd: 11.0,
    escapePortal: {
      open: false,
      x: ARENA_CENTER_X,
      y: ARENA_CENTER_Y - 520,
      radius: 92,
      extractProgress: 0,
    } as EscapePortal,
    monstersSlain: 0,
    monsterSpawnCd: 2.6,
    bossSpawned: false,
    escaped: false,
    activeRelicCharge: 0,
    // Car Racing simulation state
    karts: [] as KartRacer[],
    raceCountdown: 0,
    racePadsHit: 0,
    smashedRaceObs: new Map<string, number>(),
    // Shooting simulation state
    shooterWave: 1,
    shooterElims: 0,
    shooterBullseyes: 0,
    shooterCombo: 1,
    shooterMaxCombo: 1,
    shooterComboTimer: 0,
    shooterNovaCd: 0,
    meleeCd: 0,
    shooterEnemies: [] as ShooterEnemy[],
    pendingBursts: [] as { x: number; z: number; color: string; count: number }[],
    pendingRings: [] as { x: number; z: number; color: string; maxScale: number }[],
  });

  const flashBanner = useCallback((msg: string) => {
    setBannerMsg(msg);
    setTimeout(() => {
      setBannerMsg((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  useEffect(() => {
    if (gameModeRef.current !== selectedGameMode) {
      gameModeRef.current = selectedGameMode;
      mapDirtyRef.current = true;
      rigVersionDirtyRef.current = true;
    }
  }, [selectedGameMode]);

  useEffect(() => {
    playModeRef.current = playMode;
  }, [playMode]);

  useEffect(() => {
    if (mapIdRef.current !== selectedMapId) {
      mapIdRef.current = selectedMapId;
      const activeSeed = getActiveMapLayoutSeed(selectedMapId);
      layoutSeedRef.current = activeSeed;
      setLayoutSeed(activeSeed);
      mapDirtyRef.current = true;
    }
  }, [selectedMapId]);

  useEffect(() => {
    if (colorwayRef.current !== selectedColorway) {
      colorwayRef.current = selectedColorway;
      rigVersionDirtyRef.current = true;
    }
  }, [selectedColorway]);

  useEffect(() => {
    yetiPropRef.current = yeti;
    characterIdRef.current = yeti?.characterId || selectedCharacterId || 'lofi_yeti';
    customColorsRef.current = yeti?.customColors || customColors;
    rigVersionDirtyRef.current = true;
  }, [yeti, selectedCharacterId, customColors]);

  useEffect(() => {
    wellImpactRef.current = wellImpact;
  }, [wellImpact]);

  const queueBurst = useCallback((lx: number, ly: number, color: string, count: number) => {
    simRef.current.pendingBursts.push({
      x: toWorldX(lx),
      z: toWorldZ(ly),
      color,
      count,
    });
  }, []);

  const queueRing = useCallback((lx: number, ly: number, color: string, maxScale = 2.6) => {
    simRef.current.pendingRings.push({
      x: toWorldX(lx),
      z: toWorldZ(ly),
      color,
      maxScale,
    });
  }, []);

  const spawnPickup = useCallback((idx: number, mapId: MapId): Pickup => {
    const angle = Math.random() * Math.PI * 2;
    const dist = 105 + Math.random() * Math.max(150, simRef.current.ringRadius - 105);
    const roll = Math.random();
    const gemLimit = mapId === 'aurora_summit' ? 0.68 : 0.64;
    let kind: Pickup['kind'] = 'drop';
    if (roll < 0.4) kind = 'drop';
    else if (roll < gemLimit) kind = 'gem';
    else if (roll < 0.8) kind = 'shield';
    else if (roll < 0.86) kind = 'boost';
    else if (roll < 0.91) kind = 'magnet';
    else if (roll < 0.96) kind = 'triple';
    else kind = 'medkit';

    const pos = nudgeOutsideObstacles(
      ARENA_CENTER_X + Math.cos(angle) * dist,
      ARENA_CENTER_Y + Math.sin(angle) * dist,
      18,
      mapId,
      gameModeRef.current
    );
    return {
      id: `pk_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      kind,
      x: pos.x,
      y: pos.y,
      bobOffset: Math.random() * Math.PI * 2,
    };
  }, []);

  const spawnCrate = useCallback((idx: number, mapIdOverride?: MapId): CrateProp => {
    const activeMapId = mapIdOverride || mapIdRef.current;
    const angle = Math.random() * Math.PI * 2;
    const maxDist = Math.max(190, Math.min(460, simRef.current.ringRadius - 90));
    const dist = 145 + Math.random() * (maxDist - 145);
    const pos = nudgeOutsideObstacles(
      ARENA_CENTER_X + Math.cos(angle) * dist,
      ARENA_CENTER_Y + Math.sin(angle) * dist,
      28,
      activeMapId,
      gameModeRef.current
    );
    const roll = Math.random();
    const kind: DestructiblePropKind =
      roll < 0.42 ? 'ice_pillar' : roll < 0.8 ? 'frozen_barrel' : 'ice_crate';
    const maxHp = kind === 'ice_pillar' ? 3 : 2;
    const radius = kind === 'ice_pillar' ? 23 : 21;
    return {
      id: `cr_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      x: pos.x,
      y: pos.y,
      hp: maxHp,
      maxHp,
      kind,
      radius,
      hitFlashUntil: 0,
    };
  }, []);

  const spawnShooterWave = useCallback((waveNum: number, mapId: MapId) => {
    const s = simRef.current;
    const lvl = activeLevelRef.current;
    const gallery = getShooterGalleryLayout(mapId);
    const extraCount = lvl ? Math.max(0, Math.round((lvl.enemyCount - 5) * 0.5)) : 0;
    const droneCount = Math.min(16, 4 + Math.min(6, waveNum) + extraCount);
    const hpMult = lvl?.enemyHpMult ?? 1;
    const dmgScale = lvl?.spawnRateMult ?? 1;
    const enemies: ShooterEnemy[] = [];
    const rivalColors: YetiColorId[] = ['glacier_mint', 'sunset_ember', 'aurora_violet'];

    const lvlOrder = lvl?.order ?? waveNum;
    for (let i = 0; i < droneCount; i++) {
      const a = (i / droneCount) * Math.PI * 2 + Math.random() * 0.4;
      const d = 290 + Math.random() * 320;
      const pos = nudgeOutsideObstacles(
        ARENA_CENTER_X + Math.cos(a) * d,
        ARENA_CENTER_Y + Math.sin(a) * d,
        24,
        mapId,
        'shooting'
      );
      const arch = pickArchetypeForLevel(i, lvlOrder, false);
      const archProf = ARCHETYPE_PROFILES[arch];
      const baseHp = waveNum >= 4 ? 3 : waveNum >= 2 ? 2 : 1;
      const archHpBonus = arch === 'tank' ? 1 : 0;
      const droneHp = Math.max(1, Math.round((baseHp + archHpBonus) * hpMult));
      enemies.push({
        id: `dr_${waveNum}_${i}_${Math.random().toString(36).slice(2, 5)}`,
        kind: 'drone',
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        hp: droneHp,
        maxHp: droneHp,
        fireCd: (1.0 + Math.random() * 1.1) / Math.max(0.65, dmgScale),
        orbitAngle: a,
        colorway: 'midnight_cyan',
        archetype: arch === 'rusher' || arch === 'flanker' ? arch : 'shooter',
        aiState: 'idle',
        noticeTimer: archProf.reactionDelaySec,
        alerted: false,
        windupTimer: 0,
        flankSign: i % 2 === 0 ? 1 : -1,
        retreatTimer: 0,
        supportCd: 3.4,
        stunTimer: 0,
        knockResist: archProf.knockbackResist,
      });
    }

    gallery.bullseyePoints.forEach((bp, i) => {
      const pos = nudgeOutsideObstacles(bp.x, bp.y, 24, mapId, 'shooting');
      enemies.push({
        id: `bull_${waveNum}_${i}_${Math.random().toString(36).slice(2, 5)}`,
        kind: 'bullseye',
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        hp: 1,
        maxHp: 1,
        fireCd: 99,
        orbitAngle: Math.atan2(pos.y - ARENA_CENTER_Y, pos.x - ARENA_CENTER_X),
        colorway: 'golden_frost',
      });
    });

    const rivalSpecies: CharacterId[] = ['glacier_ronin', 'street_yeti', 'mecha_bot', 'neon_yeti'];
    const baseRivals = waveNum >= 2 ? Math.min(3, 1 + Math.floor(waveNum / 2)) : 1;
    const rivalTotal = lvl?.unlockedEnemyTypes?.includes('yeti_rival') ? Math.min(4, baseRivals + 1) : baseRivals;
    for (let r = 0; r < rivalTotal; r++) {
      const perch = gallery.rivalPoints[r % gallery.rivalPoints.length];
      const pos = nudgeOutsideObstacles(perch.x, perch.y, 24, mapId, 'shooting');
      const rArch = pickArchetypeForLevel(r + 1, Math.max(2, lvlOrder), false);
      const rProf = ARCHETYPE_PROFILES[rArch];
      const rHp = Math.max(3, Math.round((4 + Math.floor(waveNum / 2) + (rArch === 'tank' ? 2 : 0)) * hpMult));
      enemies.push({
        id: `rv_${waveNum}_${r}_${Math.random().toString(36).slice(2, 5)}`,
        kind: 'yeti_rival',
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        hp: rHp,
        maxHp: rHp,
        fireCd: (1.05 + r * 0.45) / Math.max(0.65, dmgScale),
        orbitAngle: Math.atan2(pos.y - ARENA_CENTER_Y, pos.x - ARENA_CENTER_X),
        colorway: rivalColors[(waveNum + r) % rivalColors.length],
        characterId: rivalSpecies[(waveNum + r) % rivalSpecies.length],
        archetype: rArch,
        aiState: 'idle',
        noticeTimer: rProf.reactionDelaySec,
        alerted: false,
        windupTimer: 0,
        flankSign: r % 2 === 0 ? 1 : -1,
        retreatTimer: 0,
        supportCd: 3.2,
        stunTimer: 0,
        knockResist: rProf.knockbackResist,
      });
    }

    const shouldSpawnBoss = Boolean(
      (lvl?.boss && waveNum >= (lvl.waveCount ?? 1)) ||
        (!lvl?.boss && waveNum % 2 === 0 && lvl?.kind !== 'bonus')
    );
    if (shouldSpawnBoss) {
      const bossPos = nudgeOutsideObstacles(
        gallery.bossPoint.x,
        gallery.bossPoint.y,
        34,
        mapId,
        'shooting'
      );
      const bossHp = lvl?.boss ? Math.max(18, Math.round(lvl.boss.maxHp / 18)) : 22 + waveNum * 4;
      enemies.push({
        id: `boss_${waveNum}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'boss_yeti',
        x: bossPos.x,
        y: bossPos.y,
        vx: 0,
        vy: 0,
        hp: bossHp,
        maxHp: bossHp,
        fireCd: 1.0,
        orbitAngle: Math.atan2(bossPos.y - ARENA_CENTER_Y, bossPos.x - ARENA_CENTER_X),
        colorway: 'golden_frost',
        archetype: 'boss',
        aiState: 'idle',
        noticeTimer: 0.22,
        alerted: false,
        windupTimer: 0,
        flankSign: 1,
        bossPhase: 1,
        knockResist: ARCHETYPE_PROFILES.boss.knockbackResist,
      });
    }

    s.shooterEnemies = enemies;
  }, []);

  const spawnQuestMonster = useCallback(
    (
      kind: QuestMonsterKind,
      mapId: MapId,
      spawnX?: number,
      spawnY?: number
    ): QuestMonster => {
      const lvl = activeLevelRef.current;
      const hpMult = lvl?.enemyHpMult ?? 1;
      const speedMult = lvl?.enemySpeedMult ?? 1;
      const ang = Math.random() * Math.PI * 2;
      const dist = 420 + Math.random() * 210;
      const rawX = spawnX ?? ARENA_CENTER_X + Math.cos(ang) * dist;
      const rawY = spawnY ?? ARENA_CENTER_Y + Math.sin(ang) * (dist * 0.8);
      const pos = nudgeOutsideObstacles(rawX, rawY, kind === 'boss' ? 46 : 28, mapId);
      const baseHp =
        kind === 'boss'
          ? lvl?.boss?.maxHp ?? 820
          : kind === 'brute'
          ? 260
          : kind === 'wraith'
          ? 135
          : 95;
      const maxHp = Math.round(baseHp * (kind === 'boss' ? 1 : hpMult));
      const baseSpeed =
        kind === 'stalker' ? 168 : kind === 'wraith' ? 136 : kind === 'boss' ? 130 : 114;
      const speed = Math.round(baseSpeed * speedMult);
      const radius = kind === 'boss' ? 44 : kind === 'brute' ? 32 : kind === 'wraith' ? 24 : 22;
      const lvlOrder = lvl?.order ?? 1;
      const arch: EnemyArchetype =
        kind === 'boss'
          ? 'boss'
          : kind === 'brute'
          ? 'tank'
          : kind === 'wraith'
          ? Math.random() < (lvlOrder >= 3 ? 0.36 : 0.15)
            ? 'support'
            : 'shooter'
          : Math.random() < (lvlOrder >= 2 ? 0.45 : 0.2)
          ? 'flanker'
          : 'rusher';
      const prof = ARCHETYPE_PROFILES[arch];
      return {
        id: `mon_${kind}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind,
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        hp: maxHp,
        maxHp,
        speed: Math.round(speed * (kind === 'boss' ? 1 : prof.speedMult * 0.94 + 0.06)),
        radius,
        attackCd: 0.55,
        fireCd: 1.15 + Math.random() * 0.9,
        slamCd: kind === 'boss' ? 4.4 : undefined,
        slowUntil: 0,
        minionsSummoned: false,
        phase3Summoned: false,
        facingX: 0,
        facingY: 1,
        hitUntil: 0,
        archetype: arch,
        aiState: 'idle',
        noticeTimer: prof.reactionDelaySec,
        alerted: false,
        windupTimer: 0,
        flankSign: Math.random() < 0.5 ? 1 : -1,
        retreatTimer: 0,
        supportCd: 3.6,
        stunTimer: 0,
        bossPhase: 1,
        knockResist: prof.knockbackResist,
      };
    },
    []
  );

  const updateTaskProgress = useCallback(
    (taskId: string, newVal: number, player?: LocalYeti) => {
      const s = simRef.current;
      const t = s.tasks.find((item) => item.id === taskId);
      if (!t || t.completed) return;
      t.progress = Math.min(t.target, newVal);
      if (t.progress >= t.target) {
        t.completed = true;
        if (player) {
          player.frostGems += t.rewardGems;
          player.score += 80;
          queueBurst(player.x, player.y, '#34d399', 14);
          queueRing(player.x, player.y, '#34d399', 3.2);
        }
        soundEngine.playPickup('power');
        flashBanner(`Quest Milestone: ${t.title} (+${t.rewardGems} Gems)`);
      }
      setTasks(s.tasks.map((x) => ({ ...x })));
    },
    [flashBanner, queueBurst, queueRing]
  );

  const spawnWeaponLootDrop = useCallback(
    (
      lx: number,
      ly: number,
      bannerLabel?: string,
      forcedKind?: QuestWeaponKind
    ): QuestWeaponKind => {
      const s = simRef.current;
      const player = s.entities.find((e) => e.id === 'player');
      const exclude =
        player?.weaponKind && player.weaponKind !== 'standard'
          ? player.weaponKind
          : undefined;
      const kind = forcedKind || pickRandomQuestWeapon(exclude);
      const spec = getQuestWeaponSpec(kind);

      while (s.weaponPods.length >= 5) {
        s.weaponPods.shift();
      }

      const pos = nudgeOutsideObstacles(lx, ly, 26, mapIdRef.current);
      s.weaponPods.push({
        id: `wp_loot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind,
        x: pos.x,
        y: pos.y,
        expiresAt: Date.now() + 30000,
      });
      queueBurst(pos.x, pos.y, spec.colorHex, 14);
      queueRing(pos.x, pos.y, spec.colorHex, 3.2);
      if (bannerLabel) {
        flashBanner(`${bannerLabel}: ${spec.label} Dropped!`);
      }
      return kind;
    },
    [flashBanner, queueBurst, queueRing]
  );

  const awardMonsterDefeat = useCallback(
    (monster: QuestMonster, player: LocalYeti | undefined, killer?: LocalYeti) => {
      const s = simRef.current;
      s.monstersSlain += 1;
      const pts =
        monster.kind === 'boss'
          ? 450
          : monster.kind === 'brute'
          ? 120
          : monster.kind === 'wraith'
          ? 100
          : 75;
      const drops = monster.kind === 'boss' ? 6 : monster.kind === 'brute' ? 2 : 1;

      if (killer) {
        killer.score += pts;
        killer.knockouts += 1;
      }
      if (player) {
        if (!killer || killer.isBot) {
          player.score += Math.round(pts * 0.5);
        }
        player.wellDrops += drops;
        updateTaskProgress('task_monsters', s.monstersSlain, player);
      }

      const burstCol =
        monster.kind === 'boss'
          ? '#f59e0b'
          : monster.kind === 'wraith'
          ? '#e879f9'
          : '#f43f5e';
      queueBurst(monster.x, monster.y, burstCol, monster.kind === 'boss' ? 24 : 14);
      queueRing(monster.x, monster.y, burstCol, monster.kind === 'boss' ? 3.8 : 2.2);
      soundEngine.playPickup(monster.kind === 'boss' ? 'gem' : 'drop');
      pendingCrowdEventRef.current = {
        kind: monster.kind === 'boss' ? 'finish' : 'overtake',
        worldPos: new THREE.Vector3(
          (monster.x - ARENA_CENTER_X) / 25,
          1.2,
          (monster.y - ARENA_CENTER_Y) / 25
        ),
        radius: 65,
        intensity: monster.kind === 'boss' ? 1.0 : 0.85,
        confetti: monster.kind === 'boss',
      };

      if (Math.random() < (monster.kind === 'boss' ? 1 : 0.64)) {
        const dropPool: Pickup['kind'][] = ['medkit', 'shield', 'shield', 'boost', 'triple', 'gem', 'drop'];
        s.pickups.push({
          id: `mk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          kind: dropPool[Math.floor(Math.random() * dropPool.length)],
          x: monster.x,
          y: monster.y,
          bobOffset: Math.random() * Math.PI * 2,
        });
      }

      const weaponLootChance =
        monster.kind === 'boss'
          ? 1.0
          : monster.kind === 'brute'
          ? 0.45
          : monster.kind === 'wraith'
          ? 0.28
          : 0.18;

      if (Math.random() < weaponLootChance) {
        const scatterAng = Math.random() * Math.PI * 2;
        const dropX = monster.x + Math.cos(scatterAng) * 34;
        const dropY = monster.y + Math.sin(scatterAng) * 34;
        const banner =
          monster.kind === 'boss'
            ? 'Boss Loot'
            : monster.kind === 'brute'
            ? 'Brute Loot'
            : undefined;
        spawnWeaponLootDrop(dropX, dropY, banner);

        if (monster.kind === 'boss' && Math.random() < 0.65) {
          spawnWeaponLootDrop(
            monster.x - Math.cos(scatterAng) * 44,
            monster.y - Math.sin(scatterAng) * 44
          );
        }
      }
    },
    [queueBurst, queueRing, spawnWeaponLootDrop, updateTaskProgress]
  );

  const initSoloMatch = useCallback(
    (overrideGameMode?: GameModeId) => {
      const s = simRef.current;
      const gm = overrideGameMode || gameModeRef.current;
      const mapId = mapIdRef.current;
      const currentYeti = yetiPropRef.current;

      s.elapsed = 0;
      s.shake = 0;
      s.hitsLanded = 0;
      s.cratesSmashed = 0;
      s.wellBanks = 0;
      s.beaconTicks = 0;
      s.snowballs = [];
      s.hazards = [];
      s.pendingBursts = [];
      s.pendingRings = [];
      s.blessingUntil = 0;
      s.ritualCooldownUntil = 0;
      s.tasks = createTasksForMode(gm);
      setTasks(s.tasks.map((x) => ({ ...x })));

      specialCdUntilRef.current = 0;
      shellReflectUntilRef.current = 0;
      decoyClonesRef.current = [];
      laserBeamsRef.current = [];
      const heroStats = getCharacterStatMultipliers(characterIdRef.current);
      const heroMaxHp = Math.round(100 * heroStats.maxHpMult);

      const playerYeti: LocalYeti = {
        id: 'player',
        name: currentYeti?.name || playerName || 'Lofi Cub',
        x: ARENA_CENTER_X,
        y: ARENA_CENTER_Y + 185,
        vx: 0,
        vy: 0,
        hp: heroMaxHp,
        maxHp: heroMaxHp,
        score: 0,
        wellDrops: 0,
        carriedDrops: 0,
        frostGems: 0,
        knockouts: 0,
        isBot: false,
        characterId: characterIdRef.current,
        hat: currentYeti?.equipped.hat || 'hat_goggles',
        scarf: currentYeti?.equipped.scarf || 'scarf_lofi',
        outfit: currentYeti?.equipped.outfit || 'outfit_hoodie',
        trail: currentYeti?.equipped.trail || 'trail_powder',
        colorway: colorwayRef.current,
        dashCd: 0,
        dashTime: 0,
        throwCd: 0,
        throwPulse: 0,
        shieldUntil: 0,
        boostUntil: 0,
        magnetUntil: 0,
        tripleUntil: 0,
        hurtUntil: 0,
        facingX: 0,
        facingY: -1,
        eliminated: false,
        emote: 'none',
        emoteUntil: 0,
        weaponKind: 'standard',
        weaponAmmo: 0,
        weaponUntil: 0,
      };

      if (gm === 'car_racing') {
        s.timeLeft = 180;
        s.ringRadius = ARENA_INITIAL_RING_RADIUS;
        s.raceCountdown = 1.8;
        s.racePadsHit = 0;
        const wps = getRaceTrackWaypoints(mapId);
        const start = wps[0];
        const next = wps[1];
        const trackAngle = Math.atan2(next.y - start.y, next.x - start.x);
        const perpX = -Math.sin(trackAngle);
        const perpY = Math.cos(trackAngle);

        const racerSpecs: {
          id: string;
          name: string;
          isBot: boolean;
          characterId: CharacterId;
          colorway: YetiColorId;
          hat: string;
          scarf: string;
          outfit: string;
          bias: number;
          lane: number;
          rowBack: number;
        }[] = [
          {
            id: 'player',
            name: currentYeti?.name || playerName || 'Lofi Cub',
            isBot: false,
            characterId: characterIdRef.current,
            colorway: colorwayRef.current,
            hat: currentYeti?.equipped.hat || 'hat_goggles',
            scarf: currentYeti?.equipped.scarf || 'scarf_lofi',
            outfit: currentYeti?.equipped.outfit || 'outfit_hoodie',
            bias: 1.0,
            lane: -26,
            rowBack: 22,
          },
          {
            id: 'kart_bucket',
            name: 'Street Bucket Yeti',
            isBot: true,
            characterId: 'street_yeti',
            colorway: colorwayRef.current === 'glacier_mint' ? 'midnight_cyan' : 'glacier_mint',
            hat: 'hat_bucket',
            scarf: 'scarf_none',
            outfit: 'outfit_hoodie',
            bias: 0.99,
            lane: 26,
            rowBack: 22,
          },
          {
            id: 'kart_neon',
            name: 'Neon Yeti',
            isBot: true,
            characterId: 'neon_yeti',
            colorway: colorwayRef.current === 'sunset_ember' ? 'golden_frost' : 'sunset_ember',
            hat: 'hat_none',
            scarf: 'scarf_none',
            outfit: 'outfit_jersey',
            bias: 0.95,
            lane: -26,
            rowBack: 64,
          },
          {
            id: 'kart_mint',
            name: 'Emerald Mint Yeti',
            isBot: true,
            characterId: 'mint_yeti',
            colorway: colorwayRef.current === 'aurora_violet' ? 'classic_lofi' : 'aurora_violet',
            hat: 'hat_goggles',
            scarf: 'scarf_aurora',
            outfit: 'outfit_parka',
            bias: 0.91,
            lane: 26,
            rowBack: 64,
          },
        ];

        s.karts = racerSpecs.map((rs) => ({
          id: rs.id,
          name: rs.name,
          isBot: rs.isBot,
          x: start.x - Math.cos(trackAngle) * rs.rowBack + perpX * rs.lane,
          y: start.y - Math.sin(trackAngle) * rs.rowBack + perpY * rs.lane,
          vx: 0,
          vy: 0,
          angle: trackAngle,
          speed: 0,
          steerInput: 0,
          nitro: 100,
          boostUntil: 0,
          shieldUntil: 0,
          tripleUntil: 0,
          magnetUntil: 0,
          missiles: 0,
          stunUntil: 0,
          hopHeight: 0,
          hopVel: 0,
          rampCdUntil: 0,
          lap: 1,
          nextWp: 1,
          nextCheckpoint: 1,
          checkpointsCleared: 0,
          totalProgress: 0,
          characterId: rs.characterId,
          colorway: rs.colorway,
          hat: rs.hat,
          scarf: rs.scarf,
          outfit: rs.outfit,
          finished: false,
          finishTime: 0,
          dropsCollected: 0,
          gemsCollected: 0,
          score: 0,
          aiSpeedBias: rs.bias,
          aiLaneOffset: rs.lane * 0.45,
        }));
        s.entities = [playerYeti];
        s.smashedRaceObs.clear();

        // Spawn abundant Special Racing Power-Up Orbs across wide 3-lane track
        const racePowerKinds: Pickup['kind'][] = [
          'boost',
          'triple',
          'shield',
          'magnet',
          'medkit',
          'boost',
          'gem',
          'triple',
          'shield',
        ];
        const trackOrbs: Pickup[] = [];
        wps.forEach((wp, idx) => {
          if (idx === 0) return;
          const next = wps[(idx + 1) % wps.length];
          const dx = next.x - wp.x;
          const dy = next.y - wp.y;
          const len = Math.hypot(dx, dy) || 1;
          const px = -dy / len;
          const py = dx / len;
          const laneShift = idx % 3 === 0 ? -52 : idx % 3 === 1 ? 52 : 0;
          const pKind = racePowerKinds[idx % racePowerKinds.length];
          trackOrbs.push({
            id: `rk_${idx}_${Math.random().toString(36).slice(2, 5)}`,
            kind: pKind,
            x: wp.x + px * laneShift,
            y: wp.y + py * laneShift,
            bobOffset: idx * 0.7,
            respawnAt: 0,
          });
        });
        // Build hand-placed strategic power-ups for active level
        const lvl = activeLevelRef.current;
        const strategicOrbs: Pickup[] = [];
        if (lvl) {
          lvl.powerUps.forEach((pu, pIdx) => {
            const wpIdx = Math.min(wps.length - 1, Math.max(1, Math.floor(pu.nx * wps.length)));
            const wp = wps[wpIdx];
            const nextWp = wps[(wpIdx + 1) % wps.length];
            const dx = nextWp.x - wp.x;
            const dy = nextWp.y - wp.y;
            const len = Math.hypot(dx, dy) || 1;
            const laneShift = pu.riskySidePath ? 64 : pIdx % 2 === 0 ? -36 : 36;
            const mappedKind: Pickup['kind'] =
              pu.kind === 'heal' ? 'medkit' : pu.kind;
            strategicOrbs.push({
              id: `strat_rk_${pIdx}_${pu.kind}`,
              kind: mappedKind,
              strategicKind: pu.kind,
              riskySidePath: pu.riskySidePath,
              respawnSeconds: pu.respawnSeconds,
              x: wp.x + (-dy / len) * laneShift,
              y: wp.y + (dx / len) * laneShift,
              bobOffset: pIdx * 0.9,
              respawnAt: 0,
            });
          });
        }
        // Apply level AI speed bias & time limit for racing
        if (lvl) {
          s.timeLeft = lvl.timeLimitSec;
          const aiMult = lvl.aiSpeedMult ?? 1;
          s.karts.forEach((k) => {
            if (k.isBot) k.aiSpeedBias = Math.min(1.22, k.aiSpeedBias * aiMult);
          });
          setHud((prev) => ({
            ...prev,
            totalLaps: lvl.laps ?? 3,
            totalCheckpoints: Math.max(4, Math.min(8, lvl.checkpoints ?? 4)),
          }));
        }
        s.pickups = [...strategicOrbs, ...trackOrbs.slice(0, lvl?.kind === 'bonus' ? trackOrbs.length : 8)];
        s.crates = [];
      } else if (gm === 'shooting') {
        const lvl = activeLevelRef.current;
        s.timeLeft = lvl ? lvl.timeLimitSec : 135;
        s.ringRadius = ARENA_INITIAL_RING_RADIUS;
        s.shooterWave = 1;
        s.shooterElims = 0;
        s.shooterBullseyes = 0;
        s.shooterCombo = 1;
        s.shooterMaxCombo = 1;
        s.shooterComboTimer = 0;
        s.shooterNovaCd = 0;
        s.karts = [];
        const pShootSpawn = nudgeOutsideObstacles(
          ARENA_CENTER_X,
          ARENA_CENTER_Y + 185,
          22,
          mapId,
          'shooting'
        );
        playerYeti.x = pShootSpawn.x;
        playerYeti.y = pShootSpawn.y;
        playerYeti.rageUntil = 0;
        s.entities = [playerYeti];
        const coinPickups: Pickup[] = Array.from(
          { length: lvl?.kind === 'bonus' ? 28 : 10 },
          (_, i) => ({
            ...spawnPickup(i, mapId),
            kind: i % 5 === 0 ? 'gem' : 'drop',
          })
        );
        const stratPickups: Pickup[] = (lvl?.powerUps || []).map((pu, pIdx) => {
          const sx = 240 + pu.nx * (ARENA_W - 480);
          const sy = 200 + pu.ny * (ARENA_H - 400);
          const pos = nudgeOutsideObstacles(sx, sy, 26, mapId, 'shooting');
          return {
            id: `strat_sh_${pIdx}_${pu.kind}`,
            kind: pu.kind === 'heal' ? 'medkit' : pu.kind,
            strategicKind: pu.kind,
            riskySidePath: pu.riskySidePath,
            respawnSeconds: pu.respawnSeconds,
            x: pos.x,
            y: pos.y,
            bobOffset: pIdx * 0.85,
            respawnAt: 0,
          };
        });
        s.pickups = [...stratPickups, ...coinPickups];
        s.crates = Array.from({ length: 8 }, (_, i) => spawnCrate(i, mapId));
        spawnShooterWave(1, mapId);
      } else {
        // 5-Yeti Squad Monster Ambush & Escape Quest
        const lvl = activeLevelRef.current;
        s.timeLeft = lvl ? lvl.timeLimitSec : 180;
        s.ringRadius = ARENA_INITIAL_RING_RADIUS + 40;
        s.nextHazardIn = lvl?.kind === 'bonus' ? 999 : 5.0;
        s.karts = [];
        s.shooterEnemies = [];
        s.monsters = [];
        s.weaponPods = [];
        s.strategicPodStage = 0;
        s.lootDropCd = 9.0;
        s.monstersSlain = 0;
        s.monsterSpawnCd = lvl ? Math.max(1.2, 2.8 / (lvl.spawnRateMult || 1)) : 2.6;
        s.bossSpawned = false;
        s.escaped = false;
        s.activeRelicCharge = 0;
        s.beacon = {
          active: false,
          x: ARENA_CENTER_X,
          y: ARENA_CENTER_Y,
          radius: 78,
          timeLeft: 0,
          nextIn: 12.0,
          tickAccum: 0,
        };

        // Player + 4 Allied Explorers start together as a 5-Yeti quest party
        const pQuestSpawn = nudgeOutsideObstacles(
          ARENA_CENTER_X,
          ARENA_CENTER_Y + 95,
          22,
          mapId,
          'frostwell_quest'
        );
        playerYeti.x = pQuestSpawn.x;
        playerYeti.y = pQuestSpawn.y;
        playerYeti.rageUntil = 0;

        const allySpecs: {
          id: string;
          name: string;
          characterId: CharacterId;
          hat: string;
          scarf: string;
          outfit: string;
          colorway: YetiColorId;
          offX: number;
          offY: number;
        }[] = [
          { id: 'ally_bucket', name: 'Street Bucket Yeti', characterId: 'street_yeti', hat: 'hat_bucket', scarf: 'scarf_none', outfit: 'outfit_hoodie', colorway: 'classic_lofi', offX: -54, offY: 68 },
          { id: 'ally_dojo', name: 'Dojo Yeti', characterId: 'glacier_ronin', hat: 'hat_headband', scarf: 'scarf_none', outfit: 'outfit_none', colorway: 'obsidian_stealth', offX: 54, offY: 68 },
          { id: 'ally_mint', name: 'Emerald Mint Yeti', characterId: 'mint_yeti', hat: 'hat_goggles', scarf: 'scarf_aurora', outfit: 'outfit_parka', colorway: 'glacier_mint', offX: -62, offY: 132 },
          { id: 'ally_neon', name: 'Neon Arcade Yeti', characterId: 'neon_yeti', hat: 'hat_none', scarf: 'scarf_none', outfit: 'outfit_jersey', colorway: 'sakura_frost', offX: 62, offY: 132 },
        ];

        const allies: LocalYeti[] = allySpecs.map((b) => {
          const pos = nudgeOutsideObstacles(
            ARENA_CENTER_X + b.offX,
            ARENA_CENTER_Y + b.offY,
            18,
            mapId
          );
          return {
            id: b.id,
            name: b.name,
            x: pos.x,
            y: pos.y,
            vx: 0,
            vy: 0,
            hp: 120,
            maxHp: 120,
            score: 0,
            wellDrops: 0,
            carriedDrops: 0,
            frostGems: 0,
            knockouts: 0,
            isBot: true,
            characterId: b.characterId,
            hat: b.hat,
            scarf: b.scarf,
            outfit: b.outfit,
            trail: 'trail_powder',
            colorway: b.colorway === colorwayRef.current ? 'midnight_cyan' : b.colorway,
            dashCd: 0,
            dashTime: 0,
            throwCd: 0.9 + Math.random() * 0.6,
            throwPulse: 0,
            shieldUntil: 0,
            boostUntil: 0,
            magnetUntil: 0,
            tripleUntil: 0,
            hurtUntil: 0,
            facingX: 0,
            facingY: -1,
            eliminated: false,
            emote: 'none',
            emoteUntil: 0,
          };
        });

        s.entities = [playerYeti, ...allies];

        // Place 3 Ancient Waystone Relics + Escape Portal uniquely per map layout
        const questLayout = getSurvivalQuestLayout(mapId);
        s.relics = questLayout.relicPoints.map((rp, idx) => {
          const pos = nudgeOutsideObstacles(rp.x, rp.y, 44, mapId, 'frostwell_quest');
          return {
            id: `relic_${idx + 1}`,
            index: idx + 1,
            x: pos.x,
            y: pos.y,
            radius: 96,
            charge: 0,
            completed: false,
          };
        });

        const portalPos = nudgeOutsideObstacles(
          questLayout.portalPoint.x,
          questLayout.portalPoint.y,
          48,
          mapId,
          'frostwell_quest'
        );
        s.escapePortal = {
          open: lvl?.kind === 'bonus',
          x: portalPos.x,
          y: portalPos.y,
          radius: 96,
          extractProgress: 0,
        };

        // Initial Monster Ambush scaled by active LevelConfig
        if (lvl?.kind !== 'bonus') {
          const initialCount = lvl ? Math.max(3, Math.min(8, lvl.enemyCount)) : 4;
          const allowedTypes: QuestMonsterKind[] =
            lvl?.unlockedEnemyTypes && lvl.unlockedEnemyTypes.length > 0
              ? (lvl.unlockedEnemyTypes.map((t) =>
                  t === 'brutes' || t === 'brute'
                    ? 'brute'
                    : t === 'wraiths' || t === 'wraith'
                    ? 'wraith'
                    : 'stalker'
                ) as QuestMonsterKind[])
              : ['stalker', 'wraith', 'brute'];
          s.monsters = Array.from({ length: initialCount }, (_, idx) => {
            const mk = allowedTypes[idx % allowedTypes.length];
            const ang = -Math.PI * 0.85 + idx * ((Math.PI * 1.8) / Math.max(1, initialCount));
            const dist = 420 + (idx % 3) * 40;
            return spawnQuestMonster(
              mk,
              mapId,
              ARENA_CENTER_X + Math.cos(ang) * dist,
              ARENA_CENTER_Y + Math.sin(ang) * (dist * 0.8)
            );
          });
          if (lvl?.boss) {
            s.monsters.push(
              spawnQuestMonster('boss', mapId, ARENA_CENTER_X, ARENA_CENTER_Y - 340)
            );
            s.bossSpawned = true;
          }
        } else {
          s.monsters = [];
        }

        const coinPickups: Pickup[] = Array.from(
          { length: lvl?.kind === 'bonus' ? 32 : 16 },
          (_, i) => ({
            ...spawnPickup(i, mapId),
            kind: i % 4 === 0 ? 'gem' : 'drop',
          })
        );
        const stratPickups: Pickup[] = (lvl?.powerUps || []).map((pu, pIdx) => {
          const sx = 240 + pu.nx * (ARENA_W - 480);
          const sy = 200 + pu.ny * (ARENA_H - 400);
          const pos = nudgeOutsideObstacles(sx, sy, 28, mapId, 'frostwell_quest');
          return {
            id: `strat_sv_${pIdx}_${pu.kind}`,
            kind: pu.kind === 'heal' ? 'medkit' : pu.kind,
            strategicKind: pu.kind,
            riskySidePath: pu.riskySidePath,
            respawnSeconds: pu.respawnSeconds,
            x: pos.x,
            y: pos.y,
            bobOffset: pIdx * 0.9,
            respawnAt: 0,
          };
        });
        s.pickups = [...stratPickups, ...coinPickups];
        s.crates = Array.from({ length: 10 }, (_, i) => spawnCrate(i, mapId));
      }

      setBossHud(null);
      rigVersionDirtyRef.current = true;
    },
    [playerName, spawnCrate, spawnPickup, spawnQuestMonster, spawnShooterWave]
  );

  useEffect(() => {
    initSoloMatch();
  }, [initSoloMatch]);

  const disconnectTunnel = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setTunnelConnected(false);
    tunnelSnapshotRef.current = null;
  }, []);

  const connectTunnel = useCallback((mode: GameModeId = 'frostwell_quest') => {
    disconnectTunnel();
    const pid = `p_${Math.random().toString(36).slice(2, 8)}`;
    tunnelPlayerIdRef.current = pid;
    tunnelStartTimeRef.current = Date.now();
    const mapId = mapIdRef.current;

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const params = new URLSearchParams({
      room: `${mode === 'car_racing' ? 'tunnel-race' : 'tunnel'}-${mapId}`,
      map: mapId,
      mode,
      playerId: pid,
      name: yeti?.name || playerName || 'Lofi Explorer',
      characterId: characterIdRef.current,
      hat: yeti?.equipped.hat || 'hat_goggles',
      scarf: yeti?.equipped.scarf || 'scarf_lofi',
      outfit: yeti?.equipped.outfit || 'outfit_hoodie',
      colorway: colorwayRef.current,
    });

    const ws = new WebSocket(`${proto}//${window.location.host}/ws/tunnel?${params.toString()}`);
    wsRef.current = ws;

    ws.onopen = () => setTunnelConnected(true);

    ws.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data);
        if (data.type === 'tunnel:state' && data.snapshot) {
          const snap: TunnelRoomSnapshot = data.snapshot;
          if (snap.mode === 'car_racing') gameModeRef.current = 'car_racing';
          tunnelSnapshotRef.current = snap;
          setTunnelPlayersCount(snap.players.filter((p) => !p.isBot).length);

          const now = Date.now();
          if (
            snap.blessingUntil &&
            snap.blessingUntil > now &&
            snap.blessingUntil > simRef.current.lastTunnelBlessingUntil
          ) {
            simRef.current.lastTunnelBlessingUntil = snap.blessingUntil;
            queueRing(ARENA_CENTER_X, ARENA_CENTER_Y, '#fde047', 4.8);
            queueRing(ARENA_CENTER_X, ARENA_CENTER_Y, '#22d3ee', 3.6);
            queueBurst(ARENA_CENTER_X, ARENA_CENTER_Y, '#fde047', 22);
            soundEngine.playWellRitual();
            flashBanner(
              `Well Ritual Blessed! +${snap.globalBonusDrops || 25} Global Well Drops Bonus & 2x Drops (15s)!`
            );
          }

          if (typeof snap.globalWellDrops === 'number') {
            const cur = wellImpactRef.current;
            const nextBless = snap.blessingUntil || 0;
            if (
              cur.totalDropsCollected !== snap.globalWellDrops ||
              (cur.blessingUntil || 0) !== nextBless
            ) {
              onWellImpactUpdate({
                ...cur,
                totalDropsCollected: snap.globalWellDrops,
                wellsFunded: Math.floor(snap.globalWellDrops / cur.dropsPerWellMilestone),
                activeBonusDrops: snap.globalBonusDrops || 0,
                blessingUntil: nextBless,
              });
            }
          }

          const me = snap.players.find((p) => p.id === tunnelPlayerIdRef.current);
          if (me) {
            if (snap.mode === 'car_racing') {
              const s = simRef.current;
                s.karts = snap.players.map((p) => ({
                id: p.id,
                name: p.name,
                isBot: p.isBot,
                x: p.x,
                y: p.y,
                vx: p.vx,
                vy: p.vy,
                angle: p.angle || 0,
                speed: p.speed || 0,
                steerInput: 0,
                nitro: p.nitro || 0,
                boostUntil: p.boostUntil || 0,
                shieldUntil: p.shieldUntil || 0,
                tripleUntil: p.tripleUntil || 0,
                magnetUntil: p.magnetUntil || 0,
                lap: p.lap || 1,
                nextWp: p.nextWp || 1,
                nextCheckpoint: p.nextCheckpoint || 1,
                checkpointsCleared: p.checkpointsCleared || 0,
                totalProgress: p.totalProgress || 0,
                score: p.score,
                colorway: p.colorway,
                characterId: p.characterId,
                hat: p.hat,
                scarf: p.scarf,
                outfit: p.outfit,
                finished: p.finished || false,
                finishTime: p.finishTime || 0,
                dropsCollected: p.dropsCollected || 0,
                gemsCollected: p.gemsCollected || 0,
                aiSpeedBias: 1,
                aiLaneOffset: 0,
                missiles: 0,
                stunUntil: 0,
                hopHeight: 0,
                hopVel: 0,
                rampCdUntil: 0,
              }));
              const playerKart = s.karts.find((k) => k.id === tunnelPlayerIdRef.current);
              if (playerKart) {
                const sorted = [...s.karts].sort((a, b) => b.totalProgress - a.totalProgress);
                setHud((prev) => ({
                  ...prev,
                  score: playerKart.score,
                  lap: Math.min(3, playerKart.lap),
                  checkpoint: playerKart.checkpointsCleared,
                  totalCheckpoints: 4,
                  racePos: sorted.findIndex((k) => k.id === playerKart.id) + 1,
                  speedKmh: Math.round(Math.abs(playerKart.speed) * 0.36),
                  nitroPct: Math.round(playerKart.nitro),
                  boostActive: Date.now() < playerKart.boostUntil,
                  countdown: 0,
                }));
                setMinimapData({
                  dots: [
                    ...snap.pickups.map((pk) => ({
                      x: pk.x,
                      y: pk.y,
                      kind: 'powerup' as const,
                      color: getPowerUpRadarColor(pk.kind),
                    })),
                    ...s.karts.map((k) => ({
                      x: k.x,
                      y: k.y,
                      kind: (k.id === tunnelPlayerIdRef.current ? 'player' : 'bot') as MiniMapDot['kind'],
                      color: getYetiColorway(k.colorway).accentHex,
                    })),
                  ],
                  ringRadius: snap.ringRadius,
                  playerAngle: playerKart.angle,
                  nextCheckpoint: playerKart.nextCheckpoint,
                  checkpointsCleared: playerKart.checkpointsCleared,
                });
              }
              if (me.finished && gameStateRef.current === 'PLAYING') {
                const sorted = [...snap.players].sort((a, b) => {
                  if (a.finished && b.finished) return (a.finishTime || 0) - (b.finishTime || 0);
                  if (a.finished) return -1;
                  if (b.finished) return 1;
                  return (b.totalProgress || 0) - (a.totalProgress || 0);
                });
                const rank = sorted.findIndex((p) => p.id === me.id) + 1;
                const runSum: RunSummary = {
                  score: me.score + (rank === 1 ? 420 : rank === 2 ? 260 : 60),
                  wellDrops: (me.dropsCollected || 0) + (rank === 1 ? 10 : rank === 2 ? 7 : 4),
                  frostGems: (me.gemsCollected || 0) + (rank === 1 ? 14 : rank === 2 ? 9 : 5),
                  knockouts: 0,
                  survivalSeconds: Math.max(1, Math.round(me.finishTime || 1)),
                  mode: 'tunnel',
                  gameMode: 'car_racing',
                  mapId: snap.mapId,
                  hitsLanded: 0,
                  cratesSmashed: Math.max(0, (me.lap || 1) - 1),
                  wellBanks: 1,
                  tasksDone: 0,
                  rank,
                  totalContenders: snap.players.length,
                  xpEarned: Math.round(me.score / 5) + 30,
                  extraStatLabel: 'Finish / Laps',
                  extraStatValue: `#${rank} · 3/3 Laps`,
                };
                setSummary(runSum);
                setLifeDepleted(false);
                setClaimStatus('idle');
                setGameState('GAME_OVER');
                soundEngine.playRoundEnd(rank <= 2);
              }
            }
            const distWell = Math.hypot(me.x - ARENA_CENTER_X, me.y - ARENA_CENTER_Y);
            const blessingLeft =
              snap.blessingUntil && snap.blessingUntil > now
                ? Math.ceil((snap.blessingUntil - now) / 1000)
                : 0;
            setHud((prev) => ({
              ...prev,
              score: me.score,
              wellDrops: me.wellDrops,
              carriedDrops: me.carriedDrops,
              frostGems: Math.floor(me.score / 25),
              hp: me.hp,
              maxHp: me.maxHp || 100,
              timeLeft: snap.timeLeft,
              wave: Math.max(1, Math.ceil((150 - snap.timeLeft) / 25)),
              shieldSec: me.shieldUntil > now ? Math.ceil((me.shieldUntil - now) / 1000) : 0,
              boostSec: me.boostUntil > now ? Math.ceil((me.boostUntil - now) / 1000) : 0,
              magnetSec: (me.magnetUntil || 0) > now ? Math.ceil(((me.magnetUntil || 0) - now) / 1000) : 0,
              tripleSec: (me.tripleUntil || 0) > now ? Math.ceil(((me.tripleUntil || 0) - now) / 1000) : 0,
              shieldActive: now < me.shieldUntil,
              boostActive: now < me.boostUntil,
              dashReady: true,
              beaconActive: snap.beacon.active,
              nearWell: distWell <= WELL_RITUAL_RADIUS,
              blessingLeft,
              ritualReady: blessingLeft <= 0,
            }));
            if (snap.mode !== 'car_racing') {
              const pHeading =
                Math.hypot(me.vx, me.vy) > 10 ? Math.atan2(me.vy, me.vx) : -Math.PI / 2;
              setMinimapData({
                dots: [
                  { x: ARENA_CENTER_X, y: ARENA_CENTER_Y, kind: 'well' },
                  ...(snap.beacon.active ? [{ x: snap.beacon.x, y: snap.beacon.y, kind: 'beacon' as const }] : []),
                  ...snap.crates.map((cr) => ({ x: cr.x, y: cr.y, kind: 'crate' as const })),
                  ...snap.pickups
                    .filter((pk) => pk.kind !== 'drop' && pk.kind !== 'gem')
                    .map((pk) => ({
                      x: pk.x,
                      y: pk.y,
                      kind: 'powerup' as const,
                      color: getPowerUpRadarColor(pk.kind),
                    })),
                  ...snap.players
                    .filter((p) => !p.eliminated)
                    .map((p) => ({
                      x: p.x,
                      y: p.y,
                      kind: (p.id === tunnelPlayerIdRef.current ? 'player' : 'bot') as MiniMapDot['kind'],
                      color: getYetiColorway(p.colorway).accentHex,
                    })),
                ],
                ringRadius: snap.ringRadius,
                playerAngle: pHeading,
                nextCheckpoint: 1,
                checkpointsCleared: 0,
              });
            }

            if (snap.mode !== 'car_racing' && me.eliminated && gameStateRef.current === 'PLAYING') {
              const survived = Math.max(5, Math.round((Date.now() - tunnelStartTimeRef.current) / 1000));
              const sorted = [...snap.players].sort((a, b) => b.score - a.score);
              const rank = sorted.findIndex((p) => p.id === me.id) + 1;
              const runSum: RunSummary = {
                score: me.score,
                wellDrops: me.wellDrops,
                frostGems: Math.max(8, Math.floor(me.score / 20)),
                knockouts: 0,
                survivalSeconds: survived,
                mode: 'tunnel',
                gameMode: 'frostwell_quest',
                mapId: snap.mapId,
                hitsLanded: Math.floor(me.score / 60),
                cratesSmashed: 1,
                wellBanks: Math.floor(me.wellDrops / 3),
                tasksDone: me.wellDrops >= 3 ? 1 : 0,
                rank: rank || 1,
                totalContenders: snap.players.length,
                xpEarned: Math.round(me.score / 5) + 25,
              };
              setSummary(runSum);
              setLifeDepleted(true);
              setClaimStatus('idle');
              setGameState('GAME_OVER');
              soundEngine.playRoundEnd(rank === 1);
            }
          }
        }
      } catch {
        // Ignore malformed packets
      }
    };

    ws.onclose = () => setTunnelConnected(false);
  }, [disconnectTunnel, flashBanner, onWellImpactUpdate, playerName, queueBurst, queueRing, yeti]);

  useEffect(() => {
    return () => disconnectTunnel();
  }, [disconnectTunnel]);

  const finishSoloMatch = useCallback(
    (player: LocalYeti, forceWin?: boolean) => {
      const s = simRef.current;
      const gm = gameModeRef.current;
      const tasksDone = s.tasks.filter((t) => t.completed).length;
      const lvl = activeLevelRef.current;
      const gameKey = toProgressionGameKey(gm);

      const handleLevelResult = (
        won: boolean,
        score: number,
        timeSeconds: number,
        healthLeftPct: number,
        collectiblesFound: number,
        collectiblesTarget: number,
        runSum: RunSummary,
        defeated: boolean
      ) => {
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
          setSummary(runSum);
          setLifeDepleted(false);
          setClaimStatus('idle');
          setBossHud(null);
          setLevelCompleteData({
            level: lvl,
            stars,
            score,
            timeSeconds,
            healthLeftPct,
            collectiblesFound,
            collectiblesTarget,
            coinsEarned: lvl.reward.coins,
            unlockedNext: null,
          });
          setGameState('LEVEL_COMPLETE');
          gameStateRef.current = 'LEVEL_COMPLETE';
          soundEngine.playRoundEnd(true);
          pendingCrowdEventRef.current = {
            kind: 'finish',
            worldPos: new THREE.Vector3(0, 1.5, 0),
            radius: 90,
            intensity: 1.0,
            confetti: true,
          };
          if (onLevelCompleteRef.current) {
            void onLevelCompleteRef.current({
              game: gameKey,
              level: lvl.id,
              cleared: true,
              score,
              timeSec: timeSeconds,
              hpPct: healthLeftPct,
              collectiblesFound,
              collectiblesTotal: collectiblesTarget,
              stars,
              coinsEarned: lvl.reward.coins,
              dailyDate: lvl.dailyDate,
              mapId: mapIdRef.current,
            }).then((res) => {
              setLevelCompleteData((prev) =>
                prev && prev.level.id === lvl.id
                  ? {
                      ...prev,
                      coinsEarned: res.coinsEarned,
                      unlockedNext: res.unlockedNext,
                    }
                  : prev
              );
            });
          }
          return true;
        }
        if (defeated) {
          setHud((prev) => ({ ...prev, hp: 0 }));
        }
        setBossHud(null);
        setSummary(runSum);
        setLifeDepleted(defeated);
        setClaimStatus('idle');
        setGameState('GAME_OVER');
        gameStateRef.current = 'GAME_OVER';
        soundEngine.playRoundEnd(won);
        pendingCrowdEventRef.current = {
          kind: won ? 'finish' : 'crash',
          worldPos: new THREE.Vector3(0, 1.5, 0),
          radius: 90,
          intensity: 1.0,
          confetti: won,
        };
        return false;
      };

      if (gm === 'car_racing') {
        const sortedKarts = [...s.karts].sort((a, b) => {
          if (a.finished && b.finished) return a.finishTime - b.finishTime;
          if (a.finished) return -1;
          if (b.finished) return 1;
          return b.totalProgress - a.totalProgress;
        });
        const playerKart = s.karts.find((k) => k.id === 'player')!;
        const rank = Math.max(1, sortedKarts.findIndex((k) => k.id === 'player') + 1);
        const podiumPts = rank === 1 ? 420 : rank === 2 ? 260 : rank === 3 ? 140 : 60;
        const podiumDrops = rank === 1 ? 10 : rank === 2 ? 7 : 4;
        const podiumGems = rank === 1 ? 14 : rank === 2 ? 9 : 5;
        const finalScore = playerKart.score + podiumPts;
        const finalDrops = playerKart.dropsCollected + podiumDrops;
        const finalGems = playerKart.gemsCollected + podiumGems;
        const totalLaps = lvl?.laps ?? 3;
        const won = Boolean(
          forceWin ||
            playerKart.finished ||
            (lvl?.kind === 'bonus' && s.timeLeft <= 0) ||
            (lvl?.kind === 'endless' && s.elapsed >= 30)
        );
        const runSum: RunSummary = {
          score: finalScore,
          wellDrops: finalDrops,
          frostGems: finalGems,
          knockouts: 0,
          survivalSeconds: Math.max(1, Math.round(s.elapsed)),
          mode: 'solo',
          gameMode: 'car_racing',
          mapId: mapIdRef.current,
          hitsLanded: s.racePadsHit,
          cratesSmashed: playerKart.lap - 1,
          wellBanks: 1,
          tasksDone,
          rank,
          totalContenders: s.karts.length,
          xpEarned: Math.round(finalScore / 5) + 30 + tasksDone * 20,
          extraStatLabel: 'Finish / Laps',
          extraStatValue: `#${rank} · ${Math.min(totalLaps, playerKart.lap)}/${totalLaps} Laps`,
        };
        handleLevelResult(
          won,
          finalScore,
          Math.max(1, Math.round(s.elapsed)),
          rank === 1 ? 100 : rank === 2 ? 80 : 60,
          playerKart.dropsCollected,
          lvl?.targetCollectibles ?? 6,
          runSum,
          !won && s.timeLeft <= 0
        );
        return;
      }

      if (gm === 'shooting') {
        const finalScore = player.score + s.shooterMaxCombo * 25;
        const defeated = player.eliminated || player.hp <= 0;
        const won = Boolean(
          !defeated &&
            (forceWin ||
              (lvl?.kind === 'bonus' && s.timeLeft <= 0) ||
              (lvl?.waveCount && s.shooterWave > lvl.waveCount))
        );
        const runSum: RunSummary = {
          score: finalScore,
          wellDrops: player.wellDrops,
          frostGems: Math.max(4, player.frostGems),
          knockouts: s.shooterElims,
          survivalSeconds: Math.max(1, Math.round(s.elapsed)),
          mode: 'solo',
          gameMode: 'shooting',
          mapId: mapIdRef.current,
          hitsLanded: s.hitsLanded,
          cratesSmashed: s.shooterBullseyes,
          wellBanks: s.shooterWave,
          tasksDone,
          rank: defeated ? 2 : 1,
          totalContenders: 1,
          xpEarned: Math.round(finalScore / 5) + 30 + tasksDone * 20,
          extraStatLabel: 'Elims / Streak',
          extraStatValue: `${s.shooterElims} · ${s.shooterMaxCombo}×`,
        };
        handleLevelResult(
          won,
          finalScore,
          Math.max(1, Math.round(s.elapsed)),
          Math.round((Math.max(0, player.hp) / Math.max(1, player.maxHp)) * 100),
          player.wellDrops + player.frostGems,
          lvl?.targetCollectibles ?? 6,
          runSum,
          defeated
        );
        return;
      }

      // Survival 5-Yeti Escape Quest Summary
      const defeated = player.eliminated || player.hp <= 0;
      const won = Boolean(
        !defeated && (forceWin || s.escaped || (lvl?.kind === 'bonus' && s.timeLeft <= 0))
      );
      const squadAlive = s.entities.filter((e) => !e.eliminated).length;
      const relicsDone = s.relics.filter((r) => r.completed).length;
      const escapeBonusPts = won ? 320 + squadAlive * 65 : 0;
      const escapeBonusDrops = won ? 4 + squadAlive * 2 : 0;
      const finalScore = player.score + escapeBonusPts;

      const runSum: RunSummary = {
        score: finalScore,
        wellDrops: player.wellDrops + escapeBonusDrops,
        frostGems: player.frostGems + (won ? 5 : 0),
        knockouts: s.monstersSlain,
        survivalSeconds: Math.max(1, Math.round(s.elapsed)),
        mode: 'solo',
        gameMode: 'frostwell_quest',
        mapId: mapIdRef.current,
        hitsLanded: s.hitsLanded,
        cratesSmashed: s.cratesSmashed,
        wellBanks: relicsDone,
        tasksDone,
        rank: won ? 1 : 2,
        totalContenders: s.entities.length,
        xpEarned: Math.round(finalScore / 5) + 30 + tasksDone * 20,
        extraStatLabel: 'Squad / Slain',
        extraStatValue: `${squadAlive}/${s.entities.length} · ${s.monstersSlain} KO`,
      };
      handleLevelResult(
        won,
        finalScore,
        Math.max(1, Math.round(s.elapsed)),
        Math.round((Math.max(0, player.hp) / Math.max(1, player.maxHp)) * 100),
        player.wellDrops + player.frostGems,
        lvl?.targetCollectibles ?? 6,
        runSum,
        defeated
      );
    },
    []
  );

  const triggerDashOrSpecial = useCallback(() => {
    if (gameStateRef.current !== 'PLAYING') return;
    const s = simRef.current;

    if (gameModeRef.current === 'car_racing') {
      const pk = s.karts.find((k) => k.id === 'player');
      if (!pk || s.raceCountdown > 0) return;
      const now = Date.now();
      if (now < pk.boostUntil) {
        if (pk.boostUntil - now <= 100) {
          dashBufferUntilRef.current = now + 100;
        }
        return;
      }
      if (pk.nitro >= 22 && now >= pk.boostUntil) {
        pk.nitro = Math.max(0, pk.nitro - 35);
        pk.boostUntil = now + 1500;
        soundEngine.playBoost();
        queueBurst(pk.x, pk.y, '#22d3ee', 14);
        queueRing(pk.x, pk.y, '#22d3ee', 3.0);
      }
      return;
    }

    if (gameModeRef.current === 'shooting') {
      const player = s.entities.find((e) => e.id === 'player');
      if (!player || player.eliminated) return;
      if (s.shooterNovaCd > 0) {
        if (s.shooterNovaCd <= 0.1) dashBufferUntilRef.current = Date.now() + 100;
        return;
      }
      s.shooterNovaCd = 2.4;
      soundEngine.playBoost();
      queueBurst(player.x, player.y, '#38bdf8', 18);
      queueRing(player.x, player.y, '#22d3ee', 5.4);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        s.snowballs.push({
          id: `nova_${Date.now()}_${i}`,
          ownerId: 'player',
          x: player.x + Math.cos(a) * 20,
          y: player.y + Math.sin(a) * 20,
          vx: Math.cos(a) * 520,
          vy: Math.sin(a) * 520,
          ttl: 0.72,
          isBlaster: true,
        });
      }
      return;
    }

    if (playModeRef.current === 'tunnel') {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'dash' }));
        soundEngine.playDash();
      }
      return;
    }

    const player = s.entities.find((e) => e.id === 'player');
    if (!player || player.eliminated) return;
    if (player.dashCd > 0) {
      if (player.dashCd <= 0.1) dashBufferUntilRef.current = Date.now() + 100;
      return;
    }

    const dirX = Math.abs(player.vx) > 8 || Math.abs(player.vy) > 8 ? player.vx : player.facingX;
    const dirY = Math.abs(player.vx) > 8 || Math.abs(player.vy) > 8 ? player.vy : player.facingY;
    const mag = Math.hypot(dirX, dirY) || 1;
    player.vx = (dirX / mag) * 510;
    player.vy = (dirY / mag) * 510;
    player.dashCd = 1.45;
    player.dashTime = 0.26;
    player.emote = 'none';
    player.emoteUntil = 0;
    soundEngine.playDash();
    const trailCol = getCosmeticColor(player.trail, getYetiColorway(player.colorway).accentHex);
    queueBurst(player.x, player.y, trailCol, 12);
    queueRing(player.x, player.y, trailCol, 2.8);
  }, [queueBurst, queueRing]);

  const triggerHeroSpecial = useCallback(() => {
    if (gameStateRef.current !== 'PLAYING') return;
    const s = simRef.current;
    const now = Date.now();
    if (now < specialCdUntilRef.current) {
      if (specialCdUntilRef.current - now <= 100) {
        specialBufferUntilRef.current = now + 100;
      }
      return;
    }

    const roster = getRosterCharacter(toRosterCharacterId(characterIdRef.current));
    const stats = getCharacterStatMultipliers(roster.id);
    const special = roster.abilities.special;
    const cdMs = (special.cooldownSec ?? 8) * 1000;

    if (gameModeRef.current === 'car_racing') {
      const pk = s.karts.find((k) => k.id === 'player');
      if (!pk || s.raceCountdown > 0) return;
      specialCdUntilRef.current = now + cdMs;
      pk.boostUntil = now + 2200;
      pk.shieldUntil = now + (special.specialId === 'shell_guard' ? 3000 : 1400);
      pk.nitro = Math.min(100, pk.nitro + 30);
      s.shake = Math.max(s.shake, 0.35);
      soundEngine.playBoost();
      queueBurst(pk.x, pk.y, roster.colors.accentHex, 20);
      queueRing(pk.x, pk.y, roster.colors.accentHex, 4.5);
      setSpecialBanner(special.name);
      window.setTimeout(() => setSpecialBanner((p) => (p === special.name ? null : p)), 1500);
      return;
    }

    const player = s.entities.find((e) => e.id === 'player');
    if (!player || player.eliminated) return;

    specialCdUntilRef.current = now + cdMs;
    const dmgScale = stats.powerMult;
    setSpecialBanner(special.name);
    window.setTimeout(() => setSpecialBanner((p) => (p === special.name ? null : p)), 1500);
    soundEngine.playBoost();

    switch (special.specialId) {
      case 'flurry_rush': {
        const mag = Math.hypot(player.facingX, player.facingY) || 1;
        player.vx = (player.facingX / mag) * 620;
        player.vy = (player.facingY / mag) * 620;
        player.dashTime = 0.36;
        s.shake = Math.max(s.shake, 0.35);
        queueBurst(player.x, player.y, '#7dd3fc', 22);
        queueRing(player.x, player.y, '#38bdf8', 5.2);
        for (const m of s.monsters) {
          if (Math.hypot(m.x - player.x, m.y - player.y) < 165) {
            m.slowUntil = now + 3200;
            m.hp -= Math.round(28 * dmgScale);
            m.hitUntil = now + 260;
          }
        }
        for (const e of s.shooterEnemies) {
          if (Math.hypot(e.x - player.x, e.y - player.y) < 165) {
            e.hp -= Math.round(24 * dmgScale);
            e.vx *= 0.15;
            e.vy *= 0.15;
          }
        }
        break;
      }
      case 'tusk_slam': {
        s.shake = Math.max(s.shake, 0.65);
        queueBurst(player.x, player.y, '#14b8a6', 26);
        queueRing(player.x, player.y, '#2dd4bf', 7.2);
        for (const m of s.monsters) {
          const d = Math.hypot(m.x - player.x, m.y - player.y);
          if (d < 195) {
            const nx = (m.x - player.x) / (d || 1);
            const ny = (m.y - player.y) / (d || 1);
            m.vx += nx * 360;
            m.vy += ny * 360;
            m.hp -= Math.round(42 * dmgScale);
            m.slowUntil = now + 1800;
            m.hitUntil = now + 300;
          }
        }
        for (const e of s.shooterEnemies) {
          const d = Math.hypot(e.x - player.x, e.y - player.y);
          if (d < 195) {
            e.hp -= Math.round(36 * dmgScale);
          }
        }
        break;
      }
      case 'split_signature': {
        decoyClonesRef.current = [
          { x: player.x - 44, y: player.y + 18, expiresAt: now + 5000 },
          { x: player.x + 44, y: player.y - 18, expiresAt: now + 5000 },
        ];
        player.boostUntil = Math.max(player.boostUntil, now + 2600);
        queueBurst(player.x - 44, player.y + 18, '#e879f9', 16);
        queueBurst(player.x + 44, player.y - 18, '#a855f7', 16);
        queueRing(player.x, player.y, '#c084fc', 4.6);
        break;
      }
      case 'tidal_wave': {
        s.shake = Math.max(s.shake, 0.38);
        queueBurst(player.x, player.y, '#38bdf8', 24);
        queueRing(player.x, player.y, '#0ea5e9', 6.8);
        player.hp = Math.min(player.maxHp, player.hp + 28);
        for (const ally of s.entities) {
          if (ally.isBot && !ally.eliminated && Math.hypot(ally.x - player.x, ally.y - player.y) < 220) {
            ally.hp = Math.min(ally.maxHp, ally.hp + 24);
          }
        }
        for (const m of s.monsters) {
          const d = Math.hypot(m.x - player.x, m.y - player.y);
          if (d < 210) {
            const nx = (m.x - player.x) / (d || 1);
            const ny = (m.y - player.y) / (d || 1);
            m.vx += nx * 420;
            m.vy += ny * 420;
            m.hp -= Math.round(22 * dmgScale);
          }
        }
        break;
      }
      case 'shell_guard': {
        player.shieldUntil = Math.max(player.shieldUntil, now + 3200);
        shellReflectUntilRef.current = now + 3200;
        queueBurst(player.x, player.y, '#facc15', 22);
        queueRing(player.x, player.y, '#2dd4bf', 4.8);
        break;
      }
      case 'liquidity_burst': {
        s.shake = Math.max(s.shake, 0.6);
        queueBurst(player.x, player.y, '#10b981', 28);
        queueRing(player.x, player.y, '#34d399', 7.6);
        for (const m of s.monsters) {
          const d = Math.hypot(m.x - player.x, m.y - player.y);
          if (d < 240) {
            const nx = (player.x - m.x) / (d || 1);
            const ny = (player.y - m.y) / (d || 1);
            m.vx += nx * 320;
            m.vy += ny * 320;
            m.hp -= Math.round(48 * dmgScale);
            m.hitUntil = now + 300;
          }
        }
        for (const e of s.shooterEnemies) {
          if (Math.hypot(e.x - player.x, e.y - player.y) < 240) {
            e.hp -= Math.round(44 * dmgScale);
          }
        }
        break;
      }
      case 'bubble_barrage': {
        queueBurst(player.x, player.y, '#fb7185', 20);
        queueRing(player.x, player.y, '#7dd3fc', 4.4);
        const baseAngle = Math.atan2(player.facingY, player.facingX);
        for (let i = 0; i < 10; i++) {
          const spread = (i - 4.5) * 0.14;
          const a = baseAngle + spread;
          s.snowballs.push({
            id: `bubble_${now}_${i}`,
            ownerId: 'player',
            x: player.x + Math.cos(a) * 18,
            y: player.y + Math.sin(a) * 18,
            vx: Math.cos(a) * 520,
            vy: Math.sin(a) * 520,
            ttl: 0.95,
            isBlaster: true,
          });
        }
        break;
      }
      case 'consensus_overload': {
        s.shake = Math.max(s.shake, 0.55);
        const targets: Array<{ x: number; y: number }> = [{ x: player.x, y: player.y }];
        let curX = player.x;
        let curY = player.y;
        const used = new Set<string>();
        for (let hop = 0; hop < 5; hop++) {
          let bestDist = 260;
          let bestM: QuestMonster | null = null;
          let bestE: ShooterEnemy | null = null;
          for (const m of s.monsters) {
            if (used.has(m.id) || m.hp <= 0) continue;
            const d = Math.hypot(m.x - curX, m.y - curY);
            if (d < bestDist) {
              bestDist = d;
              bestM = m;
              bestE = null;
            }
          }
          for (const e of s.shooterEnemies) {
            if (used.has(e.id) || e.hp <= 0) continue;
            const d = Math.hypot(e.x - curX, e.y - curY);
            if (d < bestDist) {
              bestDist = d;
              bestE = e;
              bestM = null;
            }
          }
          if (bestM) {
            used.add(bestM.id);
            bestM.hp -= Math.round(52 * dmgScale);
            bestM.hitUntil = now + 320;
            curX = bestM.x;
            curY = bestM.y;
            targets.push({ x: curX, y: curY });
            queueBurst(curX, curY, '#22d3ee', 14);
          } else if (bestE) {
            used.add(bestE.id);
            bestE.hp -= Math.round(48 * dmgScale);
            curX = bestE.x;
            curY = bestE.y;
            targets.push({ x: curX, y: curY });
            queueBurst(curX, curY, '#22d3ee', 14);
          } else {
            if (hop === 0) {
              const tx = player.x + player.facingX * 220;
              const ty = player.y + player.facingY * 220;
              targets.push({ x: tx, y: ty });
              queueBurst(tx, ty, '#22d3ee', 16);
            }
            break;
          }
        }
        laserBeamsRef.current.push({ points: targets, expiresAt: now + 450 });
        queueRing(player.x, player.y, '#00f5ff', 5.8);
        break;
      }
    }
  }, [queueBurst, queueRing]);

  const damageDestructibleProp = useCallback(
    (
      index: number,
      damage: number,
      attacker?: LocalYeti | null,
      impactLabel?: string
    ): boolean => {
      const s = simRef.current;
      const cr = s.crates[index];
      if (!cr) return false;
      const nowMs = Date.now();
      const mapId = mapIdRef.current;
      const propKind: DestructiblePropKind = cr.kind || 'ice_crate';

      cr.hp -= damage;
      cr.hitFlashUntil = nowMs + 220;

      const primaryCol =
        mapId === 'volcanic_springs'
          ? propKind === 'ice_pillar'
            ? '#fb923c'
            : propKind === 'frozen_barrel'
            ? '#f97316'
            : '#fbbf24'
          : mapId === 'aurora_summit'
          ? propKind === 'ice_pillar'
            ? '#2dd4bf'
            : propKind === 'frozen_barrel'
            ? '#c084fc'
            : '#67e8f9'
          : propKind === 'ice_pillar'
          ? '#7dd3fc'
          : propKind === 'frozen_barrel'
          ? '#38bdf8'
          : '#fde047';

      const secondaryCol =
        propKind === 'ice_pillar'
          ? '#e0f2fe'
          : propKind === 'frozen_barrel'
          ? '#fde047'
          : '#ffffff';

      if (cr.hp > 0) {
        queueBurst(cr.x, cr.y, primaryCol, 8);
        queueBurst(cr.x, cr.y, secondaryCol, 4);
        queueRing(cr.x, cr.y, primaryCol, 1.5);
        if (attacker && !attacker.isBot) {
          soundEngine.playPunch(false);
          s.shake = Math.max(s.shake, 0.14);
        }
        return false;
      }

      queueBurst(cr.x, cr.y, primaryCol, propKind === 'ice_pillar' ? 18 : 15);
      queueBurst(cr.x, cr.y, secondaryCol, 10);
      queueRing(cr.x, cr.y, primaryCol, propKind === 'ice_pillar' ? 3.2 : 2.6);
      queueRing(cr.x, cr.y, secondaryCol, 1.9);

      const powerPool: Pickup['kind'][] =
        propKind === 'ice_pillar'
          ? ['shield', 'triple', 'magnet', 'boost', 'medkit', 'gem']
          : propKind === 'frozen_barrel'
          ? ['boost', 'shield', 'triple', 'medkit', 'magnet', 'gem']
          : ['gem', 'shield', 'boost', 'magnet', 'triple', 'medkit'];
      const droppedKind = powerPool[Math.floor(Math.random() * powerPool.length)];
      s.pickups.push({
        id: `prop_pk_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
        kind: droppedKind,
        x: cr.x,
        y: cr.y,
        bobOffset: Math.random() * Math.PI * 2,
      });

      if (propKind === 'frozen_barrel') {
        const splashAngle = Math.random() * Math.PI * 2;
        s.pickups.push({
          id: `prop_drop_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
          kind: 'drop',
          x: cr.x + Math.cos(splashAngle) * 26,
          y: cr.y + Math.sin(splashAngle) * 26,
          bobOffset: Math.random() * Math.PI * 2,
        });
      }

      let droppedWeaponLabel = '';
      if (gameModeRef.current === 'frostwell_quest') {
        const weaponChance =
          propKind === 'ice_pillar' ? 0.38 : propKind === 'frozen_barrel' ? 0.32 : 0.26;
        if (Math.random() < weaponChance) {
          const wAng = Math.random() * Math.PI * 2;
          const droppedWep = spawnWeaponLootDrop(
            cr.x + Math.cos(wAng) * 34,
            cr.y + Math.sin(wAng) * 34
          );
          droppedWeaponLabel = ` + ${getQuestWeaponSpec(droppedWep).shortLabel} Loot!`;
        }
      }

      s.crates.splice(index, 1);

      if (attacker) {
        const pts = propKind === 'ice_pillar' ? 75 : propKind === 'frozen_barrel' ? 65 : 55;
        attacker.score += pts;
        if (!attacker.isBot) {
          s.cratesSmashed += 1;
          s.shake = Math.max(s.shake, 0.34);
          soundEngine.playSlam();
          soundEngine.playPickup('gem');
          if (gameModeRef.current === 'frostwell_quest') {
            updateTaskProgress('task_crates', s.cratesSmashed + s.beaconTicks, attacker);
          }
          const propName =
            propKind === 'ice_pillar'
              ? mapId === 'volcanic_springs'
                ? 'Magma Pillar'
                : mapId === 'aurora_summit'
                ? 'Prism Pillar'
                : 'Ice Pillar'
              : propKind === 'frozen_barrel'
              ? mapId === 'volcanic_springs'
                ? 'Ember Barrel'
                : 'Frozen Barrel'
              : 'Supply Crate';
          const dropLabel =
            droppedKind === 'shield'
              ? 'Frost Shield (10s)'
              : droppedKind === 'boost'
              ? 'Turbo Surge'
              : droppedKind === 'magnet'
              ? 'Drop Magnet'
              : droppedKind === 'triple'
              ? 'Tri-Shot'
              : droppedKind === 'medkit'
              ? 'Medkit (+30 HP)'
              : 'Frost Gem';
          flashBanner(
            `${impactLabel ? `${impactLabel}: ` : ''}${propName} Shattered! Dropped ${dropLabel}${droppedWeaponLabel}`
          );
        }
      }
      return true;
    },
    [flashBanner, queueBurst, queueRing, spawnWeaponLootDrop, updateTaskProgress]
  );

  const triggerMelee = useCallback(() => {
    if (gameStateRef.current !== 'PLAYING' || gameModeRef.current === 'car_racing') return;
    if (playModeRef.current === 'tunnel') {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'melee' }));
        soundEngine.playHit();
      }
      return;
    }

    const s = simRef.current;
    if (s.meleeCd > 0) return;
    const player = s.entities.find((e) => e.id === 'player');
    if (!player || player.eliminated) return;
    const nowMs = Date.now();
    const activeWep: 'standard' | QuestWeaponKind =
      gameModeRef.current === 'frostwell_quest' &&
      player.weaponKind &&
      player.weaponKind !== 'standard' &&
      (player.weaponAmmo || 0) > 0 &&
      nowMs < (player.weaponUntil || 0)
        ? player.weaponKind
        : 'standard';

    s.meleeCd = activeWep === 'frost_spear' ? 0.42 : activeWep === 'ice_axe' ? 0.48 : 0.55;
    player.throwPulse = 0.28;
    player.facingX = player.facingX || 0;
    player.facingY = player.facingY || -1;
    const forwardDist = activeWep === 'frost_spear' ? 98 : activeWep === 'ice_axe' ? 84 : 78;
    const hitX = player.x + player.facingX * forwardDist;
    const hitY = player.y + player.facingY * forwardDist;
    let hitCount = 0;

    if (gameModeRef.current === 'shooting') {
      for (const enemy of s.shooterEnemies) {
        if (Math.hypot(enemy.x - hitX, enemy.y - hitY) < (enemy.kind === 'boss_yeti' ? 62 : 48)) {
          enemy.hp -= enemy.kind === 'boss_yeti' ? 2 : 3;
          hitCount += 1;
          if (enemy.hp <= 0) {
            s.shooterElims += 1;
            player.score += enemy.kind === 'boss_yeti' ? 500 : 100;
          }
        }
      }
      s.shooterEnemies = s.shooterEnemies.filter((enemy) => enemy.hp > 0);
    } else {
      const hasIceAxe = activeWep === 'ice_axe';
      const hasFrostSpear = activeWep === 'frost_spear';
      const hasGlaive = activeWep === 'plasma_glaive';
      const isMeleeBoosted = hasIceAxe || hasFrostSpear || hasGlaive;

      const meleeDmg = hasIceAxe ? 135 : hasGlaive ? 115 : hasFrostSpear ? 105 : 46;
      const meleeReach = hasIceAxe ? 98 : hasGlaive ? 92 : hasFrostSpear ? 78 : 46;
      const knockbackForce = hasIceAxe ? 310 : hasGlaive ? 290 : hasFrostSpear ? 275 : 180;

      if (isMeleeBoosted) {
        player.weaponAmmo = Math.max(0, (player.weaponAmmo || 1) - 1);
        if (player.weaponAmmo <= 0) player.weaponKind = 'standard';
      }

      for (let mIdx = s.monsters.length - 1; mIdx >= 0; mIdx--) {
        const mon = s.monsters[mIdx];
        const nearStrike = Math.hypot(mon.x - hitX, mon.y - hitY) < mon.radius + meleeReach;
        const nearCleave =
          hasIceAxe && Math.hypot(mon.x - player.x, mon.y - player.y) < mon.radius + 78;
        if (nearStrike || nearCleave) {
          mon.hp = Math.max(0, mon.hp - meleeDmg);
          mon.hitUntil = nowMs + 250;
          if (hasIceAxe || hasFrostSpear) {
            mon.slowUntil = nowMs + (hasIceAxe ? 2600 : 2100);
          }
          const kbMag = Math.hypot(mon.x - player.x, mon.y - player.y) || 1;
          mon.vx += ((mon.x - player.x) / kbMag) * knockbackForce;
          mon.vy += ((mon.y - player.y) / kbMag) * knockbackForce;
          player.score += isMeleeBoosted ? 60 : 30;
          s.hitsLanded += 1;
          hitCount += 1;
          if (mon.hp <= 0) {
            awardMonsterDefeat(mon, player, player);
            s.monsters.splice(mIdx, 1);
          }
        }
      }
    }

    let brokeProp = false;
    const propDmg = activeWep === 'ice_axe' ? 3 : 2;
    const propHitLabel =
      activeWep === 'ice_axe'
        ? 'Ice-Axe Cleave'
        : activeWep === 'frost_spear'
        ? 'Frost-Spear Thrust'
        : 'Sword Smash';
    for (let c = s.crates.length - 1; c >= 0; c--) {
      const cr = s.crates[c];
      const propRadius = cr.radius || 22;
      if (
        Math.hypot(cr.x - hitX, cr.y - hitY) < propRadius + 42 ||
        Math.hypot(cr.x - player.x, cr.y - player.y) < propRadius + 34
      ) {
        hitCount += 1;
        const destroyed = damageDestructibleProp(c, propDmg, player, propHitLabel);
        if (destroyed) brokeProp = true;
      }
    }

    const slashCol =
      activeWep === 'ice_axe'
        ? '#22d3ee'
        : activeWep === 'frost_spear'
        ? '#60a5fa'
        : activeWep === 'plasma_glaive'
        ? '#e879f9'
        : '#facc15';
    queueBurst(hitX, hitY, slashCol, hitCount ? 18 : 7);
    queueRing(
      hitX,
      hitY,
      slashCol,
      activeWep === 'ice_axe' ? 3.8 : activeWep === 'plasma_glaive' ? 3.4 : activeWep === 'frost_spear' ? 2.9 : 2.2
    );
    if (hitCount) {
      soundEngine.playPunch(true);
    }
    if (hitCount && !brokeProp) {
      flashBanner(
        activeWep === 'ice_axe'
          ? `Glacial Ice-Axe Cleave! ${hitCount} chilled`
          : activeWep === 'frost_spear'
          ? `Frost-Spear Lunge! ${hitCount} skewered`
          : activeWep === 'plasma_glaive'
          ? `Plasma Glaive Cleave! ${hitCount} hit${hitCount === 1 ? '' : 's'}`
          : `Yeti Sword Strike! ${hitCount} hit${hitCount === 1 ? '' : 's'}`
      );
    }
  }, [awardMonsterDefeat, damageDestructibleProp, flashBanner, queueBurst, queueRing]);

  const triggerThrowOrFire = useCallback((aimLogicalX?: number, aimLogicalY?: number) => {
    if (gameStateRef.current !== 'PLAYING') return;
    if (gameModeRef.current === 'car_racing') {
      const s = simRef.current;
      const pk = s.karts.find((k) => k.id === 'player');
      if (!pk || s.raceCountdown > 0 || pk.missiles <= 0) return;
      pk.missiles -= 1;
      const sx = Math.cos(pk.angle);
      const sy = Math.sin(pk.angle);
      s.snowballs.push({
        id: `race_msl_${Date.now()}_${Math.random()}`,
        ownerId: 'player',
        x: pk.x + sx * 26,
        y: pk.y + sy * 26,
        vx: sx * 920,
        vy: sy * 920,
        ttl: 1.9,
        isBlaster: true,
        weaponKind: 'rail_scatter',
      });
      soundEngine.playBoost();
      queueBurst(pk.x + sx * 24, pk.y + sy * 24, '#c084fc', 8);
      return;
    }

    if (playModeRef.current === 'tunnel') {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        const me = tunnelSnapshotRef.current?.players.find(
          (p) => p.id === tunnelPlayerIdRef.current
        );
        const dx = aimLogicalX !== undefined && me ? aimLogicalX - me.x : undefined;
        const dy = aimLogicalY !== undefined && me ? aimLogicalY - me.y : undefined;
        wsRef.current.send(JSON.stringify({ type: 'throw', aimX: dx, aimY: dy }));
        soundEngine.playThrow();
      }
      return;
    }

    const player = simRef.current.entities.find((e) => e.id === 'player');
    if (!player || player.eliminated) return;
    if (player.throwCd > 0) {
      if (player.throwCd <= 0.1) {
        throwBufferRef.current = {
          expiresAt: Date.now() + 100,
          aimX: aimLogicalX,
          aimY: aimLogicalY,
        };
      }
      return;
    }

    const nowMs = Date.now();
    const isShooter = gameModeRef.current === 'shooting';
    if (!isShooter && player.weaponKind && player.weaponKind !== 'standard') {
      if ((player.weaponAmmo || 0) <= 0 || nowMs >= (player.weaponUntil || 0)) {
        player.weaponKind = 'standard';
        player.weaponAmmo = 0;
      }
    }
    const activeWep: 'standard' | QuestWeaponKind =
      !isShooter && player.weaponKind && player.weaponKind !== 'standard'
        ? player.weaponKind
        : 'standard';

    let dirX = player.facingX;
    let dirY = player.facingY;
    const tx = aimLogicalX ?? (isShooter ? aimLogicalRef.current.x : undefined);
    const ty = aimLogicalY ?? (isShooter ? aimLogicalRef.current.y : undefined);
    if (tx !== undefined && ty !== undefined) {
      const dx = tx - player.x;
      const dy = ty - player.y;
      const mag = Math.hypot(dx, dy);
      if (mag > 4) {
        dirX = dx / mag;
        dirY = dy / mag;
        player.facingX = dirX;
        player.facingY = dirY;
      }
    }

    const boostMult = nowMs < player.boostUntil ? 0.55 : 1;
    player.throwCd =
      (isShooter
        ? 0.17
        : activeWep === 'rail_scatter'
        ? 0.24
        : activeWep === 'frost_spear'
        ? 0.26
        : activeWep === 'plasma_glaive'
        ? 0.32
        : activeWep === 'ice_axe'
        ? 0.34
        : activeWep === 'cryo_cannon'
        ? 0.36
        : 0.38) * boostMult;
    player.throwPulse = 0.22;
    player.emote = 'none';
    player.emoteUntil = 0;

    const boltSpeed = isShooter
      ? 680
      : activeWep === 'frost_spear'
      ? 900
      : activeWep === 'rail_scatter'
      ? 820
      : activeWep === 'plasma_glaive'
      ? 620
      : activeWep === 'ice_axe'
      ? 600
      : activeWep === 'cryo_cannon'
      ? 580
      : 480;
    const baseAngle = Math.atan2(dirY, dirX);
    const hasTriple = nowMs < player.tripleUntil;
    const spreadAngles =
      activeWep === 'rail_scatter'
        ? [-0.14, 0, 0.14]
        : hasTriple
        ? [-0.18, 0, 0.18]
        : [0];
    const isPiercing = activeWep === 'plasma_glaive' || activeWep === 'frost_spear';

    spreadAngles.forEach((off, idx) => {
      const ang = baseAngle + off;
      const sx = Math.cos(ang);
      const sy = Math.sin(ang);
      simRef.current.snowballs.push({
        id: `sb_${nowMs}_${idx}_${Math.random()}`,
        ownerId: player.id,
        x: player.x + sx * 22,
        y: player.y + sy * 22,
        vx: sx * boltSpeed,
        vy: sy * boltSpeed,
        ttl: isShooter ? 1.25 : activeWep === 'frost_spear' ? 1.5 : 1.45,
        isBlaster: isShooter || activeWep !== 'standard',
        weaponKind: activeWep === 'standard' ? undefined : activeWep,
        piercing: isPiercing,
        hitIds: isPiercing ? [] : undefined,
        damage:
          activeWep === 'frost_spear'
            ? 84
            : activeWep === 'ice_axe'
            ? 74
            : activeWep === 'plasma_glaive'
            ? 64
            : activeWep === 'cryo_cannon'
            ? 58
            : activeWep === 'rail_scatter'
            ? 46
            : undefined,
      });
    });

    if (activeWep !== 'standard') {
      player.weaponAmmo = Math.max(0, (player.weaponAmmo || 1) - 1);
      if (player.weaponAmmo <= 0) {
        player.weaponKind = 'standard';
      }
      soundEngine.playBlaster();
    } else if (isShooter) {
      soundEngine.playBlaster();
    } else {
      soundEngine.playThrow();
    }
  }, []);

  const triggerWellRitualBlessing = useCallback(
    (kind: 'wave' | 'dance', participants: LocalYeti[]) => {
      const s = simRef.current;
      const nowMs = Date.now();
      s.blessingUntil = nowMs + 15000;
      s.ritualCooldownUntil = nowMs + 16000;

      for (const participant of participants) {
        participant.wellDrops += 2;
        participant.score += 65;
        participant.hp = Math.min(participant.maxHp, participant.hp + 25);
      }

      queueRing(ARENA_CENTER_X, ARENA_CENTER_Y, '#fde047', 4.8);
      queueRing(ARENA_CENTER_X, ARENA_CENTER_Y, '#22d3ee', 3.6);
      queueBurst(ARENA_CENTER_X, ARENA_CENTER_Y, '#fde047', 22);
      soundEngine.playWellRitual();

      const bonusDrops = kind === 'dance' ? 30 : 25;
      flashBanner(
        `Well Ritual Blessed! +${bonusDrops} Global Well Drops Bonus & 2x Drops (15s)!`
      );

      fetch('/api/well/ritual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.wellImpact) {
            onWellImpactUpdate(data.wellImpact);
          }
        })
        .catch(() => {});
    },
    [flashBanner, onWellImpactUpdate, queueBurst, queueRing]
  );

  const triggerEmote = useCallback(
    (kind: 'wave' | 'dance') => {
      if (gameStateRef.current !== 'PLAYING' || gameModeRef.current !== 'frostwell_quest') return;

      if (playModeRef.current === 'tunnel') {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'emote', emote: kind }));
          soundEngine.playEmote(kind);
          flashBanner(kind === 'wave' ? 'You wave to nearby Yetis!' : 'Frost Groove Dance!');
        }
        return;
      }

      const player = simRef.current.entities.find((e) => e.id === 'player');
      if (!player || player.eliminated) return;

      const nowMs = Date.now();
      player.emote = kind;
      player.emoteUntil = nowMs + (kind === 'dance' ? 3200 : 2400);

      const accent = getYetiColorway(player.colorway).accentHex;
      queueBurst(player.x, player.y, accent, kind === 'dance' ? 12 : 8);
      queueRing(player.x, player.y, accent, kind === 'dance' ? 2.8 : 2.1);
      soundEngine.playEmote(kind);

      const playerNearWell =
        Math.hypot(player.x - ARENA_CENTER_X, player.y - ARENA_CENTER_Y) <= WELL_RITUAL_RADIUS;
      const responders: string[] = [];
      for (const other of simRef.current.entities) {
        if (!other.isBot || other.eliminated) continue;
        const nearPlayer = Math.hypot(other.x - player.x, other.y - player.y) < 260;
        const nearWellCall =
          playerNearWell &&
          Math.hypot(other.x - ARENA_CENTER_X, other.y - ARENA_CENTER_Y) < 320;
        if (nearPlayer || nearWellCall) {
          other.emote = kind;
          other.emoteUntil = nowMs + 2800;
          if (playerNearWell) {
            other.gatherAtWellUntil = nowMs + 2400;
          }
          responders.push(other.name);
          queueBurst(other.x, other.y, getYetiColorway(other.colorway).accentHex, 6);
        }
      }

      if (playerNearWell && responders.length > 0) {
        flashBanner(`Well Ritual started! ${responders.join(' & ')} gathering at the Well...`);
      } else if (responders.length > 0) {
        flashBanner(
          kind === 'wave'
            ? `You waved! ${responders.join(' & ')} waved back!`
            : `Frost Groove Dance! ${responders.join(' & ')} joined in!`
        );
      } else {
        flashBanner(kind === 'wave' ? 'You wave to nearby Yetis!' : 'Frost Groove Dance!');
      }
    },
    [flashBanner, queueBurst, queueRing]
  );

  const startGame = useCallback(
    (selectedMode: PlayMode, gmOverride?: GameModeId, levelOverride?: LevelId) => {
      const gm = gmOverride || gameModeRef.current;
      const effectiveMode: PlayMode =
        selectedMode === 'tunnel' && (gm === 'frostwell_quest' || gm === 'car_racing') ? 'tunnel' : 'solo';
      setPlayMode(effectiveMode);
      playModeRef.current = effectiveMode;
      setSummary(null);
      setLevelCompleteData(null);
      setBossHud(null);
      setLifeDepleted(false);
      setClaimStatus('idle');
      if (effectiveMode === 'solo') {
        const chosenLevelId = levelOverride || selectedLevelId;
        setSelectedLevelId(chosenLevelId);
        const cfg = getLevelConfig(toProgressionGameKey(gm), chosenLevelId);
        activeLevelRef.current = cfg;
        disconnectTunnel();
        const nextSeed = cfg.kind === 'daily' && cfg.dailySeed
          ? cfg.dailySeed
          : rotateMapLayoutSeed(mapIdRef.current);
        if (cfg.kind === 'daily' && cfg.dailySeed) {
          setActiveMapLayoutSeed(mapIdRef.current, cfg.dailySeed);
        }
        layoutSeedRef.current = nextSeed;
        setLayoutSeed(nextSeed);
        mapDirtyRef.current = true;
        initSoloMatch(gm);
      } else {
        activeLevelRef.current = null;
        setActiveMapLayoutSeed(mapIdRef.current, 0);
        layoutSeedRef.current = 0;
        setLayoutSeed(0);
        mapDirtyRef.current = true;
        connectTunnel(gm);
      }
      setMobileMenuOpen(false);
      setColorPopoverOpen(false);
      touchLookYawRef.current = 0;
      setGameState('PLAYING');
      gameStateRef.current = 'PLAYING';
      const viewport = viewportRef.current;
      if (isMobileDeviceRef.current) {
        void requestLandscapeOrientation(viewport);
      } else if (viewport && document.fullscreenEnabled && !document.fullscreenElement) {
        void viewport.requestFullscreen().catch(() => {});
      }
      const lvl = activeLevelRef.current;
      if (lvl) {
        flashBanner(`${lvl.title}: ${lvl.objective}`);
      } else if (gm === 'car_racing') {
        flashBanner('Beach Buggy Circuit! Clear Checkpoints 1–4 & Grab Orbs');
      } else if (gm === 'shooting') {
        flashBanner('Wave 1: Aim with Mouse, Grab Power-Ups & Shatter Drones!');
      } else {
        flashBanner('5-Yeti Quest! Awaken 3 Waystones, Slay Monsters & Escape!');
      }
    },
    [connectTunnel, disconnectTunnel, flashBanner, initSoloMatch, selectedLevelId]
  );

  const toggleFullscreen = useCallback(() => {
    const viewport = viewportRef.current;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
      setIsTheaterFullscreen(false);
      return;
    }
    if (isTheaterFullscreen) {
      setIsTheaterFullscreen(false);
      return;
    }
    if (viewport && document.fullscreenEnabled) {
      void viewport.requestFullscreen().catch(() => {
        setIsTheaterFullscreen(true);
      });
    } else {
      setIsTheaterFullscreen(true);
    }
  }, [isTheaterFullscreen]);

  useEffect(() => {
    const onFsChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (fs) setIsTheaterFullscreen(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const clearArenaInputs = useCallback(() => {
    keysRef.current = {};
    pointerDownRef.current = false;
    touchFireHeldRef.current = false;
    touchDirRef.current = { dx: 0, dy: 0 };
    padPointerIdRef.current = null;
    lookPointerRef.current = null;
    setPadKnob({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    onPlayingStateChange?.(gameState === 'PLAYING' || gameState === 'PAUSED');
  }, [gameState, onPlayingStateChange]);

  useEffect(() => {
    return () => {
      onPlayingStateChange?.(false);
    };
  }, [onPlayingStateChange]);

  useEffect(() => {
    portraitBlockedRef.current = isPortraitBlocked;
  }, [isPortraitBlocked]);

  useEffect(() => {
    togglesOpenRef.current = togglesOpen;
  }, [togglesOpen]);

  useEffect(() => {
    mobileMenuOpenRef.current = mobileMenuOpen;
  }, [mobileMenuOpen]);

  useEffect(() => {
    autoFireRef.current = mobilePrefs.autoFire;
  }, [mobilePrefs.autoFire]);

  useEffect(() => {
    isMobileDeviceRef.current = isMobileDevice;
  }, [isMobileDevice]);

  useEffect(() => {
    if (gameState !== 'PLAYING' || isPortraitBlocked || togglesOpen || mobileMenuOpen) {
      clearArenaInputs();
    }
  }, [gameState, isPortraitBlocked, togglesOpen, mobileMenuOpen, clearArenaInputs]);

  const openGameMapLauncher = useCallback((step: LauncherStep = 'choose_game') => {
    disconnectTunnel();
    clearArenaInputs();
    setIsTheaterFullscreen(false);
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
    setLauncherStep(step);
    setGameState('TITLE_MENU');
    gameStateRef.current = 'TITLE_MENU';
  }, [clearArenaInputs, disconnectTunnel]);

  // Keyboard Listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        if (gameStateRef.current === 'PLAYING') e.preventDefault();
      }
      keysRef.current[e.key.toLowerCase()] = true;

      if (e.key === ' ') {
        triggerDashOrSpecial();
      } else if (e.key.toLowerCase() === 'q' || e.key.toLowerCase() === 'r') {
        if (!e.repeat) triggerHeroSpecial();
      } else if (e.key.toLowerCase() === 'j' || e.key === 'Enter') {
        if (gameStateRef.current === 'PLAYING') triggerThrowOrFire();
      } else if (e.key.toLowerCase() === 'k') {
        if (!e.repeat) triggerMelee();
      } else if (e.key === '1' || e.key.toLowerCase() === 'e') {
        if (!e.repeat) triggerEmote('wave');
      } else if (e.key === '2' || e.key.toLowerCase() === 'f') {
        if (!e.repeat) triggerEmote('dance');
      } else if (e.key.toLowerCase() === 'p' || e.key === 'Escape') {
        if (gameStateRef.current === 'PLAYING' && playModeRef.current === 'solo') {
          setGameState('PAUSED');
        } else if (gameStateRef.current === 'PAUSED') {
          setGameState('PLAYING');
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.key.toLowerCase()] = false;
    };

    const onVis = () => {
      if (document.hidden) clearArenaInputs();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearArenaInputs);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearArenaInputs);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [clearArenaInputs, triggerDashOrSpecial, triggerEmote, triggerHeroSpecial, triggerMelee, triggerThrowOrFire]);

  // Send Tunnel inputs at 20Hz
  useEffect(() => {
    if (playMode !== 'tunnel' || gameState !== 'PLAYING') return;
    const timer = setInterval(() => {
      if (wsRef.current?.readyState !== WebSocket.OPEN) return;
      const k = keysRef.current;
      let dx = touchDirRef.current.dx;
      let dy = touchDirRef.current.dy;
      if (k['w'] || k['arrowup']) dy -= 1;
      if (k['s'] || k['arrowdown']) dy += 1;
      if (k['a'] || k['arrowleft']) dx -= 1;
      if (k['d'] || k['arrowright']) dx += 1;
      if (gameModeRef.current === 'car_racing') {
        wsRef.current.send(JSON.stringify({ type: 'input', steer: dx, throttle: -dy }));
      } else {
        wsRef.current.send(JSON.stringify({ type: 'input', dx, dy }));
      }
    }, 50);
    return () => clearInterval(timer);
  }, [playMode, gameState]);

  // ==================== THREE.JS 3D SCENE LIFECYCLE ====================
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setDebugInfo((prev) => ({ ...prev, stage: 'renderer failed', lastError: message }));
      setWebglFallback(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    const devicePixelRatioCap = window.matchMedia('(pointer: coarse)').matches
      ? GAME_FEEL.performance.mobilePixelRatioCap
      : GAME_FEEL.performance.desktopPixelRatioCap;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, devicePixelRatioCap));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const initialWidth = Math.max(1, container.clientWidth || 960);
    const initialHeight = Math.max(1, container.clientHeight || 540);
    if (container.clientWidth === 0 || container.clientHeight === 0) {
      console.warn('[YetiArena] Canvas container has zero layout size; resizing after layout.');
    }
    renderer.setSize(initialWidth, initialHeight);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.replaceChildren();
    container.appendChild(renderer.domElement);
    setDebugInfo((prev) => ({
      ...prev,
      stage: 'renderer created',
      canvasSize: `${renderer.domElement.clientWidth} x ${renderer.domElement.clientHeight}`,
    }));

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFallback(true);
    };
    const onContextRestored = () => {
      setWebglFallback(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#071324');
    scene.fog = new THREE.FogExp2('#071324', 0.01);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      48,
      (container.clientWidth || 960) / (container.clientHeight || 540),
      0.2,
      200
    );
    camera.position.set(0, 16.5, 20.5);
    camera.lookAt(0, 0.8, 0);

    // Three-point studio lighting
    const hemiLight = new THREE.HemisphereLight('#bae6fd', '#0f2942', 0.82);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff7ed', 1.5);
    keyLight.position.set(18, 28, 20);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 90;
    keyLight.shadow.camera.left = -32;
    keyLight.shadow.camera.right = 32;
    keyLight.shadow.camera.top = 32;
    keyLight.shadow.camera.bottom = -32;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 0.88);
    rimLight.position.set(-18, 12, -18);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    let envHandles: ArenaEnvironmentHandles | null = null;
    const envContainer = new THREE.Group();
    scene.add(envContainer);

    // Lightweight graphics pipeline: post-processing only on HIGH & hardware WebGL
    let postPipeline: PostPipeline | null = isSoftwareGl
      ? null
      : createPostPipeline(
          renderer,
          scene,
          camera,
          container.clientWidth || 960,
          container.clientHeight || 540
        );
    const fpsMonitor = new FpsQualityMonitor();

    // Crisp procedural ice normal map reused across quality tiers
    const iceNormalMap = getProceduralIceNormalMap();

    // Lightweight footprint trail ring buffer (40 snow decals)
    const MAX_FOOTPRINTS = 40;
    const fpGeo = new THREE.CircleGeometry(0.32, 10);
    fpGeo.rotateX(-Math.PI / 2);
    const fpMat = new THREE.MeshBasicMaterial({
      color: '#1e3a5f',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const fpMesh = new THREE.InstancedMesh(fpGeo, fpMat, MAX_FOOTPRINTS);
    fpMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(fpMesh);
    const fpDummy = new THREE.Object3D();
    for (let i = 0; i < MAX_FOOTPRINTS; i++) {
      fpDummy.position.set(0, -10, 0);
      fpDummy.scale.set(0.001, 0.001, 0.001);
      fpDummy.updateMatrix();
      fpMesh.setMatrixAt(i, fpDummy.matrix);
    }
    fpMesh.instanceMatrix.needsUpdate = true;
    let fpCursor = 0;
    const fpAge = new Float32Array(MAX_FOOTPRINTS);
    const fpPosX = new Float32Array(MAX_FOOTPRINTS);
    const fpPosZ = new Float32Array(MAX_FOOTPRINTS);
    const fpYawArr = new Float32Array(MAX_FOOTPRINTS);
    fpAge.fill(99);

    // Zero-allocation pooled cold breath puffs (exhaled in front of player's face)
    const MAX_BREATH = 10;
    const breathGeo = new THREE.SphereGeometry(0.16, 7, 7);
    const breathMat = new THREE.MeshBasicMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const breathMesh = new THREE.InstancedMesh(breathGeo, breathMat, MAX_BREATH);
    breathMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(breathMesh);
    const breathDummy = new THREE.Object3D();
    const breathAge = new Float32Array(MAX_BREATH);
    const breathPX = new Float32Array(MAX_BREATH);
    const breathPY = new Float32Array(MAX_BREATH);
    const breathPZ = new Float32Array(MAX_BREATH);
    const breathVX = new Float32Array(MAX_BREATH);
    const breathVZ = new Float32Array(MAX_BREATH);
    breathAge.fill(99);
    for (let i = 0; i < MAX_BREATH; i++) {
      breathDummy.position.set(0, -10, 0);
      breathDummy.scale.setScalar(0.001);
      breathDummy.updateMatrix();
      breathMesh.setMatrixAt(i, breathDummy.matrix);
    }
    breathMesh.instanceMatrix.needsUpdate = true;
    let breathCursor = 0;
    let breathTimer = 0.8;
    let playerLandingPulse = 0;
    let prevPlayerDashing = false;
    let camAnchorX = 0;
    let camAnchorZ = 0;
    let camLeadX = 0;
    let camLeadZ = 0;
    let playerVelWorldX = 0;
    let playerVelWorldZ = 0;

    // Decoy clones (Ika Split Signature) & Chain laser (NODE-X Consensus Overload)
    const decoyGroup = new THREE.Group();
    scene.add(decoyGroup);
    const decoyMat = new THREE.MeshStandardMaterial({
      color: '#c084fc',
      emissive: '#a855f7',
      emissiveIntensity: 1.5,
      transparent: true,
      opacity: 0.58,
      roughness: 0.25,
    });
    const decoyMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < 2; i++) {
      const dm = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 0.9, 6, 12), decoyMat);
      dm.visible = false;
      decoyGroup.add(dm);
      decoyMeshes.push(dm);
    }
    const laserMat = new THREE.LineBasicMaterial({ color: '#00f5ff', transparent: true, opacity: 0.95 });
    const laserGeo = new THREE.BufferGeometry();
    const laserLine = new THREE.Line(laserGeo, laserMat);
    const laserPointsScratch: THREE.Vector3[] = [];
    laserLine.visible = false;
    scene.add(laserLine);

    const rebuildMapEnvironment = (mId: MapId, gm: GameModeId) => {
      if (envHandles) {
        envHandles.disposeCrowd();
        envHandles.group.traverse((obj) => {
          const anyObj = obj as THREE.Mesh | THREE.Points;
          if (anyObj.geometry) anyObj.geometry.dispose();
          const mat = (anyObj as THREE.Mesh).material;
          if (Array.isArray(mat)) {
            mat.forEach((m) => m.dispose());
          } else if (mat) {
            mat.dispose();
          }
        });
        envContainer.remove(envHandles.group);
      }
      envHandles = buildArcticEnvironment(
        maxAniso,
        isSoftwareGl,
        mId,
        gm,
        layoutSeedRef.current
      );
      envContainer.add(envHandles.group);
      // Apply procedural ice normal map to primary arena floor for crisp specular highlights
      if (graphicsQualityRef.current !== 'low') {
        envHandles.group.traverse((obj) => {
          const m = obj as THREE.Mesh;
          if (!m.isMesh) return;
          const std = m.material as THREE.MeshStandardMaterial;
          if (std && std.isMeshStandardMaterial && m.geometry.type.includes('Circle') || m.name === 'arena_floor') {
            std.normalMap = iceNormalMap;
            std.normalScale = new THREE.Vector2(0.32, 0.32);
            std.needsUpdate = true;
          }
        });
      }
      scene.background = new THREE.Color(envHandles.skyColorHex);
      scene.fog = new THREE.FogExp2(envHandles.skyColorHex, 0.0095);

      if (mId === 'volcanic_springs') {
        hemiLight.color.set('#fed7aa');
        hemiLight.groundColor.set('#291714');
        rimLight.color.set('#fb923c');
      } else if (mId === 'aurora_summit') {
        hemiLight.color.set('#99f6e4');
        hemiLight.groundColor.set('#1e1b4b');
        rimLight.color.set('#a855f7');
      } else if (mId === 'orbital_rift') {
        hemiLight.color.set('#c7d2fe');
        hemiLight.groundColor.set('#090d1f');
        rimLight.color.set('#818cf8');
      } else {
        hemiLight.color.set('#bae6fd');
        hemiLight.groundColor.set('#0f2942');
        rimLight.color.set('#38bdf8');
      }

      const lvlTheme = activeLevelRef.current?.theme;
      if (lvlTheme) {
        const isVisNight = activeLevelRef.current?.signatureMechanic === 'night_visibility';
        scene.background = new THREE.Color(lvlTheme.skyBotHex);
        scene.fog = new THREE.FogExp2(
          lvlTheme.fogHex,
          isVisNight ? Math.max(0.0155, lvlTheme.fogDensity * 1.4) : Math.max(0.006, lvlTheme.fogDensity)
        );
        hemiLight.color.set(lvlTheme.ambientHex);
        hemiLight.groundColor.set(lvlTheme.groundHex);
        rimLight.color.set(lvlTheme.accentHex);
      }
    };
    rebuildMapEnvironment(mapIdRef.current, gameModeRef.current);
    mapDirtyRef.current = false;

    // Scene Entity Groups
    const actorsGroup = new THREE.Group();
    const kartsGroup = new THREE.Group();
    const shooterGroup = new THREE.Group();
    const monstersGroup = new THREE.Group();
    const questGroup = new THREE.Group();
    const weaponPodGroup = new THREE.Group();
    const pickupsGroup = new THREE.Group();
    const cratesGroup = new THREE.Group();
    const snowballsGroup = new THREE.Group();
    const hazardsGroup = new THREE.Group();
    const burstsGroup = new THREE.Group();
    const ringsGroup = new THREE.Group();
    scene.add(
      actorsGroup,
      kartsGroup,
      shooterGroup,
      monstersGroup,
      questGroup,
      weaponPodGroup,
      pickupsGroup,
      cratesGroup,
      snowballsGroup,
      hazardsGroup,
      burstsGroup,
      ringsGroup
    );

    const aimReticle = buildAimReticle();
    aimReticle.visible = false;
    scene.add(aimReticle);

    // Shrine Beacon 3D Mesh
    const beaconGroup = new THREE.Group();
    const beaconRing = new THREE.Mesh(
      new THREE.RingGeometry(2.1, 2.5, 36),
      new THREE.MeshBasicMaterial({
        color: '#fbbf24',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );
    beaconRing.rotation.x = -Math.PI / 2;
    beaconRing.position.y = 0.04;
    const beaconBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 2.2, 5.2, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#fde047',
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beaconBeam.position.y = 2.6;
    beaconGroup.add(beaconRing, beaconBeam);
    beaconGroup.visible = false;
    scene.add(beaconGroup);

    const yetiRigs = new Map<string, YetiRigParts>();
    const kartRigs = new Map<string, YetiKartRigParts>();
    const shooterMeshes = new Map<string, ShooterTargetMesh | YetiRigParts>();
    const monsterRigs = new Map<string, QuestMonsterRig>();
    const relicRigs = new Map<string, WaystoneRelicRig>();
    const weaponPodRigs = new Map<string, WeaponPodRig>();
    let escapePortalRig: EscapePortalRig | null = null;
    const pickupMeshes = new Map<string, THREE.Object3D>();
    const crateMeshes = new Map<string, THREE.Group>();
    const snowballMeshes = new Map<string, THREE.Object3D>();
    const hazardMeshes = new Map<string, { group: THREE.Group; spike: THREE.Mesh; ring: THREE.Mesh }>();
    const activeBursts: BurstParticle3D[] = [];
    const activeRings: ShockwaveRing3D[] = [];

    // Shared Pickup, Crate, Projectile Geometries
    const dropGeo = new THREE.OctahedronGeometry(0.34, 0);
    dropGeo.scale(0.85, 1.35, 0.85);
    const dropMat = new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.55,
      roughness: 0.12,
      clearcoat: 1.0,
    });

    const gemGeo = new THREE.OctahedronGeometry(0.38, 0);
    const gemMat = new THREE.MeshPhysicalMaterial({
      color: '#67e8f9',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.7,
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
    });

    const shieldPkGeo = new THREE.TorusKnotGeometry(0.26, 0.085, 36, 8);
    const shieldPkMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#0891b2',
      emissiveIntensity: 0.55,
      roughness: 0.2,
    });

    const boostPkGeo = new THREE.ConeGeometry(0.3, 0.66, 5);
    const boostPkMat = new THREE.MeshStandardMaterial({
      color: '#2dd4bf',
      emissive: '#0d9488',
      emissiveIntensity: 0.55,
      roughness: 0.2,
    });

    const magnetPkGeo = new THREE.TorusGeometry(0.3, 0.09, 12, 24);
    const magnetPkMat = new THREE.MeshStandardMaterial({
      color: '#f43f5e',
      emissive: '#e11d48',
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });

    const triplePkGeo = new THREE.DodecahedronGeometry(0.34, 0);
    const triplePkMat = new THREE.MeshStandardMaterial({
      color: '#c084fc',
      emissive: '#9333ea',
      emissiveIntensity: 0.7,
      roughness: 0.18,
    });

    const medkitPkGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
    const medkitPkMat = new THREE.MeshStandardMaterial({
      color: '#34d399',
      emissive: '#059669',
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });
    const ragePkGeo = new THREE.OctahedronGeometry(0.36, 1);
    const ragePkMat = new THREE.MeshStandardMaterial({
      color: '#f97316',
      emissive: '#ea580c',
      emissiveIntensity: 0.85,
      roughness: 0.16,
    });
    const strategicPulseRingGeo = new THREE.RingGeometry(0.45, 0.62, 24);
    strategicPulseRingGeo.rotateX(-Math.PI / 2);

    const crateBoxGeo = new THREE.BoxGeometry(1.0, 1.0, 1.0);
    const crateBandGeo = new THREE.BoxGeometry(1.08, 0.18, 1.08);
    const pillarCoreGeo = new THREE.CylinderGeometry(0.35, 0.54, 1.72, 6);
    const pillarCapGeo = new THREE.ConeGeometry(0.39, 0.54, 6);
    const pillarBaseGeo = new THREE.CylinderGeometry(0.62, 0.68, 0.2, 6);
    const barrelBodyGeo = new THREE.CylinderGeometry(0.45, 0.42, 1.08, 12);
    const barrelHoopGeo = new THREE.TorusGeometry(0.45, 0.055, 8, 18);
    barrelHoopGeo.rotateX(Math.PI / 2);
    const barrelCoreGeo = new THREE.CylinderGeometry(0.47, 0.47, 0.22, 12);

    const crateMat = new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      emissive: '#0284c7',
      emissiveIntensity: 0.22,
      roughness: 0.2,
      clearcoat: 0.85,
    });
    const crateTrimMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      metalness: 0.55,
      roughness: 0.35,
    });
    const pillarMat = new THREE.MeshPhysicalMaterial({
      color: '#7dd3fc',
      emissive: '#0284c7',
      emissiveIntensity: 0.32,
      roughness: 0.1,
      metalness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.9,
    });
    const barrelMat = new THREE.MeshStandardMaterial({
      color: '#1e3a5f',
      emissive: '#0369a1',
      emissiveIntensity: 0.22,
      metalness: 0.45,
      roughness: 0.32,
    });
    const barrelGlowMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.72,
      roughness: 0.18,
    });

    const snowballGeo = new THREE.IcosahedronGeometry(0.26, 1);
    const snowballMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: '#38bdf8',
      emissiveIntensity: 0.28,
      roughness: 0.45,
    });
    const blasterBoltGeo = new THREE.SphereGeometry(0.22, 8, 8);
    const blasterBoltMat = new THREE.MeshBasicMaterial({ color: '#22d3ee' });
    const enemyOrbMat = new THREE.MeshBasicMaterial({ color: '#f43f5e' });
    const cryoBoltMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    const glaiveBoltMat = new THREE.MeshBasicMaterial({ color: '#e879f9' });
    const railBoltMat = new THREE.MeshBasicMaterial({ color: '#fbbf24' });
    const axeBoltMat = new THREE.MeshBasicMaterial({ color: '#22d3ee' });
    const axeHaftMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.55,
      metalness: 0.3,
    });
    const spearBoltMat = new THREE.MeshBasicMaterial({ color: '#60a5fa' });
    const glaiveDiscGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.08, 14);
    const railSlugGeo = new THREE.ConeGeometry(0.16, 0.48, 6);
    railSlugGeo.rotateX(Math.PI / 2);
    const axeShaftGeo = new THREE.CylinderGeometry(0.045, 0.05, 0.72, 8);
    axeShaftGeo.rotateX(Math.PI / 2);
    const axeBladeGeo = new THREE.BoxGeometry(0.42, 0.08, 0.28);
    const spearShaftGeo = new THREE.CylinderGeometry(0.04, 0.045, 1.05, 8);
    spearShaftGeo.rotateX(Math.PI / 2);
    const spearHeadGeo = new THREE.ConeGeometry(0.14, 0.42, 4);
    spearHeadGeo.rotateX(Math.PI / 2);

    const applyMapAssetPalette = (mId: MapId) => {
      const bRingMat = beaconRing.material as THREE.MeshBasicMaterial;
      const bBeamMat = beaconBeam.material as THREE.MeshBasicMaterial;
      if (mId === 'volcanic_springs') {
        crateMat.color.set('#44403c');
        crateMat.emissive.set('#ea580c');
        crateMat.emissiveIntensity = 0.28;
        crateTrimMat.color.set('#fb923c');
        pillarMat.color.set('#57534e');
        pillarMat.emissive.set('#ea580c');
        pillarMat.emissiveIntensity = 0.42;
        barrelMat.color.set('#292524');
        barrelMat.emissive.set('#9a3412');
        barrelGlowMat.color.set('#fb923c');
        barrelGlowMat.emissive.set('#f97316');
        snowballMat.color.set('#fff7ed');
        snowballMat.emissive.set('#fb923c');
        bRingMat.color.set('#fb923c');
        bBeamMat.color.set('#fdba74');
      } else if (mId === 'aurora_summit') {
        crateMat.color.set('#99f6e4');
        crateMat.emissive.set('#7c3aed');
        crateMat.emissiveIntensity = 0.3;
        crateTrimMat.color.set('#c084fc');
        pillarMat.color.set('#5eead4');
        pillarMat.emissive.set('#7c3aed');
        pillarMat.emissiveIntensity = 0.38;
        barrelMat.color.set('#312e81');
        barrelMat.emissive.set('#0d9488');
        barrelGlowMat.color.set('#c084fc');
        barrelGlowMat.emissive.set('#a855f7');
        snowballMat.color.set('#ecfeff');
        snowballMat.emissive.set('#2dd4bf');
        bRingMat.color.set('#2dd4bf');
        bBeamMat.color.set('#a855f7');
      } else if (mId === 'orbital_rift') {
        crateMat.color.set('#312e81');
        crateMat.emissive.set('#6366f1');
        crateMat.emissiveIntensity = 0.34;
        crateTrimMat.color.set('#a855f7');
        pillarMat.color.set('#4338ca');
        pillarMat.emissive.set('#818cf8');
        pillarMat.emissiveIntensity = 0.42;
        barrelMat.color.set('#1e1b4b');
        barrelMat.emissive.set('#6366f1');
        barrelGlowMat.color.set('#c084fc');
        barrelGlowMat.emissive.set('#a855f7');
        snowballMat.color.set('#e0e7ff');
        snowballMat.emissive.set('#818cf8');
        bRingMat.color.set('#818cf8');
        bBeamMat.color.set('#c084fc');
      } else {
        crateMat.color.set('#bae6fd');
        crateMat.emissive.set('#0284c7');
        crateMat.emissiveIntensity = 0.22;
        crateTrimMat.color.set('#f59e0b');
        pillarMat.color.set('#7dd3fc');
        pillarMat.emissive.set('#0284c7');
        pillarMat.emissiveIntensity = 0.32;
        barrelMat.color.set('#1e3a5f');
        barrelMat.emissive.set('#0369a1');
        barrelGlowMat.color.set('#38bdf8');
        barrelGlowMat.emissive.set('#0ea5e9');
        snowballMat.color.set('#f8fafc');
        snowballMat.emissive.set('#38bdf8');
        bRingMat.color.set('#fbbf24');
        bBeamMat.color.set('#fde047');
      }
    };
    applyMapAssetPalette(mapIdRef.current);

    const burstGeo = new THREE.SphereGeometry(0.11, 6, 6);
    const shockRingGeo = new THREE.RingGeometry(0.65, 0.88, 28);
    shockRingGeo.rotateX(-Math.PI / 2);
    const burstMatCache = new Map<string, THREE.MeshBasicMaterial>();
    let smoothLookX = 0;
    let smoothLookY = 0.9;
    let smoothLookZ = 0;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const updateAimFromPointer = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);
      if (_raycaster.ray.intersectPlane(_groundPlane, _v3A)) {
        const aimLx = _v3A.x / WORLD_SCALE + ARENA_CENTER_X;
        const aimLy = _v3A.z / WORLD_SCALE + ARENA_CENTER_Y;
        aimLogicalRef.current.x = aimLx;
        aimLogicalRef.current.y = aimLy;
        return { aimLx, aimLy };
      }
      return null;
    };

    const onCanvasPointerMove = (e: PointerEvent) => {
      if (gameStateRef.current !== 'PLAYING') return;
      updateAimFromPointer(e.clientX, e.clientY);
    };

    const onCanvasPointerDown = (e: PointerEvent) => {
      if (gameStateRef.current !== 'PLAYING') return;
      pointerDownRef.current = true;
      const hit = updateAimFromPointer(e.clientX, e.clientY);
      if (hit) {
        triggerThrowOrFire(hit.aimLx, hit.aimLy);
      }
    };

    const onCanvasPointerUp = () => {
      pointerDownRef.current = false;
    };

    renderer.domElement.addEventListener('pointermove', onCanvasPointerMove);
    renderer.domElement.addEventListener('pointerdown', onCanvasPointerDown);
    renderer.domElement.addEventListener('pointercancel', onCanvasPointerUp);
    window.addEventListener('pointerup', onCanvasPointerUp);
    window.addEventListener('pointercancel', onCanvasPointerUp);
    window.addEventListener('blur', onCanvasPointerUp);

    let frameId = 0;
    let softwarePollTimer = 0;
    let resizeRaf = 0;
    let qualityNoticeTimer = 0;
    let disposed = false;

    const onResize = () => {
      if (!container || disposed) return;
      const cw = container.clientWidth || 960;
      const ch = container.clientHeight || 540;
      camera.aspect = cw / ch;
      camera.updateProjectionMatrix();
      const preset = GRAPHICS_QUALITY_PRESETS[graphicsQualityRef.current];
      renderer.setPixelRatio(
        isSoftwareGl
          ? 1
          : Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap, devicePixelRatioCap)
      );
      renderer.setSize(cw, ch, false);
      postPipeline?.resize(cw, ch);
    };
    const scheduleResize = () => {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        onResize();
      });
    };
    let orientTimer = 0;
    const onOrientationResize = () => {
      scheduleResize();
      window.clearTimeout(orientTimer);
      orientTimer = window.setTimeout(scheduleResize, 220);
    };
    window.addEventListener('resize', scheduleResize);
    window.addEventListener('orientationchange', onOrientationResize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleResize) : null;
    resizeObserver?.observe(container);
    scheduleResize();

    console.info('[YetiArena] scene built');
    setDebugInfo((prev) => ({ ...prev, stage: 'scene built' }));
    const timer = new THREE.Timer();
    timer.connect(document);
    let hudSyncAccum = 0;
    let debugFrameCount = 0;
    let debugLastFpsAt = performance.now();
    let debugLastState = '';
    let hasLoggedFirstFrame = false;
    let physicsAccumulator = 0;
    let debugFrameTimeTotal = 0;
    let debugPhysicsTimeTotal = 0;
    let debugMetricFrames = 0;
    let lastFrameStartedAt = performance.now();
    let simulationStepIndex = 0;
    let renderInterpolationAlpha = 1;
    const previousRenderPositions = new Map<string, { x: number; y: number; step: number }>();
    const movementInputScratch = { x: 0, y: 0 };
    let smoothedMoveX = 0;
    let smoothedMoveY = 0;

    const capturePreviousPosition = (id: string, x: number, y: number) => {
      let previous = previousRenderPositions.get(id);
      if (!previous) {
        previous = { x, y, step: simulationStepIndex };
        previousRenderPositions.set(id, previous);
      } else {
        previous.x = x;
        previous.y = y;
        previous.step = simulationStepIndex;
      }
    };

    const interpolatedX = (id: string, x: number) => {
      if (playModeRef.current !== 'solo') return x;
      const previous = previousRenderPositions.get(id);
      return previous
        ? THREE.MathUtils.lerp(previous.x, x, renderInterpolationAlpha)
        : x;
    };
    const interpolatedY = (id: string, y: number) => {
      if (playModeRef.current !== 'solo') return y;
      const previous = previousRenderPositions.get(id);
      return previous
        ? THREE.MathUtils.lerp(previous.y, y, renderInterpolationAlpha)
        : y;
    };
    const smoothMovementInput = (x: number, y: number, dt: number) => {
      const magnitude = Math.hypot(x, y);
      let targetX = 0;
      let targetY = 0;
      if (magnitude > GAME_FEEL.input.deadZone) {
        const strength = Math.pow(
          Math.min(1, (magnitude - GAME_FEEL.input.deadZone) / (1 - GAME_FEEL.input.deadZone)),
          GAME_FEEL.input.responsePower
        );
        targetX = (x / magnitude) * strength;
        targetY = (y / magnitude) * strength;
      }
      const currentMagnitude = Math.hypot(smoothedMoveX, smoothedMoveY);
      const targetMagnitude = Math.hypot(targetX, targetY);
      const rate =
        targetMagnitude > currentMagnitude
          ? GAME_FEEL.input.pressRate
          : GAME_FEEL.input.releaseRate;
      const alpha = 1 - Math.exp(-rate * dt);
      smoothedMoveX += (targetX - smoothedMoveX) * alpha;
      smoothedMoveY += (targetY - smoothedMoveY) * alpha;
      movementInputScratch.x = smoothedMoveX;
      movementInputScratch.y = smoothedMoveY;
      return movementInputScratch;
    };

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (
        typeof gl.fenceSync !== 'function' ||
        typeof gl.getSyncParameter !== 'function' ||
        typeof gl.deleteSync !== 'function' ||
        gl.SYNC_GPU_COMMANDS_COMPLETE === undefined
      ) {
        frameId = requestAnimationFrame(cb);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          softwarePollTimer = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = requestAnimationFrame(cb);
        }
      };
      softwarePollTimer = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      if (!isSoftwareGl) frameId = requestAnimationFrame(tick);
      timer.update();
      const frameDt = Math.min(
        GAME_FEEL.simulation.maxFrameDeltaSeconds,
        timer.getDelta()
      );
      const elapsedTime = timer.getElapsed();
      debugFrameCount += 1;
      const debugNow = performance.now();
      const measuredFrameDelta = Math.max(0, debugNow - lastFrameStartedAt) / 1000;
      debugFrameTimeTotal += measuredFrameDelta * 1000;
      debugMetricFrames += 1;
      lastFrameStartedAt = debugNow;
      if (debugNow - debugLastFpsAt >= 1000) {
        const debugElapsedMs = Math.max(1, debugNow - debugLastFpsAt);
        const debugFps = Math.round((debugFrameCount * 1000) / debugElapsedMs);
        const frameTimeMs =
          debugMetricFrames > 0 ? debugFrameTimeTotal / debugMetricFrames : 0;
        const physicsStepMs =
          debugMetricFrames > 0 ? debugPhysicsTimeTotal / debugMetricFrames : 0;
        const canvasSize = `${renderer.domElement.clientWidth} x ${renderer.domElement.clientHeight}`;
        setDebugInfo((prev) => ({
          ...prev,
          fps: debugFps,
          frameTimeMs,
          physicsStepMs,
          canvasSize,
        }));
        debugFrameCount = 0;
        debugLastFpsAt = debugNow;
        debugFrameTimeTotal = 0;
        debugPhysicsTimeTotal = 0;
        debugMetricFrames = 0;
      }
      const now = Date.now();
      const s = simRef.current;
      const gm = gameModeRef.current;
      const currentStage = `${gameStateRef.current.toLowerCase()} — ${gm}`;
      if (debugLastState !== currentStage) {
        debugLastState = currentStage;
        setDebugInfo((prev) => ({ ...prev, stage: currentStage }));
      }

      if (mapDirtyRef.current) {
        rebuildMapEnvironment(mapIdRef.current, gm);
        applyMapAssetPalette(mapIdRef.current);
        mapDirtyRef.current = false;
      }

      // ---- 1. Advance Solo Simulation by Selected Game Mode ----
      const shouldSimulate =
        gameStateRef.current === 'PLAYING' &&
        playModeRef.current === 'solo' &&
        !portraitBlockedRef.current &&
        !togglesOpenRef.current &&
        !mobileMenuOpenRef.current;
      if (!shouldSimulate) {
        physicsAccumulator = 0;
        previousRenderPositions.clear();
        renderInterpolationAlpha = 1;
        smoothedMoveX = 0;
        smoothedMoveY = 0;
      } else {
        physicsAccumulator = Math.min(
          physicsAccumulator + frameDt,
          GAME_FEEL.simulation.fixedStepSeconds * GAME_FEEL.simulation.maxCatchUpSteps
        );
      }
      const physicsStartedAt = performance.now();
      let physicsSteps = 0;
      const fixedStep = GAME_FEEL.simulation.fixedStepSeconds;
      while (
        shouldSimulate &&
        physicsAccumulator >= fixedStep &&
        physicsSteps < GAME_FEEL.simulation.maxCatchUpSteps
      ) {
        physicsAccumulator -= fixedStep;
        physicsSteps += 1;
        simulationStepIndex += 1;
        for (const entity of s.entities) {
          capturePreviousPosition(`entity:${entity.id}`, entity.x, entity.y);
        }
        for (const kart of s.karts) {
          capturePreviousPosition(`kart:${kart.id}`, kart.x, kart.y);
        }
        for (const enemy of s.shooterEnemies) {
          capturePreviousPosition(`enemy:${enemy.id}`, enemy.x, enemy.y);
        }
        for (const monster of s.monsters) {
          capturePreviousPosition(`monster:${monster.id}`, monster.x, monster.y);
        }
        for (const snowball of s.snowballs) {
          capturePreviousPosition(`projectile:${snowball.id}`, snowball.x, snowball.y);
        }
        if (simulationStepIndex % 300 === 0) {
          for (const [id, previous] of previousRenderPositions) {
            if (simulationStepIndex - previous.step > 300) {
              previousRenderPositions.delete(id);
            }
          }
        }
        const dt = fixedStep;
        if (
          gameStateRef.current === 'PLAYING' &&
          playModeRef.current === 'solo' &&
          !portraitBlockedRef.current &&
          !togglesOpenRef.current &&
          !mobileMenuOpenRef.current
        ) {
        const mapSpec = getMapSpec(mapIdRef.current);
        s.meleeCd = Math.max(0, s.meleeCd - dt);
        s.shake = Math.max(0, s.shake - dt * 16);

        if (gm === 'car_racing') {
          // ===== BEACH BUGGY CIRCUIT RACING SIMULATION =====
          const wps = getRaceTrackWaypoints(mapIdRef.current);
          const raceObstacles = getRaceTrackObstacles(mapIdRef.current);
          // Expire obstacle smash respawns cleanly
          const activeSmashed = new Set<string>();
          for (const [obsId, respAt] of s.smashedRaceObs.entries()) {
            if (now >= respAt) s.smashedRaceObs.delete(obsId);
            else activeSmashed.add(obsId);
          }

          if (s.raceCountdown > 0) {
            s.raceCountdown = Math.max(0, s.raceCountdown - dt);
            if (s.raceCountdown === 0) {
              soundEngine.playLap(false);
              flashBanner('GO! Hit Ramps, Power-Up Orbs & Cross Checkpoints 1–4!');
            }
          } else {
            s.elapsed += dt;
            s.timeLeft = Math.max(0, s.timeLeft - dt);
          }

          const gripFactor =
            mapIdRef.current === 'volcanic_springs'
              ? 0.88
              : mapIdRef.current === 'aurora_summit'
              ? 0.92
              : 0.945;

          let playerOffRoad = false;

          for (const k of s.karts) {
            if (k.finished || s.raceCountdown > 0) continue;

            // Ramp airborne gravity simulation
            if (k.hopHeight > 0 || k.hopVel > 0) {
              k.hopHeight += k.hopVel * dt;
              k.hopVel -= 26 * dt;
              if (k.hopHeight <= 0) {
                k.hopHeight = 0;
                k.hopVel = 0;
              }
            }

            let throttle = 0;
            let steer = 0;

            if (!k.isBot) {
              const keys = keysRef.current;
              if (keys['w'] || keys['arrowup'] || touchDirRef.current.dy < -0.2) throttle += 1;
              if (keys['s'] || keys['arrowdown'] || touchDirRef.current.dy > 0.2) throttle -= 0.7;
              if (keys['a'] || keys['arrowleft'] || touchDirRef.current.dx < -0.2) steer -= 1;
              if (keys['d'] || keys['arrowright'] || touchDirRef.current.dx > 0.2) steer += 1;
              k.nitro = Math.min(100, k.nitro + dt * (Math.abs(steer) > 0.4 ? 16 : 9));
            } else {
              const wp = wps[k.nextWp];
              const targetX = wp.x + k.aiLaneOffset * Math.cos(k.nextWp);
              const targetY = wp.y + k.aiLaneOffset * Math.sin(k.nextWp);
              const desired = Math.atan2(targetY - k.y, targetX - k.x);
              let diff = desired - k.angle;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              steer = THREE.MathUtils.clamp(diff * 2.15, -1, 1);
              throttle = Math.abs(diff) > 0.9 ? 0.78 : 1.0;
              k.nitro = Math.min(100, k.nitro + dt * 6.5);
              if (k.nitro > 78 && Math.abs(diff) < 0.22 && now >= k.boostUntil) {
                k.nitro -= 38;
                k.boostUntil = now + 1200;
              }
            }

            k.steerInput = steer;
            const boosting = now < k.boostUntil;
            const shielded = now < k.shieldUntil;
            const stunned = now < k.stunUntil;
            const distTrack = getDistanceToRaceTrack(k.x, k.y, mapIdRef.current);
            const offRoad = distTrack > 142;
            if (!k.isBot) playerOffRoad = offRoad;
            const offRoadMult = offRoad && !boosting ? 0.78 : 1.0;

            const maxSpd =
              (k.isBot ? 435 * k.aiSpeedBias : 475) *
              mapSpec.speedMult *
              (boosting ? 1.4 : 1.0) *
              (stunned ? 0.56 : 1.0) *
              offRoadMult;
            const accelRate = (boosting ? 880 : 580) * mapSpec.speedMult;

            if (throttle !== 0) {
              k.speed = THREE.MathUtils.clamp(k.speed + throttle * accelRate * dt, -150, maxSpd);
            } else {
              k.speed *= Math.exp(-1.85 * dt);
            }

            const turnAuthority = THREE.MathUtils.clamp(Math.abs(k.speed) / 95, 0.3, 1.0);
            const reverseSign = k.speed >= -5 ? 1 : -1;
            k.angle += steer * 2.65 * turnAuthority * reverseSign * dt;

            const hx = Math.cos(k.angle) * k.speed;
            const hy = Math.sin(k.angle) * k.speed;
            const gripRate = THREE.MathUtils.clamp((1 - gripFactor) * 84, 5, 22);
            const gripAlpha = 1 - Math.exp(-gripRate * dt);
            k.vx += (hx - k.vx) * gripAlpha;
            k.vy += (hy - k.vy) * gripAlpha;

            k.x = THREE.MathUtils.clamp(k.x + k.vx * dt, RACE_BOUNDS.minX, RACE_BOUNDS.maxX);
            k.y = THREE.MathUtils.clamp(k.y + k.vy * dt, RACE_BOUNDS.minY, RACE_BOUNDS.maxY);

            // Check Turbo Launch Ramps
            if (now >= k.rampCdUntil) {
              for (const ro of raceObstacles) {
                if (ro.kind !== 'jump_ramp') continue;
                if (Math.hypot(k.x - ro.x, k.y - ro.y) < 58) {
                  k.rampCdUntil = now + 1500;
                  k.hopVel = 9.4;
                  k.boostUntil = Math.max(k.boostUntil, now + 1350);
                  k.nitro = Math.min(100, k.nitro + 25);
                  k.score += 80;
                  if (!k.isBot) {
                    soundEngine.playBoost();
                    queueBurst(k.x, k.y, '#38bdf8', 12);
                    queueRing(k.x, k.y, '#fbbf24', 2.6);
                    flashBanner('RAMP LAUNCH! +80 Air Time');
                  }
                  break;
                }
              }
            }

            // Creative Track Obstacles: Shielded karts SMASH barriers/barrels/spinners cleanly!
            const obsHit = resolveRaceObstacleCollision(
              k.x,
              k.y,
              k.vx,
              k.vy,
              18,
              mapIdRef.current,
              activeSmashed
            );
            if (obsHit.hitObs) {
              if (shielded) {
                s.smashedRaceObs.set(obsHit.hitObs.id, now + 12000);
                activeSmashed.add(obsHit.hitObs.id);
                k.score += 110;
                k.nitro = Math.min(100, k.nitro + 20);
                if (!k.isBot) {
                  soundEngine.playPickup('power');
                  queueBurst(obsHit.hitObs.x, obsHit.hitObs.y, '#22d3ee', 14);
                  queueRing(obsHit.hitObs.x, obsHit.hitObs.y, '#22d3ee', 3.0);
                  flashBanner('Frost Shield Smash! +110 pts');
                }
              } else {
                k.x = obsHit.x;
                k.y = obsHit.y;
                k.vx = obsHit.vx;
                k.vy = obsHit.vy;
                if (obsHit.hitObs.kind === 'fuel_barrel') {
                  s.smashedRaceObs.set(obsHit.hitObs.id, now + 12000);
                  activeSmashed.add(obsHit.hitObs.id);
                  k.speed *= 0.52;
                  k.stunUntil = now + 1100;
                } else {
                  k.speed *= 0.66;
                }
                if (!k.isBot) {
                  s.shake = Math.max(s.shake, 0.3);
                  soundEngine.playHit();
                  queueBurst(
                    obsHit.hitObs.x,
                    obsHit.hitObs.y,
                    obsHit.hitObs.kind === 'fuel_barrel' ? '#fb923c' : '#94a3b8',
                    10
                  );
                }
              }
            }

            // Frost Shield rival kart bump knockback
            if (shielded) {
              for (const other of s.karts) {
                if (other.id === k.id || now < other.shieldUntil) continue;
                const distR = Math.hypot(other.x - k.x, other.y - k.y);
                if (distR < 48 && now >= other.stunUntil) {
                  other.stunUntil = now + 1500;
                  other.speed *= 0.5;
                  k.score += 75;
                  if (!k.isBot) {
                    queueRing(other.x, other.y, '#22d3ee', 2.4);
                    flashBanner(`Shield Rammed ${other.name}! +75 pts`);
                  }
                }
              }
            }

            if (boosting && Math.random() < 0.65) {
              queueBurst(k.x, k.y, '#22d3ee', 1);
            }

            // Collect Special Racing Power-Up Orbs (8s respawn + Magnet attraction)
            const orbRadius = now < k.magnetUntil ? 96 : 48;
            for (const pk of s.pickups) {
              if (pk.respawnAt && now < pk.respawnAt) continue;
              const dPk = Math.hypot(pk.x - k.x, pk.y - k.y);
              if (!k.isBot && now < k.magnetUntil && dPk < 210 && dPk > orbRadius) {
                pk.x += ((k.x - pk.x) / dPk) * 320 * dt;
                pk.y += ((k.y - pk.y) / dPk) * 320 * dt;
              }
              if (dPk < orbRadius) {
                pk.respawnAt = now + 8000;
                if (pk.kind === 'boost') {
                  k.nitro = Math.min(100, k.nitro + 40);
                  k.boostUntil = Math.max(k.boostUntil, now + 1600);
                  k.score += 65;
                  if (!k.isBot) flashBanner('Hyper Nitro Boost!');
                } else if (pk.kind === 'triple') {
                  k.missiles = Math.min(6, k.missiles + 3);
                  k.tripleUntil = now + 10000;
                  k.score += 80;
                  if (!k.isBot) flashBanner('3× Cryo Missiles Armed! [Click or J to Fire]');
                } else if (pk.kind === 'rage') {
                  k.rageUntil = now + 8000;
                  k.nitro = 100;
                  k.boostUntil = Math.max(k.boostUntil, now + 3000);
                  k.score += 110;
                  if (!k.isBot) {
                    queueRing(k.x, k.y, '#f97316', 3.4);
                    flashBanner('RAGE OVERDRIVE (8s)! Max Nitro & Speed!');
                  }
                } else if (pk.kind === 'shield') {
                  k.shieldUntil = now + 10000;
                  k.score += 60;
                  if (!k.isBot) flashBanner('Frost Shield Active (10s) · Smash Obstacles!');
                } else if (pk.kind === 'magnet') {
                  k.magnetUntil = now + 10000;
                  k.score += 55;
                  if (!k.isBot) flashBanner('Orb Magnet Active (10s)!');
                } else if (pk.kind === 'medkit') {
                  // Cryo EMP Shockwave
                  k.nitro = Math.min(100, k.nitro + 35);
                  k.score += 95;
                  for (const rival of s.karts) {
                    if (rival.id === k.id) continue;
                    if (Math.hypot(rival.x - k.x, rival.y - k.y) < 320) {
                      rival.stunUntil = now + 2000;
                    }
                  }
                  if (!k.isBot) {
                    queueRing(k.x, k.y, '#34d399', 6.5);
                    flashBanner('Cryo EMP Pulse! Nearby Rivals Slowed!');
                  }
                } else if (pk.kind === 'gem') {
                  k.gemsCollected += 2;
                  k.score += 75;
                } else {
                  k.dropsCollected += 3;
                  k.score += 55;
                }
                if (!k.isBot) {
                  soundEngine.playPickup(pk.kind === 'gem' ? 'gem' : 'power');
                  queueBurst(pk.x, pk.y, '#22d3ee', 10);
                  queueRing(pk.x, pk.y, '#38bdf8', 2.4);
                }
              }
            }

            // Waypoint + Full-Width Checkpoint Gate Crossing 1..4
            const wp = wps[k.nextWp];
            const dWp = Math.hypot(k.x - wp.x, k.y - wp.y);
            if (dWp < 195) {
              if (wp.hasBoostPad && now >= k.boostUntil) {
                k.boostUntil = now + 1350;
                k.nitro = Math.min(100, k.nitro + 25);
                k.dropsCollected += 2;
                k.score += 55;
                if (!k.isBot) {
                  s.racePadsHit += 1;
                  soundEngine.playBoost();
                  queueBurst(k.x, k.y, '#22d3ee', 10);
                  queueRing(k.x, k.y, '#22d3ee', 2.8);
                  updateTaskProgress('race_pads', s.racePadsHit, s.entities[0]);
                }
              }

              if (wp.isCheckpoint && wp.checkpointNum && wp.checkpointNum === k.nextCheckpoint) {
                k.checkpointsCleared += 1;
                k.nextCheckpoint = wp.checkpointNum + 1;
                k.score += 90;
                k.dropsCollected += 2;
                if (!k.isBot) {
                  soundEngine.playPickup('gem');
                  queueBurst(k.x, k.y, '#fbbf24', 12);
                  queueRing(k.x, k.y, '#fbbf24', 3.4);
                  flashBanner(`Checkpoint ${wp.checkpointNum}/4 Cleared! +90 pts`);
                }
              }

              k.nextWp = (k.nextWp + 1) % wps.length;
              k.score += 35;
              k.dropsCollected += 1;

              if (k.nextWp === 1 && k.checkpointsCleared >= 4) {
                k.checkpointsCleared = 0;
                k.nextCheckpoint = 1;
                k.lap += 1;
                const lapGoal = activeLevelRef.current?.laps ?? 3;
                if (!k.isBot) {
                  updateTaskProgress('race_laps', k.lap - 1, s.entities[0]);
                  if (s.entities[0]) s.entities[0].hp = s.entities[0].maxHp;
                }
                if (k.lap > lapGoal) {
                  k.finished = true;
                  k.finishTime = s.elapsed;
                  k.gemsCollected += 8;
                  if (!k.isBot) {
                    soundEngine.playLap(true);
                  }
                } else if (!k.isBot) {
                  soundEngine.playLap(k.lap === lapGoal);
                  flashBanner(
                    k.lap === lapGoal
                      ? `FINAL LAP (${lapGoal}/${lapGoal}) · FULL HULL RESTORED!`
                      : `Lap ${k.lap}/${lapGoal} · Full Hull Restored!`
                  );
                }
              }
            }

            const nextWpPos = wps[k.nextWp];
            const distNext = Math.hypot(k.x - nextWpPos.x, k.y - nextWpPos.y);
            const wpIdxAdjusted = k.nextWp === 0 ? wps.length : k.nextWp;
            k.totalProgress = (k.lap - 1) * 3000 + wpIdxAdjusted * 180 - distNext * 0.12;
          }

          // Advance Homing Cryo Missiles in car_racing
          for (let i = s.snowballs.length - 1; i >= 0; i--) {
            const sb = s.snowballs[i];
            sb.ttl -= dt;
            // Gentle homing toward nearest rival kart ahead
            let targetRival: KartRacer | null = null;
            let bestDist = 420;
            for (const rival of s.karts) {
              if (rival.id === sb.ownerId) continue;
              const d = Math.hypot(rival.x - sb.x, rival.y - sb.y);
              if (d < bestDist) {
                bestDist = d;
                targetRival = rival;
              }
            }
            if (targetRival) {
              const spd = Math.hypot(sb.vx, sb.vy) || 920;
              const desiredVx = ((targetRival.x - sb.x) / bestDist) * spd;
              const desiredVy = ((targetRival.y - sb.y) / bestDist) * spd;
              sb.vx += (desiredVx - sb.vx) * Math.min(1, dt * 6);
              sb.vy += (desiredVy - sb.vy) * Math.min(1, dt * 6);
            }
            sb.x += sb.vx * dt;
            sb.y += sb.vy * dt;

            let exploded = sb.ttl <= 0;
            for (const rival of s.karts) {
              if (rival.id === sb.ownerId) continue;
              if (Math.hypot(rival.x - sb.x, rival.y - sb.y) < 36) {
                rival.stunUntil = now + 2000;
                rival.speed *= 0.45;
                const pkOwner = s.karts.find((k) => k.id === sb.ownerId);
                if (pkOwner) pkOwner.score += 140;
                queueBurst(rival.x, rival.y, '#c084fc', 14);
                queueRing(rival.x, rival.y, '#c084fc', 3.0);
                soundEngine.playHit();
                flashBanner(`Cryo Missile Hit ${rival.name}! +140 pts`);
                exploded = true;
                break;
              }
            }
            if (!exploded) {
              for (const ro of raceObstacles) {
                if (ro.kind === 'jump_ramp' || activeSmashed.has(ro.id)) continue;
                if (Math.hypot(ro.x - sb.x, ro.y - sb.y) < ro.radius + 16) {
                  s.smashedRaceObs.set(ro.id, now + 12000);
                  activeSmashed.add(ro.id);
                  const pkOwner = s.karts.find((k) => k.id === sb.ownerId);
                  if (pkOwner) pkOwner.score += 95;
                  queueBurst(ro.x, ro.y, '#fb923c', 12);
                  queueRing(ro.x, ro.y, '#fb923c', 2.6);
                  exploded = true;
                  break;
                }
              }
            }
            if (exploded) {
              s.snowballs.splice(i, 1);
            }
          }

          const playerKart = s.karts.find((k) => k.id === 'player');
          if (playerKart) {
            const sortedKarts = [...s.karts].sort((a, b) => b.totalProgress - a.totalProgress);
            const posRank = sortedKarts.findIndex((k) => k.id === 'player') + 1;
            hudSyncAccum += dt;
            if (hudSyncAccum > 0.08) {
              hudSyncAccum = 0;
              setHud((prev) => ({
                ...prev,
                score: playerKart.score,
                wellDrops: playerKart.dropsCollected,
                frostGems: playerKart.gemsCollected,
                hp: 100,
                maxHp: 100,
                timeLeft: Math.ceil(s.timeLeft),
                lap: Math.min(3, playerKart.lap),
                totalLaps: 3,
                checkpoint: playerKart.checkpointsCleared,
                totalCheckpoints: 4,
                racePos: posRank,
                speedKmh: Math.round(Math.abs(playerKart.speed) * 0.36),
                nitroPct: Math.round(playerKart.nitro),
                carMissiles: playerKart.missiles,
                shieldSec: playerKart.shieldUntil > now ? Math.ceil((playerKart.shieldUntil - now) / 1000) : 0,
                boostSec: playerKart.boostUntil > now ? Math.ceil((playerKart.boostUntil - now) / 1000) : 0,
                magnetSec: playerKart.magnetUntil > now ? Math.ceil((playerKart.magnetUntil - now) / 1000) : 0,
                tripleSec: playerKart.missiles > 0 ? playerKart.missiles : 0,
                shieldActive: now < playerKart.shieldUntil,
                boostActive: now < playerKart.boostUntil,
                countdown: Math.ceil(s.raceCountdown),
                offRoad: playerOffRoad,
              }));
              setMinimapData({
                dots: [
                  ...s.pickups
                    .filter((pk) => !pk.respawnAt || now >= pk.respawnAt)
                    .map((pk) => ({
                      x: pk.x,
                      y: pk.y,
                      kind: 'powerup' as const,
                      color: getPowerUpRadarColor(pk.kind),
                      label: pk.strategicKind,
                    })),
                  ...s.karts.map((k) => ({
                    x: k.x,
                    y: k.y,
                    kind: (k.isBot ? 'bot' : 'player') as MiniMapDot['kind'],
                    color: getYetiColorway(k.colorway).accentHex,
                  })),
                ],
                ringRadius: s.ringRadius,
                playerAngle: playerKart.angle,
                nextCheckpoint: playerKart.nextCheckpoint,
                checkpointsCleared: playerKart.checkpointsCleared,
              });
            }
            if (playerKart.finished || s.timeLeft <= 0) {
              if (posRank <= 2) {
                updateTaskProgress('race_podium', 1, s.entities[0]);
              }
              finishSoloMatch(s.entities[0]);
            }
          }
        } else if (gm === 'shooting') {
          // ===== FROST BLASTER SHOOTER SIMULATION =====
          s.elapsed += dt;
          s.timeLeft = Math.max(0, s.timeLeft - dt);
          s.shooterNovaCd = Math.max(0, s.shooterNovaCd - dt);
          if (s.shooterComboTimer > 0) {
            s.shooterComboTimer -= dt;
            if (s.shooterComboTimer <= 0) {
              s.shooterCombo = 1;
            }
          }
          if (s.pickups.length < 16 && Math.random() < dt * 0.7) {
            s.pickups.push(spawnPickup(Math.floor(s.elapsed * 10), mapIdRef.current));
          }

          const player = s.entities[0];
          if (player && !player.eliminated) {
            player.throwCd = Math.max(0, player.throwCd - dt);
            player.throwPulse = Math.max(0, player.throwPulse - dt);

            if (
              (pointerDownRef.current || touchFireHeldRef.current || autoFireRef.current) &&
              player.throwCd <= 0
            ) {
              if (pointerDownRef.current) {
                triggerThrowOrFire(aimLogicalRef.current.x, aimLogicalRef.current.y);
              } else {
                let bestEnemy: ShooterEnemy | null = null;
                let bestDist = Infinity;
                for (const enemy of s.shooterEnemies) {
                  const d = Math.hypot(enemy.x - player.x, enemy.y - player.y);
                  if (d < bestDist) {
                    bestDist = d;
                    bestEnemy = enemy;
                  }
                }
                if (bestEnemy) {
                  triggerThrowOrFire(bestEnemy.x, bestEnemy.y);
                } else if (touchFireHeldRef.current) {
                  triggerThrowOrFire(player.x + player.facingX * 180, player.y + player.facingY * 180);
                }
              }
            }

            const k = keysRef.current;
            let ix = touchDirRef.current.dx;
            let iy = touchDirRef.current.dy;
            if (k['w'] || k['arrowup']) iy -= 1;
            if (k['s'] || k['arrowdown']) iy += 1;
            if (k['a'] || k['arrowleft']) ix -= 1;
            if (k['d'] || k['arrowright']) ix += 1;
            if (Math.abs(touchLookYawRef.current) > 0.001) {
              const cy = Math.cos(touchLookYawRef.current);
              const sy = Math.sin(touchLookYawRef.current);
              const rix = ix * cy + iy * sy;
              const riy = -ix * sy + iy * cy;
              ix = rix;
              iy = riy;
            }
            const shapedMove = smoothMovementInput(ix, iy, dt);
            ix = shapedMove.x;
            iy = shapedMove.y;
            const mag = Math.hypot(ix, iy);
            const heroMoveMult = getCharacterStatMultipliers(characterIdRef.current).speedMult;
            const motionProf = getCharacterMotionProfile(characterIdRef.current);
            const moveSpd = 265 * mapSpec.speedMult * heroMoveMult * (now < player.boostUntil ? 1.32 : 1);
            if (mag > 0.05) {
              const accelAlpha = 1 - Math.exp(-GAME_FEEL.character.accelerationRate * motionProf.accelMult * dt);
              player.vx += (ix * moveSpd - player.vx) * accelAlpha;
              player.vy += (iy * moveSpd - player.vy) * accelAlpha;
            } else {
              const decel = Math.exp(-GAME_FEEL.character.decelerationRate * motionProf.decelMult * dt);
              player.vx *= decel;
              player.vy *= decel;
            }

            if (gameModeRef.current === 'shooting' || pointerDownRef.current) {
              const adx = aimLogicalRef.current.x - player.x;
              const ady = aimLogicalRef.current.y - player.y;
              const amag = Math.hypot(adx, ady);
              if (amag > 5) {
                player.facingX = adx / amag;
                player.facingY = ady / amag;
              }
            } else if (mag > 0.05) {
              const directionMag = Math.hypot(ix, iy);
              player.facingX = ix / directionMag;
              player.facingY = iy / directionMag;
            }

            player.x = Math.max(65, Math.min(W - 65, player.x + player.vx * dt));
            player.y = Math.max(65, Math.min(H - 65, player.y + player.vy * dt));
            const res = resolveArenaObstacleCollision(
              player.x,
              player.y,
              player.vx,
              player.vy,
              17,
              mapIdRef.current,
              gameModeRef.current
            );
            player.x = res.x;
            player.y = res.y;
            player.vx = res.vx;
            player.vy = res.vy;

            for (const cr of s.crates) {
              const dxCr = player.x - cr.x;
              const dyCr = player.y - cr.y;
              const dCr = Math.hypot(dxCr, dyCr) || 0.001;
              const minD = (cr.radius || 21) + 16;
              if (dCr < minD) {
                player.x = cr.x + (dxCr / dCr) * minD;
                player.y = cr.y + (dyCr / dCr) * minD;
              }
            }

            // Collect & Magnet-pull Power-Ups + Drops
            const magnetActive = now < player.magnetUntil;
            for (let i = s.pickups.length - 1; i >= 0; i--) {
              const pk = s.pickups[i];
              if (pk.respawnAt && now < pk.respawnAt) continue;
              const dPk = Math.hypot(pk.x - player.x, pk.y - player.y);
              if (magnetActive && (pk.kind === 'drop' || pk.kind === 'gem') && dPk > 16 && dPk < 240) {
                pk.x += ((player.x - pk.x) / dPk) * 420 * dt;
                pk.y += ((player.y - pk.y) / dPk) * 420 * dt;
              }
              if (Math.hypot(pk.x - player.x, pk.y - player.y) < 34) {
                if (pk.kind === 'drop') {
                  player.wellDrops += 1;
                  player.score += 20;
                  soundEngine.playPickup('drop');
                } else if (pk.kind === 'gem') {
                  player.frostGems += 1;
                  player.score += 35;
                  soundEngine.playPickup('gem');
                } else if (pk.kind === 'shield') {
                  player.shieldUntil = now + 10000;
                  soundEngine.playPickup('power');
                  queueRing(player.x, player.y, '#22d3ee', 2.8);
                  flashBanner('Frost Shield Active (10s) — Invulnerable to Contact!');
                } else if (pk.kind === 'boost') {
                  player.boostUntil = now + 7000;
                  soundEngine.playPickup('power');
                  flashBanner('Turbo Surge Active (7s)!');
                } else if (pk.kind === 'magnet') {
                  player.magnetUntil = now + 10000;
                  soundEngine.playPickup('power');
                  flashBanner('Drop Magnet Active (10s)!');
                } else if (pk.kind === 'triple') {
                  player.tripleUntil = now + 10000;
                  soundEngine.playPickup('power');
                  flashBanner('Tri-Shot Blaster Active (10s)!');
                } else if (pk.kind === 'rage') {
                  player.rageUntil = now + 8000;
                  player.tripleUntil = Math.max(player.tripleUntil, now + 8000);
                  soundEngine.playPickup('power');
                  queueRing(player.x, player.y, '#f97316', 3.4);
                  flashBanner('RAGE SURGE (8s) — Tri-Shot Overdrive!');
                } else {
                  player.hp = Math.min(player.maxHp, player.hp + 30);
                  soundEngine.playPickup('gem');
                  flashBanner('+30 HP Restored!');
                }
                queueBurst(pk.x, pk.y, '#22d3ee', 7);
                if (pk.respawnSeconds && activeLevelRef.current?.kind === 'endless') {
                  pk.respawnAt = now + pk.respawnSeconds * 1000;
                } else {
                  s.pickups.splice(i, 1);
                }
              }
            }

            // Update Shooter Enemies (archetypes, state machine, telegraphs, separation, active AI cap)
            const aiStartShooter = performance.now();
            const shooterObs = getMapObstacles(mapIdRef.current, gameModeRef.current);
            const sepOutSh = { x: 0, y: 0 };
            const avoidOutSh = { x: 0, y: 0 };
            let activeShooterAi = 0;
            const frameBucketSh = Math.floor(elapsedTime * 60);
            for (let eIdx = 0; eIdx < s.shooterEnemies.length; eIdx++) {
              const en = s.shooterEnemies[eIdx];
              if (en.kind === 'bullseye') {
                en.orbitAngle += dt * 0.95;
                en.x += Math.cos(en.orbitAngle) * 42 * dt;
                en.y += Math.sin(en.orbitAngle) * 42 * dt;
                continue;
              }
              const arch: EnemyArchetype =
                en.archetype ??
                (en.kind === 'boss_yeti'
                  ? 'boss'
                  : en.kind === 'yeti_rival'
                  ? 'shooter'
                  : 'rusher');
              const prof = ARCHETYPE_PROFILES[arch];
              const dxP = player.x - en.x;
              const dyP = player.y - en.y;
              const distP = Math.hypot(dxP, dyP) || 1;
              const nxP = dxP / distP;
              const nyP = dyP / distP;
              const isFar = distP > NPC_CONFIG.lodFarDist2d * 0.72;
              const isBoss = en.kind === 'boss_yeti';
              const underCap = activeShooterAi < NPC_CONFIG.maxActiveAi3d || isBoss;
              const runFullTick =
                underCap &&
                (!isFar || (eIdx + frameBucketSh) % NPC_CONFIG.staggerBuckets === 0);
              if (runFullTick) activeShooterAi += 1;

              // Stun decay
              if ((en.stunTimer ?? 0) > 0) {
                en.stunTimer = Math.max(0, (en.stunTimer ?? 0) - dt);
                en.aiState = 'stunned';
                en.windupTimer = 0;
                en.vx *= 0.88;
                en.vy *= 0.88;
              } else {
                const sightRange = prof.sightRange + (isBoss ? 220 : 80);
                const hearRange = prof.hearingRange;
                const seesPlayer = distP <= sightRange || distP <= hearRange;

                if (!en.alerted) {
                  if (seesPlayer) {
                    en.aiState = 'notice';
                    en.noticeTimer = (en.noticeTimer ?? prof.reactionDelaySec) - dt;
                    if (en.noticeTimer <= 0) {
                      en.alerted = true;
                      en.aiState = 'chase';
                      queueRing(en.x, en.y, '#fbbf24', 1.4);
                    }
                  } else {
                    en.aiState = 'idle';
                  }
                }

                // Retreat check for low-HP shooter/support/flanker
                const hpRatio = en.maxHp > 0 ? en.hp / en.maxHp : 1;
                const wantsRetreat =
                  en.alerted &&
                  prof.retreatHpRatio > 0 &&
                  hpRatio <= prof.retreatHpRatio &&
                  distP < 270;

                const bossPhase = isBoss ? computeBossPhase(en.hp, en.maxHp) : 1;
                en.bossPhase = bossPhase;

                let desiredDist =
                  en.kind === 'boss_yeti'
                    ? bossPhase === 3
                      ? 250
                      : 305
                    : prof.preferredRange;
                let radialPush = 0;
                let strafe =
                  arch === 'flanker'
                    ? 0.92 * (en.flankSign ?? 1)
                    : arch === 'boss'
                    ? 0.34 * (bossPhase >= 2 ? 1.35 : 1)
                    : 0.56 * (en.flankSign ?? 1);

                if (!en.alerted) {
                  desiredDist = 260;
                  radialPush = 0;
                  strafe = 0.25 * (en.flankSign ?? 1);
                } else if (wantsRetreat) {
                  en.aiState = 'retreat';
                  radialPush = -0.95;
                  strafe *= 0.8;
                } else if ((en.windupTimer ?? 0) > 0) {
                  en.aiState = 'attack';
                  radialPush = 0;
                  strafe *= 0.22;
                } else {
                  en.aiState = 'chase';
                  radialPush = distP > desiredDist ? 1 : distP < desiredDist - 55 ? -0.7 : 0;
                }

                const baseSpd =
                  (en.kind === 'boss_yeti' ? 92 + (bossPhase - 1) * 18 : en.kind === 'yeti_rival' ? 148 : 118) *
                  prof.speedMult *
                  mapSpec.speedMult;

                let tx = nxP * radialPush - nyP * strafe;
                let ty = nyP * radialPush + nxP * strafe;

                if (runFullTick) {
                  computeSeparation2D(en, s.shooterEnemies, prof.separationRadius, sepOutSh);
                  computeObstacleAvoid2D(en.x, en.y, shooterObs, 22, avoidOutSh);
                  tx += sepOutSh.x * 1.15 + avoidOutSh.x;
                  ty += sepOutSh.y * 1.15 + avoidOutSh.y;
                }

                const tLen = Math.hypot(tx, ty);
                if (tLen > 1) {
                  tx /= tLen;
                  ty /= tLen;
                }
                en.vx = en.vx * 0.84 + tx * baseSpd * 0.16;
                en.vy = en.vy * 0.84 + ty * baseSpd * 0.16;

                // Support heal pulse
                if (arch === 'support' && en.alerted) {
                  en.supportCd = (en.supportCd ?? 3.4) - dt;
                  if (en.supportCd <= 0) {
                    const wounded = s.shooterEnemies.find(
                      (other) =>
                        other !== en &&
                        other.kind !== 'bullseye' &&
                        other.hp < other.maxHp &&
                        Math.hypot(other.x - en.x, other.y - en.y) < 260
                    );
                    if (wounded) {
                      en.supportCd = 4.6;
                      wounded.hp = Math.min(wounded.maxHp, wounded.hp + 1);
                      queueRing(en.x, en.y, '#34d399', 2.4);
                      queueBurst(wounded.x, wounded.y, '#34d399', 7);
                    } else {
                      en.supportCd = 0.8;
                    }
                  }
                }

                // Telegraphed firing wind-up
                en.fireCd -= dt;
                if ((en.windupTimer ?? 0) > 0) {
                  en.windupTimer = (en.windupTimer ?? 0) - dt;
                  if (en.windupTimer <= 0) {
                    const baseAng = Math.atan2(dyP, dxP);
                    const fan = isBoss
                      ? bossPhase === 3
                        ? [-0.34, -0.17, 0, 0.17, 0.34]
                        : bossPhase === 2
                        ? [-0.26, -0.09, 0.09, 0.26]
                        : [-0.22, 0, 0.22]
                      : arch === 'flanker'
                      ? [-0.1, 0.1]
                      : [0];
                    const orbSpd = isBoss ? 320 + (bossPhase - 1) * 28 : 295;
                    fan.forEach((off, oIdx) => {
                      const ang = baseAng + off;
                      s.snowballs.push({
                        id: `eb_${now}_${en.id}_${oIdx}`,
                        ownerId: en.id,
                        x: en.x + Math.cos(ang) * 20,
                        y: en.y + Math.sin(ang) * 20,
                        vx: Math.cos(ang) * orbSpd,
                        vy: Math.sin(ang) * orbSpd,
                        ttl: 2.2,
                        isEnemyOrb: true,
                      });
                    });
                    en.fireCd =
                      (isBoss
                        ? bossPhase === 3
                          ? 0.72
                          : 0.92
                        : en.kind === 'yeti_rival'
                        ? 1.44
                        : 1.95) +
                      Math.random() * 0.55;
                  }
                } else if (en.alerted && en.fireCd <= 0 && distP < 580) {
                  en.windupTimer = isBoss ? 0.42 : Math.min(0.45, prof.windupSec * 0.78);
                  en.windupKind = isBoss ? 'volley' : 'shot';
                  en.aiState = 'attack';
                  queueRing(en.x, en.y, prof.accentHex, isBoss ? 2.4 : 1.55);
                }
              }

              en.x = Math.max(70, Math.min(W - 70, en.x + en.vx * dt));
              en.y = Math.max(70, Math.min(H - 70, en.y + en.vy * dt));
              const er = resolveArenaObstacleCollision(en.x, en.y, en.vx, en.vy, 17, mapIdRef.current, gameModeRef.current);
              en.x = er.x;
              en.y = er.y;
              for (const cr of s.crates) {
                const dxCr = en.x - cr.x;
                const dyCr = en.y - cr.y;
                const dCr = Math.hypot(dxCr, dyCr) || 0.001;
                const minD = (cr.radius || 21) + 17;
                if (dCr < minD) {
                  en.x = cr.x + (dxCr / dCr) * minD;
                  en.y = cr.y + (dyCr / dCr) * minD;
                }
              }

              // Direct Enemy Contact Check (Frost Shield grants invulnerability + deflect)
              const postDx = player.x - en.x;
              const postDy = player.y - en.y;
              const postDist = Math.hypot(postDx, postDy) || 1;
              const contactRadius = en.kind === 'boss_yeti' ? 38 : 29;
              if (postDist < contactRadius) {
                const pnx = postDx / postDist;
                const pny = postDy / postDist;
                if (now < player.shieldUntil) {
                  en.x = player.x - pnx * (contactRadius + 7);
                  en.y = player.y - pny * (contactRadius + 7);
                  const kr = 1 - (en.knockResist ?? 0.1);
                  en.vx = -pnx * 210 * kr;
                  en.vy = -pny * 210 * kr;
                  en.stunTimer = 0.25;
                  queueBurst(player.x, player.y, '#22d3ee', 10);
                  queueRing(player.x, player.y, '#38bdf8', 2.1);
                  soundEngine.playDash();
                } else if (now >= player.hurtUntil) {
                  player.hp = Math.max(0, player.hp - (en.kind === 'boss_yeti' ? 20 : 14));
                  player.hurtUntil = now + 800;
                  player.vx += pnx * 210;
                  player.vy += pny * 210;
                  s.shooterCombo = 1;
                  s.shake = 0.42;
                  soundEngine.playHit();
                  queueBurst(player.x, player.y, '#f43f5e', 10);
                  if (player.hp === 0) player.eliminated = true;
                }
              }
            }
            if (frameBucketSh % 10 === 0) {
              const states: Record<string, number> = {};
              let near = 0;
              let mid = 0;
              let far = 0;
              for (let i = 0; i < s.shooterEnemies.length; i++) {
                const se = s.shooterEnemies[i];
                const st = se.kind === 'bullseye' ? 'idle' : se.aiState ?? 'idle';
                states[st] = (states[st] ?? 0) + 1;
                const d = Math.hypot(player.x - se.x, player.y - se.y);
                if (d < 340) near += 1;
                else if (d < 660) mid += 1;
                else far += 1;
              }
              const cTel = envHandles?.getCrowdTelemetry();
              npcDebugStore.publish({
                scene: 'Shooter Arena',
                total: s.shooterEnemies.length + (cTel?.total ?? 0),
                active: activeShooterAi,
                pooled: 0,
                crowdCount: cTel?.total ?? 0,
                ambientCount: 0,
                nearCount: near,
                midCount: mid,
                farCount: far,
                updateMs: performance.now() - aiStartShooter,
                states,
              });
            }

            // Update Projectiles
            for (let i = s.snowballs.length - 1; i >= 0; i--) {
              const sb = s.snowballs[i];
              sb.x += sb.vx * dt;
              sb.y += sb.vy * dt;
              sb.ttl -= dt;
              let hit = false;

              if (sb.ownerId === 'player') {
                for (let eIdx = s.shooterEnemies.length - 1; eIdx >= 0; eIdx--) {
                  const en = s.shooterEnemies[eIdx];
                  if (Math.hypot(en.x - sb.x, en.y - sb.y) < 28) {
                    hit = true;
                    en.hp -= 1;
                    const shKr = 1 - (en.knockResist ?? 0.1);
                    en.vx += sb.vx * 0.22 * shKr;
                    en.vy += sb.vy * 0.22 * shKr;
                    if (en.kind !== 'boss_yeti') en.stunTimer = Math.max(en.stunTimer ?? 0, 0.14);
                    s.hitsLanded += 1;
                    queueBurst(sb.x, sb.y, '#22d3ee', 8);
                    queueRing(sb.x, sb.y, '#22d3ee', 1.6);
                    if (en.hp <= 0) {
                      s.shooterElims += 1;
                      if (en.kind === 'bullseye') s.shooterBullseyes += 1;
                      s.shooterCombo = Math.min(5, s.shooterCombo + 1);
                      s.shooterMaxCombo = Math.max(s.shooterMaxCombo, s.shooterCombo);
                      s.shooterComboTimer = 3.6;

                      const basePts =
                        en.kind === 'boss_yeti'
                          ? 650
                          : en.kind === 'bullseye'
                          ? 110
                          : en.kind === 'yeti_rival'
                          ? 95
                          : 75;
                      player.score += basePts * s.shooterCombo;
                      player.wellDrops += en.kind === 'boss_yeti' ? 8 : en.kind === 'yeti_rival' ? 2 : 1;
                      if (en.kind === 'bullseye') player.frostGems += 1;

                      soundEngine.playPickup(
                        en.kind === 'bullseye' || en.kind === 'boss_yeti' ? 'gem' : 'drop'
                      );
                      queueBurst(en.x, en.y, '#fbbf24', 12);
                      queueRing(en.x, en.y, '#fbbf24', 2.4);

                      if (Math.random() < 0.52) {
                        const pool: Pickup['kind'][] = ['drop', 'gem', 'shield', 'boost', 'magnet', 'triple', 'medkit'];
                        s.pickups.push({
                          id: `drop_${now}_${eIdx}`,
                          kind: pool[Math.floor(Math.random() * pool.length)],
                          x: en.x,
                          y: en.y,
                          bobOffset: 0,
                        });
                      }
                      s.shooterEnemies.splice(eIdx, 1);

                      updateTaskProgress('shoot_elims', s.shooterElims, player);
                      updateTaskProgress('shoot_combo', s.shooterCombo, player);
                      updateTaskProgress('shoot_bull', s.shooterBullseyes, player);
                    }
                    break;
                  }
                }
              } else if (Math.hypot(player.x - sb.x, player.y - sb.y) < 22) {
                hit = true;
                if (now >= player.shieldUntil && now >= player.hurtUntil) {
                  const defMult = getCharacterStatMultipliers(characterIdRef.current).damageTakenMult;
                  player.hp = Math.max(0, player.hp - Math.round(20 * defMult));
                  player.hurtUntil = now + 850;
                  s.shooterCombo = 1;
                  s.shake = 0.45;
                  soundEngine.playHit();
                  queueBurst(player.x, player.y, '#f43f5e', 10);
                  if (player.hp === 0) player.eliminated = true;
                } else if (now < shellReflectUntilRef.current) {
                  // Scallop Shell Guard reflects incoming shot back toward nearest enemy
                  queueBurst(player.x, player.y, '#facc15', 8);
                  s.snowballs.push({
                    id: `reflect_${now}`,
                    ownerId: 'player',
                    x: player.x,
                    y: player.y,
                    vx: -sb.vx * 1.25,
                    vy: -sb.vy * 1.25,
                    ttl: 0.9,
                    isBlaster: true,
                  });
                }
              }

              if (!hit) {
                for (let c = s.crates.length - 1; c >= 0; c--) {
                  const cr = s.crates[c];
                  const propRadius = cr.radius || 21;
                  if (Math.hypot(cr.x - sb.x, cr.y - sb.y) < propRadius + 6) {
                    hit = true;
                    const attacker = sb.ownerId === 'player' ? player : null;
                    damageDestructibleProp(c, 1, attacker);
                    break;
                  }
                }
              }

              if (!hit) {
                for (const obs of getMapObstacles(mapIdRef.current, gameModeRef.current)) {
                  if (Math.hypot(obs.x - sb.x, obs.y - sb.y) < obs.radius + 5) {
                    hit = true;
                    queueBurst(sb.x, sb.y, '#94a3b8', 5);
                    break;
                  }
                }
              }

              if (hit || sb.ttl <= 0 || sb.x < 20 || sb.x > W - 20 || sb.y < 20 || sb.y > H - 20) {
                s.snowballs.splice(i, 1);
              }
            }

            if (s.crates.length < 7 && Math.random() < dt * 0.45) {
              s.crates.push(spawnCrate(Math.floor(s.elapsed * 10), mapIdRef.current));
            }

            if (s.shooterEnemies.length === 0) {
              const targetWaves = activeLevelRef.current?.waveCount;
              s.shooterWave += 1;
              player.score += 120;
              player.hp = player.maxHp;
              if (
                activeLevelRef.current &&
                activeLevelRef.current.kind !== 'endless' &&
                activeLevelRef.current.kind !== 'bonus' &&
                targetWaves &&
                s.shooterWave > targetWaves
              ) {
                finishSoloMatch(player, true);
                return;
              }
              while (s.crates.length < 8) {
                s.crates.push(spawnCrate(s.crates.length, mapIdRef.current));
              }
              spawnShooterWave(s.shooterWave, mapIdRef.current);
              soundEngine.playLap(false);
              flashBanner(`Wave ${s.shooterWave} · Full HP Restored!`);
            }

            hudSyncAccum += dt;
            if (hudSyncAccum > 0.08) {
              hudSyncAccum = 0;
              setHud((prev) => ({
                ...prev,
                score: player.score,
                wellDrops: player.wellDrops,
                frostGems: player.frostGems,
                hp: player.hp,
                maxHp: player.maxHp,
                timeLeft: Math.ceil(s.timeLeft),
                wave: s.shooterWave,
                shieldSec: player.shieldUntil > now ? Math.ceil((player.shieldUntil - now) / 1000) : 0,
                boostSec: player.boostUntil > now ? Math.ceil((player.boostUntil - now) / 1000) : 0,
                magnetSec: player.magnetUntil > now ? Math.ceil((player.magnetUntil - now) / 1000) : 0,
                tripleSec: player.tripleUntil > now ? Math.ceil((player.tripleUntil - now) / 1000) : 0,
                shieldActive: now < player.shieldUntil,
                boostActive: now < player.boostUntil,
                elims: s.shooterElims,
                combo: s.shooterCombo,
                novaReady: s.shooterNovaCd <= 0,
              }));
              const bossEnemy = s.shooterEnemies.find((en) => en.kind === 'boss_yeti');
              if (bossEnemy) {
                const ratio = bossEnemy.hp / Math.max(1, bossEnemy.maxHp);
                setBossHud({
                  name: activeLevelRef.current?.boss?.name || 'Frost Warlord',
                  hp: Math.max(0, Math.round(bossEnemy.hp)),
                  maxHp: Math.max(1, Math.round(bossEnemy.maxHp)),
                  phase: ratio <= 0.33 ? 3 : ratio <= 0.66 ? 2 : 1,
                });
              } else {
                setBossHud((prev) => (prev ? null : prev));
              }
              setMinimapData({
                dots: [
                  { x: ARENA_CENTER_X, y: ARENA_CENTER_Y, kind: 'well' },
                  ...s.crates.map((cr) => ({ x: cr.x, y: cr.y, kind: 'crate' as const })),
                  ...s.pickups
                    .filter((pk) => pk.kind !== 'drop' && pk.kind !== 'gem' && (!pk.respawnAt || now >= pk.respawnAt))
                    .map((pk) => ({
                      x: pk.x,
                      y: pk.y,
                      kind: 'powerup' as const,
                      color: getPowerUpRadarColor(pk.kind),
                      label: pk.strategicKind,
                    })),
                  ...s.shooterEnemies.map((en) => ({
                    x: en.x,
                    y: en.y,
                    kind: (en.kind === 'bullseye' ? 'bullseye' : 'enemy') as MiniMapDot['kind'],
                  })),
                  { x: player.x, y: player.y, kind: 'player' },
                ],
                ringRadius: s.ringRadius,
                playerAngle: Math.atan2(player.facingY, player.facingX),
                nextCheckpoint: 1,
                checkpointsCleared: 0,
              });
            }

            if (player.eliminated || s.timeLeft <= 0) {
              finishSoloMatch(player);
            }
          }
        } else {
          // ===== 5-YETI SQUAD MONSTER ESCAPE QUEST SIMULATION (2400x1600 · 180s) =====
          s.elapsed += dt;
          s.timeLeft = Math.max(0, s.timeLeft - dt);
          s.ringRadius = Math.max(480, ARENA_INITIAL_RING_RADIUS + 40 - s.elapsed * 1.15);

          while (s.pickups.length < 24) {
            s.pickups.push(spawnPickup(Math.floor(s.elapsed * 10), mapIdRef.current));
          }
          while (s.crates.length < 10) {
            s.crates.push(spawnCrate(Math.floor(s.elapsed * 10), mapIdRef.current));
          }

          if (s.beacon.active) {
            s.beacon.timeLeft = Math.max(0, s.beacon.timeLeft - dt);
            if (s.beacon.timeLeft <= 0) {
              s.beacon.active = false;
              s.beacon.nextIn = 12.0;
            }
          } else {
            s.beacon.nextIn -= dt;
            if (s.beacon.nextIn <= 0) {
              const a = Math.random() * Math.PI * 2;
              const d = 140 + Math.random() * 240;
              const bPos = nudgeOutsideObstacles(
                ARENA_CENTER_X + Math.cos(a) * d,
                ARENA_CENTER_Y + Math.sin(a) * d,
                32,
                mapIdRef.current
              );
              s.beacon = {
                active: true,
                x: bPos.x,
                y: bPos.y,
                radius: 78,
                timeLeft: 12.0,
                nextIn: 12.0,
                tickAccum: 0,
              };
            }
          }

          s.nextHazardIn -= dt;
          if (s.nextHazardIn <= 0) {
            const angle = Math.random() * Math.PI * 2;
            const dist = 120 + Math.random() * 380;
            const hPos = nudgeOutsideObstacles(
              ARENA_CENTER_X + Math.cos(angle) * dist,
              ARENA_CENTER_Y + Math.sin(angle) * dist,
              20,
              mapIdRef.current
            );
            s.hazards.push({
              id: `hz_${now}_${Math.random()}`,
              x: hPos.x,
              y: hPos.y,
              radius: 44,
              timer: 1.55,
              maxTimer: 1.55,
            });
            s.nextHazardIn = Math.max(2.0, 4.4 - s.elapsed * 0.015);
          }

          const hazardBurstCol =
            mapIdRef.current === 'volcanic_springs'
              ? '#fb923c'
              : mapIdRef.current === 'aurora_summit'
              ? '#2dd4bf'
              : mapIdRef.current === 'orbital_rift'
              ? '#a855f7'
              : '#7dd3fc';

          for (let i = s.hazards.length - 1; i >= 0; i--) {
            const hz = s.hazards[i];
            hz.timer -= dt;
            if (hz.timer <= 0) {
              queueBurst(hz.x, hz.y, hazardBurstCol, 14);
              queueRing(hz.x, hz.y, hazardBurstCol, 2.7);
              for (const ent of s.entities) {
                if (ent.eliminated) continue;
                if (Math.hypot(ent.x - hz.x, ent.y - hz.y) < hz.radius + 10) {
                  if (now >= ent.shieldUntil && now >= ent.hurtUntil) {
                    ent.hp = Math.max(0, ent.hp - 18);
                    ent.hurtUntil = now + 900;
                    if (!ent.isBot) {
                      s.shake = 0.45;
                      soundEngine.playHit();
                    }
                    if (ent.hp === 0) ent.eliminated = true;
                  }
                }
              }
              s.hazards.splice(i, 1);
            }
          }

          const player = s.entities.find((e) => e.id === 'player');
          const relicsDoneNow = s.relics.filter((r) => r.completed).length;

          // Expire uncollected temporary weapon pods after 30s to keep loot rotating cleanly
          for (let wIdx = s.weaponPods.length - 1; wIdx >= 0; wIdx--) {
            const wp = s.weaponPods[wIdx];
            if (wp.expiresAt && now >= wp.expiresAt) {
              s.weaponPods.splice(wIdx, 1);
            }
          }

          // Strategic & Randomized Quest Weapon Pod Loot Drops
          if (s.strategicPodStage === 0 && s.elapsed >= 4) {
            s.strategicPodStage = 1;
            const starterKind: QuestWeaponKind = Math.random() < 0.5 ? 'ice_axe' : 'frost_spear';
            spawnWeaponLootDrop(
              ARENA_CENTER_X + 125,
              ARENA_CENTER_Y + 95,
              'Supply Drop',
              starterKind
            );
          } else if (s.strategicPodStage === 1 && relicsDoneNow >= 1) {
            s.strategicPodStage = 2;
            spawnWeaponLootDrop(
              ARENA_CENTER_X - 185,
              ARENA_CENTER_Y - 70,
              'Waystone Cache'
            );
          } else if (s.strategicPodStage === 2 && relicsDoneNow >= 2) {
            s.strategicPodStage = 3;
            spawnWeaponLootDrop(
              ARENA_CENTER_X + 185,
              ARENA_CENTER_Y - 140,
              'Heavy Loot Drop'
            );
          } else if (s.strategicPodStage === 3 && s.escapePortal.open) {
            s.strategicPodStage = 4;
            spawnWeaponLootDrop(
              s.escapePortal.x - 115,
              s.escapePortal.y + 95,
              'Portal Defense Cache'
            );
          }

          // Periodic Randomized Arena Loot Air-Drops (Weapons + Frost Shield power-ups)
          s.lootDropCd -= dt;
          if (s.lootDropCd <= 0) {
            s.lootDropCd = 15 + Math.random() * 6;
            const ang = Math.random() * Math.PI * 2;
            const dist = 140 + Math.random() * Math.max(180, s.ringRadius * 0.65 - 140);
            const dropX = ARENA_CENTER_X + Math.cos(ang) * dist;
            const dropY = ARENA_CENTER_Y + Math.sin(ang) * (dist * 0.8);
            if (s.weaponPods.length < 4) {
              spawnWeaponLootDrop(dropX, dropY, 'Random Loot Air-Drop');
            }
            if (Math.random() < 0.45 && s.pickups.length < 28) {
              const sPos = nudgeOutsideObstacles(
                dropX + (Math.random() - 0.5) * 70,
                dropY + (Math.random() - 0.5) * 70,
                18,
                mapIdRef.current
              );
              s.pickups.push({
                id: `pk_shield_${now}_${Math.random().toString(36).slice(2, 6)}`,
                kind: 'shield',
                x: sPos.x,
                y: sPos.y,
                bobOffset: Math.random() * Math.PI * 2,
              });
              queueBurst(sPos.x, sPos.y, '#22d3ee', 10);
              queueRing(sPos.x, sPos.y, '#38bdf8', 2.4);
            }
          }

          // Spawn continuous monster waves scaling with awakened Waystones
          const maxMonsters = 7 + relicsDoneNow * 3 + (s.escapePortal.open ? 3 : 0);
          s.monsterSpawnCd -= dt;
          if (s.monsterSpawnCd <= 0 && s.monsters.length < maxMonsters) {
            const pool: QuestMonsterKind[] =
              relicsDoneNow >= 2
                ? ['stalker', 'brute', 'wraith', 'brute']
                : relicsDoneNow === 1
                ? ['stalker', 'brute', 'wraith']
                : ['stalker', 'brute', 'wraith', 'stalker'];
            const mk = pool[Math.floor(Math.random() * pool.length)];
            s.monsters.push(spawnQuestMonster(mk, mapIdRef.current));
            s.monsterSpawnCd = Math.max(1.5, 3.4 - relicsDoneNow * 0.6);
          }

          // Update 5-Yeti Squad Explorers (Player + 4 Co-op Allies)
          const nextRelic = s.relics.find((r) => !r.completed) || null;
          for (const ent of s.entities) {
            if (ent.eliminated) continue;
            ent.dashCd = Math.max(0, ent.dashCd - dt);
            ent.dashTime = Math.max(0, ent.dashTime - dt);
            ent.throwCd = Math.max(0, ent.throwCd - dt);
            ent.throwPulse = Math.max(0, ent.throwPulse - dt);
            if (
              ent.weaponKind &&
              ent.weaponKind !== 'standard' &&
              (now >= (ent.weaponUntil || 0) || (ent.weaponAmmo || 0) <= 0)
            ) {
              ent.weaponKind = 'standard';
              ent.weaponAmmo = 0;
            }
            if (ent.emote !== 'none' && now >= ent.emoteUntil) {
              ent.emote = 'none';
            }

            let ix = 0;
            let iy = 0;

            if (!ent.isBot) {
              if (
                (pointerDownRef.current || touchFireHeldRef.current || autoFireRef.current) &&
                ent.throwCd <= 0
              ) {
                if (pointerDownRef.current) {
                  triggerThrowOrFire(aimLogicalRef.current.x, aimLogicalRef.current.y);
                } else {
                  let bestMon: QuestMonster | null = null;
                  let bestDist = 480;
                  for (const m of s.monsters) {
                    const dm = Math.hypot(m.x - ent.x, m.y - ent.y);
                    if (dm < bestDist) {
                      bestDist = dm;
                      bestMon = m;
                    }
                  }
                  if (bestMon) {
                    triggerThrowOrFire(bestMon.x, bestMon.y);
                  } else if (touchFireHeldRef.current) {
                    triggerThrowOrFire(ent.x + ent.facingX * 180, ent.y + ent.facingY * 180);
                  }
                }
              }
              const k = keysRef.current;
              let rawX = touchDirRef.current.dx;
              let rawY = touchDirRef.current.dy;
              if (k['w'] || k['arrowup']) rawY -= 1;
              if (k['s'] || k['arrowdown']) rawY += 1;
              if (k['a'] || k['arrowleft']) rawX -= 1;
              if (k['d'] || k['arrowright']) rawX += 1;
              if (Math.abs(touchLookYawRef.current) > 0.001) {
                const cy = Math.cos(touchLookYawRef.current);
                const sy = Math.sin(touchLookYawRef.current);
                ix += rawX * cy + rawY * sy;
                iy += -rawX * sy + rawY * cy;
              } else {
                ix += rawX;
                iy += rawY;
              }
            } else {
              // Allied AI Squadmate: fight monsters, follow quest objective (Relics -> Escape Portal)
              let nearestMon: QuestMonster | null = null;
              let nearestMonDist = Infinity;
              for (const m of s.monsters) {
                const dm = Math.hypot(m.x - ent.x, m.y - ent.y);
                if (dm < nearestMonDist) {
                  nearestMonDist = dm;
                  nearestMon = m;
                }
              }

              // Priority goal: Escape Portal if open, else nearest unawakened Relic (or stick near player)
              const goalX = s.escapePortal.open
                ? s.escapePortal.x
                : nextRelic
                ? nextRelic.x
                : player?.x ?? ARENA_CENTER_X;
              const goalY = s.escapePortal.open
                ? s.escapePortal.y
                : nextRelic
                ? nextRelic.y
                : player?.y ?? ARENA_CENTER_Y;

              const allyIdx = Math.max(0, s.entities.indexOf(ent) - 1);
              const spreadAngle = allyIdx * (Math.PI * 0.5) + s.elapsed * 0.45;
              const targetX = goalX + Math.cos(spreadAngle) * 46;
              const targetY = goalY + Math.sin(spreadAngle) * 46;
              const distGoal = Math.hypot(targetX - ent.x, targetY - ent.y);

              if (nearestMon && nearestMonDist < 115) {
                // Kite back slightly while firing snowballs
                const kd = Math.max(1, nearestMonDist);
                ix = (ent.x - nearestMon.x) / kd * 0.75 + (targetX - ent.x) / Math.max(1, distGoal) * 0.45;
                iy = (ent.y - nearestMon.y) / kd * 0.75 + (targetY - ent.y) / Math.max(1, distGoal) * 0.45;
              } else if (ent.hp < 55) {
                const medkit = s.pickups.find((p) => p.kind === 'medkit' || p.kind === 'shield');
                if (medkit) {
                  const md = Math.hypot(medkit.x - ent.x, medkit.y - ent.y) || 1;
                  ix = (medkit.x - ent.x) / md;
                  iy = (medkit.y - ent.y) / md;
                } else if (distGoal > 30) {
                  ix = (targetX - ent.x) / distGoal;
                  iy = (targetY - ent.y) / distGoal;
                }
              } else if (distGoal > 28) {
                ix = (targetX - ent.x) / distGoal;
                iy = (targetY - ent.y) / distGoal;
              }

              // Fire friendly snowballs ONLY at Monsters
              if (ent.throwCd <= 0 && nearestMon && nearestMonDist < 420) {
                const d = Math.hypot(nearestMon.x - ent.x, nearestMon.y - ent.y) || 1;
                const dirX = (nearestMon.x - ent.x) / d;
                const dirY = (nearestMon.y - ent.y) / d;
                ent.facingX = dirX;
                ent.facingY = dirY;
                ent.throwPulse = 0.24;
                s.snowballs.push({
                  id: `sb_${now}_${ent.id}`,
                  ownerId: ent.id,
                  x: ent.x + dirX * 20,
                  y: ent.y + dirY * 20,
                  vx: dirX * 430,
                  vy: dirY * 430,
                  ttl: 1.35,
                });
                ent.throwCd = 1.15 + Math.random() * 0.55;
              }
            }

            const boostFactor = now < ent.boostUntil ? 1.38 : 1;
            const baseSpeed = (ent.isBot ? 215 : 250) * boostFactor * mapSpec.speedMult;
            const isPlayerEntity = ent.id === 'player';
            if (isPlayerEntity) {
              const shapedMove = smoothMovementInput(ix, iy, dt);
              ix = shapedMove.x;
              iy = shapedMove.y;
            }
            const mag = Math.hypot(ix, iy);
            const dampRate = Math.max(
              isPlayerEntity ? GAME_FEEL.character.accelerationRate : 2.5,
              isPlayerEntity
                ? 0
                : -Math.log(Math.max(0.5, Math.min(0.98, mapSpec.friction))) * 60
            );
            if (mag > 0.05 && ent.dashTime <= 0) {
              const nx = ix / mag;
              const ny = iy / mag;
              const accelAlpha = 1 - Math.exp(-dampRate * dt);
              const desiredSpeed = baseSpeed * Math.min(1, mag);
              ent.vx += (nx * desiredSpeed - ent.vx) * accelAlpha;
              ent.vy += (ny * desiredSpeed - ent.vy) * accelAlpha;
              if (isPlayerEntity) {
                const facingAlpha = 1 - Math.exp(-GAME_FEEL.character.facingRate * dt);
                ent.facingX += (nx - ent.facingX) * facingAlpha;
                ent.facingY += (ny - ent.facingY) * facingAlpha;
                const facingMagnitude = Math.hypot(ent.facingX, ent.facingY) || 1;
                ent.facingX /= facingMagnitude;
                ent.facingY /= facingMagnitude;
              }
            } else if (ent.dashTime <= 0) {
              const frictionDecay = Math.exp(
                -(isPlayerEntity ? GAME_FEEL.character.decelerationRate : dampRate) * dt
              );
              ent.vx *= frictionDecay;
              ent.vy *= frictionDecay;
            }

            const moveSpeed = Math.hypot(ent.vx, ent.vy);
            if ((ent.dashTime > 0 || moveSpeed > 135) && Math.random() < (ent.dashTime > 0 ? 0.65 : 0.22)) {
              const trailCol = getCosmeticColor(ent.trail, getYetiColorway(ent.colorway).accentHex);
              queueBurst(ent.x, ent.y, trailCol, ent.dashTime > 0 ? 2 : 1);
            }

            ent.x = Math.max(55, Math.min(W - 55, ent.x + ent.vx * dt));
            ent.y = Math.max(55, Math.min(H - 55, ent.y + ent.vy * dt));

            const resolved = resolveArenaObstacleCollision(
              ent.x,
              ent.y,
              ent.vx,
              ent.vy,
              16,
              mapIdRef.current,
              gameModeRef.current
            );
            ent.x = resolved.x;
            ent.y = resolved.y;
            ent.vx = resolved.vx;
            ent.vy = resolved.vy;

            if (ent.dashTime > 0) {
              for (let c = s.crates.length - 1; c >= 0; c--) {
                const cr = s.crates[c];
                if (Math.hypot(cr.x - ent.x, cr.y - ent.y) < (cr.radius || 21) + 20) {
                  damageDestructibleProp(c, cr.maxHp || 3, ent, 'Frost Dash');
                }
              }
              for (let mIdx = s.monsters.length - 1; mIdx >= 0; mIdx--) {
                const mon = s.monsters[mIdx];
                if (now >= mon.hitUntil && Math.hypot(mon.x - ent.x, mon.y - ent.y) < mon.radius + 22) {
                  mon.hp = Math.max(0, mon.hp - 36);
                  mon.hitUntil = now + 350;
                  const km = Math.hypot(mon.x - ent.x, mon.y - ent.y) || 1;
                  mon.vx += ((mon.x - ent.x) / km) * 220;
                  mon.vy += ((mon.y - ent.y) / km) * 220;
                  if (mon.hp <= 0) {
                    awardMonsterDefeat(mon, player, ent);
                    s.monsters.splice(mIdx, 1);
                  }
                }
              }
            } else {
              for (const cr of s.crates) {
                const dxCr = ent.x - cr.x;
                const dyCr = ent.y - cr.y;
                const dCr = Math.hypot(dxCr, dyCr) || 0.001;
                const minD = (cr.radius || 21) + 15;
                if (dCr < minD) {
                  ent.x = cr.x + (dxCr / dCr) * minD;
                  ent.y = cr.y + (dyCr / dCr) * minD;
                }
              }
            }

            const distCenter = Math.hypot(ent.x - ARENA_CENTER_X, ent.y - ARENA_CENTER_Y);
            if (distCenter < 75 && ent.carriedDrops >= 2) {
              const bonus = ent.carriedDrops * 28;
              ent.score += bonus;
              ent.wellDrops += ent.carriedDrops;
              ent.carriedDrops = 0;
              ent.hp = Math.min(ent.maxHp, ent.hp + 25);
              queueBurst(ARENA_CENTER_X, ARENA_CENTER_Y, '#34d399', 14);
              queueRing(ARENA_CENTER_X, ARENA_CENTER_Y, '#34d399', 3.4);
              if (!ent.isBot) {
                s.wellBanks += 1;
                soundEngine.playPickup('power');
                flashBanner(`Well Blessing! +${bonus} pts & +25 HP`);
              }
            }

            if (distCenter > s.ringRadius && now >= ent.hurtUntil && now >= ent.shieldUntil) {
              ent.hp = Math.max(0, ent.hp - 12);
              ent.hurtUntil = now + 1100;
              if (!ent.isBot) {
                s.shake = 0.36;
                soundEngine.playHit();
              }
              if (ent.hp === 0) ent.eliminated = true;
            }

            const dropMult = now < s.blessingUntil ? 2 : 1;
            const magnetActive = now < ent.magnetUntil;
            for (let i = s.pickups.length - 1; i >= 0; i--) {
              const pk = s.pickups[i];
              if (pk.respawnAt && now < pk.respawnAt) continue;
              const dPk = Math.hypot(pk.x - ent.x, pk.y - ent.y);
              if (magnetActive && (pk.kind === 'drop' || pk.kind === 'gem') && dPk > 16 && dPk < 240) {
                pk.x += ((ent.x - pk.x) / dPk) * 420 * dt;
                pk.y += ((ent.y - pk.y) / dPk) * 420 * dt;
              }
              if (Math.hypot(pk.x - ent.x, pk.y - ent.y) < 34) {
                if (pk.kind === 'drop') {
                  ent.score += 15 * dropMult;
                  ent.wellDrops += dropMult;
                  ent.carriedDrops += dropMult;
                  if (!ent.isBot) soundEngine.playPickup('drop');
                } else if (pk.kind === 'gem') {
                  ent.score += 30;
                  ent.frostGems += 1;
                  if (!ent.isBot) soundEngine.playPickup('gem');
                } else if (pk.kind === 'shield') {
                  ent.shieldUntil = now + 10000;
                  ent.score += 30;
                  if (!ent.isBot) {
                    soundEngine.playPickup('power');
                    queueRing(ent.x, ent.y, '#22d3ee', 2.8);
                    flashBanner('Frost Shield Active (10s) — Invulnerable to Contact!');
                  }
                } else if (pk.kind === 'boost') {
                  ent.boostUntil = now + 7000;
                  ent.score += 25;
                  if (!ent.isBot) {
                    soundEngine.playPickup('power');
                    flashBanner('Turbo Surge Active (7s)!');
                  }
                } else if (pk.kind === 'magnet') {
                  ent.magnetUntil = now + 10000;
                  ent.score += 30;
                  if (!ent.isBot) {
                    soundEngine.playPickup('power');
                    flashBanner('Drop Magnet Active (10s)!');
                  }
                } else if (pk.kind === 'triple') {
                  ent.tripleUntil = now + 10000;
                  ent.score += 30;
                  if (!ent.isBot) {
                    soundEngine.playPickup('power');
                    flashBanner('Tri-Shot Flurry Active (10s)!');
                  }
                } else if (pk.kind === 'rage') {
                  ent.rageUntil = now + 8000;
                  ent.tripleUntil = Math.max(ent.tripleUntil, now + 8000);
                  ent.boostUntil = Math.max(ent.boostUntil, now + 5000);
                  ent.score += 50;
                  if (!ent.isBot) {
                    soundEngine.playPickup('power');
                    queueRing(ent.x, ent.y, '#f97316', 3.4);
                    flashBanner('RAGE SURGE (8s) — Double Flurry Power!');
                  }
                } else {
                  ent.hp = Math.min(ent.maxHp, ent.hp + 30);
                  ent.score += 20;
                  if (!ent.isBot) {
                    soundEngine.playPickup('gem');
                    flashBanner('+30 HP Restored!');
                  }
                }
                queueBurst(pk.x, pk.y, '#bae6fd', 7);
                if (pk.respawnSeconds && activeLevelRef.current?.kind === 'endless') {
                  pk.respawnAt = now + pk.respawnSeconds * 1000;
                } else {
                  s.pickups.splice(i, 1);
                }
              }
            }

            if (!ent.isBot) {
              for (let wIdx = s.weaponPods.length - 1; wIdx >= 0; wIdx--) {
                const wp = s.weaponPods[wIdx];
                if (Math.hypot(wp.x - ent.x, wp.y - ent.y) < 38) {
                  const spec = getQuestWeaponSpec(wp.kind);
                  ent.weaponKind = wp.kind;
                  ent.weaponAmmo = spec.ammo;
                  ent.weaponUntil = now + spec.durationMs;
                  ent.score += 75;
                  soundEngine.playPickup('power');
                  queueBurst(wp.x, wp.y, spec.colorHex, 16);
                  queueRing(wp.x, wp.y, spec.colorHex, 2.9);
                  flashBanner(spec.bannerText);
                  s.weaponPods.splice(wIdx, 1);
                }
              }
            }
          }

          // Awaken 3 Waystone Relics (Player + nearby Squadmates charge them faster)
          let highestActiveRelicCharge = 0;
          for (const relic of s.relics) {
            if (relic.completed) continue;
            let chargers = 0;
            let playerInside = false;
            for (const ent of s.entities) {
              if (ent.eliminated) continue;
              if (Math.hypot(ent.x - relic.x, ent.y - relic.y) <= relic.radius) {
                chargers += 1;
                if (!ent.isBot) playerInside = true;
              }
            }
            if (chargers > 0) {
              const rate = 0.22 + (chargers - 1) * 0.08;
              relic.charge = Math.min(1, relic.charge + rate * dt);
              if (playerInside) {
                highestActiveRelicCharge = Math.max(highestActiveRelicCharge, relic.charge);
              }
              if (relic.charge >= 1) {
                relic.completed = true;
                const completedCount = s.relics.filter((r) => r.completed).length;
                queueBurst(relic.x, relic.y, '#34d399', 22);
                queueRing(relic.x, relic.y, '#34d399', 4.2);
                soundEngine.playLap(false);

                for (const ent of s.entities) {
                  if (!ent.eliminated) {
                    ent.hp = Math.min(ent.maxHp, ent.hp + 25);
                    ent.score += 180;
                  }
                }
                if (player) {
                  updateTaskProgress('task_relics', completedCount, player);
                }

                // Ambush surge when a Relic awakens
                const surgeKinds: QuestMonsterKind[] = ['stalker', 'brute', 'wraith'];
                surgeKinds.forEach((sk, kIdx) => {
                  const sa = (kIdx / surgeKinds.length) * Math.PI * 2 + Math.random();
                  s.monsters.push(
                    spawnQuestMonster(
                      sk,
                      mapIdRef.current,
                      relic.x + Math.cos(sa) * 260,
                      relic.y + Math.sin(sa) * 260
                    )
                  );
                });

                if (completedCount >= s.relics.length) {
                  s.escapePortal.open = true;
                  if (!s.bossSpawned) {
                    s.bossSpawned = true;
                    s.monsters.push(
                      spawnQuestMonster(
                        'boss',
                        mapIdRef.current,
                        s.escapePortal.x,
                        s.escapePortal.y + 160
                      )
                    );
                  }
                  flashBanner('All 3 Waystones Awakened! Escape Portal OPEN — Boss Incoming!');
                } else {
                  flashBanner(`Waystone ${completedCount}/3 Awakened! +25 Squad HP · Monsters Incoming!`);
                }
              }
            }
          }
          s.activeRelicCharge = highestActiveRelicCharge;

          // Escape Portal Extraction once unlocked
          if (!s.escaped && s.escapePortal.open && player && !player.eliminated) {
            let insideCount = 0;
            let playerInPortal = false;
            for (const ent of s.entities) {
              if (ent.eliminated) continue;
              if (Math.hypot(ent.x - s.escapePortal.x, ent.y - s.escapePortal.y) <= s.escapePortal.radius) {
                insideCount += 1;
                if (!ent.isBot) playerInPortal = true;
              }
            }
            if (playerInPortal) {
              s.escapePortal.extractProgress = Math.min(
                1,
                s.escapePortal.extractProgress + (0.42 + (insideCount - 1) * 0.1) * dt
              );
              if (s.escapePortal.extractProgress >= 1) {
                s.escaped = true;
                updateTaskProgress('task_escape', 1, player);
                queueBurst(s.escapePortal.x, s.escapePortal.y, '#fde047', 26);
                queueRing(s.escapePortal.x, s.escapePortal.y, '#34d399', 4.8);
                finishSoloMatch(player);
              }
            } else {
              s.escapePortal.extractProgress = Math.max(0, s.escapePortal.extractProgress - 0.16 * dt);
            }
          }

          // Update Monster AI & Attacks (state machine, archetypes, telegraphs, surround/separation, 3-phase boss)
          const aiStartMon = performance.now();
          const monObs = getMapObstacles(mapIdRef.current, gameModeRef.current);
          const sepOutMon = { x: 0, y: 0 };
          const avoidOutMon = { x: 0, y: 0 };
          let activeMonAi = 0;
          const frameBucketMon = Math.floor(elapsedTime * 60);
          for (let mLoop = 0; mLoop < s.monsters.length; mLoop++) {
            const mon = s.monsters[mLoop];
            mon.attackCd = Math.max(0, mon.attackCd - dt);
            mon.fireCd -= dt;
            const arch: EnemyArchetype =
              mon.archetype ??
              (mon.kind === 'boss'
                ? 'boss'
                : mon.kind === 'brute'
                ? 'tank'
                : mon.kind === 'wraith'
                ? 'shooter'
                : 'rusher');
            const prof = ARCHETYPE_PROFILES[arch];

            let targetYeti: LocalYeti | null = null;
            let targetDist = Infinity;
            for (const ent of s.entities) {
              if (ent.eliminated) continue;
              const d = Math.hypot(ent.x - mon.x, ent.y - mon.y);
              if (d < targetDist) {
                targetDist = d;
                targetYeti = ent;
              }
            }
            if (!targetYeti) continue;

            const dxT = targetYeti.x - mon.x;
            const dyT = targetYeti.y - mon.y;
            const distT = Math.max(1, targetDist);
            const nx = dxT / distT;
            const ny = dyT / distT;
            mon.facingX = nx;
            mon.facingY = ny;

            const isBoss = mon.kind === 'boss';
            const isFarMon = distT > NPC_CONFIG.lodFarDist2d * 0.72;
            const underCapMon = activeMonAi < NPC_CONFIG.maxActiveAi3d || isBoss;
            const runFullMonTick =
              underCapMon &&
              (!isFarMon || (mLoop + frameBucketMon) % NPC_CONFIG.staggerBuckets === 0);
            if (runFullMonTick) activeMonAi += 1;

            const slowMult = mon.slowUntil && now < mon.slowUntil ? 0.52 : 1;
            const bossPhase = isBoss ? computeBossPhase(mon.hp, mon.maxHp) : 1;
            mon.bossPhase = bossPhase;

            if ((mon.stunTimer ?? 0) > 0) {
              mon.stunTimer = Math.max(0, (mon.stunTimer ?? 0) - dt);
              mon.aiState = 'stunned';
              mon.windupTimer = 0;
              mon.vx *= 0.86;
              mon.vy *= 0.86;
            } else {
              const seesTarget = distT <= prof.sightRange + (isBoss ? 240 : 120) || distT <= prof.hearingRange;
              if (!mon.alerted) {
                if (seesTarget) {
                  mon.aiState = 'notice';
                  mon.noticeTimer = (mon.noticeTimer ?? prof.reactionDelaySec) - dt;
                  if (mon.noticeTimer <= 0) {
                    mon.alerted = true;
                    mon.aiState = 'chase';
                    queueRing(mon.x, mon.y, '#fbbf24', isBoss ? 2.4 : 1.5);
                  }
                } else {
                  mon.aiState = 'idle';
                }
              }

              const hpRatio = mon.maxHp > 0 ? mon.hp / mon.maxHp : 1;
              const wantsRetreat =
                mon.alerted &&
                prof.retreatHpRatio > 0 &&
                hpRatio <= prof.retreatHpRatio &&
                distT < 290;

              let preferredDist =
                arch === 'shooter'
                  ? 230
                  : arch === 'support'
                  ? 280
                  : arch === 'flanker'
                  ? 60
                  : 14;
              let chaseDir = 0;
              let flankFactor = 0;

              if (!mon.alerted) {
                preferredDist = 140;
                chaseDir = 0;
                flankFactor = 0.25 * (mon.flankSign ?? 1);
              } else if (wantsRetreat) {
                mon.aiState = 'retreat';
                chaseDir = -0.88;
                flankFactor = 0.55 * (mon.flankSign ?? 1);
              } else if ((mon.windupTimer ?? 0) > 0) {
                mon.aiState = 'attack';
                chaseDir = 0.12;
                flankFactor = 0;
              } else {
                mon.aiState = 'chase';
                chaseDir = distT > preferredDist ? 1 : distT < preferredDist - 40 ? -0.55 : 0;
                flankFactor =
                  arch === 'flanker' && distT > 85 && distT < 340
                    ? 0.72 * (mon.flankSign ?? 1)
                    : arch === 'rusher' && distT > 110
                    ? 0.22 * (mon.flankSign ?? 1)
                    : 0;
              }

              let tx = nx * chaseDir - ny * flankFactor;
              let ty = ny * chaseDir + nx * flankFactor;

              if (runFullMonTick) {
                computeSeparation2D(mon, s.monsters, prof.separationRadius, sepOutMon);
                computeObstacleAvoid2D(mon.x, mon.y, monObs, mon.radius + 8, avoidOutMon);
                tx += sepOutMon.x * 1.15 + avoidOutMon.x;
                ty += sepOutMon.y * 1.15 + avoidOutMon.y;
              }
              const tLen = Math.hypot(tx, ty);
              if (tLen > 1) {
                tx /= tLen;
                ty /= tLen;
              }

              const phaseSpeedBoost = isBoss ? 1 + (bossPhase - 1) * 0.14 : 1;
              const mSpd = mon.speed * mapSpec.speedMult * slowMult * phaseSpeedBoost;
              mon.vx = mon.vx * 0.84 + tx * mSpd * 0.16;
              mon.vy = mon.vy * 0.84 + ty * mSpd * 0.16;

              // Support archetype emerald heal pulse for wounded nearby allies
              if (arch === 'support' && mon.alerted) {
                mon.supportCd = (mon.supportCd ?? 3.6) - dt;
                if (mon.supportCd <= 0) {
                  let healed = false;
                  for (const other of s.monsters) {
                    if (other === mon) continue;
                    if (other.hp < other.maxHp && Math.hypot(other.x - mon.x, other.y - mon.y) < 280) {
                      other.hp = Math.min(other.maxHp, other.hp + Math.round(other.maxHp * 0.18));
                      queueBurst(other.x, other.y, '#34d399', 6);
                      healed = true;
                    }
                  }
                  if (healed) {
                    mon.supportCd = 4.8;
                    queueRing(mon.x, mon.y, '#34d399', 3.0);
                  } else {
                    mon.supportCd = 0.9;
                  }
                }
              }

              // Wind-up telegraph resolution
              if ((mon.windupTimer ?? 0) > 0) {
                mon.windupTimer = (mon.windupTimer ?? 0) - dt;
                if (mon.windupTimer <= 0) {
                  if (mon.windupKind === 'slam') {
                    queueBurst(mon.x, mon.y, '#f59e0b', 22);
                    queueRing(mon.x, mon.y, '#f59e0b', 4.8);
                    s.shake = Math.max(s.shake, 0.65);
                    soundEngine.playSlam();
                    for (const ent of s.entities) {
                      if (ent.eliminated) continue;
                      const sd = Math.hypot(ent.x - mon.x, ent.y - mon.y);
                      if (sd < 135) {
                        if (now < ent.shieldUntil) {
                          queueBurst(ent.x, ent.y, '#22d3ee', 10);
                          queueRing(ent.x, ent.y, '#38bdf8', 2.0);
                        } else if (now >= ent.hurtUntil) {
                          ent.hp = Math.max(0, ent.hp - (bossPhase === 3 ? 28 : 24));
                          ent.hurtUntil = now + 800;
                          const sn = Math.max(1, sd);
                          ent.vx += ((ent.x - mon.x) / sn) * 260;
                          ent.vy += ((ent.y - mon.y) / sn) * 260;
                          if (!ent.isBot) soundEngine.playHit();
                          if (ent.hp === 0) ent.eliminated = true;
                        }
                      }
                    }
                    mon.slamCd = bossPhase === 3 ? 3.2 : 4.4;
                  } else if (mon.windupKind === 'orb') {
                    const orbSpeed = isBoss ? 335 + (bossPhase - 1) * 25 : 285;
                    const baseAng = Math.atan2(ny, nx);
                    const fan = isBoss
                      ? bossPhase === 3
                        ? [-0.46, -0.28, -0.1, 0.1, 0.28, 0.46]
                        : bossPhase === 2
                        ? [-0.36, -0.18, 0, 0.18, 0.36]
                        : [-0.26, 0, 0.26]
                      : [0];
                    fan.forEach((off, oIdx) => {
                      const ang = baseAng + off;
                      const ox = Math.cos(ang);
                      const oy = Math.sin(ang);
                      s.snowballs.push({
                        id: `morb_${now}_${mon.id}_${oIdx}`,
                        ownerId: mon.id,
                        x: mon.x + ox * (mon.radius + 6),
                        y: mon.y + oy * (mon.radius + 6),
                        vx: ox * orbSpeed,
                        vy: oy * orbSpeed,
                        ttl: 2.1,
                        isEnemyOrb: true,
                      });
                    });
                    mon.fireCd = isBoss ? (bossPhase === 3 ? 1.15 : 1.4) : 2.1;
                  }
                }
              }
            }

            mon.x = Math.max(55, Math.min(W - 55, mon.x + mon.vx * dt));
            mon.y = Math.max(55, Math.min(H - 55, mon.y + mon.vy * dt));
            const mRes = resolveArenaObstacleCollision(mon.x, mon.y, mon.vx, mon.vy, mon.radius, mapIdRef.current, gameModeRef.current);
            mon.x = mRes.x;
            mon.y = mRes.y;
            mon.vx = mRes.vx;
            mon.vy = mRes.vy;

            // Frost Shield Contact Deflect
            if (distT < mon.radius + 17 && now < targetYeti.shieldUntil) {
              const sep = mon.radius + 19;
              mon.x = targetYeti.x - nx * sep;
              mon.y = targetYeti.y - ny * sep;
              const kr = 1 - (mon.knockResist ?? 0.15);
              mon.vx = -nx * 190 * kr;
              mon.vy = -ny * 190 * kr;
              if (mon.attackCd <= 0) {
                mon.attackCd = 0.65;
                if (!isBoss) mon.stunTimer = 0.35;
                queueBurst(targetYeti.x, targetYeti.y, '#22d3ee', 12);
                queueRing(targetYeti.x, targetYeti.y, '#38bdf8', 2.2);
                if (!targetYeti.isBot) {
                  soundEngine.playDash();
                }
              }
            }

            // Melee Claw / Greataxe / Maul Attack on contact
            if (distT < mon.radius + 20 && mon.attackCd <= 0 && (mon.stunTimer ?? 0) <= 0) {
              mon.attackCd = mon.kind === 'stalker' ? 0.88 : isBoss ? 1.05 : 1.15;
              const dmg =
                isBoss
                  ? bossPhase === 3
                    ? 36
                    : 32
                  : mon.kind === 'brute'
                  ? 24
                  : mon.kind === 'wraith'
                  ? 18
                  : 15;
              if (now >= targetYeti.shieldUntil && now >= targetYeti.hurtUntil) {
                targetYeti.hp = Math.max(0, targetYeti.hp - dmg);
                targetYeti.hurtUntil = now + 700;
                targetYeti.vx += nx * 195;
                targetYeti.vy += ny * 195;
                queueBurst(targetYeti.x, targetYeti.y, '#f43f5e', 10);
                if (!targetYeti.isBot) {
                  s.shake = 0.52;
                  soundEngine.playHit();
                }
                if (targetYeti.hp === 0) targetYeti.eliminated = true;
              }
            }

            // Boss Ground Slam Telegraph & Multi-phase Minion Summon
            if (isBoss) {
              mon.slamCd = (mon.slamCd ?? 4.6) - dt;
              if (mon.slamCd <= 0 && distT < 220 && (mon.windupTimer ?? 0) <= 0) {
                mon.windupTimer = 0.58;
                mon.windupKind = 'slam';
                mon.aiState = 'attack';
                queueRing(mon.x, mon.y, '#f59e0b', 3.4);
                mon.slamCd = 4.6;
              }

              if (!mon.minionsSummoned && bossPhase >= 2) {
                mon.minionsSummoned = true;
                for (let sIdx = 0; sIdx < 2; sIdx++) {
                  const sa = Math.random() * Math.PI * 2;
                  s.monsters.push(
                    spawnQuestMonster(
                      'stalker',
                      mapIdRef.current,
                      mon.x + Math.cos(sa) * 90,
                      mon.y + Math.sin(sa) * 90
                    )
                  );
                }
                queueRing(mon.x, mon.y, '#f43f5e', 3.8);
                flashBanner('Boss Phase 2 — Stalker Pack Summoned!');
              } else if (!mon.phase3Summoned && bossPhase === 3) {
                mon.phase3Summoned = true;
                const sa = Math.random() * Math.PI * 2;
                s.monsters.push(
                  spawnQuestMonster(
                    'wraith',
                    mapIdRef.current,
                    mon.x + Math.cos(sa) * 110,
                    mon.y + Math.sin(sa) * 110
                  )
                );
                queueRing(mon.x, mon.y, '#facc15', 4.4);
                flashBanner('Boss Phase 3 — Enraged Frost Volley!');
              }
            }

            // Wraith & Boss ranged crimson monster orb telegraph
            if (
              (mon.kind === 'wraith' || isBoss) &&
              mon.alerted &&
              mon.fireCd <= 0 &&
              distT < 540 &&
              (mon.windupTimer ?? 0) <= 0 &&
              (mon.stunTimer ?? 0) <= 0
            ) {
              mon.windupTimer = isBoss ? 0.45 : 0.48;
              mon.windupKind = 'orb';
              mon.aiState = 'attack';
              queueRing(mon.x, mon.y, isBoss ? '#facc15' : '#c084fc', isBoss ? 2.8 : 1.7);
              mon.fireCd = isBoss ? 1.8 : 2.5;
            }
          }
          if (frameBucketMon % 10 === 0) {
            const states: Record<string, number> = {};
            let near = 0;
            let mid = 0;
            let far = 0;
            for (let i = 0; i < s.monsters.length; i++) {
              const mn = s.monsters[i];
              const st = mn.aiState ?? 'idle';
              states[st] = (states[st] ?? 0) + 1;
              const d = player ? Math.hypot(player.x - mn.x, player.y - mn.y) : 0;
              if (d < 340) near += 1;
              else if (d < 660) mid += 1;
              else far += 1;
            }
            const cTel = envHandles?.getCrowdTelemetry();
            npcDebugStore.publish({
              scene: 'Survival Quest',
              total: s.monsters.length + (cTel?.total ?? 0),
              active: activeMonAi,
              pooled: 0,
              crowdCount: cTel?.total ?? 0,
              ambientCount: 0,
              nearCount: near,
              midCount: mid,
              farCount: far,
              updateMs: performance.now() - aiStartMon,
              states,
            });
          }

          if (now >= s.ritualCooldownUntil) {
            const waveYetis: LocalYeti[] = [];
            const danceYetis: LocalYeti[] = [];
            for (const ent of s.entities) {
              if (ent.eliminated) continue;
              if (
                Math.hypot(ent.x - ARENA_CENTER_X, ent.y - ARENA_CENTER_Y) <= WELL_RITUAL_RADIUS &&
                now < ent.emoteUntil
              ) {
                if (ent.emote === 'wave') waveYetis.push(ent);
                else if (ent.emote === 'dance') danceYetis.push(ent);
              }
            }
            if (danceYetis.length >= 2) {
              triggerWellRitualBlessing('dance', danceYetis);
            } else if (waveYetis.length >= 2) {
              triggerWellRitualBlessing('wave', waveYetis);
            }
          }

          // Projectiles: Friendly Snowballs & Heavy Weapons hit Monsters + Props (NO friendly fire!); Monster Orbs hit Explorers
          for (let i = s.snowballs.length - 1; i >= 0; i--) {
            const sb = s.snowballs[i];
            sb.x += sb.vx * dt;
            sb.y += sb.vy * dt;
            sb.ttl -= dt;
            let hit = false;

            if (sb.isEnemyOrb) {
              for (const ent of s.entities) {
                if (ent.eliminated) continue;
                if (Math.hypot(ent.x - sb.x, ent.y - sb.y) < 22) {
                  hit = true;
                  queueBurst(sb.x, sb.y, '#f43f5e', 9);
                  if (now >= ent.shieldUntil && now >= ent.hurtUntil) {
                    ent.hp = Math.max(0, ent.hp - 22);
                    ent.hurtUntil = now + 750;
                    if (!ent.isBot) {
                      s.shake = 0.45;
                      soundEngine.playHit();
                    }
                    if (ent.hp === 0) ent.eliminated = true;
                  }
                  break;
                }
              }
            } else {
              const shooter = s.entities.find((e) => e.id === sb.ownerId);
              for (let mIdx = s.monsters.length - 1; mIdx >= 0; mIdx--) {
                const mon = s.monsters[mIdx];
                if (sb.hitIds?.includes(mon.id)) continue;
                if (Math.hypot(mon.x - sb.x, mon.y - sb.y) < mon.radius + 10) {
                  const dmg = sb.damage ?? (shooter && !shooter.isBot ? 28 : 18);
                  mon.hp = Math.max(0, mon.hp - dmg);
                  mon.hitUntil = now + 180;
                  const krMon = 1 - (mon.knockResist ?? 0.1);
                  mon.vx += sb.vx * 0.18 * krMon;
                  mon.vy += sb.vy * 0.18 * krMon;
                  if (mon.kind !== 'boss') mon.stunTimer = Math.max(mon.stunTimer ?? 0, 0.12);
                  const impactCol = sb.weaponKind
                    ? getQuestWeaponSpec(sb.weaponKind).colorHex
                    : '#f8fafc';
                  queueBurst(sb.x, sb.y, impactCol, 9);
                  queueRing(sb.x, sb.y, impactCol, 1.8);

                  if (sb.weaponKind === 'frost_spear') {
                    mon.slowUntil = now + 2200;
                  } else if (sb.weaponKind === 'ice_axe') {
                    mon.slowUntil = now + 2200;
                    queueBurst(sb.x, sb.y, '#22d3ee', 12);
                    queueRing(sb.x, sb.y, '#22d3ee', 2.4);
                    for (let spIdx = s.monsters.length - 1; spIdx >= 0; spIdx--) {
                      const other = s.monsters[spIdx];
                      if (other.id === mon.id) continue;
                      if (Math.hypot(other.x - sb.x, other.y - sb.y) <= 70) {
                        other.hp = Math.max(0, other.hp - 34);
                        other.slowUntil = now + 2200;
                        other.hitUntil = now + 180;
                        if (other.hp <= 0) {
                          awardMonsterDefeat(other, player, shooter);
                          s.monsters.splice(spIdx, 1);
                          if (spIdx < mIdx) mIdx -= 1;
                        }
                      }
                    }
                  } else if (sb.weaponKind === 'cryo_cannon') {
                    mon.slowUntil = now + 2200;
                    queueBurst(sb.x, sb.y, '#38bdf8', 16);
                    queueRing(sb.x, sb.y, '#38bdf8', 3.4);
                    for (let spIdx = s.monsters.length - 1; spIdx >= 0; spIdx--) {
                      const other = s.monsters[spIdx];
                      if (other.id === mon.id) continue;
                      if (Math.hypot(other.x - sb.x, other.y - sb.y) <= 115) {
                        other.hp = Math.max(0, other.hp - 34);
                        other.slowUntil = now + 2200;
                        other.hitUntil = now + 180;
                        if (other.hp <= 0) {
                          awardMonsterDefeat(other, player, shooter);
                          s.monsters.splice(spIdx, 1);
                          if (spIdx < mIdx) mIdx -= 1;
                        }
                      }
                    }
                  }

                  if (shooter) {
                    shooter.score += sb.weaponKind ? 34 : 22;
                    if (!shooter.isBot) s.hitsLanded += 1;
                  }
                  if (mon.hp <= 0) {
                    awardMonsterDefeat(mon, player, shooter);
                    s.monsters.splice(mIdx, 1);
                  }

                  if (sb.piercing) {
                    sb.hitIds = sb.hitIds || [];
                    sb.hitIds.push(mon.id);
                    const maxPierce = sb.weaponKind === 'frost_spear' ? 5 : 3;
                    if (sb.hitIds.length >= maxPierce) {
                      hit = true;
                      break;
                    }
                  } else {
                    hit = true;
                    break;
                  }
                }
              }
            }

            if (!hit) {
              for (const obs of getMapObstacles(mapIdRef.current, gameModeRef.current)) {
                if (Math.hypot(obs.x - sb.x, obs.y - sb.y) < obs.radius + 5) {
                  hit = true;
                  queueBurst(sb.x, sb.y, hazardBurstCol, 8);
                  queueRing(sb.x, sb.y, hazardBurstCol, 1.5);
                  break;
                }
              }
            }

            if (!hit && !sb.isEnemyOrb) {
              for (let c = s.crates.length - 1; c >= 0; c--) {
                const cr = s.crates[c];
                if (Math.hypot(cr.x - sb.x, cr.y - sb.y) < (cr.radius || 21) + 6) {
                  hit = true;
                  const shooter = s.entities.find((e) => e.id === sb.ownerId) || null;
                  const propHitDmg =
                    sb.weaponKind === 'ice_axe' || sb.weaponKind === 'frost_spear' ? 2 : 1;
                  damageDestructibleProp(c, propHitDmg, shooter);
                  break;
                }
              }
            }

            if (hit || sb.ttl <= 0 || sb.x < 0 || sb.x > W || sb.y < 0 || sb.y > H) {
              s.snowballs.splice(i, 1);
            }
          }

          if (player) {
            const squadAliveCount = s.entities.filter((e) => !e.eliminated).length;
            hudSyncAccum += dt;
            if (hudSyncAccum > 0.08) {
              hudSyncAccum = 0;
              const distWell = Math.hypot(player.x - ARENA_CENTER_X, player.y - ARENA_CENTER_Y);
              const blessingLeft =
                s.blessingUntil > now ? Math.ceil((s.blessingUntil - now) / 1000) : 0;
              const hasActiveWep =
                player.weaponKind &&
                player.weaponKind !== 'standard' &&
                (player.weaponAmmo || 0) > 0 &&
                now < (player.weaponUntil || 0);
              setHud((prev) => ({
                ...prev,
                score: player.score,
                wellDrops: player.wellDrops,
                carriedDrops: player.carriedDrops,
                frostGems: player.frostGems,
                hp: player.hp,
                maxHp: player.maxHp,
                timeLeft: Math.ceil(s.timeLeft),
                wave: 1 + relicsDoneNow,
                shieldSec: player.shieldUntil > now ? Math.ceil((player.shieldUntil - now) / 1000) : 0,
                boostSec: player.boostUntil > now ? Math.ceil((player.boostUntil - now) / 1000) : 0,
                magnetSec: player.magnetUntil > now ? Math.ceil((player.magnetUntil - now) / 1000) : 0,
                tripleSec: player.tripleUntil > now ? Math.ceil((player.tripleUntil - now) / 1000) : 0,
                shieldActive: now < player.shieldUntil,
                boostActive: now < player.boostUntil,
                dashReady: player.dashCd <= 0,
                beaconActive: s.beacon.active,
                nearWell: distWell <= WELL_RITUAL_RADIUS,
                blessingLeft,
                ritualReady: now >= s.ritualCooldownUntil,
                relicsDone: relicsDoneNow,
                totalRelics: s.relics.length,
                escapeOpen: s.escapePortal.open,
                extractPct: Math.round(s.escapePortal.extractProgress * 100),
                relicChargePct: Math.round(s.activeRelicCharge * 100),
                squadAlive: squadAliveCount,
                squadTotal: s.entities.length,
                monstersAlive: s.monsters.length,
                monstersSlain: s.monstersSlain,
                activeWeapon: hasActiveWep ? player.weaponKind! : 'standard',
                weaponAmmo: hasActiveWep ? player.weaponAmmo || 0 : 0,
                weaponSec: hasActiveWep
                  ? Math.max(1, Math.ceil(((player.weaponUntil || 0) - now) / 1000))
                  : 0,
              }));
              const bossMon = s.monsters.find((m) => m.kind === 'boss');
              if (bossMon) {
                const ratio = bossMon.hp / Math.max(1, bossMon.maxHp);
                setBossHud({
                  name: activeLevelRef.current?.boss?.name || 'Glacier Titan',
                  hp: Math.max(0, Math.round(bossMon.hp)),
                  maxHp: Math.max(1, Math.round(bossMon.maxHp)),
                  phase: ratio <= 0.33 ? 3 : ratio <= 0.66 ? 2 : 1,
                });
              } else {
                setBossHud((prev) => (prev ? null : prev));
              }
              setMinimapData({
                dots: [
                  { x: ARENA_CENTER_X, y: ARENA_CENTER_Y, kind: 'well' },
                  ...s.relics.map((r) => ({
                    x: r.x,
                    y: r.y,
                    kind: 'relic' as const,
                    completed: r.completed,
                  })),
                  ...(s.escapePortal.open
                    ? [{ x: s.escapePortal.x, y: s.escapePortal.y, kind: 'escape' as const }]
                    : []),
                  ...s.weaponPods.map((wp) => ({
                    x: wp.x,
                    y: wp.y,
                    kind: 'weapon' as const,
                    color: getQuestWeaponSpec(wp.kind).colorHex,
                  })),
                  ...s.crates.map((cr) => ({ x: cr.x, y: cr.y, kind: 'crate' as const })),
                  ...s.pickups
                    .filter((pk) => pk.kind !== 'drop' && pk.kind !== 'gem' && (!pk.respawnAt || now >= pk.respawnAt))
                    .map((pk) => ({
                      x: pk.x,
                      y: pk.y,
                      kind: 'powerup' as const,
                      color: getPowerUpRadarColor(pk.kind),
                      label: pk.strategicKind,
                    })),
                  ...s.monsters.map((m) => ({
                    x: m.x,
                    y: m.y,
                    kind: 'monster' as const,
                    label: m.kind,
                    color: m.kind === 'boss' ? '#f59e0b' : m.kind === 'wraith' ? '#e879f9' : '#f43f5e',
                  })),
                  ...s.entities
                    .filter((e) => !e.eliminated)
                    .map((e) => ({
                      x: e.x,
                      y: e.y,
                      kind: (e.isBot ? 'ally' : 'player') as MiniMapDot['kind'],
                      color: e.isBot ? '#34d399' : getYetiColorway(e.colorway).accentHex,
                    })),
                ],
                ringRadius: s.ringRadius,
                playerAngle: Math.atan2(player.facingY, player.facingX),
                nextCheckpoint: 1,
                checkpointsCleared: 0,
              });
            }

            if (!s.escaped && (player.eliminated || s.timeLeft <= 0)) {
              finishSoloMatch(player);
            }
          }
        }
        const bufferedPlayer = s.entities.find((entity) => entity.id === 'player');
        if (dashBufferUntilRef.current > now) {
          const dashReady =
            gm === 'car_racing'
              ? s.karts.some(
                  (kart) => kart.id === 'player' && kart.nitro >= 22 && now >= kart.boostUntil
                )
              : gm === 'shooting'
              ? s.shooterNovaCd <= 0
              : Boolean(bufferedPlayer && bufferedPlayer.dashCd <= 0);
          if (dashReady) {
            dashBufferUntilRef.current = 0;
            triggerDashOrSpecial();
          }
        } else {
          dashBufferUntilRef.current = 0;
        }
        if (
          specialBufferUntilRef.current > now &&
          now >= specialCdUntilRef.current
        ) {
          specialBufferUntilRef.current = 0;
          triggerHeroSpecial();
        } else if (specialBufferUntilRef.current <= now) {
          specialBufferUntilRef.current = 0;
        }
        const bufferedThrow = throwBufferRef.current;
        if (bufferedThrow && bufferedThrow.expiresAt > now) {
          if (bufferedPlayer && bufferedPlayer.throwCd <= 0) {
            throwBufferRef.current = null;
            triggerThrowOrFire(bufferedThrow.aimX, bufferedThrow.aimY);
          }
        } else if (bufferedThrow) {
          throwBufferRef.current = null;
        }
      }
      }

      debugPhysicsTimeTotal += performance.now() - physicsStartedAt;
      renderInterpolationAlpha = THREE.MathUtils.clamp(
        physicsAccumulator / fixedStep,
        0,
        1
      );
      const dt = frameDt;

      // ---- 2. Sync 3D Scene Objects with Current State ----
      const tunnelSnap =
        (gm === 'frostwell_quest' || gm === 'car_racing') && playModeRef.current === 'tunnel'
          ? tunnelSnapshotRef.current
          : null;
      const ringRadiusWorld = (tunnelSnap ? tunnelSnap.ringRadius : s.ringRadius) * WORLD_SCALE;
      const myPlayerActor = tunnelSnap
        ? tunnelSnap.players.find((p) => p.id === tunnelPlayerIdRef.current)
        : s.entities.find((e) => e.id === 'player');
      const bankReady = gm === 'frostwell_quest' && (myPlayerActor?.carriedDrops || 0) >= 2;
      const blessingActive =
        gm === 'frostwell_quest' &&
        (tunnelSnap ? now < (tunnelSnap.blessingUntil || 0) : now < s.blessingUntil);

      const playerRaceNextCp =
        gm === 'car_racing' ? s.karts.find((k) => k.id === 'player')?.nextCheckpoint || 1 : 1;
      const activeSmashedObsIds = new Set<string>();
      for (const [obsId, respAt] of s.smashedRaceObs.entries()) {
        if (now < respAt) activeSmashedObsIds.add(obsId);
      }

      if (myPlayerActor) {
        crowdFocusVecRef.current.set(
          (myPlayerActor.x - ARENA_CENTER_X) * WORLD_SCALE,
          0.9,
          (myPlayerActor.y - ARENA_CENTER_Y) * WORLD_SCALE
        );
      } else {
        crowdFocusVecRef.current.set(0, 0.9, 0);
      }
      if (blessingActive && !lastArenaBlessingRef.current && envHandles) {
        pendingCrowdEventRef.current = {
          kind: 'overtake',
          worldPos: crowdFocusVecRef.current.clone(),
          radius: 75,
          intensity: 0.95,
          confetti: true,
        };
      }
      lastArenaBlessingRef.current = blessingActive;
      const crowdEvent = pendingCrowdEventRef.current;
      if (crowdEvent && envHandles) {
        pendingCrowdEventRef.current = null;
        envHandles.triggerCrowdEvent(
          crowdEvent.kind,
          crowdEvent.worldPos,
          crowdEvent.radius,
          crowdEvent.intensity
        );
        if (crowdEvent.confetti) {
          envHandles.emitConfettiBurst(
            new THREE.Vector3(crowdEvent.worldPos.x, 4.2, crowdEvent.worldPos.z),
            crowdEvent.kind === 'finish' ? 76 : 42
          );
        }
        if (!arenaCrowdAudioRef.current) {
          arenaCrowdAudioRef.current = new ArenaCrowdAudio();
        }
        const cTel = envHandles.getCrowdTelemetry();
        arenaCrowdAudioRef.current.trigger(
          crowdEvent.kind === 'crash'
            ? 'gasp'
            : crowdEvent.kind === 'finish'
            ? 'roar'
            : 'cheer',
          mutedRef.current,
          crowdEvent.intensity,
          cTel.pan
        );
      }
      const arenaCelebrate =
        gameStateRef.current === 'LEVEL_COMPLETE' ||
        (gameStateRef.current === 'GAME_OVER' && !lifeDepleted);

      envHandles?.update(
        elapsedTime,
        dt,
        ringRadiusWorld,
        bankReady,
        blessingActive,
        playerRaceNextCp,
        activeSmashedObsIds,
        crowdFocusVecRef.current,
        camera.position,
        arenaCelebrate
      );

      // Toggle group visibility cleanly per GameMode
      const showYetis = gm !== 'car_racing';
      const showKarts = gm === 'car_racing';
      const showShooterTargets = gm === 'shooting';
      const showSurvivalQuest = gm === 'frostwell_quest' && !tunnelSnap;

      actorsGroup.visible = showYetis;
      kartsGroup.visible = showKarts;
      shooterGroup.visible = showShooterTargets;
      monstersGroup.visible = showSurvivalQuest;
      questGroup.visible = showSurvivalQuest;
      weaponPodGroup.visible = showSurvivalQuest;
      cratesGroup.visible = gm === 'frostwell_quest' || gm === 'shooting';
      hazardsGroup.visible = gm === 'frostwell_quest';
      aimReticle.visible = gm === 'shooting' && gameStateRef.current === 'PLAYING';
      if (aimReticle.visible) {
        aimReticle.position.set(toWorldX(aimLogicalRef.current.x), 0, toWorldZ(aimLogicalRef.current.y));
        aimReticle.rotation.y += dt * 2.8;
      }

      const activeBeacon = tunnelSnap ? tunnelSnap.beacon : s.beacon;
      beaconGroup.visible = gm === 'frostwell_quest' && Boolean(tunnelSnap) && activeBeacon.active;
      if (beaconGroup.visible) {
        beaconGroup.position.set(toWorldX(activeBeacon.x), 0, toWorldZ(activeBeacon.y));
        beaconRing.scale.setScalar(1 + Math.sin(elapsedTime * 5) * 0.08);
        beaconBeam.rotation.y += dt * 1.4;
      }

      if (rigVersionDirtyRef.current) {
        for (const rig of yetiRigs.values()) actorsGroup.remove(rig.root);
        yetiRigs.clear();
        for (const kr of kartRigs.values()) kartsGroup.remove(kr.root);
        kartRigs.clear();
        for (const sm of shooterMeshes.values()) {
          shooterGroup.remove('group' in sm ? sm.group : sm.root);
        }
        shooterMeshes.clear();
        for (const mr of monsterRigs.values()) monstersGroup.remove(mr.root);
        monsterRigs.clear();
        for (const rr of relicRigs.values()) questGroup.remove(rr.root);
        relicRigs.clear();
        for (const wr of weaponPodRigs.values()) weaponPodGroup.remove(wr.root);
        weaponPodRigs.clear();
        if (escapePortalRig) {
          questGroup.remove(escapePortalRig.root);
          escapePortalRig = null;
        }
        rigVersionDirtyRef.current = false;
      }

      let focusX = 0;
      let focusZ = 2;
      let playerBoosted = false;
      let chaseYaw: number | null = null;

      if (showYetis) {
        const activeActors = tunnelSnap
          ? tunnelSnap.players.map((p) => ({
              id: p.id,
              x: p.x,
              y: p.y,
              vx: p.vx,
              vy: p.vy,
              hp: p.hp,
              maxHp: p.maxHp || 100,
              facingX: p.facingX || 0,
              facingY: p.facingY || 1,
              hat:
                p.id === tunnelPlayerIdRef.current && yetiPropRef.current
                  ? yetiPropRef.current.equipped.hat
                  : p.hat,
              scarf:
                p.id === tunnelPlayerIdRef.current && yetiPropRef.current
                  ? yetiPropRef.current.equipped.scarf
                  : p.scarf,
              outfit:
                p.id === tunnelPlayerIdRef.current && yetiPropRef.current
                  ? yetiPropRef.current.equipped.outfit || 'outfit_hoodie'
                  : p.outfit || 'outfit_hoodie',
              characterId:
                p.id === tunnelPlayerIdRef.current
                  ? characterIdRef.current
                  : p.characterId || 'lofi_yeti',
              colorway:
                p.id === tunnelPlayerIdRef.current ? colorwayRef.current : p.colorway || 'glacier_mint',
              customColors:
                p.id === tunnelPlayerIdRef.current ? customColorsRef.current : p.customColors,
              shieldUntil: p.shieldUntil,
              boostUntil: p.boostUntil,
              dashing: p.dashing,
              throwPulse: 0,
              eliminated: p.eliminated,
              isMe: p.id === tunnelPlayerIdRef.current,
              emote: (p.emote || 'none') as YetiEmoteKind,
              emoteUntil: p.emoteUntil || 0,
              weaponKind: 'standard' as 'standard' | QuestWeaponKind,
            }))
          : s.entities.map((e) => ({
              id: e.id,
              x: e.x,
              y: e.y,
              vx: e.vx,
              vy: e.vy,
              hp: e.hp,
              maxHp: e.maxHp || 100,
              facingX: e.facingX,
              facingY: e.facingY,
              hat:
                e.id === 'player' && yetiPropRef.current ? yetiPropRef.current.equipped.hat : e.hat,
              scarf:
                e.id === 'player' && yetiPropRef.current
                  ? yetiPropRef.current.equipped.scarf
                  : e.scarf,
              outfit:
                e.id === 'player' && yetiPropRef.current
                  ? yetiPropRef.current.equipped.outfit || 'outfit_hoodie'
                  : e.outfit || 'outfit_hoodie',
              characterId:
                e.id === 'player' ? characterIdRef.current : e.characterId || 'lofi_yeti',
              colorway: e.id === 'player' ? colorwayRef.current : e.colorway,
              customColors: e.id === 'player' ? customColorsRef.current : undefined,
              shieldUntil: e.shieldUntil,
              boostUntil: e.boostUntil,
              dashing: e.dashTime > 0,
              throwPulse: e.throwPulse,
              eliminated: e.eliminated,
              isMe: e.id === 'player',
              emote: e.emote,
              emoteUntil: e.emoteUntil,
              weaponKind: (e.weaponKind || 'standard') as 'standard' | QuestWeaponKind,
            }));

        const seenActorIds = new Set<string>();
        for (const act of activeActors) {
          seenActorIds.add(act.id);
          const customKey = act.customColors ? JSON.stringify(act.customColors) : '';
          const rigKey = `${act.characterId}|${act.colorway}|${customKey}|${act.hat}|${act.scarf}|${act.outfit}|${act.isMe}|${gm}`;
          let rig = yetiRigs.get(act.id);
          if (!rig || rig.root.userData.rigKey !== rigKey) {
            if (rig) actorsGroup.remove(rig.root);
            rig = buildYetiRig({
              characterId: act.characterId,
              colorwayId: act.colorway,
              customColors: act.customColors,
              hatId: act.hat,
              scarfId: act.scarf,
              outfitId: act.outfit,
              isPlayer: act.isMe,
              weapon: gm === 'shooting' ? 'blaster' : 'sword',
            });
            rig.root.userData.rigKey = rigKey;
            if (!act.isMe) {
              const hpBar = buildHealthBar3D(1.15, 2.35);
              rig.root.add(hpBar.group);
              rig.root.userData.hpBar = hpBar;
            }
            yetiRigs.set(act.id, rig);
            actorsGroup.add(rig.root);
          }

          rig.root.visible = !act.eliminated;
          if (act.eliminated) continue;

          if (act.isMe && gm === 'frostwell_quest' && rig.weaponGroup) {
            const desiredWep = act.weaponKind || 'standard';
            if (rig.root.userData.equippedPodWeapon !== desiredWep) {
              rig.root.userData.equippedPodWeapon = desiredWep;
              for (let cIdx = rig.weaponGroup.children.length - 1; cIdx >= 0; cIdx--) {
                const ch = rig.weaponGroup.children[cIdx];
                if (ch.userData.isPodWeapon) {
                  ch.traverse((obj) => {
                    const m = obj as THREE.Mesh;
                    if (m.geometry) m.geometry.dispose();
                    if (m.material) {
                      if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
                      else m.material.dispose();
                    }
                  });
                  rig.weaponGroup.remove(ch);
                } else {
                  ch.visible = desiredWep === 'standard';
                }
              }
              if (desiredWep !== 'standard') {
                const held = buildHeldWeaponMesh(desiredWep);
                held.userData.isPodWeapon = true;
                rig.weaponGroup.add(held);
              }
            }
            rig.weaponGroup.rotation.x = act.throwPulse > 0 ? -1.15 : 0;
          }

          const actorX = interpolatedX(`entity:${act.id}`, act.x);
          const actorY = interpolatedY(`entity:${act.id}`, act.y);
          const wx = toWorldX(actorX);
          const wz = toWorldZ(actorY);
          rig.root.position.set(wx, 0, wz);

          if (rig.root.userData.hpBar) {
            updateHealthBar3D(rig.root.userData.hpBar as HealthBar3D, act.hp, act.maxHp, camera);
          }

          if (act.isMe) {
            focusX = wx;
            focusZ = wz;
            playerBoosted = now < act.boostUntil || act.dashing;
          }

          const speed = Math.hypot(act.vx, act.vy);
          const motionProf = getCharacterMotionProfile(act.characterId);
          const targetYaw = Math.atan2(act.facingX, act.facingY);
          let diff = targetYaw - rig.root.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const turnRate = GAME_FEEL.character.facingRate * motionProf.turnRateMult;
          rig.root.rotation.y += diff * (1 - Math.exp(-turnRate * dt));

          // Lateral lean into turns derived from angular velocity difference
          const turnLean = THREE.MathUtils.clamp(
            diff * GAME_FEEL.characterMotion.leanScale * motionProf.leanMult,
            -GAME_FEEL.characterMotion.maxLeanRad,
            GAME_FEEL.characterMotion.maxLeanRad
          );

          // Head look-at toward aim (shooting) or forward turn direction
          let lookAtYaw = THREE.MathUtils.clamp(diff * 0.55, -GAME_FEEL.characterMotion.maxHeadYaw, GAME_FEEL.characterMotion.maxHeadYaw);
          if (act.isMe && gm === 'shooting') {
            const adx = aimLogicalRef.current.x - actorX;
            const ady = aimLogicalRef.current.y - actorY;
            if (Math.hypot(adx, ady) > 12) {
              let aimDiff = Math.atan2(adx, ady) - rig.root.rotation.y;
              while (aimDiff > Math.PI) aimDiff -= Math.PI * 2;
              while (aimDiff < -Math.PI) aimDiff += Math.PI * 2;
              lookAtYaw = THREE.MathUtils.clamp(aimDiff, -GAME_FEEL.characterMotion.maxHeadYaw, GAME_FEEL.characterMotion.maxHeadYaw);
            }
          }

          if (act.isMe) {
            playerVelWorldX = act.vx / 26.5;
            playerVelWorldZ = act.vy / 26.5;
            if (prevPlayerDashing && !act.dashing) {
              playerLandingPulse = 0.72 * motionProf.squashMult;
              queueBurst(actorX, actorY, '#e0f2fe', 7);
              soundEngine.playLand(0.45 * motionProf.squashMult, 'snow');
            }
            prevPlayerDashing = act.dashing;
          }

          const stepLanding = act.isMe ? playerLandingPulse : 0;
          if (act.isMe) playerLandingPulse = 0;

          animateYetiWalk(rig, {
            speed,
            dt,
            elapsedTime,
            dashing: act.dashing,
            throwPulse: act.throwPulse,
            lateralTurn: turnLean,
            emote: now < act.emoteUntil ? act.emote : 'none',
            grounded: !act.dashing,
            verticalVel: act.dashing ? 85 : 0,
            landingImpact: stepLanding,
            lookAtYaw,
            strideLength: GAME_FEEL.characterMotion.strideLength3D * motionProf.strideMult,
            springStiffness: GAME_FEEL.characterMotion.scarfSpringStiffness,
            springDamping: GAME_FEEL.characterMotion.scarfSpringDamping,
            onFootstep: act.isMe && gameStateRef.current === 'PLAYING'
              ? (side, speedNorm) => {
                  const yaw = rig.root.rotation.y;
                  const sideX = Math.cos(yaw) * 0.28 * side;
                  const sideZ = -Math.sin(yaw) * 0.28 * side;
                  fpPosX[fpCursor] = wx + sideX;
                  fpPosZ[fpCursor] = wz + sideZ;
                  fpYawArr[fpCursor] = yaw;
                  fpAge[fpCursor] = 0;
                  fpCursor = (fpCursor + 1) % MAX_FOOTPRINTS;

                  // Subtle snow puff scaled by movement speed
                  if (speedNorm > 0.35) {
                    queueBurst(actorX + sideX * 22, actorY + sideZ * 22, '#e0f2fe', speedNorm > 0.9 ? 3 : 2);
                  }
                  const stepSurface: 'snow' | 'ice' | 'metal' | 'stone' =
                    mapIdRef.current === 'glacier_well'
                      ? 'ice'
                      : mapIdRef.current === 'orbital_rift'
                      ? 'metal'
                      : mapIdRef.current === 'volcanic_springs'
                      ? 'stone'
                      : 'snow';
                  soundEngine.playFootstep(stepSurface, speedNorm);
                }
              : undefined,
          });

          // Periodic cold breath puffs in front of the player
          if (act.isMe && gameStateRef.current === 'PLAYING') {
            breathTimer -= dt;
            if (breathTimer <= 0) {
              breathTimer = GAME_FEEL.characterMotion.breathIntervalSeconds * (speed > 140 ? 0.65 : 1) + Math.random() * 0.5;
              const yaw = rig.root.rotation.y;
              const fwdX = Math.sin(yaw);
              const fwdZ = Math.cos(yaw);
              breathPX[breathCursor] = wx + fwdX * 0.52;
              breathPY[breathCursor] = 1.62;
              breathPZ[breathCursor] = wz + fwdZ * 0.52;
              breathVX[breathCursor] = fwdX * 0.9 + playerVelWorldX * 0.25;
              breathVZ[breathCursor] = fwdZ * 0.9 + playerVelWorldZ * 0.25;
              breathAge[breathCursor] = 0;
              breathCursor = (breathCursor + 1) % MAX_BREATH;
            }
          }

          rig.shieldMesh.visible = now < act.shieldUntil;
          if (rig.shieldMesh.visible) rig.shieldMesh.rotation.y += dt * 1.8;
          rig.boostRing.visible = now < act.boostUntil || act.dashing;
        }
        for (const [id, rig] of yetiRigs.entries()) {
          if (!seenActorIds.has(id)) {
            actorsGroup.remove(rig.root);
            yetiRigs.delete(id);
          }
        }
      }

      if (showKarts) {
        const seenKartIds = new Set<string>();
        for (const k of s.karts) {
          seenKartIds.add(k.id);
          const kChar = !k.isBot ? characterIdRef.current : k.characterId || 'lofi_yeti';
          const kCustom = !k.isBot ? customColorsRef.current : undefined;
          const kOutfit = !k.isBot
            ? yetiPropRef.current?.equipped.outfit || 'outfit_hoodie'
            : k.outfit || 'outfit_jersey';
          const kKey = `${kChar}|${k.colorway}|${kCustom ? JSON.stringify(kCustom) : ''}|${k.hat}|${k.scarf}|${kOutfit}|${!k.isBot}`;
          let krig = kartRigs.get(k.id);
          if (!krig || krig.root.userData.kKey !== kKey) {
            if (krig) kartsGroup.remove(krig.root);
            krig = buildYetiKartRig({
              characterId: kChar,
              colorwayId: k.colorway,
              customColors: kCustom,
              hatId: k.hat,
              scarfId: k.scarf,
              outfitId: kOutfit,
              isPlayer: !k.isBot,
            });
            krig.root.userData.kKey = kKey;
            kartRigs.set(k.id, krig);
            kartsGroup.add(krig.root);
          }

          const kartX = interpolatedX(`kart:${k.id}`, k.x);
          const kartY = interpolatedY(`kart:${k.id}`, k.y);
          const wx = toWorldX(kartX);
          const wz = toWorldZ(kartY);
          krig.root.position.set(wx, 0, wz);
          const yaw = Math.atan2(Math.cos(k.angle), Math.sin(k.angle));
          krig.root.rotation.y = yaw;

          const boosting = now < k.boostUntil;
          const shielded = now < k.shieldUntil;
          animateYetiKart(krig, {
            speed: k.speed,
            steer: k.steerInput,
            boosting,
            shielded,
            hopHeight: k.hopHeight,
            dt,
            elapsedTime,
          });

          if (!k.isBot) {
            focusX = wx;
            focusZ = wz;
            chaseYaw = yaw;
            playerBoosted = boosting;
          }
        }
        for (const [id, krig] of kartRigs.entries()) {
          if (!seenKartIds.has(id)) {
            kartsGroup.remove(krig.root);
            kartRigs.delete(id);
          }
        }
      }

      if (showShooterTargets) {
        const seenEnemyIds = new Set<string>();
        const accentHex = getMapSpec(mapIdRef.current).accentHex;
        for (const en of s.shooterEnemies) {
          seenEnemyIds.add(en.id);
          let sm = shooterMeshes.get(en.id);
          if (!sm) {
            if (en.kind === 'yeti_rival' || en.kind === 'boss_yeti') {
              sm = buildYetiRig({
                characterId: en.characterId || (en.kind === 'boss_yeti' ? 'glacier_ronin' : 'street_yeti'),
                colorwayId: en.colorway,
                hatId: en.kind === 'boss_yeti' ? 'hat_crown' : 'hat_visor',
                scarfId: 'scarf_crimson',
                outfitId: en.kind === 'boss_yeti' ? 'outfit_cyber' : 'outfit_parka',
                isPlayer: false,
                scale: en.kind === 'boss_yeti' ? 1.45 : 1,
                weapon: en.kind === 'boss_yeti' ? 'sword' : 'blaster',
              });
              const hpBar = buildHealthBar3D(1.2, 2.35);
              sm.root.add(hpBar.group);
              sm.root.userData.hpBar = hpBar;
              shooterGroup.add(sm.root);
            } else {
              sm = buildShooterTargetMesh(en.kind, accentHex);
              if (en.kind === 'drone') {
                const hpBar = buildHealthBar3D(1.0, 1.9);
                sm.group.add(hpBar.group);
                sm.group.userData.hpBar = hpBar;
              }
              shooterGroup.add(sm.group);
            }
            shooterMeshes.set(en.id, sm);
          }

          const enemyX = interpolatedX(`enemy:${en.id}`, en.x);
          const enemyY = interpolatedY(`enemy:${en.id}`, en.y);
          const wx = toWorldX(enemyX);
          const wz = toWorldZ(enemyY);
          if ('root' in sm) {
            sm.root.position.set(wx, 0, wz);
            const spd = Math.hypot(en.vx, en.vy);
            if (spd > 5) sm.root.rotation.y = Math.atan2(en.vx, en.vy);
            animateYetiWalk(sm, { speed: spd, dt, elapsedTime });
            if (sm.root.userData.hpBar) {
              updateHealthBar3D(sm.root.userData.hpBar as HealthBar3D, en.hp, en.maxHp, camera);
            }
          } else {
            sm.group.position.set(wx, 0, wz);
            if (en.kind === 'drone') {
              sm.coreMesh.rotation.y += dt * 2.5;
              sm.ringMesh.rotation.z += dt * 4.2;
              sm.group.position.y = Math.sin(elapsedTime * 4 + en.orbitAngle) * 0.16;
              if (sm.group.userData.hpBar) {
                updateHealthBar3D(sm.group.userData.hpBar as HealthBar3D, en.hp, en.maxHp, camera);
              }
            } else {
              sm.group.rotation.y += dt * 1.8;
            }
          }
        }
        for (const [id, sm] of shooterMeshes.entries()) {
          if (!seenEnemyIds.has(id)) {
            shooterGroup.remove('group' in sm ? sm.group : sm.root);
            shooterMeshes.delete(id);
          }
        }
      }

      if (showSurvivalQuest) {
        const accentHex = getMapSpec(mapIdRef.current).accentHex;

        // Sync 3 Waystone Relics
        const seenRelicIds = new Set<string>();
        for (const rel of s.relics) {
          seenRelicIds.add(rel.id);
          let rRig = relicRigs.get(rel.id);
          if (!rRig) {
            rRig = buildWaystoneRelicMesh(accentHex);
            relicRigs.set(rel.id, rRig);
            questGroup.add(rRig.root);
          }
          rRig.root.position.set(toWorldX(rel.x), 0, toWorldZ(rel.y));
          animateWaystoneRelic(rRig, {
            charge: rel.charge,
            completed: rel.completed,
            dt,
            elapsedTime,
          });
        }
        for (const [id, rRig] of relicRigs.entries()) {
          if (!seenRelicIds.has(id)) {
            questGroup.remove(rRig.root);
            relicRigs.delete(id);
          }
        }

        // Sync Escape Portal Gate
        if (!escapePortalRig) {
          escapePortalRig = buildEscapePortalMesh();
          questGroup.add(escapePortalRig.root);
        }
        escapePortalRig.root.position.set(toWorldX(s.escapePortal.x), 0, toWorldZ(s.escapePortal.y));
        animateEscapePortal(escapePortalRig, {
          open: s.escapePortal.open,
          extractProgress: s.escapePortal.extractProgress,
          dt,
          elapsedTime,
        });

        // Sync Attacking Quest Monsters
        const seenMonsterIds = new Set<string>();
        for (const mon of s.monsters) {
          seenMonsterIds.add(mon.id);
          let mRig = monsterRigs.get(mon.id);
          if (!mRig) {
            mRig = buildQuestMonsterMesh(mon.kind, accentHex);
            monsterRigs.set(mon.id, mRig);
            monstersGroup.add(mRig.root);
          }
          mRig.root.position.set(
            toWorldX(interpolatedX(`monster:${mon.id}`, mon.x)),
            0,
            toWorldZ(interpolatedY(`monster:${mon.id}`, mon.y))
          );
          const targetYaw = Math.atan2(mon.facingX, mon.facingY);
          let diff = targetYaw - mRig.root.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          mRig.root.rotation.y += diff * (1 - Math.exp(-GAME_FEEL.character.facingRate * dt));

          const mSpd = Math.hypot(mon.vx, mon.vy);
          animateQuestMonster(mRig, {
            speed: mSpd,
            dt,
            elapsedTime,
            attacking: mon.attackCd > 0.72,
          });
          updateHealthBar3D(mRig.hpBar, mon.hp, mon.maxHp, camera);
        }
        for (const [id, mRig] of monsterRigs.entries()) {
          if (!seenMonsterIds.has(id)) {
            monstersGroup.remove(mRig.root);
            monsterRigs.delete(id);
          }
        }

        // Sync Strategic Quest Weapon Pods
        const seenPodIds = new Set<string>();
        for (const wp of s.weaponPods) {
          seenPodIds.add(wp.id);
          let wRig = weaponPodRigs.get(wp.id);
          if (!wRig) {
            wRig = buildWeaponPodMesh(wp.kind);
            weaponPodRigs.set(wp.id, wRig);
            weaponPodGroup.add(wRig.root);
          }
          wRig.root.position.set(toWorldX(wp.x), 0, toWorldZ(wp.y));
          animateWeaponPod(wRig, dt, elapsedTime);
        }
        for (const [id, wRig] of weaponPodRigs.entries()) {
          if (!seenPodIds.has(id)) {
            wRig.root.traverse((obj) => {
              const mesh = obj as THREE.Mesh;
              if (mesh.geometry) mesh.geometry.dispose();
              const mat = mesh.material;
              if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
              else if (mat) mat.dispose();
            });
            weaponPodGroup.remove(wRig.root);
            weaponPodRigs.delete(id);
          }
        }
      }

      // Sync Pickups (including Beach-Buggy respawning orbs & strategic power-ups with pulsing glow)
      const activePickups = tunnelSnap ? tunnelSnap.pickups : s.pickups;
      const seenPickupIds = new Set<string>();
      for (const pk of activePickups) {
        const pkTyped = pk as Pickup;
        const respawnAt = pkTyped.respawnAt;
        if (respawnAt && now < respawnAt) continue;
        seenPickupIds.add(pk.id);
        let mesh = pickupMeshes.get(pk.id);
        if (!mesh) {
          let inner: THREE.Mesh;
          if (pk.kind === 'drop') inner = new THREE.Mesh(dropGeo, dropMat);
          else if (pk.kind === 'gem') inner = new THREE.Mesh(gemGeo, gemMat);
          else if (pk.kind === 'shield') inner = new THREE.Mesh(shieldPkGeo, shieldPkMat);
          else if (pk.kind === 'rage') inner = new THREE.Mesh(ragePkGeo, ragePkMat);
          else if (pk.kind === 'magnet') inner = new THREE.Mesh(magnetPkGeo, magnetPkMat);
          else if (pk.kind === 'triple') inner = new THREE.Mesh(triplePkGeo, triplePkMat);
          else if (pk.kind === 'medkit') inner = new THREE.Mesh(medkitPkGeo, medkitPkMat);
          else inner = new THREE.Mesh(boostPkGeo, boostPkMat);
          inner.castShadow = false;
          if (pkTyped.strategicKind) {
            const grp = new THREE.Group();
            grp.add(inner);
            const ringMat = new THREE.MeshBasicMaterial({
              color: getPowerUpRadarColor(pkTyped.strategicKind),
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.72,
              depthWrite: false,
            });
            const ring = new THREE.Mesh(strategicPulseRingGeo, ringMat);
            ring.position.y = -0.35;
            ring.userData.pulseRing = true;
            grp.add(ring);
            mesh = grp;
            mesh.userData.strategic = true;
          } else {
            mesh = inner;
          }
          pickupMeshes.set(pk.id, mesh);
          pickupsGroup.add(mesh);
        }
        mesh.position.set(
          toWorldX(pk.x),
          0.56 + Math.sin(elapsedTime * 4 + (pkTyped.bobOffset || 0)) * 0.14,
          toWorldZ(pk.y)
        );
        mesh.rotation.y += dt * 2.4;
        if (pk.kind === 'magnet') mesh.rotation.x = Math.sin(elapsedTime * 2) * 0.25;
        if (mesh.userData.strategic) {
          const pulse = 1 + Math.sin(elapsedTime * 5.2 + (pkTyped.bobOffset || 0)) * 0.26;
          mesh.children.forEach((ch) => {
            if (ch.userData.pulseRing) {
              ch.scale.set(pulse, pulse, 1);
            }
          });
        }
      }
      for (const [id, mesh] of pickupMeshes.entries()) {
        if (!seenPickupIds.has(id)) {
          pickupsGroup.remove(mesh);
          pickupMeshes.delete(id);
        }
      }

      // Sync Interactive Destructible Props (Ice Pillars, Frozen Barrels, Supply Crates)
      const activeCrates = tunnelSnap ? tunnelSnap.crates : s.crates;
      const seenCrateIds = new Set<string>();
      for (const cr of activeCrates) {
        const crTyped = cr as CrateProp;
        const kind: DestructiblePropKind = crTyped.kind || 'ice_crate';
        const maxHp = crTyped.maxHp || 2;
        seenCrateIds.add(cr.id);
        let cGroup = crateMeshes.get(cr.id);
        if (cGroup && cGroup.userData.kind !== kind) {
          cratesGroup.remove(cGroup);
          crateMeshes.delete(cr.id);
          cGroup = undefined;
        }
        if (!cGroup) {
          cGroup = new THREE.Group();
          cGroup.userData = { kind };
          if (kind === 'ice_pillar') {
            const base = new THREE.Mesh(pillarBaseGeo, crateTrimMat);
            base.position.y = 0.1;
            base.receiveShadow = true;
            const col = new THREE.Mesh(pillarCoreGeo, pillarMat);
            col.position.y = 0.96;
            col.castShadow = !isSoftwareGl;
            col.receiveShadow = true;
            const cap = new THREE.Mesh(pillarCapGeo, pillarMat);
            cap.position.y = 2.08;
            cap.castShadow = !isSoftwareGl;
            cGroup.add(base, col, cap);
          } else if (kind === 'frozen_barrel') {
            const body = new THREE.Mesh(barrelBodyGeo, barrelMat);
            body.position.y = 0.54;
            body.castShadow = !isSoftwareGl;
            body.receiveShadow = true;
            const coreBand = new THREE.Mesh(barrelCoreGeo, barrelGlowMat);
            coreBand.position.y = 0.54;
            const hoopLow = new THREE.Mesh(barrelHoopGeo, crateTrimMat);
            hoopLow.position.y = 0.22;
            const hoopHigh = new THREE.Mesh(barrelHoopGeo, crateTrimMat);
            hoopHigh.position.y = 0.86;
            cGroup.add(body, coreBand, hoopLow, hoopHigh);
          } else {
            const box = new THREE.Mesh(crateBoxGeo, crateMat);
            box.position.y = 0.5;
            box.castShadow = !isSoftwareGl;
            box.receiveShadow = true;
            const band = new THREE.Mesh(crateBandGeo, crateTrimMat);
            band.position.y = 0.5;
            cGroup.add(box, band);
          }
          cratesGroup.add(cGroup);
          crateMeshes.set(cr.id, cGroup);
        }
        cGroup.position.set(toWorldX(cr.x), 0, toWorldZ(cr.y));
        const isHitFlashing = now < (crTyped.hitFlashUntil || 0);
        const dmgRatio = Math.max(0, Math.min(1, cr.hp / maxHp));
        if (kind === 'ice_crate') {
          cGroup.rotation.y += dt * 0.45;
        }
        if (isHitFlashing) {
          cGroup.rotation.z = Math.sin(elapsedTime * 55) * 0.16;
          cGroup.rotation.x = Math.cos(elapsedTime * 48) * 0.12;
          cGroup.scale.set(1.09, 0.88, 1.09);
        } else {
          const lean = cr.hp < maxHp ? 0.065 : 0;
          cGroup.rotation.z = THREE.MathUtils.damp(cGroup.rotation.z, lean, 10, dt);
          cGroup.rotation.x = THREE.MathUtils.damp(cGroup.rotation.x, 0, 10, dt);
          const targetYScale = cr.hp < maxHp ? 0.86 + dmgRatio * 0.12 : 1;
          cGroup.scale.set(
            THREE.MathUtils.damp(cGroup.scale.x, 1, 10, dt),
            THREE.MathUtils.damp(cGroup.scale.y, targetYScale, 10, dt),
            THREE.MathUtils.damp(cGroup.scale.z, 1, 10, dt)
          );
        }
      }
      for (const [id, cg] of crateMeshes.entries()) {
        if (!seenCrateIds.has(id)) {
          cratesGroup.remove(cg);
          crateMeshes.delete(id);
        }
      }

      // Sync Snowballs / Blaster Bolts / Quest Heavy Weapon Projectiles
      const activeSnowballs = tunnelSnap ? tunnelSnap.snowballs : s.snowballs;
      const seenBallIds = new Set<string>();
      for (const sb of activeSnowballs) {
        seenBallIds.add(sb.id);
        let mesh = snowballMeshes.get(sb.id);
        const sbTyped = sb as Snowball;
        if (!mesh) {
          if (sbTyped.isEnemyOrb) {
            mesh = new THREE.Mesh(blasterBoltGeo, enemyOrbMat);
          } else if (sbTyped.weaponKind === 'ice_axe') {
            const axeProj = new THREE.Group();
            const shaft = new THREE.Mesh(axeShaftGeo, axeHaftMat);
            const blade = new THREE.Mesh(axeBladeGeo, axeBoltMat);
            blade.position.z = 0.22;
            axeProj.add(shaft, blade);
            mesh = axeProj;
          } else if (sbTyped.weaponKind === 'frost_spear') {
            const spearProj = new THREE.Group();
            const shaft = new THREE.Mesh(spearShaftGeo, axeHaftMat);
            const head = new THREE.Mesh(spearHeadGeo, spearBoltMat);
            head.position.z = 0.62;
            spearProj.add(shaft, head);
            spearProj.rotation.y = Math.atan2(sb.vx, sb.vy);
            mesh = spearProj;
          } else if (sbTyped.weaponKind === 'cryo_cannon') {
            mesh = new THREE.Mesh(snowballGeo, cryoBoltMat);
            mesh.scale.setScalar(1.55);
          } else if (sbTyped.weaponKind === 'plasma_glaive') {
            mesh = new THREE.Mesh(glaiveDiscGeo, glaiveBoltMat);
          } else if (sbTyped.weaponKind === 'rail_scatter') {
            mesh = new THREE.Mesh(railSlugGeo, railBoltMat);
            mesh.rotation.y = Math.atan2(sb.vx, sb.vy);
          } else if (sbTyped.isBlaster) {
            mesh = new THREE.Mesh(blasterBoltGeo, blasterBoltMat);
          } else {
            mesh = new THREE.Mesh(snowballGeo, snowballMat);
          }
          mesh.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              obj.castShadow = false;
            }
          });
          snowballMeshes.set(sb.id, mesh);
          snowballsGroup.add(mesh);
        }
        mesh.position.set(
          toWorldX(interpolatedX(`projectile:${sb.id}`, sb.x)),
          0.78,
          toWorldZ(interpolatedY(`projectile:${sb.id}`, sb.y))
        );
        if (sbTyped.weaponKind === 'plasma_glaive') {
          mesh.rotation.y += dt * 16;
        } else if (sbTyped.weaponKind === 'ice_axe') {
          mesh.rotation.y += dt * 18;
        } else if (sbTyped.weaponKind === 'frost_spear' || sbTyped.weaponKind === 'rail_scatter') {
          mesh.rotation.y = Math.atan2(sb.vx, sb.vy);
          if (sbTyped.weaponKind === 'frost_spear') {
            mesh.rotation.z += dt * 10;
          }
        } else {
          mesh.rotation.x += dt * 8;
          mesh.rotation.y += dt * 6;
        }
      }
      for (const [id, mesh] of snowballMeshes.entries()) {
        if (!seenBallIds.has(id)) {
          snowballsGroup.remove(mesh);
          snowballMeshes.delete(id);
        }
      }

      // Sync Hazards (Survival)
      const seenHazardIds = new Set<string>();
      if (!tunnelSnap && gm === 'frostwell_quest') {
        for (const hz of s.hazards) {
          seenHazardIds.add(hz.id);
          let hObj = hazardMeshes.get(hz.id);
          if (!hObj) {
            const group = new THREE.Group();
            const rWorld = hz.radius * WORLD_SCALE;
            const ring = new THREE.Mesh(
              new THREE.RingGeometry(rWorld * 0.84, rWorld, 24),
              new THREE.MeshBasicMaterial({ color: '#f87171', side: THREE.DoubleSide })
            );
            ring.rotation.x = -Math.PI / 2;
            ring.position.y = 0.04;
            group.add(ring);

            const spike = new THREE.Mesh(
              new THREE.ConeGeometry(0.42, 2.2, 6),
              new THREE.MeshPhysicalMaterial({
                color:
                  mapIdRef.current === 'volcanic_springs'
                    ? '#fb923c'
                    : mapIdRef.current === 'orbital_rift'
                    ? '#a855f7'
                    : '#7dd3fc',
                emissive: mapIdRef.current === 'orbital_rift' ? '#6366f1' : '#ef4444',
                emissiveIntensity: 0.45,
                roughness: 0.14,
                transparent: true,
                opacity: 0.88,
              })
            );
            spike.rotation.x = mapIdRef.current === 'volcanic_springs' ? 0 : Math.PI;
            group.add(spike);
            group.position.set(toWorldX(hz.x), 0, toWorldZ(hz.y));
            hazardsGroup.add(group);
            hObj = { group, spike, ring };
            hazardMeshes.set(hz.id, hObj);
          }
          const pct = Math.max(0, hz.timer / hz.maxTimer);
          hObj.spike.position.y =
            mapIdRef.current === 'volcanic_springs' ? 0.5 - pct * 1.4 : 1.1 + pct * 7.5;
          hObj.ring.scale.setScalar(0.5 + (1 - pct) * 0.5);
        }
      }
      for (const [id, hObj] of hazardMeshes.entries()) {
        if (!seenHazardIds.has(id)) {
          hazardsGroup.remove(hObj.group);
          hazardMeshes.delete(id);
        }
      }

      // Spawn & Step Burst Particles + Shockwave Rings
      while (s.pendingBursts.length > 0) {
        const b = s.pendingBursts.pop()!;
        let mat = burstMatCache.get(b.color);
        if (!mat) {
          mat = new THREE.MeshBasicMaterial({ color: b.color });
          burstMatCache.set(b.color, mat);
        }
        for (let i = 0; i < b.count; i++) {
          const m = new THREE.Mesh(burstGeo, mat);
          m.position.set(b.x, 0.6, b.z);
          const a = Math.random() * Math.PI * 2;
          const sp = 2.0 + Math.random() * 4.6;
          burstsGroup.add(m);
          activeBursts.push({
            mesh: m,
            vx: Math.cos(a) * sp,
            vy: 2.5 + Math.random() * 3.5,
            vz: Math.sin(a) * sp,
            life: 0.45,
            maxLife: 0.45,
          });
        }
      }
      for (let i = activeBursts.length - 1; i >= 0; i--) {
        const bp = activeBursts[i];
        bp.life -= dt;
        bp.vy -= 11 * dt;
        bp.mesh.position.x += bp.vx * dt;
        bp.mesh.position.y = Math.max(0.05, bp.mesh.position.y + bp.vy * dt);
        bp.mesh.position.z += bp.vz * dt;
        bp.mesh.scale.setScalar(Math.max(0.01, bp.life / bp.maxLife));
        if (bp.life <= 0) {
          burstsGroup.remove(bp.mesh);
          activeBursts.splice(i, 1);
        }
      }

      while (s.pendingRings.length > 0) {
        const rg = s.pendingRings.pop()!;
        const rMat = new THREE.MeshBasicMaterial({
          color: rg.color,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const rm = new THREE.Mesh(shockRingGeo, rMat);
        rm.position.set(rg.x, 0.05, rg.z);
        rm.scale.setScalar(0.35);
        ringsGroup.add(rm);
        activeRings.push({ mesh: rm, life: 0.42, maxLife: 0.42, maxScale: rg.maxScale });
      }
      for (let i = activeRings.length - 1; i >= 0; i--) {
        const sr = activeRings[i];
        sr.life -= dt;
        const progress = 1 - Math.max(0, sr.life / sr.maxLife);
        sr.mesh.scale.setScalar(0.35 + progress * sr.maxScale);
        (sr.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - progress);
        if (sr.life <= 0) {
          ringsGroup.remove(sr.mesh);
          (sr.mesh.material as THREE.MeshBasicMaterial).dispose();
          activeRings.splice(i, 1);
        }
      }

      // ---- 3. Dynamic Mode-Aware 3D Chase Camera with Soft Dead Zone & Velocity Look-Ahead ----
      let camFocusX = focusX;
      let camFocusZ = focusZ;
      if (gm !== 'car_racing' && gameStateRef.current === 'PLAYING') {
        const dz = GAME_FEEL.characterMotion.cameraDeadZone3D;
        const offX = focusX - camAnchorX;
        const offZ = focusZ - camAnchorZ;
        const offD = Math.hypot(offX, offZ);
        if (offD > dz) {
          const pull = (offD - dz) / offD;
          camAnchorX += offX * pull;
          camAnchorZ += offZ * pull;
        }
        const desiredLeadX = THREE.MathUtils.clamp(playerVelWorldX * 0.16, -GAME_FEEL.characterMotion.cameraLookAhead3D, GAME_FEEL.characterMotion.cameraLookAhead3D);
        const desiredLeadZ = THREE.MathUtils.clamp(playerVelWorldZ * 0.16, -GAME_FEEL.characterMotion.cameraLookAhead3D, GAME_FEEL.characterMotion.cameraLookAhead3D);
        camLeadX = THREE.MathUtils.damp(camLeadX, desiredLeadX, GAME_FEEL.characterMotion.cameraLookAheadRate, dt);
        camLeadZ = THREE.MathUtils.damp(camLeadZ, desiredLeadZ, GAME_FEEL.characterMotion.cameraLookAheadRate, dt);
        camFocusX = camAnchorX + camLeadX;
        camFocusZ = camAnchorZ + camLeadZ;
      } else {
        camAnchorX = focusX;
        camAnchorZ = focusZ;
        camLeadX = 0;
        camLeadZ = 0;
      }

      let targetCamX = camFocusX * 0.72;
      let targetCamY = gameStateRef.current === 'TITLE_MENU' ? 16.5 : 15.2;
      let targetCamZ = camFocusZ * 0.72 + (gameStateRef.current === 'TITLE_MENU' ? 21.0 : 15.8);
      let lookX = camFocusX * 0.8;
      let lookY = 0.9;
      let lookZ = camFocusZ * 0.8;

      if (gm === 'car_racing' && chaseYaw !== null && gameStateRef.current !== 'TITLE_MENU') {
        const effYaw = chaseYaw + touchLookYawRef.current * 0.65;
        const fwdX = Math.sin(effYaw);
        const fwdZ = Math.cos(effYaw);
        targetCamX = focusX - fwdX * 8.2;
        targetCamY = 3.85;
        targetCamZ = focusZ - fwdZ * 8.2;
        lookX = focusX + fwdX * 4.6;
        lookY = 1.0;
        lookZ = focusZ + fwdZ * 4.6;
      } else if (Math.abs(touchLookYawRef.current) > 0.001 && gameStateRef.current !== 'TITLE_MENU') {
        const offX = targetCamX - focusX;
        const offZ = targetCamZ - focusZ;
        const cy = Math.cos(touchLookYawRef.current);
        const sy = Math.sin(touchLookYawRef.current);
        targetCamX = focusX + offX * cy + offZ * sy;
        targetCamZ = focusZ - offX * sy + offZ * cy;
      }

      const camLambda =
        gm === 'car_racing'
          ? GAME_FEEL.camera.arenaRacingFollowRate
          : GAME_FEEL.camera.arenaFollowRate;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamX, camLambda, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, camLambda, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, camLambda, dt);

      if (s.shake > 0.02) {
        camera.position.x += Math.sin(elapsedTime * 23) * s.shake * 0.5;
        camera.position.y += Math.sin(elapsedTime * 17 + 1.2) * s.shake * 0.3;
      }

      const targetFov =
        gm === 'car_racing' ? (playerBoosted ? 58 : 50) : playerBoosted ? 53 : 48;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, GAME_FEEL.camera.fovRate, dt);
        camera.updateProjectionMatrix();
      }

      smoothLookX = THREE.MathUtils.damp(smoothLookX, lookX, GAME_FEEL.camera.lookRate, dt);
      smoothLookY = THREE.MathUtils.damp(smoothLookY, lookY, GAME_FEEL.camera.lookRate, dt);
      smoothLookZ = THREE.MathUtils.damp(smoothLookZ, lookZ, GAME_FEEL.camera.lookRate, dt);
      _v3B.set(smoothLookX, smoothLookY, smoothLookZ);
      camera.lookAt(_v3B);

      // Update fading snow footprints (smoothly taper out over 4.5s, zero allocations)
      let fpDirty = false;
      for (let i = 0; i < MAX_FOOTPRINTS; i++) {
        if (fpAge[i] < 4.5) {
          fpAge[i] += dt;
          const life = Math.max(0, 1 - fpAge[i] / 4.5);
          fpDummy.position.set(fpPosX[i], 0.04, fpPosZ[i]);
          fpDummy.rotation.set(0, fpYawArr[i], 0);
          fpDummy.scale.set(0.75 * life, 1, 1.15 * life);
          fpDummy.updateMatrix();
          fpMesh.setMatrixAt(i, fpDummy.matrix);
          fpDirty = true;
        }
      }
      if (fpDirty) fpMesh.instanceMatrix.needsUpdate = true;

      // Update pooled cold breath puffs (rise, drift, expand, then shrink away)
      let breathDirty = false;
      for (let i = 0; i < MAX_BREATH; i++) {
        if (breathAge[i] < 1.15) {
          breathAge[i] += dt;
          const t = breathAge[i] / 1.15;
          breathPX[i] += breathVX[i] * dt;
          breathPY[i] += 0.55 * dt;
          breathPZ[i] += breathVZ[i] * dt;
          const sc = t >= 1 ? 0.001 : Math.sin(t * Math.PI) * (0.85 + t * 1.1);
          breathDummy.position.set(breathPX[i], breathPY[i], breathPZ[i]);
          breathDummy.scale.setScalar(Math.max(0.001, sc));
          breathDummy.updateMatrix();
          breathMesh.setMatrixAt(i, breathDummy.matrix);
          breathDirty = true;
        }
      }
      if (breathDirty) breathMesh.instanceMatrix.needsUpdate = true;

      // Sync Ika decoy clone meshes & NODE-X chain lightning beam
      const nowMs = Date.now();
      const elapsedSec = timer.getElapsed();
      decoyClonesRef.current = decoyClonesRef.current.filter((d) => nowMs < d.expiresAt);
      for (let i = 0; i < decoyMeshes.length; i++) {
        const dc = decoyClonesRef.current[i];
        if (dc) {
          decoyMeshes[i].visible = true;
          decoyMeshes[i].position.set(toWorldX(dc.x), 1.05 + Math.sin(elapsedSec * 6 + i) * 0.12, toWorldZ(dc.y));
          decoyMeshes[i].rotation.y = elapsedSec * 2.5 + i;
        } else {
          decoyMeshes[i].visible = false;
        }
      }
      laserBeamsRef.current = laserBeamsRef.current.filter((b) => nowMs < b.expiresAt);
      if (laserBeamsRef.current.length > 0) {
        const beam = laserBeamsRef.current[laserBeamsRef.current.length - 1];
        laserPointsScratch.length = beam.points.length;
        for (let pointIndex = 0; pointIndex < beam.points.length; pointIndex += 1) {
          const point = beam.points[pointIndex];
          const scratch = laserPointsScratch[pointIndex] ||
            (laserPointsScratch[pointIndex] = new THREE.Vector3());
          scratch.set(toWorldX(point.x), 1.35, toWorldZ(point.y));
        }
        laserGeo.setFromPoints(laserPointsScratch);
        laserLine.visible = true;
      } else {
        laserLine.visible = false;
      }

      // Sync graphics quality shadow/composer dynamically & auto-downgrade if FPS < 40
      const qLevel = graphicsQualityRef.current;
      const qPreset = GRAPHICS_QUALITY_PRESETS[qLevel];
      keyLight.castShadow = !isSoftwareGl && qPreset.shadows;
      renderer.shadowMap.enabled = !isSoftwareGl && qPreset.shadows;
      const usePost = Boolean(postPipeline && !isSoftwareGl && qPreset.postProcessing);
      try {
        if (usePost && postPipeline) {
          postPipeline.vignettePass.uniforms.uGrain.value =
            gameStateRef.current === 'TITLE_MENU' ? 0.032 : 0.0;
          postPipeline.vignettePass.uniforms.uTime.value = elapsedSec;
          postPipeline.composer.render();
        } else {
          renderer.render(scene, camera);
        }
        if (!hasLoggedFirstFrame) {
          hasLoggedFirstFrame = true;
          console.log('[YetiArena] first frame rendered');
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error('[YetiArena] Render failed:', err);
        setDebugInfo((prev) => ({ ...prev, stage: 'render failed', lastError: message }));
      }

      if (!isSoftwareGl && gameStateRef.current === 'PLAYING') {
        const downgraded = fpsMonitor.update(measuredFrameDelta, qLevel);
        if (downgraded) {
          graphicsQualityRef.current = downgraded;
          updateMobilePrefsRef.current({ graphicsQuality: downgraded });
          const nextPreset = GRAPHICS_QUALITY_PRESETS[downgraded];
          renderer.setPixelRatio(
            Math.min(window.devicePixelRatio || 1, nextPreset.pixelRatioCap, devicePixelRatioCap)
          );
          setQualityNotice(`Auto-adjusted graphics to ${downgraded.toUpperCase()} for smoother FPS`);
          window.clearTimeout(qualityNoticeTimer);
          qualityNoticeTimer = window.setTimeout(() => setQualityNotice(null), 3200);
        }
      }

      // Keep Special cooldown HUD flag fresh
      if (hudSyncAccum > 0.14) {
        const cdRem = Math.max(0, specialCdUntilRef.current - nowMs);
        setHud((prev) =>
          prev.specialReady === (cdRem <= 0) && prev.specialCdSec === Math.ceil(cdRem / 1000)
            ? prev
            : { ...prev, specialReady: cdRem <= 0, specialCdSec: Math.ceil(cdRem / 1000) }
        );
      }

      if (isSoftwareGl) afterDraw(tick);
    };

    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(resizeRaf);
      cancelAnimationFrame(frameId);
      window.clearTimeout(softwarePollTimer);
      clearTimeout(frameId);
      window.clearTimeout(qualityNoticeTimer);
      window.clearTimeout(orientTimer);
      window.removeEventListener('resize', scheduleResize);
      window.removeEventListener('orientationchange', onOrientationResize);
      resizeObserver?.disconnect();
      renderer.domElement.removeEventListener('pointermove', onCanvasPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onCanvasPointerDown);
      renderer.domElement.removeEventListener('pointercancel', onCanvasPointerUp);
      window.removeEventListener('pointerup', onCanvasPointerUp);
      window.removeEventListener('pointercancel', onCanvasPointerUp);
      window.removeEventListener('blur', onCanvasPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      postPipeline?.dispose();
      postPipeline = null;
      envHandles?.disposeCrowd();
      arenaCrowdAudioRef.current?.dispose();
      arenaCrowdAudioRef.current = null;
      fpGeo.dispose();
      fpMat.dispose();
      breathGeo.dispose();
      breathMat.dispose();
      decoyMat.dispose();
      decoyMeshes.forEach((dm) => dm.geometry.dispose());
      laserGeo.dispose();
      laserMat.dispose();
      crateBoxGeo.dispose();
      crateBandGeo.dispose();
      pillarCoreGeo.dispose();
      pillarCapGeo.dispose();
      pillarBaseGeo.dispose();
      barrelBodyGeo.dispose();
      barrelHoopGeo.dispose();
      barrelCoreGeo.dispose();
      crateMat.dispose();
      crateTrimMat.dispose();
      pillarMat.dispose();
      barrelMat.dispose();
      barrelGlowMat.dispose();
      glaiveDiscGeo.dispose();
      railSlugGeo.dispose();
      axeShaftGeo.dispose();
      axeBladeGeo.dispose();
      spearShaftGeo.dispose();
      spearHeadGeo.dispose();
      cryoBoltMat.dispose();
      glaiveBoltMat.dispose();
      railBoltMat.dispose();
      axeBoltMat.dispose();
      axeHaftMat.dispose();
      spearBoltMat.dispose();
      burstGeo.dispose();
      shockRingGeo.dispose();
      burstMatCache.forEach((mat) => mat.dispose());
      burstMatCache.clear();
      monstersGroup.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = mesh.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
      questGroup.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = mesh.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
      weaponPodGroup.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = mesh.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
      actorsGroup.traverse((obj) => {
        if (obj.userData?.isPodWeapon) {
          obj.traverse((child) => {
            const mesh = child as THREE.Mesh;
            if (mesh.geometry) mesh.geometry.dispose();
            const mat = mesh.material;
            if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
            else if (mat) mat.dispose();
          });
        }
      });
      envTex.dispose();
      timer.dispose();
      renderer.dispose();
      scene.clear();
      renderer.domElement.remove();
    };
  }, [
    awardMonsterDefeat,
    damageDestructibleProp,
    finishSoloMatch,
    flashBanner,
    queueBurst,
    queueRing,
    spawnCrate,
    spawnPickup,
    spawnQuestMonster,
    spawnShooterWave,
    spawnWeaponLootDrop,
    triggerThrowOrFire,
    triggerWellRitualBlessing,
    updateTaskProgress,
  ]);

  const toggleMute = () => {
    const nextMuted = !muted;
    soundEngine.muted = nextMuted;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);
  };

  const handleClaimSummary = async () => {
    if (!summary || claimStatus !== 'idle') return;
    setClaimStatus('claiming');
    await onRecordRun(summary);
    setClaimStatus('claimed');
  };

  const handleExitToLanding = useCallback(async () => {
    clearArenaInputs();
    setIsTheaterFullscreen(false);
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    }
    onReturnHome();
  }, [clearArenaInputs, onReturnHome]);

  useEffect(() => {
    if (autoLaunchMode === 'tunnel') {
      onChangeGameMode('frostwell_quest');
      startGame('tunnel', 'frostwell_quest');
      onAutoLaunchHandled?.();
    } else if (autoLaunchMode === 'choose_map') {
      openGameMapLauncher('choose_map');
      onAutoLaunchHandled?.();
    } else if (autoLaunchMode === 'launcher') {
      openGameMapLauncher('choose_game');
      onAutoLaunchHandled?.();
    }
  }, [autoLaunchMode, onAutoLaunchHandled, onChangeGameMode, openGameMapLauncher, startGame]);

  const activeMap = getMapSpec(selectedMapId);
  const activeGame = getGameModeSpec(selectedGameMode);

  return (
    <div
      className={
        isTheaterFullscreen
          ? 'fixed inset-0 z-50 flex flex-col justify-between gap-2 bg-[#040B16] p-2 sm:p-3 overflow-hidden'
          : isMobileInGame
          ? 'flex h-full flex-col overflow-hidden bg-[#040B16] mobile-game-lock'
          : 'space-y-3'
      }
    >
      {/* Main 3D WebGL Game Viewport */}
      <div
        ref={viewportRef}
        className={`relative overflow-hidden bg-[#050E1C] ${
          isMobileInGame
            ? 'flex-1 min-h-0 rounded-none border-0 mobile-game-lock'
            : isTheaterFullscreen
            ? 'flex-1 min-h-0 rounded-2xl border-2 border-sky-400/30 shadow-[0_24px_60px_rgba(2,8,20,0.75)]'
            : gameState === 'TITLE_MENU'
            ? 'min-h-[calc(100dvh-148px)] md:min-h-0 md:aspect-[16/9] rounded-2xl border-2 border-sky-400/30 shadow-[0_24px_60px_rgba(2,8,20,0.75)]'
            : 'aspect-[16/9] rounded-2xl border-2 border-sky-400/30 shadow-[0_24px_60px_rgba(2,8,20,0.75)]'
        }`}
      >
        <div ref={mountRef} className="w-full h-full cursor-crosshair select-none touch-none" />
        <GameDebugOverlay enabled={debugEnabled} info={debugInfo} />

        {/* IN-VIEWPORT ARCADE MINI-HUD & LIFE BARS */}
        {gameState === 'PLAYING' && (
          <>
            {/* Top-Left: Life Bar + Nitro/Ability + Power-Ups + Mission Pips */}
            <div
              className={`pointer-events-none absolute z-20 flex flex-col gap-1 arcade-hud origin-top-left ${
                isMobileInGame
                  ? 'left-[max(0.5rem,env(safe-area-inset-left))] top-[max(0.5rem,env(safe-area-inset-top))] px-2.5 py-1.5 min-w-[144px] scale-95'
                  : 'left-2 top-2 sm:left-3 sm:top-3 gap-1.5 px-2.5 py-2 sm:px-3 sm:py-2.5 min-w-[165px] sm:min-w-[218px] scale-90 sm:scale-100'
              }`}
            >
              <div className="flex items-center justify-between gap-3 text-[11px] font-bold uppercase tracking-wider text-slate-100">
                <span className="inline-flex items-center gap-1.5">
                  <Heart className="h-3.5 w-3.5 text-rose-400 fill-rose-400" />
                  {selectedGameMode === 'car_racing' ? 'Hull' : 'Life'}
                </span>
                <span className="font-mono text-xs text-white tabular-nums">
                  {hud.hp}/{hud.maxHp}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-950 border border-white/15">
                <div
                  className={`h-full transition-all duration-150 ${
                    hud.hp > 55
                      ? 'bg-gradient-to-r from-emerald-500 to-cyan-400'
                      : hud.hp > 28
                      ? 'bg-gradient-to-r from-amber-500 to-yellow-400'
                      : 'bg-gradient-to-r from-rose-600 to-orange-500'
                  }`}
                  style={{ width: `${Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100))}%` }}
                />
              </div>

              {selectedGameMode === 'car_racing' ? (
                <div className="space-y-1 pt-0.5">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                    <span className="inline-flex items-center gap-1">
                      <Zap className="h-3 w-3 text-cyan-400" /> Nitro
                    </span>
                    <span className="font-mono tabular-nums">{hud.nitroPct}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-950">
                    <div
                      className="h-full bg-gradient-to-r from-sky-500 to-cyan-300 transition-all duration-100"
                      style={{ width: `${hud.nitroPct}%` }}
                    />
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider pt-0.5">
                  <span className={hud.novaReady || hud.dashReady ? 'text-cyan-300' : 'text-slate-400'}>
                    {selectedGameMode === 'shooting'
                      ? hud.novaReady
                        ? 'Nova Ready'
                        : 'Nova Charging'
                      : hud.dashReady
                      ? 'Dash Ready'
                      : 'Dash Charging'}
                  </span>
                  {!isMobileDevice && <span className="arcade-kbd hidden md:inline">SPACE</span>}
                </div>
              )}

              {selectedGameMode === 'frostwell_quest' && hud.activeWeapon !== 'standard' && (() => {
                const wepSpec = getQuestWeaponSpec(hud.activeWeapon);
                const badgeCls =
                  hud.activeWeapon === 'ice_axe'
                    ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                    : hud.activeWeapon === 'frost_spear'
                    ? 'border-blue-400/60 bg-blue-500/20 text-blue-200'
                    : hud.activeWeapon === 'cryo_cannon'
                    ? 'border-sky-400/55 bg-sky-500/20 text-sky-200'
                    : hud.activeWeapon === 'plasma_glaive'
                    ? 'border-fuchsia-400/55 bg-fuchsia-500/20 text-fuchsia-200'
                    : 'border-amber-400/55 bg-amber-500/20 text-amber-200';
                return (
                  <div
                    className={`flex items-center justify-between gap-2 rounded border px-2 py-1 text-[10px] font-bold uppercase tracking-wider tabular-nums ${badgeCls}`}
                  >
                    <span className="inline-flex items-center gap-1">
                      {hud.activeWeapon === 'ice_axe' ? (
                        <Axe className="h-3 w-3" />
                      ) : hud.activeWeapon === 'frost_spear' ? (
                        <Swords className="h-3 w-3" />
                      ) : hud.activeWeapon === 'cryo_cannon' ? (
                        <Snowflake className="h-3 w-3" />
                      ) : hud.activeWeapon === 'plasma_glaive' ? (
                        <Sparkles className="h-3 w-3" />
                      ) : (
                        <Crosshair className="h-3 w-3" />
                      )}
                      {wepSpec.shortLabel}
                    </span>
                    <span className="font-mono text-white">
                      {hud.weaponAmmo}× · {hud.weaponSec}s
                    </span>
                  </div>
                );
              })()}

              {(hud.shieldSec > 0 || hud.boostSec > 0 || hud.magnetSec > 0 || hud.tripleSec > 0) && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {hud.shieldSec > 0 && (
                    <span className="inline-flex items-center gap-1 rounded bg-cyan-500/20 border border-cyan-400/50 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200 tabular-nums">
                      <Shield className="h-2.5 w-2.5" /> Frost {hud.shieldSec}s
                    </span>
                  )}
                  {hud.boostSec > 0 && (
                    <span className="inline-flex items-center gap-1 rounded bg-teal-500/20 border border-teal-400/50 px-1.5 py-0.5 text-[10px] font-bold text-teal-200 tabular-nums">
                      <Flame className="h-2.5 w-2.5" /> {hud.boostSec}s
                    </span>
                  )}
                  {hud.magnetSec > 0 && (
                    <span className="inline-flex items-center gap-1 rounded bg-rose-500/20 border border-rose-400/50 px-1.5 py-0.5 text-[10px] font-bold text-rose-200 tabular-nums">
                      <Magnet className="h-2.5 w-2.5" /> {hud.magnetSec}s
                    </span>
                  )}
                  {hud.tripleSec > 0 && (
                    <span className="inline-flex items-center gap-1 rounded bg-purple-500/20 border border-purple-400/50 px-1.5 py-0.5 text-[10px] font-bold text-purple-200 tabular-nums">
                      <Sparkles className="h-2.5 w-2.5" />{' '}
                      {selectedGameMode === 'car_racing'
                        ? `${hud.carMissiles}× Missiles`
                        : `3× ${hud.tripleSec}s`}
                    </span>
                  )}
                </div>
              )}

              {/* Compact Mission Pips */}
              <div className="flex items-center gap-1.5 pt-1 border-t border-white/10 text-[10px] font-mono tabular-nums">
                {tasks.map((t, idx) => (
                  <span
                    key={t.id}
                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 border ${
                      t.completed
                        ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-700 bg-slate-900/90 text-slate-300'
                    }`}
                  >
                    {t.completed ? (
                      <CheckCircle2 className="h-2.5 w-2.5 text-emerald-400" />
                    ) : (
                      <Target className="h-2.5 w-2.5 text-sky-400" />
                    )}
                    M{idx + 1} {t.progress}/{t.target}
                  </span>
                ))}
              </div>
            </div>

            {/* Top-Center: Crisp Arcade Scoreboard Strip + Active Level & Boss HP */}
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 hidden sm:flex flex-col items-center gap-1.5">
              <div className="flex items-center gap-3.5 arcade-hud px-4 py-2 text-xs tabular-nums whitespace-nowrap">
                {activeLevelRef.current && (
                  <>
                    <span className="rounded bg-amber-500/20 border border-amber-400/45 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200">
                      {activeLevelRef.current.title}
                    </span>
                    <span className="text-slate-600">·</span>
                  </>
                )}
              <span className="font-mono font-bold text-sm text-white">{formatClock(hud.timeLeft)}</span>
              <span className="text-slate-600">·</span>
              <span className="font-mono font-bold text-sky-300">{hud.score} PTS</span>
              <span className="text-slate-600">·</span>
              {selectedGameMode === 'car_racing' ? (
                <>
                  <span className="font-bold text-cyan-200">
                    LAP {hud.lap}/{hud.totalLaps}
                  </span>
                  <span className="font-bold text-amber-300">
                    CP {hud.checkpoint}/{hud.totalCheckpoints}
                  </span>
                  <span className="font-mono font-bold text-white">#{hud.racePos}/4</span>
                  <span className="font-mono text-slate-300">{hud.speedKmh} km/h</span>
                  {hud.offRoad && (
                    <span className="rounded bg-amber-500/25 border border-amber-400/50 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                      OFF-ROAD
                    </span>
                  )}
                </>
              ) : selectedGameMode === 'shooting' ? (
                <>
                  <span className="font-bold text-cyan-200">W{hud.wave}</span>
                  <span className="font-bold text-white">{hud.elims} KO</span>
                  <span className="font-bold text-amber-300">{hud.combo}×</span>
                </>
              ) : (
                <>
                  <span
                    className={`font-bold ${
                      hud.escapeOpen ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {hud.escapeOpen
                      ? 'ESCAPE OPEN!'
                      : `RELICS ${hud.relicsDone}/${hud.totalRelics}`}
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
                    <Users className="h-3.5 w-3.5" /> {hud.squadAlive}/{hud.squadTotal}
                  </span>
                  <span className="font-bold text-rose-300">{hud.monstersSlain} KO</span>
                  <span className="inline-flex items-center gap-1 font-bold text-cyan-200">
                    <Droplets className="h-3.5 w-3.5" /> {hud.wellDrops}
                  </span>
                </>
              )}
              </div>
              {activeLevelRef.current && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-lg border border-sky-400/25 bg-[#040B16]/80 px-3 py-0.5 text-[10px] font-semibold text-sky-100/95 max-w-[520px]">
                  {activeLevelRef.current.theme?.name && (
                    <span className="rounded bg-sky-500/20 border border-sky-400/40 px-1.5 py-0 text-[9px] uppercase tracking-wider text-sky-200">
                      {activeLevelRef.current.theme.name}
                    </span>
                  )}
                  {activeLevelRef.current.mechanicLabel && (
                    <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0 text-[9px] font-bold text-emerald-200">
                      {activeLevelRef.current.mechanicLabel}
                    </span>
                  )}
                  <span className="truncate">{activeLevelRef.current.objective}</span>
                </div>
              )}
              {bossHud && (
                <div className="w-72 rounded-lg border border-rose-400/55 bg-[#040B16]/90 px-3 py-1.5 space-y-1 shadow-lg">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
                    <span className="text-rose-200 truncate">{bossHud.name}</span>
                    <span className="text-amber-300 font-mono">
                      P{bossHud.phase} · {bossHud.hp}/{bossHud.maxHp}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-rose-500 to-amber-400 transition-all duration-150"
                      style={{ width: `${Math.max(0, Math.min(100, (bossHud.hp / bossHud.maxHp) * 100))}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Top-Right: Mobile Single Corner Menu OR Desktop Arcade Quick Controls */}
            {isMobileInGame ? (
              <div className="absolute right-[max(0.5rem,env(safe-area-inset-right))] top-[max(0.5rem,env(safe-area-inset-top))] z-30 flex items-center gap-1.5">
                <div className="pointer-events-none arcade-hud px-2 py-1 text-[11px] font-mono font-bold text-sky-200 tabular-nums">
                  {hud.score} PTS · {formatClock(hud.timeLeft)}
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Open pause menu"
                  className="arcade-hud inline-flex h-11 w-11 items-center justify-center rounded-xl border-sky-400/50 bg-slate-950/80 text-white active:scale-95 cursor-pointer"
                >
                  <Menu className="h-5 w-5 text-sky-300" />
                </button>
              </div>
            ) : (
              <div className="absolute right-2 top-2 sm:right-3 sm:top-3 z-20 flex items-center gap-1 sm:gap-1.5">
                <button
                  type="button"
                  onClick={handleExitToLanding}
                  aria-label="Return Home"
                  className="arcade-hud inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 text-xs font-bold text-slate-100 hover:border-sky-400 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Home className="h-3.5 w-3.5 text-sky-400" />
                  <span className="hidden sm:inline">Home</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (playMode === 'solo') setGameState('PAUSED');
                    else openGameMapLauncher('choose_game');
                  }}
                  aria-label="Game Menu"
                  className="arcade-hud inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 text-xs font-bold text-sky-200 hover:border-sky-300 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Menu className="h-3.5 w-3.5 text-sky-400" />
                  <span className="hidden sm:inline">Menu</span>
                </button>

                {playMode === 'solo' && (
                  <button
                    type="button"
                    onClick={() => setGameState('PAUSED')}
                    aria-label="Pause game"
                    className="arcade-hud inline-flex items-center justify-center p-1.5 text-slate-100 hover:border-sky-400 cursor-pointer"
                  >
                    <Pause className="h-4 w-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setTogglesOpen(true)}
                  aria-label="Open mobile toggles"
                  className="arcade-hud inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 text-xs font-bold text-sky-200 hover:border-sky-400 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400" />
                  <span className="hidden sm:inline">Toggles</span>
                </button>

                <button
                  type="button"
                  onClick={toggleFullscreen}
                  aria-label={activeFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                  className="arcade-hud inline-flex items-center justify-center p-1.5 text-slate-100 hover:border-sky-400 cursor-pointer"
                >
                  {activeFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </button>

                <NpcDebugOverlay compact />

                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  className="arcade-hud inline-flex items-center justify-center p-1.5 text-slate-100 hover:border-sky-400 cursor-pointer"
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
              </div>
            )}

            {/* Bottom-Left: Real-Time Mini-Map Overlay Component */}
            <div className={activeFullscreen ? 'block' : 'hidden sm:block'}>
              <ArenaMiniMap
                gameMode={selectedGameMode}
                mapId={selectedMapId}
                layoutSeed={layoutSeed}
                dots={minimapData.dots}
                ringRadius={minimapData.ringRadius}
                playerAngle={minimapData.playerAngle}
                nextCheckpoint={minimapData.nextCheckpoint}
                checkpointsCleared={minimapData.checkpointsCleared}
                totalCheckpoints={hud.totalCheckpoints}
              />
            </div>
          </>
        )}

        {bannerMsg && gameState === 'PLAYING' && (
          <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-20 arcade-hud border-sky-400/60 px-4 py-1.5 text-xs font-bold text-sky-200">
            {bannerMsg}
          </div>
        )}

        {(specialBanner || qualityNotice) && (
          <div className="pointer-events-none absolute top-24 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1">
            {specialBanner && (
              <div className="rounded-lg border border-amber-400/65 bg-slate-950/90 px-3.5 py-1 text-xs font-black uppercase tracking-wider text-amber-300 shadow-lg">
                {specialBanner}
              </div>
            )}
            {qualityNotice && (
              <div className="rounded-lg border border-sky-400/55 bg-slate-950/90 px-3 py-1 text-[11px] font-semibold text-sky-200 shadow-lg">
                {qualityNotice}
              </div>
            )}
          </div>
        )}

        {gameState === 'PLAYING' &&
          selectedGameMode === 'car_racing' &&
          hud.countdown > 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
              <div className="title-3d-game text-6xl sm:text-7xl">{hud.countdown}</div>
            </div>
          )}

        {gameState === 'PLAYING' &&
          selectedGameMode === 'frostwell_quest' &&
          (hud.extractPct > 0 ||
            hud.relicChargePct > 0 ||
            hud.blessingLeft > 0 ||
            (hud.nearWell && hud.ritualReady)) && (
            <div
              className={`pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-10 arcade-hud px-4 py-2 text-xs font-bold tabular-nums ${
                hud.extractPct > 0
                  ? 'border-emerald-400/70 text-emerald-200'
                  : hud.relicChargePct > 0
                  ? 'border-amber-400/70 text-amber-200'
                  : hud.blessingLeft > 0
                  ? 'border-amber-400/60 text-amber-200'
                  : 'border-cyan-400/55 text-cyan-200'
              }`}
            >
              {hud.extractPct > 0
                ? `Escaping Portal · ${hud.extractPct}%`
                : hud.relicChargePct > 0
                ? `Awakening Waystone · ${hud.relicChargePct}%`
                : hud.blessingLeft > 0
                ? `2× Blessing (${hud.blessingLeft}s)`
                : 'Near Well: [1] Wave · [2] Dance'}
            </div>
          )}

        {/* TOUCH-DRAG CAMERA LOOK AREA (Right Half Behind Buttons, Mobile In-Game Only) */}
        {isMobileInGame &&
          gameState === 'PLAYING' &&
          !isPortraitBlocked &&
          !togglesOpen &&
          !mobileMenuOpen && (
            <div
              aria-hidden="true"
              className={`absolute inset-y-0 z-10 w-1/2 touch-none select-none ${
                mobilePrefs.swapHands ? 'left-0' : 'right-0'
              }`}
              onPointerDown={(e) => {
                if (lookPointerRef.current) return;
                lookPointerRef.current = { id: e.pointerId, lastX: e.clientX, lastY: e.clientY };
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // noop
                }
              }}
              onPointerMove={(e) => {
                const lp = lookPointerRef.current;
                if (!lp || lp.id !== e.pointerId) return;
                const dx = e.clientX - lp.lastX;
                lp.lastX = e.clientX;
                lp.lastY = e.clientY;
                touchLookYawRef.current -= dx * 0.0085;
              }}
              onPointerUp={(e) => {
                if (lookPointerRef.current?.id === e.pointerId) lookPointerRef.current = null;
              }}
              onPointerCancel={() => {
                lookPointerRef.current = null;
              }}
              onLostPointerCapture={() => {
                lookPointerRef.current = null;
              }}
            />
          )}

        {/* TRANSLUCENT LANDSCAPE MOBILE THUMB OVERLAY (Circular Neon-Blue Buttons) */}
        {gameState === 'PLAYING' &&
          showTouchControls &&
          !isPortraitBlocked &&
          !mobileMenuOpen &&
          (isMobileDevice || activeFullscreen || isLandscapeMobile) && (
            <div
              className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between gap-3 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.7rem,env(safe-area-inset-bottom))] pt-2 mobile-game-lock ${
                mobilePrefs.swapHands ? 'flex-row-reverse' : 'flex-row'
              }`}
            >
              {/* Left Virtual Analog Joystick */}
              <div className="pointer-events-auto flex flex-col items-center gap-1">
                <div
                  onPointerDown={(e) => {
                    e.preventDefault();
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                      // noop
                    }
                    padPointerIdRef.current = e.pointerId;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const cx = rect.left + rect.width / 2;
                    const cy = rect.top + rect.height / 2;
                    const maxR = Math.max(1, rect.width * 0.36);
                    const rx = e.clientX - cx;
                    const ry = e.clientY - cy;
                    const dist = Math.hypot(rx, ry);
                    const scale = dist > maxR && dist > 0 ? maxR / dist : 1;
                    const kx = rx * scale;
                    const ky = ry * scale;
                    setPadKnob({ x: kx, y: ky });
                    touchDirRef.current = {
                      dx: Math.abs(kx / maxR) > 0.16 ? kx / maxR : 0,
                      dy: Math.abs(ky / maxR) > 0.16 ? ky / maxR : 0,
                    };
                  }}
                  onPointerMove={(e) => {
                    if (padPointerIdRef.current !== e.pointerId) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const cx = rect.left + rect.width / 2;
                    const cy = rect.top + rect.height / 2;
                    const maxR = Math.max(1, rect.width * 0.36);
                    const rx = e.clientX - cx;
                    const ry = e.clientY - cy;
                    const dist = Math.hypot(rx, ry);
                    const scale = dist > maxR && dist > 0 ? maxR / dist : 1;
                    const kx = rx * scale;
                    const ky = ry * scale;
                    setPadKnob({ x: kx, y: ky });
                    touchDirRef.current = {
                      dx: Math.abs(kx / maxR) > 0.16 ? kx / maxR : 0,
                      dy: Math.abs(ky / maxR) > 0.16 ? ky / maxR : 0,
                    };
                  }}
                  onPointerUp={(e) => {
                    if (padPointerIdRef.current !== e.pointerId) return;
                    padPointerIdRef.current = null;
                    setPadKnob({ x: 0, y: 0 });
                    touchDirRef.current = { dx: 0, dy: 0 };
                  }}
                  onPointerCancel={() => {
                    padPointerIdRef.current = null;
                    setPadKnob({ x: 0, y: 0 });
                    touchDirRef.current = { dx: 0, dy: 0 };
                  }}
                  onLostPointerCapture={() => {
                    padPointerIdRef.current = null;
                    setPadKnob({ x: 0, y: 0 });
                    touchDirRef.current = { dx: 0, dy: 0 };
                  }}
                  className="relative flex h-28 w-28 items-center justify-center rounded-full border-2 border-sky-400/50 bg-slate-950/50 backdrop-blur-sm touch-none"
                  aria-label="Movement virtual joystick"
                >
                  <div className="pointer-events-none absolute inset-3 rounded-full border border-sky-400/20" />
                  <div
                    className="pointer-events-none h-11 w-11 rounded-full border-2 border-sky-300 bg-sky-400/35 shadow-[0_0_16px_rgba(56,189,248,0.45)]"
                    style={{ transform: `translate(${padKnob.x}px, ${padKnob.y}px)` }}
                  />
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-sky-100/75">
                  {selectedGameMode === 'car_racing' ? 'Steer / Gas' : 'Move'}
                </span>
              </div>

              {/* Right Circular Action Buttons */}
              <div className="pointer-events-auto flex flex-col items-end gap-2 touch-none">
                {selectedGameMode === 'frostwell_quest' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        triggerEmote('wave');
                      }}
                      aria-label="Wave emote"
                      className="flex h-12 w-12 flex-col items-center justify-center rounded-full border-2 border-amber-400/55 bg-slate-950/65 text-[9px] font-bold uppercase text-amber-200 backdrop-blur-sm active:scale-95 active:bg-amber-400 active:text-slate-950 touch-none cursor-pointer"
                    >
                      <Hand className="h-4 w-4" />
                      Wave
                    </button>
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        triggerEmote('dance');
                      }}
                      aria-label="Dance emote"
                      className="flex h-12 w-12 flex-col items-center justify-center rounded-full border-2 border-cyan-400/55 bg-slate-950/65 text-[9px] font-bold uppercase text-cyan-200 backdrop-blur-sm active:scale-95 active:bg-cyan-400 active:text-slate-950 touch-none cursor-pointer"
                    >
                      <Music className="h-4 w-4" />
                      Dance
                    </button>
                  </div>
                )}

                <div className="flex items-end gap-2.5">
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      triggerDashOrSpecial();
                    }}
                    disabled={
                      selectedGameMode === 'frostwell_quest'
                        ? !hud.dashReady
                        : selectedGameMode === 'shooting'
                        ? !hud.novaReady
                        : hud.nitroPct < 22
                    }
                    aria-label={
                      selectedGameMode === 'car_racing'
                        ? 'Nitro'
                        : selectedGameMode === 'shooting'
                        ? 'Nova'
                        : 'Dash'
                    }
                    className="flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-sky-400/65 bg-slate-950/70 text-[10px] font-bold uppercase text-sky-200 backdrop-blur-sm active:scale-95 active:bg-sky-400 active:text-slate-950 disabled:opacity-40 touch-none cursor-pointer"
                  >
                    <Wind className="h-4 w-4" />
                    {selectedGameMode === 'car_racing'
                      ? 'Nitro'
                      : selectedGameMode === 'shooting'
                      ? 'Nova'
                      : 'Dash'}
                  </button>

                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      triggerHeroSpecial();
                    }}
                    disabled={!hud.specialReady}
                    aria-label={getRosterCharacter(toRosterCharacterId(characterIdRef.current)).abilities.special.name}
                    className="flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-amber-400/75 bg-slate-950/75 px-1 text-[9px] font-bold uppercase leading-tight text-amber-200 active:scale-95 active:bg-amber-400 active:text-slate-950 disabled:opacity-45 touch-none cursor-pointer"
                  >
                    <Zap className="h-4 w-4 shrink-0" />
                    <span className="truncate max-w-full">
                      {hud.specialReady ? 'Special' : `${hud.specialCdSec}s`}
                    </span>
                  </button>

                  {selectedGameMode === 'frostwell_quest' && (
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        triggerMelee();
                      }}
                      aria-label="Strike"
                      className="flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-cyan-400/65 bg-slate-950/70 text-[10px] font-bold uppercase text-cyan-200 backdrop-blur-sm active:scale-95 active:bg-cyan-400 active:text-slate-950 touch-none cursor-pointer"
                    >
                      <Swords className="h-4 w-4" />
                      {hud.activeWeapon === 'ice_axe'
                        ? 'Cleave'
                        : hud.activeWeapon === 'frost_spear'
                        ? 'Thrust'
                        : 'Strike'}
                    </button>
                  )}

                  {selectedGameMode === 'car_racing' ? (
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        triggerThrowOrFire();
                      }}
                      disabled={hud.carMissiles <= 0}
                      aria-label="Fire missile"
                      className="flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 border-purple-400/80 bg-purple-600/70 text-[10px] font-bold uppercase text-white backdrop-blur-sm shadow-[0_0_20px_rgba(168,85,247,0.35)] active:scale-95 disabled:opacity-40 touch-none cursor-pointer"
                    >
                      <Crosshair className="h-5 w-5" />
                      {hud.carMissiles > 0 ? `Msl ${hud.carMissiles}` : 'Msl'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        try {
                          e.currentTarget.setPointerCapture(e.pointerId);
                        } catch {
                          // noop
                        }
                        touchFireHeldRef.current = true;
                        const s = simRef.current;
                        const p = s.entities[0];
                        if (p) {
                          triggerThrowOrFire(p.x + p.facingX * 180, p.y + p.facingY * 180);
                        } else {
                          triggerThrowOrFire();
                        }
                      }}
                      onPointerUp={() => {
                        touchFireHeldRef.current = false;
                      }}
                      onPointerCancel={() => {
                        touchFireHeldRef.current = false;
                      }}
                      onLostPointerCapture={() => {
                        touchFireHeldRef.current = false;
                      }}
                      aria-label={selectedGameMode === 'shooting' ? 'Blast' : 'Throw'}
                      className="flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 border-sky-300 bg-sky-500/75 text-[10px] font-bold uppercase text-slate-950 backdrop-blur-sm shadow-[0_0_22px_rgba(56,189,248,0.45)] active:scale-95 touch-none cursor-pointer"
                    >
                      {selectedGameMode === 'shooting' ? (
                        <>
                          <Crosshair className="h-5 w-5" />
                          Blast
                        </>
                      ) : (
                        <>
                          <Snowflake className="h-5 w-5" />
                          Throw
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

        {webglFallback && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#081322] p-6 text-center space-y-3">
            <p className="title-3d-game-sm text-2xl">Lofi Yeti Arcade</p>
            <p className="text-xs text-slate-400 max-w-md">
              Enable hardware WebGL or refresh to launch the 3D arena.
            </p>
          </div>
        )}

        {/* GAMISH LAUNCHER & LEVEL SELECT OVERLAY */}
        {gameState === 'TITLE_MENU' && launcherStep === 'choose_level' && (
          <LevelSelectOverlay
            gameMode={selectedGameMode}
            stageLabel={activeMap.name}
            progressDoc={progressDoc ?? null}
            selectedLevelId={selectedLevelId}
            saveStatus={saveStatus}
            onRetrySync={onRetrySync}
            onSelectLevel={(id) => setSelectedLevelId(id)}
            onBack={() => setLauncherStep('choose_map')}
            onPlayLevel={(lvl) => {
              setSelectedLevelId(lvl.id);
              startGame('solo', selectedGameMode, lvl.id);
            }}
          />
        )}
        {gameState === 'TITLE_MENU' && launcherStep !== 'choose_level' && (
          <div className="absolute inset-0 z-10 flex items-start md:items-center justify-center bg-[#040B16]/85 p-2.5 sm:p-5 overflow-y-auto overscroll-contain">
            <div className="w-full max-w-4xl arcade-panel p-3.5 sm:p-6 space-y-3.5 md:space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-sky-400/15 pb-3">
                <div className="flex items-center gap-2.5">
                  <h2 className="title-3d-game text-2xl sm:text-4xl leading-none">
                    Lofi Arena
                  </h2>
                  <span className="rounded bg-sky-500/15 border border-sky-400/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                    {launcherStep === 'choose_game' ? '1 · Game' : `2 · ${activeGame.shortLabel}`}
                  </span>
                  <SaveStatusBadge status={saveStatus} onRetry={onRetrySync} className="hidden sm:inline-flex" />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleExitToLanding}
                    className="inline-flex min-h-[44px] md:min-h-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-sky-400 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Home className="h-3.5 w-3.5 text-sky-400" />
                    <span className="hidden sm:inline">Home</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTogglesOpen(true)}
                    className="inline-flex min-h-[44px] md:min-h-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-sky-200 hover:border-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400" />
                    Toggles
                  </button>
                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    aria-label={activeFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                    className="hidden md:inline-flex items-center justify-center rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-200 hover:border-sky-400 cursor-pointer"
                  >
                    {activeFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                  </button>
                  {launcherStep === 'choose_map' && (
                    <button
                      type="button"
                      onClick={() => setLauncherStep('choose_game')}
                      className="inline-flex min-h-[44px] md:min-h-0 items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/10 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-500/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Games
                    </button>
                  )}
                </div>
              </div>

              {launcherStep === 'choose_game' ? (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3 md:gap-3">
                    {GAME_MODES.filter((g) => g.dimension === '3D').map((gm) => {
                      const Icon =
                        gm.id === 'car_racing' ? Car : gm.id === 'shooting' ? Crosshair : Snowflake;
                      const isSel = selectedGameMode === gm.id;
                      const grad =
                        gm.id === 'car_racing'
                          ? 'from-cyan-500/25 via-sky-500/10 to-slate-900'
                          : gm.id === 'shooting'
                          ? 'from-indigo-500/25 via-sky-500/10 to-slate-900'
                          : 'from-sky-400/25 via-cyan-500/10 to-slate-900';
                      const quickTag =
                        gm.id === 'car_racing'
                          ? '3 Laps · 4 Checkpoints'
                          : gm.id === 'shooting'
                          ? 'Frost Blaster · Waves'
                          : '5-Yeti Squad · Escape Quest';
                      return (
                        <button
                          key={gm.id}
                          type="button"
                          onClick={() => {
                            onChangeGameMode(gm.id);
                            setLauncherStep('choose_map');
                          }}
                          className={`group flex flex-row items-center md:flex-col md:items-stretch justify-between rounded-xl border-2 overflow-hidden text-left transition-all min-h-[60px] cursor-pointer ${
                            isSel
                              ? 'border-sky-400 bg-sky-500/15 shadow-[0_0_24px_rgba(56,189,248,0.22)]'
                              : 'border-slate-700/80 bg-slate-900/90 hover:border-sky-400/60'
                          }`}
                        >
                          <div
                            className={`flex items-center gap-3 md:w-full bg-gradient-to-br ${grad} px-3.5 py-3 md:py-3.5 md:border-b border-white/10 md:justify-between shrink-0`}
                          >
                            <Icon className="h-6 w-6 md:h-7 md:w-7 text-sky-300" />
                            <span className="hidden md:inline rounded bg-slate-950/70 border border-sky-400/35 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-200">
                              3D
                            </span>
                          </div>
                          <div className="flex-1 px-3 py-2.5 md:p-3.5 flex items-center justify-between md:block md:space-y-2">
                            <h3 className="font-display text-lg md:text-xl text-white leading-tight">
                              {gm.name}
                            </h3>
                            <span className="md:hidden text-xs font-bold text-sky-300 whitespace-nowrap">
                              Map →
                            </span>
                            <div className="hidden md:flex items-center justify-between text-[11px] font-semibold text-sky-300">
                              <span>{quickTag}</span>
                              <span>Pick Map →</span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Quick 2D Stickman Games Switcher */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                      2D Stickman
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {GAME_MODES.filter((g) => g.dimension === '2D').map((gm) => (
                        <button
                          key={gm.id}
                          type="button"
                          onClick={() => onChangeGameMode(gm.id)}
                          className="min-h-[44px] md:min-h-0 rounded-lg border border-amber-400/45 bg-[#081322] px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-400 hover:text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {gm.shortLabel}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Colorway Selector: Compact Color Popover on Mobile, Inline Swatches on Desktop */}
                  <div className="relative flex flex-wrap items-center justify-between gap-3">
                    {/* Mobile Color Button + Popover */}
                    <div className="md:hidden">
                      <button
                        type="button"
                        onClick={() => setColorPopoverOpen((v) => !v)}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-100 hover:border-sky-400 cursor-pointer"
                      >
                        <span
                          className="h-4 w-4 rounded-sm border border-white/50"
                          style={{ backgroundColor: getYetiColorway(selectedColorway).skinHex }}
                        />
                        <Palette className="h-3.5 w-3.5 text-sky-400" />
                        Color
                      </button>

                      {colorPopoverOpen && (
                        <div className="absolute bottom-full left-0 z-30 mb-2 w-60 rounded-xl border border-sky-400/40 bg-[#081322] p-3 shadow-2xl space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                              {getYetiColorway(selectedColorway).name}
                            </span>
                            <button
                              type="button"
                              onClick={() => setColorPopoverOpen(false)}
                              aria-label="Close color picker"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-white cursor-pointer"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                          <div className="grid grid-cols-5 gap-2">
                            {YETI_COLORWAYS.map((cw) => (
                              <button
                                key={cw.id}
                                type="button"
                                onClick={() => {
                                  onChangeColorway(cw.id);
                                  setColorPopoverOpen(false);
                                }}
                                title={cw.name}
                                aria-label={`Color ${cw.name}`}
                                className={`h-9 w-9 rounded-lg border-2 transition-transform cursor-pointer ${
                                  selectedColorway === cw.id
                                    ? 'border-white scale-105'
                                    : 'border-slate-700 opacity-85'
                                }`}
                                style={{ backgroundColor: cw.skinHex }}
                              />
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Desktop Inline Color Swatches */}
                    <div className="hidden md:flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Yeti: {getYetiColorway(selectedColorway).name}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {YETI_COLORWAYS.map((cw) => (
                          <button
                            key={cw.id}
                            type="button"
                            onClick={() => onChangeColorway(cw.id)}
                            title={cw.name}
                            className={`h-6 w-6 rounded-md border-2 transition-transform cursor-pointer ${
                              selectedColorway === cw.id
                                ? 'border-white scale-110'
                                : 'border-slate-700 opacity-75 hover:opacity-100'
                            }`}
                            style={{ backgroundColor: cw.skinHex }}
                          />
                        ))}
                      </div>
                    </div>

                    {!yeti && (
                      <button
                        type="button"
                        onClick={onMintPrompt}
                        className="min-h-[44px] md:min-h-0 text-xs font-bold text-sky-400 hover:text-sky-300 underline underline-offset-4 cursor-pointer"
                      >
                        Mint Starter Yeti
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {/* Quick 3D Mode Tabs */}
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar rounded-xl border border-slate-800 bg-slate-950/80 p-1.5">
                    {GAME_MODES.filter((g) => g.dimension === '3D').map((gm) => {
                      const Icon =
                        gm.id === 'car_racing' ? Car : gm.id === 'shooting' ? Crosshair : Snowflake;
                      return (
                        <button
                          key={gm.id}
                          type="button"
                          onClick={() => onChangeGameMode(gm.id)}
                          className={`inline-flex min-h-[44px] md:min-h-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            selectedGameMode === gm.id
                              ? 'bg-sky-400 text-slate-950'
                              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {gm.name}
                        </button>
                      );
                    })}
                  </div>

                  {/* Visual Biome Map Selector Cards */}
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-3">
                    {ARENA_MAPS.map((m) => {
                      const modeInfo = getMapModeDetails(m.id, selectedGameMode);
                      const biomeGrad =
                        m.id === 'volcanic_springs'
                          ? 'from-orange-500/45 via-amber-500/20 to-slate-900'
                          : m.id === 'aurora_summit'
                          ? 'from-violet-500/45 via-fuchsia-500/20 to-slate-900'
                          : m.id === 'orbital_rift'
                          ? 'from-indigo-500/45 via-purple-500/20 to-slate-900'
                          : 'from-cyan-500/45 via-sky-500/20 to-slate-900';
                      const isMapSel = selectedMapId === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onChangeMapId(m.id)}
                          className={`overflow-hidden rounded-xl border-2 text-left transition-all cursor-pointer ${
                            isMapSel
                              ? 'border-sky-400 bg-sky-500/15 shadow-[0_0_20px_rgba(56,189,248,0.2)]'
                              : 'border-slate-700/80 bg-slate-900/90 hover:border-slate-500'
                          }`}
                        >
                          <div className={`h-9 md:h-11 w-full bg-gradient-to-r ${biomeGrad} px-3 flex items-center justify-between border-b border-white/10`}>
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-950/75" style={{ color: m.accentHex }}>
                              {modeInfo.tag}
                            </span>
                            {isMapSel && (
                              <span className="text-[10px] font-bold uppercase text-sky-300">Selected</span>
                            )}
                          </div>
                          <div className="p-2.5 md:p-3 space-y-0.5 md:space-y-1">
                            <span className="font-display text-base md:text-lg text-white block leading-tight">{m.name}</span>
                            <span className="hidden md:block text-[11px] font-medium text-slate-400 truncate">
                              {m.subtitle}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Sticky Mobile Action Bar + Desktop Keycap Hints */}
                  <div className="sticky bottom-0 -mx-3.5 px-3.5 pt-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:static md:mx-0 md:px-0 md:pb-0 md:pt-1 bg-[#081322]/95 md:bg-transparent flex flex-wrap items-center justify-between gap-2.5 border-t border-sky-400/15">
                    {!isMobileDevice && (
                      <div className="hidden md:flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-300">
                        <span className="inline-flex items-center gap-1">
                          <span className="arcade-kbd">WASD</span> Move
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="arcade-kbd">SPACE</span>{' '}
                          {selectedGameMode === 'car_racing'
                            ? 'Nitro'
                            : selectedGameMode === 'shooting'
                            ? 'Nova'
                            : 'Dash'}
                        </span>
                        {selectedGameMode !== 'car_racing' && (
                          <span className="inline-flex items-center gap-1">
                            <span className="arcade-kbd">CLICK</span>{' '}
                            {selectedGameMode === 'shooting' ? 'Fire' : 'Throw'}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex w-full md:w-auto items-center gap-2">
                      {activeGame.supportsTunnel && (
                        <button
                          type="button"
                          onClick={() => startGame('tunnel', selectedGameMode)}
                          className="inline-flex min-h-[48px] md:min-h-0 flex-1 md:flex-initial items-center justify-center gap-1.5 rounded-lg border border-sky-400/45 bg-sky-500/15 px-3.5 py-2.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Users className="h-4 w-4" />
                          Live Tunnel
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setLauncherStep('choose_level')}
                        className="arcade-btn-primary inline-flex min-h-[48px] md:min-h-0 flex-1 md:flex-initial items-center justify-center gap-2 px-6 py-2.5 text-sm uppercase tracking-wider whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Play className="h-4 w-4 fill-current" />
                        Select Level
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* PAUSED / IN-FULLSCREEN GAME MENU OVERLAY */}
        {gameState === 'PAUSED' && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#040B16]/82 p-6">
            <div className="w-full max-w-sm arcade-panel p-6 text-center space-y-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                  Paused
                </p>
                <h3 className="title-3d-game-sm text-3xl mt-1">Lofi Arena</h3>
              </div>
              <p className="text-xs font-semibold text-slate-300">
                {activeGame.shortLabel} · {activeMap.name}
              </p>
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setGameState('PLAYING')}
                  className="arcade-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Resume
                </button>
                <button
                  type="button"
                  onClick={() => startGame(playMode, selectedGameMode)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restart
                </button>
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  {activeFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                  {activeFullscreen ? 'Window' : 'Fullscreen'}
                </button>
                <button
                  type="button"
                  onClick={() => openGameMapLauncher('choose_game')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-4 py-2.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25 transition-colors cursor-pointer"
                >
                  <Menu className="h-3.5 w-3.5" />
                  Switch Game
                </button>
                <button
                  type="button"
                  onClick={() => setTogglesOpen(true)}
                  className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-bold text-sky-200 hover:border-sky-400 transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400" />
                  Mobile &amp; Control Toggles
                </button>
                <button
                  type="button"
                  onClick={handleExitToLanding}
                  className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-sky-400 hover:text-white transition-colors cursor-pointer"
                >
                  <Home className="h-3.5 w-3.5 text-sky-400" />
                  Return Home
                </button>
              </div>
            </div>
          </div>
        )}

        {/* LEVEL COMPLETE OVERLAY */}
        {gameState === 'LEVEL_COMPLETE' && levelCompleteData && (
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
              if (nId) startGame('solo', selectedGameMode, nId);
            }}
            onRetry={() => startGame('solo', selectedGameMode, levelCompleteData.level.id)}
            onLevelSelect={() => openGameMapLauncher('choose_level')}
          />
        )}

        {/* GAME OVER / RUN SUMMARY OVERLAY */}
        {gameState === 'GAME_OVER' && summary && (
          <ArenaGameOverOverlay
            summary={summary}
            lifeDepleted={lifeDepleted}
            claimStatus={claimStatus}
            levelLabel={activeLevelRef.current?.title}
            saveStatus={saveStatus}
            onRetrySync={onRetrySync}
            onLevelSelect={
              playMode === 'solo' ? () => openGameMapLauncher('choose_level') : undefined
            }
            onClaimSummary={handleClaimSummary}
            onRestart={() => startGame(playMode, summary.gameMode, selectedLevelId)}
            onReturnToMenu={() => openGameMapLauncher('choose_game')}
            onReturnHome={handleExitToLanding}
            onShare={() => onShareRun(summary)}
          />
        )}

        {/* MOBILE IN-GAME CORNER MENU MODAL (Home, Toggles, Color, Fullscreen) */}
        {mobileMenuOpen && isMobileInGame && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#040B16]/85 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm arcade-panel p-4 space-y-3.5 max-h-[90dvh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-sky-400/20 pb-2.5">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                    Menu
                  </p>
                  <h3 className="font-display text-xl text-white leading-tight">
                    {activeGame.shortLabel}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-400 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    if (gameState === 'PAUSED') setGameState('PLAYING');
                  }}
                  className="arcade-btn-primary col-span-2 inline-flex min-h-[48px] items-center justify-center gap-2 text-sm cursor-pointer"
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
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 text-xs font-bold text-sky-200 hover:border-sky-400 cursor-pointer"
                >
                  <SlidersHorizontal className="h-4 w-4 text-sky-400" />
                  Toggles
                </button>
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 text-xs font-bold text-slate-200 hover:border-sky-400 cursor-pointer"
                >
                  {activeFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                  {activeFullscreen ? 'Exit Full' : 'Fullscreen'}
                </button>
                <button
                  type="button"
                  onClick={() => startGame(playMode, selectedGameMode)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 text-xs font-bold text-slate-200 hover:border-sky-400 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  Restart
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openGameMapLauncher('choose_game');
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 text-xs font-bold text-sky-200 cursor-pointer"
                >
                  <Menu className="h-4 w-4" />
                  Games
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void handleExitToLanding();
                  }}
                  className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 text-xs font-bold text-slate-200 hover:border-sky-400 cursor-pointer"
                >
                  <Home className="h-4 w-4 text-sky-400" />
                  Home
                </button>
              </div>

              <div className="space-y-2 border-t border-slate-800 pt-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300 inline-flex items-center gap-1.5">
                  <Palette className="h-3.5 w-3.5 text-sky-400" />
                  Color · {getYetiColorway(selectedColorway).name}
                </span>
                <div className="grid grid-cols-5 gap-2">
                  {YETI_COLORWAYS.map((cw) => (
                    <button
                      key={cw.id}
                      type="button"
                      onClick={() => onChangeColorway(cw.id)}
                      aria-label={`Color ${cw.name}`}
                      className={`h-9 w-full rounded-lg border-2 cursor-pointer ${
                        selectedColorway === cw.id ? 'border-white scale-105' : 'border-slate-700 opacity-85'
                      }`}
                      style={{ backgroundColor: cw.skinHex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {isPortraitBlocked && (
          <MobileRotateOverlay
            gameName={activeGame.name}
            prefs={mobilePrefs}
            showTouchControls={showTouchControls}
            muted={muted}
            onUpdatePrefs={updateMobilePrefs}
            onToggleMute={toggleMute}
            onRotateNow={() => {
              void requestLandscapeOrientation(viewportRef.current);
            }}
            onReturnMenu={() => openGameMapLauncher('choose_game')}
          />
        )}

        <MobileTogglesDrawer
          open={togglesOpen}
          onClose={() => setTogglesOpen(false)}
          prefs={mobilePrefs}
          showTouchControls={showTouchControls}
          muted={muted}
          isFullscreen={activeFullscreen}
          onUpdatePrefs={updateMobilePrefs}
          onToggleMute={toggleMute}
          onToggleFullscreen={toggleFullscreen}
          debugEnabled={debugEnabled}
          debugInfo={debugInfo}
          onToggleDebug={() => setDebugEnabled((enabled) => !enabled)}
        />
      </div>

      {/* Compact Single-Row Arcade Console Bar (Hidden on mobile while in-game) */}
      {!isMobileInGame && (
      <div
        className={`flex flex-wrap items-center justify-between gap-3 arcade-hud px-3.5 py-2 ${
          mobilePrefs.swapHands ? 'flex-row-reverse' : 'flex-row'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          {showTouchControls && !activeFullscreen && !isLandscapeMobile && (
            <div className="flex items-center gap-1.5 select-none touch-none">
              <button
                type="button"
                aria-label="Move Left"
                onPointerDown={(e) => {
                  e.preventDefault();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // noop
                  }
                  touchDirRef.current.dx = -1;
                }}
                onPointerUp={() => (touchDirRef.current.dx = 0)}
                onPointerCancel={() => (touchDirRef.current.dx = 0)}
                onLostPointerCapture={() => (touchDirRef.current.dx = 0)}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-200 active:bg-sky-500 active:text-slate-950 touch-none"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Move Up"
                onPointerDown={(e) => {
                  e.preventDefault();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // noop
                  }
                  touchDirRef.current.dy = -1;
                }}
                onPointerUp={() => (touchDirRef.current.dy = 0)}
                onPointerCancel={() => (touchDirRef.current.dy = 0)}
                onLostPointerCapture={() => (touchDirRef.current.dy = 0)}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-200 active:bg-sky-500 active:text-slate-950 touch-none"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Move Down"
                onPointerDown={(e) => {
                  e.preventDefault();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // noop
                  }
                  touchDirRef.current.dy = 1;
                }}
                onPointerUp={() => (touchDirRef.current.dy = 0)}
                onPointerCancel={() => (touchDirRef.current.dy = 0)}
                onLostPointerCapture={() => (touchDirRef.current.dy = 0)}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-200 active:bg-sky-500 active:text-slate-950 touch-none"
              >
                <ArrowDown className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Move Right"
                onPointerDown={(e) => {
                  e.preventDefault();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // noop
                  }
                  touchDirRef.current.dx = 1;
                }}
                onPointerUp={() => (touchDirRef.current.dx = 0)}
                onPointerCancel={() => (touchDirRef.current.dx = 0)}
                onLostPointerCapture={() => (touchDirRef.current.dx = 0)}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-200 active:bg-sky-500 active:text-slate-950 touch-none"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/90 px-2 py-1">
            {YETI_COLORWAYS.map((cw) => (
              <button
                key={cw.id}
                type="button"
                title={cw.name}
                onClick={() => onChangeColorway(cw.id)}
                className={`h-5 w-5 rounded border transition-transform cursor-pointer ${
                  selectedColorway === cw.id
                    ? 'border-white scale-110'
                    : 'border-slate-700 opacity-75 hover:opacity-100'
                }`}
                style={{ backgroundColor: cw.skinHex }}
              />
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedGameMode === 'frostwell_quest' && (
            <>
              <button
                type="button"
                onClick={() => triggerEmote('wave')}
                disabled={gameState !== 'PLAYING'}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs font-bold text-slate-200 hover:border-sky-400 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Hand className="h-3.5 w-3.5 text-amber-300" />
                Wave <span className="arcade-kbd hidden sm:inline">E</span>
              </button>
              <button
                type="button"
                onClick={() => triggerEmote('dance')}
                disabled={gameState !== 'PLAYING'}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs font-bold text-slate-200 hover:border-sky-400 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Music className="h-3.5 w-3.5 text-cyan-300" />
                Dance <span className="arcade-kbd hidden sm:inline">F</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={triggerDashOrSpecial}
            disabled={
              gameState !== 'PLAYING' ||
              (selectedGameMode === 'frostwell_quest'
                ? !hud.dashReady
                : selectedGameMode === 'shooting'
                ? !hud.novaReady
                : hud.nitroPct < 22)
            }
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-sky-500/45 bg-sky-500/15 px-3 text-xs font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Wind className="h-3.5 w-3.5" />
            {selectedGameMode === 'car_racing'
              ? 'Nitro'
              : selectedGameMode === 'shooting'
              ? 'Nova'
              : 'Dash'}
            <span className="arcade-kbd hidden sm:inline">SPACE</span>
          </button>

          <button
            type="button"
            onClick={triggerHeroSpecial}
            disabled={gameState !== 'PLAYING' || !hud.specialReady}
            title={getRosterCharacter(toRosterCharacterId(characterIdRef.current)).abilities.special.description}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-amber-400/55 bg-amber-500/15 px-3 text-xs font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Zap className="h-3.5 w-3.5" />
            {hud.specialReady
              ? getRosterCharacter(toRosterCharacterId(characterIdRef.current)).abilities.special.name
              : `Special (${hud.specialCdSec}s)`}
            <span className="arcade-kbd hidden sm:inline">Q</span>
          </button>

          {selectedGameMode === 'car_racing' && (
            <button
              type="button"
              onClick={() => triggerThrowOrFire()}
              disabled={gameState !== 'PLAYING' || hud.carMissiles <= 0}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-purple-400/55 bg-purple-500/20 px-3 text-xs font-bold text-purple-200 hover:bg-purple-500/30 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Crosshair className="h-3.5 w-3.5" />
              Missile ({hud.carMissiles})
              <span className="arcade-kbd hidden sm:inline">J</span>
            </button>
          )}

          {selectedGameMode === 'frostwell_quest' && (
            <button
              type="button"
              onClick={triggerMelee}
              disabled={gameState !== 'PLAYING'}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-cyan-500/45 bg-cyan-500/15 px-3 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {hud.activeWeapon === 'ice_axe' ? (
                <>
                  <Axe className="h-3.5 w-3.5" />
                  Cleave
                </>
              ) : hud.activeWeapon === 'frost_spear' ? (
                <>
                  <Swords className="h-3.5 w-3.5" />
                  Thrust
                </>
              ) : (
                <>
                  <Swords className="h-3.5 w-3.5" />
                  Strike
                </>
              )}
              <span className="arcade-kbd hidden sm:inline">K</span>
            </button>
          )}

          {selectedGameMode !== 'car_racing' && (
            <button
              type="button"
              onClick={() => triggerThrowOrFire()}
              disabled={gameState !== 'PLAYING'}
              className="arcade-btn-primary inline-flex h-10 items-center gap-1.5 px-3.5 text-xs disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {selectedGameMode === 'shooting' ? (
                <>
                  <Crosshair className="h-3.5 w-3.5" />
                  Blast
                </>
              ) : hud.activeWeapon === 'ice_axe' ? (
                <>
                  <Axe className="h-3.5 w-3.5" />
                  Hurl Axe
                </>
              ) : hud.activeWeapon === 'frost_spear' ? (
                <>
                  <Swords className="h-3.5 w-3.5" />
                  Hurl Spear
                </>
              ) : (
                <>
                  <Snowflake className="h-3.5 w-3.5" />
                  Throw
                </>
              )}
              <span className="arcade-kbd hidden sm:inline bg-slate-950/80 text-sky-200 border-slate-800">J</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              updateMobilePrefs({ touchControls: showTouchControls ? 'off' : 'on' })
            }
            className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showTouchControls
                ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-400'
            }`}
          >
            <Gamepad2 className="h-3.5 w-3.5" />
            Touch Pad: {showTouchControls ? 'On' : 'Off'}
          </button>

          <button
            type="button"
            onClick={() => setTogglesOpen(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs font-bold text-sky-200 hover:border-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
