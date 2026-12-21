import type {
  CharacterId,
  PlayerProgressDoc,
  ProgressionGameKey,
  RosterCharacterConfig,
  RosterCharacterId,
} from '../types';
import { PROGRESSION_GAME_KEYS } from './levelConfigs';

/**
 * Data-driven character roster for Yeti Flurry Rush.
 * Fan-made, original stylized designs inspired by the Sui ecosystem.
 * Adding a new character only requires appending a config object here and
 * registering its 3D builder in src/three/rosterModels.ts.
 */
export const CHARACTER_ROSTER: RosterCharacterConfig[] = [
  {
    id: 'lofi_yeti',
    name: 'Lofi the Yeti',
    species: 'Frost Yeti',
    role: 'Balanced',
    theme: 'Glacier blue & Arctic white fur',
    description:
      'Original shaggy glacier guardian built for every arena. Quick ice dashes, reliable defense, and crisp all-around power.',
    model: {
      archetype: 'yeti',
      spriteStyle: 'shaggy_yeti',
      lazyKey: 'yeti',
    },
    colors: {
      primaryHex: '#f4f8fc',
      secondaryHex: '#7ab8e8',
      accentHex: '#38bdf8',
      emissiveHex: '#7dd3fc',
      skinHex: '#87c5ee',
      rimHex: '#bae6fd',
    },
    stats: { speed: 70, health: 74, power: 72, defense: 68 },
    abilities: {
      primary: { name: 'Frost Bolt', description: 'Crisp snowball volley with balanced speed and knockback.' },
      secondary: { name: 'Glacier Cleave', description: 'Wide ice sweep that shatters crates and shields.' },
      special: {
        name: 'Flurry Rush',
        description: 'High-speed ice dash that freezes nearby enemies solid for 2.5s.',
        cooldownSec: 8,
        specialId: 'flurry_rush',
      },
    },
    unlockCondition: {
      type: 'free',
      label: 'Unlocked by default',
    },
    nftRequired: null,
    defaultColorway: 'classic_lofi',
    defaultHat: 'hat_none',
    defaultScarf: 'scarf_none',
    defaultOutfit: 'outfit_hoodie',
  },
  {
    id: 'walrus',
    name: 'Walrus',
    species: 'Vault Pinniped',
    role: 'Tank',
    theme: 'Deep-ocean blue, teal armor & storage-vault motifs',
    description:
      'Armored heavyweight guardian with curved ivory tusks and deep-ocean vault plates. Built to soak brutal hits and control crowds.',
    model: {
      archetype: 'walrus',
      spriteStyle: 'vault_walrus',
      lazyKey: 'walrus',
    },
    colors: {
      primaryHex: '#0f4c64',
      secondaryHex: '#14b8a6',
      accentHex: '#2dd4bf',
      emissiveHex: '#5eead4',
      skinHex: '#296b82',
      rimHex: '#99f6e4',
    },
    stats: { speed: 46, health: 96, power: 78, defense: 95 },
    abilities: {
      primary: { name: 'Anchor Shot', description: 'Heavy depth charge that jolts enemies back.' },
      secondary: { name: 'Vault Bash', description: 'Armored shoulder slam with high stagger.' },
      special: {
        name: 'Tusk Slam',
        description: 'Ground-pound shockwave that launches and stuns nearby foes.',
        cooldownSec: 9.5,
        specialId: 'tusk_slam',
      },
    },
    unlockCondition: {
      type: 'progress',
      label: 'Clear Frostwell Quest Ch. 4 or 350 coins',
      game: 'frostwell3d',
      level: 4,
      coinCost: 350,
    },
    nftRequired: {
      enabled: true,
      collectionName: 'Ocean Vault Guardians (Stub)',
      mockPackageId: '0x0000000000000000000000000000000000000000000000000000000000000a01',
      structType: '::guardian::WalrusPass',
    },
    defaultColorway: 'midnight_cyan',
    defaultHat: 'hat_none',
    defaultScarf: 'scarf_none',
    defaultOutfit: 'outfit_none',
  },
  {
    id: 'ika',
    name: 'Ika',
    species: 'Neon Squid',
    role: 'Agile',
    theme: 'Ultraviolet purple, obsidian ink & neon cyan',
    description:
      'Blazingly fast cephalopod infiltrator with animated tentacles. Fragile hull, lethal burst mobility, and deceptive clone tricks.',
    model: {
      archetype: 'squid',
      spriteStyle: 'neon_squid',
      lazyKey: 'ika',
    },
    colors: {
      primaryHex: '#6d28d9',
      secondaryHex: '#c084fc',
      accentHex: '#e879f9',
      emissiveHex: '#f0abfc',
      skinHex: '#8b5cf6',
      rimHex: '#22d3ee',
    },
    stats: { speed: 96, health: 48, power: 76, defense: 44 },
    abilities: {
      primary: { name: 'Ink Dart', description: 'Rapid violet dart fired with razor-low recoil.' },
      secondary: { name: 'Tentacle Whip', description: 'Fast sweeping lash with wide arc reach.' },
      special: {
        name: 'Split Signature',
        description: 'Spawns 2 neon decoy clones that draw fire and echo attacks.',
        cooldownSec: 10,
        specialId: 'split_signature',
      },
    },
    unlockCondition: {
      type: 'progress',
      label: 'Clear Buggy 3D Level 5 or 350 coins',
      game: 'buggy3d',
      level: 5,
      coinCost: 350,
    },
    nftRequired: {
      enabled: true,
      collectionName: 'Split-Sig Phantoms (Stub)',
      mockPackageId: '0x0000000000000000000000000000000000000000000000000000000000000a02',
      structType: '::phantom::IkaPass',
    },
    defaultColorway: 'aurora_violet',
    defaultHat: 'hat_none',
    defaultScarf: 'scarf_none',
    defaultOutfit: 'outfit_none',
  },
  {
    id: 'sui_droplet',
    name: 'Sui Droplet',
    species: 'Hydro Spirit',
    role: 'Support',
    theme: 'Translucent aqua glass & bright sky ripples',
    description:
      'Buoyant elemental water spirit styled around clean fluid curves. Keeps squads standing with restorative waves and smooth control.',
    model: {
      archetype: 'droplet',
      spriteStyle: 'hydro_drop',
      lazyKey: 'sui_droplet',
    },
    colors: {
      primaryHex: '#0ea5e9',
      secondaryHex: '#bae6fd',
      accentHex: '#38bdf8',
      emissiveHex: '#7dd3fc',
      skinHex: '#7dd3fc',
      rimHex: '#e0f2fe',
    },
    stats: { speed: 74, health: 72, power: 64, defense: 74 },
    abilities: {
      primary: { name: 'Aqua Pulse', description: 'Piercing water orb with steady flow rate.' },
      secondary: { name: 'Ripple Ring', description: 'Circular splash that nudges close attackers away.' },
      special: {
        name: 'Tidal Wave',
        description: 'Expanding wave pushes enemies back and heals you & nearby allies.',
        cooldownSec: 9,
        specialId: 'tidal_wave',
      },
    },
    unlockCondition: {
      type: 'progress',
      label: 'Clear Level 3 in any game or 200 coins',
      game: 'any',
      level: 3,
      coinCost: 200,
    },
    nftRequired: {
      enabled: true,
      collectionName: 'Hydro Spirits (Stub)',
      mockPackageId: '0x0000000000000000000000000000000000000000000000000000000000000a03',
      structType: '::hydro::DropletPass',
    },
    defaultColorway: 'classic_lofi',
    defaultHat: 'hat_none',
    defaultScarf: 'scarf_none',
    defaultOutfit: 'outfit_none',
  },
  {
    id: 'scallop',
    name: 'Scallop',
    species: 'Pearl Warden',
    role: 'Defensive',
    theme: 'Iridescent pearl ivory, sea-teal & brushed gold',
    description:
      'Armored coastal defender crowned with ribbed pearl shell plates. Turns enemy aggression back at them with reflective barriers.',
    model: {
      archetype: 'shell',
      spriteStyle: 'pearl_shell',
      lazyKey: 'scallop',
    },
    colors: {
      primaryHex: '#f1f5f9',
      secondaryHex: '#0d9488',
      accentHex: '#f59e0b',
      emissiveHex: '#fde68a',
      skinHex: '#5eead4',
      rimHex: '#fef3c7',
    },
    stats: { speed: 58, health: 86, power: 62, defense: 96 },
    abilities: {
      primary: { name: 'Pearl Shard', description: 'Crisp high-velocity shard with tight spread.' },
      secondary: { name: 'Shell Guard Strike', description: 'Shield bash that trims incoming damage.' },
      special: {
        name: 'Shell Guard',
        description: 'Become invulnerable for 3s and reflect damage back at attackers.',
        cooldownSec: 10.5,
        specialId: 'shell_guard',
      },
    },
    unlockCondition: {
      type: 'progress',
      label: 'Clear Room Escape 2D Level 5 or 400 coins',
      game: 'roomEscape2d',
      level: 5,
      coinCost: 400,
    },
    nftRequired: {
      enabled: true,
      collectionName: 'Pearl Wardens (Stub)',
      mockPackageId: '0x0000000000000000000000000000000000000000000000000000000000000a04',
      structType: '::warden::ScallopPass',
    },
    defaultColorway: 'golden_frost',
    defaultHat: 'hat_none',
    defaultScarf: 'scarf_none',
    defaultOutfit: 'outfit_none',
  },
  {
    id: 'cetus',
    name: 'Cetus',
    species: 'Tide Leviathan',
    role: 'Heavy Hitter',
    theme: 'Deep sapphire whale armor & emerald flow vents',
    description:
      'Colossal aquatic powerhouse inspired by deep-sea whales. Slow momentum gives way to crushing gravity wells and heavy bursts.',
    model: {
      archetype: 'whale',
      spriteStyle: 'tide_whale',
      lazyKey: 'cetus',
    },
    colors: {
      primaryHex: '#1e3a8a',
      secondaryHex: '#06b6d4',
      accentHex: '#10b981',
      emissiveHex: '#34d399',
      skinHex: '#2563eb',
      rimHex: '#6ee7b7',
    },
    stats: { speed: 52, health: 92, power: 95, defense: 82 },
    abilities: {
      primary: { name: 'Hydro Cannon', description: 'Heavy pressurized blast dealing big impact damage.' },
      secondary: { name: 'Fluke Slam', description: 'Tail-fin sweep with strong knockback radius.' },
      special: {
        name: 'Liquidity Burst',
        description: 'Vortex pulls enemies inward and detonates high-damage area burst.',
        cooldownSec: 10,
        specialId: 'liquidity_burst',
      },
    },
    unlockCondition: {
      type: 'progress',
      label: 'Clear Bean Raid 2D Level 5 or 500 coins',
      game: 'beanRaid2d',
      level: 5,
      coinCost: 500,
    },
    nftRequired: {
      enabled: true,
      collectionName: 'Abyssal Leviathans (Stub)',
      mockPackageId: '0x0000000000000000000000000000000000000000000000000000000000000a05',
      structType: '::leviathan::CetusPass',
    },
    defaultColorway: 'glacier_mint',
    defaultHat: 'hat_none',
    defaultScarf: 'scarf_none',
    defaultOutfit: 'outfit_none',
  },
  {
    id: 'blub',
    name: 'Blub',
    species: 'Glacier Fish',
    role: 'Speedster',
    theme: 'Bright coral-orange, tropical fins & bubbly cyan',
    description:
      'Energetic comedic fish with oversized expressive eyes and rapid flipper hops. Floods the lane with playful high-tempo bubble volleys.',
    model: {
      archetype: 'fish',
      spriteStyle: 'bubble_fish',
      lazyKey: 'blub',
    },
    colors: {
      primaryHex: '#f97316',
      secondaryHex: '#38bdf8',
      accentHex: '#facc15',
      emissiveHex: '#7dd3fc',
      skinHex: '#fb923c',
      rimHex: '#fde047',
    },
    stats: { speed: 92, health: 58, power: 68, defense: 52 },
    abilities: {
      primary: { name: 'Pop Bubble', description: 'Bouncy fast-firing water bubbles with splash.' },
      secondary: { name: 'Flipper Dash', description: 'Quick zip dodge with comedic flop boost.' },
      special: {
        name: 'Bubble Barrage',
        description: 'Unleashes a rapid 10-bubble fan barrage that peppers all targets.',
        cooldownSec: 7.5,
        specialId: 'bubble_barrage',
      },
    },
    unlockCondition: {
      type: 'progress',
      label: 'Clear Glacier Run 2D Level 5 or 300 coins',
      game: 'glacierRun2d',
      level: 5,
      coinCost: 300,
    },
    nftRequired: {
      enabled: true,
      collectionName: 'Bubble Reef Crew (Stub)',
      mockPackageId: '0x0000000000000000000000000000000000000000000000000000000000000a06',
      structType: '::reef::BlubPass',
    },
    defaultColorway: 'sunset_ember',
    defaultHat: 'hat_none',
    defaultScarf: 'scarf_none',
    defaultOutfit: 'outfit_none',
  },
  {
    id: 'node_x',
    name: 'NODE-X',
    species: 'Validator Robot',
    role: 'Premium Striker',
    theme: 'Brushed titanium, glowing emissive panels & hologram rings',
    description:
      'Original sleek sci-fi combat automaton built for precision consensus warfare. Articulated hydraulic joints, chest reactor core, and orbiting holographic telemetry ring.',
    isPremium: true,
    model: {
      archetype: 'robot',
      spriteStyle: 'validator_robot',
      lazyKey: 'node_x',
    },
    colors: {
      primaryHex: '#334155',
      secondaryHex: '#cbd5e1',
      accentHex: '#22d3ee',
      emissiveHex: '#38bdf8',
      skinHex: '#0f172a',
      rimHex: '#67e8f9',
    },
    stats: { speed: 78, health: 80, power: 98, defense: 80 },
    abilities: {
      primary: { name: 'Rail Pulse', description: 'High-energy precision bolt with zero arc drop.' },
      secondary: { name: 'Arc Blade', description: 'Charged titanium saber sweep that ignores light armor.' },
      special: {
        name: 'Consensus Overload',
        description: 'Fires a charged beam that chains lightning between up to 5 enemies.',
        cooldownSec: 9.5,
        specialId: 'consensus_overload',
      },
    },
    unlockCondition: {
      type: 'progress',
      label: 'Clear Level 10 in any game or 900 coins',
      game: 'any',
      level: 10,
      coinCost: 900,
    },
    nftRequired: {
      enabled: true,
      collectionName: 'NODE-X Genesis Keys (Stub)',
      mockPackageId: '0x0000000000000000000000000000000000000000000000000000000000000a07',
      structType: '::nodex::ValidatorKey',
    },
    defaultColorway: 'obsidian_stealth',
    defaultHat: 'hat_none',
    defaultScarf: 'scarf_none',
    defaultOutfit: 'outfit_cyber',
  },
];

