import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ChevronLeft,
  Flame,
  Home,
  Maximize2,
  Menu,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import type {
  CharacterId,
  CustomCharacterColors,
  GameModeId,
  GraphicsQualityLevel,
  LevelConfig,
  LevelCompletionMetrics,
  LevelId,
  MapId,
  PlayerProgressDoc,
  RunSummary,
  SaveSyncStatus,
  YetiColorId,
  YetiObject,
} from '../types';
import {
  computeLevelStars,
  getLevelConfig,
  getNextRegularLevelId,
} from '../data/levelConfigs';
import {
  getCharacterStatMultipliers,
  getRosterCharacter,
  toRosterCharacterId,
} from '../data/characterRoster';
import {
  FpsQualityMonitor,
  GRAPHICS_QUALITY_PRESETS,
  createPostPipeline,
  detectSoftwareWebGL,
  type PostPipeline,
} from '../three/graphicsPipeline';
import { GAME_FEEL } from '../three/gameFeel';
import { loadRacingAssetsForTrack, type RacingAssetBundle } from '../racing/racingAssets';
import {
  RACE_TRACK_THEMES,
  buildRaceTrackWorld,
  type BuiltRaceTrack,
  type TrackSample,
} from '../racing/trackBuilder';
import { buildRallyBuggyRig, type RallyBuggyRig } from '../racing/buggyBuilder';
import {
  RacingAudioEngine,
  buildConfettiPool,
  buildInstancedCrowd,
  buildParticlePool,
  buildSnowfallLayers,
  type CrowdSystem,
} from '../racing/crowdAndVfx';
import {
  buildAmbientVillageNpcs,
  type AmbientNpcSystem,
} from '../racing/ambientVillageNpcs';
import { npcDebugStore } from '../lib/npcManager';
import { NpcDebugOverlay } from './NpcDebugOverlay';
import {
  normalizeRaceTrackId,
  toMapId,
  type AiPersonality,
  type MinimapSnapshot,
  type RaceHudSnapshot,
  type RacePhase,
  RaceRunPhase,
  type RaceTrackId,
  type RacerState,
} from '../racing/racingTypes';
import {
  RacingCollisionSolver,
  type VehicleCollisionEvent,
} from '../racing/vehicleCollisions';
import {
  GameDebugOverlay,
  MobileRotateOverlay,
  MobileTogglesDrawer,
  requestLandscapeOrientation,
  useMobileViewportPrefs,
  type GameDebugInfo,
} from './MobilePlayGate';
import { LevelSelectOverlay } from './LevelSelectOverlay';
import { LevelCompleteOverlay } from './LevelCompleteOverlay';
import { SaveStatusBadge } from './SaveStatusBadge';

export interface SnowDrifterRacing3DProps {
  yeti: YetiObject | null;
  playerName: string;
  selectedGameMode: GameModeId;
  onChangeGameMode: (mode: GameModeId) => void;
  selectedMapId: MapId;
  onChangeMapId: (mapId: MapId) => void;
  selectedCharacterId?: CharacterId;
  selectedColorway: YetiColorId;
  customColors?: CustomCharacterColors;
  onChangeColorway: (c: YetiColorId) => void;
  autoLaunchMode: 'launcher' | 'choose_map' | 'tunnel' | null;
  onAutoLaunchHandled: () => void;
  onMintPrompt: () => void;
  onRecordRun: (summary: RunSummary) => Promise<void>;
  onShareRun?: (summary: RunSummary) => void;
  onReturnHome?: () => void;
  onPlayingStateChange?: (playing: boolean) => void;
  progressDoc: PlayerProgressDoc;
  saveStatus: SaveSyncStatus;
  onRetrySync?: () => void;
  onLevelComplete?: (metrics: LevelCompletionMetrics) => Promise<{
    coinsEarned: number;
    unlockedNext: string | null;
    newAchievements?: string[];
  }>;
}

const TRACK_OPTIONS: Array<{ id: RaceTrackId; title: string; subtitle: string; badge: string }> = [
  {
    id: 'glacier_well',
    title: 'Glacier Village',
    subtitle: 'Twilight Blizzard · Wooden Bridge & Giant Tusk Arch',
    badge: 'BLIZZARD',
  },
  {
    id: 'aurora_summit',
    title: 'Aurora Ridge',
    subtitle: 'Northern Lights · Frozen Lake & Rotating Lighthouse',
    badge: 'AURORA',
  },
  {
    id: 'orbital_rift',
    title: 'Orbital Rift',
    subtitle: 'Polar Dawn · Banked Crests & Ruined Watchtower',
    badge: 'DAWN',
  },
];

const RIVAL_ROSTER: Array<{
  name: string;
  characterId: CharacterId;
  colorway: YetiColorId;
  accentHex: string;
  personality: AiPersonality;
  preferredLine: number;
  aggression: number;
  cornerDiscipline: number;
  overtakeBias: number;
  errorRate: number;
  skillOffset: number;
  mass: number;
  bodyScale: number;
}> = [
  {
    name: 'Walrus V8',
    characterId: 'walrus',
    colorway: 'midnight_cyan',
    accentHex: '#14b8a6',
    personality: 'aggressive',
    preferredLine: -2.2,
    aggression: 0.92,
    cornerDiscipline: 0.88,
    overtakeBias: 0.92,
    errorRate: 0.0028,
    skillOffset: 0.045,
    mass: 1360,
    bodyScale: 1.12,
  },
  {
    name: 'Ika Drift',
    characterId: 'ika',
    colorway: 'aurora_violet',
    accentHex: '#c084fc',
    personality: 'drifter',
    preferredLine: 2.6,
    aggression: 0.72,
    cornerDiscipline: 0.96,
    overtakeBias: 0.72,
    errorRate: 0.0022,
    skillOffset: 0.02,
    mass: 860,
    bodyScale: 0.94,
  },
  {
    name: 'NODE-X GT',
    characterId: 'node_x',
    colorway: 'obsidian_stealth',
    accentHex: '#22d3ee',
    personality: 'balanced',
    preferredLine: -0.4,
    aggression: 0.65,
    cornerDiscipline: 1.0,
    overtakeBias: 0.78,
    errorRate: 0.0014,
    skillOffset: 0.032,
    mass: 1040,
    bodyScale: 1.0,
  },
  {
    name: 'Cetus Apex',
    characterId: 'cetus',
    colorway: 'glacier_mint',
    accentHex: '#10b981',
    personality: 'cautious',
    preferredLine: 1.1,
    aggression: 0.42,
    cornerDiscipline: 1.08,
    overtakeBias: 0.55,
    errorRate: 0.001,
    skillOffset: -0.015,
    mass: 830,
    bodyScale: 0.92,
  },
  {
    name: 'Blub Turbo',
    characterId: 'blub',
    colorway: 'sunset_ember',
    accentHex: '#fb923c',
    personality: 'aggressive',
    preferredLine: -3.0,
    aggression: 0.86,
    cornerDiscipline: 0.9,
    overtakeBias: 0.88,
    errorRate: 0.0032,
    skillOffset: 0.008,
    mass: 1180,
    bodyScale: 1.06,
  },
];

const TIRE_MARK_MAX = 140;
const RACING_TUNING_DEFAULTS = {
  ...GAME_FEEL.vehicle,
  ...GAME_FEEL.suspension,
  ...GAME_FEEL.camera,
  ...GAME_FEEL.racingCamera,
};
type RacingTuning = typeof RACING_TUNING_DEFAULTS;
const RACING_TUNING_SLIDERS: Array<{
  key: keyof RacingTuning;
  label: string;
  min: number;
  max: number;
  step: number;
}> = [
  { key: 'engineForce', label: 'Engine force (N)', min: 6000, max: 26000, step: 500 },
  { key: 'aerodynamicDragForce', label: 'Aero drag (v²)', min: 0.6, max: 4.5, step: 0.05 },
  { key: 'packedSnowGrip', label: 'Packed snow grip', min: 4, max: 16, step: 0.25 },
  { key: 'looseSnowGrip', label: 'Loose snow grip', min: 2, max: 10, step: 0.25 },
  { key: 'iceGrip', label: 'Ice grip', min: 0.8, max: 6, step: 0.1 },
  { key: 'offRoadGrip', label: 'Off-road grip', min: 1.2, max: 8, step: 0.2 },
  { key: 'stiffness', label: 'Suspension stiffness', min: 35, max: 180, step: 2 },
  { key: 'damping', label: 'Suspension damping', min: 4, max: 26, step: 0.5 },
  { key: 'followRate', label: 'Camera stiffness', min: 3, max: 18, step: 0.5 },
  { key: 'fovMin', label: 'FOV min', min: 50, max: 72, step: 1 },
  { key: 'fovMax', label: 'FOV max', min: 70, max: 100, step: 1 },
];

const makeTrackSampleScratch = (sample: TrackSample): TrackSample => ({
  ...sample,
  pos: sample.pos.clone(),
  tangent: sample.tangent.clone(),
  right: sample.right.clone(),
  up: sample.up.clone(),
});

