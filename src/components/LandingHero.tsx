import React from 'react';
import { ArrowRight, Play, Swords, Wallet } from 'lucide-react';
import type { CharacterId, GameModeId, LevelId, RosterCharacterId, YetiColorId, YetiObject } from '../types';
import { PLAYABLE_GAME_MODES, getGameModeSpec } from '../data/gameCatalog';
import { CHARACTER_ROSTER, toRosterCharacterId } from '../data/characterRoster';
import { getHeroWeapon } from '../data/weapons';
import type { OwnedBadge } from '../data/badges';
import { masteryLevel } from '../data/journey';
import { useJourney } from '../lib/journeyContext';
import { COMING_SOON } from '../data/comingSoon';
import { DailyBoard } from './DailyBoard';
import { GameScene } from './GameScene';
import { TapeShelf } from './FrostTape';
import { HeroPortrait } from './HeroPortrait';
import { ProfileSection } from './PlayerProfile';
import { FlightScene } from './landing/FlightScene';
import { HushScene } from './landing/HushScene';
import { HeroStage } from './landing/HeroStage';
import { Curtain, Reveal, useScrollProgress } from './landing/motion';

interface LandingHeroProps {
  yeti: YetiObject | null;
  selectedCharacterId: CharacterId;
  selectedColorway: YetiColorId;
  hasWallet: boolean;
  /** To the list of games. */
  onPlayNow: () => void;
  /** Straight into the level the player is up to. */
  onResume: () => void;
  onAcceptChallenge: () => void;
  upNext: { mode: GameModeId; level: LevelId };
  onLaunchMode: (gameMode: GameModeId) => void;
  onOpenHeroes: () => void;
  onConnectWallet: () => void;
  badges?: OwnedBadge[] | null;
  onEditProfile: () => void;
}

const WALLET_REASONS = [
  { title: 'Keep your progress', body: 'Without a wallet, only this browser can open your save. Clear it or lose your phone and you can’t get back in.' },
  { title: 'Bring in new heroes', body: 'Seven more heroes can join you, each with their own weapon and move. Earn them with levels or coins.' },
  { title: 'Play on any device', body: 'Start on your phone and carry on from your computer, with the same profile and heroes.' },
];

const GAME_COPY: Partial<Record<GameModeId, string>> = {
  frostwell_quest: 'Take your hero’s weapon, help the villagers and light the beacon over thirty quests.',
  car_racing: 'Smash item boxes, drift for speed and fire at rivals who fire right back.',
  shooting: 'Fly your own ship, grow your crew at the gates and take down giant bosses.',
  stickman_run: 'Outrun the avalanche on three lanes. Jump, slide and run along sled roofs.',
  stickman_wrestling: 'Fight and slow-mo dive through thirty Syndicate compounds.',
  stickman_brawl: 'Search the station for clues and reach the airlock before the imposters reach you.',
};

const CLOUDS = [
  { top: '9%', width: 460, time: 95, start: -20, far: 0.5 },
  { top: '24%', width: 300, time: 70, start: -52, far: 0.75 },
  { top: '38%', width: 560, time: 120, start: -88, far: 0.55 },
  { top: '16%', width: 240, time: 58, start: -34, far: 0.85 },
];

const Cloud: React.FC<{ cloud: (typeof CLOUDS)[number] }> = ({ cloud }) => (
  <svg
    viewBox="0 0 400 130"
    aria-hidden="true"
    className="cloud-drift absolute left-0 max-w-[75vw]"
    style={{ top: cloud.top, width: cloud.width, opacity: cloud.far, animationDuration: `${cloud.time}s`, animationDelay: `${cloud.start}s` }}
  >
    <path fill="#e4f3fc" d="M6 104c34-4 44-30 78-31 12-34 62-46 92-22 22-26 74-22 88 8 38-8 64 10 70 28 24-2 44 8 60 17-58 14-120 6-176 12-70 8-142 4-212-12Z" />
  </svg>
);

const MARQUEE = Array.from({ length: 8 }, (_, i) => i);

/** Left column climbs while the right one sinks. */
const CREW_COLUMNS = [CHARACTER_ROSTER.filter((_, i) => i % 2 === 0), CHARACTER_ROSTER.filter((_, i) => i % 2 === 1)];

/** Two heroes squaring up, and a line of strangers still in the dark. */
const SOON_ART: Record<(typeof COMING_SOON)[number]['id'], { heroes: RosterCharacterId[]; hidden: boolean; backdrop: string }> = {
  online: { heroes: ['ika', 'walrus'], hidden: false, backdrop: 'linear-gradient(100deg, #b91c4b 0 50%, #0f766e 50% 100%)' },
  games: { heroes: ['scallop', 'node_x', 'blub'], hidden: true, backdrop: 'linear-gradient(180deg, #f59e0b, #fcd34d)' },
};

