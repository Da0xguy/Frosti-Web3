import { REGULAR_LEVELS } from '../data/levelCount';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  Infinity as InfinityIcon,
  Lock,
  Play,
  Skull,
  Sparkles,
  Star,
} from 'lucide-react';
import type {
  GameModeId,
  LevelConfig,
  LevelId,
  PlayerProgressDoc,
  SaveSyncStatus,
} from '../types';
import {
  GAME_KEY_LABELS,
  getLevelsForGame,
  isLevelUnlocked,
  toProgressionGameKey,
} from '../data/levelConfigs';
import { LEVEL_THEMES } from '../data/levelThemesAndVariety';
import { drawStageBackdrop } from '../lib/stageBackdrops';
import { SaveStatusBadge } from './SaveStatusBadge';
import { useCanvasLoop } from './useCanvasLoop';

interface LevelSelectOverlayProps {
  gameMode: GameModeId;
  selectedLevelId: LevelId;
  onSelectLevel: (levelId: LevelId) => void;
  onPlayLevel: (level: LevelConfig) => void;
  onBack: () => void;
  progressDoc: PlayerProgressDoc | null;
  saveStatus: SaveSyncStatus;
  onRetrySync?: () => void;
}

/** Trail stops, as a share of the map's width and height. */
const TRAIL = [
  [6, 74], [15.5, 50], [25.5, 68], [35.5, 40], [45.5, 60],
  [55, 32], [64.5, 56], [74, 34], [84, 58], [94, 30],
] as const;

const trailPath = (count: number): string =>
  TRAIL.slice(0, count).reduce((path, [x, y], i) => {
    if (i === 0) return `M${x} ${y}`;
    const [px, py] = TRAIL[i - 1];
    const mid = (px + x) / 2;
    return `${path}C${mid} ${py} ${mid} ${y} ${x} ${y}`;
  }, '');

const CHAPTER_SIZE = TRAIL.length;
const CHAPTERS = ['First Frost', 'Deep Winter', 'Storm Peak'];
const chapterOf = (id: LevelId): number | null => (Number(id) ? Math.floor((Number(id) - 1) / CHAPTER_SIZE) : null);

const TIERS = ['Easy', 'Easy', 'Medium', 'Medium', 'Hard', 'Hard', 'Tough', 'Tough', 'Brutal', 'Brutal'];

