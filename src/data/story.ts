import type { GameModeId, LevelConfig } from '../types';

/** The Hush: a silence that rolled over the ice and took every song with it. Playing brings them back. */
const PLACES: Record<string, string> = {
  dawn_village: 'The village woke to no birds and no bells. The Hush had come in the night.',
  blizzard_night: 'The storm makes no sound here. Something is eating it.',
  aurora_ridge: 'The lights used to hum. Get close and you can almost hear them.',
  ice_cave_tunnel: 'Shout in this cave and nothing comes back. The echoes are locked in the ice.',
  frozen_lake: 'A melody is trapped under the lake. Tread softly.',
  volcanic_vents: 'Down here the mountain still drums. Follow the beat before it stops.',
  storm_canyon: 'The wind forgot how to howl. Remind it.',
  neon_arcade: 'Every machine is lit and every speaker is dead.',
  orbital_space: 'Space was always quiet. Now it is quiet on purpose.',
  monarch_citadel: 'This is where the Hush keeps what it stole.',
};

export function openingLine(level: LevelConfig, mode: GameModeId): string {
  if (level.kind === 'boss') return 'This one is guarding a stolen song. Take it back.';
  if (mode === 'stickman_brawl') return 'The station’s speakers went dead, and someone on board helped the Hush do it.';
  return PLACES[level.theme?.id ?? ''] ?? 'The Hush took the music. Every run brings a song back.';
}