export const LandingHero: React.FC<LandingHeroProps> = ({
  yeti,
  selectedCharacterId,
  selectedColorway,
  hasWallet,
  onPlayNow,
  onResume,
  onAcceptChallenge,
  upNext,
  onLaunchMode,
  onOpenHeroes,
  onConnectWallet,
  badges,
  onEditProfile,
}) => {
  const { doc, challenge } = useJourney();
  const lead = toRosterCharacterId(selectedCharacterId);
  const heroRef = useScrollProgress<HTMLElement>();
  const crewRef = useScrollProgress<HTMLElement>();

  return (
    <div className="bg-[#071226]">
      <Curtain />
      <section ref={heroRef} className="ice-grain relative h-[100svh] min-h-[640px] overflow-hidden bg-[linear-gradient(#4c9bcf,#8fc4e6_38%,#dcebf8_62%,#3f86c4_72%)]">
        <div className="hero-sky absolute inset-0">
          {CLOUDS.map((c) => <Cloud key={c.top} cloud={c} />)}
        </div>
        <h1 className="hero-name title-3d-game pointer-events-none absolute inset-x-0 top-[clamp(5.5rem,12svh,7.5rem)] text-center text-[min(27vw,42svh)] leading-[0.95] lg:text-[min(23vw,44svh)]">Frosti</h1>
        <div className="absolute inset-x-0 top-0 bottom-[calc(54px+env(safe-area-inset-bottom))] md:bottom-0">
          <HeroStage lead={lead} colorway={selectedColorway} />
          <div className="hero-copy pointer-events-none absolute inset-x-0 bottom-5 flex flex-col items-center px-4 text-center md:bottom-8">
            <p className="max-w-[34rem] text-balance text-base font-bold text-[#071226] sm:text-lg">
              {challenge
                ? `${challenge.name} scored ${challenge.score.toLocaleString()} in ${getGameModeSpec(challenge.mode).name}${/^\d+$/.test(challenge.level) ? `, level ${challenge.level}` : ''}. Can you beat it?`
                : `${doc.journey?.profile ? `Hey, ${doc.journey.profile.name}! ` : yeti ? `${yeti.name} is ready. ` : ''}Six fast arcade games. Every run becomes a song.`}
            </p>
            <div className="pointer-events-auto mt-4 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={challenge ? onAcceptChallenge : onPlayNow}
                className="ice-press inline-flex min-h-[54px] items-center gap-2.5 rounded-xl bg-[#071226] px-7 text-base font-bold text-white hover:bg-white hover:text-[#071226] sm:px-9 cursor-pointer"
              >
                {challenge ? <Swords className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
                {challenge ? `Beat ${challenge.score.toLocaleString()}` : 'Play now'}
              </button>
              <button
                type="button"
                onClick={onOpenHeroes}
                className="ice-press inline-flex min-h-[54px] items-center rounded-xl border-2 border-[#071226] bg-white/85 px-5 text-base font-bold text-[#071226] hover:bg-white sm:px-7 cursor-pointer"
              >
                {hasWallet ? 'Choose your hero' : 'See the heroes'}
              </button>
            </div>
          </div>
          <p aria-hidden="true" className="hero-tag pointer-events-none absolute bottom-12 right-8 hidden text-center font-display text-3xl leading-tight text-white lg:block xl:right-16 xl:text-4xl">Free to play.<br />Hard to stop.</p>
        </div>
      </section>

      <div aria-hidden="true" className="relative z-10 overflow-hidden border-y-2 border-white bg-[#0b1a33] py-3 sm:py-4">
        <div className="marquee-run flex w-max">
          {MARQUEE.map((i) => (
            <span key={i} className="marquee-words whitespace-nowrap pr-10 font-display text-4xl sm:text-6xl">You play. It writes a song.</span>
          ))}
        </div>
      </div>

      <HushScene lead={lead} colorway={selectedColorway} onPlay={onPlayNow} />

      <FlightScene lead={lead} colorway={selectedColorway} />

      <section className="ice-grain relative bg-[linear-gradient(#3a6fc4,#3557ae)] text-white">
        <div className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6 sm:py-24">
          <Reveal><h2 className="ice-title text-balance text-center font-display text-[clamp(2.6rem,7vw,5rem)] leading-none">Six games, one crew</h2></Reveal>
          <div className="mt-10 grid gap-6 sm:mt-14 sm:grid-cols-2 lg:grid-cols-3">
            {PLAYABLE_GAME_MODES.map((gm, i) => (
              <Reveal key={gm.id} delay={(i % 3) * 90} tilt={i % 2 ? 3 : -3} className="flex">
                <button
                  type="button"
                  onClick={() => onLaunchMode(gm.id)}
                  className="ice-card game-card group flex w-full flex-col overflow-hidden rounded-2xl bg-[#13305f] text-left focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-white cursor-pointer"
                >
                  <span className="block h-56 w-full overflow-hidden">
                    <GameScene mode={gm.id} characterId={lead} colorwayId={selectedColorway} />
                  </span>
                  <span className="flex flex-1 flex-col p-5">
                    <span className="font-display text-2xl">{gm.name}</span>
                    <span className="mt-2 flex-1 text-base leading-relaxed text-sky-100">
                      {GAME_COPY[gm.id] ?? gm.subtitle}
                    </span>
                    <span className="mt-4 inline-flex items-center gap-2 text-base font-bold text-amber-300">
                      Play
                      <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1.5" />
                    </span>
                  </span>
                </button>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section ref={crewRef} className="ice-grain relative overflow-clip bg-[linear-gradient(#3557ae,#2b2f7a)] text-white">
        <div className="mx-auto grid max-w-[1200px] gap-10 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
          <div className="lg:sticky lg:top-32 lg:self-start">
            <Reveal tilt={-2}>
              <h2 className="ice-title font-display text-[clamp(2.6rem,7vw,5rem)] leading-none">Meet the crew</h2>
              <p className="mt-5 max-w-md text-lg font-medium text-sky-100">Eight heroes, each with their own weapon, their own special move and their own instrument in your songs.</p>
              <button type="button" onClick={onOpenHeroes} className="ice-press mt-7 inline-flex min-h-[54px] items-center gap-2.5 rounded-xl bg-white px-7 text-base font-bold text-[#071226] hover:bg-amber-300 cursor-pointer">
                See stats and unlocks
                <ArrowRight className="h-4 w-4" />
              </button>
            </Reveal>
          </div>
          <div className="grid grid-cols-2 gap-4 py-10 sm:gap-6 sm:py-16">
            {CREW_COLUMNS.map((column, side) => (
              <ul key={side} className={`grid gap-4 sm:gap-6 ${side ? 'crew-sink' : 'crew-climb'}`}>
                {column.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={onOpenHeroes}
                      className="ice-card group block w-full overflow-hidden rounded-2xl text-left cursor-pointer"
                      style={{ background: c.colors.accentHex }}
                    >
                      <span className="block h-44 pt-3 transition-transform duration-300 ease-out group-hover:scale-[1.06] sm:h-64">
                        <HeroPortrait characterId={c.id} />
                      </span>
                      <span className="relative block bg-[#0b1a33] px-4 py-3">
                        <span className="block truncate text-base font-bold">{c.name}</span>
                        <span className="flex justify-between gap-2 text-sm text-slate-300">
                          <span className="truncate">{getHeroWeapon(c.id).name}</span>
                          {(doc.journey?.heroes[c.id] ?? 0) > 0 && <span className="shrink-0 font-bold text-amber-300">Mastery {masteryLevel(doc.journey!.heroes[c.id]!)}</span>}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>
      </section>

      <ProfileSection doc={doc} hero={lead} badges={badges} onEdit={onEditProfile} />

      <TapeShelf onPlay={onPlayNow} />

      <DailyBoard mode={upNext.mode} level={upNext.level} onPlay={onResume} />

      <section className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-20">
        <Reveal><h2 className="font-display text-3xl text-white sm:text-4xl">Coming soon</h2></Reveal>
        <ul className="mt-8 grid gap-5 md:grid-cols-2">
          {COMING_SOON.map((c) => {
            const art = SOON_ART[c.id];
            return (
              <li key={c.id} className="overflow-hidden rounded-2xl bg-[#0d2140]">
                <div aria-hidden="true" className="relative flex h-52 items-end justify-center" style={{ background: art.backdrop }}>
                  {art.heroes.map((id) => (
                    <span key={id} className="h-44 min-w-0 flex-1">
                      <HeroPortrait characterId={id} className={art.hidden ? 'brightness-0' : ''} />
                    </span>
                  ))}
                  {!art.hidden && <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 font-display text-5xl text-white">VS</span>}
                </div>
                <div className="p-5">
                  <h3 className="font-display text-xl text-white">{c.title}</h3>
                  <p className="mt-2 text-base text-slate-300">{c.body}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {!hasWallet && (
        <section className="bg-sky-400 text-slate-950">
          <div className="mx-auto grid max-w-[1200px] gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <h2 className="text-balance font-display text-3xl sm:text-4xl">Why connect a wallet?</h2>
              <p className="mt-3 max-w-md text-base font-medium">You can play everything without one. Connecting is free and keeps what you earn.</p>
              <button type="button" onClick={onConnectWallet} className="mt-6 inline-flex min-h-[52px] items-center gap-2.5 rounded-xl bg-[#071226] px-7 text-base font-bold text-white transition-colors hover:bg-white hover:text-slate-950 cursor-pointer">
                <Wallet className="h-5 w-5" />
                Connect wallet
              </button>
            </div>
            <dl className="divide-y divide-slate-950/25 border-y border-slate-950/25">
              {WALLET_REASONS.map((r) => (
                <div key={r.title} className="grid gap-1 py-5 sm:grid-cols-[13rem_1fr] sm:gap-6">
                  <dt className="text-lg font-bold">{r.title}</dt>
                  <dd className="text-base font-medium">{r.body}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      )}
    </div>
  );
};
