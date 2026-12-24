import React from 'react';
import { Loader2, Lock, Wallet } from 'lucide-react';
import type { CharacterId, GameModeId, YetiColorId } from '../types';
import { getGameModeSpec } from '../data/gameCatalog';
import { toRosterCharacterId } from '../data/characterRoster';
import { GameScene } from './GameScene';

export type WalletGateStage = 'locked' | 'connecting' | 'loading' | 'sign' | 'signing';

const COPY: Record<WalletGateStage, { title: string; body: string }> = {
  locked: { title: 'Connect your wallet to play', body: 'Your hero, stars and coins are tied to your Sui wallet. Connecting is free.' },
  connecting: { title: 'Connecting', body: 'Approve the connection in your wallet.' },
  loading: { title: 'Loading your profile', body: 'Fetching your hero and progress.' },
  sign: { title: 'Load your save', body: 'Sign a free message once. Your progress is then saved online and follows this wallet to any device.' },
  signing: { title: 'Waiting for your wallet', body: 'Approve the message in your wallet. It costs nothing.' },
};

/** Stands in for a game until a wallet is connected and its profile is ready. */
export const WalletGate: React.FC<{
  stage: WalletGateStage;
  mode: GameModeId;
  characterId: CharacterId;
  colorway: YetiColorId;
  /** Why the last attempt failed. */
  error: string | null;
  onConnect: () => void;
  onSign: () => void;
  onSkipSigning: () => void;
}> = ({ stage, mode, characterId, colorway, error, onConnect, onSign, onSkipSigning }) => {
  const { title, body } = COPY[stage];
  return (
    <section aria-label="Wallet needed" className="relative isolate flex min-h-[min(560px,72svh)] items-center justify-center overflow-hidden rounded-2xl border border-sky-400/25 px-5 py-10">
      <div className="absolute inset-0 -z-10">
        <GameScene key={mode} mode={mode} characterId={toRosterCharacterId(characterId)} colorwayId={colorway} />
        <div className="absolute inset-0 bg-[#050d1a]/75" />
      </div>
      <div className="flex max-w-md flex-col items-center text-center" aria-live="polite">
        <span className="grid h-16 w-16 place-items-center rounded-2xl bg-sky-400 text-slate-950">
          {stage === 'locked' ? <Lock className="h-7 w-7" /> : stage === 'sign' ? <Wallet className="h-7 w-7" /> : <Loader2 className="h-7 w-7 animate-spin motion-reduce:animate-none" />}
        </span>
        <p className="mt-5 text-sm font-bold text-sky-200">{getGameModeSpec(mode).name}</p>
        <h2 className="mt-1 text-balance font-display text-3xl text-white sm:text-4xl">{title}</h2>
        <p className="mt-3 text-balance text-base text-slate-200">{body}</p>
        {error && (stage === 'locked' || stage === 'sign') && (
          <p role="alert" className="mt-4 text-balance rounded-lg bg-rose-950 px-4 py-3 text-sm font-semibold text-rose-100">{error}</p>
        )}
        {(stage === 'locked' || stage === 'connecting') && (
          <button type="button" onClick={onConnect} className="arcade-btn-primary mt-6 inline-flex min-h-[52px] items-center gap-2.5 rounded-xl px-8 text-base font-bold cursor-pointer">
            <Wallet className="h-5 w-5" />
            {stage === 'locked' ? 'Connect wallet' : 'Choose a wallet'}
          </button>
        )}
        {stage === 'sign' && (
          <button type="button" onClick={onSign} className="arcade-btn-primary mt-6 inline-flex min-h-[52px] items-center gap-2.5 rounded-xl px-8 text-base font-bold cursor-pointer">
            <Wallet className="h-5 w-5" />
            Sign and play
          </button>
        )}
        {/* A way in only when signing has failed */}
        {stage === 'sign' && error && (
          <button type="button" onClick={onSkipSigning} className="mt-3 inline-flex min-h-[48px] items-center rounded-xl border border-sky-100/50 px-6 text-sm font-bold text-white transition-colors hover:bg-white hover:text-slate-950 cursor-pointer">
            Play without signing
          </button>
        )}
      </div>
    </section>
  );
};
