import { REGULAR_LEVELS } from '../data/levelCount';
import type { ProfileDraft } from '../data/profile';
import type { PlayerPrefs } from '../data/prefs';
import { applyRunToJourney, buyGear, saveProfile, keepTape, type GearKind, type RunReport, type RunStats } from '../data/journey';
import type {
  FrostwellSaveState,
  LevelCompletionMetrics,
  LevelId,
  PlayerProgressDoc,
  ProgressionGameKey,
  RosterCharacterId,
} from '../types';
import { getRosterCharacter, getUnlockedCharactersList, toRosterCharacterId } from '../data/characterRoster';
import {
  computeLevelStars,
  createDefaultPlayerProgress,
  getLevelConfig,
  getTodayUtcDateString,
  isLevelUnlocked,
  migrateProgressDoc,
} from '../data/levelConfigs';

const GUEST_STORAGE_KEY = 'yeti_flurry_guest_progress_v1';
const PENDING_QUEUE_KEY = 'yeti_flurry_pending_saves_v1';
const PENDING_POSTS_KEY = 'frosti_pending_posts_v1';

// Security: the session token stays in memory, never in localStorage. An HttpOnly cookie the page cannot read renews it.
let inMemorySessionToken: string | null = null;
let inMemoryWalletAddress: string | null = null;
/** Goes up with every sign-in or sign-out, so a slow reply cannot undo a newer one. */
let sessionRun = 0;

export interface PendingLevelSave {
  id: string;
  game: ProgressionGameKey;
  level: LevelId;
  score: number;
  timeSec: number;
  hpPct: number;
  collectiblesFound: number;
  collectiblesTotal: number;
  dailyDate?: string;
  playerName?: string;
  queuedAt: string;
  /** Wallet that earned it; another wallet never receives it. */
  owner?: string | null;
}

export interface SaveResult {
  player: PlayerProgressDoc;
  coinsEarned: number;
  newAchievements: string[];
  unlockedNext: string | null;
  syncedToCloud: boolean;
  offlineQueued: boolean;
}

export function getSessionToken(): string | null {
  return inMemorySessionToken;
}

export function getSessionWallet(): string | null {
  return inMemoryWalletAddress;
}

export function clearWalletSession(): void {
  sessionRun += 1;
  inMemorySessionToken = null;
  inMemoryWalletAddress = null;
}

/** Forgets this browser's sign-in, for when the player disconnects. */
export function signOut(): void {
  clearWalletSession();
  void fetch('/auth/logout', { method: 'POST' }).catch(() => {});
}

type DeviceSession = { token: string; player: PlayerProgressDoc } | null;
let deviceRequest: Promise<DeviceSession> | null = null;

/** One request at a time: two at once on a first visit would open two saves. */
function requestDeviceSession(): Promise<DeviceSession> {
  deviceRequest ??= fetch('/auth/device', { method: 'POST' })
    .then((res) => (res.ok ? (res.json() as Promise<DeviceSession>) : null))
    .finally(() => { deviceRequest = null; });
  return deviceRequest;
}

/** Opens this browser's own online save. No wallet or signature needed; null when the server is out of reach. */
export async function startDeviceSession(): Promise<PlayerProgressDoc | null> {
  const run = ++sessionRun;
  try {
    const data = await requestDeviceSession();
    if (!data || run !== sessionRun) return null;
    inMemorySessionToken = data.token;
    inMemoryWalletAddress = null;
    return (await uploadDeviceProgress()).player ?? data.player;
  } catch {
    return null;
  }
}

