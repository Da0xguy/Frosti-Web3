import { clampLevel, lateGame } from '../data/levelCount';
import { MAPS_BEYOND_TEN } from './questMapsBeyondTen';
/** Ten authored quest maps. Shared by the quest, the level map and the star goals. */

export type FoeKind = 'wolf' | 'sentry' | 'warden' | 'golem' | 'stalker' | 'guardian';
export type PropKind = 'cabin' | 'pine' | 'lamp' | 'ruin' | 'crystal' | 'banner' | 'fence' | 'tent';
export type QuestPower = 'shield' | 'magnet' | 'heal' | 'rage' | 'slow_mo' | 'mega_shot' | 'frost_blade' | 'triple_shot';

export type QuestGoal =
  | { kind: 'talk'; npc: string; label: string }
  | { kind: 'collect'; item: QuestItemKind; count: number; label: string }
  | { kind: 'light'; count: number; label: string; ordered?: boolean; burnSec?: number }
  | { kind: 'mend'; label: string }
  | { kind: 'rescue'; label: string }
  | { kind: 'slay'; label: string }
  | { kind: 'boss'; label: string }
  | { kind: 'exit'; label: string };

export type QuestItemKind = 'firewood' | 'herb' | 'timber' | 'gear' | 'flint';

export interface Block { x: number; w: number; y: number }
export interface Ledge { x: number; y: number; w: number; sway?: number; lift?: number; crumbles?: boolean; ice?: boolean }
export interface QuestMap {
  level: number;
  length: number;
  topY: number;
  blocks: Block[];
  ledges: Ledge[];
  /** Broken bridge: solid once mended. */
  bridge: { x: number; w: number; y: number; postX: number } | null;
  foes: { kind: FoeKind; x: number; y: number; seal?: boolean }[];
  items: { kind: QuestItemKind; x: number; y: number }[];
  coins: { x: number; y: number }[];
  braziers: { x: number; y: number; order: number }[];
  npcs: { id: string; name: string; look: string; x: number; y: number; line: string }[];
  cub: { x: number; y: number } | null;
  hazards: { kind: 'spikes' | 'vent' | 'boulder'; x: number; y: number; w: number }[];
  powers: { kind: QuestPower; x: number; y: number }[];
  props: { kind: PropKind; x: number; y: number; s: number }[];
  checkpoints: { x: number; y: number }[];
  start: { x: number; y: number };
  exit: { x: number; y: number };
  arena: { x0: number; x1: number; y: number } | null;
  goals: QuestGoal[];
}

const BASE_Y = 560;

export class Build {
  blocks: Block[] = [];
  ledges: Ledge[] = [];
  bridge: QuestMap['bridge'] = null;
  foes: QuestMap['foes'] = [];
  items: QuestMap['items'] = [];
  coins: QuestMap['coins'] = [];
  braziers: QuestMap['braziers'] = [];
  npcs: QuestMap['npcs'] = [];
  cub: QuestMap['cub'] = null;
  hazards: QuestMap['hazards'] = [];
  powers: QuestMap['powers'] = [];
  props: QuestMap['props'] = [];
  checkpoints: QuestMap['checkpoints'] = [];
  arena: QuestMap['arena'] = null;
  exitAt = { x: 0, y: BASE_Y };
  private x = -400;
  private y = BASE_Y;
  private at = 0;

