import type { LevelConfig, LevelThemeSpec, PowerUp2DKind } from '../types';
import type { BossView } from '../lib/bossShow';
import { FINISH_AT, type CutIn } from '../lib/finisher';
import { getCharacterStatMultipliers, getRosterCharacter, toRosterCharacterId } from '../data/characterRoster';
import { POWER_UPS } from '../data/powerUps';
import { drawBoard, drawJets } from '../lib/powerArt';
import { getHeroWeapon, type HeroWeapon } from '../data/weapons';
import { LEVEL_THEMES } from '../data/levelThemesAndVariety';
import { getYetiColorway } from '../data/gameCatalog';
import { gearBoost } from '../data/journey';
import { soundEngine } from '../lib/sound';
import { drawNightVeil } from '../lib/stageBackdrops';
import { drawBolts } from '../lib/weaponArt';
import { Banner, VIEW_H, VIEW_W, clamp, type HeldInput, type StageButton, type StageEngine, type StageHero, type StageHud, type StageResult, type SwipeDir } from './engine';
import { DASH_LANES, DashCourse, PER_M, RAMP, ROOF, type DashItem, type DashPower } from './dashCourse';
import { drawAvalanche, drawDashBoss, drawDashThing, drawPit, drawRunner, drawSled } from './dashArt';
import { hillAt, type RaceTrack } from './raceTracks';
import { RoadFx } from './roadFx';
import { RoadView, type RoadItem } from './roadView';
import type { RoadWorld } from '../solid/road';

const LANE_W = 118;
const START = 300;
const JUMP = 590;
const GRAVITY = 1560;
const SHOT = 26;
const AHEAD = 3300;
const TRACK_LENGTH = 120000;

interface Shot { s: number; lane: number; vl: number; z: number; v: number; damage: number; pierce: boolean; life: number; mega: boolean; color: string; hitBoss: boolean }

const DAMAGE: Record<string, number> = { hurdle: 13, beam: 14, crate: 11, wall: 22, sled: 22, express: 28, boulder: 20, wolf: 15, pit: 18, side: 7 };
/** Height of a Rocket Pack flight. */
const FLY_Z = 190;
const CLEAR_Z: Record<string, number> = { hurdle: 32, crate: 50, wolf: 44, boulder: 58 };

/** Three-lane chase seen from behind: change lane, jump, slide and strike, with an avalanche waiting for mistakes. */
export class DashRun implements StageEngine {
  result: StageResult | null = null;
  private readonly course: DashCourse;
  private readonly theme: LevelThemeSpec;
  private readonly track: RaceTrack;
  private readonly view: RoadView;
  private readonly fx: RoadFx;
  readonly banner = new Banner();
  private readonly weapon: HeroWeapon;
  private readonly color: string;
  private readonly colors: StageHero['customColors'];
  private readonly calm: boolean;
  private readonly endless: boolean;
  private readonly icy: boolean;
  private readonly dark: boolean;
  private readonly g: number;
  private readonly power: number;
  private readonly toughness: number;
  private readonly pace: number;
  private readonly maxHp: number;
  private readonly hurtMult: number;
  private finishS: number;
  private time = 0;
  private timeLeft: number;
  private s = START;
  private v = 0;
  private lane = 1;
  private want = 1;
  private z = 0;
  private vz = 0;
  private jumps = 0;
  private slideT = 0;
  private flipT = 0;
  private stride = 0;
  private laneAt = -9;
  private hp: number;
  private charge = 0;
  cutIn: CutIn | null = null;
  private shown = false;
  private invuln = 1;
  private slow = 0;
  private snow = 0;
  private wasHeld = { left: false, right: false, down: false };
  private fireCd = 0;
  private actT = 0;
  private swing = 0;
  private buffs = { board: 0, boots: 0, jetpack: 0, magnet: 0 };
  private readonly gone = new Set<DashItem>();
  private readonly passed = new Set<DashItem>();
  private first = 0;
  private shots: Shot[] = [];
  private bolts: { pts: [number, number][]; left: number }[] = [];
  private rush = 0;
  private clones = 0;
  private cloneHits = 0;
  private guard = 0;
  private tide: { s: number; left: number } | null = null;
  private barrage = 0;
  private barrageT = 0;
  private boss: { hp: number; maxHp: number; lane: number; want: number; gap: number; think: number; attack: number; tell: number; aim: number[]; phase: number; flash: number; dead: boolean } | null = null;
  private coins = 0;
  private score = 0;
  private kills = 0;
  private smashed = 0;
  private hits = 0;
  private chain = 0;
  private bestChain = 0;
  private lastMark = 0;
  private ending = 0;
  private won = false;
  private headline = '';

  constructor(private readonly level: LevelConfig, private readonly hero: StageHero) {
    const n = level.specLevel ?? 1;
    this.calm = level.kind === 'bonus';
    this.endless = level.kind === 'endless';
    this.theme = level.theme ?? (this.endless ? LEVEL_THEMES.neon_arcade : LEVEL_THEMES.aurora_ridge);
    this.course = new DashCourse(n, level.dailySeed ?? level.layoutSeed, this.calm, this.endless);
    this.finishS = this.course.finishS;
    if (this.hasBoss) this.course.limit = Infinity;
    this.track = {
      spec: { bends: [[2.3, 34], [1.7, 71]], hills: [[22, 30], [8, 83]] }, length: TRACK_LENGTH, features: [], zones: [], ramps: [], coinCount: 0,
    } as unknown as RaceTrack;
    this.view = new RoadView(this.track, this.theme, { lanes: DASH_LANES, laneW: LANE_W });
    this.view.cam = 'behind';
    this.view.onFoot = true;
    this.fx = new RoadFx((s, lane, up) => this.view.onLane(s, lane, up));
    this.weapon = getHeroWeapon(hero.characterId);
    const id = toRosterCharacterId(hero.characterId);
    this.color = getRosterCharacter(id).colors.accentHex;
    const way = getYetiColorway(hero.colorwayId);
    this.colors = hero.customColors ?? (id === 'lofi_yeti' ? { furHex: way.furHex, accentHex: way.accentHex } as StageHero['customColors'] : undefined);
    const stats = getCharacterStatMultipliers(hero.characterId);
    this.maxHp = Math.round(100 * stats.maxHpMult * gearBoost(hero.gear?.health));
    this.hp = this.maxHp;
    this.power = stats.powerMult * gearBoost(hero.gear?.power);
    this.toughness = stats.damageTakenMult;
    // Faster heroes change lane sooner; the course sets the running speed for everyone
    this.pace = stats.speedMult;
    this.hurtMult = 1 + Math.min(1, (n - 1) / 9) * 0.35 + Math.max(0, n - 10) * 0.012;
    this.icy = level.signatureMechanic === 'thin_ice';
    this.dark = level.signatureMechanic === 'night_visibility';
    this.g = GRAVITY * (level.signatureMechanic === 'low_gravity_jumps' ? 0.66 : 1);
    this.charge = hero.bonusCharge ?? 0;
    this.timeLeft = level.timeLimitSec;
    this.course.extendTo(this.s + AHEAD);
    this.v = this.course.startSpeed * 0.6;
    this.follow(0);
    this.banner.show(level.mechanicIntroduced ?? level.title, this.goalText(), this.theme.accentHex, 2.6);
  }

