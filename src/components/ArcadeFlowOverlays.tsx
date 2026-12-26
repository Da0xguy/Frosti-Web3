import type { MoveControl } from './TouchControls';
import React from 'react';
import {
  ArrowLeft,
  SlidersHorizontal,
  Coins,
  Compass,
  Play,
  Sparkles,
  Star,
  Timer,
  X,
} from 'lucide-react';
import type { CharacterId, GameModeId, LevelConfig, PowerUp2DKind } from '../types';
import { MysticYetiIcon } from './MysticYetiIcon';
import { getControls, getHeroWeapon } from '../data/weapons';
import { getGameModeSpec } from '../data/gameCatalog';

const TUTORIAL_STORAGE_KEY = 'lofi_2d_tutorials_seen_v1';

export function loadSeenTutorials(): Set<string> {
  try {
    const raw = window.localStorage.getItem(TUTORIAL_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((v): v is string => typeof v === 'string'));
    }
  } catch {
    // ignore storage errors
  }
  return new Set();
}

export function markTutorialSeen(id: string): void {
  try {
    const current = loadSeenTutorials();
    current.add(id);
    window.localStorage.setItem(TUTORIAL_STORAGE_KEY, JSON.stringify(Array.from(current)));
  } catch {
    // ignore storage errors
  }
}

export interface TutorialPromptItem {
  id: string;
  title: string;
  hint: string;
  accentHex?: string;
}

export const POWERUP_META: Record<
  PowerUp2DKind,
  { label: string; gives: string; colorClass: string }
> = {
  shield: { label: 'Glacier Yeti', gives: 'Frost shield', colorClass: 'text-sky-200 border-sky-400/40 bg-sky-500/10' },
  rage: { label: 'Ember Yeti', gives: 'Hits harder', colorClass: 'text-orange-200 border-orange-400/40 bg-orange-500/10' },
  magnet: { label: 'Midas Yeti', gives: 'Pulls in coins', colorClass: 'text-amber-200 border-amber-400/40 bg-amber-500/10' },
  heal: { label: 'Blossom Yeti', gives: 'Restores health', colorClass: 'text-emerald-200 border-emerald-400/40 bg-emerald-500/10' },
  slow_mo: { label: 'Dream Yeti', gives: 'Slows time', colorClass: 'text-violet-200 border-violet-300/50 bg-violet-500/15' },
  mega_shot: { label: 'Storm Yeti', gives: 'Mega blast', colorClass: 'text-yellow-200 border-yellow-400/50 bg-yellow-500/15' },
  frost_blade: { label: 'Ronin Yeti', gives: 'Weapon boost', colorClass: 'text-lime-200 border-lime-300/50 bg-lime-500/15' },
  triple_shot: { label: 'Tide Yeti', gives: 'Weapon boost', colorClass: 'text-sky-200 border-sky-300/50 bg-sky-500/15' },
};

interface ArcadeBriefingOverlayProps {
  mode: GameModeId;
  stageName: string;
  level: LevelConfig;
  isTouchUI: boolean;
  moveControl: MoveControl;
  heroId?: CharacterId;
  onControls: () => void;
  onStart: () => void;
  onBack: () => void;
}

