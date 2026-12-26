import { clampLevel, isBossLevel, lateGame } from '../data/levelCount';
import { VIEW_W } from './engine';

/** Hand-ordered space flights. Shared by the game, the level map and the star goals. */

export type OrbitGoal = 'gate' | 'hunt' | 'coins' | 'boss';
export type OrbitFoeKind = 'drone' | 'weaver' | 'turret' | 'sniper' | 'bomber' | 'ram' | 'carrier';
export type OrbitPower = 'shield' | 'rage' | 'magnet' | 'heal' | 'slow_mo' | 'mega_shot' | 'triple_shot';

/** How a crew gate changes the number of wingmen. */
export interface CrewPick { op: 'add' | 'mul'; value: number }

export type OrbitSpawn = { at: number; y: number } & (
  | { kind: 'foe'; foe: OrbitFoeKind; phase: number }
  | { kind: 'rock'; r: number; drift: number }
  | { kind: 'mine' }
  | { kind: 'coin' }
  | { kind: 'laser'; gap: number; sway: number }
  | { kind: 'well' }
  | { kind: 'power'; power: OrbitPower }
  | { kind: 'pick'; picks: [CrewPick, CrewPick] }
);

export interface OrbitSpec {
  level: number;
  goal: OrbitGoal;
  /** Flying speed in px/s. */
  scroll: number;
  foeHp: number;
  foeDamage: number;
  /** Seconds between shots from one foe. */
  fireEvery: number;
  shotSpeed: number;
  huntGoal: number;
  coinGoal: number;
  timeLimitSec: number;
  parTimeSec: number;
  twist: string;
}

export interface OrbitMap {
  spec: OrbitSpec;
  spawns: OrbitSpawn[];
  length: number;
  coinCount: number;
  foeCount: number;
}

export const CREW_MAX = 8;

export function applyCrew(crew: number, p: CrewPick): number {
  const next = p.op === 'add' ? crew + p.value : p.value > 0 ? crew * p.value : Math.floor(crew / -p.value);
  return Math.max(0, Math.min(CREW_MAX, next));
}

export const crewLabel = ({ op, value }: CrewPick): string =>
  op === 'mul' ? (value > 0 ? `×${value}` : `÷${-value}`) : value > 0 ? `+${value}` : `−${-value}`;

/**
 * c coins, d drones, w weavers, p pincer, t turrets, s snipers, b bombers, h rams, k carrier,
 * r rocks, m mines, l laser walls, g gravity well, u mystic yeti, x crew gates
 */
const LEVELS: [goal: OrbitGoal, twist: string, beats: string][] = [
  ['gate', 'Your ship fires by itself. Fly through a gate to gain crew', 'c d c x d c w d u c d x c w d c'],
  ['hunt', 'Weavers fly in waves', 'd w c x w d c w u d w x c d w w c d'],
  ['gate', 'Ice rocks block the lane', 'd r c w x r d c r u w r x c d r w c'],
  ['coins', 'Turrets ride on the rocks', 'c d t c r x c t w c u t d c x r t c d c'],
  ['boss', 'The first big ship', 'd w c x t d r u w x d t c w d'],
  ['gate', 'Laser walls leave one gap', 'd l c w x l d c t l u w x r l d c p l c'],
  ['hunt', 'Pincers close from both sides', 'p d c x p w t p c u d p x r w p t d p c'],
  ['gate', 'Snipers draw a red line first', 'd s c w x r s d l c u s w x t s d p s c'],
  ['coins', 'Black holes pull you in', 'c g d c w x g c r s c u g p c x t g c w d c'],
  ['boss', 'Everything so far, then the Sentinel', 'd l w x s p r u t g d x l s p w d'],
  ['gate', 'Rams aim, then charge', 'h d c w x h r p h u l d h x c t h w s h c'],
  ['hunt', 'Bombers burst when they fall', 'b d w x b r p t b u h d b x s w b l p b d c'],
  ['coins', 'Mines drift through the coins', 'c m d c w x m c h m c u p m c x r m t c s m c'],
  ['gate', 'Tight laser gaps', 'l d l w x p l s l u h l r l x t l w l d l c'],
  ['boss', 'A long road to the Comet King', 'b h w x l p t g u s d m x b h l w p'],
  ['hunt', 'Carriers launch drones until they fall', 'd k w x p h r k c u s t b x k w l p d k c'],
  ['gate', 'A field of black holes', 'g d g r x w g h p g u l g s x g b t g w m g c'],
  ['coins', 'Coins behind the guns', 'c t s c b x t c l s c u h t c x k c p t c s c w c'],
  ['gate', 'Night flight. Lights show the way', 'h w s b x l r h p t u k g d x s h l b w m p h c'],
  ['boss', 'Three waves, then the Dreadnought', 'k h s x p l b t u g h w x k s m p l b'],
  ['hunt', 'Full squadrons', 'p w d p x h b w k p u s t h w x p b k d h w p s c'],
  ['gate', 'Falling fast. Rocks everywhere', 'r h r m x r b r l r u g r s r x h r k r m r p r c'],
  ['coins', 'Every coin has a guard', 'c h b c s x l c k t c u m p c x g h c b s c l c w p c'],
  ['gate', 'Moving laser gaps', 'l h l s x b l m l p u l g l k x l t l h l b l s l c'],
  ['boss', 'The Star Hydra waits', 'k b h x s l p m u g k t x h b l s w p r'],
  ['hunt', 'No quiet sky left', 'h p b s x k w h t p u b s k h x p w b d s k h p b c'],
  ['gate', 'Black holes and lasers together', 'g l h g x l s b g l u p m g l x k g h l t g l s b c'],
  ['coins', 'The richest, most guarded sky', 'c k h c s b x c l p c u g t c m x c k h c l b c s p c w c'],
  ['gate', 'The longest flight', 'h b l k x p s g r h u m b k l x w h s t b p g x k l h m s b c'],
  ['boss', 'The last flight and the Void Yeti', 'k s h x b l g p u m k h t x s l b w k p g h'],
];

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PICKS: [CrewPick, CrewPick][] = [
  [{ op: 'add', value: 2 }, { op: 'add', value: -1 }],
  [{ op: 'add', value: 1 }, { op: 'mul', value: 2 }],
  [{ op: 'mul', value: 2 }, { op: 'add', value: 3 }],
  [{ op: 'mul', value: -2 }, { op: 'add', value: 1 }],
  [{ op: 'add', value: 2 }, { op: 'mul', value: 3 }],
  [{ op: 'add', value: -2 }, { op: 'mul', value: -2 }],
];