  private get hasBoss(): boolean {
    return Boolean(this.level.boss) && !this.calm && !this.endless;
  }

  private goalText(): string {
    if (this.endless) return 'Run as far as you can';
    if (this.calm) return 'Grab the coins, then reach the flag';
    if (this.boss && !this.boss.dead) return 'Get in its lane and strike';
    if (this.hasBoss && !this.boss) return `Catch ${this.level.boss?.name}`;
    return `Finish in ${Math.max(0, Math.ceil((this.finishS - this.s) / PER_M))} m`;
  }

  private ground(s: number): number {
    return hillAt(this.track, ((s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH).h;
  }

  // --- input ----------------------------------------------------------------

  press(button: StageButton): void {
    if (this.ending > 0 || this.result) return;
    if (button === 'jump') this.jump();
    else if (button === 'dash') this.slide();
    else if (button === 'attack') this.strike();
    else if (button === 'special') this.startMove();
  }

  release(button: StageButton): void {
    if (button === 'jump' && this.vz > 260 && this.jumps === 1) this.vz *= 0.72;
  }

  swipe(dir: SwipeDir): void {
    if (this.ending > 0 || this.result) return;
    if (dir === 'up') this.jump();
    else if (dir === 'down') this.slide();
    else this.shift(dir === 'left' ? -1 : 1);
  }

  private shift(by: number): void {
    const to = clamp(this.want + by, 0, DASH_LANES - 1);
    if (to === this.want) return;
    this.want = to;
    this.laneAt = this.time;
    soundEngine.playThrow();
  }

  private jump(): void {
    if (this.jumps >= 2 || this.buffs.jetpack > 0) return;
    if (this.jumps === 1) {
      this.flipT = 0.42;
      this.vz = JUMP * 0.82;
    } else this.vz = JUMP * (this.buffs.boots > 0 ? 1.42 : 1);
    this.jumps += 1;
    this.slideT = 0;
    soundEngine.playDash();
    this.fx.dust(this.s, this.lane, this.ground(this.s) + this.z, 6, this.theme.particleHex);
  }

  /** On the ground it slides; in the air it drops first. */
  private slide(): void {
    const air = this.z > this.floorAt() + 4;
    if (!air && this.slideT > 0.6) return;
    if (this.buffs.jetpack > 0) return;
    if (air) this.vz = Math.min(this.vz, -1150);
    this.slideT = 0.72;
    soundEngine.playSkid();
  }

  private fire(lane: number, vl = 0, share = 1): void {
    const { weapon } = this;
    const gun = weapon.kind === 'gun';
    this.shots.push({
      s: this.s + 50, lane, vl, z: this.z + 58, v: this.v + 1350, damage: SHOT * weapon.damage * this.power * share * (gun ? weapon.count * 0.8 : 1),
      pierce: !gun || weapon.pierce, life: 0.8, mega: false, color: weapon.color, hitBoss: false,
    });
  }

  private strike(): void {
    if (this.fireCd > 0 || this.calm) return;
    const { weapon } = this;
    this.fireCd = weapon.kind === 'gun' ? Math.max(0.2, weapon.cooldown) : 0.32 * weapon.tempo;
    this.actT = 0.3;
    this.swing += 1;
    if (weapon.kind === 'gun') {
      soundEngine.playGunshot(weapon.sound);
      this.fx.muzzle(this.s + 10, this.lane + 0.25, this.ground(this.s) + this.z + 112, weapon.color, 0.8);
    } else {
      soundEngine.playSlash(1 + (this.swing % 3));
      this.fx.slash(() => [this.s + 20, this.lane, this.ground(this.s) + this.z + 60], this.swing % 2 ? 1 : -1, 1 + (this.swing % 3), weapon.color, 88 * weapon.reach);
    }
    this.fire(this.lane);
    if (this.clones > 0) for (let l = 0; l < DASH_LANES; l++) if (l !== Math.round(this.lane)) this.fire(l, 0, 0.7);
  }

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
      this.hurtBoss(this.boss!.hp);
      return;
    }
    if (full) {
      this.clearAhead(this.s - 40, this.s + 1500);
      this.hurtBoss(150);
    }
    this.runMove();
  }

