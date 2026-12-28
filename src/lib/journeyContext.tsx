import { REGULAR_LEVELS } from '../data/levelCount';
import { createContext, useContext } from 'react';
import type { CharacterId, GameModeId, LevelId, PlayerProgressDoc, ProgressionGameKey, YetiColorId } from '../types';
import type { GearKind, RunReport, RunStats } from '../data/journey';
import { readTape } from '../data/tapes';
import { GAME_MODES } from '../data/gameCatalog';
import {
  getNextRegularLevelId, getTodayUtcDateString, isLevelUnlocked, toProgressionGameKey,
} from '../data/levelConfigs';

/** A score a friend sent as a link. */
export interface Challenge {
  mode: GameModeId;
  level: LevelId;
  score: number;
  name: string;
}

export interface QuickStart {
  mode: GameModeId;
  level: LevelId;
  id: number;
}

export interface JourneyApi {
  doc: PlayerProgressDoc;
  /** Who the player is out with. */
  hero: { characterId: CharacterId; colorwayId: YetiColorId };
  /** What the run that just ended earned; null while playing. */
  report: RunReport | null;
  challenge: Challenge | null;
  quickStart: QuickStart | null;
  finishRun: (run: Omit<RunStats, 'hero'>) => void;
  clearReport: () => void;
  /** The song made from the run that just ended. */
  tape: string | null;
  saveTape: (code: string, keep: boolean) => Promise<void>;
  shareTape: (code: string) => void;
  /** Buys an upgrade; false when it could not be bought. */
  upgrade: (kind: GearKind) => Promise<boolean>;
  quickStartHandled: () => void;
  shareChallenge: (mode: GameModeId, level: LevelId, score: number) => void;
  /** Set when this result should remind a guest to connect. */
  connectWallet: (() => void) | null;
}

export const JourneyContext = createContext<JourneyApi | null>(null);

export function useJourney(): JourneyApi {
  const api = useContext(JourneyContext);
  if (!api) throw new Error('useJourney needs a JourneyContext provider');
  return api;
}

const LEVELS = new Set([...Array.from({ length: REGULAR_LEVELS }, (_, i) => String(i + 1)), 'bonus_1', 'bonus_2', 'bonus_3', 'endless', 'daily']);

/** Link that opens a friend straight on this level with a score to beat. */
export function challengeUrl(c: Challenge): string {
  const url = new URL(window.location.origin);
  url.searchParams.set('beat', [c.mode, c.level, Math.round(c.score), c.level === 'daily' ? getTodayUtcDateString() : ''].join('~'));
  url.searchParams.set('from', c.name.slice(0, 18));
  return url.toString();
}

export function readChallenge(search: string): Challenge | null {
  const params = new URLSearchParams(search);
  const [mode, level, score, day] = (params.get('beat') ?? '').split('~');
  const known = GAME_MODES.some((g) => g.id === mode && g.dimension === '2D');
  const points = Math.floor(Number(score));
  if (!known || !LEVELS.has(level) || !(points > 0 && points < 1_000_000)) return null;
  // Yesterday's daily level no longer exists
  if (level === 'daily' && day !== getTodayUtcDateString()) return null;
  return { mode: mode as GameModeId, level: level as LevelId, score: points, name: cleanName(params.get('from')) };
}

/** Link that plays a friend this song. */
export function tapeUrl(code: string, name: string): string {
  const url = new URL(window.location.origin);
  url.searchParams.set('tape', code);
  url.searchParams.set('from', name.slice(0, 18));
  return url.toString();
}

export function readSharedTape(search: string): { code: string; from: string } | null {
  const params = new URLSearchParams(search);
  const code = params.get('tape') ?? '';
  return readTape(code) ? { code, from: cleanName(params.get('from')) } : null;
}

const cleanName = (raw: string | null): string => (raw ?? '').replace(/[^\p{L}\p{N} _.'-]/gu, '').trim().slice(0, 18) || 'A friend';

/** The level to resume: the furthest open one not cleared yet. */
export function nextLevelFor(doc: PlayerProgressDoc, mode: GameModeId): LevelId {
  const key: ProgressionGameKey = toProgressionGameKey(mode);
  let id: LevelId = '1';
  for (;;) {
    if (!doc.progress[key]?.levels[id]) return id;
    const next = getNextRegularLevelId(id);
    if (!next || !isLevelUnlocked(doc, key, next)) return id;
    id = next;
  }
}
