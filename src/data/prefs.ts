import type { CustomCharacterColors, RosterCharacterId, YetiColorId } from '../types';
import { ROSTER_IDS } from './characterRoster';
import { HERO_WEAPONS, type WeaponChoices } from './weapons';

/** Everything a player sets up once and expects to find on their other devices. */
export interface PlayerPrefs {
  /** When it last changed, so the newest one wins. */
  at: number;
  hero: RosterCharacterId;
  weapons: WeaponChoices;
  colorway: YetiColorId;
  colors?: CustomCharacterColors;
  /** Last game played. */
  game?: string;
  /** Racing camera. */
  view?: string;
  /** Touch control settings. */
  touch?: Record<string, string | boolean>;
}

const word = (v: unknown): string | undefined => (typeof v === 'string' && /^[\w-]{1,32}$/.test(v) ? v : undefined);

/** Cleans saved settings of unknown origin; undefined when there are none. */
export function readPrefs(raw: unknown): PlayerPrefs | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<PlayerPrefs>;
  const at = Math.min(Date.now(), Math.floor(Number(r.at) || 0));
  if (at <= 0) return undefined;
  const weapons: WeaponChoices = {};
  for (const id of ROSTER_IDS) {
    const pick = r.weapons?.[id];
    if (HERO_WEAPONS[id].some((w) => w.id === pick)) weapons[id] = pick;
  }
  const prefs: PlayerPrefs = {
    at,
    hero: ROSTER_IDS.find((id) => id === r.hero) ?? 'lofi_yeti',
    weapons,
    colorway: (word(r.colorway) ?? 'classic_lofi') as YetiColorId,
    game: word(r.game),
    view: word(r.view),
  };
  const colors: CustomCharacterColors = {};
  for (const key of ['furHex', 'skinHex', 'outfitHex', 'accentHex'] as const) {
    const hex = r.colors?.[key];
    if (typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex)) colors[key] = hex;
  }
  if (Object.keys(colors).length) prefs.colors = colors;
  if (r.touch && typeof r.touch === 'object') {
    prefs.touch = {};
    for (const [key, value] of Object.entries(r.touch).slice(0, 12)) {
      if (word(key) && (typeof value === 'boolean' || word(value))) prefs.touch[key] = value;
    }
  }
  return prefs;
}
