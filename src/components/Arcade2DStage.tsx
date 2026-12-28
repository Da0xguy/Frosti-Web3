import { notePrefsChanged } from '../lib/prefsSync';
import { REGULAR_LEVELS } from '../data/levelCount';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowBigDown, ArrowBigUp, Camera, Coins, Crosshair, Gauge, Heart, LayoutGrid, Map as MapIcon, Maximize2, Minimize2, Pause, Play, Rocket, RotateCcw, RotateCw,
  SlidersHorizontal, Sword, Volume2, VolumeX, Wind, Zap,
} from 'lucide-react';
import type {
  CharacterId, CustomCharacterColors, LevelCompletionMetrics, LevelConfig, LevelId, PlayerProgressDoc,
  RunSummary, SaveSyncStatus, YetiColorId, YetiObject,
} from '../types';
import { getControls, getHeroWeapon } from '../data/weapons';
import { getGameModeSpec, getMapIdForTheme, getMapSpec } from '../data/gameCatalog';
import {
  computeLevelStars, getLevelConfig, getNextRegularLevelId, getTodayUtcDateString, isLevelUnlocked, toProgressionGameKey,
} from '../data/levelConfigs';
import { DriftRace } from '../games/driftRace';
import { enterFullscreen, isFullscreen, leaveFullscreen, watchFullscreen } from '../lib/fullscreen';
import { DashRun } from '../games/dashRun';
import { FrostwellQuest } from '../games/frostwellQuest';
import { StarPilot } from '../games/starPilot';
import { VIEW_H, VIEW_W, type HeldInput, type RaceView, type StageButton, type StageEngine, type StageEngineFactory, type StageHud } from '../games/engine';
import { Cinema, graphicsChoice } from '../lib/cinema';
import { soundEngine } from '../lib/sound';
import { ArcadeBriefingOverlay, ArcadeCountdownOverlay } from './ArcadeFlowOverlays';
import { ArenaGameOverOverlay } from './ArenaGameOverOverlay';
import { MysticYetiIcon } from './MysticYetiIcon';
import { POWER_UPS } from '../data/powerUps';
import { LevelCompleteOverlay } from './LevelCompleteOverlay';
import { LevelSelectOverlay } from './LevelSelectOverlay';
import {
  MobileRotateOverlay, MobileTogglesDrawer, requestLandscapeOrientation, useMobileViewportPrefs,
} from './MobilePlayGate';
import { BossBar, FinishPrompt } from './BossBar';
import { BossShow } from '../lib/bossShow';
import { FinisherShow, getFinisher } from '../lib/finisher';
import { SongMeter } from './SongMeter';
import { RecordWatch } from './RunRewards';
import { getBestScore, masteryCharge, readJourney } from '../data/journey';
import { toRosterCharacterId } from '../data/characterRoster';
import { useJourney } from '../lib/journeyContext';
import { TouchControls, type StickDirs, type TouchButton } from './TouchControls';

interface Arcade2DStageProps {
  mode: 'car_racing' | 'frostwell_quest' | 'shooting' | 'stickman_run';
  yeti: YetiObject | null;
  playerName: string;
  selectedCharacterId?: CharacterId;
  selectedColorway: YetiColorId;
  customColors?: CustomCharacterColors;
  autoLaunchMode: 'launcher' | 'choose_map' | 'tunnel' | null;
  onAutoLaunchHandled: () => void;
  onRecordRun: (summary: RunSummary) => Promise<void>;
  onShareRun: (summary: RunSummary) => void;
  onReturnHome: () => void;
  onPlayingStateChange?: (playing: boolean) => void;
  progressDoc?: PlayerProgressDoc;
  saveStatus?: SaveSyncStatus;
  onRetrySync?: () => void;
  onLevelComplete?: (metrics: LevelCompletionMetrics) => Promise<{ coinsEarned: number; unlockedNext: string | null }>;
}

type Phase = 'MENU' | 'BRIEFING' | 'COUNTDOWN' | 'PLAYING' | 'PAUSED' | 'WON' | 'LOST';

const clock = (s: number): string => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

const RACE_VIEW_KEY = 'frosti_race_view';
const RACE_VIEWS: { id: RaceView; label: string }[] = [
  { id: 'inside', label: 'driver’s seat' },
  { id: 'sky', label: 'sky' },
  { id: 'behind', label: 'behind the buggy' },
];

const ENGINES: Record<Arcade2DStageProps['mode'], StageEngineFactory> = {
  car_racing: (level, hero) => new DriftRace(level, hero),
  frostwell_quest: (level, hero) => new FrostwellQuest(level, hero),
  shooting: (level, hero) => new StarPilot(level, hero),
  stickman_run: (level, hero) => new DashRun(level, hero),
};

