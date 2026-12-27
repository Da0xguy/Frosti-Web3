import { readPrefs, type PlayerPrefs } from './prefs';
import { TITLES, readProfile, type PlayerProfile, type ProfileDraft } from './profile';
import { TAPE_SHELF, readShelf, readTape } from './tapes';
import type { LevelId, PlayerProgressDoc, ProgressionGameKey, RosterCharacterId } from '../types';

/** What one finished run contributes, whether it was won or lost. */
export interface RunStats {
  game: ProgressionGameKey;
  level: LevelId;
  hero: RosterCharacterId;
  won: boolean;
  stars: number;
  score: number;
  coins: number;
  knockouts: number;
  smashed: number;
  timeSec: number;
  hpPct: number;
}

export type GearKind = 'power' | 'health' | 'income';
export type Gear = Record<GearKind, number>;

export interface JourneyState {
  /** Upgrades bought with coins. */
  gear: Gear;
  /** Finished runs, which fill the prize chest. */
  runs: number;
  streak: { count: number; best: number; last: string };
  day: { date: string; progress: number[]; games: ProgressionGameKey[]; chest: boolean };
  /** Mastery points per hero. */
  heroes: Partial<Record<RosterCharacterId, number>>;
  /** Best score per `game:level`, losses included. */
  best: Record<string, number>;
  /** Songs kept from past runs, newest first. */
  tapes: string[];
  /** Name, picture and the rest of the player card, once made. */
  profile?: PlayerProfile;
  /** Weapons, colours, controls and the like, shared by the player's devices. */
  prefs?: PlayerPrefs;
}

type Metric = 'runs' | 'coins' | 'knockouts' | 'smashed' | 'wins' | 'stars' | 'games' | 'healthy' | 'perfect';

export interface Mission {
  id: string;
  metric: Metric;
  label: string;
  target: number;
  reward: number;
}

export interface RunReport {
  run: RunStats;
  /** Best before this run; 0 when this was the first try. */
  previousBest: number;
  isRecord: boolean;
  streak: { count: number; reward: number } | null;
  missions: { mission: Mission; before: number; after: number; justDone: boolean }[];
  chest: number;
  mastery: { gained: number; before: number; after: number; levelBefore: number; levelAfter: number; reward: number };
  /** Coins picked up on this run and kept, with the upgrade bonus. */
  loot: number;
  /** How full the prize chest is now, and what it held if it just opened. */
  prize: { filled: number; reward: number };
  /** Everything above added together. */
  coins: number;
}

const POOL: Omit<Mission, 'id'>[][] = [
  [
    { metric: 'runs', label: 'Play 3 runs', target: 3, reward: 40 },
    { metric: 'coins', label: 'Collect 60 coins', target: 60, reward: 40 },
    { metric: 'games', label: 'Play 2 different games', target: 2, reward: 40 },
  ],
  [
    { metric: 'knockouts', label: 'Knock out 10 foes', target: 10, reward: 70 },
    { metric: 'smashed', label: 'Smash 8 obstacles', target: 8, reward: 70 },
    { metric: 'wins', label: 'Win 2 levels', target: 2, reward: 70 },
  ],
  [
    { metric: 'stars', label: 'Earn 6 stars', target: 6, reward: 110 },
    { metric: 'perfect', label: 'Get 3 stars on a level', target: 1, reward: 110 },
    { metric: 'healthy', label: 'Win with 80% health left', target: 1, reward: 110 },
  ],
];

export const MISSION_CHEST = 150;
/** Coins for the first run of each day, by day of the streak. The seventh repeats. */
export const STREAK_REWARDS = [20, 30, 40, 50, 60, 80, 150];
export const streakReward = (count: number): number => STREAK_REWARDS[Math.min(STREAK_REWARDS.length, Math.max(1, count)) - 1];

export const GEAR_MAX = 10;
export const gearCost = (level: number): number => Math.round((80 * 1.42 ** level) / 5) * 5;
/** Damage or health multiplier for an upgrade level. */
export const gearBoost = (level = 0): number => 1 + level * 0.05;

/** Runs it takes to fill the prize chest. */
export const PRIZE_RUNS = 3;
const PRIZES = [40, 60, 60, 80, 100, 150, 300];

export const MASTERY_STEPS = [0, 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200];
const LEVEL_UP_COINS = 50;
/** Special charge a hero starts each run with, per mastery level after the first. */
const CHARGE_PER_LEVEL = 4;