  private runMove(): void {
    const { special } = getRosterCharacter(toRosterCharacterId(this.hero.characterId)).abilities;
    this.banner.show(special.name, '', this.color, 1.1);
    soundEngine.playSlam();
    switch (special.specialId) {
      case 'flurry_rush':
        this.rush = 3.2;
        break;
      case 'tusk_slam':
        this.clearAhead(this.s - 40, this.s + 1300);
        this.hurtBoss(170);
        this.fx.ring(this.s + 40, this.lane, this.ground(this.s) + 20, 320, this.color, 0.6);
        this.fx.shake = 18;
        soundEngine.playExplosion();
        break;
      case 'split_signature':
        this.clones = 9;
        this.cloneHits = 2;
        break;
      case 'tidal_wave':
        this.hp = Math.min(this.maxHp, this.hp + 30);
        this.tide = { s: this.s, left: 1.7 };
        break;
      case 'shell_guard':
        this.guard = 6;
        break;
      case 'liquidity_burst':
        this.buffs.magnet = Math.max(this.buffs.magnet, 9);
        this.clearAhead(this.s, this.s + 950);
        this.hurtBoss(130);
        this.fx.ring(this.s + 300, 1, this.ground(this.s) + 60, 300, this.color, 0.6);
        break;
      case 'bubble_barrage':
        this.barrage = 24;
        break;
      default: {
        const at = (s: number, lane: number, up: number): [number, number] | null => {
          const p = this.view.onLane(s, lane, this.ground(s) + up);
          return p && [p.x, p.y];
        };
        const targets = this.course.items.filter((i) => this.breakable(i) && i.s > this.s && i.s < this.s + 1900).slice(0, 9);
        const pts = [at(this.s, this.lane, 100), ...targets.map((i) => at(this.frontOf(i), i.lane, 40)), this.boss && !this.boss.dead ? at(this.s + this.boss.gap, this.boss.lane, 110) : null].filter((p) => p !== null);
        for (const i of targets) this.shatter(i);
        this.hurtBoss(180);
        if (pts.length > 1) this.bolts.push({ pts, left: 0.5 });
        this.fx.shake = 12;
      }
    }
  }

  private readonly breakable = (i: DashItem): boolean => !this.gone.has(i) && i.kind !== 'coin' && i.kind !== 'power' && i.kind !== 'pit';

  private clearAhead(from: number, to: number): void {
    for (const i of this.course.items) if (i.s > from && i.s < to && this.breakable(i)) this.shatter(i);
  }

  private shatter(i: DashItem): void {
    this.gone.add(i);
    const s = this.frontOf(i);
    const up = this.ground(s) + 40;
    const hex = i.kind === 'crate' ? '#d9a066' : i.kind === 'wolf' ? '#e6eff9' : i.kind === 'express' || i.kind === 'hurdle' ? '#fb7185' : '#bfdbfe';
    this.fx.shards(s, i.lane, up, hex, 13, 340);
    if (i.kind === 'wolf') {
      this.kills += 1;
      this.score += 60;
      soundEngine.playBladeHit(true);
    } else {
      this.smashed += 1;
      this.score += 40;
      if (i.kind === 'crate') soundEngine.playPunch(true);
      else soundEngine.playIceShatter();
    }
    this.charge = Math.min(100, this.charge + 5);
  }

  // --- simulation -----------------------------------------------------------

  /** Where an item is now. Rolling things arrive exactly at their own mark. */
  private frontOf(i: DashItem): number {
    return i.rush ? i.s + (i.s - this.s) * (i.rush / this.course.topSpeed) : i.s;
  }

  /** Height of whatever is under the runner: snow, a ramp or a sled roof. */
  private floorAt(s = this.s, lane = this.lane): number {
    let floor = 0;
    for (let k = this.first; k < this.course.items.length; k++) {
      const i = this.course.items[k];
      if (i.s > s + RAMP + 60 && !i.rush) break;
      if ((i.kind !== 'sled' && i.kind !== 'express') || this.gone.has(i) || Math.abs(i.lane - lane) > 0.56) continue;
      const front = this.frontOf(i);
      if (s >= front && s <= front + i.len && this.z > ROOF - 44) floor = Math.max(floor, ROOF);
      else if (i.ramp && s > front - RAMP && s < front) floor = Math.max(floor, (ROOF * (s - front + RAMP)) / RAMP);
    }
    return floor;
  }

  private follow(dt: number): void {
    this.view.follow({ s: this.s, lane: this.lane, y: this.ground(this.s) + this.z, steer: clamp((this.want - this.lane) * 0.9, -1, 1), boost: this.rush > 0, speed: this.v }, dt);
  }

  step(dt: number, held: HeldInput): void {
    if (this.result) return;
    this.time += dt;
    this.fx.update(dt);
    this.banner.update(dt);
    this.bolts = this.bolts.filter((b) => (b.left -= dt) > 0);
    if (this.ending > 0) {
      this.ending -= dt;
      this.v += ((this.won ? 220 : 0) - this.v) * dt * 2.4;
      this.s += this.v * dt;
      this.stride += this.v * dt * 0.021;
      this.z = Math.max(0, this.z - 500 * dt);
      if (!this.won) this.snow = Math.min(1.6, this.snow + dt * 1.8);
      this.follow(dt);
      if (this.ending <= 0) this.finish();
      return;
    }
    if (held.left && !this.wasHeld.left) this.shift(-1);
    if (held.right && !this.wasHeld.right) this.shift(1);
    if (held.down && !this.wasHeld.down) this.slide();
    this.wasHeld = { left: held.left, right: held.right, down: held.down };

    this.timeLeft -= dt;
    this.fireCd -= dt;
    this.actT = Math.max(0, this.actT - dt);
    this.flipT = Math.max(0, this.flipT - dt);
    this.invuln -= dt;
    this.slow = Math.max(0, this.slow - dt);
    this.snow = Math.max(0, this.snow - dt * 0.2);
    this.rush = Math.max(0, this.rush - dt);
    this.guard = Math.max(0, this.guard - dt);
    this.clones = Math.max(0, this.clones - dt);
    for (const k of Object.keys(this.buffs) as (keyof typeof this.buffs)[]) this.buffs[k] = Math.max(0, this.buffs[k] - dt);
    if (held.attack || (held.auto && this.threat())) this.strike();

    const w = dt;
    const top = this.course.speedAt(this.s) * (this.rush > 0 ? 1.35 : 1) * (this.slow > 0 ? 0.62 : 1);
    this.v += (top - this.v) * Math.min(1, dt * (this.v > top ? 5 : 2.2));
    const from = this.s;
    this.s += this.v * w;
    this.stride += this.v * w * 0.021;

    const step = (dt / (this.icy ? 0.27 : 0.17)) * this.pace;
    this.lane += clamp(this.want - this.lane, -step, step);

    // Up and down
    const floor = this.floorAt();
    const before = this.z;
    this.vz -= this.g * w;
    this.z += this.vz * w;
    if (this.buffs.jetpack > 0) {
      // Hovers well above the tallest wall, then glides down untouchable for a moment
      this.vz = 0;
      this.z += (FLY_Z + Math.sin(this.time * 5) * 6 - this.z) * Math.min(1, dt * 5);
      this.slideT = 0;
      this.invuln = Math.max(this.invuln, 1.4);
    }
    if (this.z <= floor) {
      if (before > floor + 6 && this.vz < -200) {
        this.fx.dust(this.s, this.lane, this.ground(this.s) + floor, 7, this.theme.particleHex);
        soundEngine.playThrow();
      }
      this.z = floor;
      this.vz = 0;
      this.jumps = 0;
    } else if (this.jumps === 0 && this.z > floor + 24) this.jumps = 1;
    if (this.z <= floor + 1) this.slideT = Math.max(0, this.slideT - dt);

    this.course.extendTo(this.s + AHEAD);
    while (this.first < this.course.items.length && this.course.items[this.first].s + this.course.items[this.first].len < this.s - 700) this.first += 1;
    this.touch(from);
    this.stepShots(w);
    this.stepMoves(dt);
    if (this.hasBoss) this.stepBoss(w);

    const mark = Math.floor((this.s - START) / PER_M / 250);
    if (mark > this.lastMark) {
      this.lastMark = mark;
      this.score += 100;
      this.fx.label(this.s, this.lane, this.ground(this.s) + 150, `${mark * 250} m`, '#a5f3fc', 24);
    }
    this.follow(dt);
    if (this.s >= this.finishS && (!this.hasBoss || this.boss?.dead)) this.end(true, 'Finish line');
    else if (this.timeLeft <= 0) this.end(this.endless, this.endless ? 'Time is up' : 'The avalanche won');
  }

