import type { JourneyState } from './data/journey';
export type NavTab = 'home' | 'games' | 'arena' | 'yeti' | 'docs';

export type YetiStage = 'Frost Cub' | 'Glacier Runner' | 'Blizzard Guardian' | 'Apex Lofi';

export type CosmeticSlot = 'hat' | 'scarf' | 'outfit' | 'trail';

export type CharacterId =
  | 'lofi_yeti'
  | 'walrus'
  | 'ika'
  | 'sui_droplet'
  | 'scallop'
  | 'cetus'
  | 'blub'
  | 'node_x'
  | 'glacier_ronin'
  | 'street_yeti'
  | 'neon_yeti'
  | 'mecha_bot'
  | 'mint_yeti'
  | 'sui_walrus'
  | 'sui_axolotl'
  | 'sui_spark'
  | 'sui_blob'
  | 'frost_fox'
  | 'cryo_penguin';

export type RosterCharacterId =
  | 'lofi_yeti'
  | 'walrus'
  | 'ika'
  | 'sui_droplet'
  | 'scallop'
  | 'cetus'
  | 'blub'
  | 'node_x';

export type GraphicsQualityLevel = 'low' | 'medium' | 'high';

export type CharacterSpecialId =
  | 'flurry_rush'
  | 'tusk_slam'
  | 'split_signature'
  | 'tidal_wave'
  | 'shell_guard'
  | 'liquidity_burst'
  | 'bubble_barrage'
  | 'consensus_overload';

export interface CharacterStats {
  speed: number;   // 1..100
  health: number;  // 1..100
  power: number;   // 1..100
  defense: number; // 1..100
}

export interface CharacterAbilitySpec {
  name: string;
  description: string;
  cooldownSec?: number;
  specialId?: CharacterSpecialId;
}

export interface CharacterUnlockCondition {
  type: 'free' | 'progress' | 'coins' | 'nft';
  label: string;
  game?: ProgressionGameKey | 'any';
  level?: number;
  coinCost?: number;
}

export interface CharacterColorScheme {
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  emissiveHex: string;
  skinHex: string;
  rimHex: string;
}

export interface RosterCharacterConfig {
  id: RosterCharacterId;
  name: string;
  species: string;
  role: string;
  theme: string;
  description: string;
  isPremium?: boolean;
  model: {
    archetype: 'yeti' | 'walrus' | 'squid' | 'droplet' | 'shell' | 'whale' | 'fish' | 'robot';
    spriteStyle: string;
    lazyKey: string;
  };
  colors: CharacterColorScheme;
  stats: CharacterStats;
  abilities: {
    primary: CharacterAbilitySpec;
    secondary: CharacterAbilitySpec;
    special: CharacterAbilitySpec;
  };
  unlockCondition: CharacterUnlockCondition;
  nftRequired: {
    enabled: boolean;
    collectionName: string;
    mockPackageId: string;
    structType: string;
  } | null;
  defaultColorway: YetiColorId;
  defaultHat: string;
  defaultScarf: string;
  defaultOutfit: string;
}

export interface PlayableCharacterSpec {
  id: CharacterId;
  name: string;
  title: string;
  species: string;
  description: string;
  defaultHat: string;
  defaultScarf: string;
  defaultOutfit: string;
  defaultColorway: YetiColorId;
  accentHex: string;
}

export type MapId = 'glacier_well' | 'volcanic_springs' | 'aurora_summit' | 'orbital_rift';

export type GameModeId =
  | 'frostwell_quest'
  | 'car_racing'
  | 'shooting'
  | 'stickman_brawl'
  | 'stickman_wrestling'
  | 'stickman_run';

export interface GameModeSpec {
  id: GameModeId;
  dimension: '3D' | '2D';
  name: string;
  shortLabel: string;
  subtitle: string;
  description: string;
  supportsTunnel: boolean;
}

export type YetiColorId =
  | 'classic_lofi'
  | 'glacier_mint'
  | 'aurora_violet'
  | 'sunset_ember'
  | 'midnight_cyan'
  | 'golden_frost'
  | 'crimson_blaze'
  | 'obsidian_stealth'
  | 'sakura_frost'
  | 'toxic_neon';

