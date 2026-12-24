import type { CharacterId, CustomCharacterColors, YetiColorId } from '../types';
import { getRosterCharacter, toRosterCharacterId } from '../data/characterRoster';
import { resolveCharacterId, resolveCharacterPalette } from '../data/gameCatalog';
import { COSMETICS_CATALOG } from '../data/moveContracts';
import {
  drawFoeArt,
  drawHeroArt,
  mixHex,
  type CharacterRig,
  type HeroLook,
  type HeroSpecies,
  type Limb,
  type Mood,
} from './characterArt';

export type StickmanPose =
  | 'idle'
  | 'run'
  | 'skid'
  | 'jump'
  | 'apex'
  | 'fall'
  | 'land'
  | 'guard'
  | 'jab'
  | 'heavy'
  | 'grapple'
  | 'suplex'
  | 'finisher'
  | 'pin'
  | 'hurt'
  | 'down'
  | 'slide'
  | 'victory'
  | 'wave'
  | 'climb'
  | 'slash1'
  | 'slash2'
  | 'slash3'
  | 'spin'
  | 'shoot';

export interface StickmanDrawOptions {
  /** What the legs do while the upper body attacks or flinches. */
  footing?: 'planted' | 'running' | 'airborne';
  x: number;
  y: number;
  facing: 1 | -1;
  pose: StickmanPose;
  animTime: number;
  actionProgress?: number;
  scale?: number;
  isLofiYeti?: boolean;
  characterId?: CharacterId;
  colorwayId?: YetiColorId;
  customColors?: CustomCharacterColors;
  hatId?: string;
  scarfId?: string;
  outfitId?: string;
  customStroke?: string;
  customAccent?: string;
  hasBelt?: boolean;
  shielded?: boolean;
  raged?: boolean;
  finisherReady?: boolean;
  weapon?: 'sword' | 'blaster' | 'pistols' | 'scanner';
  imposterVisor?: boolean;
  bossAura?: boolean;
  hp: number;
  maxHp: number;
  label?: string;
  flashHit?: boolean;
  landingImpact?: number;
  runPhase?: number;
  squashX?: number;
  squashY?: number;
  /** Stable object identifying this character between frames; enables blended motion. */
  animKey?: object;
  hideNameplate?: boolean;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function drawPowerUpIcon(
  ctx: CanvasRenderingContext2D,
  kind: 'drop' | 'gem' | 'medkit' | 'shield' | 'rage' | 'magnet' | 'slow_mo' | 'mega_shot' | 'frost_blade' | 'triple_shot',
  x: number,
  y: number,
  animTime: number
): void {
  const bob = Math.sin(animTime * 4.5 + x * 0.04) * 4;
  ctx.save();
  ctx.translate(x, y + bob);

  if (kind === 'drop') {
    const grad = ctx.createLinearGradient(0, -14, 0, 14);
    grad.addColorStop(0, '#bae6fd');
    grad.addColorStop(1, '#0284c7');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.bezierCurveTo(11, -1, 13, 12, 0, 14);
    ctx.bezierCurveTo(-13, 12, -11, -1, 0, -14);
    ctx.fill();
    ctx.stroke();

    // Gloss highlight
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(-3.5, 2, 2.2, 4.5, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (kind === 'gem') {
    const grad = ctx.createLinearGradient(-10, -14, 10, 14);
    grad.addColorStop(0, '#cffafe');
    grad.addColorStop(0.5, '#22d3ee');
    grad.addColorStop(1, '#0284c7');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -15);
    ctx.lineTo(12, 0);
    ctx.lineTo(0, 15);
    ctx.lineTo(-12, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -15);
    ctx.lineTo(0, 15);
    ctx.moveTo(-12, 0);
    ctx.lineTo(12, 0);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Soft outer aura ring for Power-Up Orbs
  const auraColor =
    kind === 'medkit'
      ? 'rgba(34, 197, 94, 0.32)'
      : kind === 'shield'
      ? 'rgba(56, 189, 248, 0.34)'
      : kind === 'rage'
      ? 'rgba(251, 146, 60, 0.36)'
      : kind === 'slow_mo'
      ? 'rgba(34, 211, 238, 0.36)'
      : kind === 'mega_shot'
      ? 'rgba(250, 204, 21, 0.38)'
      : kind === 'frost_blade'
      ? 'rgba(125, 211, 252, 0.4)'
      : kind === 'triple_shot'
      ? 'rgba(251, 113, 133, 0.38)'
      : 'rgba(192, 132, 252, 0.34)';

  const pulse = 22 + Math.sin(animTime * 6) * 2.5;
  ctx.fillStyle = auraColor;
  ctx.beginPath();
  ctx.arc(0, 0, pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(7, 19, 36, 0.9)';
  ctx.strokeStyle =
    kind === 'medkit'
      ? '#4ade80'
      : kind === 'shield'
      ? '#38bdf8'
      : kind === 'rage'
      ? '#fb923c'
      : kind === 'slow_mo'
      ? '#22d3ee'
      : kind === 'mega_shot'
      ? '#facc15'
      : kind === 'frost_blade'
      ? '#7dd3fc'
      : kind === 'triple_shot'
      ? '#fb7185'
      : '#c084fc';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (kind === 'medkit') {
    // Crisp White First-Aid Box + Handle + Red/Green Medical Cross
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(-5, -11, 10, 4);
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-11, -7, 22, 16, 3);
    ctx.fill();
    ctx.stroke();
    // Red/Emerald Cross graphic
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(-2.4, -4, 4.8, 10);
    ctx.fillRect(-5, -1.4, 10, 4.8);
  } else if (kind === 'shield') {
    // Crisp Blue Heraldic Shield Sprite
    const grad = ctx.createLinearGradient(-10, -11, 10, 12);
    grad.addColorStop(0, '#bae6fd');
    grad.addColorStop(0.5, '#38bdf8');
    grad.addColorStop(1, '#0284c7');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#f0f9ff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(10, -8);
    ctx.quadraticCurveTo(10, 5, 0, 12);
    ctx.quadraticCurveTo(-10, 5, -10, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Inner shield bevel shine
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(0, 9);
    ctx.quadraticCurveTo(-7, 3, -7, -6);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'rage') {
    // Crisp Blazing Flame / Power Lightning Sprite
    ctx.fillStyle = '#f97316';
    ctx.strokeStyle = '#fed7aa';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(1, -13);
    ctx.quadraticCurveTo(11, -4, 9, 5);
    ctx.quadraticCurveTo(7, 12, 0, 12);
    ctx.quadraticCurveTo(-9, 12, -9, 3);
    ctx.quadraticCurveTo(-9, -4, -3, -8);
    ctx.quadraticCurveTo(-2, -3, 1, -13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.quadraticCurveTo(5, 2, 4, 7);
    ctx.quadraticCurveTo(0, 10, -4, 6);
    ctx.quadraticCurveTo(-4, 1, 0, -4);
    ctx.fill();
  } else if (kind === 'magnet') {
    // Crisp Classic U-Shaped Horseshoe Magnet with Silver Poles & Energy Arcs
    ctx.lineCap = 'butt';
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(0, 2, 8.5, 0, Math.PI, false);
    ctx.moveTo(-8.5, 2);
    ctx.lineTo(-8.5, -5);
    ctx.moveTo(8.5, 2);
    ctx.lineTo(8.5, -5);
    ctx.stroke();

    // Silver metallic tips
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-11.4, -9, 5.8, 4.5);
    ctx.fillRect(5.6, -9, 5.8, 4.5);

    // Attraction spark arc
    ctx.strokeStyle = '#e9d5ff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, -10, 5, Math.PI + 0.4, -0.4);
    ctx.stroke();
  } else if (kind === 'slow_mo') {
    ctx.strokeStyle = '#cffafe';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 9, -Math.PI * 0.8, Math.PI * 0.8);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-2, -8);
    ctx.lineTo(-2, 1);
    ctx.lineTo(5, 5);
    ctx.stroke();
  } else if (kind === 'mega_shot') {
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(4, -3);
    ctx.lineTo(11, 0);
    ctx.lineTo(4, 3);
    ctx.lineTo(0, 12);
    ctx.lineTo(-4, 3);
    ctx.lineTo(-11, 0);
    ctx.lineTo(-4, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'frost_blade') {
    ctx.rotate(0.7);
    ctx.translate(0, 9);
    ctx.scale(0.42, 0.42);
    drawBlade(ctx, '#38bdf8');
  } else if (kind === 'triple_shot') {
    for (const a of [-0.55, 0, 0.55]) {
      ctx.save();
      ctx.translate(-8, 0);
      ctx.rotate(a);
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.roundRect(5, -2.4, 9, 4.8, 1);
      ctx.fill();
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(14, 0, 2.4, -Math.PI / 2, Math.PI / 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // A glint circles each orb so it reads from across the stage
  if (kind !== 'magnet') {
    const g = animTime * 2.4 + x * 0.01;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(Math.cos(g) * 18, Math.sin(g) * 18, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/** Joint channels blended between poses, in a fixed order. */
type PoseChannels = number[];

interface MotionState {
  time: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  pose: StickmanPose;
  /** Last pose actually shown, and the decaying offset left over from the previous pose. */
  shown: PoseChannels;
  offset: PoseChannels;
  blendRate: number;
  face: number;
  sway: number;
  swayVel: number;
  lift: number;
}

const motionStates = new WeakMap<object, MotionState>();

const BLADE_POSES: StickmanPose[] = ['slash1', 'slash2', 'slash3', 'spin'];
const SNAPPY_POSES: StickmanPose[] = [
  'jab', 'heavy', 'hurt', 'guard', 'land', 'finisher', 'shoot', ...BLADE_POSES,
];

/** A blow in three beats: pull back, snap through the target, settle past it. */
function strikeCurve(p: number): number {
  if (p < 0.2) return -0.24 * Math.sin((p / 0.2) * Math.PI * 0.5);
  if (p < 0.45) return -0.24 + 1.32 * (1 - (1 - (p - 0.2) / 0.25) ** 3);
  return 1.08 - 0.08 * Math.min(1, (p - 0.45) / 0.3);
}

/** Kick of a shot: instant, then the arm absorbs it. */
const recoilCurve = (p: number): number => Math.min(1, p / 0.06) * Math.exp(-p * 5.5);

const GROUNDED_POSES: StickmanPose[] = [
  'idle', 'skid', 'land', 'guard', 'jab', 'heavy', 'hurt', 'grapple', 'victory', 'wave',
  'slash1', 'slash2', 'slash3', 'spin', 'shoot',
];

/** Blends into each new pose without lagging behind it, and springs loose parts around. */
function advanceMotion(
  key: object,
  target: PoseChannels,
  pose: StickmanPose,
  x: number,
  y: number,
  facing: number,
  time: number
): { channels: PoseChannels; face: number; sway: number; lift: number } {
  let m = motionStates.get(key);
  if (!m || time < m.time || time - m.time > 0.4) {
    m = {
      time, x, y, vx: 0, vy: 0, pose,
      shown: target.slice(),
      offset: target.map(() => 0),
      blendRate: 16,
      face: facing,
      sway: 0, swayVel: 0, lift: 0,
    };
    motionStates.set(key, m);
  }
  const dt = Math.min(0.05, time - m.time);
  if (dt > 0) {
    // Teleports and respawns must not whip the fur around
    const rawVx = Math.abs(x - m.x) > 120 ? 0 : (x - m.x) / dt;
    const rawVy = Math.abs(y - m.y) > 120 ? 0 : (y - m.y) / dt;
    const k = 1 - Math.exp(-dt * 14);
    m.vx += (rawVx - m.vx) * k;
    m.vy += (rawVy - m.vy) * k;
    if (pose !== m.pose) {
      m.offset = m.shown.map((v, i) => v - target[i]);
      m.blendRate = SNAPPY_POSES.includes(pose) ? 26 : 13;
      m.pose = pose;
    }
    const decay = Math.exp(-dt * m.blendRate);
    m.offset = m.offset.map((v) => v * decay);

    let pull = Math.max(-1.1, Math.min(1.1, (-m.vx * facing) / 380));
    if (pose === 'run') pull = Math.min(pull, -0.72);
    m.swayVel += ((pull - m.sway) * 130 - m.swayVel * 9) * dt;
    m.sway += m.swayVel * dt;
    const liftTarget = Math.max(-1, Math.min(1, -m.vy / 620));
    m.lift += (liftTarget - m.lift) * (1 - Math.exp(-dt * 11));
    m.face += (facing - m.face) * (1 - Math.exp(-dt * 24));
    m.time = time;
    m.x = x;
    m.y = y;
  }
  m.shown = target.map((v, i) => v + m!.offset[i]);
  return { channels: m.shown, face: m.face, sway: m.sway, lift: m.lift };
}

/** Two-bone IK with the knee bending forwards. */
function solveLeg(ax: number, ay: number, tx: number, ty: number, l1: number, l2: number): Limb {
  const dx = tx - ax;
  const dy = ty - ay;
  const d = Math.min(l1 + l2 - 0.05, Math.max(4, Math.hypot(dx, dy)));
  const base = Math.atan2(dx, dy);
  const bend = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  const b = { x: ax + Math.sin(base + bend) * l1, y: ay + Math.cos(base + bend) * l1 };
  return { a: { x: ax, y: ay }, b, c: { x: ax + Math.sin(base) * d, y: ay + Math.cos(base) * d } };
}

const HERO_SPECIES: Partial<Record<CharacterId, HeroSpecies>> = {
  walrus: 'walrus',
  ika: 'squid',
  sui_droplet: 'droplet',
  scallop: 'shell',
  cetus: 'whale',
  blub: 'fish',
  node_x: 'robot',
  mecha_bot: 'robot',
};

/** Fur [body, shadow, skin] for crew yetis that are not plain white. */
const CREW_FUR: Partial<Record<CharacterId, [string, string, string]>> = {
  glacier_ronin: ['#1f4f8f', '#122c55', '#7f93b8'],
  street_yeti: ['#f5f0e6', '#cbbfa8', '#7ab8e8'],
  neon_yeti: ['#e85ff0', '#a832b8', '#d9b8f5'],
  mint_yeti: ['#17b39b', '#0b7d6c', '#99f6e4'],
};

function resolveHeroLook(
  characterId: CharacterId,
  colorwayId: YetiColorId,
  customColors: CustomCharacterColors | undefined,
  hatId: string,
  scarfId: string,
  outfitId: string
): HeroLook {
  const id = resolveCharacterId(characterId);
  const roster = getRosterCharacter(toRosterCharacterId(id));
  const palette = resolveCharacterPalette(colorwayId, customColors);
  const species = HERO_SPECIES[id] ?? 'yeti';
  // Every hero keeps their signature colours until the player picks another skin
  const signature = colorwayId === 'classic_lofi' || colorwayId === roster.defaultColorway;
  const outfitHex = COSMETICS_CATALOG.find((c) => c.id === outfitId)?.colorHex;
  const scarfHex = COSMETICS_CATALOG.find((c) => c.id === scarfId)?.colorHex;

  let fur: string;
  let furShadow: string;
  let skin: string;
  let secondary = roster.colors.secondaryHex;
  if (species === 'yeti') {
    const crew = signature ? CREW_FUR[id] : undefined;
    fur = customColors?.furHex || crew?.[0] || palette.furHex;
    furShadow = customColors?.furHex || !crew ? mixHex(fur, '#4b6386', 0.36) : crew[1];
    skin = customColors?.skinHex || crew?.[2] || (signature ? '#6da3d8' : palette.skinHex);
  } else if (species === 'robot') {
    fur = signature ? roster.colors.primaryHex : mixHex(palette.skinHex, '#1e293b', 0.6);
    secondary = customColors?.furHex || (signature ? secondary : mixHex(palette.skinHex, '#e2e8f0', 0.35));
    furShadow = fur;
    skin = customColors?.skinHex || roster.colors.skinHex;
  } else {
    fur = customColors?.furHex || (signature ? roster.colors.primaryHex : palette.skinHex);
    furShadow = fur;
    skin = customColors?.skinHex || (signature ? roster.colors.skinHex : palette.chinHex);
  }
  return {
    species,
    variant:
      id === 'street_yeti' ? 'street' : id === 'neon_yeti' ? 'neon' : id === 'glacier_ronin' ? 'ronin' : undefined,
    fur,
    furShadow,
    skin,
    accent: customColors?.accentHex || (signature ? roster.colors.accentHex : palette.accentHex),
    secondary,
    outfitId,
    outfitColor: customColors?.outfitHex || outfitHex || palette.accentHex,
    hatId,
    scarfId,
    scarfColor: scarfHex || palette.accentHex,
  };
}

function moodForPose(pose: StickmanPose): Mood {
  if (pose === 'hurt') return 'hurt';
  if (pose === 'down') return 'ko';
  if (pose === 'victory' || pose === 'wave') return 'happy';
  if (pose === 'jab' || pose === 'heavy' || pose === 'finisher' || pose === 'suplex' || pose === 'grapple' || pose === 'skid' || pose === 'shoot' || BLADE_POSES.includes(pose)) {
    return 'effort';
  }
  return 'chill';
}

/** Straight blade with a lit edge, held at the origin and pointing up. */
export function drawBlade(ctx: CanvasRenderingContext2D, edge: string): void {
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#3f2a1d';
  ctx.fillRect(-2.2, -2, 4.4, 13);
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(0, 12, 2.8, 0, Math.PI * 2);
  ctx.roundRect(-8.5, -5.5, 17, 4, 2);
  ctx.fill();
  const steel = ctx.createLinearGradient(-4, 0, 4, 0);
  steel.addColorStop(0, '#94a3b8');
  steel.addColorStop(0.48, '#f8fafc');
  steel.addColorStop(0.52, '#cbd5e1');
  steel.addColorStop(1, edge);
  ctx.fillStyle = steel;
  ctx.strokeStyle = '#0b1220';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-3.8, -5.5);
  ctx.lineTo(-3.2, -48);
  ctx.lineTo(1.6, -59);
  ctx.lineTo(3.8, -47);
  ctx.lineTo(3.8, -5.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(15,23,42,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-0.3, -9);
  ctx.lineTo(0, -46);
  ctx.stroke();
}

export function drawStickmanCharacter(
  ctx: CanvasRenderingContext2D,
  opts: StickmanDrawOptions
): void {
  const {
    x,
    y,
    facing,
    pose,
    animTime,
    actionProgress = 0,
    scale = 1,
    isLofiYeti = false,
    characterId = 'lofi_yeti',
    colorwayId = 'classic_lofi',
    customColors,
    hatId = 'hat_goggles',
    scarfId = 'scarf_lofi',
    outfitId = 'outfit_hoodie',
    customStroke = '#f97316',
    customAccent = '#fbbf24',
    hasBelt = false,
    shielded = false,
    raged = false,
    finisherReady = false,
    weapon,
    imposterVisor = false,
    bossAura = false,
    hp,
    maxHp,
    label,
    flashHit = false,
    landingImpact = 0,
    runPhase,
    squashX = 1,
    squashY = 1,
    animKey,
    hideNameplate = false,
    footing = 'planted',
  } = opts;
  const upperOnly =
    pose === 'jab' || pose === 'hurt' || pose === 'wave' || pose === 'shoot' || pose === 'slash1' || pose === 'slash2' || pose === 'slash3';
  const gunInHand = weapon === 'pistols' || weapon === 'blaster' || weapon === 'scanner';
  const legsRun = upperOnly && footing === 'running' && runPhase !== undefined;
  const legsAir = upperOnly && footing === 'airborne';

  const look = isLofiYeti
    ? resolveHeroLook(characterId, colorwayId, customColors, hatId, scarfId, outfitId)
    : null;
  const accentColor = look ? look.accent : customAccent;

  let hipX = 0;
  let hipY = -44;
  let torsoLean = 0.08;

  let lThigh = 0.24;
  let lShin = -0.22;
  let rThigh = -0.22;
  let rShin = -0.18;

  let lUpperArm = 0.35;
  let lForearm = 0.72;
  let rUpperArm = -0.28;
  let rForearm = 0.85;

  let wholeRotation = 0;
  let wholeOffsetY = 0;

  if (pose === 'idle') {
    const b = Math.sin(animTime * 4.2);
    // Slow weight shift with a breathing bounce
    hipX = Math.sin(animTime * 1.05) * 1.6;
    torsoLean = 0.05 + Math.sin(animTime * 1.05 + 0.6) * 0.03;
    hipY = -43.4 + b * 1.1;
    lThigh = 0.17;
    rThigh = -0.13;
    if (weapon) {
      lUpperArm = -0.22 + b * 0.06;
      rUpperArm = 0.36 - b * 0.06;
      lForearm = 0.82;
      rForearm = 0.92;
    } else {
      // Arms hang loose and swing with the breath
      lUpperArm = 0.24 + b * 0.05;
      rUpperArm = -0.2 - b * 0.05;
      lForearm = 0.2 + b * 0.04;
      rForearm = 0.34 - b * 0.04;
    }
  } else if (pose === 'run') {
    const c = runPhase !== undefined ? runPhase : animTime * 12.2;
    const s = Math.sin(c);
    const cosC = Math.cos(c);
    torsoLean = 0.28;
    hipY = -43 - Math.abs(cosC) * 3.8;
    // Left leg: swings forward (+sin) with extended shin ready to plant; tucks heel backward (a2 < 0) on recovery
    lThigh = 0.08 + s * 0.82;
    lShin = -0.14 - Math.max(0, -cosC) * 1.08 - Math.max(0, -s) * 0.22;
    // Right leg: opposite phase (c + PI)
    rThigh = 0.08 - s * 0.82;
    rShin = -0.14 - Math.max(0, cosC) * 1.08 - Math.max(0, s) * 0.22;
    // Counter-swinging arms with elbows bent forward/upward (+a2)
    lUpperArm = -0.1 - s * 0.82;
    lForearm = 1.05 + Math.max(0, s) * 0.32;
    rUpperArm = -0.1 + s * 0.82;
    rForearm = 1.05 + Math.max(0, -s) * 0.32;
  } else if (pose === 'skid') {
    // Braced heels, torso leaned backward against momentum, arms wide for balance
    torsoLean = -0.34;
    hipY = -39;
    lThigh = 0.72;
    lShin = -0.22;
    rThigh = -0.18;
    rShin = -0.68;
    lUpperArm = -1.15;
    lForearm = 0.45;
    rUpperArm = 1.25;
    rForearm = 0.52;
  } else if (pose === 'jump') {
    torsoLean = 0.2;
    hipY = -42;
    lThigh = 0.82;
    lShin = -1.15;
    rThigh = -0.35;
    rShin = -0.82;
    lUpperArm = 2.3;
    lForearm = 0.2;
    rUpperArm = -1.15;
    rForearm = 0.6;
  } else if (pose === 'apex') {
    // Brief weightless hang at the crest of the jump
    torsoLean = 0.1;
    hipY = -43;
    lThigh = 0.58;
    lShin = -0.88;
    rThigh = -0.18;
    rShin = -0.78;
    lUpperArm = 1.85;
    lForearm = 0.55;
    rUpperArm = -1.15;
    rForearm = 0.55;
  } else if (pose === 'fall') {
    torsoLean = 0.06;
    hipY = -44;
    lThigh = 0.42;
    lShin = -0.52;
    rThigh = -0.38;
    rShin = -0.45;
    lUpperArm = 2.35;
    lForearm = 0.35;
    rUpperArm = -1.75;
    rForearm = 0.45;
  } else if (pose === 'land') {
    // Absorbing impact crouch
    torsoLean = 0.26;
    hipY = -36;
    lThigh = 0.62;
    lShin = -0.85;
    rThigh = -0.25;
    rShin = -0.78;
    lUpperArm = 0.9;
    lForearm = 0.85;
    rUpperArm = -0.55;
    rForearm = 0.9;
  } else if (pose === 'guard') {
    torsoLean = -0.05;
    hipY = -41;
    lThigh = 0.35;
    lShin = -0.45;
    rThigh = -0.32;
    rShin = -0.4;
    lUpperArm = 0.95;
    lForearm = 1.25;
    rUpperArm = 0.65;
    rForearm = 1.45;
  } else if (pose === 'shoot' || (pose === 'jab' && gunInHand)) {
    // Sights stay on target; shoulder, elbow and hips soak up the kick
    const kick = recoilCurve(Math.min(1, actionProgress));
    torsoLean = 0.14 - kick * 0.2;
    hipX = -kick * 3.4;
    hipY = -42;
    lThigh = -0.42;
    lShin = -0.18;
    rThigh = 0.42;
    rShin = -0.28;
    rUpperArm = 1.44 + kick * 0.2;
    rForearm = 0.1 + kick * 0.62;
    lUpperArm = weapon === 'pistols' ? 1.36 + kick * 0.12 : 1.1;
    lForearm = weapon === 'pistols' ? 0.16 + kick * 0.4 : 0.55 + kick * 0.3;
  } else if (pose === 'slash1' || pose === 'slash2' || pose === 'slash3') {
    const s = strikeCurve(Math.min(1, actionProgress));
    const big = pose === 'slash3' ? 1 : 0;
    // The hips lead, the shoulder follows, the blade arrives last
    hipX = lerp(-3, 9 + big * 4, Math.max(0, s));
    hipY = -41 + Math.max(0, s) * (3 + big * 3);
    lThigh = -0.5 - Math.max(0, s) * 0.12;
    lShin = -0.16;
    rThigh = lerp(0.2, 0.72 + big * 0.1, Math.max(0, s));
    rShin = lerp(-0.4, -0.5, Math.max(0, s));
    if (pose === 'slash2') {
      torsoLean = lerp(0.42, -0.06, s);
      rUpperArm = lerp(-0.35, 2.45, s);
      rForearm = lerp(0.35, 0.12, s);
      lUpperArm = lerp(0.7, -0.9, s);
      lForearm = 0.75;
    } else {
      torsoLean = lerp(-0.22 - big * 0.08, 0.44 + big * 0.12, s);
      rUpperArm = lerp(3.15 + big * 0.3, 0.72, s);
      rForearm = lerp(0.72, 0.08, s);
      lUpperArm = big ? lerp(2.8, 0.85, s) : lerp(1.05, -0.95, s);
      lForearm = big ? lerp(0.8, 0.25, s) : 0.7;
    }
  } else if (pose === 'spin') {
    torsoLean = 0.12;
    hipY = -38;
    lThigh = -0.46;
    lShin = -0.42;
    rThigh = 0.52;
    rShin = -0.5;
    rUpperArm = 1.55;
    rForearm = 0.06;
    lUpperArm = -1.35;
    lForearm = -0.2;
  } else if (pose === 'jab') {
    const thrust = Math.sin(Math.min(1, actionProgress) * Math.PI);
    torsoLean = 0.22 * thrust + 0.08;
    hipY = -43;
    lThigh = -0.38;
    lShin = -0.2;
    rThigh = 0.45;
    rShin = -0.25;
    lUpperArm = lerp(0.35, -0.35, thrust);
    lForearm = 1.15;
    rUpperArm = lerp(0.55, 1.52, thrust);
    rForearm = lerp(0.95, 0.05, thrust);
  } else if (pose === 'heavy') {
    // Chamber the leg, drive through, then recoil back under the hips
    const hit = strikeCurve(Math.min(1, actionProgress));
    const swing = hit * (1 - Math.max(0, actionProgress - 0.62) * 1.6);
    torsoLean = lerp(-0.02, -0.3, swing);
    hipX = lerp(-2, 7, Math.max(0, swing));
    hipY = -41;
    lThigh = -0.42;
    lShin = -0.25;
    rThigh = lerp(0.25, 1.42, swing);
    rShin = lerp(-1.5, -0.04, Math.max(0, swing));
    rUpperArm = lerp(0.4, -0.9, swing);
    rForearm = 0.22;
    lUpperArm = -0.75;
    lForearm = 0.6;
  } else if (pose === 'grapple' || pose === 'suplex') {
    const p = actionProgress;
    if (pose === 'suplex') {
      wholeRotation = -Math.sin(p * Math.PI) * 1.45;
      wholeOffsetY = -Math.sin(p * Math.PI) * 26;
    }
    torsoLean = pose === 'grapple' ? 0.35 : -0.45;
    rUpperArm = 1.45;
    rForearm = 0.25;
    lUpperArm = 1.25;
    lForearm = 0.35;
  } else if (pose === 'finisher') {
    const p = actionProgress;
    torsoLean = 0.42;
    wholeOffsetY = -Math.sin(p * Math.PI) * 48;
    wholeRotation = p < 0.5 ? -0.25 : 0.35;
    lUpperArm = 2.25;
    rUpperArm = 2.05;
    lForearm = 0.25;
    rForearm = 0.25;
    lThigh = 0.65;
    lShin = -0.55;
    rThigh = -0.55;
    rShin = -0.45;
  } else if (pose === 'pin') {
    wholeOffsetY = -8;
    torsoLean = 1.1;
    hipY = -22;
    lThigh = 0.8;
    lShin = -0.4;
    rThigh = 1.1;
    rShin = -0.35;
    lUpperArm = 1.1;
    rUpperArm = 1.35;
  } else if (pose === 'hurt') {
    torsoLean = -0.35;
    hipY = -42;
    lUpperArm = -1.4;
    lForearm = 0.4;
    rUpperArm = 1.2;
    rForearm = 0.4;
    lThigh = 0.25;
    lShin = -0.35;
    rThigh = -0.42;
    rShin = -0.3;
  } else if (pose === 'down') {
    wholeRotation = -Math.PI / 2 + 0.08;
    wholeOffsetY = -12;
    hipY = -36;
    lThigh = -0.15;
    lShin = -0.15;
    rThigh = 0.22;
    rShin = -0.2;
    lUpperArm = 1.75;
    rUpperArm = -0.6;
  } else if (pose === 'slide') {
    wholeRotation = -0.92;
    wholeOffsetY = -18;
    hipY = -36;
    lThigh = 0.38;
    lShin = -0.14;
    rThigh = -0.28;
    rShin = -0.82;
    lUpperArm = 1.15;
    lForearm = 0.35;
    rUpperArm = -0.75;
    rForearm = 0.45;
  } else if (pose === 'victory' || pose === 'wave') {
    const b = Math.sin(animTime * 8);
    hipY = -44 - Math.abs(b) * 3;
    // Arms open into a V so the face stays visible
    lUpperArm = pose === 'victory' ? 2.35 - b * 0.18 : 0.3;
    lForearm = pose === 'victory' ? 0.3 : 0.35;
    rUpperArm = pose === 'victory' ? -2.4 - b * 0.18 : -2.15;
    rForearm = pose === 'victory' ? -0.3 : -0.55 + b * 0.4;
  }

  if (pose === 'climb') {
    // Hand over hand, opposite foot stepping up
    const s = Math.sin(runPhase ?? 0);
    torsoLean = 0.1;
    hipX = -3 + s * 1.2;
    hipY = -44;
    lUpperArm = 2.25 + s * 0.5;
    lForearm = 0.55 - s * 0.3;
    rUpperArm = 2.25 - s * 0.5;
    rForearm = 0.55 + s * 0.3;
    lThigh = 0.72 - s * 0.46;
    lShin = -1.0 + s * 0.42;
    rThigh = 0.72 + s * 0.46;
    rShin = -1.0 - s * 0.42;
  } else if (legsRun) {
    const s = Math.sin(runPhase!);
    const c = Math.cos(runPhase!);
    hipY = -43 - Math.abs(c) * 3.8;
    lThigh = 0.08 + s * 0.82;
    lShin = -0.14 - Math.max(0, -c) * 1.08 - Math.max(0, -s) * 0.22;
    rThigh = 0.08 - s * 0.82;
    rShin = -0.14 - Math.max(0, c) * 1.08 - Math.max(0, s) * 0.22;
  } else if (legsAir) {
    hipY = -43;
    lThigh = 0.7;
    lShin = -1.0;
    rThigh = -0.28;
    rShin = -0.8;
  }

  // Blend from whatever was on screen into the new pose
  const target: PoseChannels = [
    hipX, hipY, torsoLean, lThigh, lShin, rThigh, rShin,
    lUpperArm, lForearm, rUpperArm, rForearm, wholeRotation, wholeOffsetY,
  ];
  const motion = animKey
    ? advanceMotion(animKey, target, pose, x, y, facing, animTime)
    : { channels: target, face: facing, sway: pose === 'run' ? -0.72 : 0, lift: 0 };
  [
    hipX, hipY, torsoLean, lThigh, lShin, rThigh, rShin,
    lUpperArm, lForearm, rUpperArm, rForearm, wholeRotation, wholeOffsetY,
  ] = motion.channels;

  const spineLen = 35;
  const legLen = 20;
  const armLen = 18.5;
  const ankle = -5.6;
  const limb = (sx: number, sy: number, a1: number, l1: number, a2: number, l2: number): Limb => {
    const b = { x: sx + Math.sin(a1) * l1, y: sy + Math.cos(a1) * l1 };
    return {
      a: { x: sx, y: sy },
      b,
      c: { x: b.x + Math.sin(a1 + a2) * l2, y: b.y + Math.cos(a1 + a2) * l2 },
    };
  };
  let leftLeg = limb(hipX + 3.6, hipY, lThigh, legLen, lShin, legLen);
  let rightLeg = limb(hipX - 3.6, hipY, rThigh, legLen, rShin, legLen);
  if (GROUNDED_POSES.includes(pose) && !legsRun && !legsAir) {
    // Feet stay planted while the body moves above them
    leftLeg = solveLeg(hipX + 3.6, hipY, leftLeg.c.x - hipX, ankle, legLen, legLen);
    if (pose !== 'heavy') {
      rightLeg = solveLeg(hipX - 3.6, hipY, rightLeg.c.x - hipX, ankle, legLen, legLen);
    }
  } else if (pose === 'run' || legsRun) {
    // Lift the hips so the supporting foot never sinks through the floor
    const sink = Math.max(leftLeg.c.y, rightLeg.c.y) - ankle;
    hipY -= sink;
    for (const l of [leftLeg, rightLeg]) {
      l.a.y -= sink;
      l.b.y -= sink;
      l.c.y -= sink;
    }
  }

  const shoulderX = hipX + Math.sin(torsoLean) * spineLen;
  const shoulderY = hipY - Math.cos(torsoLean) * spineLen;
  const neckX = shoulderX + Math.sin(torsoLean) * 4;
  const neckY = shoulderY - Math.cos(torsoLean) * 4;
  // The head stays level and trails the torso slightly
  const nod = Math.sin(animTime * 2.6 - 0.7) * (pose === 'idle' ? 0.9 : 0.4);
  const headX = neckX + Math.sin(torsoLean * 0.65) * 15 + motion.sway * 1.4;
  const headY = neckY - Math.cos(torsoLean * 0.65) * 16 + nod + motion.lift * 1.6;
  const headTilt =
    torsoLean * 0.3 +
    motion.sway * 0.05 +
    (pose === 'idle' ? Math.sin(animTime * 0.9) * 0.05 : 0) +
    (pose === 'victory' || pose === 'wave' ? Math.sin(animTime * 8) * 0.07 : 0);

  const leftArm = limb(shoulderX + 6, shoulderY + 4, lUpperArm, armLen, lForearm, armLen);
  const rightArm = limb(shoulderX - 6, shoulderY + 4, rUpperArm, armLen, rForearm, armLen);

  ctx.save();
  ctx.translate(x, y);

  // Soft contact shadow
  ctx.save();
  ctx.scale(scale, scale);
  const shadowW = pose === 'down' || pose === 'slide' ? 44 : look?.species === 'walrus' || look?.species === 'whale' ? 32 : 27;
  const shadow = ctx.createRadialGradient(0, 0, 2, 0, 0, shadowW);
  shadow.addColorStop(0, 'rgba(2, 8, 23, 0.62)');
  shadow.addColorStop(0.55, 'rgba(2, 8, 23, 0.36)');
  shadow.addColorStop(1, 'rgba(2, 8, 23, 0)');
  ctx.scale(1, 0.24);
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.arc(0, 0, shadowW, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  const impact = Math.max(0, Math.min(1, landingImpact));
  const squash = Math.sin(impact * Math.PI) * 0.12;
  const jumpStretch = pose === 'jump' ? 0.07 : pose === 'apex' ? 0.03 : pose === 'fall' ? -0.02 : 0;
  // Turning passes through a narrow silhouette instead of flipping instantly
  const whirl = pose === 'spin' ? Math.cos(actionProgress * Math.PI * 4) : 1;
  const faced = motion.face * (Math.abs(whirl) < 0.25 ? 0.25 * (Math.sign(whirl) || 1) : whirl);
  const turn = Math.abs(faced) < 0.22 ? 0.22 * (Math.sign(faced) || facing) : faced;
  ctx.scale(
    turn * scale * (1 + squash * 0.65 - jumpStretch * 0.5) * squashX,
    scale * (1 - squash + jumpStretch) * squashY
  );
  ctx.translate(0, wholeOffsetY);
  ctx.rotate(wholeRotation);


  // Power-Up Aura Rings
  if (shielded) {
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, -52, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  if (bossAura) {
    const auraPulse = 0.55 + Math.sin(animTime * 7) * 0.25;
    ctx.save();
    ctx.strokeStyle = `rgba(244, 63, 94, ${auraPulse})`;
    ctx.fillStyle = 'rgba(244, 63, 94, 0.12)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, -54, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.arc(0, -54, 60, -animTime * 2.5, -animTime * 2.5 + Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (raged || finisherReady) {
    const pulse = 0.65 + Math.sin(animTime * 10) * 0.25;
    ctx.save();
    ctx.strokeStyle = raged
      ? `rgba(251, 146, 60, ${pulse})`
      : `rgba(34, 211, 238, ${pulse})`;
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, -52, 44, animTime * 2, animTime * 2 + Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const rig: CharacterRig = {
    hip: { x: hipX, y: hipY },
    shoulder: { x: shoulderX, y: shoulderY },
    neck: { x: neckX, y: neckY },
    head: { x: headX, y: headY },
    lean: torsoLean,
    headTilt,
    backArm: leftArm,
    backLeg: leftLeg,
    frontArm: rightArm,
    frontLeg: rightLeg,
    time: animTime,
    mood: moodForPose(pose),
    sway: Math.max(-1.3, Math.min(1.3, motion.sway)),
    lift: motion.lift,
    facing: turn,
    idle: pose === 'idle',
    fists: Boolean(weapon) || BLADE_POSES.includes(pose) || pose === 'shoot' || pose === 'run' || pose === 'jab' || pose === 'heavy' || pose === 'guard',
    flash: flashHit,
  };

  if (look) {
    drawHeroArt(ctx, rig, look);
  } else {
    drawFoeArt(ctx, rig, {
      kind: imposterVisor ? 'imposter' : 'bean',
      body: customStroke,
      accent: customAccent,
      boss: bossAura,
    });
  }

  // Wrestling Championship Belt (only when champion in wrestling mode)
  if (hasBelt) {
    ctx.save();
    ctx.translate(hipX + Math.sin(torsoLean) * 6, hipY - 3);
    ctx.rotate(torsoLean);
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 1.6;
    ctx.fillRect(-9, -3.5, 18, 6);
    ctx.strokeRect(-9, -3.5, 18, 6);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, -0.5, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }


  if (weapon === 'pistols') {
    // Killer Bean style sleek twin handguns (back hand + front hand)
    const drawPistol = (px: number, py: number, rot: number, flash: boolean) => {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      // Grip
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.4;
      ctx.fillRect(-3, 0, 5, 10);
      ctx.strokeRect(-3, 0, 5, 10);
      // Slide / Barrel
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-3, -6, 22, 6.5);
      ctx.strokeRect(-3, -6, 22, 6.5);
      // Frost neon barrel accent
      ctx.fillStyle = isLofiYeti ? '#38bdf8' : '#fb7185';
      ctx.fillRect(6, -4.2, 11, 2);
      if (flash) {
        const glow = ctx.createRadialGradient(24, -3, 1, 24, -3, 26);
        glow.addColorStop(0, 'rgba(255,240,180,0.9)');
        glow.addColorStop(1, 'rgba(255,170,60,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(-2, -30, 54, 54);
        for (const [len, wide, tint] of [[27, 8, '#fbbf24'], [17, 4, '#fffbeb']] as const) {
          ctx.fillStyle = tint;
          ctx.beginPath();
          ctx.moveTo(19, -3);
          ctx.lineTo(25, -3 - wide);
          ctx.lineTo(28, -5);
          ctx.lineTo(20 + len, -3);
          ctx.lineTo(28, -1);
          ctx.lineTo(25, -3 + wide);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
    };
    const firing = pose === 'jab' || pose === 'shoot';
    const muzzleFlash = firing && actionProgress < 0.35;
    const kick = firing ? recoilCurve(Math.min(1, actionProgress)) * 0.55 : 0;
    drawPistol(leftArm.c.x, leftArm.c.y, -0.05 - kick * 0.7, muzzleFlash);
    drawPistol(rightArm.c.x, rightArm.c.y, firing ? -kick : 0.08, muzzleFlash);
  } else if (weapon === 'scanner') {
    // Compact glowing Clue Analyzer / Cryo Stun Device
    ctx.save();
    ctx.translate(rightArm.c.x, rightArm.c.y);
    ctx.rotate(-0.2);
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-4, -8, 14, 11, 2.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#5eead4';
    ctx.fillRect(-1, -5.5, 8, 4.5);
    ctx.restore();
  } else if (weapon === 'blaster') {
    const firing = pose === 'jab' || pose === 'shoot';
    const kick = firing ? recoilCurve(Math.min(1, actionProgress)) : 0;
    ctx.save();
    ctx.translate(rightArm.c.x - kick * 5, rightArm.c.y);
    ctx.rotate(firing ? -kick * 0.35 : 0.16);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0b1220';
    ctx.lineWidth = 2;
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(-9, -9, 34, 12, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-4, 2, 6, 10);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(25, -6.5, 8, 7);
    ctx.fillStyle = accentColor;
    ctx.fillRect(-3, -6, 17, 4);
    ctx.restore();
  } else if (weapon === 'sword') {
    const cutting = BLADE_POSES.includes(pose) || pose === 'heavy' || pose === 'finisher';
    const s = strikeCurve(Math.min(1, actionProgress));
    // While cutting, the blade trails the forearm and whips past it at impact
    const lag = pose === 'spin' ? 0 : (pose === 'slash2' ? -1 : 1) * (1 - s) * 0.75;
    const angle = cutting ? Math.PI - (rUpperArm + rForearm) - lag : 0.72;
    ctx.save();
    ctx.translate(rightArm.c.x, rightArm.c.y);
    ctx.rotate(angle);
    drawBlade(ctx, look ? accentColor : '#fb7185');
    ctx.restore();
  }

  // Strike arc effect
  if ((pose === 'heavy' || pose === 'finisher' || (pose === 'jab' && !gunInHand)) && actionProgress > 0.15 && actionProgress < 0.85) {
    ctx.save();
    ctx.strokeStyle = pose === 'finisher' ? '#fbbf24' : isLofiYeti ? '#38bdf8' : accentColor;
    ctx.lineWidth = pose === 'jab' ? 3 : 5;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    const punchTipX = pose === 'heavy' ? rightLeg.c.x : rightArm.c.x;
    const punchTipY = pose === 'heavy' ? rightLeg.c.y : rightArm.c.y;
    ctx.arc(punchTipX, punchTipY, pose === 'finisher' ? 24 : 13, -0.8, 0.9);
    ctx.stroke();
    ctx.restore();
  }


  ctx.restore(); // body

  if (!hideNameplate) {
    // Floating nameplate & life bar
    ctx.scale(scale, scale);
    const barY = -148;
    const pct = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    const barW = bossAura ? 74 : 56;
    ctx.fillStyle = 'rgba(5, 12, 26, 0.9)';
    ctx.beginPath();
    ctx.roundRect(-barW / 2 - 2, barY - 2, barW + 4, 9, 4.5);
    ctx.fill();
    const fill = ctx.createLinearGradient(0, barY, 0, barY + 5);
    const [hi, lo] =
      pct > 0.5 ? ['#86efac', '#16a34a'] : pct > 0.25 ? ['#fde68a', '#d97706'] : ['#fda4af', '#e11d48'];
    fill.addColorStop(0, hi);
    fill.addColorStop(1, lo);
    ctx.fillStyle = fill;
    if (pct > 0) {
      ctx.beginPath();
      ctx.roundRect(-barW / 2, barY, Math.max(5, barW * pct), 5, 2.5);
      ctx.fill();
    }
    if (label) {
      ctx.font = '700 11px Oxanium, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(5, 12, 26, 0.85)';
      ctx.strokeText(label, 0, barY - 6);
      ctx.fillStyle = isLofiYeti ? '#e0f2fe' : bossAura ? '#fde047' : '#fed7aa';
      ctx.fillText(label, 0, barY - 6);
    }
  }

  ctx.restore();
}

/**
 * Parallax cityscape & industrial syndicate compound towers for Shadow Bean Raid (2D)
 */
export function drawRaidParallaxBuildings(
  ctx: CanvasRenderingContext2D,
  scrollX: number,
  canvasW: number,
  floorY: number,
  accentHex: string,
  timeSec: number
): void {
  // Layer 1: Far City Skyline (0.22x parallax)
  const farSpan = 220;
  const farOffset = -((scrollX * 0.22) % farSpan);
  const farHeights = [235, 310, 195, 275, 335, 240];
  for (let i = -1; i < Math.ceil(canvasW / farSpan) + 2; i++) {
    const idx = Math.abs(Math.floor((scrollX * 0.22) / farSpan) + i) % farHeights.length;
    const bx = farOffset + i * farSpan;
    const bh = farHeights[idx];
    const bw = 154 + (idx % 3) * 22;
    const by = floorY - bh;

    ctx.fillStyle = '#071529';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, bw, bh);

    // Rooftop antenna / beacon
    if (idx % 2 === 0) {
      ctx.fillStyle = '#0f2744';
      ctx.fillRect(bx + bw * 0.2, by - 14, bw * 0.5, 14);
      ctx.strokeStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(bx + bw * 0.5, by - 14);
      ctx.lineTo(bx + bw * 0.5, by - 44);
      ctx.stroke();
      ctx.fillStyle = Math.sin(timeSec * 4 + idx) > 0 ? '#f43f5e' : '#7f1d1d';
      ctx.beginPath();
      ctx.arc(bx + bw * 0.5, by - 45, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Lit tower window grid
    for (let wy = by + 18; wy < floorY - 38; wy += 24) {
      for (let wx = bx + 14; wx < bx + bw - 20; wx += 22) {
        const litHash = ((wx * 7 + wy * 13 + idx * 19) % 11);
        if (litHash < 4) {
          ctx.fillStyle = litHash === 0 ? 'rgba(251, 191, 36, 0.36)' : 'rgba(56, 189, 248, 0.28)';
          ctx.fillRect(wx, wy, 10, 12);
        } else {
          ctx.fillStyle = 'rgba(15, 39, 68, 0.65)';
          ctx.fillRect(wx, wy, 10, 12);
        }
      }
    }
  }

  // Layer 2: Midground Syndicate Compound Warehouses & Neon Signs (0.52x parallax)
  const midSpan = 380;
  const midOffset = -((scrollX * 0.52) % midSpan);
  const signLabels = ['SYNDICATE', 'VAULT 04', 'CRYO BAY', 'SECTOR X'];
  for (let i = -1; i < Math.ceil(canvasW / midSpan) + 2; i++) {
    const idx = Math.abs(Math.floor((scrollX * 0.52) / midSpan) + i);
    const bx = midOffset + i * midSpan;
    const bh = 165 + (idx % 3) * 38;
    const bw = 270;
    const by = floorY - bh;

    ctx.fillStyle = '#0c1f38';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, bw, bh);

    // Corrugated vertical siding ribs
    ctx.strokeStyle = 'rgba(30, 58, 95, 0.55)';
    ctx.lineWidth = 1;
    for (let sx = bx + 18; sx < bx + bw; sx += 22) {
      ctx.beginPath();
      ctx.moveTo(sx, by + 6);
      ctx.lineTo(sx, floorY);
      ctx.stroke();
    }

    // Illuminated rooftop neon sign
    const signW = 128;
    const signX = bx + bw * 0.5 - signW * 0.5;
    ctx.fillStyle = '#091426';
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2;
    ctx.fillRect(signX, by - 26, signW, 22);
    ctx.strokeRect(signX, by - 26, signW, 22);
    ctx.font = '700 11px Oxanium, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = accentHex;
    ctx.fillText(signLabels[idx % signLabels.length], bx + bw * 0.5, by - 11);

    // Rolling shutter warehouse door + glowing doorway strip
    ctx.fillStyle = '#142d4c';
    ctx.fillRect(bx + 36, floorY - 84, 96, 84);
    ctx.strokeStyle = '#334155';
    ctx.strokeRect(bx + 36, floorY - 84, 96, 84);
    for (let ry = floorY - 72; ry < floorY; ry += 12) {
      ctx.beginPath();
      ctx.moveTo(bx + 36, ry);
      ctx.lineTo(bx + 132, ry);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(251, 191, 36, 0.42)';
    ctx.fillRect(bx + 158, floorY - 68, 72, 26);
    ctx.strokeStyle = '#fbbf24';
    ctx.strokeRect(bx + 158, floorY - 68, 72, 26);
  }
}

/**
 * Steel support trusses & shipping containers beneath catwalk platforms in Raid mode
 */
export function drawRaidPlatformSupports(
  ctx: CanvasRenderingContext2D,
  platforms: { x: number; y: number; w: number }[],
  floorY: number,
  trimHex: string
): void {
  for (let i = 0; i < platforms.length; i++) {
    const pl = platforms[i];
    const h = floorY - pl.y;
    if (h > 20) {
      // Steel vertical I-beams at ends
      ctx.fillStyle = '#0f2036';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.5;
      const beamPositions = [pl.x + 14, pl.x + pl.w - 26];
      for (const bx of beamPositions) {
        ctx.fillRect(bx, pl.y + 12, 12, h - 12);
        ctx.strokeRect(bx, pl.y + 12, 12, h - 12);
      }

      // Cross-brace truss lines
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pl.x + 26, pl.y + 14);
      ctx.lineTo(pl.x + pl.w - 26, floorY);
      ctx.moveTo(pl.x + pl.w - 26, pl.y + 14);
      ctx.lineTo(pl.x + 26, floorY);
      ctx.stroke();

      // Cargo Shipping Container tucked under wider catwalks
      if (i % 2 === 0 && pl.w >= 210) {
        const cx = pl.x + 42;
        const cw = Math.min(130, pl.w - 84);
        const ch = Math.min(72, h - 18);
        if (ch >= 38) {
          ctx.fillStyle = i % 4 === 0 ? '#163554' : '#3b1d2a';
          ctx.fillRect(cx, floorY - ch, cw, ch);
          ctx.strokeStyle = i % 4 === 0 ? '#38bdf8' : '#fb7185';
          ctx.lineWidth = 2;
          ctx.strokeRect(cx, floorY - ch, cw, ch);
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(cx + 8, floorY - ch + 10, cw - 16, 8);
        }
      }
    }

    // Platform Deck + Safety Railing Posts
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = trimHex;
    ctx.lineWidth = 3;
    ctx.fillRect(pl.x, pl.y, pl.w, 14);
    ctx.strokeRect(pl.x, pl.y, pl.w, 14);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pl.x + 4, pl.y - 16);
    ctx.lineTo(pl.x + pl.w - 4, pl.y - 16);
    for (let rx = pl.x + 6; rx <= pl.x + pl.w - 6; rx += 46) {
      ctx.moveTo(rx, pl.y);
      ctx.lineTo(rx, pl.y - 16);
    }
    ctx.stroke();
  }
}

/**
 * Armored Extraction Gatehouse building at the end of a Raid stage
 */
export function drawExtractionBunker(
  ctx: CanvasRenderingContext2D,
  endX: number,
  floorY: number,
  bossAlive: boolean,
  timeSec: number
): void {
  const bx = endX - 90;
  const bw = 180;
  const bh = 215;
  const by = floorY - bh;

  // Main fortified concrete bunker facade
  ctx.fillStyle = '#0d1b2e';
  ctx.strokeStyle = bossAlive ? '#fb7185' : '#34d399';
  ctx.lineWidth = 3;
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeRect(bx, by, bw, bh);

  // Sloped armored roof fascia
  ctx.fillStyle = '#162c49';
  ctx.fillRect(bx - 12, by - 22, bw + 24, 24);
  ctx.strokeStyle = '#475569';
  ctx.strokeRect(bx - 12, by - 22, bw + 24, 24);

  // Roof Beacon Lamp
  const lampOn = Math.sin(timeSec * 6) > 0;
  ctx.fillStyle = bossAlive ? (lampOn ? '#f43f5e' : '#881337') : '#34d399';
  ctx.beginPath();
  ctx.arc(endX, by - 30, 8, 0, Math.PI * 2);
  ctx.fill();

  // Inner Glowing Extraction Portal Arch
  ctx.fillStyle = bossAlive ? 'rgba(244, 63, 94, 0.18)' : 'rgba(16, 185, 129, 0.28)';
  ctx.strokeStyle = bossAlive ? '#fb7185' : '#34d399';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(endX - 44, floorY - 148, 88, 148, [16, 16, 0, 0]);
  ctx.fill();
  ctx.stroke();

  ctx.font = '700 16px "Pixel Forge", Oxanium, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = bossAlive ? '#fda4af' : '#6ee7b7';
  ctx.fillText(bossAlive ? 'DEFEAT BOSS' : 'EXIT →', endX, by - 44);
}

/**
 * Built Side-View Cutaway Interior Architecture for all 12 Frost Station Escape Rooms
 * Deck 1 floor = y 460 | Deck 2 floor = y 940 | Deck 3 floor = y 1420
 */
export function drawStationRoomArchitecture(
  ctx: CanvasRenderingContext2D,
  airlockOpen: boolean,
  timeSec: number
): void {
  const DECK1_Y = 460;
  const DECK2_Y = 940;
  const DECK3_Y = 1420;

  // 1. CRYO BAY (80..620, floor 460): Upright Cryo Stasis Pods & Overhead Coolant Pipes
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(96, 128);
  ctx.lineTo(604, 128);
  ctx.stroke();

  [125, 190, 480].forEach((px, idx) => {
    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(px, DECK1_Y - 122, 46, 122, [16, 16, 4, 4]);
    ctx.fill();
    ctx.stroke();
    // Base pedestal & silhouette
    ctx.fillStyle = '#0f2744';
    ctx.fillRect(px + 2, DECK1_Y - 16, 42, 16);
    ctx.fillStyle = 'rgba(186, 230, 253, 0.28)';
    ctx.beginPath();
    ctx.arc(px + 23, DECK1_Y - 88, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(px + 17, DECK1_Y - 76, 12, 44);
    // Rising cryo bubble
    const frostY = DECK1_Y - 26 - ((timeSec * 24 + idx * 17) % 72);
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.arc(px + 33, frostY, 3, 0, Math.PI * 2);
    ctx.fill();
  });

  // 2. MEDBAY (680..1220, floor 460): Bio-Stasis Tank, Side-View Med Scanner Bed & Red-Cross Cabinet
  ctx.fillStyle = '#0f2744';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.fillRect(720, DECK1_Y - 165, 96, 48);
  ctx.strokeRect(720, DECK1_Y - 165, 96, 48);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(764, DECK1_Y - 151, 8, 22);
  ctx.fillRect(757, DECK1_Y - 144, 22, 8);

  // Side-view Medbay Gantry & Bed
  ctx.fillStyle = '#13314d';
  ctx.strokeStyle = '#2dd4bf';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(1025, DECK1_Y - 46, 148, 22, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(1042, DECK1_Y - 24, 14, 24);
  ctx.fillRect(1144, DECK1_Y - 24, 14, 24);
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(1098, DECK1_Y - 46, 44, Math.PI, 0);
  ctx.stroke();

  // Glass bio tank
  ctx.fillStyle = 'rgba(45, 212, 191, 0.2)';
  ctx.strokeStyle = '#2dd4bf';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(745, DECK1_Y - 104, 42, 104, [12, 12, 2, 2]);
  ctx.fill();
  ctx.stroke();
  const bubbleY = DECK1_Y - 22 - ((timeSec * 28) % 68);
  ctx.fillStyle = '#99f6e4';
  ctx.beginPath();
  ctx.arc(766, bubbleY, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // 3. RESEARCH LAB (1280..1820, floor 460): Tall Server Mainframes & Lab Bench
  [1318, 1372, 1426].forEach((sx) => {
    ctx.fillStyle = '#091628';
    ctx.strokeStyle = '#818cf8';
    ctx.lineWidth = 2;
    ctx.fillRect(sx, DECK1_Y - 150, 42, 150);
    ctx.strokeRect(sx, DECK1_Y - 150, 42, 150);
    for (let ly = DECK1_Y - 134; ly < DECK1_Y - 24; ly += 22) {
      ctx.fillStyle = Math.sin(timeSec * 5 + sx + ly) > 0 ? '#38bdf8' : '#22c55e';
      ctx.fillRect(sx + 8, ly, 8, 4);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(sx + 24, ly, 8, 4);
    }
  });
  // Lab Bench
  ctx.fillStyle = '#142b47';
  ctx.strokeStyle = '#60a5fa';
  ctx.lineWidth = 2.2;
  ctx.fillRect(1635, DECK1_Y - 52, 145, 16);
  ctx.strokeRect(1635, DECK1_Y - 52, 145, 16);
  ctx.fillRect(1646, DECK1_Y - 36, 12, 36);
  ctx.fillRect(1756, DECK1_Y - 36, 12, 36);
  ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.fillRect(1660, DECK1_Y - 92, 18, 40);
  ctx.fillStyle = 'rgba(192, 132, 252, 0.55)';
  ctx.fillRect(1725, DECK1_Y - 86, 20, 34);

  // 4. ELECTRICAL (1880..2440, floor 460): Breaker Switchboards & Twin Tesla Coils
  [1935, 2005].forEach((bx) => {
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.fillRect(bx, DECK1_Y - 140, 52, 140);
    ctx.strokeRect(bx, DECK1_Y - 140, 52, 140);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(bx + 10, DECK1_Y - 120, 32, 10);
  });
  [2265, 2365].forEach((tx) => {
    ctx.fillStyle = '#1e1b4b';
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2.5;
    ctx.fillRect(tx - 16, DECK1_Y - 115, 32, 115);
    ctx.strokeRect(tx - 16, DECK1_Y - 115, 32, 115);
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(tx, DECK1_Y - 125, 11 + Math.sin(timeSec * 8) * 2.5, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(2265, DECK1_Y - 125);
  ctx.lineTo(2315, DECK1_Y - 125 + Math.sin(timeSec * 24) * 10);
  ctx.lineTo(2365, DECK1_Y - 125);
  ctx.stroke();

  // 5. CREW QUARTERS (80..620, floor 940): Side-View 2-Tier Bunk Beds & Crew Lockers
  ctx.fillStyle = '#162844';
  ctx.strokeStyle = '#60a5fa';
  ctx.lineWidth = 2.5;
  // Bunk Frame
  ctx.fillRect(116, DECK2_Y - 140, 8, 140);
  ctx.fillRect(248, DECK2_Y - 140, 8, 140);
  [DECK2_Y - 46, DECK2_Y - 118].forEach((by) => {
    ctx.fillStyle = '#1e3a5f';
    ctx.fillRect(122, by, 128, 18);
    ctx.strokeRect(122, by, 128, 18);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(128, by - 12, 28, 12);
    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(160, by - 8, 84, 8);
  });
  // Crew Lockers
  [485, 528, 571].forEach((lx) => {
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.8;
    ctx.fillRect(lx, DECK2_Y - 128, 38, 128);
    ctx.strokeRect(lx, DECK2_Y - 128, 38, 128);
  });

  // 6. CAFETERIA HUB (680..1220, floor 940): Emergency Button Pedestal, Galley Counter & Booth
  ctx.fillStyle = '#122844';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.2;
  ctx.fillRect(712, DECK2_Y - 56, 138, 56);
  ctx.strokeRect(712, DECK2_Y - 56, 138, 56);
  // Vending machine
  ctx.fillStyle = '#0f304d';
  ctx.strokeStyle = '#22d3ee';
  ctx.fillRect(1135, DECK2_Y - 134, 62, 134);
  ctx.strokeRect(1135, DECK2_Y - 134, 62, 134);
  ctx.fillStyle = '#67e8f9';
  ctx.fillRect(1147, DECK2_Y - 118, 38, 54);
  // Central Emergency Meeting Button Console (grounded at x=1048, y=940)
  ctx.fillStyle = '#1e3a5f';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.5;
  ctx.fillRect(1024, DECK2_Y - 56, 56, 56);
  ctx.strokeRect(1024, DECK2_Y - 56, 56, 56);
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.roundRect(1036, DECK2_Y - 68, 32, 12, [6, 6, 0, 0]);
  ctx.fill();

  // 7. REACTOR CORE (1280..1820, floor 940): Floor-to-Ceiling Vertical Reactor Column
  ctx.fillStyle = 'rgba(139, 92, 246, 0.14)';
  ctx.strokeStyle = '#c084fc';
  ctx.lineWidth = 3.5;
  ctx.fillRect(1425, 546, 74, DECK2_Y - 546);
  ctx.strokeRect(1425, 546, 74, DECK2_Y - 546);
  // Vertical glowing plasma rod & containment rings
  const coreGlow = 0.55 + Math.sin(timeSec * 6) * 0.3;
  ctx.fillStyle = `rgba(232, 121, 249, ${coreGlow})`;
  ctx.fillRect(1450, 554, 24, DECK2_Y - 562);
  [630, 725, 825].forEach((ry) => {
    ctx.fillStyle = '#2e1065';
    ctx.fillRect(1414, ry, 96, 18);
    ctx.strokeRect(1414, ry, 96, 18);
  });

  // 8. SECURITY HUB (1880..2440, floor 940): Wall Monitor Bank & Desk Console
  ctx.fillStyle = '#0b182c';
  ctx.strokeStyle = '#f43f5e';
  ctx.lineWidth = 2.2;
  ctx.fillRect(1915, DECK2_Y - 165, 165, 88);
  ctx.strokeRect(1915, DECK2_Y - 165, 165, 88);
  for (let mx = 1928; mx <= 2036; mx += 50) {
    ctx.fillStyle = Math.sin(timeSec * 4 + mx) > 0 ? '#22d3ee' : '#1e293b';
    ctx.fillRect(mx, DECK2_Y - 152, 40, 26);
    ctx.fillStyle = Math.cos(timeSec * 3.2 + mx) > 0 ? '#fb7185' : '#0f172a';
    ctx.fillRect(mx, DECK2_Y - 116, 40, 26);
  }
  ctx.fillStyle = '#1f1636';
  ctx.strokeStyle = '#fb7185';
  ctx.fillRect(2255, DECK2_Y - 54, 140, 54);
  ctx.strokeRect(2255, DECK2_Y - 54, 140, 54);

  // 9. STORAGE BAY (80..620, floor 1420): Tall Steel Shelving & Stacked Crates
  ctx.strokeStyle = '#fb923c';
  ctx.lineWidth = 2.5;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(115, DECK3_Y - 165, 140, 165);
  ctx.strokeRect(115, DECK3_Y - 165, 140, 165);
  [DECK3_Y - 56, DECK3_Y - 112].forEach((sy) => {
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(115, sy, 140, 6);
    ctx.fillStyle = '#334155';
    ctx.fillRect(132, sy - 40, 44, 40);
    ctx.fillRect(188, sy - 34, 48, 34);
  });
  ctx.fillStyle = '#292524';
  ctx.strokeStyle = '#94a3b8';
  ctx.fillRect(480, DECK3_Y - 54, 62, 54);
  ctx.strokeRect(480, DECK3_Y - 54, 62, 54);
  ctx.fillRect(496, DECK3_Y - 102, 46, 48);
  ctx.strokeRect(496, DECK3_Y - 102, 46, 48);

  // 10. COMMS ARRAY (680..1220, floor 1420): Tall Uplink Console & Roof-Mounted Parabolic Dish
  ctx.fillStyle = '#0f223b';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.5;
  ctx.fillRect(740, DECK3_Y - 125, 118, 125);
  ctx.strokeRect(740, DECK3_Y - 125, 118, 125);
  // Parabolic Dish mounted on top
  ctx.beginPath();
  ctx.arc(800, DECK3_Y - 148, 34, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  ctx.strokeStyle = `rgba(125, 211, 252, ${0.4 + Math.sin(timeSec * 6) * 0.35})`;
  ctx.beginPath();
  ctx.arc(800, DECK3_Y - 165, 22, -Math.PI * 0.8, -Math.PI * 0.2);
  ctx.stroke();
  // Comms Desk
  ctx.fillStyle = '#162c49';
  ctx.strokeStyle = '#60a5fa';
  ctx.fillRect(1045, DECK3_Y - 58, 130, 58);
  ctx.strokeRect(1045, DECK3_Y - 58, 130, 58);

  // 11. OXYGEN PLANT (1280..1820, floor 1420): Twin Vertical O2 Scrubber Cylinders
  [1335, 1418].forEach((ox, idx) => {
    ctx.fillStyle = 'rgba(16, 185, 129, 0.2)';
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(ox, DECK3_Y - 155, 58, 155, [24, 24, 4, 4]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#6ee7b7';
    const level = 42 + Math.sin(timeSec * 3.5 + idx) * 14;
    ctx.fillRect(ox + 10, DECK3_Y - 18 - level, 38, level);
  });
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(1364, DECK3_Y - 155);
  ctx.lineTo(1364, 1085);
  ctx.lineTo(1750, 1085);
  ctx.stroke();

  // 12. AIRLOCK EXIT (1880..2440, floor 1420): Side-View Suit Lockers & Escape Shuttle on Landing Struts
  [1915, 1955].forEach((lx) => {
    ctx.fillStyle = '#142a44';
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 1.8;
    ctx.fillRect(lx, DECK3_Y - 110, 32, 110);
    ctx.strokeRect(lx, DECK3_Y - 110, 32, 110);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(lx + 7, DECK3_Y - 94, 18, 12);
  });

  // Side-View Docked Escape Shuttle Craft resting on Deck 3 at (2245, 1420)
  const podX = 2245;
  const podY = DECK3_Y;
  // Launch beacon glow behind shuttle
  ctx.fillStyle = airlockOpen ? 'rgba(16, 185, 129, 0.22)' : 'rgba(51, 65, 85, 0.35)';
  ctx.beginPath();
  ctx.arc(podX, podY - 62, 82, Math.PI, 0);
  ctx.closePath();
  ctx.fill();

  // Landing Struts grounded at podY
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(podX - 48, podY - 26);
  ctx.lineTo(podX - 66, podY);
  ctx.moveTo(podX + 42, podY - 26);
  ctx.lineTo(podX + 58, podY);
  ctx.stroke();

  // Side-View Shuttle Fuselage
  ctx.fillStyle = '#0f2744';
  ctx.strokeStyle = airlockOpen ? '#34d399' : '#94a3b8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(podX + 92, podY - 40); // Nose cone right
  ctx.lineTo(podX + 35, podY - 84); // Cockpit top
  ctx.lineTo(podX - 64, podY - 84); // Dorsal hull
  ctx.lineTo(podX - 82, podY - 26); // Thruster aft
  ctx.lineTo(podX + 64, podY - 26); // Belly
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cockpit glass & boarding hatch
  ctx.fillStyle = airlockOpen ? '#34d399' : '#38bdf8';
  ctx.beginPath();
  ctx.moveTo(podX + 76, podY - 44);
  ctx.lineTo(podX + 32, podY - 74);
  ctx.lineTo(podX + 18, podY - 44);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = airlockOpen ? '#10b981' : '#334155';
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.fillRect(podX - 24, podY - 68, 30, 42);
  ctx.strokeRect(podX - 24, podY - 68, 30, 42);

  // Engine nozzle glow when ready
  if (airlockOpen) {
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.ellipse(podX - 92, podY - 54, 14 + Math.sin(timeSec * 14) * 4, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.font = '700 14px "Pixel Forge", Oxanium, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = airlockOpen ? '#6ee7b7' : '#cbd5e1';
  ctx.fillText(airlockOpen ? 'ESCAPE SHUTTLE OPEN!' : 'SHUTTLE LOCKED', podX, podY - 102);
}

/**
 * Arctic Outpost Buildings, Domes & Radio Towers for Glacier Run Parallax
 */
export function drawArcticOutpostParallax(
  ctx: CanvasRenderingContext2D,
  scrollX: number,
  canvasW: number,
  horizonY: number,
  accentHex: string,
  timeSec: number
): void {
  const span = 440;
  const off = -((scrollX * 0.34) % span);
  for (let i = -1; i < Math.ceil(canvasW / span) + 2; i++) {
    const idx = Math.abs(Math.floor((scrollX * 0.34) / span) + i);
    const ox = off + i * span;
    if (idx % 2 === 0) {
      // Geodesic Arctic Research Dome + Radio Mast
      ctx.fillStyle = '#0f2847';
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ox + 95, horizonY, 54, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(ox + 72, horizonY - 24, 16, 12);
      ctx.fillRect(ox + 102, horizonY - 24, 16, 12);

      // Radio Mast
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ox + 168, horizonY);
      ctx.lineTo(ox + 168, horizonY - 82);
      ctx.stroke();
      ctx.fillStyle = Math.sin(timeSec * 5 + idx) > 0 ? '#f43f5e' : '#7f1d1d';
      ctx.beginPath();
      ctx.arc(ox + 168, horizonY - 84, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Timber & Steel Outpost Cabin
      ctx.fillStyle = '#112540';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.fillRect(ox + 45, horizonY - 58, 122, 58);
      ctx.strokeRect(ox + 45, horizonY - 58, 122, 58);
      ctx.fillStyle = '#1e3a5f';
      ctx.beginPath();
      ctx.moveTo(ox + 34, horizonY - 58);
      ctx.lineTo(ox + 106, horizonY - 94);
      ctx.lineTo(ox + 178, horizonY - 58);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(251, 191, 36, 0.72)';
      ctx.fillRect(ox + 68, horizonY - 40, 24, 18);
      ctx.fillRect(ox + 114, horizonY - 40, 24, 18);
    }
  }
}

/**
 * BuiltCliff / Steel Bridge Truss Foundations beneath Glacier Run platforms
 */
export function drawRunnerPlatformFoundations(
  ctx: CanvasRenderingContext2D,
  platforms: { x: number; y: number; w: number; moving?: boolean; crumbling?: boolean; crumbleTimer?: number }[],
  canvasH: number,
  floorFill: string,
  floorTrim: string
): void {
  for (const pl of platforms) {
    const h = canvasH - pl.y;
    ctx.fillStyle = floorFill;
    ctx.fillRect(pl.x, pl.y, pl.w, h);

    // Structural bridge girders / rock stratification stripes
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.fillRect(pl.x, pl.y + 18, pl.w, 12);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.lineWidth = 2;
    for (let sx = pl.x + 36; sx < pl.x + pl.w - 24; sx += 76) {
      ctx.fillStyle = 'rgba(7, 19, 36, 0.55)';
      ctx.fillRect(sx, pl.y + 30, 14, h - 30);
      ctx.strokeRect(sx, pl.y + 30, 14, h - 30);
    }

    ctx.fillStyle = floorTrim;
    ctx.fillRect(pl.x, pl.y, pl.w, 7);
    if (pl.moving) {
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pl.x + 14, pl.y - 5);
      ctx.lineTo(pl.x + 25, pl.y - 11);
      ctx.lineTo(pl.x + 36, pl.y - 5);
      ctx.moveTo(pl.x + pl.w - 36, pl.y - 5);
      ctx.lineTo(pl.x + pl.w - 25, pl.y - 11);
      ctx.lineTo(pl.x + pl.w - 14, pl.y - 5);
      ctx.stroke();
    }
    if (pl.crumbling) {
      ctx.strokeStyle = pl.crumbleTimer !== undefined && pl.crumbleTimer < 0.35 ? '#f87171' : '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pl.x + pl.w * 0.35, pl.y + 2);
      ctx.lineTo(pl.x + pl.w * 0.4, pl.y + 12);
      ctx.lineTo(pl.x + pl.w * 0.46, pl.y + 7);
      ctx.moveTo(pl.x + pl.w * 0.64, pl.y + 1);
      ctx.lineTo(pl.x + pl.w * 0.59, pl.y + 13);
      ctx.stroke();
    }
  }
}

export function drawRaidObstacle2D(
  ctx: CanvasRenderingContext2D,
  obs: {
    x: number;
    y: number;
    targetY: number;
    w: number;
    h: number;
    kind: 'laser_barrier' | 'airdrop_crate' | 'cryo_mine';
    hp: number;
    maxHp: number;
    falling?: boolean;
  },
  timeSec: number
): void {
  if (obs.falling) {
    // Red target drop zone warning on surface below
    const blink = 0.45 + Math.sin(timeSec * 16) * 0.35;
    ctx.save();
    ctx.strokeStyle = `rgba(244, 63, 94, ${blink})`;
    ctx.fillStyle = `rgba(244, 63, 94, ${blink * 0.3})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(obs.x, obs.targetY - 2, obs.w * 0.62, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = '700 10px Oxanium, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fda4af';
    ctx.fillText('DROP!', obs.x, obs.targetY - 14);
    ctx.restore();
  }

  ctx.save();
  if (obs.kind === 'laser_barrier') {
    const left = obs.x - obs.w * 0.5;
    const top = obs.y - obs.h;
    // Steel pylon base & cap
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.fillRect(left, obs.y - 16, obs.w, 16);
    ctx.strokeRect(left, obs.y - 16, obs.w, 16);
    ctx.fillRect(left + 2, top, obs.w - 4, 14);
    ctx.strokeRect(left + 2, top, obs.w - 4, 14);

    // Pulsing crimson laser beams
    const pulse = 0.65 + Math.sin(timeSec * 14 + obs.x) * 0.3;
    ctx.strokeStyle = `rgba(244, 63, 94, ${pulse})`;
    ctx.lineWidth = 4;
    for (let bx = -6; bx <= 6; bx += 6) {
      ctx.beginPath();
      ctx.moveTo(obs.x + bx, top + 14);
      ctx.lineTo(obs.x + bx, obs.y - 16);
      ctx.stroke();
    }
    ctx.strokeStyle = '#fecdd3';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(obs.x, top + 14);
    ctx.lineTo(obs.x, obs.y - 16);
    ctx.stroke();
  } else if (obs.kind === 'airdrop_crate') {
    const left = obs.x - obs.w * 0.5;
    const top = obs.y - obs.h;
    if (obs.falling) {
      // Parachute shroud lines & canopy
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(left + 6, top);
      ctx.lineTo(obs.x - 24, top - 34);
      ctx.moveTo(left + obs.w - 6, top);
      ctx.lineTo(obs.x + 24, top - 34);
      ctx.stroke();
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(obs.x, top - 32, 26, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.5;
    ctx.fillRect(left, top, obs.w, obs.h);
    ctx.strokeRect(left, top, obs.w, obs.h);
    // Hazard diagonal brace
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left + 4, top + 4);
    ctx.lineTo(left + obs.w - 4, obs.y - 4);
    ctx.moveTo(left + obs.w - 4, top + 4);
    ctx.lineTo(left + 4, obs.y - 4);
    ctx.stroke();
  } else {
    // Spiked cryo/shock floor mine
    const left = obs.x - obs.w * 0.5;
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(obs.x, obs.y - 2, obs.w * 0.48, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = Math.sin(timeSec * 12 + obs.x) > 0 ? '#ef4444' : '#fbbf24';
    ctx.beginPath();
    ctx.arc(obs.x, obs.y - 10, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(left + 4, obs.y - 4, obs.w - 8, 3);
  }

  if (obs.hp < obs.maxHp && obs.hp > 0) {
    const bw = 38;
    const pct = Math.max(0, obs.hp / obs.maxHp);
    ctx.fillStyle = 'rgba(4, 12, 24, 0.85)';
    ctx.fillRect(obs.x - bw / 2, obs.y - obs.h - 11, bw, 5);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(obs.x - bw / 2, obs.y - obs.h - 11, bw * pct, 5);
  }
  ctx.restore();
}

export function drawStationHazard2D(
  ctx: CanvasRenderingContext2D,
  hz: {
    x: number;
    y: number;
    radius: number;
    kind: 'cryo_spill' | 'shock_wire' | 'cargo_block' | 'sabotage_mine' | 'sweep_laser';
    hp: number;
    maxHp: number;
  },
  timeSec: number
): void {
  ctx.save();
  if (hz.kind === 'sweep_laser') {
    // Emitter sled with a waist-high beam
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(hz.x - 15, hz.y - 9, 30, 9);
    const flicker = 0.75 + Math.sin(timeSec * 30) * 0.2;
    ctx.fillStyle = `rgba(244, 63, 94, ${0.22 * flicker})`;
    ctx.fillRect(hz.x - 13, hz.y - 80, 26, 72);
    ctx.fillStyle = `rgba(253, 164, 175, ${flicker})`;
    ctx.fillRect(hz.x - 3, hz.y - 80, 6, 72);
    ctx.fillStyle = '#334155';
    ctx.fillRect(hz.x - 10, hz.y - 86, 20, 8);
  } else if (hz.kind === 'cryo_spill') {
    // Grounded flat frost slick sitting directly on deck floor hz.y
    ctx.fillStyle = 'rgba(56, 189, 248, 0.34)';
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(hz.x - hz.radius, hz.y - 10, hz.radius * 2, 10, 5);
    ctx.fill();
    ctx.stroke();
    ctx.font = '700 9px Oxanium, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#bae6fd';
    ctx.fillText('FROST SLICK', hz.x, hz.y - 14);
  } else if (hz.kind === 'shock_wire') {
    // Grounded floor conduit + vertical arcing sparks at hz.y
    ctx.fillStyle = '#334155';
    ctx.fillRect(hz.x - hz.radius * 0.75, hz.y - 8, hz.radius * 1.5, 8);
    ctx.strokeStyle = Math.sin(timeSec * 22 + hz.x) > 0 ? '#fde047' : '#fb923c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hz.x - 18, hz.y - 8);
    ctx.lineTo(hz.x - 6, hz.y - 24);
    ctx.lineTo(hz.x + 5, hz.y - 11);
    ctx.lineTo(hz.x + 17, hz.y - 26);
    ctx.stroke();
  } else if (hz.kind === 'cargo_block') {
    // Grounded cargo crate resting bottom-up from hz.y - s to hz.y
    const s = hz.radius * 1.65;
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 2.5;
    ctx.fillRect(hz.x - s / 2, hz.y - s, s, s);
    ctx.strokeRect(hz.x - s / 2, hz.y - s, s, s);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hz.x - s / 2 + 4, hz.y - s + 4);
    ctx.lineTo(hz.x + s / 2 - 4, hz.y - 4);
    ctx.stroke();
    if (hz.hp < hz.maxHp) {
      ctx.fillStyle = '#040c18';
      ctx.fillRect(hz.x - 18, hz.y - s - 9, 36, 4);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(hz.x - 18, hz.y - s - 9, 36 * Math.max(0, hz.hp / hz.maxHp), 4);
    }
  } else {
    // Grounded dome sabotage mine sitting on floor hz.y
    const pulse = 1 + Math.sin(timeSec * 12 + hz.x) * 0.14;
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hz.x, hz.y - 2, 16 * pulse, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = Math.sin(timeSec * 16 + hz.x) > 0 ? '#ef4444' : '#fda4af';
    ctx.beginPath();
    ctx.arc(hz.x, hz.y - 10, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawRunnerHazard2D(
  ctx: CanvasRenderingContext2D,
  hz: {
    x: number;
    y: number;
    w: number;
    h: number;
    kind: 'spike' | 'icicle' | 'crate' | 'falling_boulder' | 'sludge';
    targetY?: number;
    landed?: boolean;
  },
  timeSec: number
): void {
  ctx.save();
  if (hz.kind === 'spike') {
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hz.x, hz.y);
    ctx.lineTo(hz.x + hz.w * 0.5, hz.y - hz.h);
    ctx.lineTo(hz.x + hz.w, hz.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hz.kind === 'icicle') {
    ctx.fillStyle = '#fb7185';
    ctx.strokeStyle = '#ffe4e6';
    ctx.lineWidth = 2;
    ctx.fillRect(hz.x, hz.y - hz.h, hz.w, hz.h * 0.72);
    ctx.strokeRect(hz.x, hz.y - hz.h, hz.w, hz.h * 0.72);
    ctx.font = '700 10px Oxanium, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.fillText('SLIDE!', hz.x + hz.w / 2, hz.y - hz.h - 6);
  } else if (hz.kind === 'falling_boulder') {
    if (!hz.landed && hz.targetY !== undefined) {
      const blink = 0.5 + Math.sin(timeSec * 18) * 0.35;
      ctx.strokeStyle = `rgba(249, 115, 22, ${blink})`;
      ctx.fillStyle = `rgba(249, 115, 22, ${blink * 0.3})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(hz.x + hz.w / 2, hz.targetY - 2, hz.w * 0.65, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    const cx = hz.x + hz.w * 0.5;
    const cy = hz.y - hz.h * 0.5;
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - hz.w * 0.45, cy);
    ctx.lineTo(cx - hz.w * 0.22, cy - hz.h * 0.48);
    ctx.lineTo(cx + hz.w * 0.3, cy - hz.h * 0.42);
    ctx.lineTo(cx + hz.w * 0.48, cy + hz.h * 0.12);
    ctx.lineTo(cx + hz.w * 0.16, cy + hz.h * 0.48);
    ctx.lineTo(cx - hz.w * 0.34, cy + hz.h * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hz.kind === 'sludge') {
    ctx.fillStyle = 'rgba(14, 165, 233, 0.38)';
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(hz.x, hz.y - 11, hz.w, 11, 5);
    ctx.fill();
    ctx.stroke();
    ctx.font = '700 9px Oxanium, sans-serif';
    ctx.fillStyle = '#bae6fd';
    ctx.textAlign = 'center';
    ctx.fillText('FROST SLOW', hz.x + hz.w / 2, hz.y - 15);
  } else {
    ctx.fillStyle = '#0284c7';
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 3;
    ctx.fillRect(hz.x, hz.y - hz.h, hz.w, hz.h);
    ctx.strokeRect(hz.x, hz.y - hz.h, hz.w, hz.h);
    ctx.beginPath();
    ctx.moveTo(hz.x, hz.y - hz.h);
    ctx.lineTo(hz.x + hz.w, hz.y);
    ctx.moveTo(hz.x + hz.w, hz.y - hz.h);
    ctx.lineTo(hz.x, hz.y);
    ctx.stroke();
  }
  ctx.restore();
}


