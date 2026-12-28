import type { CharacterId, GameModeId, RosterCharacterId } from '../types';
import { getRosterCharacter, toRosterCharacterId } from './characterRoster';

export type BladeLook = 'sword' | 'anchor' | 'daggers' | 'trident' | 'axe' | 'lance' | 'hammer' | 'cleaver' | 'sickles' | 'katana' | 'halberd' | 'rapier';
export type GunLook = 'water' | 'cannon' | 'bubble' | 'rail' | 'repeater' | 'geyser' | 'launcher' | 'horn' | 'sprayer' | 'puffer' | 'pulse' | 'splitter';

interface WeaponBase {
  id: string;
  name: string;
  /** Fits on a thumb button. */
  short: string;
  /** Thumb-button name of the hero's own move. */
  moveShort: string;
  blurb: string;
  /** Multiplies each game's own base damage. */
  damage: number;
  color: string;
}

export interface BladeWeapon extends WeaponBase {
  kind: 'blade';
  look: BladeLook;
  reach: number;
  /** Swing length; under 1 is quicker. */
  tempo: number;
}

export interface GunWeapon extends WeaponBase {
  kind: 'gun';
  look: GunLook;
  cooldown: number;
  speed: number;
  radius: number;
  count: number;
  spread: number;
  pierce: boolean;
  /** Knocks guards open and foes off their feet. */
  heavy: boolean;
  life: number;
  mag: number;
  raceMag: number;
  sound: 'pistol' | 'cannon' | 'burst';
}

export type HeroWeapon = BladeWeapon | GunWeapon;

