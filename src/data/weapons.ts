import type { CharacterId, GameModeId, RosterCharacterId } from '../types';
import { getRosterCharacter, toRosterCharacterId } from './characterRoster';

export type BladeLook = 'sword' | 'anchor' | 'daggers' | 'trident';
export type GunLook = 'water' | 'cannon' | 'bubble' | 'rail';

interface WeaponBase {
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

/** One weapon each: four heroes fight up close, four from range. */
const HERO_WEAPONS: Record<RosterCharacterId, HeroWeapon> = {
  lofi_yeti: {
    kind: 'blade', look: 'sword', name: 'Frost Sword', short: 'Sword', moveShort: 'Rush', color: '#7dd3fc',
    blurb: 'Balanced three-hit combo. The third cut throws a wave of ice.', damage: 1, reach: 1, tempo: 1,
  },
  walrus: {
    kind: 'blade', look: 'anchor', name: 'Vault Anchor', short: 'Anchor', moveShort: 'Slam', color: '#5eead4',
    blurb: 'Slow, wide and very heavy.', damage: 1.55, reach: 1.18, tempo: 1.4,
  },
  ika: {
    kind: 'blade', look: 'daggers', name: 'Ink Daggers', short: 'Daggers', moveShort: 'Clones', color: '#fda4c0',
    blurb: 'Twin blades. Short reach, fastest cuts in the crew.', damage: 0.72, reach: 0.86, tempo: 0.68,
  },
  scallop: {
    kind: 'blade', look: 'trident', name: 'Pearl Trident', short: 'Trident', moveShort: 'Shell', color: '#fde68a',
    blurb: 'Longest reach. Keeps trouble at arm’s length.', damage: 0.95, reach: 1.38, tempo: 1.1,
  },
  sui_droplet: {
    kind: 'gun', look: 'water', name: 'Tide Blaster', short: 'Blaster', moveShort: 'Wave', color: '#7dd3fc',
    blurb: 'Steady water jets that pass through a whole line of foes.', damage: 0.85, cooldown: 0.2, speed: 980, radius: 8,
    count: 1, spread: 0, pierce: true, heavy: false, life: 0.9, mag: 9, raceMag: 5, sound: 'pistol',
  },
  cetus: {
    kind: 'gun', look: 'cannon', name: 'Hydro Cannon', short: 'Cannon', moveShort: 'Vortex', color: '#34d399',
    blurb: 'One huge blast at a time. Breaks shields.', damage: 3.2, cooldown: 0.62, speed: 820, radius: 15,
    count: 1, spread: 0, pierce: false, heavy: true, life: 1, mag: 4, raceMag: 3, sound: 'cannon',
  },
  blub: {
    kind: 'gun', look: 'bubble', name: 'Bubble Popper', short: 'Popper', moveShort: 'Barrage', color: '#fde047',
    blurb: 'Three bubbles a shot. Deadly close, weak far away.', damage: 0.5, cooldown: 0.27, speed: 740, radius: 9,
    count: 3, spread: 0.15, pierce: false, heavy: false, life: 0.55, mag: 8, raceMag: 5, sound: 'burst',
  },
  node_x: {
    kind: 'gun', look: 'rail', name: 'Rail Rifle', short: 'Rail', moveShort: 'Overload', color: '#67e8f9',
    blurb: 'Slow, precise bolts that cross the screen and pierce everything.', damage: 2.1, cooldown: 0.44, speed: 1500, radius: 6,
    count: 1, spread: 0, pierce: true, heavy: false, life: 1, mag: 5, raceMag: 4, sound: 'cannon',
  },
};

export function getHeroWeapon(id?: CharacterId | string): HeroWeapon {
  return HERO_WEAPONS[toRosterCharacterId(id)];
}

/** Either weapon pick-up powers up whatever the hero carries. */
export function weaponBoostKind(id?: CharacterId | string): 'frost_blade' | 'triple_shot' {
  return getHeroWeapon(id).kind === 'blade' ? 'frost_blade' : 'triple_shot';
}

/** Only the keys this game uses, named after what this hero carries. */
export function getControls(mode: GameModeId, id?: CharacterId | string): [key: string, action: string][] {
  const weapon: [string, string] = ['J', getHeroWeapon(id).name];
  const move: [string, string] = ['L', getRosterCharacter(toRosterCharacterId(id)).abilities.special.name];
  switch (mode) {
    case 'car_racing':
      return [['A/D', 'Steer'], ['W/S', 'Gas / brake'], ['SPC', 'Nitro'], ['K', 'Hop, flip'], weapon, move, ['C', 'View']];
    case 'frostwell_quest':
      return [['A/D', 'Move'], ['W', 'Jump'], weapon, ['SPC', 'Dash'], move, ['E', 'Use']];
    case 'stickman_run':
      return [['A/D', 'Change lane'], ['W', 'Jump, twice to flip'], ['S', 'Slide'], weapon, move];
    case 'shooting':
      return [['WASD', 'Fly'], ['SPC', 'Roll through fire'], move];
    case 'stickman_brawl':
      return [['A/D', 'Move'], ['W/S', 'Jump / climb'], ['E', 'Scan clue'], ['R', 'Radar'], weapon, ['SPC', 'Dash'], move];
    default:
      return [['A/D', 'Move'], ['W', 'Jump'], weapon, ['SPC', 'Slow-mo dive'], move];
  }
}
