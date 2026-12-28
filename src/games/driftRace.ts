import type { BossView } from '../lib/bossShow';
import { FINISH_AT, type CutIn } from '../lib/finisher';
import { softLevel } from '../data/levelCount';
import type { CharacterId, LevelConfig, LevelThemeSpec, PowerUp2DKind, YetiColorId } from '../types';
import { CHARACTER_ROSTER, getCharacterStatMultipliers, getRosterCharacter, toRosterCharacterId } from '../data/characterRoster';
import { POWER_UPS, type RaceItem } from '../data/powerUps';
import { getHeroWeapon, getStarterWeapon, type GunWeapon, type HeroWeapon } from '../data/weapons';
import { LEVEL_THEMES } from '../data/levelThemesAndVariety';
import { drawGust, withAlpha } from '../lib/stageBackdrops';
import { windGust } from '../lib/platformerPhysics';
import { soundEngine } from '../lib/sound';
import { getYetiColorway } from '../data/gameCatalog';
import type { StickmanPose } from '../lib/stickmanRenderer';
import {
  Banner, VIEW_H, VIEW_W, clamp,
  type HeldInput, type RaceView, type StageButton, type StageEngine, type StageHero, type StageHud, type StageResult,
} from './engine';
import { gearBoost } from '../data/journey';
import { LANES, START_X, applyPick, bendAt, buildRaceTrack, pickLabel, roadAt, type RaceFeature, type RaceTrack } from './raceTracks';
import { drawBolts } from '../lib/weaponArt';
import { drawRearBuggy } from './rearBuggy';
import { RoadFx } from './roadFx';
import { BOX_TONES, drawMine, drawPlow, drawSlick, drawRoadFeature } from './roadProps';
import { drawCockpit } from './cockpit';
import { LANE_W, RoadView, type RoadItem, type Spot } from './roadView';
import type { RoadWorld } from '../solid/road';

const TOP_SPEED = 620;
const GRAVITY = 1500;
const HOP = 440;
const SHOT_DAMAGE = 24;
const BLADE_REACH = 118;

interface Racer {
  name: string;
  characterId: CharacterId;
  colorway: YetiColorId;
  /** Rivals carry their own hero's weapon, and only that. */
  weapon: HeroWeapon;
  color: string;
  isPlayer: boolean;
  boss: boolean;
  /** Total distance; laps are derived from it. */
  s: number;
  v: number;
  y: number;
  vy: number;
  air: boolean;
  airTime: number;
  pitch: number;
  flip: number;
  lane: number;
  laneV: number;
  wantLane: number;
  thinkIn: number;
  spin: number;
  boost: number;
  invuln: number;
  hp: number;
  maxHp: number;
  power: number;
  toughness: number;
  topSpeed: number;
  /** Seconds left of Snow Plow and Ice Bubble. */
  plowT: number;
  bubbleT: number;
  /** Item in hand, and the wait before a rival uses it. */
  item: RaceItem | null;
  itemT: number;
  fireCd: number;
  mineCd: number;
  wheel: number;
  pose: StickmanPose;
  act: number;
  actDur: number;
  bladeStep: number;
  bladeLive: boolean;
  bladeHits: Set<Racer>;
  flash: number;
  squash: number;
  out: boolean;
  finished: number | null;
  key: object;
  /** Feature that last hit, so one rock cannot hit twice. */
  lastHit: RaceFeature | null;
}

interface Shot { s: number; lane: number; y: number; v: number; vl: number; from: Racer; life: number; mega: boolean; damage: number; pierce: boolean; color: string }
interface Mine { s: number; lane: number; y: number; life: number }
interface Snowball { s: number; lane: number; y: number; v: number; from: Racer; to: Racer; life: number }

const ITEMS: RaceItem[] = ['snowball', 'turbo', 'oil', 'bubble', 'plow', 'hail', 'wrench'];
/** Seconds an item box spins before it settles. */
const ROLL = 0.75;
/** Seconds between the clouds and the hail. */
const HAIL_TELL = 0.95;

const HELD_NONE: HeldInput = { left: false, right: false, up: false, down: false, attack: false };

/** Seconds of drift for each speed burst, with the sparks' colour and the burst's length. */
const DRIFT_TIERS = [
  { at: 0.5, color: '#7dd3fc', burst: 0.55, name: 'Drift' },
  { at: 1.15, color: '#fdba74', burst: 0.95, name: 'Big drift' },
  { at: 2, color: '#e879f9', burst: 1.5, name: 'Perfect drift' },
];

/** Seconds between the red lanes and the blast. */
const BLAST_TELL = 1;

export class DriftRace implements StageEngine {
  result: StageResult | null = null;

  private readonly track: RaceTrack;
  private readonly theme: LevelThemeSpec;
  private readonly laps: number;
  private readonly finishS: number;
  private readonly view: RoadView;
  private readonly g: number;
  private readonly wind: number;
  private readonly night: boolean;
  private readonly calm: boolean;
  private readonly endless: boolean;
  private readonly racers: Racer[] = [];
  private readonly me: Racer;
  private readonly boss: Racer | null = null;
  private blast: { left: number; lanes: number[] } | null = null;
  private blastCd = 5;
  /** Way the buggy is sliding, how long it has charged, and the angle on screen. */
  private drift = 0;
  private driftT = 0;
  private driftYaw = 0;
  private hopHeld = false;
  private sparkIn = 0;
  /** Time spent in a rival's wake, and whether it is pulling now. */
  private wakeT = 0;
  private wake = false;
  private rub = 0;
  private taught = false;
  private furious = false;
  private readonly fx = new RoadFx((s, lane, up) => this.view.onLane(s, lane, up));
  readonly banner = new Banner();
  private readonly gone = new Map<RaceFeature, number>();
  private readonly coinLap = new Map<RaceFeature, number>();
  /** Lap on which each pair of number gates was last taken, by position. */
  private readonly picked = new Map<number, number>();
  private cam: RaceView = 'behind';
  private shots: Shot[] = [];
  private mines: Mine[] = [];
  private held: HeldInput = HELD_NONE;
  private time = 0;
  private timeLeft: number;
  private readonly startTime: number;
  private freeze = 0;
  private ammo = 0;
  private charge = 40;
  cutIn: CutIn | null = null;
  private shown = false;
  /** Tricks landed back to back; each one is worth more than the last. */
  private chain = 0;
  private chainT = 0;
  private readonly brushed = new Map<RaceFeature, number>();
  private overdrive = 0;
  private overdriveTick = 0;
  /** Hero moves in progress. */
  private slamT = 0;
  private guardT = 0;
  private decoys = 0;
  private decoyT = 0;
  private barrage = 0;
  private barrageTick = 0;
  private tide: { s: number; life: number; hit: Set<Racer> } | null = null;
  private bolts: { pts: [number, number][]; left: number }[] = [];
  /** Time left on the spinning item box. */
  private rolling = 0;
  private slicks: { s: number; lane: number; y: number; life: number; from: Racer }[] = [];
  private balls: Snowball[] = [];
  private hail: { from: Racer; left: number } | null = null;
  /** Rivals take turns: seconds until one may aim at the player again. */
  private aimCd = 9;
  private boxTip = false;
  /** A tap on nitro as the race starts. */
  private jumped = false;
  private coins = 0;
  private hits = 0;
  private knockouts = 0;
  private smashed = 0;
  private score = 0;
  private checkpoint = 0;
  private lapSeen = 0;
  private lastCall = false;
  private nagLap = -1;
  private ending = 0;
  private endWon = false;
  private headline = '';

  constructor(private readonly level: LevelConfig, private readonly hero: StageHero) {
    this.calm = level.kind === 'bonus';
    this.charge += hero.bonusCharge ?? 0;
    this.endless = level.kind === 'endless';
    this.track = buildRaceTrack(level.specLevel ?? 1, this.calm);
    this.theme = level.theme ?? (this.endless ? LEVEL_THEMES.neon_arcade : LEVEL_THEMES.aurora_ridge);
    const { spec } = this.track;
    this.laps = this.endless ? 99 : this.calm ? 1 : spec.laps;
    this.finishS = START_X + this.laps * this.track.length;
    this.view = new RoadView(this.track, this.theme);
    this.g = GRAVITY * spec.gravity;
    this.wind = level.signatureMechanic === 'wind_gusts' ? level.windStrength ?? 1 : (spec.level % 10 === 0 ? 0.6 : 0);
    this.night = Boolean(level.isNightLevel) && level.signatureMechanic === 'night_visibility';
    // Clock races start short and earn the rest at checkpoints
    this.startTime = level.timeLimitSec;
    this.timeLeft = spec.goal === 'clock' && !this.calm && !this.endless ? level.timeLimitSec * 0.45 : level.timeLimitSec;

    const stats = getCharacterStatMultipliers(hero.characterId);
    this.me = this.makeRacer(hero.name, hero.characterId, hero.colorwayId, true, 1);
    this.ammo = this.ammoMax;
    this.me.maxHp = Math.round(100 * stats.maxHpMult * gearBoost(hero.gear?.health));
    this.me.hp = this.me.maxHp;
    this.me.power = stats.powerMult * gearBoost(hero.gear?.power);
    this.me.toughness = stats.damageTakenMult;
    this.me.topSpeed = TOP_SPEED * (0.55 + stats.speedMult * 0.42) * (1 + (hero.gear?.power ?? 0) * 0.004);
    this.racers.push(this.me);

    if (!this.calm) {
      const mine = toRosterCharacterId(hero.characterId);
      const others = CHARACTER_ROSTER.filter((c) => c.id !== mine);
      for (let i = 0; i < spec.rivals; i++) {
        const c = others[(i + spec.level * 3) % others.length];
        const isBoss = spec.goal === 'boss' && i === 0 && !this.endless;
        const r = this.makeRacer(isBoss && level.boss ? level.boss.name : c.name.split(' ')[0], c.id, c.defaultColorway, false, i);
        r.boss = isBoss;
        r.topSpeed = TOP_SPEED * (spec.pace + (isBoss ? 0.02 : -i * 0.018)) * (level.kind === 'daily' ? level.enemySpeedMult / 1.1 : 1);
        r.s = START_X - 30 + (i + 1) * 64 - (i % 2) * 20;
        r.lane = (i + 1) % LANES;
        r.wantLane = r.lane;
        if (isBoss && level.boss) {
          r.color = level.boss.accentHex;
          r.maxHp = level.boss.maxHp;
          r.hp = r.maxHp;
          this.boss = r;
        }
        this.racers.push(r);
      }
    }
    this.me.s = START_X - 60;
    for (const r of this.racers) r.y = roadAt(this.track, r.s).h;
    this.follow(0);
    this.lapSeen = 0;
    this.banner.show(spec.twist, this.goalText(), this.theme.accentHex, 2.6);
  }

  private makeRacer(name: string, characterId: CharacterId, colorway: YetiColorId, isPlayer: boolean, i: number): Racer {
    const roster = getRosterCharacter(toRosterCharacterId(characterId));
    return {
      name, characterId, colorway, weapon: isPlayer ? getHeroWeapon(characterId) : getStarterWeapon(characterId), color: roster.colors.accentHex, isPlayer, boss: false,
      s: START_X, v: 0, y: 0, vy: 0, air: false, airTime: 0, pitch: 0, flip: 0,
      lane: isPlayer ? 2 : i % LANES, laneV: 0, wantLane: i % LANES, thinkIn: 0,
      spin: 0, boost: 0, invuln: 0, hp: 60, maxHp: 60, power: 1, toughness: 1, topSpeed: TOP_SPEED,
      plowT: 0, bubbleT: 0, item: null, itemT: 0, fireCd: 1.5, mineCd: 5, wheel: 0,
      pose: 'guard', act: 0, actDur: 0, bladeStep: 0, bladeLive: false, bladeHits: new Set(), flash: 0, squash: 0,
      out: false, finished: null, key: {}, lastHit: null,
    };
  }