  private threat(): boolean {
    if (this.boss && !this.boss.dead && Math.abs(this.boss.lane - this.lane) < 0.5) return true;
    return this.course.items.some((i) => (i.kind === 'crate' || i.kind === 'wolf' || i.kind === 'boulder') && !this.gone.has(i) && Math.abs(i.lane - this.lane) < 0.5 && this.frontOf(i) > this.s && this.frontOf(i) < this.s + 700);
  }

  private get safe(): boolean {
    return this.rush > 0 || this.guard > 0;
  }

  private touch(from: number): void {
    const { items } = this.course;
    const reach = this.buffs.magnet > 0 ? 430 : 30;
    for (let k = this.first; k < items.length; k++) {
      const i = items[k];
      if (i.s > this.s + 520) break;
      if (this.gone.has(i)) continue;
      const side = Math.abs(i.lane - this.lane);
      if (i.kind === 'coin') {
        const d = i.s - this.s;
        if (d > reach || d < -40) continue;
        const near = this.buffs.magnet > 0 || (side < 0.55 && (this.buffs.jetpack > 0 || Math.abs(i.z - this.z - 30) < 62)) || (this.clones > 0 && i.z < 60);
        if (!near) continue;
        this.gone.add(i);
        this.coins += 1;
        this.score += 20;
        this.charge = Math.min(100, this.charge + 1.3);
        soundEngine.playPickup('drop');
        this.fx.ring(i.s, i.lane, this.ground(i.s) + i.z, 24, '#fde047', 0.2);
        continue;
      }
      if (i.kind === 'power') {
        if (Math.abs(i.s - this.s) < 44 && side < 0.6 && (this.z < 110 || this.buffs.jetpack > 0)) {
          this.gone.add(i);
          this.collect(i.power ?? 'board');
        }
        continue;
      }
      if (this.buffs.jetpack > 0) continue;
      const front = this.frontOf(i);
      if (i.kind === 'pit') {
        if (this.s > i.s + 14 && this.s < i.s + i.len - 22 && side < 0.42 && this.z <= 2 && !this.passed.has(i)) {
          this.passed.add(i);
          if (this.safe) continue;
          this.crash(i);
          // Thrown back out of the hole
          this.vz = 520;
          this.jumps = 1;
        }
        continue;
      }
      if (this.passed.has(i)) continue;
      const long = i.kind === 'sled' || i.kind === 'express';
      const body = long ? i.len : 26;
      if (this.s + 18 < front) continue;
      if (this.s > front + body) {
        this.passed.add(i);
        this.dodged(i, side);
        continue;
      }
      if (side > 0.56) continue;
      if (long) {
        if (this.z >= ROOF - 44 || (i.ramp && from < front && this.z > ROOF * 0.4)) continue;
        if (this.safe) {
          this.shatter(i);
          continue;
        }
        if (this.s - front > 90 && this.time - this.laneAt < 0.4) {
          // Ran into its side: bounce back to the old lane
          this.want = clamp(Math.round(this.lane + (this.lane < i.lane ? -0.5 : 0.5)), 0, DASH_LANES - 1);
          if (this.want === i.lane) this.want = clamp(i.lane + (this.lane < i.lane ? -1 : 1), 0, DASH_LANES - 1);
          this.laneAt = -9;
          if (this.invuln <= 0) this.crash({ ...i, kind: 'sled' }, 'side');
          continue;
        }
        this.passed.add(i);
        this.crash(i);
        continue;
      }
      const cleared = i.kind === 'beam' ? this.slideT > 0 && this.z < 24 : this.z > (this.buffs.boots > 0 ? 60 : CLEAR_Z[i.kind] ?? 999);
      if (cleared) continue;
      this.passed.add(i);
      if (this.safe) this.shatter(i);
      else {
        this.crash(i);
        if (i.kind !== 'beam' && i.kind !== 'wall') this.gone.add(i);
      }
    }
  }

  /** Clean passes build a chain and fill the hero's move. */
  private dodged(i: DashItem, side: number): void {
    const cleared = side < 0.56;
    const close = !cleared && side < 1.4 && this.time - this.laneAt < 0.42;
    if (!cleared && !close) return;
    this.chain += 1;
    this.bestChain = Math.max(this.bestChain, this.chain);
    const mult = 1 + Math.min(4, Math.floor(this.chain / 6));
    this.score += (close ? 30 : 20) * mult;
    this.charge = Math.min(100, this.charge + (close ? 4 : 2.4));
    if (close || this.chain % 6 === 0) {
      this.fx.label(this.s, this.lane, this.ground(this.s) + this.z + 150, close ? (mult > 1 ? `Close ×${mult}` : 'Close') : `${this.chain} clean`, mult > 2 ? '#fdba74' : '#fde047', 18 + mult * 2);
      soundEngine.playChain(Math.min(8, mult + 1));
    }
  }