export const SnowDrifterRacing3D: React.FC<SnowDrifterRacing3DProps> = ({
  yeti,
  playerName,
  selectedMapId,
  onChangeMapId,
  selectedCharacterId = 'lofi_yeti',
  selectedColorway,
  onAutoLaunchHandled,
  onRecordRun,
  onReturnHome,
  onPlayingStateChange,
  progressDoc,
  saveStatus,
  onRetrySync,
  onLevelComplete,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const activeCharId: CharacterId = yeti?.characterId || selectedCharacterId || 'lofi_yeti';
  const activeRoster = getRosterCharacter(toRosterCharacterId(activeCharId));

  const {
    isPortrait,
    isMobileDevice,
    showTouchControls,
    prefs: mobilePrefs,
    updatePrefs: updateMobilePrefs,
  } = useMobileViewportPrefs();

  const [trackId, setTrackId] = useState<RaceTrackId>(() => normalizeRaceTrackId(selectedMapId));
  const [phase, setPhase] = useState<RacePhase>('LEVEL_SELECT');
  const [selectedLevelId, setSelectedLevelId] = useState<LevelId>('1');
  const [loadingPct, setLoadingPct] = useState(0);
  const [loadingStage, setLoadingStage] = useState('Preparing alpine circuit...');
  const [debugEnabled, setDebugEnabled] = useState(false);
  const [racingTuning, setRacingTuning] = useState<RacingTuning>(() => ({
    ...RACING_TUNING_DEFAULTS,
  }));
  const [damageEnabled, setDamageEnabled] = useState<boolean>(
    GAME_FEEL.collision.damageEnabled
  );
  const damageEnabledRef = useRef(damageEnabled);
  damageEnabledRef.current = damageEnabled;
  const racingTuningRef = useRef(racingTuning);
  racingTuningRef.current = racingTuning;
  const [debugInfo, setDebugInfo] = useState<GameDebugInfo>({
    stage: 'waiting for start',
    fps: 0,
    frameTimeMs: 0,
    physicsStepMs: 0,
    canvasSize: '0 x 0',
    lastError: null,
  });
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [togglesOpen, setTogglesOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [qualityNotice, setQualityNotice] = useState<string | null>(null);
  const [podium, setPodium] = useState<Array<{ place: number; name: string; isPlayer: boolean; time: number; accent: string }>>([]);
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

  const [hud, setHud] = useState<RaceHudSnapshot>({
    phase: 'LEVEL_SELECT',
    place: 1,
    totalRacers: 6,
    lap: 1,
    totalLaps: 3,
    speedKmh: 0,
    nitro: GAME_FEEL.nitro.startMeter,
    drifting: false,
    onIce: false,
    inTunnel: false,
    surface: 'packed',
    shieldSec: 0,
    boostActive: false,
    raceTime: 0,
    countdownStep: 3,
    progressPct: 0,
    zoneBanner: null,
    quality: mobilePrefs.graphicsQuality,
    fps: 60,
    coinsCollected: 0,
    trackName: RACE_TRACK_THEMES[trackId].name,
    isReversed: false,
    isNight: false,
  });

  // Live refs read by 60fps loop (zero React re-render stalls)
  const phaseRef = useRef<RacePhase>('LEVEL_SELECT');
  phaseRef.current = phase;
  const runPhaseRef = useRef<RaceRunPhase | null>(null);
  const sceneInputsRef = useRef({
    activeCharId,
    activeRoster,
    isMobileDevice,
    playerName,
    selectedColorway,
  });
  sceneInputsRef.current = {
    activeCharId,
    activeRoster,
    isMobileDevice,
    playerName,
    selectedColorway,
  };
  const sceneCallbacksRef = useRef({ onLevelComplete, onRecordRun });
  sceneCallbacksRef.current = { onLevelComplete, onRecordRun };
  const activeRaceTrackRef = useRef(trackId);
  const pausedRef = useRef(false);
  pausedRef.current = paused || (isMobileDevice && isPortrait && mobilePrefs.requireLandscape && (phase === 'RACING' || phase === 'COUNTDOWN'));
  const qualityRef = useRef<GraphicsQualityLevel>(mobilePrefs.graphicsQuality);
  qualityRef.current = mobilePrefs.graphicsQuality;
  const activeLevelRef = useRef<LevelConfig>(getLevelConfig('buggy3d', '1'));
  const mutedRef = useRef(false);
  mutedRef.current = muted;
  const keysRef = useRef<Record<string, boolean>>({});
  const touchInputRef = useRef({ steer: 0, gas: false, brake: false, drift: false });
  const minimapRef = useRef<MinimapSnapshot | null>(null);
  const startTriggerRef = useRef<((lvl: LevelConfig, tId: RaceTrackId) => void) | null>(null);
  const skipIntroRef = useRef<() => void>(() => {});
  const audioRef = useRef<RacingAudioEngine | null>(null);
  const updatePrefsRef = useRef(updateMobilePrefs);
  updatePrefsRef.current = updateMobilePrefs;

  useEffect(() => {
    onAutoLaunchHandled();
  }, [onAutoLaunchHandled]);

  useEffect(() => {
    const inPlay = phase === 'INTRO' || phase === 'COUNTDOWN' || phase === 'RACING' || phase === 'FINISH_REPLAY';
    onPlayingStateChange?.(inPlay);
  }, [phase, onPlayingStateChange]);

  useEffect(() => {
    audioRef.current?.setMuted(muted);
  }, [muted]);

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  }, []);

  const triggerNitroBoost = useCallback(() => {
    keysRef.current['__nitro_tap'] = true;
  }, []);

  const launchLevel = useCallback(
    (levelId: LevelId, overrideTrack?: RaceTrackId) => {
      audioRef.current?.unlock();
      if (isMobileDevice) requestLandscapeOrientation(containerRef.current);
      const lvl = getLevelConfig('buggy3d', levelId);
      const chosenTrack = normalizeRaceTrackId(overrideTrack ?? lvl.raceTrackKey ?? trackId);
      activeRaceTrackRef.current = chosenTrack;
      activeLevelRef.current = lvl;
      setTrackId(chosenTrack);
      setSelectedLevelId(levelId);
      setLevelCompleteData(null);
      setPaused(false);
      runPhaseRef.current = null;
      setPhase('LOADING');
      setLoadingPct(5);
      setLoadingStage(`Loading ${RACE_TRACK_THEMES[chosenTrack].name}...`);
      setDebugInfo((prev) => ({
        ...prev,
        stage: `loading ${RACE_TRACK_THEMES[chosenTrack].name}`,
        lastError: null,
      }));
      startTriggerRef.current?.(lvl, chosenTrack);
    },
    [isMobileDevice, trackId]
  );

  const skipIntro = useCallback(() => {
    if (phaseRef.current === 'INTRO') {
      skipIntroRef.current();
    }
  }, []);

  // Keyboard listeners (WASD / Arrows / Shift drift / Space nitro / Enter skip intro / P pause)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        if (phaseRef.current !== 'LEVEL_SELECT' && phaseRef.current !== 'RESULTS') {
          e.preventDefault();
        }
      }
      keysRef.current[k] = true;
      if (k === 'enter' || k === ' ') {
        if (phaseRef.current === 'INTRO') {
          skipIntro();
        }
      }
      if (k === 'p' || k === 'escape') {
        if (phaseRef.current === 'RACING' || phaseRef.current === 'COUNTDOWN') {
          setPaused((prev) => !prev);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.key.toLowerCase()] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [skipIntro]);

  // Draw circular top-left radar minimap cleanly at ~15Hz
  const drawMinimap = useCallback(() => {
    const canvas = minimapCanvasRef.current;
    const data = minimapRef.current;
    if (!canvas || !data || data.outline.length < 3) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Compute bounds
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of data.outline) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const span = Math.max(maxX - minX, maxZ - minZ, 1);
    const pad = 16;
    const scale = (w - pad * 2) / span;
    const tx = (x: number) => pad + (x - minX) * scale + ((w - pad * 2) - (maxX - minX) * scale) / 2;
    const tz = (z: number) => pad + (z - minZ) * scale + ((h - pad * 2) - (maxZ - minZ) * scale) / 2;

    // Radar backdrop
    ctx.fillStyle = 'rgba(7, 16, 30, 0.84)';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2);
    ctx.fill();

    // Track loop outline
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    data.outline.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(tx(pt.x), tz(pt.z));
      else ctx.lineTo(tx(pt.x), tz(pt.z));
    });
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Pickup diamonds
    for (const pu of data.pickups) {
      ctx.fillStyle = pu.kind === 'nitro' ? '#22d3ee' : pu.kind === 'shield' ? '#c084fc' : '#facc15';
      ctx.beginPath();
      ctx.arc(tx(pu.x), tz(pu.z), 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Racer dots (player always on top)
    for (const r of data.racers) {
      if (r.isPlayer) continue;
      ctx.fillStyle = r.color;
      ctx.beginPath();
      ctx.arc(tx(r.x), tz(r.z), 3.3, 0, Math.PI * 2);
      ctx.fill();
    }
    const me = data.racers.find((r) => r.isPlayer);
    if (me) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tx(me.x), tz(me.z), 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }, []);

  // Main Three.js Racing Engine Lifecycle
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const setupIsMobile = sceneInputsRef.current.isMobileDevice;
    const isSoftGl = detectSoftwareWebGL();
    const audio = new RacingAudioEngine();
    audioRef.current = audio;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    const initPreset = GRAPHICS_QUALITY_PRESETS[qualityRef.current];
    const pixelRatioCap = setupIsMobile
      ? GAME_FEEL.performance.mobilePixelRatioCap
      : GAME_FEEL.performance.desktopPixelRatioCap;
    renderer.setPixelRatio(
      isSoftGl
        ? 1
        : Math.min(window.devicePixelRatio || 1, initPreset.pixelRatioCap, pixelRatioCap)
    );
    renderer.shadowMap.enabled = !isSoftGl && initPreset.shadows;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const initialWidth = Math.max(1, container.clientWidth || 960);
    const initialHeight = Math.max(1, container.clientHeight || 540);
    if (container.clientWidth === 0 || container.clientHeight === 0) {
      console.warn('[SnowDrifterRacing] Canvas container has zero layout size; resizing after layout.');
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

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c1728');
    scene.fog = new THREE.FogExp2('#16243a', 0.0029);

    const camera = new THREE.PerspectiveCamera(
      58,
      (container.clientWidth || 960) / (container.clientHeight || 540),
      0.4,
      920
    );
    camera.position.set(0, 18, 28);

    const hemiLight = new THREE.HemisphereLight('#7ea8d8', '#1a2436', 0.92);
    scene.add(hemiLight);
    const sunLight = new THREE.DirectionalLight('#c9ddff', 1.55);
    sunLight.position.set(140, 120, -120);
    sunLight.castShadow = !isSoftGl && initPreset.shadows;
    sunLight.shadow.mapSize.set(setupIsMobile ? 512 : 1024, setupIsMobile ? 512 : 1024);
    sunLight.shadow.camera.near = 20;
    sunLight.shadow.camera.far = 420;
    sunLight.shadow.camera.left = -160;
    sunLight.shadow.camera.right = 160;
    sunLight.shadow.camera.top = 160;
    sunLight.shadow.camera.bottom = -160;
    sunLight.shadow.bias = -0.0006;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#f59e0b', 0.72);
    rimLight.position.set(-110, 45, 110);
    scene.add(rimLight);

    // Post-processing (bloom + subtle vignette + menu film grain) gated on HIGH & hardware WebGL
    const post: PostPipeline | null = isSoftGl
      ? null
      : createPostPipeline(
          renderer,
          scene,
          camera,
          container.clientWidth || 960,
          container.clientHeight || 540
        );
    const fpsMonitor = new FpsQualityMonitor();

    // Soft feathered tire track decals (never hard-edged floating black rectangles)
    const tireMarkGeo = new THREE.PlaneGeometry(0.68, 1.55);
    tireMarkGeo.rotateX(-Math.PI / 2);
    const tmCanvas = document.createElement('canvas');
    tmCanvas.width = 32;
    tmCanvas.height = 64;
    const tmCtx = tmCanvas.getContext('2d')!;
    const tmGrad = tmCtx.createLinearGradient(0, 0, 32, 0);
    tmGrad.addColorStop(0, 'rgba(30, 41, 59, 0)');
    tmGrad.addColorStop(0.28, 'rgba(30, 41, 59, 0.55)');
    tmGrad.addColorStop(0.72, 'rgba(30, 41, 59, 0.55)');
    tmGrad.addColorStop(1, 'rgba(30, 41, 59, 0)');
    tmCtx.fillStyle = tmGrad;
    tmCtx.fillRect(0, 0, 32, 64);
    const tmMask = tmCtx.createLinearGradient(0, 0, 0, 64);
    tmMask.addColorStop(0, 'rgba(0,0,0,0)');
    tmMask.addColorStop(0.2, 'rgba(0,0,0,1)');
    tmMask.addColorStop(0.8, 'rgba(0,0,0,1)');
    tmMask.addColorStop(1, 'rgba(0,0,0,0)');
    tmCtx.globalCompositeOperation = 'destination-in';
    tmCtx.fillStyle = tmMask;
    tmCtx.fillRect(0, 0, 32, 64);
    const tireMarkTex = new THREE.CanvasTexture(tmCanvas);
    const tireMarkMat = new THREE.MeshBasicMaterial({
      map: tireMarkTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const tireMarks = new THREE.InstancedMesh(tireMarkGeo, tireMarkMat, TIRE_MARK_MAX);
    tireMarks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    tireMarks.frustumCulled = false;
    const tmDummy = new THREE.Object3D();
    for (let i = 0; i < TIRE_MARK_MAX; i++) {
      tmDummy.position.set(0, -999, 0);
      tmDummy.scale.setScalar(0.01);
      tmDummy.updateMatrix();
      tireMarks.setMatrixAt(i, tmDummy.matrix);
    }
    tireMarks.instanceMatrix.needsUpdate = true;
    scene.add(tireMarks);
    let tireCursor = 0;
    let tireAccum = 0;

    // Wheel spray + fireworks + finish confetti pools
    const spray = buildParticlePool(setupIsMobile ? 220 : 360);
    scene.add(spray.points);
    const wheelSpray = buildParticlePool(setupIsMobile ? 180 : 420);
    scene.add(wheelSpray.points);
    const confetti = buildConfettiPool(setupIsMobile ? 90 : 220);
    scene.add(confetti.mesh);
    const rivalFocusPool: THREE.Vector3[] = Array.from({ length: 8 }, () => new THREE.Vector3());
    const rivalFocusPositions: THREE.Vector3[] = [];
    let lastPlayerPlace = 1;
    let crowdOvertakeCooldown = 0;

    // Live track / crowd / snowfall / buggy state
    let currentAssets: RacingAssetBundle | null = null;
    let currentTrack: BuiltRaceTrack | null = null;
    let currentCrowd: CrowdSystem | null = null;
    let currentAmbientNpcs: AmbientNpcSystem | null = null;
    let npcDebugFrameCount = 0;
    let currentSnow: ReturnType<typeof buildSnowfallLayers> | null = null;
    let racers: RacerState[] = [];
    const buggyRigs = new Map<string, RallyBuggyRig>();
    const racerOrientations = new Map<string, THREE.Quaternion>();
    const racerTrackSamples = new Map<string, TrackSample>();
    const racerPoseSamples = new Map<string, TrackSample>();
    const racerWheelSamples = new Map<string, TrackSample[]>();
    const suspensionStates = new Map<
      string,
      Array<{ travel: number; velocity: number; groundY: number }>
    >();
    const wheelGroundTargets: THREE.Object3D[] = [];
    let cameraTrackSample: TrackSample | null = null;
    let introTimer = 0;
    let countdownTimer = 3.2;
    let lastBeepStep = 4;
    let raceElapsed = 0;
    let nitroBufferSeconds = 0;
    let replayTimer = 0;
    let fireworkTimer = 0;
    let coinsCollected = 0;
    let totalLaps = 3;
    let camShake = 0;
    let zoneBanner: string | null = null;
    let zoneBannerTimer = 0;
    let lastZoneIdx = -1;
    let timeAttackLeftSec: number | null = null;
    let windGustTimer = 0;
    let windActive = false;
    let windDir = 1;
    const eliminatedIds = new Set<string>();
    let lastEliminatedLap = 0;
    let hazardCooldown = 0;
    let shortcutCooldown = 0;
    const collisionSolver = new RacingCollisionSolver();
    const collisionEvents: VehicleCollisionEvent[] = [];
    let disposed = false;
    let introSafetyTimer = 0;
    let qualityNoticeTimer = 0;
    const introDuration = 4.8;

    const cleanupWorld = () => {
      collisionSolver.clearObstacles();
      if (currentTrack) {
        scene.remove(currentTrack.group);
        currentTrack.dispose();
        currentTrack = null;
      }
      if (currentCrowd) {
        scene.remove(currentCrowd.group);
        currentCrowd.dispose();
        currentCrowd = null;
      }
      if (currentAmbientNpcs) {
        scene.remove(currentAmbientNpcs.group);
        currentAmbientNpcs.dispose();
        currentAmbientNpcs = null;
      }
      if (currentSnow) {
        scene.remove(currentSnow.group);
        currentSnow.dispose();
        currentSnow = null;
      }
      buggyRigs.forEach((rig) => {
        scene.remove(rig.root);
        rig.dispose();
      });
      buggyRigs.clear();
      racerOrientations.clear();
      racerTrackSamples.clear();
      racerPoseSamples.clear();
      racerWheelSamples.clear();
      suspensionStates.clear();
      previousRacerPose.clear();
      wheelGroundTargets.length = 0;
      cameraTrackSample = null;
      if (currentAssets) {
        currentAssets.dispose();
        currentAssets = null;
      }
      for (let i = 0; i < TIRE_MARK_MAX; i++) {
        tmDummy.position.set(0, -999, 0);
        tmDummy.scale.setScalar(0.01);
        tmDummy.updateMatrix();
        tireMarks.setMatrixAt(i, tmDummy.matrix);
      }
      tireMarks.instanceMatrix.needsUpdate = true;
    };

    const transitionRunPhase = (next: RaceRunPhase) => {
      const current = runPhaseRef.current;
      const valid =
        (current === null && next === RaceRunPhase.Intro) ||
        (current === RaceRunPhase.Intro && next === RaceRunPhase.Countdown) ||
        (current === RaceRunPhase.Countdown && next === RaceRunPhase.Racing) ||
        (current === RaceRunPhase.Racing && next === RaceRunPhase.Finishing) ||
        (current === RaceRunPhase.Finishing && next === RaceRunPhase.Results);
      if (!valid) return false;

      runPhaseRef.current = next;
      const uiPhase: Record<RaceRunPhase, RacePhase> = {
        [RaceRunPhase.Intro]: 'INTRO',
        [RaceRunPhase.Countdown]: 'COUNTDOWN',
        [RaceRunPhase.Racing]: 'RACING',
        [RaceRunPhase.Finishing]: 'FINISH_REPLAY',
        [RaceRunPhase.Results]: 'RESULTS',
      };
      phaseRef.current = uiPhase[next];
      setPhase(uiPhase[next]);
      return true;
    };

    const transitionToCountdown = () => {
      if (disposed || runPhaseRef.current !== RaceRunPhase.Intro) return;
      window.clearTimeout(introSafetyTimer);
      console.log('[SnowDrifterRacing] intro finished');
      if (!transitionRunPhase(RaceRunPhase.Countdown)) return;
      countdownTimer = 3.2;
      setDebugInfo((prev) => ({ ...prev, stage: 'countdown started' }));
      console.log('[SnowDrifterRacing] countdown started');
    };
    skipIntroRef.current = transitionToCountdown;

    const loadAndStart = async (lvl: LevelConfig, chosenTrack: RaceTrackId) => {
      try {
        runPhaseRef.current = null;
        cleanupWorld();
        const {
          activeCharId,
          activeRoster,
          isMobileDevice: isMobile,
          playerName,
          selectedColorway,
        } = sceneInputsRef.current;
        const levelNum = lvl.order || 1;
        const isReversed = Boolean(
          lvl.isReversedTrack || (levelNum >= 4 && levelNum % 2 === 0 && !lvl.raceTrackKey)
        );
        const isNight = Boolean(
          lvl.isNightLevel || lvl.theme?.isNight || lvl.signatureMechanic === 'night_visibility'
        );
        totalLaps = lvl.kind === 'bonus' ? 2 : Math.min(4, Math.max(2, lvl.laps ?? 3));
        timeAttackLeftSec = lvl.objectiveType === 'time_attack' ? Math.max(38, 62 - levelNum * 1.6) : null;
        windGustTimer = 4.5;
        windActive = false;
        windDir = levelNum % 2 === 0 ? -1 : 1;
        eliminatedIds.clear();
        lastEliminatedLap = 0;
        hazardCooldown = 0;
        shortcutCooldown = 0;

        const assets = await loadRacingAssetsForTrack(
          chosenTrack,
          renderer.capabilities.getMaxAnisotropy(),
          (pct, stage) => {
            if (disposed) return;
            setLoadingPct(pct);
            setLoadingStage(stage);
          }
        );
        if (disposed) {
          assets.dispose();
          return;
        }
        currentAssets = assets;
        console.info('[SnowDrifterRacing] assets loaded');
        setDebugInfo((prev) => ({ ...prev, stage: 'assets loaded' }));

        const built = buildRaceTrackWorld(chosenTrack, assets, {
          isReversed,
          isNight,
          quality: qualityRef.current,
        });
        currentTrack = built;
        collisionSolver.indexObstacles(built.obstacles, GAME_FEEL.collision.cellSize);
        wheelGroundTargets.push(built.roadMesh, built.terrainMesh);
        cameraTrackSample = makeTrackSampleScratch(built.samples[0]);
        scene.add(built.group);
        scene.background = assets.skyMap;
        scene.environment = assets.skyMap;
        const fogHex = lvl.theme?.fogHex || built.theme.fogColor;
        const fogDensity =
          lvl.signatureMechanic === 'night_visibility'
            ? Math.max(built.theme.fogDensity, 0.0095)
            : built.theme.fogDensity;
        scene.fog = new THREE.FogExp2(fogHex, fogDensity);

        hemiLight.color.set(built.theme.ambientSky);
        hemiLight.groundColor.set(built.theme.ambientGround);
        hemiLight.intensity = built.theme.ambientIntensity;
        sunLight.color.set(built.theme.sunColor);
        sunLight.intensity = built.theme.sunIntensity;
        sunLight.position.set(...built.theme.sunPos);
        rimLight.color.set(built.theme.rimColor);
        rimLight.intensity = built.theme.rimIntensity;

        const maxCrowd = isMobile ? 96 : qualityRef.current === 'high' ? 320 : 200;
        currentCrowd = buildInstancedCrowd(built.crowdAnchors, maxCrowd, {
          isMobile,
          castShadows: false,
        });
        scene.add(currentCrowd.group);

        // Friendly ambient village NPCs around the Start/Finish bonfire & pit stand
        const sp0 = built.samples[0];
        const groundRay = new THREE.Raycaster();
        const groundDown = new THREE.Vector3(0, -1, 0);
        const groundAt = (x: number, z: number, fallbackY: number): number => {
          groundRay.set(new THREE.Vector3(x, fallbackY + 40, z), groundDown);
          const hits = groundRay.intersectObject(built.terrainMesh, false);
          return hits.length > 0 ? hits[0].point.y : fallbackY;
        };
        const mkPt = (rightOff: number, tangOff: number) => {
          const p = sp0.pos
            .clone()
            .addScaledVector(sp0.right, rightOff)
            .addScaledVector(sp0.tangent, tangOff);
          p.y = groundAt(p.x, p.z, sp0.pos.y);
          return p;
        };
        const bonfirePt = mkPt(-18, -8);
        const villagePlacements = [
          {
            id: 'vill_guide',
            role: 'guide' as const,
            activity: 'wave' as const,
            position: mkPt(-12.5, 4),
            lookTarget: sp0.pos.clone(),
            colorHex: '#38bdf8',
            hatHex: '#facc15',
            kind: 'hint' as const,
            lines: [
              'Drift corners to charge Nitro!',
              'Watch tire ruts for best grip!',
            ],
          },
          {
            id: 'vill_objective',
            role: 'scout' as const,
            activity: 'cheer' as const,
            position: mkPt(12.5, 3),
            lookTarget: sp0.pos.clone(),
            colorHex: '#f59e0b',
            hatHex: '#fde047',
            kind: 'objective' as const,
            lines: [
              'Hit 3 Boost Pads for bonus style!',
              'Beat the pack without barriers!',
            ],
          },
          {
            id: 'vill_mechanic',
            role: 'mechanic' as const,
            activity: 'work' as const,
            position: mkPt(-13.8, -4.5),
            lookTarget: sp0.pos.clone(),
            colorHex: '#fb923c',
            hatHex: '#334155',
            kind: 'ambient' as const,
            lines: ['Checking snow tires!', 'Nitro valves are green!'],
          },
          {
            id: 'vill_sitter_1',
            role: 'elder' as const,
            activity: 'sit' as const,
            position: mkPt(-15.2, -9.2),
            lookTarget: bonfirePt,
            colorHex: '#a78bfa',
            hatHex: '#f43f5e',
            kind: 'ambient' as const,
            lines: ['Cozy fire tonight!', 'Remember the old hairpin!'],
          },
          {
            id: 'vill_sitter_2',
            role: 'villager' as const,
            activity: 'sit' as const,
            position: mkPt(-20.4, -6.4),
            lookTarget: bonfirePt,
            colorHex: '#34d399',
            hatHex: '#e2e8f0',
            kind: 'ambient' as const,
            lines: ['Warm hands, fast laps!'],
          },
          {
            id: 'vill_walker_1',
            role: 'villager' as const,
            activity: 'walk' as const,
            position: mkPt(-14, 9),
            route: [mkPt(-14, 9), mkPt(-16.5, 19), mkPt(-14.2, 26), mkPt(-13, 12)],
            colorHex: '#f472b6',
            hatHex: '#0ea5e9',
            kind: 'ambient' as const,
            lines: ['Go Yeti Racer!', 'What a turn!'],
          },
          {
            id: 'vill_walker_2',
            role: 'villager' as const,
            activity: 'walk' as const,
            position: mkPt(14.5, -2),
            route: [mkPt(14.5, -2), mkPt(15.5, 12), mkPt(13.8, 22), mkPt(13.8, 6)],
            colorHex: '#60a5fa',
            hatHex: '#fbbf24',
            kind: 'ambient' as const,
            lines: ['Clear skies on the ridge!'],
          },
        ];
        currentAmbientNpcs = buildAmbientVillageNpcs(
          isMobile ? villagePlacements.slice(0, 5) : villagePlacements,
          { isMobile, scale: 1.0 }
        );
        scene.add(currentAmbientNpcs.group);

        const snowScale = built.theme.snowfallRate * (isMobile ? 0.5 : 1.0);
        currentSnow = buildSnowfallLayers(
          Math.round(650 * snowScale),
          Math.round(450 * snowScale),
          built.theme.snowWind[0],
          built.theme.snowWind[1]
        );
        scene.add(currentSnow.group);

        // Build starting grid racers (Player + 5 AI rivals scaling with level difficulty)
        const charMults = getCharacterStatMultipliers(activeCharId);
        const skillBase = 0.8 + Math.min(0.24, (levelNum - 1) * GAME_FEEL.ai.levelSkillStep);
        const errorLevelScale = Math.max(0.35, 1 - (levelNum - 1) * GAME_FEEL.ai.levelErrorDecay);
        const gridSpecs = [
          {
            id: 'player',
            name: playerName || activeRoster.name,
            isPlayer: true,
            characterId: activeCharId,
            colorway: selectedColorway,
            accentHex: activeRoster.colors.accentHex,
            skill: charMults.speedMult,
            personality: 'balanced' as AiPersonality,
            preferredLine: 0,
            aggression: 0.5,
            cornerDiscipline: 1,
            overtakeBias: 0.5,
            errorRate: 0,
            mass: GAME_FEEL.vehicle.vehicleMassKg,
            bodyScale: 1.0,
          },
          ...RIVAL_ROSTER.map((r, idx) => ({
            id: `ai_${idx}`,
            name: lvl.kind === 'boss' && idx === 0 && lvl.boss ? lvl.boss.name : r.name,
            isPlayer: false,
            characterId: r.characterId,
            colorway: r.colorway,
            accentHex: lvl.kind === 'boss' && idx === 0 && lvl.boss ? lvl.boss.accentHex : r.accentHex,
            skill:
              lvl.kind === 'boss' && idx === 0
                ? Math.min(1.14, skillBase + 0.085)
                : Math.min(1.1, skillBase + r.skillOffset + idx * 0.008),
            personality: lvl.kind === 'boss' && idx === 0 ? ('aggressive' as AiPersonality) : r.personality,
            preferredLine: r.preferredLine,
            aggression: lvl.kind === 'boss' && idx === 0 ? 0.98 : r.aggression,
            cornerDiscipline: r.cornerDiscipline,
            overtakeBias: r.overtakeBias,
            errorRate: r.errorRate * errorLevelScale,
            mass: lvl.kind === 'boss' && idx === 0 ? 1420 : r.mass,
            bodyScale: lvl.kind === 'boss' && idx === 0 ? 1.16 : r.bodyScale,
          })),
        ];

        racers = gridSpecs.map((spec, idx) => {
          const row = Math.floor(idx / 2);
          const col = idx % 2 === 0 ? -3.4 : 3.4;
          const sInit =
            ((built.totalLength - GAME_FEEL.race.gridStartOffset - row * 6.5) %
              built.totalLength +
              built.totalLength) %
            built.totalLength;
          const sp = built.sampleAtS(sInit);
          const rig = buildRallyBuggyRig({
            characterId: spec.characterId,
            colorway: spec.colorway,
            accentHex: spec.accentHex,
            isPlayer: spec.isPlayer,
            displayName: spec.isPlayer ? undefined : spec.name,
            personalityLabel: spec.isPlayer ? undefined : spec.personality,
            bodyScale: spec.bodyScale,
            enableVolumetrics: !isMobile && qualityRef.current !== 'low',
            furMap: assets.furMap,
          });
          scene.add(rig.root);
          buggyRigs.set(spec.id, rig);
          const wx = sp.pos.x + sp.right.x * col;
          const wy = sp.pos.y;
          const wz = sp.pos.z + sp.right.z * col;
          return {
            id: spec.id,
            name: spec.name,
            isPlayer: spec.isPlayer,
            characterId: spec.characterId,
            colorway: spec.colorway,
            accentHex: spec.accentHex,
            s: sInit,
            lateral: col,
            yOffset: 0,
            vy: 0,
            vx: 0,
            vz: 0,
            speed: 0,
            latVel: 0,
            heading: Math.atan2(sp.tangent.x, sp.tangent.z),
            yawRate: 0,
            forwardAccel: 0,
            latAccel: 0,
            driftAngle: 0,
            drifting: false,
            airborne: false,
            prevGroundY: wy,
            bounceVel: 0,
            surface: 'packed',
            steerInput: 0,
            pitch: 0,
            roll: 0,
            suspensionBounce: 0,
            onIce: false,
            onBridge: false,
            inTunnel: false,
            lap: 1,
            lapsCompleted: 0,
            nextCheckpointIndex: 0,
            hasStartedLap: false,
            totalProgress: sInit - built.totalLength,
            finished: false,
            finishTime: 0,
            place: idx + 1,
            nitro: GAME_FEEL.nitro.startMeter,
            nitroCooldown: 0,
            nitroActive: false,
            boostIntensity: 0,
            slipstreaming: false,
            nearMissCooldown: 0,
            boostTimer: 0,
            shieldTimer: 0,
            magnetTimer: 0,
            hitFlash: 0,
            mass: spec.mass,
            bodyScale: spec.bodyScale,
            length: 4.15 * spec.bodyScale,
            width: 2.35 * spec.bodyScale,
            health: 100,
            maxHealth: 100,
            jiggleAmp: 0,
            jigglePhase: 0,
            gripPenaltyTimer: 0,
            collisionEmote: null,
            collisionEmoteTimer: 0,
            aiShoveTimer: 0,
            aiAvoidLatOffset: 0,
            aiAvoidTimer: 0,
            lastImpactCooldown: 0,
            aiPersonality: spec.personality,
            aiBaseSkill: spec.skill,
            aiPreferredLine: spec.preferredLine,
            aiAggression: spec.aggression,
            aiCornerDiscipline: spec.cornerDiscipline,
            aiOvertakeBias: spec.overtakeBias,
            aiErrorRate: spec.errorRate,
            aiErrorTimer: 0,
            aiErrorSteer: 0,
            aiErrorThrottle: 1,
            aiPassSide: 0,
            aiPassTimer: 0,
            aiFinishEmote: null,
            wx,
            wy,
            wz,
          };
        });
        lastPlayerPlace = 1;
        for (const racer of racers) {
          racerTrackSamples.set(racer.id, makeTrackSampleScratch(built.samples[0]));
          racerPoseSamples.set(racer.id, makeTrackSampleScratch(built.samples[0]));
          racerWheelSamples.set(
            racer.id,
            Array.from({ length: 4 }, () => makeTrackSampleScratch(built.samples[0]))
          );
          racerOrientations.set(
            racer.id,
            new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), racer.heading)
          );
          suspensionStates.set(
            racer.id,
            Array.from({ length: 4 }, () => ({
              travel: 0,
              velocity: 0,
              groundY: racer.wy,
            }))
          );
        }

        console.info('[SnowDrifterRacing] scene built');
        setDebugInfo((prev) => ({ ...prev, stage: 'scene built' }));
        introTimer = introDuration;
        countdownTimer = 3.2;
        lastBeepStep = 4;
        raceElapsed = 0;
        replayTimer = 0;
        fireworkTimer = 0;
        coinsCollected = 0;
        lastZoneIdx = -1;
        zoneBanner = `${built.theme.name}${isReversed ? ' (Reversed)' : ''}`;
        zoneBannerTimer = 2.8;
        // Initialize camera cleanly on the starting grid (no stale lerp from previous track)
        const startPlayer = racers[0];
        if (startPlayer) {
          const sp0 = built.sampleAtS(startPlayer.s);
          camPos.set(
            startPlayer.wx - sp0.tangent.x * 8,
            startPlayer.wy + 4.5,
            startPlayer.wz - sp0.tangent.z * 8
          );
          camLook.set(
            startPlayer.wx + sp0.tangent.x * 12,
            startPlayer.wy + 1.5,
            startPlayer.wz + sp0.tangent.z * 12
          );
          camera.position.copy(camPos);
          camera.lookAt(camLook);
          previousCameraPosition.copy(camPos);
          currentCameraPosition.copy(camPos);
          previousCameraQuaternion.copy(camera.quaternion);
          currentCameraQuaternion.copy(camera.quaternion);
          previousCameraFov = racingTuningRef.current.fovMin;
          currentCameraFov = racingTuningRef.current.fovMin;
        }

        transitionRunPhase(RaceRunPhase.Intro);
        console.info('[SnowDrifterRacing] intro started');
        setDebugInfo((prev) => ({ ...prev, stage: 'intro started' }));
        introSafetyTimer = window.setTimeout(transitionToCountdown, 6000);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error('[SnowDrifterRacing] Failed to load track:', err);
        setDebugInfo((prev) => ({ ...prev, stage: 'loading failed', lastError: message }));
        setLoadingStage('Error loading assets — returning to menu');
        runPhaseRef.current = null;
        phaseRef.current = 'LEVEL_SELECT';
        setPhase('LEVEL_SELECT');
      }
    };

    startTriggerRef.current = (lvl, chosenTrack) => {
      void loadAndStart(lvl, chosenTrack);
    };

    const finishRaceAndSave = async () => {
      const { onLevelComplete, onRecordRun } = sceneCallbacksRef.current;
      const completedTrackId = activeRaceTrackRef.current;
      const player = racers.find((r) => r.isPlayer);
      if (!player) return;
      const sorted = [...racers].sort((a, b) => a.place - b.place);
      setPodium(
        sorted.slice(0, 3).map((r) => ({
          place: r.place,
          name: r.name,
          isPlayer: r.isPlayer,
          time: r.finishTime || raceElapsed,
          accent: r.accentHex,
        }))
      );

      const lvl = activeLevelRef.current;
      const score = Math.round(
        Math.max(400, (7 - player.place) * 650 + coinsCollected * 120 + Math.max(0, 120 - raceElapsed) * 18)
      );
      const hpPct = Math.max(40, Math.min(100, Math.round(100 - (player.place - 1) * 10)));
      const stars = Math.max(
        1,
        Math.min(
          3,
          computeLevelStars(lvl, {
            cleared: true,
            timeSec: raceElapsed,
            hpPct,
            collectiblesFound: coinsCollected,
            collectiblesTotal: 5,
          })
        )
      ) as 1 | 2 | 3;

      let coinsEarned = lvl.reward.coins || 40;
      let unlockedNext: string | null = null;
      if (onLevelComplete) {
        const res = await onLevelComplete({
          game: 'buggy3d',
          level: lvl.id,
          cleared: true,
          score,
          timeSec: raceElapsed,
          hpPct,
          collectiblesFound: coinsCollected,
          collectiblesTotal: 5,
          stars,
          coinsEarned,
          mapId: toMapId(completedTrackId),
          playerName: player.name,
        });
        if (disposed) return;
        coinsEarned = res.coinsEarned;
        unlockedNext = res.unlockedNext;
      }

      setLevelCompleteData({
        level: lvl,
        stars,
        score,
        timeSeconds: Math.round(raceElapsed * 10) / 10,
        healthLeftPct: hpPct,
        collectiblesFound: coinsCollected,
        collectiblesTarget: 5,
        coinsEarned,
        unlockedNext,
      });

      void onRecordRun({
        score,
        wellDrops: Math.max(2, coinsCollected),
        frostGems: Math.max(1, 4 - Math.min(3, player.place - 1)),
        knockouts: Math.max(0, 6 - player.place),
        survivalSeconds: Math.round(raceElapsed),
        mode: 'solo',
        gameMode: 'car_racing',
        mapId: toMapId(completedTrackId),
        hitsLanded: 0,
        cratesSmashed: 0,
        wellBanks: 0,
        tasksDone: player.place <= 3 ? 1 : 0,
        rank: player.place,
        totalContenders: racers.length,
        xpEarned: Math.round(score * 0.08),
        extraStatLabel: 'Finish Place',
        extraStatValue: `P${player.place}/${racers.length}`,
      });
    };

    const timer = new THREE.Timer();
    timer.connect(document);
    let frameId = 0;
    let hasLoggedFirstFrame = false;
    let debugFrameCount = 0;
    let debugLastFpsAt = performance.now();
    let initialResizeFrame = 0;
    let hudAccum = 0;
    let physicsAccumulator = 0;
    let debugFrameTimeTotal = 0;
    let debugPhysicsTimeTotal = 0;
    let debugMetricFrames = 0;
    let lastFrameStartedAt = performance.now();
    let smoothedThrottle = 0;
    let smoothedSteer = 0;
    const tmpVec = new THREE.Vector3();
    const tmpLook = new THREE.Vector3();
    const tmpNormal = new THREE.Vector3();
    const diagA = new THREE.Vector3();
    const diagB = new THREE.Vector3();
    const velocityForward = new THREE.Vector3();
    const worldUp = new THREE.Vector3(0, 1, 0);
    const surfaceNormal = new THREE.Vector3(0, 1, 0);
    const surfaceRight = new THREE.Vector3(1, 0, 0);
    const surfaceForward = new THREE.Vector3(0, 0, 1);
    const terrainBasis = new THREE.Matrix4();
    const targetBodyQuaternion = new THREE.Quaternion();
    const tmQuat = new THREE.Quaternion();
    const tmBasis = new THREE.Matrix4();
    const tmForward = new THREE.Vector3();
    const tmRight = new THREE.Vector3();
    const wheelRaycaster = new THREE.Raycaster();
    const wheelRayOrigin = new THREE.Vector3();
    const wheelRayDown = new THREE.Vector3(0, -1, 0);
    const wheelRayHits: THREE.Intersection[] = [];
    const wheelWorldPos: THREE.Vector3[] = [
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
    ];
    const wheelOffsets: Array<[number, number]> = [
      [-1.12, 1.18], // FL (car right-handed localX = left+, localX- = right)
      [1.12, 1.18],  // FR
      [-1.18, -1.16],// RL
      [1.18, -1.16], // RR
    ];
    const camPos = new THREE.Vector3(0, 18, 28);
    const camLook = new THREE.Vector3(0, 2, -20);
    const camTargetPos = new THREE.Vector3(0, 18, 28);
    const camTargetLook = new THREE.Vector3(0, 2, -20);
    const playerWorldPos = new THREE.Vector3();
    const interpPlayerPos = new THREE.Vector3();
    const interpPlayerFwd = new THREE.Vector3();
    const interpPlayerVel = new THREE.Vector3();
    const wheelSpinAngles = new Map<string, number>();
    let wallShakeCooldown = 0;
    const previousRacerPose = new Map<
      string,
      {
        wx: number;
        wy: number;
        wz: number;
        vx: number;
        vz: number;
        suspensionBounce: number;
        pitch: number;
        roll: number;
        steerInput: number;
        wheelTravels: [number, number, number, number];
        wheelSpin: number;
        orientation: THREE.Quaternion;
      }
    >();
    const previousCameraPosition = camera.position.clone();
    const previousCameraQuaternion = camera.quaternion.clone();
    const currentCameraPosition = camera.position.clone();
    const currentCameraQuaternion = camera.quaternion.clone();
    let previousCameraFov = camera.fov;
    let currentCameraFov = camera.fov;
    const standingsScratch: RacerState[] = [];
    const compareRacerProgress = (a: RacerState, b: RacerState) =>
      b.totalProgress - a.totalProgress;

    const projectWorldToTrack = (
      track: BuiltRaceTrack,
      wx: number,
      wz: number,
      hintS: number,
      outSample: TrackSample
    ): { s: number; lateral: number } => {
      const total = track.totalLength;
      const sampleCount = track.samples.length;
      const approxIdx = Math.floor((((hintS % total) + total) % total) / total * sampleCount) % sampleCount;
      let bestIdx = approxIdx;
      let bestDistSq = Infinity;
      // Fast local search window around previous spline position (+/- 12 samples ≈ +/- 70m)
      for (let off = -12; off <= 12; off += 1) {
        const i = (approxIdx + off + sampleCount) % sampleCount;
        const p = track.samples[i].pos;
        const dx = wx - p.x;
        const dz = wz - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
      const sp = track.samples[bestIdx];
      const dx = wx - sp.pos.x;
      const dz = wz - sp.pos.z;
      const along = dx * sp.tangent.x + dz * sp.tangent.z;
      const refinedS = ((sp.s + along) % total + total) % total;
      const refSp = track.sampleAtS(refinedS, outSample);
      const lateral = (wx - refSp.pos.x) * refSp.right.x + (wz - refSp.pos.z) * refSp.right.z;
      return { s: refinedS, lateral };
    };

    const normalizeAngle = (angle: number) => {
      let a = angle;
      while (a > Math.PI) a -= Math.PI * 2;
      while (a < -Math.PI) a += Math.PI * 2;
      return a;
    };

    const stepResize = () => {
      if (!container || disposed) return;
      const cw = Math.max(1, container.clientWidth);
      const ch = Math.max(1, container.clientHeight);
      camera.aspect = cw / ch;
      camera.updateProjectionMatrix();
      const qP = GRAPHICS_QUALITY_PRESETS[qualityRef.current];
      const ratioCap = sceneInputsRef.current.isMobileDevice
        ? GAME_FEEL.performance.mobilePixelRatioCap
        : GAME_FEEL.performance.desktopPixelRatioCap;
      renderer.setPixelRatio(
        isSoftGl ? 1 : Math.min(window.devicePixelRatio || 1, qP.pixelRatioCap, ratioCap)
      );
      renderer.setSize(cw, ch, false);
      post?.resize(cw, ch);
    };
    window.addEventListener('resize', stepResize);
    window.addEventListener('orientationchange', stepResize);
    const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(stepResize) : null;
    resizeObserver?.observe(container);
    initialResizeFrame = requestAnimationFrame(stepResize);

    const tick = () => {
      if (disposed) return;
      frameId = requestAnimationFrame(tick);

      timer.update();
      const rawDt = Math.min(
        GAME_FEEL.simulation.maxFrameDeltaSeconds,
        timer.getDelta()
      );
      const t = timer.getElapsed();
      debugFrameCount += 1;
      const debugNow = performance.now();
      const frameStartedAt = debugNow;
      const measuredFrameDelta = Math.max(0, frameStartedAt - lastFrameStartedAt) / 1000;
      debugFrameTimeTotal += measuredFrameDelta * 1000;
      debugMetricFrames += 1;
      lastFrameStartedAt = frameStartedAt;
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
      const isPaused = pausedRef.current;
      const track = currentTrack;
      if (isPaused) {
        physicsAccumulator = 0;
      } else {
        physicsAccumulator = Math.min(
          physicsAccumulator + rawDt,
          GAME_FEEL.simulation.fixedStepSeconds * GAME_FEEL.simulation.maxCatchUpSteps
        );
      }

      // Animate world props smoothly at display refresh rate
      if (track && !isPaused) {
        track.updateDynamic(t);
      }

      const physicsStartedAt = performance.now();
      let physicsSteps = 0;
      let curPhase = phaseRef.current;
      const fixedStep = GAME_FEEL.simulation.fixedStepSeconds;
      while (
        !isPaused &&
        physicsAccumulator >= fixedStep &&
        physicsSteps < GAME_FEEL.simulation.maxCatchUpSteps
      ) {
        physicsAccumulator -= fixedStep;
        physicsSteps += 1;
        curPhase = phaseRef.current;
        const dt = curPhase === 'FINISH_REPLAY' ? fixedStep * 0.42 : fixedStep;
        const tuning = racingTuningRef.current;
        if (wallShakeCooldown > 0) wallShakeCooldown -= dt;

        // Snapshot all racer transforms before stepping physics for silky-smooth interpolation
        for (const racer of racers) {
          const orientation = racerOrientations.get(racer.id) ?? new THREE.Quaternion();
          const ws = suspensionStates.get(racer.id);
          const spin = wheelSpinAngles.get(racer.id) ?? 0;
          let previous = previousRacerPose.get(racer.id);
          if (!previous) {
            previous = {
              wx: racer.wx,
              wy: racer.wy,
              wz: racer.wz,
              vx: racer.vx,
              vz: racer.vz,
              suspensionBounce: racer.suspensionBounce,
              pitch: racer.pitch,
              roll: racer.roll,
              steerInput: racer.steerInput,
              wheelTravels: ws ? [ws[0].travel, ws[1].travel, ws[2].travel, ws[3].travel] : [0, 0, 0, 0],
              wheelSpin: spin,
              orientation: orientation.clone(),
            };
            previousRacerPose.set(racer.id, previous);
          } else {
            previous.wx = racer.wx;
            previous.wy = racer.wy;
            previous.wz = racer.wz;
            previous.vx = racer.vx;
            previous.vz = racer.vz;
            previous.suspensionBounce = racer.suspensionBounce;
            previous.pitch = racer.pitch;
            previous.roll = racer.roll;
            previous.steerInput = racer.steerInput;
            if (ws) {
              previous.wheelTravels[0] = ws[0].travel;
              previous.wheelTravels[1] = ws[1].travel;
              previous.wheelTravels[2] = ws[2].travel;
              previous.wheelTravels[3] = ws[3].travel;
            }
            previous.wheelSpin = spin;
            previous.orientation.copy(orientation);
          }
        }

        if (track) {
        const player = racers.find((r) => r.isPlayer);
        const checkpointS = track.checkpointS;

        // Update Gantry countdown signal lights (Red -> Red -> Red -> Green)
        if (curPhase === 'INTRO') {
          try {
            introTimer -= dt;
            const p = 1 - Math.max(0, introTimer / introDuration);
            const flySp = track.sampleAtS((0.18 + p * 0.82) * track.totalLength);
            camTargetPos
              .copy(flySp.pos)
              .addScaledVector(flySp.right, Math.sin(p * Math.PI * 2) * 26)
              .add(tmpVec.set(0, 18 + (1 - p) * 14, 0));
            const ahead = track.sampleAtS((0.23 + p * 0.78) * track.totalLength);
            camTargetLook.copy(ahead.pos).add(tmpLook.set(0, 2.5, 0));
            previousCameraPosition.copy(camPos);
            previousCameraQuaternion.copy(camera.quaternion);
            camPos.lerp(camTargetPos, 1 - Math.exp(-GAME_FEEL.camera.introRate * dt));
            camLook.lerp(camTargetLook, 1 - Math.exp(-GAME_FEEL.camera.introRate * dt));
            camera.position.copy(camPos);
            camera.lookAt(camLook);
            currentCameraPosition.copy(camera.position);
            currentCameraQuaternion.copy(camera.quaternion);
            currentCameraFov = 58;
            if (introTimer <= 0) {
              transitionToCountdown();
            }
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            console.error('[SnowDrifterRacing] Intro failed; continuing to countdown:', err);
            setDebugInfo((prev) => ({ ...prev, lastError: message }));
            transitionToCountdown();
          }
        } else if (curPhase === 'COUNTDOWN') {
          countdownTimer -= dt;
          const step = Math.max(0, Math.ceil(countdownTimer));
          if (step < lastBeepStep && step >= 0 && step <= 3) {
            lastBeepStep = step;
            audio.playCountdownBeep(step === 0);
          }
          track.gantryLights.forEach((bulb, idx) => {
            const mat = bulb.material as THREE.MeshBasicMaterial;
            if (countdownTimer <= 0.15) {
              mat.color.set('#22c55e');
            } else if (idx < 3 && 3 - idx >= Math.ceil(countdownTimer)) {
              mat.color.set('#ef4444');
            } else {
              mat.color.set('#334155');
            }
          });
          if (countdownTimer <= 0 && transitionRunPhase(RaceRunPhase.Racing)) {
            setDebugInfo((prev) => ({ ...prev, stage: 'race started' }));
            console.log('[SnowDrifterRacing] race started');
            zoneBanner = 'GO! GO! GO!';
            zoneBannerTimer = 1.4;
            if (currentCrowd) {
              const spStart = track.samples[0];
              currentCrowd.triggerEvent('start', spStart.pos, 95, 1.0);
              confetti.emitBurst(tmpVec.set(spStart.pos.x, spStart.pos.y + 8, spStart.pos.z), 48, 16, 12);
              audio.playCrowdBurst('roar', 0.95, 0);
              currentAmbientNpcs?.triggerEvent(spStart.pos, 'cheer');
            }
          }
        } else if (curPhase === 'RACING' || curPhase === 'FINISH_REPLAY') {
          const activeLvl = activeLevelRef.current;
          if (curPhase === 'RACING') raceElapsed += dt;
          if (hazardCooldown > 0) hazardCooldown -= dt;
          if (shortcutCooldown > 0) shortcutCooldown -= dt;

          // Per-level crosswind gusts
          const windStrength = activeLvl.windStrength ?? 0;
          if (curPhase === 'RACING' && windStrength > 0) {
            windGustTimer -= dt;
            if (windGustTimer <= 0) {
              windActive = !windActive;
              windGustTimer = windActive ? 2.8 + Math.random() * 1.4 : 4.2 + Math.random() * 2.0;
              if (windActive) {
                windDir = Math.random() > 0.5 ? 1 : -1;
                zoneBanner = windDir > 0 ? 'CROSSWIND RIGHT!' : 'CROSSWIND LEFT!';
                zoneBannerTimer = 1.6;
              }
            }
          } else {
            windActive = false;
          }

          // Time-Attack countdown
          if (curPhase === 'RACING' && timeAttackLeftSec !== null) {
            timeAttackLeftSec = Math.max(0, timeAttackLeftSec - dt);
            if (timeAttackLeftSec <= 0 && player && !player.finished) {
              if (transitionRunPhase(RaceRunPhase.Finishing)) {
                player.finished = true;
                player.finishTime = raceElapsed;
                replayTimer = GAME_FEEL.race.finishReplaySeconds;
                zoneBanner = 'TIME UP!';
                zoneBannerTimer = 2.0;
                void finishRaceAndSave();
              }
            }
          }

          const k = keysRef.current;
          const touch = touchInputRef.current;
          let playerGas = Boolean(k['w'] || k['arrowup'] || touch.gas);
          let playerBrake = Boolean(k['s'] || k['arrowdown'] || touch.brake);
          const rawSteer =
            (k['a'] || k['arrowleft'] ? -1 : 0) +
            (k['d'] || k['arrowright'] ? 1 : 0) +
            touch.steer;
          const clampedSteer = THREE.MathUtils.clamp(rawSteer, -1, 1);
          const shapedSteer = Math.sign(clampedSteer) *
            Math.pow(Math.abs(clampedSteer), GAME_FEEL.input.responsePower);
          const steerRate =
            Math.abs(shapedSteer) > Math.abs(smoothedSteer)
              ? tuning.steeringRate
              : GAME_FEEL.input.releaseRate;
          smoothedSteer +=
            (shapedSteer - smoothedSteer) * (1 - Math.exp(-steerRate * dt));
          const wantDrift = Boolean(k['shift'] || touch.drift);
          const nitroHold = Boolean(k[' '] || k['__nitro_hold']);
          if (k['__nitro_tap']) {
            nitroBufferSeconds = 0.25;
            k['__nitro_tap'] = false;
          }
          nitroBufferSeconds = Math.max(0, nitroBufferSeconds - dt);
          const wantNitro = nitroHold || nitroBufferSeconds > 0;

          if (sceneInputsRef.current.isMobileDevice && !playerBrake && !touch.gas && Math.abs(touch.steer) > 0.08) {
            playerGas = true;
          }

          const targetThrottle = playerGas ? 1 : playerBrake ? -1 : 0;
          const throttleRate =
            Math.abs(targetThrottle) > Math.abs(smoothedThrottle)
              ? tuning.throttlePressRate
              : tuning.throttleReleaseRate;
          smoothedThrottle +=
            (targetThrottle - smoothedThrottle) * (1 - Math.exp(-throttleRate * dt));

          const charStats = getCharacterStatMultipliers(sceneInputsRef.current.activeCharId);
          const playerProgress = player?.totalProgress ?? 0;
          const mass = Math.max(200, tuning.vehicleMassKg);

          for (const r of racers) {
            const sp = track.sampleAtS(r.s, racerTrackSamples.get(r.id));
            r.onIce = sp.isIce;
            r.onBridge = sp.isBridge;
            r.inTunnel = sp.isTunnel;

            // Surface detection matching the visible road geometry:
            // center packed strip (<= 0.68 halfWidth), soft loose shoulders (0.68..1.02), off-road (>1.02)
            const absLat = Math.abs(r.lateral);
            const surface: RacerState['surface'] =
              absLat > sp.halfWidth * 1.02
                ? 'offroad'
                : sp.isBridge
                ? 'bridge'
                : sp.isIce && absLat < sp.halfWidth * 0.9
                ? 'ice'
                : absLat > sp.halfWidth * 0.68
                ? 'loose'
                : 'packed';
            r.surface = surface;

            let throttle = 0;
            let steer = 0;
            let drift = false;

            const nCfg = GAME_FEEL.nitro;
            let wantBoostThisCar = false;
            if (r.isPlayer && curPhase === 'RACING' && !r.finished) {
              throttle = smoothedThrottle;
              steer = smoothedSteer;
              drift = wantDrift && Math.abs(r.speed) > 10 && Math.abs(steer) > 0.08;
              wantBoostThisCar = wantNitro;
            } else {
              // SMART RIVAL AI: personality-driven racing line, corner speed targets,
              // separation/overtaking, boost/pickup awareness, subtle rubber-banding & human errors.
              const curSpeed = Math.hypot(r.vx, r.vz);
              const diff = r.totalProgress - playerProgress;
              const rbRange = GAME_FEEL.ai.rubberBandRangeMeters;
              const rubberBand = THREE.MathUtils.clamp(
                1 - (diff / rbRange) * (diff > 0 ? 1 - GAME_FEEL.ai.rubberBandMaxDrag : GAME_FEEL.ai.rubberBandMaxBoost - 1),
                GAME_FEEL.ai.rubberBandMaxDrag,
                GAME_FEEL.ai.rubberBandMaxBoost
              );

              // Sample lookahead points along spline to judge upcoming corner curvature
              const lookDist = 17 + Math.min(24, curSpeed * 0.45);
              const aimSp = track.sampleAtS(r.s + lookDist, racerWheelSamples.get(r.id)?.[0]);
              const nearSp = track.sampleAtS(r.s + 14, racerWheelSamples.get(r.id)?.[1]);
              const farSp = track.sampleAtS(r.s + 38, racerWheelSamples.get(r.id)?.[2]);
              const nearYaw = Math.atan2(nearSp.tangent.x, nearSp.tangent.z);
              const farYaw = Math.atan2(farSp.tangent.x, farSp.tangent.z);
              const cornerAngle = normalizeAngle(farYaw - nearYaw);
              const absCorner = Math.abs(cornerAngle);
              // Turn direction sign in track right-vector space (+ = right turn, - = left turn)
              const turnDir = -Math.sign(cornerAngle);

              // Base racing line shaped by personality
              let targetLat = r.aiPreferredLine;
              if (absCorner > 0.16) {
                if (r.aiPersonality === 'aggressive') {
                  targetLat = turnDir * aimSp.halfWidth * 0.56; // cut tight apex
                } else if (r.aiPersonality === 'drifter') {
                  targetLat = turnDir * aimSp.halfWidth * 0.25 - turnDir * 1.4; // swing entry slightly wide
                } else if (r.aiPersonality === 'cautious') {
                  targetLat = THREE.MathUtils.lerp(r.aiPreferredLine, turnDir * aimSp.halfWidth * 0.22, 0.55);
                } else {
                  targetLat = turnDir * aimSp.halfWidth * 0.42;
                }
              } else {
                targetLat += Math.sin(t * 0.34 + r.aiAggression * 5) * 1.3;
              }

              // Sensible boost pad / pickup targeting on clear sections
              if (absCorner < 0.35) {
                for (const bp of track.boostPads) {
                  let ds = bp.s - r.s;
                  if (ds < -track.totalLength * 0.5) ds += track.totalLength;
                  if (ds > 8 && ds < 42 && Math.abs(bp.lateral - r.lateral) < 6.5) {
                    targetLat = bp.lateral;
                    break;
                  }
                }
              }

              // Car avoidance & sticky overtaking lane
              if (r.aiPassTimer > 0) r.aiPassTimer -= dt;
              let sepLatPush = 0;
              let blockedAhead = false;
              let passTargetLat: number | null = null;
              for (const other of racers) {
                if (other.id === r.id) continue;
                let ds = other.s - r.s;
                if (ds < -track.totalLength * 0.5) ds += track.totalLength;
                else if (ds > track.totalLength * 0.5) ds -= track.totalLength;
                const dLat = other.lateral - r.lateral;
                const absLatDiff = Math.abs(dLat);

                // Side-by-side separation
                if (Math.abs(ds) < 6.8 && absLatDiff < 3.6) {
                  sepLatPush += (dLat >= 0 ? -1 : 1) * (3.8 - absLatDiff) * 0.9;
                }
                // Car directly ahead -> pick passable lane & commit smoothly
                if (ds > 2.5 && ds < GAME_FEEL.ai.overtakeLookAhead && absLatDiff < 3.1) {
                  blockedAhead = true;
                  if (r.aiPassTimer <= 0) {
                    const roomLeft = other.lateral + aimSp.halfWidth * 0.62;
                    const roomRight = aimSp.halfWidth * 0.62 - other.lateral;
                    r.aiPassSide = roomRight > roomLeft ? 1 : -1;
                    r.aiPassTimer = 1.6;
                  }
                  const laneOffset = r.aiPassSide * (3.9 + r.aiOvertakeBias * 0.9);
                  passTargetLat = other.lateral + laneOffset;
                }
              }
              if (passTargetLat !== null) {
                targetLat = THREE.MathUtils.lerp(targetLat, passTargetLat, 0.72 + r.aiOvertakeBias * 0.25);
              }
              targetLat = THREE.MathUtils.clamp(
                targetLat + sepLatPush,
                -aimSp.halfWidth * 0.62,
                aimSp.halfWidth * 0.62
              );

              // Small randomized human mistakes (decreases as level rises)
              if (r.aiErrorTimer > 0) {
                r.aiErrorTimer -= dt;
              } else if (curPhase === 'RACING' && curSpeed > 18 && Math.random() < r.aiErrorRate) {
                r.aiErrorTimer = 0.45 + Math.random() * 0.55;
                r.aiErrorSteer = (Math.random() - 0.5) * 0.34;
                r.aiErrorThrottle = 0.72 + Math.random() * 0.2;
              } else {
                r.aiErrorSteer = 0;
                r.aiErrorThrottle = 1.0;
              }

              const aimX = aimSp.pos.x + aimSp.right.x * targetLat;
              const aimZ = aimSp.pos.z + aimSp.right.z * targetLat;
              const desiredYaw = Math.atan2(aimX - r.wx, aimZ - r.wz);
              const yawErr = normalizeAngle(desiredYaw - r.heading);
              steer = THREE.MathUtils.clamp(-yawErr * 2.25 + r.aiErrorSteer, -1, 1);

              // Corner speed target based on curvature & personality discipline
              const safeCornerSpeed =
                Math.max(
                  20,
                  (tuning.baseTopSpeed * 1.08) / (1 + absCorner * 1.55 * r.aiCornerDiscipline)
                ) * r.aiBaseSkill;
              if (curSpeed > safeCornerSpeed * 1.08) {
                throttle = r.aiPersonality === 'cautious' ? -0.42 : -0.18;
              } else if (curSpeed > safeCornerSpeed) {
                throttle = 0.32;
              } else {
                throttle = Math.min(1.08, rubberBand * r.aiErrorThrottle * (blockedAhead ? 0.92 : 1.0));
              }

              // Drifter personality loves kicking the tail out around bends
              drift =
                absCorner > 0.28 &&
                Math.abs(yawErr) > (r.aiPersonality === 'drifter' ? 0.2 : 0.36) &&
                curSpeed > (r.aiPersonality === 'drifter' ? 20 : 25);

              // Smart nitro usage: straights or overtaking when behind (uses exact same rules as player!)
              const goodNitroSpot =
                r.nitroCooldown <= 0 &&
                r.nitro >= (r.nitroActive ? 8 : Math.max(nCfg.minActivateMeter, 36)) &&
                absCorner < 0.22 &&
                Math.abs(yawErr) < 0.1;
              if (goodNitroSpot && (diff < -18 || blockedAhead || r.nitro > 80 || (r.nitroActive && r.nitro > 12))) {
                wantBoostThisCar = true;
              }
            }

            // Shared Nitro tank drain, empty cooldown & smooth ramp-up / fall-off envelope
            if (r.nitroCooldown > 0) r.nitroCooldown = Math.max(0, r.nitroCooldown - dt);
            if (r.nearMissCooldown > 0) r.nearMissCooldown = Math.max(0, r.nearMissCooldown - dt);
            const wasNitroActive = r.nitroActive;
            const canUseNitro =
              curPhase === 'RACING' &&
              !r.finished &&
              r.nitroCooldown <= 0 &&
              (r.nitroActive ? r.nitro > 0 : r.nitro >= nCfg.minActivateMeter);
            if (wantBoostThisCar && canUseNitro) {
              r.nitroActive = true;
              r.nitro = Math.max(0, r.nitro - nCfg.drainPerSecond * dt);
              if (!wasNitroActive && r.isPlayer) {
                camShake = Math.max(camShake, 0.26);
                audio.playBoost();
              }
              if (r.nitro <= 0) {
                r.nitro = 0;
                r.nitroActive = false;
                r.nitroCooldown = nCfg.emptyCooldownSeconds;
                if (r.isPlayer) {
                  zoneBanner = 'NITRO EMPTY · RECHARGING';
                  zoneBannerTimer = 1.4;
                }
              }
            } else {
              r.nitroActive = false;
            }

            if (r.boostTimer > 0) r.boostTimer = Math.max(0, r.boostTimer - dt);
            const boostingNow = r.nitroActive || r.boostTimer > 0;
            const rampRate = boostingNow
              ? 1 / Math.max(0.05, nCfg.rampUpSeconds)
              : 1 / Math.max(0.08, nCfg.fallOffSeconds);
            r.boostIntensity = boostingNow
              ? Math.min(1, r.boostIntensity + rampRate * dt)
              : Math.max(0, r.boostIntensity - rampRate * dt);
            if (r.shieldTimer > 0) r.shieldTimer -= dt;
            if (r.magnetTimer > 0) r.magnetTimer -= dt;

            // Surface grip, rolling resistance, traction & target top speed (no hard clamp!)
            const latGripBase =
              surface === 'offroad'
                ? tuning.offRoadGrip
                : surface === 'ice'
                ? tuning.iceGrip
                : surface === 'loose'
                ? tuning.looseSnowGrip
                : surface === 'bridge'
                ? tuning.packedSnowGrip * 0.96
                : tuning.packedSnowGrip;
            const rollingRes =
              surface === 'offroad'
                ? tuning.offRoadRollingRes
                : surface === 'ice'
                ? tuning.iceRollingRes
                : surface === 'loose'
                ? tuning.looseSnowRollingRes
                : surface === 'bridge'
                ? tuning.bridgeRollingRes
                : tuning.packedSnowRollingRes;
            const traction =
              surface === 'offroad'
                ? 0.62
                : surface === 'ice'
                ? 0.72
                : surface === 'loose'
                ? 0.85
                : 1.0;
            const surfaceTopMult =
              surface === 'offroad'
                ? tuning.offRoadSpeedMultiplier
                : surface === 'ice'
                ? tuning.iceSpeedMultiplier
                : surface === 'loose'
                ? tuning.looseSnowSpeedMultiplier
                : 1.0;

            // Car heading basis on XZ plane (heading = 0 -> fwd = (0, 1), right = (-1, 0))
            const fwdX = Math.sin(r.heading);
            const fwdZ = Math.cos(r.heading);
            const rightX = -Math.cos(r.heading);
            const rightZ = Math.sin(r.heading);

            // Decompose world velocity into car forward & lateral components
            let vForward = r.vx * fwdX + r.vz * fwdZ;
            let vLateral = r.vx * rightX + r.vz * rightZ;

            // Per-racer collision/reaction timer decay
            if (r.hitFlash > 0) r.hitFlash = Math.max(0, r.hitFlash - dt * 5.2);
            if (r.jiggleAmp > 0) {
              r.jiggleAmp = Math.max(0, r.jiggleAmp * Math.exp(-7.5 * dt) - dt * 0.02);
              r.jigglePhase += dt * 42;
            }
            if (r.gripPenaltyTimer > 0) r.gripPenaltyTimer = Math.max(0, r.gripPenaltyTimer - dt);
            if (r.aiShoveTimer > 0) r.aiShoveTimer = Math.max(0, r.aiShoveTimer - dt);
            if (r.aiAvoidTimer > 0) r.aiAvoidTimer = Math.max(0, r.aiAvoidTimer - dt);
            if (r.lastImpactCooldown > 0) r.lastImpactCooldown = Math.max(0, r.lastImpactCooldown - dt);
            if (r.collisionEmoteTimer > 0) {
              r.collisionEmoteTimer -= dt;
              if (r.collisionEmoteTimer <= 0) r.collisionEmote = null;
            }

            const carMass = Math.max(300, r.mass || mass);
            const damageSpeedMult = damageEnabledRef.current
              ? GAME_FEEL.collision.minHealthSpeedMult +
                (1 - GAME_FEEL.collision.minHealthSpeedMult) * (r.health / r.maxHealth)
              : 1.0;

            const surfaceTopSpeed =
              tuning.baseTopSpeed *
              surfaceTopMult *
              damageSpeedMult *
              (r.isPlayer ? charStats.speedMult : r.aiBaseSkill) *
              (1 + nCfg.maxTopSpeedBonus * r.boostIntensity);

            // 1) LONGITUDINAL FORCES (torque curve, aero drag ~v², rolling resistance, slope gravity, braking)
            const speedRatio = Math.abs(vForward) / Math.max(1, surfaceTopSpeed);
            // Realistic rally torque curve: punchy low-end launch, mid-range peak, gradual high-speed taper
            const torqueCurve =
              speedRatio < 0.35
                ? 0.94 + (speedRatio / 0.35) * 0.22
                : speedRatio < 1.0
                ? 1.16 - Math.pow((speedRatio - 0.35) / 0.65, 1.35) * 0.66
                : Math.max(0.0, 0.50 * (1 - (speedRatio - 1.0) * 3.0));

            const dragForce = -tuning.aerodynamicDragForce * vForward * Math.abs(vForward);
            const rrForce = Math.abs(vForward) > 0.08 ? -rollingRes * Math.sign(vForward) : 0;
            const slopeSin = THREE.MathUtils.clamp(
              sp.tangent.y * (fwdX * sp.tangent.x + fwdZ * sp.tangent.z),
              -0.38,
              0.38
            );
            const gravitySlopeForce = r.airborne ? 0 : -mass * tuning.gravity * slopeSin * tuning.slopeGravityScale;

            let driveForce = 0;
            if (!r.airborne) {
              if (throttle > 0) {
                const boostMult = 1 + nCfg.maxEngineForceBonus * r.boostIntensity;
                driveForce = tuning.engineForce * throttle * torqueCurve * boostMult * traction;
              } else if (throttle < 0) {
                if (vForward > 1.0) {
                  const brakeTraction = surface === 'ice' ? 0.52 : surface === 'loose' ? 0.85 : 1.0;
                  driveForce = -tuning.brakingForce * Math.abs(throttle) * brakeTraction;
                } else {
                  const revTaper = Math.max(0, 1 - Math.abs(Math.min(0, vForward)) / 18);
                  driveForce = -tuning.reverseForce * Math.abs(throttle) * revTaper * traction;
                }
              } else if (Math.abs(vForward) > 0.2) {
                driveForce = -tuning.engineBrakeForce * Math.sign(vForward);
              }
            }

            const aForward = (driveForce + dragForce + rrForce + gravitySlopeForce) / carMass;
            vForward += aForward * dt;
            if (Math.abs(throttle) < 0.05 && Math.abs(vForward) < 0.12) vForward = 0;
            if (vForward < -18) vForward = -18;
            r.forwardAccel = THREE.MathUtils.damp(r.forwardAccel, aForward, 10, dt);

            // 2) STEERING & LATERAL GRIP (steering shrinks with speed; drifting occurs when slip exceeds grip)
            const speedTaper = THREE.MathUtils.clamp(
              Math.abs(vForward) / tuning.steeringFadeSpeed,
              0,
              1
            );
            const maxSteerAtSpeed =
              tuning.maxSteerAngle + (tuning.minSteerAngle - tuning.maxSteerAngle) * speedTaper;
            const steeringAngle = steer * maxSteerAtSpeed;

            const slipAngle = Math.atan2(vLateral, Math.max(Math.abs(vForward), 2.5));
            const boostGripMult =
              r.boostIntensity > 0.02
                ? THREE.MathUtils.lerp(
                    1.0,
                    surface === 'ice' ? nCfg.boostIceGripMultiplier : nCfg.boostGripMultiplier,
                    r.boostIntensity
                  )
                : 1.0;
            const effectiveGrip =
              latGripBase *
              (drift ? tuning.driftGripMultiplier : 1.0) *
              boostGripMult *
              (r.gripPenaltyTimer > 0 ? GAME_FEEL.collision.sideSwipeGripPenalty : 1.0);
            const maxTireLatAccel = effectiveGrip * 4.6;

            if (!r.airborne) {
              // Bicycle-model yaw rate (turning right = +steer -> negative Y heading delta)
              const steerDir = vForward >= -0.5 ? 1 : -1;
              const rawYaw = -(Math.abs(vForward) / Math.max(1.2, tuning.wheelBase)) *
                Math.tan(steeringAngle) *
                steerDir *
                (drift ? 1 + tuning.driftYawBonus : 1.0);
              const maxYawForGrip = (maxTireLatAccel * 1.45 + 3.2) / Math.max(6, Math.abs(vForward));
              const targetYawRate =
                Math.abs(vForward) < 0.4
                  ? 0
                  : THREE.MathUtils.clamp(rawYaw, -Math.max(1.15, maxYawForGrip), Math.max(1.15, maxYawForGrip));
              // Slight drift self-stabilization so long slides around corners hold cleanly
              const yawResp = drift ? 6.5 : 10.5;
              r.yawRate = THREE.MathUtils.damp(r.yawRate, targetYawRate, yawResp, dt);
              r.heading += r.yawRate * dt;

              // Lateral tire friction force capped by surface grip circle
              const desiredLatAccel = -vLateral * effectiveGrip;
              const latTireAccel = THREE.MathUtils.clamp(
                desiredLatAccel,
                -maxTireLatAccel,
                maxTireLatAccel
              );
              vLateral += latTireAccel * dt;
              r.latAccel = THREE.MathUtils.damp(r.latAccel, latTireAccel - r.yawRate * vForward * 0.2, 10, dt);

              // Subtle speed bleed when tires scrub sideways hard
              if (Math.abs(vLateral) > 2.5) {
                vForward *= Math.exp(-Math.min(0.42, Math.abs(slipAngle) * 0.22) * dt);
              }
            } else {
              // Minimal yaw damping in mid-air
              r.yawRate *= Math.exp(-1.5 * dt);
              r.heading += r.yawRate * dt;
              r.latAccel = THREE.MathUtils.damp(r.latAccel, 0, 6, dt);
            }

            // Drift triggers whenever lateral slip exceeds surface grip threshold (or Drift held)
            const slipThreshold = surface === 'ice' ? 0.11 : surface === 'loose' ? 0.16 : 0.2;
            r.drifting =
              !r.airborne &&
              Math.abs(vForward) > 8 &&
              ((drift && Math.abs(slipAngle) > 0.06) || Math.abs(slipAngle) > slipThreshold);

            // Skill-based Nitro recharge: very slow passive trickle, drifting, slipstreaming & near-misses
            r.slipstreaming = false;
            if (!r.nitroActive && r.nitroCooldown <= 0 && curPhase === 'RACING' && !r.finished) {
              let regenRate = nCfg.passiveRegenPerSec;
              if (r.drifting) regenRate += nCfg.driftRegenPerSec;

              // Check slipstream draft cone & near-miss pass bonuses against other racers
              for (let oi = 0; oi < racers.length; oi += 1) {
                const other = racers[oi];
                if (other === r || other.finished) continue;
                let dsAhead = other.s - r.s;
                if (dsAhead < -track.totalLength * 0.5) dsAhead += track.totalLength;
                else if (dsAhead > track.totalLength * 0.5) dsAhead -= track.totalLength;
                const dLat = Math.abs(other.lateral - r.lateral);
                if (
                  dsAhead > 3.5 &&
                  dsAhead < nCfg.slipstreamRangeMeters &&
                  dLat < nCfg.slipstreamConeHalfWidth &&
                  Math.abs(vForward) > 16
                ) {
                  r.slipstreaming = true;
                  regenRate += nCfg.slipstreamRegenPerSec;
                }
                if (r.nearMissCooldown <= 0) {
                  const dist = Math.hypot(other.wx - r.wx, other.wz - r.wz);
                  const relSpd = Math.hypot(other.vx - r.vx, other.vz - r.vz);
                  if (dist > 2.3 && dist < nCfg.nearMissDistance && relSpd > nCfg.nearMissMinRelSpeed) {
                    r.nearMissCooldown = nCfg.nearMissCooldownSeconds;
                    r.nitro = Math.min(nCfg.maxMeter, r.nitro + nCfg.nearMissBonus);
                    if (r.isPlayer) {
                      zoneBanner = `NEAR MISS +${nCfg.nearMissBonus} NITRO!`;
                      zoneBannerTimer = 1.1;
                      audio.playPickup();
                    }
                  }
                }
              }
              r.nitro = Math.min(nCfg.maxMeter, r.nitro + regenRate * dt);
            }

            // Recombine car-frame velocity into world horizontal velocity & step position
            const newFwdX = Math.sin(r.heading);
            const newFwdZ = Math.cos(r.heading);
            const newRightX = -Math.cos(r.heading);
            const newRightZ = Math.sin(r.heading);
            r.vx = newFwdX * vForward + newRightX * vLateral;
            r.vz = newFwdZ * vForward + newRightZ * vLateral;
            // Crosswind gust lateral force
            if (windActive && windStrength > 0 && !r.finished && !eliminatedIds.has(r.id)) {
              const gustAccel = windStrength * 7.5 * windDir * (r.airborne ? 1.35 : 0.75);
              r.vx += sp.right.x * gustAccel * dt;
              r.vz += sp.right.z * gustAccel * dt;
            }
            if (eliminatedIds.has(r.id)) {
              r.vx *= Math.exp(-3.5 * dt);
              r.vz *= Math.exp(-3.5 * dt);
            }
            r.wx += r.vx * dt;
            r.wz += r.vz * dt;

            // Project back onto closed track spline for checkpoints, laps & barrier plane
            const prevS = r.s;
            const spNew = racerPoseSamples.get(r.id) ?? track.samples[0];
            const projected = projectWorldToTrack(track, r.wx, r.wz, prevS, spNew);
            r.s = projected.s;
            r.lateral = projected.lateral;

            // 3) WALL / BARRIER CONTACT (slide along barrier & lose speed; NO hard stops!)
            const barrierLimit = spNew.halfWidth + 1.05;
            if (Math.abs(r.lateral) > barrierLimit) {
              const side = Math.sign(r.lateral);
              const penetration = Math.abs(r.lateral) - barrierLimit;
              r.wx -= spNew.right.x * side * penetration;
              r.wz -= spNew.right.z * side * penetration;
              r.lateral = side * barrierLimit;

              // Barrier normal points outward (spNew.right * side); tangent along track
              const nx = spNew.right.x * side;
              const nz = spNew.right.z * side;
              const tx = spNew.tangent.x;
              const tz = spNew.tangent.z;
              const vN = r.vx * nx + r.vz * nz;
              const vT = r.vx * tx + r.vz * tz;
              const totalSpd = Math.max(1, Math.hypot(r.vx, r.vz));

              if (vN > 0) {
                const impactRatio = THREE.MathUtils.clamp(vN / Math.max(8, totalSpd), 0, 1);
                const bounceVN = -vN * tuning.wallRestitution;
                const slideVT =
                  vT * (1 - impactRatio * 0.24) * Math.exp(-tuning.wallSpeedLoss * dt);
                r.vx = tx * slideVT + nx * bounceVN;
                r.vz = tz * slideVT + nz * bounceVN;

                // Gently guide nose along the barrier tangent so car never wedges in wall
                const wallHeading = Math.atan2(tx, tz);
                const headingDiff = normalizeAngle(wallHeading - r.heading);
                if (Math.abs(headingDiff) > 0.14) {
                  r.heading += Math.sign(headingDiff) * Math.min(Math.abs(headingDiff), 3.4 * dt);
                }

                if (vN > 2.2) {
                  const bIntensity = THREE.MathUtils.clamp(vN / 18, 0.14, 1);
                  r.hitFlash = Math.max(r.hitFlash, bIntensity * 0.65);
                  r.jiggleAmp = Math.max(r.jiggleAmp, bIntensity * 0.16);
                  if (damageEnabledRef.current && r.shieldTimer <= 0 && vN > 4.5 && r.lastImpactCooldown <= 0) {
                    r.health = Math.max(15, r.health - bIntensity * 5.5);
                    r.lastImpactCooldown = 0.25;
                  }
                  if (r.isPlayer && wallShakeCooldown <= 0) {
                    wallShakeCooldown = 0.2;
                    camShake = Math.max(camShake, THREE.MathUtils.clamp(vN * 0.038, 0.14, 0.48));
                    audio.playImpact(bIntensity, 'barrier');
                    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                      navigator.vibrate(Math.round(18 + bIntensity * 45));
                    }
                    wheelSpray.emitBurst(
                      tmpVec.set(r.wx + nx * 0.8, r.wy + 0.6, r.wz + nz * 0.8),
                      10,
                      9,
                      ['#f8fafc', '#cbd5e1', '#fde047'],
                      0.55
                    );
                    if (vN > 8.5 && currentCrowd) {
                      currentCrowd.triggerEvent('crash', tmpVec.set(r.wx, r.wy, r.wz), 52, 1.0);
                      audio.playCrowdBurst('gasp', Math.min(1, vN / 16), side * 0.6);
                    }
                  }
                }
              } else {
                const slideVT = vT * Math.exp(-tuning.wallSpeedLoss * 0.35 * dt);
                r.vx = tx * slideVT + nx * vN;
                r.vz = tz * slideVT + nz * vN;
              }
            }

            // Re-sync car-frame speed scalars after wall response
            r.speed = r.vx * Math.sin(r.heading) + r.vz * Math.cos(r.heading);
            r.latVel = r.vx * (-Math.cos(r.heading)) + r.vz * Math.sin(r.heading);
            r.driftAngle = THREE.MathUtils.clamp(
              Math.atan2(r.latVel, Math.max(Math.abs(r.speed), 2.5)),
              -0.95,
              0.95
            );
            r.steerInput = THREE.MathUtils.lerp(r.steerInput, steer, 1 - Math.exp(-14 * dt));

            // Lap & checkpoint progression
            if (curPhase === 'RACING' && Math.abs(r.speed) > 0.5) {
              const deltaS = r.s - prevS;
              const wrappedFwd = deltaS < -track.totalLength * 0.5 || (deltaS > 0 && deltaS < track.totalLength * 0.5);
              if (wrappedFwd) {
                const crossedGate = (gateS: number) =>
                  prevS <= r.s
                    ? gateS > prevS && gateS <= r.s
                    : gateS > prevS || gateS <= r.s;
                for (let checkpointIndex = 0; checkpointIndex < checkpointS.length; checkpointIndex += 1) {
                  if (!crossedGate(checkpointS[checkpointIndex])) continue;
                  const wasNext = checkpointIndex === r.nextCheckpointIndex;
                  r.nextCheckpointIndex = wasNext ? r.nextCheckpointIndex + 1 : 0;
                  if (wasNext && r.isPlayer && timeAttackLeftSec !== null) {
                    timeAttackLeftSec = Math.min(99, timeAttackLeftSec + 9.5);
                    zoneBanner = 'CHECKPOINT +9.5s!';
                    zoneBannerTimer = 1.25;
                    audio.playPickup();
                  }
                }

                if (crossedGate(0)) {
                  if (!r.hasStartedLap) {
                    r.hasStartedLap = true;
                    r.nextCheckpointIndex = 0;
                  } else if (r.nextCheckpointIndex === checkpointS.length) {
                    r.lapsCompleted += 1;
                    r.lap = Math.min(totalLaps, r.lapsCompleted + 1);
                    r.nextCheckpointIndex = 0;

                    // Elimination mode: knock out the trailing active racer at each completed lap
                    if (
                      activeLvl.objectiveType === 'elimination' &&
                      r.lapsCompleted > lastEliminatedLap &&
                      r.lapsCompleted < totalLaps
                    ) {
                      lastEliminatedLap = r.lapsCompleted;
                      const activePool = racers.filter((c) => !c.finished && !eliminatedIds.has(c.id));
                      if (activePool.length > 2) {
                        activePool.sort((a, b) => a.totalProgress - b.totalProgress);
                        const victim = activePool[0];
                        eliminatedIds.add(victim.id);
                        victim.finished = true;
                        victim.finishTime = raceElapsed;
                        zoneBanner = victim.isPlayer ? 'ELIMINATED!' : `${victim.name.toUpperCase()} ELIMINATED!`;
                        zoneBannerTimer = 2.0;
                        if (victim.isPlayer && transitionRunPhase(RaceRunPhase.Finishing)) {
                          replayTimer = GAME_FEEL.race.finishReplaySeconds;
                          void finishRaceAndSave();
                        }
                      }
                    }

                    if (!r.finished && r.lapsCompleted >= totalLaps) {
                      if (r.isPlayer) {
                        if (transitionRunPhase(RaceRunPhase.Finishing)) {
                          r.finished = true;
                          r.finishTime = raceElapsed;
                          replayTimer = GAME_FEEL.race.finishReplaySeconds;
                          if (currentCrowd) {
                            currentCrowd.triggerEvent('finish', tmpVec.set(r.wx, r.wy, r.wz), 160, 1.0);
                            confetti.emitBurst(tmpVec.set(r.wx, r.wy + 7, r.wz), 88, 18, 15);
                            audio.playCrowdBurst('roar', 1.0, 0);
                            currentAmbientNpcs?.triggerEvent(tmpVec.set(r.wx, r.wy, r.wz), 'cheer');
                          }
                          setHud((currentHud) => ({
                            ...currentHud,
                            phase: 'FINISH_REPLAY',
                            lap: totalLaps,
                            progressPct: 100,
                          }));
                          void finishRaceAndSave();
                        }
                      } else {
                        r.finished = true;
                        r.finishTime = raceElapsed;
                        r.aiFinishEmote = r.place <= 3 ? 'cheer' : 'frustrated';
                        buggyRigs.get(r.id)?.setFinishEmote(r.aiFinishEmote);
                      }
                    } else if (r.isPlayer && !r.finished) {
                      zoneBanner =
                        r.lapsCompleted === totalLaps - 1
                          ? 'FINAL LAP!'
                          : `LAP ${r.lap}/${totalLaps}`;
                      zoneBannerTimer = 1.6;
                    }
                  } else {
                    r.nextCheckpointIndex = 0;
                  }
                }
              }
            }
            r.totalProgress = r.hasStartedLap
              ? r.lapsCompleted * track.totalLength + r.s
              : r.s - track.totalLength;

            // Rare, deliberate boost pads (brief burst, no free tank refill)
            for (const bp of track.boostPads) {
              const ds = Math.abs(r.s - bp.s);
              if ((ds < 5.5 || ds > track.totalLength - 5.5) && Math.abs(r.lateral - bp.lateral) < bp.radius) {
                if (r.boostTimer < 0.5) {
                  r.boostTimer = nCfg.boostPadDuration;
                  if (nCfg.boostPadBonus > 0) r.nitro = Math.min(nCfg.maxMeter, r.nitro + nCfg.boostPadBonus);
                  if (r.isPlayer) {
                    camShake = Math.max(camShake, 0.34);
                    audio.playBoost();
                  }
                }
              }
            }

            // Rivals & player share nitro canister pickups with longer respawn
            for (const pu of track.pickups) {
              if (t < pu.respawnAt) continue;
              if (!r.isPlayer && pu.kind !== 'nitro') continue;
              const d = Math.hypot(r.wx - pu.wx, r.wz - pu.wz);
              const pullR = r.isPlayer && r.magnetTimer > 0 ? 18 : 4.4;
              if (d < pullR) {
                pu.respawnAt = t + (pu.kind === 'nitro' ? nCfg.canisterRespawnSeconds : 14);
                if (pu.kind === 'nitro') {
                  r.nitro = Math.min(nCfg.maxMeter, r.nitro + nCfg.canisterRefill);
                  r.nitroCooldown = 0;
                } else if (pu.kind === 'shield') {
                  r.shieldTimer = 4.5;
                } else if (pu.kind === 'magnet') {
                  r.magnetTimer = 6.5;
                } else if (pu.kind === 'repair') {
                  r.health = r.maxHealth;
                  zoneBanner = 'CHASSIS REPAIRED!';
                  zoneBannerTimer = 1.2;
                } else {
                  coinsCollected += 1;
                }
                if (r.isPlayer) audio.playPickup();
                spray.emitBurst(
                  tmpVec.set(pu.wx, pu.wy, pu.wz),
                  16,
                  12,
                  pu.kind === 'repair' ? ['#4ade80', '#bbf7d0'] : pu.kind === 'nitro' ? ['#22d3ee', '#bae6fd'] : ['#facc15', '#38bdf8']
                );
              }
            }

            if (r.isPlayer) {

              // Track-authored Moving Hazards (sliding barrels)
              if (hazardCooldown <= 0 && r.shieldTimer <= 0) {
                for (const hz of track.movingHazards) {
                  if (Math.hypot(r.wx - hz.wx, r.wz - hz.wz) < hz.radius + 1.15) {
                    hazardCooldown = 0.85;
                    r.vx *= 0.56;
                    r.vz *= 0.56;
                    camShake = Math.max(camShake, 0.42);
                    zoneBanner = 'HAZARD HIT!';
                    zoneBannerTimer = 1.1;
                    spray.emitBurst(tmpVec.set(hz.wx, hz.wy + 0.8, hz.wz), 18, 11, ['#f97316', '#fde047']);
                    if (currentCrowd) {
                      currentCrowd.triggerEvent('crash', tmpVec.set(r.wx, r.wy, r.wz), 46, 0.85);
                      audio.playCrowdBurst('gasp', 0.7, 0);
                    }
                    break;
                  }
                }
              }

              // Track-authored Steam Vents (upward thermal hop when active)
              for (const vent of track.steamVents) {
                if (!vent.active) continue;
                if (Math.hypot(r.wx - vent.wx, r.wz - vent.wz) < vent.radius) {
                  if (!r.airborne) {
                    r.airborne = true;
                    r.vy = 11.5;
                    camShake = Math.max(camShake, 0.3);
                    spray.emitBurst(tmpVec.set(vent.wx, vent.wy + 0.6, vent.wz), 20, 14, ['#fb923c', '#f8fafc']);
                  }
                  break;
                }
              }

              // Track-authored Shortcut Boost Gates
              if (shortcutCooldown <= 0) {
                for (const gate of track.shortcutGates) {
                  const rawDs = Math.abs(r.s - gate.s);
                  const ds = Math.min(rawDs, track.totalLength - rawDs);
                  if (ds < 6.0 && Math.abs(r.lateral - gate.lateral) < gate.width * 0.65) {
                    shortcutCooldown = 2.5;
                    r.boostTimer = Math.max(r.boostTimer, 1.0);
                    r.nitro = Math.min(nCfg.maxMeter, r.nitro + nCfg.shortcutNitroBonus);
                    zoneBanner = `SHORTCUT +${nCfg.shortcutNitroBonus} NITRO!`;
                    zoneBannerTimer = 1.4;
                    audio.playBoost();
                    spray.emitBurst(tmpVec.set(gate.mesh.position.x, gate.mesh.position.y + 1.2, gate.mesh.position.z), 20, 13, ['#34d399', '#38bdf8']);
                    break;
                  }
                }
              }
            }

            // 4) 4-WHEEL RAYCAST GROUND CONTACT + SPRING-DAMPER SUSPENSION + AIRBORNE LANDING BOUNCE
            const wheelState = suspensionStates.get(r.id);
            const carFwdX = Math.sin(r.heading);
            const carFwdZ = Math.cos(r.heading);
            const carLocalXX = Math.cos(r.heading); // cross(up, fwd) = (+cos(h), 0, -sin(h))
            const carLocalXZ = -Math.sin(r.heading);

            if (wheelState) {
              let avgGroundY = 0;
              const wheelSamples = racerWheelSamples.get(r.id);
              const rayBaseY = Math.max(r.wy, spNew.pos.y) + 3.4;

              for (let wi = 0; wi < wheelOffsets.length; wi += 1) {
                const [localX, localZ] = wheelOffsets[wi];
                const wxRay = r.wx + carLocalXX * localX + carFwdX * localZ;
                const wzRay = r.wz + carLocalXZ * localX + carFwdZ * localZ;

                let hitY = spNew.pos.y;
                if (r.isPlayer && wheelGroundTargets.length > 0) {
                  wheelRayOrigin.set(wxRay, rayBaseY, wzRay);
                  wheelRaycaster.set(wheelRayOrigin, wheelRayDown);
                  wheelRaycaster.far = 14;
                  wheelRayHits.length = 0;
                  wheelRaycaster.intersectObjects(wheelGroundTargets, false, wheelRayHits);
                  if (wheelRayHits.length > 0) {
                    hitY = wheelRayHits[0].point.y;
                  } else {
                    const latOff = (wxRay - spNew.pos.x) * spNew.right.x + (wzRay - spNew.pos.z) * spNew.right.z;
                    hitY = spNew.pos.y + latOff * spNew.right.y;
                  }
                } else {
                  const wsSample = track.sampleAtS(r.s + localZ, wheelSamples?.[wi]);
                  const latOff = (wxRay - wsSample.pos.x) * wsSample.right.x + (wzRay - wsSample.pos.z) * wsSample.right.z;
                  hitY = wsSample.pos.y + latOff * wsSample.right.y;
                }
                wheelState[wi].groundY = hitY;
                wheelWorldPos[wi].set(wxRay, hitY, wzRay);
                avgGroundY += hitY * 0.25;
              }

              const groundVy = (avgGroundY - r.prevGroundY) / dt;
              r.prevGroundY = avgGroundY;

              if (!r.airborne) {
                // Crest launch if car climbs steeply and road drops suddenly beneath it
                if (groundVy < r.vy - 3.6 && Math.hypot(r.vx, r.vz) > 22) {
                  r.airborne = true;
                } else {
                  r.vy = THREE.MathUtils.lerp(r.vy, groundVy, 0.55);
                  const bumpImpact = avgGroundY - r.wy;
                  r.wy = avgGroundY;
                  r.yOffset = 0;
                  if (Math.abs(bumpImpact) > 0.04) {
                    r.bounceVel -= bumpImpact * 14.0;
                    if (r.isPlayer && Math.abs(bumpImpact) > 0.14) {
                      camShake = Math.max(camShake, tuning.bumpShake * Math.min(1, Math.abs(bumpImpact) * 2.5));
                    }
                  }
                }
              }

              if (r.airborne) {
                const effGravity =
                  track.theme.lowGravity || activeLvl.signatureMechanic === 'low_gravity_jumps'
                    ? tuning.gravity * 0.62
                    : tuning.gravity;
                r.vy -= effGravity * dt;
                r.wy += r.vy * dt;
                r.yOffset = Math.max(0, r.wy - avgGroundY);
                if (r.wy <= avgGroundY) {
                  // LANDING: compress all 4 wheel springs & bounce chassis!
                  const impactVy = Math.max(0, groundVy - r.vy);
                  r.wy = avgGroundY;
                  r.yOffset = 0;
                  r.vy = groundVy;
                  r.airborne = false;
                  const compressImpulse = THREE.MathUtils.clamp(
                    impactVy * tuning.landingBounceScale,
                    0,
                    9.5
                  );
                  for (const w of wheelState) {
                    w.velocity -= compressImpulse;
                  }
                  r.bounceVel -= compressImpulse * 0.42;
                  if (r.isPlayer && impactVy > 2.0) {
                    camShake = Math.max(camShake, Math.min(0.55, impactVy * tuning.landingShakeScale));
                    for (let wi = 0; wi < 4; wi += 1) {
                      wheelSpray.emitBurst(wheelWorldPos[wi], 5, 6, ['#f8fafc', '#e2e8f0'], 0.55);
                    }
                    if (impactVy > 5.5 && currentCrowd) {
                      currentCrowd.triggerEvent('big_jump', tmpVec.set(r.wx, r.wy, r.wz), 62, 0.9);
                      audio.playCrowdBurst('cheer', Math.min(1, impactVy / 10), 0);
                    }
                  }
                }
              }

              // Chassis bounce spring-damper
              const bounceAcc = -r.suspensionBounce * tuning.stiffness - r.bounceVel * tuning.damping;
              r.bounceVel += bounceAcc * dt;
              r.suspensionBounce = THREE.MathUtils.clamp(
                r.suspensionBounce + r.bounceVel * dt,
                -0.36,
                0.38
              );

              // Per-wheel independent spring-damper travel (wheels droop in air!)
              for (let wi = 0; wi < wheelState.length; wi += 1) {
                const w = wheelState[wi];
                const targetTravel = r.airborne
                  ? -0.28
                  : THREE.MathUtils.clamp(
                      w.groundY - (r.wy + r.suspensionBounce),
                      -tuning.maxTravel,
                      tuning.maxTravel
                    );
                const springAcc =
                  (targetTravel - w.travel) * tuning.stiffness - w.velocity * tuning.damping;
                w.velocity += springAcc * dt;
                w.travel = THREE.MathUtils.clamp(
                  w.travel + w.velocity * dt,
                  -tuning.maxTravel,
                  tuning.maxTravel
                );
              }

              // World-space surface normal from 4 wheel hit points (diagonal cross product: (FL - RR) x (FR - RL) = +UP)
              const orientation = racerOrientations.get(r.id);
              if (orientation) {
                if (r.airborne) {
                  // Pitch slightly following vertical velocity in mid-air
                  const airPitch = THREE.MathUtils.clamp(-r.vy * 0.025, -0.26, 0.22);
                  surfaceNormal.set(0, 1, 0);
                  surfaceForward
                    .set(carFwdX, -Math.sin(airPitch), carFwdZ)
                    .normalize();
                  surfaceRight.crossVectors(surfaceNormal, surfaceForward).normalize();
                  surfaceNormal.crossVectors(surfaceForward, surfaceRight).normalize();
                } else {
                  diagB.subVectors(wheelWorldPos[0], wheelWorldPos[3]); // FL - RR
                  diagA.subVectors(wheelWorldPos[1], wheelWorldPos[2]); // FR - RL
                  surfaceNormal.crossVectors(diagB, diagA);
                  if (surfaceNormal.lengthSq() < 0.0001) surfaceNormal.set(0, 1, 0);
                  else surfaceNormal.normalize();
                  if (surfaceNormal.y < 0) surfaceNormal.negate();
                  // Clamp extreme polygon edges so vehicle never flips upside down
                  if (surfaceNormal.y < 0.65) {
                    surfaceNormal.y = 0.65;
                    surfaceNormal.normalize();
                  }
                  surfaceForward
                    .set(carFwdX, 0, carFwdZ)
                    .projectOnPlane(surfaceNormal);
                  if (surfaceForward.lengthSq() < 0.0001) surfaceForward.set(carFwdX, 0, carFwdZ);
                  surfaceForward.normalize();
                  surfaceRight.crossVectors(surfaceNormal, surfaceForward).normalize();
                }
                terrainBasis.makeBasis(surfaceRight, surfaceNormal, surfaceForward);
                targetBodyQuaternion.setFromRotationMatrix(terrainBasis);
                orientation.slerp(
                  targetBodyQuaternion,
                  1 - Math.exp(-tuning.terrainAlignRate * dt)
                );
              }
            }

            // Weight transfer pitch (nose lifts on throttle/boost, dives on brake) & body roll (lateral G-force)
            const targetPitch = THREE.MathUtils.clamp(
              -r.forwardAccel * 0.0045 + (r.boostTimer > 0 ? -0.04 : 0),
              -0.085,
              0.085
            );
            const targetRoll = THREE.MathUtils.clamp(
              -r.latAccel * 0.0052 + steer * -0.025,
              -0.11,
              0.11
            );
            r.pitch = THREE.MathUtils.damp(r.pitch, targetPitch, 9.5, dt);
            r.roll = THREE.MathUtils.damp(r.roll, targetRoll, 9.5, dt);

            // Advance wheel spin angle in physics step for clean interpolation
            const prevSpin = wheelSpinAngles.get(r.id) ?? 0;
            wheelSpinAngles.set(r.id, prevSpin + (r.speed / 0.56) * dt);

            // 5) 4-WHEEL SNOW / ICE SPRAY scaled with speed & surface!
            const groundSpeed = Math.hypot(r.vx, r.vz);
            if (!r.airborne && groundSpeed > 12 && (r.isPlayer || r.drifting || r.boostTimer > 0)) {
              const spdFactor = THREE.MathUtils.clamp((groundSpeed - 10) / 48, 0.25, 1.5);
              const surfaceMult =
                surface === 'offroad'
                  ? 1.55
                  : surface === 'loose'
                  ? 1.35
                  : surface === 'ice'
                  ? 0.9
                  : surface === 'bridge'
                  ? 0.35
                  : 0.85;
              const emitChance = (r.drifting ? 0.95 : r.boostTimer > 0 ? 0.85 : 0.32 * spdFactor) * surfaceMult;
              const sprayColor =
                r.boostTimer > 0
                  ? '#7dd3fc'
                  : surface === 'ice'
                  ? '#bae6fd'
                  : surface === 'loose' || surface === 'offroad'
                  ? '#f1f5f9'
                  : '#e2e8f0';
              if (Math.random() < emitChance) {
                const rearOnly = !r.drifting && surface !== 'offroad';
                const startIdx = rearOnly ? 2 : 0;
                for (let wi = startIdx; wi < 4; wi += 1) {
                  if (!r.drifting && Math.random() > 0.55) continue;
                  const wp = wheelWorldPos[wi];
                  tmpVec.set(wp.x + (Math.random() - 0.5) * 0.45, wp.y + 0.16, wp.z + (Math.random() - 0.5) * 0.45);
                  tmpLook.set(
                    -r.vx * 0.18 + (Math.random() - 0.5) * (r.drifting ? 5.5 : 2.8),
                    (1.8 + Math.random() * 2.8) * spdFactor * Math.min(1.3, surfaceMult),
                    -r.vz * 0.18 + (Math.random() - 0.5) * (r.drifting ? 5.5 : 2.8)
                  );
                  wheelSpray.emit(tmpVec, tmpLook, sprayColor, (0.34 + Math.random() * 0.25) * spdFactor);
                }
              }
            }
          }

          // SUBSTEPPED SPATIAL-GRID VEHICLE-TO-VEHICLE & OBSTACLE COLLISIONS (prevents tunneling & overlap)
          const substeps = Math.max(1, GAME_FEEL.collision.substeps);
          const colCfg = {
            ...GAME_FEEL.collision,
            damageEnabled: damageEnabledRef.current,
          };
          for (let sub = 0; sub < substeps; sub += 1) {
            collisionEvents.length = 0;
            collisionSolver.resolveStep(racers, colCfg, collisionEvents, dt / substeps);
            for (let ei = 0; ei < collisionEvents.length; ei += 1) {
              const ev = collisionEvents[ei];
              const a = ev.a;
              const b = ev.b;
              const involvesPlayer = a.isPlayer || Boolean(b?.isPlayer);

              // Flash, jiggle & optional chassis damage
              a.hitFlash = Math.max(a.hitFlash, 0.55 + ev.intensity * 0.45);
              a.jiggleAmp = Math.max(a.jiggleAmp, 0.1 + ev.intensity * 0.18);
              if (b) {
                b.hitFlash = Math.max(b.hitFlash, 0.55 + ev.intensity * 0.45);
                b.jiggleAmp = Math.max(b.jiggleAmp, 0.1 + ev.intensity * 0.18);
              }
              if (colCfg.damageEnabled && ev.impactSpeed > 4.0) {
                const dmgBase = (ev.headOn ? 11.5 : 5.5) * ev.intensity * colCfg.damageScale;
                if (a.shieldTimer <= 0 && a.lastImpactCooldown <= 0) {
                  a.health = Math.max(15, a.health - dmgBase);
                  a.lastImpactCooldown = 0.22;
                }
                if (b && b.shieldTimer <= 0 && b.lastImpactCooldown <= 0) {
                  b.health = Math.max(15, b.health - dmgBase);
                  b.lastImpactCooldown = 0.22;
                }
              }

              // Rival reaction emotes & slight avoidance shift
              if (ev.type === 'car') {
                if (!a.isPlayer && a.collisionEmoteTimer <= 0) {
                  a.collisionEmote = a.aiPersonality === 'aggressive' ? 'angry' : 'bump';
                  a.collisionEmoteTimer = 1.2;
                }
                if (b && !b.isPlayer && b.collisionEmoteTimer <= 0) {
                  b.collisionEmote = b.aiPersonality === 'aggressive' ? 'angry' : 'bump';
                  b.collisionEmoteTimer = 1.2;
                }
              }

              // Impact sparks + snow burst at exact world contact point
              spray.emitBurst(
                tmpVec.set(ev.wx, ev.wy, ev.wz),
                Math.round(6 + ev.intensity * 16),
                6 + ev.intensity * 11,
                ev.type === 'obstacle'
                  ? ['#f8fafc', '#cbd5e1', '#fb923c']
                  : ['#fde047', '#fb923c', '#f8fafc'],
                0.55
              );

              if (involvesPlayer) {
                camShake = Math.max(camShake, THREE.MathUtils.clamp(0.14 + ev.intensity * 0.44, 0.14, 0.58));
                audio.playImpact(ev.intensity, ev.type === 'obstacle' ? 'rock' : 'car');
                if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                  navigator.vibrate(Math.round(22 + ev.intensity * 68));
                }
                if (ev.intensity > 0.45 && currentCrowd) {
                  currentCrowd.triggerEvent('crash', tmpVec.set(ev.wx, ev.wy, ev.wz), 56, ev.intensity);
                  audio.playCrowdBurst('gasp', ev.intensity, 0);
                }
              }
            }
          }

          // Re-sync car forward/lateral speed scalars and light damage smoke
          for (let ri = 0; ri < racers.length; ri += 1) {
            const rr = racers[ri];
            rr.speed = rr.vx * Math.sin(rr.heading) + rr.vz * Math.cos(rr.heading);
            rr.latVel = rr.vx * (-Math.cos(rr.heading)) + rr.vz * Math.sin(rr.heading);
            if (damageEnabledRef.current && rr.health < 55 && Math.random() < 0.18) {
              const sFrac = 1 - rr.health / 55;
              tmpVec.set(rr.wx + (Math.random() - 0.5) * 0.7, rr.wy + 1.25, rr.wz + (Math.random() - 0.5) * 0.7);
              tmpLook.set((Math.random() - 0.5) * 1.4, 2.5 + sFrac * 2.5, (Math.random() - 0.5) * 1.4);
              wheelSpray.emit(tmpVec, tmpLook, sFrac > 0.5 ? '#334155' : '#94a3b8', 0.45 + sFrac * 0.35);
            }
          }

          // Feathered tire track decals aligned to rear wheels & surface normal
          if (player && !player.airborne && Math.hypot(player.vx, player.vz) > 10 && player.surface !== 'bridge') {
            tireAccum += dt;
            if (tireAccum > 0.04) {
              tireAccum = 0;
              const pSp = track.sampleAtS(player.s, cameraTrackSample ?? undefined);
              const pQuat = racerOrientations.get(player.id);
              const carLocalXX = Math.cos(player.heading);
              const carLocalXZ = -Math.sin(player.heading);
              const carFwdX = Math.sin(player.heading);
              const carFwdZ = Math.cos(player.heading);
              if (pQuat) {
                tmNormalFromQuat: {
                  tmpNormal.set(0, 1, 0).applyQuaternion(pQuat).normalize();
                  tmForward.set(carFwdX, 0, carFwdZ).projectOnPlane(tmpNormal).normalize();
                  tmRight.crossVectors(tmpNormal, tmForward).normalize();
                  tmBasis.makeBasis(tmRight, tmpNormal, tmForward);
                  tmQuat.setFromRotationMatrix(tmBasis);
                  break tmNormalFromQuat;
                }
              }
              for (const side of [-1.14, 1.14]) {
                const tx = player.wx + carLocalXX * side - carFwdX * 1.1;
                const tz = player.wz + carLocalXZ * side - carFwdZ * 1.1;
                const latOff = (tx - pSp.pos.x) * pSp.right.x + (tz - pSp.pos.z) * pSp.right.z;
                tmDummy.position.set(tx, player.wy + Math.max(0, latOff * pSp.right.y * 0.05) + 0.05, tz);
                tmDummy.quaternion.copy(tmQuat);
                tmDummy.scale.set(1, 1, 1);
                tmDummy.updateMatrix();
                tireMarks.setMatrixAt(tireCursor, tmDummy.matrix);
                tireCursor = (tireCursor + 1) % TIRE_MARK_MAX;
              }
              tireMarks.instanceMatrix.needsUpdate = true;
            }
          }

          // Sort live race standings without allocating a new array each physics step.
          standingsScratch.length = 0;
          for (const racer of racers) standingsScratch.push(racer);
          standingsScratch.sort(compareRacerProgress);
          for (let idx = 0; idx < standingsScratch.length; idx += 1) {
            standingsScratch[idx].place = idx + 1;
          }
          if (crowdOvertakeCooldown > 0) crowdOvertakeCooldown -= dt;
          if (player && curPhase === 'RACING') {
            if (player.place < lastPlayerPlace && crowdOvertakeCooldown <= 0 && raceElapsed > 2.5) {
              crowdOvertakeCooldown = 2.4;
              currentCrowd?.triggerEvent('overtake', tmpVec.set(player.wx, player.wy, player.wz), 70, 0.95);
              audio.playCrowdBurst('cheer', 0.82, 0);
            }
            lastPlayerPlace = player.place;
          }

          // Zone banner callout as player crosses recognizable sections
          if (player) {
            const progFrac = player.s / track.totalLength;
            const zIdx = track.zones.findIndex((z, idx) => {
              const nextT = idx < track.zones.length - 1 ? track.zones[idx + 1].t : 1.0;
              return progFrac >= z.t && progFrac < nextT;
            });
            if (zIdx >= 0 && zIdx !== lastZoneIdx) {
              lastZoneIdx = zIdx;
              zoneBanner = track.zones[zIdx].label;
              zoneBannerTimer = 2.0;
            }
          }

          if (curPhase === 'FINISH_REPLAY') {
            replayTimer -= dt;
            fireworkTimer -= dt;
            if (fireworkTimer <= 0 && player) {
              fireworkTimer = 0.42;
              const fx = player.wx + (Math.random() - 0.5) * 28;
              const fy = player.wy + 16 + Math.random() * 8;
              const fz = player.wz + (Math.random() - 0.5) * 28;
              spray.emitBurst(
                tmpVec.set(fx, fy, fz),
                42,
                16,
                ['#facc15', '#38bdf8', '#f43f5e', '#a855f7', '#34d399'],
                1.4
              );
              confetti.emitBurst(tmpVec.set(player.wx, player.wy + 8, player.wz), 24, 15, 11);
            }
            if (replayTimer <= 0) transitionRunPhase(RaceRunPhase.Results);
          }
        }

        // Update world VFX & positional audio inside physics step for deterministic pacing
        if (player) {
          playerWorldPos.set(player.wx, player.wy, player.wz);
        }
        rivalFocusPositions.length = 0;
        let rfpIdx = 0;
        for (let ri = 0; ri < racers.length; ri += 1) {
          const rr = racers[ri];
          if (!rr.isPlayer && rfpIdx < rivalFocusPool.length) {
            rivalFocusPool[rfpIdx].set(rr.wx, rr.wy, rr.wz);
            rivalFocusPositions.push(rivalFocusPool[rfpIdx]);
            rfpIdx += 1;
          }
        }
        const crowdProx = currentCrowd
          ? currentCrowd.update(
              t,
              playerWorldPos,
              curPhase === 'FINISH_REPLAY' || curPhase === 'RESULTS',
              player ? Math.hypot(player.vx, player.vz) : 0,
              { cameraPos: camera.position, extraFocusPositions: rivalFocusPositions }
            )
          : 0;
        const crowdTel = currentCrowd?.getTelemetry();
        currentAmbientNpcs?.update(t, dt, playerWorldPos, camera.position);
        npcDebugFrameCount += 1;
        if (npcDebugFrameCount % 10 === 0) {
          const amb = currentAmbientNpcs?.getStateSummary();
          const mergedStates: Record<string, number> = {
            ...(amb?.states ?? {}),
            racing: racers.filter((r) => !r.isPlayer && !r.finished).length,
            finished: racers.filter((r) => !r.isPlayer && r.finished).length,
          };
          const crowdTotal = currentCrowd?.count ?? 0;
          npcDebugStore.publish({
            scene: 'Snow Drifter Racing',
            total: crowdTotal + (amb?.total ?? 0) + Math.max(0, racers.length - 1),
            active: (amb?.active ?? 0) + Math.max(0, racers.length - 1),
            pooled: amb?.pooled ?? 0,
            crowdCount: crowdTotal,
            ambientCount: amb?.total ?? 0,
            nearCount: amb?.nearCount ?? 0,
            midCount: amb?.midCount ?? 0,
            farCount: amb?.farCount ?? 0,
            updateMs: amb?.updateMs ?? 0,
            states: mergedStates,
          });
        }
        currentSnow?.update(dt, playerWorldPos);
        spray.update(dt);
        wheelSpray.update(dt);
        confetti.update(dt);

        audio.updateContinuous(
          player ? Math.hypot(player.vx, player.vz) / Math.max(1, tuning.baseTopSpeed) : 0,
          Boolean(player?.drifting),
          crowdProx,
          curPhase === 'RACING' || curPhase === 'COUNTDOWN' || curPhase === 'FINISH_REPLAY',
          Boolean(player && player.boostIntensity > 0.12),
          crowdTel?.excitement ?? 0.35,
          crowdTel?.pan ?? 0
        );

        camShake = Math.max(0, camShake - dt * tuning.shakeRate * 0.14);

        if (zoneBannerTimer > 0) {
          zoneBannerTimer -= dt;
          if (zoneBannerTimer <= 0) zoneBanner = null;
        }

        // Push minimap & HUD snapshots at ~12Hz
        hudAccum += dt;
        if (hudAccum >= 0.08 && player) {
          hudAccum = 0;
          minimapRef.current = {
            outline: track.minimapOutline,
            racers: racers.map((r) => ({
              id: r.id,
              x: r.wx,
              z: r.wz,
              isPlayer: r.isPlayer,
              color: r.accentHex,
              place: r.place,
            })),
            pickups: track.pickups
              .filter((p) => t >= p.respawnAt)
              .map((p) => ({ x: p.wx, z: p.wz, kind: p.kind })),
          };
          drawMinimap();

          setHud({
            phase: curPhase,
            place: player.place,
            totalRacers: racers.length,
            lap: Math.min(totalLaps, player.lap),
            totalLaps,
            speedKmh: Math.round(Math.hypot(player.vx, player.vz) * 3.6),
            nitro: Math.round(player.nitro),
            drifting: player.drifting,
            onIce: player.surface === 'ice',
            inTunnel: player.inTunnel,
            surface: player.surface,
            shieldSec: Math.ceil(Math.max(0, player.shieldTimer)),
            boostActive: player.boostIntensity > 0.08,
            raceTime: raceElapsed,
            countdownStep: Math.max(0, Math.ceil(countdownTimer)),
            progressPct: Math.min(100, Math.round((player.totalProgress / (track.totalLength * totalLaps)) * 100)),
            zoneBanner,
            quality: qualityRef.current,
            fps: rawDt > 0 ? Math.min(120, Math.round(1 / rawDt)) : 60,
            coinsCollected,
            trackName: track.theme.name,
            isReversed: track.isReversed,
            isNight: track.isNight,
            mechanicLabel: activeLevelRef.current.mechanicLabel,
            objectiveType: activeLevelRef.current.objectiveType,
            timeAttackLeftSec,
            windActive,
            eliminatedCount: eliminatedIds.size,
            healthPct: Math.round(player.health),
            damageEnabled: damageEnabledRef.current,
            nitroCooldownSec: player.nitroCooldown,
            nitroLow: player.nitro <= GAME_FEEL.nitro.lowWarningThreshold,
            slipstreaming: player.slipstreaming,
            boostIntensity: player.boostIntensity,
          });
        }
        }
      }

      debugPhysicsTimeTotal += performance.now() - physicsStartedAt;
      curPhase = phaseRef.current;
      const interpolationAlpha = THREE.MathUtils.clamp(
        physicsAccumulator / fixedStep,
        0,
        1
      );
      const tuningNow = racingTuningRef.current;

      // RENDER INTERPOLATION: Interpolate all buggy rigs + wheels + suspension + chase camera AFTER physics!
      if (track) {
        const baseWheelHeights = [0.54, 0.54, 0.6, 0.6];
        let interpPlayer: RacerState | null = null;
        for (const racer of racers) {
          const pose = previousRacerPose.get(racer.id);
          const rig = buggyRigs.get(racer.id);
          if (!rig) continue;
          const orientation = racerOrientations.get(racer.id);
          const ws = suspensionStates.get(racer.id);
          const spinNow = wheelSpinAngles.get(racer.id) ?? 0;

          if (pose) {
            const ix = THREE.MathUtils.lerp(pose.wx, racer.wx, interpolationAlpha);
            const iy = THREE.MathUtils.lerp(pose.wy, racer.wy, interpolationAlpha);
            const iz = THREE.MathUtils.lerp(pose.wz, racer.wz, interpolationAlpha);
            const ibounce = THREE.MathUtils.lerp(pose.suspensionBounce, racer.suspensionBounce, interpolationAlpha);
            rig.root.position.set(ix, iy + ibounce, iz);
            if (orientation) {
              rig.root.quaternion.copy(pose.orientation).slerp(orientation, interpolationAlpha);
            }
            rig.bodyGroup.rotation.x = THREE.MathUtils.lerp(pose.pitch, racer.pitch, interpolationAlpha);
            const jiggle = racer.jiggleAmp > 0.005 ? Math.sin(racer.jigglePhase) * racer.jiggleAmp : 0;
            rig.bodyGroup.rotation.z =
              THREE.MathUtils.lerp(pose.roll, racer.roll, interpolationAlpha) + jiggle * 0.45;
            rig.bodyGroup.position.y = Math.abs(jiggle) * 0.16;

            const iSteer = THREE.MathUtils.lerp(pose.steerInput, racer.steerInput, interpolationAlpha);
            rig.wheelPivots[0].rotation.y = -iSteer * 0.44;
            rig.wheelPivots[1].rotation.y = -iSteer * 0.44;
            rig.driverRoot.rotation.y = iSteer * 0.28 + Math.sin(racer.s * 0.1) * 0.04;

            if (ws) {
              for (let wi = 0; wi < 4; wi += 1) {
                rig.wheelPivots[wi].position.y =
                  baseWheelHeights[wi] +
                  THREE.MathUtils.lerp(pose.wheelTravels[wi], ws[wi].travel, interpolationAlpha);
              }
            }
            const iSpin = THREE.MathUtils.lerp(pose.wheelSpin, spinNow, interpolationAlpha);
            for (const wm of rig.wheelMeshes) {
              wm.rotation.x = iSpin;
            }

            if (racer.isPlayer) {
              interpPlayer = racer;
              interpPlayerPos.set(ix, iy + ibounce, iz);
              interpPlayerVel.set(
                THREE.MathUtils.lerp(pose.vx, racer.vx, interpolationAlpha),
                0,
                THREE.MathUtils.lerp(pose.vz, racer.vz, interpolationAlpha)
              );
              interpPlayerFwd.set(0, 0, 1).applyQuaternion(rig.root.quaternion).setY(0).normalize();
            }
          } else {
            rig.root.position.set(racer.wx, racer.wy + racer.suspensionBounce, racer.wz);
            if (orientation) rig.root.quaternion.copy(orientation);
            if (racer.isPlayer) {
              interpPlayer = racer;
              interpPlayerPos.set(racer.wx, racer.wy + racer.suspensionBounce, racer.wz);
              interpPlayerVel.set(racer.vx, 0, racer.vz);
              interpPlayerFwd.set(Math.sin(racer.heading), 0, Math.cos(racer.heading));
            }
          }

          rig.shieldBubble.visible = racer.shieldTimer > 0;
          rig.nitroFlames.forEach((f) => {
            f.visible = racer.boostIntensity > 0.04;
            if (f.visible) {
              const s = 0.35 + racer.boostIntensity * (0.75 + Math.random() * 0.45);
              f.scale.set(0.6 + racer.boostIntensity * 0.45, s, 0.6 + racer.boostIntensity * 0.45);
            }
          });
          rig.brakeLights.forEach((bl) => {
            const bm = bl.material as THREE.MeshBasicMaterial;
            bm.color.set(racer.drifting || (racer.isPlayer && keysRef.current['s']) ? '#ff1e3a' : '#7f1d1d');
          });
          rig.setHitFlash(racer.hitFlash);
          rig.setDamageVisual(damageEnabledRef.current ? racer.health / racer.maxHealth : 1);
          rig.setCollisionEmote(racer.collisionEmote);
          if (rig.emoteSprite && (racer.aiFinishEmote || racer.collisionEmote)) {
            const bob = racer.aiFinishEmote === 'cheer'
              ? Math.abs(Math.sin(t * 7.5 + racer.place)) * 0.65
              : racer.collisionEmote
              ? Math.abs(Math.sin(t * 14)) * 0.3
              : Math.sin(t * 16 + racer.place) * 0.14;
            rig.emoteSprite.position.set(
              racer.aiFinishEmote === 'frustrated' ? Math.sin(t * 22) * 0.16 : 0,
              4.4 + bob,
              0
            );
          }
        }

        // C. CHASE CAMERA (updated AFTER physics using INTERPOLATED player transforms!)
        if (interpPlayer && curPhase !== 'INTRO') {
          const pSp = track.sampleAtS(interpPlayer.s, cameraTrackSample ?? undefined);
          if (curPhase === 'FINISH_REPLAY') {
            camTargetPos.set(
              interpPlayerPos.x + pSp.right.x * 16 + pSp.tangent.x * 10,
              interpPlayerPos.y + 6.5,
              interpPlayerPos.z + pSp.right.z * 16 + pSp.tangent.z * 10
            );
            camTargetLook.set(interpPlayerPos.x, interpPlayerPos.y + 1.5, interpPlayerPos.z);
            camPos.lerp(camTargetPos, 1 - Math.exp(-tuningNow.replayRate * rawDt));
            camLook.lerp(camTargetLook, 1 - Math.exp(-tuningNow.replayRate * rawDt));
            camera.position.copy(camPos);
            camera.lookAt(camLook);
          } else {
            const speedMag = interpPlayerVel.length();
            const speedNorm = THREE.MathUtils.clamp(
              speedMag / Math.max(1, tuningNow.baseTopSpeed),
              0,
              1.25
            );
            const speedNorm01 = Math.min(1, speedNorm);
            const targetFov = THREE.MathUtils.clamp(
              tuningNow.fovMin +
                (tuningNow.fovMax - tuningNow.fovMin) * speedNorm01 +
                interpPlayer.boostIntensity * GAME_FEEL.nitro.cameraFovBoost,
              tuningNow.fovMin,
              tuningNow.fovMax + GAME_FEEL.nitro.cameraFovBoost + 1
            );
            camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, tuningNow.fovRate, rawDt);
            camera.updateProjectionMatrix();

            // Yaw follows the car's VELOCITY direction (blended toward heading at low speed) so camera swings out during drifts!
            const velBlend = THREE.MathUtils.clamp((speedMag - 3.5) / 14, 0, 1);
            velocityForward.copy(interpPlayerFwd);
            if (speedMag > 0.5) {
              tmpVec.copy(interpPlayerVel).divideScalar(speedMag);
              velocityForward.lerp(tmpVec, velBlend).setY(0);
            }
            if (velocityForward.lengthSq() < 0.001) velocityForward.copy(interpPlayerFwd);
            velocityForward.normalize();

            const backDist =
              tuningNow.distance +
              tuningNow.highSpeedPullback * speedNorm01 +
              interpPlayer.boostIntensity * GAME_FEEL.nitro.cameraPullbackBoost;
            camTargetPos.set(
              interpPlayerPos.x - velocityForward.x * backDist,
              interpPlayerPos.y + tuningNow.height,
              interpPlayerPos.z - velocityForward.z * backDist
            );
            camTargetLook.set(
              interpPlayerPos.x + velocityForward.x * tuningNow.lookAhead,
              interpPlayerPos.y + 1.45,
              interpPlayerPos.z + velocityForward.z * tuningNow.lookAhead
            );

            // Exponential damping (1 - exp(-k * dt)) for silky-smooth position & look-at
            camPos.lerp(camTargetPos, 1 - Math.exp(-tuningNow.followRate * rawDt));
            camLook.lerp(camTargetLook, 1 - Math.exp(-tuningNow.lookRate * rawDt));

            const shakeAmp = camShake * (0.28 + speedNorm01 * 0.72);
            camera.position.set(
              camPos.x + Math.sin(t * 33) * shakeAmp,
              camPos.y + Math.sin(t * 25 + 1.7) * shakeAmp,
              camPos.z + Math.cos(t * 29 + 0.8) * shakeAmp * 0.6
            );
            camera.lookAt(camLook);
            // Subtle roll into corners proportional to lateral G-force / steering
            const cornerRoll = THREE.MathUtils.clamp(
              -interpPlayer.steerInput * tuningNow.cornerRoll * (0.35 + 0.65 * speedNorm01) -
                interpPlayer.latAccel * 0.0012,
              -0.085,
              0.085
            );
            camera.rotateZ(cornerRoll);
          }
        }
      }

      // Render with quality-gated Bloom + ACES + Menu Film Grain
      const qP = GRAPHICS_QUALITY_PRESETS[qualityRef.current];
      sunLight.castShadow = !isSoftGl && qP.shadows;
      renderer.shadowMap.enabled = !isSoftGl && qP.shadows;
      if (post && !isSoftGl && qP.postProcessing) {
        post.vignettePass.uniforms.uGrain.value = curPhase === 'INTRO' || curPhase === 'FINISH_REPLAY' ? 0.032 : 0.0;
        post.vignettePass.uniforms.uTime.value = t;
        post.composer.render();
      } else {
        renderer.render(scene, camera);
      }
      if (!hasLoggedFirstFrame) {
        hasLoggedFirstFrame = true;
        console.log('[SnowDrifterRacing] first frame rendered');
      }

      // Auto-downgrade graphics quality if FPS < 40 for 3.5s
      if (!isSoftGl && curPhase === 'RACING') {
        const down = fpsMonitor.update(measuredFrameDelta, qualityRef.current);
        if (down) {
          qualityRef.current = down;
          updatePrefsRef.current({ graphicsQuality: down });
          const nextP = GRAPHICS_QUALITY_PRESETS[down];
          renderer.setPixelRatio(
            Math.min(window.devicePixelRatio || 1, nextP.pixelRatioCap, pixelRatioCap)
          );
          setQualityNotice(`Graphics adjusted to ${down.toUpperCase()} for smoother framerate`);
          window.clearTimeout(qualityNoticeTimer);
          qualityNoticeTimer = window.setTimeout(() => setQualityNotice(null), 3200);
        }
      }
    };

    tick();

    return () => {
      disposed = true;
      window.clearTimeout(introSafetyTimer);
      window.clearTimeout(qualityNoticeTimer);
      skipIntroRef.current = () => {};
      cancelAnimationFrame(frameId);
      cancelAnimationFrame(initialResizeFrame);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', stepResize);
      window.removeEventListener('orientationchange', stepResize);
      cleanupWorld();
      scene.clear();
      tireMarkGeo.dispose();
      tireMarkTex.dispose();
      tireMarkMat.dispose();
      spray.dispose();
      wheelSpray.dispose();
      confetti.dispose();
      post?.dispose();
      audio.dispose();
      timer.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [drawMinimap]);

  const activeTrackMeta = useMemo(
    () => TRACK_OPTIONS.find((t) => t.id === trackId) || TRACK_OPTIONS[0],
    [trackId]
  );

  const isMobileInGame =
    isMobileDevice && (phase === 'INTRO' || phase === 'COUNTDOWN' || phase === 'RACING' || phase === 'FINISH_REPLAY');
  const speedLineOpacity =
    phase === 'RACING'
      ? THREE.MathUtils.clamp(
          (hud.speedKmh - GAME_FEEL.visuals.speedLinesStartKmh) / 160,
          0,
          1
        ) * GAME_FEEL.visuals.speedLinesMaxOpacity
      : 0;

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden rounded-2xl border border-slate-800 bg-[#081220] select-none ${
        isMobileInGame ? 'h-[100dvh] rounded-none border-0' : 'h-[76vh] min-h-[520px]'
      }`}
    >
      {/* Live 3D WebGL Viewport */}
      <div ref={mountRef} className="h-full w-full" />
      <GameDebugOverlay enabled={debugEnabled} info={debugInfo} />
      {speedLineOpacity > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            opacity: speedLineOpacity,
            backgroundImage:
              'radial-gradient(ellipse at center, transparent 35%, rgba(2,6,23,0.42) 100%), repeating-conic-gradient(from 0deg at 50% 50%, rgba(226,232,240,0.22) 0deg 0.45deg, transparent 0.45deg 9deg)',
            maskImage: 'radial-gradient(circle, transparent 0 38%, black 72%)',
            WebkitMaskImage: 'radial-gradient(circle, transparent 0 38%, black 72%)',
          }}
        />
      )}
      {debugEnabled && (phase === 'RACING' || phase === 'COUNTDOWN') && (
        <div className="absolute left-3 top-32 z-30 max-h-[60%] w-64 overflow-y-auto rounded-xl border border-cyan-400/40 bg-slate-950/95 p-3 text-white shadow-2xl">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-cyan-200">
              Live Handling Tuning
            </span>
            <button
              type="button"
              onClick={() => setRacingTuning({ ...RACING_TUNING_DEFAULTS })}
              className="rounded border border-slate-700 px-1.5 py-0.5 font-mono text-[9px] text-slate-300 hover:border-cyan-400 hover:text-white cursor-pointer"
            >
              Reset
            </button>
          </div>
          <div className="mb-2.5 flex justify-between rounded bg-slate-900/90 px-2 py-1 font-mono text-[10px] text-slate-300">
            <span>FPS: <strong className="text-emerald-300">{debugInfo.fps}</strong></span>
            <span>Phys: <strong className="text-sky-300">{debugInfo.physicsStepMs.toFixed(2)}ms</strong></span>
          </div>
          <div className="space-y-2">
            {RACING_TUNING_SLIDERS.map((slider) => (
              <label key={slider.key} className="block">
                <span className="mb-1 flex justify-between gap-2 font-mono text-[10px] text-slate-300">
                  <span>{slider.label}</span>
                  <span>{racingTuning[slider.key].toFixed(2)}</span>
                </span>
                <input
                  type="range"
                  min={slider.min}
                  max={slider.max}
                  step={slider.step}
                  value={racingTuning[slider.key]}
                  onChange={(event) =>
                    setRacingTuning((previous) => ({
                      ...previous,
                      [slider.key]: Number(event.currentTarget.value),
                    }))
                  }
                  className="h-4 w-full accent-cyan-400"
                />
              </label>
            ))}
            <label className="mt-2 flex items-center justify-between border-t border-slate-800 pt-2 font-mono text-[10px] text-slate-200 cursor-pointer">
              <span>Chassis damage model</span>
              <input
                type="checkbox"
                checked={damageEnabled}
                onChange={(e) => setDamageEnabled(e.currentTarget.checked)}
                className="h-4 w-4 accent-emerald-400"
              />
            </label>
          </div>
        </div>
      )}

      {/* LEVEL SELECT + TRACK PICKER */}
      {phase === 'LEVEL_SELECT' && (
        <div className="absolute inset-0 z-20 flex flex-col overflow-y-auto bg-[#071222]/94 p-4 sm:p-6">
          <div className="mx-auto w-full max-w-5xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {onReturnHome && (
                  <button
                    type="button"
                    onClick={onReturnHome}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-400 cursor-pointer"
                    aria-label="Home"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                )}
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl text-white">
                    Snow Drifter Racing
                  </h2>
                  <p className="text-xs text-slate-400">
                    {activeRoster.name} driving · {activeTrackMeta.subtitle}
                  </p>
                </div>
              </div>
              <SaveStatusBadge status={saveStatus} onRetry={onRetrySync} />
            </div>

            {/* 3 Distinct Alpine Tracks */}
            <div className="grid gap-2.5 sm:grid-cols-3">
              {TRACK_OPTIONS.map((t) => {
                const selected = trackId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTrackId(t.id);
                      onChangeMapId(toMapId(t.id));
                    }}
                    className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-sky-400 bg-sky-500/15 text-white'
                        : 'border-slate-800 bg-slate-900/75 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm">{t.title}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                        {t.badge}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">{t.subtitle}</p>
                  </button>
                );
              })}
            </div>

            {/* Reused 10-Level Progression Grid (with Boss, Bonus, Endless & Daily) */}
            <LevelSelectOverlay
              gameMode="car_racing"
              stageLabel={activeTrackMeta.title}
              progressDoc={progressDoc}
              selectedLevelId={selectedLevelId}
              onSelectLevel={(lvlId) => setSelectedLevelId(lvlId)}
              onPlayLevel={(lvl) => launchLevel(lvl.id)}
              onBack={() => onReturnHome?.()}
              saveStatus={saveStatus}
              onRetrySync={onRetrySync}
            />
          </div>
        </div>
      )}

      {/* LOADING SCREEN WITH PROGRESS BAR */}
      {phase === 'LOADING' && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#071324] px-6 text-center space-y-5">
          <div className="space-y-1.5">
            <p className="font-mono text-xs uppercase tracking-widest text-sky-400">
              {RACE_TRACK_THEMES[trackId].weatherLabel}
            </p>
            <h2 className="font-display text-3xl sm:text-5xl text-white">
              {RACE_TRACK_THEMES[trackId].name}
            </h2>
            <p className="text-xs text-slate-400">{loadingStage}</p>
          </div>
          <div className="w-full max-w-md space-y-2">
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-800 border border-slate-700">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 via-cyan-300 to-amber-300 transition-all duration-300"
                style={{ width: `${loadingPct}%` }}
              />
            </div>
            <div className="flex justify-between font-mono text-[11px] text-slate-400">
              <span>Loading PBR textures &amp; spline world</span>
              <span className="text-sky-300 font-bold">{loadingPct}%</span>
            </div>
          </div>
        </div>
      )}

      {/* INTRO FLY-OVER SKIP BUTTON */}
      {phase === 'INTRO' && (
        <div className="absolute inset-x-0 bottom-8 z-20 flex flex-col items-center gap-3 px-4">
          <div className="w-full max-w-lg rounded-2xl border border-sky-400/35 bg-slate-950/90 px-5 py-3 text-center shadow-2xl space-y-1.5">
            <div className="flex flex-wrap items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-wider">
              <span className="rounded bg-sky-500/20 border border-sky-400/40 px-2 py-0.5 text-sky-200">
                {activeLevelRef.current.theme?.name ?? RACE_TRACK_THEMES[trackId].name}
              </span>
              <span className="text-slate-400">
                {RACE_TRACK_THEMES[trackId].weatherLabel}
              </span>
              {activeLevelRef.current.mechanicLabel && (
                <span className="rounded bg-emerald-500/20 border border-emerald-400/45 px-2 py-0.5 text-emerald-200">
                  {activeLevelRef.current.mechanicLabel}
                </span>
              )}
            </div>
            <div className="font-display text-2xl sm:text-3xl text-white">
              Level {activeLevelRef.current.id} · {activeLevelRef.current.title}
              {hud.isReversed ? ' (Reversed)' : ''}
              {hud.isNight ? ' (Night)' : ''}
            </div>
            <div className="text-xs font-semibold text-amber-300">
              {activeLevelRef.current.objective}
            </div>
            {activeLevelRef.current.introTip && (
              <div className="text-[11px] text-slate-300">
                Tip: {activeLevelRef.current.introTip}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={skipIntro}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-sky-400 px-5 py-2 text-xs font-black uppercase tracking-wider text-slate-950 hover:bg-sky-300 cursor-pointer"
          >
            Skip Intro (Space / Tap)
          </button>
        </div>
      )}

      {/* COUNTDOWN 3-2-1-GO OVERLAY */}
      {phase === 'COUNTDOWN' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          <div className="font-display text-8xl sm:text-9xl text-amber-300 drop-shadow-[0_0_24px_rgba(251,191,36,0.75)]">
            {hud.countdownStep > 0 ? hud.countdownStep : 'GO!'}
          </div>
        </div>
      )}

      {/* ACTIVE RACING HUD (Top-left circular minimap, top-right place/lap/controls, bottom-right speed/nitro) */}
      {(phase === 'RACING' || phase === 'COUNTDOWN' || phase === 'FINISH_REPLAY') && (
        <>
          {/* Circular Radar Minimap (Top-Left) */}
          <div className="pointer-events-none absolute top-3 left-3 z-20 flex flex-col items-start gap-1.5">
            <div className="relative h-24 w-24 sm:h-28 sm:w-28 rounded-full border-2 border-sky-400/50 bg-slate-950/70 shadow-lg overflow-hidden">
              <canvas ref={minimapCanvasRef} width={112} height={112} className="h-full w-full" />
            </div>
            <div className="rounded-lg border border-slate-700/80 bg-slate-950/85 px-2.5 py-1 font-mono text-[10px] text-slate-300">
              LVL {activeLevelRef.current.id} · {hud.quality.toUpperCase()}
            </div>
          </div>

          {/* Center Zone Banner / Quality Notice */}
          {(hud.zoneBanner || qualityNotice) && (
            <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1">
              {hud.zoneBanner && (
                <div className="rounded-xl border border-amber-400/50 bg-slate-950/85 px-4 py-1.5 font-display text-lg text-amber-200 shadow-lg">
                  {hud.zoneBanner}
                </div>
              )}
              {qualityNotice && (
                <div className="rounded-lg border border-sky-400/50 bg-slate-950/90 px-3 py-1 text-[11px] font-semibold text-sky-200">
                  {qualityNotice}
                </div>
              )}
            </div>
          )}

          {/* Top-Right Race Telemetry & Controls */}
          <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
            <div className="pointer-events-none rounded-xl border border-slate-700/80 bg-slate-950/85 px-3 py-1.5 text-right tabular-nums">
              <div className="font-display text-2xl leading-none text-amber-300">
                P{hud.place}
                <span className="text-xs text-slate-400">/{hud.totalRacers}</span>
              </div>
              <div className="font-mono text-[11px] text-sky-200">
                LAP {hud.lap}/{hud.totalLaps} ·{' '}
                {hud.timeAttackLeftSec != null
                  ? `TA ${hud.timeAttackLeftSec.toFixed(1)}s`
                  : `${hud.raceTime.toFixed(1)}s`}
              </div>
              {(hud.mechanicLabel || hud.windActive) && (
                <div className="text-[9px] font-bold uppercase tracking-wider text-emerald-300 mt-0.5">
                  {hud.windActive ? 'CROSSWIND GUST' : hud.mechanicLabel}
                  {hud.objectiveType === 'collect' ? ` · ${hud.coinsCollected}/5` : ''}
                </div>
              )}
            </div>

            {isMobileInGame ? (
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open menu"
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-950/85 text-white cursor-pointer"
              >
                <Menu className="h-5 w-5" />
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-950/85 text-slate-200 hover:border-sky-400 cursor-pointer"
                  aria-label="Toggle sound"
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <NpcDebugOverlay compact />
                <button
                  type="button"
                  onClick={() => setTogglesOpen((v) => !v)}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-950/85 text-slate-200 hover:border-sky-400 cursor-pointer"
                  aria-label="Graphics & Controls"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-950/85 text-slate-200 hover:border-sky-400 cursor-pointer"
                  aria-label="Pause"
                >
                  {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-950/85 text-slate-200 hover:border-sky-400 cursor-pointer"
                  aria-label="Fullscreen"
                >
                  {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </button>
              </div>
            )}
          </div>

          {/* Bottom-Right Speedometer + Nitro Gauge */}
          <div className="pointer-events-none absolute bottom-4 right-4 z-20 flex flex-col items-end gap-1.5">
            {hud.shieldSec > 0 && (
              <div className="inline-flex items-center gap-1 rounded-md border border-violet-400/60 bg-violet-500/20 px-2 py-0.5 font-mono text-[11px] font-bold text-violet-200">
                <Shield className="h-3 w-3" /> Shield {hud.shieldSec}s
              </div>
            )}
            <div className="rounded-xl border border-slate-700/80 bg-slate-950/85 px-4 py-2 text-right tabular-nums">
              <div className="font-display text-4xl leading-none text-white">
                {hud.speedKmh}
                <span className="ml-1 font-mono text-xs text-sky-300">KM/H</span>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <Flame
                  className={`h-3.5 w-3.5 ${
                    hud.boostActive
                      ? 'text-cyan-300 animate-pulse'
                      : (hud.nitroCooldownSec ?? 0) > 0
                      ? 'text-rose-400 animate-pulse'
                      : hud.nitroLow
                      ? 'text-amber-400 animate-pulse'
                      : 'text-sky-400'
                  }`}
                />
                <div
                  className={`h-2.5 w-28 overflow-hidden rounded-full bg-slate-800 border ${
                    (hud.nitroCooldownSec ?? 0) > 0
                      ? 'border-rose-500/80'
                      : hud.nitroLow
                      ? 'border-amber-400/75'
                      : 'border-slate-700'
                  }`}
                >
                  <div
                    className={`h-full rounded-full transition-all duration-75 ${
                      hud.boostActive
                        ? 'bg-gradient-to-r from-cyan-300 to-sky-100'
                        : (hud.nitroCooldownSec ?? 0) > 0
                        ? 'bg-rose-500/60'
                        : hud.nitroLow
                        ? 'bg-amber-400'
                        : 'bg-gradient-to-r from-sky-400 to-cyan-300'
                    }`}
                    style={{ width: `${hud.nitro}%` }}
                  />
                </div>
              </div>
              <div className="mt-0.5 font-mono text-[9px] font-bold uppercase tracking-wider">
                {(hud.nitroCooldownSec ?? 0) > 0 ? (
                  <span className="text-rose-300">
                    RECHARGING {hud.nitroCooldownSec!.toFixed(1)}s
                  </span>
                ) : hud.boostActive ? (
                  <span className="text-cyan-200">
                    BOOSTING · {hud.nitro}%
                  </span>
                ) : hud.slipstreaming ? (
                  <span className="text-emerald-300">
                    SLIPSTREAM +NITRO · {hud.nitro}%
                  </span>
                ) : hud.nitroLow ? (
                  <span className="text-amber-300">
                    LOW NITRO · {hud.nitro}%
                  </span>
                ) : (
                  <span className="text-slate-400">
                    NITRO · {hud.nitro}%
                  </span>
                )}
              </div>
              {hud.damageEnabled && (
                <div className="mt-1 flex items-center gap-2">
                  <Shield className={`h-3 w-3 ${(hud.healthPct ?? 100) < 40 ? 'text-rose-400' : 'text-emerald-400'}`} />
                  <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        (hud.healthPct ?? 100) < 40
                          ? 'bg-rose-500'
                          : (hud.healthPct ?? 100) < 70
                          ? 'bg-amber-400'
                          : 'bg-emerald-400'
                      }`}
                      style={{ width: `${hud.healthPct ?? 100}%` }}
                    />
                  </div>
                </div>
              )}
              {(hud.drifting || hud.surface !== 'packed' || hud.inTunnel) && (
                <div className="mt-1 font-mono text-[10px] font-bold text-cyan-300">
                  {hud.drifting
                    ? 'DRIFTING +NITRO'
                    : hud.surface === 'ice'
                    ? 'GLACIER ICE · LOW GRIP'
                    : hud.surface === 'offroad'
                    ? 'OFF-ROAD BANK'
                    : hud.surface === 'loose'
                    ? 'LOOSE SNOW'
                    : hud.inTunnel
                    ? 'ICE CAVE'
                    : 'BRIDGE'}
                </div>
              )}
            </div>
          </div>

          {/* Finish Replay label */}
          {phase === 'FINISH_REPLAY' && (
            <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-20 rounded-xl border border-amber-400/60 bg-slate-950/90 px-5 py-2 text-center">
              <div className="font-display text-2xl text-amber-300">FINISH!</div>
              <div className="font-mono text-[11px] text-slate-300">Slow-Motion Trackside Replay</div>
            </div>
          )}

          {/* Mobile Touch Controls */}
          {showTouchControls && phase === 'RACING' && (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex items-end justify-between px-4">
              <div className="pointer-events-auto flex items-center gap-2.5">
                <button
                  type="button"
                  onPointerDown={() => { touchInputRef.current.steer = -1; }}
                  onPointerUp={() => { touchInputRef.current.steer = 0; }}
                  onPointerCancel={() => { touchInputRef.current.steer = 0; }}
                  className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-sky-400/65 bg-slate-950/75 text-xl font-black text-sky-200 active:bg-sky-400 active:text-slate-950 touch-none"
                  aria-label="Steer Left"
                >
                  ◀
                </button>
                <button
                  type="button"
                  onPointerDown={() => { touchInputRef.current.steer = 1; }}
                  onPointerUp={() => { touchInputRef.current.steer = 0; }}
                  onPointerCancel={() => { touchInputRef.current.steer = 0; }}
                  className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-sky-400/65 bg-slate-950/75 text-xl font-black text-sky-200 active:bg-sky-400 active:text-slate-950 touch-none"
                  aria-label="Steer Right"
                >
                  ▶
                </button>
              </div>
              <div className="pointer-events-auto flex items-end gap-2.5">
                <button
                  type="button"
                  onPointerDown={() => { touchInputRef.current.drift = true; }}
                  onPointerUp={() => { touchInputRef.current.drift = false; }}
                  onPointerCancel={() => { touchInputRef.current.drift = false; }}
                  className="flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-amber-400/70 bg-slate-950/75 text-[10px] font-bold text-amber-200 active:bg-amber-400 active:text-slate-950 touch-none"
                >
                  Drift
                </button>
                <button
                  type="button"
                  onPointerDown={() => { keysRef.current['__nitro_hold'] = true; triggerNitroBoost(); }}
                  onPointerUp={() => { keysRef.current['__nitro_hold'] = false; }}
                  onPointerCancel={() => { keysRef.current['__nitro_hold'] = false; }}
                  className="flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-cyan-400/75 bg-slate-950/75 text-[10px] font-bold text-cyan-200 active:bg-cyan-400 active:text-slate-950 touch-none"
                >
                  <Wind className="h-4 w-4" />
                  Nitro
                </button>
                <button
                  type="button"
                  onPointerDown={() => { touchInputRef.current.gas = true; }}
                  onPointerUp={() => { touchInputRef.current.gas = false; }}
                  onPointerCancel={() => { touchInputRef.current.gas = false; }}
                  className="flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 border-emerald-400/75 bg-slate-950/80 text-xs font-black text-emerald-200 active:bg-emerald-400 active:text-slate-950 touch-none"
                >
                  Gas
                </button>
              </div>
            </div>
          )}

          {/* Desktop Controls Hint */}
          {!isMobileDevice && phase === 'RACING' && (
            <div className="pointer-events-none absolute bottom-4 left-4 z-20 rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-1.5 font-mono text-[11px] text-slate-300">
              W/S Gas·Brake · A/D Steer · SHIFT Drift · SPACE Nitro · P Pause
            </div>
          )}
        </>
      )}

      {/* PAUSE OVERLAY */}
      {paused && (phase === 'RACING' || phase === 'COUNTDOWN') && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-xs space-y-3 rounded-2xl border border-slate-700 bg-[#0D1C30] p-6 text-center">
            <h3 className="font-display text-3xl text-white">Paused</h3>
            <button
              type="button"
              onClick={() => setPaused(false)}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-sky-400 font-bold text-slate-950 hover:bg-sky-300 cursor-pointer"
            >
              <Play className="h-4 w-4" /> Resume
            </button>
            <button
              type="button"
              onClick={() => launchLevel(selectedLevelId)}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-900 font-semibold text-white hover:border-sky-400 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" /> Restart Race
            </button>
            <button
              type="button"
              onClick={() => {
                setPaused(false);
                phaseRef.current = 'LEVEL_SELECT';
                setPhase('LEVEL_SELECT');
              }}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
            >
              <Home className="h-4 w-4" /> Level Select
            </button>
          </div>
        </div>
      )}

      {/* PODIUM RESULTS + LEVEL PROGRESSION SAVE */}
      {phase === 'RESULTS' && levelCompleteData && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center overflow-y-auto bg-slate-950/88 p-4 gap-4">
          {podium.length > 0 && (
            <div className="w-full max-w-lg rounded-2xl border border-amber-400/40 bg-[#0B192C] p-4 space-y-2.5">
              <div className="flex items-center justify-center gap-2 text-amber-300 font-display text-2xl">
                <Trophy className="h-6 w-6" /> Top 3 Podium
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                {podium.map((entry) => (
                  <div
                    key={entry.place}
                    className={`rounded-xl border p-2.5 ${
                      entry.isPlayer
                        ? 'border-sky-400 bg-sky-500/15'
                        : 'border-slate-700 bg-slate-900/80'
                    }`}
                  >
                    <div className="font-display text-xl text-amber-300">#{entry.place}</div>
                    <div className="text-xs font-bold text-white truncate">{entry.name}</div>
                    <div className="font-mono text-[10px] text-slate-400">{entry.time.toFixed(1)}s</div>
                  </div>
                ))}
              </div>
            </div>
          )}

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
            hasNextLevel={Boolean(getNextRegularLevelId(levelCompleteData.level.id))}
            saveStatus={saveStatus}
            onRetrySync={onRetrySync}
            onNextLevel={() => {
              const nxt = getNextRegularLevelId(levelCompleteData.level.id);
              if (nxt) launchLevel(nxt);
              else setPhase('LEVEL_SELECT');
            }}
            onRetry={() => launchLevel(levelCompleteData.level.id)}
            onLevelSelect={() => setPhase('LEVEL_SELECT')}
          />
        </div>
      )}

      {/* Mobile Rotate Overlay + Toggles Drawer */}
      {isMobileDevice && isPortrait && mobilePrefs.requireLandscape && (phase === 'RACING' || phase === 'COUNTDOWN') && (
        <MobileRotateOverlay
          gameName="Snow Drifter Racing"
          prefs={mobilePrefs}
          showTouchControls={showTouchControls}
          muted={muted}
          onUpdatePrefs={updateMobilePrefs}
          onToggleMute={() => setMuted((m) => !m)}
          onRotateNow={() => requestLandscapeOrientation(containerRef.current)}
          onReturnMenu={() => setPhase('LEVEL_SELECT')}
        />
      )}

      {mobileMenuOpen && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="w-full max-w-xs space-y-2.5 rounded-2xl border border-slate-700 bg-[#0D1C30] p-5">
            <div className="flex items-center justify-between">
              <span className="font-display text-xl text-white">Race Menu</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="text-slate-400 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => { setMobileMenuOpen(false); setTogglesOpen(true); }}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-900 text-sm font-semibold text-white cursor-pointer"
            >
              <SlidersHorizontal className="h-4 w-4" /> Graphics &amp; Toggles
            </button>
            <button
              type="button"
              onClick={() => { setMobileMenuOpen(false); setPhase('LEVEL_SELECT'); }}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-700 text-sm font-semibold text-slate-300 cursor-pointer"
            >
              <Home className="h-4 w-4" /> Level Select
            </button>
          </div>
        </div>
      )}

      <MobileTogglesDrawer
        open={togglesOpen}
        onClose={() => setTogglesOpen(false)}
        prefs={mobilePrefs}
        showTouchControls={showTouchControls}
        onUpdatePrefs={updateMobilePrefs}
        muted={muted}
        onToggleMute={() => setMuted((m) => !m)}
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
        debugEnabled={debugEnabled}
        debugInfo={debugInfo}
        onToggleDebug={() => setDebugEnabled((enabled) => !enabled)}
      />
    </div>
  );
};
