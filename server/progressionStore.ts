import { registerBadgeRoutes } from './badges';
import { readLeaderboard, readOldFile, readPlayer, readState, refreshPlayer, removePlayer, transaction, writeLeaderboard, writePlayer, writeState } from './db';
import { REGULAR_LEVELS, clampLevel } from '../src/data/levelCount';
import { DATA_DIR } from './env';
import { flushSaves, usesMongo } from './mongo';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { isValidPersonalMessageSignature } from '@mysten/sui/verify';
import type {
  GameProgress,
  LevelId,
  LevelLeaderboardEntry,
  PlayerLevelRecord,
  PlayerProgressDoc,
  ProgressionGameKey,
  RosterCharacterId,
} from '../src/types';
import {
  PROGRESSION_GAME_KEYS,
  computeLevelStars,
  createDefaultPlayerProgress,
  createEmptyGameProgress,
  getLevelConfig,
  getTodayUtcDateString,
  getTotalProgressStats,
  isLevelUnlocked,
  validateLevelCompletionBounds,
} from '../src/data/levelConfigs';
import { readShelf } from '../src/data/tapes';
import { readProfile } from '../src/data/profile';
import { readPrefs } from '../src/data/prefs';
import { applyRunToJourney, buyGear, keepTape, readJourney, saveProfile, type GearKind } from '../src/data/journey';
import {
  CHARACTER_ROSTER,
  ROSTER_IDS,
  getRosterCharacter,
  getUnlockedCharactersList,
  meetsCharacterProgressUnlock,
  toRosterCharacterId,
} from '../src/data/characterRoster';

/** Google and other social-login accounts can only be verified by a Sui node. */
const zkLoginClients = (['devnet', 'testnet', 'mainnet'] as const).map(
  (network) => new SuiGrpcClient({ network, baseUrl: `https://fullnode.${network}.sui.io:443` })
);

class InvalidSignature extends Error {}

/** True when `address` signed `message`. Throws only if a Sui node was needed and did not answer. */
export async function isSignedBy(address: string, message: Uint8Array, signature: string): Promise<boolean> {
  // A social login is valid until an epoch, and wallets may count epochs on any of these networks
  const checks = zkLoginClients.map(async (client) => {
    const check = isValidPersonalMessageSignature(message, signature, { address, client });
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Sui node timed out')), 20_000).unref());
    if (!(await Promise.race([check, timeout]))) throw new InvalidSignature();
    return true;
  });
  try {
    return await Promise.any(checks);
  } catch (error) {
    const unanswered = (error as AggregateError).errors.find(
      (e: Error) => !(e instanceof InvalidSignature) && !/invalid signature/i.test(e.message)
    );
    if (unanswered) throw unanswered;
    return false;
  }
}

/** Without JWT_SECRET, keep a generated one beside the saves so restarts do not sign players out. */
function loadSessionSecret(): string {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (usesMongo) {
    const kept = readState<{ value: string }>('session_secret')?.value;
    if (kept) return kept;
    const made = crypto.randomBytes(32).toString('hex');
    writeState('session_secret', { value: made });
    return made;
  }
  const file = path.join(DATA_DIR, 'session-secret');
  try {
    const kept = fs.existsSync(file) ? fs.readFileSync(file, 'utf-8').trim() : '';
    if (kept.length >= 64) return kept;
    const made = crypto.randomBytes(32).toString('hex');
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(file, made, { encoding: 'utf-8', mode: 0o600 });
    return made;
  } catch (error) {
    console.warn('Could not keep a session secret, so a restart signs players out.', error);
    return crypto.randomBytes(32).toString('hex');
  }
}
const JWT_SECRET = loadSessionSecret();
const SESSION_COOKIE = 'frosti_session';
const COOKIE_TTL_SEC = 60 * 60 * 24 * 30; // 30 days
const SESSION_TTL_SEC = 60 * 60 * 24; // 24 hours
const NONCE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const SUI_ADDR_REGEX = /^0x[a-fA-F0-9]{40,66}$/;
/** In the order they unlock. */
const LEVEL_IDS = [...Array.from({ length: REGULAR_LEVELS }, (_, i) => String(i + 1)), 'bonus_1', 'bonus_2', 'bonus_3', 'endless', 'daily'] as LevelId[];
const VALID_LEVEL_IDS = new Set<string>(LEVEL_IDS);
/** Players without a wallet are saved under an id only their own browser can prove. */
const DEVICE_ID_REGEX = /^guest_[a-f0-9]{32}$/;
const DEVICE_COOKIE = 'frosti_device';
const DEVICE_TTL_SEC = 60 * 60 * 24 * 365;

interface PlayersDatabase {
  players: Record<string, PlayerProgressDoc>;
  leaderboards: LevelLeaderboardEntry[];
}

interface NonceEntry {
  walletAddress: string;
  nonce: string;
  message: string;
  expiresAt: number;
}

const nonceStore = new Map<string, NonceEntry>();
const lastRunAt = new Map<string, number>();

