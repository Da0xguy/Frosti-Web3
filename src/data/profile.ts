import type { PlayerProgressDoc, ProgressionGameKey, RosterCharacterId } from '../types';
import { ROSTER_IDS } from './characterRoster';

/** How a player shows up to themself and friends. */
export interface PlayerProfile {
  name: string;
  picture: RosterCharacterId;
  color: string;
  title: string;
  /** Favourite game; empty when not chosen. */
  game: ProgressionGameKey | '';
  bio: string;
  /** When it was last changed, so the newest one wins across devices. */
  at: number;
}

export type ProfileDraft = Omit<PlayerProfile, 'at'>;

export const NAME_MIN = 2;
export const NAME_MAX = 18;
export const BIO_MAX = 80;

export const PROFILE_COLORS = [
  { id: 'sky', name: 'Sky', hex: '#38bdf8' },
  { id: 'mint', name: 'Mint', hex: '#2dd4a7' },
  { id: 'gold', name: 'Gold', hex: '#fbbf24' },
  { id: 'coral', name: 'Coral', hex: '#fb7a5c' },
  { id: 'pink', name: 'Pink', hex: '#f472b6' },
  { id: 'violet', name: 'Violet', hex: '#a78bfa' },
  { id: 'lime', name: 'Lime', hex: '#a3e635' },
  { id: 'snow', name: 'Snow', hex: '#e2effa' },
];
export const profileColor = (id: string): string => (PROFILE_COLORS.find((c) => c.id === id) ?? PROFILE_COLORS[0]).hex;

export function profileStats(doc: PlayerProgressDoc): { levels: number; stars: number; streak: number; furthest: number } {
  let levels = 0;
  let stars = 0;
  let furthest = 0;
  for (const game of Object.values(doc.progress)) {
    for (const [id, rec] of Object.entries(game?.levels ?? {})) {
      if (!rec) continue;
      levels += 1;
      stars += rec.stars || 0;
      if (/^\d+$/.test(id)) furthest = Math.max(furthest, Number(id));
    }
  }
  return { levels, stars, furthest, streak: doc.journey?.streak.best ?? 0 };
}

/** Titles are earned by playing. The first is everyone's. */
export const TITLES: { id: string; name: string; how: string; earned: (doc: PlayerProgressDoc) => boolean }[] = [
  { id: 'fresh', name: 'Fresh Snow', how: 'Yours from the start', earned: () => true },
  { id: 'boss', name: 'Boss Breaker', how: 'Beat level 5 in any game', earned: (d) => profileStats(d).furthest >= 5 },
  { id: 'song', name: 'Song Maker', how: 'Keep 3 songs', earned: (d) => (d.journey?.tapes.length ?? 0) >= 3 },
  { id: 'streak', name: 'On Fire', how: 'Play 3 days in a row', earned: (d) => profileStats(d).streak >= 3 },
  { id: 'climber', name: 'Peak Climber', how: 'Clear 15 levels', earned: (d) => profileStats(d).levels >= 15 },
  { id: 'stars', name: 'Star Catcher', how: 'Earn 60 stars', earned: (d) => profileStats(d).stars >= 60 },
  { id: 'legend', name: 'Frost Legend', how: 'Beat level 30 in any game', earned: (d) => profileStats(d).furthest >= 30 },
];
export const titleName = (id: string): string => (TITLES.find((t) => t.id === id) ?? TITLES[0]).name;

const GAMES = ['frostwell3d', 'buggy3d', 'shooter3d', 'beanRaid2d', 'roomEscape2d', 'glacierRun2d'];
const text = (raw: unknown, allowed: RegExp, max: number): string =>
  Array.from((typeof raw === 'string' ? raw : '').normalize('NFC').replace(allowed, '').replace(/\s+/g, ' ').trim()).slice(0, max).join('').trim();

/** Letters from any language, numbers and simple marks, as shared links allow. */
export const cleanPlayerName = (raw: unknown): string => text(raw, /[^\p{L}\p{M}\p{N} _.'-]/gu, NAME_MAX);

/** Cleans a saved profile of unknown origin; undefined when it has no usable name. */
export function readProfile(raw: unknown): PlayerProfile | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<PlayerProfile>;
  const name = cleanPlayerName(r.name);
  if (Array.from(name).length < NAME_MIN) return undefined;
  return {
    name,
    picture: ROSTER_IDS.includes(r.picture as RosterCharacterId) ? r.picture! : 'lofi_yeti',
    color: PROFILE_COLORS.some((c) => c.id === r.color) ? r.color! : PROFILE_COLORS[0].id,
    title: TITLES.some((t) => t.id === r.title) ? r.title! : TITLES[0].id,
    game: GAMES.includes(r.game as string) ? r.game! : '',
    bio: text(r.bio, /[\p{C}<>]/gu, BIO_MAX),
    at: Math.max(0, Math.min(Date.now(), Math.floor(Number(r.at) || 0))),
  };
}

const NICK = [
  ['Frosty', 'Sleepy', 'Turbo', 'Lucky', 'Cosmic', 'Snowy', 'Mellow', 'Brave', 'Fuzzy', 'Midnight'],
  ['Yeti', 'Mammoth', 'Penguin', 'Comet', 'Drifter', 'Walrus', 'Pilot', 'Fox', 'Icicle', 'Wolf'],
];
export const randomName = (): string => NICK.map((words) => words[Math.floor(Math.random() * words.length)]).join(' ');
