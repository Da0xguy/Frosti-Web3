import * as THREE from 'three';
import { GAME_FEEL } from '../three/gameFeel';

export type CrowdAnimState = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
// 0=idle, 1=cheer, 2=wave, 3=jump, 4=clap, 5=flag_wave, 6=celebrate, 7=gasp_duck

export type CrowdEventKind = 'start' | 'overtake' | 'big_jump' | 'crash' | 'finish';

export interface CrowdAnchor {
  position: THREE.Vector3;
  lookAt: THREE.Vector3;
  animState: CrowdAnimState;
  phase: number;
  speed?: number; // randomized animation speed multiplier
  scale?: number; // slight individual height/build variation
  colorIndex: number;
  hatIndex?: number;
  scarfIndex?: number;
  skinIndex?: number;
  prop?: 'none' | 'flag' | 'torch';
  nearFire?: boolean;
}

export interface CrowdUpdateOptions {
  cameraPos?: THREE.Vector3;
  extraFocusPositions?: THREE.Vector3[];
  scaleOverride?: number;
}

export interface CrowdTelemetry {
  proximity: number; // 0..1 loudness based on distance to nearest crowd
  excitement: number; // 0..1 overall cheer energy
  pan: number; // -1..1 stereo pan toward nearest crowd cluster
  nearCount: number;
  midCount: number;
  farCount: number;
}

export interface CrowdSystem {
  group: THREE.Group;
  count: number;
  fireClusters: THREE.Vector3[];
  triggerEvent: (kind: CrowdEventKind, origin: THREE.Vector3, radius?: number, intensity?: number) => void;
  update: (
    time: number,
    playerPos: THREE.Vector3,
    celebrateAll: boolean,
    playerSpeed?: number,
    options?: CrowdUpdateOptions
  ) => number; // returns crowd proximity 0..1 (backwards compatible)
  getTelemetry: () => CrowdTelemetry;
  dispose: () => void;
}

const PARKA_COLORS = [
  '#e11d48', '#f59e0b', '#0ea5e9', '#10b981', '#a855f7',
  '#f97316', '#38bdf8', '#eab308', '#ec4899', '#cbd5e1',
  '#2563eb', '#14b8a6', '#dc2626', '#65a30d', '#6366f1',
];

const HAT_COLORS = [
  '#f8fafc', '#1e293b', '#ef4444', '#facc15', '#38bdf8',
  '#a855f7', '#fb923c', '#10b981', '#ec4899', '#94a3b8',
];

const SCARF_COLORS = [
  '#fde047', '#38bdf8', '#fb7185', '#34d399', '#f8fafc',
  '#c084fc', '#fb923c', '#22d3ee',
];

const SKIN_COLORS = [
  '#fde6c4', '#f3c69f', '#e0ac69', '#c68642', '#8d5524', '#ffe0bd',
];

const FLAG_COLORS = [
  '#f43f5e', '#38bdf8', '#facc15', '#34d399', '#a855f7', '#fb923c',
];

// Reusable math scratch objects (zero GC per frame)
const _dummy = new THREE.Object3D();
const _tmpVec = new THREE.Vector3();
const _tmpCamForward = new THREE.Vector3();
const _tmpCamRight = new THREE.Vector3();

function seededRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Instanced cheering spectator crowd with parka/hat/scarf/skin/flag/torch variants,
 * 8 animation states (idle, cheer, wave, jump, clap, flag_wave, celebrate, gasp_duck),
 * head tracking toward the player, rival pass reactions, crash gasp/duck waves,
 * and 3-tier distance LOD (near articulated, mid simple bob, far static).
 */
