import crypto from 'crypto';
import type express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { bcs } from '@mysten/sui/bcs';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { BADGES, BADGE_CONTRACT, badgeEarned, badgesLive, type BadgeApproval, type OwnedBadge } from '../src/data/badges';
import type { PlayerProgressDoc } from '../src/types';
import { toWalletAddress } from './chainProfile';

const SITE = 'https://web3-frosti.vercel.app';
const APPROVAL_MS = 10 * 60 * 1000;

const client = new SuiGrpcClient({
  network: process.env.SUI_NETWORK || 'devnet',
  baseUrl: process.env.SUI_RPC_URL || 'https://fullnode.devnet.sui.io:443',
});

/** Field order mirrors Badge and Approval in badge.move. */
const BadgeBcs = bcs.struct('Badge', {
  id: bcs.Address,
  kind: bcs.string(),
  name: bcs.string(),
  description: bcs.string(),
  image_url: bcs.string(),
  player: bcs.Address,
  number: bcs.u64(),
  minted_at_ms: bcs.u64(),
});
const ApprovalBcs = bcs.struct('Approval', {
  domain: bcs.vector(bcs.u8()),
  office: bcs.Address,
  player: bcs.Address,
  kind: bcs.string(),
  name: bcs.string(),
  description: bcs.string(),
  image_url: bcs.string(),
  expires_ms: bcs.u64(),
});

async function readBadges(owner: string): Promise<OwnedBadge[]> {
  const found: OwnedBadge[] = [];
  let cursor: string | null = null;
  do {
    const page: Awaited<ReturnType<typeof client.core.listOwnedObjects<{ content: true }>>> = await client.core.listOwnedObjects({
      owner,
      type: `${BADGE_CONTRACT.packageId}::badge::Badge`,
      include: { content: true },
      cursor,
      signal: AbortSignal.timeout(7000),
    });
    for (const o of page.objects) {
      const b = BadgeBcs.parse(o.content);
      found.push({ kind: b.kind, objectId: o.objectId, number: Number(b.number), mintedAtMs: Number(b.minted_at_ms) });
    }
    cursor = page.hasNextPage ? page.cursor : null;
  } while (cursor);
  return found;
}

export function registerBadgeRoutes(
  app: express.Express,
  secret: string,
  auth: (req: Request, res: Response, next: NextFunction) => void,
  playerOf: (req: Request) => PlayerProgressDoc
): void {
  // Its own key, made from the session secret, so there is nothing extra to set up or leak
  const key = Ed25519Keypair.fromSecretKey(new Uint8Array(crypto.createHmac('sha256', secret).update('frosti-badge-signer').digest()));

  app.get('/api/badges', (_req, res) => res.json({ live: badgesLive, signer: Buffer.from(key.getPublicKey().toRawBytes()).toString('hex') }));

  app.get('/api/badges/:address', async (req, res) => {
    const owner = toWalletAddress(req.params.address);
    if (!owner) return res.status(400).json({ error: 'Not a valid Sui address' });
    if (!badgesLive) return res.json({ badges: [] });
    try {
      return res.json({ badges: await readBadges(owner) });
    } catch (error) {
      console.warn('Could not read badges.', error instanceof Error ? error.message : error);
      return res.status(503).json({ error: 'Sui did not answer. Try again in a moment.' });
    }
  });

  app.post('/progress/badge', auth, async (req, res) => {
    const spec = BADGES.find((b) => b.id === (req.body as { badge?: unknown } | undefined)?.badge);
    if (!spec) return res.status(400).json({ error: 'Unknown badge.' });
    if (!badgesLive) return res.status(503).json({ error: 'Badges are not open for minting yet.' });
    const doc = playerOf(req);
    const player = toWalletAddress(doc.walletAddress);
    if (!player) return res.status(403).json({ error: 'Connect and sign in with your wallet first.' });
    if (!badgeEarned(spec, doc)) return res.status(403).json({ error: `Not earned yet. ${spec.how}.` });
    const approval = {
      kind: spec.id,
      name: spec.name,
      description: `${spec.how}. Earned in Frosti.`,
      imageUrl: `${SITE}/badges/${spec.id}.jpg`,
      expiresMs: Date.now() + APPROVAL_MS,
    };
    const signed = await key.sign(
      ApprovalBcs.serialize({
        domain: [...Buffer.from('frosti-badge-v1')],
        office: BADGE_CONTRACT.officeId,
        player,
        kind: approval.kind,
        name: approval.name,
        description: approval.description,
        image_url: approval.imageUrl,
        expires_ms: approval.expiresMs,
      }).toBytes()
    );
    return res.json({ approval: { ...approval, signature: Buffer.from(signed).toString('hex') } satisfies BadgeApproval });
  });
}