/** Flying height: the HUD covers the top, the moon's surface the bottom. */
export const SKY_TOP = 120;
export const SKY_BOTTOM = 600;
const MID = (SKY_TOP + SKY_BOTTOM) / 2;

const cache = new Map<string, OrbitMap>();

export function buildOrbitMap(level: number, calm = false): OrbitMap {
  const n = clampLevel(level);
  const key = `${n}:${calm}`;
  const known = cache.get(key);
  if (known) return known;

  const [goal, twist, text] = LEVELS[n - 1];
  const beats = calm ? 'c c x c c u c c x c c c r c c c'.split(' ') : text.split(' ');
  const rand = rng(7100 + n * 97 + (calm ? 5 : 0));
  const late = lateGame(n);
  const t = Math.min(1, (n - 1) / 9);
  const scroll = Math.round(225 + t * 55 + late * 45);
  const beat = Math.round(640 - t * 70 - late * 60);
  const size = Math.floor(n / 7);
  const spawns: OrbitSpawn[] = [];
  const foe = (at: number, y: number, kind: OrbitFoeKind, phase = 0) => spawns.push({ at, y, kind: 'foe', foe: kind, phase });
  const POWERS: OrbitPower[] = ['shield', 'triple_shot', 'magnet', 'rage', 'mega_shot', 'slow_mo'];
  let gate = 0;

  beats.forEach((b, i) => {
    const at = 700 + i * beat;
    const y = SKY_TOP + 60 + rand() * (SKY_BOTTOM - SKY_TOP - 120);
    if (b === 'c') {
      const wave = 40 + rand() * 90;
      const base = Math.max(SKY_TOP + 30 + wave, Math.min(SKY_BOTTOM - 30 - wave, y));
      for (let c = 0; c < 9; c++) spawns.push({ at: at + c * 46, y: base + Math.sin(c * 0.55 + i) * wave, kind: 'coin' });
    } else if (b === 'd') {
      const count = 4 + size;
      const mid = Math.max(SKY_TOP + 130, Math.min(SKY_BOTTOM - 130, y));
      for (let c = 0; c < count; c++) foe(at + Math.abs(c - (count - 1) / 2) * 62, mid + (c - (count - 1) / 2) * 46, 'drone', c);
    } else if (b === 'w') {
      for (let c = 0; c < 6 + size; c++) foe(at + c * 66, MID + (i % 2 ? 60 : -60), 'weaver', c * 0.55);
    } else if (b === 'p') {
      for (let c = 0; c < 3 + Math.floor(size / 2); c++) {
        foe(at + c * 74, SKY_TOP + 30 + c * 34, 'drone', c);
        foe(at + c * 74, SKY_BOTTOM - 30 - c * 34, 'drone', c + 0.5);
      }
    } else if (b === 't') {
      for (let c = 0; c < 2 + (n > 17 ? 1 : 0); c++) foe(at + c * 190, c % 2 ? SKY_BOTTOM - 40 - rand() * 90 : SKY_TOP + 50 + rand() * 90, 'turret', c);
    } else if (b === 's') {
      for (let c = 0; c < 1 + Math.floor(n / 12); c++) foe(at + c * 120, SKY_TOP + 60 + ((y + c * 190) % (SKY_BOTTOM - SKY_TOP - 120)), 'sniper', c);
    } else if (b === 'b') {
      for (let c = 0; c < 2 + (n > 20 ? 1 : 0); c++) foe(at + c * 150, SKY_TOP + 70 + ((y + c * 170) % (SKY_BOTTOM - SKY_TOP - 140)), 'bomber', c);
    } else if (b === 'h') {
      for (let c = 0; c < 2 + Math.floor(n / 14); c++) foe(at + c * 170, SKY_TOP + 60 + ((y + c * 150) % (SKY_BOTTOM - SKY_TOP - 120)), 'ram', c);
    } else if (b === 'k') foe(at, MID, 'carrier');
    else if (b === 'r') {
      const count = 5 + Math.floor(n / 5);
      for (let c = 0; c < count; c++) {
        spawns.push({ at: at + (c * beat) / count, y: SKY_TOP + 30 + ((y + c * 187) % (SKY_BOTTOM - SKY_TOP - 60)), kind: 'rock', r: 24 + rand() * 30, drift: calm ? 0 : (rand() - 0.5) * 70 });
      }
    } else if (b === 'm') {
      for (let c = 0; c < 5 + size; c++) spawns.push({ at: at + c * 78, y: SKY_TOP + 40 + ((y + c * 143) % (SKY_BOTTOM - SKY_TOP - 80)), kind: 'mine' });
    } else if (b === 'l') {
      const gap = 215 - t * 30 - late * 25;
      spawns.push({ at: at + beat * 0.3, y: Math.max(SKY_TOP + gap / 2, Math.min(SKY_BOTTOM - gap / 2, y)), kind: 'laser', gap, sway: n >= 24 ? 34 : 0 });
    } else if (b === 'g') spawns.push({ at: at + beat * 0.3, y: MID + (i % 2 ? 90 : -90), kind: 'well' });
    else if (b === 'u') spawns.push({ at: at + 120, y, kind: 'power', power: calm ? 'magnet' : isBossLevel(n) ? 'heal' : POWERS[n % POWERS.length] });
    else if (b === 'x') {
      const pair = gate === 0 ? PICKS[0] : PICKS[(n + gate * 2) % PICKS.length];
      const flip = rand() > 0.5;
      spawns.push({ at: at + beat * 0.4, y: MID, kind: 'pick', picks: flip ? [pair[1], pair[0]] : pair });
      gate += 1;
      // A short trail leads out of every gate, so each flight has coins to find
      for (let c = 0; c < 7; c++) spawns.push({ at: at + beat * 0.4 + 170 + c * 46, y: MID + (flip ? -1 : 1) * (60 + Math.sin(c * 0.5) * 70), kind: 'coin' });
    }
  });
  // A heal waits near the end of long flights
  if (!calm && n >= 6) spawns.push({ at: 700 + Math.floor(beats.length * 0.72) * beat, y: MID, kind: 'power', power: 'heal' });
  spawns.sort((a, b) => a.at - b.at);

  const length = 700 + beats.length * beat + VIEW_W * 0.5;
  const coinCount = spawns.filter((s) => s.kind === 'coin').length;
  const foeCount = spawns.filter((s) => s.kind === 'foe').length;
  const flight = length / scroll;
  const map: OrbitMap = {
    spec: {
      level: n, goal: calm ? 'gate' : goal, scroll, twist,
      foeHp: 1 + t * 0.6 + late * 0.75,
      foeDamage: Math.round(10 + t * 8 + late * 5.5),
      fireEvery: 2.6 - t * 0.95 - late * 0.5,
      shotSpeed: 255 + t * 95 + late * 80,
      huntGoal: Math.round(foeCount * (0.6 - late * 0.18)),
      coinGoal: Math.round(coinCount * (goal === 'coins' ? 0.62 : 0.75)),
      timeLimitSec: Math.round(flight * (goal === 'coins' ? 2 : 1.6) + (isBossLevel(n) ? 120 : 20)),
      parTimeSec: Math.round(flight + (isBossLevel(n) ? 38 : 4)),
    },
    spawns, length, coinCount, foeCount,
  };
  cache.set(key, map);
  return map;
}

export const getOrbitSpec = (level: number): OrbitSpec => buildOrbitMap(level).spec;