export const ROSTER_IDS: RosterCharacterId[] = CHARACTER_ROSTER.map((c) => c.id);

export function toRosterCharacterId(id?: CharacterId | string): RosterCharacterId {
  switch (id) {
    case 'lofi_yeti':
    case 'walrus':
    case 'ika':
    case 'sui_droplet':
    case 'scallop':
    case 'cetus':
    case 'blub':
    case 'node_x':
      return id;
    case 'sui_walrus':
    case 'street_yeti':
      return 'walrus';
    case 'neon_yeti':
    case 'sui_spark':
      return 'ika';
    case 'sui_axolotl':
    case 'mint_yeti':
    case 'sui_blob':
      return 'sui_droplet';
    case 'cryo_penguin':
    case 'frost_fox':
      return 'blub';
    case 'mecha_bot':
      return 'node_x';
    case 'glacier_ronin':
      return 'cetus';
    default:
      return 'lofi_yeti';
  }
}

export function getRosterCharacter(id?: CharacterId | string): RosterCharacterConfig {
  const rid = toRosterCharacterId(id);
  return CHARACTER_ROSTER.find((c) => c.id === rid) || CHARACTER_ROSTER[0];
}

/**
 * Computes gameplay stat multipliers normalized around balanced Lofi Yeti (~1.0).
 */
