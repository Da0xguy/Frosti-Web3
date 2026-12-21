import React, { useMemo } from 'react';
import {
  Calendar,
  ChevronLeft,
  Crown,
  Flame,
  Heart,
  Infinity as InfinityIcon,
  Lock,
  Magnet,
  Play,
  Shield,
  Skull,
  Sparkles,
  Star,
  Timer,
  Zap,
} from 'lucide-react';
import type {
  GameModeId,
  LevelConfig,
  LevelId,
  PlayerProgressDoc,
  PowerUp2DKind,
  SaveSyncStatus,
} from '../types';
import {
  GAME_KEY_LABELS,
  getLevelsForGame,
  isLevelUnlocked,
  toProgressionGameKey,
} from '../data/levelConfigs';
import { SaveStatusBadge } from './SaveStatusBadge';

interface LevelSelectOverlayProps {
  gameMode: GameModeId;
  stageLabel?: string;
  selectedLevelId: LevelId;
  onSelectLevel: (levelId: LevelId) => void;
  onPlayLevel: (level: LevelConfig) => void;
  onBack: () => void;
  progressDoc: PlayerProgressDoc | null;
  saveStatus: SaveSyncStatus;
  onRetrySync?: () => void;
}

const PU_META: Record<PowerUp2DKind, { label: string; color: string; Icon: React.FC<{ className?: string }> }> = {
  shield: { label: 'Shield', color: 'text-cyan-300 border-cyan-400/40 bg-cyan-500/15', Icon: Shield },
  rage: { label: 'Rage', color: 'text-rose-300 border-rose-400/40 bg-rose-500/15', Icon: Flame },
  magnet: { label: 'Magnet', color: 'text-purple-300 border-purple-400/40 bg-purple-500/15', Icon: Magnet },
  heal: { label: 'Heal', color: 'text-emerald-300 border-emerald-400/40 bg-emerald-500/15', Icon: Heart },
  slow_mo: { label: 'Slow-Mo', color: 'text-cyan-200 border-cyan-400/40 bg-cyan-500/15', Icon: Timer },
  mega_shot: { label: 'Mega-Shot', color: 'text-amber-200 border-amber-400/40 bg-amber-500/15', Icon: Zap },
};

