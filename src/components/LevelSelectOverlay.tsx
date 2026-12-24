import { REGULAR_LEVELS } from '../data/levelCount';
import React, { useEffect, useMemo, useState } from 'react';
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
  Sword,
  Target,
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
  toProgressionGameKey, thirdStarGoal
} from '../data/levelConfigs';
import { getMapIdForTheme, getMapSpec } from '../data/gameCatalog';
import { LEVEL_THEMES } from '../data/levelThemesAndVariety';
import { drawStageBackdrop } from '../lib/stageBackdrops';
import { describeStage } from '../lib/stageMaps';
import { SaveStatusBadge } from './SaveStatusBadge';
import { StageMapPreview } from './StageMapPreview';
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

const PU_META: Record<PowerUp2DKind, { label: string; color: string; Icon: React.FC<{ className?: string }> }> = {
  shield: { label: 'Shield', color: 'text-cyan-300 border-cyan-400/40 bg-cyan-500/15', Icon: Shield },
  rage: { label: 'Rage', color: 'text-rose-300 border-rose-400/40 bg-rose-500/15', Icon: Flame },
  magnet: { label: 'Magnet', color: 'text-purple-300 border-purple-400/40 bg-purple-500/15', Icon: Magnet },
  heal: { label: 'Heal', color: 'text-emerald-300 border-emerald-400/40 bg-emerald-500/15', Icon: Heart },
  slow_mo: { label: 'Slow-Mo', color: 'text-cyan-200 border-cyan-400/40 bg-cyan-500/15', Icon: Timer },
  mega_shot: { label: 'Mega Blast', color: 'text-amber-200 border-amber-400/40 bg-amber-500/15', Icon: Zap },
  frost_blade: { label: 'Weapon Boost', color: 'text-sky-200 border-sky-400/40 bg-sky-500/15', Icon: Sword },
  triple_shot: { label: 'Weapon Boost', color: 'text-rose-200 border-rose-400/40 bg-rose-500/15', Icon: Target },
};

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
  const region = getMapSpec(getMapIdForTheme(theme.id));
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
      className="absolute inset-0 z-30 flex items-start justify-center bg-[#040B16]/90 p-2 sm:p-4 overflow-y-auto overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label="Level select"
    >
      <div className="w-full max-w-5xl arcade-panel p-3 sm:p-5 space-y-3 my-auto">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-400/20 pb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900 px-2.5 text-xs font-bold text-slate-200 hover:border-sky-400 cursor-pointer shrink-0"
              aria-label="Back to games"
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden sm:inline ml-1">Back</span>
            </button>
            <div className="min-w-0">
              <h2 className="title-3d-game-sm text-lg sm:text-2xl leading-none truncate">
                {GAME_KEY_LABELS[gameKey]}
              </h2>
              <p className="text-[11px] font-semibold text-sky-300/90 truncate mt-0.5">
                {region.name} ·{' '}
                <span className="text-amber-300">{totalStarsEarned}/{REGULAR_LEVELS * 3} ★</span>
              </p>
            </div>
          </div>

          <SaveStatusBadge status={saveStatus} onRetry={onRetrySync} />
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
                <span className="flex items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold tabular-nums text-slate-200">
                  {!open && <Lock className="h-3 w-3" aria-label="Locked" />}
                  {levels[0].id}–{levels[levels.length - 1].id}
                  <span className="text-amber-300">{levels.reduce((n, l) => n + starsOf(l), 0)}<span className="hidden sm:inline">/{levels.length * 3}</span> ★</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* World trail: the scenery follows the selected level */}
        <div className="overflow-x-auto no-scrollbar rounded-2xl border border-sky-400/25">
          <div className="relative h-[200px] min-w-[680px] lg:h-[212px]">
            <canvas ref={sceneRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
            <div className="absolute inset-0 bg-gradient-to-b from-[#040B16]/55 via-transparent to-[#040B16]/45" />
            <div className="absolute left-3.5 top-3 rounded-lg bg-[#040B16]/65 px-2.5 py-1.5">
              <p className="font-display text-base leading-none text-white">{theme.name}</p>
              <p className="mt-1 text-[11px] font-semibold text-slate-200">{theme.weatherLabel}</p>
            </div>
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

        {/* Selected level: its real layout, how tough it is, and Play */}
        <div className="grid gap-3 md:grid-cols-[1.15fr_1fr]">
          <div className="flex h-[150px] items-center rounded-xl bg-[#050d1a] p-2 md:h-full">
            <StageMapPreview mode={gameMode} level={selectedLevel} />
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <div>
              <h3 className="font-display text-xl leading-tight text-white sm:text-2xl">{selectedLevel.title}</h3>
              <p className="mt-0.5 text-xs font-medium text-slate-200">{selectedLevel.objective}</p>
            </div>
            <div>
              <div className="flex items-center gap-2" role="img" aria-label={`Difficulty ${tier} of ${TIERS.length}`}>
                <span className="w-14 text-xs font-bold text-white">{TIERS[tier - 1]}</span>
                <span className="flex flex-1 gap-1">
                  {Array.from({ length: 10 }, (_, i) => (
                    <span
                      key={i}
                      className="h-2 flex-1 rounded-sm"
                      style={{ background: i < tier ? `hsl(${150 - i * 16} 78% 56%)` : '#1e2f48' }}
                    />
                  ))}
                </span>
              </div>
              <dl className="mt-2 grid grid-cols-4 gap-2 text-white">
                {[
                  ...describeStage(gameMode, selectedLevel),
                  { label: 'Time', value: `${Math.floor(selectedLevel.timeLimitSec / 60)}:${String(selectedLevel.timeLimitSec % 60).padStart(2, '0')}` },
                ].map((s) => (
                  <div key={s.label}>
                    <dt className="text-[11px] text-slate-300">{s.label}</dt>
                    <dd className="font-display text-base leading-tight tabular-nums">{s.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-slate-200 tabular-nums">
              {(selectedLevel.kind === 'bonus'
                ? ['Finish', `${Math.ceil(selectedLevel.targetCollectibles * 0.5)} coins`, `${Math.ceil(selectedLevel.targetCollectibles * 0.85)} coins`]
                : ['Finish', `${selectedLevel.targetCollectibles} coins`, thirdStarGoal(selectedLevel)]
              ).map((goal) => (
                <span key={goal} className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />{goal}</span>
              ))}
            </p>
            {selectedLevel.introTip && <p className="text-xs text-slate-300">{selectedLevel.introTip}</p>}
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
                    {pu.riskySidePath ? ' (high path)' : ''}
                  </span>
                );
              })}
              <span className="text-[10px] font-mono text-amber-300">
                +{selectedLevel.reward.coins} Coins
              </span>
              {selectedLevel.reward.label && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300">
                  <Crown className="h-3 w-3" />
                  {selectedLevel.reward.label}
                </span>
              )}
            </div>

          <button
            type="button"
            disabled={!selectedUnlocked}
            onClick={() => onPlayLevel(selectedLevel)}
            className="arcade-btn-primary sticky bottom-0 mt-auto inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-6 text-sm uppercase tracking-wider disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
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
    </div>
  );
};
