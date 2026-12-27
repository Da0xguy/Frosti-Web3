import { readPrefs, type PlayerPrefs } from '../data/prefs';

/** Where each setting lives in this browser. */
export const PREF_KEYS = {
  hero: 'yeti_flurry_character',
  colorway: 'yeti_flurry_colorway',
  colors: 'yeti_flurry_custom_colors',
  game: 'yeti_flurry_last_game',
  weapons: 'frosti_weapons',
  view: 'frosti_race_view',
  touch: 'yeti_mobile_play_prefs_v1',
} as const;
const META_KEY = 'frosti_prefs_meta';
export const PREFS_CHANGED = 'frosti-prefs-changed';
/** Tells the touch controls to read their settings again. */
export const TOUCH_PREFS_CHANGED = 'yeti-mobile-prefs-sync';

const read = (key: string): string | null => {
  try { return localStorage.getItem(key); } catch { return null; }
};
const write = (key: string, value: string | undefined): void => {
  try {
    if (value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage is full or blocked, so the choice lasts for this visit
  }
};
const parse = (key: string): unknown => {
  try { return JSON.parse(read(key) ?? 'null'); } catch { return null; }
};

/** When this browser's settings last changed, and whose wallet they belong to. */
export function prefsMeta(): { at: number; owner: string | null } {
  const m = parse(META_KEY) as { at?: number; owner?: string } | null;
  return { at: Number(m?.at) || 0, owner: m?.owner ?? null };
}
export const setPrefsMeta = (at: number, owner: string | null): void => write(META_KEY, JSON.stringify({ at, owner }));

/** The settings on this device. */
export function localPrefs(): PlayerPrefs {
  return readPrefs({
    at: prefsMeta().at || 1,
    hero: read(PREF_KEYS.hero),
    weapons: parse(PREF_KEYS.weapons),
    colorway: read(PREF_KEYS.colorway),
    colors: parse(PREF_KEYS.colors),
    game: read(PREF_KEYS.game),
    view: read(PREF_KEYS.view),
    touch: parse(PREF_KEYS.touch),
  })!;
}

/** Call after storing any setting above. */
export function notePrefsChanged(): void {
  setPrefsMeta(Date.now(), prefsMeta().owner);
  window.dispatchEvent(new Event(PREFS_CHANGED));
}

/** Puts settings from another device in place. */
export function storePrefs(p: PlayerPrefs, owner: string | null): void {
  write(PREF_KEYS.hero, p.hero);
  write(PREF_KEYS.weapons, JSON.stringify(p.weapons));
  write(PREF_KEYS.colorway, p.colorway);
  write(PREF_KEYS.colors, p.colors && JSON.stringify(p.colors));
  if (p.game) write(PREF_KEYS.game, p.game);
  if (p.view) write(PREF_KEYS.view, p.view);
  if (p.touch) write(PREF_KEYS.touch, JSON.stringify(p.touch));
  setPrefsMeta(p.at, owner);
  window.dispatchEvent(new CustomEvent(TOUCH_PREFS_CHANGED));
}