export interface YetiColorway {
  id: YetiColorId;
  name: string;
  furHex: string;
  skinHex: string;
  chinHex: string;
  accentHex: string;
}

export interface CustomCharacterColors {
  furHex?: string;
  skinHex?: string;
  accentHex?: string;
  outfitHex?: string;
}

export interface ArenaObstacle {
  id: string;
  x: number;
  y: number;
  radius: number;
  kind: 'iceberg' | 'basalt_pillar' | 'aurora_obelisk' | 'asteroid_monolith';
  height: number;
}

export interface ArenaMapSpec {
  id: MapId;
  name: string;
  subtitle: string;
  description: string;
  friction: number;
  speedMult: number;
  accentHex: string;
  hazardName: string;
  obstacleLabel: string;
  landmarkName: string;
}

export interface CosmeticItem {
  id: string;
  name: string;
  slot: CosmeticSlot;
  costGems: number;
  description: string;
  colorHex: string;
  walrusBlobId: string;
}

export interface PtbReceipt {
  digest: string;
  action: string;
  gasSponsored: boolean;
  gasMist: number;
  timestamp: string;
  objectId: string;
}

export interface CareerQuest {
  id: string;
  title: string;
  description: string;
  metric: 'wellDrops' | 'hitsLanded' | 'tasksCompleted' | 'mapsVisited' | 'cratesSmashed';
  target: number;
  rewardGems: number;
  rewardXp: number;
}

export interface ArenaTaskProgress {
  id: string;
  title: string;
  progress: number;
  target: number;
  rewardGems: number;
  completed: boolean;
}

export interface BlockchainSyncState {
  network: 'sui:devnet';
  walrusBlobId?: string;
  walrusUrl?: string;
  profileObjectId?: string;
  packageId?: string;
  lastTxDigest?: string;
  walletSignature?: string;
  stateRootHash?: string;
  lastSyncedAt?: string;
  onChainVerified: boolean;
}

export interface OnChainRunRecord {
  id: string;
  gameMode: GameModeId;
  mapId: MapId;
  characterId: CharacterId;
  score: number;
  xpEarned?: number;
  survivalSeconds?: number;
  wellDrops: number;
  frostGems: number;
  txDigest: string;
  walrusBlobId?: string;
  timestamp: string;
}

export interface YetiObject {
  objectId: string;
  ownerAddress: string;
  authMethod: 'zkLogin (Google)' | 'Sui Wallet' | 'Sponsored Guest';
  characterId?: CharacterId;
  name: string;
  stage: YetiStage;
  level: number;
  xp: number;
  frostGems: number;
  wellDropsContributed: number;
  highScore: number;
  runsCompleted: number;
  version: number;
  colorway: YetiColorId;
  customColors?: CustomCharacterColors;
  mapsPlayed: MapId[];
  totalHits: number;
  cratesSmashed: number;
  tasksCompleted: number;
  claimedQuests: string[];
  equipped: {
    hat: string;
    scarf: string;
    outfit?: string;
    trail: string;
  };
  unlockedCosmetics: string[];
  recentPtbs: PtbReceipt[];
  blockchain?: BlockchainSyncState;
  recentRuns?: OnChainRunRecord[];
}

export interface LeaderboardEntry {
  id: string;
  playerName: string;
  yetiName: string;
  yetiStage: YetiStage;
  score: number;
  wellDrops: number;
  frostGems: number;
  survivalSeconds: number;
  mode: 'solo' | 'tunnel';
  gameMode?: GameModeId;
  mapId?: MapId;
  txDigest: string;
  timestamp: string;
}

export interface WellImpactState {
  totalDropsCollected: number;
  dropsPerWellMilestone: number;
  wellsFunded: number;
  activeContributors: number;
  activeBonusDrops?: number;
  blessingUntil?: number;
}

