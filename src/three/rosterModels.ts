import * as THREE from 'three';
import { getRosterCharacter, toRosterCharacterId } from '../data/characterRoster';
import { resolveCharacterPalette } from '../data/gameCatalog';
import {
  getHologramGridTexture,
  getProceduralMetalNormalMap,
} from './graphicsPipeline';
import type { YetiRigParts } from './yetiBuilder';
import type {
  CustomCharacterColors,
  RosterCharacterId,
  YetiColorId,
} from '../types';

let sharedContactShadowTex: THREE.CanvasTexture | null = null;
function getContactShadowTexture(): THREE.CanvasTexture {
  if (sharedContactShadowTex) return sharedContactShadowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(2, 10, 22, 0.75)');
  grad.addColorStop(1, 'rgba(2, 10, 22, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedContactShadowTex = tex;
  return tex;
}

function createBaseRigShell(accentHex: string, scale = 1): YetiRigParts {
  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 1.9),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.7,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 1.05;
  root.add(bodyPivot);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.72, 0.02);
  bodyPivot.add(headGroup);

  const leftArmGroup = new THREE.Group();
  leftArmGroup.position.set(-0.62, 0.42, 0);
  bodyPivot.add(leftArmGroup);

  const rightArmGroup = new THREE.Group();
  rightArmGroup.position.set(0.62, 0.42, 0);
  bodyPivot.add(rightArmGroup);

  const leftElbowGroup = new THREE.Group();
  leftElbowGroup.position.set(-0.08, -0.34, 0);
  leftArmGroup.add(leftElbowGroup);

  const rightElbowGroup = new THREE.Group();
  rightElbowGroup.position.set(0.08, -0.34, 0);
  rightArmGroup.add(rightElbowGroup);

  const leftHipGroup = new THREE.Group();
  leftHipGroup.position.set(-0.28, -0.45, 0);
  bodyPivot.add(leftHipGroup);

  const rightHipGroup = new THREE.Group();
  rightHipGroup.position.set(0.28, -0.45, 0);
  bodyPivot.add(rightHipGroup);

  const leftKneeGroup = new THREE.Group();
  leftKneeGroup.position.set(0, -0.32, 0);
  leftHipGroup.add(leftKneeGroup);

  const rightKneeGroup = new THREE.Group();
  rightKneeGroup.position.set(0, -0.32, 0);
  rightHipGroup.add(rightKneeGroup);

  const leftFootGroup = new THREE.Group();
  leftFootGroup.position.set(0, -0.24, 0.06);
  leftKneeGroup.add(leftFootGroup);

  const rightFootGroup = new THREE.Group();
  rightFootGroup.position.set(0, -0.24, 0.06);
  rightKneeGroup.add(rightFootGroup);

  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.18, 22, 18),
    new THREE.MeshPhysicalMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.28,
      roughness: 0.1,
      metalness: 0.1,
      clearcoat: 1,
      depthWrite: false,
    })
  );
  shieldMesh.position.y = 1.05;
  shieldMesh.visible = false;
  root.add(shieldMesh);

  const boostRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.06, 10, 36),
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.72,
    })
  );
  boostRing.rotation.x = Math.PI / 2;
  boostRing.position.y = 0.08;
  boostRing.visible = false;
  root.add(boostRing);

  return {
    root,
    bodyPivot,
    headGroup,
    leftArmGroup,
    rightArmGroup,
    leftElbowGroup,
    rightElbowGroup,
    leftHipGroup,
    rightHipGroup,
    leftKneeGroup,
    rightKneeGroup,
    leftFootGroup,
    rightFootGroup,
    shieldMesh,
    boostRing,
    throwAnim: 0,
    walkPhase: 0,
    moveBlend: 0,
    emoteBlend: 0,
    emoteTime: 0,
  };
}

function enableShadows(group: THREE.Object3D): void {
  group.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.material && !(m.material as THREE.MeshBasicMaterial).transparent) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
}