function seedInitialLeaderboards(): LevelLeaderboardEntry[] {
  const today = getTodayUtcDateString();
  return [
    {
      id: 'lb_seed_s1',
      walletAddress: '0x7a1b...f091',
      playerName: 'MysticetiKai',
      selectedYeti: 'lofi_yeti',
      game: 'frostwell3d',
      level: '1',
      stars: 3,
      score: 1840,
      timeSec: 44,
      completedAt: '2026-12-18T14:15:00Z',
    },
    {
      id: 'lb_seed_b1',
      walletAddress: '0x4d92...a11e',
      playerName: 'WalrusNora',
      selectedYeti: 'street_yeti',
      game: 'buggy3d',
      level: '1',
      stars: 3,
      score: 2150,
      timeSec: 68,
      completedAt: '2026-12-18T13:40:00Z',
    },
    {
      id: 'lb_seed_sh1',
      walletAddress: '0x9b2c...c420',
      playerName: 'SuiGlacier',
      selectedYeti: 'mecha_bot',
      game: 'shooter3d',
      level: '1',
      stars: 3,
      score: 2490,
      timeSec: 41,
      completedAt: '2026-12-18T12:10:00Z',
    },
    {
      id: 'lb_seed_daily',
      walletAddress: '0x7a1b...f091',
      playerName: 'MysticetiKai',
      selectedYeti: 'neon_yeti',
      game: 'frostwell3d',
      level: 'daily',
      stars: 2,
      score: 3120,
      timeSec: 62,
      completedAt: new Date().toISOString(),
      dailyDate: today,
    },
  ];
}

/** Copies the old save file into the database the first time this runs. */
function importOldSaves(): void {
  if (readState('players_imported')) return;
  const old = readOldFile<Partial<PlayersDatabase>>('players-db.json');
  transaction(() => {
    for (const [id, doc] of Object.entries(old?.players ?? {})) {
      if (!readPlayer(id)) writePlayer(id, normalizePlayerDoc(id, doc));
    }
    writeLeaderboard(Array.isArray(old?.leaderboards) ? old.leaderboards : seedInitialLeaderboards());
    writeState('players_imported', { at: new Date().toISOString() });
  });
}
importOldSaves();
let leaderboards = readLeaderboard();
let leaderboardChanged = false;

/** Throws if the database refused, so the player's browser keeps the save and tries again. */
function savePlayer(player: PlayerProgressDoc): void {
  try {
    transaction(() => {
      writePlayer(player.walletAddress, player);
      if (leaderboardChanged) writeLeaderboard(leaderboards);
    });
    leaderboardChanged = false;
  } catch (error) {
    leaderboards = readLeaderboard();
    leaderboardChanged = false;
    throw error;
  }
}

function normalizePlayerDoc(wallet: string, raw?: Partial<PlayerProgressDoc>): PlayerProgressDoc {
  const base = createDefaultPlayerProgress(wallet);
  if (!raw) return base;
  const progress = { ...base.progress };
  const rawProgress = (raw.progress || {}) as Record<string, GameProgress | undefined>;
  for (const key of PROGRESSION_GAME_KEYS) {
    const src = rawProgress[key] || (key === 'frostwell3d' ? rawProgress['survival3d'] : undefined);
    progress[key] = src
      ? {
          highestLevel: clampLevel(Number(src.highestLevel)),
          levels: src.levels && typeof src.levels === 'object' ? { ...src.levels } : {},
        }
      : createEmptyGameProgress();
  }
  const normalizedUnlockedChars = getUnlockedCharactersList({
    ...base,
    unlockedCharacters: Array.isArray(raw.unlockedCharacters)
      ? raw.unlockedCharacters.filter((v): v is RosterCharacterId => ROSTER_IDS.includes(v as RosterCharacterId))
      : ['lofi_yeti'],
    progress,
  });
  const rawSelChar = typeof raw.selectedCharacter === 'string' ? toRosterCharacterId(raw.selectedCharacter) : toRosterCharacterId(raw.selectedYeti);
  const selectedCharacter = normalizedUnlockedChars.includes(rawSelChar) ? rawSelChar : 'lofi_yeti';

  return {
    walletAddress: wallet.toLowerCase(),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : base.createdAt,
    lastLogin: typeof raw.lastLogin === 'string' ? raw.lastLogin : base.lastLogin,
    selectedYeti: typeof raw.selectedYeti === 'string' && raw.selectedYeti ? raw.selectedYeti : base.selectedYeti,
    unlockedYetis: Array.isArray(raw.unlockedYetis)
      ? Array.from(new Set(['lofi_yeti', ...raw.unlockedYetis.filter((v): v is string => typeof v === 'string')]))
      : base.unlockedYetis,
    selectedCharacter,
    unlockedCharacters: normalizedUnlockedChars,
    coins: Math.max(0, Math.floor(Number(raw.coins) || 0)),
    progress,
    achievements: Array.isArray(raw.achievements)
      ? Array.from(new Set(raw.achievements.filter((v): v is string => typeof v === 'string')))
      : [],
    dailyChallenge: {
      lastDate: typeof raw.dailyChallenge?.lastDate === 'string' ? raw.dailyChallenge.lastDate : '',
      score: Math.max(0, Math.floor(Number(raw.dailyChallenge?.score) || 0)),
    },
    journey: readJourney(raw.journey),
  };
}

/** A new player is only written to the database once they have something to save. */
function getOrCreatePlayer(id: string): PlayerProgressDoc {
  return normalizePlayerDoc(id.toLowerCase(), readPlayer(id.toLowerCase()));
}

const isDeviceId = (id: string): boolean => DEVICE_ID_REGEX.test(id);