  private get ammoMax(): number {
    return this.me.weapon.kind === 'gun' ? this.me.weapon.raceMag : 0;
  }

  // --- course queries -------------------------------------------------------

  private lapOf(s: number): number {
    return Math.max(0, Math.floor((s - START_X) / this.track.length));
  }

  private lapX(s: number): number {
    const l = this.track.length;
    return ((s % l) + l) % l;
  }

  private zoneAt(s: number, lap: number): 'ice' | 'gap' | null {
    const x = this.lapX(s);
    for (const z of this.track.zones) {
      if (x < z.x || x > z.x + z.w) continue;
      if (z.kind === 'crack') {
        if (lap >= 1) return 'gap';
        continue;
      }
      return z.kind;
    }
    return null;
  }

  private ranked(): Racer[] {
    return this.racers
      .filter((r) => !r.out)
      .sort((a, b) => {
        if (a.finished !== null && b.finished !== null) return a.finished - b.finished;
        if (a.finished !== null) return -1;
        if (b.finished !== null) return 1;
        return b.s - a.s;
      });
  }

  private rankOf(r: Racer): number {
    return this.ranked().indexOf(r) + 1;
  }

  private goalText(): string {
    if (this.calm) return 'Grab every coin before the flag';
    if (this.endless) return 'Survive as many laps as you can';
    const { goal } = this.track.spec;
    if (goal === 'podium') return 'Finish in the top 3';
    if (goal === 'clock') return 'Reach checkpoints to add time';
    if (goal === 'coins') return `Collect ${this.level.targetCollectibles} coins and finish`;
    if (goal === 'knockout') return 'Never be last at the line';
    return `Beat ${this.boss?.name ?? 'the boss'} to the flag, or wreck it`;
  }

  // --- input ----------------------------------------------------------------

  press(button: StageButton): void {
    if (this.ending > 0 || this.result) return;
    const me = this.me;
    if (button === 'jump') {
      this.hopHeld = true;
      if (!me.air) this.hop(me);
      else if (me.flip === 0 && me.airTime > 0.05) {
        me.flip = 0.001;
        soundEngine.playDash();
      }
    } else if (button === 'attack') this.attack(me);
    else if (button === 'dash') this.nitro();
    else if (button === 'special') this.startMove();
    else if (button === 'powerup') this.useStored();
  }

  release(button: StageButton): void {
    if (button === 'jump') this.hopHeld = false;
    if (button === 'jump' && this.me.air && this.me.vy > 160 && this.me.flip === 0) this.me.vy *= 0.6;
  }

  private hop(r: Racer): void {
    r.air = true;
    r.airTime = 0;
    r.vy = HOP + r.v * Math.max(-0.1, roadAt(this.track, this.lapX(r.s)).m) * 0.6;
    r.squash = -0.18;
    if (r.isPlayer) soundEngine.playDash();
    this.fx.dust(r.s, r.lane, r.y, 6, this.theme.particleHex);
  }

  private nitro(): void {
    if (!this.jumped && this.time < 0.7) {
      this.jumped = true;
      if (this.time === 0) {
        this.banner.show('Too early', 'Tap nitro on Go', '#cbd5e1', 1);
        return;
      }
      this.boostRacer(this.me, 1.3);
      this.trick('Boost start', 60, 0);
      return;
    }
    if (this.me.boost > 0.25) return;
    if (this.charge < 25) {
      this.banner.show('Boost empty', 'Flips, coins and hits refill it', '#cbd5e1', 0.9);
      return;
    }
    this.charge -= 25;
    this.boostRacer(this.me, 1.15);
  }

  private boostRacer(r: Racer, dur: number): void {
    r.boost = Math.max(r.boost, dur);
    r.v = Math.max(r.v, r.topSpeed * 0.85);
    if (r.isPlayer) {
      soundEngine.playNitro();
      this.fx.shake = Math.max(this.fx.shake, 5);
    }
  }

  /** Each hero has one move of their own. */
  private startMove(): void {
    if (this.cutIn || this.ending > 0) return;
    if (this.bossView()?.low) {
      this.cutIn = { full: true, kill: true };
      return;
    }
    if (this.charge < 100) {
      this.banner.show('Move charging', `${Math.floor(this.charge)}%`, '#cbd5e1', 0.8);
      return;
    }
    this.charge = 0;
    // The first one of a run is the whole show, later ones stay quick
    this.cutIn = { full: !this.shown, kill: false };
    this.shown = true;
  }

  finishMove({ full, kill }: CutIn): void {
    this.cutIn = null;
    if (kill) {
      if (!this.bossView()?.low) return;
      const b = this.boss!;
      b.invuln = 0;
      this.hitWith(b, Math.ceil(b.hp / this.me.power) + 1);
      return;
    }
    if (full) {
      const { me } = this;
      for (const o of this.racers) if (o !== me && !o.out && o.s > me.s - 260 && o.s < me.s + 1100) this.hitWith(o, 46);
      this.smashNear(-40, 700);
    }
    this.runMove();
  }

  private runMove(): void {
    const { me } = this;
    const { special } = getRosterCharacter(toRosterCharacterId(me.characterId)).abilities;
    this.banner.show(special.name, '', me.color, 1.1);
    soundEngine.playSlam();
    const near = (back: number, ahead: number) => this.racers.filter((o) => o !== me && !o.out && o.s > me.s - back && o.s < me.s + ahead);
    switch (special.specialId) {
      case 'flurry_rush':
        this.overdrive = 2.8;
        this.overdriveTick = 0;
        me.invuln = 3;
        this.boostRacer(me, 2.8);
        break;
      case 'tusk_slam':
        if (!me.air) this.hop(me);
        me.invuln = 1.2;
        this.slamT = 0.55;
        break;
      case 'split_signature':
        this.decoys = 2;
        this.decoyT = 8;
        this.boostRacer(me, 1.1);
        break;
      case 'tidal_wave':
        me.hp = Math.min(me.maxHp, me.hp + 30);
        this.tide = { s: me.s + 40, life: 1.5, hit: new Set() };
        break;
      case 'shell_guard':
        this.guardT = 4.5;
        me.invuln = 4.5;
        break;
      case 'liquidity_burst':
        for (const o of near(160, 1000)) {
          this.hitWith(o, 50);
          o.v *= 0.5;
          this.fx.ring(o.s, o.lane, o.y + 34, 120, '#34d399', 0.5);
        }
        this.fx.shake = 12;
        break;
      case 'bubble_barrage':
        this.barrage = 14;
        this.barrageTick = 0;
        break;
      default: {
        const hits = near(300, 1300).sort((a, b) => Math.abs(a.s - me.s) - Math.abs(b.s - me.s)).slice(0, 5);
        const at = (s: number, lane: number, up: number): [number, number] | null => {
          const p = this.view.onLane(s, lane, up);
          return p && [p.x, p.y];
        };
        const pts = [at(me.s, me.lane, me.y + 60), ...hits.map((o) => at(o.s, o.lane, o.y + 40))].filter((p) => p !== null);
        for (const o of hits) this.hitWith(o, 44);
        if (pts.length > 1) this.bolts.push({ pts, left: 0.4 });
        else this.boostRacer(me, 1.2);
      }
    }
  }

  /** A move lands like the last cut of a combo, without stopping the clock. */
  private hitWith(o: Racer, damage: number): void {
    this.me.bladeStep = 3;
    this.strike(this.me, o, damage, true);
    this.freeze = 0;
  }

  private smashNear(from: number, to: number): void {
    for (const f of this.track.features) {
      if (f.kind !== 'barrel' && f.kind !== 'rock') continue;
      const x = f.x - this.lapX(this.me.s);
      if (x > from && x < to && !this.isGone(f)) this.smash(f, this.me);
    }
  }

  private stepMove(dt: number): void {
    const { me } = this;
    this.guardT = Math.max(0, this.guardT - dt);
    this.decoyT = Math.max(0, this.decoyT - dt);
    if (this.decoyT === 0) this.decoys = 0;
    this.bolts = this.bolts.filter((b) => (b.left -= dt) > 0);
    if (this.slamT > 0) {
      this.slamT -= dt;
      if (this.slamT <= 0) {
        for (const o of this.racers) if (o !== me && !o.out && Math.abs(o.s - me.s) < 380) this.hitWith(o, 70);
        this.smashNear(-60, 380);
        this.fx.ring(me.s, me.lane, me.y + 8, 260, me.color, 0.6);
        this.fx.shards(me.s, me.lane, me.y + 10, '#e0f2fe', 20, 420);
        this.fx.shake = 16;
        soundEngine.playExplosion();
      }
    }
    if (this.tide) {
      const t = this.tide;
      const was = t.s;
      t.s += (me.v + 820) * dt;
      t.life -= dt;
      for (const o of this.racers) {
        if (o === me || o.out || t.hit.has(o) || o.s < was - 40 || o.s > t.s + 40) continue;
        t.hit.add(o);
        this.hitWith(o, 34);
      }
      this.smashNear(was - me.s, t.s - me.s);
      if (t.life <= 0) this.tide = null;
    }
    if (this.barrage > 0) {
      this.barrageTick -= dt;
      if (this.barrageTick <= 0) {
        this.barrageTick = 0.07;
        this.barrage -= 1;
        me.pose = 'shoot';
        me.act = me.actDur = 0.12;
        this.launch(me, (Math.random() - 0.5) * 5, false, { damage: 20, color: this.barrage % 2 ? '#fde047' : '#7dd3fc' });
        soundEngine.playGunshot('burst');
      }
    }
  }

  private useStored(): void {
    if (this.rolling > 0 || !this.me.item || this.me.spin > 0) return;
    this.useItem(this.me);
  }

  /** What a box gives depends on your place: the back gets help, the front gets cover. */
  private roll(r: Racer): RaceItem {
    const back = (this.rankOf(r) - 1) / Math.max(1, this.ranked().length - 1);
    const hurt = r.isPlayer ? 1 - r.hp / r.maxHp : 0;
    const odds: Record<RaceItem, number> = {
      snowball: back > 0 ? 1.4 + back * 1.6 : 0,
      turbo: 0.8 + back * 2.4,
      oil: 2.2 - back * 1.8,
      bubble: 2.4 - back * 1.5,
      plow: 0.8 + back,
      hail: back > 0.55 ? 1.3 : 0,
      wrench: hurt > 0.3 ? hurt * 3.4 : 0,
    };
    let pick = Math.random() * ITEMS.reduce((n, k) => n + odds[k], 0);
    return ITEMS.find((k) => (pick -= odds[k]) < 0) ?? 'turbo';
  }

  private takeBox(f: RaceFeature, r: Racer): void {
    this.gone.set(f, this.time + 2.6);
    const near = Math.abs(r.s - this.me.s) < 1200;
    if (near) this.fx.shards(r.s + 20, f.lane, r.y + 44, BOX_TONES[f.lane % 4], 12, 300);
    if (r.isPlayer) {
      soundEngine.playPickup('power');
      if (r.item) {
        // Hands full: the box still pays a little nitro
        this.charge = Math.min(100, this.charge + 8);
        return;
      }
      this.rolling = ROLL;
    } else if (r.item) return;
    else r.itemT = 1 + Math.random() * 2.6 + (10 - softLevel(this.track.spec.level)) * 0.16;
    r.item = this.roll(r);
  }

  /** The nearest racer in front, if one is close enough to chase. */
  private quarry(r: Racer): Racer | undefined {
    return this.racers.filter((o) => o !== r && !o.out && o.finished === null && o.s > r.s + 20 && o.s < r.s + 2000).sort((p, q) => p.s - q.s)[0];
  }

