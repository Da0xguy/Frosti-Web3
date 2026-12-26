import React from 'react';
import {
  Droplets,
  Gem,
  HeartCrack,
  Home,
  RotateCcw,
  Share2,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import type { RunSummary } from '../types';
import { getGameModeSpec, getMapSpec } from '../data/gameCatalog';

import { RecordLine, RunRewards } from './RunRewards';
import { SaveStatusBadge } from './SaveStatusBadge';
import type { SaveSyncStatus } from '../types';

interface ArenaGameOverOverlayProps {
  summary: RunSummary;
  lifeDepleted: boolean;
  claimStatus: 'idle' | 'claiming' | 'claimed';
  levelLabel?: string;
  checkpointLabel?: string | null;
  saveStatus?: SaveSyncStatus;
  onRetrySync?: () => void;
  onLevelSelect?: () => void;
  onRespawnCheckpoint?: () => void;
  onClaimSummary: () => void;
  onRestart: () => void;
  onReturnToMenu: () => void;
  onReturnHome?: () => void;
  onShare: () => void;
}

export const ArenaGameOverOverlay: React.FC<ArenaGameOverOverlayProps> = ({
  summary,
  lifeDepleted,
  claimStatus,
  levelLabel,
  checkpointLabel,
  saveStatus,
  onRetrySync,
  onLevelSelect,
  onRespawnCheckpoint,
  onClaimSummary,
  onRestart,
  onReturnToMenu,
  onReturnHome,
  onShare,
}) => {
  const gameSpec = getGameModeSpec(summary.gameMode);
  const mapSpec = getMapSpec(summary.mapId);
  const isWinner = !lifeDepleted && summary.rank === 1;

  return (
    <div
      className="absolute inset-0 z-30 flex bg-[#040c1a]/88 p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="arena-gameover-title"
    >
      <div
        className={`m-auto grid w-full max-w-3xl grid-cols-[minmax(0,1fr)] items-center gap-4 rounded-2xl arcade-panel p-4 sm:grid-cols-[1.15fr_1fr] sm:p-5 ${
          lifeDepleted ? '!border-rose-500/60' : ''
        }`}
      >
        <div className="min-w-0 space-y-3.5">
        {/* Header & Final Score Hero */}
        <div className="flex items-start justify-between gap-4 border-b border-sky-500/20 pb-3.5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              {lifeDepleted ? (
                <span className="inline-flex items-center gap-1 text-rose-300">
                  <HeartCrack className="h-3.5 w-3.5" />
                  KO · 0 HP
                </span>
              ) : isWinner ? (
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Trophy className="h-3.5 w-3.5" />
                  {summary.gameMode === 'frostwell_quest' ? 'Quest Complete' : '#1 Victory'}
                </span>
              ) : null}
              <span className="text-sky-300">
                {gameSpec.shortLabel}
                {levelLabel ? ` · ${levelLabel}` : ''} · {mapSpec.name} · #{summary.rank}
              </span>
            </div>

            <h3
              id="arena-gameover-title"
              className="title-3d-game-sm text-3xl sm:text-4xl leading-none pt-0.5"
            >
              {lifeDepleted
                ? summary.gameMode === 'frostwell_quest'
                  ? 'Quest Failed'
                  : 'Game Over'
                : isWinner
                ? summary.gameMode === 'frostwell_quest'
                  ? 'Quest Complete!'
                  : 'Victory!'
                : 'Run Complete'}
            </h3>
            {saveStatus && (
              <div className="pt-1">
                <SaveStatusBadge status={saveStatus} onRetry={onRetrySync} />
              </div>
            )}
          </div>

          <div className="text-right tabular-nums">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Score
            </span>
            <span className="font-mono text-2xl sm:text-3xl font-bold text-sky-300 inline-flex items-center gap-1.5">
              <Sparkles className="h-5 w-5 text-amber-300" />
              {summary.score.toLocaleString()}
            </span>
          </div>
        </div>

        <RecordLine />

        {/* Highlighted Final Score & Well Drops Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
          <div className="rounded-xl border border-cyan-400/35 bg-cyan-500/10 p-2.5">
            <span className="text-[11px] font-semibold text-cyan-200 inline-flex items-center gap-1">
              <Droplets className="h-3.5 w-3.5 text-cyan-400" />
              Drops
            </span>
            <span className="font-mono text-xl font-bold text-cyan-300 block">
              +{summary.wellDrops}
            </span>
          </div>

          <div className="rounded-xl border border-slate-700/80 bg-[#081529] p-2.5">
            <span className="text-[11px] font-semibold text-slate-400 inline-flex items-center gap-1">
              <Gem className="h-3.5 w-3.5 text-sky-400" />
              Gems
            </span>
            <span className="font-mono text-xl font-bold text-sky-300 block">
              +{summary.frostGems}
            </span>
          </div>

          <div className="rounded-xl border border-slate-700/80 bg-[#081529] p-2.5">
            <span className="text-[11px] font-semibold text-slate-400 block">Goals</span>
            <span className="font-mono text-xl font-bold text-emerald-300 block">
              {summary.tasksDone}/3
            </span>
          </div>

          <div className="rounded-xl border border-slate-700/80 bg-[#081529] p-2.5">
            <span className="text-[11px] font-semibold text-slate-400 block">
              {summary.extraStatLabel || 'Time'}
            </span>
            <span className="font-mono text-lg font-bold text-white block">
              {summary.extraStatValue || `${summary.survivalSeconds}s`}
            </span>
          </div>
        </div>

        {/* Primary Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {onRespawnCheckpoint && checkpointLabel && (
            <button
              type="button"
              onClick={onRespawnCheckpoint}
              className="arcade-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              {checkpointLabel}
            </button>
          )}

          <button
            type="button"
            onClick={onRestart}
            className={`${
              onRespawnCheckpoint && checkpointLabel
                ? 'inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-amber-400/50 bg-amber-500/15 px-4 py-2 text-sm font-bold text-amber-200 hover:bg-amber-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
                : 'arcade-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer'
            }`}
          >
            <RotateCcw className="h-4 w-4" />
            {levelLabel ? 'Retry' : 'Play Again'}
          </button>

          {onLevelSelect && (
            <button
              type="button"
              onClick={onLevelSelect}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-sky-400/50 bg-sky-500/15 px-4 py-2 text-sm font-semibold text-sky-200 hover:bg-sky-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Level Select
            </button>
          )}

          <button
            type="button"
            onClick={onReturnToMenu}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-600 bg-slate-800/90 px-4 py-2 text-sm font-semibold text-white hover:border-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Modes
          </button>

          {onReturnHome && (
            <button
              type="button"
              onClick={onReturnHome}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-semibold text-slate-200 hover:border-sky-400 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Home className="h-4 w-4 text-sky-400" />
              Home
            </button>
          )}

          <button
            type="button"
            onClick={onClaimSummary}
            disabled={claimStatus !== 'idle'}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-cyan-400/45 bg-cyan-500/15 px-3 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Zap className="h-3.5 w-3.5" />
            {claimStatus === 'idle'
              ? 'Save Run'
              : claimStatus === 'claiming'
              ? 'Saving...'
              : 'Saved'}
          </button>

          <button
            type="button"
            onClick={onShare}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white hover:border-slate-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Share2 className="h-3.5 w-3.5" />
            Share
          </button>
        </div>
        </div>
        <RunRewards />
      </div>
    </div>
  );
};
