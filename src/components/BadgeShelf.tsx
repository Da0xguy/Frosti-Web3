import React, { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Lock, Wallet } from 'lucide-react';
import type { PlayerProgressDoc } from '../types';
import { BADGES, badgeEarned, badgesLive, type OwnedBadge } from '../data/badges';
import { explainMintError } from '../lib/badgeMint';

export const badgeImage = (id: string): string => `/badges/${id}.jpg`;

interface BadgeShelfProps {
  doc: PlayerProgressDoc;
  /** Null while loading. */
  owned: OwnedBadge[] | null;
  /** The badges could not be read just now. */
  failed: boolean;
  onReload: () => void;
  walletAddress?: string;
  signedIn: boolean;
  authBusy: boolean;
  onConnect: () => void;
  onSignIn: () => void;
  onMint: (id: string) => Promise<void>;
}

const BUTTON = 'inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold cursor-pointer disabled:cursor-default disabled:opacity-70';

/** Every badge, how to earn it, and the button that puts an earned one in the player's wallet. */
export const BadgeShelf: React.FC<BadgeShelfProps> = ({ doc, owned, failed, onReload, walletAddress, signedIn, authBusy, onConnect, onSignIn, onMint }) => {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [all, setAll] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const mint = async (id: string) => {
    setBusy(id);
    setError('');
    try {
      await onMint(id);
    } catch (e) {
      if (alive.current) setError(explainMintError(e));
    }
    if (alive.current) setBusy(null);
  };

  const earned = BADGES.filter((b) => badgeEarned(b, doc)).length;
  // Closed, the shelf shows one row: badges ready to mint, then the ones nearest to earned
  const rank = (b: (typeof BADGES)[number]) => (owned?.some((o) => o.kind === b.id) ? -1 : Math.min(1, b.have(doc) / b.goal));
  const shown = all ? BADGES : [...BADGES].sort((a, b) => rank(b) - rank(a)).slice(0, 5);
  return (
    <section aria-labelledby="badges" className="rounded-2xl border border-slate-600 bg-[#13305f] p-4 text-white sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="badges" className="font-display text-2xl leading-tight sm:text-3xl">Badges</h2>
          <p className="mt-1.5 max-w-xl text-base text-sky-100">Earn a badge by playing, then mint it as an NFT. It goes to your wallet and onto your player card, and it can’t be sold or sent away.</p>
        </div>
        <p className="text-base font-bold tabular-nums text-amber-200">{earned} of {BADGES.length} earned</p>
      </div>

      {!walletAddress && (
        <button type="button" onClick={onConnect} className="arcade-btn-primary mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-xl px-6 text-sm font-bold cursor-pointer">
          <Wallet className="h-4 w-4" aria-hidden="true" /> Connect wallet to mint
        </button>
      )}
      {walletAddress && !signedIn && (
        <button type="button" disabled={authBusy} onClick={onSignIn} className="arcade-btn-primary mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-xl px-6 text-sm font-bold cursor-pointer disabled:opacity-60">
          {authBusy ? 'Loading your save…' : 'Sign in to mint'}
        </button>
      )}
      {!badgesLive && <p className="mt-4 text-sm font-bold text-amber-200">Minting opens soon. Badges you earn now will be waiting.</p>}
      {failed && (
        <p role="status" className="mt-4 text-sm text-rose-200">
          Your minted badges could not be loaded. <button type="button" onClick={onReload} className="min-h-[44px] font-bold underline cursor-pointer">Try again</button>
        </p>
      )}
      {error && <p role="alert" className="mt-4 rounded-xl bg-rose-950/70 px-4 py-3 text-base text-rose-100">{error}</p>}

      <ul className="mt-5 grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-4 xl:grid-cols-5">
        {shown.map((b, i) => {
          const mine = owned?.find((o) => o.kind === b.id);
          const have = Math.min(b.goal, b.have(doc));
          const done = Boolean(mine) || have >= b.goal;
          return (
            <li key={b.id} className={`flex min-w-0 flex-col ${all ? '' : i === 3 ? 'sm:max-lg:hidden' : i === 4 ? 'max-xl:hidden' : ''}`}>
              <div className={`relative overflow-hidden rounded-2xl border-[3px] ${mine ? 'border-amber-300' : done ? 'border-white' : 'border-slate-600'}`}>
                <img src={badgeImage(b.id)} alt="" width={512} height={512} loading="lazy" className={`block aspect-square w-full ${done ? '' : 'opacity-45 grayscale'}`} />
                {!done && <Lock className="absolute right-2 top-2 h-5 w-5" aria-label="Locked" />}
              </div>
              <h3 className="mt-2 text-base font-bold leading-tight">{b.name}</h3>
              <p className="mt-0.5 mb-2 flex-1 text-sm text-sky-100">{b.how}</p>
              {mine ? (
                <p className="flex min-h-[44px] items-center gap-1.5 text-sm font-bold text-amber-200"><Check className="h-4 w-4" aria-hidden="true" /> Minted{mine.number > 0 && `, no. ${mine.number}`}</p>
              ) : !done ? (
                <div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#071226]"><div className="h-full rounded-full bg-sky-400" style={{ width: `${(have / b.goal) * 100}%` }} /></div>
                  <p className="mt-1 text-sm tabular-nums text-sky-100">{have} of {b.goal}</p>
                </div>
              ) : walletAddress && signedIn && badgesLive && owned ? (
                <button type="button" disabled={busy !== null} onClick={() => void mint(b.id)} className={`${BUTTON} bg-amber-300 text-slate-950 enabled:hover:bg-white`}>
                  {busy === b.id && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {busy === b.id ? 'Approve in wallet' : 'Mint badge'}
                </button>
              ) : (
                <p className="flex min-h-[44px] items-center gap-1.5 text-sm font-bold text-emerald-200"><Check className="h-4 w-4" aria-hidden="true" /> Earned</p>
              )}
            </li>
          );
        })}
      </ul>
      <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="mt-5 min-h-[44px] rounded-xl border border-slate-400 px-5 text-sm font-bold hover:bg-white/10 cursor-pointer">
        {all ? 'Show fewer' : `Show all ${BADGES.length} badges`}
      </button>
    </section>
  );
};
