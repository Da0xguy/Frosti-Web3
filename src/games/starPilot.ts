import type { LevelConfig, LevelThemeSpec, PowerUp2DKind } from '../types';
import type { BossView } from '../lib/bossShow';
import { FINISH_AT, type CutIn } from '../lib/finisher';
import { getCharacterStatMultipliers, getRosterCharacter, toRosterCharacterId } from '../data/characterRoster';
import { POWER_UPS } from '../data/powerUps';
import { getHeroWeapon, type HeroWeapon } from '../data/weapons';
import { LEVEL_THEMES } from '../data/levelThemesAndVariety';
import { gearBoost } from '../data/journey';
import { soundEngine } from '../lib/sound';
import { StrikeFx } from '../lib/strikeFx';
import { drawNightVeil } from '../lib/stageBackdrops';
import { drawBolts } from '../lib/weaponArt';
import { Banner, VIEW_H, VIEW_W, clamp, type HeldInput, type StageButton, type StageEngine, type StageHero, type StageHud, type StageResult } from './engine';
import { SKY_BOTTOM, SKY_TOP, applyCrew, buildOrbitMap, crewLabel, type CrewPick, type OrbitFoeKind, type OrbitMap, type OrbitPower, type OrbitSpawn } from './orbitMaps';
import {
  drawBossShip, drawCrewGate, drawFloatingYeti, drawIceRock, drawLaserWall, drawOrbitFoe, drawShip, drawSpace, drawSpaceCoin, drawSpaceMine, drawWarpGate, drawWell, drawWingman,
} from './starPilotArt';

const SHOT = 13;
const SPAWN_X = VIEW_W + 80;

import type * as THREE from 'three';
import type { SideWorld } from '../solid/side';
import type * as Ships from '../solid/ships';

interface Foe {
  kind: OrbitFoeKind | 'boss';
  x: number; y: number; homeY: number;
  hp: number; maxHp: number; r: number;
  age: number; fire: number; tell: number; aim: number; phase: number;
  flash: number; charging: boolean; dead: boolean;
}
interface Shot { x: number; y: number; vx: number; vy: number; r: number; damage: number; pierce: boolean; hit: Set<object>; life: number; look: 'shot' | 'wave' | 'mega' | 'bubble'; color: string }
interface FoeShot { x: number; y: number; vx: number; vy: number; r: number; grazed: boolean; dead: boolean }
interface Rock { x: number; y: number; r: number; drift: number; hp: number; spin: number; seed: number; mine: boolean }
interface Coin { x: number; y: number; got: boolean }
interface Laser { x: number; y: number; homeY: number; gap: number; sway: number; hit: boolean }

const FOE: Record<OrbitFoeKind, { hp: number; r: number; score: number }> = {
  drone: { hp: 22, r: 22, score: 40 },
  weaver: { hp: 16, r: 21, score: 40 },
  turret: { hp: 62, r: 32, score: 90 },
  sniper: { hp: 52, r: 26, score: 110 },
  bomber: { hp: 95, r: 33, score: 120 },
  ram: { hp: 44, r: 28, score: 100 },
  carrier: { hp: 430, r: 66, score: 400 },
};

/** Side-scrolling space shooter: the ship fires by itself, crew gates grow the squad, and a gate or a boss waits at the end. */
export class StarPilot implements StageEngine {
  result: StageResult | null = null;
  private readonly map: OrbitMap;
  private readonly theme: LevelThemeSpec;
  private readonly weapon: HeroWeapon;
  private readonly color: string;
  private readonly calm: boolean;
  private readonly endless: boolean;
  private readonly fx = new StrikeFx();
  readonly banner = new Banner();
  private readonly power: number;
  private readonly toughness: number;
  private readonly agility: number;
  private readonly maxHp: number;
  private spawns: OrbitSpawn[];
  private next = 0;
  private loops = 0;
  /** Where the current pass ends. */
  private lapEnd = 0;
  private time = 0;
  private dist = 0;
  private timeLeft: number;
  private x = 180;
  private y = 360;
  private vx = 0;
  private vy = 0;
  private hp: number;
  private crew = 0;
  private charge = 0;
  cutIn: CutIn | null = null;
  private shown = false;
  private invuln = 1.5;
  private rollT = 0;
  private rollCd = 0;
  private fireCd = 0;
  private crewCd = 0;
  private hurtT = 0;
  private buffs = { field: 0, spread: 0, tractor: 0 };
  private shots: Shot[] = [];
  private foeShots: FoeShot[] = [];
  private foes: Foe[] = [];
  private rocks: Rock[] = [];
  private coinsAt: Coin[] = [];
  private lasers: Laser[] = [];
  private wells: { x: number; y: number }[] = [];
  private powers: { x: number; y: number; kind: OrbitPower }[] = [];
  private picks: { x: number; picks: [CrewPick, CrewPick]; done: boolean }[] = [];
  private bolts: { pts: [number, number][]; left: number }[] = [];
  private trail: [number, number][] = [];
  private boss: Foe | null = null;
  private bossStep = 0;
  private spin = 0;
  private gateX: number | null = null;
  // Hero moves in progress
  private rush = 0;
  private rushTick = 0;
  private clones = 0;
  private guard = 0;
  private wave: { x: number; hit: Set<object> } | null = null;
  private vortex: { x: number; y: number; left: number; tick: number } | null = null;
  private barrage = 0;
  private barrageTick = 0;
  private freeze = 0;
  private coins = 0;
  private score = 0;
  private kills = 0;
  private smashed = 0;
  private hits = 0;
  private chain = 0;
  private chainT = 0;
  private bestChain = 0;
  private ending = 0;
  private won = false;
  private headline = '';

  constructor(private readonly level: LevelConfig, private readonly hero: StageHero) {
    this.calm = level.kind === 'bonus';
    this.endless = level.kind === 'endless';
    this.map = buildOrbitMap(level.specLevel ?? 1, this.calm);
    this.spawns = this.map.spawns;
    this.theme = level.theme ?? (this.endless ? LEVEL_THEMES.orbital_space : LEVEL_THEMES.aurora_ridge);
    this.weapon = getHeroWeapon(hero.characterId);
    this.color = getRosterCharacter(toRosterCharacterId(hero.characterId)).colors.accentHex;
    const stats = getCharacterStatMultipliers(hero.characterId);
    this.maxHp = Math.round(100 * stats.maxHpMult * gearBoost(hero.gear?.health));
    this.hp = this.maxHp;
    this.power = stats.powerMult * gearBoost(hero.gear?.power);
    this.toughness = stats.damageTakenMult;
    this.agility = stats.speedMult;
    this.charge = hero.bonusCharge ?? 0;
    this.timeLeft = level.timeLimitSec;
    this.lapEnd = this.map.length;
    this.banner.show(this.calm ? 'Grab every coin' : this.map.spec.twist, this.goalText(), this.theme.accentHex, 3);
  }

