import type { CharacterId, LevelConfig, LevelThemeSpec, PowerUp2DKind } from '../types';
import type { BossView } from '../lib/bossShow';
import { EnderRun, getEnder, poseEnder, shotsToEnder } from '../lib/comboEnders';
import { FINISH_AT, type CutIn } from '../lib/finisher';
import { getCharacterStatMultipliers, getRosterCharacter, toRosterCharacterId } from '../data/characterRoster';
import { POWER_UPS } from '../data/powerUps';
import { getHeroWeapon, type GunWeapon } from '../data/weapons';
import { LEVEL_THEMES } from '../data/levelThemesAndVariety';
import { drawForeground, drawGust, drawLampPost, drawNightVeil, drawStageBackdrop, drawWeather, mixHex, withAlpha } from '../lib/stageBackdrops';
import { drawScenery, hash, worldSet, type SceneryKind } from '../lib/sceneryKit';
import { PLATFORMER, accelerateX, accelerateY, windGust } from '../lib/platformerPhysics';
import { soundEngine } from '../lib/sound';
import { StrikeFx } from '../lib/strikeFx';
import { drawPowerUpIcon, drawStickmanCharacter, type StickmanPose } from '../lib/stickmanRenderer';
import { drawBolts } from '../lib/weaponArt';
import { gearBoost } from '../data/journey';
import {
  Banner, VIEW_H, VIEW_W, clamp,
  type HeldInput, type StageButton, type StageEngine, type StageHero, type StageHud, type StageResult,
} from './engine';
import { buildQuestMap, getQuestSpec, type FoeKind, type Ledge, type PropKind, type QuestGoal, type QuestItemKind, type QuestMap, type QuestPower } from './questMaps';

const RUN = 335;
const REACH = 106;
const SHOT_DAMAGE = 19;
const MOVE_COST = 60;

type FoeType = FoeKind | 'boss';
type FoeState = 'idle' | 'chase' | 'tell' | 'attack' | 'rest' | 'stun' | 'dead';

interface Foe {
  type: FoeType;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  w: number;
  h: number;
  scale: number;
  state: FoeState;
  t: number;
  tell: number;
  move: number;
  grounded: boolean;
  flash: number;
  seal: boolean;
  struck: boolean;
  phase: number;
  run: number;
  key: object;
  /** Shots soaked by a raised shield. */
  worn?: number;
}

interface Shot { x: number; y: number; vx: number; vy: number; mine: boolean; damage: number; r: number; life: number; color: string; pierce: boolean; hit: Set<Foe>; ice?: boolean; heavy?: boolean }
interface Wave { x: number; y: number; dir: number; life: number; hit: boolean }
interface Meteor { x: number; y: number; wait: number; fall: number }
interface Platform extends Ledge { baseX: number; baseY: number; dx: number; dy: number; broken: number; id: number }

const BODY: Record<FoeType, { hp: number; w: number; h: number; scale: number }> = {
  wolf: { hp: 0.75, w: 62, h: 46, scale: 1 },
  sentry: { hp: 0.65, w: 44, h: 60, scale: 1 },
  warden: { hp: 1.5, w: 44, h: 92, scale: 1.05 },
  golem: { hp: 2.5, w: 84, h: 104, scale: 1 },
  stalker: { hp: 0.95, w: 40, h: 90, scale: 1 },
  guardian: { hp: 4.2, w: 96, h: 122, scale: 1.18 },
  boss: { hp: 1, w: 150, h: 190, scale: 1.85 },
};

const ITEM_NAMES: Record<QuestItemKind, string> = {
  firewood: 'Firewood', herb: 'Frost herb', timber: 'Timber', gear: 'Lamp gear', flint: 'Beacon flint',
};
const RUNE_COLORS = ['#f59e0b', '#22d3ee', '#fbbf24', '#c084fc', '#fb7185', '#4ade80', '#60a5fa'];

/** How far the Ember Lantern reaches. */
const LANTERN_REACH = 170;

export class FrostwellQuest implements StageEngine {
  result: StageResult | null = null;

  private readonly map: QuestMap;
  private readonly spec: ReturnType<typeof getQuestSpec>;
  private readonly theme: LevelThemeSpec;
  private readonly gravity: number;
  private readonly wind: number;
  private readonly dark: boolean;
  private readonly calm: boolean;
  private readonly endless: boolean;
  private readonly power: number;
  private readonly toughness: number;
  private readonly speed: number;
  private readonly color: string;
  private readonly fx = new StrikeFx();
  readonly banner = new Banner();
  private readonly platforms: Platform[];
  private readonly decor: { kind: SceneryKind; x: number; y: number; size: number; depth: number; flip: boolean }[] = [];
  private readonly goals: QuestGoal[];
  private foes: Foe[] = [];
  private shots: Shot[] = [];
  private waves: Wave[] = [];
  private meteors: Meteor[] = [];
  private boss: Foe | null = null;
  private goalAt = 0;
  private readonly bag: Partial<Record<QuestItemKind, number>> = {};
  private readonly items: (QuestMap['items'][number] & { got: boolean })[];
  private readonly coinsAt: (QuestMap['coins'][number] & { got: boolean })[];
  private readonly powersAt: (QuestMap['powers'][number] & { goneUntil: number })[];
  private readonly fires: (QuestMap['braziers'][number] & { litAt: number })[];
  private runeNext = 1;
  private mended = false;
  private mendAge = 0;
  private talked = new Set<string>();
  private speech: { x: number; y: number; name: string; text: string; age: number } | null = null;
  private cubFollows = false;
  private cub: { x: number; y: number; run: number; facing: 1 | -1; key: object } | null = null;
  private readonly trail: { x: number; y: number }[] = [];
  private sealedArena = false;

  private x: number;
  private y: number;
  private vx = 0;
  private vy = 0;
  private facing: 1 | -1 = 1;
  private grounded = true;
  private coyote = 0;
  private buffer = 0;
  private jumps = 0;
  private jumpHeld = false;
  private dropUntil = 0;
  private dashT = 0;
  private dashCd = 0;
  private invuln = 0;
  private hurtT = 0;
  private hp: number;
  private readonly maxHp: number;
  private pose: StickmanPose = 'idle';
  private act = 0;
  private actDur = 0;
  private combo = 0;
  private ender: EnderRun | null = null;
  private volley = 0;
  private volleyUntil = 0;
  private comboWindow = 0;
  private queued = false;
  private bladeLive = false;
  private bladeSwung = false;
  private readonly bladeHits = new Set<Foe>();
  private storm = 0;
  private stormTick = 0;
  private barrage = 0;
  private barrageTick = 0;
  /** Seconds left of each hero's own move. */
  private slam: 'no' | 'rise' | 'fall' = 'no';
  private guard = 0;
  private vortex = 0;
  private clones = 0;
  private cloneT = 0;
  private bolts: { pts: [number, number][]; left: number }[] = [];
  private readonly weapon: ReturnType<typeof getHeroWeapon>;
  private ammo = 0;
  private reload = 0;
  private gunCd = 0;
  private charge = 30;
  cutIn: CutIn | null = null;
  private shown = false;
  private stored: 'horn' | undefined;
  private emberTick = 0;
  private readonly buffs = { armor: 0, rune: 0, lantern: 0 };
  private runPhase = 0;
  private lastStep = 1;
  private squash = 0;
  private land = 0;
  private flash = 0;
  private readonly heroKey = {};
  private readonly cloneKeys = [{}, {}];
  private spawnAt: { x: number; y: number };
  private readonly savedAt = new Set<number>();
  private falls = 0;

  private time = 0;
  private timeLeft: number;
  private freeze = 0;
  private camX = 0;
  private camY = 0;
  private hits = 0;
  private kos = 0;
  private coins = 0;
  private score = 0;
  private wave = 0;
  private waveRest = 2.5;
  private ending = 0;
  private endWon = false;
  private headline = '';
  private warned = false;

  constructor(private readonly level: LevelConfig, private readonly hero: StageHero) {
    this.endless = level.kind === 'endless';
    this.calm = level.kind === 'bonus';
    this.charge += hero.bonusCharge ?? 0;
    this.weapon = getHeroWeapon(hero.characterId);
    if (this.weapon.kind === 'gun') this.ammo = this.weapon.mag;
    this.map = buildQuestMap(level.specLevel ?? 1);
    this.spec = getQuestSpec(level.specLevel ?? 1);
    this.theme = level.theme ?? (this.endless ? LEVEL_THEMES.monarch_citadel : LEVEL_THEMES.aurora_ridge);
    this.gravity = level.signatureMechanic === 'low_gravity_jumps' ? 0.62 : 1;
    this.wind = level.signatureMechanic === 'wind_gusts' ? level.windStrength ?? 0.6 : 0;
    this.dark = level.signatureMechanic === 'night_visibility';
    this.timeLeft = level.timeLimitSec;
    const stats = getCharacterStatMultipliers(hero.characterId);
    this.maxHp = Math.round(100 * stats.maxHpMult * gearBoost(hero.gear?.health));
    this.hp = this.maxHp;
    this.power = stats.powerMult * gearBoost(hero.gear?.power);
    this.toughness = stats.damageTakenMult;
    this.speed = RUN * stats.speedMult;
    this.color = getRosterCharacter(toRosterCharacterId(hero.characterId)).colors.accentHex;

    this.x = this.map.start.x;
    this.y = this.map.start.y;
    if (this.endless && this.map.arena) {
      this.x = (this.map.arena.x0 + this.map.arena.x1) / 2;
      this.y = this.map.arena.y;
      this.sealedArena = true;
    }
    this.spawnAt = { x: this.x, y: this.y };
    this.items = this.map.items.map((i) => ({ ...i, got: false }));
    this.coinsAt = this.map.coins.map((c) => ({ ...c, got: false }));
    if (this.calm) {
      // Bonus stages are the same map filled with coins and no danger
      for (const b of this.map.blocks) for (let i = 80; i < b.w - 60; i += 130) this.coinsAt.push({ x: b.x + i, y: b.y - 34, got: false });
    }
    this.powersAt = this.map.powers.map((p) => ({ ...p, goneUntil: -1 }));
    this.fires = this.map.braziers.map((b) => ({ ...b, litAt: -1 }));
    this.platforms = this.map.ledges.map((l, id) => ({ ...l, baseX: l.x, baseY: l.y, dx: 0, dy: 0, broken: 0, id }));
    this.dress();
    this.goals = this.calm || this.endless ? [{ kind: 'exit', label: this.calm ? 'Grab coins, then reach the flag' : 'Hold the arena' }] : this.map.goals;
    if (this.map.cub && !this.calm && !this.endless) this.cub = { ...this.map.cub, run: 0, facing: -1, key: {} };
    if (!this.calm && !this.endless) for (const f of this.map.foes) this.spawn(f.kind, f.x, f.y, Boolean(f.seal));
    this.camX = clamp(this.x - VIEW_W * 0.4, -300, this.map.length - VIEW_W);
    this.camY = this.y - 470;
    this.banner.show(this.goalText(), this.calm ? '' : this.spec.twist, this.theme.accentHex, 2.6);
  }

  private spawn(type: FoeType, x: number, y: number, seal = false, extraHp = 1): Foe {
    const body = BODY[type];
    const hp = Math.round((type === 'boss' ? this.level.boss?.maxHp ?? 420 : this.spec.foeHp * body.hp) * extraHp * (this.level.kind === 'daily' ? 1.1 : 1));
    const foe: Foe = {
      type, x, y: type === 'sentry' ? y - 74 : y, homeX: x, homeY: y, vx: 0, vy: 0, facing: -1, hp, maxHp: hp,
      w: body.w, h: body.h, scale: body.scale, state: 'idle', t: Math.random(), tell: 0, move: 0,
      grounded: true, flash: 0, seal, struck: false, phase: 1, run: 0, key: {},
    };
    this.foes.push(foe);
    return foe;
  }

  // --- goals ----------------------------------------------------------------

  private get goal(): QuestGoal | undefined {
    return this.goals[this.goalAt];
  }

  private lit(): number {
    const g = this.goal;
    const burn = g?.kind === 'light' ? g.burnSec : undefined;
    return this.fires.filter((f) => f.litAt >= 0 && (!burn || this.time - f.litAt < burn)).length;
  }

  private goalText(): string {
    const g = this.goal;
    if (!g) return '';
    if (this.endless) return `Wave ${Math.max(1, this.wave)}`;
    if (g.kind === 'collect') return `${g.label} ${Math.min(g.count, this.bag[g.item] ?? 0)}/${g.count}`;
    if (g.kind === 'light' && g.count > 1) return `${g.label} ${Math.min(g.count, this.lit())}/${g.count}`;
    if (g.kind === 'slay') return `${g.label} · ${this.foes.filter((f) => f.seal && f.state !== 'dead').length} left`;
    if (g.kind === 'rescue') return g.label;
    return g.label;
  }

  private checkGoals(): void {
    const g = this.goal;
    if (!g || this.ending > 0) return;
    let done = false;
    if (g.kind === 'talk') {
      // Villagers call out as the hero passes, so nobody runs by the quest
      const n = this.map.npcs.find((q) => q.id === g.npc);
      if (n && !this.talked.has(n.id) && Math.abs(this.x - n.x) < 110 && Math.abs(this.y - n.y) < 260) this.talk(n);
      done = this.talked.has(g.npc);
    }
    else if (g.kind === 'collect') done = (this.bag[g.item] ?? 0) >= g.count;
    else if (g.kind === 'light') done = this.lit() >= g.count;
    else if (g.kind === 'mend') done = this.mended;
    else if (g.kind === 'rescue') done = this.cubFollows;
    else if (g.kind === 'slay') done = !this.foes.some((f) => f.seal && f.state !== 'dead');
    else if (g.kind === 'boss') done = this.boss?.state === 'dead';
    else if (g.kind === 'exit') {
      const cubHome = !this.cubFollows || !this.cub || Math.hypot(this.cub.x - this.map.exit.x, this.cub.y - this.map.exit.y) < 260;
      done = !this.endless && Math.abs(this.x - this.map.exit.x) < 46 && Math.abs(this.y - this.map.exit.y) < 90 && cubHome;
    }
    if (!done) return;
    this.goalAt += 1;
    this.score += 250;
    if (!this.goal) {
      this.end(true, 'Quest complete');
      return;
    }
    soundEngine.playWellRitual();
    this.banner.show('Objective complete', this.goalText(), '#4ade80', 2);
  }

  // --- input ----------------------------------------------------------------

  press(button: StageButton): void {
    if (this.ending > 0 || this.result) return;
    if (button === 'jump') this.buffer = 0.12;
    else if (button === 'attack') {
      if (this.act > this.actDur * 0.4 && this.pose.startsWith('slash')) this.queued = true;
      else this.attack();
    }
    else if (button === 'dash') this.dash();
    else if (button === 'special') this.startMove();
    else if (button === 'interact') this.near()?.use();
    else if (button === 'powerup') this.useStored();
  }

  release(button: StageButton): void {
    if (button === 'jump' && this.jumpHeld) {
      this.jumpHeld = false;
      if (this.vy < -180) this.vy *= PLATFORMER.jumpReleaseMult;
    }
  }

  private jump(): void {
    const first = this.grounded || this.coyote > 0;
    if (!first && this.jumps <= 0) return;
    this.vy = -(first ? PLATFORMER.jumpSpeed : PLATFORMER.airJumpSpeed);
    this.jumps = first ? 1 : 0;
    this.grounded = false;
    this.coyote = 0;
    this.buffer = 0;
    this.jumpHeld = true;
    this.squash = -0.18;
    soundEngine.playDash();
    this.fx.dust(this.x, this.y, first ? 6 : 10, this.theme.particleHex);
  }

  private dash(): void {
    if (this.dashCd > 0) return;
    this.dashT = 0.2;
    this.dashCd = 0.62;
    this.invuln = Math.max(this.invuln, 0.28);
    this.act = 0;
    this.vx = this.facing * 760;
    this.vy = Math.min(this.vy, 0);
    soundEngine.playDash();
    this.fx.dust(this.x, this.y - 8, 10, this.theme.particleHex, -this.facing * 120);
  }

  private attack(): void {
    if (this.weapon.kind === 'gun') this.shoot(this.weapon);
    else this.swing();
  }

