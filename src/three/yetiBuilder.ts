import * as THREE from 'three';
import { COSMETICS_CATALOG } from '../data/moveContracts';
import { resolveCharacterId, resolveCharacterPalette } from '../data/gameCatalog';
import type { CharacterId, CustomCharacterColors, YetiColorId, YetiEmoteKind } from '../types';
import { applyYetiFurMaterial } from './graphicsPipeline';
import { buildRosterModelRig, isCustomRosterModel } from './rosterModels';

export interface YetiRigParts {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  leftArmGroup: THREE.Group;
  rightArmGroup: THREE.Group;
  leftElbowGroup: THREE.Group;
  rightElbowGroup: THREE.Group;
  leftHipGroup: THREE.Group;
  rightHipGroup: THREE.Group;
  leftKneeGroup: THREE.Group;
  rightKneeGroup: THREE.Group;
  leftFootGroup: THREE.Group;
  rightFootGroup: THREE.Group;
  scarfTail?: THREE.Mesh;
  tailGroup?: THREE.Group;
  ribbonGroup?: THREE.Group;
  weaponGroup?: THREE.Group;
  shieldMesh: THREE.Mesh;
  boostRing: THREE.Mesh;
  throwAnim: number;
  walkPhase: number;
  moveBlend: number;
  emoteBlend: number;
  emoteTime: number;
  // Natural locomotion & secondary-motion state (initialized lazily in animateYetiWalk)
  sprintBlend?: number;
  attackBlend?: number;
  airBlend?: number;
  scarfAngleX?: number;
  scarfVelX?: number;
  scarfAngleZ?: number;
  scarfVelZ?: number;
  ribbonAngleX?: number;
  ribbonVelX?: number;
  squashY?: number;
  squashVel?: number;
  headYaw?: number;
  headPitch?: number;
  lastStepSign?: number;
  prevSpeed?: number;
}

function getCosmeticHex(id: string, fallback: string): string {
  return COSMETICS_CATALOG.find((c) => c.id === id)?.colorHex || fallback;
}

let cachedToonGradient: THREE.DataTexture | null = null;
let sharedShadowTex: THREE.CanvasTexture | null = null;
let sharedOutlineMat: THREE.MeshBasicMaterial | null = null;
const jacketTextureCache = new Map<string, THREE.CanvasTexture>();

/**
 * Crisp 3-step cel-shading gradient map matching hand-drawn comic shading
 * (bright lit fur, mid bounce, cool crisp cast shadow like lofi_character_orig.png).
 */