/** Signs a returning wallet back in without a new signature. Null when it has to sign. */
export async function restoreSession(walletAddress: string): Promise<PlayerProgressDoc | null> {
  const run = ++sessionRun;
  try {
    const res = await fetch('/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ walletAddress }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { token: string | null; player: PlayerProgressDoc | null };
    if (!data.token || !data.player || run !== sessionRun) return null;
    inMemorySessionToken = data.token;
    inMemoryWalletAddress = walletAddress.toLowerCase();
    return (await uploadDeviceProgress()).player ?? data.player;
  } catch {
    return null;
  }
}

/** Calls the backend as the signed-in wallet, renewing an expired session once. */
export async function authedFetch(url: string, body?: unknown): Promise<Response> {
  const send = () => fetch(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${inMemorySessionToken}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const res = await send();
  if (res.status !== 401) return res;
  const run = sessionRun;
  const renewed = inMemoryWalletAddress
    ? await fetch('/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ walletAddress: inMemoryWalletAddress }),
    }).then((r) => (r.ok ? r.json() : null)) as { token: string | null } | null
    : await requestDeviceSession();
  if (!renewed?.token || run !== sessionRun) return res;
  inMemorySessionToken = renewed.token;
  return send();
}

/** Moves anything kept in this browser while offline into the online save. */
async function uploadDeviceProgress(): Promise<{ player: PlayerProgressDoc | null; merged: number }> {
  let player: PlayerProgressDoc | null = null;
  let merged = 0;
  const guest = loadGuestProgress();
  if (hasMeaningfulGuestProgress(guest)) {
    const res = await authedFetch('/progress/sync-guest', { guest });
    if (res.ok) {
      const data = (await res.json()) as { player?: PlayerProgressDoc; mergedCount?: number };
      player = data.player ?? null;
      merged = data.mergedCount || 0;
      clearGuestProgress();
    }
  }
  return { player: (await flushPendingLevelSaves()) ?? player, merged };
}

export function loadGuestProgress(): PlayerProgressDoc | null {
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PlayerProgressDoc>;
    if (!parsed || typeof parsed !== 'object' || !parsed.progress) return null;
    const migrated = migrateProgressDoc(parsed);
    return migrated;
  } catch {
    return null;
  }
}

export function hasMeaningfulGuestProgress(doc: PlayerProgressDoc | null): boolean {
  if (!doc?.progress) return false;
  // A player card or a kept song counts before the first finished level
  if (doc.journey?.profile || doc.journey?.tapes.length || doc.journey?.runs) return true;
  return Object.values(doc.progress).some((gp) => Object.keys(gp?.levels || {}).length > 0);
}

