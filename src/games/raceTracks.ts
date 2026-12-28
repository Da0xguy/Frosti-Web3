import { clampLevel, softLevel } from '../data/levelCount';

/** Hand-ordered circuits. Shared by the race, the level map and the star goals. */

export const LANES = 4;
/** Start line, measured along a lap. */
export const START_X = 400;
const BEAT = 880;

export type RaceGoal = 'podium' | 'clock' | 'coins' | 'knockout' | 'boss';
type Beat =
  | 'coast' | 'coins' | 'rocks' | 'barrels' | 'slalom' | 'logs' | 'ramp' | 'jump' | 'double'
  | 'ice' | 'vents' | 'boost' | 'gate' | 'crack' | 'power';

export interface RaceSpec {
  level: number;
  laps: number;
  goal: RaceGoal;
  rivals: number;
  /** Rival top speed as a share of the player's. */
  pace: number;
  /** Width of each crevasse in px. */
  gap: number;
  /** Rolling hills: [height, waves per lap]. */
  hills: [number, number][];
  /** Bends: [tightness, turns per lap]. */
  bends: [number, number][];
  beats: Beat[];
  gravity: number;
  /** Rivals shoot back. */
  armed: boolean;
  timeLimitSec: number;
  parTimeSec: number;
  coinGoal: number;
  twist: string;
}

export interface RaceFeature {
  kind: 'rock' | 'barrel' | 'log' | 'vent' | 'boost' | 'gate' | 'coin' | 'power' | 'pick' | 'box';
  x: number;
  lane: number;
  /** Height above the road. */
  z: number;
  /** Barrels that roll across lanes. */
  roam?: number;
  /** Number gates: how the coins in hand change. A negative `mul` divides. */
  op?: 'add' | 'mul';
  value?: number;
  power?: 'turbo';
}

/** Most a doubling gate can add, so late laps stay honest. */
const PICK_CAP = 20;

export function applyPick(coins: number, f: RaceFeature): number {
  const v = f.value ?? 0;
  if (f.op === 'mul') return v > 0 ? coins + Math.min(PICK_CAP, coins * (v - 1)) : Math.ceil(coins / -v);
  return coins + v;
}

export const pickLabel = (f: RaceFeature): string => {
  const v = f.value ?? 0;
  if (f.op === 'mul') return v > 0 ? `×${v}` : `÷${-v}`;
  return v > 0 ? `+${v}` : `−${-v}`;
};

type Pick = [NonNullable<RaceFeature['op']>, number];
/** Easy pairs have one clear answer; later ones depend on what you are holding. */
const PICKS: [Pick, Pick][] = [
  [['add', 10], ['add', -10]],
  [['mul', 2], ['add', -5]],
  [['add', 8], ['mul', 2]],
  [['mul', -2], ['add', 5]],
  [['mul', 3], ['add', 12]],
  [['add', 6], ['add', 9]],
  [['add', -6], ['mul', -2]],
];

const FIRST_PICKS: [Pick, Pick][] = [
  [['add', 10], ['add', -10]],
  [['add', 6], ['add', 9]],
  [['add', 12], ['add', 5]],
];

export interface RaceZone { kind: 'ice' | 'gap' | 'crack'; x: number; w: number }
export interface RaceRamp { x: number; w: number; h: number }

export interface RaceTrack {
  spec: RaceSpec;
  length: number;
  features: RaceFeature[];
  zones: RaceZone[];
  ramps: RaceRamp[];
  coinCount: number;
}

