import { Transaction } from '@mysten/sui/transactions';
import { BADGE_CONTRACT, badgesLive, type BadgeApproval, type OwnedBadge } from '../data/badges';
import { explainWalletError } from '../dapp-kit';
import { authedFetch } from './progressionClient';

interface Signer {
  signAndExecuteTransaction: (args: { transaction: Transaction }) => Promise<unknown>;
}

/** Badges a wallet holds on Sui. */
export async function loadBadges(address: string): Promise<OwnedBadge[]> {
  if (!badgesLive) return [];
  const res = await fetch(`/api/badges/${encodeURIComponent(address)}`);
  const data = (await res.json()) as { badges?: OwnedBadge[]; error?: string };
  if (!res.ok || !data.badges) throw new Error(data.error || 'Your badges could not be loaded.');
  return data.badges;
}

const bytes = (hex: string): number[] => (hex.match(/../g) ?? []).map((b) => parseInt(b, 16));

/** Asks the server to confirm the badge was earned, then has the wallet mint it. */
export async function mintBadge(id: string, signer: Signer): Promise<void> {
  const res = await authedFetch('/progress/badge', { badge: id });
  const data = (await res.json()) as { approval?: BadgeApproval; error?: string };
  if (!res.ok || !data.approval) throw new Error(data.error || 'The badge could not be approved. Try again.');
  const a = data.approval;
  const tx = new Transaction();
  tx.moveCall({
    target: `${BADGE_CONTRACT.packageId}::badge::mint`,
    arguments: [
      tx.object(BADGE_CONTRACT.officeId),
      tx.pure.string(a.kind),
      tx.pure.string(a.name),
      tx.pure.string(a.description),
      tx.pure.string(a.imageUrl),
      tx.pure.u64(a.expiresMs),
      tx.pure.vector('u8', bytes(a.signature)),
      tx.object.clock(),
    ],
  });
  const result = (await signer.signAndExecuteTransaction({ transaction: tx })) as { FailedTransaction?: { status?: { error?: { message?: string } } } };
  if (result?.FailedTransaction) throw new Error(result.FailedTransaction.status?.error?.message || 'Sui did not accept it.');
}

export function explainMintError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/insufficient|no valid gas|gas coin|balance/i.test(message)) return 'Your wallet needs a little free Devnet SUI for the network fee. Get some at faucet.sui.io, then try again.';
  if (/EAlreadyMinted|abort code: 3\b/i.test(message)) return 'This wallet already has that badge. Refresh to see it.';
  if (/abort code: 2\b/i.test(message)) return 'That took a little too long to approve. Mint it again.';
  if (/^(Not earned|Badges are not|Connect and sign|The badge could|Session|Wallet session|Saves are)/.test(message)) return message;
  return explainWalletError(error);
}