export const LevelSelectOverlay: React.FC<LevelSelectOverlayProps> = ({
  gameMode,
  stageLabel,
  selectedLevelId,
  onSelectLevel,
  onPlayLevel,
  onBack,
  progressDoc,
  saveStatus,
  onRetrySync,
}) => {
  const gameKey = toProgressionGameKey(gameMode);
  const allLevels = useMemo(() => getLevelsForGame(gameKey), [gameKey]);
  const regularLevels = useMemo(() => allLevels.filter((l) => l.kind === 'regular' || l.kind === 'boss'), [allLevels]);
  const specialLevels = useMemo(
    () => allLevels.filter((l) => l.kind === 'bonus' || l.kind === 'endless' || l.kind === 'daily'),
    [allLevels]
  );

  const selectedLevel =
    allLevels.find((l) => l.id === selectedLevelId) || regularLevels[0];
  const selectedUnlocked = isLevelUnlocked(progressDoc, gameKey, selectedLevel.id);
  const gameProgress = progressDoc?.progress?.[gameKey];

  const totalStarsEarned = useMemo(() => {
    let sum = 0;
    for (let i = 1; i <= 10; i += 1) {
      sum += Math.min(3, gameProgress?.levels?.[String(i)]?.stars || 0);
    }
    return sum;
  }, [gameProgress]);

  return (
    <div
      className="absolute inset-0 z-30 flex items-start justify-center bg-[#040B16]/90 p-2 sm:p-4 overflow-y-auto overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label="Level select"
    >
      <div className="w-full max-w-4xl arcade-panel p-3 sm:p-5 space-y-3 my-auto">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-400/20 pb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900 px-2.5 text-xs font-bold text-slate-200 hover:border-sky-400 cursor-pointer shrink-0"
              aria-label="Back to stage selection"
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden sm:inline ml-1">Back</span>
            </button>
            <div className="min-w-0">
              <h2 className="title-3d-game-sm text-lg sm:text-2xl leading-none truncate">
                {GAME_KEY_LABELS[gameKey]}
              </h2>
              <p className="text-[11px] font-semibold text-sky-300/90 truncate mt-0.5">
                {stageLabel ? `${stageLabel} · ` : ''}Select Level ·{' '}
                <span className="text-amber-300">{totalStarsEarned}/30 ★</span>
              </p>
            </div>
          </div>

          <SaveStatusBadge status={saveStatus} onRetry={onRetrySync} />
        </div>

        {/* Regular Levels 1..10 Grid */}
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {regularLevels.map((lvl) => {
            const unlocked = isLevelUnlocked(progressDoc, gameKey, lvl.id);
            const rec = gameProgress?.levels?.[lvl.id];
            const isSel = selectedLevel.id === lvl.id;
            const isBoss = lvl.kind === 'boss';

            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => onSelectLevel(lvl.id)}
                className={`relative flex min-h-[54px] sm:min-h-[68px] flex-col items-center justify-center rounded-xl border-2 p-1.5 transition-all cursor-pointer ${
                  isSel
                    ? isBoss
                      ? 'border-amber-400 bg-amber-500/20 shadow-[0_0_16px_rgba(251,191,36,0.35)]'
                      : 'border-sky-400 bg-sky-500/20 shadow-[0_0_16px_rgba(56,189,248,0.3)]'
                    : unlocked
                    ? isBoss
                      ? 'border-amber-500/45 bg-slate-900/90 hover:border-amber-400'
                      : 'border-slate-700 bg-slate-900/85 hover:border-sky-400/70'
                    : 'border-slate-800 bg-slate-950/75 opacity-60'
                }`}
              >
                {isBoss && (
                  <Skull
                    className={`absolute right-1 top-1 h-3 w-3 ${
                      lvl.id === '10' ? 'text-rose-400' : 'text-amber-400'
                    }`}
                  />
                )}
                {!unlocked ? (
                  <Lock className="h-4 w-4 text-slate-500" />
                ) : (
                  <span className="font-display text-base sm:text-xl leading-none text-white">
                    {lvl.id}
                  </span>
                )}
                <div className="mt-1 flex items-center gap-0.5">
                  {[1, 2, 3].map((s) => (
                    <Star
                      key={s}
                      className={`h-2.5 w-2.5 sm:h-3 sm:w-3 ${
                        rec && rec.stars >= s
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-700'
                      }`}
                    />
                  ))}
                </div>
                {rec && (
                  <span className="hidden sm:block text-[9px] font-mono text-sky-300/90 leading-none mt-0.5">
                    {rec.bestScore.toLocaleString()}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Special Levels Strip (Bonus 1-3, Endless, Daily) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {specialLevels.map((lvl) => {
            const unlocked = isLevelUnlocked(progressDoc, gameKey, lvl.id);
            const rec = gameProgress?.levels?.[lvl.id];
            const isSel = selectedLevel.id === lvl.id;
            const Icon =
              lvl.kind === 'bonus'
                ? Sparkles
                : lvl.kind === 'endless'
                ? InfinityIcon
                : Calendar;
            const label =
              lvl.id === 'bonus_1'
                ? 'Bonus I (L3)'
                : lvl.id === 'bonus_2'
                ? 'Bonus II (L6)'
                : lvl.id === 'bonus_3'
                ? 'Bonus III (L9)'
                : lvl.id === 'endless'
                ? 'Endless (L10)'
                : 'Daily Run';

            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => onSelectLevel(lvl.id)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  isSel
                    ? 'border-white bg-slate-800 text-white shadow-[0_0_16px_rgba(255,255,255,0.18)]'
                    : unlocked
                    ? 'border-slate-700 bg-slate-900/90 text-slate-200 hover:border-sky-400'
                    : 'border-slate-800 bg-slate-950/75 text-slate-500 opacity-65'
                }`}
                style={{
                  borderColor: isSel ? lvl.themeTintHex : undefined,
                }}
              >
                {unlocked ? (
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>{label}</span>
                {rec && (
                  <span className="font-mono text-[10px] text-amber-300">{rec.stars}★</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Selected Level Details + Strategic Power-Up Preview + Sticky Play Button */}
        <div
          className="sticky bottom-0 -mx-3 px-3 pt-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:static sm:mx-0 sm:px-3.5 sm:py-3 rounded-xl border bg-[#071528]/95 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
          style={{ borderColor: `${selectedLevel.themeTintHex}66` }}
        >
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-950"
                style={{ backgroundColor: selectedLevel.themeTintHex }}
              >
                {selectedLevel.kind === 'boss'
                  ? 'Boss Level'
                  : selectedLevel.kind === 'bonus'
                  ? 'Bonus · No Penalty'
                  : selectedLevel.kind === 'endless'
                  ? 'Endless'
                  : selectedLevel.kind === 'daily'
                  ? 'Daily Seed'
                  : `Level ${selectedLevel.id}`}
              </span>
              <span className="font-display text-base sm:text-lg text-white truncate">
                {selectedLevel.title}
              </span>
              {selectedLevel.theme?.name && (
                <span className="rounded border border-sky-400/35 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200">
                  {selectedLevel.theme.name}
                </span>
              )}
              {selectedLevel.difficultyRating && (
                <span className="rounded border border-slate-600 bg-slate-800/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                  Diff {selectedLevel.difficultyRating}
                </span>
              )}
              {selectedLevel.reward.label && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300">
                  <Crown className="h-3 w-3" />
                  {selectedLevel.reward.label}
                </span>
              )}
            </div>
            <p className="text-[11px] font-medium text-slate-200 line-clamp-1">
              {selectedLevel.objective}
            </p>
            {(selectedLevel.mechanicLabel || selectedLevel.introTip) && (
              <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                {selectedLevel.objectiveType && (
                  <span className="rounded border border-indigo-400/35 bg-indigo-500/15 px-1.5 py-0.5 font-bold uppercase tracking-wide text-indigo-200">
                    {selectedLevel.objectiveType.replace(/_/g, ' ')}
                  </span>
                )}
                {selectedLevel.mechanicLabel && (
                  <span className="rounded border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 font-bold text-emerald-200">
                    Mechanic: {selectedLevel.mechanicLabel}
                  </span>
                )}
                {selectedLevel.introTip && (
                  <span className="text-slate-400 line-clamp-1">{selectedLevel.introTip}</span>
                )}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              {(selectedLevel.powerUps2D ?? selectedLevel.powerUps).map((pu) => {
                const meta = PU_META[pu.kind];
                const PuIcon = meta.Icon;
                return (
                  <span
                    key={pu.id}
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold ${meta.color}`}
                    title={pu.zoneLabel}
                  >
                    <PuIcon className="h-2.5 w-2.5" />
                    {meta.label}
                    {pu.riskySidePath ? ' (Side)' : ''}
                  </span>
                );
              })}
              <span className="text-[10px] font-mono text-amber-300">
                +{selectedLevel.reward.coins} Coins
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={!selectedUnlocked}
            onClick={() => onPlayLevel(selectedLevel)}
            className="arcade-btn-primary inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl px-6 text-sm uppercase tracking-wider disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {selectedUnlocked ? (
              <>
                <Play className="h-4 w-4 fill-current" />
                {selectedLevel.kind === 'regular' || selectedLevel.kind === 'boss'
                  ? `Play Level ${selectedLevel.id}`
                  : `Play ${selectedLevel.kind === 'daily' ? 'Daily' : selectedLevel.kind === 'endless' ? 'Endless' : 'Bonus'}`}
              </>
            ) : (
              <>
                <Lock className="h-4 w-4" />
                Clear Level {selectedLevel.unlockRequirement?.level || 1} First
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