export function getCharacterStatMultipliers(id?: CharacterId | string): {
  speedMult: number;
  maxHpMult: number;
  powerMult: number;
  damageTakenMult: number;
} {
  const cfg = getRosterCharacter(id);
  return {
    speedMult: 0.78 + (cfg.stats.speed / 100) * 0.44, // 0.98..1.20
    maxHpMult: 0.72 + (cfg.stats.health / 100) * 0.58, // 1.00..1.28
    powerMult: 0.76 + (cfg.stats.power / 100) * 0.54, // 1.02..1.29
    damageTakenMult: Math.max(0.62, 1.24 - (cfg.stats.defense / 100) * 0.62), // 0.65..0.97
  };
}

export interface CharacterMotionProfile {
  accelMult: number;      // How quickly velocity ramps up toward target speed
  decelMult: number;      // Friction / stopping rate
  airControlMult: number; // Horizontal steering responsiveness in air (2D)
  turnRateMult: number;   // Damped rotation responsiveness (3D)
  leanMult: number;       // Banking lean into turns
  strideMult: number;     // Stride length modifier (heavier = slower deeper stride)
  squashMult: number;     // Jump/landing squash & stretch weight
  weightClass: 'light' | 'medium' | 'heavy';
}

/**
 * Derives distinct acceleration, turning, air-control, and weight feel per character.
 * Heavy tanks (e.g., Walrus) accelerate & turn slowly with heavier landings;
 * agile heroes (e.g., Ika) accelerate, reverse, and turn rapidly.
 */