  /** New stretch of ground. Everything placed next is measured from its left edge. */
  land(w: number, step = 0): this {
    this.y -= step;
    this.at = this.x;
    this.blocks.push({ x: this.x, w, y: this.y });
    this.x += w;
    return this;
  }
  gap(w: number): this {
    this.x += w;
    return this;
  }
  /** Islands across a gap that would otherwise be too wide. */
  islands(count: number, w: number, space: number, opts: Partial<Ledge> = {}): this {
    let x = this.x + space;
    for (let i = 0; i < count; i++) {
      this.ledges.push({ x, y: this.y - (i % 2) * 34, w, ...opts, ...(opts.sway ? { sway: opts.sway * (i % 2 ? -1 : 1) } : {}) });
      this.coins.push({ x: x + w / 2, y: this.y - 70 - (i % 2) * 34 });
      x += w + space;
    }
    this.x = x;
    return this;
  }
  broken(w: number): this {
    this.bridge = { x: this.x, w, y: this.y, postX: this.x - 60 };
    this.x += w;
    return this;
  }
  ledge(dx: number, up: number, w: number, opts: Partial<Ledge> = {}): this {
    this.ledges.push({ x: this.at + dx, y: this.y - up, w, ...opts });
    return this;
  }
  foe(kind: FoeKind, dx: number, up = 0, seal = false): this {
    this.foes.push({ kind, x: this.at + dx, y: this.y - up, seal });
    return this;
  }
  item(kind: QuestItemKind, dx: number, up = 0): this {
    this.items.push({ kind, x: this.at + dx, y: this.y - up - 24 });
    return this;
  }
  row(dx: number, up: number, n = 4, arc = 0): this {
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) : 0.5;
      this.coins.push({ x: this.at + dx + i * 42, y: this.y - up - 30 - arc * 4 * u * (1 - u) });
    }
    return this;
  }
  brazier(dx: number, up = 0, order = 0): this {
    this.braziers.push({ x: this.at + dx, y: this.y - up, order });
    return this;
  }
  npc(id: string, name: string, look: string, dx: number, line: string): this {
    this.npcs.push({ id, name, look, x: this.at + dx, y: this.y, line });
    return this;
  }
  lost(dx: number, up = 0): this {
    this.cub = { x: this.at + dx, y: this.y - up };
    return this;
  }
  spikes(dx: number, w = 90): this {
    this.hazards.push({ kind: 'spikes', x: this.at + dx, y: this.y, w });
    return this;
  }
  vent(dx: number): this {
    this.hazards.push({ kind: 'vent', x: this.at + dx, y: this.y, w: 60 });
    return this;
  }
  boulder(dx: number, w = 320): this {
    this.hazards.push({ kind: 'boulder', x: this.at + dx, y: this.y, w });
    return this;
  }
  power(kind: QuestPower, dx: number, up = 0): this {
    this.powers.push({ kind, x: this.at + dx, y: this.y - up - 34 });
    return this;
  }
  prop(kind: PropKind, dx: number, s = 1): this {
    this.props.push({ kind, x: this.at + dx, y: this.y, s });
    return this;
  }
  save(dx: number): this {
    this.checkpoints.push({ x: this.at + dx, y: this.y });
    return this;
  }
  ring(dx: number, w: number): this {
    this.arena = { x0: this.at + dx, x1: this.at + dx + w, y: this.y };
    return this;
  }
  exit(dx: number): this {
    this.exitAt = { x: this.at + dx, y: this.y };
    return this;
  }
  /** Fills quiet stretches with extra foes and keeps only the pickups that matter. */
  private harden(level: number): void {
    const extra: FoeKind[] = level < 3 ? ['wolf'] : level < 6 ? ['wolf', 'stalker', 'sentry'] : level < 16 ? ['stalker', 'warden', 'sentry', 'wolf'] : ['stalker', 'warden', 'golem', 'sentry'];
    let n = level;
    this.blocks.forEach((b, i) => {
      const here = this.foes.filter((f) => f.x > b.x && f.x < b.x + b.w).length;
      const arena = this.arena && this.arena.x0 < b.x + b.w && this.arena.x1 > b.x;
      if (i < 2 || b.w < 500 || here > (level < 4 ? 1 : level < 21 ? 2 : 3) || arena) return;
      const taken = [
        ...this.npcs.map((q) => q.x), ...this.checkpoints.map((q) => q.x), ...this.hazards.map((q) => q.x + q.w / 2), ...this.foes.map((q) => q.x), this.exitAt.x,
      ];
      for (const u of [0.72, 0.5, 0.86, 0.36]) {
        const x = Math.round(b.x + b.w * u);
        if (taken.some((q) => Math.abs(q - x) < 105)) continue;
        this.foes.push({ kind: extra[n++ % extra.length], x, y: b.y, seal: false });
        break;
      }
    });
    const heal = this.powers.filter((p) => p.kind === 'heal').slice(-1);
    const boost = this.powers.filter((p) => p.kind !== 'heal');
    // Short levels carry one pickup, the long ones a heal and a weapon
    this.powers = level < 4 ? [...boost.slice(-1), ...heal].slice(0, 1) : [...heal, ...boost.slice(-1)];
  }

  done(level: number, goals: QuestGoal[]): QuestMap {
    this.harden(level);
    const ys = [...this.blocks.map((b) => b.y), ...this.ledges.map((l) => l.y)];
    return {
      level, length: this.x, topY: Math.min(...ys), blocks: this.blocks, ledges: this.ledges, bridge: this.bridge,
      foes: this.foes, items: this.items, coins: this.coins, braziers: this.braziers, npcs: this.npcs, cub: this.cub,
      hazards: this.hazards, powers: this.powers, props: this.props, checkpoints: this.checkpoints,
      start: { x: 0, y: BASE_Y }, exit: this.exitAt, arena: this.arena, goals,
    };
  }
}

