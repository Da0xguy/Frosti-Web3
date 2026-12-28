import type { MoveControl } from './TouchControls';
import React from 'react';
import {
  ArrowLeft,
  SlidersHorizontal,
  Coins,
  Play,
  X,
} from 'lucide-react';
import type { CharacterId, GameModeId, LevelConfig } from '../types';
import { MysticYetiIcon } from './MysticYetiIcon';
import { getHeroWeapon } from '../data/weapons';
import { POWER_UPS } from '../data/powerUps';
import { openingLine } from '../data/story';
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
      ? `Boss level ${level.id}`
      : level.kind === 'bonus'
      ? 'Bonus Stage'
      : level.kind === 'daily'
      ? 'Daily Challenge'
      : level.kind === 'endless'
      ? 'Endless Mode'
      : `Level ${level.id}`;

  const touchTip = mode === 'car_racing'
    ? `${moveControl === 'arrows' ? 'Press left or right to steer and down to brake.' : 'Push the stick left or right to steer and pull it down to brake.'} Tap Hop in the air to flip.`
    : mode === 'frostwell_quest'
    ? `Move with the ${moveControl === 'arrows' ? 'arrows' : 'stick'}. ${weapon.kind === 'blade' ? `Tap ${weapon.short} three times for a combo` : `Hold ${weapon.short} to keep firing`}, and use ${weapon.moveShort} when it glows.`
    : mode === 'stickman_run'
    ? `Swipe left or right to change lane, up to jump and down to slide. The ${moveControl === 'arrows' ? 'arrows' : 'stick'} and buttons work too.`
    : mode === 'shooting'
    ? `Fly with the ${moveControl === 'arrows' ? 'arrows' : 'stick'}. Your ship fires by itself. Tap Roll to pass through fire.`
    : mode === 'stickman_brawl'
    ? `Use the ${moveControl === 'arrows' ? 'arrows' : 'stick'} to move and climb ladders. Each room stays locked until you find its clue. Tap Scan near it, or Radar to see where it is.`
    : `Move with the ${moveControl === 'arrows' ? 'arrows' : 'stick'} and tap Jump. Use ${weapon.short}, Dive and ${weapon.moveShort} to clear the stage.`;
  const bar = 'opening-bar absolute inset-x-0 h-[9%] bg-black';
  const side = 'inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-[#061224]/75 px-4 text-sm font-bold text-white hover:border-white whitespace-nowrap cursor-pointer';

  return (
    <div className="absolute inset-0 z-30 overflow-hidden" role="dialog" aria-modal="true" aria-labelledby="briefing-title">
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(3,8,20,0.3),rgba(3,8,20,0)_30%,rgba(3,8,20,0.55)_58%,rgba(3,8,20,0.94))] [@media(max-height:480px)]:bg-[#030814]/60" />
      <div aria-hidden="true" className={`${bar} top-0 origin-top`} />
      <div aria-hidden="true" className={`${bar} bottom-0 origin-bottom`} />
      <div className="absolute inset-0 overflow-y-auto">
        <div className="flex min-h-full flex-col items-center justify-end gap-2.5 px-4 pb-[max(1rem,4.5%)] pt-14 text-center sm:gap-3.5 [@media(max-height:480px)]:gap-2 [@media(max-height:480px)]:pt-3">
          <p className="opening-in rounded-lg bg-[#030814]/75 px-3 py-1 text-sm font-bold text-white sm:text-base">
            {getGameModeSpec(mode).name}, {kindLabel.toLowerCase()}. {stageName}
          </p>
          <h3 id="briefing-title" className="opening-in title-3d-game text-balance text-4xl leading-none sm:text-6xl [@media(max-height:480px)]:text-4xl" style={{ animationDelay: '120ms' }}>
            {level.title}
          </h3>
          <p className="opening-in max-w-xl text-balance text-base font-medium text-sky-100 [text-shadow:0_2px_10px_#030814] sm:text-lg" style={{ animationDelay: '320ms' }}>
            {openingLine(level, mode)}
          </p>
          <div className="opening-in flex max-w-2xl flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-sm font-bold text-white" style={{ animationDelay: '520ms' }}>
            <span>{level.objective}</span>
            <span className="inline-flex items-center gap-1 tabular-nums text-amber-300"><Coins className="h-4 w-4" aria-hidden="true" />+{level.reward.coins}</span>
          </div>
          {level.mechanicIntroduced && <p className="opening-in text-sm font-bold text-amber-200 [@media(max-height:480px)]:hidden" style={{ animationDelay: '600ms' }}>New here: {level.mechanicIntroduced}</p>}
          {uniquePowerUps.length > 0 && (
            <ul className="opening-in hidden flex-wrap justify-center gap-x-4 gap-y-1 sm:flex [@media(max-height:480px)]:hidden" style={{ animationDelay: '600ms' }}>
              {uniquePowerUps.map(({ kind }) => (
                <li key={kind} className="inline-flex items-center gap-1 text-sm font-bold" style={{ color: POWER_UPS[kind].color }} title={POWER_UPS[kind].gives}>
                  <MysticYetiIcon kind={kind} className="h-9 w-9 shrink-0" />
                  {POWER_UPS[kind].name}
                </li>
              ))}
            </ul>
          )}
          {isTouchUI && Number(level.id) <= 3 && <p className="opening-in max-w-xl text-sm text-slate-200" style={{ animationDelay: '640ms' }}>{touchTip}</p>}
          <div className="opening-in flex w-full flex-wrap items-center justify-center gap-2.5" style={{ animationDelay: '700ms' }}>
            <button type="button" onClick={onBack} className={side}><ArrowLeft className="h-4 w-4" /> Levels</button>
            <button type="button" autoFocus onClick={onStart} className="arcade-btn-primary inline-flex min-h-[54px] min-w-[11rem] items-center justify-center gap-2 rounded-xl px-8 text-lg font-bold cursor-pointer">
              <Play className="h-5 w-5 fill-current" /> Start
            </button>
            <button type="button" onClick={onControls} className={side}><SlidersHorizontal className="h-4 w-4" /> Controls</button>
          </div>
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
