import React, { useRef, useState } from 'react';
import { ArrowRight, Droplets, Play, Swords, Wallet } from 'lucide-react';
import type { CharacterId, GameModeId, LevelId, RosterCharacterId, WellImpactState, YetiColorId, YetiObject } from '../types';
import { PLAYABLE_GAME_MODES, getGameModeSpec } from '../data/gameCatalog';
import { CHARACTER_ROSTER, getRosterCharacter, toRosterCharacterId } from '../data/characterRoster';
import { drawStickmanCharacter, type StickmanPose } from '../lib/stickmanRenderer';
import { masteryLevel } from '../data/journey';
import { useJourney } from '../lib/journeyContext';
import { DailyBoard } from './DailyBoard';
import { GameScene } from './GameScene';
import { HeroPortrait } from './HeroPortrait';
import { useCanvasLoop } from './useCanvasLoop';
import skyUrl from '../assets/images/sky_aurora_ridge_1797705607756.jpg';

interface LandingHeroProps {
  yeti: YetiObject | null;
  selectedCharacterId: CharacterId;
  selectedColorway: YetiColorId;
  wellImpact: WellImpactState;
  /** Straight into the level the player is up to. */
  /** Games stay locked until a wallet is connected. */
  walletNeeded: boolean;
  onPlayNow: () => void;
  onAcceptChallenge: () => void;
  upNext: { mode: GameModeId; level: LevelId };
  onLaunchMode: (gameMode: GameModeId) => void;
  onOpenHeroes: () => void;
}

/** Stage order, left to right; Lofi holds the middle. */
const LINEUP: { id: RosterCharacterId; x: number; depth: number }[] = [
  { id: 'blub', x: -3.6, depth: 0.82 },
  { id: 'scallop', x: -2.65, depth: 0.9 },
  { id: 'walrus', x: -1.7, depth: 1 },
  { id: 'ika', x: -0.8, depth: 0.88 },
  { id: 'sui_droplet', x: 0.92, depth: 0.88 },
  { id: 'node_x', x: 1.75, depth: 1 },
  { id: 'cetus', x: 2.75, depth: 0.93 },
];

const GAME_COPY: Partial<Record<GameModeId, string>> = {
  frostwell_quest: 'Take up a sword and blaster, help the villagers and light the beacon over ten quests.',
  car_racing: 'Launch snow buggies over crevasses, flip for boost and knock rivals off the road.',
  stickman_run: 'Sprint the ice shelf, double-jump the gaps and slide under the icicles.',
  stickman_wrestling: 'Twin pistols, spin kicks and slow-mo dives through ten Syndicate compounds.',
  stickman_brawl: 'Search the station for clues and reach the airlock before the imposters reach you.',
};