/** Every map opens on the same safe 400 px behind the hero, then goes its own way. */
const MAPS: ((b: Build) => QuestGoal[])[] = [
  // 1 · Village street, three cabins, a gentle hill
  (b) => {
    b.land(1150).prop('cabin', 520).prop('lamp', 760).prop('pine', 900, 1.1).npc('oren', 'Elder Oren', 'walrus', 620, 'The hearth is out. Bring three bundles of firewood and light it again.').row(800, 0, 5);
    b.land(620, 60).foe('wolf', 380).item('firewood', 480).prop('pine', 120).prop('pine', 560, 1.3);
    b.land(700, 60).ledge(180, 110, 190).item('firewood', 270, 110).row(210, 110, 3).foe('wolf', 520).prop('cabin', 420, 0.9);
    b.gap(150).land(760, -40).save(80).power('heal', 200).row(300, 0, 6, 60).foe('sentry', 560).prop('fence', 460).prop('pine', 680, 1.2);
    b.land(620, -60).item('firewood', 260).foe('wolf', 380).ledge(300, 115, 170).power('frost_blade', 380, 115).prop('lamp', 540);
    b.land(900, -20).brazier(420).prop('cabin', 640, 1.2).prop('banner', 300).row(120, 0, 4).exit(740);
    return [
      { kind: 'talk', npc: 'oren', label: 'Talk to Elder Oren' },
      { kind: 'collect', item: 'firewood', count: 3, label: 'Gather firewood' },
      { kind: 'light', count: 1, label: 'Light the village hearth' },
      { kind: 'exit', label: 'Rest at the lodge' },
    ];
  },
  // 2 · Terraced pine forest, herbs up in the branches
  (b) => {
    b.land(900).prop('pine', 460, 1.3).prop('tent', 560).npc('kora', 'Mama Kora', 'scallop', 640, 'Five frost herbs, quickly. The storm is an hour out.').prop('pine', 800);
    b.land(780, 70).ledge(160, 115, 170).item('herb', 240, 115).ledge(400, 225, 170).item('herb', 480, 225).row(420, 225, 3).foe('wolf', 560).prop('pine', 90, 1.5).prop('pine', 680, 1.2);
    b.gap(180).land(520, 40).foe('sentry', 260).item('herb', 420).spikes(140, 80).prop('pine', 340, 1.4);
    b.gap(170).land(860, -70).save(70).ledge(200, 110, 150).ledge(410, 210, 150, { sway: 60 }).item('herb', 480, 215).power('magnet', 270, 110).foe('wolf', 380).foe('wolf', 640).row(560, 0, 5).prop('pine', 740, 1.6);
    b.land(640, -50).power('triple_shot', 120).foe('sentry', 380).ledge(280, 120, 210).row(300, 120, 4).prop('pine', 520, 1.2);
    b.gap(200).land(1000, 20).foe('warden', 300).item('herb', 480).row(560, 0, 4).prop('tent', 760).prop('lamp', 700).exit(840);
    return [
      { kind: 'collect', item: 'herb', count: 5, label: 'Pick frost herbs' },
      { kind: 'exit', label: 'Reach the healer’s camp' },
    ];
  },
  // 3 · River gorge: timber on both banks, then mend the bridge
  (b) => {
    b.land(980).prop('cabin', 480, 0.9).npc('borin', 'Wright Borin', 'cetus', 620, 'Three good timbers and I can span that stream.').row(760, 0, 4);
    b.gap(160).land(420, 50).foe('wolf', 240).item('timber', 330).prop('pine', 120);
    b.islands(3, 130, 110, { sway: 50 }).land(560, 0).save(60).foe('sentry', 260).foe('wolf', 420).power('shield', 160).prop('ruin', 480);
    b.land(620, 100).ledge(150, 115, 160).ledge(370, 215, 160).item('timber', 450, 215).row(390, 215, 3).foe('warden', 420).prop('pine', 560, 1.3);
    b.gap(190).land(520, -100).spikes(180, 110).item('timber', 420).foe('sentry', 360, 0).power('heal', 90);
    b.land(460, -40).save(120).prop('banner', 380);
    b.broken(680).land(1000, 0).foe('warden', 320).foe('wolf', 480).row(200, 0, 6).power('frost_blade', 120).prop('cabin', 760).exit(860);
    return [
      { kind: 'collect', item: 'timber', count: 3, label: 'Find bridge timber' },
      { kind: 'mend', label: 'Mend the bridge' },
      { kind: 'exit', label: 'Cross to the far bank' },
    ];
  },
  // 4 · Dark pines out and back: the way home is the hard part
  (b) => {
    b.land(1000).prop('cabin', 420).npc('kora', 'Mama Kora', 'scallop', 330, 'Pip ran into the dark pines. Please bring him home.').prop('lamp', 560).exit(300).row(700, 0, 4);
    b.land(560, 60).foe('wolf', 340).prop('pine', 140, 1.6).prop('pine', 480, 1.4);
    b.gap(170).land(700, 0).ledge(200, 110, 190).row(220, 110, 4).foe('wolf', 380).foe('stalker', 560).prop('pine', 90, 1.7).prop('pine', 620, 1.5);
    b.land(480, -70).save(80).spikes(240, 90).power('triple_shot', 390).prop('pine', 180, 1.3);
    b.gap(180).land(640, 30).foe('sentry', 260).foe('wolf', 460).ledge(330, 115, 170).power('heal', 410, 115).prop('pine', 560, 1.8);
    b.land(620, 80).foe('stalker', 300).row(120, 0, 4).prop('ruin', 480).prop('pine', 200, 1.5);
    b.gap(160).land(900, -40).foe('warden', 340).lost(620).prop('crystal', 700).prop('pine', 480, 1.6).row(420, 0, 4);
    return [
      { kind: 'rescue', label: 'Find Pip in the dark pines' },
      { kind: 'exit', label: 'Bring Pip home' },
    ];
  },
  // 5 · Mirror lake: breaking floes, then the Hollow Warden
  (b) => {
    b.land(820).prop('banner', 480).npc('bram', 'Scout Bram', 'ika', 560, 'Keep moving on the floes. They will not hold you twice.').power('shield', 700);
    b.islands(4, 150, 95, { crumbles: true, ice: true }).land(460, 0).save(80).foe('sentry', 280).row(120, 0, 4);
    b.gap(170).land(560, 40).foe('wolf', 260).foe('wolf', 420).spikes(140, 70).prop('crystal', 500);
    b.islands(5, 120, 105, { crumbles: true, ice: true }).land(520, -40).save(70).foe('warden', 320).power('heal', 440).row(140, 0, 4);
    b.gap(200).land(420, 0).foe('golem', 250).power('rage', 90).prop('ruin', 360);
    b.land(1500, 0).save(60).power('frost_blade', 120).ring(180, 1160).ledge(400, 125, 180).ledge(980, 125, 180).prop('crystal', 180, 1.6).prop('crystal', 1340, 1.6).exit(1400);
    return [
      { kind: 'boss', label: 'Cross the floes and defeat the Hollow Warden' },
      { kind: 'exit', label: 'Leave the lake' },
    ];
  },
  // 6 · Crystal cave: strike four braziers in the order the runes glow
  (b) => {
    b.land(760).prop('crystal', 420).prop('crystal', 560, 1.4).npc('oren', 'Elder Oren', 'walrus', 480, 'Wake the braziers one rune at a time: one, two, three, four.').row(600, 0, 3);
    b.land(620, 70).foe('sentry', 260).brazier(480, 0, 3).prop('crystal', 100, 1.5);
    b.land(700, 90).ledge(140, 115, 160).ledge(340, 225, 180).brazier(430, 225, 1).foe('stalker', 520).row(360, 0, 4).prop('crystal', 620, 1.2);
    b.gap(200).land(560, -60).save(60).spikes(180, 120).foe('golem', 420).power('shield', 90);
    b.islands(3, 130, 110, { lift: 60 }).land(680, 0).foe('sentry', 200).foe('sentry', 420).brazier(560, 0, 4).power('heal', 90).prop('crystal', 320, 1.7);
    b.land(640, -80).ledge(180, 120, 150, { sway: 70 }).ledge(400, 230, 170).brazier(480, 230, 2).foe('stalker', 360).row(200, 120, 3).power('triple_shot', 560);
    b.gap(180).land(820, 0).foe('warden', 260).foe('stalker', 420).row(500, 0, 5).prop('ruin', 640).exit(700);
    return [
      { kind: 'light', count: 4, ordered: true, label: 'Light the runes in order' },
      { kind: 'exit', label: 'Take the Heart Crystal out' },
    ];
  },
  // 7 · Howling Pass: a long climb where torches will not stay lit
  (b) => {
    b.land(760).prop('banner', 480).npc('bram', 'Scout Bram', 'ika', 560, 'Three torches, all burning at once. The wind gives you a minute.').row(620, 0, 3);
    b.land(480, 80).brazier(360).foe('wolf', 220).prop('ruin', 100);
    b.land(460, 90).vent(180).vent(330).row(150, 60, 5, 40);
    b.land(620, 80).save(60).foe('stalker', 300).ledge(260, 115, 170).power('magnet', 340, 115).foe('warden', 500);
    b.gap(210).land(480, 40).vent(200).brazier(380).foe('sentry', 300).power('shield', 90);
    b.islands(3, 120, 120, { lift: 70 }).land(620, 40).save(60).boulder(160, 380).foe('golem', 460).power('heal', 110);
    b.land(560, 80).foe('stalker', 260).foe('stalker', 420).spikes(140, 90).row(260, 0, 4);
    b.gap(220).land(980, -60).foe('warden', 260).brazier(520).power('frost_blade', 120).prop('banner', 640).row(600, 0, 4).exit(840);
    return [
      { kind: 'light', count: 3, burnSec: 62, label: 'Keep three torches burning' },
      { kind: 'exit', label: 'Clear the pass' },
    ];
  },
  // 8 · Watchtower: the route goes up, not along
  (b) => {
    b.land(840).prop('ruin', 480, 1.3).npc('borin', 'Wright Borin', 'cetus', 580, 'Four lamp gears fell through this tower. I need them all.').row(660, 0, 3);
    b.land(1240, 0).prop('ruin', 200, 1.6).prop('ruin', 1080, 1.6).foe('golem', 700).spikes(420, 120)
      .ledge(120, 115, 220).ledge(420, 215, 200, { sway: 60 }).ledge(740, 315, 230).ledge(480, 425, 200).ledge(160, 530, 230).ledge(460, 640, 210, { lift: 50 }).ledge(780, 740, 260)
      .item('gear', 850, 315).foe('sentry', 560, 425).item('gear', 270, 530).foe('stalker', 260, 530).foe('warden', 900, 740).item('gear', 980, 740)
      .row(150, 115, 4).row(780, 315, 4).row(500, 640, 4).power('heal', 200, 115).power('triple_shot', 820, 740);
    b.gap(200).land(560, 0).save(60).boulder(140, 340).foe('stalker', 420).power('shield', 90);
    b.islands(4, 105, 125, { lift: 80 }).land(620, 60).foe('sentry', 220).foe('sentry', 420).foe('golem', 520);
    b.land(980, 80).save(60).ledge(200, 115, 170).ledge(430, 225, 180, { sway: 70 }).item('gear', 520, 225).foe('stalker', 380).foe('warden', 560).row(560, 0, 5).prop('ruin', 820, 1.4).exit(860);
    return [
      { kind: 'collect', item: 'gear', count: 4, label: 'Recover the lamp gears' },
      { kind: 'exit', label: 'Reach the tower lift' },
    ];
  },
  // 9 · Low gravity: wide leaps between shards, four sealed guardians
  (b) => {
    b.land(780).prop('crystal', 460, 1.4).npc('oren', 'Elder Oren', 'walrus', 560, 'Four seals bind the Guardian’s power. Break their keepers.').power('rage', 700);
    b.gap(330).land(620, 60).foe('guardian', 380, 0, true).foe('sentry', 200).ledge(200, 170, 200).row(220, 170, 4).prop('crystal', 560, 1.6);
    b.islands(2, 130, 240, { lift: 90 }).land(560, 60).save(60).foe('guardian', 360, 0, true).foe('stalker', 220).power('heal', 90);
    b.gap(340).land(700, 80).ledge(140, 190, 180).ledge(400, 360, 200).foe('guardian', 500, 360, true).foe('stalker', 420).foe('sentry', 560).row(420, 360, 4).power('frost_blade', 220, 190);
    b.gap(380).land(480, -90).save(60).spikes(160, 170).foe('golem', 400).power('mega_shot', 80);
    b.islands(3, 110, 260, { sway: 90 }).land(1080, 0).foe('guardian', 460, 0, true).foe('stalker', 300).foe('warden', 620).row(660, 0, 5).prop('crystal', 820, 1.8).exit(920);
    return [
      { kind: 'slay', label: 'Break the four seal keepers' },
      { kind: 'exit', label: 'Enter the guardian gate' },
    ];
  },
  // 10 · Citadel: every trick so far, the Overlord, then the beacon
  (b) => {
    b.land(740).prop('banner', 440).prop('banner', 640).power('shield', 660);
    b.islands(4, 125, 120, { crumbles: true }).land(560, 40).foe('stalker', 260).foe('warden', 420).vent(160).row(180, 0, 4);
    b.land(600, 90).save(60).boulder(120, 400).foe('golem', 440).item('flint', 540).power('heal', 90);
    b.gap(220).land(720, 0).ledge(140, 115, 150).ledge(340, 225, 160, { sway: 80 }).ledge(560, 325, 150).item('flint', 630, 325).foe('sentry', 380, 225).foe('stalker', 420).foe('warden', 600).spikes(240, 130);
    b.islands(4, 100, 130, { lift: 90 }).land(620, -40).save(60).foe('golem', 300).foe('stalker', 460).foe('sentry', 200).power('triple_shot', 90).item('flint', 560).row(240, 0, 4);
    b.gap(210).land(380, 0).power('heal', 120).power('frost_blade', 260).save(60).prop('banner', 330);
    b.land(1700, 0).ring(160, 1240).ledge(360, 125, 190).ledge(680, 235, 200).ledge(1000, 125, 190).prop('ruin', 160, 1.8).prop('ruin', 1400, 1.8).brazier(1500).exit(1610);
    return [
      { kind: 'collect', item: 'flint', count: 3, label: 'Find the beacon flints' },
      { kind: 'boss', label: 'Defeat the Glacial Overlord' },
      { kind: 'light', count: 1, label: 'Light the beacon' },
      { kind: 'exit', label: 'Watch the storm break' },
    ];
  },
  ...MAPS_BEYOND_TEN,
];