/** Moves what was earned in this browser into the wallet that just signed, once. */
function adoptDevice(req: Request, res: Response, player: PlayerProgressDoc): void {
  const id = idFromCookie(req, DEVICE_COOKIE);
  const saved = id && isDeviceId(id) ? readPlayer(id) : undefined;
  if (!id || !saved) return;
  const device = normalizePlayerDoc(id, saved);
  for (const game of PROGRESSION_GAME_KEYS) {
    const from = device.progress[game];
    const to = player.progress[game];
    to.highestLevel = Math.max(to.highestLevel, from.highestLevel);
    for (const [level, rec] of Object.entries(from.levels)) {
      const had = to.levels[level];
      to.levels[level] = had
        ? {
            stars: Math.max(had.stars, rec.stars),
            bestScore: Math.max(had.bestScore, rec.bestScore),
            bestTime: Math.min(had.bestTime, rec.bestTime),
            completedAt: had.completedAt,
          }
        : rec;
    }
  }
  // Both saves started with the same welcome coins
  player.coins += Math.max(0, device.coins - createDefaultPlayerProgress(id).coins);
  player.unlockedCharacters = Array.from(new Set([...(player.unlockedCharacters ?? []), ...(device.unlockedCharacters ?? [])]));
  player.unlockedYetis = Array.from(new Set([...player.unlockedYetis, ...device.unlockedYetis]));
  player.achievements = Array.from(new Set([...player.achievements, ...device.achievements]));
  mergeJourney(player, device);
  awardAchievements(player);
  transaction(() => {
    writePlayer(player.walletAddress, player);
    removePlayer(id);
  });
  addCookie(res, `${DEVICE_COOKIE}=; Path=/auth; HttpOnly; SameSite=Strict; Max-Age=0`);
}

/** Runs counted lately, by save and run id. */
const seenRuns = new Set<string>();

function mergeJourney(player: PlayerProgressDoc, from: Partial<PlayerProgressDoc>): void {
  const mine = readJourney(player.journey);
  const theirs = readJourney(from.journey);
  if (theirs.streak.last > mine.streak.last) mine.streak = theirs.streak;
  if (theirs.day.date > mine.day.date) mine.day = theirs.day;
  for (const id of ROSTER_IDS) mine.heroes[id] = Math.max(mine.heroes[id] ?? 0, Math.min(3200, theirs.heroes[id] ?? 0));
  for (const kind of ['power', 'health', 'income'] as const) mine.gear[kind] = Math.max(mine.gear[kind], theirs.gear[kind]);
  for (const [key, score] of Object.entries(theirs.best)) mine.best[key] = Math.max(mine.best[key] ?? 0, score);
  mine.runs = Math.max(mine.runs, theirs.runs);
  mine.tapes = readShelf([...theirs.tapes, ...mine.tapes]);
  if (theirs.profile && theirs.profile.at > (mine.profile?.at ?? -1)) mine.profile = theirs.profile;
  if (theirs.prefs && theirs.prefs.at > (mine.prefs?.at ?? -1)) mine.prefs = theirs.prefs;
  player.journey = mine;
}

// ============================================================================
// HS256 JWT Helpers (Node crypto, zero external dependency)
// ============================================================================

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

function signSessionJwt(walletAddress: string, ttlSec = SESSION_TTL_SEC): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: walletAddress.toLowerCase(),
      iat: nowSec,
      exp: nowSec + ttlSec,
      iss: 'yeti-flurry-rush',
    })
  );
  const sig = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest();
  return `${header}.${payload}.${base64UrlEncode(sig)}`;
}

function verifySessionJwt(token: string): string | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const expected = crypto
      .createHmac('sha256', JWT_SECRET)
      .update(`${headerB64}.${payloadB64}`)
      .digest();
    const provided = base64UrlDecode(sigB64);
    if (expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) {
      return null;
    }
    const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf-8')) as {
      sub?: string;
      exp?: number;
      iss?: string;
    };
    if (!payload.sub || !(SUI_ADDR_REGEX.test(payload.sub) || isDeviceId(payload.sub))) return null;
    if (payload.iss !== 'yeti-flurry-rush') return null;
    if (!payload.exp || payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return payload.sub.toLowerCase();
  } catch {
    return null;
  }
}

function addCookie(res: Response, cookie: string): void {
  res.append('Set-Cookie', cookie);
}

/** Page scripts cannot read these cookies; they only let the same browser back into its own save. */
function setSessionCookie(req: Request, res: Response, id: string | null, name = SESSION_COOKIE, ttl = COOKIE_TTL_SEC): void {
  const https = req.secure || String(req.headers['x-forwarded-proto'] || '').startsWith('https');
  addCookie(res, `${name}=${id ? signSessionJwt(id, ttl) : ''}; Path=/auth; HttpOnly; SameSite=Strict; Max-Age=${id ? ttl : 0}${https ? '; Secure' : ''}`);
}

