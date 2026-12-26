import { getGlacierRunLevelSpec } from '../data/difficultyCurves2D';
import { clampLevel, lateGame } from '../data/levelCount';

/** Three-lane course. Shared by the run, the level map and the star goals. */

export const DASH_LANES = 3;
/** Course units in one metre. */
export const PER_M = 16;
export const ROOF = 112;
export const RAMP = 150;

/**
 * hurdle: jump it. beam: slide under it. crate: jump or break it. wall: go around.
 * sled: a parked cargo sled, climbed by its ramp. express: a sled coming at you.
 * boulder: rolls at you. wolf: jump it or strike it. pit: jump the hole.
 */
export type DashThing = 'hurdle' | 'beam' | 'crate' | 'wall' | 'sled' | 'express' | 'boulder' | 'wolf' | 'pit';
export type DashPower = 'shield' | 'rage' | 'magnet' | 'heal' | 'slow_mo' | 'mega_shot' | 'triple_shot';

export interface DashItem {
  kind: DashThing | 'coin' | 'power';
  s: number;
  lane: number;
  /** Length along the course; the item starts at `s`. */
  len: number;
  z: number;
  ramp?: boolean;
  /** Speed towards the runner. */
  rush?: number;
  power?: DashPower;
}

/** The one move a lane needs: nothing, a jump or a slide. Walls and sleds need another lane. */
const passable = (k: DashThing | null): boolean => k !== 'wall' && k !== 'sled' && k !== 'express';

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** What each level leans on, in order of appearance. */
const FLAVOUR: DashThing[][] = [
  ['hurdle', 'crate'], ['hurdle', 'beam'], ['pit', 'hurdle'], ['sled', 'beam'], ['wolf', 'crate'],
  ['wall', 'pit'], ['boulder', 'hurdle'], ['express', 'beam'], ['pit', 'wolf'], ['boulder', 'sled'],
  ['express', 'hurdle'], ['wall', 'beam'], ['boulder', 'crate'], ['sled', 'wolf'], ['pit', 'wall'],
  ['express', 'sled'], ['beam', 'hurdle'], ['wolf', 'beam'], ['pit', 'express'], ['boulder', 'wall'],
  ['express', 'wolf'], ['pit', 'pit'], ['boulder', 'boulder'], ['wall', 'wolf'], ['express', 'pit'],
  ['wall', 'wall'], ['sled', 'express'], ['beam', 'boulder'], ['express', 'express'], ['wolf', 'boulder'],
];

export class DashCourse {
  readonly items: DashItem[] = [];
  readonly finishS: number;
  /** No rows are laid past this point. */
  limit: number;
  /** Stretches the space between rows while a boss is throwing things. */
  roomy = 1;
  readonly startSpeed: number;
  readonly topSpeed: number;
  private readonly rand: () => number;
  private readonly pool: DashThing[];
  private next = 900;
  private safe = 1;
  private row = 0;

  constructor(readonly level: number, seed = 5000 + level, readonly calm = false, private readonly endless = false) {
    const n = clampLevel(level);
    const spec = getGlacierRunLevelSpec(n);
    this.rand = rng(seed);
    this.finishS = endless ? Infinity : (calm ? 620 : spec.stageDistanceM) * PER_M;
    this.limit = this.finishS - 500;
    this.startSpeed = spec.baseSpeed;
    this.topSpeed = spec.maxSpeed;
    const known: DashThing[] = ['hurdle', 'crate'];
    if (n >= 2) known.push('beam');
    if (n >= 3) known.push('pit');
    if (n >= 4) known.push('sled');
    if (n >= 5) known.push('wolf');
    if (n >= 6) known.push('wall');
    if (n >= 7) known.push('boulder');
    if (n >= 8) known.push('express');
    // The level's own obstacles turn up three times as often
    this.pool = [...known, ...FLAVOUR[n - 1], ...FLAVOUR[n - 1], ...FLAVOUR[n - 1]];
  }

  speedAt(s: number): number {
    const u = this.endless ? 1 - Math.exp(-s / 60000) : Math.min(1, s / this.finishS);
    return this.startSpeed + (this.topSpeed - this.startSpeed) * u;
  }

  private pick(): DashThing {
    return this.pool[Math.floor(this.rand() * this.pool.length)];
  }