export function saveGuestProgress(doc: PlayerProgressDoc): void {
  try {
    localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(doc));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearGuestProgress(): void {
  try {
    localStorage.removeItem(GUEST_STORAGE_KEY);
  } catch {
    // noop
  }
}

function loadPendingQueue(): PendingLevelSave[] {
  try {
    const raw = localStorage.getItem(PENDING_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Any other change the server has not taken yet: runs, songs, the player card, settings. */
interface PendingPost { url: string; body: Record<string, unknown>; owner: string | null }

function loadPendingPosts(): PendingPost[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(PENDING_POSTS_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePendingPosts(posts: PendingPost[]): void {
  try {
    if (posts.length === 0) localStorage.removeItem(PENDING_POSTS_KEY);
    else localStorage.setItem(PENDING_POSTS_KEY, JSON.stringify(posts.slice(-40)));
  } catch {
    // Storage is full or blocked
  }
}

/** Only the newest of these matters. */
const LATEST_ONLY = ['/progress/profile', '/progress/prefs', '/progress/select-yeti'];
const isMine = (owner: string | null | undefined): boolean => !owner || owner === inMemoryWalletAddress;

/** True while anything of this player's still waits in this browser for the server. */
export function hasPendingSaves(): boolean {
  return [...loadPendingQueue(), ...loadPendingPosts()].some((item) => isMine(item.owner));
}

/** Sends a change, or keeps it here to send again once the server answers. Null when the server says no. */
async function sendOrQueue<T>(url: string, body: Record<string, unknown>): Promise<T | 'queued' | null> {
  const owner = inMemoryWalletAddress;
  const waiting = () => loadPendingPosts().filter((p) => !(LATEST_ONLY.includes(url) && p.url === url && p.owner === owner));
  try {
    const res = await authedFetch(url, body);
    if (res.ok) {
      savePendingPosts(waiting());
      return (await res.json()) as T;
    }
    if (res.status < 500 && res.status !== 429) return null;
  } catch {
    // Offline
  }
  savePendingPosts([...waiting(), { url, body, owner }]);
  return 'queued';
}

async function flushPendingPosts(): Promise<PlayerProgressDoc | null> {
  let latest: PlayerProgressDoc | null = null;
  for (const post of loadPendingPosts()) {
    if (!isMine(post.owner)) continue;
    try {
      const res = await authedFetch(post.url, post.body);
      if (res.ok) latest = ((await res.json()) as { player?: PlayerProgressDoc }).player ?? latest;
      else if (res.status >= 500 || res.status === 429 || res.status === 401) break;
    } catch {
      break;
    }
    const sent = JSON.stringify(post);
    savePendingPosts(loadPendingPosts().filter((p) => JSON.stringify(p) !== sent));
  }
  return latest;
}

function savePendingQueue(queue: PendingLevelSave[]): void {
  try {
    if (queue.length === 0) localStorage.removeItem(PENDING_QUEUE_KEY);
    else localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(queue.slice(-30)));
  } catch {
    // noop
  }
}

export function applyCompletionLocally(
  current: PlayerProgressDoc,
  metrics: LevelCompletionMetrics
): {
  player: PlayerProgressDoc;
  coinsEarned: number;
  unlockedNext: string | null;
} {
  const next: PlayerProgressDoc = JSON.parse(JSON.stringify(current));
  const today = metrics.dailyDate || getTodayUtcDateString();
  const config = getLevelConfig(metrics.game, metrics.level, today);
  const gp = next.progress[metrics.game] || { highestLevel: 1, levels: {} };
  next.progress[metrics.game] = gp;

  const stars = computeLevelStars(config, {
    cleared: metrics.cleared,
    timeSec: metrics.timeSec,
    hpPct: metrics.hpPct,
    collectiblesFound: metrics.collectiblesFound,
    collectiblesTotal: metrics.collectiblesTotal,
  });

  if (!metrics.cleared || stars <= 0) {
    return { player: next, coinsEarned: 0, unlockedNext: null };
  }

  const existing = gp.levels[metrics.level];
  const nowIso = new Date().toISOString();
  gp.levels[metrics.level] = existing
    ? {
        stars: Math.max(existing.stars, stars),
        bestScore: Math.max(existing.bestScore, Math.round(metrics.score)),
        bestTime: Math.min(existing.bestTime, metrics.timeSec),
        completedAt: nowIso,
      }
    : {
        stars,
        bestScore: Math.round(metrics.score),
        bestTime: metrics.timeSec,
        completedAt: nowIso,
      };

  let coinsEarned = 0;
  if (!existing) coinsEarned = config.reward.coins + stars * 15;
  else if (stars > existing.stars) coinsEarned = (stars - existing.stars) * 20;
  else coinsEarned = Math.min(25, Math.round(config.reward.coins * 0.15));
  next.coins += coinsEarned;

  if (config.reward.badge && !next.achievements.includes(config.reward.badge)) {
    next.achievements.push(config.reward.badge);
  }
  if (config.reward.colorwayId === 'golden_frost' && !next.unlockedYetis.includes('golden_yeti')) {
    next.unlockedYetis.push('golden_yeti');
  }

  let unlockedNext: string | null = null;
  const num = Number(metrics.level);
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

  if (metrics.level === 'daily') {
    if (next.dailyChallenge.lastDate !== today || metrics.score > next.dailyChallenge.score) {
      next.dailyChallenge = { lastDate: today, score: Math.round(metrics.score) };
    }
  }

  return { player: next, coinsEarned, unlockedNext };
}

export interface WalletSignerLike {
  signPersonalMessage: (args: {
    message: Uint8Array;
  }) => Promise<{ signature?: string; bytes?: string }>;
}

/**
 * Full Sui wallet signature auth flow:
 *  1) POST /auth/nonce
 *  2) wallet.signPersonalMessage(messageBytes)
 *  3) POST /auth/verify -> HS256 JWT stored in memory only
 *  4) Hydrate cloud player doc (and merge any guest localStorage progress)
 */
export async function authenticateWithSuiWallet(
  walletAddress: string,
  signer: WalletSignerLike
): Promise<{ player: PlayerProgressDoc; mergedGuestCount: number }> {
  const nonceRes = await fetch('/auth/nonce', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ walletAddress }),
  });
  const nonceData = (await nonceRes.json()) as {
    nonce?: string;
    message?: string;
    error?: string;
  };
  if (!nonceRes.ok || !nonceData.nonce || !nonceData.message) {
    throw new Error(nonceData.error || 'Could not request login nonce');
  }

  const msgBytes = new TextEncoder().encode(nonceData.message);
  const signed = await signer.signPersonalMessage({ message: msgBytes });
  if (!signed?.signature) {
    throw new Error('Wallet signature was cancelled or missing');
  }

  const verifyRes = await fetch('/auth/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      walletAddress,
      nonce: nonceData.nonce,
      signature: signed.signature,
    }),
  });
  const verifyData = (await verifyRes.json()) as {
    token?: string;
    player?: PlayerProgressDoc;
    error?: string;
  };
  if (!verifyRes.ok || !verifyData.token || !verifyData.player) {
    throw new Error(verifyData.error || 'Signature verification failed');
  }

  sessionRun += 1;
  inMemorySessionToken = verifyData.token;
  inMemoryWalletAddress = walletAddress.toLowerCase();

  const { player, merged } = await uploadDeviceProgress();
  return { player: player ?? verifyData.player, mergedGuestCount: merged };
}