function resolveSkinTint(
  rosterId: RosterCharacterId,
  colorwayId?: YetiColorId,
  customColors?: CustomCharacterColors
) {
  const cfg = getRosterCharacter(rosterId);
  const hasCustomSkin = Boolean(colorwayId && colorwayId !== cfg.defaultColorway);
  const pal = resolveCharacterPalette(colorwayId, customColors);
  return {
    primary: customColors?.furHex || (hasCustomSkin ? pal.skinHex : cfg.colors.primaryHex),
    secondary: customColors?.outfitHex || (hasCustomSkin ? pal.chinHex : cfg.colors.secondaryHex),
    accent: customColors?.accentHex || (hasCustomSkin ? pal.accentHex : cfg.colors.accentHex),
    emissive: customColors?.accentHex || (hasCustomSkin ? pal.accentHex : cfg.colors.emissiveHex),
    skin: customColors?.skinHex || (hasCustomSkin ? pal.furHex : cfg.colors.skinHex),
  };
}

function buildWalrusRig(rig: YetiRigParts, tint: ReturnType<typeof resolveSkinTint>): void {
  const metalNormal = getProceduralMetalNormalMap();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: tint.primary,
    roughness: 0.56,
    metalness: 0.14,
    clearcoat: 0.25,
    clearcoatRoughness: 0.45,
  });
  const armorMat = new THREE.MeshPhysicalMaterial({
    color: '#0f293a',
    roughness: 0.28,
    metalness: 0.82,
    normalMap: metalNormal,
    normalScale: new THREE.Vector2(0.4, 0.4),
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: tint.secondary,
    emissive: tint.accent,
    emissiveIntensity: 0.55,
    roughness: 0.25,
    metalness: 0.6,
  });
  const tuskMat = new THREE.MeshPhysicalMaterial({
    color: '#fefce8',
    roughness: 0.24,
    clearcoat: 0.6,
  });
  const darkEyeMat = new THREE.MeshPhysicalMaterial({
    color: '#0b1120',
    roughness: 0.08,
    clearcoat: 1,
  });

  // Barrel tank torso + vault belt
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 0.5, 10, 22), bodyMat);
  torso.scale.set(1.12, 1.0, 0.96);
  rig.bodyPivot.add(torso);

  const chestVault = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.56, 0.34), armorMat);
  chestVault.position.set(0, 0.08, 0.45);
  rig.bodyPivot.add(chestVault);

  const vaultCore = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 18), trimMat);
  vaultCore.rotation.x = Math.PI / 2;
  vaultCore.position.set(0, 0.1, 0.64);
  rig.bodyPivot.add(vaultCore);

  const vaultBelt = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.1, 10, 24), armorMat);
  vaultBelt.rotation.x = Math.PI / 2;
  vaultBelt.position.set(0, -0.25, 0);
  rig.bodyPivot.add(vaultBelt);

  // Broad shoulder pauldrons
  const pauldronGeo = new THREE.SphereGeometry(0.32, 16, 12);
  [-0.72, 0.72].forEach((sx, i) => {
    const p = new THREE.Mesh(pauldronGeo, armorMat);
    p.scale.set(1.0, 0.78, 1.1);
    p.position.set(sx, 0.44, 0);
    rig.bodyPivot.add(p);
    const arm = i === 0 ? rig.leftArmGroup : rig.rightArmGroup;
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.34, 8, 14), bodyMat);
    upper.position.y = -0.18;
    arm.add(upper);
    const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 1), armorMat);
    fist.position.y = -0.2;
    (i === 0 ? rig.leftElbowGroup : rig.rightElbowGroup).add(fist);
  });

  // Legs
  [rig.leftHipGroup, rig.rightHipGroup].forEach((hip, i) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.48, 14), bodyMat);
    leg.position.y = -0.2;
    hip.add(leg);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.48), armorMat);
    boot.position.set(0, 0.04, 0.08);
    (i === 0 ? rig.leftFootGroup : rig.rightFootGroup).add(boot);
  });

  // Head + snout + tusks + teal cap
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.46, 22, 18), bodyMat);
  skull.scale.set(1.06, 0.94, 1.0);
  rig.headGroup.add(skull);

  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 14), new THREE.MeshStandardMaterial({ color: tint.skin, roughness: 0.62 }));
  snout.scale.set(1.18, 0.72, 0.85);
  snout.position.set(0, -0.06, 0.36);
  rig.headGroup.add(snout);

  // Curved tusks
  [-0.14, 0.14].forEach((tx) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(tx, -0.12, 0.44),
      new THREE.Vector3(tx * 1.15, -0.34, 0.48),
      new THREE.Vector3(tx * 0.95, -0.52, 0.42),
    ]);
    const tusk = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.055, 10, false), tuskMat);
    rig.headGroup.add(tusk);
  });

  // Eyes + storage goggles visor
  [-0.17, 0.17].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), darkEyeMat);
    eye.position.set(ex, 0.1, 0.39);
    rig.headGroup.add(eye);
  });
  const visorBand = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.24), armorMat);
  visorBand.position.set(0, 0.24, 0.26);
  rig.headGroup.add(visorBand);
  const visorLens = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 0.06), trimMat);
  visorLens.position.set(0, 0.24, 0.38);
  rig.headGroup.add(visorLens);

  const beanie = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    armorMat
  );
  beanie.position.set(0, 0.1, -0.02);
  rig.headGroup.add(beanie);

  rig.root.userData.animateCustom = (t: number) => {
    vaultCore.rotation.z = t * 1.6;
    trimMat.emissiveIntensity = 0.45 + Math.sin(t * 3.5) * 0.15;
  };
}

