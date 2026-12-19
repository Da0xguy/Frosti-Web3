import React from 'react';
import {
  ArrowRight,
  Award,
  Coins,
  Grid2x2,
  RotateCcw,
  Star,
  Trophy,
} from 'lucide-react';
import type { LevelConfig, SaveSyncStatus } from '../types';
import { SaveStatusBadge } from './SaveStatusBadge';

interface LevelCompleteOverlayProps {
  level: LevelConfig;
  score: number;
  timeSec: number;
  stars: number;
  coinsEarned: number;
  hpPct: number;
  collectiblesFound: number;
  collectiblesTotal: number;
  unlockedNextLabel?: string | null;
  hasNextLevel: boolean;
  saveStatus: SaveSyncStatus;
  onRetrySync?: () => void;
  onNextLevel: () => void;
  onRetry: () => void;
  onLevelSelect: () => void;
}

export const LevelCompleteOverlay: React.FC<LevelCompleteOverlayProps> = ({
  level,
  score,
  timeSec,
  stars,
  coinsEarned,
  hpPct,
  collectiblesFound,
  collectiblesTotal,
  unlockedNextLabel,
  hasNextLevel,
  saveStatus,
  onRetrySync,
  onNextLevel,
  onRetry,
  onLevelSelect,
}) => {
  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-[#040B16]/88 p-2.5 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Level Complete"
    >
      <div
        className="w-full max-w-md arcade-panel p-4 sm:p-6 space-y-3.5 text-center"
        style={{ borderColor: `${level.themeTintHex}88` }}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-950"
            style={{ backgroundColor: level.themeTintHex }}
          >
            <Trophy className="h-3 w-3" />
            {level.kind === 'boss'
              ? `Boss Defeated · L${level.id}`
              : level.kind === 'bonus'
              ? 'Bonus Complete'
              : level.kind === 'daily'
              ? 'Daily Complete'
              : `Level ${level.id} Clear`}
          </span>
          <SaveStatusBadge status={saveStatus} onRetry={onRetrySync} />
        </div>

        <div>
          <h3 className="title-3d-game-sm text-2xl sm:text-3xl leading-tight">
            {level.title}
          </h3>
          <div className="mt-2 flex items-center justify-center gap-2">
            {[1, 2, 3].map((s) => (
              <Star
                key={s}
                className={`h-8 w-8 sm:h-10 sm:w-10 transition-transform ${
                  stars >= s
                    ? 'fill-amber-400 text-amber-300 drop-shadow-[0_0_12px_rgba(251,191,36,0.65)] scale-105'
                    : 'text-slate-700'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 tabular-nums">
          <div className="rounded-xl border border-slate-700 bg-slate-950/80 p-2">
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Score</span>
            <span className="font-mono text-base sm:text-lg font-bold text-sky-300">
              {score.toLocaleString()}
            </span>
          </div>
          <div className="rounded-xl border border-slate-700 bg-slate-950/80 p-2">
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Time</span>
            <span className="font-mono text-base sm:text-lg font-bold text-white">
              {Math.round(timeSec)}s
            </span>
          </div>
          <div className="rounded-xl border border-slate-700 bg-slate-950/80 p-2">
            <span className="text-[10px] font-bold uppercase text-slate-400 block">HP Left</span>
            <span className="font-mono text-base sm:text-lg font-bold text-emerald-300">
              {Math.round(hpPct)}%
            </span>
          </div>
          <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-2">
            <span className="text-[10px] font-bold uppercase text-amber-200 inline-flex items-center gap-0.5">
              <Coins className="h-3 w-3" /> Coins
            </span>
            <span className="font-mono text-base sm:text-lg font-bold text-amber-300 block">
              +{coinsEarned}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold text-slate-300">
          <span>
            Collectibles: <strong className="text-cyan-300">{collectiblesFound}/{collectiblesTotal}</strong>
          </span>
          {level.reward.label && (
            <span className="inline-flex items-center gap-1 rounded border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-amber-200">
              <Award className="h-3 w-3" />
              {level.reward.label}
            </span>
          )}
          {unlockedNextLabel && (
            <span className="rounded border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-emerald-200">
              Unlocked: {unlockedNextLabel}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {hasNextLevel && (
            <button
              type="button"
              onClick={onNextLevel}
              className="arcade-btn-primary inline-flex min-h-[46px] flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl px-5 text-sm whitespace-nowrap cursor-pointer"
            >
              Next Level
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-[46px] flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl border border-slate-600 bg-slate-800 px-4 text-xs sm:text-sm font-bold text-white hover:border-sky-400 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            Retry
          </button>
          <button
            type="button"
            onClick={onLevelSelect}
            className="inline-flex min-h-[46px] w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-sky-400/45 bg-sky-500/15 px-4 text-xs sm:text-sm font-bold text-sky-200 hover:bg-sky-500/25 whitespace-nowrap cursor-pointer"
          >
            <Grid2x2 className="h-4 w-4" />
            Level Select
          </button>
        </div>
      </div>
    </div>
  );
};
