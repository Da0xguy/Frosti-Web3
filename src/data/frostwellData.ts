import type { CharacterId, FrostwellSaveState, RosterCharacterId } from '../types';

export type FrostwellAreaId =
  | 'village'
  | 'pine_forest'
  | 'frozen_lake'
  | 'ice_cave'
  | 'mountain_pass'
  | 'watchtower';

export type FrostwellWeather = 'clear' | 'snowfall' | 'blizzard';

export interface FrostwellAreaSpec {
  id: FrostwellAreaId;
  name: string;
  subtitle: string;
  centerX: number;
  centerZ: number;
  radius: number;
  colorHex: string;
  fogHex: string;
  fogDensity: number;
  baseElevation: number;
  discoveryCoins: number;
  isDark?: boolean;
}

export interface FrostwellItemDef {
  id: string;
  name: string;
  kind: 'tool' | 'quest' | 'food' | 'material' | 'relic';
  icon: string;
  color: string;
  description: string;
  usable?: boolean;
  healAmount?: number;
  staminaAmount?: number;
  stackable: boolean;
}

export interface FrostwellRecipeDef {
  id: string;
  outputId: string;
  outputQty: number;
  ingredients: Array<{ itemId: string; qty: number }>;
  label: string;
  description: string;
}

export interface FrostwellNpcSchedule {
  morning: { x: number; z: number; activity: 'work' | 'sit' | 'walk'; line: string };
  noon: { x: number; z: number; activity: 'work' | 'sit' | 'walk'; line: string };
  evening: { x: number; z: number; activity: 'sit' | 'work' | 'walk'; line: string };
  night: { x: number; z: number; activity: 'sit' | 'walk'; line: string };
}

export interface FrostwellNpcDef {
  id: string;
  name: string;
  role: string;
  personality: string;
  portraitHue: string;
  portraitAccent: string;
  portraitHat: string;
  characterId: CharacterId;
  colorwayId: 'classic_lofi' | 'glacier_mint' | 'aurora_violet' | 'sunset_ember' | 'midnight_cyan' | 'golden_frost' | 'crimson_blaze' | 'sakura_frost';
  homeX: number;
  homeZ: number;
  greeting: string;
  schedule: FrostwellNpcSchedule;
}

export interface FrostwellDialogueChoice {
  label: string;
  nextNodeId?: string;
  memoryFlag?: string;
  giveItem?: { id: string; qty: number };
  takeItem?: { id: string; qty: number };
  acceptQuestId?: string;
  turnInQuestId?: string;
  healPlayer?: boolean;
  setWeather?: FrostwellWeather;
  tone?: 'kind' | 'bold' | 'curious';
}

export interface FrostwellDialogueNode {
  id: string;
  speaker: string;
  speakerNpcId?: string;
  text: string;
  memoryText?: { flag: string; text: string };
  choices: FrostwellDialogueChoice[];
}

export interface FrostwellQuestObjective {
  key: string;
  label: string;
  target: number;
  markerX: number;
  markerZ: number;
  areaId: FrostwellAreaId;
  kind: 'talk' | 'collect' | 'interact' | 'craft' | 'escort' | 'puzzle' | 'boss' | 'timed';
}

export interface FrostwellQuestDef {
  id: string;
  isMain: boolean;
  order: number;
  title: string;
  description: string;
  giverNpcId: string;
  turnInNpcId: string;
  prerequisites: string[];
  objectives: FrostwellQuestObjective[];
  rewards: {
    coins: number;
    items?: Array<{ id: string; qty: number }>;
    badge?: string;
    unlockCharacter?: RosterCharacterId;
  };
  startDialogueId: string;
  turnInDialogueId: string;
}

export interface FrostwellCampfireDef {
  id: string;
  name: string;
  x: number;
  z: number;
  areaId: FrostwellAreaId;
  startsLit: boolean;
}

export interface FrostwellWorldItemDef {
  id: string;
  itemId: string;
  qty: number;
  x: number;
  z: number;
  areaId: FrostwellAreaId;
  visual: 'firewood' | 'herb' | 'timber' | 'rope' | 'crystal' | 'lantern' | 'flint' | 'berries' | 'scroll';
  label: string;
  questHint?: string;
}

export interface FrostwellChestDef {
  id: string;
  x: number;
  z: number;
  areaId: FrostwellAreaId;
  label: string;
  loot: Array<{ itemId: string; qty: number }>;
  coins: number;
  requiresPuzzle?: string;
}

export interface FrostwellEnemySpawn {
  id: string;
  kind: 'wolf' | 'golem' | 'guard' | 'boss_guardian';
  name: string;
  x: number;
  z: number;
  patrolX?: number;
  patrolZ?: number;
  maxHp: number;
  damage: number;
  areaId: FrostwellAreaId;
}

export interface HeroQuestAbility {
  name: string;
  shortTag: string;
  description: string;
  cooldownSec: number;
  effect: 'flurry_dash' | 'ice_smash' | 'ink_decoy' | 'water_surge' | 'shell_ward' | 'tidal_leap' | 'bubble_float' | 'pulse_scan';
  colorHex: string;
}

export const HERO_QUEST_ABILITIES: Record<string, HeroQuestAbility> = {
  lofi_yeti: {
    name: 'Flurry Dash',
    shortTag: 'Dash',
    description: 'Cross thin ice safely and evade frost wolves.',
    cooldownSec: 2.2,
    effect: 'flurry_dash',
    colorHex: '#38bdf8',
  },
  walrus: {
    name: 'Tusk Smash',
    shortTag: 'Smash',
    description: 'Shatter cracked ice walls and stun golems.',
    cooldownSec: 3.4,
    effect: 'ice_smash',
    colorHex: '#fbbf24',
  },
  ika: {
    name: 'Ink Decoy',
    shortTag: 'Decoy',
    description: 'Drop a shimmering decoy to distract patrol guards.',
    cooldownSec: 4.5,
    effect: 'ink_decoy',
    colorHex: '#c084fc',
  },
  sui_droplet: {
    name: 'Water Surge',
    shortTag: 'Surge',
    description: 'Swift tidal burst that heals a little stamina.',
    cooldownSec: 2.8,
    effect: 'water_surge',
    colorHex: '#22d3ee',
  },
  scallop: {
    name: 'Shell Ward',
    shortTag: 'Ward',
    description: 'Brief frost shield reducing incoming damage.',
    cooldownSec: 5.0,
    effect: 'shell_ward',
    colorHex: '#2dd4bf',
  },
  cetus: {
    name: 'Tidal Leap',
    shortTag: 'Leap',
    description: 'Vault quickly over thin ice and danger zones.',
    cooldownSec: 2.6,
    effect: 'tidal_leap',
    colorHex: '#60a5fa',
  },
  blub: {
    name: 'Bubble Float',
    shortTag: 'Float',
    description: 'Glide weightlessly across thin ice patches.',
    cooldownSec: 3.2,
    effect: 'bubble_float',
    colorHex: '#f472b6',
  },
  node_x: {
    name: 'Pulse Scan',
    shortTag: 'Scan',
    description: 'Reveal nearby hidden items and stun mechanical foes.',
    cooldownSec: 4.0,
    effect: 'pulse_scan',
    colorHex: '#34d399',
  },
};

