import type { PlayerProgressDoc, ProgressionGameKey } from '../types';
import { MASTERY_STEPS, masteryLevel, readJourney } from './journey';
import { REGULAR_LEVELS } from './levelCount';
import { SONG_TOTAL, countSongs, songsBack } from './songs';
import contract from './badgeContract.json';

/** Where the badge contract lives; blank until it is published. */
export const BADGE_CONTRACT: { packageId: string; officeId: string } = contract;
export const badgesLive = Boolean(BADGE_CONTRACT.packageId && BADGE_CONTRACT.officeId);

export interface BadgeSpec {
  id: string;
  name: string;
  /** What the player has to do. */
  how: string;
  goal: number;
  /** How far the player is, up to the goal or past it. */
  have: (doc: PlayerProgressDoc) => number;
}

const levels = (doc: PlayerProgressDoc) =>
  Object.values(doc.progress).flatMap((g) => Array.from({ length: REGULAR_LEVELS }, (_, i) => g.levels[String(i + 1) as '1']).filter((r) => r !== undefined));

const legend = (id: string, game: ProgressionGameKey, name: string): BadgeSpec => ({
  id: `${id}_legend`,
  name: `${name} Legend`,
  how: `Beat the last boss of Frosti ${name}`,
  goal: 1,
  have: (doc) => (doc.progress[game]?.levels['30'] ? 1 : 0),
});

/** Easiest first. The id is written on the badge for good, so never reuse or rename one. */
export const BADGES: BadgeSpec[] = [
  { id: 'first_song', name: 'First Song Home', how: 'Beat any boss', goal: 1, have: (d) => countSongs(songsBack(d)) },
  { id: 'all_rounder', name: 'All-Rounder', how: 'Win a level in all six games', goal: 6, have: (d) => Object.values(d.progress).filter((g) => Object.keys(g.levels).length > 0).length },
  { id: 'week_warm', name: 'Seven Warm Days', how: 'Play seven days in a row', goal: 7, have: (d) => readJourney(d.journey).streak.best },
  { id: 'perfect_ten', name: 'Perfect Ten', how: 'Get 3 stars on 10 levels', goal: 10, have: (d) => levels(d).filter((r) => r.stars >= 3).length },
  { id: 'star_keeper', name: 'Star Keeper', how: 'Collect 100 stars', goal: 100, have: (d) => levels(d).reduce((n, r) => n + r.stars, 0) },
  { id: 'true_friend', name: 'True Friend', how: `Take one hero to mastery ${MASTERY_STEPS.length}`, goal: MASTERY_STEPS.length, have: (d) => Math.max(1, ...Object.values(readJourney(d.journey).heroes).map((p) => masteryLevel(p ?? 0))) },
  legend('drift', 'buggy3d', 'Drift'),
  legend('orbit', 'shooter3d', 'Orbit'),
  legend('dash', 'glacierRun2d', 'Dash'),
  legend('quest', 'frostwell3d', 'Quest'),
  legend('strike', 'beanRaid2d', 'Strike'),
  legend('station', 'roomEscape2d', 'Station'),
  { id: 'hush_over', name: 'The Hush Is Over', how: `Win back all ${SONG_TOTAL} songs`, goal: SONG_TOTAL, have: (d) => countSongs(songsBack(d)) },
];

export const badgeEarned = (spec: BadgeSpec, doc: PlayerProgressDoc): boolean => spec.have(doc) >= spec.goal;
export const earnedBadges = (doc: PlayerProgressDoc): string[] => BADGES.filter((b) => badgeEarned(b, doc)).map((b) => b.id);

/** A badge as it exists on Sui. */
export interface OwnedBadge {
  kind: string;
  objectId: string;
  number: number;
  mintedAtMs: number;
}

/** The server's word that this wallet earned this badge. */
export interface BadgeApproval {
  kind: string;
  name: string;
  description: string;
  imageUrl: string;
  expiresMs: number;
  signature: string;
}
