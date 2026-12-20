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
  buildInstancedCrowd,
  buildParticlePool,
  buildSnowfallLayers,
  type CrowdSystem,
} from '../racing/crowdAndVfx';
import {
  normalizeRaceTrackId,
  type MinimapSnapshot,
  type RaceHudSnapshot,
  type RacePhase,
  RaceRunPhase,
  type RaceTrackId,
  type RacerState,
} from '../racing/racingTypes';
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

const RIVAL_ROSTER: Array<{ name: string; characterId: CharacterId; colorway: YetiColorId; accentHex: string }> = [
  { name: 'Walrus V8', characterId: 'walrus', colorway: 'midnight_cyan', accentHex: '#14b8a6' },
  { name: 'Ika Drift', characterId: 'ika', colorway: 'aurora_violet', accentHex: '#c084fc' },
  { name: 'NODE-X GT', characterId: 'node_x', colorway: 'obsidian_stealth', accentHex: '#22d3ee' },
  { name: 'Cetus Apex', characterId: 'cetus', colorway: 'glacier_mint', accentHex: '#10b981' },
  { name: 'Blub Turbo', characterId: 'blub', colorway: 'sunset_ember', accentHex: '#fb923c' },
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
  { key: 'engineForce', label: 'Engine force', min: 7000, max: 24000, step: 500 },
  { key: 'aerodynamicDragForce', label: 'Aero drag', min: 0.4, max: 3, step: 0.05 },
  { key: 'packedSnowGrip', label: 'Packed snow grip', min: 3, max: 14, step: 0.25 },
  { key: 'iceGrip', label: 'Ice grip', min: 1, max: 7, step: 0.1 },
  { key: 'stiffness', label: 'Suspension stiffness', min: 30, max: 160, step: 2 },
  { key: 'damping', label: 'Suspension damping', min: 4, max: 25, step: 0.5 },
  { key: 'followRate', label: 'Camera stiffness', min: 3, max: 18, step: 0.5 },
  { key: 'fovMax', label: 'Maximum FOV', min: 70, max: 100, step: 1 },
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
    nitro: 100,
    drifting: false,
    onIce: false,
    inTunnel: false,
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
      const chosenTrack = overrideTrack ?? trackId;
      activeRaceTrackRef.current = chosenTrack;
      activeLevelRef.current = lvl;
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

    // Persistent tire mark decal ring buffer on snow
    const tireMarkGeo = new THREE.PlaneGeometry(0.62, 1.35);
    tireMarkGeo.rotateX(-Math.PI / 2);
    const tireMarkMat = new THREE.MeshBasicMaterial({
      color: '#1e293b',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const tireMarks = new THREE.InstancedMesh(tireMarkGeo, tireMarkMat, TIRE_MARK_MAX);
    tireMarks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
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

    // Wheel spray + fireworks particle pool
    const spray = buildParticlePool(setupIsMobile ? 220 : 360);
    scene.add(spray.points);
    const wheelSpray = buildParticlePool(setupIsMobile ? 180 : 420);
    scene.add(wheelSpray.points);

    // Live track / crowd / snowfall / buggy state
    let currentAssets: RacingAssetBundle | null = null;
    let currentTrack: BuiltRaceTrack | null = null;
    let currentCrowd: CrowdSystem | null = null;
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
    let disposed = false;
    let introSafetyTimer = 0;
    let qualityNoticeTimer = 0;
    const introDuration = 4.8;

    const cleanupWorld = () => {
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
        const isReversed = levelNum >= 4 && levelNum % 2 === 0;
        const isNight = levelNum === 5 || levelNum >= 8 || lvl.kind === 'boss';
        totalLaps = lvl.kind === 'bonus' ? 2 : Math.min(4, Math.max(2, lvl.laps ?? 3));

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
        wheelGroundTargets.push(built.roadMesh);
        cameraTrackSample = makeTrackSampleScratch(built.samples[0]);
        scene.add(built.group);
        scene.background = assets.skyMap;
        scene.environment = assets.skyMap;
        scene.fog = new THREE.FogExp2(built.theme.fogColor, built.theme.fogDensity);

        hemiLight.color.set(built.theme.ambientSky);
        hemiLight.groundColor.set(built.theme.ambientGround);
        hemiLight.intensity = built.theme.ambientIntensity;
        sunLight.color.set(built.theme.sunColor);
        sunLight.intensity = built.theme.sunIntensity;
        sunLight.position.set(...built.theme.sunPos);
        rimLight.color.set(built.theme.rimColor);
        rimLight.intensity = built.theme.rimIntensity;

        const maxCrowd = isMobile ? 88 : qualityRef.current === 'high' ? 240 : 150;
        currentCrowd = buildInstancedCrowd(built.crowdAnchors, maxCrowd);
        scene.add(currentCrowd.group);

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
        const skillBase = 0.78 + Math.min(0.28, (levelNum - 1) * 0.032);
        const gridSpecs = [
          {
            id: 'player',
            name: playerName || activeRoster.name,
            isPlayer: true,
            characterId: activeCharId,
            colorway: selectedColorway,
            accentHex: activeRoster.colors.accentHex,
            skill: charMults.speedMult,
          },
          ...RIVAL_ROSTER.map((r, idx) => ({
            id: `ai_${idx}`,
            name: lvl.kind === 'boss' && idx === 0 && lvl.boss ? lvl.boss.name : r.name,
            isPlayer: false,
            characterId: r.characterId,
            colorway: r.colorway,
            accentHex: lvl.kind === 'boss' && idx === 0 && lvl.boss ? lvl.boss.accentHex : r.accentHex,
            skill: skillBase + idx * 0.035,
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
            speed: 0,
            latVel: 0,
            heading: Math.atan2(sp.tangent.x, sp.tangent.z),
            driftAngle: 0,
            drifting: false,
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
            nitro: 100,
            boostTimer: 0,
            shieldTimer: 0,
            magnetTimer: 0,
            hitFlash: 0,
            aiBaseSkill: spec.skill,
            aiPreferredLine: (idx % 3 - 1) * 3.1,
            aiAggression: 0.5 + (idx % 3) * 0.2,
            wx,
            wy,
            wz,
          };
        });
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
          mapId: completedTrackId,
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
        mapId: completedTrackId,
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
    const velocityForward = new THREE.Vector3();
    const worldUp = new THREE.Vector3(0, 1, 0);
    const surfaceNormal = new THREE.Vector3(0, 1, 0);
    const surfaceRight = new THREE.Vector3(1, 0, 0);
    const surfaceForward = new THREE.Vector3(0, 0, 1);
    const terrainBasis = new THREE.Matrix4();
    const targetBodyQuaternion = new THREE.Quaternion();
    const wheelRaycaster = new THREE.Raycaster();
    const wheelRayOrigin = new THREE.Vector3();
    const wheelRayDown = new THREE.Vector3(0, -1, 0);
    const wheelRayHits: THREE.Intersection[] = [];
    const wheelOffsets: Array<[number, number]> = [
      [-1.12, 1.18],
      [1.12, 1.18],
      [-1.18, -1.16],
      [1.18, -1.16],
    ];
    const camPos = new THREE.Vector3(0, 18, 28);
    const camLook = new THREE.Vector3(0, 2, -20);
    const playerWorldPos = new THREE.Vector3();
    const previousRacerPose = new Map<
      string,
      {
        wx: number;
        wy: number;
        wz: number;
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
        for (const racer of racers) {
          const orientation = racerOrientations.get(racer.id) ?? new THREE.Quaternion();
          let previous = previousRacerPose.get(racer.id);
          if (!previous) {
            previous = {
              wx: racer.wx,
              wy: racer.wy,
              wz: racer.wz,
              orientation: orientation.clone(),
            };
            previousRacerPose.set(racer.id, previous);
          } else {
            previous.wx = racer.wx;
            previous.wy = racer.wy;
            previous.wz = racer.wz;
            previous.orientation.copy(orientation);
          }
        }
        camera.position.copy(currentCameraPosition);
        camera.quaternion.copy(currentCameraQuaternion);
        camera.fov = currentCameraFov;
        previousCameraPosition.copy(currentCameraPosition);
        previousCameraQuaternion.copy(currentCameraQuaternion);
        previousCameraFov = currentCameraFov;
        if (track) {
        track.updateDynamic(t);

        const player = racers.find((r) => r.isPlayer);
        const checkpointS = track.checkpointS;

        // Update Gantry countdown signal lights (Red -> Red -> Red -> Green)
        if (curPhase === 'INTRO') {
          try {
            introTimer -= dt;
            const p = 1 - Math.max(0, introTimer / introDuration);
            const flySp = track.sampleAtS((0.18 + p * 0.82) * track.totalLength);
            camPos
              .copy(flySp.pos)
              .addScaledVector(flySp.right, Math.sin(p * Math.PI * 2) * 26)
              .add(tmpVec.set(0, 18 + (1 - p) * 14, 0));
            const ahead = track.sampleAtS((0.23 + p * 0.78) * track.totalLength);
            camLook.copy(ahead.pos).add(tmpLook.set(0, 2.5, 0));
            camera.position.lerp(camPos, 1 - Math.exp(-GAME_FEEL.camera.introRate * dt));
            camera.lookAt(camLook);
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
          }
        } else if (curPhase === 'RACING' || curPhase === 'FINISH_REPLAY') {
          if (curPhase === 'RACING') raceElapsed += dt;

          // Player + AI racing physics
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
          const nitroPressed = Boolean(k[' '] || k['__nitro_tap']);
          if (nitroPressed) nitroBufferSeconds = 0.1;
          nitroBufferSeconds = Math.max(0, nitroBufferSeconds - dt);
          const wantNitro = nitroBufferSeconds > 0;
          if (k['__nitro_tap']) k['__nitro_tap'] = false;

          // Auto-gas assist on touch devices when user steers without pressing brake
          if (sceneInputsRef.current.isMobileDevice && !playerBrake && !touch.gas && Math.abs(touch.steer) > 0.08) {
            playerGas = true;
          }

          const targetThrottle = playerGas ? 1 : playerBrake ? -0.55 : 0;
          const throttleRate =
            Math.abs(targetThrottle) > Math.abs(smoothedThrottle)
              ? tuning.throttlePressRate
              : tuning.throttleReleaseRate;
          smoothedThrottle +=
            (targetThrottle - smoothedThrottle) * (1 - Math.exp(-throttleRate * dt));

          const charStats = getCharacterStatMultipliers(sceneInputsRef.current.activeCharId);
          const playerProgress = player?.totalProgress ?? 0;

          for (const r of racers) {
            const sp = track.sampleAtS(r.s, racerTrackSamples.get(r.id));
            r.onIce = sp.isIce;
            r.onBridge = sp.isBridge;
            r.inTunnel = sp.isTunnel;

            let throttle = 0;
            let steer = 0;
            let drift = false;

            if (r.isPlayer && curPhase === 'RACING' && !r.finished) {
              throttle = smoothedThrottle;
              steer = smoothedSteer;
              drift = wantDrift && r.speed > 20 && Math.abs(steer) > 0.1;
              if (wantNitro && r.nitro >= 22 && r.boostTimer <= 0) {
                r.nitro = Math.max(0, r.nitro - 35);
                r.boostTimer = 1.6;
                nitroBufferSeconds = 0;
                camShake = Math.max(camShake, 0.42);
                audio.playBoost();
              }
            } else {
              // AI rival steering along spline with subtle rubber-banding
              throttle = 1;
              const diff = r.totalProgress - playerProgress;
              const rubberBand = diff > 95 ? 0.92 : diff < -110 ? 1.07 : 1.0;
              const targetLat = r.aiPreferredLine + Math.sin(t * 0.4 + r.aiAggression * 4) * 2.2;
              steer = THREE.MathUtils.clamp((targetLat - r.lateral) * 0.25, -1, 1);
              drift = Math.abs(sp.bank) > 0.12;
              r.aiBaseSkill = r.aiBaseSkill * 0.99 + (r.aiBaseSkill * rubberBand) * 0.01;
              if (r.boostTimer <= 0 && Math.abs(sp.bank) < 0.04 && Math.random() < 0.002 && r.nitro > 45) {
                r.nitro -= 35;
                r.boostTimer = 1.2;
              }
            }

            if (r.boostTimer > 0) r.boostTimer -= dt;
            if (r.shieldTimer > 0) r.shieldTimer -= dt;
            if (r.magnetTimer > 0) r.magnetTimer -= dt;

            const offRoad = Math.abs(r.lateral) > sp.halfWidth;
            const surfaceGrip = offRoad
              ? tuning.offRoadGrip
              : r.onIce
              ? tuning.iceGrip
              : drift
              ? tuning.looseSnowGrip
              : tuning.packedSnowGrip;
            const surfaceSpeed = offRoad
              ? tuning.offRoadSpeedMultiplier
              : r.onIce
              ? tuning.iceSpeedMultiplier
              : drift
              ? tuning.looseSnowSpeedMultiplier
              : 1;
            const topSpeed =
              tuning.baseTopSpeed *
              surfaceSpeed *
              (r.isPlayer ? charStats.speedMult : r.aiBaseSkill) *
              (r.boostTimer > 0 ? tuning.boostTopSpeedMultiplier : 1);
            const speedRatio = Math.abs(r.speed) / Math.max(1, topSpeed);
            if (throttle > 0) {
              const torqueCurve = Math.max(0.08, 1 - 0.34 * speedRatio * speedRatio);
              const boostForce = r.boostTimer > 0 ? tuning.boostEngineForceMultiplier : 1;
              const traction = offRoad ? 0.68 : r.onIce ? 0.84 : 1;
              const engineAcceleration =
                (tuning.engineForce * throttle * torqueCurve * boostForce * traction) /
                tuning.vehicleMassKg;
              const dragAcceleration =
                (tuning.aerodynamicDragForce * r.speed * Math.abs(r.speed) +
                  tuning.rollingResistanceForce * Math.sign(r.speed)) /
                tuning.vehicleMassKg;
              r.speed += (engineAcceleration - dragAcceleration) * dt;
            } else if (throttle < 0) {
              if (r.speed > 0) {
                r.speed = Math.max(
                  0,
                  r.speed - (tuning.brakingForce * Math.abs(throttle) * dt) / tuning.vehicleMassKg
                );
              } else {
                r.speed = Math.max(
                  -18,
                  r.speed + (tuning.reverseForce * throttle * dt) / tuning.vehicleMassKg
                );
              }
            } else {
              const dragAcceleration =
                (tuning.aerodynamicDragForce * r.speed * Math.abs(r.speed) +
                  tuning.rollingResistanceForce * Math.sign(r.speed)) /
                tuning.vehicleMassKg;
              r.speed -= dragAcceleration * dt;
              if (Math.abs(r.speed) < 0.08) r.speed = 0;
            }

            const speedTaper = THREE.MathUtils.clamp(
              1 - Math.abs(r.speed) / tuning.steeringFadeSpeed,
              0,
              1
            );
            const steeringAngle =
              steer *
              (tuning.minSteerAngle +
                (tuning.maxSteerAngle - tuning.minSteerAngle) * speedTaper);
            const desiredLatVel = THREE.MathUtils.clamp(
              r.speed * Math.tan(steeringAngle) * (drift ? 0.82 : 0.58),
              -tuning.maxLateralSpeed,
              tuning.maxLateralSpeed
            );
            const lateralGrip = surfaceGrip * (drift ? tuning.driftGripMultiplier : 1);
            r.latVel = THREE.MathUtils.lerp(
              r.latVel,
              desiredLatVel,
              1 - Math.exp(-lateralGrip * dt)
            );
            r.latVel *= Math.exp(-tuning.lateralDrag * dt * (r.onIce ? 0.055 : 0.12));
            r.lateral += r.latVel * dt;
            const slipAngle = Math.atan2(r.latVel, Math.max(Math.abs(r.speed), 1));
            r.drifting =
              (drift && Math.abs(slipAngle) > 0.075) ||
              Math.abs(slipAngle) > (r.onIce ? 0.13 : 0.24);

            // Recharge nitro when drifting smoothly!
            if (r.drifting && r.isPlayer) {
              r.nitro = Math.min(100, r.nitro + dt * 16);
            } else {
              r.nitro = Math.min(100, r.nitro + dt * 3.5);
            }

            // Barriers absorb lateral impact while preserving forward sliding speed.
            const barrierLimit = sp.halfWidth + 1.3;
            const barrierPenetration = Math.abs(r.lateral) - barrierLimit;
            if (barrierPenetration > 0) {
              const side = Math.sign(r.lateral);
              const outwardSpeed = Math.max(0, side * r.latVel);
              const response =
                barrierPenetration * tuning.wallSpring +
                outwardSpeed * tuning.wallDamping;
              r.latVel -= side * response * dt;
              r.speed *= Math.exp(-tuning.wallSpeedLoss * dt);
              if (r.isPlayer) camShake = Math.max(camShake, 0.35);
            }
            const safetyLimit = sp.halfWidth + 8;
            if (Math.abs(r.lateral) > safetyLimit) {
              r.lateral = Math.sign(r.lateral) * safetyLimit;
              r.latVel = 0;
            }

            // Advance spline distance & detect lap completion
            const prevS = r.s;
            r.s = (r.s + r.speed * dt + track.totalLength) % track.totalLength;
            if (curPhase === 'RACING' && r.speed > 0) {
              const crossedGate = (gateS: number) =>
                prevS <= r.s
                  ? gateS > prevS && gateS <= r.s
                  : gateS > prevS || gateS <= r.s;
              for (let checkpointIndex = 0; checkpointIndex < checkpointS.length; checkpointIndex += 1) {
                if (!crossedGate(checkpointS[checkpointIndex])) continue;
                r.nextCheckpointIndex =
                  checkpointIndex === r.nextCheckpointIndex
                    ? r.nextCheckpointIndex + 1
                    : 0;
              }

              if (crossedGate(0)) {
                if (!r.hasStartedLap) {
                  r.hasStartedLap = true;
                  r.nextCheckpointIndex = 0;
                } else if (r.nextCheckpointIndex === checkpointS.length) {
                  r.lapsCompleted += 1;
                  r.lap = Math.min(totalLaps, r.lapsCompleted + 1);
                  r.nextCheckpointIndex = 0;
                  if (
                    r.isPlayer &&
                    r.lapsCompleted >= totalLaps &&
                    !r.finished &&
                    transitionRunPhase(RaceRunPhase.Finishing)
                  ) {
                    r.finished = true;
                    r.finishTime = raceElapsed;
                    replayTimer = GAME_FEEL.race.finishReplaySeconds;
                    setHud((currentHud) => ({
                      ...currentHud,
                      phase: 'FINISH_REPLAY',
                      lap: totalLaps,
                      progressPct: 100,
                    }));
                    void finishRaceAndSave();
                  }
                } else {
                  r.nextCheckpointIndex = 0;
                }
              }
            }
            r.totalProgress = r.hasStartedLap
              ? r.lapsCompleted * track.totalLength + r.s
              : r.s - track.totalLength;

            // Boost pads
            for (const bp of track.boostPads) {
              if (Math.abs(r.s - bp.s) < 5.5 && Math.abs(r.lateral - bp.lateral) < bp.radius) {
                if (r.boostTimer < 0.8) {
                  r.boostTimer = 1.35;
                  r.nitro = Math.min(100, r.nitro + 18);
                  if (r.isPlayer) {
                    camShake = Math.max(camShake, 0.35);
                    audio.playBoost();
                  }
                }
              }
            }

            // Strategic pickups
            if (r.isPlayer) {
              for (const pu of track.pickups) {
                if (t < pu.respawnAt) continue;
                const d = Math.hypot(r.wx - pu.wx, r.wz - pu.wz);
                const pullR = r.magnetTimer > 0 ? 18 : 4.2;
                if (d < pullR) {
                  pu.respawnAt = t + 12;
                  audio.playPickup();
                  if (pu.kind === 'nitro') r.nitro = Math.min(100, r.nitro + 45);
                  else if (pu.kind === 'shield') r.shieldTimer = 4.5;
                  else if (pu.kind === 'magnet') r.magnetTimer = 6.5;
                  else coinsCollected += 1;
                  spray.emitBurst(tmpVec.set(pu.wx, pu.wy, pu.wz), 16, 12, ['#facc15', '#38bdf8']);
                }
              }
            }

            // Four wheel rays track the road or terrain; suspension travels independently.
            const spNew = track.sampleAtS(r.s, racerPoseSamples.get(r.id));
            r.wx = spNew.pos.x + spNew.right.x * r.lateral;
            r.wz = spNew.pos.z + spNew.right.z * r.lateral;
            r.heading = Math.atan2(spNew.tangent.x, spNew.tangent.z);
            r.driftAngle = THREE.MathUtils.lerp(
              r.driftAngle,
              THREE.MathUtils.clamp(-slipAngle, -0.48, 0.48),
              1 - Math.exp(-8 * dt)
            );
            r.steerInput = THREE.MathUtils.lerp(r.steerInput, steer, 1 - Math.exp(-12 * dt));
            const wheelState = suspensionStates.get(r.id);
            if (wheelState) {
              let averageGroundY = 0;
              const wheelSamples = racerWheelSamples.get(r.id);
              for (let wheelIndex = 0; wheelIndex < wheelOffsets.length; wheelIndex += 1) {
                const [wheelX, wheelZ] = wheelOffsets[wheelIndex];
                if (r.isPlayer) {
                  wheelRayOrigin.set(
                    spNew.pos.x +
                      spNew.right.x * (r.lateral + wheelX) +
                      spNew.tangent.x * wheelZ,
                    r.wy + tuning.restLength,
                    spNew.pos.z +
                      spNew.right.z * (r.lateral + wheelX) +
                      spNew.tangent.z * wheelZ
                  );
                  wheelRaycaster.set(wheelRayOrigin, wheelRayDown);
                  wheelRaycaster.far = tuning.restLength + 3;
                  wheelRayHits.length = 0;
                  wheelRaycaster.intersectObjects(
                    wheelGroundTargets,
                    false,
                    wheelRayHits
                  );
                  wheelState[wheelIndex].groundY =
                    wheelRayHits.length > 0 ? wheelRayHits[0].point.y : spNew.pos.y;
                } else {
                  const wheelSample = track.sampleAtS(
                    r.s + wheelZ,
                    wheelSamples?.[wheelIndex]
                  );
                  wheelState[wheelIndex].groundY =
                    wheelSample.pos.y +
                    (r.lateral + wheelX) * wheelSample.right.y +
                    wheelSample.up.y * 0.02 -
                    0.03;
                }
                averageGroundY += wheelState[wheelIndex].groundY * 0.25;
              }

              const frontHeight =
                (wheelState[0].groundY + wheelState[1].groundY) * 0.5;
              const rearHeight =
                (wheelState[2].groundY + wheelState[3].groundY) * 0.5;
              const leftHeight =
                (wheelState[0].groundY + wheelState[2].groundY) * 0.5;
              const rightHeight =
                (wheelState[1].groundY + wheelState[3].groundY) * 0.5;
              r.pitch = THREE.MathUtils.damp(
                r.pitch,
                r.boostTimer > 0 ? -0.035 : throttle < 0 ? 0.035 : 0,
                tuning.terrainAlignRate,
                dt
              );
              r.roll = THREE.MathUtils.damp(
                r.roll,
                steer * -0.075,
                tuning.terrainAlignRate,
                dt
              );

              const groundDelta = averageGroundY - r.wy;
              r.wy = averageGroundY + r.yOffset;
              r.suspensionBounce = THREE.MathUtils.damp(
                r.suspensionBounce,
                THREE.MathUtils.clamp(groundDelta * 0.12, -0.22, 0.3),
                tuning.stiffness / Math.max(1, tuning.damping),
                dt
              );
              if (r.isPlayer && Math.abs(groundDelta / dt) > 4) {
                camShake = Math.max(camShake, tuning.bumpShake);
              }

              for (const wheel of wheelState) {
                const targetTravel = THREE.MathUtils.clamp(
                  wheel.groundY - averageGroundY,
                  -tuning.maxTravel,
                  tuning.maxTravel
                );
                const springAcceleration =
                  (targetTravel - wheel.travel) * tuning.stiffness -
                  wheel.velocity * tuning.damping;
                wheel.velocity += springAcceleration * dt;
                wheel.travel = THREE.MathUtils.clamp(
                  wheel.travel + wheel.velocity * dt,
                  -tuning.maxTravel,
                  tuning.maxTravel
                );
              }
            } else {
              r.wy = spNew.pos.y + r.yOffset;
              r.pitch = THREE.MathUtils.damp(r.pitch, spNew.pos.y - sp.pos.y, tuning.terrainAlignRate, dt);
              r.roll = THREE.MathUtils.damp(r.roll, spNew.bank, tuning.terrainAlignRate, dt);
            }

            const orientation = racerOrientations.get(r.id);
            if (orientation && wheelState) {
              const frontHeight =
                (wheelState[0].groundY + wheelState[1].groundY) * 0.5;
              const rearHeight =
                (wheelState[2].groundY + wheelState[3].groundY) * 0.5;
              const leftHeight =
                (wheelState[0].groundY + wheelState[2].groundY) * 0.5;
              const rightHeight =
                (wheelState[1].groundY + wheelState[3].groundY) * 0.5;
              surfaceNormal.set(
                -(rightHeight - leftHeight) / tuning.trackWidth,
                1,
                -(frontHeight - rearHeight) / tuning.wheelBase
              ).normalize();
              surfaceForward
                .set(spNew.tangent.x, 0, spNew.tangent.z)
                .applyAxisAngle(worldUp, r.driftAngle)
                .projectOnPlane(surfaceNormal)
                .normalize();
              surfaceRight.crossVectors(surfaceNormal, surfaceForward).normalize();
              terrainBasis.makeBasis(surfaceRight, surfaceNormal, surfaceForward);
              targetBodyQuaternion.setFromRotationMatrix(terrainBasis);
              orientation.slerp(
                targetBodyQuaternion,
                1 - Math.exp(-tuning.terrainAlignRate * dt)
              );
            }

            // Wheel snow spray & persistent tire tracks
            if ((r.drifting || r.boostTimer > 0) && r.speed > 18) {
              const sprayScale = THREE.MathUtils.clamp(Math.abs(r.speed) / 48, 0.55, 1.8) *
                (offRoad ? 0.62 : r.onIce ? 0.78 : 1);
              const sprayPos = tmpVec.set(
                r.wx + (Math.random() - 0.5) * 1.6,
                r.wy + 0.35,
                r.wz + (Math.random() - 0.5) * 1.6
              );
              const sprayVel = tmpLook.set(
                -spNew.tangent.x * 6 * sprayScale + (Math.random() - 0.5) * 5,
                3.5 * sprayScale + Math.random() * 4,
                -spNew.tangent.z * 6 * sprayScale + (Math.random() - 0.5) * 5
              );
              wheelSpray.emit(
                sprayPos,
                sprayVel,
                r.boostTimer > 0 ? '#7dd3fc' : '#e2e8f0',
                0.45 * sprayScale
              );
            }
          }

          // Tire track decals behind player
          if (player && player.speed > 12) {
            tireAccum += dt;
            if (tireAccum > 0.045) {
              tireAccum = 0;
              const pSp = track.sampleAtS(player.s, cameraTrackSample ?? undefined);
              for (const side of [-1.05, 1.05]) {
                tmDummy.position.set(
                  player.wx + pSp.right.x * side,
                  player.wy + 0.07,
                  player.wz + pSp.right.z * side
                );
                tmDummy.rotation.set(0, player.heading + player.driftAngle, 0);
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
              fireworkTimer = 0.45;
              spray.emitBurst(
                tmpVec.set(
                  player.wx + (Math.random() - 0.5) * 28,
                  player.wy + 16 + Math.random() * 8,
                  player.wz + (Math.random() - 0.5) * 28
                ),
                42,
                16,
                ['#facc15', '#38bdf8', '#f43f5e', '#a855f7', '#34d399'],
                1.4
              );
            }
            if (replayTimer <= 0) transitionRunPhase(RaceRunPhase.Results);
          }
        }

        // Sync every buggy 3D rig transform + wheel spin/steer + flames/shield
        for (const r of racers) {
          const rig = buggyRigs.get(r.id);
          if (!rig) continue;
          const sp = track.sampleAtS(r.s, racerPoseSamples.get(r.id));
          rig.root.position.set(r.wx, r.wy + r.suspensionBounce, r.wz);
          const orientation = racerOrientations.get(r.id);
          if (orientation) rig.root.quaternion.copy(orientation);
          rig.bodyGroup.rotation.x = r.pitch;
          rig.bodyGroup.rotation.z = r.roll;
          rig.shieldBubble.visible = r.shieldTimer > 0;
          rig.nitroFlames.forEach((f) => {
            f.visible = r.boostTimer > 0;
            if (f.visible) f.scale.set(1, 0.8 + Math.random() * 0.55, 1);
          });
          rig.brakeLights.forEach((bl) => {
            const bm = bl.material as THREE.MeshBasicMaterial;
            bm.color.set(r.drifting ? '#ff1e3a' : '#7f1d1d');
          });
          // Steer front wheel pivots + spin all 4 wheels proportional to speed
          const wheelSpin = r.speed * dt * 1.4;
          rig.wheelPivots[0].rotation.y = -r.steerInput * 0.42;
          rig.wheelPivots[1].rotation.y = -r.steerInput * 0.42;
          const wheelState = suspensionStates.get(r.id);
          if (wheelState) {
            const baseWheelHeights = [0.54, 0.54, 0.6, 0.6];
            for (let wheelIndex = 0; wheelIndex < wheelState.length; wheelIndex += 1) {
              rig.wheelPivots[wheelIndex].position.y =
                baseWheelHeights[wheelIndex] + wheelState[wheelIndex].travel;
            }
          }
          rig.wheelMeshes.forEach((wm) => {
            wm.rotation.x += wheelSpin;
          });
          if (r.isPlayer) {
            playerWorldPos.set(r.wx, r.wy, r.wz);
          }
          // Subtle head bob toward curve
          rig.driverRoot.rotation.y = r.steerInput * 0.28 + Math.sin(sp.s * 0.1) * 0.04;
        }

        // Dynamic Chase Camera (FOV ramps up with speed + shake on impacts + cinematic finish replay)
        if (player && curPhase !== 'INTRO') {
          const pSp = track.sampleAtS(player.s, cameraTrackSample ?? undefined);
          if (curPhase === 'FINISH_REPLAY') {
            camPos.set(
              player.wx + pSp.right.x * 16 + pSp.tangent.x * 10,
              player.wy + 6.5,
              player.wz + pSp.right.z * 16 + pSp.tangent.z * 10
            );
            camLook.set(player.wx, player.wy + 1.5, player.wz);
            camera.position.lerp(camPos, 1 - Math.exp(tuning.replayRate * dt));
            camera.lookAt(camLook);
          } else {
            const speedNorm = THREE.MathUtils.clamp(
              Math.abs(player.speed) / Math.max(1, tuning.baseTopSpeed),
              0,
              1
            );
            const targetFov = THREE.MathUtils.clamp(
              tuning.fovMin + (tuning.fovMax - tuning.fovMin) * speedNorm,
              tuning.fovMin,
              tuning.fovMax
            );
            camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, tuning.fovRate, dt);
            camera.updateProjectionMatrix();

            velocityForward
              .copy(pSp.tangent)
              .multiplyScalar(player.speed)
              .addScaledVector(pSp.right, player.latVel)
              .setY(0);
            if (velocityForward.lengthSq() < 0.01) {
              velocityForward.set(pSp.tangent.x, 0, pSp.tangent.z);
            }
            velocityForward.normalize();
            const backDist =
              tuning.distance +
              tuning.highSpeedPullback * speedNorm +
              (player.boostTimer > 0 ? 0.4 : 0);
            camPos.set(
              player.wx - velocityForward.x * backDist,
              player.wy + tuning.height,
              player.wz - velocityForward.z * backDist
            );
            tmpVec.set(
              Math.sin(t * 31) * camShake * (0.25 + speedNorm),
              Math.sin(t * 23 + 1.7) * camShake * (0.25 + speedNorm),
              0
            );
            camera.position
              .lerp(camPos, 1 - Math.exp(-tuning.followRate * dt))
              .add(tmpVec);
            tmpLook.set(
              player.wx + velocityForward.x * tuning.lookAhead,
              player.wy + 1.6,
              player.wz + velocityForward.z * tuning.lookAhead
            );
            camLook.lerp(tmpLook, 1 - Math.exp(-tuning.lookRate * dt));
            camera.lookAt(camLook);
            camera.rotateZ(-player.steerInput * tuning.cornerRoll);
          }
          camShake = Math.max(0, camShake - dt * tuning.shakeRate * 0.12);
        }

        // Update crowd cheering + positional crowd roar audio
        const crowdProx = currentCrowd
          ? currentCrowd.update(
              t,
              playerWorldPos,
              curPhase === 'FINISH_REPLAY' || curPhase === 'RESULTS',
              player?.speed ?? 0
            )
          : 0;
        currentSnow?.update(dt, playerWorldPos);
        spray.update(dt);
        wheelSpray.update(dt);

        audio.updateContinuous(
          player ? Math.min(1, Math.abs(player.speed) / racingTuningRef.current.baseTopSpeed) : 0,
          Boolean(player?.drifting),
          crowdProx,
          curPhase === 'RACING' || curPhase === 'COUNTDOWN'
        );

        // Zone banner decay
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
            speedKmh: Math.round(Math.abs(player.speed) * 3.1),
            nitro: Math.round(player.nitro),
            drifting: player.drifting,
            onIce: player.onIce,
            inTunnel: player.inTunnel,
            shieldSec: Math.ceil(Math.max(0, player.shieldTimer)),
            boostActive: player.boostTimer > 0,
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
          });
        }
        }
        currentCameraPosition.copy(camera.position);
        currentCameraQuaternion.copy(camera.quaternion);
        currentCameraFov = camera.fov;
      }

      debugPhysicsTimeTotal += performance.now() - physicsStartedAt;
      curPhase = phaseRef.current;
      const interpolationAlpha = THREE.MathUtils.clamp(
        physicsAccumulator / fixedStep,
        0,
        1
      );
      if (track) {
        for (const racer of racers) {
          const pose = previousRacerPose.get(racer.id);
          const rig = buggyRigs.get(racer.id);
          if (!pose || !rig) continue;
          rig.root.position.set(
            THREE.MathUtils.lerp(pose.wx, racer.wx, interpolationAlpha),
            THREE.MathUtils.lerp(pose.wy, racer.wy, interpolationAlpha) + racer.suspensionBounce,
            THREE.MathUtils.lerp(pose.wz, racer.wz, interpolationAlpha)
          );
          const orientation = racerOrientations.get(racer.id);
          if (orientation) {
            rig.root.quaternion.copy(pose.orientation).slerp(orientation, interpolationAlpha);
          }
        }
        camera.position.lerpVectors(
          previousCameraPosition,
          currentCameraPosition,
          interpolationAlpha
        );
        camera.quaternion
          .copy(previousCameraQuaternion)
          .slerp(currentCameraQuaternion, interpolationAlpha);
        camera.fov = THREE.MathUtils.lerp(
          previousCameraFov,
          currentCameraFov,
          interpolationAlpha
        );
        camera.updateProjectionMatrix();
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
      tireMarkMat.dispose();
      spray.dispose();
      wheelSpray.dispose();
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
        <div className="absolute left-3 top-32 z-30 max-h-[58%] w-60 overflow-y-auto rounded-xl border border-cyan-400/40 bg-slate-950/95 p-3 text-white shadow-2xl">
          <div className="mb-2 font-mono text-[11px] font-bold uppercase tracking-wider text-cyan-200">
            Live Handling Tuning
          </div>
          <div className="space-y-2.5">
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
                      onChangeMapId(t.id);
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
          <div className="rounded-xl border border-slate-700/80 bg-slate-950/85 px-5 py-2 text-center">
            <div className="font-display text-xl sm:text-2xl text-white">
              {hud.trackName}
              {hud.isReversed ? ' · Reversed' : ''}
              {hud.isNight ? ' · Night' : ''}
            </div>
            <div className="text-[11px] text-amber-300 font-semibold">
              Level {activeLevelRef.current.id} · {activeLevelRef.current.title}
            </div>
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
                LAP {hud.lap}/{hud.totalLaps} · {hud.raceTime.toFixed(1)}s
              </div>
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
                <Flame className={`h-3.5 w-3.5 ${hud.boostActive ? 'text-cyan-300' : 'text-amber-400'}`} />
                <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all ${hud.boostActive ? 'bg-cyan-300' : 'bg-gradient-to-r from-sky-400 to-amber-300'}`}
                    style={{ width: `${hud.nitro}%` }}
                  />
                </div>
              </div>
              {(hud.drifting || hud.onIce || hud.inTunnel) && (
                <div className="mt-1 font-mono text-[10px] font-bold text-cyan-300">
                  {hud.drifting ? 'DRIFTING +NITRO' : hud.onIce ? 'GLACIER ICE' : 'ICE CAVE'}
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
                  onPointerDown={triggerNitroBoost}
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