export function getHeroQuestAbility(id?: string): HeroQuestAbility {
  return HERO_QUEST_ABILITIES[id || 'lofi_yeti'] || HERO_QUEST_ABILITIES.lofi_yeti;
}

export const FROSTWELL_AREAS: FrostwellAreaSpec[] = [
  {
    id: 'village',
    name: 'Frostwell Village',
    subtitle: 'Safe snowy hub beside the Mammoth-Tusk Hall',
    centerX: 0,
    centerZ: 0,
    radius: 34,
    colorHex: '#fbbf24',
    fogHex: '#2b4566',
    fogDensity: 0.008,
    baseElevation: 0,
    discoveryCoins: 0,
  },
  {
    id: 'pine_forest',
    name: 'Whispering Pines',
    subtitle: 'Dense timber woods prowled by frost wolves',
    centerX: -48,
    centerZ: -12,
    radius: 30,
    colorHex: '#34d399',
    fogHex: '#1f394c',
    fogDensity: 0.011,
    baseElevation: 0,
    discoveryCoins: 35,
  },
  {
    id: 'frozen_lake',
    name: 'Mirror Lake',
    subtitle: 'Cracked thin-ice crossing and winter fishing hole',
    centerX: 46,
    centerZ: -4,
    radius: 28,
    colorHex: '#38bdf8',
    fogHex: '#29496b',
    fogDensity: 0.009,
    baseElevation: -0.45,
    discoveryCoins: 35,
  },
  {
    id: 'ice_cave',
    name: 'Crystal Hollow',
    subtitle: 'Dark glacier cavern guarding ancient braziers',
    centerX: 50,
    centerZ: -48,
    radius: 25,
    colorHex: '#a78bfa',
    fogHex: '#0d1b33',
    fogDensity: 0.022,
    baseElevation: 0,
    discoveryCoins: 55,
    isDark: true,
  },
  {
    id: 'mountain_pass',
    name: 'Howling Pass',
    subtitle: 'Winding cliff stairs watched by ice sentries',
    centerX: 0,
    centerZ: -54,
    radius: 24,
    colorHex: '#93c5fd',
    fogHex: '#223856',
    fogDensity: 0.012,
    baseElevation: 3.0,
    discoveryCoins: 45,
  },
  {
    id: 'watchtower',
    name: 'Ruined Watchtower',
    subtitle: 'Frost Guardian domain and the summit Signal Beacon',
    centerX: 0,
    centerZ: -96,
    radius: 24,
    colorHex: '#fb7185',
    fogHex: '#1a2845',
    fogDensity: 0.01,
    baseElevation: 6.2,
    discoveryCoins: 75,
  },
];

export const FROSTWELL_ITEMS: Record<string, FrostwellItemDef> = {
  firewood: {
    id: 'firewood',
    name: 'Pine Firewood',
    kind: 'material',
    icon: 'wood',
    color: '#d97706',
    description: 'Dry split logs for keeping Frostwell hearths ablaze.',
    stackable: true,
  },
  timber: {
    id: 'timber',
    name: 'Bridge Timber',
    kind: 'material',
    icon: 'timber',
    color: '#b45309',
    description: 'Sturdy milled beam suitable for repairing the stream bridge.',
    stackable: true,
  },
  rope: {
    id: 'rope',
    name: 'Braided Rope',
    kind: 'material',
    icon: 'rope',
    color: '#f59e0b',
    description: 'Heavy hemp line resistant to freezing winds.',
    stackable: true,
  },
  repair_kit: {
    id: 'repair_kit',
    name: 'Bridge Repair Kit',
    kind: 'quest',
    icon: 'kit',
    color: '#fbbf24',
    description: 'Crafted timber and rope bundle to rebuild the east bridge.',
    stackable: true,
  },
  torch: {
    id: 'torch',
    name: 'Ember Torch',
    kind: 'tool',
    icon: 'torch',
    color: '#fb923c',
    description: 'Toggle to illuminate dark caves and light ancient braziers.',
    usable: true,
    stackable: false,
  },
  frost_fish: {
    id: 'frost_fish',
    name: 'Frost Char',
    kind: 'food',
    icon: 'fish',
    color: '#38bdf8',
    description: 'Fresh-caught silver trout from Mirror Lake.',
    usable: true,
    healAmount: 18,
    staminaAmount: 25,
    stackable: true,
  },
  berries: {
    id: 'berries',
    name: 'Snowberries',
    kind: 'food',
    icon: 'berry',
    color: '#f43f5e',
    description: 'Tart winter berries that soothe cold and restore health.',
    usable: true,
    healAmount: 14,
    staminaAmount: 18,
    stackable: true,
  },
  frostbloom: {
    id: 'frostbloom',
    name: 'Frostbloom Herb',
    kind: 'material',
    icon: 'herb',
    color: '#34d399',
    description: 'Rare glowing blossom used in soothing herbal tea.',
    stackable: true,
  },
  broth: {
    id: 'broth',
    name: 'Hearty Broth',
    kind: 'food',
    icon: 'broth',
    color: '#fb923c',
    description: 'Steaming kettle stew that restores +55 HP and full stamina.',
    usable: true,
    healAmount: 55,
    staminaAmount: 100,
    stackable: true,
  },
  dispatch_scroll: {
    id: 'dispatch_scroll',
    name: "Elder's Dispatch",
    kind: 'quest',
    icon: 'scroll',
    color: '#fde68a',
    description: 'Wax-sealed warning scroll meant for Scout Bram at Howling Pass.',
    stackable: false,
  },
  ancient_lantern: {
    id: 'ancient_lantern',
    name: 'Buried Lantern',
    kind: 'relic',
    icon: 'lantern',
    color: '#67e8f9',
    description: 'An heirloom brass lantern hidden behind the frozen waterfall.',
    stackable: false,
  },
  ice_crystal: {
    id: 'ice_crystal',
    name: 'Heart Crystal',
    kind: 'relic',
    icon: 'crystal',
    color: '#a78bfa',
    description: 'Humming prism found deep inside Crystal Hollow.',
    stackable: true,
  },
  beacon_flint: {
    id: 'beacon_flint',
    name: 'Beacon Flint',
    kind: 'quest',
    icon: 'flint',
    color: '#facc15',
    description: 'Sacred igniter guarded by the Frost Guardian to light the summit beacon.',
    stackable: false,
  },
};