export function getCharacterMotionProfile(id?: CharacterId | string): CharacterMotionProfile {
  const cfg = getRosterCharacter(id);
  const spdNorm = Math.max(0, Math.min(1, (cfg.stats.speed - 40) / 60)); // 0 (Walrus ~46) .. 1 (Ika ~96)
  const defNorm = Math.max(0, Math.min(1, (cfg.stats.defense - 35) / 65)); // heaviness proxy
  const agility = Math.max(0, Math.min(1, spdNorm * 0.72 + (1 - defNorm) * 0.28));

  const weightClass: 'light' | 'medium' | 'heavy' =
    agility < 0.34 ? 'heavy' : agility > 0.72 ? 'light' : 'medium';

  return {
    accelMult: 0.66 + agility * 0.62,      // 0.66 (heavy) .. 1.28 (agile)
    decelMult: 0.74 + agility * 0.50,      // 0.74 .. 1.24
    airControlMult: 0.52 + agility * 0.42, // 0.52 .. 0.94
    turnRateMult: 0.68 + agility * 0.62,   // 0.68 .. 1.30
    leanMult: 0.75 + agility * 0.55,       // 0.75 .. 1.30
    strideMult: 1.18 - agility * 0.28,     // heavier = longer weighted steps
    squashMult: 1.25 - agility * 0.40,     // heavier = punchier landing squash
    weightClass,
  };
}

