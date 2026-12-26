import React, { useEffect, useState } from 'react';
import { Check, Coins, Flame, Gift, PackageOpen, Swords } from 'lucide-react';
import { MASTERY_STEPS, PRIZE_RUNS, masteryProgress } from '../data/journey';
import { getRosterCharacter } from '../data/characterRoster';
import { toProgressionGameKey } from '../data/levelConfigs';
import { useJourney } from '../lib/journeyContext';
import { soundEngine } from '../lib/sound';
import { FrostTape } from './FrostTape';
import { HeroPortrait } from './HeroPortrait';
import { UpgradeShop } from './UpgradeShop';

/** Counts up to a value, so a score lands instead of just appearing. */
export const CountUp: React.FC<{ value: number; ms?: number }> = ({ value, ms = 900 }) => {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(value);
      return;
    }
    let raf = 0;
    const from = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - from) / ms);
      setShown(Math.round(value * (1 - (1 - t) ** 3)));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ms, value]);
  return <>{shown.toLocaleString()}</>;
};

/** Fills from the old amount to the new one just after it appears. */
const GrowBar: React.FC<{ from: number; to: number; className: string }> = ({ from, to, className }) => {
  const [at, setAt] = useState(from);
  useEffect(() => {
    const id = window.setTimeout(() => setAt(to), 350);
    return () => window.clearTimeout(id);
  }, [to]);
  return (
    <span className="block h-2 overflow-hidden rounded-full bg-slate-950">
      <span className={`block h-full rounded-full transition-[width] duration-700 ease-out ${className}`} style={{ width: `${at * 100}%` }} />
    </span>
  );
};

/** Fills one step per run and opens on the last; the coins are already the player's. */
const PrizeChest: React.FC<{ filled: number; reward: number }> = ({ filled, reward }) => {
  const [open, setOpen] = useState(false);
  if (reward > 0) {
    return open ? (
      <p className="record-pop flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-amber-300 text-lg font-bold tabular-nums text-slate-950">
        <PackageOpen className="h-6 w-6" /><span>+<CountUp value={reward} /> coins</span>
      </p>
    ) : (
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          soundEngine.playChain(8);
        }}
        className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-violet-400 text-base font-bold text-slate-950 transition-colors hover:bg-violet-300 cursor-pointer"
      >
        <Gift className="h-6 w-6" />Open your chest
      </button>
    );
  }
  const left = PRIZE_RUNS - filled;
  return (
    <div className="flex items-center gap-3">
      <Gift className="h-6 w-6 shrink-0 text-violet-300" />
      <div className="flex flex-1 gap-1.5" aria-hidden="true">
        {Array.from({ length: PRIZE_RUNS }, (_, i) => <span key={i} className={`h-2.5 flex-1 rounded-full ${i < filled ? 'bg-violet-400' : 'bg-slate-800'}`} />)}
      </div>
      <span className="text-xs font-bold text-violet-200">{left === 1 ? '1 more run opens it' : `${left} more runs open it`}</span>
    </div>
  );
};

/** How this run compares with the player's best, or with a friend's challenge. */
export const RecordLine: React.FC = () => {
  const { report, challenge } = useJourney();
  if (!report) return null;
  const { run, previousBest, isRecord } = report;
  if (challenge && toProgressionGameKey(challenge.mode) === run.game && challenge.level === run.level) {
    const gap = run.score - challenge.score;
    return gap > 0
      ? <p className="text-sm font-bold text-amber-300">You beat {challenge.name} by {gap.toLocaleString()}</p>
      : <p className="text-sm font-bold text-rose-200">{(1 - gap).toLocaleString()} points short of beating {challenge.name}</p>;
  }
  if (!previousBest) return null;
  if (isRecord) return <p className="text-sm font-bold text-amber-300">New best, up {(run.score - previousBest).toLocaleString()}</p>;
  return <p className="text-sm font-semibold text-slate-300">{(previousBest - run.score + 1).toLocaleString()} more would beat your best</p>;
};