export const FROSTWELL_RECIPES: FrostwellRecipeDef[] = [
  {
    id: 'craft_repair_kit',
    outputId: 'repair_kit',
    outputQty: 1,
    ingredients: [
      { itemId: 'timber', qty: 2 },
      { itemId: 'rope', qty: 1 },
    ],
    label: 'Bridge Repair Kit',
    description: 'Bind timber beams with rope to fix the broken east bridge.',
  },
  {
    id: 'craft_broth',
    outputId: 'broth',
    outputQty: 1,
    ingredients: [
      { itemId: 'frost_fish', qty: 1 },
      { itemId: 'berries', qty: 2 },
    ],
    label: 'Hearty Broth',
    description: 'Simmer Frost Char and Snowberries for a potent healing stew.',
  },
  {
    id: 'craft_torch',
    outputId: 'torch',
    outputQty: 1,
    ingredients: [{ itemId: 'firewood', qty: 2 }],
    label: 'Ember Torch',
    description: 'Craft a fresh torch for dark ice caves and braziers.',
  },
];

export const FROSTWELL_NPCS: FrostwellNpcDef[] = [
  {
    id: 'elder_oren',
    name: 'Elder Oren',
    role: 'Village Keeper',
    personality: 'Wise, calm, carries the weight of the approaching blizzard.',
    portraitHue: '#38bdf8',
    portraitAccent: '#fbbf24',
    portraitHat: 'hat_crown',
    characterId: 'lofi_yeti',
    colorwayId: 'golden_frost',
    homeX: 0,
    homeZ: -8.5,
    greeting: 'The winds grow sharper, traveler. Frostwell needs its beacon lit before the deep freeze claims us.',
    schedule: {
      morning: { x: 0, z: -8.5, activity: 'walk', line: 'Morning light won’t last long today.' },
      noon: { x: 0, z: -8.5, activity: 'work', line: 'Keep an eye on the watchtower ridge.' },
      evening: { x: -2.6, z: -1.8, activity: 'sit', line: 'Warm your paws by the hearth.' },
      night: { x: -2.6, z: -1.8, activity: 'sit', line: 'The blizzard murmurs old warnings.' },
    },
  },
  {
    id: 'mama_kora',
    name: 'Kora',
    role: 'Hearth Warden',
    personality: 'Fierce protector of the village cubs; anxious about little Pip.',
    portraitHue: '#fb7185',
    portraitAccent: '#fde68a',
    portraitHat: 'hat_beanie',
    characterId: 'lofi_yeti',
    colorwayId: 'sakura_frost',
    homeX: -10.5,
    homeZ: -2.5,
    greeting: 'Have you seen my cub Pip? He wandered toward Whispering Pines looking for berries!',
    schedule: {
      morning: { x: -10.5, z: -2.5, activity: 'work', line: 'The kettle needs firewood before noon!' },
      noon: { x: -12.5, z: 3.5, activity: 'walk', line: 'Pip! Come back from those pines!' },
      evening: { x: -3.2, z: 2.2, activity: 'sit', line: 'I won’t sleep until every cub is home.' },
      night: { x: -3.2, z: 2.2, activity: 'sit', line: 'Stay close to the lanterns after dark.' },
    },
  },
  {
    id: 'wright_borin',
    name: 'Borin',
    role: 'Bridgewright',
    personality: 'Grumpy craftsman who loves sturdy joints and hates shortcuts.',
    portraitHue: '#f59e0b',
    portraitAccent: '#cbd5e1',
    portraitHat: 'hat_goggles',
    characterId: 'walrus',
    colorwayId: 'sunset_ember',
    homeX: 14.5,
    homeZ: -3.5,
    greeting: 'The gale snapped my east bridge clean in half. Bring me a Repair Kit and I’ll vouch for you.',
    schedule: {
      morning: { x: 14.5, z: -3.5, activity: 'work', line: 'Two timbers and a rope—no shortcuts!' },
      noon: { x: 12.2, z: 1.5, activity: 'work', line: 'Check the workbench by my hut.' },
      evening: { x: 3.2, z: 1.2, activity: 'sit', line: 'My tusks ache when the pressure drops.' },
      night: { x: 3.2, z: 1.2, activity: 'sit', line: 'Good timber holds through any storm.' },
    },
  },
  {
    id: 'fisher_taro',
    name: 'Taro',
    role: 'Ice Angler',
    personality: 'Laid-back storyteller who knows every crack on Mirror Lake.',
    portraitHue: '#22d3ee',
    portraitAccent: '#93c5fd',
    portraitHat: 'hat_beanie',
    characterId: 'ika',
    colorwayId: 'midnight_cyan',
    homeX: 33.5,
    homeZ: -6.5,
    greeting: 'Frost Char are biting under the clear ice. Bring me two and I’ll share a secret about the hollow.',
    schedule: {
      morning: { x: 33.5, z: -6.5, activity: 'work', line: 'Patience beats force on thin ice.' },
      noon: { x: 36.2, z: -9.5, activity: 'work', line: 'Dash fast if you hear the ice crack!' },
      evening: { x: 3.0, z: -2.0, activity: 'sit', line: 'Nothing beats grilled char by firelight.' },
      night: { x: 3.0, z: -2.0, activity: 'sit', line: 'Listen to the lake hum beneath the snow.' },
    },
  },
  {
    id: 'weaver_mila',
    name: 'Mila',
    role: 'Banner Weaver',
    personality: 'Kind, artistic, stitches bright banners to guide travelers home.',
    portraitHue: '#c084fc',
    portraitAccent: '#f9a8d4',
    portraitHat: 'hat_none',
    characterId: 'lofi_yeti',
    colorwayId: 'aurora_violet',
    homeX: -7.5,
    homeZ: 8.5,
    greeting: 'A bowl of Hearty Broth would keep my fingers steady while I mend the village banners.',
    schedule: {
      morning: { x: -7.5, z: 8.5, activity: 'work', line: 'Bright cloth saves lives in whiteouts.' },
      noon: { x: -5.5, z: 5.5, activity: 'walk', line: 'Smell that waterfall mist from here?' },
      evening: { x: -1.5, z: 3.1, activity: 'sit', line: 'Warm stew and good company—perfect.' },
      night: { x: -1.5, z: 3.1, activity: 'sit', line: 'The aurora threads look woven tonight.' },
    },
  },
  {
    id: 'herbalist_sanna',
    name: 'Sanna',
    role: 'Frost Herbalist',
    personality: 'Curious tinkerer brewing tonics from snowberries and frostbloom.',
    portraitHue: '#34d399',
    portraitAccent: '#fde047',
    portraitHat: 'hat_none',
    characterId: 'sui_droplet',
    colorwayId: 'glacier_mint',
    homeX: -14.5,
    homeZ: 10.5,
    greeting: 'Three glowing Frostbloom herbs from the pine clearings would let me brew warmth tea for everyone.',
    schedule: {
      morning: { x: -14.5, z: 10.5, activity: 'work', line: 'Check the mossy ridges for Frostbloom.' },
      noon: { x: -10.0, z: 11.5, activity: 'walk', line: 'Even in frost, life blooms bright.' },
      evening: { x: 1.5, z: 3.2, activity: 'sit', line: 'Drink broth before climbing the pass!' },
      night: { x: 1.5, z: 3.2, activity: 'sit', line: 'A quiet night heals tired minds.' },
    },
  },
  {
    id: 'scout_bram',
    name: 'Scout Bram',
    role: 'Pass Lookout',
    personality: 'Sharp-eyed veteran guarding the approach to the Watchtower.',
    portraitHue: '#60a5fa',
    portraitAccent: '#f8fafc',
    portraitHat: 'hat_goggles',
    characterId: 'cetus',
    colorwayId: 'crimson_blaze',
    homeX: -5.5,
    homeZ: -44.0,
    greeting: 'The Frost Guardian has sealed the summit! Mind the patrol sentries and try timing your sprint past the cairns.',
    schedule: {
      morning: { x: -5.5, z: -44.0, activity: 'work', line: 'Watchtower looks restless today.' },
      noon: { x: -4.2, z: -46.0, activity: 'work', line: 'Ika’s decoy fools those sentries easily.' },
      evening: { x: -5.5, z: -44.0, activity: 'sit', line: 'Keep your torch close in the pass.' },
      night: { x: -5.5, z: -44.0, activity: 'sit', line: 'The summit wind cuts right through fur.' },
    },
  },
  {
    id: 'pip_cub',
    name: 'Pip',
    role: 'Lost Cub',
    personality: 'Adventurous little cub who wandered off chasing snowberries.',
    portraitHue: '#f9a8d4',
    portraitAccent: '#38bdf8',
    portraitHat: 'hat_beanie',
    characterId: 'blub',
    colorwayId: 'classic_lofi',
    homeX: -54.0,
    homeZ: -20.5,
    greeting: 'Brr! I chased a glowing snowflake and got lost near the wolves! Can you lead me back to Mama Kora?',
    schedule: {
      morning: { x: -54.0, z: -20.5, activity: 'sit', line: 'Over here! The wolves scared me!' },
      noon: { x: -54.0, z: -20.5, activity: 'sit', line: 'I want to go back to Frostwell!' },
      evening: { x: -54.0, z: -20.5, activity: 'sit', line: 'It’s getting dark out here...' },
      night: { x: -54.0, z: -20.5, activity: 'sit', line: 'Please light the way home!' },
    },
  },
];

