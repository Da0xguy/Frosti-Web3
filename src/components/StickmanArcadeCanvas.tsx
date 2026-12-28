import { mirrorFloors, shine, shot } from '../lib/surface';
import { clampLevel, lateGame, softLevel } from '../data/levelCount';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowBigUp,
  ArrowDown,
  Crosshair,
  Droplets,
  Flame,
  Gamepad2,
  Gem,
  Heart,
  Home,
  Maximize2,
  Menu,
  Minimize2,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Sword,
  Timer,
  Volume2,
  VolumeX,
  Wind,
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
  PowerUp2DKind,
} from '../types';
import {
  PLAYABLE_GAME_MODES,
  getGameModeSpec,
  getMapIdForTheme,
  getMapSpec,
  YETI_COLORWAYS,
} from '../data/gameCatalog';
import { soundEngine } from '../lib/sound';
import { EnderRun, getEnder, poseEnder, shotsToEnder } from '../lib/comboEnders';
import { StrikeFx } from '../lib/strikeFx';
import { RecordWatch } from './RunRewards';
import { gearBoost, getBestScore, masteryCharge } from '../data/journey';
import { nextLevelFor, useJourney } from '../lib/journeyContext';
import { TouchControls, type TouchButton } from './TouchControls';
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
  drawExtractionBunker,
  drawPowerUpIcon,
  drawRaidObstacle2D,
  drawRaidPlatformSupports,
  drawRunnerHazard2D,
  drawStationHazard2D,
  drawStationRoomArchitecture,
  drawStickmanCharacter,
  type StickmanPose,
} from '../lib/stickmanRenderer';
import { ArenaGameOverOverlay } from './ArenaGameOverOverlay';
import { GameScene } from './GameScene';
import { ArcadeBriefingOverlay, ArcadeCountdownOverlay } from './ArcadeFlowOverlays';
import { SongMeter } from './SongMeter';
import { Cinema, graphicsChoice } from '../lib/cinema';
import type { StationView } from '../solid/station';
import type { SideWorld } from '../solid/side';
import type { LevelThemeSpec } from '../types';
import { BossShow, type BossView } from '../lib/bossShow';
import { FINISH_AT, FinisherShow, getFinisher, type CutIn } from '../lib/finisher';
import { BossBar, FinishPrompt } from './BossBar';
import { LevelSelectOverlay } from './LevelSelectOverlay';
import { LevelCompleteOverlay } from './LevelCompleteOverlay';
import { SaveStatusBadge } from './SaveStatusBadge';
import {
  computeLevelStars,
  getLevelConfig,
  getNextRegularLevelId,
  getTodayUtcDateString,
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
import { getControls, getHeroWeapon } from '../data/weapons';
import { POWER_UPS } from '../data/powerUps';
import { MysticYetiIcon } from './MysticYetiIcon';
import { GAME_FEEL } from '../three/gameFeel';
import {
  PLATFORMER,
  accelerateX,
  accelerateY,
  ease,
  getLevelPhysics,
  isLaserLive,
  windGust,
  type LevelPhysics,
} from '../lib/platformerPhysics';
import {
  RAID_FLOOR_Y,
  RunCourse,
  buildRaidMap,
  buildStationMap,
  ladderCrosses,
  type RunHazardKind,
  type StationLadderSpec,
  type StationMap,
} from '../lib/stageMaps';
import {
  drawGust,
  drawLampPost,
  drawNightVeil,
  drawRaidGround,
  drawRunnerLedges,
  drawStageBackdrop,
  drawStationWall,
  withAlpha,
} from '../lib/stageBackdrops';
import { LEVEL_THEMES } from '../data/levelThemesAndVariety';
import {
  getBeanRaidLevelSpec,
  getGlacierRunLevelSpec,
  getRoomEscapeLevelSpec,
} from '../data/difficultyCurves2D';
import { BEAN_RAID_2D_CONFIG } from '../data/beanRaid2dConfig';
import { enterFullscreen, isFullscreen as pageIsFullscreen, leaveFullscreen, watchFullscreen } from '../lib/fullscreen';
import { ROOM_ESCAPE_2D_CONFIG } from '../data/roomEscape2dConfig';
import { drawBolts } from '../lib/weaponArt';
import { GLACIER_RUN_2D_CONFIG } from '../data/glacierRun2dConfig';

/** Blade combo, hero moves in progress and the timed weapon boost. */
const freshArms = () => ({
  step: 0,
  chainUntil: 0,
  live: false,
  swung: false,
  queued: false,
  hits: new Set<object>(),
  stormLeft: 0,
  stormTick: 0,
  ender: null as EnderRun | null,
  volley: 0,
  volleyUntil: 0,
  guardUntil: 0,
  frostUntil: 0,
  tripleUntil: 0,
});
/** A shot at damage 1 in each game. */
const SHOT_DAMAGE: Partial<Record<GameModeId, number>> = { stickman_wrestling: 20, stickman_brawl: 22, stickman_run: 28 };

/** Shots read as streaks of light rather than dots. */
function drawTracer(ctx: CanvasRenderingContext2D, pr: { x: number; y: number; vx: number; vy: number; radius: number; color: string; owner: string }): void {
  const v = Math.hypot(pr.vx, pr.vy) || 1;
  const len = pr.owner === 'player' ? 26 + pr.radius * 3 : 14 + pr.radius * 2;
  const tx = pr.x - (pr.vx / v) * len;
  const ty = pr.y - (pr.vy / v) * len;
  const g = ctx.createLinearGradient(tx, ty, pr.x, pr.y);
  g.addColorStop(0, withAlpha(pr.color, 0));
  g.addColorStop(1, pr.color);
  ctx.lineCap = 'round';
  ctx.strokeStyle = g;
  ctx.lineWidth = pr.radius * 1.35;
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.lineTo(pr.x, pr.y);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(pr.x, pr.y, pr.radius * 0.55, 0, Math.PI * 2);
  ctx.fill();
}

interface StickmanArcadeCanvasProps {
  yeti: YetiObject | null;
  playerName: string;
  selectedGameMode: GameModeId;
  onChangeGameMode: (mode: GameModeId) => void;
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
const RAID_FLOOR = RAID_FLOOR_Y;

// Side-View 3-Deck Station Map Constants (12-Room Cutaway Facility Escape)
const STATION_W = 2520;
const STATION_H = 1540;
const WING_B_CLUES_REQUIRED = 2;
const AIRLOCK_POD_X = 2245;
const AIRLOCK_POD_Y = 1420;
const DECK1_FLOOR = 460;
const DECK2_FLOOR = 940;
const DECK3_FLOOR = 1420;
const RUNNER_HOME_X = 240;
const CLIMB_SPEED = 250;

function getTwoDConfig(mode: GameModeId) {
  if (mode === 'stickman_wrestling') return BEAN_RAID_2D_CONFIG;
  if (mode === 'stickman_brawl') return ROOM_ESCAPE_2D_CONFIG;
  return GLACIER_RUN_2D_CONFIG;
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

const GUARD_NAMES: Record<string, string> = {
  guard_bean: 'Gate Guard', shield_bean: 'Shield Guard', heavy_gunner: 'Heavy Gunner', grenadier_bean: 'Grenadier', shadow_assassin: 'Shadow Assassin',
};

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

/** Ladders, ledges, walls and routes of the station map currently in play. */
let stationMap: StationMap = buildStationMap(1);

/** The raiders' compound: paved ground, sheds and containers behind it, and the gatehouse at the end. */
function buildYard(side: typeof import('../solid/side'), canvas: HTMLCanvasElement, theme: LevelThemeSpec, endX: number): SideWorld {
  const stands = [];
  for (let x = 540; x < endX; x += 540) stands.push({ kind: 'lamp', x, y: RAID_FLOOR, z: -132, size: 1.25 });
  return new side.SideWorld(canvas, theme, {
    x0: -700, x1: endX + 1300, ground: () => RAID_FLOOR, blocks: [{ x: -700, w: endX + 2000, y: RAID_FLOOR }], stands, paved: true,
    build: (m) => {
      const f = -RAID_FLOOR;
      const wall = ['#46586f', '#5a4a52', '#3f5f62'];
      for (let i = 0, x = 120; x < endX - 260; i++, x += 620) {
        const w = 300 + ((i * 67) % 90);
        const h = 170 + ((i * 53) % 70);
        // A shed with ribs, a rolling door, lit windows and snow on its roof
        m.box(w, h, 190, wall[i % 3], 0, x, f - 6, -360);
        for (let q = 0; q < w / 22; q++) m.box(5, h - 6, 5, wall[i % 3], 0, x - w / 2 + 11 + q * 22, f - 6, -264);
        m.box(w + 16, 12, 210, '#28323f', 0, x, f + h - 6, -360).box(w + 10, 11, 204, '#eef5fd', 1, x, f + h + 4, -360);
        m.box(98, 104, 6, '#2a3442', 0, x - w * 0.2, f - 6, -262);
        for (let q = 0; q < 8; q++) m.box(94, 3, 4, '#52627a', 0, x - w * 0.2, f + 3 + q * 12, -257);
        for (let q = 0; q < 2; q++) m.box(38, 26, 4, '#ffd58a', 3, x + w * 0.16 + q * 52, f + 84, -262);
        m.box(w * 0.5, 5, 5, theme.accentHex, 3, x + w * 0.1, f + h - 26, -260);
        // Stacked containers between the sheds
        const c = ['#b5532f', '#2f73a8', '#3f8a5c', '#c08a2c'];
        for (let q = 0; q < 2 + (i % 2); q++) {
          const y = f + (q > 1 ? 62 : 0);
          const cx = x + 268 + (q > 1 ? 24 : q * 62 - 24);
          const z = -196 - (q === 1 ? 76 : 0);
          m.box(128, 60, 58, c[(i + q) % 4], 0, cx, y, z);
          for (let k = 0; k < 9; k++) m.box(4, 52, 3, c[(i + q) % 4], 0, cx - 56 + k * 14, y + 4, z + 30);
          m.box(130, 5, 60, '#eef5fd', 1, cx, y + 59, z);
        }
      }
      for (let x = -500; x < endX + 900; x += 74) m.box(6, 84, 6, '#5a6a80', 0, x, f, -236).box(74, 3, 3, '#7e8ea4', 0, x + 37, f + 70, -236).box(74, 3, 3, '#7e8ea4', 0, x + 37, f + 34, -236);
      // The gatehouse
      m.box(230, 216, 150, '#53647c', 2, endX, f, -190).box(262, 24, 180, '#33415a', 0, endX, f + 214, -190).box(258, 10, 176, '#f1f7fe', 1, endX, f + 237, -190);
      m.box(112, 160, 8, '#1b2536', 0, endX, f, -112).box(92, 148, 4, '#0f3a38', 3, endX, f, -107);
      for (const s of [-1, 1]) m.box(8, 160, 14, theme.accentHex, 3, endX + s * 58, f, -108).box(34, 190, 40, '#3a4a62', 0, endX + s * 112, f, -108).ball(12, 12, 12, '#ffcf7a', 3, endX + s * 112, f + 198, -100);
    },
  });
}

/** Catwalks, crates, mines and barrels as they are right now. */
function placeYard(w: SideWorld, decks: RaidPlatform[], things: { x: number; y: number; w: number; h: number; kind: string }[], barrels: { x: number; y: number }[], accent: string): void {
  decks.forEach((d) => w.part(`deck${d.w}:${d.y}:${d.x}`, (m) => {
    const drop = RAID_FLOOR - d.y;
    const mid = d.w / 2;
    m.box(d.w, 12, 116, '#5d6f88', 0, mid, -12, -40).box(d.w + 2, 4, 3, accent, 3, mid, -9, 19).box(d.w, 2, 40, '#eef5fd', 1, mid, -1.6, -76);
    for (let x = 14; x < d.w - 6; x += 20) m.box(3, 1.6, 108, '#8496b0', 0, x, -0.4, -40);
    for (const x of [14, d.w - 14]) for (const z of [-88, 6]) m.box(9, drop, 9, '#3d4d66', 0, x, -drop, z);
    for (const z of [-88, 6]) m.box(Math.hypot(d.w - 28, drop - 14), 5, 5, '#4f617c', 0, mid, -drop / 2 - 8, z, [0, 0, Math.atan2(drop - 14, d.w - 28)]);
    for (let x = 6; x <= d.w; x += (d.w - 12) / Math.max(1, Math.round(d.w / 60))) m.box(4, 34, 4, '#93a4bc', 0, x, 0, -92);
    m.box(d.w, 4, 4, '#c3cfde', 0, mid, 33, -92);
  }, d.x, d.y));
  things.forEach((o, i) => {
    if (o.kind === 'airdrop_crate') w.part(`crate${i}:${o.w}`, (m) => {
      m.box(o.w, o.h, 52, '#b0773f', 5, 0, 0, -22).box(o.w + 4, 6, 56, '#6d4524', 5, 0, 0, -22).box(o.w + 4, 6, 56, '#6d4524', 5, 0, o.h - 6, -22).box(6, o.h, 56, '#6d4524', 5, 0, 0, -22);
      m.box(o.w * 0.4, 12, 2, '#fde047', 3, 0, o.h * 0.42, 6);
    }, o.x, o.y);
    else if (o.kind === 'cryo_mine') w.part(`mine${i}`, (m) => m.tube(o.w * 0.5, 7, '#263247', 0, 0, 0, -14, o.w * 0.42, 18).ball(o.w * 0.32, o.h * 0.5, o.w * 0.32, '#7fd8ff', 4, 0, 8, -14).ball(4, 4, 4, '#ff5d6c', 3, 0, o.h * 0.6 + 6, -14), o.x, o.y);
  });
  barrels.forEach((b, i) => w.part(`barrel${i}`, (m) => {
    m.tube(16, 48, '#d63b32', 0, 0, 0, -10, 16, 20).tube(16.6, 9, '#ffd23f', 0, 0, 20, -10, 16.6, 20);
    for (const y of [0, 14, 33, 44]) m.tube(17, 3, '#8f1f1c', 0, 0, y, -10, 17, 20);
  }, b.x, b.y));
}

/** Set when this device cannot draw Station's solid rooms, so the painted ones stay. */
let solidRetired = false;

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

/** Clues the airlock asks for. Once it opens, only the found ones are kept. */
const clueGoal = (clues: { collected: boolean }[]): number => Math.min(stationMap.needed, clues.length);

/** The room holding the player until its clue is found, or null when they are free to leave. */
function lockedRoomAt(x: number, y: number, clues: { roomId: string; collected: boolean }[]): StationRoom | null {
  if (!clues.length || clues.every((c) => c.collected)) return null;
  const r = STATION_ROOMS.find((q) => x >= q.x + 26 && x <= q.x + q.w - 26 && y >= q.y + 70 && y <= q.floorY + 2);
  return r && clues.some((c) => c.roomId === r.id && !c.collected) ? r : null;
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
    const edges = stationMap.graph[cur.id] || [];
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
  damage?: number;
  fireRate?: number;
  jumpHeld?: boolean;
  downHeld?: boolean;
  climbing?: boolean;
  climbLockUntil?: number;
  climbTargetY?: number;
  lastX?: number;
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
  roomId: string;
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
  kind: 'cryo_spill' | 'shock_wire' | 'cargo_block' | 'sabotage_mine' | 'sweep_laser';
  hp: number;
  maxHp: number;
  cooldownUntil?: number;
  baseX?: number;
}

interface Pickup2D {
  id: string;
  x: number;
  y: number;
  vy: number;
  kind: 'drop' | 'gem' | PowerUp2DKind;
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
  /** Freezes a station imposter on contact. */
  stunMs?: number;
  /** Already hit; piercing shots hurt each target once. */
  struck?: Set<object>;
  life?: number;
  /** Frost Grenade: bursts on contact or when its fuse runs out. */
  blast?: boolean;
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

function createEnemy(base: Partial<FighterEntity> & { x: number; y: number }): FighterEntity {
  const hp = base.hp ?? 60;
  return {
    vx: 0,
    vy: 0,
    knockVx: 0,
    knockVy: 0,
    facing: -1,
    hp,
    maxHp: hp,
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
    accent: '#facc15',
    ...base,
  };
}

const coinRow = (prefix: string, coins: { x: number; y: number }[]): Pickup2D[] =>
  coins.map((c, i) => ({ id: `${prefix}_${i}`, x: c.x, y: c.y, vy: 0, kind: i % 4 === 3 ? 'gem' : 'drop' }));

function buildRaidStage(lvl: LevelConfig, specLevel: number, withBoss: boolean) {
  const spec = getBeanRaidLevelSpec(specLevel);
  const safe = lvl.kind === 'bonus';
  const map = buildRaidMap(specLevel, withBoss);
  const enemies: FighterEntity[] = safe
    ? []
    : map.foes.map((foe, i) => {
        const ledge = map.platforms.find((pl) => foe.y === pl.y && foe.x >= pl.x && foe.x <= pl.x + pl.w);
        const type = lvl.unlockedEnemyTypes[Math.floor((i * lvl.unlockedEnemyTypes.length) / map.foes.length)] ?? 'guard bean';
        return createEnemy({
          ...foe,
          hp: spec.enemyHp,
          speed: spec.enemySpeed,
          damage: spec.enemyDamage,
          fireRate: spec.fireRateSec,
          name: GUARD_NAMES[type] ?? 'Gate Guard',
          stroke: i % 2 === 0 ? '#fb7185' : '#fb923c',
          aiCooldown: 0.7 + (i % 3) * 0.25,
          // Guards hold their ledge instead of walking off it
          patrolMinX: ledge ? ledge.x + 16 : foe.x - 240,
          patrolMaxX: ledge ? ledge.x + ledge.w - 16 : foe.x + 240,
        });
      });
  if (withBoss) {
    enemies.push(
      createEnemy({
        x: map.endX - 280,
        y: RAID_FLOOR,
        hp: lvl.boss?.maxHp ?? 280 + specLevel * 26,
        speed: 220 + softLevel(specLevel) * 7,
        damage: spec.enemyDamage + 3,
        pose: 'guard',
        isBoss: true,
        name: lvl.boss?.name ?? 'Gate Warlord',
        stroke: '#f43f5e',
        accent: '#fde047',
        aiCooldown: 0.65,
        bossPhaseCd: 2.2,
        bossState: 'idle',
        patrolMinX: map.endX - 660,
        patrolMaxX: map.endX - 110,
      })
    );
  }
  return {
    levelEndX: map.endX,
    platforms: map.platforms as RaidPlatform[],
    barrels: map.barrels.map((b, i): RaidBarrel => ({ id: `br_${i}`, ...b, hp: 25 })),
    obstacles: safe
      ? []
      : map.obstacles.map((o, i): RaidObstacle => ({ id: `ro_${i}`, ...o, targetY: o.y, vy: 0, maxHp: o.hp })),
    enemies,
    pickups: coinRow('rc', map.coins),
  };
}

function buildEscapeSector(lvl: LevelConfig, specLevel: number, withBoss: boolean) {
  const spec = getRoomEscapeLevelSpec(specLevel);
  const safe = lvl.kind === 'bonus';
  const map = buildStationMap(specLevel);
  stationMap = map;
  const names = ['Red Imposter', 'Vent Stalker', 'Comms Saboteur', 'Cargo Lurker', 'Volt Assassin', 'Reactor Phantom'];
  const imposters: FighterEntity[] = safe
    ? []
    : map.foes.map((foe, i) =>
        createEnemy({
          ...foe,
          facing: i % 2 === 0 ? -1 : 1,
          hp: spec.imposterHp,
          speed: spec.imposterSpeed + (i % 3) * 8,
          damage: spec.imposterDamage,
          fireRate: Math.max(1.05, 2.1 - specLevel * 0.1) - lateGame(specLevel) * 0.2,
          name: names[i % names.length],
          stroke: '#ef4444',
          accent: '#fb7185',
          aiCooldown: 0.8 + (i % 3) * 0.25,
          bossPhaseCd: 3.5 + i * 0.7,
          ventCooldown: 8 + i * 2.5,
        })
      );
  if (withBoss) {
    imposters.push(
      createEnemy({
        x: 2045,
        y: DECK3_FLOOR,
        hp: lvl.boss?.maxHp ?? 320 + specLevel * 30,
        speed: 190 + softLevel(specLevel) * 7,
        damage: spec.imposterDamage + 2,
        isBoss: true,
        name: lvl.boss?.name ?? 'Airlock Warden',
        stroke: '#f43f5e',
        accent: '#fde047',
        aiCooldown: 1,
        bossPhaseCd: 2.5,
        ventCooldown: 999,
      })
    );
  }
  return {
    start: map.start,
    clues: map.clues.map((c, i): EscapeClue => ({ id: `clue_${i}`, ...c, collected: false, scanProgress: 0 })),
    imposters,
    hazards: safe
      ? []
      : map.hazards.map((h, i): StationHazard => {
          const hp = h.kind === 'cargo_block' ? 50 : h.kind === 'sabotage_mine' ? 20 : 99;
          return { id: `sh_${i}`, ...h, hp, maxHp: hp, baseX: h.x };
        }),
    pickups: coinRow('ec', map.coins),
  };
}

/** Keeps a pickup out of the bulkheads between rooms. */
const clearOfBulkheads = (x: number): number => {
  for (const wall of [620, 1220, 1820]) if (x > wall - 40 && x < wall + 100) return wall + 110;
  return Math.max(130, Math.min(STATION_W - 180, x));
};

const RUN_HAZARDS: Record<RunHazardKind, { w: number; h: number; hp: number; lift: number }> = {
  spike: { w: 38, h: 36, hp: 99, lift: 0 },
  icicle: { w: 58, h: 48, hp: 99, lift: 54 },
  crate: { w: 44, h: 48, hp: 1, lift: 0 },
  falling_boulder: { w: 44, h: 44, hp: 2, lift: 0 },
  sludge: { w: 92, h: 14, hp: 99, lift: 0 },
};

/** A boss that is hurt enough, and close enough, for a finishing move. */
const weakBoss = (st: { player: FighterEntity; enemies: FighterEntity[] }): FighterEntity | undefined =>
  st.enemies.find((e) => e.isBoss && e.hp > 0 && e.hp <= e.maxHp * FINISH_AT && Math.hypot(e.x - st.player.x, e.y - st.player.y) < 620);

/** Seconds of warning before a boss leaps or fires a volley. */
const BOSS_TELL = 0.7;

export const StickmanArcadeCanvas: React.FC<StickmanArcadeCanvasProps> = ({
  yeti,
  playerName,
  selectedGameMode,
  onChangeGameMode,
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
  const [show] = useState(() => new BossShow());
  const showFor = useRef<unknown>(null);
  const [finisher] = useState(() => new FinisherShow());
  const moveRef = useRef<{ cut: CutIn | null; shown: boolean; land: (() => void) | null }>({ cut: null, shown: false, land: null });
  const [finishable, setFinishable] = useState(false);
  const [entrance, setEntrance] = useState(false);
  const [countdown, setCountdown] = useState(3);
  // A menu taller than the screen must not leave the game half scrolled away
  const onMenu = phase === 'MENU';
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [onMenu]);
  const [selectedLevelId, setSelectedLevelId] = useState<LevelId>(() => (progressDoc ? nextLevelFor(progressDoc, selectedGameMode) : '1'));
  const progressDocRef = useRef(progressDoc);
  progressDocRef.current = progressDoc;
  // Each game opens on its own next level
  useEffect(() => {
    if (progressDocRef.current) setSelectedLevelId(nextLevelFor(progressDocRef.current, selectedGameMode));
  }, [selectedGameMode]);
  const { doc: journeyDoc, quickStart, quickStartHandled, finishRun, clearReport, shareChallenge } = useJourney();
  const journeyDocRef = useRef(journeyDoc);
  journeyDocRef.current = journeyDoc;
  const [bestToBeat, setBestToBeat] = useState(0);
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
  const leavingRef = useRef(false);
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
    effects: [] as { kind: PowerUp2DKind; left: number }[],
    storedSpecial: null as 'grenade' | 'emp' | null,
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
  const holdActionsRef = useRef<{ attack: boolean }>({ attack: false });
  const armsRef = useRef(freshArms());
  const fxRef = useRef<StrikeFx | null>(null);
  fxRef.current ??= new StrikeFx();
  const canvasJumpPointersRef = useRef<Set<number>>(new Set());
  const canvasSlidePointersRef = useRef<Set<number>>(new Set());
  const overlayTouchModeRef = useRef(false);
  const portraitBlockedRef = useRef(false);
  const togglesOpenRef = useRef(false);
  const mobileMenuOpenRef = useRef(false);
  const autoFireRef = useRef(mobilePrefs.autoFire);

  const isTouchUI = showTouchControls;
  const activeFullscreen = (isFullscreen || isTheaterFullscreen) && (isMobileDevice || phase !== 'MENU');
  const isPortraitBlocked =
    phase === 'PLAYING' && isMobileDevice && isPortrait && mobilePrefs.requireLandscape;
  const isMobileInGame = isMobileDevice && phase !== 'MENU';
  const dockControlsBelow = isTouchUI && !isMobileInGame && !activeFullscreen && !isLandscapeMobile;
  overlayTouchModeRef.current = Boolean(isTouchUI && (isMobileInGame || activeFullscreen || isLandscapeMobile));
  portraitBlockedRef.current = isPortraitBlocked;
  togglesOpenRef.current = togglesOpen;
  mobileMenuOpenRef.current = mobileMenuOpen;
  autoFireRef.current = mobilePrefs.autoFire;

  useEffect(() => {
    onPlayingStateChange?.(!onMenu);
  }, [onMenu, onPlayingStateChange]);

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
    }, 650);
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
    runnerSpeed: number;
    runnerScroll: number;
    runCourse: RunCourse | null;
    runSegment: number;
    physics: LevelPhysics;
    checkpoint: { x: number; y: number; runnerScroll: number } | null;
    checkpointRespawnAvailable: boolean;
    checkpointProgress: number;
    storedSpecial: 'grenade' | 'emp' | null;
    /** Station only: Cloak and Deep Scanner. */
    cloakUntil: number;
    scanUntil: number;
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
    (mode: GameModeId, levelOverride?: LevelId, immediate = false) => {
      const chosenLvlId = levelOverride || selectedLevelId;
      if (levelOverride) setSelectedLevelId(levelOverride);
      const lvl = getLevelConfig(toProgressionGameKey(mode), chosenLvlId);
      activeLevelRef.current = lvl;
      const mapId = getMapIdForTheme(lvl.theme?.id);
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
      const runnerPlatforms: RunnerPlatform[] = [];

      let runCourse: RunCourse | null = null;
      const specLevel = lvl.specLevel ?? 1;
      const strategic = (place: (pu: (typeof lvl.powerUps)[number]) => { x: number; y: number }): Pickup2D[] =>
        lvl.powerUps.map((pu) => ({
          id: pu.id,
          ...place(pu),
          vy: 0,
          kind: pu.kind,
          strategic: true,
          respawnSeconds: pu.respawnSeconds,
        }));

      if (mode === 'stickman_wrestling') {
        const built = buildRaidStage(lvl, specLevel, lvl.kind === 'boss');
        levelEndX = built.levelEndX;
        raidPlatforms = built.platforms;
        raidBarrels = built.barrels;
        raidObstacles = built.obstacles;
        enemies = built.enemies;
        pickups = [
          ...strategic((pu) => ({
            x: Math.max(260, Math.min(levelEndX - 240, Math.round(pu.nx * levelEndX))),
            y: pu.riskySidePath ? 150 : RAID_FLOOR - 32,
          })),
          ...built.pickups,
          ...(lvl.kind === 'bonus'
            ? coinRow('bonus', Array.from({ length: 24 }, (_, i) => ({
                x: 340 + i * Math.round((levelEndX - 600) / 24),
                y: RAID_FLOOR - 38,
              })))
            : []),
        ];
        player = makeInitialFighter(true, 160, RAID_FLOOR);
      } else if (mode === 'stickman_brawl') {
        const built = buildEscapeSector(lvl, specLevel, lvl.kind === 'boss');
        escapeClues = built.clues;
        stationHazards = built.hazards;
        enemies = built.imposters;
        pickups = [
          ...strategic((pu) => ({
            x: clearOfBulkheads(Math.round(pu.nx * STATION_W)),
            y: (pu.ny < 0.34 ? DECK1_FLOOR : pu.ny < 0.67 ? DECK2_FLOOR : DECK3_FLOOR) - 30,
          })),
          ...built.pickups,
          ...(lvl.kind === 'bonus'
            ? coinRow('bonus', Array.from({ length: 30 }, (_, i) => ({
                x: clearOfBulkheads(120 + i * 78),
                y: [DECK1_FLOOR, DECK2_FLOOR, DECK3_FLOOR][i % 3] - 30,
              })))
            : []),
        ];
        player = makeInitialFighter(true, built.start.x, built.start.y);
      } else {
        player = makeInitialFighter(true, RUNNER_HOME_X, 470);
        runCourse = new RunCourse(
          specLevel,
          lvl.dailySeed ?? lvl.layoutSeed ?? 5000 + specLevel,
          lvl.kind === 'bonus',
          lvl.kind === 'endless'
        );
        levelEndX = runCourse.finishX;
        const course = runCourse;
        pickups = strategic((pu) => {
          const x = Math.max(700, pu.nx * course.finishX);
          const seg = course.segmentAt(x) ?? course.segments.find((s) => s.x > x) ?? course.segments[0];
          return { x: Math.max(seg.x + 50, Math.min(seg.x + seg.w - 50, x)), y: seg.y - (pu.riskySidePath ? 128 : 48) };
        });
      }

      const heroMults = getCharacterStatMultipliers(activeCharacterIdRef.current);
      const scaledMaxHp = Math.round(100 * heroMults.maxHpMult * gearBoost(journeyDocRef.current.journey?.gear?.health));
      player.maxHp = scaledMaxHp;
      player.hp = scaledMaxHp;
      player.finisher += masteryCharge(journeyDocRef.current.journey?.heroes[toRosterCharacterId(activeCharacterIdRef.current)] ?? 0);
      setBestToBeat(getBestScore(journeyDocRef.current, toProgressionGameKey(mode), chosenLvlId, getTodayUtcDateString()));
      clearReport();
      decoyClones2DRef.current = [];
      chainLaser2DRef.current = [];
      armsRef.current = freshArms();
      fxRef.current?.clear();

      const totalTime = lvl.timeLimitSec || (mode === 'stickman_wrestling' ? 210 : mode === 'stickman_brawl' ? 260 : 180);

      soundEngine.hushSong();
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
        waveOrBout: lvl.kind === 'endless' ? 1 : specLevel,
        shake: 0,
        hitStopUntil: 0,
        cameraX: mode === 'stickman_brawl' ? Math.max(0, Math.min(STATION_W - CANVAS_W, player.x - CANVAS_W * 0.5)) : 0,
        cameraY: mode === 'stickman_brawl' ? Math.max(0, Math.min(STATION_H - CANVAS_H, player.y - CANVAS_H * 0.5)) : 0,
        levelEndX,
        slowMoUntil: 0,
        radarPingUntil: performance.now() + 2600,
        pickupSpawnTimer: 4.5,
        airdropCooldown: lvl.kind === 'bonus' ? 999 : 3.6,
        runnerSpeed: 180,
        runnerScroll: 0,
        runCourse,
        runSegment: 0,
        physics: getLevelPhysics(lvl),
        checkpoint: null,
        checkpointRespawnAvailable: false,
        checkpointProgress: 0,
        storedSpecial: null,
        cloakUntil: 0,
        scanUntil: 0,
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
      if (immediate) showBanner(
        lvl.title.toUpperCase(),
        lvl.objective,
        lvl.themeTintHex || '#2dd4bf',
        2600
      );

      keysRef.current = {};
      holdActionsRef.current.attack = false;
      canvasJumpPointersRef.current.clear();
      setSummary(null);
      setClaimStatus('idle');
      setPhase(immediate ? 'PLAYING' : 'BRIEFING');
    },
    [clearReport, selectedColorway, selectedLevelId]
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
          ? `${st.escapeClues.filter((c) => c.collected).length}/${clueGoal(st.escapeClues)}`
          : lvl?.title || `Stage ${st.waveOrBout}`,
    };
    setSummary(runSum);
    const run = {
      game: toProgressionGameKey(st.mode), level: lvl?.id ?? ('1' as LevelId), won, stars: 0, score: cleanScore, coins: collectiblesFound,
      knockouts: st.knockouts, smashed: st.cratesSmashed, timeSec: timeSeconds, hpPct: healthLeftPct,
    };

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
      soundEngine.resolveSong();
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
          finishRun({ ...run, stars });
        });
      }
      return;
    }

    st.phase = 'GAME_OVER';
    setPhase('GAME_OVER');
    if (won) soundEngine.resolveSong();
    soundEngine.playRoundEnd(won);
    finishRun(run);
  }, [finishRun, onLevelComplete]);

  const enterFullscreenSafe = useCallback(async () => {
    return enterFullscreen();
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (pageIsFullscreen()) {
      leavingRef.current = true;
      await leaveFullscreen();
      setIsTheaterFullscreen(false);
      return;
    }
    if (isTheaterFullscreen) {
      setIsTheaterFullscreen(false);
      return;
    }
    const ok = await enterFullscreenSafe();
    if (!ok) {
      setIsTheaterFullscreen(true);
    }
  }, [enterFullscreenSafe, isTheaterFullscreen]);

  const handleExitToLanding = useCallback(async () => {
    await leaveFullscreen();
    setIsTheaterFullscreen(false);
    onReturnHome();
  }, [onReturnHome]);

  useEffect(() => {
    setIsFullscreen(pageIsFullscreen());
    return watchFullscreen((on) => {
      setIsFullscreen(on);
      // Esc drops out of full screen, so hold the run rather than play on in a smaller window
      if (!on && !leavingRef.current && stateRef.current?.phase === 'PLAYING') {
        stateRef.current.phase = 'PAUSED';
        setPhase('PAUSED');
      }
      leavingRef.current = false;
    });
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
      initMatchState(selectedGameMode, levelOverride);
    },
    [enterFullscreenSafe, initMatchState, isMobileDevice, selectedGameMode]
  );

  useEffect(() => {
    if (!autoLaunchMode) return;
    setPhase('MENU');
    if (stateRef.current) stateRef.current.phase = 'MENU';
    onAutoLaunchHandled();
  }, [autoLaunchMode, onAutoLaunchHandled]);

  // "Play now", missions and challenge links skip the menus
  useEffect(() => {
    if (!quickStart || quickStart.mode !== selectedGameMode) return;
    const seen = Object.keys(journeyDocRef.current.progress[toProgressionGameKey(selectedGameMode)]?.levels ?? {}).length > 0;
    if (!isMobileDevice) void enterFullscreen();
    initMatchState(selectedGameMode, quickStart.level, seen);
    quickStartHandled();
  }, [initMatchState, isMobileDevice, quickStart, quickStartHandled, selectedGameMode]);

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
    const total = clueGoal(st.escapeClues);
    // The rest no longer matter once the airlock opens, so every room opens with it
    if (found >= total) st.escapeClues = st.escapeClues.filter((c) => c.collected);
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
      soundEngine.playBell(1);
      showBanner(`CLUE ${found}/${total} · ROOM OPEN`, 'The doors are unlocked. Pick your next room.', '#fde047', 1700);
    }
    if (found % ROOM_ESCAPE_2D_CONFIG.checkpointClues === 0) {
      st.checkpoint = { x: st.player.x, y: st.player.y, runnerScroll: st.runnerScroll };
      st.checkpointRespawnAvailable = true;
      st.checkpointProgress = found;
      showBanner('CHECKPOINT SAVED', `Clue ${found}/${total} · one rescue available.`, '#34d399', 1200);
    }
  }, []);

  const launchJump = (p: FighterEntity, first: boolean) => {
    const mp = getCharacterMotionProfile(activeCharacterIdRef.current);
    p.vy = -(first ? PLATFORMER.jumpSpeed : PLATFORMER.airJumpSpeed);
    p.grounded = false;
    p.coyoteTimer = 0;
    p.jumpBufferTimer = 0;
    p.jumpsLeft = first ? 1 : 0;
    p.jumpHeld = true;
    p.dashTimer = 0;
    if (p.actionTimer <= 0) p.pose = 'jump';
    p.squashX = 1 - 0.15 * mp.squashMult;
    p.squashY = 1 + 0.2 * mp.squashMult;
    p.squashVelX = 0;
    p.squashVelY = 0;
    soundEngine.playDash();
    spawnParticles(p.x, p.y, '#bae6fd', first ? 6 : 10, 120);
  };

  // Responsive Action Triggers
  const triggerAction = useCallback(
    (wanted: 'jump' | 'attack' | 'special' | 'powerup' | 'dash' | 'interact' | 'wave' | 'blade') => {
      const st = stateRef.current;
      if (!st || st.phase !== 'PLAYING') return;
      const p = st.player;
      const now = performance.now();
      const arms = armsRef.current;

      const weapon = getHeroWeapon(activeCharacterIdRef.current);
      /** The fourth blow, or the last shot of a volley, belongs to the hero. */
      const startEnder = () => {
        const move = getEnder(activeCharacterIdRef.current);
        arms.ender = new EnderRun(move);
        arms.live = false;
        arms.queued = false;
        arms.step = 0;
        arms.chainUntil = 0;
        arms.volley = 0;
        p.invulnTimer = Math.max(p.invulnTimer, move.dur * 0.75);
        if (move.lift(0.2) > 0) soundEngine.playDash();
        soundEngine.playSlash(3);
      };
      // One attack button: it swings or shoots, whichever this hero carries
      const action = wanted === 'attack' && weapon.kind === 'blade' ? 'blade' : wanted;

      if (st.mode === 'stickman_brawl' && (wanted === 'attack' || wanted === 'interact')) {
        const here = getStationRoomAt(p.x, p.y).id;
        const nearClue = st.escapeClues.find((c) => !c.collected && c.roomId === here && Math.hypot(c.x - p.x, c.y - (p.y - 34)) < 85);
        if (nearClue) {
          p.pose = 'jab';
          p.actionTimer = 0.22;
          p.actionDuration = 0.22;
          collectEscapeClue(nearClue);
          return;
        }
      }

      if (action === 'attack' && weapon.kind === 'gun') {
        if (p.hitCooldown > 0 || p.climbing || arms.ender) return;
        arms.volley = now < arms.volleyUntil ? arms.volley + 1 : 1;
        arms.volleyUntil = now + weapon.cooldown * 1000 + 700;
        if (st.mode !== 'stickman_run' && arms.volley > shotsToEnder(weapon.cooldown)) {
          startEnder();
          return;
        }
        const inStation = st.mode === 'stickman_brawl';
        const extra = now < arms.tripleUntil ? 2 : 0;
        const count = weapon.count + extra;
        const spread = extra ? Math.max(0.17, weapon.spread) : weapon.spread;
        p.hitCooldown = weapon.cooldown;
        p.pose = 'jab';
        p.actionTimer = p.actionDuration = Math.max(0.15, Math.min(0.32, weapon.cooldown));
        for (let i = 0; i < count; i++) {
          const off = (i - (count - 1) / 2) * spread;
          st.projectiles.push({
            x: p.x + p.facing * 28, y: p.y - 52,
            vx: p.facing * Math.cos(off) * weapon.speed, vy: Math.sin(off) * weapon.speed,
            owner: 'player', color: now < p.rageUntil ? '#fb923c' : weapon.color, radius: weapon.radius,
            damage: (SHOT_DAMAGE[st.mode] ?? 22) * weapon.damage * (extra && weapon.count === 1 && off !== 0 ? 0.6 : 1),
            piercing: weapon.pierce, struck: new Set(), life: weapon.life * (inStation ? 0.7 : 1),
            stunMs: inStation ? Math.min(1400, 280 + weapon.damage * 340) : undefined,
          });
        }
        fxRef.current?.muzzle(p.x + p.facing * 56, p.y - 52, p.facing > 0 ? 0 : Math.PI, weapon.color, weapon.heavy ? 1.8 : 1);
        if (weapon.heavy) st.shake = Math.max(st.shake, 6);
        if (st.mode !== 'stickman_run' && p.grounded) p.vx -= p.facing * (weapon.heavy ? 130 : 30);
        soundEngine.playGunshot(weapon.sound);
        return;
      }

      if (action === 'blade') {
        if (weapon.kind !== 'blade') return;
        if (p.climbing || arms.stormLeft > 0 || arms.ender) return;
        if (arms.live || (p.pose.startsWith('slash') && p.actionTimer > 0.05)) {
          arms.queued = true;
          return;
        }
        if (st.mode !== 'stickman_run' && now < arms.chainUntil && arms.step === 3) {
          startEnder();
          return;
        }
        arms.step = now < arms.chainUntil ? (arms.step % 3) + 1 : 1;
        arms.live = true;
        arms.swung = false;
        arms.queued = false;
        arms.hits.clear();
        p.pose = (['slash1', 'slash2', 'slash3'] as const)[arms.step - 1];
        p.actionDuration = p.actionTimer = [0.27, 0.27, 0.4][arms.step - 1] * weapon.tempo;
        arms.chainUntil = now + p.actionDuration * 1000 + 340;
        if (st.mode !== 'stickman_run') p.vx = p.facing * Math.max(Math.abs(p.vx) * 0.6, arms.step === 3 ? 330 : 200);
        soundEngine.playSlash(arms.step);
        return;
      }
      if (action === 'powerup') {
        if (!st.storedSpecial) {
          return;
        }
        const { name, color } = POWER_UPS[st.storedSpecial];
        if (st.storedSpecial === 'emp') {
          for (const e of st.enemies) {
            e.stunnedUntil = Math.max(e.stunnedUntil, now + (e.isBoss ? 1600 : 4500));
            e.alertedUntil = 0;
            spawnParticles(e.x, e.y - 40, color, 10, 200);
          }
          for (const r of [160, 420, 760]) fxRef.current?.ring(p.x, p.y - 50, r, color, 0.6);
          st.shake = Math.max(st.shake, 10);
        } else {
          st.projectiles.push({
            x: p.x + p.facing * 24, y: p.y - 70, vx: p.facing * 560, vy: -60, owner: 'player',
            color, radius: 14, damage: 30, life: 0.62, blast: true,
          });
          p.pose = 'jab';
          p.actionTimer = p.actionDuration = 0.26;
        }
        showBanner(`${name}!`, undefined, color, 900);
        st.storedSpecial = null;
        soundEngine.playSlam();
        return;
      }

      const useCharacterSpecial = () => {
        const asked = moveRef.current;
        if (asked.cut) return;
        const weak = weakBoss(st);
        if (weak) {
          asked.cut = { full: true, kill: true };
          asked.land = () => {
            p.invulnTimer = Math.max(p.invulnTimer, 1);
            weak.hp = 0;
          };
          return;
        }
        if (p.finisher < 100) {
          showBanner('Move charging', `${Math.round(p.finisher)}%. Landing hits fills it.`, '#cbd5e1', 900);
          return;
        }
        p.finisher = 0;
        // The first one of a run is the whole show, later ones stay quick
        asked.cut = { full: !asked.shown, kill: false };
        asked.land = () => runSpecial(!asked.shown);
      };

      const runSpecial = (full: boolean) => {
        const now = performance.now();
        const roster = getRosterCharacter(toRosterCharacterId(activeCharacterIdRef.current));
        const special = roster.abilities.special;
        const power = getCharacterStatMultipliers(roster.id).powerMult * gearBoost(journeyDocRef.current.journey?.gear?.power);
        moveRef.current.shown = true;
        if (full) {
          for (const enemy of st.enemies) {
            if (Math.hypot(enemy.x - p.x, enemy.y - p.y) > 560) continue;
            enemy.hp -= Math.round(55 * power);
            enemy.flashTimer = 0.25;
          }
        }
        p.pose = 'finisher';
        p.actionTimer = 0.36;
        p.actionDuration = 0.36;
        p.invulnTimer = Math.max(p.invulnTimer, special.specialId === 'shell_guard' ? 3.2 : 0.45);
        st.shake = 10;
        // In the run every move also clears the road ahead
        if (st.mode === 'stickman_run') {
          p.invulnTimer = Math.max(p.invulnTimer, 1.6);
          st.runnerHazards = st.runnerHazards.filter((hz) => {
            if (hz.x < p.x - 60 || hz.x > p.x + 620) return true;
            st.cratesSmashed += 1;
            st.score += 40;
            fxRef.current?.shards(hz.x + hz.w / 2, hz.y - hz.h / 2, roster.colors.accentHex, 12, 320);
            return false;
          });
        }
        fxRef.current?.ring(p.x, p.y - 46, 240, roster.colors.accentHex, 0.5);
        switch (special.specialId) {
          case 'flurry_rush':
            arms.stormLeft = 0.85;
            arms.stormTick = 0;
            p.invulnTimer = Math.max(p.invulnTimer, 1.05);
            for (const enemy of st.enemies) {
              if (Math.hypot(enemy.x - p.x, enemy.y - p.y) < 280) enemy.stunnedUntil = now + 2200;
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
              { x: -58, y: 0, expiresAt: now + 7000 },
              { x: 58, y: 0, expiresAt: now + 7000 },
            ];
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
            p.shieldUntil = Math.max(p.shieldUntil, now + 3500);
            arms.guardUntil = now + 3500;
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
                best.hp -= Math.round(68 * power);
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
        spawnParticles(p.x, p.y - 42, roster.colors.accentHex, 22, 240);
        soundEngine.playSlam();
        showBanner(`${special.name.toUpperCase()}!`, special.description, roster.colors.accentHex, 1250);
      };

      // === SIDE-VIEW MULTI-DECK ESCAPE ACTIONS ===
      if (st.mode === 'stickman_brawl') {
        if (action === 'jump') {
          // W climbs whenever there is ladder left above the player
          const onLadder = stationMap.ladders.some(
            (lad) => Math.abs(p.x - lad.x) < 34 && p.y > lad.topY + 8 && p.y <= lad.bottomY + 12
          );
          if (p.climbing || (onLadder && now >= (p.climbLockUntil ?? 0))) return;
          if (p.grounded || p.coyoteTimer > 0 || p.jumpsLeft > 0) {
            launchJump(p, p.grounded || p.coyoteTimer > 0);
          } else {
            p.jumpBufferTimer = getTwoDConfig(st.mode).movement.jumpBufferSeconds;
          }
          return;
        }

        if (action === 'dash') {
          if (p.stamina < 20 || p.dashCooldown > 0) return;
          p.climbing = false;
          p.climbLockUntil = now + 300;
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

        return;
      }

      // === JUMP (Killer Bean Raid & Glacier Run) ===
      if (action === 'jump') {
        if (p.grounded || p.coyoteTimer > 0 || p.jumpsLeft > 0) {
          launchJump(p, p.grounded || p.coyoteTimer > 0);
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

      if (action === 'special') useCharacterSpecial();
    },
    [collectEscapeClue]
  );

  const releaseJumpCut = useCallback(() => {
    const st = stateRef.current;
    if (!st || !st.player.jumpHeld) return;
    // One cut per jump: tapping the key again cannot kill the rise twice
    st.player.jumpHeld = false;
    if (st.player.vy < -180) st.player.vy *= PLATFORMER.jumpReleaseMult;
  }, []);

  const resetTouchInputs = useCallback(() => {
    keysRef.current = {};
    holdActionsRef.current.attack = false;
    canvasJumpPointersRef.current.clear();
    canvasSlidePointersRef.current.clear();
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

  const musicOn = phase === 'COUNTDOWN' || phase === 'PLAYING';
  useEffect(() => {
    if (!musicOn) return;
    soundEngine.startMusic(activeLevelRef.current?.theme?.musicTag ?? 'alpine_dawn', selectedGameMode === 'stickman_brawl' ? 'calm' : 'drive');
    return () => soundEngine.stopMusic();
  }, [musicOn, selectedGameMode]);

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
      if (show.entering) {
        show.skip();
        return;
      }

      if (k === 'w' || k === 'arrowup') triggerAction('jump');
      else if (k === 'j' || k === 'u') triggerAction('attack');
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

    /** Brings course pieces on stage as the camera reaches them. */
    const streamCourse = (st: NonNullable<typeof stateRef.current>) => {
      const course = st.runCourse;
      if (!course) return;
      course.extendTo(st.runnerScroll + CANVAS_W + 1200);
      while (
        st.runSegment < course.segments.length &&
        course.segments[st.runSegment].x - st.runnerScroll < CANVAS_W + 420
      ) {
        const seg = course.segments[st.runSegment];
        const x = seg.x - st.runnerScroll;
        st.runnerPlatforms.push({
          x, y: seg.y, w: seg.w, baseY: seg.y, moving: seg.moving, crumbling: seg.crumbling, movePhase: seg.phase,
        });
        seg.hazards.forEach((hz, i) => {
          const shape = RUN_HAZARDS[hz.kind];
          const falls = hz.kind === 'falling_boulder';
          st.runnerHazards.push({
            id: `hz_${st.runSegment}_${i}`,
            x: hz.x - st.runnerScroll - shape.w / 2,
            y: falls ? -30 : seg.y - shape.lift,
            w: shape.w,
            h: shape.h,
            kind: hz.kind,
            hp: shape.hp,
            vy: 0,
            targetY: seg.y,
            landed: falls ? false : undefined,
          });
        });
        // Coins only appear once, so a respawn cannot farm them
        seg.coins.forEach((c, i) => {
          st.pickups.push({
            id: `rp_${st.runSegment}_${i}`, x: c.x - st.runnerScroll, y: c.y, vy: 0, kind: c.gem ? 'gem' : 'drop',
          });
        });
        seg.coins = [];
        st.runSegment += 1;
      }
    };

    /** Puts the runner on solid ground at or just past a point on the course. */
    const placeRunner = (st: NonNullable<typeof stateRef.current>, worldX: number) => {
      const course = st.runCourse;
      if (!course) return;
      course.extendTo(worldX + 1600);
      const seg = course.segments.find((s) => s.x + s.w > worldX + 150) ?? course.segments[0];
      const standX = Math.max(seg.x + 70, Math.min(worldX, seg.x + seg.w - 200));
      const scroll = Math.max(0, standX - RUNNER_HOME_X);
      const shift = st.runnerScroll - scroll;
      st.pickups.forEach((pk) => { pk.x += shift; });
      st.runnerScroll = scroll;
      st.runnerPlatforms = [];
      st.runnerHazards = [];
      st.runSegment = Math.max(0, course.segments.findIndex((s) => s.x + s.w > scroll - 100));
      streamCourse(st);
      st.runnerHazards = st.runnerHazards.filter((hz) => hz.x > RUNNER_HOME_X + 380);
      const p = st.player;
      p.x = RUNNER_HOME_X;
      p.y = seg.y - 70;
      p.vx = 0;
      p.vy = 0;
      p.grounded = false;
      p.jumpsLeft = 2;
      st.runnerSpeed *= 0.55;
    };

    const setMovePose = (p: FighterEntity, sliding: boolean) => {
      const cm = GAME_FEEL.characterMotion;
      if (!p.grounded) {
        p.pose = Math.abs(p.vy) < cm.apexVyThreshold ? 'apex' : p.vy < 0 ? 'jump' : 'fall';
      } else if (sliding) p.pose = 'slide';
      else if ((p.landingTimer ?? 0) > 0.08 && (p.landImpactStrength ?? 0) > 0.6 && Math.abs(p.vx) < 120) p.pose = 'land';
      else if ((p.skidTimer ?? 0) > 0) p.pose = 'skid';
      else p.pose = Math.abs(p.vx) > 40 ? 'run' : 'idle';
    };

    /** Horizontal movement and gravity shared by the raid and the station. */
    const driveOnFoot = (
      st: NonNullable<typeof stateRef.current>,
      dir: number,
      maxSpeed: number,
      dt: number,
      sliding: boolean
    ) => {
      const p = st.player;
      const tuning = getTwoDConfig(st.mode).movement;
      const prof = getCharacterMotionProfile(activeCharacterIdRef.current);
      const staggered = p.pose === 'hurt' && p.actionTimer > 0;
      const push = staggered ? 0 : dir;
      const reversing =
        p.grounded && push !== 0 && Math.sign(push) !== Math.sign(p.vx) &&
        Math.abs(p.vx) > maxSpeed * GAME_FEEL.characterMotion.skidMinSpeedRatio;
      if (reversing) {
        p.skidTimer = 0.1;
        if (Math.random() < dt * 30) spawnParticles(p.x - Math.sign(p.vx) * 10, p.y - 2, '#cbd5e1', 1, 65);
      }
      p.vx = accelerateX(p.vx, push * maxSpeed * (sliding ? 0.45 : p.actionTimer > 0 ? 0.85 : 1), dt, {
        grounded: p.grounded,
        accel: tuning.acceleration * 140 * prof.accelMult * (sliding ? 0.4 : 1),
        friction: tuning.friction * 150 * prof.decelMult * (sliding || staggered ? 0.4 : 1),
        airControl: prof.airControlMult,
        grip: st.physics.grip,
      });
      p.vx += windGust(st.elapsed) * st.physics.windStrength * (p.grounded ? 420 : 1150) * dt;
      if (push !== 0) p.facing = push > 0 ? 1 : -1;
      if (p.actionTimer <= 0) setMovePose(p, sliding && p.grounded);
      p.vy = accelerateY(p.vy, dt, st.physics.gravityMult, sliding && !p.grounded);
    };

    const handlePlayerDamage = (dmg: number, knockX: number, knockY = 0) => {
      const st = stateRef.current;
      if (!st) return;
      const p = st.player;
      const now = performance.now();
      if (p.invulnTimer > 0) return;
      if (decoyClones2DRef.current.length > 0) {
        // A decoy takes the blow instead
        const lost = decoyClones2DRef.current.pop()!;
        p.invulnTimer = 0.7;
        fxRef.current?.shards(p.x + lost.x, p.y - 48, '#e879f9', 14, 280);
        soundEngine.playClash();
        return;
      }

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
          p.x = st.checkpoint.x;
          p.y = st.checkpoint.y;
          p.vx = 0;
          p.vy = 0;
          p.hp = Math.max(1, Math.ceil(p.maxHp * 0.5));
          p.grounded = true;
          p.jumpsLeft = 2;
          p.climbing = false;
          if (st.mode === 'stickman_run') placeRunner(st, st.checkpoint.runnerScroll + RUNNER_HOME_X);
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
      const heroPower = getCharacterStatMultipliers(activeCharacterIdRef.current).powerMult * gearBoost(journeyDocRef.current.journey?.gear?.power);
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
      // A boss swings through your hits, so the warning has to be respected
      if (!e.isBoss || e.hp <= 0) e.windupTimer = 0;
      e.actionTimer = 0.24;
      e.actionDuration = 0.24;

      st.hitsLanded += 1;
      st.combo += 1;
      st.comboTimer = 2.6;
      st.score += 30 + st.combo * 5;
      st.player.finisher = Math.min(100, st.player.finisher + Math.min(18, 3 + dealt * 0.4));
      st.shake = Math.max(st.shake, 6);
      const heavy = dealt >= 38;
      const dir = Math.sign(knockX) || st.player.facing;
      fxRef.current?.impact(e.x - dir * 12, e.y - 50, dir, heavy ? '#fde68a' : '#e0f2fe', heavy ? 1.1 : 0.5);
      fxRef.current?.label(e.x, e.y - 118, String(dealt), heavy ? '#fde047' : '#ffffff', heavy ? 26 : 19);
    };

    /** One pass of the blade: foes, breakable scenery and incoming shots. */
    const sweepBlade = (st: NonNullable<typeof stateRef.current>, reach: number, damage: number, heavy: boolean, around: boolean) => {
      const p = st.player;
      const { hits } = armsRef.current;
      const within = (x: number, y: number, half: number) => {
        const dx = (x - p.x) * p.facing;
        return (around ? Math.abs(dx) < reach + half : dx > -30 - half && dx < reach + half) && Math.abs(y - (p.y - 45)) < 84;
      };
      let struck = false;
      for (const e of [...st.enemies]) {
        if (e.hp <= 0 || hits.has(e) || !within(e.x, e.y - 45, 20)) continue;
        hits.add(e);
        struck = true;
        const guarded = e.isBoss && e.bossState === 'guard' && !heavy;
        damageEnemy(e, guarded ? damage * 0.5 : damage, p.facing * (heavy ? 390 : 170), heavy ? -260 : -40);
        if (heavy) st.hitStopUntil = Math.max(st.hitStopUntil, performance.now() + 85);
        if (heavy && st.mode === 'stickman_brawl') e.stunnedUntil = Math.max(e.stunnedUntil, performance.now() + (e.isBoss ? 400 : 1300));
      }
      const chip = (x: number, y: number, color: string) => {
        struck = true;
        fxRef.current?.impact(x, y, p.facing, color, 0.6);
      };
      if (st.mode === 'stickman_wrestling') {
        for (const obs of st.raidObstacles) {
          if (hits.has(obs) || !within(obs.x, obs.y - obs.h / 2, obs.w / 2)) continue;
          hits.add(obs);
          obs.hp -= damage * 1.4;
          chip(obs.x, obs.y - obs.h / 2, '#fbbf24');
        }
        for (const br of [...st.raidBarrels]) {
          if (hits.has(br) || !within(br.x, br.y - 25, 18)) continue;
          hits.add(br);
          br.hp -= damage * 1.4;
          chip(br.x, br.y - 25, '#fb923c');
          if (br.hp > 0) continue;
          st.raidBarrels.splice(st.raidBarrels.indexOf(br), 1);
          st.cratesSmashed += 1;
          st.score += 90;
          st.shake = 14;
          soundEngine.playExplosion();
          fxRef.current?.shards(br.x, br.y - 24, '#fb923c', 18, 380);
          fxRef.current?.ring(br.x, br.y - 24, 170, '#fdba74', 0.4);
          spawnDropBurst(br.x, br.y, 2, true);
          for (const e of st.enemies) {
            if (Math.hypot(e.x - br.x, e.y - br.y) < 190) damageEnemy(e, 75, (e.x >= br.x ? 1 : -1) * 320, -240);
          }
        }
      } else if (st.mode === 'stickman_brawl') {
        for (const hz of [...st.stationHazards]) {
          if ((hz.kind !== 'cargo_block' && hz.kind !== 'sabotage_mine') || hits.has(hz) || !within(hz.x, hz.y - hz.radius * 0.8, hz.radius)) continue;
          hits.add(hz);
          hz.hp -= damage * 1.4;
          chip(hz.x, hz.y - hz.radius * 0.8, '#fb923c');
          if (hz.kind === 'sabotage_mine' && hz.hp <= 0) {
            st.stationHazards.splice(st.stationHazards.indexOf(hz), 1);
            st.score += 35;
            soundEngine.playExplosion();
          }
        }
      } else {
        for (const hz of [...st.runnerHazards]) {
          if ((hz.kind !== 'crate' && hz.kind !== 'falling_boulder') || !within(hz.x + hz.w / 2, hz.y - hz.h / 2, hz.w / 2 + 24)) continue;
          st.runnerHazards.splice(st.runnerHazards.indexOf(hz), 1);
          st.cratesSmashed += 1;
          st.drops += 2;
          st.score += 65;
          p.finisher = Math.min(100, p.finisher + 9);
          chip(hz.x + hz.w / 2, hz.y - hz.h / 2, '#bae6fd');
          fxRef.current?.shards(hz.x + hz.w / 2, hz.y - hz.h / 2, '#fbbf24', 12, 320);
          soundEngine.playIceShatter();
        }
      }
      for (const pr of st.projectiles) {
        if (pr.owner !== 'enemy' || Math.hypot(pr.x - p.x, pr.y - (p.y - 48)) > reach + 18) continue;
        pr.owner = 'player';
        pr.vx = p.facing * Math.max(760, Math.abs(pr.vx) * 1.4);
        pr.vy = 0;
        pr.color = '#e0f2fe';
        pr.damage = 32;
        p.finisher = Math.min(100, p.finisher + 7);
        fxRef.current?.impact(pr.x, pr.y, p.facing, '#ffffff', 0.6);
        fxRef.current?.label(pr.x, pr.y - 26, 'Parry', '#e0f2fe', 18);
        soundEngine.playClash();
      }
      if (struck) soundEngine.playBladeHit(heavy);
    };

    const stepArms = (st: NonNullable<typeof stateRef.current>, dt: number) => {
      const arms = armsRef.current;
      const p = st.player;
      const now = performance.now();
      const frost = now < arms.frostUntil;
      const weapon = getHeroWeapon(activeCharacterIdRef.current);
      if (arms.ender) {
        const run = arms.ender;
        if (p.pose === 'hurt' || p.climbing || p.hp <= 0 || arms.stormLeft > 0) {
          arms.ender = null;
          return;
        }
        const hit = run.step(dt);
        const [pose, progress] = run.move.pose(run.u);
        p.pose = pose;
        p.actionDuration = 1;
        p.actionTimer = Math.max(0.01, 1 - progress);
        p.vx = p.facing * run.move.push(run.u);
        if (hit) {
          arms.hits.clear();
          sweepBlade(st, hit.reach, 44 * hit.power * (weapon.kind === 'blade' ? weapon.damage : 1), hit.last, hit.around);
          if (hit.last) {
            fxRef.current?.ender(run.move, p.x, p.y, p.facing, weapon.color);
            fxRef.current?.label(p.x, p.y - 150, run.move.name, weapon.color, 24);
            st.shake = Math.max(st.shake, 12);
            soundEngine.playSlam();
          } else {
            fxRef.current?.slash(p.x, p.y - 56, p.facing, 4, weapon.color, hit.reach * 0.9, () => [p.x, p.y - 56]);
            soundEngine.playSlash(2);
          }
        }
        if (run.done) {
          arms.ender = null;
          p.actionTimer = 0;
        }
        return;
      }
      if (weapon.kind !== 'blade') return;
      const twins = decoyClones2DRef.current.length > 0;
      const reach = 108 * weapon.reach * (frost ? 1.3 : 1);
      const steel = frost ? '#38bdf8' : weapon.color;

      if (arms.stormLeft > 0) {
        arms.stormLeft -= dt;
        arms.stormTick -= dt;
        p.pose = 'spin';
        if (st.mode !== 'stickman_run') p.vx = p.facing * 470;
        if (arms.stormTick <= 0) {
          arms.stormTick = 0.14;
          p.actionTimer = p.actionDuration = 0.28;
          arms.hits.clear();
          fxRef.current?.slash(p.x, p.y - 56, p.facing, 4, steel, reach + 26, () => [p.x, p.y - 56]);
          soundEngine.playSlash(3);
          sweepBlade(st, reach + 26, 22, false, true);
        }
        if (arms.stormLeft <= 0) {
          p.actionTimer = 0;
          arms.step = 2;
          arms.chainUntil = now + 400;
          arms.live = false;
          triggerAction('blade');
        }
        return;
      }

      if (arms.live) {
        // Getting hit or jumping into another move drops the swing
        if (!p.pose.startsWith('slash') || p.actionTimer <= 0) arms.live = false;
        else {
          const t = 1 - p.actionTimer / p.actionDuration;
          if (t > 0.2) {
            if (!arms.swung) {
              arms.swung = true;
              const f = p.facing;
              fxRef.current?.slash(p.x, p.y - 58, f, arms.step, steel, reach * 0.94, () => [p.x + f * 12, p.y - 58]);
              if (twins) for (const side of [-1, 1]) fxRef.current?.slash(p.x + side * 58, p.y - 58, side, arms.step, '#e879f9', reach * 0.8);
              // The last cut carries on as a short wave
              if (frost || arms.step === 3) {
                st.projectiles.push({
                  x: p.x + f * 60, y: p.y - 52, vx: f * 760, vy: 0, owner: 'player', color: weapon.color, radius: frost ? 20 : 14, damage: frost ? 30 : 16, piercing: true, struck: new Set(), life: frost ? 0.6 : 0.32,
                });
              }
            }
            sweepBlade(st, reach + (twins ? 58 : 0), [22, 25, 42][arms.step - 1] * weapon.damage * (frost ? 1.35 : 1) * (twins ? 1.35 : 1), arms.step === 3, twins);
            if (t > 0.58) arms.live = false;
          }
        }
      } else if (arms.queued && p.actionTimer <= 0.05) {
        arms.queued = false;
        p.actionTimer = 0;
        triggerAction('blade');
      }

    };

    /** Decoys and lightning, in whichever space the hero is drawn. */
    const drawHeroMove = (st: NonNullable<typeof stateRef.current>, nowMs: number) => {
      const p = st.player;
      decoyClones2DRef.current = decoyClones2DRef.current.filter((dc) => nowMs < dc.expiresAt);
      for (const dc of decoyClones2DRef.current) {
        ctx.save();
        ctx.globalAlpha = 0.5;
        drawStickmanCharacter(ctx, {
          x: p.x + dc.x, y: p.y, facing: p.facing, pose: p.pose, animTime: st.elapsed, animKey: dc, runPhase: p.runPhase,
          footing: p.grounded ? (Math.abs(p.vx) > 90 || st.mode === 'stickman_run' ? 'running' : 'planted') : 'airborne',
          actionProgress: p.actionDuration > 0 ? 1 - p.actionTimer / p.actionDuration : 0, scale: 1.08, isLofiYeti: true,
          characterId: activeCharacterId, colorwayId: selectedColorway, customColors: activeCustomColors,
          weapon: 'hero', hideNameplate: true, hp: 1, maxHp: 1,
        });
        ctx.restore();
      }
      chainLaser2DRef.current = chainLaser2DRef.current.filter((b) => nowMs < b.expiresAt);
      drawBolts(
        ctx,
        chainLaser2DRef.current.map((b) => ({ pts: b.points.map((q): [number, number] => [q.x, q.y]), left: (b.expiresAt - nowMs) / 1000 })),
        '#22d3ee'
      );
    };

    const spawnDropBurst = (x: number, y: number, count: number, includePowerUp = false) => {
      const st = stateRef.current;
      if (!st) return;
      if (includePowerUp && Math.random() < 0.06) {
        const hurt = st.player.hp < st.player.maxHp * 0.5;
        const kinds: Pickup2D['kind'][] = hurt ? (st.mode === 'stickman_brawl' ? ['oxygen', 'suit'] : ['medkit', 'vest']) : st.mode === 'stickman_brawl' ? ['cloak', 'emp'] : ['crate', 'adrenaline', 'vest'];
        st.pickups.push({
          id: `pw_${Math.random().toString(36).slice(2, 8)}`, x, y: y - 40, vy: -200, strategic: true,
          kind: kinds[Math.floor(Math.random() * kinds.length)],
        });
      }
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

      for (const w of stationMap.walls) {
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
        for (const lad of stationMap.ladders) {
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
      for (const w of stationMap.walls) {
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
    ): StationLadderSpec | null => {
      const airlockOpen = st.escapeClues.filter((c) => c.collected).length >= st.escapeClues.length;
      for (const lad of stationMap.ladders) {
        if (Math.abs(x - lad.x) < 40) {
          const maxBottom = lad.airlockGated && !airlockOpen ? DECK2_FLOOR : lad.bottomY;
          if (feetY >= lad.topY && feetY <= maxBottom + 10) {
            return lad;
          }
        }
      }
      return null;
    };

    const moveStationEntity = (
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
        const maxBottom = lad ? (lad.airlockGated && !airlockOpen ? DECK2_FLOOR : lad.bottomY) : DECK3_FLOOR;
        ent.y = Math.max(lad ? lad.topY : 190, Math.min(maxBottom, candY));
        ent.x += ((lad ? lad.x : ent.x) - ent.x) * 0.3;
        return { blockedX, hitFloor: ent.y >= maxBottom };
      }

      if (dyStep >= 0) {
        // Falling or walking along decks / shafts / catwalks
        ent.y = candY;
        // 1. Check Deck 1 (460) and Deck 2 (940) slabs + safety grates across shafts
        const shaftAt = (floorY: number) =>
          stationMap.ladders.find((l) => Math.abs(ent.x - l.x) < 46 && ladderCrosses(l, floorY));
        const deck2Shaft = shaftAt(DECK2_FLOOR);
        const fallsDeck1 = Boolean(dropThroughCatwalks && shaftAt(DECK1_FLOOR));
        const fallsDeck2 = Boolean(dropThroughCatwalks && deck2Shaft && (!deck2Shaft.airlockGated || airlockOpen));

        // Cargo crates can be stood on
        for (const hz of st.stationHazards) {
          if (hz.kind !== 'cargo_block' || hz.hp <= 0) continue;
          const half = hz.radius * 0.82;
          const top = hz.y - half * 2;
          if (Math.abs(ent.x - hz.x) < half + halfW && prevY <= top + 8 && ent.y >= top) {
            ent.y = top;
            ent.vy = 0;
            return { blockedX, hitFloor: true };
          }
        }

        if (!fallsDeck1 && prevY <= DECK1_FLOOR + 14 && ent.y >= DECK1_FLOOR && ent.y < DECK1_FLOOR + 52) {
          ent.y = DECK1_FLOOR;
          ent.vy = 0;
          hitFloor = true;
        } else if (
          !fallsDeck2 &&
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
          for (const cw of stationMap.catwalks) {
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

    let shutNoteAt = 0;
    const stepSideViewStationEntity = (...args: Parameters<typeof moveStationEntity>): ReturnType<typeof moveStationEntity> => {
      const [ent, dxStep, , , climbing, drop, st] = args;
      const room = ent === st.player ? lockedRoomAt(ent.x, ent.y, st.escapeClues) : null;
      const res = moveStationEntity(...args);
      if (!room) return res;
      // Doors and hatches hold until this room's clue is found
      const x = Math.max(room.x + 26, Math.min(room.x + room.w - 26, ent.x));
      const y = Math.max(room.y + 70, Math.min(room.floorY, ent.y));
      const side = x !== ent.x;
      if (!side && y === ent.y) return res;
      const floor = ent.y > room.floorY;
      ent.x = x;
      if (y !== ent.y) ent.vy = 0;
      ent.y = y;
      const now = performance.now();
      if (now > shutNoteAt && ((side && Math.abs(dxStep) > 0.5) || climbing || drop)) {
        shutNoteAt = now + 2400;
        soundEngine.playHit();
        showBanner('ROOM LOCKED', 'Find the clue in this room to open the doors.', '#fb7185', 1500);
      }
      return { blockedX: res.blockedX || side, hitFloor: res.hitFloor || floor };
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

      const range = getHeroWeapon(activeCharacterIdRef.current).kind === 'blade' ? 165 : st.mode === 'stickman_brawl' ? 320 : 900;
      const inRange = (x: number, y: number) => Math.abs(x - p.x) < range && Math.abs(y - p.y) < 110;
      const autoAssistReady =
        autoFireRef.current &&
        (st.escapeClues.some((c) => !c.collected && Math.hypot(c.x - p.x, c.y - (p.y - 34)) < 85) ||
          st.enemies.some((e) => e.hp > 0 && inRange(e.x, e.y)) ||
          st.raidObstacles.some((o) => inRange(o.x, o.y)) ||
          st.runnerHazards.some((h) => (h.kind === 'crate' || h.kind === 'falling_boulder') && h.x > p.x && inRange(h.x, h.y)));
      if (holdActionsRef.current.attack || keysRef.current['j'] || autoAssistReady) triggerAction('attack');

      for (const fl of st.ambientFlakes) {
        fl.y += fl.spd * dt;
        fl.x -= 22 * dt;
        if (fl.y > CANVAS_H) fl.y = -10;
        if (fl.x < -10) fl.x = CANVAS_W + 10;
      }


      // === MODE 1: KILLER BEAN-STYLE SIDE-SCROLLING LEVEL RAID ('stickman_wrestling') ===
      if (st.mode === 'stickman_wrestling') {
        const moveLeft = Boolean(keys['a'] || keys['arrowleft']);
        const moveRight = Boolean(keys['d'] || keys['arrowright']);
        const sliding = Boolean(keys['s'] || keys['arrowdown']);
        const moveDir = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);

        // Tap S to drop off a ledge; holding it slides instead of falling through every floor
        if (sliding && !p.downHeld && p.grounded && p.y < RAID_FLOOR - 1) p.dropThroughUntil = now + 170;
        p.downHeld = sliding;

        const playerSlowed = now < (p.slowUntil || 0);
        const maxSpeed = 375 * characterSpeedMult * (now < p.rageUntil ? 1.2 : 1) * (playerSlowed ? 0.56 : 1);
        if (p.actionTimer > 0) p.actionTimer = Math.max(0, p.actionTimer - dt);
        if (p.dashTimer > 0) {
          p.vx *= Math.pow(0.24, dt);
          p.vy = accelerateY(p.vy, dt, st.physics.gravityMult);
          p.pose = 'slide';
          if (Math.random() < dt * 42) spawnParticles(p.x, p.y - 36, '#38bdf8', 1, 60);
        } else {
          driveOnFoot(st, moveDir, maxSpeed, dt, sliding);
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        const wasGrounded = p.grounded;
        p.grounded = false;
        if (p.vy >= 0 && now > p.dropThroughUntil) {
          for (const pl of st.raidPlatforms) {
            if (p.x >= pl.x - 10 && p.x <= pl.x + pl.w + 10 && p.y >= pl.y && p.y - p.vy * dt <= pl.y + 6) {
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
              (!st.physics.pulsingLasers || isLaserLive(st.elapsed, obs.x)) &&
              (obs.hitCooldown || 0) <= 0
            ) {
              obs.hitCooldown = 0.75;
              handlePlayerDamage(14, (p.x >= obs.x ? 1 : -1) * 260);
              if (now >= p.shieldUntil) {
                p.slowUntil = now + 900;
                showBanner('Laser shock! Break it with your weapon', undefined, '#fb7185', 850);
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

        if (p.grounded && p.jumpBufferTimer > 0) launchJump(p, true);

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
        st.cameraX += (targetCamX - st.cameraX) * ease(8.5, dt);

        // Enemy Syndicate AI & Tough Multi-Phase Gate Boss (archetypes, state machine, telegraphs, separation, cap)
        const eDt = dt * slowFactor;
        const raidAiStart = performance.now();
        const raidLvlOrder = activeLevelRef.current?.specLevel ?? st.waveOrBout;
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
                  id: `boss_grenade_${activeLevelRef.current.id}`,
                  x: e.x,
                  y: e.y - 74,
                  vy: -120,
                  kind: 'grenade',
                  strategic: true,
                });
              }
              showBanner(`${e.name || 'Boss'} is down`, 'The exit is open', '#34d399', 2000);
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
            showBanner('It is furious', 'Backup and cryo mines incoming', '#f43f5e', 1700);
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
            if (Math.abs(dx) > 14) e.facing = dx >= 0 ? 1 : -1;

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
                  e.aiCooldown = e.isBoss ? (bossPhase === 3 ? 0.62 : 0.78) : e.fireRate ?? 1.35;
                  st.projectiles.push({
                    x: e.x + e.facing * 24,
                    y: e.y - 54,
                    vx: e.facing * (e.isBoss ? 580 : 475),
                    vy: 0,
                    owner: 'enemy',
                    color: prof.accentHex,
                    radius: 7,
                    damage: e.damage ?? 10,
                  });
                  soundEngine.playThrow();
                }
              }
            } else if (e.isBoss && e.alerted && (e.bossPhaseCd || 0) <= 0 && e.actionTimer <= 0) {
              e.bossPhaseCd = Math.max(1.5, 3.0 - bossPhase * 0.35 - st.waveOrBout * 0.2);
              const roll = Math.random();
              if (roll < 0.4) {
                e.windupTimer = BOSS_TELL;
                e.windupKind = 'leap';
                e.aiState = 'attack';
              } else if (roll < 0.78) {
                e.windupTimer = BOSS_TELL;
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
              e.vx += (desiredVx - e.vx) * ease(12, eDt);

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
                e.aiCooldown = e.isBoss ? 1.15 : (e.fireRate ?? 1.35) + 0.4;
              }
            }
          } else {
            e.aiState = 'idle';
            e.vx *= Math.pow(0.1, eDt);
            e.pose = 'idle';
          }

          const wasEnemyAirborne = !e.grounded;
          e.vy = accelerateY(e.vy, eDt, st.physics.gravityMult);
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
              scene: 'Frosti Strike',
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
            const held = Math.max(e.patrolMinX, Math.min(e.patrolMaxX, e.x));
            if (held !== e.x) {
              e.x = held;
              e.vx = 0;
            }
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
              handlePlayerDamage((e.damage ?? 10) + 2, pushDir * 230);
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
                activeLevelRef.current,
                clampLevel((activeLevelRef.current.specLevel ?? 5) + st.waveOrBout - 1),
                st.waveOrBout % 2 === 0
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
            } else {
              finishMatch(true);
              return;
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
        const playerSlowed = now < (p.slowUntil || 0);
        const maxSpeed = 315 * characterSpeedMult * (now < p.rageUntil ? 1.24 : 1) * (playerSlowed ? 0.54 : 1);
        const ladderFloor =
          activeLadder?.airlockGated && st.escapeClues.some((c) => !c.collected)
            ? DECK2_FLOOR
            : activeLadder?.bottomY ?? DECK3_FLOOR;

        // Grab a ladder with W/S and stay on it until stepping off or reaching the bottom
        if (!activeLadder || p.dashTimer > 0) p.climbing = false;
        else if (!p.climbing && now >= (p.climbLockUntil ?? 0) && Math.abs(p.x - activeLadder.x) < 34) {
          const goesUp = moveUp && p.y > activeLadder.topY + 8 && (p.grounded || p.vy > -120);
          const goesDown = moveDown && p.y < ladderFloor - 6;
          if (goesUp || goesDown) {
            p.climbing = true;
            p.dropThroughUntil = 0;
            p.actionTimer = 0;
          }
        }
        if (p.climbing && dx !== 0 && !moveUp && !moveDown) {
          for (const deck of [DECK1_FLOOR, DECK2_FLOOR, DECK3_FLOOR]) {
            if (p.y > deck && p.y < deck + 16) p.y = deck;
          }
          if (!collidesStationWall(p.x + dx * 46, p.y, 16, st)) {
            p.climbing = false;
            p.climbLockUntil = now + 260;
            p.vx = dx * 200;
            p.vy = 0;
          }
        }
        const climbing = Boolean(p.climbing);

        if (moveDown && !p.downHeld && p.grounded && !climbing) p.dropThroughUntil = now + 170;
        p.downHeld = moveDown;

        if (p.actionTimer > 0) p.actionTimer = Math.max(0, p.actionTimer - dt);
        if (p.dashTimer > 0) {
          p.vx *= Math.pow(0.2, dt);
          p.vy = accelerateY(p.vy, dt, st.physics.gravityMult);
          p.pose = 'slide';
          if (Math.random() < dt * 40) spawnParticles(p.x, p.y - 34, '#2dd4bf', 1, 55);
        } else if (climbing) {
          const dir = (moveDown ? 1 : 0) - (moveUp ? 1 : 0);
          p.vx = 0;
          p.vy += (dir * CLIMB_SPEED * characterSpeedMult * (playerSlowed ? 0.6 : 1) - p.vy) * ease(18, dt);
          p.jumpsLeft = 1;
          p.runPhase = (p.runPhase ?? 0) + (Math.abs(p.vy) / 62) * Math.PI * dt;
          if (p.actionTimer <= 0) p.pose = 'climb';
        } else {
          driveOnFoot(st, dx, maxSpeed, dt, false);
        }

        const wasGrounded = p.grounded;
        const pStep = stepSideViewStationEntity(
          p,
          p.vx * dt,
          p.vy * dt,
          16,
          climbing,
          now < p.dropThroughUntil,
          st
        );
        if (climbing && pStep.hitFloor) p.climbing = false;
        if (pStep.blockedX) p.vx = 0;
        p.grounded = pStep.hitFloor;
        if (p.grounded) {
          p.jumpsLeft = 2;
          p.coyoteTimer = movementTuning.coyoteSeconds;
          if (p.jumpBufferTimer > 0) launchJump(p, true);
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
          if (hz.kind === 'sweep_laser') {
            hz.x = (hz.baseX ?? hz.x) + Math.sin(st.elapsed * 1.15 + (hz.baseX ?? 0)) * hz.radius;
            if (
              Math.abs(p.x - hz.x) < 24 && p.y > hz.y - 74 && p.y <= hz.y + 8 &&
              p.dashTimer <= 0 && now >= (hz.cooldownUntil || 0)
            ) {
              hz.cooldownUntil = now + 900;
              handlePlayerDamage(14, (p.x >= hz.x ? 1 : -1) * 230, -220);
              showBanner('SWEEPING LASER!', undefined, '#fb7185', 850);
            }
          } else if (hz.kind === 'cryo_spill' && sameDeck && hDistX < hz.radius + 8) {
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
        st.cameraX += (targetCamX - st.cameraX) * ease(8, dt);
        st.cameraY += (targetCamY - st.cameraY) * ease(7, dt);

        const cluesFoundNow = st.escapeClues.filter((c) => c.collected).length;
        const wingBOpen = cluesFoundNow >= WING_B_CLUES_REQUIRED;
        const allCluesCollected = cluesFoundNow >= st.escapeClues.length;
        const playerRoom = getStationRoomAt(p.x, p.y);

        // Quick Proximity Scan on Clues (auto-scans within 58px OR instant on E/J)
        for (const clue of st.escapeClues) {
          if (clue.collected || clue.roomId !== playerRoom.id) continue;
          const dist = Math.hypot(clue.x - p.x, clue.y - (p.y - 34));
          if (dist < (now < st.scanUntil ? 330 : 84)) {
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
                  kind: 'emp',
                  strategic: true,
                });
              }
              showBanner(`${imp.name || 'Boss'} is down`, 'The shuttle is ready', '#34d399', 2200);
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
            imp.climbing = false;
            imp.vy = accelerateY(imp.vy, dt, st.physics.gravityMult);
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
              showBanner('It is furious', 'Backup and mines incoming', '#f43f5e', 1800);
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
              if ((imp.windupTimer ?? 0) > 0) {
                imp.vx = 0;
                imp.windupTimer = (imp.windupTimer ?? 0) - dt;
              } else if ((imp.aiCooldown || 0) <= 0 && dist < 540 && hasLoS && !imp.windupKind) {
                imp.windupTimer = BOSS_TELL;
                imp.windupKind = 'volley';
                imp.vx = 0;
              }
              if (imp.windupKind && (imp.windupTimer ?? 0) <= 0) {
                imp.windupKind = undefined;
                // Hurt bosses fire faster and wider
                const angry = imp.hp <= imp.maxHp * 0.5;
                imp.aiCooldown = Math.max(0.8, 1.5 - st.waveOrBout * 0.18 - (angry ? 0.35 : 0));
                imp.pose = 'jab';
                imp.actionTimer = 0.24;
                imp.actionDuration = 0.24;
                imp.facing = p.x >= imp.x ? 1 : -1;
                for (const vySpread of st.waveOrBout >= 8 || angry ? [-135, -60, 0, 60, 135] : [-100, 0, 100]) {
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
            if (now < st.cloakUntil) {
              imp.alertedUntil = 0;
            } else if (hasLoS && dist < 480) {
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
                  imp.aiCooldown = imp.fireRate ?? 1.6;
                  imp.pose = 'jab';
                  imp.actionTimer = 0.2;
                  imp.actionDuration = 0.2;
                  imp.facing = p.x >= imp.x ? 1 : -1;
                  st.projectiles.push({
                    x: imp.x + imp.facing * 20,
                    y: imp.y - 44,
                    vx: imp.facing * (400 + st.waveOrBout * 16),
                    vy: 0,
                    owner: 'enemy',
                    color: '#fb7185',
                    radius: 6.5,
                    damage: imp.damage ?? 12,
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
                const edges = (stationMap.graph[impRoom.id] || []).filter(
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
                imp.climbing = true;
                imp.climbTargetY = targetY;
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

          // Finish a climb once started, so nobody dithers between two decks
          if (imp.climbing) {
            const goal = imp.climbTargetY ?? imp.y;
            const left = goal - imp.y;
            if (Math.abs(left) < 6 || !isOverLadderShaft(imp.x, imp.y, st)) {
              imp.climbing = false;
              if (Math.abs(left) < 6) imp.y = goal;
              imp.vy = 0;
            } else {
              impClimbing = true;
              impDropShaft = left > 0;
              imp.vx = 0;
              imp.vy = Math.sign(left) * 205;
              imp.runPhase = (imp.runPhase ?? 0) + (205 / 62) * Math.PI * dt;
            }
          }

          if (!impClimbing) {
            imp.vy = accelerateY(imp.vy, dt, st.physics.gravityMult);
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
            else if (impClimbing) imp.pose = 'climb';
            else if (Math.abs(imp.x - prevX) > 14 * dt) imp.pose = 'run';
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
              handlePlayerDamage((imp.damage ?? 14) + 3, pushDir * 250, -180);
            }
          }
        }

        // Check Reaching Airlock Escape Shuttle inside Room 12 (after Clues collected & Warden Boss beaten!)
        const airlockBossAlive = st.enemies.some((e) => e.isBoss);
        if (allCluesCollected && Math.abs(p.x - AIRLOCK_POD_X) < 76 && Math.abs(p.y - AIRLOCK_POD_Y) < 62) {
          if (airlockBossAlive) {
            if (!st.banner || now >= st.banner.until) {
              showBanner('DEFEAT THE AIRLOCK WARDEN TO ESCAPE!', 'Use your weapon and your hero move.', '#f43f5e', 1100);
            }
          } else {
            st.score += 420;
            st.drops += 8;
            st.gems += 3;
            soundEngine.playBell(2);
            if (activeLevelRef.current?.kind === 'endless') {
              st.waveOrBout += 1;
              const nextSec = buildEscapeSector(
                activeLevelRef.current,
                clampLevel((activeLevelRef.current.specLevel ?? 5) + st.waveOrBout - 1),
                st.waveOrBout % 2 === 0
              );
              st.escapeClues = nextSec.clues;
              st.stationHazards = nextSec.hazards;
              st.enemies = nextSec.imposters;
              st.pickups = nextSec.pickups;
              st.projectiles = [];
              p.x = nextSec.start.x;
              p.y = nextSec.start.y;
              p.vx = 0;
              p.vy = 0;
              p.climbing = false;
              p.slowUntil = 0;
              st.radarPingUntil = now + 2600;
              refillPlayerFullLife(`ENDLESS SECTOR ${st.waveOrBout}`, 'Airlock cleared · next sector incoming.');
            } else {
              finishMatch(true);
              return;
            }
          }
        }
      } else {
        // === MODE 3: STICKMAN GLACIER RUN (WITH DROPPED HAZARDS & END-OF-LEVEL BOSS) ===
        const playerSlowed = now < (p.slowUntil || 0);
        const turbo = now < p.rageUntil ? 1.25 : 1;
        const runSpec = getGlacierRunLevelSpec(activeLevelRef.current?.specLevel ?? 1);
        // Speed builds over the course, and hits, slush and starts are eased instead of snapping
        const pace = Math.min(1, (st.runnerScroll / Math.max(1, st.levelEndX)) * 1.15);
        const targetSpeed = Math.min(
          760,
          (runSpec.baseSpeed + (runSpec.maxSpeed - runSpec.baseSpeed) * pace) *
            characterSpeedMult * turbo * (playerSlowed ? 0.68 : 1)
        );
        st.runnerSpeed += (targetSpeed - st.runnerSpeed) * ease(targetSpeed > st.runnerSpeed ? 2.4 : 5, dt);
        st.runnerScroll += st.runnerSpeed * dt;
        st.score += st.runnerSpeed * dt * 0.04;

        const distMeters = Math.floor(st.runnerScroll / 16);
        const runnerBossAlive = st.enemies.some((e) => e.isBoss);
        const runnerLevel = activeLevelRef.current;
        const baseTargetMeters = runSpec.stageDistanceM;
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
                kind: 'medkit',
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
            } else {
              finishMatch(true);
              return;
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
                  vx: -(480 + (bPhase - 1) * 45) * Math.max(1, runSpec.hazardSpeedMult),
                  vy: aimVy + fv,
                  life: 3,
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
        const drift = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0);

        for (const plat of st.runnerPlatforms) {
          plat.x -= st.runnerSpeed * dt;
          if (plat.moving && plat.baseY !== undefined) {
            const { cyclesPerSecond, amplitude } = GLACIER_RUN_2D_CONFIG.platformMotion;
            const nextY = plat.baseY + Math.sin(st.elapsed * cyclesPerSecond + (plat.movePhase || 0)) * amplitude;
            // Riders move with the lift, up and down
            if (p.grounded && Math.abs(p.y - plat.y) < 2 && p.x >= plat.x - 14 && p.x <= plat.x + plat.w + 14) p.y = nextY;
            plat.y = nextY;
          }
          if (plat.crumbleTimer !== undefined) plat.crumbleTimer -= dt;
        }

        if (p.actionTimer > 0) p.actionTimer = Math.max(0, p.actionTimer - dt);
        if (p.actionTimer <= 0) {
          setMovePose(p, sliding && p.grounded);
          if (p.pose === 'idle') p.pose = 'run';
        }
        // A spring holds the runner near the left; hits, gusts and A/D push against it
        const homeX = RUNNER_HOME_X + drift * 95 + windGust(st.elapsed) * st.physics.windStrength * 120;
        const spring = st.physics.grip < 1 ? 16 : 34;
        p.vx += ((homeX - p.x) * spring - p.vx * 2 * Math.sqrt(spring)) * dt;
        p.x = Math.max(70, Math.min(560, p.x + p.vx * dt));
        p.vy = accelerateY(p.vy, dt, st.physics.gravityMult, sliding && !p.grounded);
        p.y += p.vy * dt;

        for (const hz of st.runnerHazards) {
          hz.x -= st.runnerSpeed * dt;
          // Boulders let go as the runner closes in, not while still off screen
          if (hz.kind === 'falling_boulder' && !hz.landed && hz.x < p.x + st.runnerSpeed * 1.25) {
            hz.vy = (hz.vy || 0) + 1150 * runSpec.hazardSpeedMult * dt;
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
        streamCourse(st);

        const wasGrounded = p.grounded;
        p.grounded = false;
        for (const pl of st.runnerPlatforms) {
          if (p.x >= pl.x - 14 && p.x <= pl.x + pl.w + 14 && p.vy >= 0) {
            if (p.y >= pl.y && p.y - p.vy * dt <= pl.y + 10) {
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
                launchJump(p, true);
                break;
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
          const scrollBefore = st.runnerScroll;
          // Nothing protects from a fall
          p.invulnTimer = 0;
          p.shieldUntil = 0;
          handlePlayerDamage(36, 0);
          if (p.hp <= 0) return;
          // A checkpoint rescue has already moved the runner back
          if (st.runnerScroll === scrollBefore) placeRunner(st, scrollBefore + p.x);
          p.invulnTimer = Math.max(p.invulnTimer, 1.3);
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

      stepArms(st, dt);

      // === PROJECTILES (Across All 3 Modes) ===
      for (let i = st.projectiles.length - 1; i >= 0; i--) {
        const pr = st.projectiles[i];
        // A checkpoint respawn clears every shot midway through this loop
        if (!pr) continue;
        const pDt = pr.owner === 'enemy' ? dt * slowFactor : dt;
        pr.x += pr.vx * pDt;
        pr.y += pr.vy * pDt;
        if (pr.blast) {
          pr.vy += 620 * dt;
          pr.life = (pr.life ?? 0) - dt;
          const lands = pr.y > p.y - 14 && pr.vy > 0;
          const touches = st.enemies.some((e) => Math.abs(pr.x - e.x) < 34 && Math.abs(pr.y - (e.y - 46)) < 60);
          if (pr.life > 0 && !lands && !touches) continue;
          st.projectiles.splice(i, 1);
          st.shake = Math.max(st.shake, 16);
          soundEngine.playExplosion();
          for (const reach of [70, 150]) fxRef.current?.ring(pr.x, pr.y, reach, pr.color, 0.45);
          spawnParticles(pr.x, pr.y, pr.color, 28, 380);
          for (const e of [...st.enemies]) {
            if (Math.hypot(pr.x - e.x, pr.y - (e.y - 46)) > 165) continue;
            e.stunnedUntil = Math.max(e.stunnedUntil, now + 1400);
            damageEnemy(e, 58, (e.x >= pr.x ? 1 : -1) * 320);
          }
          for (const box of st.raidObstacles) if (Math.abs(box.x - pr.x) < 150) box.hp -= 60;
          for (const br of st.raidBarrels.filter((b) => Math.abs(b.x - pr.x) < 150)) {
            st.raidBarrels.splice(st.raidBarrels.indexOf(br), 1);
            st.cratesSmashed += 1;
            st.score += 90;
            fxRef.current?.shards(br.x, br.y - 24, '#fb923c', 18, 380);
            spawnDropBurst(br.x, br.y, 2, true);
          }
          continue;
        }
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
              if (now < armsRef.current.guardUntil) {
                pr.owner = 'player';
                pr.vx *= -1.4;
                pr.vy = 0;
                pr.color = '#fde68a';
                pr.damage = 36;
                soundEngine.playClash();
                continue;
              }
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
                hz.hp -= (pr.damage ?? 0) > 50 ? 3 : pr.piercing ? 2 : 1;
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
                if (!pr.struck?.has(b) && Math.abs(pr.x - b.x) < 38 && Math.abs(pr.y - (b.y - 48)) < 62) {
                  pr.struck?.add(b);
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
            if (now < armsRef.current.guardUntil) {
              pr.owner = 'player';
              pr.vx *= -1.4;
              pr.vy = 0;
              pr.color = '#fde68a';
              pr.damage = 36;
              soundEngine.playClash();
              continue;
            }
            handlePlayerDamage(pr.damage || 10, Math.sign(pr.vx) * 200);
            hit = true;
          }
        } else {
          // Player shot -> check barrels & obstacles first (in Raid)
          if (st.mode === 'stickman_wrestling') {
            for (let oi = st.raidObstacles.length - 1; oi >= 0; oi--) {
              const obs = st.raidObstacles[oi];
              if (
                !pr.struck?.has(obs) &&
                Math.abs(pr.x - obs.x) < obs.w * 0.5 + 10 &&
                pr.y > obs.y - obs.h - 10 &&
                pr.y < obs.y + 8
              ) {
                pr.struck?.add(obs);
                obs.hp -= pr.damage || 22;
                spawnParticles(pr.x, pr.y, '#fbbf24', 6, 120);
                if (!pr.piercing) hit = true;
                break;
              }
            }
            if (!hit || pr.piercing) {
              for (let bi = st.raidBarrels.length - 1; bi >= 0; bi--) {
                const br = st.raidBarrels[bi];
                if (!pr.struck?.has(br) && Math.abs(pr.x - br.x) < 24 && Math.abs(pr.y - (br.y - 25)) < 32) {
                  pr.struck?.add(br);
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
              if (!pr.struck?.has(e) && Math.abs(pr.x - e.x) < 34 && Math.abs(pr.y - (e.y - 44)) < 54) {
                pr.struck?.add(e);
                const rawDmg = pr.damage || 22;
                const finalDmg =
                  e.isBoss && e.bossState === 'guard' && !pr.piercing
                    ? Math.round(rawDmg * 0.5)
                    : rawDmg;
                damageEnemy(e, finalDmg, Math.sign(pr.vx) * 190, -90);
                if (st.mode === 'stickman_brawl' && pr.stunMs) {
                  e.stunnedUntil = Math.max(e.stunnedUntil, now + (e.isBoss ? 200 : pr.stunMs));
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
            for (const cw of stationMap.catwalks) {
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

        const isStoredSpecial = pk.kind === 'grenade' || pk.kind === 'emp';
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
          } else {
            const { name, gives, color, lasts } = POWER_UPS[pk.kind];
            const until = now + lasts * 1000;
            if (pk.kind === 'medkit') p.hp = Math.min(p.maxHp, p.hp + 35);
            else if (pk.kind === 'oxygen') {
              p.hp = Math.min(p.maxHp, p.hp + 30);
              st.timeLeft += 15;
            } else if (pk.kind === 'vest' || pk.kind === 'suit') p.shieldUntil = until;
            else if (pk.kind === 'adrenaline') p.rageUntil = until;
            else if (pk.kind === 'loot' || pk.kind === 'glove') p.magnetUntil = until;
            else if (pk.kind === 'cloak') st.cloakUntil = until;
            else if (pk.kind === 'scanner') st.scanUntil = until;
            else if (pk.kind === 'crate') armsRef.current[getHeroWeapon(activeCharacterIdRef.current).kind === 'blade' ? 'frostUntil' : 'tripleUntil'] = until;
            else if (pk.kind === 'grenade' || pk.kind === 'emp') st.storedSpecial = pk.kind;
            soundEngine.playPickup('power');
            spawnParticles(pk.x, pk.y, color, 14, 210);
            showBanner(name, gives, color, 1300);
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
      const upperBodyOnly = p.pose === 'jab' || p.pose === 'hurt' || p.pose === 'wave';
      if (p.grounded && (p.pose === 'run' || upperBodyOnly) && horizSpeed > 25) {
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

      // Enemy strides follow the ground they actually covered
      if (st.mode !== 'stickman_run') {
        for (const e of st.enemies) {
          const moved = Math.abs(e.x - (e.lastX ?? e.x));
          e.lastX = e.x;
          if (e.pose === 'climb') continue;
          e.runPhase = (e.runPhase ?? 0) + (moved / GAME_FEEL.characterMotion.strideLength2D) * Math.PI * 2;
          if (e.pose === 'run' && moved < 12 * dt) e.pose = 'idle';
        }
      }

      if (!groundedAtStepStart && p.grounded && preLandVy > 60) {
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

    const lens = new Cinema(selectedGameMode === 'stickman_brawl');
    // Station's rooms and bodies are solid where the device allows it
    let solid: StationView | null = null;
    let left = false;
    let solidAt = 0;
    if (selectedGameMode === 'stickman_brawl' && graphicsChoice() !== 'light' && !solidRetired) {
      import('../solid/station')
        .then((m) => {
          if (!left) solid = new m.StationView(STATION_ROOMS, canvas);
        })
        .catch(() => {
          solidRetired = true;
        });
    }
    // Strike stands in a solid compound; it is built once the stage is known
    let sideMod: typeof import('../solid/side') | null = null;
    let yard: SideWorld | null = null;
    let yardFor = '';
    if (selectedGameMode === 'stickman_wrestling' && graphicsChoice() !== 'light' && !solidRetired) {
      import('../solid/side')
        .then((m) => {
          if (!left) sideMod = m;
        })
        .catch(() => {
          solidRetired = true;
        });
    }
    const drawScene = (nowMs: number) => {
      const st = stateRef.current;
      const mode = st ? st.mode : selectedGameMode;
      const lvlTheme = activeLevelRef.current?.theme ?? LEVEL_THEMES.dawn_village;
      const footing = (f: FighterEntity): 'planted' | 'running' | 'airborne' =>
        !f.grounded ? 'airborne' : mode === 'stickman_run' || Math.abs(f.vx) > 40 ? 'running' : 'planted';

      ctx.setTransform(canvas.width / CANVAS_W, 0, 0, canvas.height / CANVAS_H, 0, 0);
      ctx.save();
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
      if (st?.phase === 'PLAYING' || st?.phase === 'PAUSED') show.frame(ctx, CANVAS_W, CANVAS_H);

      if (st && st.shake > 0.5) {
        ctx.translate(
          (Math.random() - 0.5) * st.shake * 1.4,
          (Math.random() - 0.5) * st.shake * 1.4
        );
      }

      if (mode === 'stickman_brawl') {
        // === SIDE-VIEW MULTI-ROOM STATION CUTAWAY ===
        if (!solid?.ok) {
          ctx.fillStyle = lvlTheme.skyTopHex;
          ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
        }

        const camX = st ? st.cameraX : 330;
        const camY = st ? st.cameraY : 430;
        ctx.save();
        ctx.translate(-camX, -camY);

        const shutRoom = st ? lockedRoomAt(st.player.x, st.player.y, st.escapeClues) : null;
        const clueCount = st ? st.escapeClues.filter((c) => c.collected).length : 0;
        const built = Boolean(
          solid?.draw(ctx, stationMap, { accent: lvlTheme.accentHex, sky: lvlTheme.skyBotHex }, {
            deck2: DECK2_FLOOR,
            wingOpen: clueCount >= WING_B_CLUES_REQUIRED,
            lockOpen: clueCount >= (st ? st.escapeClues.length : 5),
            shut: shutRoom,
            time: nowMs * 0.001,
          })
        );
        const figure = built && solid ? solid.figures : null;

        // Side-on room cutaways: tall back walls, overhead light rails and a
        // narrow deck strip establish a side view instead of a flat floor map.
        for (const r of STATION_ROOMS) {
          if (built) {
            ctx.fillStyle = 'rgba(255,255,255,0.3)';
            ctx.font = '700 17px Oxanium, sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText(r.name, r.x + 20, r.y + 34);
            continue;
          }
          ctx.fillStyle = r.floor;
          ctx.fillRect(r.x, r.y, r.w, r.h);

          const wallShade = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
          wallShade.addColorStop(0, 'rgba(148, 196, 230, 0.15)');
          wallShade.addColorStop(0.72, 'rgba(7, 18, 32, 0.02)');
          wallShade.addColorStop(1, 'rgba(3, 9, 18, 0.36)');
          ctx.fillStyle = wallShade;
          ctx.fillRect(r.x, r.y, r.w, r.h);

          // Outside light of the level's theme washes every room
          const wash = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
          wash.addColorStop(0, withAlpha(lvlTheme.skyBotHex, 0.62));
          wash.addColorStop(1, withAlpha(lvlTheme.accentHex, 0.1));
          ctx.fillStyle = wash;
          ctx.fillRect(r.x, r.y, r.w, r.h);

          if (r.x > camX + CANVAS_W || r.x + r.w < camX || r.y > camY + CANVAS_H || r.y + r.h < camY) continue;
          drawStationWall(ctx, lvlTheme, r.x, r.y, r.w, r.h, r.accent, camX, nowMs * 0.001);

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
        const totalClues = st ? clueGoal(st.escapeClues) : 5;
        const wingBOpen = cluesFound >= WING_B_CLUES_REQUIRED;
        const airlockOpen = cluesFound >= totalClues;
        const podX = AIRLOCK_POD_X;
        const podY = AIRLOCK_POD_Y;

        // Built Room Interiors for all 12 Frost Station rooms (side-view cutaway)
        if (!built) drawStationRoomArchitecture(ctx, airlockOpen, nowMs * 0.001);

        // One-Way Elevated Mezzanine Catwalks
        for (const cw of built ? [] : stationMap.catwalks) {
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
        for (const w of stationMap.walls) {
          const isHorizontal = w.w > w.h;
          if (w.doorId === 'wing_b') {
            ctx.fillStyle = wingBOpen ? 'rgba(56, 189, 248, 0.14)' : 'rgba(245, 158, 11, 0.72)';
            ctx.strokeStyle = wingBOpen ? '#38bdf8' : '#fbbf24';
            ctx.lineWidth = 3;
            if (!built) {
              ctx.fillRect(w.x + 18, w.y, 24, w.h);
              ctx.strokeRect(w.x + 18, w.y, 24, w.h);
            }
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
            if (built) {
              // The gate itself is already standing there
            } else if (isHorizontal) {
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

          if (built) continue;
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
        for (const lad of built ? [] : stationMap.ladders) {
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

        if (shutRoom && !built) {
          ctx.fillStyle = 'rgba(244, 63, 94, 0.7)';
          if (shutRoom.x > 80) ctx.fillRect(shutRoom.x - 16, shutRoom.floorY - 160, 12, 160);
          if (shutRoom.x + shutRoom.w < 2440) ctx.fillRect(shutRoom.x + shutRoom.w + 4, shutRoom.floorY - 160, 12, 160);
          for (const l of stationMap.ladders) {
            if (l.x < shutRoom.x || l.x > shutRoom.x + shutRoom.w) continue;
            if (ladderCrosses(l, shutRoom.floorY)) ctx.fillRect(l.x - 55, shutRoom.floorY, 110, 10);
            if (l.topY < shutRoom.y) ctx.fillRect(l.x - 55, shutRoom.y - 6, 110, 10);
          }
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
                pk.kind === 'drop' || pk.kind === 'gem' ? '#34d399' : POWER_UPS[pk.kind].color;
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
              figure,
              animKey: imp,
              x: imp.x,
              y: imp.y,
              facing: imp.facing,
              pose: imp.pose,
              footing: footing(imp),
              runPhase: imp.runPhase,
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
          ctx.save();
          poseEnder(ctx, armsRef.current.ender, p.x, p.y, p.facing, 1.18);
          drawStickmanCharacter(ctx, {
            figure,
            animKey: p,
            x: p.x,
            y: p.y,
            facing: p.facing,
            pose: p.pose,
            footing: footing(p),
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
            weapon: 'hero',
          });
          ctx.restore();
          // Directional Radar Beacon Arrow toward nearest Clue OR Airlock Shuttle
          if (nowMs < st.radarPingUntil || airlockOpen) {
            const target = airlockOpen
              ? { x: podX, y: podY - 40, color: '#34d399' }
              : (() => {
                  let best: EscapeClue | null = null;
                  let bestD = Infinity;
                  for (const c of st.escapeClues) {
                    if (c.collected) continue;
                    // This room's own clue first
                    const d = Math.hypot(c.x - p.x, c.y - (p.y - 34)) + (c.roomId === getStationRoomAt(p.x, p.y).id ? 0 : 5000);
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
          drawHeroMove(st, nowMs);
          for (const pr of st.projectiles) drawTracer(ctx, pr);
          for (const pt of st.particles) {
            ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          fxRef.current?.draw(ctx);
        } else {
          // Menu preview actor standing on Deck 2 floor
          drawStickmanCharacter(ctx, {
            figure,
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
            weapon: 'pistols',
          });
        }

        ctx.restore();

        if (st) {
          if (st.physics.darkness > 0) {
            drawNightVeil(ctx, st.player.x - camX, st.player.y - 45 - camY, CANVAS_W, CANVAS_H, st.physics.darkness);
          }
          drawGust(ctx, windGust(st.elapsed) * st.physics.windStrength, CANVAS_W, CANVAS_H, nowMs * 0.001);
        }

        if (built) solid?.finish();
        // A device that falls behind goes back to the painted station
        const waited = nowMs - solidAt;
        solidAt = nowMs;
        if (built && solid && waited < 400 && graphicsChoice() !== 'full' && solid.tooSlow(waited)) {
          solidRetired = true;
          solid.dispose();
          solid = null;
        }

        // === SIDE-VIEW CUTAWAY MINI-MAP ===
        if (st && !show.staged) {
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
            const done = st.escapeClues.some((c) => c.roomId === r.id && c.collected);
            ctx.fillStyle = r === shutRoom ? 'rgba(244, 63, 94, 0.5)' : done ? 'rgba(52, 211, 153, 0.42)' : 'rgba(30, 58, 95, 0.55)';
            ctx.strokeStyle = r.accent;
            ctx.lineWidth = 1;
            ctx.fillRect(mmX + r.x * sx, mmY + r.y * sy, r.w * sx, r.h * sy);
            ctx.strokeRect(mmX + r.x * sx, mmY + r.y * sy, r.w * sx, r.h * sy);
          }
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.6)';
          ctx.lineWidth = 1.4;
          for (const lad of stationMap.ladders) {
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
        // === SIDE-SCROLLING BACKDROP (themed per level) ===
        const camX = st ? st.cameraX : 0;
        const scrollRef = st ? (mode === 'stickman_run' ? st.runnerScroll : camX) : nowMs * 0.04;
        if (mode === 'stickman_wrestling' && sideMod && st && !solidRetired) {
          const want = `${lvlTheme.id}:${st.levelEndX}`;
          if (yardFor !== want) {
            yard?.dispose();
            yardFor = want;
            yard = buildYard(sideMod, canvas, lvlTheme, st.levelEndX);
          }
        }
        const open = mode === 'stickman_wrestling' && st && yard?.ok ? yard : null;
        if (!open) drawStageBackdrop(
          ctx, lvlTheme, scrollRef, CANVAS_W, CANVAS_H,
          mode === 'stickman_run' ? 590 : RAID_FLOOR, nowMs * 0.001
        );

        if (st) {
          ctx.fillStyle = lvlTheme.particleHex;
          for (const fl of st.ambientFlakes) {
            ctx.globalAlpha = 0.45;
            ctx.beginPath();
            ctx.arc(fl.x, fl.y, fl.s, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }

        if (mode === 'stickman_wrestling') {
          ctx.save();
          ctx.translate(-camX, 0);
          const endX = st ? st.levelEndX : 4150;
          const firstLamp = Math.max(1, Math.floor((camX - 200) / 540));
          if (open && st) {
            open.draw(ctx, nowMs * 0.001);
            placeYard(open, st.raidPlatforms, st.raidObstacles, st.raidBarrels, lvlTheme.accentHex);
          }
          if (!open) for (let bx = firstLamp * 540; bx < Math.min(endX, camX + CANVAS_W + 100); bx += 540) {
            drawLampPost(ctx, bx, RAID_FLOOR, lvlTheme.accentHex);
          }
          if (!open) drawRaidGround(ctx, lvlTheme, Math.max(-40, camX - 40), Math.min(endX + 400, camX + CANVAS_W + 40), RAID_FLOOR, CANVAS_H + 20);

          if (st) {
            // Elevated Steel Catwalks with Truss Supports & Shipping Containers
            if (!open) drawRaidPlatformSupports(ctx, st.raidPlatforms, RAID_FLOOR, lvlTheme.accentHex);

            // Dropped Raid Obstacles (Laser Barriers, Airdrop Crates, Cryo Mines)
            for (const obs of st.raidObstacles) {
              const powered =
                obs.kind !== 'laser_barrier' || !st.physics.pulsingLasers || isLaserLive(st.elapsed, obs.x);
              ctx.globalAlpha = powered ? 1 : 0.22;
              if (!open || obs.kind === 'laser_barrier' || obs.falling) drawRaidObstacle2D(ctx, open && obs.falling && obs.kind !== 'laser_barrier' ? { ...obs, y: -900 } : obs, nowMs * 0.001);
              ctx.globalAlpha = 1;
            }

            // Explosive Barrels
            if (!open) for (const br of st.raidBarrels) {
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
                pk.kind === 'drop' || pk.kind === 'gem' ? '#34d399' : POWER_UPS[pk.kind].color;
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
                animKey: e,
                x: e.x,
                y: e.y,
                facing: e.facing,
                pose: e.pose,
                footing: footing(e),
                runPhase: e.runPhase,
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
                figure: open?.figures,
              });
            }

            const p = st.player;
            ctx.save();
            poseEnder(ctx, armsRef.current.ender, p.x, p.y, p.facing, 1.18);
            drawStickmanCharacter(ctx, {
              animKey: p,
              x: p.x,
              y: p.y,
              facing: p.facing,
              pose: p.pose,
              footing: footing(p),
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
              weapon: 'hero',
              figure: open?.figures,
            });
            ctx.restore();
            open?.finish();
            const waited = nowMs - solidAt;
            solidAt = nowMs;
            if (open && waited < 400 && graphicsChoice() !== 'full' && open.tooSlow(waited)) {
              solidRetired = true;
              open.dispose();
              yard = null;
            }

            drawHeroMove(st, nowMs);
          for (const pr of st.projectiles) drawTracer(ctx, pr);

            for (const pt of st.particles) {
              ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
              ctx.fillStyle = pt.color;
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.globalAlpha = 1;
            fxRef.current?.draw(ctx);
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
          drawRunnerLedges(ctx, st.runnerPlatforms, CANVAS_H, lvlTheme, nowMs * 0.001);
          for (const hz of st.runnerHazards) {
            if (hz.kind !== 'falling_boulder' || hz.landed) continue;
            ctx.strokeStyle = `rgba(244, 63, 94, ${0.5 + Math.sin(nowMs * 0.018) * 0.35})`;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.ellipse(hz.x + hz.w / 2, (hz.targetY ?? 450) - 2, 32, 8, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
          for (const hz of st.runnerHazards) {
            drawRunnerHazard2D(ctx, hz, nowMs * 0.001);
          }

          for (const pk of st.pickups) {
            if (pk.visible === false) continue;
            if (pk.strategic) {
              const pulse = 18 + Math.sin(nowMs * 0.006) * 5;
              ctx.save();
              ctx.strokeStyle =
                pk.kind === 'drop' || pk.kind === 'gem' ? '#34d399' : POWER_UPS[pk.kind].color;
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
              animKey: b,
              x: b.x,
              y: b.y,
              facing: -1,
              pose: b.pose,
              footing: footing(b),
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
          ctx.save();
          poseEnder(ctx, armsRef.current.ender, p.x, p.y, p.facing, 1.18);
          drawStickmanCharacter(ctx, {
            animKey: p,
            x: p.x,
            y: p.y,
            facing: p.facing,
            pose: p.pose,
            footing: footing(p),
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
            weapon: 'hero',
          });
          ctx.restore();

          drawHeroMove(st, nowMs);
          for (const pr of st.projectiles) drawTracer(ctx, pr);

          for (const pt of st.particles) {
            ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          fxRef.current?.draw(ctx);
        }
      }

      if (st && st.phase !== 'MENU') {
        shot.pan = Math.max(-1, Math.min(1, st.player.vx / 12)) * 0.4;
        const floors = mode === 'stickman_wrestling' ? [RAID_FLOOR] : mode === 'stickman_brawl' ? [DECK1_FLOOR, DECK2_FLOOR, DECK3_FLOOR].map((y) => y - st.cameraY) : [];
        if (!solid && !yard) mirrorFloors(ctx, floors.map((y) => ({ x: 0, w: CANVAS_W, y })), mode === 'stickman_brawl' ? 0.3 : shine(lvlTheme), nowMs * 0.001);
      }

      if (st && mode !== 'stickman_brawl') {
        if (st.physics.darkness > 0) {
          const px = mode === 'stickman_run' ? st.player.x + 130 : st.player.x - st.cameraX;
          drawNightVeil(ctx, px, st.player.y - 45, CANVAS_W, CANVAS_H, st.physics.darkness);
        }
        drawGust(ctx, windGust(st.elapsed) * st.physics.windStrength, CANVAS_W, CANVAS_H, nowMs * 0.001);
      }

      if (st && st.banner && nowMs < st.banner.until && !show.staged && !weakBoss(st)) {
        // Below the boss's health bar
        if (show.met && st.enemies.some((e) => e.isBoss)) ctx.translate(0, 46);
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

    const bossOnScreen = (st: NonNullable<typeof stateRef.current>): BossView | null => {
      const e = st.enemies.find((o) => o.isBoss && o.hp > 0);
      if (!e) return null;
      const station = st.mode === 'stickman_brawl';
      const spec = activeLevelRef.current?.boss;
      const x = e.x - st.cameraX;
      const y = e.y - 60 - (station ? st.cameraY : 0);
      const big = (e.windupTimer ?? 0) > 0 && e.windupKind !== 'shot';
      const seen = x > 110 && x < CANVAS_W - 90 && y > 60 && y < CANVAS_H - 40;
      return {
        x, y, r: 78, name: e.name || spec?.name || 'Boss', title: spec?.title ?? '', accentHex: spec?.accentHex ?? '#f43f5e', dead: false,
        ready: seen && (!station || st.escapeClues.every((c) => c.collected) || getStationRoomAt(st.player.x, st.player.y).id === 'airlock'),
        tell: big ? Math.max(0.01, 1 - (e.windupTimer ?? 0) / BOSS_TELL) : 0,
      };
    };

    let songHp = 0;
    const loop = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      // Small fixed-size steps keep collisions identical at any frame rate
      const live = stateRef.current;
      let pace = 1;
      if (live !== showFor.current) {
        showFor.current = live;
        show.reset();
        finisher.cancel();
        moveRef.current = { cut: null, shown: false, land: null };
      }
      if (live?.phase === 'PLAYING') {
        const asked = moveRef.current;
        if (asked.cut && !finisher.playing && !show.entering) {
          const at = asked.cut.kill ? bossOnScreen(live) : null;
          finisher.play(asked.cut, { characterId: activeCharacterId, colorwayId: selectedColorway, customColors: activeCustomColors, outfitId: activeOutfitId, hatId: yeti?.equipped.hat, scarfId: yeti?.equipped.scarf }, at?.x, at?.y);
        }
        if (finisher.update(dt)) {
          asked.cut = null;
          asked.land?.();
        }
        pace = finisher.playing ? 0 : show.update(dt, bossOnScreen(live));
      }
      const steps = pace > 0 ? Math.max(1, Math.ceil((dt * pace) / 0.0172)) : 0;
      for (let i = 0; i < steps; i++) stepPhysics((dt * pace) / steps);
      if (live?.phase === 'PLAYING') fxRef.current?.update(dt * pace);
      drawScene(ts);
      if (!solid && !yard && stateRef.current && stateRef.current.phase !== 'MENU') lens.draw(ctx, activeLevelRef.current?.theme, CANVAS_W, CANVAS_H, ts / 1000);
      if (live?.phase === 'PLAYING') {
        show.overlay(ctx, CANVAS_W, CANVAS_H, ts / 1000);
        finisher.draw(ctx, CANVAS_W, CANVAS_H, ts / 1000);
      }

      hudSyncAcc += dt;
      if (hudSyncAcc >= 0.08 && stateRef.current) {
        hudSyncAcc = 0;
        const st = stateRef.current;
        const p = st.player;
        const now = performance.now();
        const boss = st.enemies.find((e) => e.isBoss);
        const foesNear = st.enemies.some((e) => e.hp > 0 && Math.abs(e.x - p.x) < 620);
        if (st.phase === 'PLAYING') {
          if (p.hp < songHp) soundEngine.loseSongPart();
          soundEngine.leadSong(
            st.mode === 'stickman_brawl' ? st.escapeClues.filter((c) => c.collected).length / Math.max(1, clueGoal(st.escapeClues)) * 0.9 : p.x / Math.max(1, st.levelEndX),
            0.08
          );
        }
        songHp = p.hp;
        if (st.phase === 'PLAYING') soundEngine.setMusicIntensity(boss && foesNear ? 1 : foesNear ? 0.55 : 0.2);
        const cluesFound = st.escapeClues.filter((c) => c.collected).length;
        const cluesTotal = clueGoal(st.escapeClues);
        const room = getStationRoomAt(p.x, p.y).name;
        const nearClue = st.escapeClues.find(
          (c) => !c.collected && Math.hypot(c.x - p.x, c.y - (p.y - 34)) < 85
        );

        setEntrance(st.phase === 'PLAYING' && (show.entering || finisher.playing));
        setFinishable(st.phase === 'PLAYING' && Boolean(weakBoss(st)));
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
          effects: ([
            [st.mode === 'stickman_brawl' ? 'suit' : 'vest', p.shieldUntil],
            ['adrenaline', p.rageUntil],
            [st.mode === 'stickman_brawl' ? 'glove' : 'loot', p.magnetUntil],
            ['crate', Math.max(armsRef.current.frostUntil, armsRef.current.tripleUntil)],
            ['cloak', st.cloakUntil],
            ['scanner', st.scanUntil],
          ] as [PowerUp2DKind, number][]).filter(([, until]) => until > now).map(([kind, until]) => ({ kind, left: Math.ceil((until - now) / 1000) })),
          storedSpecial: st.storedSpecial,
          cluesFound,
          cluesTotal,
          currentRoom: room,
          wingBOpen: cluesFound >= WING_B_CLUES_REQUIRED,
          airlockOpen: cluesTotal > 0 && cluesFound >= cluesTotal,
          exitProgress: Math.min(100, Math.max(0, Math.round(((st.mode === 'stickman_run' ? st.runnerScroll : p.x) / Math.max(1, st.levelEndX)) * 100))),
          nearClueLabel: nearClue?.label || '',
          slowMoActive: now < st.slowMoUntil,
        });
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      left = true;
      solid?.dispose();
      solid = null;
      yard?.dispose();
      yard = null;
    };
  }, [activeCharacterId, activeCustomColors, activeOutfitId, collectEscapeClue, finishMatch, playerName, selectedColorway, selectedGameMode, yeti?.equipped.hat, yeti?.equipped.scarf]);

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
  const currentLevel = activeLevelRef.current;
  const levelTag =
    currentLevel?.kind === 'endless'
      ? `WAVE ${hud.waveOrBout}`
      : currentLevel?.kind === 'daily'
      ? 'DAILY'
      : currentLevel?.kind === 'bonus'
      ? 'BONUS'
      : `LEVEL ${currentLevel?.id ?? 1}`;

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const hpStateLabel = hud.hp > 50 ? 'STABLE' : hud.hp > 25 ? 'LOW' : 'CRITICAL';

  const renderTouchControls = (overlayMode: boolean) => {
    const isBrawl = selectedGameMode === 'stickman_brawl';
    const isRun = selectedGameMode === 'stickman_run';
    const weapon = getHeroWeapon(activeCharacterId);
    const icon = 'h-5 w-5';
    const buttons: TouchButton[] = [
      { id: 'jump', label: 'Jump', tone: 'emerald', slot: 0, icon: <ArrowBigUp className="h-6 w-6" />, onPress: () => triggerAction('jump'), onRelease: releaseJumpCut },
      {
        id: 'attack', label: weapon.short, tone: 'sky', slot: 1, icon: weapon.kind === 'blade' ? <Sword className={icon} /> : <Crosshair className={icon} />,
        onPress: () => {
          holdActionsRef.current.attack = true;
          triggerAction('attack');
        },
        onRelease: () => { holdActionsRef.current.attack = false; },
      },
      isRun
        ? {
            id: 'slide', label: 'Slide', tone: 'violet', slot: 2, icon: <ArrowDown className={icon} />,
            onPress: () => { keysRef.current['s'] = true; },
            onRelease: () => { keysRef.current['s'] = false; },
          }
        : { id: 'dash', label: isBrawl ? 'Dash' : 'Dive', tone: 'violet', slot: 2, icon: <Wind className={icon} />, onPress: () => triggerAction('dash') },
      { id: 'special', label: finishable ? 'Finish' : weapon.moveShort, tone: 'rose', slot: 3, icon: <Zap className={icon} />, onPress: () => triggerAction('special'), meter: finishable ? 1 : hud.finisher / 100 },
    ];
    const prompt =
      isBrawl && hud.nearClueLabel
        ? { label: 'Scan clue', onPress: () => triggerAction('interact') }
        : hud.storedSpecial
        ? { label: hud.storedSpecial === 'emp' ? 'Use EMP' : 'Throw grenade', onPress: () => triggerAction('powerup') }
        : isBrawl
        ? {
            label: 'Radar',
            onPress: () => {
              if (!stateRef.current) return;
              stateRef.current.radarPingUntil = performance.now() + 2600;
              showBanner('Radar ping', 'Follow the marker to the next clue or airlock.', '#fde047', 1300);
            },
          }
        : null;
    return (
      <TouchControls
        buttons={buttons}
        prompt={prompt}
        moveControl={mobilePrefs.moveControl}
        swapHands={mobilePrefs.swapHands}
        docked={!overlayMode}
        axes={isBrawl ? 'both' : 'horizontal'}
        onStick={(dirs) => {
          keysRef.current['a'] = dirs.left;
          keysRef.current['d'] = dirs.right;
          keysRef.current['w'] = dirs.up;
          keysRef.current['s'] = dirs.down;
        }}
      />
    );
  };

  return (
    <div
      className={
        isTheaterFullscreen || (activeFullscreen && !isMobileDevice)
          ? 'fixed inset-0 z-40 flex flex-col justify-between bg-[#040c18] overflow-hidden mobile-game-lock'
          : isMobileInGame
          ? 'flex-1 min-h-0 flex flex-col overflow-hidden bg-[#040c18] mobile-game-lock'
          : 'space-y-3 sm:space-y-4'
      }
    >
      {/* === DEDICATED MOBILE STATUS STRIP ABOVE CANVAS (hidden when using clean mobile in-game overlay) === */}
      {dockControlsBelow && phase !== 'MENU' && phase !== 'BRIEFING' && !isMobileInGame && (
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
                      ? `${levelTag} · ${hud.exitProgress}%`
                      : selectedGameMode === 'stickman_brawl'
                      ? `CLUE ${hud.cluesFound}/${hud.cluesTotal}`
                      : `${levelTag} · ${hud.exitProgress}%`}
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

          {selectedGameMode === 'stickman_brawl' && hud.nearClueLabel && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#081529]/95 px-2.5 py-1.5 text-[11px] font-bold">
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
        className={`relative w-full select-none ${phase === 'MENU' ? (activeFullscreen ? 'overflow-y-auto p-4' : '') : 'overflow-hidden bg-[#061224] shadow-2xl'} ${
          activeFullscreen || isMobileInGame
            ? 'flex-1 min-h-0 rounded-none border-0 mobile-game-lock'
            : phase === 'PLAYING'
            ? 'aspect-[16/9] rounded-2xl border border-slate-800'
            : phase === 'MENU'
            ? ''
            : 'min-h-[460px] sm:min-h-0 sm:aspect-[16/9] rounded-2xl border border-slate-800'
        }`}
        // The whole frame stays on screen while playing
        style={!activeFullscreen && !isMobileInGame && !isTouchUI && phase !== 'MENU' ? { maxWidth: 'max(640px, calc((100dvh - 96px) * 16 / 9))', marginInline: 'auto' } : undefined}
      >
        {phase === 'PLAYING' && hud.enemyName && show.met && !entrance && (
          <div className="pointer-events-none absolute inset-x-0 top-[12%] z-20">
            <BossBar name={hud.enemyName} hp={hud.enemyHp} maxHp={hud.enemyMaxHp} phases={selectedGameMode === 'stickman_brawl' ? 2 : 3} accentHex={currentLevel?.boss?.accentHex ?? '#f43f5e'} />
          </div>
        )}
        {phase === 'PLAYING' && finishable && !entrance && <FinishPrompt name={getFinisher(activeCharacterId).name} touch={isTouchUI} />}
        {phase === 'PLAYING' && !entrance && (
          <div className="pointer-events-none absolute inset-x-0 bottom-2.5 z-20 flex flex-col items-center gap-1.5">
            <RecordWatch score={hud.score} best={bestToBeat} mode={selectedGameMode} level={selectedLevelId} />
            <SongMeter />
          </div>
        )}
        <canvas
          ref={canvasRef}
          width={isMobileDevice ? CANVAS_W : CANVAS_W * 1.5}
          height={isMobileDevice ? CANVAS_H : Math.round(CANVAS_H * 1.5)}
          onPointerDown={(e) => {
            if (phase === 'PLAYING') {
              show.skip();
              finisher.skip();
            }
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
          className={`stage-lens absolute inset-0 h-full w-full object-contain touch-none ${phase === 'BRIEFING' ? 'is-opening' : ''} ${phase === 'MENU' ? 'hidden' : 'block'}`}
        />

        {/* === MOBILE IN-GAME MINIMAL CORNER HUD (single ☰ menu button + compact stats) === */}
        {phase !== 'MENU' && phase !== 'BRIEFING' && !entrance && isMobileInGame && (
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
                    initMatchState(selectedGameMode);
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
                  All games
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
        {phase !== 'MENU' && phase !== 'BRIEFING' && !entrance && !dockControlsBelow && !isMobileInGame && (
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
                    <span>{levelTag} · EXIT {hud.exitProgress}%</span>
                    <span>MOVE {hud.finisher}%</span>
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
                    <span>{levelTag} · {hud.currentRoom}</span>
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
                  <span>{levelTag} · {hud.exitProgress}% · MOVE {hud.finisher}%</span>
                  {hud.combo > 1 && <span className="text-amber-300">{hud.combo}× COMBO</span>}
                </div>
              )}

              {(hud.effects.length > 0 || hud.storedSpecial) && (
                <div className="flex flex-wrap gap-1 pt-0.5 text-[10px] font-bold">
                  {hud.effects.map(({ kind, left }) => {
                    const { name, color, lasts } = POWER_UPS[kind];
                    return (
                      <span key={kind} style={{ color }} className={`relative inline-flex items-center gap-1 overflow-hidden rounded bg-slate-950/60 pr-1.5 ${left <= 2 ? 'animate-pulse' : ''}`}>
                        <MysticYetiIcon kind={kind} className="h-6 w-6" /> {name} {left}s
                        <span className="absolute bottom-0 left-0 h-0.5 bg-current" style={{ width: `${Math.min(100, (left / lasts) * 100)}%` }} />
                      </span>
                    );
                  })}
                  {hud.storedSpecial && (
                    <span style={{ color: POWER_UPS[hud.storedSpecial].color }} className="inline-flex items-center gap-1 rounded bg-slate-950/60 pr-1.5">
                      <MysticYetiIcon kind={hud.storedSpecial} className="h-6 w-6" /> {POWER_UPS[hud.storedSpecial].name} · Q
                    </span>
                  )}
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
                  <span className="hidden sm:inline">All games</span>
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


              {selectedGameMode === 'stickman_brawl' && hud.nearClueLabel && (
                <div className="arcade-hud border-amber-400/60 px-2.5 py-1 text-[10px] sm:text-[11px] font-bold text-amber-200">
                  {isTouchUI ? `CLUE: ${hud.nearClueLabel}` : `PRESS [E] TO ANALYZE: ${hud.nearClueLabel}`}
                </div>
              )}
            </div>
          </div>
        )}

        {/* === TRANSLUCENT TOUCH OVERLAY FOR MOBILE / FULLSCREEN === */}
        {phase === 'PLAYING' && isTouchUI && !dockControlsBelow && !entrance && renderTouchControls(true)}

        {/* === GAMISH 2D LAUNCHER & LEVEL SELECT OVERLAY === */}
        {phase === 'MENU' && (
          <LevelSelectOverlay
            gameMode={selectedGameMode}
            progressDoc={progressDoc ?? null}
            selectedLevelId={selectedLevelId}
            saveStatus={saveStatus}
            onRetrySync={onRetrySync}
            onSelectLevel={(id) => setSelectedLevelId(id)}
            onBack={() => void handleExitToLanding()}
            onPlayLevel={(lvl) => {
              setSelectedLevelId(lvl.id);
              handleStartFromMenu(lvl.id);
            }}
          />
        )}
        {phase === 'BRIEFING' && activeLevelRef.current && (
          <ArcadeBriefingOverlay
            mode={selectedGameMode}
            heroId={activeCharacterId}
            stageName={activeLevelRef.current.theme?.name ?? getMapSpec(getMapIdForTheme(activeLevelRef.current.theme?.id)).name}
            level={activeLevelRef.current}
            isTouchUI={isTouchUI}
            moveControl={mobilePrefs.moveControl}
            onControls={() => setTogglesOpen(true)}
            onStart={() => {
              if (!isMobileDevice) void enterFullscreen();
              if (stateRef.current) stateRef.current.phase = 'COUNTDOWN';
              setPhase('COUNTDOWN');
            }}
            onBack={() => {
              if (stateRef.current) stateRef.current.phase = 'MENU';
              setPhase('MENU');
            }}
          />
        )}

        {phase === 'COUNTDOWN' && activeLevelRef.current && (
          <ArcadeCountdownOverlay value={countdown as 1 | 2 | 3} levelTitle={activeLevelRef.current.title} accentHex={activeLevelRef.current.themeTintHex} />
        )}

        {/* === PAUSE OVERLAY === */}
        {phase === 'PAUSED' && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#040B16]/85 p-3 sm:p-4">
            <div className="w-full max-w-sm arcade-panel rounded-2xl p-5 sm:p-6 text-center space-y-4">
              <h3 className="title-3d-game-sm text-2xl sm:text-3xl">Paused</h3>
              <p className="text-xs font-semibold text-slate-300">
                {gameSpec.shortLabel} · {currentLevel?.title} · {getMapSpec(getMapIdForTheme(currentLevel?.theme?.id)).name}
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
                  onClick={() => initMatchState(selectedGameMode, selectedLevelId, true)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restart
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (stateRef.current) stateRef.current.phase = 'MENU';
                    setPhase('MENU');
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:text-white cursor-pointer"
                >
                  <Menu className="h-3.5 w-3.5" />
                  Levels
                </button>
                <button
                  type="button"
                  onClick={() => setTogglesOpen(true)}
                  className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-bold text-sky-200 hover:border-sky-400 cursor-pointer"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400" />
                  Controls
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
              if (nId) initMatchState(selectedGameMode, nId);
            }}
            onRetry={() => initMatchState(selectedGameMode, levelCompleteData.level.id, true)}
            onLevelSelect={() => {
              if (stateRef.current) stateRef.current.phase = 'MENU';
              setPhase('MENU');
            }}
            onChallenge={() => shareChallenge(selectedGameMode, levelCompleteData.level.id, levelCompleteData.score)}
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
              setPhase('MENU');
            }}
            onClaimSummary={handleClaim}
            onRestart={() => initMatchState(selectedGameMode, selectedLevelId, true)}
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
      {!activeFullscreen && !isMobileInGame && phase !== 'MENU' && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 arcade-hud rounded-xl px-3 py-2 text-xs text-slate-300">
          <div className="hidden md:flex flex-wrap items-center gap-2.5">
            {getControls(selectedGameMode, activeCharacterId).map(([k, what]) => <span key={k}><span className="arcade-kbd">{k}</span> {what}</span>)}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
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