const CrewStage: React.FC<{ lead: RosterCharacterId; colorway: YetiColorId }> = ({ lead, colorway }) => {
  const keys = useRef(new Map<string, object>()).current;
  const cheering = useRef(new Map<string, number>()).current;
  const spots = useRef<{ id: string; x: number; w: number }[]>([]);
  const pointer = useRef(0);
  const hovered = useRef<string | null>(null);
  const clock = useRef(0);
  const [named, setNamed] = useState<RosterCharacterId | null>(null);

  const canvasRef = useCanvasLoop((ctx, w, h, t) => {
    clock.current = t;
    const compact = w < 720;
    const base = Math.min(h / 178, w / (compact ? 410 : 800));
    const unit = 92 * base;
    const floor = h - 34;

    // Whoever is picked takes the centre; Lofi fills their old spot
    const crew = LINEUP.map((c) => (c.id === lead ? { ...c, id: 'lofi_yeti' as RosterCharacterId } : c))
      .filter((c) => !compact || Math.abs(c.x) < 2)
      .sort((a, b) => a.depth - b.depth);
    const all = [...crew, { id: lead, x: 0.05, depth: 1.28 }];

    const snowline = (x: number, y: number, amp: number) => y + Math.sin(x * 0.006 + 1) * amp + Math.sin(x * 0.017) * amp * 0.4;
    const drift = (y: number, amp: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w + 20; x += 20) ctx.lineTo(x, snowline(x, y, amp));
      ctx.lineTo(w, h);
      ctx.fill();
    };
    drift(floor - 20, 7, '#7ba7ce');
    drift(floor - 5, 5, '#c4def1');

    spots.current = [];
    for (const c of all) {
      const scale = base * c.depth;
      const x = w / 2 + c.x * unit * (compact ? 0.92 : 1) + pointer.current * (c.depth - 0.7) * -26;
      const y = floor - (1.28 - c.depth) * 34 + 4;
      let key = keys.get(c.id);
      if (!key) {
        key = {};
        keys.set(c.id, key);
      }
      const since = t - (cheering.get(c.id) ?? -9);
      let pose: StickmanPose = hovered.current === c.id ? 'wave' : 'idle';
      let hop = 0;
      let landing = 0;
      if (since < 0.62) {
        const u = since / 0.62;
        pose = u < 0.45 ? 'jump' : 'fall';
        hop = 4 * u * (1 - u) * 42 * scale;
      } else if (since < 0.8) {
        pose = 'land';
        landing = (since - 0.62) / 0.18;
      } else if (since < 2.2) pose = 'victory';
      spots.current.push({ id: c.id, x, w: 40 * scale });
      drawStickmanCharacter(ctx, {
        animKey: key,
        x,
        y: y - hop,
        // The crew looks towards the middle; the lead follows the pointer
        facing: c.id === lead ? (pointer.current < -0.25 ? -1 : 1) : c.x > 0.5 ? -1 : 1,
        pose,
        animTime: t + c.x * 1.7 + 8,
        landingImpact: landing,
        scale,
        isLofiYeti: true,
        characterId: c.id,
        colorwayId: c.id === lead ? colorway : 'classic_lofi',
        hatId: 'hat_none',
        scarfId: c.id === lead ? 'scarf_lofi' : 'scarf_none',
        outfitId: 'outfit_hoodie',
        hp: 1,
        maxHp: 1,
        hideNameplate: true,
      });
    }

    drift(floor + 15, 6, '#f1f8fe');
    for (let i = 0; i < 70; i++) {
      const d = 0.35 + ((i * 7) % 11) / 13;
      const sx = (((i * 97.3 + Math.sin(t * 0.6 + i) * 22 - t * 22 * d + pointer.current * d * 30) % w) + w) % w;
      const sy = (i * 53.9 + t * 40 * d) % h;
      ctx.fillStyle = `rgba(241, 248, 254, ${0.2 + d * 0.5})`;
      ctx.beginPath();
      ctx.arc(sx, sy, d * 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  const hit = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    pointer.current = ((e.clientX - r.left) / r.width) * 2 - 1;
    const x = e.clientX - r.left;
    // The lead is drawn last, so front-most wins
    return [...spots.current].reverse().find((s) => Math.abs(s.x - x) < s.w)?.id ?? null;
  };

  return (
    <div className="absolute inset-x-0 bottom-[calc(54px+env(safe-area-inset-bottom))] h-[50%] md:bottom-0 md:h-[58%]">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="The crew: Lofi the Yeti with Walrus, Ika, Sui Droplet, Scallop, Cetus, Blub and NODE-X in the snow"
        className="h-full w-full cursor-pointer"
        onPointerMove={(e) => {
          hovered.current = hit(e);
          setNamed(hovered.current as RosterCharacterId | null);
        }}
        onPointerLeave={() => {
          hovered.current = null;
          setNamed(null);
        }}
        onPointerDown={(e) => {
          const id = hit(e);
          if (!id) return;
          cheering.set(id, clock.current);
          setNamed(id as RosterCharacterId);
        }}
      />
      {named && (
        <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#071226] px-4 py-1.5 text-sm font-bold text-white">
          {getRosterCharacter(named).name}
          <span className="ml-2 font-semibold text-sky-300">{getRosterCharacter(named).abilities.special.name}</span>
        </p>
      )}
    </div>
  );
};

export const LandingHero: React.FC<LandingHeroProps> = ({
  yeti,
  selectedCharacterId,
  selectedColorway,
  wellImpact,
  walletNeeded,
  onPlayNow,
  onAcceptChallenge,
  upNext,
  onLaunchMode,
  onOpenHeroes,
}) => {
  const { doc, challenge } = useJourney();
  const lead = toRosterCharacterId(selectedCharacterId);
  const milestone = Math.max(1, wellImpact.dropsPerWellMilestone);
  const towardNext = wellImpact.totalDropsCollected % milestone;

  return (
    <div className="bg-[#071226]">
      <section className="relative h-[100svh] min-h-[620px] overflow-hidden">
        <img src={skyUrl} alt="" className="absolute inset-0 h-full w-full object-cover object-[50%_70%]" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#071226]/80 via-[#071226]/25 to-transparent" />
        <CrewStage lead={lead} colorway={selectedColorway} />

        <div className="pointer-events-none relative mx-auto flex max-w-[1200px] flex-col items-center px-4 pt-[max(5.5rem,11svh)] text-center">
          <h1 className="title-3d-game text-[clamp(4rem,12vw,8rem)] leading-[0.95]">Frosti</h1>
          <p className="mt-5 max-w-[34rem] text-balance text-base font-medium text-sky-50 sm:text-lg">
            {challenge
              ? `${challenge.name} scored ${challenge.score.toLocaleString()} in ${getGameModeSpec(challenge.mode).name}${/^\d+$/.test(challenge.level) ? `, level ${challenge.level}` : ''}. Can you beat it?`
              : `${yeti ? `${yeti.name} is ready. ` : ''}Pick a hero from the crew and take on five fast 2D arcade games.`}
          </p>
          <div className="pointer-events-auto mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={challenge ? onAcceptChallenge : onPlayNow}
              className="arcade-btn-primary inline-flex min-h-[52px] items-center gap-2.5 rounded-xl px-8 text-base font-bold cursor-pointer"
            >
              {walletNeeded ? <Wallet className="h-5 w-5" /> : challenge ? <Swords className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
              {walletNeeded ? 'Connect wallet to play' : challenge ? `Beat ${challenge.score.toLocaleString()}` : 'Play now'}
            </button>
            <button
              type="button"
              onClick={onOpenHeroes}
              className="inline-flex min-h-[52px] items-center rounded-xl border border-sky-100/50 bg-[#071226]/60 px-6 text-base font-bold text-white transition-colors hover:bg-white hover:text-slate-950 cursor-pointer"
            >
              Choose your hero
            </button>
          </div>
        </div>
      </section>

      <DailyBoard mode={upNext.mode} level={upNext.level} onPlay={onPlayNow} walletNeeded={walletNeeded} />

      <section className="bg-[#f1f8fe] text-slate-900">
        <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-20">
          <h2 className="font-display text-3xl sm:text-4xl">Five games, one crew</h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-6">
            {PLAYABLE_GAME_MODES.map((gm, i) => (
              <button
                key={gm.id}
                type="button"
                onClick={() => onLaunchMode(gm.id)}
                className={`group flex flex-col overflow-hidden rounded-2xl bg-[#071226] text-left text-white shadow-[0_14px_30px_rgba(12,48,86,0.22)] transition-transform duration-300 ease-out hover:-translate-y-1.5 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-sky-500 cursor-pointer ${i < 2 ? 'lg:col-span-3' : 'lg:col-span-2'} ${i === 0 ? 'sm:col-span-2 lg:col-span-3' : ''}`}
              >
                <span className="block h-56 w-full overflow-hidden">
                  <GameScene mode={gm.id} characterId={lead} colorwayId={selectedColorway} />
                </span>
                <span className="flex flex-1 flex-col p-5">
                  <span className="font-display text-xl">{gm.name}</span>
                  <span className="mt-2 flex-1 text-sm leading-relaxed text-slate-300">
                    {GAME_COPY[gm.id] ?? gm.subtitle}
                  </span>
                  <span className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-sky-300">
                    {walletNeeded ? 'Connect wallet to play' : 'Play'}
                    <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1.5" />
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-display text-3xl text-white sm:text-4xl">Meet the crew</h2>
          <button
            type="button"
            onClick={onOpenHeroes}
            className="inline-flex min-h-[44px] items-center gap-2 text-sm font-bold text-sky-300 hover:text-white cursor-pointer"
          >
            See stats and unlocks
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
        <ul className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {CHARACTER_ROSTER.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={onOpenHeroes}
                className="group relative block h-52 w-full overflow-hidden rounded-2xl text-left sm:h-60 cursor-pointer"
                style={{ background: `linear-gradient(165deg, ${c.colors.accentHex}66, #0d2140 72%)` }}
              >
                <span className="absolute inset-x-0 bottom-11 top-3 block transition-transform duration-300 ease-out group-hover:scale-[1.05]">
                  <HeroPortrait characterId={c.id} />
                </span>
                <span className="absolute inset-x-0 bottom-0 flex flex-col justify-end bg-[#071226] px-3.5 py-2.5">
                  <span className="truncate text-sm font-bold text-white">{c.name}</span>
                  <span className="flex justify-between gap-2 text-xs text-slate-300">
                    <span className="truncate">{c.role}</span>
                    {(doc.journey?.heroes[c.id] ?? 0) > 0 && <span className="shrink-0 font-bold text-amber-300">Mastery {masteryLevel(doc.journey!.heroes[c.id]!)}</span>}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-[1200px] px-4 pb-16 sm:px-6 sm:pb-24">
        <div className="grid items-center gap-6 rounded-2xl bg-[#0d2a4d] p-6 sm:p-9 md:grid-cols-[1fr_1.1fr]">
          <div>
            <h2 className="font-display text-2xl text-white sm:text-3xl">Every drop fills the well</h2>
            <p className="mt-2 max-w-[28rem] text-sm leading-relaxed text-sky-100">
              Drops you collect in any game count towards the shared well goal.
            </p>
          </div>
          <div>
            <div className="flex items-center justify-between gap-3 text-sm font-bold text-white tabular-nums">
              <span className="inline-flex items-center gap-2">
                <Droplets className="h-4 w-4 text-sky-300" />
                {towardNext.toLocaleString()} of {milestone.toLocaleString()} drops
              </span>
              <span className="text-sky-200">Well {wellImpact.wellsFunded + 1}</span>
            </div>
            <div className="mt-3 h-4 overflow-hidden rounded-full bg-[#071226]">
              <div
                className="relative h-full overflow-hidden rounded-full bg-gradient-to-r from-sky-500 to-cyan-200"
                style={{ width: `${Math.max(3, (towardNext / milestone) * 100)}%` }}
              >
                <span className="well-progress-sheen absolute inset-y-0 left-0 w-1/3 bg-white/40" />
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