export const FROSTWELL_DIALOGUES: Record<string, FrostwellDialogueNode> = {
  elder_intro: {
    id: 'elder_intro',
    speaker: 'Elder Oren',
    speakerNpcId: 'elder_oren',
    text: 'Welcome to Frostwell Village, hero. A fierce blizzard gathers over the Watchtower. First, ignite the village hearth beside me so travelers have warmth—and rest there whenever you wish to save or skip to morning.',
    choices: [
      {
        label: 'I will help save Frostwell.',
        acceptQuestId: 'mq_01_elder',
        memoryFlag: 'pledged_to_elder',
        tone: 'kind',
      },
      {
        label: 'Point me straight to the trouble.',
        acceptQuestId: 'mq_01_elder',
        memoryFlag: 'bold_hero',
        tone: 'bold',
      },
    ],
  },
  elder_turnin_1: {
    id: 'elder_turnin_1',
    speaker: 'Elder Oren',
    speakerNpcId: 'elder_oren',
    text: 'Ah, the hearth crackles brightly again! You have a steady heart. Take this Ember Torch—it lights dark ice caves and ancient braziers. Next, Kora needs dry firewood from Whispering Pines before the storm worsens.',
    memoryText: {
      flag: 'bold_hero',
      text: 'Hah, eager as promised! With the hearth roaring again, take this Ember Torch and gather 5 firewood bundles in Whispering Pines before the storm hits.',
    },
    choices: [
      {
        label: 'Complete quest & take the Torch',
        turnInQuestId: 'mq_01_elder',
        acceptQuestId: 'mq_02_firewood',
        giveItem: { id: 'torch', qty: 1 },
        tone: 'kind',
      },
    ],
  },
  elder_dispatch: {
    id: 'elder_dispatch',
    speaker: 'Elder Oren',
    speakerNpcId: 'elder_oren',
    text: 'Scout Bram awaits word at Howling Pass. Would you carry this wax-sealed dispatch north up the stone stairs?',
    choices: [
      {
        label: 'I will deliver the scroll to Bram.',
        acceptQuestId: 'sq_03_message',
        giveItem: { id: 'dispatch_scroll', qty: 1 },
        memoryFlag: 'took_dispatch',
        tone: 'kind',
      },
      { label: 'Maybe later.', tone: 'curious' },
    ],
  },
  elder_beacon_done: {
    id: 'elder_beacon_done',
    speaker: 'Elder Oren',
    speakerNpcId: 'elder_oren',
    text: 'The Signal Beacon shines across the peaks! Frostwell remembers your name forever, Beaconkeeper.',
    choices: [{ label: 'Honor to serve Frostwell.', turnInQuestId: 'mq_08_beacon', tone: 'kind' }],
  },
  kora_firewood: {
    id: 'kora_firewood',
    speaker: 'Kora',
    speakerNpcId: 'mama_kora',
    text: 'You brought the firewood just in time! Wait—my heart stops—little Pip still hasn’t returned from Whispering Pines! Please bring my cub home safely.',
    choices: [
      {
        label: 'Deliver firewood & search for Pip',
        turnInQuestId: 'mq_02_firewood',
        acceptQuestId: 'mq_04_lost_cub',
        memoryFlag: 'helped_kora_firewood',
        tone: 'kind',
      },
    ],
  },
  kora_cub_saved: {
    id: 'kora_cub_saved',
    speaker: 'Kora',
    speakerNpcId: 'mama_kora',
    text: 'Pip! Oh thank the frost stars you’re safe! Traveler, I’ll never forget your kindness. Take this reward and a warm bowl of broth.',
    choices: [
      {
        label: 'Glad Pip is safe!',
        turnInQuestId: 'mq_04_lost_cub',
        memoryFlag: 'saved_pip',
        giveItem: { id: 'broth', qty: 1 },
        healPlayer: true,
        tone: 'kind',
      },
    ],
  },
  pip_found: {
    id: 'pip_found',
    speaker: 'Pip',
    speakerNpcId: 'pip_cub',
    text: 'You found me! The wolves were howling so loud... I’ll follow right behind you all the way back to Mama Kora in the village!',
    choices: [{ label: 'Stay close—let’s head home!', memoryFlag: 'pip_following', tone: 'kind' }],
  },
  borin_bridge: {
    id: 'borin_bridge',
    speaker: 'Borin',
    speakerNpcId: 'wright_borin',
    text: 'The east bridge over the frozen stream collapsed in last night’s gale. Gather 2 Bridge Timber and 1 Braided Rope, craft a Repair Kit at the workbench, and interact with the bridge!',
    choices: [
      { label: 'On it—I’ll rebuild the bridge.', acceptQuestId: 'mq_03_bridge', tone: 'bold' },
      { label: 'Any tips for crossing Mirror Lake?', nextNodeId: 'borin_tip', tone: 'curious' },
    ],
  },
  borin_tip: {
    id: 'borin_tip',
    speaker: 'Borin',
    speakerNpcId: 'wright_borin',
    text: 'Cracked light-blue ice snaps if you linger. Dash straight across with Space or your Hero Ability, and look for cracked cave ice walls Walrus can smash!',
    choices: [{ label: 'Got it. Count on me.', acceptQuestId: 'mq_03_bridge', tone: 'kind' }],
  },
  borin_turnin: {
    id: 'borin_turnin',
    speaker: 'Borin',
    speakerNpcId: 'wright_borin',
    text: 'Ha! Clean joints and sturdy ropework! Now Mirror Lake and Crystal Hollow are open. Cross the thin ice carefully and investigate the hollow cavern!',
    choices: [
      {
        label: 'Thank you, Borin!',
        turnInQuestId: 'mq_03_bridge',
        acceptQuestId: 'mq_05_thin_ice',
        memoryFlag: 'fixed_bridge',
        tone: 'kind',
      },
    ],
  },
  taro_fish_start: {
    id: 'taro_fish_start',
    speaker: 'Taro',
    speakerNpcId: 'fisher_taro',
    text: 'Fancy helping an angler out? Catch 2 Frost Char at the ice fishing hole just east of here, and I’ll pay you in crisp coins and good advice.',
    choices: [
      { label: 'Sure, I’ll cast a line!', acceptQuestId: 'sq_01_fish', tone: 'kind' },
      { label: 'Later, Taro.', tone: 'curious' },
    ],
  },
  taro_fish_done: {
    id: 'taro_fish_done',
    speaker: 'Taro',
    speakerNpcId: 'fisher_taro',
    text: 'Beauties! Fresh silver Frost Char. Remember: the waterfall by the village stream hides a glowing heirloom if you look behind its spray.',
    choices: [{ label: 'Appreciate the tip!', turnInQuestId: 'sq_01_fish', memoryFlag: 'taro_friend', tone: 'kind' }],
  },
  mila_stew_start: {
    id: 'mila_stew_start',
    speaker: 'Mila',
    speakerNpcId: 'weaver_mila',
    text: 'My fingers are stiff from stitching banners in this cold. Could you cook 1 Hearty Broth at the village kettle using 1 Frost Char and 2 Snowberries?',
    choices: [
      { label: 'I’ll bring a steaming bowl.', acceptQuestId: 'sq_02_stew', tone: 'kind' },
      { label: 'Maybe after my quest.', tone: 'curious' },
    ],
  },
  mila_stew_done: {
    id: 'mila_stew_done',
    speaker: 'Mila',
    speakerNpcId: 'weaver_mila',
    text: 'Ooh, that warms straight to the paws! Here’s a pouch of coins and my lucky Lantern charm hint—check by the southern waterfall!',
    choices: [{ label: 'Stay warm, Mila!', turnInQuestId: 'sq_02_stew', memoryFlag: 'mila_warm', tone: 'kind' }],
  },
  sanna_herbs_start: {
    id: 'sanna_herbs_start',
    speaker: 'Sanna',
    speakerNpcId: 'herbalist_sanna',
    text: 'Glowing Frostbloom grows among the roots of Whispering Pines. Gather 3 blossoms so I can brew warmth tea for the village.',
    choices: [
      { label: 'I’ll find those Frostbloom.', acceptQuestId: 'sq_05_herbs', tone: 'kind' },
      { label: 'Not right now.', tone: 'curious' },
    ],
  },
  sanna_herbs_done: {
    id: 'sanna_herbs_done',
    speaker: 'Sanna',
    speakerNpcId: 'herbalist_sanna',
    text: 'Radiant petals! Thank you—take these coins and a fresh stew on the house.',
    choices: [{ label: 'Happy to help!', turnInQuestId: 'sq_05_herbs', giveItem: { id: 'broth', qty: 1 }, tone: 'kind' }],
  },
  bram_dispatch: {
    id: 'bram_dispatch',
    speaker: 'Scout Bram',
    speakerNpcId: 'scout_bram',
    text: 'Elder Oren’s seal! Good to know the village hearth still burns. Up ahead the Frost Guardian keeps the Beacon Flint—ready your healing broth before crossing the ruined watchtower arch!',
    choices: [
      { label: 'Deliver dispatch', turnInQuestId: 'sq_03_message', memoryFlag: 'delivered_dispatch', tone: 'kind' },
    ],
  },
  bram_trial: {
    id: 'bram_trial',
    speaker: 'Scout Bram',
    speakerNpcId: 'scout_bram',
    text: 'Want to test your footing against the mountain gale? Activate all 4 glowing Pass Cairns within 45 seconds!',
    choices: [
      { label: 'Start the Blizzard Sprint!', acceptQuestId: 'sq_06_trial', memoryFlag: 'started_trial', tone: 'bold' },
      { label: 'I’ll warm up first.', tone: 'curious' },
    ],
  },
  bram_trial_done: {
    id: 'bram_trial_done',
    speaker: 'Scout Bram',
    speakerNpcId: 'scout_bram',
    text: 'Quickest paws I’ve seen on Howling Pass! You’ve earned the Windrunner pouch.',
    choices: [{ label: 'Thanks, Bram!', turnInQuestId: 'sq_06_trial', tone: 'bold' }],
  },
};