export async function fetchCloudProgress(): Promise<PlayerProgressDoc | null> {
  if (!inMemorySessionToken) return null;
  const res = await authedFetch('/progress');
  if (res.status === 401) {
    clearWalletSession();
    return null;
  }
  if (!res.ok) return null;
  const data = (await res.json()) as { player?: PlayerProgressDoc };
  return data.player || null;
}

export async function saveSelectedYetiCloud(selectedYeti: string): Promise<PlayerProgressDoc | null> {
  const rid = toRosterCharacterId(selectedYeti);
  if (!inMemorySessionToken) {
    const guest = loadGuestProgress() || createDefaultPlayerProgress('guest');
    guest.selectedYeti = rid;
    guest.selectedCharacter = rid;
    guest.unlockedCharacters = getUnlockedCharactersList(guest);
    saveGuestProgress(guest);
    return guest;
  }
  const sent = await sendOrQueue<{ player?: PlayerProgressDoc }>('/progress/select-yeti', { selectedYeti: rid });
  return sent && sent !== 'queued' ? sent.player ?? null : null;
}

export async function unlockCharacterCloud(
  currentDoc: PlayerProgressDoc,
  characterId: RosterCharacterId,
  method: 'coins' | 'progress' | 'nft_stub'
): Promise<{ ok: boolean; player: PlayerProgressDoc; error?: string }> {
  const cfg = getRosterCharacter(characterId);
  if (!inMemorySessionToken) {
    const next: PlayerProgressDoc = {
      ...currentDoc,
      unlockedCharacters: [...getUnlockedCharactersList(currentDoc)],
    };
    if (next.unlockedCharacters!.includes(characterId)) {
      next.selectedCharacter = characterId;
      next.selectedYeti = characterId;
      saveGuestProgress(next);
      return { ok: true, player: next };
    }
    if (method === 'coins') {
      const cost = cfg.unlockCondition.coinCost ?? 0;
      if (cost <= 0 || next.coins < cost) {
        return { ok: false, player: currentDoc, error: `Need ${cost} coins to unlock ${cfg.name}.` };
      }
      next.coins -= cost;
      next.unlockedCharacters!.push(characterId);
      next.selectedCharacter = characterId;
      next.selectedYeti = characterId;
      saveGuestProgress(next);
      return { ok: true, player: next };
    }
    if (method === 'nft_stub') {
      return { ok: false, player: currentDoc, error: 'Connect a Sui wallet to verify NFT pass ownership.' };
    }
    return { ok: false, player: currentDoc, error: cfg.unlockCondition.label };
  }

  try {
    const res = await authedFetch('/progress/unlock-character', { characterId, method });
    const data = (await res.json()) as { player?: PlayerProgressDoc; error?: string };
    if (!res.ok || !data.player) {
      return { ok: false, player: currentDoc, error: data.error || 'Could not unlock character.' };
    }
    return { ok: true, player: data.player };
  } catch {
    return { ok: false, player: currentDoc, error: 'Network error while unlocking character.' };
  }
}

