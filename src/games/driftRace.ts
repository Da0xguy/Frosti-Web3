import type { CharacterId, LevelConfig, LevelThemeSpec, PowerUp2DKind, YetiColorId } from '../types';
import { CHARACTER_ROSTER, getCharacterStatMultipliers, getRosterCharacter, toRosterCharacterId } from '../data/characterRoster';
import { LEVEL_THEMES } from '../data/levelThemesAndVariety';
import { drawGust, drawStageBackdrop, mixHex, withAlpha } from '../lib/stageBackdrops';
import { windGust } from '../lib/platformerPhysics';
import { soundEngine } from '../lib/sound';
import { StrikeFx } from '../lib/strikeFx';
import { drawPowerUpIcon, drawStickmanCharacter, type StickmanPose } from '../lib/stickmanRenderer';
import {
  Banner, VIEW_H, VIEW_W, clamp,
  type HeldInput, type StageButton, type StageEngine, type StageHero, type StageHud, type StageResult,
} from './engine';
import { LANES, LANE_H, START_X, buildRaceTrack, roadAt, type RaceFeature, type RaceTrack } from './raceTracks';

const TOP_SPEED = 620;
const GRAVITY = 1500;
const HOP = 440;
const AMMO_MAX = 5;
const BLADE_REACH = 118;

interface Racer {
  name: string;
  characterId: CharacterId;
  colorway: YetiColorId;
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
  shieldT: number;
  rageT: number;
  magnetT: number;
  tripleT: number;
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

interface Shot { s: number; lane: number; y: number; v: number; vl: number; from: Racer; life: number; mega: boolean; color: string }
interface Mine { s: number; lane: number; y: number; life: number }

const HELD_NONE: HeldInput = { left: false, right: false, up: false, down: false, fire: false };

export class DriftRace implements StageEngine {
  result: StageResult | null = null;

  private readonly track: RaceTrack;
  private readonly theme: LevelThemeSpec;
  private readonly laps: number;
  private readonly finishS: number;
  private readonly mirrored: boolean;
  private readonly g: number;
  private readonly wind: number;
  private readonly night: boolean;
  private readonly calm: boolean;
  private readonly endless: boolean;
  private readonly racers: Racer[] = [];
  private readonly me: Racer;
  private readonly boss: Racer | null = null;
  private readonly fx = new StrikeFx();
  private readonly banner = new Banner();
  private readonly gone = new Map<RaceFeature, number>();
  private readonly coinLap = new Map<RaceFeature, number>();
  private shots: Shot[] = [];
  private mines: Mine[] = [];
  private held: HeldInput = HELD_NONE;
  private time = 0;
  private timeLeft: number;
  private readonly startTime: number;
  private freeze = 0;
  private slowMo = 0;
  private ammo = AMMO_MAX;
  private reload = 0;
  private charge = 40;
  /** Tricks landed back to back; each one is worth more than the last. */
  private chain = 0;
  private chainT = 0;
  private readonly brushed = new Map<RaceFeature, number>();
  private overdrive = 0;
  private overdriveTick = 0;
  private stored: 'slow_mo' | 'mega_shot' | undefined;
  private coins = 0;
  private hits = 0;
  private knockouts = 0;
  private smashed = 0;
  private score = 0;
  private checkpoint = 0;
  private lapSeen = 0;
  private lastCall = false;
  private nagLap = -1;
  private camS = 0;
  private camY = 0;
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
    this.mirrored = Boolean(level.isReversedTrack);
    this.g = GRAVITY * spec.gravity;
    this.wind = level.signatureMechanic === 'wind_gusts' ? level.windStrength ?? 1 : (spec.level === 10 ? 0.6 : 0);
    this.night = Boolean(level.isNightLevel) && level.signatureMechanic === 'night_visibility';
    // Clock races start short and earn the rest at checkpoints
    this.startTime = level.timeLimitSec;
    this.timeLeft = spec.goal === 'clock' && !this.calm && !this.endless ? level.timeLimitSec * 0.45 : level.timeLimitSec;

    const stats = getCharacterStatMultipliers(hero.characterId);
    this.me = this.makeRacer(hero.name, hero.characterId, hero.colorwayId, true, 1);
    this.me.maxHp = Math.round(100 * stats.maxHpMult);
    this.me.hp = this.me.maxHp;
    this.me.power = stats.powerMult;
    this.me.toughness = stats.damageTakenMult;
    this.me.topSpeed = TOP_SPEED * (0.55 + stats.speedMult * 0.42);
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
    this.camS = this.me.s;
    this.camY = this.me.y;
    this.lapSeen = 0;
    this.banner.show(spec.twist, this.goalText(), this.theme.accentHex, 2.6);
  }