export const FROSTWELL_MAIN_QUESTS: FrostwellQuestDef[] = [
  {
    id: 'mq_01_elder',
    isMain: true,
    order: 1,
    title: 'Embers of Frostwell',
    description: 'Speak with Elder Oren and ignite the village hearth to learn the basics of campfires and saving.',
    giverNpcId: 'elder_oren',
    turnInNpcId: 'elder_oren',
    prerequisites: [],
    objectives: [
      { key: 'light_hearth', label: 'Light the Village Hearth campfire', target: 1, markerX: 0, markerZ: 0, areaId: 'village', kind: 'interact' },
    ],
    rewards: { coins: 50, items: [{ id: 'torch', qty: 1 }, { id: 'berries', qty: 2 }], badge: 'hearth_lighter' },
    startDialogueId: 'elder_intro',
    turnInDialogueId: 'elder_turnin_1',
  },
  {
    id: 'mq_02_firewood',
    isMain: true,
    order: 2,
    title: 'Gather Before the Storm',
    description: 'Collect 5 bundles of dry pine firewood in Whispering Pines before the blizzard deepens.',
    giverNpcId: 'elder_oren',
    turnInNpcId: 'mama_kora',
    prerequisites: ['mq_01_elder'],
    objectives: [
      { key: 'firewood', label: 'Gather Pine Firewood in Whispering Pines', target: 5, markerX: -36, markerZ: -8, areaId: 'pine_forest', kind: 'collect' },
    ],
    rewards: { coins: 75, items: [{ id: 'broth', qty: 1 }], badge: 'wood_runner' },
    startDialogueId: 'elder_turnin_1',
    turnInDialogueId: 'kora_firewood',
  },
  {
    id: 'mq_03_bridge',
    isMain: true,
    order: 3,
    title: 'Span the Frozen Stream',
    description: 'Collect 2 Bridge Timber and 1 Braided Rope, craft a Repair Kit, and fix the broken east bridge.',
    giverNpcId: 'wright_borin',
    turnInNpcId: 'wright_borin',
    prerequisites: ['mq_01_elder'],
    objectives: [
      { key: 'repair_kit', label: 'Craft a Bridge Repair Kit (2 Timber + 1 Rope)', target: 1, markerX: 10.5, markerZ: -1.5, areaId: 'village', kind: 'craft' },
      { key: 'fix_bridge', label: 'Repair the broken east bridge', target: 1, markerX: 22.0, markerZ: -4.0, areaId: 'village', kind: 'interact' },
    ],
    rewards: { coins: 110, badge: 'bridgewright' },
    startDialogueId: 'borin_bridge',
    turnInDialogueId: 'borin_turnin',
  },
  {
    id: 'mq_04_lost_cub',
    isMain: true,
    order: 4,
    title: 'A Cub in the Pines',
    description: 'Find lost cub Pip deep in Whispering Pines and escort him safely back to Kora in the village.',
    giverNpcId: 'mama_kora',
    turnInNpcId: 'mama_kora',
    prerequisites: ['mq_02_firewood'],
    objectives: [
      { key: 'find_pip', label: 'Find Pip in Whispering Pines', target: 1, markerX: -54, markerZ: -20.5, areaId: 'pine_forest', kind: 'escort' },
      { key: 'return_pip', label: 'Escort Pip back to Kora', target: 1, markerX: -10.5, markerZ: -2.5, areaId: 'village', kind: 'escort' },
    ],
    rewards: { coins: 130, items: [{ id: 'broth', qty: 1 }], badge: 'cub_rescuer', unlockCharacter: 'walrus' },
    startDialogueId: 'kora_firewood',
    turnInDialogueId: 'kora_cub_saved',
  },
  {
    id: 'mq_05_thin_ice',
    isMain: true,
    order: 5,
    title: 'Walk on Mirror Ice',
    description: 'Cross the repaired bridge onto Mirror Lake, dash across the thin-ice patches, and reach Crystal Hollow.',
    giverNpcId: 'wright_borin',
    turnInNpcId: 'elder_oren',
    prerequisites: ['mq_03_bridge'],
    objectives: [
      { key: 'reach_lake', label: 'Explore Mirror Lake', target: 1, markerX: 46, markerZ: -4, areaId: 'frozen_lake', kind: 'interact' },
      { key: 'reach_cave', label: 'Enter Crystal Hollow ice cave', target: 1, markerX: 50, markerZ: -32, areaId: 'ice_cave', kind: 'interact' },
    ],
    rewards: { coins: 120, items: [{ id: 'ice_crystal', qty: 1 }], badge: 'ice_walker' },
    startDialogueId: 'borin_turnin',
    turnInDialogueId: 'elder_intro',
  },
  {
    id: 'mq_06_ice_cave',
    isMain: true,
    order: 6,
    title: 'Echoes of Crystal Hollow',
    description: 'Light the 3 ancient braziers in order (Cyan → Gold → Violet) and push the crate onto the pressure plate to claim the Heart Crystal.',
    giverNpcId: 'elder_oren',
    turnInNpcId: 'elder_oren',
    prerequisites: ['mq_05_thin_ice'],
    objectives: [
      { key: 'braziers', label: 'Light the 3 braziers in order (1 → 2 → 3)', target: 3, markerX: 50, markerZ: -46, areaId: 'ice_cave', kind: 'puzzle' },
      { key: 'plate', label: 'Push the cave crate onto the pressure plate', target: 1, markerX: 56, markerZ: -52, areaId: 'ice_cave', kind: 'puzzle' },
    ],
    rewards: { coins: 165, items: [{ id: 'ice_crystal', qty: 2 }, { id: 'broth', qty: 1 }], badge: 'hollow_delver', unlockCharacter: 'ika' },
    startDialogueId: 'elder_intro',
    turnInDialogueId: 'elder_intro',
  },
  {
    id: 'mq_07_guardian',
    isMain: true,
    order: 7,
    title: 'The Frost Guardian',
    description: 'Climb Howling Pass to the Ruined Watchtower and defeat the Frost Guardian to claim the Beacon Flint.',
    giverNpcId: 'elder_oren',
    turnInNpcId: 'elder_oren',
    prerequisites: ['mq_06_ice_cave'],
    objectives: [
      { key: 'defeat_boss', label: 'Defeat the Frost Guardian at Ruined Watchtower', target: 1, markerX: 0, markerZ: -96, areaId: 'watchtower', kind: 'boss' },
    ],
    rewards: { coins: 260, items: [{ id: 'beacon_flint', qty: 1 }], badge: 'guardian_slayer' },
    startDialogueId: 'elder_intro',
    turnInDialogueId: 'elder_intro',
  },
  {
    id: 'mq_08_beacon',
    isMain: true,
    order: 8,
    title: 'Light the Beacon',
    description: 'Ignite the giant Signal Beacon atop the Ruined Watchtower to clear the eternal blizzard.',
    giverNpcId: 'elder_oren',
    turnInNpcId: 'elder_oren',
    prerequisites: ['mq_07_guardian'],
    objectives: [
      { key: 'light_beacon', label: 'Ignite the Watchtower Signal Beacon', target: 1, markerX: 0, markerZ: -102, areaId: 'watchtower', kind: 'interact' },
    ],
    rewards: { coins: 400, badge: 'beaconkeeper' },
    startDialogueId: 'elder_beacon_done',
    turnInDialogueId: 'elder_beacon_done',
  },
];

