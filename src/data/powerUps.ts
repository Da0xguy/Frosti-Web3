import type { GameModeId, PowerUp2DKind } from '../types';

export interface PowerUpInfo {
  mode: GameModeId;
  name: string;
  /** What it does, in a few words. */
  gives: string;
  color: string;
  /** Seconds it lasts; 0 works at once. */
  lasts: number;
  /** Kept until the player uses it. Only games with one of these show a use button. */
  stored?: true;
}

/** Every game has its own power-ups, built around what that game asks of the player. */
export const POWER_UPS: Record<PowerUp2DKind, PowerUpInfo> = {
  snowball: { mode: 'car_racing', name: 'Homing Snowball', gives: 'Chases down the racer ahead', color: '#7dd3fc', lasts: 0, stored: true },
  turbo: { mode: 'car_racing', name: 'Turbo Can', gives: 'A long burst of speed', color: '#fb7185', lasts: 0, stored: true },
  oil: { mode: 'car_racing', name: 'Oil Slick', gives: 'Drop it to spin out racers behind', color: '#c4b5fd', lasts: 0, stored: true },
  bubble: { mode: 'car_racing', name: 'Ice Bubble', gives: 'Stops the next hit', color: '#67e8f9', lasts: 10, stored: true },
  plow: { mode: 'car_racing', name: 'Snow Plow', gives: 'Smash through rocks, barrels and racers', color: '#fdba74', lasts: 8, stored: true },
  hail: { mode: 'car_racing', name: 'Hail Storm', gives: 'Hits every racer in front of you', color: '#fde047', lasts: 0, stored: true },
  wrench: { mode: 'car_racing', name: 'Pit Wrench', gives: 'Repairs the buggy', color: '#4ade80', lasts: 0, stored: true },

  board: { mode: 'stickman_run', name: 'Snowboard', gives: 'Takes one crash for you', color: '#7dd3fc', lasts: 14 },
  boots: { mode: 'stickman_run', name: 'Spring Boots', gives: 'Jump over anything', color: '#a3e635', lasts: 10 },
  jetpack: { mode: 'stickman_run', name: 'Rocket Pack', gives: 'Fly over the whole track', color: '#fb923c', lasts: 5 },
  magnet: { mode: 'stickman_run', name: 'Coin Magnet', gives: 'Pulls in coins from every lane', color: '#fcd34d', lasts: 10 },
  flare: { mode: 'stickman_run', name: 'Avalanche Flare', gives: 'Holds the snow back: +10 seconds, +25 health', color: '#4ade80', lasts: 0 },

  drones: { mode: 'shooting', name: 'Rescue Beacon', gives: 'Three crew ships join you', color: '#7dd3fc', lasts: 0 },
  spread: { mode: 'shooting', name: 'Triple Cannons', gives: 'Fire three ways', color: '#fdba74', lasts: 10 },
  field: { mode: 'shooting', name: 'Force Field', gives: 'Stops the next hit', color: '#67e8f9', lasts: 12 },
  nova: { mode: 'shooting', name: 'Nova Bomb', gives: 'Clears enemy fire and hits every ship', color: '#fde047', lasts: 0 },
  bot: { mode: 'shooting', name: 'Repair Bot', gives: 'Patches the hull', color: '#4ade80', lasts: 0 },
  tractor: { mode: 'shooting', name: 'Tractor Beam', gives: 'Pulls in space coins', color: '#c4b5fd', lasts: 11 },

  cocoa: { mode: 'frostwell_quest', name: 'Hot Cocoa', gives: 'Restores 40 health', color: '#4ade80', lasts: 0 },
  lantern: { mode: 'frostwell_quest', name: 'Ember Lantern', gives: 'Burns foes that come close', color: '#fdba74', lasts: 12 },
  armor: { mode: 'frostwell_quest', name: 'Rune Armor', gives: 'Soaks up blows', color: '#7dd3fc', lasts: 10 },
  rune: { mode: 'frostwell_quest', name: 'Weapon Rune', gives: 'Your weapon reaches further or fires more', color: '#c4b5fd', lasts: 10 },
  horn: { mode: 'frostwell_quest', name: 'War Horn', gives: 'Blow it to knock back every foe nearby', color: '#fde047', lasts: 0, stored: true },

  vest: { mode: 'stickman_wrestling', name: 'Armor Vest', gives: 'Stops bullets', color: '#7dd3fc', lasts: 10 },
  adrenaline: { mode: 'stickman_wrestling', name: 'Adrenaline', gives: 'Move faster and hit harder', color: '#fb923c', lasts: 7 },
  grenade: { mode: 'stickman_wrestling', name: 'Frost Grenade', gives: 'Throw it to blow up a whole group', color: '#fde047', lasts: 0, stored: true },
  medkit: { mode: 'stickman_wrestling', name: 'Field Medkit', gives: 'Restores 35 health', color: '#4ade80', lasts: 0 },
  crate: { mode: 'stickman_wrestling', name: 'Supply Crate', gives: 'Upgrades your weapon', color: '#fdba74', lasts: 10 },
  loot: { mode: 'stickman_wrestling', name: 'Loot Net', gives: 'Coins fly to you', color: '#fcd34d', lasts: 8 },

  suit: { mode: 'stickman_brawl', name: 'Hazard Suit', gives: 'Lasers, wires and spills cannot hurt you', color: '#fdba74', lasts: 10 },
  cloak: { mode: 'stickman_brawl', name: 'Cloak', gives: 'Imposters lose sight of you', color: '#c4b5fd', lasts: 9 },
  scanner: { mode: 'stickman_brawl', name: 'Deep Scanner', gives: 'Scans clues from across the room', color: '#fde047', lasts: 14 },
  emp: { mode: 'stickman_brawl', name: 'EMP Pulse', gives: 'Freezes every imposter for a few seconds', color: '#67e8f9', lasts: 0, stored: true },
  oxygen: { mode: 'stickman_brawl', name: 'Oxygen Tank', gives: '+15 seconds and 30 health', color: '#4ade80', lasts: 0 },
  glove: { mode: 'stickman_brawl', name: 'Magnet Glove', gives: 'Loose coins fly to you', color: '#fcd34d', lasts: 8 },
};

/** What item boxes on the race track can hold. */
export type RaceItem = 'snowball' | 'turbo' | 'oil' | 'bubble' | 'plow' | 'hail' | 'wrench';
export type StoredPower = RaceItem | 'horn' | 'grenade' | 'emp';