function getToonGradientMap(): THREE.DataTexture {
  if (cachedToonGradient) return cachedToonGradient;
  const colors = new Uint8Array([
    158, 166, 184, 255, // crisp cool comic shadow
    218, 224, 236, 255, // mid halftone
    255, 255, 255, 255, // pure lit face
  ]);
  const tex = new THREE.DataTexture(colors, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedToonGradient = tex;
  return tex;
}

function getInkOutlineMat(): THREE.MeshBasicMaterial {
  if (!sharedOutlineMat) {
    sharedOutlineMat = new THREE.MeshBasicMaterial({
      color: '#090d16',
      side: THREE.BackSide,
    });
  }
  return sharedOutlineMat;
}

function addInkOutline(
  mesh: THREE.Mesh,
  thickness = 1.055
): THREE.Mesh {
  const hull = new THREE.Mesh(mesh.geometry, getInkOutlineMat());
  hull.scale.setScalar(thickness);
  mesh.add(hull);
  return hull;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  grad.addColorStop(0, 'rgba(3, 12, 24, 0.78)');
  grad.addColorStop(1, 'rgba(3, 12, 24, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates the signature Sui water-droplet logo + "LOFI" varsity jacket print.
 */
function getLofiJacketBackTexture(clothHex: string): THREE.CanvasTexture {
  const key = `lofi_jacket:${clothHex}`;
  const existing = jacketTextureCache.get(key);
  if (existing) return existing;

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = clothHex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 7;
  ctx.font = '900 46px Oxanium, sans-serif';
  ctx.textAlign = 'center';
  ctx.strokeText('LOFI', 128, 72);
  ctx.fillText('LOFI', 128, 72);

  // Sui Water Droplet emblem
  ctx.save();
  ctx.translate(128, 158);
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, -56);
  ctx.bezierCurveTo(42, -8, 44, 46, 0, 56);
  ctx.bezierCurveTo(-44, 46, -42, -8, 0, -56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = clothHex;
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.bezierCurveTo(22, -6, 26, 28, 0, 38);
  ctx.bezierCurveTo(-26, 28, -22, -6, 0, -34);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(-22, 6);
  ctx.quadraticCurveTo(0, -6, 22, 10);
  ctx.quadraticCurveTo(0, 22, -22, 6);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  jacketTextureCache.set(key, tex);
  return tex;
}

function drawSuiDropBadge(clothHex: string): THREE.CanvasTexture {
  const key = `sui_badge:${clothHex}`;
  const existing = jacketTextureCache.get(key);
  if (existing) return existing;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = clothHex;
  ctx.fillRect(0, 0, 128, 128);

  ctx.save();
  ctx.translate(64, 66);
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -44);
  ctx.bezierCurveTo(32, -4, 34, 38, 0, 44);
  ctx.bezierCurveTo(-34, 38, -32, -4, 0, -44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = clothHex;
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.bezierCurveTo(16, -4, 18, 22, 0, 28);
  ctx.bezierCurveTo(-18, 22, -16, -4, 0, -24);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  jacketTextureCache.set(key, tex);
  return tex;
}

/**
 * Builds the redesigned, comic-outlined 3D Main Lofi Yeti & cohesive Sui Yeti Crew rigs.
 * Every hero shares Lofi Yeti's exact cel-shaded shaggy fur silhouette, jagged cuffs,
 * bare 4-toed Yeti feet, and expressive 3D chill face/hood proportions.
 */
export function buildYetiRig(options: {
  characterId?: CharacterId;
  colorwayId?: YetiColorId;
  customColors?: CustomCharacterColors;
  hatId: string;
  scarfId: string;
  outfitId?: string;
  isPlayer: boolean;
  scale?: number;
  weapon?: 'sword' | 'blaster';
}): YetiRigParts {
  const characterId = resolveCharacterId(options.characterId);
  if (isCustomRosterModel(characterId)) {
    return buildRosterModelRig({
      characterId,
      colorwayId: options.colorwayId,
      customColors: options.customColors,
      scale: options.scale,
    });
  }
  const outfitId = options.outfitId || 'outfit_none';
  const palette = resolveCharacterPalette(options.colorwayId, options.customColors);
  const gradientMap = getToonGradientMap();

  const isRonin = characterId === 'glacier_ronin';
  const isStreet = characterId === 'street_yeti';
  const isNeon = characterId === 'neon_yeti';
  const isMecha = characterId === 'mecha_bot';
  const isMint = characterId === 'mint_yeti';

  const hasCustomColorway = Boolean(options.colorwayId && options.colorwayId !== 'classic_lofi');

  const baseFurHex =
    options.customColors?.furHex ||
    (isRonin && !hasCustomColorway
      ? '#1e293b'
      : isStreet && !hasCustomColorway
      ? '#f5f0e6'
      : isNeon && !hasCustomColorway
      ? '#f472b6'
      : isMecha && !hasCustomColorway
      ? '#94a3b8'
      : isMint && !hasCustomColorway
      ? '#34d399'
      : palette.furHex);

  const baseSkinHex =
    options.customColors?.skinHex ||
    (isRonin && !hasCustomColorway
      ? '#64748b'
      : isNeon && !hasCustomColorway
      ? '#fbcfe8'
      : isMecha && !hasCustomColorway
      ? '#60a5fa'
      : isMint && !hasCustomColorway
      ? '#99f6e4'
      : '#7ab8e8'); // authentic @lofitheyeti frost-blue skin & feet

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  if (options.scale && options.scale !== 1) {
    root.scale.setScalar(options.scale);
  }

  if (!sharedShadowTex) {
    sharedShadowTex = createContactShadowTexture();
  }
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.72, 1.72),
    new THREE.MeshBasicMaterial({
      map: sharedShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.84,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.025;
  root.add(contactShadow);

  const baseRing = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.74, 32),
    new THREE.MeshBasicMaterial({
      color: options.isPlayer ? palette.accentHex : baseSkinHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: options.isPlayer ? 0.92 : 0.44,
      depthWrite: false,
    })
  );
  baseRing.rotation.x = -Math.PI / 2;
  baseRing.position.y = 0.03;
  root.add(baseRing);

  const furMat = new THREE.MeshPhysicalMaterial({
    color: baseFurHex,
  });
  applyYetiFurMaterial(furMat, palette.accentHex);

  const skinMat = new THREE.MeshStandardMaterial({
    color: baseSkinHex,
    roughness: 0.42,
    metalness: 0.06,
  });

  const lipShadeHex = new THREE.Color(baseSkinHex).lerp(new THREE.Color('#1e3a5f'), 0.16);
  const lipMat = new THREE.MeshStandardMaterial({
    color: lipShadeHex,
    roughness: 0.36,
    metalness: 0.04,
  });

  const darkOutlineMat = new THREE.MeshBasicMaterial({ color: '#090d16' });

  const accentHexResolved =
    isNeon && !hasCustomColorway
      ? '#38bdf8'
      : isRonin && !hasCustomColorway
      ? '#fb7185'
      : palette.accentHex;

  const accentGlowMat = new THREE.MeshStandardMaterial({
    color: accentHexResolved,
    emissive: accentHexResolved,
    emissiveIntensity: 0.75,
    roughness: 0.25,
  });

  const defaultOutfitHex =
    outfitId === 'outfit_hoodie'
      ? '#2563eb'
      : getCosmeticHex(outfitId, accentHexResolved);
  const outfitMainHex = palette.outfitHex || defaultOutfitHex;
  const hasOutfit = outfitId !== 'outfit_none';

  const clothMat = new THREE.MeshToonMaterial({
    color: outfitMainHex,
    gradientMap,
  });
  const clothTrimMat = new THREE.MeshToonMaterial({
    color: outfitId === 'outfit_parka' ? '#f8fafc' : accentHexResolved,
    gradientMap,
  });

  // Helper to add crisp comic-outlined shaggy triangular fur spikes along cuffs & shoulders
  const addJaggedFurRing = (
    parent: THREE.Object3D,
    y: number,
    radius: number,
    count: number,
    coneR: number,
    coneH: number,
    flipDown = true
  ) => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(coneR, coneH, 5), furMat);
      tuft.position.set(Math.cos(a) * radius, y, Math.sin(a) * radius);
      tuft.rotation.x = flipDown ? Math.PI - 0.34 * Math.sin(a) : 0.34 * Math.sin(a);
      tuft.rotation.z = (flipDown ? 0.34 : -0.34) * Math.cos(a);
      addInkOutline(tuft, 1.14);
      parent.add(tuft);
    }
  };

  // === 1. SHAGGY YETI LEGS & BARE 4-TOED FROST-BLUE FEET ===
  const buildLeg = (side: -1 | 1) => {
    const hipGroup = new THREE.Group();
    hipGroup.position.set(side * 0.22, 0.98, 0);

    const hipBall = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10), furMat);
    hipBall.castShadow = true;
    hipGroup.add(hipBall);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.145, 0.44, 12), furMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    addInkOutline(thigh, 1.08);
    hipGroup.add(thigh);

    // Outer thigh shaggy tufts matching lofi_character_orig.png leg silhouette
    [-0.14, -0.3].forEach((ty) => {
      const sideTuft = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.17, 5), furMat);
      sideTuft.position.set(side * 0.16, ty, 0.02);
      sideTuft.rotation.z = side * -1.9;
      addInkOutline(sideTuft, 1.14);
      hipGroup.add(sideTuft);
    });

    const kneeGroup = new THREE.Group();
    kneeGroup.position.set(0, -0.44, 0);
    hipGroup.add(kneeGroup);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.175, 0.4, 12), furMat);
    shin.position.y = -0.2;
    shin.castShadow = true;
    addInkOutline(shin, 1.08);
    kneeGroup.add(shin);

    // Jagged fur ankle cuff overlapping top of bare blue Yeti foot
    addJaggedFurRing(kneeGroup, -0.39, 0.155, 8, 0.065, 0.17, true);

    const footGroup = new THREE.Group();
    footGroup.position.set(0, -0.44, 0.03);
    kneeGroup.add(footGroup);

    // Bare 4-toed Frost-Blue Yeti Foot (signature lofi_character_orig.png silhouette!)
    const footSoleGeo = new THREE.SphereGeometry(0.165, 14, 10);
    footSoleGeo.scale(1.08, 0.5, 1.48);
    const footSole = new THREE.Mesh(footSoleGeo, skinMat);
    footSole.position.set(0, -0.02, 0.07);
    footSole.castShadow = true;
    addInkOutline(footSole, 1.08);
    footGroup.add(footSole);

    // 4 sculpted rounded Yeti toes facing forward
    [-0.105, -0.035, 0.035, 0.105].forEach((tx, idx) => {
      const toeGeo = new THREE.SphereGeometry(0.048, 8, 8);
      const toe = new THREE.Mesh(toeGeo, skinMat);
      const zCurve = 0.27 - Math.abs(idx - 1.5) * 0.022;
      toe.position.set(tx, -0.045, zCurve);
      toe.scale.set(0.95, 0.78, 1.25);
      addInkOutline(toe, 1.14);
      footGroup.add(toe);
    });

    return { hipGroup, kneeGroup, footGroup };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  bodyPivot.add(leftLeg.hipGroup, rightLeg.hipGroup);

  // === 2. SHAGGY YETI TORSO (lofi_character_orig.png tall athletic silhouette) ===
  const torsoProfile = [
    new THREE.Vector2(0.0, 0.84),
    new THREE.Vector2(0.34, 0.92),
    new THREE.Vector2(0.39, 1.2),
    new THREE.Vector2(0.38, 1.52),
    new THREE.Vector2(0.41, 1.76),
    new THREE.Vector2(0.32, 1.92),
    new THREE.Vector2(0.22, 1.98),
    new THREE.Vector2(0.0, 1.99),
  ];
  const torsoMesh = new THREE.Mesh(new THREE.LatheGeometry(torsoProfile, 22), furMat);
  torsoMesh.scale.set(1.06, 1.0, 0.86);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  addInkOutline(torsoMesh, 1.045);
  bodyPivot.add(torsoMesh);

  // Jagged side & shoulder fur tufts along torso contour
  [-1, 1].forEach((side) => {
    [
      { y: 1.76, x: side * 0.42, rz: side * -1.15, h: 0.22 },
      { y: 1.46, x: side * 0.4, rz: side * -1.45, h: 0.2 },
      { y: 1.18, x: side * 0.4, rz: side * -1.6, h: 0.2 },
    ].forEach((tf) => {
      const tMesh = new THREE.Mesh(new THREE.ConeGeometry(0.082, tf.h, 5), furMat);
      tMesh.position.set(tf.x, tf.y, 0.02);
      tMesh.rotation.z = tf.rz;
      addInkOutline(tMesh, 1.12);
      bodyPivot.add(tMesh);
    });
  });

  // Shaggy Jagged Neck Collar Ruff
  addJaggedFurRing(bodyPivot, 1.95, 0.27, 11, 0.075, 0.21, true);

  // Dojo Yeti Diagonal Chest Sash (glacier_ronin)
  if (isRonin) {
    const sashMat = new THREE.MeshToonMaterial({
      color: palette.accentHex === '#38bdf8' ? '#fb7185' : palette.accentHex,
      gradientMap,
    });
    const sash = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.056, 8, 28), sashMat);
    sash.rotation.set(Math.PI / 2 - 0.56, 0.45, 0);
    sash.scale.set(1.06, 0.9, 1.15);
    sash.position.set(0, 1.44, 0.01);
    addInkOutline(sash, 1.08);
    bodyPivot.add(sash);
  }

  // Mint Yeti subtle ice crystals on back/shoulders
  if (isMint && !hasOutfit) {
    const crystalMat = new THREE.MeshToonMaterial({ color: '#a7f3d0', gradientMap });
    [-0.14, 0.14].forEach((cx, i) => {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 5), crystalMat);
      spike.position.set(cx, 1.72, -0.34);
      spike.rotation.x = -0.55;
      spike.rotation.z = i === 0 ? 0.22 : -0.22;
      addInkOutline(spike, 1.1);
      bodyPivot.add(spike);
    });
  }

  // === 2b. WEARABLE CLOTHES OVER SHAGGY YETI BODY ===
  if (hasOutfit) {
    const outfitGroup = new THREE.Group();
    const oScaleX = 1.13;
    const oScaleZ = 0.94;

    if (outfitId === 'outfit_hoodie') {
      const hoodieProfile = [
        new THREE.Vector2(0.0, 0.9),
        new THREE.Vector2(0.37, 0.94),
        new THREE.Vector2(0.4, 1.24),
        new THREE.Vector2(0.41, 1.58),
        new THREE.Vector2(0.36, 1.84),
        new THREE.Vector2(0.25, 1.94),
        new THREE.Vector2(0.0, 1.95),
      ];
      const hoodieMesh = new THREE.Mesh(new THREE.LatheGeometry(hoodieProfile, 22), clothMat);
      hoodieMesh.scale.set(oScaleX, 1.0, oScaleZ);
      hoodieMesh.castShadow = true;
      addInkOutline(hoodieMesh, 1.045);
      outfitGroup.add(hoodieMesh);

      const hem = new THREE.Mesh(new THREE.TorusGeometry(0.37 * oScaleX, 0.045, 8, 24), clothTrimMat);
      hem.rotation.x = Math.PI / 2;
      hem.scale.set(1, oScaleZ / oScaleX, 1);
      hem.position.y = 0.94;
      addInkOutline(hem, 1.08);
      outfitGroup.add(hem);

      // Authentic "LOFI" + Sui Water Drop Graphic on Back (matching Sui Arcade photo!)
      const backPrint = new THREE.Mesh(
        new THREE.PlaneGeometry(0.54, 0.56),
        new THREE.MeshBasicMaterial({ map: getLofiJacketBackTexture(outfitMainHex) })
      );
      backPrint.position.set(0, 1.44, -0.39 * oScaleZ);
      backPrint.rotation.y = Math.PI;
      outfitGroup.add(backPrint);

      const frontBadge = new THREE.Mesh(
        new THREE.PlaneGeometry(0.24, 0.24),
        new THREE.MeshBasicMaterial({ map: drawSuiDropBadge(outfitMainHex) })
      );
      frontBadge.position.set(0.12, 1.52, 0.39 * oScaleZ);
      outfitGroup.add(frontBadge);

      const cordMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7 });
      [-0.075, 0.075].forEach((cx) => {
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.24, 6), cordMat);
        cord.position.set(cx, 1.67, 0.35 * oScaleZ);
        cord.rotation.x = -0.18;
        outfitGroup.add(cord);
      });
    } else if (outfitId === 'outfit_parka') {
      const parkaProfile = [
        new THREE.Vector2(0.0, 0.8),
        new THREE.Vector2(0.42, 0.84),
        new THREE.Vector2(0.4, 1.18),
        new THREE.Vector2(0.41, 1.56),
        new THREE.Vector2(0.36, 1.85),
        new THREE.Vector2(0.27, 1.96),
        new THREE.Vector2(0.0, 1.96),
      ];
      const parkaMesh = new THREE.Mesh(new THREE.LatheGeometry(parkaProfile, 22), clothMat);
      parkaMesh.scale.set(oScaleX, 1.0, oScaleZ);
      parkaMesh.castShadow = true;
      addInkOutline(parkaMesh, 1.045);
      outfitGroup.add(parkaMesh);

      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.075, 10, 22), clothTrimMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 1.9, 0.01);
      addInkOutline(collar, 1.08);
      outfitGroup.add(collar);

      const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.4 * oScaleX, 0.4 * oScaleX, 0.1, 20), darkOutlineMat);
      belt.scale.set(1, 1, oScaleZ / oScaleX);
      belt.position.y = 1.16;
      outfitGroup.add(belt);
    } else if (outfitId === 'outfit_jersey') {
      const jerseyProfile = [
        new THREE.Vector2(0.0, 0.9),
        new THREE.Vector2(0.37, 0.93),
        new THREE.Vector2(0.39, 1.26),
        new THREE.Vector2(0.41, 1.62),
        new THREE.Vector2(0.35, 1.85),
        new THREE.Vector2(0.25, 1.92),
        new THREE.Vector2(0.0, 1.93),
      ];
      const jerseyMesh = new THREE.Mesh(new THREE.LatheGeometry(jerseyProfile, 22), clothMat);
      jerseyMesh.scale.set(oScaleX, 1.0, oScaleZ);
      jerseyMesh.castShadow = true;
      addInkOutline(jerseyMesh, 1.045);
      outfitGroup.add(jerseyMesh);

      const stripeMat = new THREE.MeshToonMaterial({ color: '#f8fafc', gradientMap });
      [-0.1, 0.1].forEach((sx) => {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.88, 0.78 * oScaleZ), stripeMat);
        stripe.position.set(sx, 1.38, 0);
        outfitGroup.add(stripe);
      });
    } else if (outfitId === 'outfit_cyber') {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.9, 0.68), clothMat);
      plate.position.set(0, 1.42, 0);
      plate.castShadow = true;
      addInkOutline(plate, 1.055);
      outfitGroup.add(plate);

      const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.032, 8, 18), accentGlowMat);
      coreRing.position.set(0, 1.5, 0.35);
      outfitGroup.add(coreRing);

      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.12, 0.72), darkOutlineMat);
      belt.position.set(0, 1.0, 0);
      outfitGroup.add(belt);
    } else if (outfitId === 'outfit_astronaut') {
      const evaMat = new THREE.MeshToonMaterial({
        color: options.customColors?.outfitHex || '#e2e8f0',
        gradientMap,
      });
      const vest = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.88, 0.68), evaMat);
      vest.position.set(0, 1.4, 0);
      vest.castShadow = true;
      addInkOutline(vest, 1.055);
      outfitGroup.add(vest);

      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.64, 0.28), evaMat);
      pack.position.set(0, 1.48, -0.4);
      pack.castShadow = true;
      addInkOutline(pack, 1.06);
      outfitGroup.add(pack);
    }

    bodyPivot.add(outfitGroup);
  }

  // === 3. SHAGGY YETI ARMS WITH JAGGED WRIST CUFFS & BLUE HANDS ===
  const buildArm = (side: -1 | 1) => {
    const shoulderGroup = new THREE.Group();
    shoulderGroup.position.set(side * 0.44, 1.76, 0.0);

    const sleeveMat = hasOutfit ? clothMat : furMat;
    const forearmMat = hasOutfit ? clothMat : furMat;

    const shoulderBall = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 10), sleeveMat);
    shoulderBall.castShadow = true;
    addInkOutline(shoulderBall, 1.08);
    shoulderGroup.add(shoulderBall);

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.125, 0.36, 12), sleeveMat);
    upperArm.position.set(side * 0.03, -0.18, 0);
    upperArm.rotation.z = side * 0.08;
    upperArm.castShadow = true;
    addInkOutline(upperArm, 1.08);
    shoulderGroup.add(upperArm);

    if (!hasOutfit) {
      const armTuft = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.15, 5), furMat);
      armTuft.position.set(side * 0.14, -0.18, 0);
      armTuft.rotation.z = side * -1.95;
      addInkOutline(armTuft, 1.14);
      shoulderGroup.add(armTuft);
    }

    const elbowGroup = new THREE.Group();
    elbowGroup.position.set(side * 0.05, -0.36, 0);
    shoulderGroup.add(elbowGroup);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.145, 0.34, 12), forearmMat);
    forearm.position.y = -0.17;
    forearm.castShadow = true;
    addInkOutline(forearm, 1.08);
    elbowGroup.add(forearm);

    // Jagged fur cuff right above the bare Yeti hand (exact lofi_character_orig.png cuff!)
    addJaggedFurRing(elbowGroup, -0.33, 0.13, 7, 0.055, 0.14, true);

    const handGroup = new THREE.Group();
    handGroup.position.set(0, -0.38, 0.02);
    elbowGroup.add(handGroup);

    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), skinMat);
    palm.scale.set(0.95, 1.05, 1.12);
    palm.castShadow = true;
    addInkOutline(palm, 1.1);
    handGroup.add(palm);

    [-0.045, 0, 0.045].forEach((fz, idx) => {
      const finger = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), skinMat);
      finger.scale.set(0.85, 1.4, 0.85);
      finger.position.set(fz, -0.095 - (idx === 1 ? 0.015 : 0), 0.03);
      addInkOutline(finger, 1.15);
      handGroup.add(finger);
    });

    return { shoulderGroup, elbowGroup };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  bodyPivot.add(leftArm.shoulderGroup, rightArm.shoulderGroup);

  // === 4. SCULPTED 3D @LOFITHEYETI SHAGGY HOOD & CHILL FACE (NO FLAT STICKERS!) ===
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.28, 0.02);
  bodyPivot.add(headGroup);

  // Shaggy Outer Fur Hood
  const hoodBack = new THREE.Mesh(new THREE.SphereGeometry(0.39, 22, 18), furMat);
  hoodBack.scale.set(1.08, 1.08, 0.96);
  hoodBack.castShadow = true;
  addInkOutline(hoodBack, 1.055);
  headGroup.add(hoodBack);

  // Shaggy Jagged Cheek & Crown Fur Spikes framing face cutout (exact lofi_character_orig.png!)
  [-1, 1].forEach((side) => {
    [
      { x: side * 0.39, y: 0.18, z: 0.04, rz: side * -0.95, h: 0.26 },
      { x: side * 0.41, y: 0.01, z: 0.09, rz: side * -1.32, h: 0.27 },
      { x: side * 0.36, y: -0.16, z: 0.11, rz: side * -1.58, h: 0.24 },
    ].forEach((tf) => {
      const cheekSpike = new THREE.Mesh(new THREE.ConeGeometry(0.105, tf.h, 5), furMat);
      cheekSpike.position.set(tf.x, tf.y, tf.z);
      cheekSpike.rotation.z = tf.rz;
      addInkOutline(cheekSpike, 1.12);
      headGroup.add(cheekSpike);
    });
  });

  [-0.16, 0, 0.16].forEach((cx, idx) => {
    const crownSpike = new THREE.Mesh(
      new THREE.ConeGeometry(0.1, idx === 1 ? 0.28 : 0.22, 5),
      furMat
    );
    crownSpike.position.set(cx, 0.42, 0.03);
    crownSpike.rotation.z = -cx * 1.45;
    crownSpike.rotation.x = -0.12;
    addInkOutline(crownSpike, 1.12);
    headGroup.add(crownSpike);
  });

  // Rounded 3D Frost-Blue Face Volume nestled into the shaggy hood
  const faceVolume = new THREE.Mesh(new THREE.SphereGeometry(0.31, 22, 18), skinMat);
  faceVolume.scale.set(1.06, 0.98, 0.72);
  faceVolume.position.set(0, -0.02, 0.2);
  addInkOutline(faceVolume, 1.045);
  headGroup.add(faceVolume);

  // Iconic Left Ear Notch & Cheek Jawline Curve
  const whiteMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  if (isMecha) {
    // Cryo-Mech Yeti: Sleek beveled CRT Visor Screen integrated over upper Yeti face!
    const bezel = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.34, 0.14),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.28, metalness: 0.65 })
    );
    bezel.position.set(0, 0.06, 0.36);
    addInkOutline(bezel, 1.05);
    headGroup.add(bezel);

    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.26, 0.04),
      new THREE.MeshPhysicalMaterial({ color: '#030712', roughness: 0.06, clearcoat: 1.0 })
    );
    screen.position.set(0, 0.06, 0.415);
    headGroup.add(screen);

    const eyeGlow = new THREE.MeshBasicMaterial({ color: '#e0f2fe' });
    [-0.115, 0.115].forEach((ex) => {
      const pxEye = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.125, 0.025), eyeGlow);
      pxEye.position.set(ex, 0.06, 0.435);
      headGroup.add(pxEye);
    });
  } else {
    // 3D Sculpted Arched @lofitheyeti Eyebrows
    [-1, 1].forEach((side) => {
      const browCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.045, 0.145, 0.405),
        new THREE.Vector3(side * 0.115, 0.17, 0.405),
        new THREE.Vector3(side * 0.185, 0.135, 0.385),
      ]);
      const brow = new THREE.Mesh(new THREE.TubeGeometry(browCurve, 10, 0.018, 6, false), darkOutlineMat);
      headGroup.add(brow);
    });

    // 3D Heavy-Lidded Chill Eyes (white sclera + iris + catchlight + drooping frost-blue upper lid)
    [-0.105, 0.105].forEach((ex, idx) => {
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), whiteMat);
      sclera.scale.set(1.16, 0.72, 0.55);
      sclera.position.set(ex, 0.055, 0.385);
      addInkOutline(sclera, 1.12);
      headGroup.add(sclera);

      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), darkOutlineMat);
      iris.scale.set(1, 1, 0.6);
      iris.position.set(ex + (idx === 0 ? 0.01 : -0.01), 0.048, 0.422);
      headGroup.add(iris);

      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), whiteMat);
      glint.position.set(ex + 0.016, 0.062, 0.435);
      headGroup.add(glint);

      // Drooping chill upper eyelid
      const lid = new THREE.Mesh(
        new THREE.SphereGeometry(0.074, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        skinMat
      );
      lid.scale.set(1.18, 0.78, 0.62);
      lid.position.set(ex, 0.068, 0.388);
      lid.rotation.x = 0.25;
      addInkOutline(lid, 1.09);
      headGroup.add(lid);
    });
  }

  // Twin Subtle Nostril Dots
  [-0.026, 0.026].forEach((nx) => {
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), darkOutlineMat);
    nostril.position.set(nx, -0.04, 0.425);
    headGroup.add(nostril);
  });

  // Sculpted 3D Two-Tone Chill Smirk Lips
  const smileCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.145, -0.11, 0.365),
    new THREE.Vector3(-0.06, -0.142, 0.415),
    new THREE.Vector3(0.0, -0.148, 0.422),
    new THREE.Vector3(0.06, -0.142, 0.415),
    new THREE.Vector3(0.145, -0.11, 0.365),
  ]);
  const upperLip = new THREE.Mesh(new THREE.TubeGeometry(smileCurve, 16, 0.024, 8, false), lipMat);
  upperLip.position.y = 0.014;
  headGroup.add(upperLip);

  const lowerLip = new THREE.Mesh(new THREE.TubeGeometry(smileCurve, 16, 0.024, 8, false), lipMat);
  lowerLip.position.y = -0.014;
  headGroup.add(lowerLip);

  const mouthLine = new THREE.Mesh(new THREE.TubeGeometry(smileCurve, 16, 0.011, 6, false), darkOutlineMat);
  headGroup.add(mouthLine);

  // Character Signature Headgear:
  // Street Bucket Yeti -> Cool Black Rectangular Sunglasses
  if (isStreet) {
    const shadesFrame = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.125, 0.08), darkOutlineMat);
    shadesFrame.position.set(0, 0.068, 0.41);
    headGroup.add(shadesFrame);

    [-0.125, 0.125].forEach((lx) => {
      const glint = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.018, 0.012), whiteMat);
      glint.rotation.z = 0.55;
      glint.position.set(lx - 0.04, 0.088, 0.452);
      headGroup.add(glint);
    });
  }

  // Neon Arcade Yeti -> Chunky Retro Arcade Headphones with glowing neon rim
  if (isNeon) {
    const phoneBand = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.038, 8, 24, Math.PI), accentGlowMat);
    phoneBand.position.set(0, 0.06, 0.02);
    addInkOutline(phoneBand, 1.08);
    headGroup.add(phoneBand);

    [-0.41, 0.41].forEach((hx) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 16), clothTrimMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(hx, 0.06, 0.04);
      addInkOutline(cup, 1.08);
      headGroup.add(cup);
    });
  }

  // === 5. WEARABLE 3D HATS & SCARVES ===
  let ribbonGroup: THREE.Group | undefined;

  const effectiveHatId =
    options.hatId === 'hat_none' && isRonin
      ? 'hat_headband'
      : options.hatId === 'hat_none' && isStreet
      ? 'hat_bucket'
      : options.hatId;

  if (effectiveHatId === 'hat_goggles') {
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.036, 8, 28), darkOutlineMat);
    strap.rotation.x = Math.PI / 2;
    strap.position.set(0, 0.22, -0.01);
    headGroup.add(strap);

    const frameMat = new THREE.MeshToonMaterial({ color: '#f59e0b', gradientMap });
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.4,
      roughness: 0.05,
      clearcoat: 1.0,
    });
    [-0.115, 0.115].forEach((gx) => {
      const frame = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.086, 0.07, 14), frameMat);
      frame.rotation.x = Math.PI / 2;
      frame.position.set(gx, 0.23, 0.34);
      addInkOutline(frame, 1.09);
      headGroup.add(frame);

      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.08, 14), lensMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(gx, 0.23, 0.345);
      headGroup.add(lens);
    });
  } else if (effectiveHatId === 'hat_beanie') {
    const knitMat = new THREE.MeshToonMaterial({ color: getCosmeticHex('hat_beanie', '#0284c7'), gradientMap });
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.385, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      knitMat
    );
    dome.position.set(0, 0.17, -0.01);
    dome.rotation.x = -0.18;
    addInkOutline(dome, 1.06);
    headGroup.add(dome);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.06, 10, 24), knitMat);
    cuff.rotation.x = Math.PI / 2 - 0.18;
    cuff.position.set(0, 0.21, -0.02);
    addInkOutline(cuff, 1.08);
    headGroup.add(cuff);

    const pom = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 12, 10),
      new THREE.MeshToonMaterial({ color: '#f8fafc', gradientMap })
    );
    pom.position.set(0, 0.56, -0.08);
    addInkOutline(pom, 1.1);
    headGroup.add(pom);
  } else if (effectiveHatId === 'hat_bucket') {
    const bucketMat = new THREE.MeshToonMaterial({ color: '#926239', gradientMap });
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, 0.25, 20), bucketMat);
    crown.position.set(0, 0.36, 0.0);
    addInkOutline(crown, 1.06);
    headGroup.add(crown);

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.54, 0.08, 24, 1, true), bucketMat);
    brim.material.side = THREE.DoubleSide;
    brim.position.set(0, 0.25, 0.0);
    addInkOutline(brim, 1.04);
    headGroup.add(brim);
  } else if (effectiveHatId === 'hat_headband') {
    const bandColor = isRonin ? '#fb7185' : getCosmeticHex('hat_headband', '#64748b');
    const bandMat = new THREE.MeshToonMaterial({ color: bandColor, gradientMap });
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.046, 8, 26), bandMat);
    wrap.rotation.x = Math.PI / 2;
    wrap.position.set(0, 0.21, 0);
    addInkOutline(wrap, 1.08);
    headGroup.add(wrap);

    ribbonGroup = new THREE.Group();
    ribbonGroup.position.set(0, 0.19, -0.37);
    [-0.08, 0.08].forEach((rx, idx) => {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.42, 0.028), bandMat);
      rib.position.set(rx, -0.15, -0.11);
      rib.rotation.x = 0.45 + idx * 0.14;
      rib.rotation.z = rx * 1.6;
      addInkOutline(rib, 1.12);
      ribbonGroup!.add(rib);
    });
    headGroup.add(ribbonGroup);
  } else if (effectiveHatId === 'hat_ushanka') {
    const ushMat = new THREE.MeshToonMaterial({ color: '#92400e', gradientMap });
    const furTrimMat = new THREE.MeshToonMaterial({ color: '#f1f5f9', gradientMap });
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.395, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      ushMat
    );
    cap.position.set(0, 0.17, -0.02);
    addInkOutline(cap, 1.06);
    headGroup.add(cap);

    const frontFlap = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.12), furTrimMat);
    frontFlap.position.set(0, 0.26, 0.33);
    addInkOutline(frontFlap, 1.08);
    headGroup.add(frontFlap);

    [-0.39, 0.39].forEach((ex) => {
      const earFlap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.22), ushMat);
      earFlap.position.set(ex, 0.02, 0.0);
      earFlap.rotation.z = ex > 0 ? -0.12 : 0.12;
      addInkOutline(earFlap, 1.09);
      headGroup.add(earFlap);
    });
  } else if (effectiveHatId === 'hat_visor') {
    const cyberFrame = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.032, 8, 24), darkOutlineMat);
    cyberFrame.rotation.x = Math.PI / 2;
    cyberFrame.position.set(0, 0.06, 0);
    headGroup.add(cyberFrame);

    const visorGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.385, 0.385, 0.14, 18, 1, true, -Math.PI * 0.36, Math.PI * 0.72),
      new THREE.MeshPhysicalMaterial({
        color: '#22d3ee',
        emissive: '#06b6d4',
        emissiveIntensity: 0.65,
        roughness: 0.08,
        transparent: true,
        opacity: 0.84,
        side: THREE.DoubleSide,
      })
    );
    visorGlass.position.set(0, 0.06, 0.05);
    headGroup.add(visorGlass);
  } else if (effectiveHatId === 'hat_crown') {
    const crownMat = new THREE.MeshPhysicalMaterial({
      color: '#a5f3fc',
      emissive: '#06b6d4',
      emissiveIntensity: 0.45,
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
    });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.09, 14), crownMat);
    band.position.set(0, 0.37, 0.01);
    addInkOutline(band, 1.07);
    headGroup.add(band);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.054, 0.2, 5), crownMat);
      spike.position.set(Math.cos(a) * 0.23, 0.49, Math.sin(a) * 0.23 + 0.01);
      addInkOutline(spike, 1.1);
      headGroup.add(spike);
    }
  }

  // Flowing Scarf Collar + Animated Tail
  let scarfTail: THREE.Mesh | undefined;
  if (options.scarfId && options.scarfId !== 'scarf_none') {
    const scarfHex = getCosmeticHex(options.scarfId, '#0EA5E9');
    const scarfMat = new THREE.MeshToonMaterial({ color: scarfHex, gradientMap });
    const scarfCollar = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.072, 10, 24), scarfMat);
    scarfCollar.rotation.x = Math.PI / 2;
    scarfCollar.position.set(0, 1.92, 0.01);
    scarfCollar.castShadow = true;
    addInkOutline(scarfCollar, 1.07);
    bodyPivot.add(scarfCollar);

    const scarfTailGeo = new THREE.BoxGeometry(0.15, 0.44, 0.055);
    scarfTailGeo.translate(0, -0.2, 0);
    scarfTail = new THREE.Mesh(scarfTailGeo, scarfMat);
    scarfTail.position.set(0.19, 1.9, -0.27);
    scarfTail.rotation.x = 0.38;
    scarfTail.rotation.z = -0.18;
    scarfTail.castShadow = true;
    addInkOutline(scarfTail, 1.09);
    bodyPivot.add(scarfTail);
  }

  // === 6. POWER-UP SHIELD, BOOST RING & OPTIONAL WEAPON ===
  const shieldMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.38, 1),
    new THREE.MeshPhysicalMaterial({
      color: '#67e8f9',
      transparent: true,
      opacity: 0.22,
      roughness: 0.08,
      depthWrite: false,
    })
  );
  shieldMesh.position.y = 1.32;
  shieldMesh.visible = false;
  root.add(shieldMesh);

  const boostRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.86, 0.055, 8, 28),
    new THREE.MeshBasicMaterial({ color: accentHexResolved })
  );
  boostRing.rotation.x = Math.PI / 2;
  boostRing.position.y = 0.08;
  boostRing.visible = false;
  root.add(boostRing);

  let weaponGroup: THREE.Group | undefined;
  if (options.weapon) {
    weaponGroup = new THREE.Group();
    weaponGroup.position.set(0.56, 1.18, 0.18);
    weaponGroup.rotation.z = options.weapon === 'sword' ? -0.22 : -0.55;
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.055, 0.38, 8),
      new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.7 })
    );
    grip.position.y = -0.2;
    const blade = new THREE.Mesh(
      options.weapon === 'sword'
        ? new THREE.BoxGeometry(0.11, 0.9, 0.055)
        : new THREE.CylinderGeometry(0.1, 0.14, 0.62, 10),
      new THREE.MeshStandardMaterial({
        color: options.weapon === 'sword' ? '#e0f2fe' : '#38bdf8',
        emissive: options.weapon === 'sword' ? '#7dd3fc' : '#0369a1',
        emissiveIntensity: 0.45,
        metalness: 0.65,
        roughness: 0.2,
      })
    );
    blade.position.y = options.weapon === 'sword' ? 0.35 : 0.18;
    if (options.weapon === 'blaster') blade.rotation.z = Math.PI / 2;
    addInkOutline(blade, 1.09);
    weaponGroup.add(grip, blade);
    root.add(weaponGroup);
  }

  return {
    root,
    bodyPivot,
    headGroup,
    leftArmGroup: leftArm.shoulderGroup,
    rightArmGroup: rightArm.shoulderGroup,
    leftElbowGroup: leftArm.elbowGroup,
    rightElbowGroup: rightArm.elbowGroup,
    leftHipGroup: leftLeg.hipGroup,
    rightHipGroup: rightLeg.hipGroup,
    leftKneeGroup: leftLeg.kneeGroup,
    rightKneeGroup: rightLeg.kneeGroup,
    leftFootGroup: leftLeg.footGroup,
    rightFootGroup: rightLeg.footGroup,
    scarfTail,
    ribbonGroup,
    weaponGroup,
    shieldMesh,
    boostRing,
    throwAnim: 0,
    walkPhase: Math.random() * Math.PI * 2,
    moveBlend: 0,
    emoteBlend: 0,
    emoteTime: 0,
  };
}