const LAYOUTS: Omit<RaceSpec, 'level' | 'timeLimitSec' | 'parTimeSec' | 'coinGoal'>[] = [
  {
    laps: 2, goal: 'podium', rivals: 3, pace: 0.955, gap: 0, gravity: 1, armed: false,
    hills: [[34, 3], [12, 7]],
    bends: [[3.4, 2], [2.2, 5]],
    beats: ['coins', 'coast', 'ramp', 'coins', 'rocks', 'boost', 'coins', 'ramp', 'power', 'barrels', 'coins'],
    twist: 'Sweeping bends and one ramp per straight',
  },
  {
    laps: 2, goal: 'clock', rivals: 3, pace: 0.965, gap: 0, gravity: 1, armed: false,
    hills: [[52, 2], [20, 9]],
    bends: [[4.2, 3], [2.4, 7]],
    beats: ['coast', 'rocks', 'coins', 'slalom', 'boost', 'ramp', 'coins', 'rocks', 'power', 'slalom', 'boost', 'coins'],
    twist: 'Night race. Every checkpoint adds seconds',
  },
  {
    laps: 2, goal: 'coins', rivals: 3, pace: 0.965, gap: 130, gravity: 1, armed: false,
    hills: [[40, 4], [18, 6]],
    bends: [[4.4, 2], [3.2, 5]],
    beats: ['coins', 'barrels', 'jump', 'coins', 'barrels', 'power', 'slalom', 'coins', 'jump', 'barrels', 'coins', 'boost'],
    twist: 'Rolling barrels and the first crevasses',
  },
  {
    laps: 3, goal: 'knockout', rivals: 4, pace: 0.98, gap: 140, gravity: 1, armed: true,
    hills: [[62, 3], [10, 11]],
    bends: [[4.6, 3], [3, 6]],
    beats: ['coast', 'ice', 'coins', 'rocks', 'ice', 'jump', 'power', 'ice', 'slalom', 'coins'],
    twist: 'Sheet ice. Last racer each lap is out',
  },
  {
    laps: 3, goal: 'boss', rivals: 3, pace: 0.985, gap: 150, gravity: 1, armed: true,
    hills: [[22, 2], [9, 8]],
    bends: [[4.4, 1], [4.2, 4]],
    beats: ['boost', 'ice', 'coins', 'jump', 'power', 'logs', 'ice', 'boost', 'coins', 'double'],
    twist: 'Flat, fast lake with Turbo Phantom ahead',
  },
  {
    laps: 3, goal: 'podium', rivals: 4, pace: 1, gap: 165, gravity: 1, armed: true,
    hills: [[84, 3], [24, 7]],
    bends: [[5, 3], [3.6, 7]],
    beats: ['coins', 'vents', 'rocks', 'jump', 'vents', 'coins', 'power', 'logs', 'vents', 'jump', 'boost'],
    twist: 'Steep canyon with erupting vents',
  },
  {
    laps: 3, goal: 'clock', rivals: 4, pace: 1.01, gap: 175, gravity: 1, armed: true,
    hills: [[70, 4], [26, 9]],
    bends: [[5.4, 4], [3.4, 9]],
    beats: ['slalom', 'jump', 'coins', 'barrels', 'double', 'power', 'boost', 'slalom', 'jump', 'coins', 'barrels'],
    twist: 'Crosswinds shove you between lanes',
  },
  {
    laps: 3, goal: 'coins', rivals: 4, pace: 1.02, gap: 185, gravity: 1, armed: true,
    hills: [[46, 5], [30, 8]],
    bends: [[5.8, 3], [4, 6]],
    beats: ['gate', 'slalom', 'coins', 'double', 'gate', 'barrels', 'coins', 'logs', 'gate', 'jump', 'power', 'coins'],
    twist: 'Thread the neon gates for speed and coins',
  },
  {
    laps: 3, goal: 'knockout', rivals: 5, pace: 1.03, gap: 260, gravity: 0.6, armed: true,
    hills: [[96, 3], [34, 6]],
    bends: [[5.4, 2], [4.6, 5]],
    beats: ['ramp', 'coins', 'jump', 'rocks', 'double', 'slalom', 'power', 'jump', 'coins', 'barrels', 'double', 'boost'],
    twist: 'Mirrored bends in low gravity',
  },
  {
    laps: 3, goal: 'boss', rivals: 5, pace: 1.04, gap: 200, gravity: 1, armed: true,
    hills: [[88, 4], [30, 9]],
    bends: [[6.2, 3], [4.4, 8]],
    beats: ['crack', 'vents', 'coins', 'double', 'ice', 'logs', 'power', 'crack', 'barrels', 'jump', 'boost', 'crack', 'coins'],
    twist: 'The road breaks up more every lap',
  },
  {
    laps: 3, goal: 'podium', rivals: 6, pace: 1.043, gap: 195, gravity: 1, armed: true,
    hills: [[58, 3], [20, 8]],
    bends: [[5.6, 3], [4, 7]],
    beats: ['coins', 'slalom', 'jump', 'rocks', 'double', 'power', 'barrels', 'boost', 'logs', 'slalom', 'coins', 'jump'],
    twist: 'Six rivals on the grid',
  },
  {
    laps: 3, goal: 'clock', rivals: 5, pace: 1.046, gap: 200, gravity: 1, armed: true,
    hills: [[92, 3], [28, 8]],
    bends: [[5.6, 4], [4.2, 7]],
    beats: ['vents', 'jump', 'coins', 'vents', 'rocks', 'power', 'double', 'boost', 'vents', 'slalom', 'jump', 'coins'],
    twist: 'Vents on every straight, clock running',
  },
  {
    laps: 3, goal: 'coins', rivals: 5, pace: 1.049, gap: 195, gravity: 1, armed: true,
    hills: [[40, 4], [22, 9]],
    bends: [[5.2, 3], [4.4, 6]],
    beats: ['ice', 'coins', 'jump', 'ice', 'slalom', 'coins', 'power', 'ice', 'double', 'rocks', 'coins', 'ice'],
    twist: 'Coins sit in the middle of the ice',
  },
  {
    laps: 3, goal: 'knockout', rivals: 5, pace: 1.052, gap: 205, gravity: 1, armed: true,
    hills: [[86, 4], [30, 7]],
    bends: [[5.8, 4], [4, 9]],
    beats: ['slalom', 'double', 'barrels', 'jump', 'coins', 'power', 'logs', 'slalom', 'jump', 'barrels', 'boost', 'double'],
    twist: 'Wind, bends and a cut every lap',
  },
  {
    laps: 3, goal: 'boss', rivals: 5, pace: 1.054, gap: 270, gravity: 0.6, armed: true,
    hills: [[104, 3], [36, 7]],
    bends: [[5.6, 2], [4.8, 6]],
    beats: ['jump', 'coins', 'double', 'vents', 'jump', 'power', 'slalom', 'boost', 'jump', 'barrels', 'double', 'coins'],
    twist: 'Low gravity against the Eclipse Rider',
  },
  {
    laps: 3, goal: 'podium', rivals: 6, pace: 1.057, gap: 205, gravity: 1, armed: true,
    hills: [[96, 5], [24, 10]],
    bends: [[6.2, 5], [4, 8]],
    beats: ['barrels', 'jump', 'barrels', 'coins', 'slalom', 'power', 'double', 'barrels', 'rocks', 'jump', 'boost', 'barrels', 'coins'],
    twist: 'Barrels on every bend',
  },
  {
    laps: 3, goal: 'clock', rivals: 6, pace: 1.06, gap: 205, gravity: 1, armed: true,
    hills: [[50, 6], [28, 9]],
    bends: [[6, 4], [4.4, 8]],
    beats: ['gate', 'jump', 'gate', 'slalom', 'coins', 'gate', 'power', 'double', 'logs', 'gate', 'boost', 'jump'],
    twist: 'Gates pay in speed. You need them',
  },
  {
    laps: 3, goal: 'coins', rivals: 6, pace: 1.063, gap: 200, gravity: 1, armed: true,
    hills: [[24, 3], [12, 9]],
    bends: [[5.4, 2], [4.8, 5]],
    beats: ['crack', 'ice', 'coins', 'jump', 'crack', 'coins', 'power', 'ice', 'slalom', 'coins', 'crack', 'double', 'ice'],
    twist: 'The lake splits after lap one',
  },
  {
    laps: 4, goal: 'knockout', rivals: 6, pace: 1.066, gap: 210, gravity: 1, armed: true,
    hills: [[74, 4], [26, 8]],
    bends: [[6, 4], [4.4, 7]],
    beats: ['rocks', 'jump', 'slalom', 'logs', 'coins', 'power', 'double', 'rocks', 'jump', 'barrels', 'slalom'],
    twist: 'Four laps in the dark, four cuts',
  },
  {
    laps: 3, goal: 'boss', rivals: 6, pace: 1.068, gap: 210, gravity: 1, armed: true,
    hills: [[90, 5], [32, 9]],
    bends: [[6.4, 3], [4.6, 9]],
    beats: ['crack', 'vents', 'jump', 'coins', 'double', 'power', 'logs', 'crack', 'slalom', 'barrels', 'jump', 'boost', 'coins'],
    twist: 'Cracks, vents and the Crimson Duke',
  },
  {
    laps: 3, goal: 'podium', rivals: 7, pace: 1.071, gap: 210, gravity: 1, armed: true,
    hills: [[110, 4], [30, 8]],
    bends: [[6.2, 4], [4.4, 8]],
    beats: ['logs', 'jump', 'rocks', 'slalom', 'coins', 'double', 'power', 'logs', 'barrels', 'jump', 'boost', 'coins'],
    twist: 'Seven rivals and falling logs',
  },
  {
    laps: 4, goal: 'clock', rivals: 6, pace: 1.074, gap: 285, gravity: 0.6, armed: true,
    hills: [[108, 3], [40, 7]],
    bends: [[5.8, 3], [5, 6]],
    beats: ['jump', 'gate', 'double', 'coins', 'vents', 'jump', 'power', 'slalom', 'jump', 'boost', 'double'],
    twist: 'Long floats burn the clock',
  },
  {
    laps: 4, goal: 'coins', rivals: 6, pace: 1.076, gap: 212, gravity: 1, armed: true,
    hills: [[98, 4], [34, 9]],
    bends: [[6.2, 4], [4.6, 7]],
    beats: ['vents', 'coins', 'jump', 'vents', 'double', 'coins', 'power', 'crack', 'vents', 'slalom', 'coins', 'jump'],
    twist: 'Coins hang over the craters',
  },
  {
    laps: 4, goal: 'knockout', rivals: 6, pace: 1.079, gap: 212, gravity: 1, armed: true,
    hills: [[52, 5], [24, 9]],
    bends: [[6.2, 4], [4.8, 7]],
    beats: ['ice', 'jump', 'rocks', 'ice', 'slalom', 'double', 'power', 'ice', 'logs', 'barrels', 'ice', 'jump'],
    twist: 'Ice under every overtake',
  },
  {
    laps: 4, goal: 'boss', rivals: 6, pace: 1.081, gap: 215, gravity: 1, armed: true,
    hills: [[60, 6], [30, 10]],
    bends: [[6.6, 4], [4.8, 8]],
    beats: ['gate', 'double', 'slalom', 'coins', 'jump', 'power', 'barrels', 'gate', 'crack', 'logs', 'jump', 'boost'],
    twist: 'Phantom Prime, four laps',
  },
  {
    laps: 4, goal: 'podium', rivals: 7, pace: 1.084, gap: 215, gravity: 1, armed: true,
    hills: [[84, 5], [34, 9]],
    bends: [[6.4, 5], [4.6, 9]],
    beats: ['slalom', 'jump', 'barrels', 'double', 'coins', 'power', 'rocks', 'logs', 'slalom', 'jump', 'vents', 'boost'],
    twist: 'A full grid, and all of them shoot',
  },
  {
    laps: 4, goal: 'clock', rivals: 7, pace: 1.087, gap: 215, gravity: 1, armed: true,
    hills: [[88, 5], [30, 10]],
    bends: [[6.6, 5], [4.8, 9]],
    beats: ['jump', 'slalom', 'logs', 'coins', 'double', 'gate', 'power', 'rocks', 'jump', 'barrels', 'slalom', 'boost'],
    twist: 'Four dark laps from memory',
  },
  {
    laps: 4, goal: 'coins', rivals: 7, pace: 1.09, gap: 218, gravity: 1, armed: true,
    hills: [[112, 5], [36, 9]],
    bends: [[6.6, 4], [5, 8]],
    beats: ['gate', 'coins', 'double', 'slalom', 'crack', 'coins', 'power', 'jump', 'logs', 'coins', 'gate', 'barrels'],
    twist: 'Crosswinds pull you off every coin line',
  },
  {
    laps: 4, goal: 'knockout', rivals: 7, pace: 1.093, gap: 218, gravity: 1, armed: true,
    hills: [[34, 4], [20, 10]],
    bends: [[6.2, 3], [5.2, 7]],
    beats: ['ice', 'crack', 'jump', 'slalom', 'ice', 'double', 'power', 'crack', 'rocks', 'ice', 'logs', 'jump'],
    twist: 'Seven rivals on cracking ice',
  },
  {
    laps: 4, goal: 'boss', rivals: 7, pace: 1.096, gap: 220, gravity: 1, armed: true,
    hills: [[116, 5], [38, 10]],
    bends: [[6.8, 4], [5, 9]],
    beats: ['crack', 'vents', 'jump', 'slalom', 'ice', 'double', 'power', 'logs', 'gate', 'barrels', 'crack', 'jump', 'boost'],
    twist: 'Every hazard, and the Frost Emperor',
  },
];

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Fewest rivals on any grid: a race needs traffic. */
const GRID = 5;
const cache = new Map<string, RaceTrack>();