function buildIkaRig(rig: YetiRigParts, tint: ReturnType<typeof resolveSkinTint>): void {
  const mantleMat = new THREE.MeshPhysicalMaterial({
    color: tint.primary,
    roughness: 0.28,
    metalness: 0.2,
    clearcoat: 0.8,
    iridescence: 0.65,
    iridescenceIOR: 1.35,
  });
  const neonMat = new THREE.MeshStandardMaterial({
    color: tint.accent,
    emissive: tint.emissive,
    emissiveIntensity: 1.25,
    roughness: 0.2,
    metalness: 0.3,
  });
  const darkSuit = new THREE.MeshStandardMaterial({
    color: '#1e1b4b',
    roughness: 0.38,
    metalness: 0.55,
  });

  // Sleek tapered squid mantle & cloak torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 0.92, 18), darkSuit);
  torso.position.y = 0.05;
  rig.bodyPivot.add(torso);

  const sigRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 10, 28), neonMat);
  sigRing.rotation.x = Math.PI / 2;
  sigRing.position.y = 0.34;
  rig.bodyPivot.add(sigRing);

  // Expressive pointed squid hood head
  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.92, 20), mantleMat);
  hood.position.set(0, 0.34, -0.02);
  rig.headGroup.add(hood);
  const headBulb = new THREE.Mesh(new THREE.SphereGeometry(0.38, 20, 16), mantleMat);
  headBulb.scale.set(1.06, 0.92, 1.0);
  rig.headGroup.add(headBulb);

  [-0.24, 0.24].forEach((fx) => {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.45, 6), mantleMat);
    fin.rotation.z = fx < 0 ? Math.PI * 0.42 : -Math.PI * 0.42;
    fin.position.set(fx * 1.45, 0.32, 0);
    rig.headGroup.add(fin);
  });

  // Glowing neon mask eyes
  const mask = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.14), darkSuit);
  mask.position.set(0, 0.04, 0.34);
  rig.headGroup.add(mask);
  [-0.14, 0.14].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), neonMat);
    eye.scale.set(1.2, 0.72, 0.6);
    eye.position.set(ex, 0.04, 0.42);
    rig.headGroup.add(eye);
  });

  // Agile tentacle arms & trailing tentacles
  const tentacles: THREE.Group[] = [];
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const tGroup = new THREE.Group();
    tGroup.position.set(Math.cos(ang) * 0.28, -0.32, Math.sin(ang) * 0.22);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(Math.cos(ang) * 0.14, -0.32, Math.sin(ang) * 0.14),
      new THREE.Vector3(Math.cos(ang) * 0.26, -0.62, Math.sin(ang) * 0.22),
    ]);
    const tent = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.065, 8, false), i % 2 === 0 ? mantleMat : neonMat);
    tGroup.add(tent);
    rig.bodyPivot.add(tGroup);
    tentacles.push(tGroup);
  }

  [rig.leftArmGroup, rig.rightArmGroup].forEach((arm, idx) => {
    const s = idx === 0 ? -1 : 1;
    const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.42, 8, 12), mantleMat);
    limb.position.set(s * 0.04, -0.18, 0.04);
    arm.add(limb);
    const blade = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), neonMat);
    blade.scale.set(0.6, 1.8, 0.6);
    blade.position.y = -0.18;
    (idx === 0 ? rig.leftElbowGroup : rig.rightElbowGroup).add(blade);
  });

  rig.root.userData.animateCustom = (t: number) => {
    sigRing.rotation.z = t * 2.2;
    tentacles.forEach((tg, i) => {
      tg.rotation.x = Math.sin(t * 4.2 + i * 0.9) * 0.22;
      tg.rotation.z = Math.cos(t * 3.8 + i * 1.1) * 0.18;
    });
  };
}