  private swing(): void {
    if (this.weapon.kind !== 'blade' || this.ender) return;
    if (this.hurtT > 0 || this.dashT > 0 || (this.act > 0.05 && this.pose.startsWith('slash'))) return;
    if (this.comboWindow > 0 && this.combo === 3) {
      this.startEnder();
      return;
    }
    this.combo = this.comboWindow > 0 ? (this.combo % 3) + 1 : 1;
    this.pose = (['slash1', 'slash2', 'slash3'] as const)[this.combo - 1];
    this.act = this.actDur = [0.27, 0.27, 0.4][this.combo - 1] * this.weapon.tempo;
    this.comboWindow = this.actDur + 0.32;
    this.queued = false;
    this.bladeLive = true;
    this.bladeSwung = false;
    this.bladeHits.clear();
    // Step into the blow; in the air it holds you up for a beat
    if (this.grounded) this.vx = this.facing * (this.combo === 3 ? 330 : 210);
    else this.vy = Math.min(this.vy, -60);
    soundEngine.playSlash(this.combo);
  }

  /** The fourth blow, or the last shot of a volley, belongs to the hero. */
  private startEnder(): void {
    const move = getEnder(this.hero.characterId);
    this.ender = new EnderRun(move);
    this.act = this.actDur = move.dur;
    this.combo = 0;
    this.comboWindow = 0;
    this.volley = 0;
    this.queued = false;
    this.bladeLive = false;
    this.invuln = Math.max(this.invuln, move.dur * 0.75);
    if (move.lift(0.2) > 0) soundEngine.playDash();
    soundEngine.playSlash(3);
  }

  private runEnder(dt: number): void {
    const run = this.ender;
    if (!run) return;
    if (this.hurtT > 0 || this.dashT > 0 || this.hp <= 0) {
      this.ender = null;
      this.act = 0;
      return;
    }
    const hit = run.step(dt);
    this.vx = this.facing * run.move.push(run.u);
    this.vy = Math.min(this.vy, this.grounded ? 0 : 60);
    [this.pose] = run.move.pose(run.u);
    this.act = Math.max(0.01, this.actDur - run.t);
    if (hit) {
      const { color } = this.weapon;
      this.bladeHits.clear();
      this.sweep(hit.reach, 46 * hit.power * (this.weapon.kind === 'blade' ? this.weapon.damage : 1), hit.last, this.facing, hit.around);
      if (hit.last) {
        this.fx.ender(run.move, this.x, this.y, this.facing, color);
        this.fx.label(this.x, this.y - 150, run.move.name, color, 24);
        this.fx.shake = Math.max(this.fx.shake, 12);
        soundEngine.playSlam();
      } else {
        this.fx.slash(this.x, this.y - 56, this.facing, 4, color, hit.reach * 0.9, () => [this.x, this.y - 56]);
        soundEngine.playSlash(2);
      }
    }
    if (run.done) {
      this.ender = null;
      this.act = 0;
    }
  }

  private shoot(gun: GunWeapon): void {
    if (this.ender || this.gunCd > 0 || this.hurtT > 0 || this.dashT > 0 || this.reload > 0 || this.storm > 0) return;
    this.volley = this.time < this.volleyUntil ? this.volley + 1 : 1;
    this.volleyUntil = this.time + gun.cooldown + 1.1;
    if (this.volley > shotsToEnder(gun.cooldown)) {
      this.startEnder();
      return;
    }
    this.ammo -= 1;
    this.gunCd = gun.cooldown;
    this.pose = 'shoot';
    this.act = this.actDur = clamp(gun.cooldown, 0.2, 0.34);
    const aim = this.facing > 0 ? 0 : Math.PI;
    const extra = this.buffs.rune > 0 ? 2 : 0;
    const count = gun.count + extra;
    const spread = extra ? Math.max(0.16, gun.spread) : gun.spread;
    for (let i = 0; i < count; i++) {
      const off = (i - (count - 1) / 2) * spread;
      this.fire(aim + off, SHOT_DAMAGE * gun.damage * (extra && gun.count === 1 && off !== 0 ? 0.6 : 1), gun.color, gun);
    }
    if (this.grounded) this.vx -= this.facing * (gun.heavy ? 170 : 46);
    if (gun.heavy) this.fx.shake = Math.max(this.fx.shake, 6);
    soundEngine.playGunshot(gun.sound);
    if (this.ammo < 1) this.reload = 0.85;
  }

  private fire(angle: number, damage: number, color: string, gun?: GunWeapon): void {
    const mx = this.x + this.facing * 54;
    const my = this.y - 74;
    const speed = gun?.speed ?? 1050;
    this.shots.push({
      x: mx, y: my, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, mine: true,
      damage: damage * this.power, r: gun?.radius ?? 20, life: gun?.life ?? 0.75, color,
      pierce: gun?.pierce ?? true, heavy: gun?.heavy ?? true, hit: new Set(),
    });
    this.fx.muzzle(mx, my, angle, color, gun && !gun.heavy ? 1 : 1.9);
  }

  /** Each hero has one move of their own. */
  private startMove(): void {
    if (this.cutIn || this.ending > 0) return;
    if (this.bossView()?.low) {
      this.cutIn = { full: true, kill: true };
      return;
    }
    if (this.storm > 0 || this.barrage > 0 || this.slam !== 'no' || this.vortex > 0) return;
    if (this.charge < MOVE_COST) {
      this.banner.show('Move charging', `${Math.floor(this.charge)}% of ${MOVE_COST}%`, '#cbd5e1', 0.8);
      return;
    }
    this.charge -= MOVE_COST;
    // The first one of a run is the whole show, later ones stay quick
    this.cutIn = { full: !this.shown, kill: false };
    this.shown = true;
  }

  finishMove({ full, kill }: CutIn): void {
    this.cutIn = null;
    if (kill) {
      if (!this.bossView()?.low) return;
      const b = this.boss!;
      b.hp = 0;
      this.kill(b, b.x >= this.x ? 1 : -1);
      return;
    }
    if (full) {
      this.shots = this.shots.filter((q) => q.mine);
      this.blast(560, 60, 420, 1);
    }
    this.runMove();
  }

  private runMove(): void {
    const { special } = getRosterCharacter(toRosterCharacterId(this.hero.characterId)).abilities;
    this.banner.show(special.name, '', this.color, 0.9);
    this.invuln = Math.max(this.invuln, 0.5);
    soundEngine.playSlam();
    switch (special.specialId) {
      case 'flurry_rush':
        this.storm = 0.85;
        this.stormTick = 0;
        this.invuln = Math.max(this.invuln, 1.05);
        break;
      case 'tusk_slam':
        this.slam = 'rise';
        this.vy = -560;
        this.grounded = false;
        this.invuln = Math.max(this.invuln, 1.3);
        break;
      case 'split_signature':
        this.clones = 2;
        this.cloneT = 7;
        this.fx.ring(this.x, this.y - 55, 110, this.color);
        break;
      case 'tidal_wave':
        this.hp = Math.min(this.maxHp, this.hp + 28);
        this.shots = this.shots.filter((q) => q.mine);
        this.blast(340, 42, 620, 0.9);
        this.fx.ring(this.x, this.y - 40, 340, '#38bdf8', 0.6);
        this.fx.label(this.x, this.y - 130, '+28', '#4ade80', 22);
        break;
      case 'shell_guard':
        this.guard = 3.5;
        this.fx.ring(this.x, this.y - 55, 90, this.color);
        break;
      case 'liquidity_burst':
        this.vortex = 0.6;
        this.invuln = Math.max(this.invuln, 0.9);
        break;
      case 'bubble_barrage':
        this.barrage = 14;
        this.barrageTick = 0;
        break;
      default:
        this.chain();
    }
  }

  /** Hits everything around the hero at once. */
  private blast(radius: number, damage: number, push: number, stun: number): void {
    for (const f of [...this.foes]) {
      if (f.state === 'dead' || Math.hypot(f.x - this.x, f.y - f.h / 2 - (this.y - 50)) > radius + f.w / 2) continue;
      const dir = f.x >= this.x ? 1 : -1;
      this.wound(f, damage, dir, true, true);
      if (f.hp <= 0 || f.type === 'golem' || f.type === 'guardian' || f.type === 'boss') continue;
      f.vx = dir * push;
      f.state = 'stun';
      f.t = stun;
    }
    this.fx.shake = Math.max(this.fx.shake, 12);
  }

  /** Lightning that hops from foe to foe. */
  private chain(): void {
    const pts: [number, number][] = [[this.x + this.facing * 40, this.y - 70]];
    const done = new Set<Foe>();
    while (done.size < 5) {
      const [cx, cy] = pts[pts.length - 1];
      let next: Foe | null = null;
      let best = 430;
      for (const f of this.foes) {
        const d = Math.hypot(f.x - cx, f.y - f.h / 2 - cy);
        if (f.state !== 'dead' && !done.has(f) && d < best) [next, best] = [f, d];
      }
      if (!next) break;
      done.add(next);
      pts.push([next.x, next.y - next.h / 2]);
      this.wound(next, 62, next.x >= this.x ? 1 : -1, true, true);
    }
    if (pts.length === 1) pts.push([this.x + this.facing * 380, this.y - 70]);
    this.bolts.push({ pts, left: 0.4 });
    this.pose = 'shoot';
    this.act = this.actDur = 0.4;
  }

  private stepMove(dt: number): void {
    this.guard = Math.max(0, this.guard - dt);
    this.cloneT = Math.max(0, this.cloneT - dt);
    if (this.cloneT === 0) this.clones = 0;
    this.bolts = this.bolts.filter((b) => (b.left -= dt) > 0);
    if (this.slam === 'rise' && this.vy > -120) {
      this.slam = 'fall';
      this.vy = 1100;
    } else if (this.slam === 'fall' && this.grounded) {
      this.slam = 'no';
      this.blast(280, 78, 460, 1.4);
      this.fx.ring(this.x, this.y - 6, 280, this.color, 0.5);
      this.fx.shards(this.x, this.y, '#e0f2fe', 22, 420);
      soundEngine.playExplosion();
    }
    if (this.vortex > 0) {
      this.vortex -= dt;
      for (const f of this.foes) {
        if (f.state === 'dead' || f.type === 'boss' || f.type === 'guardian' || Math.abs(f.x - this.x) > 420 || Math.abs(f.y - this.y) > 220) continue;
        f.x += (this.x + this.facing * 70 - f.x) * Math.min(1, dt * 5);
      }
      if (Math.random() < dt * 40) this.fx.ring(this.x + this.facing * 70, this.y - 50, 60 + Math.random() * 160, this.color, 0.25);
      if (this.vortex <= 0) {
        this.blast(250, 88, 420, 0.8);
        this.fx.ring(this.x, this.y - 50, 250, '#34d399', 0.5);
        soundEngine.playExplosion();
      }
    }
  }

  private useStored(): void {
    if (this.stored !== 'horn') return;
    this.stored = undefined;
    // Everyone in earshot is thrown back and left open, raised shields included
    for (const f of [...this.foes]) {
      if (f.state === 'dead' || Math.abs(f.x - this.x) > 520 || Math.abs(f.y - this.y) > 260) continue;
      this.wound(f, 46, f.x >= this.x ? 1 : -1, true, false, true);
    }
    for (const r of [180, 340, 520]) this.fx.ring(this.x, this.y - 60, r, POWER_UPS.horn.color, 0.5);
    this.fx.shake = 12;
    soundEngine.playExplosion();
    this.banner.show(POWER_UPS.horn.name, '', POWER_UPS.horn.color, 0.9);
  }

  /** The Ember Lantern singes whoever steps into its light. */
  private stepLantern(dt: number): void {
    if (this.buffs.lantern <= 0) return;
    this.emberTick -= dt;
    if (this.emberTick > 0) return;
    this.emberTick = 0.55;
    for (const f of [...this.foes]) {
      if (f.state === 'dead' || Math.hypot(f.x - this.x, f.y - this.y) > LANTERN_REACH) continue;
      this.wound(f, 11, f.x >= this.x ? 1 : -1, false, false, true);
      this.fx.shards(f.x, f.y - 50, '#fb923c', 6, 180);
    }
  }

  /** Closest thing that answers to E, with the line shown above it. */
  private near(): { label: string; use: () => void } | null {
    const close = (x: number, y: number, r = 78) => Math.abs(this.x - x) < r && Math.abs(this.y - y) < 80;
    const g = this.goal;
    if (this.calm || this.endless) return null;
    if (this.cub && !this.cubFollows && close(this.cub.x, this.cub.y)) {
      return {
        label: 'Call Pip',
        use: () => {
          this.cubFollows = true;
          this.trail.length = 0;
          this.say(this.cub!.x, this.cub!.y - 70, 'Pip', 'You came! I will stay right behind you.');
          soundEngine.playEmote('dance');
        },
      };
    }
    if (g?.kind === 'mend' && this.map.bridge && !this.mended && close(this.map.bridge.postX, this.map.bridge.y, 90)) {
      return {
        label: 'Mend bridge',
        use: () => {
          this.mended = true;
          this.fx.shards(this.map.bridge!.postX + 80, this.map.bridge!.y - 20, '#b45309', 16, 260);
          soundEngine.playPunch(true);
          soundEngine.playWellRitual();
        },
      };
    }
    if (g?.kind === 'light') {
      const f = this.fires.find((b) => close(b.x, b.y) && !(b.litAt >= 0 && (!g.burnSec || this.time - b.litAt < g.burnSec)));
      if (f) return { label: 'Light', use: () => this.light(f, Boolean(g.ordered)) };
    }
    const n = this.map.npcs.find((q) => close(q.x, q.y, 90));
    if (n) return { label: 'Talk', use: () => this.talk(n) };
    return null;
  }

  private talk(n: (typeof this.map.npcs)[number]): void {
    this.talked.add(n.id);
    this.say(n.x, n.y - 128, n.name, n.line);
    soundEngine.playEmote('wave');
  }

  private light(f: (typeof this.fires)[number], ordered: boolean): void {
    if (ordered && f.order !== this.runeNext) {
      for (const b of this.fires) b.litAt = -1;
      this.runeNext = 1;
      this.banner.show('Wrong rune', 'The echoes start again from one', '#fda4af', 1.6);
      soundEngine.playIceShatter();
      this.fx.ring(f.x, f.y - 40, 90, '#fb7185');
      return;
    }
    f.litAt = this.time;
    if (ordered) this.runeNext += 1;
    this.score += 120;
    this.charge = Math.min(100, this.charge + 15);
    this.fx.shards(f.x, f.y - 50, RUNE_COLORS[ordered ? f.order : 0], 14, 260);
    this.fx.ring(f.x, f.y - 50, 100, RUNE_COLORS[ordered ? f.order : 0]);
    soundEngine.playFire();
  }

  private say(x: number, y: number, name: string, text: string): void {
    this.speech = { x, y, name, text, age: 0 };
  }

  private foeNear(range: number): Foe | null {
    let best: Foe | null = null;
    let d = range;
    for (const f of this.foes) {
      const q = Math.hypot(f.x - this.x, f.y - this.y);
      if (f.state !== 'dead' && q < d) {
        d = q;
        best = f;
      }
    }
    return best;
  }

  bossView(): BossView | null {
    const f = this.boss;
    const b = this.level.boss;
    if (!f || !b) return null;
    const x = f.x - this.camX;
    return {
      x, y: f.y - 105 - this.camY, r: 95, name: b.name, title: b.title, accentHex: b.accentHex, dead: f.state === 'dead', low: f.state !== 'dead' && f.hp <= f.maxHp * FINISH_AT && Math.abs(f.x - this.x) < 900, marked: true,
      ready: x > 90 && x < VIEW_W - 90, tell: f.state === 'tell' ? 1 - f.t / Math.max(0.01, f.tell) : 0,
    };
  }

  // --- simulation -----------------------------------------------------------

  step(dt: number, held: HeldInput): void {
    if (this.result) return;
    this.fx.update(dt);
    this.banner.update(dt);
    if (this.freeze > 0) {
      this.freeze -= dt;
      return;
    }
    this.time += dt;
    if (this.ending > 0) {
      this.ending -= dt;
      if (this.ending <= 0) {
        this.finish();
        return;
      }
    } else {
      this.timeLeft -= dt;
      if (this.timeLeft < 15 && !this.warned) {
        this.warned = true;
        this.banner.show('15 seconds left', '', '#fda4af', 1.2);
        soundEngine.playBell(1);
      }
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        this.end(this.calm, this.calm ? 'Vault closed' : 'Out of time');
      }
    }
    for (const k of Object.keys(this.buffs) as (keyof typeof this.buffs)[]) this.buffs[k] = Math.max(0, this.buffs[k] - dt);
    this.charge = Math.min(100, this.charge + dt * 1.6);
    if (this.speech && (this.speech.age += dt) > 4.6) this.speech = null;
    if (this.mended) this.mendAge += dt;