/** Counts a finished run towards missions, streak, mastery and records. */
export async function submitRun(currentDoc: PlayerProgressDoc, run: RunStats): Promise<{ player: PlayerProgressDoc; report: RunReport }> {
  const local = applyRunToJourney(currentDoc, run, getTodayUtcDateString());
  if (!inMemorySessionToken) {
    saveGuestProgress(local.player);
    return local;
  }
  const id = `run_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const sent = await sendOrQueue<{ player: PlayerProgressDoc; report: RunReport }>('/progress/run', { ...run, id });
  // Offline: the player still sees the result, and the run is sent later
  return sent && sent !== 'queued' ? sent : local;
}

/** Spends coins on an upgrade. Null when it could not be bought. */
export async function buyUpgrade(currentDoc: PlayerProgressDoc, kind: GearKind): Promise<PlayerProgressDoc | null> {
  if (!inMemorySessionToken) {
    const next = buyGear(currentDoc, kind);
    if (next) saveGuestProgress(next);
    return next;
  }
  try {
    const res = await authedFetch('/progress/upgrade', { kind });
    return res.ok ? ((await res.json()) as { player: PlayerProgressDoc }).player : null;
  } catch {
    return null;
  }
}

/** Saves the player card. Null when it could not be saved. */
export async function saveProfileCloud(currentDoc: PlayerProgressDoc, profile: ProfileDraft): Promise<PlayerProgressDoc | null> {
  const next = saveProfile(currentDoc, profile);
  if (!inMemorySessionToken) {
    if (next) saveGuestProgress(next);
    return next;
  }
  const sent = await sendOrQueue<{ player: PlayerProgressDoc }>('/progress/profile', { profile });
  return sent === 'queued' ? next : sent?.player ?? null;
}

/** Shares this device's settings with the player's others. Null when they are still waiting to be sent. */
export async function savePrefsCloud(prefs: PlayerPrefs): Promise<PlayerProgressDoc | null> {
  if (!inMemorySessionToken) return null;
  const sent = await sendOrQueue<{ player: PlayerProgressDoc }>('/progress/prefs', { prefs });
  return sent && sent !== 'queued' ? sent.player : null;
}

/** Keeps or removes a song. Null when it could not be saved. */
export async function saveTapeCloud(currentDoc: PlayerProgressDoc, tape: string, keep: boolean): Promise<PlayerProgressDoc | null> {
  const next = keepTape(currentDoc, tape, keep);
  if (!inMemorySessionToken) {
    if (next) saveGuestProgress(next);
    return next;
  }
  const sent = await sendOrQueue<{ player: PlayerProgressDoc }>('/progress/tape', { tape, keep });
  return sent === 'queued' ? next : sent?.player ?? null;
}

export async function submitLevelComplete(
  currentDoc: PlayerProgressDoc,
  metrics: LevelCompletionMetrics
): Promise<SaveResult> {
  // Always compute optimistic update locally so UI responds immediately
  const local = applyCompletionLocally(currentDoc, metrics);

  if (!inMemorySessionToken) {
    // Guest mode: persist locally in localStorage
    saveGuestProgress(local.player);
    return {
      player: local.player,
      coinsEarned: local.coinsEarned,
      newAchievements: [],
      unlockedNext: local.unlockedNext,
      syncedToCloud: false,
      offlineQueued: false,
    };
  }

  const payload: PendingLevelSave = {
    id: `save_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    game: metrics.game,
    level: metrics.level,
    score: Math.round(metrics.score),
    timeSec: Math.max(1, Math.round(metrics.timeSec * 10) / 10),
    hpPct: Math.max(0, Math.min(100, Math.round(metrics.hpPct))),
    collectiblesFound: Math.max(0, Math.round(metrics.collectiblesFound)),
    collectiblesTotal: Math.max(1, Math.round(metrics.collectiblesTotal)),
    dailyDate: metrics.dailyDate || getTodayUtcDateString(),
    playerName: metrics.playerName,
    queuedAt: new Date().toISOString(),
    owner: inMemoryWalletAddress,
  };

  try {
    const res = await authedFetch('/progress/level-complete', payload);

    if (res.status === 401) {
      clearWalletSession();
      saveGuestProgress(local.player);
      return {
        player: local.player,
        coinsEarned: local.coinsEarned,
        newAchievements: [],
        unlockedNext: local.unlockedNext,
        syncedToCloud: false,
        offlineQueued: true,
      };
    }

    if (!res.ok) {
      // Queue for retry if transient server error (5xx), otherwise keep local snapshot safely
      if (res.status >= 500) {
        const q = loadPendingQueue();
        q.push(payload);
        savePendingQueue(q);
      }
      return {
        player: local.player,
        coinsEarned: local.coinsEarned,
        newAchievements: [],
        unlockedNext: local.unlockedNext,
        syncedToCloud: false,
        offlineQueued: res.status >= 500,
      };
    }

    const data = (await res.json()) as {
      player: PlayerProgressDoc;
      coinsEarned: number;
      newAchievements: string[];
      unlockedNext: string | null;
    };
    return {
      player: data.player,
      coinsEarned: data.coinsEarned,
      newAchievements: data.newAchievements || [],
      unlockedNext: data.unlockedNext || null,
      syncedToCloud: true,
      offlineQueued: false,
    };
  } catch {
    // Offline: queue save for automatic retry when reconnected
    const q = loadPendingQueue();
    q.push(payload);
    savePendingQueue(q);
    return {
      player: local.player,
      coinsEarned: local.coinsEarned,
      newAchievements: [],
      unlockedNext: local.unlockedNext,
      syncedToCloud: false,
      offlineQueued: true,
    };
  }
}