function buildSuiDropletRig(rig: YetiRigParts, tint: ReturnType<typeof resolveSkinTint>): void {
  const dropMat = new THREE.MeshPhysicalMaterial({
    color: tint.primary,
    emissive: tint.accent,
    emissiveIntensity: 0.22,
    roughness: 0.08,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    iridescence: 0.45,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: tint.secondary,
    emissive: tint.emissive,
    emissiveIntensity: 0.95,
    roughness: 0.1,
  });
  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: '#082f49',
    roughness: 0.05,
    clearcoat: 1,
  });

  // Lathe silhouette for classic smooth water droplet
  const pts = [
    new THREE.Vector2(0.01, -0.62),
    new THREE.Vector2(0.45, -0.52),
    new THREE.Vector2(0.64, -0.22),
    new THREE.Vector2(0.58, 0.16),
    new THREE.Vector2(0.42, 0.56),
    new THREE.Vector2(0.22, 0.92),
    new THREE.Vector2(0.02, 1.18),
  ];
  const dropBody = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), dropMat);
  dropBody.position.y = 0.05;
  rig.bodyPivot.add(dropBody);

  // Inner floating droplet core
  const innerCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 1), coreMat);
  innerCore.position.set(0, 0.08, 0);
  rig.bodyPivot.add(innerCore);

  // Orbiting hydro ripple halo
  const rippleHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.76, 0.032, 10, 36),
    new THREE.MeshBasicMaterial({ color: tint.secondary, transparent: true, opacity: 0.85 })
  );
  rippleHalo.rotation.x = Math.PI / 2;
  rippleHalo.position.y = -0.35;
  rig.bodyPivot.add(rippleHalo);

  // Expressive glossy eyes & smile on body face
  [-0.2, 0.2].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 12), eyeMat);
    eye.scale.set(0.85, 1.2, 0.7);
    eye.position.set(ex, 0.12, 0.55);
    rig.bodyPivot.add(eye);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    glint.position.set(ex + 0.025, 0.16, 0.6);
    rig.bodyPivot.add(glint);
  });

  // Floating aqua hands & boots
  [rig.leftArmGroup, rig.rightArmGroup].forEach((arm, idx) => {
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), coreMat);
    hand.position.set(idx === 0 ? -0.14 : 0.14, -0.22, 0.1);
    arm.add(hand);
  });
  [rig.leftFootGroup, rig.rightFootGroup].forEach((ft) => {
    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), coreMat);
    shoe.scale.set(1.0, 0.65, 1.35);
    shoe.position.set(0, 0.05, 0.06);
    ft.add(shoe);
  });

  rig.root.userData.animateCustom = (t: number) => {
    rippleHalo.position.y = -0.36 + Math.sin(t * 4) * 0.08;
    rippleHalo.scale.setScalar(1 + Math.sin(t * 3) * 0.07);
    innerCore.rotation.y = t * 1.8;
    dropBody.position.y = 0.05 + Math.sin(t * 3.4) * 0.06;
  };
}