  private crash(i: DashItem, what: string = i.kind): void {
    if (this.invuln > 0 || this.ending > 0 || this.calm) return;
    this.chain = 0;
    this.fx.shake = Math.max(this.fx.shake, 10);
    this.fx.impact(this.s + 20, this.lane, this.ground(this.s) + this.z + 60, '#fda4af', 1);
    soundEngine.playHit();
    if (this.buffs.board > 0 || (this.clones > 0 && this.cloneHits > 0)) {
      if (this.buffs.board > 0) {
        this.buffs.board = 0;
        this.fx.label(this.s, this.lane, this.ground(this.s) + 150, 'Board broken', '#7dd3fc', 22);
      }
      else {
        this.cloneHits -= 1;
        if (this.cloneHits === 0) this.clones = 0;
      }
      this.invuln = 1;
      this.fx.ring(this.s, this.lane, this.ground(this.s) + this.z + 60, 100, '#38bdf8');
      soundEngine.playIceShatter();
      return;
    }
    const caught = this.snow > 0.3 ? 8 : 0;
    this.hp = Math.max(0, this.hp - Math.round(((DAMAGE[what] ?? 14) + caught) * this.hurtMult * this.toughness));
    this.invuln = 1.35;
    if (what !== 'side') {
      this.slow = 0.7;
      this.v *= 0.5;
      this.snow = 1;
      if (caught) this.fx.label(this.s, this.lane, this.ground(this.s) + 150, 'Avalanche', '#fda4af', 22);
    }
    if (this.hp <= 0) this.end(this.endless, 'Caught by the avalanche');
  }

  private collect(kind: DashPower): void {
    const { name, gives, color, lasts } = POWER_UPS[kind];
    if (kind === 'flare') {
      this.timeLeft += 10;
      this.hp = Math.min(this.maxHp, this.hp + 25);
      this.snow = 0;
    } else this.buffs[kind] = lasts;
    this.banner.show(name, gives, color, 1.3);
    this.fx.ring(this.s, this.lane, this.ground(this.s) + 60, 110, color, 0.4);
    soundEngine.playPickup('power');
  }

  private stepShots(dt: number): void {
    for (const q of this.shots) {
      const was = q.s;
      q.s += q.v * dt;
      q.lane += q.vl * dt;
      q.vl *= 1 - dt * 3;
      q.life -= dt;
      const b = this.boss;
      if (b && !b.dead && !q.hitBoss && q.s > this.s + b.gap - 40 && Math.abs(q.lane - b.lane) < 0.62) {
        q.hitBoss = true;
        this.hurtBoss(q.damage);
        q.life = 0;
      }
      for (let k = this.first; k < this.course.items.length && q.life > 0; k++) {
        const i = this.course.items[k];
        if (i.s > q.s + 500) break;
        if (!this.breakable(i) || Math.abs(i.lane - q.lane) > (q.mega ? 1.1 : 0.5)) continue;
        const f = this.frontOf(i);
        if (f < was - 30 || f > q.s + 20) continue;
        if (q.mega || i.kind === 'crate' || i.kind === 'wolf' || i.kind === 'boulder') {
          this.shatter(i);
          this.hits += 1;
          if (!q.pierce) q.life = 0;
        } else if (i.kind !== 'hurdle') {
          // Walls and sleds stop a normal shot
          this.fx.impact(f, i.lane, this.ground(f) + 60, '#bae6fd', 0.15);
          q.life = 0;
        }
      }
    }
    this.shots = this.shots.filter((q) => q.life > 0);
  }

  private stepMoves(dt: number): void {
    if (this.rush > 0) this.clearAhead(this.s - 20, this.s + 150);
    if (this.tide) {
      const was = this.tide.s;
      this.tide.s += (this.v + 1300) * dt;
      this.tide.left -= dt;
      this.clearAhead(was - 60, this.tide.s);
      if (this.boss && was < this.s + this.boss.gap && this.tide.s >= this.s + this.boss.gap) this.hurtBoss(150);
      if (this.tide.left <= 0) this.tide = null;
    }
    if (this.barrage > 0) {
      this.barrageT -= dt;
      if (this.barrageT <= 0) {
        this.barrageT = 0.06;
        this.barrage -= 1;
        this.actT = 0.2;
        this.fire((this.barrage * 7) % 3, 0, 1.1);
        if (this.barrage % 2 === 0) soundEngine.playGunshot('burst');
      }
    }
  }

  // --- boss -----------------------------------------------------------------

  bossView(): BossView | null {
    const b = this.boss;
    const spec = this.level.boss;
    if (!b || !spec) return null;
    const s = this.s + b.gap;
    const p = this.view.onLane(s, b.lane, this.ground(s) + 110);
    return {
      x: p?.x ?? VIEW_W / 2, y: p?.y ?? 300, r: Math.max(50, 130 * (p?.k ?? 0.4)), name: spec.name, title: spec.title, accentHex: spec.accentHex, dead: b.dead, low: !b.dead && b.hp <= b.maxHp * FINISH_AT && b.gap < 1000,
      ready: b.gap < 900, tell: b.tell > 0 ? 1 - b.tell / 0.75 : 0,
    };
  }

  private hurtBoss(damage: number): void {
    const b = this.boss;
    if (!b || b.dead) return;
    b.hp -= damage;
    b.flash = 0.07;
    this.hits += 1;
    this.score += Math.round(damage * 0.6);
    this.charge = Math.min(100, this.charge + 1.5);
    const s = this.s + b.gap;
    this.fx.impact(s, b.lane, this.ground(s) + 110, this.weapon.color, 0.5);
    soundEngine.playBladeHit(false);
    if (b.hp > 0) return;
    b.dead = true;
    this.kills += 1;
    this.score += 1500;
    this.fx.shards(s, b.lane, this.ground(s) + 120, this.level.boss?.accentHex ?? '#f43f5e', 40, 620);
    this.fx.ring(s, b.lane, this.ground(s) + 120, 380, '#ffffff', 0.7);
    this.fx.shake = 22;
    soundEngine.playExplosion();
    this.finishS = Math.max(this.course.finishS, this.s + 1500);
    this.course.stopAt(this.finishS - 400);
    this.banner.show(`${this.level.boss?.name} is down`, 'Run for the flag', '#fde047', 1.8);
  }