/** Weapon, move and power-up keys are the same in every game. */
const KEYS: Record<Arcade2DStageProps['mode'], Record<string, StageButton>> = {
  car_racing: { k: 'jump', shift: 'jump', ' ': 'dash', j: 'attack', u: 'attack', l: 'special', q: 'powerup' },
  frostwell_quest: { w: 'jump', arrowup: 'jump', ' ': 'dash', j: 'attack', u: 'attack', l: 'special', e: 'interact', q: 'powerup' },
  shooting: { ' ': 'dash', k: 'dash', l: 'special' },
  stickman_run: { w: 'jump', arrowup: 'jump', ' ': 'jump', s: 'dash', arrowdown: 'dash', j: 'attack', u: 'attack', l: 'special' },
};

/** Runs one of the engine-based 2D games: menus, HUD, input, sound and results. */
/** Engines whose solid world has been asked for, and whether this device gave up on it. */
const entered = new WeakSet<StageEngine>();
let worldRetired = false;

export const Arcade2DStage: React.FC<Arcade2DStageProps> = ({
  mode, yeti, playerName, selectedCharacterId, selectedColorway, customColors, autoLaunchMode, onAutoLaunchHandled, onRecordRun,
  onShareRun, onReturnHome, onPlayingStateChange, progressDoc, saveStatus = 'guest', onRetrySync, onLevelComplete,
}) => {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<StageEngine | null>(null);
  const keys = useRef(new Set<string>());
  const stick = useRef<StickDirs>({ left: false, right: false, up: false, down: false });
  const fireHeld = useRef(false);
  const gameKey = toProgressionGameKey(mode);
  const { doc, quickStart, quickStartHandled, finishRun, clearReport, shareChallenge } = useJourney();
  const [best, setBest] = useState(0);
  const gameSpec = getGameModeSpec(mode);

  const [phase, setPhase] = useState<Phase>('MENU');
  const [levelId, setLevelId] = useState<LevelId>(() => {
    // Open on the furthest level the player has reached
    for (let n = REGULAR_LEVELS; n > 1; n--) if (progressDoc && isLevelUnlocked(progressDoc, gameKey, String(n) as LevelId)) return String(n) as LevelId;
    return '1';
  });
  const [level, setLevel] = useState<LevelConfig | null>(null);
  const [count, setCount] = useState<3 | 2 | 1 | 0>(3);
  const [hud, setHud] = useState<StageHud | null>(null);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [reward, setReward] = useState<{ stars: number; coins: number; unlocked: string | null }>({ stars: 0, coins: 0, unlocked: null });
  const [found, setFound] = useState({ coins: 0, hpPct: 0 });
  const [claim, setClaim] = useState<'idle' | 'claiming' | 'claimed'>('idle');
  const [muted, setMuted] = useState(soundEngine.muted);
  const [togglesOpen, setTogglesOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const leaving = useRef(false);
  const { isPortrait, isMobileDevice, isLandscapeMobile, showTouchControls, prefs, updatePrefs } = useMobileViewportPrefs();
  const lens = useRef<Cinema | null>(null);
  const [show] = useState(() => new BossShow());
  const [entrance, setEntrance] = useState(false);
  const [finisher] = useState(() => new FinisherShow());
  const [finishable, setFinishable] = useState(false);
  const autoFire = useRef(false);
  autoFire.current = prefs.autoFire && showTouchControls;

  // A menu taller than the screen must not leave the game half scrolled away
  const onMenu = phase === 'MENU';
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [onMenu]);
  const inGame = phase === 'COUNTDOWN' || phase === 'PLAYING' || phase === 'PAUSED';
  // On a phone everything from the briefing to the results fills the screen
  const fills = isMobileDevice && phase !== 'MENU';
  const filled = fullscreen && !isMobileDevice && phase !== 'MENU';
  const immersive = filled || fullscreen && isMobileDevice || fills;
  const docked = showTouchControls && !immersive && !isLandscapeMobile;
  const askRotate = isMobileDevice && isPortrait && prefs.requireLandscape && inGame;

  useEffect(() => {
    onPlayingStateChange?.(!onMenu);
  }, [onMenu, onPlayingStateChange]);

  useEffect(() => () => {
    engineRef.current?.dispose();
    soundEngine.stopEngine();
    soundEngine.stopMusic(true);
    onPlayingStateChange?.(false);
  }, [onPlayingStateChange]);

  useEffect(() => {
    setFullscreen(isFullscreen());
    return watchFullscreen((on) => {
      setFullscreen(on);
      // Esc drops out of full screen, so hold the run rather than play on in a smaller window
      if (!on && !leaving.current) setPhase((p) => (p === 'PLAYING' ? 'PAUSED' : p));
      leaving.current = false;
    });
  }, []);

  useEffect(() => {
    if (!autoLaunchMode) return;
    setPhase('MENU');
    onAutoLaunchHandled();
  }, [autoLaunchMode, onAutoLaunchHandled]);

  // Turning the phone upright or leaving the tab pauses the run
  useEffect(() => {
    if (askRotate && phase === 'PLAYING') setPhase('PAUSED');
  }, [askRotate, phase]);
  useEffect(() => {
    const away = () => {
      keys.current.clear();
      fireHeld.current = false;
      if (document.hidden) setPhase((p) => (p === 'PLAYING' ? 'PAUSED' : p));
    };
    window.addEventListener('blur', away);
    document.addEventListener('visibilitychange', away);
    return () => {
      window.removeEventListener('blur', away);
      document.removeEventListener('visibilitychange', away);
    };
  }, []);

  // One score per run: it plays through the countdown and stops outside the level
  const musicTag = level?.theme?.musicTag ?? 'alpine_dawn';
  const musicOn = phase === 'COUNTDOWN' || phase === 'PLAYING';
  useEffect(() => {
    if (!musicOn) return;
    soundEngine.startMusic(musicTag, 'drive');
    return () => soundEngine.stopMusic();
  }, [musicOn, musicTag]);
  useEffect(() => {
    if (phase !== 'PLAYING') soundEngine.stopEngine();
  }, [phase]);

  const hero = useMemo(() => ({
    name: playerName,
    characterId: selectedCharacterId ?? 'lofi_yeti',
    colorwayId: selectedColorway,
    customColors,
    hatId: yeti?.equipped.hat || 'hat_goggles',
    scarfId: yeti?.equipped.scarf || 'scarf_lofi',
    outfitId: yeti?.equipped.outfit || 'outfit_hoodie',
    gear: readJourney(doc.journey).gear,
    bonusCharge: masteryCharge(doc.journey?.heroes[toRosterCharacterId(selectedCharacterId ?? 'lofi_yeti')] ?? 0),
  }), [customColors, doc.journey, playerName, selectedCharacterId, selectedColorway, yeti]);

  // Racing starts behind the buggy; the choice is remembered on this device
  const [view, setView] = useState<RaceView>(() => {
    try {
      return RACE_VIEWS.find((v) => v.id === localStorage.getItem(RACE_VIEW_KEY))?.id ?? 'behind';
    } catch {
      return 'behind';
    }
  });
  const viewRef = useRef(view);
  const nextView = RACE_VIEWS[(RACE_VIEWS.findIndex((v) => v.id === view) + 1) % RACE_VIEWS.length];
  const switchView = useCallback(() => {
    const at = RACE_VIEWS.findIndex((v) => v.id === viewRef.current);
    const { id } = RACE_VIEWS[(at + 1) % RACE_VIEWS.length];
    viewRef.current = id;
    setView(id);
    engineRef.current?.setView?.(id);
    try {
      localStorage.setItem(RACE_VIEW_KEY, id);
      notePrefsChanged();
    } catch {
      // Storage is blocked, so the choice lasts for this visit
    }
  }, []);

  const prepare = useCallback((lvl: LevelConfig, next: Phase) => {
    engineRef.current?.dispose();
    engineRef.current = ENGINES[mode](lvl, hero);
    engineRef.current.setView?.(viewRef.current);
    keys.current.clear();
    fireHeld.current = false;
    soundEngine.hushSong();
    show.reset();
    finisher.cancel();
    setEntrance(false);
    setFinishable(false);
    setLevel(lvl);
    setLevelId(lvl.id);
    setHud(engineRef.current.hud());
    setSummary(null);
    setClaim('idle');
    setBest(getBestScore(doc, gameKey, lvl.id, getTodayUtcDateString()));
    clearReport();
    setPhase(next);
  }, [clearReport, doc, finisher, gameKey, hero, mode, show]);

  // "Play now", missions and challenge links skip the menus
  useEffect(() => {
    if (!quickStart || quickStart.mode !== mode) return;
    if (!isMobileDevice) void enterFullscreen();
    const seen = Object.keys(doc.progress[gameKey]?.levels ?? {}).length > 0;
    prepare(getLevelConfig(gameKey, quickStart.level), seen ? 'COUNTDOWN' : 'BRIEFING');
    quickStartHandled();
  }, [doc.progress, gameKey, isMobileDevice, mode, prepare, quickStart, quickStartHandled]);

  const openLevel = useCallback((lvl: LevelConfig) => {
    if (isMobileDevice) void requestLandscapeOrientation(frameRef.current);
    else void enterFullscreen();
    // The opening scene is for the first visit; after that it's straight in
    prepare(lvl, (doc.progress[gameKey]?.levels?.[lvl.id]?.stars ?? 0) > 0 ? 'COUNTDOWN' : 'BRIEFING');
  }, [doc.progress, gameKey, isMobileDevice, prepare]);

  const toMenu = useCallback(() => {
    engineRef.current?.dispose();
    engineRef.current = null;
    setPhase('MENU');
  }, []);

  const goHome = useCallback(async () => {
    await leaveFullscreen();
    onReturnHome();
  }, [onReturnHome]);

  const toggleFullscreen = useCallback(async () => {
    if (isFullscreen()) {
      leaving.current = true;
      await leaveFullscreen();
    } else await enterFullscreen();
  }, []);

  const toggleMute = useCallback(() => {
    soundEngine.muted = !soundEngine.muted;
    setMuted(soundEngine.muted);
  }, []);

  useEffect(() => {
    if (phase !== 'COUNTDOWN') return;
    setCount(3);
    soundEngine.playPinTick(0);
    let left = 3;
    const timer = window.setInterval(() => {
      left -= 1;
      if (left >= 0) setCount(left as 0 | 1 | 2);
      if (left > 0) soundEngine.playPinTick(0);
      else if (left === 0) soundEngine.playBell(1);
      else setPhase('PLAYING');
    }, 620);
    return () => window.clearInterval(timer);
  }, [phase]);

  const finish = useCallback((engine: StageEngine, lvl: LevelConfig) => {
    const r = engine.result!;
    const tasksDone = Math.min(3, (r.won ? 1 : 0) + (r.coins >= lvl.targetCollectibles ? 1 : 0) + (r.knockouts >= 2 ? 1 : 0));
    const mapId = getMapIdForTheme(lvl.theme?.id);
    setSummary({
      score: Math.max(50, r.score),
      wellDrops: Math.max(1, r.coins),
      frostGems: Math.max(1, r.gems),
      knockouts: r.knockouts,
      survivalSeconds: r.timeSec,
      mode: 'solo',
      gameMode: mode,
      mapId,
      hitsLanded: r.hits,
      cratesSmashed: r.smashed,
      wellBanks: 0,
      tasksDone,
      rank: r.rank,
      totalContenders: r.contenders,
      xpEarned: Math.round(r.score / 5) + 25 + tasksDone * 20,
      extraStatLabel: r.statLabel,
      extraStatValue: r.statValue,
    });
    setFound({ coins: r.coins, hpPct: r.hpPct });
    soundEngine.stopEngine();
    if (r.won) soundEngine.resolveSong();
    soundEngine.playRoundEnd(r.won);
    const run = {
      game: gameKey, level: lvl.id, won: r.won, stars: 0, score: r.score, coins: r.coins,
      knockouts: r.knockouts, smashed: r.smashed, timeSec: r.timeSec, hpPct: r.hpPct,
    };
    if (!r.won) {
      finishRun(run);
      setPhase('LOST');
      return;
    }
    const stars = Math.max(1, computeLevelStars(lvl, {
      cleared: true, timeSec: r.timeSec, hpPct: r.hpPct, collectiblesFound: r.coins, collectiblesTotal: lvl.targetCollectibles,
    }));
    setReward({ stars, coins: lvl.reward.coins, unlocked: null });
    setPhase('WON');
    void onLevelComplete?.({
      game: gameKey, level: lvl.id, cleared: true, score: r.score, timeSec: r.timeSec, hpPct: r.hpPct,
      collectiblesFound: r.coins, collectiblesTotal: lvl.targetCollectibles, stars, coinsEarned: lvl.reward.coins,
      dailyDate: lvl.dailyDate, mapId,
    }).then((res) => {
      setReward({ stars, coins: res.coinsEarned, unlocked: res.unlockedNext });
      finishRun({ ...run, stars });
    });
  }, [finishRun, gameKey, mode, onLevelComplete]);

  // Keyboard
  useEffect(() => {
    const map = KEYS[mode];
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (inGame && ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (e.repeat) return;
      if (k === 'escape' || k === 'p') {
        setPhase((p) => (p === 'PLAYING' ? 'PAUSED' : p === 'PAUSED' ? 'PLAYING' : p));
        return;
      }
      if (k === 'c' && inGame && mode === 'car_racing') {
        switchView();
        return;
      }
      if (phase === 'PLAYING') show.skip();
      keys.current.add(k);
      if (phase === 'PLAYING' && map[k]) engineRef.current?.press(map[k]);
    };
    const up = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keys.current.delete(k);
      if (map[k]) engineRef.current?.release(map[k]);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [inGame, mode, phase, show, switchView]);

  // Game loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || phase === 'MENU' || !level) return;
    const scale = canvas.width / VIEW_W;
    lens.current ??= new Cinema();
    let failed = false;
    let raf = 0;
    let last = performance.now();
    let sync = 0;
    let hp = engineRef.current?.hud().hp ?? 0;
    const held = (): HeldInput => {
      const k = keys.current;
      const s = stick.current;
      return {
        left: s.left || k.has('a') || k.has('arrowleft'),
        right: s.right || k.has('d') || k.has('arrowright'),
        up: s.up || k.has('w') || k.has('arrowup'),
        down: s.down || k.has('s') || k.has('arrowdown'),
        attack: fireHeld.current || k.has('j'),
        auto: autoFire.current,
      };
    };
    const tick = (now: number) => {
      const engine = engineRef.current;
      if (engine?.enter && !entered.has(engine) && !worldRetired && graphicsChoice() !== 'light') {
        entered.add(engine);
        engine.enter(canvas).catch((error) => {
          console.error('The solid world could not be built:', error);
          worldRetired = true;
        });
      }
      // A device that falls behind goes back to the painted world
      if (engine?.world && phase === 'PLAYING' && now - last < 400 && graphicsChoice() !== 'full' && engine.world.tooSlow(now - last)) {
        worldRetired = true;
        engine.world.dispose();
        engine.world = null;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (engine) {
        if (phase === 'PLAYING') {
          const boss = engine.bossView?.() ?? null;
          if (engine.cutIn && !finisher.playing && !show.entering) finisher.play(engine.cutIn, hero, boss && !boss.dead ? boss.x : undefined, boss && !boss.dead ? boss.y : undefined);
          const landed = finisher.update(dt);
          if (landed) engine.finishMove?.(landed);
          const pace = finisher.playing ? 0 : show.update(dt, engine.bossView?.() ?? null);
          const steps = pace > 0 ? Math.max(1, Math.ceil(dt * pace * 100)) : 0;
          for (let i = 0; i < steps && !engine.result; i++) engine.step((dt * pace) / steps, held());
        }
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        try {
          const solid = Boolean(engine.world?.ok);
          if (solid) ctx.clearRect(0, 0, VIEW_W, VIEW_H);
          ctx.save();
          if (engine.banner) Object.assign(engine.banner, { muted: show.staged || Boolean(engine.bossView?.()?.low), top: show.met ? 272 : 214 });
          show.frame(ctx, VIEW_W, VIEW_H);
          engine.draw(ctx, now / 1000);
          ctx.restore();
          ctx.setTransform(scale, 0, 0, scale, 0, 0);
          if (!solid) lens.current?.draw(ctx, level.theme, VIEW_W, VIEW_H, now / 1000);
          show.overlay(ctx, VIEW_W, VIEW_H, now / 1000);
          finisher.draw(ctx, VIEW_W, VIEW_H, now / 1000);
        } catch (error) {
          // One bad frame must not end the run; resizing clears whatever it left set
          canvas.width = canvas.width;
          if (!failed) console.error('A frame could not be drawn:', error);
          failed = true;
        }
        sync += dt;
        if (sync > 0.09) {
          const now = engine.hud();
          if (phase === 'PLAYING') {
            if (now.hp < hp) soundEngine.loseSongPart();
            soundEngine.leadSong(now.progress, sync);
          }
          setEntrance(show.entering || finisher.playing);
          setFinishable(Boolean(engine.bossView?.()?.low));
          hp = now.hp;
          sync = 0;
          setHud(now);
        }
        if (phase === 'PLAYING' && engine.result) {
          finish(engine, level);
          return;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [finish, finisher, hero, level, phase, show]);

  // One flick changes lane, jumps or slides, anywhere on the picture
  const flick = useRef<{ id: number; x: number; y: number } | null>(null);
  const onFlick = (e: React.PointerEvent) => {
    const f = flick.current;
    if (!f || f.id !== e.pointerId || phase !== 'PLAYING') return;
    const dx = e.clientX - f.x;
    const dy = e.clientY - f.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
    flick.current = null;
    engineRef.current?.swipe?.(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down');
  };

  const press = (b: StageButton) => () => engineRef.current?.press(b);
  const release = (b: StageButton) => () => engineRef.current?.release(b);
  const charge = hud?.charge ?? 0;
  const icon = 'h-5 w-5';
  const heroId = yeti?.characterId ?? selectedCharacterId;
  const weapon = getHeroWeapon(heroId);
  const moveCost = mode === 'frostwell_quest' ? 60 : 100;
  const fireButton: TouchButton = {
    id: 'attack', label: weapon.short, tone: 'sky', slot: 1, icon: weapon.kind === 'blade' ? <Sword className={icon} /> : <Crosshair className={icon} />,
    onPress: () => {
      fireHeld.current = true;
      engineRef.current?.press('attack');
    },
    onRelease: () => { fireHeld.current = false; },
  };
  const stored: TouchButton[] = hud?.stored
    ? [{ id: 'power', label: POWER_UPS[hud.stored].name.split(' ').pop()!, tone: 'amber', slot: 4, icon: <MysticYetiIcon kind={hud.stored} className="h-7 w-7" />, onPress: press('powerup') }]
    : [];
  const special = (slot: number): TouchButton => ({ id: 'special', label: finishable ? 'Finish' : weapon.moveShort, tone: 'rose', slot, icon: <Zap className={icon} />, onPress: press('special'), meter: finishable ? 1 : charge / moveCost });
  // The ship fires by itself, so flying needs only a roll and the hero's move
  const buttons: TouchButton[] = mode === 'shooting' ? [
    { id: 'dash', label: 'Roll', tone: 'violet', slot: 0, icon: <RotateCw className="h-6 w-6" />, onPress: press('dash') },
    special(1),
    ...stored,
  ] : [
    { id: 'jump', label: mode === 'car_racing' ? 'Hop' : 'Jump', tone: 'emerald', slot: 0, icon: <ArrowBigUp className="h-6 w-6" />, onPress: press('jump'), onRelease: release('jump') },
    fireButton,
    mode === 'car_racing'
      ? { id: 'nitro', label: 'Nitro', tone: 'amber', slot: 2, icon: <Rocket className={icon} />, onPress: press('dash'), meter: charge / 25 }
      : mode === 'stickman_run'
      ? { id: 'slide', label: 'Slide', tone: 'violet', slot: 2, icon: <ArrowBigDown className={icon} />, onPress: press('dash') }
      : { id: 'dash', label: 'Dash', tone: 'violet', slot: 2, icon: <Wind className={icon} />, onPress: press('dash') },
    special(3),
    ...stored,
  ];
  const touchPad = (
    <TouchControls
      buttons={buttons}
      onStick={(d) => { stick.current = d; }}
      prompt={hud?.prompt ? { label: hud.prompt, onPress: press('interact') } : null}
      moveControl={prefs.moveControl}
      swapHands={prefs.swapHands}
      docked={docked}
      axes={mode === 'car_racing' || mode === 'shooting' ? 'both' : 'horizontal'}
    />
  );

  const pause = () => setPhase((p) => (p === 'PLAYING' ? 'PAUSED' : 'PLAYING'));
  const nextId = level ? getNextRegularLevelId(level.id) : null;
  const barButton = 'arcade-hud pointer-events-auto flex h-10 w-10 items-center justify-center text-slate-100 hover:border-sky-400 cursor-pointer';
  const pauseButton = 'inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3 text-sm font-bold text-slate-100 hover:border-sky-400 cursor-pointer';

  return (
    <div className={filled ? 'mobile-game-lock fixed inset-0 z-40 flex flex-col overflow-hidden bg-[#040c18]' : fills ? 'mobile-game-lock flex min-h-0 flex-1 flex-col overflow-hidden bg-[#040c18]' : 'space-y-3 sm:space-y-4'}>
      <div
        ref={frameRef}
        onPointerDown={() => {
          show.skip();
          finisher.skip();
        }}
        className={`relative w-full select-none ${phase === 'MENU' ? (immersive ? 'overflow-y-auto p-4' : '') : 'overflow-hidden bg-[#061224]'} ${
          immersive
            ? 'mobile-game-lock min-h-0 flex-1'
            : phase === 'MENU' ? '' : 'mx-auto aspect-[16/9] rounded-2xl border border-slate-800 shadow-2xl'
        }`}
        // The whole frame stays on screen while playing
        style={!immersive && !docked && phase !== 'MENU' ? { maxWidth: 'max(640px, calc((100dvh - 96px) * 16 / 9))' } : undefined}
      >
        <canvas
          ref={canvasRef}
          width={isMobileDevice ? VIEW_W : VIEW_W * 1.5}
          height={isMobileDevice ? VIEW_H : Math.round(VIEW_H * 1.5)}
          aria-label={`${gameSpec.name} game view`}
          onPointerDown={mode === 'stickman_run' ? (e) => { flick.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; } : undefined}
          onPointerMove={mode === 'stickman_run' ? onFlick : undefined}
          className={`stage-lens absolute inset-0 h-full w-full touch-none object-contain ${phase === 'BRIEFING' ? 'is-opening' : ''} ${phase === 'MENU' ? 'hidden' : 'block'}`}
        />

        {finishable && !entrance && phase === 'PLAYING' && <FinishPrompt name={getFinisher(hero.characterId).name} touch={showTouchControls} />}
        {hud && inGame && !entrance && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 space-y-1.5 bg-gradient-to-b from-[#040c18]/75 to-transparent pb-4 pl-[max(0.6rem,env(safe-area-inset-left))] pr-[max(0.6rem,env(safe-area-inset-right))] pt-[max(0.5rem,env(safe-area-inset-top))]">
            <div className="flex items-start justify-between gap-2">
              <div className="arcade-hud w-[172px] space-y-1.5 px-2.5 py-2 sm:w-[230px]">
                <div className="flex items-center gap-2 text-xs font-bold tabular-nums text-white">
                  <Heart className="h-3.5 w-3.5 shrink-0 fill-rose-400 text-rose-400" aria-hidden="true" />
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-950">
                    <div
                      className={`h-full transition-[width] duration-150 ${hud.hp / hud.maxHp > 0.5 ? 'bg-emerald-400' : hud.hp / hud.maxHp > 0.25 ? 'bg-amber-400' : 'bg-rose-500'}`}
                      style={{ width: `${(hud.hp / hud.maxHp) * 100}%` }}
                    />
                  </div>
                  <span className="w-7 text-right">{hud.hp}</span>
                </div>
                <div className="flex items-center gap-2 text-xs font-bold tabular-nums text-amber-200">
                  <Zap className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-950">
                    <div className="h-full bg-amber-300 transition-[width] duration-150" style={{ width: `${hud.charge}%` }} />
                  </div>
                  <span className="w-7 text-right">{Math.floor(hud.charge)}</span>
                </div>
                {hud.ammo && (
                  <div className="flex items-center gap-1 pl-[22px]" aria-label={`${hud.ammo.now} of ${hud.ammo.max} shots`}>
                    {Array.from({ length: hud.ammo.max }, (_, i) => (
                      <span key={i} className={`h-1.5 flex-1 rounded-sm ${i < hud.ammo!.now ? 'bg-sky-300' : 'bg-slate-700'}`} />
                    ))}
                  </div>
                )}
              </div>

              <div className="flex min-w-0 flex-col items-center gap-1">
                <div className="arcade-hud flex items-center gap-3 px-3 py-1.5 font-mono text-sm font-bold tabular-nums sm:gap-4 sm:text-base">
                  {hud.place && <span className="font-display text-lg leading-none text-amber-300 sm:text-2xl">{hud.place}</span>}
                  {hud.lap && <span className="text-slate-200">{hud.lap}</span>}
                  <span className={hud.timeLeft < 15 ? 'text-rose-300' : 'text-white'}>{clock(hud.timeLeft)}</span>
                  <span className="inline-flex items-center gap-1 text-amber-200">
                    <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                    {hud.coins}<span className="text-slate-400">/{hud.coinGoal}</span>
                  </span>
                  <span className="hidden text-sky-300 md:inline">{hud.score}</span>
                </div>
                {level && phase === 'PLAYING' && <RecordWatch score={hud.score} best={best} mode={mode} level={level.id} />}
                <span className="max-w-full truncate rounded bg-[#061224]/80 px-2 py-0.5 text-[11px] font-bold text-white sm:text-xs">{hud.goal}</span>
              </div>

              <div className="flex items-center gap-1.5">
                {mode === 'car_racing' && (
                  <button type="button" onClick={switchView} className={barButton} aria-label={`Change view to ${nextView.label}`} title={`View: ${nextView.label}`}>
                    <Camera className="h-4 w-4" />
                  </button>
                )}
                <button type="button" onClick={pause} className={barButton} aria-label={phase === 'PAUSED' ? 'Resume' : 'Pause'}>
                  {phase === 'PAUSED' ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                </button>
                <button type="button" onClick={toggleMute} className={`${barButton} hidden sm:flex`} aria-label={muted ? 'Turn sound on' : 'Turn sound off'}>
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <button type="button" onClick={() => void toggleFullscreen()} className={`${barButton} hidden sm:flex`} aria-label={fullscreen ? 'Leave fullscreen' : 'Go fullscreen'}>
                  {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="relative mx-auto h-1.5 w-[46%] rounded-full bg-slate-950/80" aria-hidden="true">
              <div className="h-full rounded-full bg-sky-400/70" style={{ width: `${hud.progress * 100}%` }} />
              {hud.marks.map((m, i) => (
                <span key={i} className="absolute -top-[3px] h-3 w-1.5 -translate-x-1/2 rounded-sm" style={{ left: `${m.at * 100}%`, background: m.color }} />
              ))}
              <span className="absolute -top-1 h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-white bg-sky-400" style={{ left: `${hud.progress * 100}%` }} />
            </div>

            {hud.boss && level?.boss && <BossBar {...hud.boss} phases={mode === 'car_racing' ? 2 : level.boss.phases} accentHex={level.boss.accentHex} />}

            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {hud.effects.map((e) => {
                  const { name, color } = POWER_UPS[e.kind];
                  return (
                    <span key={e.kind} style={{ color, borderColor: `${color}77` }} className={`relative inline-flex items-center gap-1.5 overflow-hidden rounded-lg border bg-slate-950/70 px-2 py-1 text-[11px] font-bold tabular-nums ${e.left < 2.5 ? 'animate-pulse' : ''}`}>
                      <MysticYetiIcon kind={e.kind} className="-my-1 h-7 w-7 shrink-0" />
                      <span className="hidden sm:inline">{name}</span>
                      {Math.ceil(e.left)}s
                      <span className="absolute bottom-0 left-0 h-0.5 bg-current" style={{ width: `${(e.left / e.total) * 100}%` }} />
                    </span>
                  );
                })}
                {hud.stored && !showTouchControls && (
                  <span className="inline-flex items-center gap-1.5 rounded-xl border-2 border-amber-300/80 bg-[#0b1f3a]/90 py-1 pl-1 pr-3 text-sm font-bold text-amber-100">
                    <MysticYetiIcon kind={hud.stored} className="h-14 w-14 shrink-0" />
                    <span className="flex flex-col items-start gap-1">
                      {POWER_UPS[hud.stored].name}
                      <span className="arcade-kbd">Q</span>
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {inGame && (
          <div className="pointer-events-none absolute inset-x-0 bottom-2.5 z-20 flex justify-center"><SongMeter /></div>
        )}

        {phase === 'PLAYING' && showTouchControls && !docked && !entrance && touchPad}

        {phase === 'MENU' && (
          <LevelSelectOverlay
            gameMode={mode}
            progressDoc={progressDoc ?? null}
            selectedLevelId={levelId}
            saveStatus={saveStatus}
            onRetrySync={onRetrySync}
            onSelectLevel={setLevelId}
            onBack={() => void goHome()}
            onPlayLevel={openLevel}
          />
        )}
        {phase === 'BRIEFING' && level && (
          <ArcadeBriefingOverlay
            mode={mode}
            heroId={heroId}
            stageName={level.theme?.name ?? getMapSpec(getMapIdForTheme(level.theme?.id)).name}
            level={level}
            isTouchUI={showTouchControls}
            moveControl={prefs.moveControl}
            onControls={() => setTogglesOpen(true)}
            onStart={() => {
              if (!isMobileDevice) void enterFullscreen();
              setPhase('COUNTDOWN');
            }}
            onBack={toMenu}
          />
        )}
        {phase === 'COUNTDOWN' && level && <ArcadeCountdownOverlay value={count} levelTitle={level.title} accentHex={level.themeTintHex} />}

        {phase === 'PAUSED' && level && !askRotate && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#040B16]/80 p-4" role="dialog" aria-modal="true" aria-label="Paused">
            <div className="arcade-panel w-full max-w-sm space-y-4 rounded-2xl p-5">
              <div>
                <h3 className="font-display text-2xl leading-tight text-white">{level.title}</h3>
                <p className="text-sm text-slate-300">{hud?.goal}</p>
              </div>
              <button type="button" onClick={() => setPhase('PLAYING')} className="arcade-btn-primary inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl text-sm font-bold cursor-pointer">
                <Play className="h-4 w-4 fill-current" /> Resume
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => prepare(level, 'COUNTDOWN')} className={pauseButton}><RotateCcw className="h-4 w-4" /> Restart</button>
                <button type="button" onClick={toMenu} className={pauseButton}><MapIcon className="h-4 w-4" /> Levels</button>
                <button type="button" onClick={() => setTogglesOpen(true)} className={pauseButton}><SlidersHorizontal className="h-4 w-4" /> Controls</button>
                <button type="button" onClick={() => void goHome()} className={pauseButton}><LayoutGrid className="h-4 w-4" /> All games</button>
              </div>
            </div>
          </div>
        )}

        {phase === 'WON' && level && summary && (
          <LevelCompleteOverlay
            level={level}
            stars={reward.stars}
            score={summary.score}
            timeSec={summary.survivalSeconds}
            hpPct={found.hpPct}
            collectiblesFound={found.coins}
            collectiblesTotal={level.targetCollectibles}
            coinsEarned={reward.coins}
            unlockedNextLabel={reward.unlocked}
            saveStatus={saveStatus}
            onRetrySync={onRetrySync}
            hasNextLevel={Boolean(nextId && (!progressDoc || isLevelUnlocked(progressDoc, gameKey, nextId)))}
            onNextLevel={() => nextId && prepare(getLevelConfig(gameKey, nextId), 'BRIEFING')}
            onRetry={() => prepare(level, 'COUNTDOWN')}
            onLevelSelect={toMenu}
            onChallenge={() => shareChallenge(mode, level.id, summary.score)}
          />
        )}
        {phase === 'LOST' && level && summary && (
          <ArenaGameOverOverlay
            summary={summary}
            lifeDepleted={found.hpPct <= 0}
            claimStatus={claim}
            levelLabel={level.title}
            saveStatus={saveStatus}
            onRetrySync={onRetrySync}
            onLevelSelect={toMenu}
            onClaimSummary={() => {
              if (claim !== 'idle') return;
              setClaim('claiming');
              onRecordRun(summary).then(() => setClaim('claimed'), () => setClaim('idle'));
            }}
            onRestart={() => prepare(level, 'COUNTDOWN')}
            onReturnHome={() => void goHome()}
            onShare={() => onShareRun(summary)}
          />
        )}

        {askRotate && (
          <MobileRotateOverlay
            gameName={gameSpec.name}
            prefs={prefs}
            showTouchControls={showTouchControls}
            muted={muted}
            onUpdatePrefs={updatePrefs}
            onToggleMute={toggleMute}
            onRotateNow={() => void requestLandscapeOrientation(frameRef.current)}
            onReturnMenu={toMenu}
          />
        )}
        <MobileTogglesDrawer
          open={togglesOpen}
          onClose={() => setTogglesOpen(false)}
          prefs={prefs}
          showTouchControls={showTouchControls}
          muted={muted}
          isFullscreen={fullscreen}
          onUpdatePrefs={updatePrefs}
          onToggleMute={toggleMute}
          onToggleFullscreen={() => void toggleFullscreen()}
        />
      </div>

      {phase === 'PLAYING' && docked && touchPad}

      {!immersive && !isMobileDevice && phase !== 'MENU' && (
        <div className="arcade-hud flex flex-wrap items-center justify-between gap-3 rounded-xl px-3 py-2 text-xs text-slate-300">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
            {getControls(mode, heroId).map(([k, what]) => <span key={k}><span className="arcade-kbd">{k}</span> {what}</span>)}
          </div>
          <button type="button" onClick={() => setTogglesOpen(true)} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 font-bold text-slate-200 hover:border-sky-400 cursor-pointer">
            <Gauge className="h-3.5 w-3.5 text-sky-400" /> Controls
          </button>
        </div>
      )}
    </div>
  );
};