  /** Builds rows up to `s`. One lane can always be passed, never more than a step from the last one. */
  extendTo(s: number): void {
    const { rand } = this;
    const hard = Math.min(1, (this.level - 1) / 9) + lateGame(this.level) * 0.5;
    while (this.next < s && this.next < this.limit) {
      const at = this.next;
      const speed = this.speedAt(at);
      const move = Math.floor(rand() * 3) - 1;
      const safe = Math.max(0, Math.min(DASH_LANES - 1, this.safe + move));
      const crossed = safe !== this.safe;
      const breather = this.row % 7 === 6;
      let room = speed * (1.42 - hard * 0.4);
      const line = (lane: number, z: (i: number) => number, count = 6, from = at - 130) => {
        for (let i = 0; i < count; i++) this.items.push({ kind: 'coin', s: from + i * 62, lane, len: 0, z: z(i) });
      };

      const from = this.items.length;
      if (this.calm) {
        for (const lane of [0, 1, 2]) if (lane === safe || rand() > 0.55) line(lane, () => 26);
        if (this.row % 5 === 2) this.items.push({ kind: 'hurdle', s: at, lane: safe, len: 20, z: 0 });
        room = speed * 1.1;
      } else if (breather) {
        line(safe, () => 26, 8);
        const heal = this.row % 21 === 13;
        const kinds: DashPower[] = ['shield', 'magnet', 'triple_shot', 'rage', 'mega_shot', 'slow_mo'];
        if (this.row % 21 === 6 || heal) {
          this.items.push({ kind: 'power', s: at + 140, lane: (safe + 1) % 3, len: 0, z: 30, power: heal ? 'heal' : kinds[(this.level + this.row) % kinds.length] });
        }
      } else {
        const things: (DashThing | null)[] = [null, null, null];
        for (let lane = 0; lane < DASH_LANES; lane++) if (rand() < 0.45 + hard * 0.42) things[lane] = this.pick();
        // The safe lane asks for a jump or a slide at most, and nothing right after a lane change on early levels
        const mine = things[safe];
        if (!passable(mine) || (crossed && rand() > hard * 0.7)) things[safe] = null;
        let longest = 0;
        things.forEach((kind, lane) => {
          if (!kind) return;
          const item: DashItem = { kind, s: at, lane, len: 24, z: 0 };
          if (kind === 'sled') {
            item.len = 420 + Math.floor(rand() * 2) * 200;
            item.ramp = rand() > 0.35;
            if (item.ramp) line(lane, () => ROOF + 24, Math.floor(item.len / 62) - 1, at + RAMP + 40);
          } else if (kind === 'express') {
            item.len = 420;
            item.rush = 150 + hard * 150;
          } else if (kind === 'boulder') {
            item.len = 60;
            item.rush = 110 + hard * 130;
          } else if (kind === 'pit') item.len = 120 + hard * 50;
          else if (kind === 'wall') item.len = 60;
          if (kind === 'sled') longest = Math.max(longest, item.len);
          this.items.push(item);
        });
        room += longest;
        if (this.row % 2 === 0) {
          const k = things[safe];
          if (k === 'hurdle' || k === 'crate' || k === 'pit' || k === 'wolf' || k === 'boulder') {
            // Coins trace the jump
            line(safe, (i) => 30 + Math.sin(((i + 0.5) / 6) * Math.PI) * 88, 6, at + (k === 'pit' ? 60 : 12) - 155);
          } else line(safe, () => (k === 'beam' ? 14 : 26));
        }
      }
      const added = this.items.splice(from).sort((a, b) => a.s - b.s);
      for (const item of added) this.insert(item);
      this.safe = safe;
      this.row += 1;
      this.next += room * this.roomy;
    }
  }

  /** Adds one item in course order. */
  insert(item: DashItem): void {
    let i = this.items.length;
    while (i > 0 && this.items[i - 1].s > item.s) i -= 1;
    this.items.splice(i, 0, item);
  }

  /** Ends the course here and clears what was laid beyond it. */
  stopAt(s: number): void {
    this.limit = s;
    this.items.splice(0, this.items.length, ...this.items.filter((i) => i.s + i.len < s));
  }
}

export function countDashCoins(level: number, seed?: number, calm = false): number {
  const c = new DashCourse(level, seed, calm);
  c.extendTo(c.finishS);
  return c.items.filter((i) => i.kind === 'coin').length;
}