function buildScallopRig(rig: YetiRigParts, tint: ReturnType<typeof resolveSkinTint>): void {
  const pearlMat = new THREE.MeshPhysicalMaterial({
    color: tint.primary,
    roughness: 0.18,
    metalness: 0.18,
    clearcoat: 0.95,
    iridescence: 0.75,
    iridescenceIOR: 1.42,
  });
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: tint.accent,
    roughness: 0.2,
    metalness: 0.9,
  });
  const tealMat = new THREE.MeshStandardMaterial({
    color: tint.secondary,
    emissive: tint.secondary,
    emissiveIntensity: 0.22,
    roughness: 0.35,
    metalness: 0.3,
  });

  // Central pearl guardian body
  const coreBody = new THREE.Mesh(new THREE.SphereGeometry(0.46, 22, 18), tealMat);
  coreBody.position.y = 0.02;
  rig.bodyPivot.add(coreBody);

  // Scalloped ribbed shell back fan (7 overlapping plates)
  const fanGroup = new THREE.Group();
  fanGroup.position.set(0, 0.25, -0.32);
  for (let i = -3; i <= 3; i++) {
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.08, 1.15, 10), i % 2 === 0 ? pearlMat : goldMat);
    rib.rotation.z = i * 0.26;
    rib.position.set(i * 0.18, Math.abs(i) * -0.05 + 0.12, -Math.abs(i) * 0.04);
    fanGroup.add(rib);
  }
  rig.bodyPivot.add(fanGroup);

  // Front shield crest
  const chestPearl = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 16), goldMat);
  chestPearl.position.set(0, 0.05, 0.42);
  rig.bodyPivot.add(chestPearl);

  // Crown helmet + visor eyes
  const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.42, 18), pearlMat);
  helm.position.y = 0.08;
  rig.headGroup.add(helm);
  const brow = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.05, 10, 22, Math.PI), goldMat);
  brow.position.set(0, 0.1, 0.06);
  rig.headGroup.add(brow);
  [-0.14, 0.14].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), new THREE.MeshBasicMaterial({ color: tint.emissive }));
    eye.position.set(ex, 0.02, 0.36);
    rig.headGroup.add(eye);
  });

  // Heavy shield arms & boots
  [rig.leftArmGroup, rig.rightArmGroup].forEach((arm, idx) => {
    const s = idx === 0 ? -1 : 1;
    const armMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.34, 8, 12), tealMat);
    armMesh.position.y = -0.18;
    arm.add(armMesh);
    const buckler = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 14), idx === 0 ? pearlMat : goldMat);
    buckler.rotation.z = Math.PI / 2;
    buckler.position.set(s * 0.18, -0.12, 0.12);
    (idx === 0 ? rig.leftElbowGroup : rig.rightElbowGroup).add(buckler);
  });
  [rig.leftFootGroup, rig.rightFootGroup].forEach((ft) => {
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.42), goldMat);
    boot.position.set(0, 0.05, 0.06);
    ft.add(boot);
  });

  rig.root.userData.animateCustom = (t: number) => {
    fanGroup.rotation.x = Math.sin(t * 2.4) * 0.08;
    chestPearl.scale.setScalar(1 + Math.sin(t * 4) * 0.06);
  };
}