export interface RunSummary {
  score: number;
  wellDrops: number;
  frostGems: number;
  knockouts: number;
  survivalSeconds: number;
  mode: 'solo' | 'tunnel';
  gameMode?: GameModeId;
  mapId: MapId;
  hitsLanded: number;
  cratesSmashed: number;
  wellBanks: number;
  tasksDone: number;
  rank: number;
  totalContenders: number;
  xpEarned: number;
  extraStatLabel?: string;
  extraStatValue?: string;
}

export type YetiEmoteKind = 'none' | 'wave' | 'dance';

export interface TunnelPlayerSnapshot {
  id: string;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingX?: number;
  facingY?: number;
  hp: number;
  maxHp?: number;
  score: number;
  wellDrops: number;
  carriedDrops: number;
  isBot: boolean;
  characterId?: CharacterId;
  hat: string;
  scarf: string;
  outfit?: string;
  colorway: YetiColorId;
  customColors?: CustomCharacterColors;
  shieldUntil: number;
  boostUntil: number;
  magnetUntil?: number;
  tripleUntil?: number;
  dashing: boolean;
  eliminated: boolean;
  emote?: YetiEmoteKind;
  emoteUntil?: number;
  angle?: number;
  speed?: number;
  lap?: number;
  nextWp?: number;
  nextCheckpoint?: number;
  checkpointsCleared?: number;
  totalProgress?: number;
  nitro?: number;
  finished?: boolean;
  finishTime?: number;
  dropsCollected?: number;
  gemsCollected?: number;
}

export interface TunnelPickupSnapshot {
  id: string;
  kind: 'drop' | 'gem' | 'shield' | 'boost' | 'magnet' | 'triple' | 'medkit';
  x: number;
  y: number;
}

export interface TunnelCrateSnapshot {
  id: string;
  x: number;
  y: number;
  hp: number;
}