/**
 * Evaluates whether a character's progress unlock requirement is satisfied.
 */
export function meetsCharacterProgressUnlock(
  config: RosterCharacterConfig,
  doc: PlayerProgressDoc | null | undefined
): boolean {
  if (config.unlockCondition.type === 'free') return true;
  if (!doc?.progress) return false;
  const reqLevel = config.unlockCondition.level ?? 0;
  if (reqLevel <= 0) return false;

  const game = config.unlockCondition.game;
  if (game === 'any') {
    return PROGRESSION_GAME_KEYS.some((k: ProgressionGameKey) =>
      Boolean(doc.progress[k]?.levels?.[String(reqLevel)])
    );
  }
  if (game) {
    return Boolean(doc.progress[game]?.levels?.[String(reqLevel)]);
  }
  return false;
}

export function getUnlockedCharactersList(
  doc: PlayerProgressDoc | null | undefined
): RosterCharacterId[] {
  const set = new Set<RosterCharacterId>(['lofi_yeti']);
  if (Array.isArray(doc?.unlockedCharacters)) {
    doc.unlockedCharacters.forEach((id) => {
      if (ROSTER_IDS.includes(id)) set.add(id);
    });
  }
  // Automatically unlock any hero whose level requirement is already cleared
  for (const cfg of CHARACTER_ROSTER) {
    if (meetsCharacterProgressUnlock(cfg, doc)) {
      set.add(cfg.id);
    }
  }
  return Array.from(set);
}

export function isCharacterUnlocked(
  id: CharacterId | string,
  doc: PlayerProgressDoc | null | undefined
): boolean {
  const rid = toRosterCharacterId(id);
  return getUnlockedCharactersList(doc).includes(rid);
}

/**
 * TODO: Replace this mock NFT ownership check with a real Sui RPC query using
 * suiClient.getOwnedObjects({ owner: walletAddress, filter: { StructType } }).
 */
export async function checkCharacterNftOwnershipMock(
  characterId: RosterCharacterId,
  walletAddress?: string
): Promise<{ owned: boolean; mockVerified: boolean; message: string }> {
  const cfg = getRosterCharacter(characterId);
  if (!cfg.nftRequired?.enabled) {
    return { owned: false, mockVerified: false, message: 'No NFT pass required for this hero.' };
  }
  if (!walletAddress) {
    return {
      owned: false,
      mockVerified: false,
      message: 'Connect a Sui wallet to check NFT pass ownership.',
    };
  }
  // Simulated async RPC latency for the stub check
  await new Promise((resolve) => setTimeout(resolve, 450));

  // TODO: Replace with real on-chain check against cfg.nftRequired.mockPackageId + structType.
  // For local preview testing, wallets ending in 'a', '0', 'f', or '8' simulate owning a pass,
  // while all other wallets display clear guidance to unlock via gameplay or coins.
  const lastChar = walletAddress.trim().toLowerCase().slice(-1);
  const owned = ['0', '8', 'a', 'f'].includes(lastChar);
  return {
    owned,
    mockVerified: true,
    message: owned
      ? `Mock check passed for ${cfg.nftRequired.collectionName}. (Replace stub with live Sui RPC)`
      : `No ${cfg.nftRequired.collectionName} NFT found in mock check. Clear the level goal or use coins.`,
  };
}