export function buildRaceTrack(level: number, calm = false): RaceTrack {
  const n = clampLevel(level);
  const key = `${n}:${calm}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const layout = LAYOUTS[n - 1];
  const beats: Beat[] = calm
    ? layout.beats.flatMap((b): Beat[] => (b === 'coins' || b === 'boost' ? [b] : b === 'ramp' || b === 'jump' ? ['ramp'] : ['coins']))
    : layout.beats;
  const rand = rng(7000 + n * 97);
  const features: RaceFeature[] = [];
  const zones: RaceZone[] = [];
  const ramps: RaceRamp[] = [];
  const lane = () => Math.floor(rand() * LANES);
  const coins = (x: number, count: number, ln: number, arc = 0) => {
    for (let i = 0; i < count; i++) {
      const u = count > 1 ? i / (count - 1) : 0.5;
      features.push({ kind: 'coin', x: x + i * 46, lane: ln, z: 26 + arc * 4 * u * (1 - u) });
    }
  };

  const boxRow = (x: number) => {
    for (let l = 0; l < LANES; l++) features.push({ kind: 'box', x: x + (l % 2) * 26, lane: l, z: 0 });
  };

  beats.forEach((beat, i) => {
    const x = START_X + 500 + i * BEAT;
    const at = (f: number) => x + f * BEAT;
    if (beat === 'coins') {
      const ln = lane();
      coins(at(0.1), 6, ln);
      coins(at(0.56), 5, (ln + 1 + Math.floor(rand() * 2)) % LANES);
    } else if (beat === 'rocks') {
      const open = lane();
      for (let l = 0; l < LANES; l++) if (l !== open && (n > 1 || l !== (open + 2) % LANES)) features.push({ kind: 'rock', x: at(0.3) + l * 14, lane: l, z: 0 });
      const second = (open + 1 + Math.floor(rand() * 2)) % LANES;
      for (let l = 0; l < LANES; l++) if (l !== second && (n > 3 || l % 2 === open % 2)) features.push({ kind: 'rock', x: at(0.82) + l * 12, lane: l, z: 0 });
    } else if (beat === 'slalom') {
      const rows = 3;
      for (let r = 0; r < rows; r++) {
        const side = r % 2;
        for (const l of side ? [0, 1] : [2, 3]) features.push({ kind: 'rock', x: at(0.08 + (r * 0.9) / rows), lane: l, z: 0 });
        coins(at(0.08 + (r * 0.9) / rows) - 40, 2, side ? 3 : 0);
      }
    } else if (beat === 'barrels') {
      for (let b = 0; b < (n > 4 ? 4 : 3); b++) {
        features.push({ kind: 'barrel', x: at(0.12 + b * 0.24), lane: lane(), z: 0, roam: n >= 2 ? 0.7 + softLevel(n) * 0.07 : 0 });
      }
    } else if (beat === 'logs') {
      for (const f of n > 7 ? [0.15, 0.5, 0.85] : [0.25, 0.75]) {
        for (let l = 0; l < LANES; l++) features.push({ kind: 'log', x: at(f), lane: l, z: 0 });
        coins(at(f) - 46, 3, lane(), 54);
      }
    } else if (beat === 'ramp' || beat === 'jump' || beat === 'double') {
      const hop = (f: number, gap: number) => {
        ramps.push({ x: at(f), w: 210, h: 74 });
        if (gap) zones.push({ kind: 'gap', x: at(f) + 210, w: gap });
        coins(at(f) + 214, 4, lane(), 60);
      };
      if (beat === 'ramp') hop(0.25, 0);
      else if (beat === 'jump') hop(0.25, layout.gap);
      else {
        hop(0.02, Math.min(layout.gap, 200));
        hop(0.62, 0);
      }
    } else if (beat === 'ice') {
      zones.push({ kind: 'ice', x: at(0.05), w: BEAT * 0.9 });
      const l = lane();
      features.push({ kind: 'rock', x: at(0.45), lane: l, z: 0 }, { kind: 'rock', x: at(0.8), lane: (l + 2) % LANES, z: 0 });
      coins(at(0.15), 4, (l + 1) % LANES);
    } else if (beat === 'vents') {
      for (let v = 0; v < 3; v++) for (const l of [(v + n) % LANES, (v + n + 2) % LANES]) features.push({ kind: 'vent', x: at(0.15 + v * 0.3), lane: l, z: 0 });
    } else if (beat === 'boost') {
      const l = lane();
      features.push({ kind: 'boost', x: at(0.2), lane: l, z: 0 }, { kind: 'boost', x: at(0.7), lane: (l + 2) % LANES, z: 0 });
      coins(at(0.32), 5, l);
    } else if (beat === 'gate') {
      const l = lane();
      features.push({ kind: 'gate', x: at(0.4), lane: l, z: 0 });
      coins(at(0.5), 7, l);
      for (let o = 0; o < LANES; o++) if (o !== l && rand() < 0.6) features.push({ kind: 'rock', x: at(0.72), lane: o, z: 0 });
    } else if (beat === 'crack') {
      zones.push({ kind: 'crack', x: at(0.3), w: 150 });
      coins(at(0.3), 4, lane(), 70);
    } else if (beat === 'power') {
      const l = lane();
      // Solo runs have nobody to hit, so they get a plain speed pick-up
      if (calm) features.push({ kind: 'power', x: at(0.25), lane: l, z: 26, power: 'turbo' });
      else boxRow(at(0.25));
      if (!calm && n > 1) features.push({ kind: 'rock', x: at(0.6), lane: l, z: 0 });
    }
  });

  // Two pairs of number gates per lap, on open road before a calm stretch
  const calmBeats = beats.flatMap((b, i) => (['coins', 'boost', 'gate', 'power'].includes(b) && i > 0 ? [i] : []));
  const spots = calm ? [] : [...new Set([calmBeats[0], calmBeats[Math.ceil(calmBeats.length / 2)]])].filter((i) => i !== undefined);
  const luck = rng(9100 + n * 31);
  spots.forEach((beat, i) => {
    // Doubling nothing is no choice, so the first pair always adds
    const pool = i === 0 ? FIRST_PICKS : PICKS.slice(0, 2 + Math.ceil(n / 3));
    const pair = pool[Math.floor(luck() * pool.length)];
    const [a, b] = luck() < 0.5 ? pair : [pair[1], pair[0]];
    const x = START_X + 500 + beat * BEAT + 20 + i;
    features.push({ kind: 'pick', x, lane: 0.5, z: 0, op: a[0], value: a[1] }, { kind: 'pick', x, lane: 2.5, z: 0, op: b[0], value: b[1] });
  });

  const length = START_X + 500 + beats.length * BEAT;
  if (!calm) {
    // Two more rows, spread round the lap on clear, flat road
    const first = features.find((f) => f.kind === 'box')?.x ?? START_X + 900;
    const clear = (x: number) => x > START_X + 700 && x < length - 300
      && !features.some((f) => f.kind !== 'coin' && Math.abs(f.x - x) < 170)
      && !zones.some((z) => x > z.x - 200 && x < z.x + z.w + 260)
      && !ramps.some((r) => x > r.x - 160 && x < r.x + r.w + 420);
    for (const part of [1 / 3, 2 / 3]) {
      const goal = (first + length * part) % length;
      for (let d = 0; d < length / 3; d += 20) {
        const x = [goal + d, goal - d].find(clear);
        if (x === undefined) continue;
        boxRow(x);
        break;
      }
    }
  }
  const coinCount = features.filter((f) => f.kind === 'coin').length;
  const seconds = (length * layout.laps) / 540;
  const spec: RaceSpec = {
    ...layout,
    rivals: Math.max(GRID, layout.rivals),
    level: n,
    timeLimitSec: Math.round(seconds * (1.4 - softLevel(n) * 0.022) * (layout.goal === 'clock' ? (n > 10 ? 0.92 : 0.8) : layout.goal === 'coins' && n <= 10 ? 0.92 : 1)),
    parTimeSec: Math.round(seconds * (n > 10 && layout.goal === 'clock' ? 1 : 1.06)),
    coinGoal: Math.round(coinCount * (0.62 + softLevel(n) * 0.022)) + spots.length * 4,
  };
  const track: RaceTrack = { spec, length, features, zones, ramps, coinCount };
  cache.set(key, track);
  return track;
}

/** Sideways offset, heading and curvature of the road. Positive curvature turns right. */
export function bendAt(track: RaceTrack, x: number): { c: number; m: number; k: number } {
  let c = 0;
  let m = 0;
  let k = 0;
  for (const [tight, turns] of track.spec.bends) {
    const w = (Math.PI * 2 * turns) / track.length;
    const a = tight * 1e-4;
    c -= (a / (w * w)) * Math.sin(w * x);
    m -= (a / w) * Math.cos(w * x);
    k += a * Math.sin(w * x);
  }
  return { c, m, k };
}

/** Height and slope of the land, without the ramps built on it. */
export function hillAt(track: RaceTrack, x: number): { h: number; m: number } {
  let h = 0;
  let m = 0;
  for (const [amp, k] of track.spec.hills) {
    const w = (Math.PI * 2 * k) / track.length;
    h += amp * (1 - Math.cos(w * x));
    m += amp * w * Math.sin(w * x);
  }
  return { h, m };
}

/** Road height and slope at a lap position. Loops without a seam. */
export function roadAt(track: RaceTrack, x: number): { h: number; m: number } {
  let { h, m } = hillAt(track, x);
  for (const r of track.ramps) {
    if (x >= r.x && x < r.x + r.w) {
      const u = (x - r.x) / r.w;
      // Eases in, so wheels roll onto it instead of hitting a wall
      h += r.h * u * u * (1.5 - 0.5 * u);
      m += (r.h * (3 * u - 1.5 * u * u)) / r.w;
      break;
    }
  }
  return { h, m };
}

export const getRaceSpec = (level: number): RaceSpec => buildRaceTrack(level).spec;