/** Streak, hero mastery and missions earned by the run that just ended. */
export const RunRewards: React.FC = () => {
  const { report, tape, connectWallet } = useJourney();
  const done = report ? report.missions.filter((m) => m.justDone).length : 0;
  const levelled = Boolean(report && report.mastery.levelAfter > report.mastery.levelBefore);
  useEffect(() => {
    if (!done && !levelled) return;
    const id = window.setTimeout(() => soundEngine.playPickup('power'), 900);
    return () => window.clearTimeout(id);
  }, [done, levelled]);
  if (!report) return null;

  const { mastery, missions, streak, chest, coins, run, loot, prize } = report;
  const shown = coins - prize.reward;
  const top = mastery.levelAfter >= MASTERY_STEPS.length;
  return (
    <div className="min-w-0 space-y-3 rounded-xl bg-[#061226] p-3 text-left tabular-nums">
      <PrizeChest key={`${run.score}-${prize.filled}`} {...prize} />
      {tape && <FrostTape code={tape} />}
      <UpgradeShop />
      <div className="flex items-center gap-3 border-t border-slate-700/70 pt-3">
        <span className="block h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-sky-900/60"><HeroPortrait characterId={run.hero} /></span>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-baseline justify-between gap-2 text-sm font-bold text-white">
            <span className="truncate">{getRosterCharacter(run.hero).name}</span>
            <span className={levelled ? 'text-amber-300' : 'text-sky-200'}>{levelled ? `Mastery ${mastery.levelAfter}!` : `Mastery ${mastery.levelAfter}`}</span>
          </div>
          <GrowBar from={levelled ? 0 : masteryProgress(mastery.before)} to={masteryProgress(mastery.after)} className="bg-sky-400" />
          <p className="text-xs text-slate-300">
            {levelled ? 'Starts each run with more special charge' : top ? 'Fully mastered' : `+${mastery.gained} · ${MASTERY_STEPS[mastery.levelAfter] - mastery.after} to the next level`}
          </p>
        </div>
      </div>

      <ul className="space-y-2">
        {missions.map(({ mission, before, after, justDone }) => (
          <li key={mission.id} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold">
              <span className={`inline-flex items-center gap-1.5 ${after >= mission.target ? 'text-emerald-300' : 'text-slate-200'}`}>
                {after >= mission.target && <Check className="h-3.5 w-3.5" />}
                {mission.label}
              </span>
              <span className={justDone ? 'font-bold text-amber-300' : 'text-slate-300'}>{justDone ? `+${mission.reward} coins` : `${after}/${mission.target}`}</span>
            </div>
            <GrowBar from={before / mission.target} to={after / mission.target} className={after >= mission.target ? 'bg-emerald-400' : 'bg-amber-300'} />
          </li>
        ))}
      </ul>

      {(streak || chest > 0 || shown > 0) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold">
          {streak && <span className="inline-flex items-center gap-1 text-orange-300"><Flame className="h-4 w-4 fill-current" />Day {streak.count}, +{streak.reward}</span>}
          {chest > 0 && <span className="inline-flex items-center gap-1 text-violet-200"><Gift className="h-4 w-4" />All missions, +{chest}</span>}
          {loot > 0 && <span className="text-slate-200">Picked up +{loot}</span>}
          {shown > 0 && <span className="ml-auto inline-flex items-center gap-1 text-amber-300"><Coins className="h-4 w-4" />+{shown} bonus coins</span>}
        </div>
      )}

      {connectWallet && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg bg-sky-400/20 py-2 pl-3 pr-2">
          <p className="min-w-0 flex-1 basis-40 text-sm font-semibold text-sky-50">Saved for this browser. Connect a wallet to open it anywhere.</p>
          <button type="button" onClick={connectWallet} className="min-h-[44px] rounded-lg bg-sky-400 px-4 text-sm font-bold text-slate-950 transition-colors hover:bg-white cursor-pointer">
            Connect wallet
          </button>
        </div>
      )}
    </div>
  );
};

/** In-run pill: how far to the best score or a friend's, then a flash when it falls. */
export const RecordWatch: React.FC<{ score: number; best: number; mode: string; level: string }> = ({ score, best, mode, level }) => {
  const { challenge } = useJourney();
  const rival = challenge && challenge.mode === mode && challenge.level === level ? challenge : null;
  const target = rival ? rival.score : best;
  const passed = target > 0 && score > target;
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (!passed) return;
    setFlash(true);
    soundEngine.playChain(8);
    const id = window.setTimeout(() => setFlash(false), 2400);
    return () => window.clearTimeout(id);
  }, [passed]);
  if (!target || (!rival && !passed && score < target * 0.7) || (passed && !flash)) return null;
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-bold tabular-nums ${passed ? 'record-pop bg-amber-300 text-slate-950' : 'bg-[#061224]/85 text-amber-200'}`}>
      {rival && <Swords className="h-3.5 w-3.5" />}
      {passed ? (rival ? `You passed ${rival.name}!` : 'New best!') : `${(target - score + 1).toLocaleString()} to beat ${rival ? rival.name : 'your best'}`}
    </span>
  );
};