  private useItem(r: Racer): void {
    const { item } = r;
    if (!item) return;
    r.item = null;
    const { name, color, lasts } = POWER_UPS[item];
    const near = Math.abs(r.s - this.me.s) < 1100;
    let note = '';
    switch (item) {
      case 'turbo': this.boostRacer(r, r.isPlayer ? 2.3 : 1.5); break;
      case 'plow': r.plowT = lasts; break;
      case 'bubble': r.bubbleT = lasts; break;
      case 'wrench': r.hp = Math.min(r.maxHp, r.hp + 40); break;
      case 'oil':
        // Three patches across the road behind the buggy
        for (const o of [-1, 0, 1]) {
          const lane = r.lane + o * 0.95;
          // A rival leaves one, so there is always a way past
          if ((r.isPlayer || o === 0) && lane > -0.6 && lane < LANES - 0.4) this.slicks.push({ s: r.s - 70 - Math.abs(o) * 50, lane, y: roadAt(this.track, this.lapX(r.s - 70)).h, life: 12, from: r });
        }
        if (near) soundEngine.playSkid();
        break;
      case 'snowball': {
        const to = this.quarry(r);
        if (!to) {
          r.item = item;
          r.itemT = 2;
          if (r.isPlayer) this.banner.show('Nobody ahead', 'Keep it for later', '#cbd5e1', 0.8);
          return;
        }
        this.balls.push({ s: r.s + 60, lane: r.lane, y: r.y, v: Math.max(r.v, to.v) + 320, from: r, to, life: 6 });
        r.pose = 'shoot';
        r.act = r.actDur = 0.3;
        if (near) soundEngine.playDash();
        if (r.isPlayer) note = `At ${to.name}`;
        if (to.isPlayer) {
          this.banner.show('Snowball behind you', 'Hop as it reaches you', '#fda4af', 1.3);
          soundEngine.playBell(1);
        }
        break;
      }
      case 'hail':
        this.hail = { from: r, left: HAIL_TELL };
        if (!r.isPlayer && r.s < this.me.s) {
          this.banner.show('Hail storm coming', `From ${r.name}`, '#fda4af', 1);
          soundEngine.playBell(1);
        }
        break;
    }
    if (r.isPlayer) {
      this.banner.show(name, note, color, 0.9);
      if (item === 'bubble' || item === 'plow' || item === 'wrench') soundEngine.playPickup('gem');
    } else if (near) this.fx.label(r.s, r.lane, r.y + 118, name, color, 16);
  }

  /** The bubble takes the blow and bursts. */
  private popBubble(r: Racer): boolean {
    if (r.bubbleT <= 0) return false;
    r.bubbleT = 0;
    r.invuln = 0.8;
    this.fx.ring(r.s, r.lane, r.y + 40, 110, '#67e8f9', 0.4);
    this.fx.shards(r.s, r.lane, r.y + 40, '#cffafe', 14, 300);
    if (r.isPlayer) soundEngine.playIceShatter();
    return true;
  }

  private stepItems(dt: number): void {
    const { me } = this;
    if (this.rolling > 0) {
      const was = this.rolling;
      this.rolling -= dt;
      if (Math.floor(was * 9) !== Math.floor(this.rolling * 9)) soundEngine.playPinTick(1);
      if (this.rolling <= 0 && me.item) {
        const { name, gives, color } = POWER_UPS[me.item];
        this.banner.show(name, gives, color, this.boxTip ? 0.8 : 2);
        this.boxTip = true;
      }
    }
    this.aimCd -= dt;
    for (const r of this.racers) {
      if (r.isPlayer || r.out || r.finished !== null || !r.item || r.spin > 0 || r.air) continue;
      r.itemT -= dt;
      if (r.itemT > 0) continue;
      const aimed = (r.item === 'snowball' && this.quarry(r) === me) || (r.item === 'hail' && r.s < me.s);
      if (aimed) {
        if (this.aimCd > 0) continue;
        this.aimCd = 13 - softLevel(this.track.spec.level) * 0.6;
      }
      // Oil waits for somebody to be following
      if (r.item === 'oil' && r.itemT > -5 && !this.racers.some((o) => o !== r && !o.out && r.s - o.s > 60 && r.s - o.s < 620)) continue;
      this.useItem(r);
    }
    this.balls = this.balls.filter((b) => {
      b.life -= dt;
      const { to } = b;
      if (b.life <= 0 || to.out || to.finished !== null) return false;
      const gap = to.s - b.s;
      // Slower as it closes on the player, so there is time to hop it
      b.v += ((to.v + (to.isPlayer ? 250 : 430)) - b.v) * Math.min(1, dt * 3);
      b.s += b.v * dt;
      b.lane += clamp((to.lane - b.lane) * 5, -2.7, 2.7) * dt;
      b.y = roadAt(this.track, this.lapX(b.s)).h;
      if (Math.random() < dt * 24) this.fx.dust(b.s - 16, b.lane, b.y + 8, 1, '#f0f9ff');
      if (gap < -40) return false;
      if (Math.abs(gap) > 42 || Math.abs(b.lane - to.lane) > 0.6) return true;
      if (to.y - b.y > 34) {
        if (to.isPlayer) this.trick('Dodged', 90, 14);
        return false;
      }
      this.fx.shards(b.s, b.lane, b.y + 30, '#f0f9ff', 16, 340);
      this.pelt(b.from, to, 36, 11);
      return false;
    });
    if (this.hail) {
      this.hail.left -= dt;
      if (this.hail.left <= 0) {
        const { from } = this.hail;
        this.hail = null;
        this.fx.shake = Math.max(this.fx.shake, 9);
        soundEngine.playIceShatter();
        for (const o of this.racers) {
          if (o === from || o.out || o.finished !== null || o.s <= from.s) continue;
          this.fx.shards(o.s, o.lane, o.y + 70, '#e0f2fe', 12, 320);
          this.pelt(from, o, 26, 8);
        }
      }
    }
  }

  /** An item lands on somebody. */
  private pelt(from: Racer, to: Racer, power: number, damage: number): void {
    if (from.isPlayer) this.hitWith(to, power);
    else this.crash(to, damage, 0.46, to.isPlayer ? `Hit by ${from.name}` : undefined);
  }

  private attack(r: Racer): void {
    if (r.weapon.kind === 'gun') this.shoot(r, r.weapon);
    else this.swing(r);
  }

  private shoot(r: Racer, gun: GunWeapon): void {
    if (r.fireCd > 0 || r.spin > 0) return;
    if (r.isPlayer) {
      if (this.ammo < 1) return;
      this.ammo -= 1;
      r.fireCd = Math.max(0.24, gun.cooldown);
      soundEngine.playGunshot(gun.sound);
    }
    r.pose = 'shoot';
    r.act = r.actDur = 0.3;
    // Rivals keep to single shots
    const count = r.isPlayer ? gun.count : 1;
    for (let i = 0; i < count; i++) {
      this.launch(r, (i - (count - 1) / 2) * 1.4, false, { damage: SHOT_DAMAGE * gun.damage, color: r.isPlayer ? gun.color : '#fb7185', gun });
    }
  }

  private launch(r: Racer, laneV: number, mega: boolean, with_: { damage?: number; color?: string; gun?: GunWeapon; life?: number } = {}): void {
    const color = mega ? '#facc15' : with_.color ?? '#7dd3fc';
    this.shots.push({
      s: r.s + 74, lane: r.lane, y: r.y + 52, v: r.v + (mega ? 1150 : with_.gun ? with_.gun.speed * 0.96 : 900), vl: laneV, from: r,
      life: with_.life ?? (with_.gun ? with_.gun.life * 0.95 : 0.85), mega, damage: mega ? 95 : with_.damage ?? SHOT_DAMAGE,
      pierce: mega || Boolean(r.isPlayer && with_.gun?.pierce), color,
    });
    this.fx.muzzle(r.s + 72, r.lane, r.y + 54, color, mega || with_.gun?.heavy ? 1.7 : 1);
  }

  private swing(r: Racer): void {
    if (r.weapon.kind !== 'blade' || r.act > 0.12 || r.spin > 0) return;
    r.bladeStep = (r.bladeStep % 3) + 1;
    r.pose = (['slash1', 'slash2', 'slash3'] as const)[r.bladeStep - 1];
    r.act = r.actDur = (r.bladeStep === 3 ? 0.42 : 0.32) * r.weapon.tempo;
    r.bladeLive = true;
    r.bladeHits.clear();
    soundEngine.playSlash(r.bladeStep);
  }

  // --- simulation -----------------------------------------------------------

  step(dt: number, held: HeldInput): void {
    if (this.result) return;
    this.held = held;
    this.fx.update(dt);
    this.banner.update(dt);
    // Heavy hits slow the race for a blink; it never stops
    if (this.freeze > 0) {
      this.freeze -= dt;
      dt *= 0.3;
    }
    this.time += dt;
    if (this.ending > 0) {
      this.ending -= dt;
      if (this.ending <= 0) this.finish();
    } else {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        this.end(this.calm, 'Out of time');
      }
    }
    this.ammo = Math.min(this.ammoMax, this.ammo + dt * 0.15 * this.ammoMax);
    this.charge = Math.min(100, this.charge + dt * 2.2);
    this.chainT -= dt;
    if (this.chainT <= 0) this.chain = 0;
    if (this.held.attack || this.held.auto) this.attack(this.me);
    if (!this.taught && this.time > 7 && this.track.spec.level <= 4 && this.me.boost <= 0) {
      this.taught = true;
      this.banner.show('Try a drift', 'Brake while steering, then let go for a burst', '#7dd3fc', 2.6);
    }
    this.runOverdrive(dt);
    this.stepMove(dt);

    for (const r of this.racers) if (!r.out) this.drive(r, dt);
    this.bump();
    for (const r of this.racers) if (!r.out) this.touchFeatures(r);
    this.stepShots(dt);
    this.stepMines(dt);
    this.stepItems(dt);
    this.stepBlast(dt);
    this.countLaps();