  private stepBoss(dt: number): void {
    const spec = this.level.boss!;
    if (!this.boss) {
      if (this.s < this.course.finishS * 0.45) return;
      this.course.roomy = 1.4;
      this.boss = { hp: spec.maxHp, maxHp: spec.maxHp, lane: 1, want: 1, gap: 2300, think: 2, attack: 2.6, tell: 0, aim: [], phase: 1, flash: 0, dead: false };
      return;
    }
    const b = this.boss;
    if (b.dead) return;
    b.flash -= dt;
    b.gap += (820 + Math.sin(this.time * 0.8) * 60 - b.gap) * dt * 1.6;
    b.lane += clamp(b.want - b.lane, -dt * 1.9, dt * 1.9);
    const phase = Math.min(spec.phases, 1 + Math.floor((1 - b.hp / b.maxHp) * spec.phases));
    if (phase > b.phase) {
      b.phase = phase;
      this.banner.show(phase === spec.phases ? 'It is furious' : 'It slows down for a fight', spec.attackPatterns[phase - 1] ?? '', '#fda4af', 1.2);
      soundEngine.playGrowl();
      this.fx.shake = 10;
    }
    b.think -= dt;
    if (b.think <= 0) {
      b.think = 2.9 - b.phase * 0.35;
      // It drifts towards the runner about half of the time, which is the chance to strike
      b.want = Math.random() < 0.5 ? this.want : Math.floor(Math.random() * DASH_LANES);
    }
    if (b.tell > 0) {
      b.tell -= dt;
      if (b.tell > 0) return;
      const at = this.s + this.v * 1.25;
      for (const lane of b.aim) this.course.insert({ kind: 'boulder', s: at, lane, len: 60, z: 0, rush: 260 });
      b.attack = Math.max(1.5, 3.1 - b.phase * 0.4 - (this.level.specLevel ?? 5) * 0.022);
      soundEngine.playThrow();
      return;
    }
    b.attack -= dt;
    if (b.attack > 0 || b.gap > 1000) return;
    // Never on top of a row that already asks for something
    const land = this.s + this.v * (0.75 + 1.25);
    if (this.course.items.some((i) => i.kind !== 'coin' && i.kind !== 'power' && i.s + i.len > land - 330 && i.s < land + 330)) return;
    b.tell = 0.75;
    b.aim = [this.want];
    if (b.phase > 1) b.aim.push((this.want + 1 + Math.floor(Math.random() * 2)) % DASH_LANES);
  }

  private end(won: boolean, headline: string): void {
    if (this.ending > 0 || this.result) return;
    this.won = won && this.hp > 0;
    this.headline = headline;
    this.ending = this.won ? 1.9 : 1.3;
    if (this.won) {
      this.score += 500 + Math.round(Math.max(0, this.timeLeft) * 5);
      this.banner.show(headline, '', '#fde047', 1.8);
      soundEngine.playLap(true);
      for (let i = 0; i < 3; i++) this.fx.shards(this.s + 60, i, this.ground(this.s) + 130, ['#fde047', '#7dd3fc', '#fb7185'][i], 14, 440);
    } else {
      this.banner.show(headline, '', '#fda4af', 1.3);
      soundEngine.playExplosion();
    }
  }

  private finish(): void {
    const metres = Math.round((Math.min(this.s, this.finishS) - START) / PER_M);
    this.result = {
      won: this.endless || this.won,
      headline: this.headline,
      score: Math.round(this.score + metres * 2),
      coins: this.coins,
      gems: Math.floor(this.coins / 8),
      timeSec: Math.max(1, Math.round(this.time)),
      hpPct: Math.round((this.hp / this.maxHp) * 100),
      hits: this.hits,
      knockouts: this.kills,
      smashed: this.smashed,
      rank: 1,
      contenders: 1,
      statLabel: 'Distance',
      statValue: `${metres} m`,
    };
  }

  world: RoadWorld | null = null;
  private left = false;
  private readonly bodyKey = {};

  async enter(front: HTMLCanvasElement): Promise<void> {
    const { RoadWorld: World } = await import('../solid/road');
    if (!this.left) this.world = this.view.world = new World(front, this.theme);
  }

  dispose(): void {
    this.left = true;
    this.world?.dispose();
    this.world = null;
  }

  hud(): StageHud {
    const { buffs } = this;
    const effects: StageHud['effects'] = [];
    for (const k of ['board', 'boots', 'jetpack', 'magnet'] as const) if (buffs[k] > 0) effects.push({ kind: k, left: buffs[k], total: POWER_UPS[k].lasts });
    const metres = Math.max(0, Math.round((this.s - START) / PER_M));
    return {
      hp: this.hp, maxHp: this.maxHp, timeLeft: Math.max(0, this.timeLeft), score: Math.round(this.score), coins: this.coins,
      coinGoal: this.level.targetCollectibles, charge: this.charge, goal: this.goalText(),
      progress: this.endless ? (metres % 1000) / 1000 : clamp(this.s / this.finishS, 0, 1),
      lap: `${metres} m`,
      boss: this.boss && !this.boss.dead ? { name: this.level.boss?.name ?? 'Boss', hp: Math.ceil(Math.max(0, this.boss.hp)), maxHp: this.boss.maxHp } : undefined,
      effects,
      marks: this.hasBoss ? [{ at: 0.45, color: this.level.boss!.accentHex }] : [],
    };
  }

  // --- drawing --------------------------------------------------------------

