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
import { loadRacingAssetsForTrack, type RacingAssetBundle } from '../racing/racingAssets';
import {
  RACE_TRACK_THEMES,
  buildRaceTrackWorld,
  type BuiltRaceTrack,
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
  type RaceTrackId,
  type RacerState,
} from '../racing/racingTypes';
import {
  MobileRotateOverlay,
  MobileTogglesDrawer,
  requestLandscapeOrientation,
  useMobileViewportPrefs,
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
      activeLevelRef.current = lvl;
      setSelectedLevelId(levelId);
      setLevelCompleteData(null);
      setPaused(false);
      setPhase('LOADING');
      setLoadingPct(5);
      setLoadingStage(`Loading ${RACE_TRACK_THEMES[chosenTrack].name}...`);
      startTriggerRef.current?.(lvl, chosenTrack);
    },
    [isMobileDevice, trackId]
  );

  const skipIntro = useCallback(() => {
    if (phaseRef.current === 'INTRO') {
      phaseRef.current = 'COUNTDOWN';
      setPhase('COUNTDOWN');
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
    renderer.setPixelRatio(isSoftGl ? 1 : Math.min(window.devicePixelRatio || 1, initPreset.pixelRatioCap));
    renderer.shadowMap.enabled = !isSoftGl && initPreset.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 960, container.clientHeight || 540);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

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
    sunLight.shadow.mapSize.set(isMobileDevice ? 1024 : 2048, isMobileDevice ? 1024 : 2048);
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
    const spray = buildParticlePool(isMobileDevice ? 220 : 480);
    scene.add(spray.points);

    // Live track / crowd / snowfall / buggy state
    let currentAssets: RacingAssetBundle | null = null;
    let currentTrack: BuiltRaceTrack | null = null;
    let currentCrowd: CrowdSystem | null = null;
    let currentSnow: ReturnType<typeof buildSnowfallLayers> | null = null;
    let racers: RacerState[] = [];
    const buggyRigs = new Map<string, RallyBuggyRig>();
    let introTimer = 0;
    let countdownTimer = 3.2;
    let lastBeepStep = 4;
    let raceElapsed = 0;
    let replayTimer = 0;
    let fireworkTimer = 0;
    let coinsCollected = 0;
    let totalLaps = 3;
    let camShake = 0;
    let zoneBanner: string | null = null;
    let zoneBannerTimer = 0;
    let lastZoneIdx = -1;
    let disposed = false;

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

    const loadAndStart = async (lvl: LevelConfig, chosenTrack: RaceTrackId) => {
      try {
        cleanupWorld();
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

        const built = buildRaceTrackWorld(chosenTrack, assets, {
          isReversed,
          isNight,
          quality: qualityRef.current,
        });
        currentTrack = built;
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

        const maxCrowd = isMobileDevice ? 88 : qualityRef.current === 'high' ? 240 : 150;
        currentCrowd = buildInstancedCrowd(built.crowdAnchors, maxCrowd);
        scene.add(currentCrowd.group);

        const snowScale = built.theme.snowfallRate * (isMobileDevice ? 0.5 : 1.0);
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
          const sInit = ((built.totalLength - 8 - row * 6.5) % built.totalLength + built.totalLength) % built.totalLength;
          const sp = built.sampleAtS(sInit);
          const rig = buildRallyBuggyRig({
            characterId: spec.characterId,
            colorway: spec.colorway,
            accentHex: spec.accentHex,
            isPlayer: spec.isPlayer,
            enableVolumetrics: !isMobileDevice && qualityRef.current !== 'low',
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
            totalProgress: -row * 6.5 - 8,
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

        introTimer = 5.2;
        countdownTimer = 3.2;
        lastBeepStep = 4;
        raceElapsed = 0;
        replayTimer = 0;
        fireworkTimer = 0;
        coinsCollected = 0;
        lastZoneIdx = -1;
        zoneBanner = `${built.theme.name}${isReversed ? ' (Reversed)' : ''}`;
        zoneBannerTimer = 2.8;

        phaseRef.current = 'INTRO';
        setPhase('INTRO');
      } catch (err) {
        console.error('[SnowDrifterRacing] Failed to load track:', err);
        setLoadingStage('Error loading assets — returning to menu');
        phaseRef.current = 'LEVEL_SELECT';
        setPhase('LEVEL_SELECT');
      }
    };

    startTriggerRef.current = (lvl, chosenTrack) => {
      void loadAndStart(lvl, chosenTrack);
    };

    const finishRaceAndSave = async () => {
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
          mapId: trackId,
          playerName: player.name,
        });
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
        mapId: trackId,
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

    const clock = new THREE.Clock();
    let frameId = 0;
    let hudAccum = 0;
    const tmpVec = new THREE.Vector3();
    const tmpLook = new THREE.Vector3();
    const camPos = new THREE.Vector3(0, 18, 28);
    const camLook = new THREE.Vector3(0, 2, -20);
    const playerWorldPos = new THREE.Vector3();

    const stepResize = () => {
      if (!container || disposed) return;
      const cw = container.clientWidth || 960;
      const ch = container.clientHeight || 540;
      camera.aspect = cw / ch;
      camera.updateProjectionMatrix();
      const qP = GRAPHICS_QUALITY_PRESETS[qualityRef.current];
      renderer.setPixelRatio(isSoftGl ? 1 : Math.min(window.devicePixelRatio || 1, qP.pixelRatioCap));
      renderer.setSize(cw, ch, false);
      post?.resize(cw, ch);
    };
    window.addEventListener('resize', stepResize);
    window.addEventListener('orientationchange', stepResize);

    const tick = () => {
      if (disposed) return;
      frameId = requestAnimationFrame(tick);

      const rawDt = Math.min(0.05, clock.getDelta());
      const t = clock.elapsedTime;
      const isPaused = pausedRef.current;
      const curPhase = phaseRef.current;
      const dt = isPaused ? 0 : curPhase === 'FINISH_REPLAY' ? rawDt * 0.42 : rawDt;

      const track = currentTrack;
      if (track) {
        track.updateDynamic(t);

        const player = racers.find((r) => r.isPlayer);

        // Update Gantry countdown signal lights (Red -> Red -> Red -> Green)
        if (curPhase === 'INTRO') {
          introTimer -= dt;
          const p = 1 - Math.max(0, introTimer / 5.2);
          const flySp = track.sampleAtS((0.18 + p * 0.82) * track.totalLength);
          camPos.copy(flySp.pos).addScaledVector(flySp.right, Math.sin(p * Math.PI * 2) * 26).add(new THREE.Vector3(0, 18 + (1 - p) * 14, 0));
          const ahead = track.sampleAtS((0.23 + p * 0.78) * track.totalLength);
          camLook.copy(ahead.pos).add(new THREE.Vector3(0, 2.5, 0));
          camera.position.lerp(camPos, 0.12);
          camera.lookAt(camLook);
          if (introTimer <= 0) {
            phaseRef.current = 'COUNTDOWN';
            setPhase('COUNTDOWN');
            countdownTimer = 3.2;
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
          if (countdownTimer <= 0) {
            phaseRef.current = 'RACING';
            setPhase('RACING');
            zoneBanner = 'GO! GO! GO!';
            zoneBannerTimer = 1.4;
          }
        } else if (curPhase === 'RACING' || curPhase === 'FINISH_REPLAY') {
          if (curPhase === 'RACING') raceElapsed += rawDt;

          // Player + AI racing physics
          const k = keysRef.current;
          const touch = touchInputRef.current;
          let playerGas = Boolean(k['w'] || k['arrowup'] || touch.gas);
          let playerBrake = Boolean(k['s'] || k['arrowdown'] || touch.brake);
          const rawSteer =
            (k['a'] || k['arrowleft'] ? -1 : 0) +
            (k['d'] || k['arrowright'] ? 1 : 0) +
            touch.steer;
          const playerSteer = THREE.MathUtils.clamp(rawSteer, -1, 1);
          const wantDrift = Boolean(k['shift'] || touch.drift);
          const wantNitro = Boolean(k[' '] || k['__nitro_tap']);
          if (k['__nitro_tap']) k['__nitro_tap'] = false;

          // Auto-gas assist on touch devices when user steers without pressing brake
          if (isMobileDevice && !playerBrake && !touch.gas && Math.abs(touch.steer) > 0.08) {
            playerGas = true;
          }

          const charStats = getCharacterStatMultipliers(activeCharId);
          const playerProgress = player?.totalProgress ?? 0;

          for (const r of racers) {
            const sp = track.sampleAtS(r.s);
            r.onIce = sp.isIce;
            r.onBridge = sp.isBridge;
            r.inTunnel = sp.isTunnel;

            let throttle = 0;
            let steer = 0;
            let drift = false;

            if (r.isPlayer && curPhase === 'RACING' && !r.finished) {
              throttle = playerGas ? 1 : playerBrake ? -0.55 : 0;
              steer = playerSteer;
              drift = wantDrift && r.speed > 20 && Math.abs(steer) > 0.1;
              if (wantNitro && r.nitro >= 22 && r.boostTimer <= 0) {
                r.nitro = Math.max(0, r.nitro - 35);
                r.boostTimer = 1.6;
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

            const topSpeed =
              (r.isPlayer ? 66 * charStats.speedMult : 63 * r.aiBaseSkill) *
              (r.boostTimer > 0 ? 1.38 : 1.0) *
              (r.drifting ? 0.95 : 1.0);
            const accel = r.boostTimer > 0 ? 52 : r.onIce ? 20 : 32;
            if (throttle > 0) {
              r.speed = Math.min(topSpeed, r.speed + accel * throttle * dt);
            } else if (throttle < 0) {
              r.speed = Math.max(-18, r.speed + 40 * throttle * dt);
            } else {
              r.speed *= Math.exp(-(r.onIce ? 0.45 : 1.35) * dt);
            }

            // Arcade drift lateral physics + ice slip
            r.drifting = drift;
            const grip = r.onIce ? 2.4 : drift ? 4.2 : 9.2;
            const turnRate = (drift ? 1.55 : 1.15) * (0.45 + 0.55 * Math.min(1, Math.abs(r.speed) / 40));
            const desiredLatVel = steer * turnRate * (drift ? 24 : 18);
            r.latVel = THREE.MathUtils.lerp(r.latVel, desiredLatVel, 1 - Math.exp(-grip * dt));
            r.lateral += r.latVel * dt;

            // Recharge nitro when drifting smoothly!
            if (r.drifting && r.isPlayer) {
              r.nitro = Math.min(100, r.nitro + dt * 16);
            } else {
              r.nitro = Math.min(100, r.nitro + dt * 3.5);
            }

            // Keep buggy inside snow banks with realistic bounce
            const maxLat = sp.halfWidth - 1.6;
            if (Math.abs(r.lateral) > maxLat) {
              r.lateral = Math.sign(r.lateral) * maxLat;
              r.latVel *= -0.35;
              r.speed *= 0.88;
              if (r.isPlayer) camShake = Math.max(camShake, 0.35);
            }

            // Advance spline distance & detect lap completion
            const prevS = r.s;
            r.s = (r.s + r.speed * dt + track.totalLength) % track.totalLength;
            if (prevS > track.totalLength * 0.8 && r.s < track.totalLength * 0.2) {
              r.lap += 1;
              if (r.lap > totalLaps && !r.finished) {
                r.finished = true;
                r.finishTime = raceElapsed;
                if (r.isPlayer && curPhase === 'RACING') {
                  phaseRef.current = 'FINISH_REPLAY';
                  setPhase('FINISH_REPLAY');
                  replayTimer = 3.8;
                  void finishRaceAndSave();
                }
              }
            } else if (prevS < track.totalLength * 0.2 && r.s > track.totalLength * 0.8 && r.speed < 0) {
              r.lap = Math.max(1, r.lap - 1);
            }
            r.totalProgress = (r.lap - 1) * track.totalLength + r.s;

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
                  spray.emitBurst(new THREE.Vector3(pu.wx, pu.wy, pu.wz), 16, 12, ['#facc15', '#38bdf8']);
                }
              }
            }

            // Visual weight transfer (pitch/roll/drift slip angle/suspension bounce)
            const spNew = track.sampleAtS(r.s);
            r.wx = spNew.pos.x + spNew.right.x * r.lateral;
            r.wy = spNew.pos.y + r.yOffset;
            r.wz = spNew.pos.z + spNew.right.z * r.lateral;
            r.heading = Math.atan2(spNew.tangent.x, spNew.tangent.z);
            r.driftAngle = THREE.MathUtils.lerp(r.driftAngle, drift ? -steer * 0.38 : 0, 1 - Math.exp(-8 * dt));
            r.pitch = THREE.MathUtils.lerp(r.pitch, r.boostTimer > 0 ? -0.075 : throttle < 0 ? 0.065 : 0, 1 - Math.exp(-7 * dt));
            r.roll = THREE.MathUtils.lerp(r.roll, steer * -0.095 + spNew.bank, 1 - Math.exp(-8 * dt));
            r.steerInput = THREE.MathUtils.lerp(r.steerInput, steer, 1 - Math.exp(-12 * dt));
            r.suspensionBounce = Math.sin(t * 22 + r.s * 0.4) * (r.speed / 70) * 0.045;

            // Wheel snow spray & persistent tire tracks
            if ((r.drifting || r.boostTimer > 0) && r.speed > 18) {
              const sprayPos = new THREE.Vector3(
                r.wx + (Math.random() - 0.5) * 1.6,
                r.wy + 0.35,
                r.wz + (Math.random() - 0.5) * 1.6
              );
              const sprayVel = new THREE.Vector3(
                -spNew.tangent.x * 6 + (Math.random() - 0.5) * 5,
                3.5 + Math.random() * 4,
                -spNew.tangent.z * 6 + (Math.random() - 0.5) * 5
              );
              spray.emit(sprayPos, sprayVel, r.boostTimer > 0 ? '#7dd3fc' : '#e2e8f0', 0.45);
            }
          }

          // Tire track decals behind player
          if (player && player.speed > 12) {
            tireAccum += rawDt;
            if (tireAccum > 0.045) {
              tireAccum = 0;
              const pSp = track.sampleAtS(player.s);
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

          // Sort live race standings
          const ordered = [...racers].sort((a, b) => b.totalProgress - a.totalProgress);
          ordered.forEach((r, idx) => {
            r.place = idx + 1;
          });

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
            replayTimer -= rawDt;
            fireworkTimer -= rawDt;
            if (fireworkTimer <= 0 && player) {
              fireworkTimer = 0.45;
              spray.emitBurst(
                new THREE.Vector3(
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
            if (replayTimer <= 0) {
              phaseRef.current = 'RESULTS';
              setPhase('RESULTS');
            }
          }
        }

        // Sync every buggy 3D rig transform + wheel spin/steer + flames/shield
        for (const r of racers) {
          const rig = buggyRigs.get(r.id);
          if (!rig) continue;
          const sp = track.sampleAtS(r.s);
          rig.root.position.set(r.wx, r.wy + r.suspensionBounce, r.wz);
          rig.root.rotation.order = 'YXZ';
          rig.root.rotation.y = r.heading + r.driftAngle;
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
          const pSp = track.sampleAtS(player.s);
          if (curPhase === 'FINISH_REPLAY') {
            camPos.set(
              player.wx + pSp.right.x * 16 + pSp.tangent.x * 10,
              player.wy + 6.5,
              player.wz + pSp.right.z * 16 + pSp.tangent.z * 10
            );
            camLook.set(player.wx, player.wy + 1.5, player.wz);
            camera.position.lerp(camPos, 0.09);
            camera.lookAt(camLook);
          } else {
            const targetFov = THREE.MathUtils.clamp(56 + (player.speed / 85) * 18 + (player.boostTimer > 0 ? 7 : 0), 54, 80);
            camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-5 * rawDt));
            camera.updateProjectionMatrix();

            const backDist = 11.2 + (player.boostTimer > 0 ? 1.8 : 0);
            camPos.set(
              player.wx - pSp.tangent.x * backDist + pSp.right.x * (player.steerInput * 1.4),
              player.wy + 5.2,
              player.wz - pSp.tangent.z * backDist + pSp.right.z * (player.steerInput * 1.4)
            );
            tmpVec.set(
              (Math.random() - 0.5) * camShake,
              (Math.random() - 0.5) * camShake,
              0
            );
            camera.position.lerp(camPos, 1 - Math.exp(-9 * rawDt)).add(tmpVec);
            tmpLook.set(player.wx + pSp.tangent.x * 14, player.wy + 1.7, player.wz + pSp.tangent.z * 14);
            camLook.lerp(tmpLook, 1 - Math.exp(-11 * rawDt));
            camera.lookAt(camLook);
          }
          camShake = Math.max(0, camShake - rawDt * 1.6);
        }

        // Update crowd cheering + positional crowd roar audio
        const crowdProx = currentCrowd
          ? currentCrowd.update(t, playerWorldPos, curPhase === 'FINISH_REPLAY' || curPhase === 'RESULTS')
          : 0;
        currentSnow?.update(rawDt, playerWorldPos);
        spray.update(rawDt);

        audio.updateContinuous(
          player ? Math.min(1, Math.abs(player.speed) / 80) : 0,
          Boolean(player?.drifting),
          crowdProx,
          curPhase === 'RACING' || curPhase === 'COUNTDOWN'
        );

        // Zone banner decay
        if (zoneBannerTimer > 0) {
          zoneBannerTimer -= rawDt;
          if (zoneBannerTimer <= 0) zoneBanner = null;
        }

        // Push minimap & HUD snapshots at ~12Hz
        hudAccum += rawDt;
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

      // Auto-downgrade graphics quality if FPS < 40 for 3.5s
      if (!isSoftGl && curPhase === 'RACING') {
        const down = fpsMonitor.update(rawDt, qualityRef.current);
        if (down) {
          qualityRef.current = down;
          updatePrefsRef.current({ graphicsQuality: down });
          const nextP = GRAPHICS_QUALITY_PRESETS[down];
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, nextP.pixelRatioCap));
          setQualityNotice(`Graphics adjusted to ${down.toUpperCase()} for smoother framerate`);
          window.setTimeout(() => setQualityNotice(null), 3200);
        }
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', stepResize);
      window.removeEventListener('orientationchange', stepResize);
      cleanupWorld();
      tireMarkGeo.dispose();
      tireMarkMat.dispose();
      spray.dispose();
      post?.dispose();
      audio.dispose();
      renderer.dispose();
    };
  }, [activeCharId, activeRoster, drawMinimap, isMobileDevice, onLevelComplete, onRecordRun, playerName, selectedColorway, trackId]);

  const activeTrackMeta = useMemo(
    () => TRACK_OPTIONS.find((t) => t.id === trackId) || TRACK_OPTIONS[0],
    [trackId]
  );

  const isMobileInGame =
    isMobileDevice && (phase === 'INTRO' || phase === 'COUNTDOWN' || phase === 'RACING' || phase === 'FINISH_REPLAY');

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden rounded-2xl border border-slate-800 bg-[#081220] select-none ${
        isMobileInGame ? 'h-[100dvh] rounded-none border-0' : 'h-[76vh] min-h-[520px]'
      }`}
    >
      {/* Live 3D WebGL Viewport */}
      <div ref={mountRef} className="h-full w-full" />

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
      />
    </div>
  );
};
