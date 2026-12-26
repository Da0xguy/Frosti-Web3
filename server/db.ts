import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import type { LevelLeaderboardEntry, PlayerProgressDoc } from '../src/types';
import { DATA_DIR } from './env';
import { fetchSaved, mirror, usesMongo } from './mongo';

if (!usesMongo) fs.mkdirSync(DATA_DIR, { recursive: true });

/**
 * Every player's progress, the leaderboards and the shared game state.
 * With MongoDB this is only a working copy in memory, and every change is sent on.
 */
const db = new DatabaseSync(usesMongo ? ':memory:' : path.join(DATA_DIR, 'frosti.db'));
db.exec(`
  PRAGMA busy_timeout = 4000;
  PRAGMA journal_mode = TRUNCATE;
  CREATE TABLE IF NOT EXISTS players (
    id TEXT PRIMARY KEY,
    doc TEXT NOT NULL,
    coins INTEGER NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS leaderboard (id TEXT PRIMARY KEY, doc TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS game_state (key TEXT PRIMARY KEY, doc TEXT NOT NULL);
`);

const selectPlayer = db.prepare('SELECT doc FROM players WHERE id = ?');
const upsertPlayer = db.prepare(`
  INSERT INTO players (id, doc, coins, updated_at) VALUES (?, ?, ?, ?)
  ON CONFLICT (id) DO UPDATE SET doc = excluded.doc, coins = excluded.coins, updated_at = excluded.updated_at
`);
const deletePlayer = db.prepare('DELETE FROM players WHERE id = ?');
const insertEntry = db.prepare('INSERT OR REPLACE INTO leaderboard (id, doc) VALUES (?, ?)');
const selectState = db.prepare('SELECT doc FROM game_state WHERE key = ?');
const upsertState = db.prepare('INSERT INTO game_state (key, doc) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET doc = excluded.doc');

/** Changes made inside a transaction are sent on only once it holds. */
let held: Parameters<typeof mirror>[] | null = null;
function sendOn(...change: Parameters<typeof mirror>): void {
  if (!usesMongo) return;
  if (held) held.push(change);
  else mirror(...change);
}

/** All of it is saved, or none of it. */
export function transaction(work: () => void): void {
  db.exec('BEGIN IMMEDIATE');
  held = [];
  try {
    work();
    db.exec('COMMIT');
    const changes = held;
    held = null;
    for (const change of changes) sendOn(...change);
  } catch (error) {
    held = null;
    db.exec('ROLLBACK');
    throw error;
  }
}

export function readPlayer(id: string): Partial<PlayerProgressDoc> | undefined {
  const row = selectPlayer.get(id) as { doc: string } | undefined;
  return row && (JSON.parse(row.doc) as Partial<PlayerProgressDoc>);
}

export function writePlayer(id: string, player: PlayerProgressDoc): void {
  upsertPlayer.run(id, JSON.stringify(player), Math.round(player.coins) || 0, new Date().toISOString());
  sendOn('players', id, player);
}

export function removePlayer(id: string): void {
  deletePlayer.run(id);
  sendOn('players', id, null);
}

export function readLeaderboard(): LevelLeaderboardEntry[] {
  return (db.prepare('SELECT doc FROM leaderboard').all() as { doc: string }[]).map((r) => JSON.parse(r.doc) as LevelLeaderboardEntry);
}

/** Call inside a transaction. */
export function writeLeaderboard(entries: LevelLeaderboardEntry[]): void {
  db.exec('DELETE FROM leaderboard');
  for (const e of entries) insertEntry.run(e.id, JSON.stringify(e));
  sendOn('game_state', 'leaderboard', entries);
}

export function readState<T>(key: string): T | undefined {
  const row = selectState.get(key) as { doc: string } | undefined;
  return row && (JSON.parse(row.doc) as T);
}

export function writeState(key: string, value: unknown): void {
  upsertState.run(key, JSON.stringify(value));
  sendOn('game_state', key, value);
}

/** Older versions kept saves in JSON files. The file is copied in once and left where it is. */
export function readOldFile<T>(name: string): T | undefined {
  const file = path.join(DATA_DIR, name);
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf-8')) as T) : undefined;
}

/** Brings a player's current save in from MongoDB before a request uses it. */
export async function refreshPlayer(id: string): Promise<void> {
  if (!usesMongo) return;
  const found = await fetchSaved('players', id);
  if (found === 'newer here') return;
  if (!found) deletePlayer.run(id);
  else upsertPlayer.run(id, JSON.stringify(found.doc), Math.round((found.doc as PlayerProgressDoc).coins) || 0, new Date().toISOString());
}

// The shared state is read as the server starts, so it has to be here first
if (usesMongo) {
  for (const key of ['players_imported', 'session_secret', 'game', 'leaderboard']) {
    const found = await fetchSaved('game_state', key);
    if (!found || found === 'newer here') continue;
    if (key === 'leaderboard') for (const e of found.doc as LevelLeaderboardEntry[]) insertEntry.run(e.id, JSON.stringify(e));
    else upsertState.run(key, JSON.stringify(found.doc));
  }
}
