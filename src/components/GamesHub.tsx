import React from 'react';
import { Play, Star } from 'lucide-react';
import type { CharacterId, GameModeId, LevelId, PlayerProgressDoc, YetiColorId } from '../types';
import { PLAYABLE_GAME_MODES, getGameModeSpec } from '../data/gameCatalog';
import { REGULAR_LEVELS } from '../data/levelCount';
import { toProgressionGameKey } from '../data/levelConfigs';
import { nextLevelFor } from '../lib/journeyContext';
import { GameScene } from './GameScene';

const ABOUT: Partial<Record<GameModeId, { kind: string; line: string }>> = {
  car_racing: { kind: 'Racing', line: 'Grab item boxes, drift the bends and fight for first.' },
  shooting: { kind: 'Space battle', line: 'Fly your own ship and take down giant bosses.' },
  stickman_run: { kind: 'Endless chase', line: 'Jump, slide and outrun an avalanche.' },
  frostwell_quest: { kind: 'Adventure', line: 'Fight wolves and help the villagers.' },
  stickman_wrestling: { kind: 'Action', line: 'Raid guarded bases in slow motion.' },
  stickman_brawl: { kind: 'Escape', line: 'Find the clues before the imposters find you.' },
};

/** Every game at a glance. This is where Launch Game and Play lead. */
export const GamesHub: React.FC<{
  doc: PlayerProgressDoc;
  characterId: CharacterId;
  colorwayId: YetiColorId;
  lastPlayed: GameModeId;
  onOpen: (mode: GameModeId) => void;
  onContinue: (mode: GameModeId, level: LevelId) => void;
}> = ({ doc, characterId, colorwayId, lastPlayed, onOpen, onContinue }) => {
  const cleared = (mode: GameModeId) => Object.entries(doc.progress[toProgressionGameKey(mode)]?.levels ?? {}).filter(([id, rec]) => rec && /^\d+$/.test(id));
  // Offered only to players who have finished something, so newcomers see just the games
  const resume = [lastPlayed, ...PLAYABLE_GAME_MODES.map((g) => g.id)].find((id) => cleared(id).length > 0);
  const resumeLevel = resume && nextLevelFor(doc, resume);

  return (
    <div className="space-y-4 pb-2 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pt-1">
        <h1 className="font-display text-3xl leading-none text-white sm:text-4xl">Pick a game</h1>
        {resume && resumeLevel && (
          <button type="button" onClick={() => onContinue(resume, resumeLevel)} className="arcade-btn-primary inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold sm:w-auto cursor-pointer">
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            Continue {getGameModeSpec(resume).name}, level {resumeLevel}
          </button>
        )}
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
        {PLAYABLE_GAME_MODES.map((game) => {
          const done = cleared(game.id);
          const stars = done.reduce((n, [, rec]) => n + Math.min(3, rec.stars || 0), 0);
          const about = ABOUT[game.id];
          return (
            <li key={game.id} className="flex">
              <button
                type="button"
                onClick={() => onOpen(game.id)}
                className="group flex w-full min-w-0 flex-col overflow-hidden rounded-2xl border-2 border-slate-600 bg-[#13305f] text-left text-white transition-colors hover:border-white focus-visible:border-white focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-sky-300 cursor-pointer"
              >
                <span className="block h-[clamp(6.5rem,14svh,8.5rem)] w-full overflow-hidden sm:h-44">
                  <GameScene mode={game.id} characterId={characterId} colorwayId={colorwayId} />
                </span>
                <span className="flex flex-1 flex-col px-3 py-2.5 sm:px-4 sm:py-3.5">
                  <span className="font-display text-lg leading-tight sm:text-2xl">{game.name}</span>
                  <span className="mt-0.5 text-sm font-bold text-amber-300">{about?.kind}</span>
                  <span className="mt-1 hidden text-sm text-sky-100 sm:block">{about?.line}</span>
                  {done.length > 0 && (
                    <span className="mt-1.5 flex flex-wrap items-center gap-x-3 text-sm tabular-nums text-sky-100">
                      <span>{done.length}/{REGULAR_LEVELS} levels</span>
                      <span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" aria-label="Stars" />{stars}</span>
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