function buildCetusRig(rig: YetiRigParts, tint: ReturnType<typeof resolveSkinTint>): void {
  const whaleMat = new THREE.MeshPhysicalMaterial({
    color: tint.primary,
    roughness: 0.26,
    metalness: 0.28,
    clearcoat: 0.85,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: '#e0f2fe',
    roughness: 0.45,
    metalness: 0.1,
  });
  const finGlowMat = new THREE.MeshStandardMaterial({
    color: tint.accent,
    emissive: tint.emissive,
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.35,
  });

  // Broad muscular whale torso
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.68, 24, 20), whaleMat);
  body.scale.set(1.08, 1.12, 1.18);
  rig.bodyPivot.add(body);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.56, 20, 16), bellyMat);
  belly.scale.set(0.9, 0.95, 0.72);
  belly.position.set(0, -0.06, 0.38);
  rig.bodyPivot.add(belly);

  // Dorsal crest + liquidity core vents
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.65, 8), finGlowMat);
  dorsal.rotation.x = -0.5;
  dorsal.position.set(0, 0.72, -0.25);
  rig.bodyPivot.add(dorsal);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, -0.22, -0.68);
  const tailStem = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.72, 12), whaleMat);
  tailStem.rotation.x = -Math.PI * 0.56;
  tailStem.position.z = -0.32;
  tailPivot.add(tailStem);
  const flukeL = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.26), finGlowMat);
  flukeL.position.set(-0.24, -0.05, -0.66);
  flukeL.rotation.y = 0.25;
  const flukeR = flukeL.clone();
  flukeR.position.x = 0.24;
  flukeR.rotation.y = -0.25;
  tailPivot.add(flukeL, flukeR);
  rig.bodyPivot.add(tailPivot);

  // Wide whale head & glowing jawline
  const brow = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 16), whaleMat);
  brow.scale.set(1.22, 0.78, 1.05);
  rig.headGroup.add(brow);
  [-0.3, 0.3].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), finGlowMat);
    eye.position.set(ex, 0.04, 0.38);
    rig.headGroup.add(eye);
  });

  // Heavy pectoral flipper arms
  [rig.leftArmGroup, rig.rightArmGroup].forEach((arm, idx) => {
    const s = idx === 0 ? -1 : 1;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.76, 0.42), whaleMat);
    fin.rotation.z = s * -0.28;
    fin.position.set(s * 0.14, -0.22, 0.04);
    arm.add(fin);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.44), finGlowMat);
    tip.position.set(s * 0.18, -0.24, 0.08);
    (idx === 0 ? rig.leftElbowGroup : rig.rightElbowGroup).add(tip);
  });

  [rig.leftFootGroup, rig.rightFootGroup].forEach((ft) => {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.46), whaleMat);
    foot.position.set(0, 0.05, 0.08);
    ft.add(foot);
  });

  rig.root.userData.animateCustom = (t: number) => {
    tailPivot.rotation.y = Math.sin(t * 4.5) * 0.28;
  };
}

function buildBlubRig(rig: YetiRigParts, tint: ReturnType<typeof resolveSkinTint>): void {
  const fishMat = new THREE.MeshPhysicalMaterial({
    color: tint.primary,
    roughness: 0.25,
    metalness: 0.08,
    clearcoat: 0.9,
  });
  const finMat = new THREE.MeshStandardMaterial({
    color: tint.secondary,
    emissive: tint.emissive,
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });
  const eyeWhite = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.1 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });

  // Plump comedic fish torso
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.56, 22, 18), fishMat);
  body.scale.set(0.95, 1.02, 1.18);
  rig.bodyPivot.add(body);

  // Oversized goofy fish eyes
  [-0.24, 0.24].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 14), eyeWhite);
    eye.position.set(ex, 0.18, 0.44);
    rig.bodyPivot.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), pupilMat);
    pupil.position.set(ex * 1.05, 0.18, 0.59);
    rig.bodyPivot.add(pupil);
  });

  // Pouty bubble lips
  const lips = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.048, 10, 20), new THREE.MeshStandardMaterial({ color: tint.accent, roughness: 0.35 }));
  lips.position.set(0, -0.06, 0.62);
  rig.bodyPivot.add(lips);

  // Mohawk dorsal fin + energetic tail fin
  const mohawk = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.52, 6), finMat);
  mohawk.position.set(0, 0.66, 0);
  rig.bodyPivot.add(mohawk);

  const tailFin = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.52, 4), finMat);
  tailFin.rotation.x = Math.PI / 2;
  tailFin.scale.set(0.25, 1.0, 1.25);
  tailFin.position.set(0, 0, -0.78);
  rig.bodyPivot.add(tailFin);

  // Floating decorative bubbles
  const bubbles: THREE.Mesh[] = [];
  const bubMat = new THREE.MeshPhysicalMaterial({
    color: '#e0f2fe',
    transparent: true,
    opacity: 0.55,
    roughness: 0.04,
    clearcoat: 1,
    iridescence: 1,
  });
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.08 + i * 0.025, 12, 10), bubMat);
    b.position.set((i - 1) * 0.35, 0.72 + i * 0.18, 0.3);
    rig.bodyPivot.add(b);
    bubbles.push(b);
  }

  [rig.leftArmGroup, rig.rightArmGroup].forEach((arm, idx) => {
    const s = idx === 0 ? -1 : 1;
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.3), finMat);
    flap.rotation.z = s * -0.5;
    flap.position.set(s * 0.06, -0.1, 0);
    arm.add(flap);
  });
  [rig.leftFootGroup, rig.rightFootGroup].forEach((ft) => {
    const flipper = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.38), finMat);
    flipper.position.set(0, 0.05, 0.08);
    ft.add(flipper);
  });

  rig.root.userData.animateCustom = (t: number) => {
    tailFin.rotation.y = Math.sin(t * 11) * 0.42;
    bubbles.forEach((b, i) => {
      b.position.y = 0.65 + ((t * 0.8 + i * 0.35) % 0.8);
    });
  };
}