  private makeRacer(name: string, characterId: CharacterId, colorway: YetiColorId, isPlayer: boolean, i: number): Racer {
    const roster = getRosterCharacter(toRosterCharacterId(characterId));
    return {
      name, characterId, colorway, color: roster.colors.accentHex, isPlayer, boss: false,
      s: START_X, v: 0, y: 0, vy: 0, air: false, airTime: 0, pitch: 0, flip: 0,
      lane: isPlayer ? 2 : i % LANES, laneV: 0, wantLane: i % LANES, thinkIn: 0,
      spin: 0, boost: 0, invuln: 0, hp: 60, maxHp: 60, power: 1, toughness: 1, topSpeed: TOP_SPEED,
      shieldT: 0, rageT: 0, magnetT: 0, tripleT: 0, fireCd: 1.5, mineCd: 5, wheel: 0,
      pose: 'guard', act: 0, actDur: 0, bladeStep: 0, bladeLive: false, bladeHits: new Set(), flash: 0, squash: 0,
      out: false, finished: null, key: {}, lastHit: null,
    };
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
      if (!me.air) this.hop(me);
      else if (me.flip === 0 && me.airTime > 0.05) {
        me.flip = 0.001;
        soundEngine.playDash();
      }
    } else if (button === 'fire') this.shoot(me);
    else if (button === 'slash') this.swing(me);
    else if (button === 'dash') this.nitro();
    else if (button === 'special') this.startOverdrive();
    else if (button === 'powerup') this.useStored();
  }

  release(button: StageButton): void {
    if (button === 'jump' && this.me.air && this.me.vy > 160 && this.me.flip === 0) this.me.vy *= 0.6;
  }

  private hop(r: Racer): void {
    r.air = true;
    r.airTime = 0;
    r.vy = HOP + r.v * Math.max(-0.1, roadAt(this.track, this.lapX(r.s)).m) * 0.6;
    r.squash = -0.18;
    if (r.isPlayer) soundEngine.playDash();
    this.fx.dust(r.s, this.groundY(r), 6, this.theme.particleHex, -80);
  }

  private nitro(): void {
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

  private startOverdrive(): void {
    if (this.charge < 100) {
      this.banner.show('Special charging', `${Math.floor(this.charge)}%`, '#cbd5e1', 0.8);
      return;
    }
    this.charge = 0;
    this.overdrive = 2.8;
    this.overdriveTick = 0;
    this.me.invuln = 3;
    this.boostRacer(this.me, 2.8);
    soundEngine.playSlam();
    this.banner.show('Blade storm', 'Spinning steel and cannon fire', this.me.color, 1.3);
  }

  private useStored(): void {
    if (!this.stored) return;
    if (this.stored === 'slow_mo') {
      this.slowMo = 4;
      this.banner.show('Slow-mo', '', '#22d3ee', 0.9);
      soundEngine.playBoost();
    } else {
      this.launch(this.me, 0, true);
      this.me.pose = 'shoot';
      this.me.act = this.me.actDur = 0.4;
      this.me.v *= 0.94;
      soundEngine.playGunshot('cannon');
      this.banner.show('Mega-shot', '', '#facc15', 0.9);
    }
    this.stored = undefined;
  }

  private shoot(r: Racer): void {
    if (r.fireCd > 0 || r.spin > 0) return;
    if (r.isPlayer) {
      if (this.ammo < 1) return;
      this.ammo -= 1;
      r.fireCd = 0.24;
      soundEngine.playGunshot('pistol');
    }
    r.pose = 'shoot';
    r.act = r.actDur = 0.3;
    this.launch(r, 0, false);
    if (r.tripleT > 0) {
      this.launch(r, 1.5, false);
      this.launch(r, -1.5, false);
    }
  }

  private launch(r: Racer, laneV: number, mega: boolean): void {
    this.shots.push({
      s: r.s + 74, lane: r.lane, y: r.y + 52, v: r.v + (mega ? 1150 : 940), vl: laneV, from: r, life: 0.85, mega,
      color: mega ? '#facc15' : r.isPlayer ? '#7dd3fc' : '#fb7185',
    });
    this.fx.muzzle(r.s + 72, this.groundLine(r.lane) - r.y - 54, 0, mega ? '#facc15' : '#fbbf24', mega ? 1.7 : 1);
  }

  private swing(r: Racer): void {
    if (r.act > 0.12 || r.spin > 0) return;
    r.bladeStep = (r.bladeStep % 3) + 1;
    r.pose = (['slash1', 'slash2', 'slash3'] as const)[r.bladeStep - 1];
    r.act = r.actDur = r.bladeStep === 3 ? 0.42 : 0.32;
    r.bladeLive = true;
    r.bladeHits.clear();
    soundEngine.playSlash(r.bladeStep);
  }

  // --- simulation -----------------------------------------------------------

  step(dt: number, held: HeldInput): void {
    if (this.result) return;
    this.held = this.mirrored ? { ...held, left: held.right, right: held.left } : held;
    this.fx.update(dt);
    this.banner.update(dt);
    if (this.freeze > 0) {
      this.freeze -= dt;
      return;
    }
    this.slowMo = Math.max(0, this.slowMo - dt);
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
    this.ammo = Math.min(AMMO_MAX, this.ammo + dt * 0.72);
    this.charge = Math.min(100, this.charge + dt * 2.2);
    this.chainT -= dt;
    if (this.chainT <= 0) this.chain = 0;
    if (this.held.fire) this.shoot(this.me);
    this.runOverdrive(dt);

    for (const r of this.racers) if (!r.out) this.drive(r, dt * (this.slowMo > 0 && !r.isPlayer ? 0.45 : 1));
    this.bump();
    for (const r of this.racers) if (!r.out) this.touchFeatures(r);
    this.stepShots(dt);
    this.stepMines(dt);
    this.countLaps();

    const me = this.me;
    this.camS += (me.s + clamp(me.v * 0.16, 0, 130) - this.camS) * (1 - Math.exp(-9 * dt));
    this.camY += (me.y * 0.72 - this.camY) * (1 - Math.exp(-5 * dt));
    soundEngine.setEngine(me.v / TOP_SPEED + (me.air ? 0.15 : 0), this.held.right || me.boost > 0 ? 1 : 0.25);
    if (this.boss || this.lapOf(me.s) === this.laps - 1) soundEngine.setMusicIntensity(1);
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

    for (const k of ['boost', 'invuln', 'shieldT', 'rageT', 'magnetT', 'tripleT', 'fireCd', 'mineCd', 'flash', 'act'] as const) {
      r[k] = Math.max(0, r[k] - dt);
    }
    if (r.act === 0) r.pose = done && r.isPlayer && this.endWon ? 'victory' : 'guard';
    r.squash *= Math.exp(-9 * dt);

    if (r.isPlayer && !done) {
      gas = this.held.right ? 1 : this.held.left ? -1 : 0.55;
      steer = (this.held.down ? 1 : 0) - (this.held.up ? 1 : 0);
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
    const band = r.isPlayer ? 1 : clamp(1 - lead * 0.09, 0.88, 1.1);
    const top = r.topSpeed * band * (r.boost > 0 ? 1.42 : 1) * (r.rageT > 0 ? 1.14 : 1);

    if (!r.air) {
      if (gas > 0) r.v += (r.boost > 0 ? 1500 : icy ? 420 : 760) * gas * Math.max(-0.4, 1 - r.v / (top * Math.max(0.62, gas))) * dt;
      else r.v += (gas < 0 ? 980 * gas * (icy ? 0.35 : 1) : -190) * dt;
      r.v -= 420 * m * dt;
    }
    if (r.v > top) r.v -= (r.v - top) * 1.5 * dt;
    const gust = this.wind ? windGust(this.time) * this.wind : 0;
    r.v = Math.max(done ? 0 : 60, r.v + gust * 60 * dt);

    const grip = icy ? 3.2 : r.air ? 4 : 13;
    r.laneV += (steer * 3.5 - r.laneV) * (1 - Math.exp(-grip * dt)) + gust * 2.2 * dt;
    r.lane += r.laneV * dt * clamp(r.v / 260, 0.35, 1);
    if (r.lane < 0 || r.lane > LANES - 1) {
      r.lane = clamp(r.lane, 0, LANES - 1);
      r.laneV *= -0.2;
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
      this.fx.dust(r.s - 40, this.groundY(r), 1, r.boost > 0 ? '#fdba74' : withAlpha(this.theme.groundHex, 0.8), -90);
    }
    this.cut(r);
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
    this.fx.dust(r.s, this.groundY(r), 9, this.theme.particleHex, -40);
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
    if (r.shieldT > 0) {
      r.shieldT = 0;
      r.invuln = 0.8;
      this.fx.ring(r.s, this.bodyY(r), 70, '#38bdf8');
      if (r.isPlayer) soundEngine.playClash();
      return;
    }
    r.v *= keep;
    r.spin = Math.max(r.spin, 0.42);
    r.invuln = 0.9;
    r.flash = 0.18;
    this.fx.impact(r.s + 30, this.bodyY(r), -1, '#fde68a', 0.8);
    if (r.isPlayer) {
      this.hurt(r, damage);
      soundEngine.playPunch(true);
      if (label) this.fx.label(r.s, this.bodyY(r) - 60, label, '#fda4af', 20);
    }
  }

  private hurt(r: Racer, damage: number): void {
    const dealt = Math.round(damage * r.toughness * (r.isPlayer ? this.level.enemyDamageMult || 1 : 1));
    r.hp = Math.max(0, r.hp - dealt);
    if (r.isPlayer) {
      this.fx.label(r.s, this.bodyY(r) - 40, `-${dealt}`, '#fb7185', 20);
      if (r.hp <= 0) {
        this.fx.shards(r.s, this.bodyY(r), '#cbd5e1', 18, 420);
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
      }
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
      const alert = Math.random() < 0.72 + this.track.spec.level * 0.028;
      const ahead = this.track.features.some((f) => f.kind === 'log' && f.x - x > 20 && f.x - x < 105);
      if (!r.air && alert && (ahead || this.zoneAt(r.s + 60, lap) === 'gap')) this.hop(r);
      if (this.track.spec.armed && r.fireCd === 0 && this.time > 6) {
        const target = this.racers.find((o) => o !== r && !o.out && o.s > r.s + 90 && o.s < r.s + 620 && Math.abs(o.lane - r.lane) < 0.7);
        if (target) {
          this.shoot(r);
          r.fireCd = (r.boss ? 1.5 : 3.6) - this.track.spec.level * 0.1 + Math.random();
          if (Math.abs(r.s - this.me.s) < 900) soundEngine.playGunshot('burst');
        }
      }
      const near = this.me;
      if (r.act === 0 && !near.out && Math.abs(near.s - r.s) < 88 && Math.abs(near.lane - r.lane) < 1.25 && this.track.spec.level >= 4 && Math.random() < 0.12) {
        this.swing(r);
      }
    }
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
    if (!r.bladeLive || r.actDur === 0) return;
    const p = 1 - r.act / r.actDur;
    if (p < 0.22) return;
    if (r.bladeHits.size === 0 && p < 0.5) {
      this.fx.slash(r.s + 14, this.bodyY(r) - 16, 1, r.bladeStep, r.color, 104, () => [r.s + 14, this.bodyY(r) - 16]);
      r.bladeHits.add(r);
    }
    for (const o of this.racers) {
      if (o.out || r.bladeHits.has(o)) continue;
      if (Math.abs(o.s - r.s) < BLADE_REACH && Math.abs(o.lane - r.lane) < 1.45 && Math.abs(o.y - r.y) < 90) {
        r.bladeHits.add(o);
        this.strike(r, o, 30 + r.bladeStep * 6, true);
      }
    }
    if (r.isPlayer) {
      for (const f of this.track.features) {
        if (f.kind !== 'barrel' && f.kind !== 'rock') continue;
        const d = f.x - this.lapX(r.s);
        if (d > -30 && d < BLADE_REACH && Math.abs(this.laneOf(f) - r.lane) < 0.9 && !this.isGone(f)) this.smash(f, r);
      }
      this.shots = this.shots.filter((q) => {
        const parry = !q.from.isPlayer && Math.abs(q.s - r.s) < 100 && Math.abs(q.lane - r.lane) < 0.8;
        if (parry) {
          this.fx.impact(q.s, this.groundLine(q.lane) - q.y, -1, '#e0f2fe', 0.5);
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
    if (from.isPlayer) {
      const dealt = Math.round(damage * from.power * (from.rageT > 0 ? 1.5 : 1));
      this.hits += 1;
      this.score += 60;
      this.charge = Math.min(100, this.charge + 14);
      this.freeze = heavy ? 0.075 : 0.045;
      this.fx.impact(to.s - dir * 18, this.bodyY(to), dir, blade ? '#bae6fd' : '#fde68a', heavy ? 1.3 : 0.9);
      this.fx.label(to.s, this.bodyY(to) - 52, String(dealt), heavy ? '#fde047' : '#ffffff', heavy ? 26 : 20);
      if (blade) soundEngine.playBladeHit(heavy);
      else soundEngine.playPunch(true);
      if (to.boss) {
        to.hp = Math.max(0, to.hp - dealt);
        if (to.hp === 0) {
          to.out = true;
          this.knockouts += 1;
          this.score += 800;
          this.fx.shards(to.s, this.bodyY(to), to.color, 24, 460);
          this.fx.ring(to.s, this.bodyY(to), 150, '#fde047', 0.6);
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

  private runOverdrive(dt: number): void {
    if (this.overdrive <= 0) return;
    this.overdrive -= dt;
    this.overdriveTick -= dt;
    const me = this.me;
    if (this.overdriveTick > 0) return;
    this.overdriveTick = 0.24;
    me.pose = 'spin';
    me.act = me.actDur = 0.26;
    this.fx.slash(me.s, this.bodyY(me) - 10, 1, 4, me.color, 128, () => [me.s, this.bodyY(me) - 10]);
    soundEngine.playSlash(3);
    this.launch(me, 0, false);
    this.launch(me, 2.2, false);
    this.launch(me, -2.2, false);
    soundEngine.playGunshot('burst');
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
        if (a.out || b.out || Math.abs(a.s - b.s) > 82 || Math.abs(a.lane - b.lane) > 0.72 || Math.abs(a.y - b.y) > 44) continue;
        const [front, back] = a.s > b.s ? [a, b] : [b, a];
        if (Math.abs(a.lane - b.lane) > 0.3) {
          const side = Math.sign(a.lane - b.lane) || 1;
          a.laneV += side * 0.8;
          b.laneV -= side * 0.8;
        } else if (back.v > front.v) {
          const shove = (back.v - front.v) * 0.5;
          front.v += shove;
          back.v -= shove * 1.1;
          if ((a.isPlayer || b.isPlayer) && shove > 40) {
            soundEngine.playPunch(false);
            this.fx.impact(back.s + 40, this.bodyY(back), -1, '#fde68a', 0.3);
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
    this.fx.label(this.me.s, this.bodyY(this.me) - 74, mult > 1 ? `${name} x${mult}` : name, mult >= 5 ? '#fb7185' : mult >= 3 ? '#fdba74' : '#fde047', 20 + mult * 2);
    soundEngine.playChain(mult);
  }

  private smash(f: RaceFeature, by: Racer): void {
    this.gone.set(f, this.time + 9);
    const s = by.s + (f.x - this.lapX(by.s));
    const y = this.groundLine(this.laneOf(f)) - roadAt(this.track, f.x).h - 20;
    this.fx.shards(s, y, f.kind === 'rock' ? '#bfdbfe' : '#fb923c', 12, 300);
    this.fx.impact(s, y, 1, '#fde68a', 0.6);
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
      const reach = r.magnetT > 0 && f.kind === 'coin' ? 190 : 60;
      if (dx > reach || dx < -reach || this.isGone(f)) continue;
      const lane = this.laneOf(f);
      const side = Math.abs(lane - r.lane);
      const up = r.y - roadAt(this.track, f.x).h;
      if (f.kind === 'coin') {
        if (!r.isPlayer || (this.coinLap.get(f) ?? -1) >= lap) continue;
        const pulled = r.magnetT > 0 && dx > -120;
        if (pulled || (Math.abs(dx) < 46 && side < 0.6 && Math.abs(up + 26 - f.z) < 58)) {
          this.coinLap.set(f, lap);
          this.coins += 1;
          this.score += 20;
          this.charge = Math.min(100, this.charge + 1.6);
          soundEngine.playPickup('drop');
          this.fx.impact(r.s + dx, this.groundLine(lane) - roadAt(this.track, f.x).h - f.z, 1, '#fde047', 0);
        }
        continue;
      }
      const solid = f.kind === 'rock' || f.kind === 'barrel' || f.kind === 'log';
      if (solid && r.isPlayer && !r.air && r.v > 300 && Math.abs(dx) < 18 && side > 0.62 && side < 1.2 && (this.brushed.get(f) ?? -1) < lap) {
        this.brushed.set(f, lap);
        this.trick('Close', 25, 3);
      }
      if (f.kind === 'power') {
        if (!r.isPlayer || Math.abs(dx) > 48 || side > 0.62 || Math.abs(up) > 90) continue;
        this.gone.set(f, this.time + 11);
        this.collect(f.power ?? 'shield');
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
        this.fx.dust(r.s, this.groundY(r), 14, '#fecaca', 0);
        if (r.isPlayer) {
          soundEngine.playNitro();
          if (r.shieldT <= 0) this.hurt(r, 4);
        }
      } else if (up < (f.kind === 'log' ? 26 : 32)) {
        r.lastHit = f;
        if (r.boost > 0.2 && r.isPlayer && f.kind === 'barrel') this.smash(f, r);
        else {
          this.crash(r, f.kind === 'rock' ? 11 : 8, f.kind === 'log' ? 0.55 : 0.42);
          if (f.kind !== 'log') this.gone.set(f, this.time + 4);
        }
      }
    }
  }

  private ventLive(f: RaceFeature): boolean {
    return (this.time * 0.8 + f.lane * 0.37 + f.x * 0.0011) % 1.9 < 0.85;
  }

  private collect(kind: NonNullable<RaceFeature['power']>): void {
    const me = this.me;
    soundEngine.playPickup('power');
    this.fx.ring(me.s, this.bodyY(me), 80, '#7dd3fc');
    const tell: Record<typeof kind, [string, string]> = {
      shield: ['Shield up', '#38bdf8'],
      magnet: ['Coin magnet', '#c084fc'],
      heal: ['Repaired', '#4ade80'],
      rage: ['Overdrive engine', '#fb923c'],
      slow_mo: ['Slow-mo stored', '#22d3ee'],
      mega_shot: ['Mega-shot stored', '#facc15'],
      triple_shot: ['Triple shot', '#fb7185'],
    };
    if (kind === 'shield') me.shieldT = 9;
    else if (kind === 'magnet') me.magnetT = 9;
    else if (kind === 'heal') me.hp = Math.min(me.maxHp, me.hp + 35);
    else if (kind === 'rage') me.rageT = 8;
    else if (kind === 'triple_shot') {
      me.tripleT = 10;
      this.ammo = AMMO_MAX;
    } else this.stored = kind;
    this.banner.show(tell[kind][0], '', tell[kind][1], 0.9);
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
        if (o.shieldT > 0) {
          o.shieldT = 0;
          this.fx.ring(o.s, this.bodyY(o), 70, '#38bdf8');
          return false;
        }
        this.strike(q.from, o, q.mega ? 95 : 24, false);
        if (!q.mega) return false;
      }
      if (q.from.isPlayer) {
        const x = this.lapX(q.s);
        for (const f of this.track.features) {
          if ((f.kind === 'rock' || f.kind === 'barrel') && Math.abs(f.x - x) < 26 && Math.abs(this.laneOf(f) - q.lane) < 0.5 && !this.isGone(f)) {
            this.gone.set(f, this.time + 9);
            const y = this.groundLine(q.lane) - q.y;
            this.fx.shards(q.s, y, f.kind === 'rock' ? '#bfdbfe' : '#fb923c', 10, 260);
            if (f.kind === 'rock') soundEngine.playIceShatter();
            else soundEngine.playExplosion();
            this.smashed += 1;
            this.score += 45;
            if (!q.mega) return false;
          }
        }
      }
      return true;
    });
  }

  private stepMines(dt: number): void {
    this.mines = this.mines.filter((mn) => {
      mn.life -= dt;
      for (const r of this.racers) {
        if (r.boss || r.out || r.invuln > 0 || Math.abs(r.s - mn.s) > 40 || Math.abs(r.lane - mn.lane) > 0.6 || r.y - mn.y > 34) continue;
        this.fx.ring(mn.s, this.groundLine(mn.lane) - mn.y - 14, 110, '#22d3ee', 0.5);
        this.fx.shards(mn.s, this.groundLine(mn.lane) - mn.y - 14, '#a5f3fc', 12, 320);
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
        this.fx.label(me.s, this.bodyY(me) - 80, `+${add.toFixed(1)}s`, '#4ade80', 24);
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
      for (let i = 0; i < 3; i++) this.fx.shards(this.me.s + i * 60, this.bodyY(this.me) - 70, ['#fde047', '#7dd3fc', '#fb7185'][i], 14, 420);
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

  dispose(): void {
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
    add('shield', me.shieldT, 9);
    add('rage', me.rageT, 8);
    add('magnet', me.magnetT, 9);
    add('triple_shot', me.tripleT, 10);
    add('slow_mo', this.slowMo, 4);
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
      ammo: { now: Math.floor(this.ammo), max: AMMO_MAX },
      boss: this.boss && !this.boss.out ? { name: this.boss.name, hp: Math.ceil(this.boss.hp), maxHp: this.boss.maxHp } : undefined,
      effects,
      stored: this.stored,
      marks: this.racers.filter((r) => !r.isPlayer && !r.out).map((r) => ({ at: at(r), color: r.color })),
    };
  }

  // --- drawing --------------------------------------------------------------

  /** Screen line of a lane at road height 0. */
  private groundLine(lane: number): number {
    return lane * LANE_H;
  }

  private groundY(r: Racer): number {
    return this.groundLine(r.lane) - r.y;
  }

  private bodyY(r: Racer): number {
    return this.groundY(r) - 34;
  }

  draw(ctx: CanvasRenderingContext2D, t: number): void {
    const { theme, track } = this;
    const shake = this.fx.shake;
    const ground = 455;
    ctx.save();
    if (this.mirrored) {
      ctx.translate(VIEW_W, 0);
      ctx.scale(-1, 1);
    }
    ctx.save();
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    drawStageBackdrop(ctx, theme, this.camS, VIEW_W, VIEW_H, ground, t);
    const left = this.camS - VIEW_W * 0.33;
    ctx.translate(-left, ground + this.camY);

    this.drawRoad(ctx, left);
    const x0 = left - 160;
    const x1 = left + VIEW_W + 160;
    const items: { lane: number; draw: () => void }[] = [];
    const lapLen = track.length;
    for (let lap = Math.floor(x0 / lapLen); lap <= Math.floor(x1 / lapLen); lap++) {
      for (const f of track.features) {
        const s = f.x + lap * lapLen;
        if (s < x0 || s > x1 || this.isGone(f)) continue;
        if (f.kind === 'coin' && (this.coinLap.get(f) ?? -1) >= this.lapOf(s)) continue;
        const lane = this.laneOf(f);
        items.push({ lane: lane - 0.02, draw: () => this.drawFeature(ctx, f, s, this.groundLine(lane) - roadAt(track, f.x).h, t) });
      }
      this.drawArch(ctx, START_X + lap * lapLen, t);
    }
    for (const mn of this.mines) items.push({ lane: mn.lane, draw: () => this.drawMine(ctx, mn.s, this.groundLine(mn.lane) - mn.y, t) });
    for (const r of this.racers) if (!r.out && r.s > x0 && r.s < x1) items.push({ lane: r.lane, draw: () => this.drawRacer(ctx, r, t) });
    items.sort((a, b) => a.lane - b.lane).forEach((i) => i.draw());
    for (const q of this.shots) this.drawShot(ctx, q);
    this.fx.draw(ctx, this.mirrored);
    ctx.restore();

    if (this.night) this.drawHeadlights(ctx, this.me.s - left, ground + this.camY + this.bodyY(this.me));
    if (this.wind) drawGust(ctx, windGust(this.time) * this.wind, VIEW_W, VIEW_H, t);
    if (this.me.boost > 0) this.drawSpeedLines(ctx, t);
    ctx.restore();
    if (this.slowMo > 0) {
      ctx.fillStyle = 'rgba(34,211,238,0.1)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    this.banner.draw(ctx);
  }

  private drawRoad(ctx: CanvasRenderingContext2D, left: number): void {
    const { theme, track } = this;
    const lap = this.lapOf(this.me.s);
    const step = 14;
    const from = Math.floor((left - 40) / step) * step;
    const to = left + VIEW_W + 40;
    const depth = this.groundLine(LANES - 1) + 24;
    const face = mixHex(theme.groundHex, theme.fogHex, 0.42);
    const deep = mixHex(theme.fogHex, '#03070f', 0.55);
    const road = mixHex(theme.roadHex, theme.fogHex, theme.isNight ? 0.34 : 0.16);
    const holes = track.zones.filter((z) => z.kind === 'gap' || (z.kind === 'crack' && lap >= 1));
    const isHole = (s: number) => {
      const x = this.lapX(s);
      return holes.some((z) => x >= z.x && x <= z.x + z.w);
    };

    // Solid stretches between crevasses, each with its own cliff ends
    let run: [number, number][] = [];
    const flush = () => {
      if (run.length > 1) this.drawStretch(ctx, run, depth, road, face, deep);
      run = [];
    };
    for (let s = from; s <= to; s += step) {
      if (isHole(s)) flush();
      else run.push([s, -roadAt(track, this.lapX(s)).h]);
    }
    flush();

    for (let l = Math.floor(from / track.length); l <= Math.floor(to / track.length); l++) {
      for (const z of track.zones) {
        const a = z.x + l * track.length;
        if (a > to || a + z.w < from) continue;
        if (z.kind === 'ice') {
          ctx.beginPath();
          for (let s = a; s <= a + z.w; s += 20) ctx.lineTo(s, -roadAt(track, this.lapX(s)).h - 13);
          for (let s = a + z.w; s >= a; s -= 20) ctx.lineTo(s, -roadAt(track, this.lapX(s)).h + depth - 8);
          ctx.closePath();
          ctx.fillStyle = 'rgba(165,232,255,0.55)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.7)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let s = a + 30; s < a + z.w - 60; s += 92) {
            const y = -roadAt(track, this.lapX(s)).h;
            ctx.moveTo(s, y + 8 + ((s * 7) % 60));
            ctx.lineTo(s + 44, y - 2 + ((s * 7) % 60));
          }
          ctx.stroke();
        } else if (z.kind === 'crack' && lap < 1) {
          ctx.strokeStyle = 'rgba(8,20,40,0.65)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          for (let c = 0; c < 4; c++) {
            const sx = a + 14 + c * (z.w / 4);
            const y = -roadAt(track, this.lapX(sx)).h;
            ctx.moveTo(sx, y - 12);
            ctx.lineTo(sx + 12, y + 22);
            ctx.lineTo(sx - 4, y + 52);
            ctx.lineTo(sx + 14, y + depth - 6);
          }
          ctx.stroke();
        }
      }
    }
  }

  private drawStretch(
    ctx: CanvasRenderingContext2D, pts: [number, number][], depth: number, road: string, face: string, deep: string
  ): void {
    const a = pts[0][0];
    const b = pts[pts.length - 1][0];
    const band = (top: number, bottom: number, fill: string | CanvasGradient) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (const [x, y] of pts) ctx.lineTo(x, y + top);
      for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(pts[i][0], pts[i][1] + bottom);
      ctx.closePath();
      ctx.fill();
    };
    const g = ctx.createLinearGradient(0, 40, 0, 400);
    g.addColorStop(0, face);
    g.addColorStop(1, deep);
    ctx.fillStyle = g;
    ctx.beginPath();
    for (const [x, y] of pts) ctx.lineTo(x, y + depth);
    ctx.lineTo(b, 700);
    ctx.lineTo(a, 700);
    ctx.closePath();
    ctx.fill();
    band(-26, depth + 9, this.theme.groundHex);
    band(-16, depth - 2, road);
    // Ruts and lane marks sell the speed
    ctx.strokeStyle = withAlpha(this.theme.groundHex, 0.5);
    ctx.lineWidth = 3;
    for (let l = 0; l < LANES - 1; l++) {
      ctx.beginPath();
      for (const [x, y] of pts) {
        if (Math.floor(x / 56) % 2 === 0) ctx.lineTo(x, y + (l + 0.5) * LANE_H);
        else ctx.moveTo(x, y + (l + 0.5) * LANE_H);
      }
      ctx.stroke();
    }
    ctx.fillStyle = withAlpha(this.theme.accentHex, 0.85);
    for (const [x, y] of pts) {
      if (Math.round(x / 14) % 16 !== 0) continue;
      ctx.fillRect(x - 2.5, y - 46, 5, 26);
      ctx.fillRect(x - 2.5, y + depth - 14, 5, 26);
    }
  }

  private drawArch(ctx: CanvasRenderingContext2D, s: number, t: number): void {
    const y = -roadAt(this.track, this.lapX(s)).h;
    const bottom = this.groundLine(LANES - 1) + 14;
    for (let i = 0; i < 12; i++) {
      for (let j = 0; j < 2; j++) {
        ctx.fillStyle = (i + j) % 2 ? '#f8fafc' : '#0f172a';
        ctx.fillRect(s + j * 13, y - 14 + (i * (bottom + 14)) / 12, 13, (bottom + 14) / 12);
      }
    }
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(s + 4, y - 206, 9, 192);
    ctx.fillStyle = this.theme.accentHex;
    ctx.beginPath();
    ctx.moveTo(s + 13, y - 204);
    for (let i = 0; i <= 10; i++) ctx.lineTo(s + 13 + i * 11, y - 204 + Math.sin(t * 6 - i * 0.6) * (i * 0.8));
    for (let i = 10; i >= 0; i--) ctx.lineTo(s + 13 + i * 11, y - 160 + Math.sin(t * 6 - i * 0.6) * (i * 0.8));
    ctx.closePath();
    ctx.fill();
  }

  private drawFeature(ctx: CanvasRenderingContext2D, f: RaceFeature, x: number, y: number, t: number): void {
    ctx.save();
    ctx.translate(x, y);
    const shadow = (w: number) => {
      ctx.fillStyle = 'rgba(2,8,23,0.3)';
      ctx.beginPath();
      ctx.ellipse(0, 2, w, w * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    if (f.kind === 'coin') {
      ctx.translate(0, -f.z);
      ctx.scale(0.35 + Math.abs(Math.cos(t * 4 + x * 0.02)) * 0.65, 1);
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.arc(1.5, 1, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(-1, -1, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (f.kind === 'power' && f.power) {
      shadow(15);
      drawPowerUpIcon(ctx, f.power === 'heal' ? 'medkit' : f.power, 0, -f.z - 10, t);
    } else if (f.kind === 'rock') {
      shadow(28);
      const g = ctx.createLinearGradient(-20, -40, 18, 0);
      g.addColorStop(0, '#f0f9ff');
      g.addColorStop(0.5, '#93c5fd');
      g.addColorStop(1, '#1e3a5f');
      ctx.fillStyle = g;
      ctx.strokeStyle = '#0f2440';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-26, 1);
      ctx.lineTo(-20, -22);
      ctx.lineTo(-6, -40);
      ctx.lineTo(9, -34);
      ctx.lineTo(23, -15);
      ctx.lineTo(27, 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-6, -40);
      ctx.lineTo(-2, -16);
      ctx.lineTo(9, 0);
      ctx.moveTo(-2, -16);
      ctx.lineTo(-20, -22);
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (f.kind === 'barrel') {
      shadow(22);
      ctx.translate(0, -19);
      ctx.rotate(f.roam ? Math.sin(this.time * f.roam * 1.6 + f.x * 0.013) * 6 : 0);
      ctx.fillStyle = '#ea580c';
      ctx.strokeStyle = '#431407';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-19, -4, 38, 8);
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#7c2d12';
      ctx.fill();
    } else if (f.kind === 'log') {
      ctx.fillStyle = '#7c4a25';
      ctx.strokeStyle = '#2e1808';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-9, -22, 18, LANE_H + 14, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = this.theme.groundHex;
      ctx.beginPath();
      ctx.roundRect(-9, -23, 12, LANE_H + 6, 6);
      ctx.fill();
    } else if (f.kind === 'boost') {
      ctx.fillStyle = 'rgba(8,47,73,0.8)';
      ctx.beginPath();
      ctx.roundRect(-46, -13, 92, 24, 5);
      ctx.fill();
      for (let i = 0; i < 3; i++) {
        const on = (t * 5 + 3 - i) % 3 < 1;
        ctx.fillStyle = on ? '#a5f3fc' : '#0891b2';
        ctx.beginPath();
        const cx = -30 + i * 28;
        ctx.moveTo(cx - 8, -10);
        ctx.lineTo(cx + 6, -1);
        ctx.lineTo(cx - 8, 8);
        ctx.lineTo(cx, -1);
        ctx.closePath();
        ctx.fill();
      }
    } else if (f.kind === 'gate') {
      const glow = 0.6 + Math.sin(t * 7) * 0.3;
      ctx.strokeStyle = `rgba(232,121,249,${glow})`;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(0, -44, 17, 54, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#fdf4ff';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (f.kind === 'vent') {
      const live = this.ventLive(f);
      ctx.fillStyle = '#1c1917';
      ctx.beginPath();
      ctx.ellipse(0, 0, 26, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = live ? '#fb923c' : '#7c2d12';
      ctx.lineWidth = 3;
      ctx.stroke();
      if (live) {
        for (let i = 0; i < 6; i++) {
          const u = (t * 2.4 + i / 6) % 1;
          ctx.fillStyle = `rgba(255,${190 + i * 8},170,${0.5 * (1 - u)})`;
          ctx.beginPath();
          ctx.arc(Math.sin(i * 2 + t * 5) * 9, -u * 120, 9 + u * 17, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  private drawMine(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
    const on = Math.sin(t * 12) > 0;
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = on ? '#67e8f9' : '#0e7490';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y - 9, 12, Math.PI, 0);
    ctx.lineTo(x + 17, y);
    ctx.lineTo(x - 17, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = on ? '#cffafe' : '#155e75';
    ctx.beginPath();
    ctx.arc(x, y - 13, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawShot(ctx: CanvasRenderingContext2D, q: Shot): void {
    const y = this.groundLine(q.lane) - q.y;
    const len = q.mega ? 110 : 62;
    const g = ctx.createLinearGradient(q.s - len, 0, q.s, 0);
    g.addColorStop(0, withAlpha(q.color, 0));
    g.addColorStop(1, q.color);
    ctx.lineCap = 'round';
    ctx.strokeStyle = g;
    ctx.lineWidth = q.mega ? 18 : 7;
    ctx.beginPath();
    ctx.moveTo(q.s - len, y);
    ctx.lineTo(q.s, y);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = q.mega ? 7 : 3;
    ctx.beginPath();
    ctx.moveTo(q.s - 16, y);
    ctx.lineTo(q.s, y);
    ctx.stroke();
  }

  private drawRacer(ctx: CanvasRenderingContext2D, r: Racer, t: number): void {
    const road = this.groundLine(r.lane) - roadAt(this.track, this.lapX(r.s)).h;
    const y = this.groundY(r);
    if (this.zoneAt(r.s, this.lapOf(r.s)) !== 'gap') {
      const k = clamp(1 - (road - y) / 260, 0.25, 1);
      ctx.fillStyle = `rgba(2,8,23,${0.36 * k})`;
      ctx.beginPath();
      ctx.ellipse(r.s, road + 3, 62 * k, 11 * k, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(r.s, y);
    if (r.invuln > 0 && r.isPlayer && this.overdrive <= 0 && Math.floor(t * 18) % 2) ctx.globalAlpha = 0.55;
    const wobble = r.spin > 0 ? Math.sin(r.spin * 26) * 0.16 : 0;
    ctx.translate(0, -26);
    ctx.rotate(-r.pitch - r.flip * Math.PI * 2 + wobble);
    ctx.scale(1 + r.squash * 0.5, 1 - r.squash);
    ctx.translate(0, 26);
    drawBuggy(ctx, {
      paint: r.color, wheel: r.wheel, t, boost: r.boost > 0, boss: r.boss, flash: r.flash > 0,
      throttle: r.v / TOP_SPEED,
      driver: () => {
        const swinging = r.pose.startsWith('slash') || r.pose === 'spin';
        drawStickmanCharacter(ctx, {
          x: -8, y: 8, facing: 1, pose: r.pose, scale: 0.86, animTime: t, animKey: r.key,
          actionProgress: r.actDur ? 1 - r.act / r.actDur : 0,
          isLofiYeti: true,
          characterId: r.characterId,
          colorwayId: r.colorway,
          customColors: r.isPlayer ? this.hero.customColors : undefined,
          hatId: r.isPlayer ? this.hero.hatId : 'hat_none',
          scarfId: r.isPlayer ? this.hero.scarfId : 'scarf_lofi',
          outfitId: r.isPlayer ? this.hero.outfitId : 'outfit_hoodie',
          weapon: swinging ? 'sword' : r.pose === 'shoot' ? 'blaster' : undefined,
          hp: r.hp, maxHp: r.maxHp, hideNameplate: true, flashHit: r.flash > 0,
        });
      },
    });
    if (r.shieldT > 0) {
      ctx.strokeStyle = 'rgba(125,211,252,0.9)';
      ctx.fillStyle = 'rgba(56,189,248,0.16)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, -44, 84, 66, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(r.s, y - 140);
    if (this.mirrored) ctx.scale(-1, 1);
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.font = '700 13px Oxanium, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(4,10,22,0.8)';
    ctx.strokeText(r.name, 0, 0);
    ctx.fillStyle = r.isPlayer ? '#e0f2fe' : r.boss ? '#fde047' : '#fed7aa';
    ctx.fillText(r.name, 0, 0);
    ctx.restore();
  }

  private drawHeadlights(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const veil = ctx.createRadialGradient(x + 150, y, 90, x + 150, y, 640);
    veil.addColorStop(0, 'rgba(2,6,16,0)');
    veil.addColorStop(0.5, 'rgba(2,6,16,0.4)');
    veil.addColorStop(1, 'rgba(2,6,16,0.84)');
    ctx.fillStyle = veil;
    ctx.fillRect(-20, -20, VIEW_W + 40, VIEW_H + 40);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const beam = ctx.createLinearGradient(x + 50, 0, x + 560, 0);
    beam.addColorStop(0, 'rgba(254,240,190,0.36)');
    beam.addColorStop(1, 'rgba(254,240,190,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(x + 50, y + 2);
    ctx.lineTo(x + 560, y - 90);
    ctx.lineTo(x + 560, y + 130);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawSpeedLines(ctx: CanvasRenderingContext2D, t: number): void {
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 22; i++) {
      const u = 1 - ((t * (2.4 + (i % 5) * 0.3) + i * 0.137) % 1);
      const y = (i * 97) % VIEW_H;
      ctx.moveTo(u * (VIEW_W + 260) - 130, y);
      ctx.lineTo(u * (VIEW_W + 260) - 10, y);
    }
    ctx.stroke();
  }
}

export function ordinal(n: number): string {
  return `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
}

export interface BuggyLook {
  paint: string;
  wheel: number;
  t: number;
  boost: boolean;
  boss?: boolean;
  flash?: boolean;
  throttle: number;
  /** Draws the driver standing on the ground line; the tub hides the legs. */
  driver: () => void;
}

/** Fat-tyred snow buggy, 130 px long, standing on y = 0. */
export function drawBuggy(ctx: CanvasRenderingContext2D, look: BuggyLook): void {
  const { paint, wheel, t, boost } = look;
  const jitter = Math.sin(t * 46) * Math.min(1, look.throttle) * 0.9;
  ctx.lineJoin = 'round';
  if (boost) {
    for (const [len, w, c] of [[72, 11, '#f97316'], [50, 7, '#fde047'], [26, 4, '#ffffff']] as const) {
      const flick = len * (0.8 + Math.sin(t * 60 + len) * 0.2);
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(-60, -34 - w);
      ctx.quadraticCurveTo(-60 - flick * 0.5, -34 - w * 0.8, -60 - flick, -34);
      ctx.quadraticCurveTo(-60 - flick * 0.5, -34 + w * 0.8, -60, -34 + w);
      ctx.closePath();
      ctx.fill();
    }
  }
  const tyre = (x: number, r: number, far: boolean) => {
    ctx.save();
    ctx.translate(x, -r);
    if (far) ctx.globalAlpha *= 0.85;
    ctx.rotate(wheel);
    ctx.fillStyle = far ? '#0b1220' : '#1e293b';
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const q = i % 2 ? r : r - 3;
      ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!far) {
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = paint;
      ctx.lineWidth = 3;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * r * 0.46, Math.sin(a) * r * 0.46);
        ctx.stroke();
      }
    }
    ctx.restore();
  };
  tyre(-34, 19, true);
  tyre(46, 17, true);

  ctx.save();
  ctx.translate(0, jitter);
  // Roll cage behind the driver
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-46, -34);
  ctx.lineTo(-36, -86);
  ctx.lineTo(-24, -34);
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.rect(-190, -260, 400, 226);
  ctx.clip();
  look.driver();
  ctx.restore();

  const body = ctx.createLinearGradient(0, -52, 0, -12);
  body.addColorStop(0, mixHex(paint.startsWith('#') ? paint : '#38bdf8', '#ffffff', 0.35));
  body.addColorStop(0.55, paint);
  body.addColorStop(1, mixHex(paint.startsWith('#') ? paint : '#38bdf8', '#020617', 0.45));
  ctx.fillStyle = look.flash ? '#ffffff' : body;
  ctx.strokeStyle = '#0b1220';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-60, -44);
  ctx.quadraticCurveTo(-42, -52, -28, -46);
  ctx.lineTo(-18, -34);
  ctx.lineTo(14, -34);
  ctx.quadraticCurveTo(24, -48, 40, -44);
  ctx.quadraticCurveTo(66, -38, 70, -24);
  ctx.lineTo(62, -13);
  ctx.lineTo(-56, -13);
  ctx.quadraticCurveTo(-66, -28, -60, -44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.moveTo(-50, -27);
  ctx.lineTo(44, -27);
  ctx.lineTo(56, -22);
  ctx.lineTo(-46, -22);
  ctx.closePath();
  ctx.fill();
  // Windscreen bar, lamp, bull bar and cannon
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(20, -42);
  ctx.lineTo(13, -62);
  ctx.stroke();
  ctx.fillStyle = '#fef9c3';
  ctx.beginPath();
  ctx.ellipse(66, -29, 4.5, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(62, -14);
  ctx.lineTo(76, -18);
  ctx.lineTo(77, -34);
  ctx.stroke();
  ctx.fillStyle = '#334155';
  ctx.fillRect(-68, -40, 12, 11);
  if (look.boss) {
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#0b1220';
    ctx.lineWidth = 2;
    for (const x of [30, 44, 58]) {
      ctx.beginPath();
      ctx.moveTo(x - 6, -42);
      ctx.lineTo(x + 5, -64);
      ctx.lineTo(x + 6, -39);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
  tyre(-42, 22, false);
  tyre(42, 20, false);
}
