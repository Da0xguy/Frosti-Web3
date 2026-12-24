import { bcs } from '@mysten/sui/bcs';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { isValidSuiAddress, normalizeSuiAddress } from '@mysten/sui/utils';
import type { CharacterId, OnChainProfile, WalletChainInfo, YetiColorId, YetiObject } from '../src/types';
import { ROSTER_IDS } from '../src/data/characterRoster';
import { YETI_COLORWAYS } from '../src/data/gameCatalog';

const PACKAGE_ID = (process.env.PLAYER_PROFILE_PACKAGE_ID || process.env.VITE_PLAYER_PROFILE_PACKAGE_ID || '').trim();
export const configured = PACKAGE_ID.startsWith('0x') && isValidSuiAddress(normalizeSuiAddress(PACKAGE_ID));

const client = new SuiGrpcClient({
  network: process.env.SUI_NETWORK || 'devnet',
  baseUrl: process.env.SUI_RPC_URL || 'https://fullnode.devnet.sui.io:443',
});

/** Field order mirrors PlayerProfile in player_profile.move. */
const PlayerProfileBcs = bcs.struct('PlayerProfile', {
  id: bcs.Address,
  wallet_address: bcs.Address,
  display_name: bcs.string(),
  character_id: bcs.string(),
  yeti_name: bcs.string(),
  colorway: bcs.string(),
  custom_colors_json: bcs.string(),
  equipped_hat: bcs.string(),
  equipped_scarf: bcs.string(),
  equipped_outfit: bcs.string(),
  equipped_trail: bcs.string(),
  level: bcs.u64(),
  xp: bcs.u64(),
  frost_gems: bcs.u64(),
  well_drops_contributed: bcs.u64(),
  high_score: bcs.u64(),
  runs_completed: bcs.u64(),
  walrus_blob_id: bcs.string(),
  walrus_url: bcs.string(),
  created_at_ms: bcs.u64(),
  updated_at_ms: bcs.u64(),
});

export function toWalletAddress(raw: string): string | null {
  const address = normalizeSuiAddress(raw.trim());
  return raw.trim().startsWith('0x') && isValidSuiAddress(address) ? address : null;
}

function withTimeout<T>(work: Promise<T>, ms = 7000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Sui node timed out')), ms);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

export async function readOnChainProfile(address: string): Promise<OnChainProfile | null> {
  if (!configured) return null;
  const { objects } = await withTimeout(
    client.core.listOwnedObjects({
      owner: address,
      type: `${PACKAGE_ID}::player_profile::PlayerProfile`,
      include: { content: true },
    })
  );
  const profiles = objects
    .map((object): OnChainProfile => {
      const p = PlayerProfileBcs.parse(object.content);
      return {
        objectId: object.objectId,
        walletAddress: p.wallet_address,
        displayName: p.display_name,
        characterId: p.character_id,
        yetiName: p.yeti_name,
        colorway: p.colorway,
        customColorsJson: p.custom_colors_json,
        equipped: { hat: p.equipped_hat, scarf: p.equipped_scarf, outfit: p.equipped_outfit, trail: p.equipped_trail },
        level: Number(p.level),
        xp: Number(p.xp),
        frostGems: Number(p.frost_gems),
        wellDropsContributed: Number(p.well_drops_contributed),
        highScore: Number(p.high_score),
        runsCompleted: Number(p.runs_completed),
        walrusBlobId: p.walrus_blob_id,
        walrusUrl: p.walrus_url,
        updatedAtMs: Number(p.updated_at_ms),
      };
    })
    // Profiles can be transferred; only one written by this wallet counts
    .filter((p) => p.walletAddress === address);
  profiles.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  return profiles[0] ?? null;
}

export async function readWallet(address: string): Promise<WalletChainInfo> {
  const [balance, profile] = await Promise.allSettled([
    // The balance is only for show, so a slow node must not keep the player waiting
    withTimeout(client.core.getBalance({ owner: address }), 2000),
    readOnChainProfile(address),
  ]);
  if (profile.status === 'rejected') console.warn('Could not read the on-chain profile.', profile.reason);
  return {
    address,
    configured,
    packageId: configured ? PACKAGE_ID : null,
    online: balance.status === 'fulfilled' && profile.status === 'fulfilled',
    balanceMist: balance.status === 'fulfilled' ? balance.value.balance.balance : null,
    profile: profile.status === 'fulfilled' ? profile.value : null,
  };
}

const clamp = (value: number, max: number): number => Math.max(0, Math.min(max, Math.floor(value) || 0));

function parseColors(json: string): YetiObject['customColors'] {
  try {
    const raw = JSON.parse(json) as Record<string, unknown>;
    const colors = Object.fromEntries(
      Object.entries(raw).filter(([, v]) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v))
    );
    return Object.keys(colors).length > 0 ? (colors as YetiObject['customColors']) : undefined;
  } catch {
    return undefined;
  }
}

/** Rebuilds a playable hero from chain data. Owners write these fields themselves, so they are bounded. */
export function heroFromChain(profile: OnChainProfile): YetiObject {
  const level = Math.max(1, clamp(profile.level, 100));
  const { hat, scarf, outfit, trail } = profile.equipped;
  return {
    objectId: profile.objectId,
    ownerAddress: profile.walletAddress,
    authMethod: 'Sui Wallet',
    name: (profile.yetiName || profile.displayName || 'Lofi Cub').slice(0, 24),
    characterId: (ROSTER_IDS as string[]).includes(profile.characterId)
      ? (profile.characterId as CharacterId)
      : 'lofi_yeti',
    colorway: YETI_COLORWAYS.some((c) => c.id === profile.colorway)
      ? (profile.colorway as YetiColorId)
      : 'classic_lofi',
    customColors: parseColors(profile.customColorsJson),
    stage: 'Frost Cub',
    level,
    xp: clamp(profile.xp, 1_000_000),
    frostGems: clamp(profile.frostGems, 2_000),
    wellDropsContributed: clamp(profile.wellDropsContributed, 1_000_000),
    highScore: clamp(profile.highScore, 200_000),
    runsCompleted: clamp(profile.runsCompleted, 100_000),
    version: 1,
    mapsPlayed: [],
    totalHits: 0,
    cratesSmashed: 0,
    tasksCompleted: 0,
    claimedQuests: [],
    equipped: { hat, scarf, outfit, trail },
    unlockedCosmetics: [...new Set(['hat_goggles', 'scarf_lofi', 'outfit_hoodie', 'trail_powder', hat, scarf, outfit, trail])],
    recentPtbs: [],
    recentRuns: [],
  };
}