export interface TunnelSnowballSnapshot {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface TunnelBeaconSnapshot {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  timeLeft: number;
}

export interface TunnelRoomSnapshot {
  roomId: string;
  mapId: MapId;
  mode?: GameModeId;
  tick: number;
  ringRadius: number;
  timeLeft: number;
  players: TunnelPlayerSnapshot[];
  pickups: TunnelPickupSnapshot[];
  crates: TunnelCrateSnapshot[];
  snowballs: TunnelSnowballSnapshot[];
  beacon: TunnelBeaconSnapshot;
  blessingUntil?: number;
  blessingKind?: YetiEmoteKind;
  globalWellDrops?: number;
  globalBonusDrops?: number;
}

// ============================================================================
// Level Progression, Special Levels, Strategic Power-Ups & Cloud Save Schema
// ============================================================================

export type ProgressionGameKey =
  | 'frostwell3d'
  | 'buggy3d'
  | 'shooter3d'
  | 'beanRaid2d'
  | 'roomEscape2d'
  | 'glacierRun2d';

export type SpecialLevelId = 'bonus_1' | 'bonus_2' | 'bonus_3' | 'endless' | 'daily';

export type LevelId =
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | '11'
  | '12'
  | '13'
  | '14'
  | '15'
  | '16'
  | '17'
  | '18'
  | '19'
  | '20'
  | '21'
  | '22'
  | '23'
  | '24'
  | '25'
  | '26'
  | '27'
  | '28'
  | '29'
  | '30'
  | SpecialLevelId;

export type LevelKind = 'regular' | 'boss' | 'bonus' | 'endless' | 'daily';

/** Every game has its own set; see data/powerUps.ts. */
export type PowerUp2DKind =
  | 'snowball' | 'bubble' | 'hail' | 'plow' | 'turbo' | 'oil' | 'wrench'
  | 'board' | 'boots' | 'jetpack' | 'magnet' | 'flare'
  | 'drones' | 'spread' | 'field' | 'nova' | 'bot' | 'tractor'
  | 'cocoa' | 'lantern' | 'armor' | 'rune' | 'horn'
  | 'vest' | 'adrenaline' | 'grenade' | 'medkit' | 'crate' | 'loot'
  | 'suit' | 'cloak' | 'scanner' | 'emp' | 'oxygen' | 'glove';

export interface PowerUpPlacement {
  id: string;
  kind: PowerUp2DKind;
  /** Normalized arena/track coordinate 0..1 (mapped cleanly to each game's world bounds). */
  nx: number;
  ny: number;
  zoneLabel: string;
  riskySidePath?: boolean;
  /** Only populated on endless mode. */
  respawnSeconds?: number;
}

export interface BossConfig {
  id: string;
  name: string;
  title: string;
  maxHp: number;
  phases: number;
  attackPatterns: string[];
  accentHex: string;
}

export interface LevelRewardSpec {
  coins: number;
  badge?: string;
  cosmeticId?: string;
  colorwayId?: YetiColorId;
  label?: string;
}

export type LevelObjectiveType =
  | 'standard_race'
  | 'time_attack'
  | 'elimination'
  | 'collect'
  | 'chase'
  | 'survival'
  | 'extraction'
  | 'escape'
  | 'boss_battle';

export type SignatureMechanicId =
  | 'none'
  | 'thin_ice'
  | 'shortcut_gate'
  | 'moving_obstacles'
  | 'crumbling_ice'
  | 'wind_gusts'
  | 'time_attack'
  | 'elimination'
  | 'collect_items'
  | 'boss_chase'
  | 'reverse_laps'
  | 'night_visibility'
  | 'steam_vents'
  | 'low_gravity_jumps';

export interface LevelThemeSpec {
  id: string;
  name: string;
  skyTopHex: string;
  skyBotHex: string;
  fogHex: string;
  fogDensity: number;
  ambientHex: string;
  sunHex: string;
  accentHex: string;
  groundHex: string;
  roadHex: string;
  particleHex: string;
  weatherLabel: string;
  musicTag: string;
  isNight?: boolean;
}

export interface LevelSummaryRow {
  game: ProgressionGameKey;
  level: LevelId;
  title: string;
  layoutId: string;
  theme: string;
  objectiveType: LevelObjectiveType;
  mechanic: string;
  difficulty: number;
  boss?: string;
}

export interface LevelConfig {
  game: ProgressionGameKey;
  gameMode: GameModeId;
  id: LevelId;
  order: number;
  kind: LevelKind;
  title: string;
  objective: string;
  objectiveType?: LevelObjectiveType;
  signatureMechanic?: SignatureMechanicId;
  mechanicLabel?: string;
  introTip?: string;
  difficultyRating?: number;
  layoutId?: string;
  layoutSeed?: number;
  theme?: LevelThemeSpec;
  landmarks?: string[];
  hazards?: string[];
  raceTrackKey?: string;
  windStrength?: number;
  iceCoverage?: number;
  isReversedTrack?: boolean;
  isNightLevel?: boolean;
  themeTintHex: string;
  themeTintLabel: string;
  /** Enemy / hazard / pacing multipliers (data-driven curve) */
  enemyCount: number;
  enemyHpMult: number;
  enemySpeedMult: number;
  enemyDamageMult: number;
  spawnRateMult: number;
  waveCount: number;
  /** New enemy archetypes unlocked at levels 3, 5, 7, 9 */
  unlockedEnemyTypes: string[];
  /** Racing parameters */
  laps?: number;
  checkpoints?: number;
  timeLimitSec: number;
  obstacleCount?: number;
  turnTightness?: number;
  aiSpeedMult?: number;
  /** 2D platformer / escape parameters */
  stageLengthMult?: number;
  gapFrequency?: number;
  hazardDensity?: number;
  movingPlatforms?: number;
  crumblingPlatforms?: number;
  safeZoneLengthMult?: number;
  roomCount?: number;
  mechanicIntroduced?: string;
  practiceSection?: boolean;
  clueSteps?: number;
  healthPickups?: number;
  /** Row of the 2D difficulty tables this level plays at (1..10) */
  specLevel?: number;
  /** Star rating targets */
  parTimeSec: number;
  targetCollectibles: number;
  /** Plausibility bounds for server validation */
  minClearTimeSec: number;
  maxPlausibleScore: number;
  /** Strategic hand-placed power-ups (2-4 per level, never random scatter) */
  powerUps: PowerUpPlacement[];
  boss?: BossConfig;
  unlockRequirement?: {
    type: 'level_complete';
    level: number;
  };
  reward: LevelRewardSpec;
  dailyDate?: string;
  dailySeed?: number;
}

export interface PlayerLevelRecord {
  stars: number; // 1..3
  bestScore: number;
  bestTime: number; // seconds
  completedAt: string;
}

export interface GameProgress {
  highestLevel: number; // 1..10 unlocked
  levels: Record<string, PlayerLevelRecord>;
}

export interface FrostwellQuestEntry {
  status: 'locked' | 'available' | 'active' | 'ready' | 'completed';
  stepIndex: number;
  counts: Record<string, number>;
  completedAt?: string;
}

export interface FrostwellSaveState {
  version: number;
  lastCampfireId: string;
  spawnX: number;
  spawnZ: number;
  dayTime: number; // 0..1 (0.28 morning, 0.52 noon, 0.78 dusk, 0.92 night)
  weather: 'clear' | 'snowfall' | 'blizzard';
  hp: number;
  stamina: number;
  coinsEarned: number;
  discoveredAreas: string[];
  inventory: Record<string, number>;
  hotbar: string[];
  quests: Record<string, FrostwellQuestEntry>;
  npcMemory: Record<string, string[]>;
  litCampfires: string[];
  litBraziers: string[];
  openedChests: string[];
  brokenIceWalls: string[];
  solvedPuzzles: string[];
  collectedWorldItems: string[];
  defeatedBosses: string[];
  bridgeRepaired: boolean;
  caveGateOpen: boolean;
  beaconLit: boolean;
  torchLit: boolean;
  cubRescued: boolean;
  badges: string[];
  updatedAt: string;
}

export interface PlayerProgressDoc {
  walletAddress: string;
  createdAt: string;
  lastLogin: string;
  selectedYeti: string;
  unlockedYetis: string[];
  selectedCharacter?: RosterCharacterId;
  unlockedCharacters?: RosterCharacterId[];
  coins: number;
  progress: Record<ProgressionGameKey, GameProgress>;
  achievements: string[];
  dailyChallenge: {
    lastDate: string;
    score: number;
  };
  frostwellQuest?: FrostwellSaveState;
  journey?: JourneyState;
}

export interface LevelCompletionMetrics {
  game: ProgressionGameKey;
  level: LevelId;
  cleared: boolean;
  score: number;
  timeSec: number;
  hpPct: number; // 0..100
  collectiblesFound: number;
  collectiblesTotal: number;
  stars: number; // 0 if failed, 1..3 if cleared
  coinsEarned: number;
  dailyDate?: string;
  mapId?: MapId;
  playerName?: string;
}

/** 'unsigned': saved online for this device only, until the connected wallet signs. */
export type SaveSyncStatus = 'guest' | 'unsigned' | 'idle' | 'saving' | 'saved' | 'offline';

export interface LevelLeaderboardEntry {
  id: string;
  walletAddress: string;
  playerName: string;
  selectedYeti: string;
  game: ProgressionGameKey;
  level: LevelId;
  stars: number;
  score: number;
  timeSec: number;
  completedAt: string;
  dailyDate?: string;
}


/** PlayerProfile object as stored by the Move contract. */
export interface OnChainProfile {
  objectId: string;
  walletAddress: string;
  displayName: string;
  characterId: string;
  yetiName: string;
  colorway: string;
  customColorsJson: string;
  equipped: Record<CosmeticSlot, string>;
  level: number;
  xp: number;
  frostGems: number;
  wellDropsContributed: number;
  highScore: number;
  runsCompleted: number;
  walrusBlobId: string;
  walrusUrl: string;
  updatedAtMs: number;
}

export interface WalletChainInfo {
  address: string;
  /** False until a deployed package ID is set. */
  configured: boolean;
  packageId: string | null;
  online: boolean;
  balanceMist: string | null;
  profile: OnChainProfile | null;
}
