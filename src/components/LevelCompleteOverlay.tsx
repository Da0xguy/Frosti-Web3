import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Coins,
  Grid2x2,
  RotateCcw,
  Star,
  Swords,
  Trophy,
} from 'lucide-react';
import type { LevelConfig, SaveSyncStatus } from '../types';
import { SONG_TOTAL, countSongs, endingDue, isLastBoss, songFor, songsBack } from '../data/songs';
import { useJourney } from '../lib/journeyContext';
import { EndingScene } from './EndingScene';
import { nextStarHint } from '../data/levelConfigs';
import { CountUp, RecordLine, RunRewards } from './RunRewards';
import { SaveStatusBadge } from './SaveStatusBadge';

const CONFETTI = ['#38bdf8', '#fbbf24', '#fb7185', '#34d399', '#f0f9ff'];

const Confetti: React.FC<{ amount: number }> = ({ amount }) => {
  const bits = useMemo(
    () => Array.from({ length: amount }, (_, i) => ({
      left: `${Math.random() * 100}%`,
      background: CONFETTI[i % CONFETTI.length],
      animationDelay: `${Math.random() * 0.9}s`,
      '--drift': `${(Math.random() - 0.5) * 160}px`,
      '--turn': `${(Math.random() - 0.5) * 1400}deg`,
    })),
    [amount]
  );
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
      {bits.map((style, i) => <span key={i} className="confetti" style={style as React.CSSProperties} />)}
    </div>
  );
};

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
  onChallenge: () => void;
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
  onChallenge,
}) => {
  const hint = nextStarHint(level, { stars, coins: collectiblesFound });
  const { doc } = useJourney();
  const song = level.kind === 'boss' ? songFor(level.game, level.id) : null;
  const songs = songsBack(doc, song ? level : undefined);
  const [ending, setEnding] = useState(() => song !== null && endingDue(songs, level.id));
  if (ending) return <EndingScene songs={songs} closeLabel="See results" onClose={() => setEnding(false)} />;
  return (
    <div
      className="absolute inset-0 z-30 flex bg-[#040B16]/88 p-2.5 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Level Complete"
    >
      <Confetti amount={14 + stars * 18} />
      <div
        className="relative m-auto grid w-full max-w-3xl grid-cols-[minmax(0,1fr)] items-center gap-4 arcade-panel rounded-2xl p-4 text-center sm:grid-cols-[1.15fr_1fr] sm:p-5"
        style={{ borderColor: `${level.themeTintHex}88` }}
      >
        <div className="min-w-0 space-y-3">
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
                className={`${s === 2 ? 'h-12 w-12 sm:h-14 sm:w-14' : 'h-9 w-9 sm:h-11 sm:w-11'} ${
                  stars >= s ? 'star-pop fill-amber-400 text-amber-300' : 'text-slate-600'
                }`}
                style={{ animationDelay: `${0.15 + s * 0.22}s` }}
              />
            ))}
          </div>
          {song && (
            <p className="mt-1.5 text-sm font-semibold text-emerald-200">
              “{song}” is home. {countSongs(songs)} of {SONG_TOTAL} songs are back.
              {isLastBoss(level.id) && (
                <button type="button" onClick={() => setEnding(true)} className="ml-1 min-h-[32px] px-1 font-bold text-white underline underline-offset-4 cursor-pointer">Watch the ending</button>
              )}
            </p>
          )}
          {hint && <p className="mt-1.5 text-sm font-semibold text-amber-200">{hint}</p>}
          <RecordLine />
        </div>

        <div className="grid grid-cols-4 gap-1.5 tabular-nums">
          <div className="rounded-xl border border-slate-700 bg-slate-950/80 p-2">
            <span className="text-xs font-semibold text-slate-300 block">Score</span>
            <span className="font-mono text-base sm:text-lg font-bold text-sky-300">
              <CountUp value={score} />
            </span>
          </div>
          <div className="rounded-xl border border-slate-700 bg-slate-950/80 p-2">
            <span className="text-xs font-semibold text-slate-300 block">Time</span>
            <span className="font-mono text-base sm:text-lg font-bold text-white">
              {Math.round(timeSec)}s
            </span>
          </div>
          <div className="rounded-xl border border-slate-700 bg-slate-950/80 p-2">
            <span className="text-xs font-semibold text-slate-300 block">Health</span>
            <span className="font-mono text-base sm:text-lg font-bold text-emerald-300">
              {Math.round(hpPct)}%
            </span>
          </div>
          <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-2">
            <span className="text-xs font-semibold text-amber-200 inline-flex items-center gap-0.5">
              <Coins className="h-3 w-3" /> Coins
            </span>
            <span className="font-mono text-base sm:text-lg font-bold text-amber-300 block">
              +{coinsEarned}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold text-slate-300">
          <span>
            Collectibles: <strong className="text-cyan-300">{collectiblesFound}</strong> of {collectiblesTotal} goal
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
              className="arcade-btn-primary inline-flex min-h-[46px] flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl px-5 text-sm font-bold whitespace-nowrap cursor-pointer"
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
            className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-600 bg-slate-800 px-4 text-xs sm:text-sm font-bold text-white hover:border-sky-400 whitespace-nowrap cursor-pointer"
          >
            <Grid2x2 className="h-4 w-4" />
            Levels
          </button>
          <button
            type="button"
            onClick={onChallenge}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-amber-300/60 bg-amber-400/15 px-4 text-sm font-bold text-amber-100 hover:bg-amber-400/25 whitespace-nowrap cursor-pointer"
          >
            <Swords className="h-4 w-4" />
            Challenge a friend
          </button>
        </div>
        </div>
        <RunRewards />
      </div>
    </div>
  );
};