export const buildCharacterRig = buildYetiRig;

export function animateYetiWalk(
  rig: YetiRigParts,
  opts: {
    speed: number;
    dt: number;
    elapsedTime: number;
    dashing?: boolean;
    throwPulse?: number;
    lateralTurn?: number;
    emote?: YetiEmoteKind;
    // Optional natural-motion upgrades
    grounded?: boolean;
    verticalVel?: number;
    landingImpact?: number;
    lookAtYaw?: number;
    lookAtPitch?: number;
    slopeTilt?: number;
    strideLength?: number;
    crossfadeSeconds?: number;
    walkToRunSpeed?: number;
    runToSprintSpeed?: number;
    springStiffness?: number;
    springDamping?: number;
    onFootstep?: (side: -1 | 1, speedNorm: number) => void;
  }
): void {
  const {
    speed,
    dt,
    elapsedTime,
    dashing = false,
    throwPulse = 0,
    lateralTurn = 0,
    emote = 'none',
    grounded = true,
    verticalVel = 0,
    landingImpact = 0,
    lookAtYaw = 0,
    lookAtPitch = 0,
    slopeTilt = 0,
    strideLength = 118,
    crossfadeSeconds = 0.19,
    walkToRunSpeed = 150,
    runToSprintSpeed = 200,
    springStiffness = 92,
    springDamping = 11.5,
    onFootstep,
  } = opts;

  const safeDt = Math.min(Math.max(0, dt), 0.05);
  const crossfadeLambda = 1 / Math.max(0.06, crossfadeSeconds);

  // Continuous blend tree weights across idle -> walk -> run -> sprint (no pop at low speed)
  const targetBlend =
    speed > 3 ? THREE.MathUtils.clamp((speed - 3) / Math.max(40, walkToRunSpeed), 0, dashing ? 1.38 : 1.15) : 0;
  rig.moveBlend = THREE.MathUtils.damp(rig.moveBlend, targetBlend, crossfadeLambda, safeDt);

  const targetSprint =
    dashing || speed > runToSprintSpeed
      ? THREE.MathUtils.clamp((speed - runToSprintSpeed) / 140, dashing ? 1 : 0, 1)
      : 0;
  rig.sprintBlend = THREE.MathUtils.damp(rig.sprintBlend ?? 0, targetSprint, crossfadeLambda, safeDt);

  const targetAttack = throwPulse > 0 ? 1 : 0;
  rig.attackBlend = THREE.MathUtils.damp(rig.attackBlend ?? 0, targetAttack, throwPulse > 0 ? 22 : 11, safeDt);

  const targetAir = grounded ? 0 : 1;
  rig.airBlend = THREE.MathUtils.damp(rig.airBlend ?? 0, targetAir, 14, safeDt);

  // Stride-synced gait phase so feet match actual ground speed (no moonwalking/foot-sliding)
  const prevPhase = rig.walkPhase;
  if (grounded && rig.moveBlend > 0.01 && speed > 3) {
    const safeStride = Math.max(24, strideLength);
    const omega = (speed / safeStride) * Math.PI * 2;
    rig.walkPhase += safeDt * omega;
  } else if (rig.moveBlend > 0.08 && !grounded) {
    rig.walkPhase += safeDt * 2.2;
  }

  // Trigger footstep callback on sin(walkPhase) zero-crossings while grounded
  if (grounded && speed > 26 && onFootstep) {
    const curSin = Math.sin(rig.walkPhase);
    const curSign = curSin >= 0 ? 1 : -1;
    if (rig.lastStepSign !== undefined && rig.lastStepSign !== curSign && rig.walkPhase > prevPhase) {
      onFootstep(curSign as -1 | 1, THREE.MathUtils.clamp(speed / 260, 0.25, 1.25));
    }
    rig.lastStepSign = curSign;
  } else if (speed <= 18) {
    rig.lastStepSign = undefined;
  }

  // Forward acceleration impulse drives secondary spring follow-through
  const prevSpd = rig.prevSpeed ?? speed;
  const fwdAccel = safeDt > 0.0001 ? THREE.MathUtils.clamp((speed - prevSpd) / safeDt, -1600, 1600) : 0;
  rig.prevSpeed = speed;

  // Landing/dash squash & stretch spring
  let sqY = rig.squashY ?? 1;
  let sqVel = rig.squashVel ?? 0;
  if (landingImpact > 0.05) {
    sqVel -= landingImpact * 3.8;
  }
  const targetSqY = dashing ? 0.93 : !grounded && verticalVel > 40 ? 1.07 : 1;
  sqVel += (targetSqY - sqY) * 220 * safeDt;
  sqVel *= Math.exp(-16 * safeDt);
  sqY = THREE.MathUtils.clamp(sqY + sqVel * safeDt, 0.78, 1.18);
  rig.squashY = sqY;
  rig.squashVel = sqVel;

  const emoteActive = emote !== 'none' && !dashing && throwPulse <= 0;
  rig.emoteBlend = THREE.MathUtils.damp(rig.emoteBlend, emoteActive ? 1 : 0, emoteActive ? 11 : 9, safeDt);
  if (emoteActive) {
    rig.emoteTime += safeDt;
  } else if (rig.emoteBlend < 0.02) {
    rig.emoteTime = 0;
  }

  const m = rig.moveBlend;
  const sp = rig.sprintBlend;
  const ab = rig.attackBlend;
  const air = rig.airBlend;
  const lp = rig.walkPhase;
  const rp = rig.walkPhase + Math.PI;
  const eb = rig.emoteBlend;
  const et = rig.emoteTime;

  const hipSwing = (0.54 + sp * 0.2) * m;
  let lHipX = Math.sin(lp) * hipSwing;
  let rHipX = Math.sin(rp) * hipSwing;
  let lKneeX = Math.max(0, Math.cos(lp)) * (0.78 + sp * 0.24) * m;
  let rKneeX = Math.max(0, Math.cos(rp)) * (0.78 + sp * 0.24) * m;

  // Crossfade airborne leg tuck when off the ground
  if (air > 0.01) {
    const airHipL = verticalVel > 0 ? -0.45 : 0.22;
    const airHipR = verticalVel > 0 ? 0.28 : -0.25;
    lHipX = THREE.MathUtils.lerp(lHipX, airHipL, air);
    rHipX = THREE.MathUtils.lerp(rHipX, airHipR, air);
    lKneeX = THREE.MathUtils.lerp(lKneeX, 0.72, air);
    rKneeX = THREE.MathUtils.lerp(rKneeX, 0.55, air);
  }

  const armSwing = (0.5 + sp * 0.26) * m;
  const idleSway = Math.sin(elapsedTime * 2.1) * 0.04 * (1 - Math.min(1, m));
  let lArmX = -Math.sin(lp) * armSwing + idleSway;
  let lArmZ = -0.07 - 0.04 * m;
  let lElbowX = -0.18 - Math.max(0, -Math.sin(lp)) * (0.35 + sp * 0.25) * m;
  let lElbowZ = 0;

  let rArmX = -Math.sin(rp) * armSwing - idleSway;
  let rArmZ = 0.07 + 0.04 * m;
  let rElbowX = -0.18 - Math.max(0, -Math.sin(rp)) * (0.35 + sp * 0.25) * m;
  let rElbowZ = 0;

  if (ab > 0.01) {
    rArmX = THREE.MathUtils.lerp(rArmX, -1.65, ab);
    rArmZ = THREE.MathUtils.lerp(rArmZ, 0.14, ab);
    rElbowX = THREE.MathUtils.lerp(rElbowX, -0.3, ab);
  }

  const walkBob = (0.052 + sp * 0.025) * Math.abs(Math.sin(lp)) * m * (1 - air);
  const idleBreath = Math.sin(elapsedTime * 2.6) * 0.022 * (1 - Math.min(1, m));
  let bodyY = walkBob + idleBreath - (1 - sqY) * 0.12;
  let bodyRotY = Math.sin(lp) * (0.07 + sp * 0.04) * m;
  let bodyRotX = dashing ? 0.25 : 0.06 * m + sp * 0.12 + ab * 0.08;
  let bodyRotZ = THREE.MathUtils.clamp(Math.cos(lp) * 0.03 * m + lateralTurn, -0.2, 0.2);

  // Smooth damped head look-at toward target / POI
  const targetHeadYaw = THREE.MathUtils.clamp(lookAtYaw - bodyRotY * 0.6, -0.58, 0.58);
  const targetHeadPitch = THREE.MathUtils.clamp(lookAtPitch + (dashing ? -0.14 : -0.03 * m), -0.3, 0.28);
  rig.headYaw = THREE.MathUtils.damp(rig.headYaw ?? 0, targetHeadYaw, 9.5, safeDt);
  rig.headPitch = THREE.MathUtils.damp(rig.headPitch ?? 0, targetHeadPitch, 9.5, safeDt);
  let headRotY = rig.headYaw;
  let headRotX = rig.headPitch;
  let headRotZ = -lateralTurn * 0.25;

  // Critically damped spring follow-through for scarf & ribbon
  const scarfTargetX =
    THREE.MathUtils.clamp(
      0.3 + 0.42 * m + sp * 0.24 + fwdAccel * 0.00028 + Math.sin(elapsedTime * (7 + m * 6)) * (0.08 + m * 0.06),
      0.08,
      1.35
    );
  const scarfTargetZ = THREE.MathUtils.clamp(-0.14 - lateralTurn * 1.65 + Math.cos(elapsedTime * 5.2) * 0.06, -0.7, 0.7);
  let sAX = rig.scarfAngleX ?? scarfTargetX;
  let sVX = rig.scarfVelX ?? 0;
  sVX += (scarfTargetX - sAX) * springStiffness * safeDt;
  sVX *= Math.exp(-springDamping * safeDt);
  sAX += sVX * safeDt;
  rig.scarfAngleX = sAX;
  rig.scarfVelX = sVX;

  let sAZ = rig.scarfAngleZ ?? scarfTargetZ;
  let sVZ = rig.scarfVelZ ?? 0;
  sVZ += (scarfTargetZ - sAZ) * (springStiffness * 0.85) * safeDt;
  sVZ *= Math.exp(-(springDamping * 0.9) * safeDt);
  sAZ += sVZ * safeDt;
  rig.scarfAngleZ = sAZ;
  rig.scarfVelZ = sVZ;

  let scarfX = sAX;
  let scarfZ = sAZ;

  const ribbonTargetX = THREE.MathUtils.clamp(0.24 + m * 0.48 + sp * 0.22 + fwdAccel * 0.00024, 0.08, 1.28);
  let rAX = rig.ribbonAngleX ?? ribbonTargetX;
  let rVX = rig.ribbonVelX ?? 0;
  rVX += (ribbonTargetX - rAX) * 76 * safeDt;
  rVX *= Math.exp(-10 * safeDt);
  rAX += rVX * safeDt;
  rig.ribbonAngleX = rAX;
  rig.ribbonVelX = rVX;

  if (eb > 0.005) {
    if (emote === 'wave') {
      const waveOsc = Math.sin(et * 11.5);
      const sway = Math.sin(et * 5.75);

      rArmX = THREE.MathUtils.lerp(rArmX, -0.38, eb);
      rArmZ = THREE.MathUtils.lerp(rArmZ, 2.42 + waveOsc * 0.26, eb);
      rElbowX = THREE.MathUtils.lerp(rElbowX, -0.34, eb);
      rElbowZ = THREE.MathUtils.lerp(rElbowZ, -0.22 + waveOsc * 0.38, eb);

      lArmX = THREE.MathUtils.lerp(lArmX, -0.16, eb);
      lArmZ = THREE.MathUtils.lerp(lArmZ, -0.26, eb);
      lElbowX = THREE.MathUtils.lerp(lElbowX, -0.45, eb);

      bodyY = THREE.MathUtils.lerp(bodyY, bodyY + Math.abs(sway) * 0.04, eb);
      bodyRotZ = THREE.MathUtils.lerp(bodyRotZ, -0.08 + sway * 0.05, eb);
      headRotZ = THREE.MathUtils.lerp(headRotZ, -0.14 + sway * 0.08, eb);
      headRotY = THREE.MathUtils.lerp(headRotY, sway * 0.16, eb);
      headRotX = THREE.MathUtils.lerp(headRotX, -0.08, eb);
      scarfZ = THREE.MathUtils.lerp(scarfZ, -0.18 + sway * 0.15, eb);
    } else if (emote === 'dance') {
      const beat = et * 9.6;
      const half = et * 4.8;
      const stillFactor = 1 - Math.min(0.75, m * 0.75);

      lHipX = THREE.MathUtils.lerp(lHipX, -0.24 + Math.sin(beat) * 0.3, eb * stillFactor);
      rHipX = THREE.MathUtils.lerp(rHipX, -0.24 - Math.sin(beat) * 0.3, eb * stillFactor);
      lKneeX = THREE.MathUtils.lerp(lKneeX, 0.42 - Math.sin(beat) * 0.34, eb * stillFactor);
      rKneeX = THREE.MathUtils.lerp(rKneeX, 0.42 + Math.sin(beat) * 0.34, eb * stillFactor);

      lArmZ = THREE.MathUtils.lerp(lArmZ, -1.72 - Math.sin(half) * 0.72, eb);
      lArmX = THREE.MathUtils.lerp(lArmX, -0.45 + Math.cos(beat) * 0.28, eb);
      lElbowX = THREE.MathUtils.lerp(lElbowX, -0.82 - Math.sin(beat) * 0.38, eb);
      lElbowZ = THREE.MathUtils.lerp(lElbowZ, -0.18 * Math.cos(half), eb);

      rArmZ = THREE.MathUtils.lerp(rArmZ, 1.72 - Math.sin(half) * 0.72, eb);
      rArmX = THREE.MathUtils.lerp(rArmX, -0.45 - Math.cos(beat) * 0.28, eb);
      rElbowX = THREE.MathUtils.lerp(rElbowX, -0.82 + Math.sin(beat) * 0.38, eb);
      rElbowZ = THREE.MathUtils.lerp(rElbowZ, 0.18 * Math.cos(half), eb);

      bodyY = THREE.MathUtils.lerp(bodyY, Math.abs(Math.sin(beat)) * 0.12 - 0.03, eb);
      bodyRotY = THREE.MathUtils.lerp(bodyRotY, Math.sin(half) * 0.36, eb);
      bodyRotZ = THREE.MathUtils.lerp(bodyRotZ, Math.sin(half) * 0.17, eb);
      bodyRotX = THREE.MathUtils.lerp(bodyRotX, Math.cos(beat) * 0.09, eb);

      headRotX = THREE.MathUtils.lerp(headRotX, Math.sin(beat * 2) * 0.14, eb);
      headRotZ = THREE.MathUtils.lerp(headRotZ, -Math.sin(half) * 0.16, eb);
      headRotY = THREE.MathUtils.lerp(headRotY, -Math.sin(half) * 0.2, eb);

      scarfX = THREE.MathUtils.lerp(scarfX, 0.56 + Math.abs(Math.sin(beat)) * 0.36, eb);
      scarfZ = THREE.MathUtils.lerp(scarfZ, -0.18 + Math.sin(half) * 0.32, eb);
    }
  }

  rig.leftHipGroup.rotation.x = lHipX;
  rig.rightHipGroup.rotation.x = rHipX;
  rig.leftKneeGroup.rotation.x = lKneeX;
  rig.rightKneeGroup.rotation.x = rKneeX;
  // Counter-rotate feet to stay level on ground and align with terrain slopes
  rig.leftFootGroup.rotation.x = -lHipX * 0.38 - lKneeX * 0.45 + slopeTilt;
  rig.rightFootGroup.rotation.x = -rHipX * 0.38 - rKneeX * 0.45 + slopeTilt;

  rig.leftArmGroup.rotation.x = lArmX;
  rig.leftArmGroup.rotation.z = lArmZ;
  rig.leftElbowGroup.rotation.x = lElbowX;
  rig.leftElbowGroup.rotation.z = lElbowZ;

  rig.rightArmGroup.rotation.x = rArmX;
  rig.rightArmGroup.rotation.z = rArmZ;
  rig.rightElbowGroup.rotation.x = rElbowX;
  rig.rightElbowGroup.rotation.z = rElbowZ;

  const invSqXZ = 1 / Math.sqrt(Math.max(0.75, sqY));
  rig.bodyPivot.scale.set(invSqXZ, sqY, invSqXZ);
  rig.bodyPivot.position.y = bodyY;
  rig.bodyPivot.rotation.y = bodyRotY;
  rig.bodyPivot.rotation.x = bodyRotX;
  rig.bodyPivot.rotation.z = bodyRotZ;

  rig.headGroup.rotation.y = headRotY;
  rig.headGroup.rotation.x = headRotX;
  rig.headGroup.rotation.z = headRotZ;

  if (rig.scarfTail) {
    rig.scarfTail.rotation.x = scarfX;
    rig.scarfTail.rotation.z = scarfZ;
  }
  if (rig.tailGroup) {
    rig.tailGroup.rotation.y = Math.sin(elapsedTime * (4.5 + m * 6)) * (0.22 + m * 0.16);
    rig.tailGroup.rotation.x = Math.cos(elapsedTime * 3.5) * 0.08 - m * 0.14;
  }
  if (rig.ribbonGroup) {
    rig.ribbonGroup.rotation.x = rAX + Math.sin(elapsedTime * (9 + m * 4)) * 0.11;
    rig.ribbonGroup.rotation.z = Math.cos(elapsedTime * 6.5) * 0.14 - lateralTurn * 1.1;
  }
  const customAnim = rig.root.userData?.animateCustom;
  if (typeof customAnim === 'function') {
    customAnim(elapsedTime, speed);
  }
}