  private get goal() {
    return this.calm || this.endless ? 'gate' : this.map.spec.goal;
  }

  private goalText(): string {
    if (this.endless) return 'Survive as long as you can';
    if (this.calm) return 'Collect coins until the gate';
    if (this.boss) return `Bring down ${this.level.boss?.name ?? 'the big ship'}`;
    if (this.goal === 'boss') return `Reach ${this.level.boss?.name ?? 'the boss'}`;
    if (this.goal === 'hunt') return this.kills >= this.map.spec.huntGoal ? 'Goal done. Reach the gate' : `Shoot down ${Math.min(this.kills, this.map.spec.huntGoal)}/${this.map.spec.huntGoal}`;
    if (this.goal === 'coins') return this.coins >= this.level.targetCollectibles ? 'Goal done. Reach the gate' : `Collect ${this.level.targetCollectibles} coins`;
    return 'Reach the star gate';
  }

  private get goalMet(): boolean {
    if (this.goal === 'hunt') return this.kills >= this.map.spec.huntGoal;
    if (this.goal === 'coins') return this.coins >= this.level.targetCollectibles;
    return true;
  }

  // --- input ----------------------------------------------------------------

  press(button: StageButton): void {
    if (this.ending > 0 || this.result) return;
    if (button === 'dash') this.roll();
    else if (button === 'special') this.startMove();
  }

  release(): void {}

  private roll(): void {
    if (this.rollCd > 0) return;
    this.rollT = 0.5;
    this.rollCd = 1.15;
    this.invuln = Math.max(this.invuln, 0.55);
    const m = Math.hypot(this.vx, this.vy) || 1;
    this.vx += (this.vx / m) * 330;
    this.vy += (this.vy / m) * 330;
    soundEngine.playDash();
    this.fx.ring(this.x, this.y, 54, this.color, 0.3);
  }