export interface QuestSpec {
  foeHp: number;
  foeDamage: number;
  foeSpeed: number;
  /** Seconds a foe shows its attack before it lands. */
  tell: number;
  timeLimitSec: number;
  parTimeSec: number;
  twist: string;
}

const TWISTS = [
  'Wolves and one ice sentry', 'Climb the terraces for herbs', 'Swaying floats over the gorge', 'Dark pines, and Pip in tow',
  'Floes break behind you', 'Runes must wake in order', 'Torches blow out after a minute', 'A 700 px climb inside the tower',
  'Low gravity and wide leaps', 'Every hazard, then three boss phases',
  'Two hearths and tougher patrols', 'Strong gusts on every jump', 'Two climbs, five gears', 'Five runes on slick ice',
  'Vents all the way to the boss', 'The longest bridge yet', 'Lanterns die in under a minute', 'Five keepers in low gravity',
  'Almost no solid ground', 'A siege road, then the Herald', 'Six captains and their packs', 'Four torches in a storm',
  'A 560 px climb past the vents', 'The way home is the hard part', 'Two keepers, then the Queen', 'Six runes, one mistake resets',
  'A bridge in the dark', 'The widest leaps in the game', 'Keepers on breaking ice', 'Every hazard, then the Heart of Winter',
];