  draw(ctx: CanvasRenderingContext2D, t: number): void {
    const { view } = this;
    const near = this.s - 176;
    const list: RoadItem[] = [];
    for (let k = this.first; k < this.course.items.length; k++) {
      const i = this.course.items[k];
      if (this.gone.has(i)) continue;
      const front = this.frontOf(i);
      if (i.s > this.s + AHEAD) break;
      if (front > this.s + AHEAD || front + i.len < near) continue;
      if (i.kind === 'sled' || i.kind === 'express' || i.kind === 'pit') {
        const a = Math.max(front, near);
        const z = Math.min(front + i.len, this.s + AHEAD);
        // Once the runner is alongside, the piece is painted before them
        const order = i.kind === 'pit' ? Math.max(z, this.s + 2) : front < this.s + 2 ? this.s + 2 : front;
        list.push({
          s: order, lane: i.lane, up: this.ground(order),
          solid: (w) => {
            const g = (s: number) => this.ground(s);
            if (i.kind === 'pit') w.pit(front, front + i.len, i.lane, g);
            else w.sled(front, front + i.len, i.lane, g, i.kind === 'express', i.ramp ? RAMP : 0, ROOF);
            return true;
          },
          draw: (g) => {
            const p = view.onLane(a, i.lane, this.ground(a));
            const q = view.onLane(z, i.lane, this.ground(z));
            if (!p || !q) return;
            if (i.kind === 'pit') return drawPit(g, p, q, LANE_W);
            const rampS = front - RAMP;
            const ramp = i.ramp && front > near ? view.onLane(Math.max(rampS, near), i.lane, this.ground(rampS) + Math.max(0, ((near - rampS) / RAMP) * ROOF)) : null;
            drawSled(g, p, q, LANE_W, i.kind === 'express', ramp, t, this.theme, front > near);
          },
        });
        continue;
      }
      const float = i.kind === 'coin' ? i.z : i.kind === 'power' ? 34 : 0;
      list.push({
        s: front, lane: i.lane, up: this.ground(front) + float,
        solid: (w) => {
          const h = this.ground(front) + float;
          if (i.kind === 'coin') w.coin(front, i.lane, h);
          else if (i.kind === 'power') w.power(i.power ?? 'board', front, i.lane, h - 26);
          else if (i.kind === 'wolf') w.wolf(front, i.lane, h);
          // Once passed, it drops into the road rather than hide the runner
          else w.block(i.kind, front, i.lane, h - Math.max(0, this.s - front - 45) * 2.2);
          return true;
        },
        draw: (g, p) => {
          g.save();
          g.translate(p.x, p.y);
          g.scale(p.k, p.k);
          drawDashThing(g, i, t, this.theme);
          g.restore();
        },
      });
    }
    this.pushBoss(list, t);
    for (const q of this.shots) list.push({ s: q.s, lane: q.lane, up: this.ground(q.s) + q.z, solid: (w) => (w.bolt(q.s, q.lane, this.ground(q.s) + q.z, q.color, q.mega ? 42 : this.weapon.kind === 'blade' ? 15 : this.weapon.radius), !q.mega && this.weapon.kind !== 'blade'), draw: (g, p) => this.drawShot(g, q, p) });
    if (this.tide) {
      const s = this.tide.s;
      list.push({
        s, lane: 1, up: this.ground(s),
        solid: (w) => (w.tide(s, this.ground(s), LANE_W * 2.1), true),
        draw: (g, p) => {
          const h = 210 * p.k;
          const w = LANE_W * 2.1 * p.k;
          const wash = g.createLinearGradient(0, p.y - h, 0, p.y);
          wash.addColorStop(0, 'rgba(240,249,255,0.95)');
          wash.addColorStop(0.3, 'rgba(56,189,248,0.75)');
          wash.addColorStop(1, 'rgba(3,105,161,0.6)');
          g.fillStyle = wash;
          g.beginPath();
          g.moveTo(p.x - w, p.y);
          for (let x = -1; x <= 1.001; x += 0.1) g.lineTo(p.x + x * w, p.y - h * (0.8 + Math.sin(x * 9 + t * 12) * 0.14));
          g.lineTo(p.x + w, p.y);
          g.fill();
        },
      });
    }
    if (Number.isFinite(this.finishS) && (!this.hasBoss || this.boss?.dead)) this.pushFinish(list, t);
    this.pushRunner(list, t);
    const b = this.boss;
    view.hot = b && !b.dead && b.tell > 0 ? { lanes: b.aim, to: this.s + b.gap, heat: 1 - b.tell / 0.75 } : null;

    ctx.save();
    if (this.fx.shake > 0) ctx.translate((Math.random() - 0.5) * this.fx.shake, (Math.random() - 0.5) * this.fx.shake);
    view.render(ctx, t, 0, list);
    drawBolts(ctx, this.bolts, this.color);
    this.fx.draw(ctx);
    ctx.restore();
    const me = view.onLane(this.s, this.lane, this.ground(this.s) + this.z);
    if (this.dark && me) drawNightVeil(ctx, me.x, me.y - 210, VIEW_W, VIEW_H, 0.72);
    drawAvalanche(ctx, this.ending > 0 && !this.won ? this.snow : Math.min(0.42, this.snow * 0.5), t, VIEW_W, VIEW_H);
    if (this.rush > 0) this.drawSpeed(ctx, t);
    if (this.buffs.jetpack > 0) this.drawSpeed(ctx, t);
    this.banner.draw(ctx);
  }

  private pushBoss(list: RoadItem[], t: number): void {
    const b = this.boss;
    if (!b || b.dead) return;
    const s = this.s + b.gap;
    list.push({
      s, lane: b.lane, up: this.ground(s),
      solid: (w) => (w.beast(this.level.boss!.accentHex, Math.floor((this.level.specLevel ?? 5) / 5), s, b.lane, this.ground(s), b.tell > 0 ? 1 - b.tell / 0.75 : 0, b.phase), true),
      draw: (g, p) => {
        g.save();
        g.translate(p.x, p.y);
        g.scale(p.k * 1.05, p.k * 1.05);
        drawDashBoss(g, t, this.level.boss!.accentHex, Math.floor((this.level.specLevel ?? 5) / 5), b.tell > 0 ? 1 - b.tell / 0.75 : 0, b.flash > 0, b.phase);
        g.restore();
      },
    });
  }

  private pushFinish(list: RoadItem[], t: number): void {
    const s = this.finishS;
    if (s > this.s + AHEAD || s < this.s - 100) return;
    list.push({
      s, lane: 1, up: this.ground(s),
      solid: (w) => (w.finishLine(s, this.ground(s), LANE_W * 1.75), true),
      draw: (g, p) => {
        const w = LANE_W * 1.75;
        g.save();
        g.translate(p.x, p.y);
        g.scale(p.k, p.k);
        for (const x of [-w, w - 18]) {
          g.fillStyle = '#e2e8f0';
          g.fillRect(x, -300, 18, 300);
          g.fillStyle = this.theme.accentHex;
          for (let y = 0; y < 5; y++) g.fillRect(x, -290 + y * 60, 18, 26);
        }
        for (let r = 0; r < 4; r++) for (let c = 0; c < 20; c++) {
          g.fillStyle = (r + c) % 2 ? '#0f172a' : '#ffffff';
          g.fillRect(-w + (c * w * 2) / 20, -318 + r * 19 + Math.sin(t * 5 + c * 0.5) * 4, (w * 2) / 20 + 0.6, 20);
        }
        g.restore();
      },
    });
  }