function idFromCookie(req: Request, name = SESSION_COOKIE): string | null {
  const pair = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${name}=`));
  return pair ? verifySessionJwt(pair.slice(name.length + 1)) : null;
}

interface AuthedRequest extends Request {
  walletAddress?: string;
}

function requireWalletAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Wallet session required. Please sign in with your Sui wallet.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const wallet = verifySessionJwt(token);
  if (!wallet) {
    res.status(401).json({ error: 'Session expired or invalid. Please reconnect and sign again.' });
    return;
  }
  req.walletAddress = wallet;
  next();
}

function cleanupExpiredNonces(): void {
  const now = Date.now();
  for (const [k, v] of nonceStore.entries()) {
    if (v.expiresAt <= now) nonceStore.delete(k);
  }
}

function awardAchievements(doc: PlayerProgressDoc): string[] {
  const added: string[] = [];
  const add = (id: string) => {
    if (!doc.achievements.includes(id)) {
      doc.achievements.push(id);
      added.push(id);
    }
  };
  const stats = getTotalProgressStats(doc);
  if (stats.levelsCompleted >= 1) add('first_clear');
  if (stats.levelsCompleted >= 10) add('ten_levels');
  if (stats.totalStars >= 15) add('star_collector_15');
  if (stats.totalStars >= 45) add('star_collector_45');
  for (const key of PROGRESSION_GAME_KEYS) {
    if (doc.progress[key].levels['5']) add(`${key}_boss_5`);
    if (doc.progress[key].levels['10']) add(`${key}_master_10`);
    for (let n = 15; n <= REGULAR_LEVELS; n += 5) if (doc.progress[key].levels[String(n)]) add(`${key}_boss_${n}`);
  }
  return added;
}

function applySingleCompletion(
  doc: PlayerProgressDoc,
  game: ProgressionGameKey,
  level: LevelId,
  input: {
    score: number;
    timeSec: number;
    hpPct: number;
    collectiblesFound: number;
    collectiblesTotal: number;
    dailyDate?: string;
    playerName?: string;
  },
  options: { skipLeaderboard?: boolean } = {}
): {
  ok: boolean;
  error?: string;
  record?: PlayerLevelRecord;
  coinsEarned: number;
  newAchievements: string[];
  unlockedNext: string | null;
} {
  if (!isLevelUnlocked(doc, game, level)) {
    return {
      ok: false,
      error: `Level ${level} is locked. Clear the required previous level first.`,
      coinsEarned: 0,
      newAchievements: [],
      unlockedNext: null,
    };
  }

  const today = input.dailyDate || getTodayUtcDateString();
  const config = getLevelConfig(game, level, today);
  const cleanScore = Math.max(0, Math.round(Number(input.score) || 0));
  const cleanTime = Math.max(1, Math.round((Number(input.timeSec) || 1) * 10) / 10);
  const cleanHp = Math.max(0, Math.min(100, Math.round(Number(input.hpPct) || 0)));
  const cleanCollect = Math.max(0, Math.round(Number(input.collectiblesFound) || 0));
  const cleanCollectTotal = Math.max(config.targetCollectibles, Math.round(Number(input.collectiblesTotal) || config.targetCollectibles));

  const bounds = validateLevelCompletionBounds(config, { score: cleanScore, timeSec: cleanTime });
  if (!bounds.ok) {
    return {
      ok: false,
      error: bounds.reason || 'Completion data failed validation',
      coinsEarned: 0,
      newAchievements: [],
      unlockedNext: null,
    };
  }

  const stars = computeLevelStars(config, {
    cleared: true,
    timeSec: cleanTime,
    hpPct: cleanHp,
    collectiblesFound: cleanCollect,
    collectiblesTotal: cleanCollectTotal,
  });

  const gp: GameProgress = doc.progress[game] || createEmptyGameProgress();
  doc.progress[game] = gp;
  const existing = gp.levels[level];
  const nowIso = new Date().toISOString();

  const updated: PlayerLevelRecord = existing
    ? {
        stars: Math.max(existing.stars, stars),
        bestScore: Math.max(existing.bestScore, cleanScore),
        bestTime: Math.min(existing.bestTime, cleanTime),
        completedAt: existing.stars < stars || existing.bestScore < cleanScore ? nowIso : existing.completedAt,
      }
    : {
        stars,
        bestScore: cleanScore,
        bestTime: cleanTime,
        completedAt: nowIso,
      };
  gp.levels[level] = updated;

  // Award coins (full reward on first clear, smaller bonus on replay improvement)
  let coinsEarned = 0;
  if (!existing) {
    coinsEarned = config.reward.coins + stars * 15;
  } else if (stars > existing.stars) {
    coinsEarned = (stars - existing.stars) * 20;
  } else {
    coinsEarned = Math.min(25, Math.round(config.reward.coins * 0.15));
  }
  doc.coins += coinsEarned;

  if (config.reward.badge && !doc.achievements.includes(config.reward.badge)) {
    doc.achievements.push(config.reward.badge);
  }
  if (config.reward.colorwayId === 'golden_frost' && !doc.unlockedYetis.includes('golden_yeti')) {
    doc.unlockedYetis.push('golden_yeti');
  }
  // Auto-unlock any roster character whose progress requirement is now satisfied
  const currentChars = new Set<RosterCharacterId>(doc.unlockedCharacters || ['lofi_yeti']);
  for (const rc of CHARACTER_ROSTER) {
    if (meetsCharacterProgressUnlock(rc, doc)) {
      currentChars.add(rc.id);
    }
  }
  doc.unlockedCharacters = Array.from(currentChars);

  let unlockedNext: string | null = null;
  const num = Number(level);
  if (Number.isInteger(num) && num >= 1 && num < REGULAR_LEVELS) {
    if (gp.highestLevel < num + 1) {
      gp.highestLevel = num + 1;
      unlockedNext = String(num + 1);
    }
    if (num === 3 && !existing) unlockedNext = 'bonus_1';
    if (num === 6 && !existing) unlockedNext = 'bonus_2';
    if (num === 9 && !existing) unlockedNext = 'bonus_3';
    if (num === 10 && !existing) unlockedNext = 'endless';
  }

  if (level === 'daily') {
    if (doc.dailyChallenge.lastDate !== today || cleanScore > doc.dailyChallenge.score) {
      doc.dailyChallenge = { lastDate: today, score: cleanScore };
    }
  }

  const newAchievements = awardAchievements(doc);

  // The boards list wallets only
  if (!options.skipLeaderboard && !isDeviceId(doc.walletAddress)) {
    leaderboardChanged = true;
    const shortWallet = `${doc.walletAddress.slice(0, 6)}...${doc.walletAddress.slice(-4)}`;
    const safeName = (input.playerName || shortWallet).trim().slice(0, 24) || shortWallet;
    const existingIdx = leaderboards.findIndex(
      (entry) =>
        entry.walletAddress === doc.walletAddress &&
        entry.game === game &&
        entry.level === level &&
        (level !== 'daily' || entry.dailyDate === today)
    );
    const lbEntry: LevelLeaderboardEntry = {
      id: `lb_${crypto.randomBytes(4).toString('hex')}`,
      walletAddress: doc.walletAddress,
      playerName: safeName,
      selectedYeti: doc.selectedYeti,
      game,
      level,
      stars: updated.stars,
      score: cleanScore,
      timeSec: cleanTime,
      completedAt: nowIso,
      dailyDate: level === 'daily' ? today : undefined,
    };
    if (existingIdx >= 0) {
      if (cleanScore > leaderboards[existingIdx].score) {
        leaderboards[existingIdx] = lbEntry;
      }
    } else {
      leaderboards.push(lbEntry);
    }
    leaderboards.sort((a, b) => b.score - a.score || a.timeSec - b.timeSec);
    if (leaderboards.length > 500) {
      leaderboards = leaderboards.slice(0, 500);
    }
  }

  return {
    ok: true,
    record: updated,
    coinsEarned,
    newAchievements,
    unlockedNext,
  };
}

/** With MongoDB: loads the saves a request is about, and answers only once its changes are stored. */
async function keepSavesCurrent(req: Request, res: Response, next: NextFunction): Promise<void> {
  const auth = req.headers.authorization || '';
  const asked = String((req.body as { walletAddress?: unknown } | undefined)?.walletAddress ?? '').trim().toLowerCase();
  const ids = new Set(
    [auth.startsWith('Bearer ') ? verifySessionJwt(auth.slice(7).trim()) : null, idFromCookie(req), idFromCookie(req, DEVICE_COOKIE), req.baseUrl + req.path === '/auth/verify' && SUI_ADDR_REGEX.test(asked) ? asked : null].filter(
      (id): id is string => Boolean(id)
    )
  );
  const busy = { error: 'Saves are not available just now. Try again in a moment.' };
  try {
    await Promise.all([...ids].map((id) => refreshPlayer(id.toLowerCase())));
  } catch {
    res.status(503).json(busy);
    return;
  }
  const answer = res.json.bind(res);
  res.json = (body) => {
    flushSaves('game_state').catch(() => {});
    flushSaves('players').then(
      () => answer(body),
      () => {
        // The browser keeps its copy and sends it again
        res.status(503);
        answer(busy);
      }
    );
    return res;
  };
  next();
}

export function registerProgressionRoutes(app: express.Express): void {
  if (usesMongo) app.use(['/auth', '/progress'], keepSavesCurrent);
  registerBadgeRoutes(app, JWT_SECRET, requireWalletAuth, (req: AuthedRequest) => getOrCreatePlayer(req.walletAddress!));

  // 1. POST /auth/nonce — issue single-use Sui signature challenge
  app.post('/auth/nonce', (req, res) => {
    cleanupExpiredNonces();
    const { walletAddress } = (req.body || {}) as { walletAddress?: string };
    if (!walletAddress || typeof walletAddress !== 'string' || !SUI_ADDR_REGEX.test(walletAddress.trim())) {
      return res.status(400).json({ error: 'Valid Sui wallet address is required.' });
    }
    const addr = walletAddress.trim().toLowerCase();
    const nonce = crypto.randomBytes(16).toString('hex');
    const expiresAt = Date.now() + NONCE_TTL_MS;
    const message = [
      'Sign in to Frosti Cloud Saves',
      `Wallet: ${addr}`,
      `Nonce: ${nonce}`,
      `Issued: ${new Date().toISOString()}`,
    ].join('\n');

    nonceStore.set(addr, { walletAddress: addr, nonce, message, expiresAt });
    return res.json({ nonce, message, expiresAt });
  });

  // 2. POST /auth/verify — verify Sui personal message signature & issue JWT
  app.post('/auth/verify', async (req, res) => {
    cleanupExpiredNonces();
    const { walletAddress, nonce, signature } = (req.body || {}) as {
      walletAddress?: string;
      nonce?: string;
      signature?: string;
    };

    if (
      !walletAddress || typeof walletAddress !== 'string' || !SUI_ADDR_REGEX.test(walletAddress.trim()) ||
      !nonce || typeof nonce !== 'string' ||
      !signature || typeof signature !== 'string'
    ) {
      return res.status(400).json({ error: 'walletAddress, nonce, and signature are required.' });
    }

    const addr = walletAddress.trim().toLowerCase();
    const entry = nonceStore.get(addr);
    if (!entry || entry.nonce !== nonce || entry.expiresAt <= Date.now()) {
      return res.status(401).json({ error: 'Nonce missing, mismatched, or expired. Please request a new nonce.' });
    }

    // Consume nonce immediately to prevent replay
    nonceStore.delete(addr);

    try {
      const msgBytes = new TextEncoder().encode(entry.message);
      if (!(await isSignedBy(addr, msgBytes, signature))) {
        return res.status(401).json({ error: 'The signature did not match this wallet. Try signing again.' });
      }
    } catch (error) {
      console.error('Wallet signature check failed:', error instanceof Error ? error.message : error);
      return res.status(503).json({ error: 'Sui could not check the signature just now. Try again in a moment.' });
    }

    const player = getOrCreatePlayer(addr);
    player.lastLogin = new Date().toISOString();
    savePlayer(player);
    adoptDevice(req, res, player);

    const token = signSessionJwt(addr);
    setSessionCookie(req, res, addr);
    return res.json({ token, player });
  });

  // 2b. POST /auth/session — a returning browser picks up where it signed in, without signing again
  app.post('/auth/session', (req, res) => {
    const wanted = String((req.body as { walletAddress?: string } | undefined)?.walletAddress || '').trim().toLowerCase();
    const addr = idFromCookie(req);
    if (!addr || isDeviceId(addr) || addr !== wanted) return res.json({ token: null, player: null });
    const player = getOrCreatePlayer(addr);
    player.lastLogin = new Date().toISOString();
    savePlayer(player);
    adoptDevice(req, res, player);
    setSessionCookie(req, res, addr);
    return res.json({ token: signSessionJwt(addr), player });
  });

  // 2c. POST /auth/device — a save for this browser, no wallet or signature needed
  app.post('/auth/device', (req, res) => {
    const known = idFromCookie(req, DEVICE_COOKIE);
    const id = known && isDeviceId(known) ? known : `guest_${crypto.randomBytes(16).toString('hex')}`;
    setSessionCookie(req, res, id, DEVICE_COOKIE, DEVICE_TTL_SEC);
    return res.json({ token: signSessionJwt(id), player: getOrCreatePlayer(id) });
  });

  app.post('/auth/logout', (req, res) => {
    setSessionCookie(req, res, null);
    return res.json({ ok: true });
  });

  // 3. GET /progress — load authenticated wallet's player progress doc
  app.get('/progress', requireWalletAuth, (req: AuthedRequest, res) => {
    const addr = req.walletAddress!;
    return res.json({ player: getOrCreatePlayer(addr) });
  });

  // 4. POST /progress/level-complete — validate & persist completed level
  app.post('/progress/level-complete', requireWalletAuth, (req: AuthedRequest, res) => {
    const addr = req.walletAddress!;
    const {
      game,
      level,
      score,
      timeSec,
      hpPct,
      collectiblesFound,
      collectiblesTotal,
      dailyDate,
      playerName,
    } = (req.body || {}) as {
      game?: string;
      level?: string;
      score?: number;
      timeSec?: number;
      hpPct?: number;
      collectiblesFound?: number;
      collectiblesTotal?: number;
      dailyDate?: string;
      playerName?: string;
    };

    if (!game || !(PROGRESSION_GAME_KEYS as string[]).includes(game)) {
      return res.status(400).json({ error: 'Invalid game key.' });
    }
    if (!level || !VALID_LEVEL_IDS.has(level)) {
      return res.status(400).json({ error: 'Invalid level ID.' });
    }

    const player = getOrCreatePlayer(addr);
    const result = applySingleCompletion(
      player,
      game as ProgressionGameKey,
      level as LevelId,
      {
        score: Number(score) || 0,
        timeSec: Number(timeSec) || 1,
        hpPct: Number(hpPct ?? 100),
        collectiblesFound: Number(collectiblesFound) || 0,
        collectiblesTotal: Number(collectiblesTotal) || 1,
        dailyDate: typeof dailyDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dailyDate) ? dailyDate : undefined,
        playerName: typeof playerName === 'string' ? playerName : undefined,
      }
    );

    if (!result.ok) {
      return res.status(400).json({ error: result.error });
    }

    player.lastLogin = new Date().toISOString();
    savePlayer(player);

    return res.json({
      player,
      record: result.record,
      coinsEarned: result.coinsEarned,
      newAchievements: result.newAchievements,
      unlockedNext: result.unlockedNext,
    });
  });

  // 4b. POST /progress/run — missions, streak, mastery and records for any finished run
  app.post('/progress/run', requireWalletAuth, (req: AuthedRequest, res) => {
    const addr = req.walletAddress!;
    const body = (req.body || {}) as Record<string, unknown>;
    // A run sent again after a lost reply counts once
    const runId = typeof body.id === 'string' ? `${addr}:${body.id.slice(0, 40)}` : '';
    if (runId && seenRuns.has(runId)) return res.json({ player: getOrCreatePlayer(addr), report: null });
    const game = String(body.game) as ProgressionGameKey;
    const level = String(body.level) as LevelId;
    if (!PROGRESSION_GAME_KEYS.includes(game) || !VALID_LEVEL_IDS.has(level)) {
      return res.status(400).json({ error: 'Invalid game or level.' });
    }
    const player = getOrCreatePlayer(addr);
    const num = (key: string, max: number) => Math.max(0, Math.min(max, Math.round(Number(body[key]) || 0)));
    const config = getLevelConfig(game, level);
    // Runs cannot be reported faster than they can be played
    const timeSec = num('timeSec', 3600);
    const now = Date.now();
    const sinceLast = (now - (lastRunAt.get(addr) ?? 0)) / 1000;
    if (timeSec > sinceLast + 5) return res.status(429).json({ error: 'That run was reported too soon.' });
    lastRunAt.set(addr, now);

    const won = body.won === true;
    const { player: next, report } = applyRunToJourney(
      player,
      {
        game,
        level,
        hero: toRosterCharacterId(String(body.hero)),
        won,
        stars: won ? num('stars', 3) : 0,
        score: num('score', config.maxPlausibleScore),
        coins: num('coins', 400),
        knockouts: num('knockouts', 60),
        smashed: num('smashed', 80),
        timeSec,
        hpPct: num('hpPct', 100),
      },
      getTodayUtcDateString()
    );
    next.lastLogin = new Date().toISOString();
    savePlayer(next);
    if (runId) {
      seenRuns.add(runId);
      if (seenRuns.size > 2000) seenRuns.delete(seenRuns.values().next().value!);
    }
    return res.json({ player: next, report });
  });

  // 4c. POST /progress/upgrade — spend coins on a permanent upgrade
  app.post('/progress/upgrade', requireWalletAuth, (req: AuthedRequest, res) => {
    const addr = req.walletAddress!;
    const kind = (req.body as { kind?: unknown } | undefined)?.kind;
    if (kind !== 'power' && kind !== 'health' && kind !== 'income') return res.status(400).json({ error: 'Unknown upgrade.' });
    const next = buyGear(getOrCreatePlayer(addr), kind satisfies GearKind);
    if (!next) return res.status(400).json({ error: 'Not enough coins, or already fully upgraded.' });
    savePlayer(next);
    return res.json({ player: next });
  });

  // 4d. POST /progress/tape — keep or remove a song made from a run
  app.post('/progress/tape', requireWalletAuth, (req: AuthedRequest, res) => {
    const { tape, keep } = (req.body || {}) as { tape?: unknown; keep?: unknown };
    const next = keepTape(getOrCreatePlayer(req.walletAddress!), String(tape), keep === true);
    if (!next) return res.status(400).json({ error: 'That is not a Frost Tape.' });
    savePlayer(next);
    return res.json({ player: next });
  });

  // 4e. POST /progress/profile — the player's name, picture, colour, title and bio
  app.post('/progress/profile', requireWalletAuth, (req: AuthedRequest, res) => {
    const draft = readProfile((req.body as { profile?: unknown } | undefined)?.profile);
    const next = draft && saveProfile(getOrCreatePlayer(req.walletAddress!), draft);
    if (!next) return res.status(400).json({ error: 'That name cannot be used.' });
    savePlayer(next);
    return res.json({ player: next });
  });

  // 4f. POST /progress/prefs — weapons, colours and control settings, newest wins
  app.post('/progress/prefs', requireWalletAuth, (req: AuthedRequest, res) => {
    const prefs = readPrefs((req.body as { prefs?: unknown } | undefined)?.prefs);
    if (!prefs) return res.status(400).json({ error: 'Those settings cannot be read.' });
    const player = getOrCreatePlayer(req.walletAddress!);
    const journey = readJourney(player.journey);
    if (prefs.at < (journey.prefs?.at ?? 0)) return res.json({ player });
    const next = { ...player, journey: { ...journey, prefs } };
    savePlayer(next);
    return res.json({ player: next });
  });

  // 5. POST /progress/sync-guest — merge guest localStorage progress into cloud doc on login
  app.post('/progress/sync-guest', requireWalletAuth, (req: AuthedRequest, res) => {
    const addr = req.walletAddress!;
    const { guest } = (req.body || {}) as { guest?: Partial<PlayerProgressDoc> };
    if (!guest || typeof guest !== 'object') {
      return res.status(400).json({ error: 'Guest progress payload required.' });
    }

    const player = getOrCreatePlayer(addr);
    let mergedCount = 0;
    const isNew = !readPlayer(addr);

    for (const gameKey of PROGRESSION_GAME_KEYS) {
      const guestGp = guest.progress?.[gameKey];
      if (!guestGp?.levels || typeof guestGp.levels !== 'object') continue;

      for (const lid of LEVEL_IDS) {
        const rec = guestGp.levels[lid];
        if (!rec || typeof rec !== 'object') continue;
        // Already saved: not a replay, so it earns nothing again
        const had = player.progress[gameKey].levels[lid];
        if (had && had.stars >= rec.stars && had.bestScore >= rec.bestScore) continue;
        const safeScore = Math.max(0, Math.round(Number(rec.bestScore) || 0));
        const safeTime = Math.max(1, Number(rec.bestTime) || 1);
        const coinTarget = getLevelConfig(gameKey, lid as LevelId).targetCollectibles;
        const resMerge = applySingleCompletion(
          player,
          gameKey,
          lid as LevelId,
          {
            score: safeScore,
            timeSec: safeTime,
            // Rebuilt so the merged record keeps the stars it already had
            hpPct: rec.stars >= 2 ? 100 : 0,
            collectiblesFound: Math.ceil(coinTarget * (rec.stars >= 3 ? 1 : rec.stars === 2 ? 0.6 : 0)),
            collectiblesTotal: coinTarget,
          },
          { skipLeaderboard: false }
        );
        if (resMerge.ok) mergedCount += 1;
      }
    }

    mergeJourney(player, guest);
    // A browser's first save keeps the coins it had before saves went online
    if (isNew && isDeviceId(addr)) player.coins = Math.max(0, Math.min(20_000, Math.floor(Number(guest.coins) || 0)));

    if (typeof guest.selectedYeti === 'string' && guest.selectedYeti) {
      player.selectedYeti = guest.selectedYeti.slice(0, 32);
    }

    player.lastLogin = new Date().toISOString();
    savePlayer(player);

    return res.json({ player, mergedCount });
  });

  // 6. POST /progress/select-yeti — persist selected character/yeti to cloud save
  app.post('/progress/select-yeti', requireWalletAuth, (req: AuthedRequest, res) => {
    const addr = req.walletAddress!;
    const { selectedYeti } = (req.body || {}) as { selectedYeti?: string };
    if (!selectedYeti || typeof selectedYeti !== 'string') {
      return res.status(400).json({ error: 'selectedYeti is required.' });
    }
    const player = getOrCreatePlayer(addr);
    const rid = toRosterCharacterId(selectedYeti);
    const unlocked = getUnlockedCharactersList(player);
    if (unlocked.includes(rid)) {
      player.selectedCharacter = rid;
      player.selectedYeti = rid;
    } else {
      return res.status(403).json({ error: 'Character is still locked.' });
    }
    player.unlockedCharacters = unlocked;
    player.lastLogin = new Date().toISOString();
    savePlayer(player);
    return res.json({ player });
  });

  // 6b. POST /progress/unlock-character — server-validated unlock via progress, coins, or NFT stub
  app.post('/progress/unlock-character', requireWalletAuth, (req: AuthedRequest, res) => {
    const addr = req.walletAddress!;
    const { characterId, method } = (req.body || {}) as {
      characterId?: string;
      method?: 'coins' | 'progress' | 'nft_stub';
    };
    if (!characterId || !ROSTER_IDS.includes(characterId as RosterCharacterId)) {
      return res.status(400).json({ error: 'Invalid characterId.' });
    }
    const player = getOrCreatePlayer(addr);
    const cfg = getRosterCharacter(characterId);
    const unlocked = new Set<RosterCharacterId>(getUnlockedCharactersList(player));

    if (unlocked.has(cfg.id)) {
      player.unlockedCharacters = Array.from(unlocked);
      return res.json({ player, alreadyUnlocked: true });
    }

    if (method === 'coins') {
      const cost = cfg.unlockCondition.coinCost ?? 0;
      if (cost <= 0 || player.coins < cost) {
        return res.status(400).json({ error: `Need ${cost} coins to unlock ${cfg.name}.` });
      }
      player.coins -= cost;
      unlocked.add(cfg.id);
    } else if (method === 'progress') {
      if (!meetsCharacterProgressUnlock(cfg, player)) {
        return res.status(403).json({ error: `Complete requirement first: ${cfg.unlockCondition.label}` });
      }
      unlocked.add(cfg.id);
    } else if (method === 'nft_stub') {
      // TODO: Replace with live Sui RPC getOwnedObjects check using cfg.nftRequired
      const lastChar = addr.slice(-1);
      if (isDeviceId(addr) || !['0', '8', 'a', 'f'].includes(lastChar)) {
        return res.status(403).json({ error: 'Mock NFT ownership check did not find a matching pass.' });
      }
      unlocked.add(cfg.id);
    } else {
      return res.status(400).json({ error: 'Unsupported unlock method.' });
    }

    player.unlockedCharacters = Array.from(unlocked);
    player.selectedCharacter = cfg.id;
    player.selectedYeti = cfg.id;
    player.lastLogin = new Date().toISOString();
    savePlayer(player);
    return res.json({ player, unlocked: cfg.id });
  });

  // 6c. POST /progress/frostwell — authenticated Frostwell Quest checkpoint save
  app.post('/progress/frostwell', requireWalletAuth, (req: AuthedRequest, res) => {
    const addr = req.walletAddress!;
    const body = (req.body || {}) as {
      frostwellQuest?: Record<string, unknown>;
      coinsDelta?: number;
    };
    const fq = body.frostwellQuest;
    if (!fq || typeof fq !== 'object') {
      return res.status(400).json({ error: 'Invalid frostwellQuest payload.' });
    }
    const player = getOrCreatePlayer(addr);
    const clampedDelta = Math.max(0, Math.min(500, Math.round(Number(body.coinsDelta) || 0)));
    player.coins = Math.max(0, player.coins + clampedDelta);
    player.frostwellQuest = {
      ...(fq as unknown as NonNullable<PlayerProgressDoc['frostwellQuest']>),
      hp: Math.max(1, Math.min(100, Number(fq.hp) || 100)),
      stamina: Math.max(0, Math.min(100, Number(fq.stamina) || 100)),
      dayTime: Math.max(0, Math.min(1, Number(fq.dayTime) || 0.36)),
      updatedAt: new Date().toISOString(),
    };
    player.lastLogin = new Date().toISOString();
    savePlayer(player);
    return res.json({ player });
  });

  // 7. GET /leaderboard?game=&level=&date= — public per-game / per-level leaderboard
  app.get('/leaderboard', (req, res) => {
    const rawGameParam = typeof req.query.game === 'string' ? req.query.game : '';
    const gameParam = rawGameParam === 'survival3d' ? 'frostwell3d' : rawGameParam;
    const levelParam = typeof req.query.level === 'string' ? req.query.level : '';
    const dateParam = typeof req.query.date === 'string' ? req.query.date : getTodayUtcDateString();

    let entries = [...leaderboards];
    if (gameParam && (PROGRESSION_GAME_KEYS as string[]).includes(gameParam)) {
      entries = entries.filter((e) => e.game === gameParam);
    }
    if (levelParam && VALID_LEVEL_IDS.has(levelParam)) {
      entries = entries.filter((e) => e.level === levelParam);
      if (levelParam === 'daily') {
        entries = entries.filter((e) => !e.dailyDate || e.dailyDate === dateParam);
      }
    }
    entries.sort((a, b) => b.score - a.score || a.timeSec - b.timeSec);
    return res.json({
      entries: entries.slice(0, 50),
      date: dateParam,
    });
  });
}