export const FROSTWELL_SIDE_QUESTS: FrostwellQuestDef[] = [
  {
    id: 'sq_01_fish',
    isMain: false,
    order: 101,
    title: 'Lake Catch',
    description: 'Fish 2 Frost Char from the Mirror Lake fishing hole for Taro.',
    giverNpcId: 'fisher_taro',
    turnInNpcId: 'fisher_taro',
    prerequisites: ['mq_03_bridge'],
    objectives: [
      { key: 'fish', label: 'Catch Frost Char at Mirror Lake', target: 2, markerX: 40, markerZ: -10, areaId: 'frozen_lake', kind: 'interact' },
    ],
    rewards: { coins: 80, badge: 'ice_angler' },
    startDialogueId: 'taro_fish_start',
    turnInDialogueId: 'taro_fish_done',
  },
  {
    id: 'sq_02_stew',
    isMain: false,
    order: 102,
    title: 'Warmth for the Hall',
    description: 'Cook 1 Hearty Broth at the village kettle (1 Fish + 2 Berries) and deliver it to Mila.',
    giverNpcId: 'weaver_mila',
    turnInNpcId: 'weaver_mila',
    prerequisites: [],
    objectives: [
      { key: 'cook_broth', label: 'Cook Hearty Broth at the kettle', target: 1, markerX: -4.2, markerZ: 1.5, areaId: 'village', kind: 'craft' },
    ],
    rewards: { coins: 70, items: [{ id: 'berries', qty: 3 }] },
    startDialogueId: 'mila_stew_start',
    turnInDialogueId: 'mila_stew_done',
  },
  {
    id: 'sq_03_message',
    isMain: false,
    order: 103,
    title: "Watchman's Dispatch",
    description: "Deliver Elder Oren's wax-sealed scroll to Scout Bram at Howling Pass.",
    giverNpcId: 'elder_oren',
    turnInNpcId: 'scout_bram',
    prerequisites: ['mq_01_elder'],
    objectives: [
      { key: 'deliver', label: 'Speak to Scout Bram at Howling Pass', target: 1, markerX: -5.5, markerZ: -44, areaId: 'mountain_pass', kind: 'talk' },
    ],
    rewards: { coins: 85, badge: 'pass_courier' },
    startDialogueId: 'elder_dispatch',
    turnInDialogueId: 'bram_dispatch',
  },
  {
    id: 'sq_04_relic',
    isMain: false,
    order: 104,
    title: 'Buried Lantern',
    description: 'Find the hidden Ancient Lantern tucked behind the village waterfall spray.',
    giverNpcId: 'fisher_taro',
    turnInNpcId: 'elder_oren',
    prerequisites: [],
    objectives: [
      { key: 'lantern', label: 'Find the hidden Ancient Lantern near the waterfall', target: 1, markerX: 20.5, markerZ: 15.5, areaId: 'village', kind: 'collect' },
    ],
    rewards: { coins: 120, badge: 'relic_finder' },
    startDialogueId: 'taro_fish_done',
    turnInDialogueId: 'elder_beacon_done',
  },
  {
    id: 'sq_05_herbs',
    isMain: false,
    order: 105,
    title: 'Frostbloom Tea',
    description: 'Gather 3 glowing Frostbloom herbs from Whispering Pines for Sanna.',
    giverNpcId: 'herbalist_sanna',
    turnInNpcId: 'herbalist_sanna',
    prerequisites: [],
    objectives: [
      { key: 'frostbloom', label: 'Collect Frostbloom in Whispering Pines', target: 3, markerX: -44, markerZ: 6, areaId: 'pine_forest', kind: 'collect' },
    ],
    rewards: { coins: 75, items: [{ id: 'broth', qty: 1 }] },
    startDialogueId: 'sanna_herbs_start',
    turnInDialogueId: 'sanna_herbs_done',
  },
  {
    id: 'sq_06_trial',
    isMain: false,
    order: 106,
    title: 'Blizzard Sprint',
    description: 'Light all 4 glowing Pass Cairns along Howling Pass within 45 seconds!',
    giverNpcId: 'scout_bram',
    turnInNpcId: 'scout_bram',
    prerequisites: [],
    objectives: [
      { key: 'cairns', label: 'Touch 4 Pass Cairns in 45s', target: 4, markerX: 0, markerZ: -58, areaId: 'mountain_pass', kind: 'timed' },
    ],
    rewards: { coins: 140, badge: 'windrunner' },
    startDialogueId: 'bram_trial',
    turnInDialogueId: 'bram_trial_done',
  },
];