function buildNodeXRobotRig(rig: YetiRigParts, tint: ReturnType<typeof resolveSkinTint>): void {
  const metalNormal = getProceduralMetalNormalMap();
  const holoTex = getHologramGridTexture(tint.accent);

  const titaniumMat = new THREE.MeshPhysicalMaterial({
    color: tint.secondary,
    metalness: 0.92,
    roughness: 0.18,
    clearcoat: 0.65,
    normalMap: metalNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: tint.primary,
    metalness: 0.82,
    roughness: 0.32,
    normalMap: metalNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
  });
  const darkJointMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    metalness: 0.65,
    roughness: 0.52,
  });
  const emissiveMat = new THREE.MeshStandardMaterial({
    color: tint.accent,
    emissive: tint.emissive,
    emissiveIntensity: 2.1,
    roughness: 0.12,
    metalness: 0.1,
  });
  const holoMat = new THREE.MeshBasicMaterial({
    map: holoTex,
    color: tint.accent,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Tapered armored torso with articulated waist hydraulic spine
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.72, 0.56), titaniumMat);
  chest.position.y = 0.24;
  rig.bodyPivot.add(chest);

  const chestBevel = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.42, 0.24, 6), chassisMat);
  chestBevel.position.set(0, 0.56, 0);
  rig.bodyPivot.add(chestBevel);

  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.42, 12), darkJointMat);
  spine.position.y = -0.22;
  rig.bodyPivot.add(spine);

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.44), titaniumMat);
  pelvis.position.y = -0.4;
  rig.bodyPivot.add(pelvis);

  // Glowing reactor core + energy strips
  const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.04, 10, 24), emissiveMat);
  coreRing.position.set(0, 0.24, 0.31);
  rig.bodyPivot.add(coreRing);

  const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), emissiveMat);
  coreGem.position.set(0, 0.24, 0.32);
  rig.bodyPivot.add(coreGem);

  [-0.36, 0.36].forEach((sx) => {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.48, 0.04), emissiveMat);
    strip.position.set(sx, 0.24, 0.29);
    rig.bodyPivot.add(strip);
  });

  // Back holographic validator halo & shoulder wing fins
  const holoRing = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.025, 8, 48), emissiveMat);
  holoRing.position.set(0, 0.42, -0.36);
  rig.bodyPivot.add(holoRing);

  const holoPanel = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.78, 32), holoMat);
  holoPanel.position.set(0, 0.42, -0.37);
  rig.bodyPivot.add(holoPanel);

  // Sleek angular sci-fi helmet with emissive visor
  const headBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.5), titaniumMat);
  headBase.position.y = 0.14;
  rig.headGroup.add(headBase);

  const headCrest = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.58), chassisMat);
  headCrest.position.set(0, 0.36, -0.02);
  rig.headGroup.add(headCrest);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.08), emissiveMat);
  visor.position.set(0, 0.16, 0.25);
  rig.headGroup.add(visor);

  [-0.26, 0.26].forEach((ax) => {
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 0.44, 8), titaniumMat);
    ant.position.set(ax, 0.36, -0.08);
    ant.rotation.x = -0.2;
    rig.headGroup.add(ant);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), emissiveMat);
    tip.position.set(ax, 0.58, -0.12);
    rig.headGroup.add(tip);
  });

  // Articulated shoulders, elbows, forearms, knees & armored boots
  [
    { arm: rig.leftArmGroup, elbow: rig.leftElbowGroup, s: -1 },
    { arm: rig.rightArmGroup, elbow: rig.rightElbowGroup, s: 1 },
  ].forEach(({ arm, elbow, s }) => {
    const shBall = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), darkJointMat);
    arm.add(shBall);
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.36), titaniumMat);
    pauldron.position.set(s * 0.06, 0.12, 0);
    pauldron.rotation.z = s * -0.18;
    arm.add(pauldron);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 0.2), chassisMat);
    upper.position.y = -0.18;
    arm.add(upper);

    const eJoint = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), darkJointMat);
    elbow.add(eJoint);
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.36, 0.24), titaniumMat);
    forearm.position.y = -0.18;
    elbow.add(forearm);
    const emitter = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.12), emissiveMat);
    emitter.position.set(0, -0.36, 0.08);
    elbow.add(emitter);
  });

  [
    { hip: rig.leftHipGroup, knee: rig.leftKneeGroup, foot: rig.leftFootGroup },
    { hip: rig.rightHipGroup, knee: rig.rightKneeGroup, foot: rig.rightFootGroup },
  ].forEach(({ hip, knee, foot }) => {
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.24), titaniumMat);
    thigh.position.y = -0.16;
    hip.add(thigh);
    const kBall = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), darkJointMat);
    knee.add(kBall);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.24), chassisMat);
    shin.position.y = -0.14;
    knee.add(shin);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.15, 0.42), titaniumMat);
    boot.position.set(0, 0.04, 0.08);
    foot.add(boot);
    const soleGlow = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.36), emissiveMat);
    soleGlow.position.set(0, -0.02, 0.08);
    foot.add(soleGlow);
  });

  rig.root.userData.animateCustom = (t: number) => {
    holoRing.rotation.z = t * 1.1;
    holoPanel.rotation.z = -t * 0.7;
    coreGem.rotation.y = t * 2.8;
    coreGem.rotation.x = Math.sin(t * 2) * 0.4;
    emissiveMat.emissiveIntensity = 1.85 + Math.sin(t * 4.5) * 0.35;
  };
}

