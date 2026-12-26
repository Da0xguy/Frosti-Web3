import type { LevelId, ProgressionGameKey, RosterCharacterId } from '../types';

/** A finished run written down as a four-bar song. Small enough to fit in a link. */
export interface Tape {
  game: ProgressionGameKey;
  level: LevelId;
  hero: RosterCharacterId;
  won: boolean;
  score: number;
  /** One entry per eighth note: what happened then, and how much of it. */
  notes: (TapeNote | null)[];
}

export interface TapeNote {
  kind: CueKind;
  /** 0 to 4; busier moments sit higher. */
  height: number;
}

/** What the player did, in the order the letters of a tape use. */
export const CUE_KINDS = ['coin', 'move', 'strike', 'boom', 'power'] as const;
export type CueKind = (typeof CUE_KINDS)[number];

export const TAPE_STEPS = 32;
/** Tapes a player can keep. */
export const TAPE_SHELF = 12;

const GAMES: ProgressionGameKey[] = ['frostwell3d', 'buggy3d', 'shooter3d', 'beanRaid2d', 'roomEscape2d', 'glacierRun2d'];
const HEROES: RosterCharacterId[] = ['lofi_yeti', 'walrus', 'ika', 'sui_droplet', 'scallop', 'cetus', 'blub', 'node_x'];
const HEIGHTS = 5;

export interface Cue {
  kind: CueKind;
  /** 0 at the start of the run, 1 at the end. */
  at: number;
}

/** Rare moments win over common ones when they share a beat. */
const WEIGHT: Record<CueKind, number> = { coin: 1, move: 1.4, strike: 1.8, boom: 4, power: 5 };

export function composeTape(run: Omit<Tape, 'notes'>, cues: Cue[]): Tape {
  const slots = Array.from({ length: TAPE_STEPS }, () => new Map<CueKind, number>());
  for (const c of cues) {
    const slot = slots[Math.min(TAPE_STEPS - 1, Math.max(0, Math.floor(c.at * TAPE_STEPS)))];
    slot.set(c.kind, (slot.get(c.kind) ?? 0) + 1);
  }
  let repeat = 0;
  let last: CueKind | null = null;
  const notes = slots.map((slot) => {
    let top: CueKind | null = null;
    for (const [kind, n] of slot) if (!top || WEIGHT[kind] * n > WEIGHT[top] * slot.get(top)!) top = kind;
    repeat = top && top === last ? repeat + 1 : 0;
    last = top;
    // A long string of the same thing needs room to breathe
    if (!top || repeat % 4 === 3) return null;
    return { kind: top, height: Math.min(HEIGHTS - 1, slot.get(top)! - 1) };
  });
  return { ...run, notes };
}

export function writeTape(t: Tape): string {
  const song = t.notes.map((n) => (n ? String.fromCharCode(97 + CUE_KINDS.indexOf(n.kind) * HEIGHTS + n.height) : '-')).join('');
  return [t.game, t.level, t.hero, t.won ? 1 : 0, Math.round(t.score).toString(36), song].join('~');
}

/** Null for anything that is not a tape, since tapes also arrive in links. */
export function readTape(code: unknown): Tape | null {
  if (typeof code !== 'string') return null;
  const m = /^(\w{3,20})~([a-z0-9_]{1,8})~(\w{3,16})~([01])~([0-9a-z]{1,4})~([a-y-]{32})$/.exec(code);
  if (!m || !GAMES.includes(m[1] as ProgressionGameKey) || !HEROES.includes(m[3] as RosterCharacterId)) return null;
  return {
    game: m[1] as ProgressionGameKey,
    level: m[2] as LevelId,
    hero: m[3] as RosterCharacterId,
    won: m[4] === '1',
    score: parseInt(m[5], 36),
    notes: [...m[6]].map((c) => {
      if (c === '-') return null;
      const n = c.charCodeAt(0) - 97;
      return { kind: CUE_KINDS[Math.floor(n / HEIGHTS)], height: n % HEIGHTS };
    }),
  };
}

const FIRST = ['Midnight', 'Quiet', 'Frozen', 'Golden', 'Paper', 'Velvet', 'Distant', 'Sleepy', 'Northern', 'Neon', 'Hollow', 'Tiny', 'Slow', 'Silver', 'Borrowed', 'Second'];
const SECOND: Record<ProgressionGameKey, string[]> = {
  frostwell3d: ['Lantern', 'Village', 'Beacon', 'Footprints', 'Well', 'Letters'],
  buggy3d: ['Headlights', 'Hairpin', 'Overpass', 'Engine', 'Slipstream', 'Backroads'],
  shooter3d: ['Orbit', 'Satellite', 'Comet', 'Moonrise', 'Signal', 'Gravity'],
  beanRaid2d: ['Rooftop', 'Shadow', 'Getaway', 'Alley', 'Standoff', 'Alibi'],
  roomEscape2d: ['Airlock', 'Corridor', 'Keycard', 'Static', 'Night Shift', 'Echo'],
  glacierRun2d: ['Avalanche', 'Sled', 'Snowdrift', 'Downhill', 'Icicle', 'Last Train'],
};

const hash = (text: string): number => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h ^ (h >>> 13)) >>> 0;
};

/** The same run always gets the same name. */
export function tapeTitle(code: string, tape: Tape): string {
  const h = hash(code);
  const second = SECOND[tape.game];
  return `${FIRST[h % FIRST.length]} ${second[(h >>> 8) % second.length]}`;
}

/** Cleans a saved shelf: real tapes only, newest first, no repeats. */
export function readShelf(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.slice(0, 60).filter((c): c is string => readTape(c) !== null))].slice(0, TAPE_SHELF);
}