export const LevelSelectOverlay: React.FC<LevelSelectOverlayProps> = ({
  gameMode,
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
  const theme = selectedLevel.theme ?? LEVEL_THEMES.dawn_village;
  const specLevel = selectedLevel.specLevel ?? 1;
  const tier = Math.ceil((specLevel / REGULAR_LEVELS) * TIERS.length);
  const [chapter, setChapter] = useState(() => chapterOf(selectedLevel.id) ?? 0);
  // Follow the selection when it moves on to the next level
  useEffect(() => {
    const at = chapterOf(selectedLevel.id);
    if (at !== null) setChapter(at);
  }, [selectedLevel.id]);
  const starsOf = (l: LevelConfig) => Math.min(3, gameProgress?.levels?.[l.id]?.stars ?? 0);
  const chapterLevels = regularLevels.slice(chapter * CHAPTER_SIZE, (chapter + 1) * CHAPTER_SIZE);
  const openStops = chapterLevels.filter((l) => isLevelUnlocked(progressDoc, gameKey, l.id)).length;
  const sceneRef = useCanvasLoop((ctx, w, h, time) => {
    const k = h / 560;
    ctx.scale(k, k);
    drawStageBackdrop(ctx, theme, 400 + specLevel * 700 + time * 14, w / k, 560, 530, time);
  });

  const totalStarsEarned = regularLevels.reduce((sum, l) => sum + starsOf(l), 0);

  return (
    <div
      className="relative z-10 mx-auto w-full max-w-5xl"
      role="region"
      aria-label="Level select"
    >
      <div className="space-y-4">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900 px-2.5 text-xs font-bold text-slate-200 hover:border-sky-400 cursor-pointer shrink-0"
              aria-label="All games"
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="ml-1 text-sm">All games</span>
            </button>
            <div className="min-w-0">
              <h2 className="title-3d-game-sm text-lg sm:text-2xl leading-none truncate">
                {GAME_KEY_LABELS[gameKey]}
              </h2>
              <p className="mt-1 text-sm font-semibold tabular-nums text-amber-300">{totalStarsEarned} of {REGULAR_LEVELS * 3} stars</p>
            </div>
          </div>

          {/* Only worth a mention when something needs doing */}
          {saveStatus !== 'saved' && saveStatus !== 'saving' && <SaveStatusBadge status={saveStatus} onRetry={onRetrySync} />}
        </div>

        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Chapters">
          {CHAPTERS.map((name, c) => {
            const levels = regularLevels.slice(c * CHAPTER_SIZE, (c + 1) * CHAPTER_SIZE);
            const open = isLevelUnlocked(progressDoc, gameKey, levels[0].id);
            const active = c === chapter;
            return (
              <button
                key={name}
                type="button"
                aria-pressed={active}
                onClick={() => setChapter(c)}
                className={`flex min-h-[48px] min-w-0 cursor-pointer flex-col justify-center rounded-xl border-2 px-2.5 py-1 text-left transition-colors sm:px-3.5 ${
                  active ? 'border-white bg-sky-500/25' : 'border-slate-700 bg-slate-900/80 hover:border-sky-400'
                }`}
              >
                <span className="w-full truncate font-display text-[13px] leading-tight text-white sm:text-base">{name}</span>
                <span className="flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold tabular-nums text-slate-200">
                  {!open && <Lock className="h-3 w-3" aria-label="Locked" />}
                  {levels[0].id}–{levels[levels.length - 1].id}
                  
                </span>
              </button>
            );
          })}
        </div>

        {/* World trail: the scenery follows the selected level */}
        <div className="grid grid-cols-5 gap-2 sm:hidden">
          {chapterLevels.map((lvl) => {
            const unlocked = isLevelUnlocked(progressDoc, gameKey, lvl.id);
            const stars = starsOf(lvl);
            const isSel = selectedLevel.id === lvl.id;
            const tint = lvl.theme?.accentHex ?? lvl.themeTintHex;
            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => onSelectLevel(lvl.id)}
                aria-pressed={isSel}
                aria-label={`Level ${lvl.id}: ${lvl.title}${lvl.kind === 'boss' ? ', boss' : ''}${unlocked ? `, ${stars} of 3 stars` : ', locked'}`}
                className={`relative flex h-[60px] flex-col items-center justify-center gap-1 rounded-xl border-2 font-display text-xl leading-none cursor-pointer ${unlocked ? 'text-white' : 'bg-[#0f1c30] text-slate-300'}`}
                style={{ borderColor: isSel ? '#ffffff' : unlocked ? tint : '#33445c', background: unlocked ? `linear-gradient(${tint}66, #0b1a33)` : undefined }}
              >
                {unlocked ? lvl.id : <Lock className="h-4 w-4" aria-hidden="true" />}
                {unlocked && (
                  <span className="flex gap-0.5" aria-hidden="true">
                    {[1, 2, 3].map((n) => <Star key={n} className={`h-2.5 w-2.5 ${stars >= n ? 'fill-amber-300 text-amber-300' : 'text-slate-300'}`} />)}
                  </span>
                )}
                {lvl.kind === 'boss' && <span className="absolute -right-1 -top-1.5 rounded-full bg-rose-600 p-1"><Skull className="h-3 w-3 text-white" aria-hidden="true" /></span>}
              </button>
            );
          })}
        </div>
        <div className="hidden overflow-hidden rounded-2xl border border-sky-400/25 sm:block">
          <div className="relative h-[clamp(200px,34svh,300px)]">
            <canvas ref={sceneRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
            <div className="absolute inset-0 bg-gradient-to-b from-[#040B16]/55 via-transparent to-[#040B16]/45" />
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
              <path d={trailPath(10)} fill="none" stroke="#040b16" strokeOpacity={0.65} strokeWidth={9} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              <path d={trailPath(10)} fill="none" stroke="#ffffff" strokeOpacity={0.5} strokeWidth={3} strokeDasharray="2 9" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              <path d={trailPath(openStops)} fill="none" stroke={theme.accentHex} strokeWidth={5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
            {chapterLevels.map((lvl, i) => {
              const unlocked = isLevelUnlocked(progressDoc, gameKey, lvl.id);
              const stars = gameProgress?.levels?.[lvl.id]?.stars ?? 0;
              const isSel = selectedLevel.id === lvl.id;
              const isBoss = lvl.kind === 'boss';
              const tint = lvl.theme?.accentHex ?? lvl.themeTintHex;
              return (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => onSelectLevel(lvl.id)}
                  aria-pressed={isSel}
                  aria-label={`Level ${lvl.id}: ${lvl.title}${unlocked ? `, ${stars} of 3 stars` : ', locked'}`}
                  className="group absolute flex -translate-x-1/2 -translate-y-1/2 cursor-pointer flex-col items-center gap-1 focus-visible:outline-none"
                  style={{ left: `${TRAIL[i][0]}%`, top: `${TRAIL[i][1]}%` }}
                >
                  <span
                    className={`relative flex items-center justify-center rounded-full border-[3px] font-display leading-none transition-transform duration-200 group-hover:scale-110 group-focus-visible:scale-110 group-focus-visible:ring-4 group-focus-visible:ring-white ${
                      isBoss ? 'h-14 w-14 text-2xl' : 'h-12 w-12 text-xl'
                    } ${isSel ? 'scale-115' : ''} ${unlocked ? 'text-white' : 'text-slate-300'}`}
                    style={{
                      borderColor: isSel ? '#ffffff' : unlocked ? tint : '#64748b',
                      background: unlocked ? `radial-gradient(circle at 35% 25%, ${tint}cc, #081322 78%)` : '#0f1c30',
                      boxShadow: isSel ? `0 0 0 5px ${tint}66, 0 0 26px ${tint}` : '0 5px 14px rgba(2,8,23,0.6)',
                    }}
                  >
                    {unlocked ? lvl.id : <Lock className="h-4 w-4" />}
                    {isBoss && (
                      <span className="absolute -right-1.5 -top-1.5 rounded-full bg-rose-600 p-1">
                        <Skull className="h-3 w-3 text-white" />
                      </span>
                    )}
                  </span>
                  <span className="flex gap-0.5 rounded-full bg-[#040B16]/75 px-1.5 py-0.5">
                    {[1, 2, 3].map((s) => (
                      <Star key={s} className={`h-2.5 w-2.5 ${stars >= s ? 'fill-amber-400 text-amber-400' : 'text-slate-400'}`} />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Extra levels appear once they can be played */}
        <div className="flex flex-wrap items-center gap-2">
          {specialLevels.filter((lvl) => isLevelUnlocked(progressDoc, gameKey, lvl.id)).map((lvl) => {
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
                ? 'Bonus 1'
                : lvl.id === 'bonus_2'
                ? 'Bonus 2'
                : lvl.id === 'bonus_3'
                ? 'Bonus 3'
                : lvl.id === 'endless'
                ? 'Endless'
                : 'Daily run';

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

        <div className="flex flex-col gap-3 rounded-2xl border border-slate-600 bg-[#0d2140] p-4 sm:flex-row sm:items-center sm:gap-6 sm:p-5">
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-xl leading-tight text-white sm:text-2xl">{selectedLevel.title}</h3>
            <p className="mt-1 text-sm text-slate-200 sm:text-base">{selectedLevel.objective}</p>
            <p className="mt-1.5 flex flex-wrap gap-x-4 text-sm font-bold">
              <span style={{ color: `hsl(${150 - (tier - 1) * 16} 85% 72%)` }}>{TIERS[tier - 1]}</span>
              <span className="tabular-nums text-amber-300">{selectedLevel.reward.coins} coins to win</span>
            </p>
          </div>
          <button
            type="button"
            disabled={!selectedUnlocked}
            onClick={() => onPlayLevel(selectedLevel)}
            className="arcade-btn-primary inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl px-8 text-base font-bold sm:w-auto disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {selectedUnlocked ? (
              <>
                <Play className="h-4 w-4 fill-current" />
                {selectedLevel.kind === 'regular' || selectedLevel.kind === 'boss'
                  ? `Play level ${selectedLevel.id}`
                  : `Play ${selectedLevel.kind === 'daily' ? 'Daily' : selectedLevel.kind === 'endless' ? 'Endless' : 'Bonus'}`}
              </>
            ) : (
              <>
                <Lock className="h-4 w-4" />
                Beat level {selectedLevel.unlockRequirement?.level || 1} first
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