export function isCustomRosterModel(characterId?: string): boolean {
  const rid = toRosterCharacterId(characterId);
  return rid !== 'lofi_yeti';
}

export function buildRosterModelRig(options: {
  characterId: string;
  colorwayId?: YetiColorId;
  customColors?: CustomCharacterColors;
  scale?: number;
}): YetiRigParts {
  const rid = toRosterCharacterId(options.characterId);
  const tint = resolveSkinTint(rid, options.colorwayId, options.customColors);
  const rig = createBaseRigShell(tint.accent, options.scale ?? 1);

  switch (rid) {
    case 'walrus':
      buildWalrusRig(rig, tint);
      break;
    case 'ika':
      buildIkaRig(rig, tint);
      break;
    case 'sui_droplet':
      buildSuiDropletRig(rig, tint);
      break;
    case 'scallop':
      buildScallopRig(rig, tint);
      break;
    case 'cetus':
      buildCetusRig(rig, tint);
      break;
    case 'blub':
      buildBlubRig(rig, tint);
      break;
    case 'node_x':
      buildNodeXRobotRig(rig, tint);
      break;
    default:
      break;
  }

  enableShadows(rig.root);
  return rig;
}

// Lightweight lazy cache for previewing/pre-warming roster models
const lazyModelPromises = new Map<RosterCharacterId, Promise<void>>();
export function preloadRosterModel(characterId: RosterCharacterId): Promise<void> {
  const existing = lazyModelPromises.get(characterId);
  if (existing) return existing;
  const p = Promise.resolve().then(() => {
    // Textures & shader assets are generated lazily on first build for fast mobile startup
    if (characterId === 'node_x' || characterId === 'walrus') {
      getProceduralMetalNormalMap();
    }
    if (characterId === 'node_x') {
      getHologramGridTexture('#22d3ee');
    }
  });
  lazyModelPromises.set(characterId, p);
  return p;
}