    this.movePlatforms(dt);
    this.stepHero(dt, this.ending > 0 ? { left: false, right: false, up: false, down: false, attack: false } : held);
    const foeDt = dt;
    this.stepLantern(dt);
    for (const f of this.foes) this.stepFoe(f, foeDt);
    this.foes = this.foes.filter((f) => f.state !== 'dead' || f.t < 0.9 || f.type === 'boss');
    this.stepShots(dt, foeDt);
    this.stepDanger(foeDt);
    this.pickUp(dt);
    this.stepCub(dt);
    this.runArena(dt);
    this.checkGoals();
    this.moveCamera(dt);
  }

  private solids(): { x: number; w: number; y: number }[] {
    const { bridge } = this.map;
    return bridge && this.mended ? [...this.map.blocks, bridge] : this.map.blocks;
  }

  private movePlatforms(dt: number): void {
    for (const p of this.platforms) {
      const px = p.x;
      const py = p.y;
      const phase = this.time * 1.25 + p.id * 1.3;
      p.x = p.baseX + (p.sway ? Math.sin(phase) * p.sway : 0);
      p.y = p.baseY + (p.lift ? Math.sin(phase) * p.lift : 0);
      p.dx = p.x - px;
      p.dy = p.y - py;
      if (p.broken > 0) {
        p.broken += dt;
        if (p.broken > 0.75) p.y += (p.broken - 0.75) ** 2 * 1400;
        if (p.broken > 4.5) p.broken = 0;
      }
    }
  }

  /** Highest floor crossed while falling from `from` to `to`. */
  private floorUnder(x: number, half: number, from: number, to: number, drop = false): { y: number; ledge: Platform | null } | null {
    let best: { y: number; ledge: Platform | null } | null = null;
    for (const b of this.solids()) {
      if (x + half > b.x && x - half < b.x + b.w && from <= b.y + 14 && to >= b.y && (!best || b.y < best.y)) best = { y: b.y, ledge: null };
    }
    if (drop) return best;
    for (const p of this.platforms) {
      if (p.broken > 0.75) continue;
      if (x + half > p.x && x - half < p.x + p.w && from <= p.y + 9 + Math.abs(p.dy) && to >= p.y && (!best || p.y < best.y)) best = { y: p.y, ledge: p };
    }
    return best;
  }

  /** Cliff faces stop feet; shallow steps are walked up. */
  private blockWalls(x: number, nx: number, y: number, half: number): number {
    for (const b of this.solids()) {
      if (y <= b.y + 13) continue;
      if (nx + half > b.x && x + half <= b.x + 2) return b.x - half;
      if (nx - half < b.x + b.w && x - half >= b.x + b.w - 2) return b.x + b.w + half;
    }
    return nx;
  }

  private stepHero(dt: number, held: HeldInput): void {
    for (const k of ['invuln', 'hurtT', 'dashCd', 'dashT', 'gunCd', 'comboWindow', 'flash', 'buffer', 'coyote', 'land', 'act'] as const) {
      this[k] = Math.max(0, this[k] - dt);
    }
    this.squash *= Math.exp(-10 * dt);
    if (this.reload > 0) {
      this.reload -= dt;
      if (this.reload <= 0) {
        this.reload = 0;
        if (this.weapon.kind === 'gun') this.ammo = this.weapon.mag;
        soundEngine.playPinTick(2);
      }
    }
    if (held.attack || (held.auto && (this.weapon.kind === 'gun' || this.foeNear(170) !== null))) this.attack();
    if (this.act === 0 && this.queued) this.swing();

    const dir = (held.right ? 1 : 0) - (held.left ? 1 : 0);
    const committed = this.act > 0 && (this.ender !== null || this.pose.startsWith('slash'));
    if (dir && !committed && this.dashT === 0 && this.storm <= 0) this.facing = dir > 0 ? 1 : -1;

    const surface = this.grounded ? this.floorUnder(this.x, 12, this.y - 4, this.y + 4) : null;
    const icy = this.level.signatureMechanic === 'thin_ice' || Boolean(surface?.ledge?.ice);
    const gust = this.wind ? windGust(this.time) * this.wind : 0;
    if (this.storm > 0) this.runStorm(dt);
    else if (this.dashT > 0) this.vx = this.facing * 760 * (0.45 + (this.dashT / 0.2) * 0.55);
    else {
      const top = this.speed;
      const target = this.hurtT > 0 ? this.vx : committed && this.grounded ? 0 : dir * top;
      this.vx = accelerateX(this.vx, target, dt, { grounded: this.grounded, accel: 2700, friction: committed ? 1500 : 2500, airControl: 1, grip: icy ? 0.3 : 1 });
      this.vx += gust * (this.grounded ? 190 : 420) * dt;
    }
    if (this.barrage > 0) this.runBarrage(dt);
    this.runEnder(dt);
    this.stepMove(dt);

    if (held.down && this.grounded && surface?.ledge) {
      this.dropUntil = this.time + 0.2;
      this.grounded = false;
    }
    if (this.buffer > 0) this.jump();

    if (this.dashT === 0 && this.storm <= 0) this.vy = accelerateY(this.vy, dt, this.gravity, held.down && !this.grounded);
    const wasGrounded = this.grounded;
    const fromY = this.y;
    let nx = this.x + this.vx * dt + (surface?.ledge && wasGrounded ? surface.ledge.dx : 0);
    nx = this.blockWalls(this.x, nx, this.y, 15);
    if (this.sealedArena && this.map.arena) nx = clamp(nx, this.map.arena.x0 + 24, this.map.arena.x1 - 24);
    nx = clamp(nx, -330, this.map.length - 30);
    if (Math.abs(nx - this.x - this.vx * dt) > 3 && !surface?.ledge) this.vx = 0;
    this.x = nx;
    this.y += this.vy * dt + (surface?.ledge && wasGrounded ? Math.max(0, surface.ledge.dy) : 0);
    this.grounded = false;
    if (this.vy >= 0) {
      const floor = this.floorUnder(this.x, 13, fromY, this.y + (wasGrounded ? 7 : 0), this.time < this.dropUntil);
      if (floor) {
        if (!wasGrounded && this.vy > 160) this.touchDown(floor.y);
        this.y = floor.y;
        this.vy = 0;
        this.grounded = true;
        this.jumps = 2;
        this.coyote = 0.1;
        if (floor.ledge?.crumbles && floor.ledge.broken === 0) {
          floor.ledge.broken = 0.001;
          soundEngine.playIceShatter();
          this.fx.shards(this.x, floor.y, '#bfdbfe', 6, 120);
        }
      }
    }
    if (this.y > this.map.topY + 2200 || this.y > this.lowest() + 420) this.fallOut();
    if (this.bladeLive) this.cut();
    this.pickPose(dir, dt);
    if (this.hp / this.maxHp < 0.25 && Math.random() < dt) this.fx.dust(this.x, this.y - 60, 1, 'rgba(251,113,133,0.6)');
  }

  private lowest(): number {
    let y = -Infinity;
    for (const b of this.map.blocks) if (b.x < this.x + 500 && b.x + b.w > this.x - 500) y = Math.max(y, b.y);
    return y === -Infinity ? 560 : y;
  }

  private touchDown(y: number): void {
    const force = clamp(this.vy / 760, 0.2, 1);
    this.squash = force * 0.24;
    this.land = 0.12 + force * 0.08;
    soundEngine.playLand(force, 'snow');
    this.fx.dust(this.x, y, Math.round(4 + force * 8), this.theme.particleHex);
    if (force > 0.7) this.fx.shake = Math.max(this.fx.shake, 4);
  }

  private pickPose(dir: number, dt: number): void {
    if (this.grounded && Math.abs(this.vx) > 25) {
      this.runPhase += (Math.abs(this.vx) / 118) * Math.PI * 2 * dt;
      const sign = Math.sin(this.runPhase) >= 0 ? 1 : -1;
      if (sign !== this.lastStep) {
        this.lastStep = sign;
        soundEngine.playFootstep(this.level.signatureMechanic === 'thin_ice' ? 'ice' : 'snow', Math.min(1.1, Math.abs(this.vx) / 340));
      }
    }
    if (this.storm > 0) this.pose = 'spin';
    else if (this.ending > 0 && this.endWon) this.pose = 'victory';
    else if (this.hp <= 0) this.pose = 'down';
    else if (this.hurtT > 0) this.pose = 'hurt';
    else if (this.dashT > 0) this.pose = 'slide';
    else if (this.act > 0) return;
    else if (!this.grounded) this.pose = this.vy < -90 ? 'jump' : this.vy < 110 ? 'apex' : 'fall';
    else if (this.land > 0 && Math.abs(this.vx) < 120) this.pose = 'land';
    else if (dir !== 0 && Math.sign(this.vx) !== dir && Math.abs(this.vx) > 130) this.pose = 'skid';
    else if (Math.abs(this.vx) > 25) this.pose = 'run';
    else this.pose = 'idle';
  }

  private cut(): void {
    const p = this.actDur ? 1 - this.act / this.actDur : 1;
    if (p < 0.2) return;
    if (this.weapon.kind !== 'blade') return;
    const frost = this.buffs.rune > 0;
    const twins = this.clones > 0;
    const reach = REACH * this.weapon.reach * (frost ? 1.3 : 1);
    const damage = [24, 27, 44][this.combo - 1] * this.weapon.damage * (frost ? 1.35 : 1) * (twins ? 1.35 : 1);
    this.sweep(reach + (twins ? 62 : 0), damage, this.combo === 3, this.facing, twins);
    if (!this.bladeSwung) {
      this.bladeSwung = true;
      const f = this.facing;
      this.fx.slash(this.x, this.y - 58, f, this.combo, frost ? '#38bdf8' : this.weapon.color, reach * 0.92, () => [this.x + f * 12, this.y - 58]);
      if (twins) for (const side of [-1, 1]) this.fx.slash(this.x + side * 62, this.y - 58, side, this.combo, '#e879f9', reach * 0.8);
      // The last cut carries on as a short wave, so blades can answer foes just out of reach
      if (this.combo === 3 || frost) {
        this.shots.push({
          x: this.x + f * 60, y: this.y - 58, vx: f * 720, vy: 0, mine: true, damage: (frost ? 28 : 16) * this.power, r: frost ? 26 : 18,
          life: frost ? 0.6 : 0.34, color: this.weapon.color, pierce: true, hit: new Set(this.bladeHits), ice: true,
        });
      }
    }
    if (p > 0.58) this.bladeLive = false;
  }

  /** Damages foes in front and bats incoming shots away. */
  private sweep(reach: number, damage: number, heavy: boolean, dir: number, around = false): void {
    for (const f of this.foes) {
      if (f.state === 'dead' || this.bladeHits.has(f)) continue;
      const dx = (f.x - this.x) * dir;
      const inFront = around ? Math.abs(dx) < reach + f.w / 2 : dx > -34 - f.w / 2 && dx < reach + f.w / 2;
      const top = f.type === 'sentry' ? f.y - 34 : f.y - f.h;
      const bottom = f.type === 'sentry' ? f.y + 34 : f.y;
      if (!inFront || this.y - 118 > bottom || this.y + 12 < top) continue;
      this.bladeHits.add(f);
      this.wound(f, damage, dir, heavy, true);
    }
    for (const q of this.shots) {
      if (q.mine || Math.abs(q.x - this.x) > reach + 20 || Math.abs(q.y - (this.y - 55)) > 70) continue;
      q.mine = true;
      q.vx = dir * Math.max(620, Math.hypot(q.vx, q.vy) * 1.4);
      q.vy = 0;
      q.damage = 30 * this.power;
      q.color = '#e0f2fe';
      this.freeze = 0.05;
      this.charge = Math.min(100, this.charge + 8);
      this.fx.impact(q.x, q.y, dir, '#ffffff', 0.7);
      this.fx.label(q.x, q.y - 24, 'Parry', '#e0f2fe', 18);
      soundEngine.playClash();
    }
  }

  private wound(f: Foe, raw: number, dir: number, heavy: boolean, blade: boolean, through = false): void {
    const facingUs = f.facing === -dir;
    if (f.type === 'warden' && facingUs && !heavy && !through && f.state !== 'attack' && f.state !== 'stun' && f.state !== 'rest') {
      // Shield up: only the third cut, a special or an opening gets through
      this.fx.impact(f.x - dir * 26, f.y - 54, -dir, '#fde68a', 0.4);
      this.fx.label(f.x, f.y - 104, 'Blocked', '#cbd5e1', 15);
      soundEngine.playClash();
      if (blade) this.vx = -dir * 200;
      f.vx = dir * 60;
      // Enough fire wears the shield arm down
      f.worn = (f.worn ?? 0) + (blade ? 0 : 1);
      if (f.worn >= 5) {
        f.worn = 0;
        f.state = 'stun';
        f.t = 1.3;
        this.fx.label(f.x, f.y - 124, 'Guard broken', '#fde047', 18);
      }
      return;
    }
    const mult = this.power;
    const dealt = Math.max(1, Math.round((blade ? raw * mult : raw) * (0.94 + Math.random() * 0.12)));
    f.hp = Math.max(0, f.hp - dealt);
    f.flash = 0.13;
    this.hits += 1;
    this.score += 12 + dealt;
    this.charge = Math.min(100, this.charge + (blade ? 7 * Math.min(1.4, this.weapon.damage) : Math.min(8, 1 + dealt * 0.14)));
    const big = f.type === 'golem' || f.type === 'guardian' || f.type === 'boss';
    const cy = f.type === 'sentry' ? f.y : f.y - f.h * 0.55;
    this.fx.impact(f.x - dir * f.w * 0.3, cy, dir, blade ? '#e0f2fe' : '#fde68a', heavy ? 1.3 : blade ? 0.75 : 0.35);
    if (big || f.type === 'sentry') this.fx.shards(f.x, cy, '#bfdbfe', heavy ? 8 : 3, 220);
    this.fx.label(f.x, f.y - f.h - 14, String(dealt), heavy ? '#fde047' : '#ffffff', heavy ? 26 : 19);
    this.freeze = Math.max(this.freeze, heavy ? 0.085 : blade ? 0.05 : 0.018);
    if (blade) soundEngine.playBladeHit(heavy);
    else soundEngine.playPunch(false);
    if (f.hp === 0) {
      this.kill(f, dir);
      return;
    }
    f.vx = dir * (big ? 50 : heavy ? 400 : 190);
    if (heavy && !big && f.type !== 'sentry') f.vy = -300;
    if (!big || (heavy && f.type === 'golem' && f.state !== 'attack')) {
      f.state = 'stun';
      f.t = heavy ? 0.6 : 0.26;
    }
    if (f.type === 'boss') this.bossPhase(f);
  }

  private kill(f: Foe, dir: number): void {
    f.state = 'dead';
    f.t = 0;
    f.vx = dir * 260;
    f.vy = -260;
    this.kos += 1;
    const boss = f.type === 'boss';
    this.score += boss ? 1500 : f.seal ? 350 : 100;
    this.fx.shards(f.x, f.y - f.h * 0.5, boss ? this.level.boss?.accentHex ?? '#7dd3fc' : '#e0f2fe', boss ? 40 : 14, boss ? 560 : 300);
    this.fx.ring(f.x, f.y - f.h * 0.5, boss ? 260 : 80, '#ffffff', boss ? 0.7 : 0.35);
    if (boss) {
      this.sealedArena = false;
      this.waves = [];
      this.meteors = [];
      this.shots = this.shots.filter((q) => q.mine);
      this.freeze = 0.2;
      this.fx.shake = 20;
      soundEngine.playExplosion();
      soundEngine.setMusicIntensity(0.2);
      this.banner.show(`${this.level.boss?.name ?? 'Guardian'} defeated`, '', '#fde047', 2.2);
      for (const o of this.foes) if (o !== f && o.state !== 'dead') this.kill(o, 1);
    } else {
      soundEngine.playIceShatter();
      if (f.seal) this.banner.show('Seal broken', this.goalText(), '#c084fc', 1.4);
      // A foe rarely leaves bandages, and only for a hero in real trouble
      if (this.hp < this.maxHp * 0.3 && Math.random() < 0.12) this.powersAt.push({ kind: 'cocoa', x: f.homeX, y: f.homeY - 34, goneUntil: -1 });
      for (let i = 0; i < 3; i++) this.coinsAt.push({ x: f.homeX - 40 + i * 40, y: f.homeY - 34, got: false });
    }
  }

  private runStorm(dt: number): void {
    this.storm -= dt;
    this.stormTick -= dt;
    this.vx = this.facing * 520;
    this.vy = 0;
    if (this.stormTick <= 0) {
      this.stormTick = 0.14;
      this.act = this.actDur = 0.28;
      this.bladeHits.clear();
      const reach = 138;
      this.fx.slash(this.x, this.y - 56, this.facing, 4, this.color, reach, () => [this.x, this.y - 56]);
      soundEngine.playSlash(3);
      this.sweep(reach, 24, false, this.facing, true);
      // Everything the rush touches is left frozen
      for (const f of this.bladeHits) {
        if (f.hp > 0 && f.type !== 'boss' && f.type !== 'guardian' && f.type !== 'golem') {
          f.state = 'stun';
          f.t = 2.2;
        }
      }
    }
    if (this.storm <= 0) {
      // Lands on a planted heavy cut
      this.act = 0;
      this.comboWindow = 1;
      this.combo = 2;
      this.swing();
    }
  }

  private runBarrage(dt: number): void {
    this.barrageTick -= dt;
    if (this.barrageTick > 0) return;
    this.barrageTick = 0.055;
    this.barrage -= 1;
    this.pose = 'shoot';
    this.act = this.actDur = 0.12;
    if (this.weapon.kind === 'gun') this.fire((this.facing > 0 ? 0 : Math.PI) + (Math.random() - 0.5) * 0.7, 17, this.barrage % 2 ? '#fde047' : '#7dd3fc', { ...this.weapon, life: 0.9 });
    if (this.grounded) this.vx -= this.facing * 16;
    this.fx.shake = Math.max(this.fx.shake, 3.5);
    soundEngine.playGunshot('burst');
  }

  private hurt(raw: number, dir: number): void {
    if (this.invuln > 0 || this.calm || this.ending > 0) return;
    if (this.guard > 0 || this.clones > 0) {
      this.invuln = 0.4;
      soundEngine.playClash();
      if (this.guard > 0) {
        this.fx.ring(this.x, this.y - 55, 100, this.color);
        for (const f of [...this.foes]) if (f.state !== 'dead' && Math.abs(f.x - this.x) < 160 && Math.abs(f.y - this.y) < 130) this.wound(f, 34, f.x >= this.x ? 1 : -1, true, true);
      } else {
        // A decoy takes the blow instead
        this.clones -= 1;
        this.fx.shards(this.x + (this.clones ? 62 : -62), this.y - 50, '#e879f9', 14, 280);
      }
      return;
    }
    if (this.buffs.armor > 0) {
      this.buffs.armor = Math.max(0, this.buffs.armor - 3);
      this.invuln = 0.6;
      this.fx.ring(this.x, this.y - 55, 80, '#38bdf8');
      soundEngine.playClash();
      return;
    }
    const dealt = Math.max(1, Math.round(raw * this.toughness));
    this.hp = Math.max(0, this.hp - dealt);
    this.invuln = 0.95;
    this.hurtT = 0.28;
    this.flash = 0.14;
    this.act = 0;
    this.queued = false;
    this.bladeLive = false;
    this.barrage = 0;
    this.vx = dir * 290;
    this.vy = -230;
    this.grounded = false;
    this.freeze = 0.06;
    this.fx.impact(this.x, this.y - 60, dir, '#fb7185', 0.9);
    this.fx.label(this.x, this.y - 118, `-${dealt}`, '#fb7185', 22);
    soundEngine.playHit();
    if (this.hp === 0) this.end(false, 'Fallen in the snow');
  }

  private fallOut(): void {
    this.falls += 1;
    this.x = this.spawnAt.x;
    this.y = this.spawnAt.y;
    this.vx = 0;
    this.vy = 0;
    this.storm = 0;
    this.slam = 'no';
    this.vortex = 0;
    this.trail.length = 0;
    if (this.cub && this.cubFollows) {
      this.cub.x = this.x - 30;
      this.cub.y = this.y;
    }
    for (const p of this.platforms) p.broken = 0;
    if (!this.calm) {
      this.hp = Math.max(0, this.hp - 15);
      this.fx.label(this.x, this.y - 118, '-15', '#fb7185', 22);
      if (this.hp === 0) this.end(false, 'Lost in the crevasse');
    }
    this.invuln = 1.6;
    soundEngine.playIceShatter();
  }

  // --- foes -----------------------------------------------------------------

  private stepFoe(f: Foe, dt: number): void {
    f.t += f.state === 'stun' || f.state === 'rest' || f.state === 'tell' ? -dt : dt;
    f.flash = Math.max(0, f.flash - dt);
    const px = f.x;
    if (f.type === 'sentry') {
      if (f.state === 'dead') {
        f.vy += 1200 * dt;
        f.y += f.vy * dt;
        return;
      }
    } else {
      f.vy = accelerateY(f.vy, dt, this.gravity);
      const from = f.y;
      f.y += f.vy * dt;
      f.grounded = false;
      if (f.vy >= 0) {
        const floor = this.floorUnder(f.x, 12, from, f.y + 6);
        if (floor) {
          f.y = floor.y;
          f.vy = 0;
          f.grounded = true;
        }
      }
    }
    if (f.state === 'dead') {
      f.vx *= Math.exp(-4 * dt);
      f.x += f.vx * dt;
      return;
    }
    const dx = this.x - f.x;
    const dist = Math.abs(dx);
    const level = Math.abs(this.y - f.y) < (f.type === 'sentry' ? 320 : 150);
    const sees = level && dist < (f.type === 'boss' ? 2000 : f.type === 'sentry' ? 560 : 430) && this.hp > 0 && this.ending <= 0;
    const speed = this.spec.foeSpeed;

    if (f.state === 'stun') {
      if (f.t <= 0) f.state = 'chase';
    } else if (f.state === 'rest') {
      f.vx *= Math.exp(-9 * dt);
      if (f.t <= 0) f.state = 'chase';
    } else if (f.state === 'tell') {
      f.vx *= Math.exp(-12 * dt);
      if (f.t <= 0) this.launchAttack(f);
    } else if (f.state === 'attack') this.runAttack(f, dt);
    else if (sees) {
      f.state = 'chase';
      f.facing = dx > 0 ? 1 : -1;
      this.chase(f, dist, speed);
    } else {
      // Patrol a short beat around home
      const goal = f.homeX + Math.sin(this.time * 0.5 + f.homeX) * 60;
      f.state = 'idle';
      f.vx = clamp((goal - f.x) * 1.4, -46, 46);
      if (Math.abs(f.vx) > 12) f.facing = f.vx > 0 ? 1 : -1;
    }

    let nx = f.x + f.vx * dt;
    if (f.type !== 'sentry') {
      nx = this.blockWalls(f.x, nx, f.y, 14);
      // Nobody walks off a ledge on purpose
      if (f.grounded && f.state !== 'stun' && !this.floorUnder(nx + Math.sign(f.vx) * 22, 2, f.y - 6, f.y + 40)) {
        nx = f.x;
        f.vx = 0;
      }
    } else {
      f.y += (f.homeY - 74 + Math.sin(this.time * 2.2 + f.homeX) * 14 - f.y) * Math.min(1, dt * 3);
    }
    if (f.type === 'boss' && this.map.arena) nx = clamp(nx, this.map.arena.x0 + 90, this.map.arena.x1 - 90);
    f.x = nx;
    if (f.y > this.lowest() + 700) {
      f.hp = 0;
      f.state = 'dead';
      f.t = 0;
    }
    f.run += (Math.abs(f.x - px) / 118) * Math.PI * 2;

    if (f.type !== 'sentry' && dist < f.w * 0.42 + 12 && Math.abs(this.y - f.y) < f.h * 0.8 && f.state !== 'stun' && f.state !== 'rest') {
      this.hurt(this.spec.foeDamage * 0.6, Math.sign(dx) || 1);
    }
  }

  private chase(f: Foe, dist: number, speed: number): void {
    const tell = (s: number) => {
      f.state = 'tell';
      f.t = f.tell = s;
      f.struck = false;
    };
    const t = this.spec.tell;
    if (f.type === 'wolf') {
      f.vx = f.facing * 205 * speed;
      if (dist < 165 && f.grounded) {
        tell(t);
        if (dist < 420) soundEngine.playGrowl();
      }
    } else if (f.type === 'sentry') {
      f.vx = dist < 230 ? -f.facing * 90 : dist > 400 ? f.facing * 80 : 0;
      if (f.t > 1.5) tell(t + 0.15);
    } else if (f.type === 'warden') {
      f.vx = f.facing * 92 * speed;
      if (dist < 100) tell(t + 0.05);
    } else if (f.type === 'stalker') {
      f.vx = f.facing * 185 * speed;
      if (dist < 240) tell(t * 0.85);
    } else if (f.type === 'golem' || f.type === 'guardian') {
      f.vx = f.facing * (f.type === 'guardian' ? 88 : 66) * speed;
      if (dist < 230) tell(t + 0.32);
    } else if (f.type === 'boss') {
      f.vx = f.facing * (70 + f.phase * 26);
      if (f.t > 1.15 - f.phase * 0.2) {
        const moves = f.phase === 1 ? [0, 1] : f.phase === 2 ? [0, 1, 2, 3] : [0, 1, 2, 3, 4];
        f.move = moves[Math.floor(Math.random() * moves.length)];
        if (dist > 420 && f.move === 0) f.move = 2;
        tell((f.move === 0 ? 0.72 : 0.6) - f.phase * 0.05);
      }
    }
  }

  private launchAttack(f: Foe): void {
    f.state = 'attack';
    f.t = 0;
    f.struck = false;
    const dx = this.x - f.x;
    f.facing = dx > 0 ? 1 : -1;
    if (f.type === 'wolf') {
      f.vx = f.facing * 520 * this.spec.foeSpeed;
      f.vy = -270;
      f.grounded = false;
    } else if (f.type === 'sentry') {
      this.iceShot(f.x, f.y, Math.atan2(this.y - 55 - f.y, dx), 430);
      soundEngine.playBlaster();
    } else if (f.type === 'stalker') {
      // Vanishes and cuts from behind
      this.fx.dust(f.x, f.y - 40, 12, 'rgba(192,132,252,0.7)');
      const behind = this.x - this.facing * 74;
      if (this.floorUnder(behind, 10, this.y - 30, this.y + 30) && this.blockWalls(this.x, behind, this.y, 12) === behind) {
        f.x = behind;
        f.y = this.y;
        f.facing = this.x > f.x ? 1 : -1;
      }
      this.fx.dust(f.x, f.y - 40, 12, 'rgba(192,132,252,0.7)');
      soundEngine.playDash();
    } else if (f.type === 'boss') this.bossMove(f);
  }

  private runAttack(f: Foe, dt: number): void {
    const damage = this.spec.foeDamage;
    const dx = this.x - f.x;
    const rest = (s: number) => {
      f.state = 'rest';
      f.t = s;
    };
    const slam = (reach: number, power: number, both: boolean) => {
      f.struck = true;
      this.fx.shake = Math.max(this.fx.shake, 11);
      this.fx.dust(f.x + f.facing * 60, f.y, 16, this.theme.groundHex);
      this.fx.shards(f.x + f.facing * 60, f.y, '#bfdbfe', 10, 320);
      soundEngine.playSlam();
      if (Math.abs(dx) < reach && this.y > f.y - 74) this.hurt(damage * power, Math.sign(dx) || 1);
      this.waves.push({ x: f.x + f.facing * 70, y: f.y, dir: f.facing, life: 1.25, hit: false });
      if (both) this.waves.push({ x: f.x - f.facing * 70, y: f.y, dir: -f.facing, life: 1.25, hit: false });
    };
    if (f.type === 'wolf') {
      if (!f.struck && Math.abs(dx) < 56 && Math.abs(this.y - f.y) < 64) {
        f.struck = true;
        this.hurt(damage, f.facing);
      }
      if (f.grounded && f.t > 0.12) rest(0.75);
    } else if (f.type === 'sentry') rest(0.4);
    else if (f.type === 'warden' || f.type === 'stalker') {
      if (!f.struck && f.t > 0.09) {
        f.struck = true;
        f.vx = f.facing * 210;
        this.fx.slash(f.x, f.y - 56, f.facing, 1, '#fb7185', 84, () => [f.x, f.y - 56]);
        soundEngine.playSlash(2);
        if (dx * f.facing > -20 && dx * f.facing < 104 && Math.abs(this.y - f.y) < 80) this.hurt(damage * 1.1, f.facing);
      }
      f.vx *= Math.exp(-7 * dt);
      if (f.t > 0.36) rest(f.type === 'warden' ? 0.85 : 0.7);
    } else if (f.type === 'golem' || f.type === 'guardian') {
      f.vx = 0;
      if (!f.struck && f.t > 0.1) slam(130, 1.3, f.type === 'guardian');
      if (f.t > 0.5) rest(f.type === 'guardian' ? 0.8 : 1.2);
    } else if (f.type === 'boss') {
      if (f.move === 0) {
        f.vx = 0;
        if (!f.struck && f.t > 0.1) slam(190, 1.35, true);
        if (f.t > 0.5) rest(1.05 - f.phase * 0.15);
      } else if (f.move === 2) {
        f.vx = f.facing * (560 + f.phase * 40);
        if (!f.struck && Math.abs(dx) < 104 && this.y > f.y - 120) {
          f.struck = true;
          this.hurt(damage * 1.4, f.facing);
        }
        if (f.t > 0.85) {
          this.fx.shake = Math.max(this.fx.shake, 8);
          rest(1.15);
        }
      } else if (f.t > 0.4) rest(1 - f.phase * 0.12);
    }
  }

  private iceShot(x: number, y: number, angle: number, speed: number): void {
    this.shots.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, mine: false,
      damage: this.spec.foeDamage, r: 10, life: 2.4, color: '#fb7185', pierce: false, hit: new Set(),
    });
  }

  private bossMove(f: Foe): void {
    const aim = Math.atan2(this.y - 55 - (f.y - 110), this.x - f.x);
    if (f.move === 1) {
      const n = 3 + f.phase * 2;
      for (let i = 0; i < n; i++) this.iceShot(f.x + f.facing * 60, f.y - 110, aim + (i - (n - 1) / 2) * 0.2, 440);
      soundEngine.playBlaster();
    } else if (f.move === 3) {
      for (let i = 0; i < 3 + f.phase * 2; i++) {
        const spread = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 130;
        const { x0, x1, y } = this.map.arena ?? { x0: f.x - 600, x1: f.x + 600, y: f.y };
        this.meteors.push({ x: clamp(this.x + spread, x0 + 30, x1 - 30), y, wait: 0.85 + i * 0.12, fall: 0 });
      }
      soundEngine.playBoost();
    } else if (f.move === 4) {
      for (const side of [-1, 1]) this.spawn(Math.random() < 0.5 ? 'wolf' : 'stalker', f.x + side * 150, f.y, false, 0.6);
      this.fx.ring(f.x, f.y - 90, 200, '#c084fc');
      soundEngine.playGrowl();
    } else if (f.move === 2) soundEngine.playGrowl();
  }

  private bossPhase(f: Foe): void {
    const phases = this.level.boss?.phases ?? 2;
    const phase = Math.min(phases, 1 + Math.floor((1 - f.hp / f.maxHp) * phases));
    if (phase <= f.phase) return;
    f.phase = phase;
    f.state = 'rest';
    f.t = 1.1;
    this.fx.ring(f.x, f.y - 90, 320, this.level.boss?.accentHex ?? '#fb7185', 0.7);
    this.fx.shake = 14;
    this.vx = Math.sign(this.x - f.x) * 420;
    soundEngine.playExplosion();
    this.banner.show(`Phase ${phase}`, this.level.boss?.attackPatterns[phase - 1] ?? 'It is getting faster', '#fda4af', 1.6);
    const b = this.map.arena;
    // Only the last phase offers a heal
    if (b && phase === phases) this.powersAt.push({ kind: 'cocoa', x: (b.x0 + b.x1) / 2, y: b.y - 34, goneUntil: -1 });
  }

  // --- world ----------------------------------------------------------------

  private stepShots(dt: number, foeDt: number): void {
    this.shots = this.shots.filter((q) => {
      const d = q.mine ? dt : foeDt;
      q.life -= d;
      q.x += q.vx * d;
      q.y += q.vy * d;
      if (q.life <= 0) return false;
      for (const b of this.solids()) {
        if (q.x > b.x && q.x < b.x + b.w && q.y > b.y + 4) {
          this.fx.impact(q.x, b.y, -Math.sign(q.vx) || 1, q.color, 0.1);
          return false;
        }
      }
      if (!q.mine) {
        if (Math.abs(q.x - this.x) < 24 + q.r && Math.abs(q.y - (this.y - 54)) < 50 && this.dashT === 0) {
          if (this.guard > 0) {
            q.mine = true;
            q.vx *= -1.4;
            q.damage = 40 * this.power;
            q.color = this.color;
            soundEngine.playClash();
            return true;
          }
          this.hurt(q.damage, Math.sign(q.vx) || 1);
          return false;
        }
        return true;
      }
      for (const f of this.foes) {
        if (f.state === 'dead' || q.hit.has(f)) continue;
        const cy = f.type === 'sentry' ? f.y : f.y - f.h / 2;
        if (Math.abs(q.x - f.x) < f.w / 2 + q.r && Math.abs(q.y - cy) < f.h / 2 + q.r) {
          q.hit.add(f);
          this.wound(f, q.damage, Math.sign(q.vx) || 1, q.heavy ?? false, false, q.pierce);
          if (!q.pierce) return false;
        }
      }
      return true;
    });
  }

  private ventLive(x: number): boolean {
    return (this.time + x * 0.0023) % 2.5 < 1;
  }

  private boulderX(h: QuestMap['hazards'][number]): number {
    return h.x + h.w / 2 + Math.sin(this.time * 1.3 + h.x) * (h.w / 2 - 26);
  }

  private stepDanger(dt: number): void {
    const feet = (x0: number, x1: number, y: number, up: number) => this.x > x0 - 10 && this.x < x1 + 10 && this.y > y - up && this.y < y + 12;
    if (!this.calm) {
      for (const h of this.map.hazards) {
        if (h.kind === 'spikes' && feet(h.x, h.x + h.w, h.y, 16)) this.hurt(this.spec.foeDamage, -this.facing);
        else if (h.kind === 'vent' && this.ventLive(h.x) && feet(h.x - 22, h.x + 22, h.y, 130)) {
          this.vy = Math.min(this.vy, -640);
          this.grounded = false;
          this.hurt(this.spec.foeDamage * 0.7, this.facing);
        } else if (h.kind === 'boulder' && Math.hypot(this.boulderX(h) - this.x, h.y - 30 - (this.y - 34)) < 50) {
          this.hurt(this.spec.foeDamage * 1.2, Math.sign(this.x - this.boulderX(h)) || 1);
        }
      }
    }
    this.waves = this.waves.filter((w) => {
      w.life -= dt;
      w.x += w.dir * 430 * dt;
      if (Math.random() < 0.6) this.fx.dust(w.x, w.y, 1, this.theme.groundHex);
      if (!this.floorUnder(w.x, 4, w.y - 8, w.y + 8)) return false;
      if (!w.hit && Math.abs(w.x - this.x) < 30 && this.y > w.y - 32 && this.y < w.y + 20) {
        w.hit = true;
        this.hurt(this.spec.foeDamage, w.dir);
      }
      return w.life > 0;
    });
    this.meteors = this.meteors.filter((m) => {
      if (m.wait > 0) {
        m.wait -= dt;
        return true;
      }
      m.fall += dt / 0.28;
      if (m.fall < 1) return true;
      this.fx.shards(m.x, m.y, '#bfdbfe', 12, 380);
      this.fx.ring(m.x, m.y - 10, 80, '#e0f2fe');
      this.fx.shake = Math.max(this.fx.shake, 6);
      soundEngine.playIceShatter();
      if (Math.abs(this.x - m.x) < 62 && Math.abs(this.y - m.y) < 100) this.hurt(this.spec.foeDamage * 1.2, Math.sign(this.x - m.x) || 1);
      return false;
    });
  }

  private pickUp(dt: number): void {
    const cy = this.y - 46;
    for (const c of this.coinsAt) {
      if (c.got) continue;
      const d = Math.hypot(c.x - this.x, c.y - cy);
      if (d < 50) {
        c.got = true;
        this.coins += 1;
        this.score += 20;
        soundEngine.playPickup('drop');
      }
    }
    for (const i of this.items) {
      if (i.got || Math.hypot(i.x - this.x, i.y - cy) > 58 || this.calm || this.endless) continue;
      i.got = true;
      this.bag[i.kind] = (this.bag[i.kind] ?? 0) + 1;
      this.score += 150;
      this.charge = Math.min(100, this.charge + 12);
      this.fx.ring(i.x, i.y, 70, '#fde047');
      this.fx.label(i.x, i.y - 30, ITEM_NAMES[i.kind], '#fde047', 20);
      soundEngine.playPickup('gem');
    }
    for (const p of this.powersAt) {
      if (this.time < p.goneUntil || Math.hypot(p.x - this.x, p.y - cy) > 54) continue;
      if (p.kind === 'horn' && this.stored) continue;
      p.goneUntil = this.endless ? this.time + 45 : Infinity;
      this.applyPower(p.kind);
    }
    this.map.checkpoints.forEach((c, i) => {
      if (this.savedAt.has(i) || Math.abs(c.x - this.x) > 40 || Math.abs(c.y - this.y) > 60 || this.endless) return;
      this.savedAt.add(i);
      this.spawnAt = { x: c.x, y: c.y };
      this.hp = Math.min(this.maxHp, this.hp + 12);
      this.fx.ring(c.x, c.y - 50, 90, '#4ade80');
      this.fx.label(c.x, c.y - 120, 'Camp saved', '#4ade80', 20);
      soundEngine.playFire();
    });
  }

  private applyPower(kind: QuestPower): void {
    const { name, gives, color, lasts } = POWER_UPS[kind];
    if (kind === 'cocoa') this.hp = Math.min(this.maxHp, this.hp + 40);
    else if (kind === 'horn') this.stored = kind;
    else {
      this.buffs[kind] = lasts;
      if (kind === 'rune' && this.weapon.kind === 'gun') this.ammo = this.weapon.mag;
    }
    this.fx.ring(this.x, this.y - 55, 90, color);
    this.banner.show(name, gives, color, 1.3);
    soundEngine.playPickup('power');
  }

  /** Pip walks exactly where the hero walked, a moment later. */
  private stepCub(dt: number): void {
    if (!this.cub || !this.cubFollows) return;
    const last = this.trail[this.trail.length - 1];
    if (!last || Math.hypot(last.x - this.x, last.y - this.y) > 6) this.trail.push({ x: this.x, y: this.y });
    const c = this.cub;
    let budget = (this.speed * 1.15 + this.trail.length * 3) * dt;
    while (this.trail.length > 11 && budget > 0) {
      const [n] = this.trail;
      const d = Math.hypot(n.x - c.x, n.y - c.y);
      const m = Math.min(budget, d);
      if (d > 0.01) {
        c.x += ((n.x - c.x) / d) * m;
        c.y += ((n.y - c.y) / d) * m;
        if (Math.abs(n.x - c.x) > 0.5) c.facing = n.x > c.x ? 1 : -1;
      }
      c.run += (m / 70) * Math.PI * 2;
      budget -= m;
      if (d - m < 1) this.trail.shift();
      else break;
    }
  }

  private runArena(dt: number): void {
    const { arena } = this.map;
    if (!arena || this.calm) return;
    if (this.endless) {
      if (this.foes.some((f) => f.state !== 'dead')) return;
      this.waveRest -= dt;
      if (this.waveRest > 0) return;
      this.waveRest = 2.6;
      this.wave += 1;
      const kinds: FoeKind[] = ['wolf', 'sentry', 'wolf', 'warden', 'stalker', 'golem', 'guardian'];
      const n = Math.min(7, 1 + Math.ceil(this.wave / 2));
      for (let i = 0; i < n; i++) {
        const kind = kinds[Math.min(kinds.length - 1, Math.floor(Math.random() * Math.min(kinds.length, 1 + this.wave)))];
        this.spawn(kind, arena.x0 + 110 + ((arena.x1 - arena.x0 - 220) * (i + 0.5)) / n, arena.y, false, 1 + this.wave * 0.1);
      }
      this.hp = Math.min(this.maxHp, this.hp + 10);
      this.score += this.wave * 100;
      soundEngine.setMusicIntensity(Math.min(1, this.wave / 6));
      this.banner.show(`Wave ${this.wave}`, '', '#c084fc', 1.4);
      soundEngine.playBell(1);
      return;
    }
    if (this.boss || this.goal?.kind !== 'boss' || !this.level.boss) return;
    if (this.x > arena.x0 + 190 && this.x < arena.x1 && Math.abs(this.y - arena.y) < 40) {
      this.sealedArena = true;
      this.spawnAt = { x: arena.x0 + 120, y: arena.y };
      this.boss = this.spawn('boss', arena.x1 - 190, arena.y);
      this.boss.state = 'rest';
      this.boss.t = 1.6;
      this.fx.shake = 14;
      soundEngine.setMusicIntensity(1);
    }
  }

  private moveCamera(dt: number): void {
    const look = this.facing * 90 + clamp(this.vx * 0.22, -90, 90);
    let tx = this.x + look - VIEW_W * 0.46;
    if (this.sealedArena && this.map.arena) tx = clamp(tx, this.map.arena.x0 - 60, Math.max(this.map.arena.x0 - 60, this.map.arena.x1 + 60 - VIEW_W));
    this.camX += (clamp(tx, -330, this.map.length - VIEW_W) - this.camX) * (1 - Math.exp(-5.5 * dt));
    // Jumps do not bob the view; new ground levels and long climbs do
    const ty = this.y - 470;
    const slack = this.grounded ? 0 : 130;
    const off = ty - this.camY;
    if (Math.abs(off) > slack) this.camY += (off - Math.sign(off) * slack) * (1 - Math.exp(-(this.grounded ? 5 : 9) * dt));
  }

  private end(won: boolean, headline: string): void {
    if (this.ending > 0 || this.result) return;
    this.endWon = won;
    this.headline = headline;
    this.ending = won ? 1.9 : 1.4;
    this.barrage = 0;
    this.storm = 0;
    this.slam = 'no';
    this.vortex = 0;
    if (won) {
      this.score += 500 + Math.round(this.timeLeft * 4);
      for (let i = 0; i < 4; i++) this.fx.shards(this.x - 90 + i * 60, this.y - 120, ['#fde047', '#7dd3fc', '#fb7185', '#4ade80'][i], 12, 420);
    }
    this.banner.show(headline, '', won ? '#fde047' : '#fda4af', 1.9);
  }

  private finish(): void {
    this.result = {
      won: this.endWon,
      headline: this.headline,
      score: Math.round(this.score),
      coins: this.coins,
      gems: Math.floor(this.kos / 2),
      timeSec: Math.max(1, Math.round(this.time)),
      hpPct: Math.round((this.hp / this.maxHp) * 100),
      hits: this.hits,
      knockouts: this.kos,
      smashed: this.items.filter((i) => i.got).length,
      rank: this.endWon ? 1 : 4,
      contenders: 4,
      statLabel: this.endless ? 'Waves' : 'Objectives',
      statValue: this.endless ? String(this.wave) : `${Math.min(this.goalAt, this.goals.length)}/${this.goals.length}`,
    };
  }

  dispose(): void {
    this.fx.clear();
  }

  hud(): StageHud {
    const target = this.target();
    const span = Math.max(1, this.map.length - 200);
    const boss = this.boss && this.boss.state !== 'dead' ? this.boss : null;
    return {
      hp: Math.ceil(this.hp),
      maxHp: this.maxHp,
      timeLeft: this.timeLeft,
      score: Math.round(this.score),
      coins: this.coins,
      coinGoal: this.level.targetCollectibles,
      charge: this.charge,
      goal: this.goalText(),
      progress: clamp(this.x / span, 0, 1),
      ammo: this.weapon.kind === 'gun' ? { now: this.reload > 0 ? 0 : this.ammo, max: this.weapon.mag } : undefined,
      boss: boss ? { name: this.level.boss?.name ?? 'Boss', hp: Math.ceil(boss.hp), maxHp: boss.maxHp } : undefined,
      effects: (Object.keys(this.buffs) as (keyof typeof this.buffs)[])
        .filter((k) => this.buffs[k] > 0)
        .map((k) => ({ kind: k, left: this.buffs[k], total: POWER_UPS[k].lasts })),
      stored: this.stored,
      prompt: this.near()?.label,
      marks: target ? [{ at: clamp(target.x / span, 0, 1), color: '#fde047' }] : [],
    };
  }

  /** Where the current objective wants the hero to go. */
  private target(): { x: number; y: number } | null {
    const g = this.goal;
    if (!g || this.endless) return null;
    const closest = <T extends { x: number; y: number }>(list: T[]): T | null =>
      list.reduce<T | null>((b, q) => (!b || Math.abs(q.x - this.x) < Math.abs(b.x - this.x) ? q : b), null);
    if (g.kind === 'talk') return this.map.npcs.find((n) => n.id === g.npc) ?? null;
    if (g.kind === 'collect') return closest(this.items.filter((i) => !i.got && i.kind === g.item));
    if (g.kind === 'light') {
      if (g.ordered) return this.fires.find((f) => f.order === this.runeNext) ?? null;
      return closest(this.fires.filter((f) => f.litAt < 0 || (g.burnSec !== undefined && this.time - f.litAt >= g.burnSec)));
    }
    if (g.kind === 'mend' && this.map.bridge) return { x: this.map.bridge.postX, y: this.map.bridge.y };
    if (g.kind === 'rescue') return this.cub;
    if (g.kind === 'slay') return closest(this.foes.filter((f) => f.seal && f.state !== 'dead'));
    if (g.kind === 'boss') return this.map.arena ? { x: this.map.arena.x0 + 300, y: this.map.arena.y } : null;
    return this.map.exit;
  }

  // --- drawing --------------------------------------------------------------

  /** Fills the ground with scenery from the level's world, clear of anything the hero uses. */
  private dress(): void {
    const { map } = this;
    const { big, small } = worldSet(this.theme);
    const busy = [
      ...map.npcs.map((n) => [n.x, 90]), ...map.braziers.map((b) => [b.x, 80]), ...map.hazards.map((h) => [h.x + h.w / 2, h.w / 2 + 70]),
      ...map.checkpoints.map((c) => [c.x, 70]), ...map.items.map((i) => [i.x, 60]), ...map.powers.map((p) => [p.x, 60]), [map.exit.x, 110],
      ...map.props.map((p) => [p.x, p.kind === 'cabin' || p.kind === 'ruin' ? 130 : 60]),
    ];
    const free = (x: number, pad: number) => busy.every(([bx, r]) => Math.abs(bx - x) > r + pad);
    let n = 0;
    for (const b of map.blocks) {
      for (let x = b.x + 80; x < b.x + b.w - 70; x += 150) {
        n += 1;
        const at = x + hash(n, 101) * 90;
        if (hash(n, 102) > 0.38) this.decor.push({ kind: big[Math.floor(hash(n, 103) * big.length)], x: at, y: b.y + 5, size: 0.82 + hash(n, 104) * 0.4, depth: 0.3, flip: n % 2 === 0 });
        const near = at + 74;
        if (near < b.x + b.w - 50 && hash(n, 105) > 0.45 && free(near, 20)) {
          this.decor.push({ kind: small[Math.floor(hash(n, 106) * small.length)], x: near, y: b.y + 3, size: 0.42 + hash(n, 107) * 0.2, depth: 0, flip: n % 3 === 0 });
        }
      }
    }
    // Back row first
    this.decor.sort((a, b) => b.depth - a.depth);
  }

  draw(ctx: CanvasRenderingContext2D, t: number): void {
    const { theme, map } = this;
    const s = this.fx.shake;
    const camX = this.camX + (Math.random() - 0.5) * s;
    const camY = this.camY + (Math.random() - 0.5) * s;
    ctx.save();
    const horizon = clamp(520 - (camY - 90) * 0.12, 470, 640);
    drawStageBackdrop(ctx, theme, camX + 400, VIEW_W, VIEW_H, horizon, t);
    ctx.translate(-camX, -camY);
    const seen = (x: number, pad = 220) => x > camX - pad && x < camX + VIEW_W + pad;

    for (const q of this.decor) if (seen(q.x) && q.y < camY + VIEW_H + 60) drawScenery(ctx, theme, q.kind, q.x, q.y, q.size, q.depth, q.flip);
    for (const p of map.props) if (seen(p.x)) this.drawProp(ctx, p.kind, p.x, p.y, p.s, t);
    for (const h of map.hazards) if (h.kind !== 'boulder' && seen(h.x, h.w + 100)) this.drawHazard(ctx, h, t);
    this.drawGround(ctx, camX, camY);
    this.drawBridge(ctx);
    for (const p of this.platforms) if (seen(p.x, p.w + 80) && p.y < camY + VIEW_H + 80) this.drawLedge(ctx, p, t);
    map.checkpoints.forEach((c, i) => seen(c.x) && this.drawCamp(ctx, c.x, c.y, this.savedAt.has(i), t));
    for (const b of this.fires) if (seen(b.x)) this.drawBrazier(ctx, b, t);
    this.drawExit(ctx, t);
    if (this.sealedArena && map.arena) for (const x of [map.arena.x0, map.arena.x1]) this.drawBarrier(ctx, x, map.arena.y, t);

    for (const n of map.npcs) {
      if (!seen(n.x) || this.calm || this.endless) continue;
      drawStickmanCharacter(ctx, {
        x: n.x, y: n.y, facing: this.x < n.x ? -1 : 1, pose: Math.abs(this.x - n.x) < 170 && !this.talked.has(n.id) ? 'wave' : 'idle',
        animTime: t + n.x, animKey: n, scale: 1, isLofiYeti: true, characterId: n.look as CharacterId,
        colorwayId: getRosterCharacter(toRosterCharacterId(n.look)).defaultColorway, hatId: 'hat_none', scarfId: 'scarf_lofi', outfitId: 'outfit_hoodie',
        hp: 1, maxHp: 1, hideNameplate: true,
      });
      this.tag(ctx, n.name, n.x, n.y - 122, '#e0f2fe');
    }
    for (const c of this.coinsAt) if (!c.got && seen(c.x, 40)) this.drawCoin(ctx, c.x, c.y, t);
    if (!this.calm && !this.endless) for (const i of this.items) if (!i.got && seen(i.x, 60)) this.drawItem(ctx, i.kind, i.x, i.y, t);
    for (const p of this.powersAt) if (this.time >= p.goneUntil && seen(p.x, 60)) drawPowerUpIcon(ctx, p.kind, p.x, p.y, t);
    if (!this.calm) for (const h of map.hazards) if (h.kind === 'boulder' && seen(h.x, h.w + 100)) this.drawHazard(ctx, h, t);

    if (this.cub) {
      const moving = this.cubFollows && this.trail.length > 11;
      drawStickmanCharacter(ctx, {
        x: this.cub.x, y: this.cub.y, facing: this.cub.facing, pose: moving ? 'run' : 'idle', runPhase: this.cub.run, animTime: t,
        animKey: this.cub.key, scale: 0.6, isLofiYeti: true, characterId: 'lofi_yeti', colorwayId: 'classic_lofi',
        hatId: 'hat_none', scarfId: 'scarf_lofi', outfitId: 'outfit_none', hp: 1, maxHp: 1, hideNameplate: true,
      });
      this.tag(ctx, 'Pip', this.cub.x, this.cub.y - 78, '#fde68a');
    }
    for (const f of this.foes) if (seen(f.x)) this.drawFoe(ctx, f, t);
    if (this.buffs.lantern > 0) {
      const reach = LANTERN_REACH + Math.sin(t * 9) * 5;
      const glow = ctx.createRadialGradient(this.x, this.y - 50, 20, this.x, this.y - 50, reach);
      glow.addColorStop(0, 'rgba(253,186,116,0.5)');
      glow.addColorStop(0.7, 'rgba(249,115,22,0.16)');
      glow.addColorStop(1, 'rgba(249,115,22,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(this.x - reach, this.y - 50 - reach, reach * 2, reach * 2);
    }
    this.drawHero(ctx, t);
    for (const q of this.shots) this.drawShot(ctx, q);
    for (const w of this.waves) this.drawWave(ctx, w, t);
    for (const m of this.meteors) this.drawMeteor(ctx, m);
    this.fx.draw(ctx);
    this.drawPointer(ctx, camX, camY, t);
    if (this.speech) this.drawSpeech(ctx);
    const prompt = this.near();
    if (prompt) this.tag(ctx, prompt.label, this.x, this.y - 142, '#fde047', true);
    ctx.restore();
    drawForeground(ctx, theme, camX, VIEW_W, VIEW_H);
    drawWeather(ctx, theme, camX, VIEW_W, VIEW_H, t);

    if (this.dark) drawNightVeil(ctx, this.x - camX, this.y - 60 - camY, VIEW_W, VIEW_H, this.buffs.lantern > 0 ? 0.45 : 0.9);
    if (this.wind) drawGust(ctx, windGust(this.time) * this.wind, VIEW_W, VIEW_H, t);
    const low = this.hp / this.maxHp;
    if (low < 0.3 && this.ending <= 0) {
      const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 300, VIEW_W / 2, VIEW_H / 2, 720);
      g.addColorStop(0, 'rgba(225,29,72,0)');
      g.addColorStop(1, `rgba(225,29,72,${0.34 + Math.sin(t * 5) * 0.1})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    this.banner.draw(ctx);
  }

  private tag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, pill = false): void {
    ctx.save();
    ctx.font = `700 ${pill ? 15 : 13}px Oxanium, sans-serif`;
    ctx.textAlign = 'center';
    if (pill) {
      const w = ctx.measureText(text).width + 44;
      ctx.fillStyle = 'rgba(4,12,26,0.9)';
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - w / 2, y - 19, w, 28, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(x - w / 2 + 6, y - 14, 18, 18, 9);
      ctx.fill();
      ctx.fillStyle = '#0b1220';
      ctx.fillText('E', x - w / 2 + 15, y);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, x + 10, y);
    } else {
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(4,10,22,0.8)';
      ctx.strokeText(text, x, y);
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
    }
    ctx.restore();
  }

  private drawSpeech(ctx: CanvasRenderingContext2D): void {
    const s = this.speech!;
    ctx.save();
    ctx.globalAlpha = Math.min(1, s.age * 8, (4.6 - s.age) * 4);
    ctx.font = '600 16px Oxanium, sans-serif';
    const lines: string[] = [];
    let line = '';
    for (const word of s.text.split(' ')) {
      if (ctx.measureText(`${line} ${word}`).width > 300 && line) {
        lines.push(line);
        line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    lines.push(line);
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 32;
    const h = lines.length * 21 + 24;
    const y = s.y - h - 12;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.roundRect(s.x - w / 2, y, w, h, 12);
    ctx.moveTo(s.x - 9, y + h - 1);
    ctx.lineTo(s.x, y + h + 12);
    ctx.lineTo(s.x + 9, y + h - 1);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    lines.forEach((l, i) => ctx.fillText(l, s.x - w / 2 + 16, y + 27 + i * 21));
    ctx.restore();
  }

  private drawGround(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const { theme } = this;
    const bottom = camY + VIEW_H + 40;
    const rock = mixHex(theme.fogHex, theme.groundHex, 0.22);
    const deep = mixHex(theme.fogHex, '#03070f', 0.6);
    for (const b of this.map.blocks) {
      if (b.x > camX + VIEW_W + 40 || b.x + b.w < camX - 40 || b.y > bottom) continue;
      const g = ctx.createLinearGradient(0, b.y, 0, b.y + 420);
      g.addColorStop(0, rock);
      g.addColorStop(1, deep);
      ctx.fillStyle = g;
      ctx.fillRect(b.x, b.y, b.w, bottom - b.y);
      this.drawCliff(ctx, b, bottom, camX);
      // Snow cap with drips over the edge
      ctx.fillStyle = theme.groundHex;
      ctx.beginPath();
      ctx.moveTo(b.x - 5, b.y);
      ctx.lineTo(b.x + b.w + 5, b.y);
      ctx.lineTo(b.x + b.w + 5, b.y + 10);
      for (let x = b.x + b.w; x > b.x; x -= 34) ctx.quadraticCurveTo(x - 9, b.y + 16 + Math.abs(Math.sin(x * 0.7)) * 14, x - 34 < b.x ? b.x - 5 : x - 34, b.y + 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = withAlpha(theme.accentHex, 0.28);
      ctx.fillRect(b.x - 5, b.y, b.w + 10, 3);
    }
  }

  /** Broken rock faces, veins of the world's light and things buried in the cliff. */
  private drawCliff(ctx: CanvasRenderingContext2D, b: QuestMap['blocks'][number], bottom: number, camX: number): void {
    const { theme } = this;
    ctx.save();
    ctx.beginPath();
    ctx.rect(b.x, b.y, b.w, bottom - b.y);
    ctx.clip();
    const i0 = Math.floor((Math.max(b.x, camX - 120) - b.x) / 96);
    const i1 = Math.ceil((Math.min(b.x + b.w, camX + VIEW_W + 120) - b.x) / 96);
    for (let i = i0; i <= i1; i++) {
      for (let r = 0; b.y + 18 + r * 74 < bottom; r++) {
        const n = i * 13 + r * 7 + Math.round(b.x);
        const x = b.x + i * 96 + (r % 2) * 48;
        const y = b.y + 18 + r * 74;
        const w = 78 + hash(n, 1) * 34;
        const h = 50 + hash(n, 2) * 26;
        ctx.fillStyle = hash(n, 3) > 0.5 ? 'rgba(255,255,255,0.055)' : 'rgba(3,8,16,0.2)';
        ctx.beginPath();
        ctx.moveTo(x, y + 9);
        ctx.lineTo(x + w * 0.4, y);
        ctx.lineTo(x + w, y + 13);
        ctx.lineTo(x + w * 0.86, y + h);
        ctx.lineTo(x + w * 0.2, y + h * 0.86);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.09)';
        ctx.fillRect(x + w * 0.2, y + 5, w * 0.5, 3);
        const find = hash(n, 4);
        if (find > 0.93) {
          // Glowing vein
          for (const [dx, hh] of [[0, 24], [11, 34], [22, 20]] as const) {
            ctx.fillStyle = withAlpha(theme.accentHex, 0.75);
            ctx.beginPath();
            ctx.moveTo(x + 24 + dx, y + 46);
            ctx.lineTo(x + 30 + dx, y + 46 - hh);
            ctx.lineTo(x + 36 + dx, y + 46);
            ctx.fill();
          }
        } else if (find < 0.045) {
          // Fossil spiral
          ctx.strokeStyle = 'rgba(235,240,250,0.4)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          for (let a = 0; a < 13; a += 0.4) ctx.lineTo(x + 46 + Math.cos(a) * a * 1.8, y + 32 + Math.sin(a) * a * 1.8);
          ctx.stroke();
        }
      }
    }
    // Icicles hang under the snow cap
    ctx.fillStyle = 'rgba(214,240,255,0.7)';
    for (let i = i0 * 3; i <= i1 * 3; i++) {
      const x = b.x + i * 32 + hash(i, 6) * 18;
      const l = 12 + hash(i, 7) * 34;
      if (hash(i, 8) < 0.4) continue;
      ctx.beginPath();
      ctx.moveTo(x - 4, b.y + 12);
      ctx.lineTo(x + 5, b.y + 12);
      ctx.lineTo(x, b.y + 16 + l);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawLedge(ctx: CanvasRenderingContext2D, p: Platform, t: number): void {
    const shiver = p.broken > 0 && p.broken < 0.75 ? Math.sin(t * 70) * 2 : 0;
    ctx.save();
    ctx.translate(p.x + shiver, p.y);
    if (p.ice || p.crumbles) {
      const g = ctx.createLinearGradient(0, 0, 0, 34);
      g.addColorStop(0, '#f0f9ff');
      g.addColorStop(0.4, '#93c5fd');
      g.addColorStop(1, '#1e40af');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(p.w, 0);
      ctx.lineTo(p.w - 16, 19);
      ctx.lineTo(p.w * 0.62, 25);
      ctx.lineTo(p.w * 0.45, 38);
      ctx.lineTo(p.w * 0.3, 22);
      ctx.lineTo(13, 18);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(15,36,64,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.w * 0.3, 0);
      ctx.lineTo(p.w * 0.36, 12);
      ctx.lineTo(p.w * 0.31, 22);
      ctx.moveTo(p.w * 0.7, 0);
      ctx.lineTo(p.w * 0.64, 13);
      ctx.stroke();
    } else {
      if (p.sway || p.lift) {
        ctx.strokeStyle = 'rgba(203,213,225,0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(14, -420);
        ctx.moveTo(p.w - 14, 0);
        ctx.lineTo(p.w - 14, -420);
        ctx.stroke();
      }
      ctx.fillStyle = '#5b3a20';
      ctx.strokeStyle = '#23140a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(0, 2, p.w, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7c5230';
      for (let x = 4; x < p.w - 10; x += 38) ctx.fillRect(x, 6, 32, 5);
      ctx.fillStyle = this.theme.groundHex;
      ctx.beginPath();
      ctx.roundRect(-3, -2, p.w + 6, 8, 4);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawBridge(ctx: CanvasRenderingContext2D): void {
    const b = this.map.bridge;
    if (!b) return;
    const built = this.mended ? Math.min(1, this.mendAge / 0.7) : 0;
    const planks = Math.floor(b.w / 34);
    ctx.fillStyle = '#6b4423';
    ctx.strokeStyle = '#23140a';
    ctx.lineWidth = 2;
    for (const x of [b.x - 12, b.x + b.w + 2]) {
      ctx.fillRect(x, b.y - 70, 10, 72);
      ctx.strokeRect(x, b.y - 70, 10, 72);
    }
    for (let i = 0; i < planks; i++) {
      const stub = i < 2 || i > planks - 3;
      if (!stub && i / planks > built) continue;
      const sag = Math.sin((i / planks) * Math.PI) * 5;
      ctx.fillStyle = i % 2 ? '#7c5230' : '#8a5e38';
      ctx.fillRect(b.x + i * 34, b.y + (built ? sag * 0.4 : stub ? 3 : 0), 31, 13);
      ctx.strokeRect(b.x + i * 34, b.y + (built ? sag * 0.4 : stub ? 3 : 0), 31, 13);
    }
    if (built >= 1) {
      ctx.strokeStyle = '#d6b98c';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(b.x - 7, b.y - 62);
      ctx.quadraticCurveTo(b.x + b.w / 2, b.y - 30, b.x + b.w + 7, b.y - 62);
      ctx.stroke();
    }
  }

  private flame(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, t: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(0, -size * 0.6, 2, 0, -size * 0.6, size * 4);
    glow.addColorStop(0, withAlpha(color, 0.5));
    glow.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(-size * 4, -size * 4.6, size * 8, size * 8);
    ctx.globalCompositeOperation = 'source-over';
    for (const [k, c] of [[1, color], [0.62, '#fde68a'], [0.32, '#ffffff']] as const) {
      const w = size * 0.62 * k;
      const h = size * 1.9 * k * (0.9 + Math.sin(t * 13 + x) * 0.1);
      const lean = Math.sin(t * 7 + x) * size * 0.22;
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(-w, 0);
      ctx.quadraticCurveTo(-w * 1.25, -h * 0.5, lean, -h);
      ctx.quadraticCurveTo(w * 1.25, -h * 0.5, w, 0);
      ctx.quadraticCurveTo(0, size * 0.3 * k, -w, 0);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawCamp(ctx: CanvasRenderingContext2D, x: number, y: number, lit: boolean, t: number): void {
    ctx.strokeStyle = '#4a2d17';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 20, y - 4);
    ctx.lineTo(x + 16, y - 13);
    ctx.moveTo(x + 20, y - 4);
    ctx.lineTo(x - 16, y - 13);
    ctx.stroke();
    if (lit) this.flame(ctx, x, y - 10, 19, '#f97316', t);
  }

  private drawBrazier(ctx: CanvasRenderingContext2D, b: (typeof this.fires)[number], t: number): void {
    const g = this.goals.find((q) => q.kind === 'light');
    const burn = g?.kind === 'light' ? g.burnSec : undefined;
    const left = burn ? 1 - (this.time - b.litAt) / burn : 1;
    const lit = b.litAt >= 0 && left > 0;
    const color = RUNE_COLORS[b.order] ?? '#f59e0b';
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#0b1220';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(b.x - 24, b.y - 52);
    ctx.lineTo(b.x + 24, b.y - 52);
    ctx.lineTo(b.x + 14, b.y - 32);
    ctx.lineTo(b.x + 6, b.y - 28);
    ctx.lineTo(b.x + 12, b.y);
    ctx.lineTo(b.x - 12, b.y);
    ctx.lineTo(b.x - 6, b.y - 28);
    ctx.lineTo(b.x - 14, b.y - 32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (lit) this.flame(ctx, b.x, b.y - 52, 14 + left * 11, color === RUNE_COLORS[0] ? '#f97316' : color, t);
    if (b.order) {
      const next = b.order === this.runeNext;
      const pulse = next ? 0.6 + Math.sin(t * 5) * 0.4 : lit ? 1 : 0.4;
      ctx.fillStyle = withAlpha(color, pulse);
      for (let i = 0; i < b.order; i++) {
        ctx.beginPath();
        ctx.arc(b.x - (b.order - 1) * 7 + i * 14, b.y - 104, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (burn && lit) {
      ctx.fillStyle = 'rgba(4,12,26,0.85)';
      ctx.fillRect(b.x - 26, b.y - 116, 52, 7);
      ctx.fillStyle = left < 0.3 ? '#fb7185' : '#fbbf24';
      ctx.fillRect(b.x - 25, b.y - 115, 50 * left, 5);
    }
  }

  private drawExit(ctx: CanvasRenderingContext2D, t: number): void {
    if (this.endless) return;
    const { x, y } = this.map.exit;
    const open = this.goal?.kind === 'exit';
    ctx.fillStyle = '#334155';
    ctx.fillRect(x + 26, y - 170, 8, 170);
    ctx.fillStyle = open ? '#34d399' : '#64748b';
    ctx.beginPath();
    ctx.moveTo(x + 26, y - 168);
    for (let i = 0; i <= 8; i++) ctx.lineTo(x + 26 - i * 9, y - 168 + Math.sin(t * 5 + i * 0.7) * i * 0.6);
    for (let i = 8; i >= 0; i--) ctx.lineTo(x + 26 - i * 9, y - 122 + Math.sin(t * 5 + i * 0.7) * i * 0.6);
    ctx.closePath();
    ctx.fill();
    if (open) {
      const beam = ctx.createLinearGradient(0, y - 300, 0, y);
      beam.addColorStop(0, 'rgba(52,211,153,0)');
      beam.addColorStop(1, `rgba(52,211,153,${0.3 + Math.sin(t * 4) * 0.1})`);
      ctx.fillStyle = beam;
      ctx.fillRect(x - 40, y - 300, 80, 300);
    }
  }

  private drawBarrier(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
    for (let i = 0; i < 7; i++) {
      const h = 150 + Math.sin(i * 2.1 + x) * 60;
      const px = x + (i - 3) * 13;
      const g = ctx.createLinearGradient(0, y - h, 0, y);
      g.addColorStop(0, '#f0f9ff');
      g.addColorStop(1, '#2563eb');
      ctx.fillStyle = g;
      ctx.globalAlpha = 0.82 + Math.sin(t * 3 + i) * 0.1;
      ctx.beginPath();
      ctx.moveTo(px - 11, y);
      ctx.lineTo(px + (i % 2 ? 4 : -4), y - h);
      ctx.lineTo(px + 11, y);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawHazard(ctx: CanvasRenderingContext2D, h: QuestMap['hazards'][number], t: number): void {
    if (this.calm) return;
    if (h.kind === 'spikes') {
      for (let x = h.x; x < h.x + h.w - 6; x += 17) {
        const g = ctx.createLinearGradient(x, 0, x + 17, 0);
        g.addColorStop(0, '#f0f9ff');
        g.addColorStop(1, '#3b82f6');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x, h.y + 4);
        ctx.lineTo(x + 8.5, h.y - 27 - ((x * 3) % 9));
        ctx.lineTo(x + 17, h.y + 4);
        ctx.fill();
      }
    } else if (h.kind === 'vent') {
      const live = this.ventLive(h.x);
      ctx.fillStyle = '#1c1917';
      ctx.beginPath();
      ctx.ellipse(h.x, h.y - 1, 30, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = live ? '#fb923c' : '#9a3412';
      ctx.lineWidth = 3;
      ctx.stroke();
      const n = live ? 9 : 2;
      for (let i = 0; i < n; i++) {
        const u = (t * (live ? 2.2 : 0.8) + i / n) % 1;
        ctx.fillStyle = `rgba(255,214,190,${(live ? 0.5 : 0.22) * (1 - u)})`;
        ctx.beginPath();
        ctx.arc(h.x + Math.sin(i * 2.3 + t * 6) * 10, h.y - u * (live ? 170 : 40), 8 + u * 20, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const x = this.boulderX(h);
      ctx.save();
      ctx.translate(x, h.y - 31);
      ctx.rotate(x / 32);
      const g = ctx.createRadialGradient(-10, -12, 4, 0, 0, 34);
      g.addColorStop(0, '#f8fafc');
      g.addColorStop(1, '#5b7ba6');
      ctx.fillStyle = g;
      ctx.strokeStyle = '#0f2440';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * Math.PI * 2;
        const r = 32 + Math.sin(i * 3.7) * 3;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-14, -10);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-6, 15);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawCoin(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
    ctx.save();
    ctx.translate(x, y + Math.sin(t * 3 + x * 0.02) * 3);
    ctx.scale(0.35 + Math.abs(Math.cos(t * 3.4 + x * 0.013)) * 0.65, 1);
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
    ctx.restore();
  }

  private drawItem(ctx: CanvasRenderingContext2D, kind: QuestItemKind, x: number, y: number, t: number): void {
    ctx.save();
    ctx.translate(x, y + Math.sin(t * 3 + x) * 4);
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 44);
    glow.addColorStop(0, 'rgba(253,224,71,0.5)');
    glow.addColorStop(1, 'rgba(253,224,71,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-44, -44, 88, 88);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#23140a';
    if (kind === 'firewood' || kind === 'timber') {
      const long = kind === 'timber' ? 30 : 20;
      for (const [ox, oy] of [[-4, 7], [5, 7], [0, -2]]) {
        ctx.fillStyle = '#8a5e38';
        ctx.beginPath();
        ctx.roundRect(ox - long, oy - 5, long * 2, 10, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e7c79a';
        ctx.beginPath();
        ctx.ellipse(ox + long - 3, oy, 3.5, 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-3, -9, 6, 22);
    } else if (kind === 'herb') {
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = 3;
      for (const a of [-0.6, 0, 0.6]) {
        ctx.beginPath();
        ctx.moveTo(0, 18);
        ctx.quadraticCurveTo(Math.sin(a) * 8, 2, Math.sin(a) * 22, -12);
        ctx.stroke();
        ctx.fillStyle = '#a5f3fc';
        for (let i = 0; i < 5; i++) {
          const b = (i / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(Math.sin(a) * 22 + Math.cos(b) * 5, -14 + Math.sin(b) * 5, 3.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(Math.sin(a) * 22, -14, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'gear') {
      ctx.rotate(t);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        ctx.lineTo(Math.cos(a) * (i % 4 < 2 ? 21 : 15), Math.sin(a) * (i % 4 < 2 ? 21 : 15));
      }
      ctx.closePath();
      ctx.moveTo(7, 0);
      ctx.arc(0, 0, 7, 0, Math.PI * 2, true);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.moveTo(-15, 11);
      ctx.lineTo(-9, -12);
      ctx.lineTo(8, -16);
      ctx.lineTo(17, 4);
      ctx.lineTo(4, 15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.moveTo(-3, -9);
      ctx.lineTo(7, -5);
      ctx.lineTo(0, 7);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawProp(ctx: CanvasRenderingContext2D, kind: PropKind, x: number, y: number, s: number, t: number): void {
    const { theme } = this;
    if (kind === 'lamp') {
      drawLampPost(ctx, x, y, theme.accentHex);
      return;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(8,16,30,0.75)';
    const shade = mixHex(theme.fogHex, '#ffffff', 0.12);
    if (kind === 'pine') {
      const sway = Math.sin(t * 1.1 + x) * 0.014;
      ctx.fillStyle = '#3b2a1c';
      ctx.fillRect(-7, -34, 14, 36);
      ctx.rotate(sway);
      for (let i = 0; i < 4; i++) {
        const w = 66 - i * 13;
        const top = -78 - i * 40;
        ctx.fillStyle = mixHex('#14532d', theme.fogHex, 0.35 - i * 0.05);
        ctx.beginPath();
        ctx.moveTo(-w, top + 54);
        ctx.quadraticCurveTo(0, top + 40, w, top + 54);
        ctx.lineTo(0, top - 16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = theme.groundHex;
        ctx.beginPath();
        ctx.moveTo(-w * 0.62, top + 28);
        ctx.quadraticCurveTo(-w * 0.2, top + 22, 0, top + 30);
        ctx.quadraticCurveTo(w * 0.15, top + 12, w * 0.3, top + 14);
        ctx.lineTo(0, top - 16);
        ctx.closePath();
        ctx.fill();
      }
    } else if (kind === 'cabin') {
      ctx.fillStyle = '#5b3a20';
      ctx.fillRect(-92, -104, 184, 106);
      ctx.strokeRect(-92, -104, 184, 106);
      ctx.fillStyle = '#6f4828';
      for (let i = 0; i < 5; i++) ctx.fillRect(-92, -100 + i * 21, 184, 13);
      ctx.fillStyle = '#2b190c';
      ctx.fillRect(-20, -70, 42, 72);
      ctx.fillStyle = '#fde68a';
      for (const wx of [-72, 42]) {
        ctx.fillRect(wx, -72, 34, 32);
        ctx.strokeRect(wx, -72, 34, 32);
        ctx.beginPath();
        ctx.moveTo(wx + 17, -72);
        ctx.lineTo(wx + 17, -40);
        ctx.moveTo(wx, -56);
        ctx.lineTo(wx + 34, -56);
        ctx.stroke();
      }
      ctx.fillStyle = '#475569';
      ctx.fillRect(48, -190, 24, 60);
      ctx.fillStyle = theme.groundHex;
      ctx.beginPath();
      ctx.moveTo(-116, -98);
      ctx.lineTo(0, -178);
      ctx.lineTo(116, -98);
      ctx.quadraticCurveTo(60, -112, 0, -146);
      ctx.quadraticCurveTo(-60, -112, -116, -98);
      ctx.fill();
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const u = (t * 0.28 + i / 4) % 1;
        ctx.fillStyle = `rgba(226,232,240,${0.34 * (1 - u)})`;
        ctx.beginPath();
        ctx.arc(60 + Math.sin(t + i) * 8 + u * 22, -194 - u * 80, 8 + u * 17, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'tent') {
      ctx.fillStyle = theme.accentHex;
      ctx.beginPath();
      ctx.moveTo(-82, 2);
      ctx.lineTo(0, -104);
      ctx.lineTo(82, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0b1220';
      ctx.beginPath();
      ctx.moveTo(-26, 2);
      ctx.lineTo(0, -84);
      ctx.lineTo(26, 2);
      ctx.fill();
    } else if (kind === 'fence') {
      ctx.fillStyle = '#6b4423';
      for (let i = 0; i < 5; i++) ctx.fillRect(-90 + i * 42, -46, 10, 48);
      ctx.fillRect(-94, -38, 190, 7);
      ctx.fillRect(-94, -20, 190, 7);
      ctx.fillStyle = theme.groundHex;
      ctx.fillRect(-94, -42, 190, 5);
    } else if (kind === 'crystal') {
      for (const [ox, h, w] of [[-26, 66, 15], [0, 118, 20], [26, 78, 15]] as const) {
        const g = ctx.createLinearGradient(ox - w, 0, ox + w, 0);
        g.addColorStop(0, '#e0f2fe');
        g.addColorStop(0.5, theme.accentHex);
        g.addColorStop(1, '#1e3a8a');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(ox - w, 2);
        ctx.lineTo(ox - w * 0.7, -h * 0.75);
        ctx.lineTo(ox + ox * 0.2, -h);
        ctx.lineTo(ox + w * 0.8, -h * 0.7);
        ctx.lineTo(ox + w, 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (kind === 'banner') {
      ctx.fillStyle = '#475569';
      ctx.fillRect(-4, -170, 8, 172);
      ctx.fillStyle = theme.accentHex;
      ctx.beginPath();
      ctx.moveTo(4, -166);
      ctx.lineTo(52 + Math.sin(t * 2.4 + x) * 5, -160);
      ctx.lineTo(48 + Math.sin(t * 2.4 + x + 1) * 7, -84);
      ctx.lineTo(28, -100);
      ctx.lineTo(4, -80);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = shade;
      for (const [bx, h] of [[-74, 146], [40, 92]] as const) {
        ctx.fillRect(bx, -h, 36, h + 2);
        ctx.strokeRect(bx, -h, 36, h + 2);
        ctx.fillStyle = theme.groundHex;
        ctx.fillRect(bx - 4, -h - 5, 44, 9);
        ctx.fillStyle = 'rgba(8,16,30,0.35)';
        for (let i = 0; i < h / 26 - 1; i++) ctx.fillRect(bx + (i % 2) * 12, -h + 18 + i * 26, 22, 3);
        ctx.fillStyle = shade;
      }
      ctx.beginPath();
      ctx.moveTo(-38, -128);
      ctx.quadraticCurveTo(-8, -138, 6, -104);
      ctx.lineTo(-4, -96);
      ctx.quadraticCurveTo(-14, -116, -38, -106);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawHero(ctx: CanvasRenderingContext2D, t: number): void {
    if (this.invuln > 0 && this.hurtT === 0 && this.storm <= 0 && this.slam === 'no' && this.guard === 0 && this.dashT === 0 && this.ending <= 0 && Math.floor(t * 16) % 2) ctx.globalAlpha = 0.5;
    if (this.dashT > 0) {
      ctx.fillStyle = withAlpha(this.color, 0.22);
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.ellipse(this.x - this.facing * i * 26, this.y - 40, 22, 38, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const base = {
      y: this.y, facing: this.facing, pose: this.pose, animTime: t, runPhase: this.runPhase,
      actionProgress: this.ender ? this.ender.move.pose(this.ender.u)[1] : this.actDur ? 1 - this.act / this.actDur : 0,
      footing: this.ender && this.ender.move.lift(this.ender.u) > 4 ? 'airborne' as const : this.grounded ? (Math.abs(this.vx) > 90 ? 'running' as const : 'planted' as const) : 'airborne' as const,
      scale: 1, isLofiYeti: true, characterId: this.hero.characterId, colorwayId: this.hero.colorwayId, customColors: this.hero.customColors,
      hatId: this.hero.hatId, scarfId: this.hero.scarfId, outfitId: this.hero.outfitId, weapon: 'hero' as const,
      squashX: 1 + this.squash * 0.7, squashY: 1 - this.squash, hp: this.hp, maxHp: this.maxHp, hideNameplate: true,
    };
    if (this.clones > 0) {
      const solid = ctx.globalAlpha;
      ctx.globalAlpha = 0.45;
      drawStickmanCharacter(ctx, { ...base, x: this.x - 62, animKey: this.cloneKeys[0] });
      if (this.clones > 1) drawStickmanCharacter(ctx, { ...base, x: this.x + 62, animKey: this.cloneKeys[1] });
      ctx.globalAlpha = solid;
    }
    ctx.save();
    poseEnder(ctx, this.ender, this.x, this.y, this.facing);
    drawStickmanCharacter(ctx, {
      ...base, x: this.x, animKey: this.heroKey, shielded: this.buffs.armor > 0 || this.guard > 0, raged: this.buffs.lantern > 0, flashHit: this.flash > 0,
    });
    ctx.restore();
    ctx.globalAlpha = 1;
    drawBolts(ctx, this.bolts, this.color);
  }

  private drawFoe(ctx: CanvasRenderingContext2D, f: Foe, t: number): void {
    const warn = f.state === 'tell' ? 1 - f.t / Math.max(0.01, f.tell) : 0;
    ctx.save();
    if (f.state === 'dead') {
      if (f.type === 'boss' && f.t > 0.9) {
        ctx.restore();
        return;
      }
      ctx.globalAlpha = Math.max(0, 1 - f.t / 0.9);
    }
    if (f.type === 'wolf') drawWolf(ctx, f.x, f.y, f.facing, f.run, f.state, warn, f.flash > 0, t);
    else if (f.type === 'sentry') drawSentry(ctx, f.x, f.y, warn, f.flash > 0, t);
    else if (f.type === 'warden' || f.type === 'stalker') {
      const cut = f.state === 'attack' ? Math.min(1, 0.2 + f.t / 0.36) : f.state === 'tell' ? 0.18 : 0;
      drawStickmanCharacter(ctx, {
        x: f.x, y: f.y, facing: f.facing, animKey: f.key, animTime: t, runPhase: f.run, scale: f.scale,
        pose: f.state === 'dead' ? 'down' : f.state === 'stun' ? 'hurt' : f.state === 'attack' || f.state === 'tell' ? 'slash1' : Math.abs(f.vx) > 20 ? 'run' : 'guard',
        actionProgress: cut, weapon: 'sword', customStroke: f.type === 'warden' ? '#64748b' : '#7e22ce', customAccent: f.type === 'warden' ? '#fbbf24' : '#e879f9',
        flashHit: f.flash > 0, hp: f.hp, maxHp: f.maxHp, hideNameplate: true,
      });
      if (f.type === 'warden' && f.state !== 'dead' && f.state !== 'attack') {
        ctx.save();
        ctx.translate(f.x + f.facing * 26, f.y - 52);
        ctx.scale(f.facing, 1);
        ctx.fillStyle = f.state === 'stun' || f.state === 'rest' ? '#475569' : '#94a3b8';
        ctx.strokeStyle = '#0b1220';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-9, -34);
        ctx.quadraticCurveTo(16, -30, 16, 0);
        ctx.quadraticCurveTo(14, 30, -5, 40);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(5, 0, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else {
      drawGolem(ctx, f.x, f.y, f.facing, f.scale, f.run, f.state, f.t, warn, f.flash > 0, f.type === 'boss' ? this.level.boss?.accentHex ?? '#38bdf8' : f.type === 'guardian' ? '#c084fc' : '#38bdf8', f.type === 'boss', t);
    }
    ctx.restore();
    if (f.state === 'dead') return;
    const top = f.type === 'sentry' ? f.y - 52 : f.y - f.h - 14;
    if (warn > 0) {
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 3;
      ctx.font = `800 ${22 + warn * 8}px Oxanium, sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeText('!', f.x, top - 12);
      ctx.fillText('!', f.x, top - 12);
    }
    if (f.type !== 'boss' && f.hp < f.maxHp) {
      ctx.fillStyle = 'rgba(5,12,26,0.85)';
      ctx.fillRect(f.x - 26, top, 52, 7);
      ctx.fillStyle = f.seal ? '#c084fc' : '#fb7185';
      ctx.fillRect(f.x - 25, top + 1, 50 * (f.hp / f.maxHp), 5);
    }
    if (f.seal) {
      ctx.strokeStyle = `rgba(192,132,252,${0.5 + Math.sin(t * 4) * 0.25})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(f.x, f.y - f.h / 2, f.h * 0.72, t, t + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  private drawShot(ctx: CanvasRenderingContext2D, q: Shot): void {
    if (q.ice) {
      ctx.save();
      ctx.translate(q.x, q.y);
      ctx.scale(Math.sign(q.vx), 1);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(125,211,252,0.7)';
      ctx.beginPath();
      ctx.arc(-22, 0, 44, -1.1, 1.1);
      ctx.quadraticCurveTo(4, 0, -22 + Math.cos(-1.1) * 44, Math.sin(-1.1) * 44);
      ctx.fill();
      ctx.restore();
      return;
    }
    const v = Math.hypot(q.vx, q.vy) || 1;
    const len = q.mine ? 34 + q.r * 2 : 22;
    const tx = q.x - (q.vx / v) * len;
    const ty = q.y - (q.vy / v) * len;
    const g = ctx.createLinearGradient(tx, ty, q.x, q.y);
    g.addColorStop(0, withAlpha(q.color, 0));
    g.addColorStop(1, q.color);
    ctx.strokeStyle = g;
    ctx.lineCap = 'round';
    ctx.lineWidth = q.r * (q.mine ? 1 : 1.5);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(q.x, q.y, q.r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawWave(ctx: CanvasRenderingContext2D, w: Wave, t: number): void {
    for (let i = 0; i < 4; i++) {
      const x = w.x - w.dir * i * 17;
      const h = (44 - i * 9) * Math.min(1, w.life * 3) * (0.85 + Math.sin(t * 30 + i) * 0.15);
      ctx.fillStyle = i % 2 ? '#93c5fd' : '#e0f2fe';
      ctx.beginPath();
      ctx.moveTo(x - 11, w.y + 2);
      ctx.lineTo(x + w.dir * 9, w.y - h);
      ctx.lineTo(x + 11, w.y + 2);
      ctx.fill();
    }
  }

  private drawMeteor(ctx: CanvasRenderingContext2D, m: Meteor): void {
    const k = clamp(1 - m.wait / 0.9, 0.1, 1);
    ctx.strokeStyle = `rgba(251,113,133,${0.4 + k * 0.5})`;
    ctx.fillStyle = `rgba(251,113,133,${0.12 + k * 0.16})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(m.x, m.y - 2, 62 * k, 13 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (m.wait > 0) return;
    const y = m.y - (1 - m.fall) * 620;
    ctx.fillStyle = '#e0f2fe';
    ctx.strokeStyle = '#1e40af';
    ctx.beginPath();
    ctx.moveTo(m.x, y);
    ctx.lineTo(m.x - 20, y - 58);
    ctx.lineTo(m.x, y - 96);
    ctx.lineTo(m.x + 20, y - 58);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  /** Marker over the objective, or an arrow at the edge pointing its way. */
  private drawPointer(ctx: CanvasRenderingContext2D, camX: number, camY: number, t: number): void {
    const target = this.target();
    if (!target || this.ending > 0) return;
    const sx = target.x - camX;
    const sy = target.y - camY - 150;
    const bob = Math.sin(t * 5) * 6;
    ctx.save();
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = 'rgba(4,10,22,0.8)';
    ctx.lineWidth = 3;
    if (sx > 60 && sx < VIEW_W - 60 && sy > 60 && sy < VIEW_H) {
      ctx.translate(target.x, target.y - 150 + bob);
      ctx.rotate(Math.PI / 2);
    } else {
      const ax = clamp(sx, 56, VIEW_W - 56);
      const ay = clamp(sy, 150, VIEW_H - 230);
      ctx.translate(camX + ax, camY + ay);
      ctx.rotate(Math.atan2(sy - ay, sx - ax || 0.01));
      ctx.translate(bob, 0);
    }
    ctx.beginPath();
    ctx.moveTo(17, 0);
    ctx.lineTo(-10, -14);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-10, 14);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }
}

/** Frost wolf, about 90 px nose to tail, standing on y. */
export function drawWolf(
  ctx: CanvasRenderingContext2D, x: number, y: number, facing: number, run: number, state: string, warn: number, flash: boolean, t: number
): void {
  const leap = state === 'attack';
  const crouch = warn * 9;
  const moving = state === 'chase' || state === 'idle';
  const bob = moving ? Math.abs(Math.sin(run)) * 4 : Math.sin(t * 3) * 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(2,8,23,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 40, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.scale(facing, 1);
  if (leap) ctx.rotate(-0.2);
  ctx.translate(0, -bob);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const fur = flash ? '#ffffff' : '#7f9cc4';
  const dark = flash ? '#ffffff' : '#3d5478';
  const legs = (offset: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 8;
    for (const [hx, ph] of [[-24, 0], [20, Math.PI * 0.8]] as const) {
      const sw = leap ? (hx > 0 ? 0.9 : -0.9) : moving ? Math.sin(run + ph + offset) * 0.75 : 0;
      const kx = hx + Math.sin(sw) * 13;
      const ky = -17 + crouch * 0.4;
      const lift = moving ? Math.max(0, Math.cos(run + ph + offset)) * 7 : 0;
      ctx.beginPath();
      ctx.moveTo(hx, -30 + crouch);
      ctx.lineTo(kx + (hx > 0 ? 3 : -5), ky);
      ctx.lineTo(kx + Math.sin(sw) * 9, -2 + bob - lift);
      ctx.stroke();
    }
  };
  legs(Math.PI, dark);
  // Tail
  ctx.strokeStyle = dark;
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(-32, -38 + crouch);
  ctx.quadraticCurveTo(-54, -44 + Math.sin(t * 6) * 6, -62, -28 + Math.sin(t * 6) * 8);
  ctx.stroke();
  ctx.fillStyle = fur;
  ctx.strokeStyle = '#0f1c33';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-36, -40 + crouch);
  ctx.quadraticCurveTo(-12, -52 + crouch, 14, -52 + crouch);
  ctx.lineTo(20, -60 + crouch);
  ctx.lineTo(26, -50 + crouch);
  ctx.quadraticCurveTo(36, -36 + crouch, 24, -23 + crouch);
  ctx.quadraticCurveTo(0, -20 + crouch, -22, -25 + crouch);
  ctx.quadraticCurveTo(-40, -26 + crouch, -36, -40 + crouch);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Icy hackles
  ctx.fillStyle = '#e0f2fe';
  for (let i = 0; i < 5; i++) {
    const bx = -24 + i * 9;
    ctx.beginPath();
    ctx.moveTo(bx, -45 - i + crouch);
    ctx.lineTo(bx - 4, -57 - i - warn * 6 + crouch);
    ctx.lineTo(bx + 8, -47 - i + crouch);
    ctx.fill();
  }
  legs(0, fur);
  // Head
  ctx.translate(30, -48 + crouch * 1.3);
  ctx.rotate(leap ? -0.15 : warn * 0.2);
  const jaw = leap ? 0.5 : warn * 0.3;
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(4, 6);
  ctx.lineTo(26, 9 + jaw * 14);
  ctx.lineTo(8, 14 + jaw * 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = fur;
  ctx.beginPath();
  ctx.moveTo(-13, 3);
  ctx.lineTo(-9, -13);
  ctx.lineTo(-4, -26);
  ctx.lineTo(4, -13);
  ctx.quadraticCurveTo(16, -9, 31, 1);
  ctx.lineTo(29, 7);
  ctx.lineTo(8, 9);
  ctx.quadraticCurveTo(-8, 12, -13, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#0b1220';
  ctx.beginPath();
  ctx.arc(30, 2, 3, 0, Math.PI * 2);
  ctx.fill();
  if (jaw > 0.05) {
    ctx.fillStyle = '#ffffff';
    for (const fx of [16, 22]) {
      ctx.beginPath();
      ctx.moveTo(fx - 2, 7);
      ctx.lineTo(fx, 13);
      ctx.lineTo(fx + 2, 7);
      ctx.fill();
    }
  }
  ctx.fillStyle = warn > 0 || leap ? '#f43f5e' : '#fde047';
  ctx.beginPath();
  ctx.ellipse(7, -4, 3.6, 2, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSentry(ctx: CanvasRenderingContext2D, x: number, y: number, warn: number, flash: boolean, t: number): void {
  ctx.save();
  ctx.translate(x, y);
  const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 62);
  glow.addColorStop(0, warn > 0 ? 'rgba(251,113,133,0.6)' : 'rgba(56,189,248,0.4)');
  glow.addColorStop(1, 'rgba(56,189,248,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-62, -62, 124, 124);
  for (let i = 0; i < 4; i++) {
    const a = t * (1.6 + warn * 7) + (i / 4) * Math.PI * 2;
    const r = 34 - warn * 9;
    ctx.save();
    ctx.translate(Math.cos(a) * r, Math.sin(a) * r * 0.5);
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(4, 0);
    ctx.lineTo(0, 9);
    ctx.lineTo(-4, 0);
    ctx.fill();
    ctx.restore();
  }
  ctx.strokeStyle = '#0f2440';
  ctx.lineWidth = 2.5;
  ctx.fillStyle = flash ? '#ffffff' : '#60a5fa';
  ctx.beginPath();
  ctx.moveTo(0, -32);
  ctx.lineTo(19, -6);
  ctx.lineTo(0, 32);
  ctx.lineTo(-19, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = flash ? '#ffffff' : '#dbeafe';
  ctx.beginPath();
  ctx.moveTo(0, -32);
  ctx.lineTo(0, 32);
  ctx.lineTo(-19, -6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#0b1220';
  ctx.beginPath();
  ctx.ellipse(0, -5, 10, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = warn > 0 ? '#fb7185' : '#fde047';
  ctx.beginPath();
  ctx.arc(0, -5, 4 + warn * 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Stacked ice boulders around a lit core; the boss wears a crown of spikes. */
function drawGolem(
  ctx: CanvasRenderingContext2D, x: number, y: number, facing: number, scale: number, run: number,
  state: string, age: number, warn: number, flash: boolean, core: string, crowned: boolean, t: number
): void {
  const slam = state === 'attack' ? Math.min(1, age / 0.12) : 0;
  const raise = state === 'tell' ? warn : state === 'attack' ? 1 - slam : 0;
  const breathe = Math.sin(t * 2.2) * 1.6;
  const step = Math.sin(run) * 9;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(2,8,23,0.32)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 56 * scale, 9 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.scale(facing * scale, scale);
  ctx.lineJoin = 'round';
  const rock = (cx: number, cy: number, rx: number, ry: number, seed: number, tone = 0) => {
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const k = 0.9 + Math.sin(i * 2.7 + seed) * 0.12;
      ctx.lineTo(cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k);
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
    g.addColorStop(0, flash ? '#ffffff' : '#e0f2fe');
    g.addColorStop(0.5, flash ? '#ffffff' : tone ? '#5b7ba6' : '#7ea6d6');
    g.addColorStop(1, flash ? '#ffffff' : '#223d63');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#0f2440';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  };
  const arm = (front: boolean) => {
    const sway = Math.sin(run + (front ? 0 : Math.PI)) * 0.25;
    const a = front ? 0.5 + sway + raise * 2.5 - slam * 0.1 : 0.25 - sway + raise * 2.3;
    const sx = front ? 24 : -20;
    const sy = -76 + breathe;
    const ex = sx + Math.sin(a) * 24;
    const ey = sy + Math.cos(a) * 24;
    rock(ex, ey, 12, 14, front ? 1 : 2, front ? 0 : 1);
    rock(ex + Math.sin(a + 0.35) * 26, ey + Math.cos(a + 0.35) * 26, 17, 17, front ? 5 : 6, front ? 0 : 1);
  };
  const lean = slam ? 0.2 : -raise * 0.12;
  rock(-16 - step, -13, 15, 14, 3, 1);
  rock(17 + step, -13, 16, 14, 4);
  ctx.save();
  ctx.rotate(lean);
  arm(false);
  rock(0, -38 + breathe * 0.4, 28, 20, 7, 1);
  rock(0, -68 + breathe, 38, 30, 8);
  const pulse = 0.65 + Math.sin(t * 4) * 0.2 + warn * 0.4;
  const glow = ctx.createRadialGradient(6, -66, 2, 6, -66, 26);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(0.35, core);
  glow.addColorStop(1, withAlpha(core, 0));
  ctx.globalAlpha *= Math.min(1, pulse);
  ctx.fillStyle = glow;
  ctx.fillRect(-20, -92, 52, 52);
  ctx.globalAlpha = 1;
  rock(12, -104 + breathe, 17, 15, 9);
  if (crowned) {
    ctx.fillStyle = core;
    ctx.strokeStyle = '#0f2440';
    for (let i = 0; i < 5; i++) {
      const cx = -2 + i * 7;
      ctx.beginPath();
      ctx.moveTo(cx - 5, -114 + breathe);
      ctx.lineTo(cx, -134 - (i === 2 ? 10 : 0) + breathe);
      ctx.lineTo(cx + 5, -114 + breathe);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.fillStyle = warn > 0 ? '#fb7185' : core;
  ctx.fillRect(12, -107 + breathe, 6, 4);
  ctx.fillRect(21, -107 + breathe, 6, 4);
  arm(true);
  ctx.restore();
  ctx.restore();
}