export function buildInstancedCrowd(
  anchors: CrowdAnchor[],
  maxCount: number,
  options?: { scale?: number; isMobile?: boolean; castShadows?: boolean }
): CrowdSystem {
  const used = anchors.slice(0, maxCount);
  const count = used.length;
  const group = new THREE.Group();
  const baseScale = options?.scale ?? GAME_FEEL.visuals.crowdScale;
  const allowShadows = Boolean(options?.castShadows && !options?.isMobile);

  // Per-instance stable traits so no two neighbors look identical
  const traits = used.map((a, i) => {
    const r1 = seededRand(i * 1.13 + a.phase);
    const r2 = seededRand(i * 2.71 + a.colorIndex);
    const r3 = seededRand(i * 3.89 + i * 0.17);
    const prop: 'none' | 'flag' | 'torch' =
      a.prop ??
      (a.nearFire && r1 < 0.28
        ? 'torch'
        : (a.animState === 5 || r2 < 0.16)
        ? 'flag'
        : 'none');
    const animState: CrowdAnimState = prop === 'flag' ? 5 : a.animState;
    return {
      animState,
      speed: a.speed ?? 0.8 + r1 * 0.5,
      scale: (a.scale ?? 0.88 + r2 * 0.24) * baseScale,
      skinIndex: a.skinIndex ?? Math.floor(r3 * SKIN_COLORS.length),
      hatIndex: a.hatIndex ?? Math.floor(r1 * HAT_COLORS.length),
      scarfIndex: a.scarfIndex ?? Math.floor(r2 * SCARF_COLORS.length),
      hasHat: r3 > 0.14,
      hasScarf: r2 > 0.2,
      prop,
      baseYaw: Math.atan2(a.lookAt.x - a.position.x, a.lookAt.z - a.position.z),
      headYaw: Math.atan2(a.lookAt.x - a.position.x, a.lookAt.z - a.position.z),
      excitement: 0,
      gaspUntil: 0,
      wildUntil: 0,
      lodTier: 0 as 0 | 1 | 2,
      farBaked: false,
    };
  });

  // Partition prop subsets for minimal instanced draw calls
  const flagIndices: number[] = [];
  const torchIndices: number[] = [];
  for (let i = 0; i < count; i++) {
    if (traits[i].prop === 'flag') flagIndices.push(i);
    else if (traits[i].prop === 'torch') torchIndices.push(i);
  }

  // Geometries
  const torsoGeo = new THREE.CapsuleGeometry(0.28, 0.56, 4, 7);
  const headGeo = new THREE.SphereGeometry(0.2, 7, 7);
  const hatGeo = new THREE.ConeGeometry(0.22, 0.28, 7);
  const scarfGeo = new THREE.TorusGeometry(0.22, 0.06, 5, 8);
  scarfGeo.rotateX(Math.PI / 2);
  const armGeo = new THREE.BoxGeometry(0.11, 0.5, 0.11);
  armGeo.translate(0, 0.22, 0);

  const flagPoleGeo = new THREE.CylinderGeometry(0.025, 0.028, 1.35, 5);
  flagPoleGeo.translate(0, 0.68, 0);
  const flagClothGeo = new THREE.PlaneGeometry(0.62, 0.38);
  flagClothGeo.translate(0.32, 1.15, 0);

  const torchStickGeo = new THREE.CylinderGeometry(0.032, 0.026, 0.72, 5);
  torchStickGeo.translate(0, 0.36, 0);
  const torchFlameGeo = new THREE.ConeGeometry(0.11, 0.26, 6);
  torchFlameGeo.translate(0, 0.82, 0);

  // Materials
  const torsoMat = new THREE.MeshStandardMaterial({ roughness: 0.84, metalness: 0.04 });
  const headMat = new THREE.MeshStandardMaterial({ roughness: 0.74, metalness: 0.02 });
  const hatMat = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0.02 });
  const scarfMat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0.02 });
  const armMat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.04 });
  const poleMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.5, metalness: 0.3 });
  const flagClothMat = new THREE.MeshStandardMaterial({
    roughness: 0.68,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const torchStickMat = new THREE.MeshStandardMaterial({ color: '#5c3a21', roughness: 0.9 });
  const torchFlameMat = new THREE.MeshBasicMaterial({ color: '#fb923c' });

  const safeCount = Math.max(1, count);
  const torsos = new THREE.InstancedMesh(torsoGeo, torsoMat, safeCount);
  const heads = new THREE.InstancedMesh(headGeo, headMat, safeCount);
  const hats = new THREE.InstancedMesh(hatGeo, hatMat, safeCount);
  const scarves = new THREE.InstancedMesh(scarfGeo, scarfMat, safeCount);
  const leftArms = new THREE.InstancedMesh(armGeo, armMat, safeCount);
  const rightArms = new THREE.InstancedMesh(armGeo, armMat, safeCount);

  const dynamicMeshes = [torsos, heads, hats, scarves, leftArms, rightArms];
  for (const m of dynamicMeshes) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = count;
    m.castShadow = allowShadows;
    m.receiveShadow = false;
    m.frustumCulled = false;
  }

  let flagPoles: THREE.InstancedMesh | null = null;
  let flagCloths: THREE.InstancedMesh | null = null;
  if (flagIndices.length > 0) {
    flagPoles = new THREE.InstancedMesh(flagPoleGeo, poleMat, flagIndices.length);
    flagCloths = new THREE.InstancedMesh(flagClothGeo, flagClothMat, flagIndices.length);
    flagPoles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    flagCloths.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    flagPoles.frustumCulled = false;
    flagCloths.frustumCulled = false;
    group.add(flagPoles, flagCloths);
  }

  let torchSticks: THREE.InstancedMesh | null = null;
  let torchFlames: THREE.InstancedMesh | null = null;
  if (torchIndices.length > 0) {
    torchSticks = new THREE.InstancedMesh(torchStickGeo, torchStickMat, torchIndices.length);
    torchFlames = new THREE.InstancedMesh(torchFlameGeo, torchFlameMat, torchIndices.length);
    torchSticks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    torchFlames.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    torchSticks.frustumCulled = false;
    torchFlames.frustumCulled = false;
    group.add(torchSticks, torchFlames);
  }

  // Assign varied colors per instance
  const col = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const tInfo = traits[i];
    col.set(PARKA_COLORS[used[i].colorIndex % PARKA_COLORS.length]);
    torsos.setColorAt(i, col);
    leftArms.setColorAt(i, col);
    rightArms.setColorAt(i, col);

    col.set(SKIN_COLORS[tInfo.skinIndex % SKIN_COLORS.length]);
    heads.setColorAt(i, col);

    col.set(HAT_COLORS[tInfo.hatIndex % HAT_COLORS.length]);
    hats.setColorAt(i, col);

    col.set(SCARF_COLORS[tInfo.scarfIndex % SCARF_COLORS.length]);
    scarves.setColorAt(i, col);
  }
  for (let fi = 0; fi < flagIndices.length; fi++) {
    if (!flagCloths) break;
    col.set(FLAG_COLORS[(flagIndices[fi] + used[flagIndices[fi]].colorIndex) % FLAG_COLORS.length]);
    flagCloths.setColorAt(fi, col);
  }
  for (const m of dynamicMeshes) {
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
  if (flagCloths?.instanceColor) flagCloths.instanceColor.needsUpdate = true;

  group.add(torsos, heads, hats, scarves, leftArms, rightArms);

  // Breath steam puffs for fire-lit spectators
  const fireAnchors = used.filter((a) => a.nearFire);
  const fireClusters = fireAnchors.map((a) => a.position.clone());
  const steamCount = Math.min(options?.isMobile ? 20 : 48, fireAnchors.length * 2);
  let steamPoints: THREE.Points | null = null;
  let steamBase: Float32Array | null = null;
  if (steamCount > 0) {
    steamBase = new Float32Array(steamCount * 3);
    const pos = new Float32Array(steamCount * 3);
    for (let i = 0; i < steamCount; i++) {
      const a = fireAnchors[i % fireAnchors.length];
      steamBase[i * 3] = a.position.x + (Math.random() - 0.5) * 0.4;
      steamBase[i * 3 + 1] = a.position.y + 1.48 * baseScale * 0.72;
      steamBase[i * 3 + 2] = a.position.z + (Math.random() - 0.5) * 0.4;
      pos[i * 3] = steamBase[i * 3];
      pos[i * 3 + 1] = steamBase[i * 3 + 1];
      pos[i * 3 + 2] = steamBase[i * 3 + 2];
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const steamSprite = makeRadialSpriteTexture();
    steamPoints = new THREE.Points(
      sGeo,
      new THREE.PointsMaterial({
        map: steamSprite,
        color: '#e2e8f0',
        size: 0.52,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    );
    group.add(steamPoints);
  }

  // Flag & torch lookup tables for O(1) index access in update
  const flagSlotByNpc = new Int32Array(count).fill(-1);
  flagIndices.forEach((npcIdx, slot) => {
    flagSlotByNpc[npcIdx] = slot;
  });
  const torchSlotByNpc = new Int32Array(count).fill(-1);
  torchIndices.forEach((npcIdx, slot) => {
    torchSlotByNpc[npcIdx] = slot;
  });

  // Event state
  let lastTime = 0;
  let globalWildUntil = 0;
  let telemetry: CrowdTelemetry = {
    proximity: 0,
    excitement: 0,
    pan: 0,
    nearCount: 0,
    midCount: 0,
    farCount: 0,
  };

  const nearDist = options?.isMobile
    ? GAME_FEEL.visuals.crowdLodNearDist * 0.78
    : GAME_FEEL.visuals.crowdLodNearDist;
  const midDist = options?.isMobile
    ? GAME_FEEL.visuals.crowdLodMidDist * 0.78
    : GAME_FEEL.visuals.crowdLodMidDist;

  // Map angle difference to [-PI, PI]
  const wrapAngle = (a: number) => {
    let r = a;
    while (r > Math.PI) r -= Math.PI * 2;
    while (r < -Math.PI) r += Math.PI * 2;
    return r;
  };

  const writePose = (
    i: number,
    a: CrowdAnchor,
    tr: (typeof traits)[number],
    sc: number,
    yaw: number,
    headYaw: number,
    headPitch: number,
    bodyTiltZ: number,
    bodyTiltX: number,
    bounce: number,
    crouch: number,
    waveL: number,
    waveR: number,
    flagFlutter: number,
    torchScale: number
  ) => {
    const bodyY = a.position.y + (0.62 - crouch * 0.24) * sc + bounce;
    _dummy.position.set(a.position.x, bodyY, a.position.z);
    _dummy.rotation.set(bodyTiltX, yaw, bodyTiltZ);
    _dummy.scale.set(sc * (1 + crouch * 0.08), sc * (1 - crouch * 0.16), sc);
    _dummy.updateMatrix();
    torsos.setMatrixAt(i, _dummy.matrix);

    const headY = a.position.y + (1.24 - crouch * 0.34) * sc + bounce;
    _dummy.position.set(a.position.x, headY, a.position.z);
    _dummy.rotation.set(headPitch + bodyTiltX * 0.5, headYaw, 0);
    _dummy.scale.setScalar(sc);
    _dummy.updateMatrix();
    heads.setMatrixAt(i, _dummy.matrix);

    if (tr.hasHat) {
      _dummy.position.set(a.position.x, headY + 0.26 * sc, a.position.z);
      _dummy.rotation.set(headPitch + bodyTiltX * 0.5, headYaw, 0);
      _dummy.scale.setScalar(sc);
    } else {
      _dummy.position.set(0, -9999, 0);
      _dummy.scale.setScalar(0.0001);
    }
    _dummy.updateMatrix();
    hats.setMatrixAt(i, _dummy.matrix);

    if (tr.hasScarf) {
      _dummy.position.set(a.position.x, headY - 0.19 * sc, a.position.z);
      _dummy.rotation.set(bodyTiltX * 0.5, yaw, bodyTiltZ * 0.4);
      _dummy.scale.setScalar(sc);
    } else {
      _dummy.position.set(0, -9999, 0);
      _dummy.scale.setScalar(0.0001);
    }
    _dummy.updateMatrix();
    scarves.setMatrixAt(i, _dummy.matrix);

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const shoulderX = 0.34 * sc;
    const shoulderY = (0.9 - crouch * 0.28) * sc;

    const lx = a.position.x - cosY * shoulderX;
    const lz = a.position.z + sinY * shoulderX;
    const rx = a.position.x + cosY * shoulderX;
    const rz = a.position.z - sinY * shoulderX;

    _dummy.position.set(lx, a.position.y + shoulderY + bounce, lz);
    _dummy.rotation.set(bodyTiltX * 0.4, yaw, waveL);
    _dummy.scale.setScalar(sc);
    _dummy.updateMatrix();
    leftArms.setMatrixAt(i, _dummy.matrix);

    _dummy.position.set(rx, a.position.y + shoulderY + bounce, rz);
    _dummy.rotation.set(bodyTiltX * 0.4, yaw, waveR);
    _dummy.scale.setScalar(sc);
    _dummy.updateMatrix();
    rightArms.setMatrixAt(i, _dummy.matrix);

    const flagSlot = flagSlotByNpc[i];
    if (flagSlot >= 0 && flagPoles && flagCloths) {
      const handX = rx - Math.sin(waveR) * 0.46 * sc * cosY;
      const handY = a.position.y + shoulderY + bounce + Math.cos(waveR) * 0.46 * sc;
      const handZ = rz + Math.sin(waveR) * 0.46 * sc * sinY;
      _dummy.position.set(handX, handY, handZ);
      _dummy.rotation.set(0.12 * Math.sin(flagFlutter), yaw, waveR * 0.28 - 0.16);
      _dummy.scale.setScalar(sc * 0.86);
      _dummy.updateMatrix();
      flagPoles.setMatrixAt(flagSlot, _dummy.matrix);
      _dummy.rotation.y = yaw + Math.sin(flagFlutter * 1.45) * 0.32;
      _dummy.updateMatrix();
      flagCloths.setMatrixAt(flagSlot, _dummy.matrix);
    }

    const torchSlot = torchSlotByNpc[i];
    if (torchSlot >= 0 && torchSticks && torchFlames) {
      const handX = lx - Math.sin(waveL) * 0.44 * sc * cosY;
      const handY = a.position.y + shoulderY + bounce + Math.cos(waveL) * 0.44 * sc;
      const handZ = lz + Math.sin(waveL) * 0.44 * sc * sinY;
      _dummy.position.set(handX, handY, handZ);
      _dummy.rotation.set(0, yaw, waveL * 0.18);
      _dummy.scale.setScalar(sc * 0.9);
      _dummy.updateMatrix();
      torchSticks.setMatrixAt(torchSlot, _dummy.matrix);
      _dummy.scale.set(
        sc * 0.9 * torchScale,
        sc * 0.9 * (0.9 + torchScale * 0.28),
        sc * 0.9 * torchScale
      );
      _dummy.updateMatrix();
      torchFlames.setMatrixAt(torchSlot, _dummy.matrix);
    }
  };

  return {
    group,
    count,
    fireClusters,
    triggerEvent(kind, origin, radius = 64, intensity = 1) {
      const now = lastTime;
      if (kind === 'start' || kind === 'finish') {
        globalWildUntil = Math.max(globalWildUntil, now + (kind === 'finish' ? 8.0 : 2.8));
      }
      for (let i = 0; i < count; i++) {
        const a = used[i];
        const tr = traits[i];
        const d = a.position.distanceTo(origin);
        if (d > radius) continue;
        const falloff = Math.max(0, 1 - d / radius) * intensity;
        if (kind === 'crash') {
          if (falloff > 0.22) {
            tr.gaspUntil = Math.max(tr.gaspUntil, now + 1.1 + falloff * 0.9);
            tr.excitement = Math.max(tr.excitement, 0.72 * falloff);
          }
        } else {
          tr.excitement = Math.min(1, tr.excitement + falloff * (kind === 'overtake' ? 0.95 : 1.0));
          tr.wildUntil = Math.max(tr.wildUntil, now + (kind === 'big_jump' ? 2.2 : kind === 'overtake' ? 2.0 : 3.2));
        }
      }
    },
    update(time, playerPos, celebrateAll, playerSpeed = 0, options) {
      const dt = Math.min(0.1, Math.max(0, lastTime > 0 ? time - lastTime : 1 / 60));
      lastTime = time;
      const camPos = options?.cameraPos ?? playerPos;
      const extraFocus = options?.extraFocusPositions;
      const reactDist = GAME_FEEL.visuals.crowdReactDistance;

      let nearestDist = 999;
      let nearestIdx = -1;
      let excitementSum = 0;
      let nearCount = 0;
      let midCount = 0;
      let farCount = 0;
      let anyNearOrMid = false;
      let anyFlagUpdated = false;
      let anyTorchUpdated = false;

      const globalWild = time < globalWildUntil;
      const speedFactor = Math.min(1, Math.abs(playerSpeed) / 14);

      for (let i = 0; i < count; i++) {
        const a = used[i];
        const tr = traits[i];
        const sc = tr.scale * (options?.scaleOverride ?? 1);

        const distPlayer = a.position.distanceTo(playerPos);
        if (distPlayer < nearestDist) {
          nearestDist = distPlayer;
          nearestIdx = i;
        }

        const distCam = a.position.distanceTo(camPos);
        const tier: 0 | 1 | 2 = distCam < nearDist ? 0 : distCam < midDist ? 1 : 2;
        tr.lodTier = tier;

        // Rival/player proximity swells excitement smoothly and fades afterward
        let approach =
          distPlayer < reactDist
            ? Math.max(0, 1 - distPlayer / reactDist) * (0.45 + speedFactor * 0.55)
            : 0;
        if (extraFocus && extraFocus.length > 0 && approach < 0.75) {
          for (let f = 0; f < extraFocus.length; f++) {
            const df = a.position.distanceTo(extraFocus[f]);
            if (df < reactDist * 0.75) {
              const rivalBoost = Math.max(0, 1 - df / (reactDist * 0.75)) * 0.65;
              if (rivalBoost > approach) approach = rivalBoost;
            }
          }
        }
        const targetExc = celebrateAll || globalWild ? 1 : Math.max(approach, time < tr.wildUntil ? 0.85 : 0);
        const rate = targetExc > tr.excitement ? 5.2 : 1.45;
        tr.excitement += (targetExc - tr.excitement) * (1 - Math.exp(-rate * dt));
        excitementSum += tr.excitement;

        if (tier === 2) {
          farCount += 1;
          if (!tr.farBaked) {
            tr.farBaked = true;
            writePose(
              i, a, tr, sc, tr.baseYaw, tr.baseYaw, 0, 0, 0,
              0, 0, 0.22, -0.22, 0, 1.0
            );
            anyNearOrMid = true;
            if (tr.prop === 'flag') anyFlagUpdated = true;
            if (tr.prop === 'torch') anyTorchUpdated = true;
          }
          continue;
        }

        tr.farBaked = false;
        anyNearOrMid = true;
        if (tr.prop === 'flag') anyFlagUpdated = true;
        if (tr.prop === 'torch') anyTorchUpdated = true;

        const gasping = time < tr.gaspUntil && !celebrateAll;
        const exc = tr.excitement;
        const excited = celebrateAll || globalWild || exc > 0.24;
        const animSpeed = tr.speed * (excited ? 2.55 : gasping ? 1.9 : tr.animState === 0 ? 1.0 : 1.45);
        const t = time * 2.2 * animSpeed + a.phase;

        if (tier === 1) {
          // Mid-range LOD: lightweight bob & raised arms, skip head tracking math
          midCount += 1;
          const bounce = excited || celebrateAll
            ? Math.abs(Math.sin(t * 1.4)) * (0.28 + exc * 0.25) * sc
            : Math.sin(t * 0.65) * 0.025 * sc;
          const crouch = gasping ? 0.55 : 0;
          const raise = gasping ? 1.65 : excited ? 2.4 + Math.sin(t * 1.6) * 0.3 : 0.22;
          writePose(
            i, a, tr, sc, tr.baseYaw, tr.baseYaw, gasping ? 0.15 : 0, 0, gasping ? 0.18 : 0,
            bounce, crouch, raise, -raise, t * 2.1, 0.9 + Math.sin(t * 3.1) * 0.18
          );
          continue;
        }

        // Near LOD: full articulated state machine + smooth head tracking toward player
        nearCount += 1;
        const playerYaw = Math.atan2(playerPos.x - a.position.x, playerPos.z - a.position.z);
        const desiredHeadYaw =
          distPlayer < reactDist * 1.45
            ? tr.baseYaw + THREE.MathUtils.clamp(wrapAngle(playerYaw - tr.baseYaw), -1.05, 1.05)
            : tr.baseYaw + Math.sin(t * 0.45) * 0.14;
        tr.headYaw += wrapAngle(desiredHeadYaw - tr.headYaw) * (1 - Math.exp(-6.5 * dt));

        // Body subtly turns toward player when excited
        const bodyYaw =
          excited || celebrateAll
            ? tr.baseYaw + THREE.MathUtils.clamp(wrapAngle(playerYaw - tr.baseYaw), -0.58, 0.58)
            : tr.baseYaw;

        const state: CrowdAnimState = celebrateAll || globalWild
          ? 6
          : gasping
          ? 7
          : exc > 0.58 && tr.animState !== 5
          ? 3
          : exc > 0.26 && tr.animState === 0
          ? 1
          : tr.animState;

        let bounce = 0;
        let crouch = 0;
        let bodyTiltZ = 0;
        let bodyTiltX = 0;
        let headPitch = 0;
        let waveL = 0.18;
        let waveR = -0.18;

        switch (state) {
          case 0: // idle sway
            bounce = Math.sin(t * 0.7) * 0.028 * sc;
            bodyTiltZ = Math.sin(t * 0.85) * 0.05;
            waveL = 0.16 + Math.sin(t * 0.9) * 0.06;
            waveR = -0.16 - Math.sin(t * 0.9) * 0.06;
            break;
          case 1: // cheer (two-arm pump)
            bounce = Math.abs(Math.sin(t * 1.15)) * (0.14 + exc * 0.14) * sc;
            headPitch = -0.12;
            waveL = 2.42 + Math.sin(t * 1.85) * 0.42;
            waveR = -2.42 - Math.cos(t * 1.85) * 0.42;
            break;
          case 2: // wide single-arm wave
            bounce = Math.abs(Math.sin(t * 0.9)) * 0.08 * sc;
            bodyTiltZ = Math.sin(t * 0.9) * 0.06;
            waveL = 2.62 + Math.sin(t * 2.15) * 0.62;
            waveR = -0.22 + Math.sin(t * 0.9) * 0.1;
            break;
          case 3: // jump
            bounce = Math.abs(Math.sin(t * 1.25)) * (0.42 + exc * 0.34) * sc;
            headPitch = -0.16;
            waveL = 2.8 + Math.sin(t * 1.2) * 0.22;
            waveR = -2.8 - Math.sin(t * 1.2) * 0.22;
            break;
          case 4: // rhythmic clap
            bounce = Math.abs(Math.sin(t * 1.3)) * 0.09 * sc;
            waveL = 1.28 + Math.sin(t * 3.1) * 0.26;
            waveR = -1.28 - Math.sin(t * 3.1) * 0.26;
            bodyTiltX = 0.06;
            break;
          case 5: // flag-wave
            bounce = Math.abs(Math.sin(t * 1.1)) * (0.12 + exc * 0.18) * sc;
            waveL = excited ? 2.45 + Math.sin(t * 1.8) * 0.38 : 0.32 + Math.sin(t) * 0.12;
            waveR = -2.35 - Math.sin(t * 2.4) * 0.55;
            break;
          case 6: // celebrate (finish/victory wild eruption)
            bounce = Math.abs(Math.sin(t * 1.55)) * 0.62 * sc;
            bodyTiltZ = Math.sin(t * 1.7) * 0.12;
            headPitch = -0.2;
            waveL = 2.75 + Math.sin(t * 2.4) * 0.35;
            waveR = -2.75 - Math.cos(t * 2.4) * 0.35;
            break;
          case 7: // gasp / duck on nearby crash
            crouch = 0.72 + Math.sin(t * 2.0) * 0.08;
            bodyTiltX = 0.26;
            headPitch = 0.22;
            waveL = 1.95 + Math.sin(t * 3.6) * 0.12;
            waveR = -1.95 - Math.sin(t * 3.6) * 0.12;
            break;
        }

        writePose(
          i, a, tr, sc, bodyYaw, tr.headYaw, headPitch, bodyTiltZ, bodyTiltX,
          bounce, crouch, waveL, waveR, time * 5.6 + a.phase, 0.85 + Math.sin(time * 9.5 + a.phase) * 0.24
        );
      }

      if (anyNearOrMid) {
        for (const m of dynamicMeshes) m.instanceMatrix.needsUpdate = true;
      }
      if (anyFlagUpdated && flagPoles && flagCloths) {
        flagPoles.instanceMatrix.needsUpdate = true;
        flagCloths.instanceMatrix.needsUpdate = true;
      }
      if (anyTorchUpdated && torchSticks && torchFlames) {
        torchSticks.instanceMatrix.needsUpdate = true;
        torchFlames.instanceMatrix.needsUpdate = true;
      }

      if (steamPoints && steamBase) {
        const attr = steamPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < steamCount; i++) {
          const cycle = (time * 0.8 + i * 0.37) % 1;
          attr.setXYZ(
            i,
            steamBase[i * 3] + Math.sin(time + i) * 0.12,
            steamBase[i * 3 + 1] + cycle * 0.65,
            steamBase[i * 3 + 2]
          );
        }
        attr.needsUpdate = true;
      }

      // Compute stereo pan toward nearest crowd cluster relative to camera->player axis
      let pan = 0;
      if (nearestIdx >= 0 && options?.cameraPos) {
        _tmpCamForward.subVectors(playerPos, options.cameraPos).setY(0);
        if (_tmpCamForward.lengthSq() > 0.01) {
          _tmpCamForward.normalize();
          _tmpCamRight.set(-_tmpCamForward.z, 0, _tmpCamForward.x);
          _tmpVec.subVectors(used[nearestIdx].position, playerPos).setY(0);
          if (_tmpVec.lengthSq() > 0.1) {
            _tmpVec.normalize();
            pan = THREE.MathUtils.clamp(_tmpVec.dot(_tmpCamRight), -1, 1);
          }
        }
      }

      const proximity = Math.max(0, Math.min(1, 1 - (nearestDist - 8) / 72));
      const excitement = count > 0 ? Math.min(1, excitementSum / Math.max(1, count * 0.45)) : 0;
      telemetry = { proximity, excitement, pan, nearCount, midCount, farCount };
      return proximity;
    },
    getTelemetry() {
      return telemetry;
    },
    dispose() {
      torsoGeo.dispose();
      headGeo.dispose();
      hatGeo.dispose();
      scarfGeo.dispose();
      armGeo.dispose();
      flagPoleGeo.dispose();
      flagClothGeo.dispose();
      torchStickGeo.dispose();
      torchFlameGeo.dispose();
      torsoMat.dispose();
      headMat.dispose();
      hatMat.dispose();
      scarfMat.dispose();
      armMat.dispose();
      poleMat.dispose();
      flagClothMat.dispose();
      torchStickMat.dispose();
      torchFlameMat.dispose();
      const sMat = steamPoints?.material as THREE.PointsMaterial | undefined;
      sMat?.map?.dispose();
      sMat?.dispose();
      steamPoints?.geometry.dispose();
    },
  };
}

function makeRadialSpriteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create the snow particle sprite texture.');
  const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.38, 'rgba(255,255,255,0.82)');
  gradient.addColorStop(0.72, 'rgba(255,255,255,0.22)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 32, 32);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeSoftPointMaterial(
  texture: THREE.Texture,
  size: number,
  opacity: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSprite: { value: texture },
      uSize: { value: size },
      uOpacity: { value: opacity },
      uViewportHeight: { value: Math.max(1, window.innerHeight) },
    },
    vertexShader: `
      attribute float aSize;
      attribute float aAlpha;
      attribute vec3 aColor;
      uniform float uSize;
      uniform float uViewportHeight;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(uSize * aSize * (uViewportHeight / max(1.0, -mvPosition.z)), 1.0, 28.0);
        gl_Position = projectionMatrix * mvPosition;
        vColor = aColor;
        vAlpha = aAlpha;
      }
    `,
    fragmentShader: `
      uniform sampler2D uSprite;
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 sprite = texture2D(uSprite, gl_PointCoord);
        gl_FragColor = vec4(vColor, sprite.a * vAlpha * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

/**
 * Dual-layer snowfall system (near fast streaks + far moody drifting flakes).
 */
export function buildSnowfallLayers(
  nearCount: number,
  farCount: number,
  windX: number,
  windZ: number
): {
  group: THREE.Group;
  update: (dt: number, anchor: THREE.Vector3) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const spriteTexture = makeRadialSpriteTexture();

  const makeLayer = (count: number, span: number, height: number, size: number, opacity: number) => {
    const pos = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const alpha = new Float32Array(count);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * span;
      pos[i * 3 + 1] = Math.random() * height;
      pos[i * 3 + 2] = (Math.random() - 0.5) * span;
      sizes[i] = 0.55 + Math.random() * 1.15;
      alpha[i] = 0.62 + Math.random() * 0.38;
      colors[i * 3] = 0.88;
      colors[i * 3 + 1] = 0.94;
      colors[i * 3 + 2] = 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    const mat = makeSoftPointMaterial(spriteTexture, size, opacity);
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    return { pts, geo, mat, span, height };
  };

  const near = makeLayer(nearCount, 76, 36, 0.36, 0.78);
  const far = makeLayer(farCount, 210, 68, 0.85, 0.42);
  group.add(near.pts, far.pts);

  return {
    group,
    update(dt: number, anchor: THREE.Vector3) {
      near.pts.position.set(anchor.x, anchor.y - 6, anchor.z);
      far.pts.position.set(anchor.x, anchor.y - 10, anchor.z);

      const stepLayer = (layer: typeof near, fallSpeed: number) => {
        const attr = layer.geo.getAttribute('position') as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        const half = layer.span / 2;
        for (let i = 0; i < arr.length; i += 3) {
          arr[i] += windX * dt;
          arr[i + 1] -= fallSpeed * dt;
          arr[i + 2] += windZ * dt;
          if (arr[i + 1] < -6) arr[i + 1] += layer.height;
          if (arr[i] > half) arr[i] -= layer.span;
          else if (arr[i] < -half) arr[i] += layer.span;
          if (arr[i + 2] > half) arr[i + 2] -= layer.span;
          else if (arr[i + 2] < -half) arr[i + 2] += layer.span;
        }
        attr.needsUpdate = true;
      };
      stepLayer(near, 11.5);
      stepLayer(far, 5.2);
    },
    dispose() {
      near.geo.dispose();
      near.mat.dispose();
      far.geo.dispose();
      far.mat.dispose();
      spriteTexture.dispose();
    },
  };
}

/**
 * Lightweight positional particle burst pool for wheel snow spray, fireworks & confetti.
 */
export function buildParticlePool(maxCount: number): {
  points: THREE.Points;
  emit: (pos: THREE.Vector3, vel: THREE.Vector3, colorHex: string, life: number) => void;
  emitBurst: (origin: THREE.Vector3, count: number, speed: number, colors: string[], life?: number) => void;
  update: (dt: number) => void;
  dispose: () => void;
} {
  const positions = new Float32Array(maxCount * 3);
  const colors = new Float32Array(maxCount * 3);
  const sizes = new Float32Array(maxCount);
  const alphas = new Float32Array(maxCount);
  const vels = new Float32Array(maxCount * 3);
  const lifes = new Float32Array(maxCount);
  const maxLifes = new Float32Array(maxCount);
  positions.fill(-9999);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
  const spriteTexture = makeRadialSpriteTexture();
  const mat = makeSoftPointMaterial(spriteTexture, 0.22, 0.92);
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  let cursor = 0;
  const tmpCol = new THREE.Color();

  const emit = (pos: THREE.Vector3, vel: THREE.Vector3, colorHex: string, life: number) => {
    const i = cursor;
    cursor = (cursor + 1) % maxCount;
    positions[i * 3] = pos.x;
    positions[i * 3 + 1] = pos.y;
    positions[i * 3 + 2] = pos.z;
    vels[i * 3] = vel.x;
    vels[i * 3 + 1] = vel.y;
    vels[i * 3 + 2] = vel.z;
    tmpCol.set(colorHex);
    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
    sizes[i] = 0.55 + Math.random() * 1.25;
    alphas[i] = 1;
    lifes[i] = life;
    maxLifes[i] = life;
  };

  return {
    points,
    emit,
    emitBurst(origin: THREE.Vector3, count: number, speed: number, palette: string[], life = 1.1) {
      for (let k = 0; k < count; k++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI * 0.72;
        const spd = speed * (0.45 + Math.random() * 0.7);
        const v = new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta) * spd,
          Math.cos(phi) * spd + 2.5,
          Math.sin(phi) * Math.sin(theta) * spd
        );
        emit(origin, v, palette[k % palette.length], life * (0.7 + Math.random() * 0.5));
      }
    },
    update(dt: number) {
      let dirty = false;
      for (let i = 0; i < maxCount; i++) {
        if (lifes[i] <= 0) continue;
        dirty = true;
        lifes[i] -= dt;
        if (lifes[i] <= 0) {
          positions[i * 3 + 1] = -9999;
          alphas[i] = 0;
          continue;
        }
        alphas[i] = lifes[i] / maxLifes[i];
        vels[i * 3 + 1] -= 9.8 * dt;
        positions[i * 3] += vels[i * 3] * dt;
        positions[i * 3 + 1] += vels[i * 3 + 1] * dt;
        positions[i * 3 + 2] += vels[i * 3 + 2] * dt;
      }
      if (dirty) {
        geo.attributes.position.needsUpdate = true;
        geo.attributes.aColor.needsUpdate = true;
        geo.attributes.aSize.needsUpdate = true;
        geo.attributes.aAlpha.needsUpdate = true;
      }
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      spriteTexture.dispose();
    },
  };
}

/**
 * Instanced tumbling confetti ribbon pool for race starts, finishes, and arena victories.
 */
export function buildConfettiPool(maxCount = 180): {
  mesh: THREE.InstancedMesh;
  emitBurst: (origin: THREE.Vector3, count: number, spread?: number, upSpeed?: number) => void;
  update: (dt: number) => void;
  dispose: () => void;
} {
  const geo = new THREE.PlaneGeometry(0.42, 0.22);
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(geo, mat, maxCount);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;

  const px = new Float32Array(maxCount);
  const py = new Float32Array(maxCount);
  const pz = new Float32Array(maxCount);
  const vx = new Float32Array(maxCount);
  const vy = new Float32Array(maxCount);
  const vz = new Float32Array(maxCount);
  const rx = new Float32Array(maxCount);
  const ry = new Float32Array(maxCount);
  const rvx = new Float32Array(maxCount);
  const rvy = new Float32Array(maxCount);
  const life = new Float32Array(maxCount);
  const palette = ['#facc15', '#38bdf8', '#f43f5e', '#34d399', '#a855f7', '#fb923c', '#f8fafc'];
  const c = new THREE.Color();

  for (let i = 0; i < maxCount; i++) {
    c.set(palette[i % palette.length]);
    mesh.setColorAt(i, c);
    _dummy.position.set(0, -9999, 0);
    _dummy.scale.setScalar(0.0001);
    _dummy.updateMatrix();
    mesh.setMatrixAt(i, _dummy.matrix);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.instanceMatrix.needsUpdate = true;

  let cursor = 0;
  return {
    mesh,
    emitBurst(origin, count, spread = 14, upSpeed = 13) {
      for (let k = 0; k < count; k++) {
        const i = cursor;
        cursor = (cursor + 1) % maxCount;
        const ang = Math.random() * Math.PI * 2;
        const spd = (0.35 + Math.random() * 0.85) * spread;
        px[i] = origin.x + (Math.random() - 0.5) * 4;
        py[i] = origin.y + Math.random() * 2;
        pz[i] = origin.z + (Math.random() - 0.5) * 4;
        vx[i] = Math.cos(ang) * spd;
        vy[i] = upSpeed * (0.65 + Math.random() * 0.65);
        vz[i] = Math.sin(ang) * spd;
        rx[i] = Math.random() * Math.PI * 2;
        ry[i] = Math.random() * Math.PI * 2;
        rvx[i] = (Math.random() - 0.5) * 9;
        rvy[i] = (Math.random() - 0.5) * 9;
        life[i] = 2.4 + Math.random() * 1.4;
      }
    },
    update(dt) {
      let dirty = false;
      for (let i = 0; i < maxCount; i++) {
        if (life[i] <= 0) continue;
        dirty = true;
        life[i] -= dt;
        if (life[i] <= 0) {
          _dummy.position.set(0, -9999, 0);
          _dummy.scale.setScalar(0.0001);
          _dummy.updateMatrix();
          mesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        vy[i] -= 5.8 * dt;
        vx[i] *= Math.exp(-1.1 * dt);
        vz[i] *= Math.exp(-1.1 * dt);
        px[i] += vx[i] * dt;
        py[i] += vy[i] * dt;
        pz[i] += vz[i] * dt;
        rx[i] += rvx[i] * dt;
        ry[i] += rvy[i] * dt;
        _dummy.position.set(px[i], py[i], pz[i]);
        _dummy.rotation.set(rx[i], ry[i], 0);
        _dummy.scale.setScalar(Math.min(1, life[i] * 0.8));
        _dummy.updateMatrix();
        mesh.setMatrixAt(i, _dummy.matrix);
      }
      if (dirty) mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * Procedural Web Audio synthesizer for crowd cheer (distance-attenuated + panned + voice-capped),
 * countdown beeps, start horn, rally engine hum, drift snow hiss, wind & fireworks.
 */
export class RacingAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private crowdGain: GainNode | null = null;
  private crowdPanner: StereoPannerNode | null = null;
  private crowdFilter: BiquadFilterNode | null = null;
  private driftGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private activeCrowdVoices = 0;
  private muted = false;

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);

      // Engine harmonic synth
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 62;
      const engFilter = this.ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 320;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;
      this.engineOsc.connect(engFilter);
      engFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);
      this.engineOsc.start();

      // Shared white noise buffer for crowd roar + drifting snow spray + wind
      const bufLen = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = noiseBuf;

      const crowdSrc = this.ctx.createBufferSource();
      crowdSrc.buffer = noiseBuf;
      crowdSrc.loop = true;
      this.crowdFilter = this.ctx.createBiquadFilter();
      this.crowdFilter.type = 'bandpass';
      this.crowdFilter.frequency.value = 640;
      this.crowdFilter.Q.value = 1.25;
      this.crowdGain = this.ctx.createGain();
      this.crowdGain.gain.value = 0.0;
      crowdSrc.connect(this.crowdFilter);
      this.crowdFilter.connect(this.crowdGain);
      if (typeof this.ctx.createStereoPanner === 'function') {
        this.crowdPanner = this.ctx.createStereoPanner();
        this.crowdGain.connect(this.crowdPanner);
        this.crowdPanner.connect(this.masterGain);
      } else {
        this.crowdGain.connect(this.masterGain);
      }
      crowdSrc.start();

      const driftSrc = this.ctx.createBufferSource();
      driftSrc.buffer = noiseBuf;
      driftSrc.loop = true;
      const driftFilter = this.ctx.createBiquadFilter();
      driftFilter.type = 'highpass';
      driftFilter.frequency.value = 1800;
      this.driftGain = this.ctx.createGain();
      this.driftGain.gain.value = 0.0;
      driftSrc.connect(driftFilter);
      driftFilter.connect(this.driftGain);
      this.driftGain.connect(this.masterGain);
      driftSrc.start();

      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.Q.value = 0.85;
      this.windFilter.frequency.value = GAME_FEEL.audio.windCutoffMinHz;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.masterGain);
      windSrc.start();
    } catch {
      // Ignore blocked audio contexts cleanly
    }
  }

  setMuted(mute: boolean) {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.42, this.ctx.currentTime, 0.08);
    }
  }

  updateContinuous(
    speedNorm: number,
    drifting: boolean,
    crowdProximity: number,
    active: boolean,
    boostActive = false,
    crowdExcitement = 0.35,
    crowdPan = 0
  ) {
    if (
      !this.ctx ||
      !this.engineGain ||
      !this.engineOsc ||
      !this.crowdGain ||
      !this.driftGain ||
      !this.windGain ||
      !this.windFilter
    ) return;
    const now = this.ctx.currentTime;
    const clampedSpeed = Math.max(0, Math.min(1.4, speedNorm));
    const boostPitch = boostActive ? 1.18 : 1.0;
    this.engineOsc.frequency.setTargetAtTime((56 + clampedSpeed * 155) * boostPitch, now, 0.055);
    this.engineGain.gain.setTargetAtTime(
      active ? 0.07 + Math.min(1, clampedSpeed) * 0.085 + (boostActive ? 0.025 : 0) : 0,
      now,
      0.08
    );

    const swell = 0.45 + Math.min(1, crowdExcitement) * 0.85;
    this.crowdGain.gain.setTargetAtTime(
      active ? Math.min(GAME_FEEL.audio.crowdMaxGain * 1.25, crowdProximity * GAME_FEEL.audio.crowdMaxGain * swell) : 0,
      now,
      0.12
    );
    if (this.crowdFilter) {
      this.crowdFilter.frequency.setTargetAtTime(520 + Math.min(1, crowdExcitement) * 520, now, 0.14);
    }
    if (this.crowdPanner) {
      this.crowdPanner.pan.setTargetAtTime(Math.max(-1, Math.min(1, crowdPan)), now, 0.12);
    }

    this.driftGain.gain.setTargetAtTime(active && drifting ? 0.14 : 0, now, 0.06);
    const windCurve = Math.pow(Math.min(1.3, clampedSpeed), 1.35);
    this.windFilter.frequency.setTargetAtTime(
      GAME_FEEL.audio.windCutoffMinHz +
        windCurve * (GAME_FEEL.audio.windCutoffMaxHz - GAME_FEEL.audio.windCutoffMinHz) +
        (boostActive ? 420 : 0),
      now,
      0.08
    );
    this.windGain.gain.setTargetAtTime(
      active ? Math.min(GAME_FEEL.audio.windMaxGain * 1.25, windCurve * GAME_FEEL.audio.windMaxGain + (boostActive ? 0.035 : 0)) : 0,
      now,
      0.1
    );
  }

  /**
   * Positional one-shot crowd swell (cheer, gasp on crash, or wild roar)
   * with hard cap on simultaneous crowd voices.
   */
  playCrowdBurst(kind: 'cheer' | 'gasp' | 'roar', intensity = 0.8, pan = 0) {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    if (this.activeCrowdVoices >= GAME_FEEL.visuals.crowdMaxAudioVoices) return;
    this.activeCrowdVoices += 1;

    const now = this.ctx.currentTime;
    const dur = kind === 'roar' ? 1.55 : kind === 'gasp' ? 0.65 : 1.05;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    if (kind === 'gasp') {
      filter.frequency.setValueAtTime(1180, now);
      filter.frequency.exponentialRampToValueAtTime(520, now + dur);
      filter.Q.value = 2.0;
    } else if (kind === 'roar') {
      filter.frequency.setValueAtTime(620, now);
      filter.frequency.linearRampToValueAtTime(1100, now + dur * 0.45);
      filter.frequency.linearRampToValueAtTime(720, now + dur);
      filter.Q.value = 1.0;
    } else {
      filter.frequency.setValueAtTime(760, now);
      filter.frequency.exponentialRampToValueAtTime(1240, now + dur * 0.35);
      filter.frequency.exponentialRampToValueAtTime(660, now + dur);
      filter.Q.value = 1.3;
    }

    const gain = this.ctx.createGain();
    const peak = Math.min(0.32, (0.14 + intensity * 0.16) * (kind === 'gasp' ? 0.85 : 1.0));
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + (kind === 'gasp' ? 0.08 : 0.22));
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      gain.connect(panner);
      panner.connect(this.masterGain);
    } else {
      gain.connect(this.masterGain);
    }
    src.start(now, Math.random() * 1.1);
    src.stop(now + dur + 0.05);
    src.onended = () => {
      this.activeCrowdVoices = Math.max(0, this.activeCrowdVoices - 1);
    };
  }

  playCountdownBeep(go: boolean) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = go ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(go ? 520 : 440, now);
    if (go) osc.frequency.exponentialRampToValueAtTime(260, now + 0.55);
    gain.gain.setValueAtTime(go ? 0.34 : 0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (go ? 0.6 : 0.24));
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (go ? 0.62 : 0.25));
  }

  playPickup() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(1080, now + 0.16);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  playBoost() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.32);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  private lastImpactAt = 0;

  playImpact(intensity: number, kind: 'car' | 'barrier' | 'rock' = 'car') {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Prevent audio buzz during sustained wall rubbing
    if (now - this.lastImpactAt < 0.065) return;
    this.lastImpactAt = now;

    const amt = Math.max(0.12, Math.min(1, intensity));

    // Low metallic thud body
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = kind === 'rock' ? 'triangle' : 'sawtooth';
    const baseFreq = kind === 'car' ? 145 : kind === 'rock' ? 92 : 185;
    osc.frequency.setValueAtTime(baseFreq + amt * 65, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.11 + amt * 0.12);
    oscGain.gain.setValueAtTime((0.12 + amt * 0.24), now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13 + amt * 0.13);
    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.28);

    // Band-passed crunch/scrape noise burst
    const len = Math.floor(this.ctx.sampleRate * (0.09 + amt * 0.12));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(kind === 'car' ? 1650 : kind === 'barrier' ? 2100 : 880, now);
    filter.Q.setValueAtTime(kind === 'car' ? 2.4 : 1.4, now);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.08 + amt * 0.22, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08 + amt * 0.12);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);
  }

  dispose() {
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.activeCrowdVoices = 0;
  }
}

/**
 * Lightweight voice-capped crowd cheer/gasp player for 3D Yeti Arenas.
 */
export class ArenaCrowdAudio {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private activeVoices = 0;

  trigger(kind: 'cheer' | 'gasp' | 'roar', muted: boolean, intensity = 0.75, pan = 0) {
    if (muted || this.activeVoices >= GAME_FEEL.visuals.crowdMaxAudioVoices) return;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        const bufLen = this.ctx.sampleRate * 1.6;
        const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < bufLen; i++) d[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      if (!this.noiseBuf) return;

      this.activeVoices += 1;
      const now = this.ctx.currentTime;
      const dur = kind === 'roar' ? 1.4 : kind === 'gasp' ? 0.55 : 0.95;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(kind === 'gasp' ? 1120 : 720, now);
      filter.frequency.exponentialRampToValueAtTime(kind === 'gasp' ? 480 : 1180, now + dur * 0.45);
      filter.Q.value = kind === 'gasp' ? 1.9 : 1.15;

      const gain = this.ctx.createGain();
      const peak = Math.min(0.16, 0.06 + intensity * 0.08);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(filter);
      filter.connect(gain);
      if (typeof this.ctx.createStereoPanner === 'function') {
        const panner = this.ctx.createStereoPanner();
        panner.pan.value = Math.max(-1, Math.min(1, pan));
        gain.connect(panner);
        panner.connect(this.ctx.destination);
      } else {
        gain.connect(this.ctx.destination);
      }
      src.start(now, Math.random() * 0.6);
      src.stop(now + dur + 0.05);
      src.onended = () => {
        this.activeVoices = Math.max(0, this.activeCrowdVoicesSafe());
      };
    } catch {
      this.activeVoices = Math.max(0, this.activeCrowdVoicesSafe());
    }
  }

  private activeCrowdVoicesSafe() {
    return this.activeVoices - 1;
  }

  dispose() {
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.activeVoices = 0;
  }
}
