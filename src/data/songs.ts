import type { PlayerProgressDoc, ProgressionGameKey } from '../types';
import { REGULAR_LEVELS } from './levelCount';

/** One stolen song waits behind each boss: every fifth level of every game. */
interface Songbook {
  game: ProgressionGameKey;
  label: string;
  color: string;
  names: [string, string, string, string, string, string];
  /** Its stars in the sky, inside a 0..1 box. */
  stars: [number, number][];
}

export const SONGBOOKS: Songbook[] = [
  { game: 'buggy3d', label: 'Drift', color: '#fbbf24', names: ['Warm Engine', 'Ridge Radio', 'Black Ice Blues', 'Second Gear Heart', 'Headlights Home', 'The Long Way Down'], stars: [[0, 0.7], [0.22, 0.32], [0.55, 0.25], [0.78, 0.55], [1, 0.7], [0.5, 0.85]] },
  { game: 'shooter3d', label: 'Orbit', color: '#22d3ee', names: ['Low Gravity', 'Moon Kettle', 'Signal, Fading', 'Crew of One', 'Slow Comet', 'Letter to Earth'], stars: [[0.5, 0], [0.7, 0.35], [0.66, 0.75], [0.95, 1], [0.34, 0.75], [0.3, 0.35]] },
  { game: 'glacierRun2d', label: 'Dash', color: '#34d399', names: ['Wet Mittens', 'Rooftop Hop', 'Runaway Sled', 'Loose Snow', 'Breath Clouds', 'Outrun the White'], stars: [[0, 0.95], [0.2, 0.6], [0.42, 0.7], [0.6, 0.3], [0.8, 0.42], [1, 0]] },
  { game: 'frostwell3d', label: 'Quest', color: '#fb923c', names: ['Lantern Song', 'Bread and Snow', 'Pip’s Lullaby', 'Old Bridge', 'Beacon Keeper', 'The First Bell'], stars: [[0.5, 0], [0.82, 0.3], [0.72, 0.8], [0.5, 1], [0.28, 0.8], [0.18, 0.3]] },
  { game: 'beanRaid2d', label: 'Strike', color: '#fb7185', names: ['Quiet Boots', 'Neon Rain', 'Two Doors Down', 'Slow Motion', 'Rooftop Smoke', 'Last One Out'], stars: [[0, 1], [0.24, 0.76], [0.1, 0.55], [0.45, 0.9], [0.62, 0.38], [1, 0]] },
  { game: 'roomEscape2d', label: 'Station', color: '#a78bfa', names: ['Airlock Hum', 'Vent Whispers', 'Who Was It', 'Red Light Room', 'Empty Corridor', 'Open the Hatch'], stars: [[0, 0.3], [0.2, 0.08], [0.38, 0.3], [0.2, 0.55], [0.7, 0.3], [1, 0.5]] },
];

export const SONG_TOTAL = SONGBOOKS.length * 6;

/** For each game, which of its six songs are back. */
export function songsBack(doc: PlayerProgressDoc, justWon?: { game: string; id: string }): boolean[][] {
  return SONGBOOKS.map(({ game }) => Array.from({ length: 6 }, (_, i) => {
    const id = String((i + 1) * 5);
    return Boolean(doc.progress[game]?.levels[id]) || (justWon?.game === game && justWon.id === id);
  }));
}

export const countSongs = (songs: boolean[][]): number => songs.flat().filter(Boolean).length;

/** The last boss of any game is where the Hush itself turns up. */
export const metTheHush = (songs: boolean[][]): boolean => songs.some((s) => s[5]);

export const isLastBoss = (id: string): boolean => id === String(REGULAR_LEVELS);

export function songFor(game: string, id: string): string | null {
  return SONGBOOKS.find((b) => b.game === game)?.names[Number(id) / 5 - 1] ?? null;
}

const SEEN = 'frosti_ending_seen';

/** Plays by itself the first time, and once more when every song is home. */
export function endingDue(songs: boolean[][], id: string): boolean {
  let seen: string | null = null;
  try {
    seen = localStorage.getItem(SEEN);
  } catch {
    // Private mode: show it
  }
  if (countSongs(songs) === SONG_TOTAL) return seen !== 'all';
  return isLastBoss(id) && !seen;
}

export function markEndingSeen(all: boolean): void {
  try {
    if (all || !localStorage.getItem(SEEN)) localStorage.setItem(SEEN, all ? 'all' : 'one');
  } catch {
    // Nothing to remember it with
  }
}