export const ALL_FROSTWELL_QUESTS: FrostwellQuestDef[] = [
  ...FROSTWELL_MAIN_QUESTS,
  ...FROSTWELL_SIDE_QUESTS,
];

export function getFrostwellQuestDef(id: string): FrostwellQuestDef | undefined {
  return ALL_FROSTWELL_QUESTS.find((q) => q.id === id);
}

export const FROSTWELL_CAMPFIRES: FrostwellCampfireDef[] = [
  { id: 'cf_village_hearth', name: 'Village Hearth', x: 0, z: 0, areaId: 'village', startsLit: false },
  { id: 'cf_pine_camp', name: 'Pinewood Camp', x: -34, z: -12, areaId: 'pine_forest', startsLit: false },
  { id: 'cf_lake_shore', name: 'Shoreline Fire', x: 32, z: -12, areaId: 'frozen_lake', startsLit: true },
  { id: 'cf_cave_entry', name: 'Hollow Threshold', x: 48, z: -30, areaId: 'ice_cave', startsLit: false },
  { id: 'cf_pass_rest', name: 'Howling Camp', x: -6, z: -48, areaId: 'mountain_pass', startsLit: true },
  { id: 'cf_tower_foot', name: 'Watchtower Base', x: -7, z: -80, areaId: 'watchtower', startsLit: false },
];

