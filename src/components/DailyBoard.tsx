import React from 'react';
import { Check, Coins, Flame, Gift, Play, Wallet } from 'lucide-react';
import type { GameModeId, LevelId } from '../types';
import { MISSION_CHEST, currentStreak, getDailyMissions, missionProgress, readJourney, streakReward } from '../data/journey';
import { getGameModeSpec } from '../data/gameCatalog';
import { getLevelConfig, getTodayUtcDateString, toProgressionGameKey } from '../data/levelConfigs';
import { useJourney } from '../lib/journeyContext';

/** Today at a glance: what to play next, the streak and three missions. */
export const DailyBoard: React.FC<{ mode: GameModeId; level: LevelId; walletNeeded: boolean; onPlay: () => void }> = ({ mode, level, walletNeeded, onPlay }) => {
  const { doc } = useJourney();
  const today = getTodayUtcDateString();
  const journey = readJourney(doc.journey);
  const streak = currentStreak(journey, today);
  const playedToday = journey.streak.last === today;
  const progress = missionProgress(journey, today);
  const missions = getDailyMissions(today);
  // The week the player is in: finished days, then today, then what is coming
  const day = playedToday ? streak : streak + 1;
  const first = Math.max(1, day - 6 + Math.max(0, 7 - day));
  const week = Array.from({ length: 7 }, (_, i) => first + i);
  const config = getLevelConfig(toProgressionGameKey(mode), level);

  return (
    <section aria-label="Today" className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 sm:py-14">
      <div className="grid gap-8 lg:grid-cols-[1fr_1.15fr] lg:gap-14">
        <div>
          <h2 className="inline-flex items-center gap-2.5 font-display text-3xl text-white">
            <Flame className={`h-8 w-8 ${playedToday ? 'fill-orange-400 text-orange-300' : 'text-slate-400'}`} />
            {streak > 0 ? `${streak} day streak` : 'Start a streak'}
          </h2>
          <p className="mt-2 text-sm text-slate-300">
            {playedToday ? `Come back tomorrow for ${streakReward(streak + 1)} coins.` : `Play one run today for ${streakReward(day)} coins.`} Missing a day won’t break it.
          </p>
          <ol className="mt-5 grid grid-cols-7 gap-1.5 sm:gap-2">
            {week.map((n) => {
              const got = n < day || (n === day && playedToday);
              const now = n === day && !playedToday;
              return (
                <li
                  key={n}
                  className={`flex flex-col items-center gap-1 rounded-lg py-2.5 text-xs font-bold tabular-nums ${
                    got ? 'bg-orange-400 text-slate-950' : now ? 'bg-[#12345c] text-white outline-2 outline-orange-300' : 'bg-[#0d2140] text-slate-300'
                  }`}
                >
                  <span>Day {n}</span>
                  {got ? <Check className="h-4 w-4" /> : <span>+{streakReward(n)}</span>}
                </li>
              );
            })}
          </ol>
          <button type="button" onClick={onPlay} className="arcade-btn-primary mt-6 inline-flex min-h-[52px] max-w-full items-center gap-2.5 rounded-xl px-6 text-left text-base font-bold cursor-pointer">
            {walletNeeded ? <Wallet className="h-5 w-5 shrink-0" /> : <Play className="h-4 w-4 shrink-0 fill-current" />}
            <span className="truncate">{walletNeeded ? 'Connect wallet to play' : `${getGameModeSpec(mode).shortLabel}: ${config.title}`}</span>
          </button>
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-3xl text-white">Today’s missions</h2>
            <span className="inline-flex items-center gap-1.5 text-base font-bold tabular-nums text-amber-300"><Coins className="h-4 w-4" />{doc.coins.toLocaleString()}</span>
          </div>
          <ul className="mt-5 divide-y divide-slate-700/70">
            {missions.map((m, i) => {
              const done = progress[i] >= m.target;
              return (
                <li key={m.id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 py-3.5 first:pt-0">
                  <span className={`text-base font-semibold ${done ? 'text-emerald-300' : 'text-white'}`}>{m.label}</span>
                  <span className={`text-sm font-bold tabular-nums ${done ? 'text-emerald-300' : 'text-amber-300'}`}>{done ? 'Done' : `+${m.reward}`}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-[#0d2140]">
                    <span className={`block h-full rounded-full ${done ? 'bg-emerald-400' : 'bg-amber-300'}`} style={{ width: `${(progress[i] / m.target) * 100}%` }} />
                  </span>
                  <span className="text-xs tabular-nums text-slate-300">{progress[i]}/{m.target}</span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-violet-200">
            <Gift className="h-4 w-4" />
            {journey.day.date === today && journey.day.chest ? 'Chest opened. New missions tomorrow.' : `Finish all three for ${MISSION_CHEST} more coins`}
          </p>
        </div>
      </div>
    </section>
  );
};
