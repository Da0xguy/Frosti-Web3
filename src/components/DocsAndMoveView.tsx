import React, { useState } from 'react';
import { ArrowUpRight, Check, Copy } from 'lucide-react';
import type { CharacterId } from '../types';
import { PLAYABLE_GAME_MODES } from '../data/gameCatalog';
import { REGULAR_LEVELS } from '../data/levelCount';
import { COMING_SOON } from '../data/comingSoon';
import { getControls } from '../data/weapons';
import profileContract from '../../contracts/yeti_flurry_rush/sources/player_profile.move?raw';
import published from '../../contracts/yeti_flurry_rush/Published.toml?raw';

const PACKAGE_ID = published.match(/published-at = "(0x[0-9a-f]+)"/)?.[1] ?? '';

const SAVES = [
  { title: 'Game progress', body: 'Your player card, levels, coins, missions, upgrades and kept songs save to the Frosti database after every run. No wallet or fee needed.' },
  { title: 'Wallet sign-in', body: 'Sign one free message and that progress moves to your wallet, ready on any device. Sign once on each phone or computer you play on.' },
  { title: 'Hero on Sui', body: 'Save your hero from the Heroes page and it becomes a PlayerProfile object that you own on Sui Devnet.' },
  { title: 'Backup on Walrus', body: 'The same save sends a copy of your hero to Walrus storage, and your Sui profile keeps the link to it.' },
];

export const DocsAndMoveView: React.FC<{ characterId: CharacterId }> = ({ characterId }) => {
  const [copied, setCopied] = useState(false);
  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(profileContract);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be blocked; the code is still selectable
    }
  };

  return (
    <div className="mx-auto max-w-[1000px] space-y-14 pb-8">
      <header>
        <h2 className="font-display text-3xl text-white sm:text-4xl">How to play</h2>
        <p className="mt-3 max-w-2xl text-base text-slate-300">
          Open Games to see all six and pick one. Every game has {REGULAR_LEVELS} levels with a boss every fifth one. Finish a level to open the next, and earn up to three stars on each. On a phone, the same moves are buttons on the screen. Every run also writes a song, which you can play, keep and share when it ends.
        </p>
        <dl className="mt-6 divide-y divide-slate-700/70 border-y border-slate-700/70">
          {PLAYABLE_GAME_MODES.map((g) => (
            <div key={g.id} className="grid gap-3 py-5 md:grid-cols-[14rem_1fr] md:gap-6">
              <dt className="font-display text-lg text-white">{g.name}</dt>
              <dd className="flex flex-wrap gap-x-5 gap-y-2.5">
                {getControls(g.id, characterId).map(([key, action]) => (
                  <span key={key} className="inline-flex items-center gap-2 text-sm text-slate-200">
                    <kbd className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-900">{key === 'SPC' ? 'Space' : key}</kbd>
                    {action}
                  </span>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </header>

      <section>
        <h2 className="font-display text-3xl text-white">Where your progress lives</h2>
        <dl className="mt-6 grid gap-x-10 gap-y-6 sm:grid-cols-2">
          {SAVES.map((s) => (
            <div key={s.title}>
              <dt className="text-lg font-bold text-sky-300">{s.title}</dt>
              <dd className="mt-1 text-base text-slate-300">{s.body}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h2 className="font-display text-3xl text-white">The smart contract</h2>
        <p className="mt-3 max-w-2xl text-base text-slate-300">This is the contract that holds hero profiles, published on Sui Devnet. Only the wallet that created a profile can update it.</p>
        <a
          href={`https://suiscan.xyz/devnet/object/${PACKAGE_ID}`}
          target="_blank"
          rel="noreferrer"
          className="mt-4 inline-flex min-h-[44px] items-center gap-2 break-all font-mono text-sm text-sky-300 hover:text-white"
        >
          {PACKAGE_ID}
          <ArrowUpRight className="h-4 w-4 shrink-0" />
        </a>
        <div className="mt-3 overflow-hidden rounded-2xl bg-[#050E1C]">
          <div className="flex items-center justify-between gap-4 bg-[#0D1C30] px-4 py-2">
            <span className="truncate font-mono text-sm text-white">player_profile.move</span>
            <button type="button" onClick={copyCode} className="inline-flex min-h-[44px] shrink-0 items-center gap-2 px-2 text-sm font-bold text-sky-300 hover:text-white cursor-pointer">
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Copied' : 'Copy code'}
            </button>
          </div>
          <pre tabIndex={0} aria-label="Contract source code" className="max-h-[460px] overflow-auto p-4 font-mono text-xs leading-relaxed text-slate-200">{profileContract}</pre>
        </div>
      </section>

      <section>
        <h2 className="font-display text-3xl text-white">Coming soon</h2>
        <dl className="mt-6 grid gap-x-10 gap-y-6 sm:grid-cols-2">
          {COMING_SOON.map((c) => (
            <div key={c.title}>
              <dt className="text-lg font-bold text-amber-300">{c.title}</dt>
              <dd className="mt-1 text-base text-slate-300">{c.body}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
};
