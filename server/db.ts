import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import type { LevelLeaderboardEntry, PlayerProgressDoc } from '../src/types';
import { DATA_DIR } from './env';

fs.mkdirSync(DATA_DIR, { recursive: true });

/** Every player's progress, the leaderboards and the shared game state. */
const db = new DatabaseSync(path.join(DATA_DIR, 'frosti.db'));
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

/** All of it is saved, or none of it. */
export function transaction(work: () => void): void {
  db.exec('BEGIN IMMEDIATE');
  try {
    work();
    db.exec('COMMIT');
  } catch (error) {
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
}

export function removePlayer(id: string): void {
  deletePlayer.run(id);
}

export function readLeaderboard(): LevelLeaderboardEntry[] {
  return (db.prepare('SELECT doc FROM leaderboard').all() as { doc: string }[]).map((r) => JSON.parse(r.doc) as LevelLeaderboardEntry);
}

/** Call inside a transaction. */
export function writeLeaderboard(entries: LevelLeaderboardEntry[]): void {
  db.exec('DELETE FROM leaderboard');
  for (const e of entries) insertEntry.run(e.id, JSON.stringify(e));
}

export function readState<T>(key: string): T | undefined {
  const row = selectState.get(key) as { doc: string } | undefined;
  return row && (JSON.parse(row.doc) as T);
}

export function writeState(key: string, value: unknown): void {
  upsertState.run(key, JSON.stringify(value));
}

/** Older versions kept saves in JSON files. The file is copied in once and left where it is. */
export function readOldFile<T>(name: string): T | undefined {
  const file = path.join(DATA_DIR, name);
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf-8')) as T) : undefined;
}