/** What a good run needs: ground to cover, foes to beat and goals to finish. */
function questSeconds(map: QuestMap): number {
  const goals = map.goals.reduce((s, g) => s + (g.kind === 'boss' ? 55 : g.kind === 'light' ? g.count * 4 : g.kind === 'collect' ? g.count * 3 : g.kind === 'mend' ? 8 : 0), 0);
  const back = map.cub && map.exit.x < map.cub.x ? (map.cub.x - map.exit.x) / 260 : 0;
  return map.length / 260 + back + (560 - map.topY) / 40 + map.foes.length * 4.5 + goals;
}

export function getQuestSpec(level: number): QuestSpec {
  const n = clampLevel(level);
  if (n > 10) {
    const u = lateGame(n);
    const seconds = questSeconds(buildQuestMap(n));
    return {
      foeHp: Math.round(158 + u * 62),
      foeDamage: Math.round(26 + u * 9),
      foeSpeed: Number((1.62 + u * 0.24).toFixed(2)),
      tell: Number((0.28 - u * 0.05).toFixed(3)),
      timeLimitSec: Math.round(seconds * (2.1 - u * 0.35)),
      parTimeSec: Math.round(seconds * 1.2),
      twist: TWISTS[n - 1],
    };
  }
  const t = (n - 1) / 9;
  return {
    foeHp: Math.round(52 + t * 106),
    foeDamage: Math.round(11 + t * 15),
    foeSpeed: Number((1.12 + t * 0.5).toFixed(2)),
    tell: Number((0.48 - t * 0.2).toFixed(2)),
    timeLimitSec: [150, 165, 185, 205, 225, 225, 230, 255, 255, 310][n - 1],
    parTimeSec: [70, 78, 92, 110, 125, 120, 125, 145, 140, 190][n - 1],
    twist: TWISTS[n - 1],
  };
}

const cache = new Map<number, QuestMap>();

export function buildQuestMap(level: number): QuestMap {
  const n = clampLevel(level);
  let map = cache.get(n);
  if (!map) {
    const b = new Build();
    map = b.done(n, MAPS[n - 1](b));
    cache.set(n, map);
  }
  return map;
}
