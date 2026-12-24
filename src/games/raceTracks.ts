/** Ten hand-ordered circuits. Shared by the race, the level map and the star goals. */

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
  kind: 'rock' | 'barrel' | 'log' | 'vent' | 'boost' | 'gate' | 'coin' | 'power';
  x: number;
  lane: number;
  /** Height above the road. */
  z: number;
  /** Barrels that roll across lanes. */
  roam?: number;
  power?: 'shield' | 'magnet' | 'heal' | 'rage' | 'slow_mo' | 'mega_shot' | 'triple_shot';
}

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
];

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const POWERS: NonNullable<RaceFeature['power']>[] = ['shield', 'magnet', 'heal', 'triple_shot', 'rage', 'mega_shot', 'slow_mo'];
const cache = new Map<string, RaceTrack>();

export function buildRaceTrack(level: number, calm = false): RaceTrack {
  const n = Math.max(1, Math.min(10, Math.round(level)));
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
  let power = n;
  const nextPower = () => POWERS[power++ % POWERS.length];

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
        features.push({ kind: 'barrel', x: at(0.12 + b * 0.24), lane: lane(), z: 0, roam: n >= 2 ? 0.7 + n * 0.07 : 0 });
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
      // One pickup per race, guarded from the second level on
      features.push({ kind: 'power', x: at(0.25), lane: l, z: 26, power: nextPower() });
      if (!calm && n > 1) features.push({ kind: 'rock', x: at(0.6), lane: l, z: 0 });
    }
  });

  const length = START_X + 500 + beats.length * BEAT;
  const coinCount = features.filter((f) => f.kind === 'coin').length;
  const seconds = (length * layout.laps) / 540;
  const spec: RaceSpec = {
    ...layout,
    level: n,
    timeLimitSec: Math.round(seconds * (1.4 - n * 0.022) * (layout.goal === 'clock' ? 0.8 : layout.goal === 'coins' ? 0.92 : 1)),
    parTimeSec: Math.round(seconds * 1.06),
    coinGoal: Math.round(coinCount * (0.62 + n * 0.022)),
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