export async function flushPendingLevelSaves(): Promise<PlayerProgressDoc | null> {
  if (!inMemorySessionToken) return null;
  const queue = loadPendingQueue();
  if (queue.length === 0) return flushPendingPosts();

  const remaining: PendingLevelSave[] = [];
  let latestPlayer: PlayerProgressDoc | null = null;

  for (const item of queue) {
    if (!isMine(item.owner)) {
      remaining.push(item);
      continue;
    }
    try {
      const res = await authedFetch('/progress/level-complete', item);
      if (res.ok) {
        const data = (await res.json()) as { player?: PlayerProgressDoc };
        if (data.player) latestPlayer = data.player;
      } else if (res.status >= 500 || res.status === 429) {
        remaining.push(item);
      }
      // Drop 4xx permanently (invalid/duplicate)
    } catch {
      remaining.push(item);
    }
  }

  savePendingQueue(remaining);
  return (await flushPendingPosts()) ?? latestPlayer;
}

export async function saveFrostwellProgress(
  current: PlayerProgressDoc,
  frostwellState: FrostwellSaveState,
  extraCoins = 0
): Promise<{ player: PlayerProgressDoc; syncedToCloud: boolean }> {
  const safeExtra = Math.max(0, Math.min(1000, Math.round(extraCoins)));
  const updated: PlayerProgressDoc = {
    ...current,
    coins: Math.max(0, Math.round((current.coins || 0) + safeExtra)),
    frostwellQuest: {
      ...frostwellState,
      updatedAt: new Date().toISOString(),
    },
  };
  if (!inMemorySessionToken) {
    saveGuestProgress(updated);
    return { player: updated, syncedToCloud: false };
  }

  try {
    const res = await authedFetch('/progress/frostwell', {
        frostwellQuest: updated.frostwellQuest,
        coinsDelta: safeExtra,
      });
    if (!res.ok) return { player: updated, syncedToCloud: false };
    const data = (await res.json()) as { player?: PlayerProgressDoc };
    return { player: data.player || updated, syncedToCloud: true };
  } catch {
    return { player: updated, syncedToCloud: false };
  }
}

export { createDefaultPlayerProgress, isLevelUnlocked };