    const me = this.me;
    this.follow(dt);
    soundEngine.setEngine(me.v / TOP_SPEED + (me.air ? 0.15 : 0), this.held.up || me.boost > 0 ? 1 : 0.4);
    if (this.boss || this.lapOf(me.s) === this.laps - 1) soundEngine.setMusicIntensity(1);
  }

  setView(cam: RaceView): void {
    this.cam = cam;
    this.follow(0);
  }

  private follow(dt: number): void {
    const { me } = this;
    // Step outside to watch a win
    this.view.use(this.cam === 'inside' && ((this.ending > 0 && this.endWon) || this.result?.won) ? 'behind' : this.cam);
    this.view.follow({ s: me.s, lane: me.lane, y: me.y, steer: clamp(me.laneV / 3.2, -1, 1), boost: me.boost > 0, speed: me.v, flip: me.flip, turn: this.driftYaw }, dt);
  }

  private drive(r: Racer, dt: number): void {
    const done = r.finished !== null || (r.isPlayer && this.ending > 0);
    const lap = this.lapOf(r.s);
    const x = this.lapX(r.s);
    const { h, m } = roadAt(this.track, x);
    const zone = this.zoneAt(r.s, lap);
    const icy = zone === 'ice' && !r.air;
    let gas = 0;
    let steer = 0;

    for (const k of ['boost', 'invuln', 'plowT', 'bubbleT', 'fireCd', 'mineCd', 'flash', 'act'] as const) {
      r[k] = Math.max(0, r[k] - dt);
    }
    if (r.act === 0) r.pose = done && r.isPlayer && this.endWon ? 'victory' : 'guard';
    r.squash *= Math.exp(-9 * dt);

    if (r.isPlayer && !done) {
      gas = this.held.down ? -1 : this.held.up ? 1 : 0.86;
      steer = (this.held.right ? 1 : 0) - (this.held.left ? 1 : 0);
      this.stepDrift(steer, dt, bendAt(this.track, x).k);
      this.stepWake(dt);
      if (this.drift) {
        // Sliding holds its speed: lean in to tighten, counter to run wide
        gas = 1;
        steer = this.drift * 0.42 + steer * 0.4;
      }
    } else if (done) {
      gas = -0.3;
    } else {
      gas = 1;
      steer = this.pilot(r, dt, lap);
    }

    if (r.spin > 0) {
      r.spin = Math.max(0, r.spin - dt);
      gas = 0;
      steer *= 0.25;
    }

    // Close races: rivals ease off far ahead and push when dropped
    const lead = r.isPlayer ? 0 : (r.s - this.me.s) / 1500;
    const skill = softLevel(this.track.spec.level);
    const band = r.isPlayer ? 1 : clamp(1 + skill * 0.004 - lead * (lead < 0 ? 0.15 + skill * 0.018 : 0.1 - skill * 0.005), 0.92, 1.24 + skill * 0.022);
    const top = r.topSpeed * band * (r.boost > 0 ? 1.42 : r.isPlayer && this.wake ? 1.1 : 1);
    // Quick off the line and out of a crash, then a long pull to the top
    const punch = r.isPlayer ? 1.12 + 0.9 * clamp(1 - r.v / (top * 0.62), 0, 1) : 1;

    if (!r.air) {
      if (gas > 0) r.v += (r.boost > 0 ? 1700 : icy ? 420 : 760) * punch * gas * Math.max(-0.4, 1 - r.v / (top * Math.max(0.62, gas))) * dt;
      else r.v += (gas < 0 ? 980 * gas * (icy ? 0.35 : 1) : -190) * dt;
      r.v -= 420 * m * dt;
    }
    if (r.v > top) r.v -= (r.v - top) * 1.5 * dt;
    const gust = this.wind ? windGust(this.time) * this.wind : 0;
    r.v = Math.max(done ? 0 : 60, r.v + gust * 60 * dt);

    // The player's wheel has weight: it bites in, then centres a touch faster
    const grip = icy ? 3.2 : r.air ? 4 : !r.isPlayer ? 13 : this.drift ? 6 : steer === 0 || steer * r.laneV < 0 ? 12 : 8.5;
    r.laneV += (steer * 3.5 - r.laneV) * (1 - Math.exp(-grip * dt)) + gust * 2.2 * dt;
    r.lane += r.laneV * dt * clamp(r.v / 260, 0.35, 1);
    // Bends throw the buggy outward, twice as hard on ice
    if (!r.air) r.lane -= ((bendAt(this.track, x).k * r.v * r.v) / LANE_W) * (r.isPlayer && this.drift ? 0.03 : icy ? 0.4 : r.isPlayer ? 0.3 : 0.2) * dt;
    if (r.lane < 0 || r.lane > LANES - 1) {
      r.lane = clamp(r.lane, 0, LANES - 1);
      r.laneV *= -0.2;
      // Scraping the snowbank costs a little speed
      if (r.isPlayer && !r.air && !this.drift && r.v > 260) {
        r.v -= 210 * dt;
        this.rub -= dt;
        if (this.rub <= 0) {
          this.rub = 0.09;
          this.fx.dust(r.s, r.lane + (r.lane > 1 ? 0.5 : -0.5), r.y + 6, 3, '#f0f9ff');
        }
      }
    }
    if (icy && r.isPlayer && Math.abs(r.laneV) > 2.2 && Math.random() < dt * 5) soundEngine.playSkid();

    // Ride the road, or fly off it when it drops away faster than gravity pulls
    r.s += r.v * dt;
    const next = roadAt(this.track, this.lapX(r.s)).h;
    const nextGap = this.zoneAt(r.s, lap) === 'gap';
    if (!r.air) {
      const rise = r.v * m;
      const free = h + rise * dt - 0.5 * this.g * dt * dt;
      if (nextGap || free > next + 0.9) {
        r.air = true;
        r.airTime = 0;
        r.vy = rise;
        r.y = free;
      } else {
        r.y = next;
        r.vy = rise;
        r.pitch += (Math.atan(m) - r.pitch) * (1 - Math.exp(-16 * dt));
      }
    } else {
      r.airTime += dt;
      r.vy -= this.g * dt;
      r.y += r.vy * dt;
      if (r.flip > 0) r.flip += dt / 0.52;
      if (r.flip >= 1) {
        r.flip = 0;
        if (r.isPlayer) {
          this.trick('Flip', 150, 20);
        }
      }
      r.pitch += (Math.atan2(r.vy, Math.max(200, r.v)) * 0.7 - r.pitch) * (1 - Math.exp(-5 * dt));
      if (nextGap) {
        if (r.y < next - 46) this.fall(r);
      } else if (r.y <= next) this.land(r, next);
    }
    r.wheel += (r.v * dt) / 17;
    if (!r.air && r.v > 260 && Math.random() < dt * (r.boost > 0 ? 46 : 16)) {
      this.fx.dust(r.s - 40, r.lane, r.y, 1, r.boost > 0 ? '#fdba74' : withAlpha(this.theme.groundHex, 0.8));
    }
    this.cut(r);
  }

  /** Hold brake or hop while steering to slide; let go for a burst of speed. */
  private stepDrift(steer: number, dt: number, bend: number): void {
    const { me } = this;
    const grab = this.held.down || this.hopHeld;
    if (!this.drift) {
      if (grab && steer && !me.air && me.v > 280 && me.spin <= 0) {
        this.drift = steer;
        this.taught = true;
        this.driftT = 0;
        this.sparkIn = 0;
        me.squash = -0.1;
        soundEngine.playSkid();
      }
    } else if (me.spin > 0 || me.v < 200) this.drift = 0;
    else if (!grab && steer !== this.drift) this.endDrift();
    else if (!me.air) {
      const was = this.driftTier();
      // Sliding into a bend charges faster than sliding on a straight
      this.driftT += dt * (bend * this.drift > 0 ? 1.45 : 0.85) * (steer === this.drift ? 1.1 : 0.9);
      const tier = this.driftTier();
      if (tier > was) {
        soundEngine.playChain(tier * 2 + 1);
        this.fx.ring(me.s - 20, me.lane, me.y + 10, 70 + tier * 14, DRIFT_TIERS[tier - 1].color, 0.3);
      }
      this.sparkIn -= dt;
      if (this.sparkIn <= 0) {
        this.sparkIn = 0.055;
        const color = tier ? DRIFT_TIERS[tier - 1].color : '#f0f9ff';
        for (const side of [-0.34, 0.34]) {
          if (tier) this.fx.shards(me.s - 30, me.lane + side, me.y + 6, color, 2, 170);
          this.fx.dust(me.s - 34, me.lane + side, me.y + 4, 1, color);
        }
        if (Math.random() < 0.1) soundEngine.playSkid();
      }
    }
    this.driftYaw += (this.drift - this.driftYaw) * (1 - Math.exp(-(this.drift ? 9 : 7) * dt));
  }

  private driftTier(): number {
    return DRIFT_TIERS.filter((d) => this.driftT >= d.at).length;
  }

  private endDrift(): void {
    const tier = this.driftTier();
    this.drift = 0;
    if (!tier) return;
    const { burst, name } = DRIFT_TIERS[tier - 1];
    this.boostRacer(this.me, burst);
    this.trick(name, 40 * tier, 4 * tier);
  }

  /** Tuck in close behind a rival and the still air pulls you along. */
  private stepWake(dt: number): void {
    const { me } = this;
    const tow = !me.air && me.v > 300 && this.racers.some((o) => o !== me && !o.out && o.s - me.s > 70 && o.s - me.s < 430 && Math.abs(o.lane - me.lane) < 0.5);
    this.wakeT = clamp(this.wakeT + (tow ? dt : -dt * 1.6), 0, 1.4);
    const was = this.wake;
    this.wake = this.wakeT > (was ? 0.2 : 0.55);
    if (this.wake && !was) {
      this.fx.label(me.s, me.lane, me.y + 100, 'Slipstream', '#bae6fd', 20);
      soundEngine.playDash();
    }
  }

  private land(r: Racer, h: number): void {
    const m = roadAt(this.track, this.lapX(r.s)).m;
    const drop = Math.max(0, -r.vy + r.v * m);
    r.air = false;
    r.y = h;
    r.squash = clamp(drop / 1900, 0.06, 0.3);
    if (r.flip > 0.12 && r.flip < 0.88) {
      r.flip = 0;
      this.crash(r, 9, 0.5, 'Bad landing');
    } else {
      const clean = r.airTime > 0.42;
      if (r.isPlayer) {
        soundEngine.playLand(clamp(drop / 700, 0.3, 1), 'snow');
        this.fx.shake = Math.max(this.fx.shake, clamp(drop / 130, 1, 6));
        if (clean) {
          this.charge = Math.min(100, this.charge + 7);
          this.score += 40;
        }
      }
    }
    r.flip = 0;
    r.vy = r.v * m;
    this.fx.dust(r.s, r.lane, r.y, 9, this.theme.particleHex);
  }

  /** Into the crevasse: winched out on the far side. */
  private fall(r: Racer): void {
    const x = this.lapX(r.s);
    const z = this.track.zones.find((q) => q.kind !== 'ice' && x >= q.x && x <= q.x + q.w);
    if (!z) return;
    r.s += z.x + z.w + 26 - x;
    r.air = false;
    r.flip = 0;
    r.vy = 0;
    r.y = roadAt(this.track, this.lapX(r.s)).h;
    r.v = r.isPlayer ? 120 : 300;
    r.spin = 0.45;
    r.invuln = 1.6;
    if (r.isPlayer) {
      this.hurt(r, 14);
      this.banner.show('Into the crevasse', 'Take ramps faster, or hop off the lip', '#fda4af', 1.4);
      soundEngine.playIceShatter();
    }
  }

  private crash(r: Racer, damage: number, keep: number, label?: string): void {
    if (r.invuln > 0) return;
    if (r.isPlayer && this.decoys > 0) {
      // A decoy takes the hit instead
      this.decoys -= 1;
      r.invuln = 0.7;
      this.fx.shards(r.s, r.lane + (this.decoys ? 1 : -1), r.y + 34, '#e879f9', 14, 300);
      soundEngine.playClash();
      return;
    }
    if (this.popBubble(r)) return;
    r.v *= r.isPlayer ? keep + 0.08 : keep;
    r.spin = Math.max(r.spin, r.isPlayer ? 0.34 : 0.42);
    if (r.isPlayer) this.drift = 0;
    r.invuln = 0.9;
    r.flash = 0.18;
    this.fx.impact(r.s + 30, r.lane, r.y + 34, '#fde68a', 0.8);
    if (r.isPlayer) {
      this.hurt(r, damage);
      soundEngine.playPunch(true);
      if (label) this.fx.label(r.s, r.lane, r.y + 94, label, '#fda4af', 20);
    }
  }

  private hurt(r: Racer, damage: number): void {
    const dealt = Math.round(damage * r.toughness * (r.isPlayer ? this.level.enemyDamageMult || 1 : 1));
    r.hp = Math.max(0, r.hp - dealt);
    if (r.isPlayer) {
      this.fx.label(r.s, r.lane, r.y + 74, `-${dealt}`, '#fb7185', 20);
      if (r.hp <= 0) {
        this.fx.shards(r.s, r.lane, r.y + 34, '#cbd5e1', 18, 420);
        soundEngine.playExplosion();
        this.end(false, 'Buggy wrecked');
      }
    }
  }

  /** Rival brain: pick the emptiest lane ahead, hop holes, shoot what is in front. */
  private pilot(r: Racer, dt: number, lap: number): number {
    r.thinkIn -= dt;
    if (r.thinkIn <= 0) {
      r.thinkIn = 0.16 + Math.random() * 0.12;
      const x = this.lapX(r.s);
      const look = 150 + r.v * 0.55;
      const cost = [0, 0, 0, 0];
      for (const f of this.track.features) {
        const d = f.x - x;
        if (d < 10 || d > look || this.isGone(f)) continue;
        const near = 1 - d / look;
        if (f.kind === 'rock' || f.kind === 'barrel') cost[Math.round(this.laneOf(f))] += 6 * near + 2;
        else if (f.kind === 'boost' || f.kind === 'gate') cost[f.lane] -= 2.4;
        else if (f.kind === 'box' && !r.item) cost[f.lane] -= 1.6;
      }
      for (const k of this.slicks) if (k.from !== r && k.s > r.s && k.s < r.s + look * 0.6 && Math.random() < 0.5) cost[clamp(Math.round(k.lane), 0, LANES - 1)] += 4;
      for (const mn of this.mines) if (mn.s > r.s && mn.s < r.s + look) cost[Math.round(mn.lane)] += 5;
      for (const o of this.racers) {
        if (o !== r && !o.out && o.s > r.s && o.s < r.s + 170) cost[Math.round(o.lane)] += o.v < r.v ? 2 : 0.6;
      }
      let best = r.wantLane;
      for (let l = 0; l < LANES; l++) {
        if (cost[l] + Math.abs(l - r.lane) * 0.7 < cost[best] + Math.abs(best - r.lane) * 0.7 - 0.2) best = l;
      }
      r.wantLane = best;
      // Skill grows with the level: early rivals miss some jumps
      const alert = Math.random() < 0.82 + softLevel(this.track.spec.level) * 0.018;
      const ahead = this.track.features.some((f) => f.kind === 'log' && f.x - x > 20 && f.x - x < 105);
      if (!r.air && alert && (ahead || this.zoneAt(r.s + 60, lap) === 'gap')) this.hop(r);
      if (r.weapon.kind === 'gun' && this.track.spec.armed && r.fireCd === 0 && this.time > 6) {
        const target = this.racers.find((o) => o !== r && !o.out && o.s > r.s + 90 && o.s < r.s + 620 && Math.abs(o.lane - r.lane) < 0.7);
        if (target) {
          this.attack(r);
          r.fireCd = (r.boss ? 1.4 : 3) - softLevel(this.track.spec.level) * 0.1 + Math.random();
          if (Math.abs(r.s - this.me.s) < 900) soundEngine.playGunshot('burst');
        }
      }
      const near = this.me;
      if (r.weapon.kind === 'blade' && r.act === 0 && !near.out && Math.abs(near.s - r.s) < 88 && Math.abs(near.lane - r.lane) < 1.25 && this.track.spec.level >= 3 && Math.random() < 0.18) {
        this.swing(r);
      }
    }
    // Rivals burn nitro to chase you down, more often on later tracks
    if (!r.boss && r.boost === 0 && !r.air && r.s < this.me.s + 260 && Math.random() < dt * (0.16 + softLevel(this.track.spec.level) * 0.016)) this.boostRacer(r, 0.9);
    if (r.boss) {
      const weak = r.hp < r.maxHp * 0.5;
      if (r.mineCd === 0 && r.s > this.me.s) {
        r.mineCd = weak ? 2.6 : 4.4;
        this.mines.push({ s: r.s - 70, lane: r.lane, y: r.y, life: 14 });
        if (r.s - this.me.s < 900) soundEngine.playPinTick(1);
      }
      if (r.boost === 0 && Math.random() < dt * (weak ? 0.3 : 0.16)) this.boostRacer(r, 1);
    }
    return clamp((r.wantLane - r.lane) * 3, -1, 1);
  }

  /** Blade contact happens at the snap of the swing, not on the button press. */
  private cut(r: Racer): void {
    if (!r.bladeLive || r.actDur === 0 || r.weapon.kind !== 'blade') return;
    const twins = r.isPlayer && this.decoys > 0;
    const reach = BLADE_REACH * r.weapon.reach;
    const wide = twins ? 2.5 : 1.45;
    const p = 1 - r.act / r.actDur;
    if (p < 0.22) return;
    if (r.bladeHits.size === 0 && p < 0.5) {
      this.fx.slash(() => [r.s + 14, r.lane, r.y + 50], r.bladeStep === 2 ? -1 : 1, r.bladeStep, r.isPlayer ? r.weapon.color : r.color, 104 * r.weapon.reach);
      r.bladeHits.add(r);
      // The last cut carries on up the road
      if (r.isPlayer && r.bladeStep === 3) this.launch(r, 0, false, { damage: 16, color: r.weapon.color, life: 0.34 });
    }
    for (const o of this.racers) {
      if (o.out || r.bladeHits.has(o)) continue;
      if (Math.abs(o.s - r.s) < reach && Math.abs(o.lane - r.lane) < wide && Math.abs(o.y - r.y) < 90) {
        r.bladeHits.add(o);
        this.strike(r, o, (30 + r.bladeStep * 6) * r.weapon.damage, true);
      }
    }
    if (r.isPlayer) {
      for (const f of this.track.features) {
        if (f.kind !== 'barrel' && f.kind !== 'rock') continue;
        const d = f.x - this.lapX(r.s);
        if (d > -30 && d < reach && Math.abs(this.laneOf(f) - r.lane) < (twins ? 1.9 : 0.9) && !this.isGone(f)) this.smash(f, r);
      }
      this.shots = this.shots.filter((q) => {
        const parry = !q.from.isPlayer && Math.abs(q.s - r.s) < 100 && Math.abs(q.lane - r.lane) < 0.8;
        if (parry) {
          this.fx.impact(q.s, q.lane, q.y, '#e0f2fe', 0.5);
          soundEngine.playClash();
        }
        return !parry;
      });
    }
    if (p > 0.55) r.bladeLive = false;
  }

  private strike(from: Racer, to: Racer, damage: number, blade: boolean): void {
    if (to.invuln > 0) return;
    const dir = to.s >= from.s ? 1 : -1;
    const heavy = blade && from.bladeStep === 3;
    if (to.isPlayer) {
      this.crash(to, blade ? 8 : 7, 0.62);
      return;
    }
    if (this.popBubble(to)) return;
    if (from.isPlayer) {
      const dealt = Math.round(damage * from.power);
      this.hits += 1;
      this.score += 60;
      this.charge = Math.min(100, this.charge + 14);
      this.freeze = heavy ? 0.13 : 0.05;
      this.fx.impact(to.s - dir * 18, to.lane, to.y + 34, blade ? '#bae6fd' : '#fde68a', heavy ? 1.3 : 0.9);
      this.fx.label(to.s, to.lane, to.y + 86, String(dealt), heavy ? '#fde047' : '#ffffff', heavy ? 26 : 20);
      if (blade) soundEngine.playBladeHit(heavy);
      else soundEngine.playPunch(true);
      if (to.boss) {
        to.hp = Math.max(0, to.hp - dealt);
        if (to.hp === 0) {
          to.out = true;
          this.knockouts += 1;
          this.score += 800;
          this.fx.shards(to.s, to.lane, to.y + 34, to.color, 24, 460);
          this.fx.ring(to.s, to.lane, to.y + 34, 150, '#fde047', 0.6);
          soundEngine.playExplosion();
          this.banner.show(`${to.name} wrecked`, 'Bring it home', '#fde047', 2);
        }
      } else this.knockouts += 1;
    }
    to.spin = to.boss ? 0.3 : 0.75;
    to.v *= to.boss ? 0.78 : 0.52;
    to.invuln = to.boss ? 0.25 : 0.7;
    to.flash = 0.16;
    to.laneV += (to.lane >= from.lane ? 1 : -1) * 2.4;
    if (to.act === 0) {
      to.pose = 'hurt';
      to.act = to.actDur = 0.35;
    }
  }

  bossView(): BossView | null {
    const r = this.boss;
    const spec = this.level.boss;
    if (!r || !spec) return null;
    const p = this.view.onLane(r.s, r.lane, r.y + 50);
    return {
      x: p?.x ?? VIEW_W / 2, y: p?.y ?? 340, r: clamp(110 * (p?.k ?? 0.5), 34, 130), name: r.name, title: spec.title, accentHex: spec.accentHex, dead: r.out, low: !r.out && r.hp <= r.maxHp * FINISH_AT && Math.abs(r.s - this.me.s) < 1300,
      ready: this.time > 0.05, tell: this.blast ? Math.max(0.01, 1 - this.blast.left / BLAST_TELL) : 0,
    };
  }

  /** The boss paints lanes red, then burns them. Change lane or hop. */
  private stepBlast(dt: number): void {
    const r = this.boss;
    if (!r) return;
    const weak = r.hp < r.maxHp * 0.5;
    if (weak && !this.furious) {
      this.furious = true;
      this.banner.show('It is furious', this.level.boss?.attackPatterns[1] ?? '', '#fda4af', 1.4);
      soundEngine.playGrowl();
    }
    if (this.blast) {
      this.blast.left -= dt;
      if (r.out) this.blast = null;
      else if (this.blast.left <= 0) {
        const { lanes } = this.blast;
        this.blast = null;
        const { me } = this;
        const ground = roadAt(this.track, this.lapX(me.s)).h;
        for (const lane of lanes) for (const d of [40, 260, 480]) this.fx.ring(me.s + d, lane, ground + 20, 90, '#fda4af', 0.4);
        soundEngine.playExplosion();
        this.fx.shake = Math.max(this.fx.shake, 12);
        if (lanes.some((l) => Math.abs(l - me.lane) < 0.6) && me.y - ground < 26) this.crash(me, 11, 0.6);
      }
      return;
    }
    const ahead = r.s - this.me.s;
    this.blastCd -= dt;
    if (r.out || this.blastCd > 0 || ahead < 60 || ahead > 1500 || this.ending > 0) return;
    this.blastCd = (weak ? 4.6 : 7) - softLevel(this.track.spec.level) * 0.05;
    const mine = clamp(Math.round(this.me.lane), 0, LANES - 1);
    this.blast = { left: BLAST_TELL, lanes: weak ? [mine, clamp(mine + (mine >= LANES / 2 ? -1 : 1), 0, LANES - 1)] : [mine] };
  }

  private runOverdrive(dt: number): void {
    if (this.overdrive <= 0) return;
    this.overdrive -= dt;
    this.overdriveTick -= dt;
    const me = this.me;
    if (this.overdriveTick > 0) return;
    this.overdriveTick = 0.24;
    me.pose = 'spin';
    me.act = me.actDur = 0.26;
    this.fx.slash(() => [me.s, me.lane, me.y + 44], 1, 4, me.color, 128);
    soundEngine.playSlash(3);
    for (const o of this.racers) {
      if (o !== me && !o.out && Math.abs(o.s - me.s) < 170) {
        me.bladeStep = 3;
        this.strike(me, o, 34, true);
      }
    }
    this.freeze = 0;
  }

  /** Side-swipes and nose-to-tail contact. */
  private bump(): void {
    for (let i = 0; i < this.racers.length; i++) {
      for (let j = i + 1; j < this.racers.length; j++) {
        const a = this.racers[i];
        const b = this.racers[j];
        if (this.guardT > 0 && (a.isPlayer || b.isPlayer) && !a.out && !b.out && Math.abs(a.s - b.s) < 105 && Math.abs(a.lane - b.lane) < 1.1) {
          this.hitWith(a.isPlayer ? b : a, 40);
        }
        const ram = a.plowT > 0 ? a : b.plowT > 0 ? b : null;
        if (ram && !a.out && !b.out && Math.abs(a.s - b.s) < 92 && Math.abs(a.lane - b.lane) < 0.8 && Math.abs(a.y - b.y) < 44) {
          const hit = ram === a ? b : a;
          if (hit.s > ram.s - 10 && hit.plowT <= 0) this.pelt(ram, hit, 34, 8);
        }
        if (a.out || b.out || Math.abs(a.s - b.s) > 82 || Math.abs(a.lane - b.lane) > 0.94 || Math.abs(a.y - b.y) > 44) continue;
        const [front, back] = a.s > b.s ? [a, b] : [b, a];
        if (Math.abs(a.lane - b.lane) > 0.3) {
          // Door to door: they lean on each other but never pass through
          const side = Math.sign(a.lane - b.lane) || 1;
          const push = (0.94 - Math.abs(a.lane - b.lane)) * 0.09;
          const near = Math.abs(a.lane - b.lane) < 0.72 ? 0.5 : 0.12;
          a.lane = clamp(a.lane + side * push, 0, LANES - 1);
          b.lane = clamp(b.lane - side * push, 0, LANES - 1);
          a.laneV += side * near;
          b.laneV -= side * near;
          if ((a.isPlayer || b.isPlayer) && near === 0.5 && Math.random() < 0.12) this.fx.shards((a.s + b.s) / 2, (a.lane + b.lane) / 2, a.y + 26, '#fde68a', 3, 200);
        } else if (back.v > front.v) {
          const shove = (back.v - front.v) * 0.5;
          front.v += shove;
          back.v -= shove * 1.1;
          if ((a.isPlayer || b.isPlayer) && shove > 40) {
            soundEngine.playPunch(false);
            this.fx.impact(back.s + 40, back.lane, back.y + 34, '#fde68a', 0.3);
          }
        }
      }
    }
  }

  private laneOf(f: RaceFeature): number {
    return f.roam ? clamp(1.5 + Math.sin(this.time * f.roam * 1.6 + f.x * 0.013) * 1.6, 0, LANES - 1) : f.lane;
  }

  private isGone(f: RaceFeature): boolean {
    return (this.gone.get(f) ?? -1) > this.time;
  }

  private trick(name: string, points: number, charge: number): void {
    this.chain += 1;
    this.chainT = 4.5;
    const mult = Math.min(8, this.chain);
    this.score += points * mult;
    this.charge = Math.min(100, this.charge + charge + mult);
    this.fx.label(this.me.s, this.me.lane, this.me.y + 108, mult > 1 ? `${name} x${mult}` : name, mult >= 5 ? '#fb7185' : mult >= 3 ? '#fdba74' : '#fde047', 20 + mult * 2);
    soundEngine.playChain(mult);
  }

  private smash(f: RaceFeature, by: Racer): void {
    this.gone.set(f, this.time + 9);
    const s = by.s + (f.x - this.lapX(by.s));
    const lane = this.laneOf(f);
    const up = roadAt(this.track, f.x).h + 20;
    this.fx.shards(s, lane, up, f.kind === 'rock' ? '#bfdbfe' : '#fb923c', 12, 300);
    this.fx.impact(s, lane, up, '#fde68a', 0.6);
    if (f.kind === 'rock') soundEngine.playIceShatter();
    else soundEngine.playExplosion();
    this.smashed += 1;
    this.trick('Smash', 45, 5);
  }

  private touchFeatures(r: Racer): void {
    const x = this.lapX(r.s);
    const lap = this.lapOf(r.s);
    for (const f of this.track.features) {
      const dx = f.x - x;
      const reach = 60;
      if (dx > reach || dx < -reach || this.isGone(f)) continue;
      const lane = this.laneOf(f);
      const side = Math.abs(lane - r.lane);
      const up = r.y - roadAt(this.track, f.x).h;
      if (f.kind === 'coin') {
        if (!r.isPlayer || (this.coinLap.get(f) ?? -1) >= lap) continue;
        if (Math.abs(dx) < 46 && side < 0.6 && Math.abs(up + 26 - f.z) < 58) {
          this.coinLap.set(f, lap);
          this.coins += 1;
          this.score += 20;
          this.charge = Math.min(100, this.charge + 1.6);
          soundEngine.playPickup('drop');
          this.fx.ring(r.s + dx, lane, roadAt(this.track, f.x).h + f.z, 26, '#fde047', 0.22);
        }
        continue;
      }
      if (f.kind === 'pick') {
        if (r.isPlayer && Math.abs(dx) < 34 && side <= 1 && (this.picked.get(f.x) ?? -1) < lap) this.takeGate(f, lap);
        continue;
      }
      const solid = f.kind === 'rock' || f.kind === 'barrel' || f.kind === 'log';
      if (solid && r.isPlayer && !r.air && r.v > 300 && Math.abs(dx) < 18 && side > 0.62 && side < 1.2 && (this.brushed.get(f) ?? -1) < lap) {
        this.brushed.set(f, lap);
        this.trick('Close', 25, 3);
      }
      if (f.kind === 'box') {
        if (Math.abs(dx) < 44 && side < 0.62 && Math.abs(up) < 96) this.takeBox(f, r);
        continue;
      }
      if (f.kind === 'power') {
        if (!r.isPlayer || Math.abs(dx) > 48 || side > 0.62 || Math.abs(up) > 90) continue;
        // Used up for the rest of the race; endless runs get it back
        this.gone.set(f, this.endless ? this.time + 40 : Infinity);
        this.charge = 100;
        this.boostRacer(r, 2.8);
        soundEngine.playPickup('power');
        this.banner.show(POWER_UPS.turbo.name, POWER_UPS.turbo.gives, POWER_UPS.turbo.color, 1.3);
        continue;
      }
      if (Math.abs(dx) > 34 || side > 0.56) {
        if (r.lastHit === f && Math.abs(dx) > 40) r.lastHit = null;
        continue;
      }
      if (r.lastHit === f) continue;
      if (f.kind === 'boost' || f.kind === 'gate') {
        if (up > 40) continue;
        r.lastHit = f;
        this.boostRacer(r, f.kind === 'gate' ? 1.5 : 0.95);
        if (r.isPlayer && f.kind === 'gate') {
          this.score += 120;
          this.charge = Math.min(100, this.charge + 18);
          this.banner.show('Gate threaded', '', '#e879f9', 0.8);
        }
      } else if (f.kind === 'vent') {
        if (up > 20 || !this.ventLive(f)) continue;
        r.lastHit = f;
        r.air = true;
        r.airTime = 0;
        r.vy = 620;
        r.v = Math.max(r.v, 420);
        this.fx.dust(r.s, r.lane, r.y, 14, '#fecaca');
        if (r.isPlayer) {
          soundEngine.playNitro();
          this.hurt(r, 4);
        }
      } else if (up < (f.kind === 'log' ? 26 : 32)) {
        r.lastHit = f;
        if (!r.isPlayer && r.plowT > 0) this.gone.set(f, this.time + 9);
        else if (r.plowT > 0 || (r.boost > 0.2 && r.isPlayer && f.kind === 'barrel')) this.smash(f, r);
        else {
          this.crash(r, f.kind === 'rock' ? 11 : 8, f.kind === 'log' ? 0.55 : 0.42);
          if (f.kind !== 'log') this.gone.set(f, this.time + 4);
        }
      }
    }
  }

  /** Number gates change the coins in hand; only one of the pair counts. */
  private takeGate(f: RaceFeature, lap: number): void {
    this.picked.set(f.x, lap);
    const was = this.coins;
    this.coins = Math.max(0, applyPick(was, f));
    const change = this.coins - was;
    const good = (f.value ?? 0) > 0;
    if (good) {
      this.score += 60 + change * 10;
      this.charge = Math.min(100, this.charge + 12);
      soundEngine.playChain(4);
    } else soundEngine.playPunch(false);
    this.banner.show(`${pickLabel(f)} coins`, `${was} → ${this.coins}`, good ? '#7dd3fc' : '#fda4af', 1);
    this.fx.ring(this.me.s + 60, this.me.lane, this.me.y + 50, 150, good ? '#38bdf8' : '#fb7185', 0.4);
  }

  private ventLive(f: RaceFeature): boolean {
    return (this.time * 0.8 + f.lane * 0.37 + f.x * 0.0011) % 1.9 < 0.85;
  }

  private stepShots(dt: number): void {
    this.shots = this.shots.filter((q) => {
      q.life -= dt;
      q.s += q.v * dt;
      q.lane += q.vl * dt;
      const road = roadAt(this.track, this.lapX(q.s)).h + 40;
      q.y += (road - q.y) * Math.min(1, dt * 9);
      if (q.life <= 0 || q.lane < -0.5 || q.lane > LANES - 0.5) return false;
      for (const o of this.racers) {
        if (o === q.from || o.out || Math.abs(o.s - q.s) > 48 || Math.abs(o.lane - q.lane) > 0.62 || Math.abs(o.y + 30 - q.y) > 62) continue;
        this.strike(q.from, o, q.damage, false);
        if (!q.pierce) return false;
      }
      if (q.from.isPlayer) {
        const x = this.lapX(q.s);
        for (const f of this.track.features) {
          if ((f.kind === 'rock' || f.kind === 'barrel') && Math.abs(f.x - x) < 26 && Math.abs(this.laneOf(f) - q.lane) < 0.5 && !this.isGone(f)) {
            this.gone.set(f, this.time + 9);
            this.fx.shards(q.s, q.lane, q.y, f.kind === 'rock' ? '#bfdbfe' : '#fb923c', 10, 260);
            if (f.kind === 'rock') soundEngine.playIceShatter();
            else soundEngine.playExplosion();
            this.smashed += 1;
            this.score += 45;
            if (!q.pierce) return false;
          }
        }
      }
      return true;
    });
  }

  private stepMines(dt: number): void {
    this.slicks = this.slicks.filter((k) => {
      k.life -= dt;
      for (const r of this.racers) {
        if (r === k.from || r.out || r.air || r.invuln > 0 || Math.abs(r.s - k.s) > 46 || Math.abs(r.lane - k.lane) > 0.62) continue;
        if (this.popBubble(r)) return false;
        if (k.from.isPlayer) this.strike(this.me, r, 14, false);
        else this.crash(r, 4, 0.55);
        r.spin = r.isPlayer ? 0.7 : r.boss ? 0.6 : 1.3;
        if (!r.isPlayer) r.v *= r.boss ? 0.8 : 0.55;
        this.fx.label(r.s, r.lane, r.y + 90, 'Spun out', POWER_UPS.oil.color, 20);
        soundEngine.playSkid();
        return false;
      }
      return k.life > 0;
    });
    this.mines = this.mines.filter((mn) => {
      mn.life -= dt;
      for (const r of this.racers) {
        if (r.boss || r.out || r.invuln > 0 || Math.abs(r.s - mn.s) > 40 || Math.abs(r.lane - mn.lane) > 0.6 || r.y - mn.y > 34) continue;
        this.fx.ring(mn.s, mn.lane, mn.y + 14, 110, '#22d3ee', 0.5);
        this.fx.shards(mn.s, mn.lane, mn.y + 14, '#a5f3fc', 12, 320);
        this.crash(r, 12, 0.4);
        if (r.isPlayer) soundEngine.playExplosion();
        return false;
      }
      return mn.life > 0;
    });
  }

  private countLaps(): void {
    const { track, me } = this;
    if (this.ending > 0) return;
    const { goal } = track.spec;
    // Four gates per lap
    const cp = Math.floor(((me.s - START_X) / track.length) * 4);
    if (cp > this.checkpoint) {
      this.checkpoint = cp;
      this.score += 50;
      if (goal === 'clock' && !this.calm && !this.endless && cp < this.laps * 4) {
        const add = (this.startTime * 0.55) / (this.laps * 4 - 1);
        this.timeLeft += add;
        this.fx.label(me.s, me.lane, me.y + 114, `+${add.toFixed(1)}s`, '#4ade80', 24);
        soundEngine.playPickup('gem');
      } else if (this.endless) {
        this.timeLeft = Math.min(900, this.timeLeft + 4);
      }
    }
    const lap = this.lapOf(me.s);
    if (lap > this.lapSeen) {
      this.lapSeen = lap;
      if (lap < this.laps) {
        const last = lap === this.laps - 1 && !this.endless;
        soundEngine.playLap(last);
        this.banner.show(last ? 'Final lap' : `Lap ${lap + 1}`, '', last ? '#fde047' : '#ffffff', 1.3);
        this.score += 200;
        if (this.endless) for (const r of this.racers) if (!r.isPlayer) r.topSpeed *= 1.03;
      }
    }
    for (const r of this.racers) if (!r.out && r.finished === null && r.s >= this.finishS) r.finished = this.time;

    // Knockout: everyone but one is across the line
    if ((goal === 'knockout' || this.endless) && !this.calm) {
      const alive = this.racers.filter((r) => !r.out);
      const line = Math.max(...alive.map((r) => this.lapOf(r.s)));
      if (alive.length > 2 && line > 0 && line < this.laps) {
        const late = alive.filter((r) => this.lapOf(r.s) < line);
        if (late.length === 1 && this.racers.length - alive.length < line) {
          const [r] = late;
          if (r.isPlayer) {
            this.end(false, 'Knocked out');
            return;
          }
          if (!this.endless) {
            r.out = true;
            this.banner.show(`${r.name} is out`, 'Stay off the back', '#fda4af', 1.4);
          }
        }
      }
    }
    if (me.finished === null) {
      if (!this.lastCall && this.timeLeft < 10) {
        this.lastCall = true;
        this.banner.show('10 seconds', '', '#fda4af', 1);
        soundEngine.playBell(1);
      }
      return;
    }

    const rank = this.rankOf(me);
    if (this.calm) this.end(true, 'Flag taken');
    else if (goal === 'podium') this.end(rank <= 3, `Finished ${ordinal(rank)}`);
    else if (goal === 'clock') this.end(true, `Finished ${ordinal(rank)}`);
    else if (goal === 'knockout') this.end(rank < this.racers.filter((r) => !r.out).length || rank === 1, `Finished ${ordinal(rank)}`);
    else if (goal === 'boss') this.end(!this.boss || this.boss.out || this.boss.finished === null || this.boss.finished >= (me.finished ?? 0), `Finished ${ordinal(rank)}`);
    else {
      const short = this.level.targetCollectibles - this.coins;
      if (short <= 0) this.end(true, `Finished ${ordinal(rank)}`);
      else {
        // Keep circling until the haul is complete or the clock runs out
        me.finished = null;
        if (this.nagLap !== lap) {
          this.nagLap = lap;
          this.banner.show(`${short} coins to go`, 'Keep racing', '#fde047', 1.4);
        }
      }
    }
  }

  private end(won: boolean, headline: string): void {
    if (this.ending > 0 || this.result) return;
    this.endWon = won;
    this.headline = headline;
    this.ending = won ? 1.7 : 1.1;
    if (won) {
      this.score += 500 + Math.round(this.timeLeft * 6);
      this.banner.show(headline, '', '#fde047', 1.7);
      soundEngine.playLap(true);
      for (let i = 0; i < 3; i++) this.fx.shards(this.me.s + i * 60, this.me.lane, this.me.y + 104, ['#fde047', '#7dd3fc', '#fb7185'][i], 14, 420);
    } else this.banner.show(headline, '', '#fda4af', 1.3);
  }

  private finish(): void {
    const rank = this.rankOf(this.me) || this.racers.length;
    this.result = {
      won: this.endWon,
      headline: this.headline,
      score: Math.round(this.score + (this.me.s - START_X) / 24),
      coins: this.coins,
      gems: Math.floor(this.coins / 8),
      timeSec: Math.max(1, Math.round(this.time)),
      hpPct: Math.round((this.me.hp / this.me.maxHp) * 100),
      hits: this.hits,
      knockouts: this.knockouts,
      smashed: this.smashed,
      rank,
      contenders: this.racers.length,
      statLabel: this.endless ? 'Laps' : 'Position',
      statValue: this.endless ? String(this.lapOf(this.me.s)) : `${ordinal(rank)} of ${this.racers.length}`,
    };
  }

  world: RoadWorld | null = null;
  private left = false;

  async enter(front: HTMLCanvasElement): Promise<void> {
    const { RoadWorld: World } = await import('../solid/road');
    if (!this.left) this.world = this.view.world = new World(front, this.theme);
  }

  /** The buggy as a solid body; what floats over it is painted afterwards. */
  private standRacer(w: RoadWorld, r: Racer, t: number): boolean {
    if (!r.isPlayer && this.me.s - r.s > 55) return false;
    const act = r.actDur ? 1 - r.act / r.actDur : 0;
    const armed = r.pose.startsWith('slash') || r.pose === 'spin' || r.pose === 'shoot';
    const { hero } = this;
    w.buggy(r.isPlayer ? 'me' : `${r.name}:${r.color}`, {
      paint: r.color, boss: r.boss, wheel: r.wheel, steer: clamp(r.laneV / 3.2, -1, 1), boost: r.boost > 0, brake: r.isPlayer && this.held.down,
      plow: r.plowT > 0, slide: r.spin > 0 ? Math.sin(r.spin * 22) * 0.24 : r.isPlayer ? this.driftYaw * -0.24 : 0, flip: r.flip, squash: r.squash, hurt: r.pose === 'hurt',
    }, r.s, r.lane, r.y, roadAt(this.track, this.lapX(r.s)).h, this.zoneAt(r.s, this.lapOf(r.s)) !== 'gap', 0.84 * (r.boss ? 1.28 : 1), {
      x: 0, y: 0, facing: 1, pose: r.pose === 'idle' || r.pose === 'run' ? 'guard' : r.pose, animTime: t, actionProgress: act, footing: 'planted', animKey: r,
      isLofiYeti: true, characterId: r.characterId, colorwayId: r.colorway, customColors: r.isPlayer ? hero.customColors : undefined,
      hatId: r.isPlayer ? hero.hatId : 'hat_none', scarfId: r.isPlayer ? hero.scarfId : 'scarf_lofi', outfitId: r.isPlayer ? hero.outfitId : 'outfit_none',
      hp: 1, maxHp: 1, hideNameplate: true, arms: armed ? r.weapon : undefined,
    });
    return false;
  }

  dispose(): void {
    this.left = true;
    this.world?.dispose();
    this.world = null;
    soundEngine.stopEngine();
  }

  hud(): StageHud {
    const me = this.me;
    const total = this.finishS - START_X;
    const at = (r: Racer) => clamp(this.endless ? (this.lapX(r.s) / this.track.length) : (r.s - START_X) / total, 0, 1);
    const effects: StageHud['effects'] = [];
    const add = (kind: PowerUp2DKind, left: number, of: number) => {
      if (left > 0) effects.push({ kind, left, total: of });
    };
    add('bubble', me.bubbleT, POWER_UPS.bubble.lasts);
    add('plow', me.plowT, POWER_UPS.plow.lasts);
    return {
      hp: Math.ceil(me.hp),
      maxHp: me.maxHp,
      timeLeft: this.timeLeft,
      score: Math.round(this.score),
      coins: this.coins,
      coinGoal: this.level.targetCollectibles,
      charge: this.charge,
      goal: this.goalText(),
      progress: at(me),
      place: this.calm ? undefined : ordinal(this.rankOf(me) || this.racers.length),
      lap: this.calm ? undefined : `Lap ${Math.min(this.laps, this.lapOf(me.s) + 1)}${this.endless ? '' : `/${this.laps}`}`,
      ammo: this.ammoMax ? { now: Math.floor(this.ammo), max: this.ammoMax } : undefined,
      boss: this.boss && !this.boss.out ? { name: this.boss.name, hp: Math.ceil(this.boss.hp), maxHp: this.boss.maxHp } : undefined,
      effects,
      stored: this.rolling > 0 ? ITEMS[Math.floor(this.time * 11) % ITEMS.length] : me.item ?? undefined,
      marks: this.racers.filter((r) => !r.isPlayer && !r.out).map((r) => ({ at: at(r), color: r.color })),
    };
  }

  // --- drawing --------------------------------------------------------------

  draw(ctx: CanvasRenderingContext2D, t: number): void {
    const { me, theme } = this;
    const { shake } = this.fx;
    const items: RoadItem[] = [];
    const lapLen = this.track.length;
    const from = me.s - 260;
    const to = me.s + 3300;
    for (let lap = Math.floor(from / lapLen); lap <= Math.floor(to / lapLen); lap++) {
      for (const f of this.track.features) {
        const s = f.x + lap * lapLen;
        if (s < from || s > to || s < START_X - 1 || this.isGone(f)) continue;
        if (f.kind === 'pick' && (this.picked.get(f.x) ?? -1) >= this.lapOf(s)) continue;
        if (f.kind === 'coin' && (this.coinLap.get(f) ?? -1) >= this.lapOf(s)) continue;
        const up = roadAt(this.track, f.x).h + (f.kind === 'coin' ? f.z : 0);
        items.push({
          s, lane: this.laneOf(f), up,
          solid: (w) => {
            const lane = this.laneOf(f);
            if (f.kind === 'coin') w.coin(s, lane, up);
            else if (f.kind === 'power' && f.power) w.power(f.power, s, lane, up);
            else if (f.kind === 'box') w.itemBox(s, lane, up, BOX_TONES[f.lane % 4]);
            else if (f.kind === 'pick') w.pick(pickLabel(f), (f.value ?? 0) > 0, s, lane, up);
            else w.block(f.kind === 'barrel' && f.roam ? 'roller' : f.kind, s, lane, up, { roll: f.roam ? this.time * f.roam * 1.6 : 0, live: f.kind === 'vent' && this.ventLive(f) });
            return true;
          },
          draw: (c, p) => drawRoadFeature(c, f, p, t, theme, f.kind === 'vent' && this.ventLive(f), f.roam ? this.time * f.roam * 1.6 : 0),
        });
      }
    }
    for (const k of this.slicks) items.push({ s: k.s, lane: k.lane, up: k.y, solid: (w) => (w.block('slick', k.s, k.lane, k.y), true), draw: (c, p) => drawSlick(c, p, t) });
    for (const b of this.balls) items.push({ s: b.s, lane: b.lane, up: b.y, solid: (w) => (w.snowball(b.s, b.lane, b.y), true), draw: (c, p) => drawBall(c, p) });
    for (const mn of this.mines) items.push({ s: mn.s, lane: mn.lane, up: mn.y, solid: (w) => (w.block('mine', mn.s, mn.lane, mn.y), true), draw: (c, p) => drawMine(c, p, t) });
    for (const q of this.shots) items.push({ s: q.s, lane: q.lane, up: q.y, draw: (c, p) => this.drawShot(c, q, p) });
    const inside = this.view.cam === 'inside';
    for (const r of this.racers) {
      if (inside && r.isPlayer) continue;
      if (!r.out && r.s > from && r.s < to) items.push({ s: r.s, lane: r.lane, up: r.y, solid: (w) => this.standRacer(w, r, t), draw: (c, p) => this.drawRacer(c, r, p, t) });
    }
    for (let i = 0; i < this.decoys; i++) {
      const twin = { ...me, lane: me.lane + (i ? 1 : -1) };
      items.push({
        s: me.s - 4, lane: twin.lane, up: me.y,
        draw: (c, p) => {
          c.save();
          c.globalAlpha *= 0.5;
          this.drawRacer(c, twin, p, t);
          c.restore();
        },
      });
    }
    if (this.tide) {
      const { s } = this.tide;
      items.push({ s, lane: 1.5, up: roadAt(this.track, this.lapX(s)).h, solid: (w) => (w.tide(s, roadAt(this.track, this.lapX(s)).h, LANE_W * LANES * 0.56), true), draw: (c, p) => this.drawTide(c, p, t) });
    }

    ctx.save();
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    this.view.hot = this.blast ? { lanes: this.blast.lanes, to: me.s + 900, heat: 1 - this.blast.left / BLAST_TELL } : null;
    this.view.render(ctx, t, this.lapOf(me.s), items);
    this.fx.draw(ctx);
    drawBolts(ctx, this.bolts, '#22d3ee');
    ctx.restore();

    if (this.night) this.drawHeadlights(ctx);
    if (this.wind) drawGust(ctx, windGust(this.time) * this.wind, VIEW_W, VIEW_H, t);
    // Air streaks fade in towards top speed, and a wake or a boost brings them all
    const rush = me.boost > 0 ? 1 : Math.max(this.wake ? 0.6 : 0, clamp((me.v / me.topSpeed - 0.72) * 1.3, 0, 0.36));
    if (rush > 0.03) this.drawSpeedLines(ctx, t, rush);
    if (inside) this.drawInside(ctx, t);
    else this.drawPursuers(ctx, t);
    const low = me.hp / me.maxHp;
    if (low < 0.3 && this.ending <= 0) {
      const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 300, VIEW_W / 2, VIEW_H / 2, 720);
      g.addColorStop(0, 'rgba(225,29,72,0)');
      g.addColorStop(1, `rgba(225,29,72,${0.34 + Math.sin(t * 5) * 0.1})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    if (this.hail) this.drawHail(ctx, t);
    this.drawIncoming(ctx, t);
    this.banner.draw(ctx);
  }

  /** Clouds roll over before the hail lands. */
  private drawHail(ctx: CanvasRenderingContext2D, t: number): void {
    const u = 1 - this.hail!.left / HAIL_TELL;
    const g = ctx.createLinearGradient(0, 0, 0, 300);
    g.addColorStop(0, `rgba(30,41,70,${0.75 * Math.min(1, u * 2)})`);
    g.addColorStop(1, 'rgba(30,41,70,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, 300);
    ctx.strokeStyle = 'rgba(224,242,254,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 46 * u; i++) {
      const x = (i * 197.3) % VIEW_W;
      const y = ((t * 900 + i * 131) % 420) - 20;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 5, y + 20);
    }
    ctx.stroke();
  }

  /** A snowball on your tail: how close it is, and when to hop. */
  private drawIncoming(ctx: CanvasRenderingContext2D, t: number): void {
    const { me } = this;
    const b = this.balls.filter((q) => q.to === me && q.s < me.s).sort((p, q) => q.s - p.s)[0];
    if (!b) return;
    const gap = me.s - b.s;
    const u = clamp(1 - gap / 900, 0, 1);
    const now = gap < 170;
    const x = VIEW_W / 2 - 230;
    const y = VIEW_H - 120;
    ctx.save();
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(4,10,22,0.65)';
    ctx.beginPath();
    ctx.arc(x, y, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = now ? '#fde047' : '#fb7185';
    ctx.beginPath();
    ctx.arc(x, y, 30, -Math.PI / 2, -Math.PI / 2 + u * Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f0f9ff';
    ctx.beginPath();
    ctx.arc(x, y, 17 + (now ? Math.sin(t * 26) * 3 : 0), 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '800 20px Oxanium, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(4,10,22,0.8)';
    ctx.strokeText(now ? 'Hop!' : 'Incoming', x, y - 44);
    ctx.fillStyle = now ? '#fde047' : '#ffffff';
    ctx.fillText(now ? 'Hop!' : 'Incoming', x, y - 44);
    ctx.restore();
  }

  private drawRacer(ctx: CanvasRenderingContext2D, r: Racer, p: Spot, t: number): void {
    const road = roadAt(this.track, this.lapX(r.s)).h;
    const solid = Boolean(this.world?.ok) && (r.isPlayer ? r === this.me : this.me.s - r.s <= 55);
    if (!solid && this.zoneAt(r.s, this.lapOf(r.s)) !== 'gap') {
      const q = this.view.onLane(r.s, r.lane, road);
      const lift = clamp(1 - (r.y - road) / 260, 0.25, 1);
      if (q) {
        ctx.fillStyle = `rgba(2,8,23,${0.4 * lift})`;
        ctx.beginPath();
        ctx.ellipse(q.x, q.y, 62 * q.k * lift, 13 * q.k * lift, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // A rival tucked in behind you turns to glass instead of blocking the road
    const tail = r.isPlayer ? 0 : clamp((this.me.s - r.s - 30) / 70, 0, 1);
    ctx.globalAlpha *= 1 - tail * 0.76;
    const size = p.k * 0.84 * (r.boss ? 1.28 : 1);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(size, size);
    if (r.invuln > 0 && r.isPlayer && this.overdrive <= 0 && this.guardT <= 0 && Math.floor(t * 18) % 2) ctx.globalAlpha *= 0.55;
    ctx.translate(0, -34);
    // Flips tumble end over end; from behind that reads as a fast vertical roll
    if (r.flip > 0) {
      const turn = Math.cos(r.flip * Math.PI * 2);
      ctx.scale(1, Math.sign(turn || 1) * Math.max(0.22, Math.abs(turn)));
    }
    const slide = r.spin > 0 ? Math.sin(r.spin * 22) * 0.24 : r.isPlayer ? this.driftYaw * 0.12 : 0;
    ctx.rotate(slide + clamp(r.laneV * 0.035, -0.13, 0.13));
    ctx.scale(1 + r.squash * 0.5, 1 - r.squash);
    ctx.translate(0, 34);
    if (!solid && r.plowT > 0) drawPlow(ctx);
    if (!solid) drawRearBuggy(ctx, {
      weapon: r.weapon,
      characterId: r.characterId,
      customColors: r.isPlayer && this.hero.customColors ? this.hero.customColors
        : toRosterCharacterId(r.characterId) === 'lofi_yeti' ? { furHex: getYetiColorway(r.colorway).furHex, accentHex: getYetiColorway(r.colorway).accentHex } : undefined,
      paint: r.color, t, wheel: r.wheel, steer: clamp(r.laneV / 3.2, -1, 1), throttle: r.v / TOP_SPEED,
      boost: r.boost > 0, braking: r.isPlayer && this.held.down, boss: r.boss, flash: r.flash > 0,
      pose: r.pose, act: r.actDur ? 1 - r.act / r.actDur : 0,
    });
    if (r.bubbleT > 0 || (r.isPlayer && this.guardT > 0)) {
      ctx.strokeStyle = 'rgba(125,211,252,0.9)';
      ctx.fillStyle = 'rgba(56,189,248,0.16)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, -58, 78, 78, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    if (r.isPlayer || tail > 0 || p.k < 0.22) return;
    const y = p.y - 150 * size;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.font = `700 ${Math.round(clamp(9 + p.k * 5, 11, 18))}px Oxanium, sans-serif`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(4,10,22,0.8)';
    ctx.strokeText(r.name, p.x, y);
    ctx.fillStyle = r.boss ? '#fde047' : '#fed7aa';
    ctx.fillText(r.name, p.x, y);
  }

  /** A wall of water rolling up the whole road. */
  private drawTide(ctx: CanvasRenderingContext2D, p: Spot, t: number): void {
    const half = LANE_W * LANES * 0.56 * p.k;
    const tall = 96 * p.k;
    const g = ctx.createLinearGradient(0, p.y - tall, 0, p.y);
    g.addColorStop(0, 'rgba(224,242,254,0.95)');
    g.addColorStop(0.3, 'rgba(56,189,248,0.75)');
    g.addColorStop(1, 'rgba(2,132,199,0.25)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(p.x - half, p.y);
    for (let i = 0; i <= 16; i++) ctx.lineTo(p.x - half + (half * i) / 8, p.y - tall * (0.8 + Math.sin(i * 1.3 + t * 14) * 0.2));
    ctx.lineTo(p.x + half, p.y);
    ctx.closePath();
    ctx.fill();
  }

  private drawShot(ctx: CanvasRenderingContext2D, q: Shot, p: Spot): void {
    const tail = this.view.onLane(q.s - (q.mega ? 170 : 100), q.lane - q.vl * 0.08, q.y);
    if (!tail) return;
    const g = ctx.createLinearGradient(tail.x, tail.y, p.x, p.y);
    g.addColorStop(0, withAlpha(q.color, 0));
    g.addColorStop(1, q.color);
    ctx.lineCap = 'round';
    ctx.strokeStyle = g;
    ctx.lineWidth = (q.mega ? 26 : 10) * p.k;
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, (q.mega ? 11 : 5) * p.k, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawInside(ctx: CanvasRenderingContext2D, t: number): void {
    const { me, theme } = this;
    drawCockpit(ctx, {
      characterId: me.characterId,
      customColors: this.hero.customColors
        ?? (toRosterCharacterId(me.characterId) === 'lofi_yeti' ? { furHex: getYetiColorway(me.colorway).furHex, accentHex: getYetiColorway(me.colorway).accentHex } : undefined),
      paint: me.color, t, steer: clamp(me.laneV / 3.2, -1, 1), speed: me.v / me.topSpeed, kmh: me.v * 0.32, charge: this.charge,
      boost: me.boost > 0, hp: me.hp / me.maxHp, flash: me.flash > 0, shield: this.guardT > 0 || me.bubbleT > 0, plow: me.plowT > 0,
      pose: me.pose, act: me.actDur ? 1 - me.act / me.actDur : 0, skyHex: theme.skyBotHex, groundHex: theme.groundHex,
      mirrors: this.racers.flatMap((r) => {
        const gap = me.s - r.s;
        return r.isPlayer || r.out || gap < 20 || gap > 1400 ? [] : [{ side: r.lane < me.lane ? -1 as const : 1 as const, gap, color: r.color, name: r.name }];
      }),
    });
  }

  /** Arrows along the bottom warn of rivals closing in from behind. */
  private drawPursuers(ctx: CanvasRenderingContext2D, t: number): void {
    for (const r of this.racers) {
      const gap = this.me.s - r.s;
      if (r.out || r.isPlayer || gap < 170 || gap > 900) continue;
      const a = 1 - (gap - 170) / 730;
      const x = VIEW_W / 2 + (r.lane - this.me.lane) * 190;
      ctx.globalAlpha = 0.35 + a * 0.65;
      ctx.fillStyle = r.boss ? '#fde047' : '#fb7185';
      ctx.beginPath();
      const y = VIEW_H - 34 - Math.sin(t * 9) * 4 * a;
      ctx.moveTo(x, y - 16 - a * 8);
      ctx.lineTo(x + 17 + a * 8, y + 8);
      ctx.lineTo(x - 17 - a * 8, y + 8);
      ctx.fill();
      ctx.font = '700 13px Oxanium, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(r.name, x, y + 24);
      ctx.globalAlpha = 1;
    }
  }

  private drawHeadlights(ctx: CanvasRenderingContext2D): void {
    const at = this.view.onLane(this.me.s + 420, this.me.lane, roadAt(this.track, this.lapX(this.me.s + 420)).h);
    const x = at?.x ?? VIEW_W / 2;
    const y = (at?.y ?? 340) + 60;
    const veil = ctx.createRadialGradient(x, y, 110, x, y + 40, 760);
    veil.addColorStop(0, 'rgba(2,6,16,0)');
    veil.addColorStop(0.42, 'rgba(2,6,16,0.36)');
    veil.addColorStop(1, 'rgba(2,6,16,0.86)');
    ctx.fillStyle = veil;
    ctx.fillRect(-20, -20, VIEW_W + 40, VIEW_H + 40);
    const p = this.view.onLane(this.me.s + 40, this.me.lane, this.me.y + 20);
    if (!p) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const beam = ctx.createLinearGradient(0, p.y, 0, y - 60);
    beam.addColorStop(0, 'rgba(254,240,190,0.3)');
    beam.addColorStop(1, 'rgba(254,240,190,0)');
    ctx.fillStyle = beam;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(p.x + side * 60, p.y);
      ctx.lineTo(x + side * 150, y - 60);
      ctx.lineTo(x - side * 20, y - 60);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawSpeedLines(ctx: CanvasRenderingContext2D, t: number, rush: number): void {
    ctx.strokeStyle = `rgba(255,255,255,${0.5 * rush})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i < 34; i++) {
      const u = (t * (2.2 + (i % 5) * 0.3) + i * 0.137) % 1;
      const a = i * 2.399;
      const r = 330 + u * 480;
      const x = Math.cos(a);
      const y = Math.sin(a) * 0.72;
      ctx.moveTo(VIEW_W / 2 + x * r, 300 + y * r);
      ctx.lineTo(VIEW_W / 2 + x * (r + 50 + u * 90), 300 + y * (r + 50 + u * 90));
    }
    ctx.stroke();
  }
}

function drawBall(ctx: CanvasRenderingContext2D, p: Spot): void {
  ctx.fillStyle = '#f0f9ff';
  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 3 * p.k;
  ctx.beginPath();
  ctx.arc(p.x, p.y - 26 * p.k, 25 * p.k, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

export function ordinal(n: number): string {
  return `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
}
