import type { StoredPower } from '../data/powerUps';
import type { BossView } from '../lib/bossShow';
import type { CutIn } from '../lib/finisher';
import type { Gear } from '../data/journey';
import type { CharacterId, CustomCharacterColors, LevelConfig, PowerUp2DKind, YetiColorId } from '../types';

export const VIEW_W = 1200;
export const VIEW_H = 675;

/** Racing cameras: driver's seat, looking down from the sky, or behind the buggy. */
export type RaceView = 'inside' | 'sky' | 'behind';

export type StageButton = 'jump' | 'attack' | 'dash' | 'special' | 'powerup' | 'interact';

export type SwipeDir = 'left' | 'right' | 'up' | 'down';

export interface HeldInput {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  attack: boolean;
  /** Auto attack is on: strike when it makes sense. */
  auto?: boolean;
}

export interface StageHero {
  name: string;
  characterId: CharacterId;
  colorwayId: YetiColorId;
  customColors?: CustomCharacterColors;
  hatId: string;
  scarfId: string;
  outfitId: string;
  /** Upgrades bought with coins. */
  gear?: Gear;
  /** Extra special charge from hero mastery. */
  bonusCharge?: number;
}

export interface StageHud {
  hp: number;
  maxHp: number;
  timeLeft: number;
  score: number;
  coins: number;
  coinGoal: number;
  /** 0..100 special meter. */
  charge: number;
  /** What to do right now. */
  goal: string;
  /** 0..1 along the level. */
  progress: number;
  /** Large readout such as race position. */
  place?: string;
  lap?: string;
  ammo?: { now: number; max: number };
  boss?: { name: string; hp: number; maxHp: number };
  effects: { kind: PowerUp2DKind; left: number; total: number }[];
  stored?: StoredPower;
  /** Set while something can be used with E. */
  prompt?: string;
  /** Rivals or landmarks on the progress bar. */
  marks: { at: number; color: string }[];
}

export interface StageResult {
  won: boolean;
  headline: string;
  score: number;
  coins: number;
  gems: number;
  timeSec: number;
  hpPct: number;
  hits: number;
  knockouts: number;
  smashed: number;
  rank: number;
  contenders: number;
  statLabel: string;
  statValue: string;
}

/** A 2D game without any React: the stage steps it, draws it and reads its state. */
/** A solid picture of the world under the game's own canvas. */
export interface SolidView {
  readonly ok: boolean;
  tooSlow(ms: number): boolean;
  dispose(): void;
}

export interface StageEngine {
  /** Set once the solid world is ready; without it everything is painted. */
  world?: SolidView | null;
  enter?(front: HTMLCanvasElement): Promise<void>;
  readonly result: StageResult | null;
  step(dt: number, held: HeldInput): void;
  press(button: StageButton): void;
  release(button: StageButton): void;
  draw(ctx: CanvasRenderingContext2D, t: number): void;
  /** Lane games: one flick of a thumb. */
  swipe?(dir: SwipeDir): void;
  /** Racing only. */
  setView?(view: RaceView): void;
  hud(): StageHud;
  /** Set while a boss is about, and once more when it falls. */
  bossView?(): BossView | null;
  readonly banner?: Banner;
  /** Set when the player lets their move go; the stage plays it, then calls finishMove. */
  cutIn?: CutIn | null;
  finishMove?(cut: CutIn): void;
  dispose(): void;
}

export type StageEngineFactory = (level: LevelConfig, hero: StageHero) => StageEngine;

export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Big centred message with a line under it, faded in and out by the engine clock. */
export class Banner {
  private text = '';
  private sub = '';
  private color = '#ffffff';
  private age = 9;
  private dur = 1;
  /** Hidden while a boss has the stage. */
  muted = false;
  /** Set lower while a boss bar takes up the top. */
  top = 214;

  show(text: string, sub = '', color = '#7dd3fc', dur = 1.4): void {
    this.text = text;
    this.sub = sub;
    this.color = color;
    this.dur = dur;
    this.age = 0;
  }

  update(dt: number): void {
    this.age += dt;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.muted || this.age >= this.dur) return;
    const a = Math.min(1, this.age * 9, (this.dur - this.age) * 5);
    const pop = 1 + Math.max(0, 0.14 - this.age) * 2.4;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(VIEW_W / 2, this.top);
    ctx.scale(pop, pop);
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.font = '800 38px Oxanium, sans-serif';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(4,10,22,0.82)';
    ctx.strokeText(this.text, 0, 0);
    ctx.fillStyle = this.color;
    ctx.fillText(this.text, 0, 0);
    if (this.sub) {
      ctx.font = '600 18px Oxanium, sans-serif';
      ctx.lineWidth = 5;
      ctx.strokeText(this.sub, 0, 30);
      ctx.fillStyle = '#f1f5f9';
      ctx.fillText(this.sub, 0, 30);
    }
    ctx.restore();
  }
}