/** Three each, the first being the one they start with. Four heroes fight up close, four from range, and nobody carries both. */
export const HERO_WEAPONS: Record<RosterCharacterId, [HeroWeapon, HeroWeapon, HeroWeapon]> = {
  lofi_yeti: [
    {
      kind: 'blade', id: 'frost_sword', look: 'sword', name: 'Frost Sword', short: 'Sword', moveShort: 'Rush', color: '#7dd3fc',
      blurb: 'Balanced three-hit combo. The third cut throws a wave of ice.', damage: 1, reach: 1, tempo: 1,
    },
    { kind: 'blade', id: 'ice_axe', look: 'axe', name: 'Ice Axe', short: 'Axe', moveShort: 'Rush', color: '#a5f3fc', blurb: 'Slower chops that land much harder.', damage: 1.38, reach: 0.96, tempo: 1.3 },
    { kind: 'blade', id: 'ski_lance', look: 'lance', name: 'Ski Lance', short: 'Lance', moveShort: 'Rush', color: '#fda4af', blurb: 'Long, light thrusts that keep foes away.', damage: 0.84, reach: 1.32, tempo: 1.04 },
  ],
  walrus: [
    {
      kind: 'blade', id: 'vault_anchor', look: 'anchor', name: 'Vault Anchor', short: 'Anchor', moveShort: 'Slam', color: '#5eead4',
      blurb: 'Slow, wide and very heavy.', damage: 1.55, reach: 1.18, tempo: 1.4,
    },
    { kind: 'blade', id: 'harbor_hammer', look: 'hammer', name: 'Harbor Hammer', short: 'Hammer', moveShort: 'Slam', color: '#fbbf24', blurb: 'The heaviest hit in the crew, and the slowest.', damage: 1.95, reach: 1.02, tempo: 1.72 },
    { kind: 'blade', id: 'tusk_cleaver', look: 'cleaver', name: 'Tusk Cleaver', short: 'Cleaver', moveShort: 'Slam', color: '#fef3c7', blurb: 'Quicker swings for close work.', damage: 1.18, reach: 0.95, tempo: 1.06 },
  ],
  ika: [
    {
      kind: 'blade', id: 'ink_daggers', look: 'daggers', name: 'Ink Daggers', short: 'Daggers', moveShort: 'Clones', color: '#fda4c0',
      blurb: 'Twin blades. Short reach, fastest cuts in the crew.', damage: 0.72, reach: 0.86, tempo: 0.68,
    },
    { kind: 'blade', id: 'coral_sickles', look: 'sickles', name: 'Coral Sickles', short: 'Sickles', moveShort: 'Clones', color: '#fb7185', blurb: 'Hooked blades with a wider sweep.', damage: 0.84, reach: 1.02, tempo: 0.86 },
    { kind: 'blade', id: 'ink_katana', look: 'katana', name: 'Ink Katana', short: 'Katana', moveShort: 'Clones', color: '#c4b5fd', blurb: 'One long, clean cut at a time.', damage: 1.08, reach: 1.16, tempo: 1.06 },
  ],
  scallop: [
    {
      kind: 'blade', id: 'pearl_trident', look: 'trident', name: 'Pearl Trident', short: 'Trident', moveShort: 'Shell', color: '#fde68a',
      blurb: 'Longest reach. Keeps trouble at arm’s length.', damage: 0.95, reach: 1.38, tempo: 1.1,
    },
    { kind: 'blade', id: 'reef_halberd', look: 'halberd', name: 'Reef Halberd', short: 'Halberd', moveShort: 'Shell', color: '#5eead4', blurb: 'Heavy sweeps that still reach far.', damage: 1.28, reach: 1.24, tempo: 1.42 },
    { kind: 'blade', id: 'pearl_rapier', look: 'rapier', name: 'Pearl Rapier', short: 'Rapier', moveShort: 'Shell', color: '#fbcfe8', blurb: 'Fast little stabs, up close.', damage: 0.72, reach: 1.02, tempo: 0.74 },
  ],
  sui_droplet: [
    {
      kind: 'gun', id: 'tide_blaster', look: 'water', name: 'Tide Blaster', short: 'Blaster', moveShort: 'Wave', color: '#7dd3fc',
      blurb: 'Steady water jets that pass through a whole line of foes.', damage: 0.85, cooldown: 0.2, speed: 980, radius: 8,
      count: 1, spread: 0, pierce: true, heavy: false, life: 0.9, mag: 9, raceMag: 5, sound: 'pistol',
    },
    { kind: 'gun', id: 'rain_repeater', look: 'repeater', name: 'Rain Repeater', short: 'Repeater', moveShort: 'Wave', color: '#38bdf8', blurb: 'A downpour of small, quick drops.', damage: 0.46, cooldown: 0.11, speed: 1040, radius: 6, count: 1, spread: 0, pierce: false, heavy: false, life: 0.8, mag: 18, raceMag: 9, sound: 'pistol' },
    { kind: 'gun', id: 'geyser_gun', look: 'geyser', name: 'Geyser Gun', short: 'Geyser', moveShort: 'Wave', color: '#5eead4', blurb: 'Slow, wide jets that go through everyone.', damage: 1.7, cooldown: 0.42, speed: 760, radius: 14, count: 1, spread: 0, pierce: true, heavy: false, life: 0.9, mag: 6, raceMag: 4, sound: 'cannon' },
  ],
  cetus: [
    {
      kind: 'gun', id: 'hydro_cannon', look: 'cannon', name: 'Hydro Cannon', short: 'Cannon', moveShort: 'Vortex', color: '#34d399',
      blurb: 'One huge blast at a time. Breaks shields.', damage: 3.2, cooldown: 0.62, speed: 820, radius: 15,
      count: 1, spread: 0, pierce: false, heavy: true, life: 1, mag: 4, raceMag: 3, sound: 'cannon',
    },
    { kind: 'gun', id: 'depth_launcher', look: 'launcher', name: 'Depth Launcher', short: 'Launcher', moveShort: 'Vortex', color: '#fbbf24', blurb: 'Two heavy charges side by side.', damage: 2.0, cooldown: 0.76, speed: 720, radius: 12, count: 2, spread: 0.12, pierce: false, heavy: true, life: 1, mag: 4, raceMag: 3, sound: 'cannon' },
    { kind: 'gun', id: 'whale_horn', look: 'horn', name: 'Whale Horn', short: 'Horn', moveShort: 'Vortex', color: '#a5b4fc', blurb: 'A close-range blast of sound in five directions.', damage: 0.78, cooldown: 0.56, speed: 700, radius: 12, count: 5, spread: 0.16, pierce: false, heavy: true, life: 0.46, mag: 5, raceMag: 3, sound: 'burst' },
  ],
  blub: [
    {
      kind: 'gun', id: 'bubble_popper', look: 'bubble', name: 'Bubble Popper', short: 'Popper', moveShort: 'Barrage', color: '#fde047',
      blurb: 'Three bubbles a shot. Deadly close, weak far away.', damage: 0.5, cooldown: 0.27, speed: 740, radius: 9,
      count: 3, spread: 0.15, pierce: false, heavy: false, life: 0.55, mag: 8, raceMag: 5, sound: 'burst',
    },
    { kind: 'gun', id: 'foam_sprayer', look: 'sprayer', name: 'Foam Sprayer', short: 'Sprayer', moveShort: 'Barrage', color: '#f9a8d4', blurb: 'Non-stop foam at very short range.', damage: 0.36, cooldown: 0.12, speed: 620, radius: 10, count: 2, spread: 0.2, pierce: false, heavy: false, life: 0.4, mag: 18, raceMag: 9, sound: 'burst' },
    { kind: 'gun', id: 'puffer_cannon', look: 'puffer', name: 'Puffer Cannon', short: 'Puffer', moveShort: 'Barrage', color: '#fb923c', blurb: 'One fat, spiky bubble that flies far.', damage: 1.95, cooldown: 0.5, speed: 640, radius: 17, count: 1, spread: 0, pierce: false, heavy: true, life: 1.1, mag: 5, raceMag: 3, sound: 'cannon' },
  ],
  node_x: [
    {
      kind: 'gun', id: 'rail_rifle', look: 'rail', name: 'Rail Rifle', short: 'Rail', moveShort: 'Overload', color: '#67e8f9',
      blurb: 'Slow, precise bolts that cross the screen and pierce everything.', damage: 2.1, cooldown: 0.44, speed: 1500, radius: 6,
      count: 1, spread: 0, pierce: true, heavy: false, life: 1, mag: 5, raceMag: 4, sound: 'cannon',
    },
    { kind: 'gun', id: 'pulse_carbine', look: 'pulse', name: 'Pulse Carbine', short: 'Pulse', moveShort: 'Overload', color: '#a78bfa', blurb: 'Rapid bolts for a steadier fight.', damage: 0.72, cooldown: 0.16, speed: 1300, radius: 5, count: 1, spread: 0, pierce: false, heavy: false, life: 0.9, mag: 14, raceMag: 8, sound: 'pistol' },
    { kind: 'gun', id: 'arc_splitter', look: 'splitter', name: 'Arc Splitter', short: 'Splitter', moveShort: 'Overload', color: '#4ade80', blurb: 'Three piercing bolts in a fan.', damage: 0.88, cooldown: 0.46, speed: 1250, radius: 6, count: 3, spread: 0.13, pierce: true, heavy: false, life: 0.7, mag: 5, raceMag: 4, sound: 'burst' },
  ],
};