export const ArcadeBriefingOverlay: React.FC<ArcadeBriefingOverlayProps> = ({
  mode,
  stageName,
  level,
  isTouchUI,
  moveControl,
  heroId,
  onControls,
  onStart,
  onBack,
}) => {
  const weapon = getHeroWeapon(heroId);
  const uniquePowerUps = Array.from(
    new Map(level.powerUps.map((p) => [p.kind, p])).values()
  );
  const kindLabel =
    level.kind === 'boss'
      ? `Boss · Level ${level.id}`
      : level.kind === 'bonus'
      ? 'Bonus Stage'
      : level.kind === 'daily'
      ? 'Daily Challenge'
      : level.kind === 'endless'
      ? 'Endless Mode'
      : `Level ${level.id}`;

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-[#040B16]/86 backdrop-blur-sm p-2.5 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="briefing-title"
    >
      <div
        className="w-full max-w-lg arcade-panel rounded-2xl p-4 sm:p-6 space-y-3.5"
        style={{ borderColor: `${level.themeTintHex}77` }}
      >
        <div className="flex items-start justify-between gap-3 border-b border-sky-400/15 pb-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-300">
              <span style={{ color: level.themeTintHex }}>{kindLabel}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>{getGameModeSpec(mode).name}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="truncate">{stageName}</span>
            </div>
            <h3
              id="briefing-title"
              className="title-3d-game-sm text-2xl sm:text-3xl leading-tight"
            >
              {level.title}
            </h3>
          </div>
          <div className="text-right shrink-0 tabular-nums">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
              Reward
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-base font-bold text-amber-300">
              <Coins className="h-4 w-4" />+{level.reward.coins}
            </span>
          </div>
        </div>

        {/* Objective */}
        <div className="rounded-xl border border-slate-700/80 bg-[#061224]/90 p-3 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-300">
            <Compass className="h-3.5 w-3.5" />
            Objective
          </div>
          <p className="text-sm font-medium text-slate-100 leading-snug">
            {level.objective}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] font-semibold text-slate-300 tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Timer className="h-3.5 w-3.5 text-sky-400" />
              Par: {level.parTimeSec}s
            </span>
            <span className="inline-flex items-center gap-1">
              <Star className="h-3.5 w-3.5 text-amber-300" />
              Collect: {level.targetCollectibles}
            </span>
            <span className="inline-flex items-center gap-1">
              <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
              Time Limit: {level.timeLimitSec}s
            </span>
          </div>
        </div>

        {/* Newly introduced mechanic & safe practice cue */}
        {level.mechanicIntroduced && (
          <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2 space-y-0.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 block">
              New: {level.mechanicIntroduced}
            </span>
            {level.practiceSection && (
              <p className="text-[11px] font-medium text-amber-100/90 leading-snug">
                Safe practice section included at the start of this level.
              </p>
            )}
          </div>
        )}

        {/* Available Power-ups */}
        {uniquePowerUps.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Mystic yetis on this level
            </span>
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
              {uniquePowerUps.map((pu) => {
                const meta = POWERUP_META[pu.kind];
                return (
                  <div
                    key={pu.kind}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${meta.colorClass}`}
                  >
                    <MysticYetiIcon kind={pu.kind} className="-my-1 h-9 w-9 shrink-0" />
                    <span className="leading-tight">
                      {meta.label}
                      <span className="block text-[11px] font-medium opacity-80">{meta.gives}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Controls Quick Tip (non-blocking single line) */}
        <p className="text-[11px] font-medium text-slate-400">
          {isTouchUI
            ? mode === 'car_racing'
              ? `${moveControl === 'arrows' ? 'Press left or right to steer and down to brake.' : 'Push the stick left or right to steer and pull it down to brake.'} Tap Hop in the air to flip.`
              : mode === 'frostwell_quest'
              ? `Move with the ${moveControl === 'arrows' ? 'arrows' : 'stick'}. ${weapon.kind === 'blade' ? `Tap ${weapon.short} three times for a combo` : `Hold ${weapon.short} to keep firing`}, and use ${weapon.moveShort} when it glows.`
              : mode === 'stickman_run'
              ? `Swipe left or right to change lane, up to jump and down to slide. The ${moveControl === 'arrows' ? 'arrows' : 'stick'} and buttons work too.`
              : mode === 'shooting'
              ? `Fly with the ${moveControl === 'arrows' ? 'arrows' : 'stick'}. Your ship fires by itself. Tap Roll to pass through fire.`
              : mode === 'stickman_brawl'
              ? `Use the ${moveControl === 'arrows' ? 'arrows' : 'stick'} to move and climb ladders. Tap Scan near clues and Radar to locate the next objective.`
              : `Move with the ${moveControl === 'arrows' ? 'arrows' : 'stick'} and tap Jump. Use ${weapon.short}, Dive and ${weapon.moveShort} to clear the stage.`
            : getControls(mode, heroId).map(([k, what]) => `${k} ${what}`).join(' · ')}
        </p>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 text-xs sm:text-sm font-bold text-slate-200 hover:border-sky-400 hover:text-white whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Level Select
          </button>
          <button
            type="button"
            onClick={onControls}
            className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 text-xs sm:text-sm font-bold text-slate-200 hover:border-sky-400 hover:text-white whitespace-nowrap cursor-pointer sm:mr-auto"
          >
            <SlidersHorizontal className="h-4 w-4" />
            Controls
          </button>

          <button
            type="button"
            onClick={onStart}
            className="arcade-btn-primary inline-flex min-h-[48px] flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl px-7 text-sm font-bold uppercase tracking-wider whitespace-nowrap cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" />
            Start
          </button>
        </div>
      </div>
    </div>
  );
};

interface ArcadeCountdownOverlayProps {
  value: 3 | 2 | 1 | 0;
  levelTitle?: string;
  accentHex?: string;
}

export const ArcadeCountdownOverlay: React.FC<ArcadeCountdownOverlayProps> = ({
  value,
  levelTitle,
  accentHex = '#38bdf8',
}) => {
  const display = value > 0 ? String(value) : 'GO!';
  return (
    <div
      className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#040B16]/45"
      aria-live="assertive"
      aria-label={value > 0 ? `Starting in ${value}` : 'Go'}
    >
      {levelTitle && (
        <span className="mb-2 text-xs sm:text-sm font-bold uppercase tracking-widest text-slate-200 drop-shadow">
          {levelTitle}
        </span>
      )}
      <div
        key={display}
        className="font-display text-7xl sm:text-8xl md:text-9xl font-black tracking-tight transition-transform duration-150 scale-105 select-none"
        style={{
          color: value === 0 ? '#34d399' : accentHex,
          textShadow: '0 6px 28px rgba(0,0,0,0.75)',
        }}
      >
        {display}
      </div>
    </div>
  );
};

interface ArcadeTutorialPromptProps {
  prompt: TutorialPromptItem;
  onDismiss: () => void;
  compact?: boolean;
}

export const ArcadeTutorialPrompt: React.FC<ArcadeTutorialPromptProps> = ({
  prompt,
  onDismiss,
  compact = false,
}) => {
  return (
    <div
      className={`pointer-events-auto absolute left-1/2 -translate-x-1/2 z-25 w-[min(92%,420px)] rounded-xl border border-sky-400/50 bg-[#061224]/92 backdrop-blur-sm px-3.5 py-2.5 shadow-xl ${
        compact ? 'top-14' : 'top-20 sm:top-24'
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="space-y-0.5 min-w-0">
          <div
            className="text-[11px] font-bold uppercase tracking-wider"
            style={{ color: prompt.accentHex || '#38bdf8' }}
          >
            {prompt.title}
          </div>
          <p className="text-xs font-medium text-slate-100 leading-snug">
            {prompt.hint}
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss tip"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900/90 text-slate-300 hover:border-sky-400 hover:text-white cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