export function masteryLevel(points: number): number {
  let level = 1;
  for (let i = 1; i < MASTERY_STEPS.length; i++) if (points >= MASTERY_STEPS[i]) level = i + 1;
  return level;
}

/** Fraction of the way to the next mastery level; 1 at the top. */
export function masteryProgress(points: number): number {
  const level = masteryLevel(points);
  if (level >= MASTERY_STEPS.length) return 1;
  const from = MASTERY_STEPS[level - 1];
  return (points - from) / (MASTERY_STEPS[level] - from);
}

export const masteryCharge = (points: number): number => (masteryLevel(points) - 1) * CHARGE_PER_LEVEL;

const hash = (text: string): number => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h ^ (h >>> 13)) >>> 0;
};

/** The same three missions for everyone on a given day, easy to hard. */
export function getDailyMissions(date: string): Mission[] {
  return POOL.map((tier, i) => {
    const pick = tier[hash(`${date}/${i}`) % tier.length];
    return { ...pick, id: `${date}_${i}` };
  });
}

const dayNumber = (date: string): number => Math.floor(Date.parse(`${date}T00:00:00Z`) / 86400000);

export function emptyJourney(): JourneyState {
  return { streak: { count: 0, best: 0, last: '' }, day: { date: '', progress: [0, 0, 0], games: [], chest: false }, heroes: {}, best: {}, gear: { power: 0, health: 0, income: 0 }, runs: 0, tapes: [] };
}

const whole = (v: unknown, max: number): number => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Cleans a saved journey of unknown origin. */
export function readJourney(raw: unknown): JourneyState {
  const j = emptyJourney();
  if (!raw || typeof raw !== 'object') return j;
  const r = raw as Partial<JourneyState>;
  if (isDate(r.streak?.last)) {
    j.streak = { count: whole(r.streak.count, 3650), best: whole(r.streak.best, 3650), last: r.streak.last };
  }
  if (isDate(r.day?.date)) {
    j.day = {
      date: r.day.date,
      progress: [0, 1, 2].map((i) => whole(r.day!.progress?.[i], 9999)),
      games: Array.isArray(r.day.games) ? r.day.games.filter((g) => typeof g === 'string').slice(0, 8) : [],
      chest: Boolean(r.day.chest),
    };
  }
  for (const kind of ['power', 'health', 'income'] as const) j.gear[kind] = whole(r.gear?.[kind], GEAR_MAX);
  j.runs = whole(r.runs, 1_000_000);
  j.tapes = readShelf(r.tapes);
  const profile = readProfile(r.profile);
  if (profile) j.profile = profile;
  const prefs = readPrefs(r.prefs);
  if (prefs) j.prefs = prefs;
  for (const [id, points] of Object.entries(r.heroes ?? {}).slice(0, 20)) j.heroes[id as RosterCharacterId] = whole(points, 100_000);
  for (const [key, score] of Object.entries(r.best ?? {}).slice(0, 260)) j.best[key.slice(0, 40)] = whole(score, 1_000_000);
  return j;
}

/** Days in a row as of today. One missed day is forgiven. */
export function currentStreak(j: JourneyState, today: string): number {
  if (!j.streak.last) return 0;
  return dayNumber(today) - dayNumber(j.streak.last) <= 2 ? j.streak.count : 0;
}

/** Today's mission counts, which reset at midnight UTC. */
export const missionProgress = (j: JourneyState, today: string): number[] => (j.day.date === today ? j.day.progress : [0, 0, 0]);

export const bestKey = (game: ProgressionGameKey, level: LevelId): string => `${game}:${level}`;

export function getBestScore(doc: PlayerProgressDoc | null | undefined, game: ProgressionGameKey, level: LevelId, today: string): number {
  const best = doc?.journey?.best ?? {};
  if (level === 'daily') return best[`${bestKey(game, level)}:${today}`] ?? 0;
  return Math.max(best[bestKey(game, level)] ?? 0, doc?.progress?.[game]?.levels[level]?.bestScore ?? 0);
}

/** Buys the next level of an upgrade; null when it is maxed or too expensive. */
export function buyGear(doc: PlayerProgressDoc, kind: GearKind): PlayerProgressDoc | null {
  const j = readJourney(doc.journey);
  const cost = gearCost(j.gear[kind]);
  if (j.gear[kind] >= GEAR_MAX || doc.coins < cost) return null;
  j.gear[kind] += 1;
  return { ...doc, coins: doc.coins - cost, journey: j };
}

