import React from 'react';
import type { CharacterId } from '../types';
import { PLAYABLE_GAME_MODES } from '../data/gameCatalog';
import { REGULAR_LEVELS } from '../data/levelCount';
import { COMING_SOON } from '../data/comingSoon';
import { getControls } from '../data/weapons';
import { POWER_UPS } from '../data/powerUps';
import type { PowerUp2DKind } from '../types';
import { MysticYetiIcon } from './MysticYetiIcon';

const SAVES = [
  { title: 'Game progress', body: 'Your player card, levels, coins, missions, upgrades and kept songs save to the Frosti database after every run. No wallet or fee needed.' },
  { title: 'The same save everywhere', body: 'Connect your wallet and sign one free message on each phone or computer you use. After that your progress, heroes, weapons, colours and control settings stay in step by themselves.' },
  { title: 'Badges you own', body: 'Beat bosses, collect stars and keep your streak to earn badges. With a wallet connected you can mint each one as an NFT, and it shows on your player card.' },
];

export const DocsAndMoveView: React.FC<{ characterId: CharacterId }> = ({ characterId }) => {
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
        <h2 className="font-display text-3xl text-white">Power-ups</h2>
        <p className="mt-3 max-w-2xl text-base text-slate-300">Look for the little yetis carrying gear. Each game has its own set.</p>
        <div className="mt-6 space-y-8">
          {PLAYABLE_GAME_MODES.map((g) => (
            <div key={g.id}>
              <h3 className="font-display text-lg text-white">{g.name}</h3>
              <ul className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                {(Object.keys(POWER_UPS) as PowerUp2DKind[]).filter((kind) => POWER_UPS[kind].mode === g.id).map((kind) => (
                  <li key={kind} className="flex items-center gap-3">
                    <MysticYetiIcon kind={kind} className="h-14 w-14 shrink-0" />
                    <span className="text-sm text-slate-300">
                      <b className="block text-base" style={{ color: POWER_UPS[kind].color }}>{POWER_UPS[kind].name}</b>
                      {POWER_UPS[kind].gives}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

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