/** The player's pick for each hero. */
export type WeaponChoices = Partial<Record<RosterCharacterId, string>>;
let choices: WeaponChoices = {};

/** Tells every game and preview which weapons the player has picked. */
export const setWeaponChoices = (next: WeaponChoices): void => { choices = next; };

/** What this hero carries for the player. */
export function getHeroWeapon(id?: CharacterId | string): HeroWeapon {
  const hero = toRosterCharacterId(id);
  return HERO_WEAPONS[hero].find((w) => w.id === choices[hero]) ?? HERO_WEAPONS[hero][0];
}

/** What a rival carries, whatever the player has picked. */
export const getStarterWeapon = (id?: CharacterId | string): HeroWeapon => HERO_WEAPONS[toRosterCharacterId(id)][0];

/** Only the keys this game uses, named after what this hero carries. */
export function getControls(mode: GameModeId, id?: CharacterId | string): [key: string, action: string][] {
  const weapon: [string, string] = ['J', getHeroWeapon(id).name];
  const move: [string, string] = ['L', getRosterCharacter(toRosterCharacterId(id)).abilities.special.name];
  switch (mode) {
    case 'car_racing':
      return [['A/D', 'Steer'], ['W/S', 'Gas / brake'], ['S+A/D', 'Drift'], ['SPC', 'Nitro'], ['K', 'Hop, flip'], weapon, move, ['Q', 'Use item'], ['C', 'View']];
    case 'frostwell_quest':
      return [['A/D', 'Move'], ['W', 'Jump'], weapon, ['SPC', 'Dash'], move, ['Q', 'War Horn'], ['E', 'Use']];
    case 'stickman_run':
      return [['A/D', 'Change lane'], ['W', 'Jump, twice to flip'], ['S', 'Slide'], weapon, move];
    case 'shooting':
      return [['WASD', 'Fly'], ['SPC', 'Roll through fire'], move];
    case 'stickman_brawl':
      return [['A/D', 'Move'], ['W/S', 'Jump / climb'], ['E', 'Scan clue'], ['R', 'Radar'], weapon, ['SPC', 'Dash'], move, ['Q', 'EMP']];
    default:
      return [['A/D', 'Move'], ['W', 'Jump'], weapon, ['SPC', 'Slow-mo dive'], move, ['Q', 'Grenade']];
  }
}