  /** Each hero brings their own move aboard. */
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
      this.hurtFoe(b, b.hp, b.x, b.y);
      return;
    }
    if (full) {
      this.clearShots(this.x, this.y, 1400);
      for (const f of this.targets()) this.hurtFoe(f, 140, f.x, f.y);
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
        this.invuln = 3.4;
        break;
      case 'tusk_slam':
        this.clearShots(this.x, this.y, 900);
        this.blast(this.x, this.y, 560, 130);
        this.fx.ring(this.x, this.y, 520, this.color, 0.6);
        this.fx.ring(this.x, this.y, 380, '#ffffff', 0.45);
        this.fx.shake = 18;
        soundEngine.playExplosion();
        break;
      case 'split_signature':
        this.clones = 9;
        break;
      case 'tidal_wave':
        this.hp = Math.min(this.maxHp, this.hp + 30);
        this.wave = { x: this.x, hit: new Set() };
        break;
      case 'shell_guard':
        this.guard = 5.5;
        this.invuln = 5.7;
        break;
      case 'liquidity_burst':
        this.vortex = { x: clamp(this.x + 420, 500, 860), y: this.y, left: 3, tick: 0 };
        break;
      case 'bubble_barrage':
        this.barrage = 34;
        this.barrageTick = 0;
        break;
      default: {
        const near = this.targets().sort((a, b) => a.x - b.x).slice(0, 8);
        const pts: [number, number][] = [[this.x + 60, this.y], ...near.map((f): [number, number] => [f.x, f.y])];
        for (const f of near) this.hurtFoe(f, 120, f.x, f.y);
        this.clearShots(this.x, this.y, 1300);
        if (pts.length > 1) this.bolts.push({ pts, left: 0.55 });
        this.fx.shake = 14;
      }
    }
  }

  private targets(): Foe[] {
    return this.foes.filter((f) => !f.dead && f.x < VIEW_W + 40 && f.x > -40);
  }

  private clearShots(x: number, y: number, r: number): void {
    for (const s of this.foeShots) {
      if (Math.hypot(s.x - x, s.y - y) > r || s.dead) continue;
      s.dead = true;
      this.score += 5;
      this.fx.impact(s.x, s.y, 1, '#fda4af', 0.1);
    }
  }

  private blast(x: number, y: number, r: number, damage: number): void {
    for (const f of this.targets()) if (Math.hypot(f.x - x, f.y - y) < r + f.r) this.hurtFoe(f, damage, f.x, f.y);
    for (const k of this.rocks) if (Math.hypot(k.x - x, k.y - y) < r + k.r) this.breakRock(k);
  }

  // --- simulation -----------------------------------------------------------

  step(dt: number, held: HeldInput): void {
    if (this.result) return;
    if (this.freeze > 0) {
      this.freeze -= dt;
      return;
    }
    this.time += dt;
    this.fx.update(dt);
    this.banner.update(dt);
    this.bolts = this.bolts.filter((b) => (b.left -= dt) > 0);
    if (this.ending > 0) {
      this.ending -= dt;
      if (this.won) {
        this.x += (300 + (2 - this.ending) * 700) * dt;
        this.y += (360 - this.y) * dt * 3;
      } else this.y += 160 * dt;
      this.dist += this.map.spec.scroll * dt;
      if (this.ending <= 0) this.finish();
      return;
    }
    this.timeLeft -= dt;
    this.chainT -= dt;
    if (this.chainT <= 0) this.chain = 0;
    for (const k of Object.keys(this.buffs) as (keyof typeof this.buffs)[]) this.buffs[k] = Math.max(0, this.buffs[k] - dt);
    this.invuln -= dt;
    this.hurtT -= dt;
    this.rollCd -= dt;
    this.rollT = Math.max(0, this.rollT - dt);
    this.fly(dt, held);
    this.shoot(dt);
    this.stepMove(dt);

    const w = dt;
    const move = this.map.spec.scroll * w * (1 + this.loops * 0.06) * (this.boss ? 0.55 : 1);
    this.dist += move;
    this.spawn();
    this.stepShots(dt);
    this.stepFoes(w, move);
    this.stepThings(w, move);
    this.stepFoeShots(w);
    this.arrive(move);
    if (this.timeLeft <= 0 && this.ending <= 0) this.end(this.endless, this.endless ? 'Time is up' : 'Out of time');
  }

  private fly(dt: number, held: HeldInput): void {
    let ax = Number(held.right) - Number(held.left);
    let ay = Number(held.down) - Number(held.up);
    if (ax && ay) {
      ax *= 0.72;
      ay *= 0.72;
    }
    const top = 390 * this.agility;
    const ease = Math.min(1, dt * 11);
    this.vx += (ax * top - this.vx) * ease;
    this.vy += (ay * top - this.vy) * ease;
    for (const g of this.wells) {
      const dx = g.x - this.x;
      const dy = g.y - this.y;
      const d = Math.hypot(dx, dy);
      if (d > 330 || this.rollT > 0) continue;
      const pull = (1 - d / 330) * 1500 * dt;
      this.vx += (dx / (d || 1)) * pull;
      this.vy += (dy / (d || 1)) * pull;
      if (d < 46) this.hurt(16, g.x, g.y);
    }
    this.x = clamp(this.x + this.vx * dt, 70, 900);
    this.y = clamp(this.y + this.vy * dt, SKY_TOP - 14, SKY_BOTTOM + 6);
    this.trail.unshift([this.x, this.y]);
    if (this.trail.length > 90) this.trail.pop();
  }

  /** Crew ships circle the hero in two loose rows. */
  private wingAt(i: number): [number, number] {
    const at = this.trail[Math.min(this.trail.length - 1, 7 + i * 3)] ?? [this.x, this.y];
    const side = i % 2 ? 1 : -1;
    const row = Math.floor(i / 2);
    return [at[0] - 14 - row * 24, clamp(at[1] + side * (56 + row * 22) + Math.sin(this.time * 3 + i) * 5, 84, 632)];
  }

  private addShot(x: number, y: number, angle: number, speed: number, r: number, damage: number, look: Shot['look'], pierce: boolean, life: number): void {
    this.shots.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r, damage, pierce, hit: new Set(), life, look, color: this.weapon.color });
  }

  private volley(x: number, y: number, share: number): void {
    const { weapon } = this;
    const dmg = SHOT * weapon.damage * this.power * share;
    const fan = this.buffs.spread > 0 ? [-0.17, 0, 0.17] : [0];
    for (const f of fan) {
      if (weapon.kind === 'blade') this.addShot(x, y, f, 900, 20 * weapon.reach, dmg * 1.25, 'wave', true, 0.85 * weapon.reach);
      else for (let i = 0; i < weapon.count; i++) {
        this.addShot(x, y, f + (i - (weapon.count - 1) / 2) * weapon.spread, weapon.speed, weapon.radius, dmg, weapon.look === 'bubble' ? 'bubble' : 'shot', weapon.pierce, weapon.life);
      }
    }
  }

  private shoot(dt: number): void {
    this.fireCd -= dt;
    this.crewCd -= dt;
    if (this.calm) return;
    if (this.fireCd <= 0) {
      this.fireCd = this.weapon.kind === 'gun' ? this.weapon.cooldown : 0.26 * this.weapon.tempo;
      this.volley(this.x + 72, this.y + 14, 1);
      if (this.clones > 0) for (const s of [-1, 1]) this.volley(this.x + 40, this.y + s * 92, 0.8);
      if (this.weapon.kind === 'gun') {
        this.fx.muzzle(this.x + 84, this.y + 18, 0, this.weapon.color, 0.7);
        soundEngine.playGunshot(this.weapon.sound);
      } else soundEngine.playSlash(1 + (this.shots.length % 2));
    }
    if (this.crewCd <= 0 && this.crew > 0) {
      this.crewCd = 0.34;
      for (let i = 0; i < this.crew; i++) {
        const [wx, wy] = this.wingAt(i);
        this.shots.push({ x: wx + 20, y: wy, vx: 880, vy: 0, r: 5, damage: 3.6 * this.power, pierce: false, hit: new Set(), life: 1.3, look: 'shot', color: '#bae6fd' });
      }
    }
  }

  private stepMove(dt: number): void {
    this.clones = Math.max(0, this.clones - dt);
    this.guard = Math.max(0, this.guard - dt);
    if (this.rush > 0) {
      this.rush -= dt;
      this.rushTick -= dt;
      if (this.rushTick <= 0) {
        this.rushTick = 0.18;
        this.fx.slash(this.x + 30, this.y, 1, 4, this.color, 150, () => [this.x + 30, this.y]);
        soundEngine.playSlash(3);
        this.blast(this.x + 50, this.y, 170, 46 * this.power);
        this.clearShots(this.x + 40, this.y, 190);
      }
    }
    if (this.wave) {
      const w = this.wave;
      w.x += 900 * dt;
      for (const f of this.targets()) {
        if (w.hit.has(f) || f.x > w.x) continue;
        w.hit.add(f);
        this.hurtFoe(f, 95, f.x, f.y);
      }
      for (const k of this.rocks) if (k.x < w.x && k.x > w.x - 80) this.breakRock(k);
      for (const s of this.foeShots) if (s.x < w.x) s.dead = true;
      if (w.x > VIEW_W + 200) this.wave = null;
    }
    if (this.vortex) {
      const v = this.vortex;
      v.left -= dt;
      v.tick -= dt;
      for (const f of this.targets()) {
        if (f.kind === 'boss' || f.kind === 'carrier') continue;
        f.x += (v.x - f.x) * dt * 2.4;
        f.homeY += (v.y - f.homeY) * dt * 2.4;
      }
      for (const s of this.foeShots) if (Math.hypot(s.x - v.x, s.y - v.y) < 150) s.dead = true;
      if (v.tick <= 0) {
        v.tick = 0.3;
        this.blast(v.x, v.y, 230, 24 * this.power);
      }
      if (v.left <= 0) {
        this.blast(v.x, v.y, 280, 70);
        this.fx.ring(v.x, v.y, 260, this.color, 0.5);
        this.fx.shake = 14;
        soundEngine.playExplosion();
        this.vortex = null;
      }
    }
    if (this.barrage > 0) {
      this.barrageTick -= dt;
      if (this.barrageTick <= 0) {
        this.barrageTick = 0.055;
        this.barrage -= 1;
        this.addShot(this.x + 70, this.y + 12, (Math.random() - 0.5) * 1.2, 620, 15, 26 * this.power, 'bubble', true, 1.6);
        if (this.barrage % 3 === 0) soundEngine.playGunshot('burst');
      }
    }
  }

  private spawn(): void {
    while (this.next < this.spawns.length && this.spawns[this.next].at <= this.dist) {
      const s = this.spawns[this.next];
      this.next += 1;
      if (s.kind === 'foe') this.addFoe(s.foe, SPAWN_X, s.y, s.phase);
      else if (s.kind === 'rock') this.rocks.push({ x: SPAWN_X, y: s.y, r: s.r, drift: s.drift, hp: s.r * 1.1, spin: s.at, seed: s.at % 97, mine: false });
      else if (s.kind === 'mine') this.rocks.push({ x: SPAWN_X, y: s.y, r: 17, drift: Math.sin(s.at) * 26, hp: 12, spin: 0, seed: 1, mine: true });
      else if (s.kind === 'coin') this.coinsAt.push({ x: SPAWN_X, y: s.y, got: false });
      else if (s.kind === 'laser') this.lasers.push({ x: SPAWN_X, y: s.y, homeY: s.y, gap: s.gap, sway: s.sway, hit: false });
      else if (s.kind === 'well') this.wells.push({ x: SPAWN_X + 100, y: s.y });
      else if (s.kind === 'power') this.powers.push({ x: SPAWN_X, y: s.y, kind: s.power });
      else this.picks.push({ x: SPAWN_X, picks: s.picks, done: false });
    }
  }

  private addFoe(kind: OrbitFoeKind, x: number, y: number, phase: number): void {
    const f = FOE[kind];
    const hp = f.hp * this.map.spec.foeHp * (1 + this.loops * 0.22);
    this.foes.push({
      kind, x, y, homeY: y, hp, maxHp: hp, r: f.r, age: 0, tell: 0, aim: y, phase, flash: 0, charging: false, dead: false,
      fire: (0.7 + (phase % 3) * 0.45) * this.map.spec.fireEvery * 0.6,
    });
  }

  private enemyShot(x: number, y: number, angle: number, speed = this.map.spec.shotSpeed, r = 8): void {
    if (this.foeShots.length < 150) this.foeShots.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r, grazed: false, dead: false });
  }

  private angleTo(f: { x: number; y: number }): number {
    return Math.atan2(this.y - f.y, this.x - f.x);
  }

  private stepFoes(dt: number, move: number): void {
    const { fireEvery, shotSpeed } = this.map.spec;
    for (const f of this.foes) {
      if (f.dead) continue;
      f.age += dt;
      f.flash -= dt;
      f.fire -= dt;
      if (f.kind === 'boss') {
        this.stepBoss(f, dt);
      } else if (f.kind === 'drone') {
        f.x -= move + 55 * dt;
        f.y = f.homeY + Math.sin(f.age * 2 + f.phase) * 14;
        if (f.fire <= 0 && f.x < 1130 && f.x > this.x + 160) {
          f.fire = fireEvery * 1.5;
          this.enemyShot(f.x - 24, f.y, this.angleTo(f));
        }
      } else if (f.kind === 'weaver') {
        f.x -= move + 90 * dt;
        f.y = clamp(f.homeY + Math.sin(f.age * 2.3 - f.phase) * 150, SKY_TOP, SKY_BOTTOM);
      } else if (f.kind === 'turret') {
        f.x -= move;
        if (f.fire <= 0 && f.x < 1130 && f.x > this.x + 90) {
          f.fire = fireEvery;
          for (const o of [-0.24, 0, 0.24]) this.enemyShot(f.x - 34, f.y - 24, this.angleTo(f) + o);
        }
      } else if (f.kind === 'sniper') {
        const stay = f.age < 8;
        f.x += ((stay ? 1090 : -200) - f.x) * dt * (stay ? 2.2 : 0.9);
        if (f.tell > 0) {
          f.tell -= dt;
          if (f.tell > 0.28) f.aim = this.angleTo(f);
          if (f.tell <= 0) {
            this.enemyShot(f.x - 50, f.y, f.aim, shotSpeed * 2.5, 9);
            soundEngine.playBlaster();
          }
        } else if (stay && f.fire <= 0 && f.age > 0.8) {
          f.fire = fireEvery + 0.9;
          f.tell = 0.95;
          f.aim = this.angleTo(f);
        }
      } else if (f.kind === 'bomber') {
        f.x -= move * 0.72;
        f.y = f.homeY + Math.sin(f.age * 1.2 + f.phase) * 40;
        if (f.fire <= 0 && f.x < 1120 && f.x > this.x + 60) {
          f.fire = fireEvery * 1.7;
          for (let i = 0; i < 8; i++) this.enemyShot(f.x, f.y, (i / 8) * Math.PI * 2 + f.age, shotSpeed * 0.75, 9);
        }
      } else if (f.kind === 'ram') {
        if (f.charging) f.x -= (560 + shotSpeed) * dt;
        else {
          f.x += (1060 - f.x) * dt * 2.4;
          if (f.age > 1 + f.phase * 0.25) {
            f.tell += dt;
            if (f.tell < 0.6) f.y += (this.y - f.y) * dt * 5;
            if (f.tell > 0.95) {
              f.charging = true;
              soundEngine.playNitro();
            }
          }
        }
      } else {
        const stay = f.age < 16;
        f.x += ((stay ? 960 : -300) - f.x) * dt * (stay ? 1.4 : 0.5);
        f.y = 360 + Math.sin(f.age * 0.7) * 90;
        if (stay && f.fire <= 0) {
          f.fire = fireEvery * 1.1 + 0.6;
          for (const s of [-1, 1]) this.addFoe('drone', f.x - 40, f.y + s * 50, s + 1);
        }
      }
      if (f.x < -120) f.dead = true;
      const near = Math.hypot(f.x - this.x, (f.y - this.y) * 1.15);
      if (near < f.r + 26 && !f.dead) {
        if (this.guard > 0) this.hurtFoe(f, 14, f.x, f.y);
        else if (this.hurt(this.map.spec.foeDamage * 1.5, f.x, f.y) && f.kind !== 'boss' && f.kind !== 'carrier') this.hurtFoe(f, 60, f.x, f.y);
      }
    }
    this.foes = this.foes.filter((f) => !f.dead);
  }

  bossView(): BossView | null {
    const f = this.boss;
    if (!f) return null;
    const b = this.level.boss;
    return {
      x: f.x, y: f.y, r: 120, name: b?.name ?? 'Big ship', title: b?.title ?? '', accentHex: b?.accentHex ?? '#f43f5e', dead: f.dead, low: !f.dead && f.hp <= f.maxHp * FINISH_AT && f.x < VIEW_W,
      ready: f.x < 1030, tell: f.tell > 0 ? 1 - f.tell / 0.6 : 0,
    };
  }

  private callBoss(): void {
    const b = this.level.boss;
    const hp = b?.maxHp ?? 1500;
    this.boss = {
      kind: 'boss', x: VIEW_W + 220, y: 350, homeY: 350, hp, maxHp: hp, r: 104, age: 0, fire: 2.4, tell: 0, aim: 0, phase: 1, flash: 0, charging: false, dead: false,
    };
    this.foes.push(this.boss);
    this.fx.shake = 12;
  }

  private stepBoss(f: Foe, dt: number): void {
    const { shotSpeed, fireEvery, level } = this.map.spec;
    const b = this.level.boss;
    f.x += (985 - f.x) * dt * 1.5;
    f.y = 355 + Math.sin(f.age * (0.55 + f.phase * 0.14)) * (90 + f.phase * 18);
    const phases = b?.phases ?? 2;
    const now = Math.min(phases, 1 + Math.floor((1 - f.hp / f.maxHp) * phases));
    if (now > f.phase) {
      f.phase = now;
      f.fire = 1.5;
      f.tell = 0;
      this.spin = 0;
      this.clearShots(f.x, f.y, 2000);
      this.fx.ring(f.x, f.y, 300, b?.accentHex ?? '#f43f5e', 0.6);
      this.fx.shake = 16;
      this.banner.show(now === phases ? 'It is furious' : 'The armour cracks', b?.attackPatterns[now - 1] ?? '', '#fda4af', 1.3);
      soundEngine.playGrowl();
    }
    if (this.spin > 0) {
      // Two arms of a turning spiral
      this.spin -= dt;
      if (Math.floor((this.spin + dt) / 0.11) !== Math.floor(this.spin / 0.11)) {
        for (const o of [0, Math.PI]) this.enemyShot(f.x - 40, f.y, f.age * 2.1 + o, shotSpeed * 0.72);
      }
      return;
    }
    if (f.tell > 0) {
      f.tell -= dt;
      if (f.tell > 0) return;
      const kind = this.bossStep % (2 + f.phase);
      this.bossStep += 1;
      const from = { x: f.x - 90, y: f.y + 10 };
      const a = this.angleTo(from);
      soundEngine.playGunshot('cannon');
      this.fx.muzzle(from.x, from.y, Math.PI, '#fda4af', 1.6);
      if (kind === 0) {
        const n = 5 + f.phase + (level > 15 ? 2 : 0);
        for (let i = 0; i < n; i++) this.enemyShot(from.x, from.y, a + (i - (n - 1) / 2) * 0.17);
      } else if (kind === 1) {
        for (const s of [-1, 1]) for (let i = 0; i < 4; i++) this.enemyShot(f.x - 90, f.y + s * 90, Math.PI, shotSpeed * (0.75 + i * 0.2), 9);
      } else if (kind === 2) {
        for (let i = 0; i < 18; i++) this.enemyShot(f.x, f.y, (i / 18) * Math.PI * 2 + f.age, shotSpeed * 0.7, 9);
      } else if (kind === 3) this.spin = 2.2;
      else for (let i = 0; i < 2 + (level > 20 ? 1 : 0); i++) this.addFoe('ram', f.x - 40, 180 + i * 170, i);
      f.fire = Math.max(0.9, fireEvery * 0.85 - f.phase * 0.18);
    } else if (f.fire <= 0 && f.age > 2) f.tell = 0.6;
  }

  private stepShots(dt: number): void {
    for (const s of this.shots) {
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.x > VIEW_W + 60) s.life = 0;
      if (s.life <= 0) continue;
      for (const f of this.foes) {
        if (f.dead || s.hit.has(f) || Math.hypot(f.x - s.x, f.y - s.y) > f.r + s.r) continue;
        s.hit.add(f);
        this.hurtFoe(f, s.damage, s.x, s.y);
        if (!s.pierce) {
          s.life = 0;
          break;
        }
      }
      if (s.life <= 0) continue;
      for (const k of this.rocks) {
        if (k.hp <= 0 || s.hit.has(k) || Math.hypot(k.x - s.x, k.y - s.y) > k.r + s.r) continue;
        s.hit.add(k);
        k.hp -= s.damage;
        this.fx.impact(s.x, s.y, -1, '#bae6fd', 0.08);
        if (k.hp <= 0) this.breakRock(k);
        if (!s.pierce) {
          s.life = 0;
          break;
        }
      }
    }
    this.shots = this.shots.filter((s) => s.life > 0);
  }

  private hurtFoe(f: Foe, damage: number, x: number, y: number): void {
    if (f.dead) return;
    // Nothing off screen can be sniped
    if (f.x > VIEW_W + 30) return;
    f.hp -= damage;
    // Steady fire blinks the target instead of bleaching it
    if (f.flash < -0.14) f.flash = 0.05;
    this.hits += 1;
    this.charge = Math.min(100, this.charge + Math.min(1.4, damage * 0.022));
    const shake = this.fx.shake;
    this.fx.impact(x, y, -1, this.weapon.color, 0.08);
    this.fx.shake = shake;
    if (f.hp > 0) return;
    f.dead = true;
    this.kills += 1;
    this.chain += 1;
    this.chainT = 2.6;
    this.bestChain = Math.max(this.bestChain, this.chain);
    const worth = f.kind === 'boss' ? 2500 : FOE[f.kind].score;
    const mult = 1 + Math.min(4, Math.floor(this.chain / 5));
    this.score += worth * mult;
    this.charge = Math.min(100, this.charge + 2);
    this.fx.label(f.x, f.y - 24, mult > 1 ? `${worth} ×${mult}` : String(worth), mult > 2 ? '#fdba74' : '#fde047', 15 + mult * 2);
    if (this.chain % 10 === 0) {
      this.banner.show(`${this.chain} in a row`, '', '#fdba74', 0.9);
      soundEngine.playChain(Math.min(8, this.chain / 5));
    }
    this.fx.shards(f.x, f.y, this.theme.accentHex, f.kind === 'boss' ? 40 : 9, f.kind === 'boss' ? 620 : 280);
    this.fx.ring(f.x, f.y, f.r * 2.2, '#fde68a', 0.3);
    this.fx.shake = Math.max(shake, f.r > 40 ? 16 : 4);
    soundEngine.playExplosion();
    // Foes drop their coins once the hunt pays
    if (f.kind === 'carrier' || f.kind === 'bomber') for (let i = 0; i < (f.kind === 'carrier' ? 8 : 2); i++) this.coinsAt.push({ x: f.x + i * 24 - 20, y: clamp(f.y + Math.sin(i * 2) * 34, SKY_TOP, SKY_BOTTOM), got: false });
    if (f.kind === 'boss') {
      this.freeze = 0.14;
      this.clearShots(f.x, f.y, 2000);
      for (const o of this.foes) o.dead = true;
      this.fx.shake = 26;
      this.fx.ring(f.x, f.y, 420, '#ffffff', 0.7);
      this.end(true, `${this.level.boss?.name ?? 'Boss'} is down`);
    }
  }

  private breakRock(k: Rock): void {
    k.hp = 0;
    this.smashed += 1;
    this.score += k.mine ? 30 : 20;
    this.charge = Math.min(100, this.charge + 1);
    this.fx.shards(k.x, k.y, k.mine ? '#fda4af' : '#bfdbfe', 8, 260);
    if (k.mine) {
      this.fx.ring(k.x, k.y, 70, '#fb7185', 0.3);
      for (const f of this.targets()) if (f.kind !== 'boss' && Math.hypot(f.x - k.x, f.y - k.y) < 90) this.hurtFoe(f, 40, f.x, f.y);
      soundEngine.playExplosion();
    } else soundEngine.playIceShatter();
  }

  private stepThings(dt: number, move: number): void {
    for (const k of this.rocks) {
      k.x -= move * (k.mine ? 0.9 : 1.12);
      k.y += k.drift * dt;
      if (k.y < SKY_TOP - 10 || k.y > SKY_BOTTOM + 10) k.drift *= -1;
      k.spin += dt * (0.6 + (k.seed % 5) * 0.2);
      if (k.hp > 0 && Math.hypot(k.x - this.x, k.y - this.y) < k.r + 25) {
        if (this.guard > 0 || this.hurt(this.map.spec.foeDamage * (k.mine ? 1.6 : 1.1), k.x, k.y)) this.breakRock(k);
      }
    }
    this.rocks = this.rocks.filter((k) => k.hp > 0 && k.x > -80);

    for (const c of this.coinsAt) {
      c.x -= move;
      const dx = this.x - c.x;
      const dy = this.y - c.y;
      const d = Math.hypot(dx, dy);
      const reach = this.buffs.tractor > 0 ? 320 : 76;
      if (d < reach) {
        const pull = (this.buffs.tractor > 0 ? 760 : 380) * dt;
        c.x += (dx / (d || 1)) * pull;
        c.y += (dy / (d || 1)) * pull;
      }
      if (d < 46) {
        c.got = true;
        this.coins += 1;
        this.score += 20;
        this.charge = Math.min(100, this.charge + 0.8);
        soundEngine.playPickup('drop');
        this.fx.ring(c.x, c.y, 22, '#fde047', 0.2);
      }
    }
    this.coinsAt = this.coinsAt.filter((c) => !c.got && c.x > -40);

    for (const l of this.lasers) {
      l.x -= move;
      if (l.sway) l.y = clamp(l.homeY + Math.sin(this.time * 1.5) * l.sway, SKY_TOP + l.gap / 2 - 20, SKY_BOTTOM - l.gap / 2 + 20);
      if (!l.hit && Math.abs(l.x - this.x) < 34 && Math.abs(this.y + 6 - l.y) > l.gap / 2 - 18) l.hit = this.hurt(this.map.spec.foeDamage * 1.7, l.x, this.y);
    }
    this.lasers = this.lasers.filter((l) => l.x > -60);
    for (const g of this.wells) g.x -= move;
    this.wells = this.wells.filter((g) => g.x > -200);

    this.powers = this.powers.filter((p) => {
      p.x -= move * 0.85;
      if (Math.hypot(p.x - this.x, p.y - this.y) < 66) {
        this.collect(p.kind);
        return false;
      }
      return p.x > -60;
    });
    for (const g of this.picks) {
      g.x -= move;
      if (g.done || g.x > this.x + 20) continue;
      g.done = true;
      const pick = g.picks[this.y < 360 ? 0 : 1];
      const was = this.crew;
      this.crew = applyCrew(this.crew, pick);
      const up = this.crew >= was && pick.value > 0;
      this.banner.show(`Crew ${crewLabel(pick)}`, `${this.crew} flying with you`, up ? '#7dd3fc' : '#fda4af', 1);
      this.fx.ring(this.x, this.y, 120, up ? '#7dd3fc' : '#fb7185', 0.4);
      if (up) soundEngine.playPickup('gem');
      else soundEngine.playPunch(false);
    }
    this.picks = this.picks.filter((g) => g.x > -80);
  }

  private collect(kind: OrbitPower): void {
    const { name, gives, color, lasts } = POWER_UPS[kind];
    if (kind === 'drones') this.crew = applyCrew(this.crew, { op: 'add', value: 3 });
    else if (kind === 'bot') this.hp = Math.min(this.maxHp, this.hp + 40);
    else if (kind === 'nova') {
      this.clearShots(this.x, this.y, 1400);
      this.blast(this.x, this.y, 1400, 95);
      this.fx.ring(VIEW_W / 2, 360, 620, color, 0.6);
      this.fx.shake = 16;
      soundEngine.playExplosion();
    } else this.buffs[kind] = lasts;
    this.banner.show(name, gives, color, 1.3);
    this.fx.ring(this.x, this.y, 110, color, 0.4);
    soundEngine.playPickup('power');
  }

  private stepFoeShots(dt: number): void {
    for (const s of this.foeShots) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.x < -30 || s.x > VIEW_W + 60 || s.y < 40 || s.y > VIEW_H) s.dead = true;
      if (s.dead) continue;
      const d = Math.hypot(s.x - this.x - 6, (s.y - this.y - 4) * 1.25);
      if (d < s.r + 19) {
        if (this.guard > 0 || this.hurt(this.map.spec.foeDamage, s.x, s.y)) s.dead = true;
      } else if (d < s.r + 44 && !s.grazed && this.invuln <= 0) {
        s.grazed = true;
        this.score += 15;
        this.charge = Math.min(100, this.charge + 1.6);
        this.fx.label(this.x, this.y - 66, 'Close', '#a5f3fc', 14);
      }
    }
    this.foeShots = this.foeShots.filter((s) => !s.dead);
  }

  /** Returns false when the ship cannot be hit right now. */
  private hurt(damage: number, x: number, y: number): boolean {
    if (this.invuln > 0 || this.ending > 0 || this.calm) return false;
    if (this.buffs.field > 0) {
      this.buffs.field = 0;
      this.invuln = 0.9;
      this.fx.ring(this.x, this.y, 90, '#38bdf8');
      soundEngine.playIceShatter();
      return true;
    }
    this.hp = Math.max(0, this.hp - Math.round(damage * this.toughness * (1 + this.loops * 0.1)));
    this.invuln = 1.1;
    this.hurtT = 0.35;
    this.chain = 0;
    this.fx.impact((x + this.x) / 2, (y + this.y) / 2, 1, '#fda4af', 0.9);
    soundEngine.playHit();
    if (this.crew > 0) {
      const [wx, wy] = this.wingAt(this.crew - 1);
      this.crew -= 1;
      this.fx.shards(wx, wy, '#7dd3fc', 8, 220);
      this.fx.label(this.x, this.y - 70, 'Crew −1', '#fda4af', 16);
    }
    if (this.hp <= 0) {
      this.fx.shards(this.x, this.y, this.color, 26, 480);
      this.fx.ring(this.x, this.y, 180, '#fb923c', 0.6);
      this.fx.shake = 22;
      soundEngine.playExplosion();
      this.end(this.endless, 'Ship down');
    }
    return true;
  }

  /** The gate opens at the end of the flight, or once an unfinished goal is done. */
  private arrive(move: number): void {
    if (this.gateX !== null) {
      this.gateX -= move * 1.3;
      if (this.gateX < this.x + 20) this.end(true, 'Star gate reached');
      return;
    }
    if (this.boss || this.dist < this.lapEnd) return;
    if (this.goal === 'boss') {
      if (this.foes.length === 0 || this.dist > this.lapEnd + 900) this.callBoss();
      return;
    }
    if (this.endless || !this.goalMet) {
      // Another pass with everything a little tougher
      this.loops += 1;
      this.spawns = this.map.spawns.map((s) => ({ ...s, at: s.at + this.dist - 500 }));
      if (!this.endless) this.spawns = this.spawns.filter((s) => s.kind === 'coin' || s.kind === 'foe' || s.kind === 'rock');
      this.next = 0;
      this.lapEnd = this.dist + this.map.length;
      this.banner.show(this.endless ? `Wave ${this.loops + 1}` : 'Not done yet', this.goalText(), '#fde047', 1.5);
      return;
    }
    if (this.foes.length === 0 || this.dist > this.lapEnd + 700) this.gateX = VIEW_W + 160;
  }

  private end(won: boolean, headline: string): void {
    if (this.ending > 0 || this.result) return;
    this.won = won && this.hp > 0;
    this.headline = headline;
    this.ending = this.won ? 2 : 1.2;
    if (won) {
      this.score += 500 + Math.round(Math.max(0, this.timeLeft) * 6) + this.crew * 60;
      this.banner.show(headline, this.crew > 0 ? `${this.crew} crew home safe` : '', '#fde047', 2);
      soundEngine.playLap(true);
    } else this.banner.show(headline, '', '#fda4af', 1.3);
  }

  private finish(): void {
    this.result = {
      // An endless run always counts, however it ends
      won: this.endless || this.won,
      headline: this.headline,
      score: Math.round(this.score + this.dist / 30),
      coins: this.coins,
      gems: Math.floor(this.coins / 8),
      timeSec: Math.max(1, Math.round(this.time)),
      hpPct: Math.round((this.hp / this.maxHp) * 100),
      hits: this.hits,
      knockouts: this.kills,
      smashed: this.smashed,
      rank: 1,
      contenders: 1,
      statLabel: this.endless ? 'Waves' : 'Best chain',
      statValue: String(this.endless ? this.loops + 1 : this.bestChain),
    };
  }

  world: SideWorld | null = null;
  private ships: typeof Ships | null = null;
  private left = false;
  private readonly seatKey = {};

  async enter(front: HTMLCanvasElement): Promise<void> {
    const [side, ships] = await Promise.all([import('../solid/side'), import('../solid/ships')]);
    if (this.left) return;
    this.ships = ships;
    const L = 5400;
    this.world = new side.SideWorld(front, this.theme, { x0: -1700, x1: L + 3000, ground: () => 660, blocks: [{ x: -1700, w: L + 4700, y: 660 }], stands: [], loop: L, moon: true });
  }

  dispose(): void {
    this.left = true;
    this.world?.dispose();
    this.world = null;
  }

  /** Places one flying body; false when the painted one is needed. */
  private body<M extends { root: THREE.Object3D }>(ctx: CanvasRenderingContext2D, x: number, y: number, key: string, make: (s: typeof Ships) => M, move: (m: M) => void, flash = false, reach = 200): boolean {
    const { world, ships } = this;
    if (!world?.ok || !ships) return false;
    ctx.save();
    ctx.translate(x, y);
    world.figures.prop(ctx, key, () => make(ships), move, flash, reach);
    ctx.restore();
    return true;
  }

  hud(): StageHud {
    const { buffs } = this;
    const effects: StageHud['effects'] = [];
    for (const k of ['field', 'spread', 'tractor'] as const) if (buffs[k] > 0) effects.push({ kind: k, left: buffs[k], total: POWER_UPS[k].lasts });
    return {
      hp: this.hp, maxHp: this.maxHp, timeLeft: Math.max(0, this.timeLeft), score: Math.round(this.score), coins: this.coins,
      coinGoal: this.level.targetCollectibles, charge: this.charge, goal: this.goalText(),
      progress: this.boss ? 1 : clamp(1 - (this.lapEnd - this.dist) / this.map.length, 0, 1),
      place: `Crew ${this.crew}`,
      lap: this.chain > 2 ? `${this.chain} chain` : undefined,
      boss: this.boss && !this.boss.dead ? { name: this.level.boss?.name ?? 'Boss', hp: Math.ceil(Math.max(0, this.boss.hp)), maxHp: this.boss.maxHp } : undefined,
      effects,
      marks: this.map.spawns.filter((s) => s.kind === 'pick').map((s) => ({ at: s.at / this.map.length, color: '#7dd3fc' })),
    };
  }

  // --- drawing --------------------------------------------------------------

  draw(ctx: CanvasRenderingContext2D, t: number): void {
    const { theme } = this;
    ctx.save();
    if (this.fx.shake > 0) ctx.translate((Math.random() - 0.5) * this.fx.shake, (Math.random() - 0.5) * this.fx.shake);
    const solid = this.world?.ok ? this.world : null;
    if (solid) solid.draw(ctx, t, this.dist * 0.62);
    else drawSpace(ctx, theme, this.dist, t, this.rush > 0 || (this.ending > 0 && this.won) ? 1.4 : 0.15);
    if (this.gateX !== null) drawWarpGate(ctx, this.gateX, t, theme.accentHex);
    for (const g of this.wells) drawWell(ctx, g.x, g.y, t, theme.accentHex);
    for (const g of this.picks) if (!g.done) drawCrewGate(ctx, g.x, g.picks, t, 104, 616);
    for (const l of this.lasers) drawLaserWall(ctx, l.x, l.y, l.gap, t);
    for (const c of this.coinsAt) drawSpaceCoin(ctx, c.x, c.y, t);
    for (const p of this.powers) drawFloatingYeti(ctx, p.kind, p.x, p.y, t);
    for (const k of this.rocks) {
      const hot = theme.id === 'volcanic_vents';
      if (k.mine) {
        if (!this.body(ctx, k.x, k.y, 'mine', (s) => new s.Spiker(), (m) => m.set(t, Math.sin(t * 7 + k.x * 0.01) > 0))) drawSpaceMine(ctx, k.x, k.y, t);
      } else if (!this.body(ctx, k.x, k.y, `rock${Math.floor(k.seed) % 3}`, (s) => new s.Chunk((Math.floor(k.seed) % 3) + 1, hot), (m) => m.set(k.r, k.spin))) drawIceRock(ctx, k.x, k.y, k.r, k.spin, k.seed, theme.id === 'volcanic_vents');
    }
    if (this.vortex) drawWell(ctx, this.vortex.x, this.vortex.y, t * 2.4, this.color);

    for (const f of this.foes) {
      if (f.kind === 'boss') {
        const look = Math.floor((this.level.specLevel ?? 5) / 5) - 1;
        if (this.body(ctx, f.x, f.y, 'boss', (s) => new s.Dread(this.level.boss?.accentHex ?? '#f43f5e', look), (m) => m.set(t, f.phase, f.tell > 0 ? 1 - f.tell / 0.6 : 0), f.flash > 0, 320)) continue;
        drawBossShip(ctx, f.x, f.y, t, this.level.boss?.accentHex ?? '#f43f5e', Math.floor((this.level.specLevel ?? 5) / 5) - 1, f.phase, f.flash > 0, f.tell > 0 ? 1 - f.tell / 0.6 : 0);
        continue;
      }
      if (f.kind === 'sniper' && f.tell > 0) {
        ctx.strokeStyle = `rgba(251,113,133,${0.35 + (0.95 - f.tell) * 0.6})`;
        ctx.lineWidth = f.tell < 0.28 ? 5 : 2;
        ctx.beginPath();
        ctx.moveTo(f.x - 50, f.y);
        ctx.lineTo(f.x + Math.cos(f.aim) * 1500, f.y + Math.sin(f.aim) * 1500);
        ctx.stroke();
      }
      if (f.kind === 'ram' && f.tell > 0 && !f.charging) {
        ctx.fillStyle = `rgba(251,113,133,${0.08 + Math.min(0.2, f.tell * 0.2)})`;
        ctx.fillRect(0, f.y - 20, f.x, 40);
      }
      const { kind } = f;
      const tell = kind === 'sniper' || kind === 'ram' ? Math.max(0, f.tell) : 0;
      if (!this.body(ctx, f.x, f.y, `foe:${kind}`, (s) => new s.Raider(kind, theme.accentHex), (m) => m.set(t + f.phase, tell), f.flash > 0)) drawOrbitFoe(ctx, f.kind, f.x, f.y, t + f.phase, theme.accentHex, f.flash > 0, f.kind === 'sniper' || f.kind === 'ram' ? Math.max(0, f.tell) : 0);
      if (f.kind === 'carrier' || f.kind === 'bomber') {
        ctx.fillStyle = '#0b1220';
        ctx.fillRect(f.x - 36, f.y - f.r - 18, 72, 7);
        ctx.fillStyle = '#fb7185';
        ctx.fillRect(f.x - 35, f.y - f.r - 17, 70 * Math.max(0, f.hp / f.maxHp), 5);
      }
    }
    this.drawShots(ctx);
    for (let i = this.crew - 1; i >= 0; i--) {
      const [wx, wy] = this.wingAt(i);
      const at = wx + (this.ending > 0 && this.won ? this.x - (this.trail[0]?.[0] ?? this.x) : 0);
      const hue = i % 2 ? '#7dd3fc' : '#38bdf8';
      if (!this.body(ctx, at, wy, `wing${hue}`, (s) => new s.Drop(hue), (m) => m.set(t + i))) drawWingman(ctx, at, wy, t + i, i % 2 ? '#7dd3fc' : '#38bdf8');
    }
    this.drawPlayer(ctx, t);
    solid?.finish();
    if (this.wave) {
      const g = ctx.createLinearGradient(this.wave.x - 190, 0, this.wave.x, 0);
      g.addColorStop(0, 'rgba(125,211,252,0)');
      g.addColorStop(0.8, 'rgba(56,189,248,0.6)');
      g.addColorStop(1, 'rgba(240,249,255,0.95)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(this.wave.x - 190, 80);
      for (let y = 80; y <= 640; y += 20) ctx.lineTo(this.wave.x + Math.sin(y * 0.03 + t * 9) * 22 - Math.abs(y - 360) * 0.2, y);
      ctx.lineTo(this.wave.x - 190, 640);
      ctx.fill();
    }
    drawBolts(ctx, this.bolts, this.color);
    this.fx.draw(ctx);
    ctx.restore();
    if (this.level.signatureMechanic === 'night_visibility') drawNightVeil(ctx, this.x + 120, this.y, VIEW_W, VIEW_H, 0.6);
    if (this.hurtT > 0) {
      ctx.fillStyle = `rgba(244,63,94,${this.hurtT * 0.6})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    this.banner.draw(ctx);
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, t: number): void {
    if (this.hp <= 0) return;
    const blink = this.invuln > 0 && this.rush <= 0 && this.guard <= 0 && this.rollT <= 0 && Math.sin(t * 40) > 0.2 && this.ending <= 0;
    const look = { tilt: clamp(this.vy / 420, -1, 1), t, color: this.color, boost: this.vx > 120 || this.rush > 0, flash: false, hurt: this.hurtT > 0 };
    if (this.clones > 0) for (const s of [-1, 1]) drawShip(ctx, this.hero, { ...look, x: this.x - 34, y: this.y + s * 92, roll: 0, ghost: true });
    ctx.save();
    if (blink) ctx.globalAlpha = 0.45;
    const { hero } = this;
    const roll = this.rollT > 0 ? (1 - this.rollT / 0.5) * Math.PI * 2 : 0;
    const stood = blink ? Boolean(this.world?.ok) : this.body(ctx, this.x, this.y, 'hero', (s) => new s.HeroShip(this.color), (m) => m.set({
      x: 0, y: 0, facing: 1, pose: look.hurt ? 'hurt' : 'idle', animTime: t, scale: 0.78, isLofiYeti: true, characterId: hero.characterId, colorwayId: hero.colorwayId,
      customColors: hero.customColors, hatId: hero.hatId, scarfId: hero.scarfId, outfitId: hero.outfitId, hp: 1, maxHp: 1, hideNameplate: true, animKey: this.seatKey,
    }, look.tilt, roll, look.boost, t));
    if (!stood) drawShip(ctx, this.hero, { ...look, x: this.x, y: this.y, roll: this.rollT > 0 ? (1 - this.rollT / 0.5) * Math.PI * 2 : 0 });
    ctx.restore();
    const bubble = this.guard > 0 ? '#fde68a' : this.buffs.field > 0 ? '#38bdf8' : null;
    if (bubble) {
      ctx.lineWidth = 4 + Math.sin(t * 8) * 1.5;
      ctx.strokeStyle = bubble;
      ctx.fillStyle = this.guard > 0 ? 'rgba(253,230,138,0.18)' : 'rgba(56,189,248,0.16)';
      ctx.beginPath();
      ctx.ellipse(this.x + 6, this.y, 94, 70, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  private drawShots(ctx: CanvasRenderingContext2D): void {
    ctx.lineCap = 'round';
    for (const s of this.shots) {
      if (s.look === 'mega') {
        const g = ctx.createRadialGradient(s.x, s.y, 6, s.x, s.y, s.r * 1.4);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.4, '#fde047');
        g.addColorStop(1, 'rgba(251,146,60,0)');
        ctx.fillStyle = g;
        ctx.fillRect(s.x - s.r * 1.4, s.y - s.r * 1.4, s.r * 2.8, s.r * 2.8);
      } else if (s.look === 'wave') {
        // A flying crescent for heroes who carry a blade
        const a = Math.atan2(s.vy, s.vx);
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(a);
        ctx.globalAlpha = Math.min(1, s.life * 5);
        for (const [w, c] of [[9, s.color], [3.5, '#ffffff']] as const) {
          ctx.strokeStyle = c;
          ctx.lineWidth = w;
          ctx.beginPath();
          ctx.arc(-s.r * 0.7, 0, s.r * 1.35, -1.05, 1.05);
          ctx.stroke();
        }
        ctx.restore();
      } else if (s.look === 'bubble') {
        ctx.fillStyle = 'rgba(186,230,253,0.4)';
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        const m = Math.hypot(s.vx, s.vy) || 1;
        for (const [w, c, l] of [[s.r * 1.5, s.color, 30], [s.r * 0.7, '#ffffff', 20]] as const) {
          ctx.strokeStyle = c;
          ctx.lineWidth = w;
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(s.x - (s.vx / m) * l, s.y - (s.vy / m) * l);
          ctx.stroke();
        }
      }
    }
    // Foe fire is always red with a pale core, whatever the world's colours
    for (const s of this.foeShots) {
      for (const [r, c] of [[s.r + 5, 'rgba(244,63,94,0.35)'], [s.r, '#f43f5e'], [s.r * 0.5, '#fff1f2']] as const) {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}