  private standRunner(w: RoadWorld, look: { pose: string; act: number; swing: number; flip: number; lean: number }, lane: number, z: number, t: number, blink: boolean): void {
    const { hero } = this;
    const striking = look.act >= 0;
    const pose = striking ? (this.weapon.kind === 'gun' ? 'shoot' as const : look.swing % 2 ? 'slash2' as const : 'slash1' as const)
      : look.pose === 'cheer' ? 'victory' as const : look.pose as 'run' | 'jump' | 'slide' | 'fall';
    w.runner('me', {
      x: 0, y: 0, facing: 1, pose, animTime: t, runPhase: this.stride, actionProgress: striking ? look.act : 0, animKey: this.bodyKey,
      footing: look.pose === 'run' ? 'running' : 'airborne', isLofiYeti: true, characterId: hero.characterId, colorwayId: hero.colorwayId, customColors: hero.customColors,
      hatId: hero.hatId, scarfId: hero.scarfId, outfitId: hero.outfitId, hp: 1, maxHp: 1, hideNameplate: true, arms: this.weapon,
    }, this.s, lane, this.ground(this.s) + z, this.ground(this.s) + this.floorAt(), 1, { lean: look.lean, flip: look.flip, board: this.buffs.board > 0, jet: this.buffs.jetpack > 0, hurt: blink });
  }

  private pushRunner(list: RoadItem[], t: number): void {
    if (!this.won && this.ending > 0 && this.snow > 1.2) return;
    const blink = this.invuln > 0 && !this.safe && this.time > 1.2 && Math.sin(t * 38) > 0.4 && this.ending <= 0;
    const look = {
      characterId: this.hero.characterId, customColors: this.colors, t, stride: this.stride,
      pose: this.won && this.ending > 0 ? 'cheer' as const : this.slideT > 0 && this.z < this.floorAt() + 26 ? 'slide' as const : this.z > this.floorAt() + 6 ? (this.vz > 0 ? 'jump' as const : 'fall' as const) : 'run' as const,
      lean: clamp((this.want - this.lane) * 1.4, -1, 1), act: this.actT > 0 ? 1 - this.actT / 0.3 : -1, swing: this.swing, flip: this.flipT > 0 ? 1 - this.flipT / 0.42 : 0,
    };
    const put = (lane: number, z: number, ghost: boolean) => list.push({
      s: this.s, lane, up: this.ground(this.s) + z,
      solid: (w) => {
        if (!ghost) this.standRunner(w, look, lane, z, t, blink);
        return false;
      },
      draw: (g, p) => {
        const floor = this.view.onLane(this.s, lane, this.ground(this.s) + (ghost ? 0 : this.floorAt()));
        g.save();
        const solid = Boolean(this.world?.ok) && !ghost;
        if (floor && !solid) {
          const u = clamp(1 - (z - this.floorAt()) / 220, 0.3, 1);
          g.fillStyle = `rgba(2,8,23,${0.4 * u})`;
          g.beginPath();
          g.ellipse(floor.x, floor.y + 3, 74 * u, 13 * u, 0, 0, Math.PI * 2);
          g.fill();
        }
        g.translate(p.x, p.y);
        g.scale(p.k * 0.8, p.k * 0.8);
        if (ghost || blink) g.globalAlpha *= 0.45;
        if (!ghost && !solid && this.buffs.board > 0) drawBoard(g, t);
        if (!solid) drawRunner(g, look);
        if (!ghost && !solid && this.buffs.jetpack > 0) drawJets(g, t);
        const bubble = ghost ? null : this.guard > 0 ? '#fde68a' : null;
        if (bubble) {
          g.strokeStyle = bubble;
          g.fillStyle = this.guard > 0 ? 'rgba(253,230,138,0.2)' : 'rgba(56,189,248,0.17)';
          g.lineWidth = 4;
          g.beginPath();
          g.ellipse(0, -68, 66, 84, 0, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        }
        g.restore();
      },
    });
    if (this.clones > 0) for (let l = 0; l < DASH_LANES; l++) if (l !== this.want) put(l, 0, true);
    put(this.lane, this.z, false);
  }

  private drawShot(g: CanvasRenderingContext2D, q: Shot, p: { x: number; y: number; k: number }): void {
    g.save();
    g.translate(p.x, p.y);
    g.scale(p.k, p.k);
    g.lineCap = 'round';
    if (q.mega) {
      const glow = g.createRadialGradient(0, 0, 8, 0, 0, 130);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(0.35, '#fde047');
      glow.addColorStop(1, 'rgba(251,146,60,0)');
      g.fillStyle = glow;
      g.fillRect(-130, -130, 260, 260);
    } else if (this.weapon.kind === 'blade') {
      for (const [w, c] of [[13, q.color], [5, '#ffffff']] as const) {
        g.strokeStyle = c;
        g.lineWidth = w;
        g.beginPath();
        g.arc(0, 26, 46, Math.PI * 1.14, Math.PI * 1.86);
        g.stroke();
      }
    } else {
      for (const [r, c] of [[this.weapon.radius * 1.9, q.color], [this.weapon.radius * 0.9, '#ffffff']] as const) {
        g.fillStyle = c;
        g.beginPath();
        g.arc(0, 0, r, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.restore();
  }

  private drawSpeed(ctx: CanvasRenderingContext2D, t: number): void {
    ctx.strokeStyle = 'rgba(224,242,254,0.55)';
    ctx.lineCap = 'round';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + 0.1;
      const r = 380 + ((t * 1500 + i * 97) % 300);
      ctx.moveTo(VIEW_W / 2 + Math.cos(a) * r, 320 + Math.sin(a) * r * 0.7);
      ctx.lineTo(VIEW_W / 2 + Math.cos(a) * (r + 90), 320 + Math.sin(a) * (r + 90) * 0.7);
    }
    ctx.stroke();
  }
}