export const FROSTWELL_WORLD_ITEMS: FrostwellWorldItemDef[] = [
  // Firewood in Whispering Pines
  { id: 'wi_wood_1', itemId: 'firewood', qty: 1, x: -26, z: -4, areaId: 'pine_forest', visual: 'firewood', label: 'Pine Firewood' },
  { id: 'wi_wood_2', itemId: 'firewood', qty: 1, x: -35, z: -18, areaId: 'pine_forest', visual: 'firewood', label: 'Pine Firewood' },
  { id: 'wi_wood_3', itemId: 'firewood', qty: 1, x: -46, z: -14, areaId: 'pine_forest', visual: 'firewood', label: 'Pine Firewood' },
  { id: 'wi_wood_4', itemId: 'firewood', qty: 1, x: -41, z: 3, areaId: 'pine_forest', visual: 'firewood', label: 'Pine Firewood' },
  { id: 'wi_wood_5', itemId: 'firewood', qty: 1, x: -55, z: -7, areaId: 'pine_forest', visual: 'firewood', label: 'Pine Firewood' },
  // Bridge materials around village outskirts
  { id: 'wi_timber_1', itemId: 'timber', qty: 1, x: 11.5, z: 9.5, areaId: 'village', visual: 'timber', label: 'Bridge Timber' },
  { id: 'wi_timber_2', itemId: 'timber', qty: 1, x: -18.0, z: -12.0, areaId: 'village', visual: 'timber', label: 'Bridge Timber' },
  { id: 'wi_rope_1', itemId: 'rope', qty: 1, x: 15.5, z: -9.5, areaId: 'village', visual: 'rope', label: 'Braided Rope' },
  // Frostbloom herbs in Whispering Pines
  { id: 'wi_herb_1', itemId: 'frostbloom', qty: 1, x: -38, z: 10, areaId: 'pine_forest', visual: 'herb', label: 'Frostbloom Herb' },
  { id: 'wi_herb_2', itemId: 'frostbloom', qty: 1, x: -49, z: 8, areaId: 'pine_forest', visual: 'herb', label: 'Frostbloom Herb' },
  { id: 'wi_herb_3', itemId: 'frostbloom', qty: 1, x: -58, z: 2, areaId: 'pine_forest', visual: 'herb', label: 'Frostbloom Herb' },
  // Snowberries
  { id: 'wi_berry_1', itemId: 'berries', qty: 2, x: -20, z: 6, areaId: 'village', visual: 'berries', label: 'Snowberries' },
  { id: 'wi_berry_2', itemId: 'berries', qty: 2, x: -29, z: -22, areaId: 'pine_forest', visual: 'berries', label: 'Snowberries' },
  { id: 'wi_berry_3', itemId: 'berries', qty: 2, x: 8, z: -36, areaId: 'mountain_pass', visual: 'berries', label: 'Snowberries' },
  // Hidden Buried Lantern behind waterfall
  { id: 'wi_lantern', itemId: 'ancient_lantern', qty: 1, x: 20.5, z: 15.5, areaId: 'village', visual: 'lantern', label: 'Ancient Lantern' },
  // Bonus crystal outside cave
  { id: 'wi_crys_1', itemId: 'ice_crystal', qty: 1, x: 58, z: -40, areaId: 'ice_cave', visual: 'crystal', label: 'Heart Crystal' },
];

export const FROSTWELL_CHESTS: FrostwellChestDef[] = [
  {
    id: 'chest_forest',
    x: -57,
    z: -24,
    areaId: 'pine_forest',
    label: 'Ranger Supply Chest',
    loot: [
      { itemId: 'berries', qty: 3 },
      { itemId: 'firewood', qty: 2 },
    ],
    coins: 45,
  },
  {
    id: 'chest_lake',
    x: 56,
    z: 6,
    areaId: 'frozen_lake',
    label: 'Frozen Slide Cache',
    loot: [{ itemId: 'broth', qty: 1 }],
    coins: 60,
  },
  {
    id: 'chest_cave',
    x: 50,
    z: -59,
    areaId: 'ice_cave',
    label: 'Crystal Vault Chest',
    loot: [
      { itemId: 'ice_crystal', qty: 2 },
      { itemId: 'broth', qty: 1 },
    ],
    coins: 120,
    requiresPuzzle: 'cave_gate',
  },
  {
    id: 'chest_pass',
    x: 11,
    z: -62,
    areaId: 'mountain_pass',
    label: 'Lookout Shrine Chest',
    loot: [{ itemId: 'berries', qty: 3 }, { itemId: 'broth', qty: 1 }],
    coins: 75,
  },
];

export const FROSTWELL_ENEMY_SPAWNS: FrostwellEnemySpawn[] = [
  { id: 'wolf_1', kind: 'wolf', name: 'Frost Wolf', x: -45, z: -18, patrolX: -38, patrolZ: -12, maxHp: 45, damage: 10, areaId: 'pine_forest' },
  { id: 'wolf_2', kind: 'wolf', name: 'Alpha Wolf', x: -56, z: -14, patrolX: -48, patrolZ: -20, maxHp: 60, damage: 12, areaId: 'pine_forest' },
  { id: 'golem_1', kind: 'golem', name: 'Crystal Golem', x: 54, z: -44, patrolX: 46, patrolZ: -48, maxHp: 95, damage: 16, areaId: 'ice_cave' },
  { id: 'guard_1', kind: 'guard', name: 'Ice Sentry', x: 4, z: -56, patrolX: -6, patrolZ: -64, maxHp: 70, damage: 13, areaId: 'mountain_pass' },
  { id: 'guard_2', kind: 'guard', name: 'Pass Warden', x: -3, z: -72, patrolX: 6, patrolZ: -74, maxHp: 80, damage: 14, areaId: 'mountain_pass' },
  { id: 'boss_frost_guardian', kind: 'boss_guardian', name: 'Frost Guardian', x: 0, z: -96, maxHp: 340, damage: 22, areaId: 'watchtower' },
];

export const FROSTWELL_PASS_CAIRNS = [
  { id: 'cairn_1', x: -2, z: -40 },
  { id: 'cairn_2', x: 7, z: -52 },
  { id: 'cairn_3', x: -7, z: -64 },
  { id: 'cairn_4', x: 6, z: -76 },
];

export function createDefaultFrostwellSave(): FrostwellSaveState {
  const quests: FrostwellSaveState['quests'] = {};
  for (const q of ALL_FROSTWELL_QUESTS) {
    quests[q.id] = {
      status: q.id === 'mq_01_elder' || q.id === 'sq_02_stew' || q.id === 'sq_05_herbs' || q.id === 'sq_04_relic' ? 'available' : 'locked',
      stepIndex: 0,
      counts: {},
    };
  }
  return {
    version: 1,
    lastCampfireId: 'cf_village_hearth',
    spawnX: 0,
    spawnZ: 6.5,
    dayTime: 0.36, // crisp bright morning
    weather: 'snowfall',
    hp: 100,
    stamina: 100,
    coinsEarned: 0,
    discoveredAreas: ['village'],
    inventory: {
      berries: 2,
      firewood: 0,
      frost_fish: 1,
    },
    hotbar: ['torch', 'broth', 'berries', 'repair_kit'],
    quests,
    npcMemory: {},
    litCampfires: ['cf_lake_shore', 'cf_pass_rest'],
    litBraziers: [],
    openedChests: [],
    brokenIceWalls: [],
    solvedPuzzles: [],
    collectedWorldItems: [],
    defeatedBosses: [],
    bridgeRepaired: false,
    caveGateOpen: false,
    beaconLit: false,
    torchLit: false,
    cubRescued: false,
    badges: [],
    updatedAt: new Date().toISOString(),
  };
}