/** Saves the player card; null when the name is not usable. A title that is not earned falls back to the first. */
export function saveProfile(doc: PlayerProgressDoc, draft: ProfileDraft): PlayerProgressDoc | null {
  const profile = readProfile({ ...draft, at: Date.now() });
  if (!profile) return null;
  if (!TITLES.find((t) => t.id === profile.title)?.earned(doc)) profile.title = TITLES[0].id;
  return { ...doc, journey: { ...readJourney(doc.journey), profile } };
}

/** Puts a song on the player's shelf or takes it off; null when it is not a real tape. */
export function keepTape(doc: PlayerProgressDoc, code: string, keep: boolean): PlayerProgressDoc | null {
  if (!readTape(code)) return null;
  const j = readJourney(doc.journey);
  const others = j.tapes.filter((c) => c !== code);
  j.tapes = keep ? [code, ...others].slice(0, TAPE_SHELF) : others;
  return { ...doc, journey: j };
}

/** Adds one run to the player's journey and pays out whatever it completed. */
export function applyRunToJourney(doc: PlayerProgressDoc, run: RunStats, today: string): { player: PlayerProgressDoc; report: RunReport } {
  const j = readJourney(doc.journey);
  const counts = run.timeSec >= 8;
  let coins = 0;

  let streak: RunReport['streak'] = null;
  if (counts && j.streak.last !== today) {
    const count = currentStreak(j, today) + 1;
    j.streak = { count, best: Math.max(j.streak.best, count), last: today };
    streak = { count, reward: streakReward(count) };
    coins += streak.reward;
  }

  if (j.day.date !== today) j.day = { date: today, progress: [0, 0, 0], games: [], chest: false };
  if (counts && !j.day.games.includes(run.game)) j.day.games.push(run.game);
  const missions = getDailyMissions(today).map((mission, i) => {
    const before = j.day.progress[i];
    const add: Record<Metric, number> = {
      runs: 1,
      coins: run.coins,
      knockouts: run.knockouts,
      smashed: run.smashed,
      wins: run.won ? 1 : 0,
      stars: run.stars,
      games: j.day.games.length - before,
      healthy: run.won && run.hpPct >= 80 ? 1 : 0,
      perfect: run.stars >= 3 ? 1 : 0,
    };
    const after = Math.min(mission.target, before + (counts ? Math.max(0, add[mission.metric]) : 0));
    j.day.progress[i] = after;
    const justDone = before < mission.target && after >= mission.target;
    if (justDone) coins += mission.reward;
    return { mission, before, after, justDone };
  });
  let chest = 0;
  if (!j.day.chest && missions.every((m) => m.after >= m.mission.target)) {
    j.day.chest = true;
    chest = MISSION_CHEST;
    coins += chest;
  }

  const before = j.heroes[run.hero] ?? 0;
  const gained = counts ? 10 + Math.min(60, Math.round(run.score / 100)) + (run.won ? 20 : 0) + run.stars * 10 : 0;
  const after = before + gained;
  j.heroes[run.hero] = after;
  const levelBefore = masteryLevel(before);
  const levelAfter = masteryLevel(after);
  const reward = (levelAfter - levelBefore) * LEVEL_UP_COINS;
  coins += reward;

  // Every run pays, won or lost
  const loot = counts ? Math.round(Math.min(100, run.coins) * 0.5 * (1 + j.gear.income * 0.2)) : 0;
  coins += loot;
  if (counts) j.runs += 1;
  const opened = counts && j.runs % PRIZE_RUNS === 0;
  const prize = {
    filled: opened ? PRIZE_RUNS : j.runs % PRIZE_RUNS,
    reward: opened ? PRIZES[hash(`${today}/${j.runs}/${run.score}`) % PRIZES.length] : 0,
  };
  coins += prize.reward;

  // A daily level changes every day, so its record does too
  const key = run.level === 'daily' ? `${bestKey(run.game, run.level)}:${today}` : bestKey(run.game, run.level);
  for (const old of Object.keys(j.best)) if (old.includes(':daily:') && !old.endsWith(today)) delete j.best[old];
  const previousBest = j.best[key] ?? 0;
  const isRecord = run.score > previousBest;
  if (isRecord) j.best[key] = Math.round(run.score);

  return {
    player: { ...doc, coins: doc.coins + coins, journey: j },
    report: {
      run, previousBest, isRecord, streak, missions, chest, coins, loot, prize,
      mastery: { gained, before, after, levelBefore, levelAfter, reward },
    },
  };
}
