import * as THREE from 'three';
import type { RacingAssetBundle } from './racingAssets';
import type { CrowdAnchor } from './crowdAndVfx';
import type { RaceTrackId, RaceTrackTheme, TrackZoneMarker } from './racingTypes';
import { GAME_FEEL } from '../three/gameFeel';

export interface TrackSample {
  t: number;
  s: number;
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  halfWidth: number;
  bank: number;
  isIce: boolean;
  isBridge: boolean;
  isTunnel: boolean;
}

export interface BoostPadZone {
  s: number;
  lateral: number;
  radius: number;
  mesh: THREE.Group;
}

export interface TrackPickup {
  id: string;
  s: number;
  lateral: number;
  kind: 'nitro' | 'shield' | 'coin' | 'magnet';
  mesh: THREE.Group;
  respawnAt: number;
  wx: number;
  wy: number;
  wz: number;
}

export interface BuiltRaceTrack {
  theme: RaceTrackTheme;
  group: THREE.Group;
  spline: THREE.CatmullRomCurve3;
  totalLength: number;
  roadMesh: THREE.Mesh;
  terrainMesh: THREE.Mesh;
  checkpointS: number[];
  checkpointGates: THREE.Group[];
  samples: TrackSample[];
  sampleAtS: (s: number, target?: TrackSample) => TrackSample;
  gantryLights: THREE.Mesh[];
  boostPads: BoostPadZone[];
  pickups: TrackPickup[];
  crowdAnchors: CrowdAnchor[];
  zones: TrackZoneMarker[];
  flickerLights: Array<{ light: THREE.PointLight; flame?: THREE.Mesh; baseIntensity: number; phase: number }>;
  flags: THREE.Mesh[];
  waterUniforms: { uTime: { value: number } };
  lighthouseBeam?: THREE.Object3D;
  minimapOutline: Array<{ x: number; z: number }>;
  isReversed: boolean;
  isNight: boolean;
  updateDynamic: (time: number) => void;
  dispose: () => void;
}

export const RACE_TRACK_THEMES: Record<RaceTrackId, RaceTrackTheme> = {
  glacier_well: {
    id: 'glacier_well',
    name: 'Glacier Village',
    subtitle: 'Twilight Blizzard · Bridge & Tusk Arch',
    weatherLabel: 'Twilight Blizzard',
    fogColor: '#16243a',
    fogDensity: 0.0029,
    ambientSky: '#7ea8d8',
    ambientGround: '#1a2436',
    ambientIntensity: 0.92,
    sunColor: '#c9ddff',
    sunIntensity: 1.55,
    sunPos: [140, 120, -120],
    rimColor: '#f59e0b',
    rimIntensity: 0.75,
    snowTint: '#dbeafe',
    roadTint: '#cbd5e1',
    snowfallRate: 1.0,
    snowWind: [7.5, 4.2],
    iceColor: '#38bdf8',
    lanternColor: '#ff8a2b',
    landmarkType: 'tusk_arch',
  },
  aurora_summit: {
    id: 'aurora_summit',
    name: 'Aurora Ridge',
    subtitle: 'Northern Lights · Lighthouse & Frozen Lake',
    weatherLabel: 'Aurora Night',
    fogColor: '#0b182d',
    fogDensity: 0.0025,
    ambientSky: '#4ade80',
    ambientGround: '#0e172a',
    ambientIntensity: 0.85,
    sunColor: '#a7f3d0',
    sunIntensity: 1.25,
    sunPos: [-120, 130, -100],
    rimColor: '#c084fc',
    rimIntensity: 0.95,
    snowTint: '#c7f9e8',
    roadTint: '#b8cde0',
    snowfallRate: 0.65,
    snowWind: [4.0, 2.0],
    iceColor: '#22d3ee',
    lanternColor: '#fbbf24',
    landmarkType: 'lighthouse',
    hasAurora: true,
  },
  orbital_rift: {
    id: 'orbital_rift',
    name: 'Orbital Rift',
    subtitle: 'Clear Polar Dawn · Ruined Tower & Banked Drop',
    weatherLabel: 'Clear Polar Dawn',
    fogColor: '#2a344c',
    fogDensity: 0.0018,
    ambientSky: '#ffd9b8',
    ambientGround: '#1e293b',
    ambientIntensity: 1.08,
    sunColor: '#ffdfb3',
    sunIntensity: 1.95,
    sunPos: [180, 75, -160],
    rimColor: '#60a5fa',
    rimIntensity: 0.8,
    snowTint: '#f1f5f9',
    roadTint: '#cbd5e1',
    snowfallRate: 0.32,
    snowWind: [2.2, 1.4],
    iceColor: '#7dd3fc',
    lanternColor: '#fb923c',
    landmarkType: 'ruined_tower',
  },
};

function getTrackControlPoints(trackId: RaceTrackId): THREE.Vector3[] {
  if (trackId === 'aurora_summit') {
    return [
      new THREE.Vector3(0, 2, 0),
      new THREE.Vector3(0, 2, -135),
      new THREE.Vector3(75, 11, -245),
      new THREE.Vector3(195, 19, -225),
      new THREE.Vector3(245, 7, -110),
      new THREE.Vector3(175, 1.5, -5),
      new THREE.Vector3(220, 14, 125),
      new THREE.Vector3(115, 22, 235),
      new THREE.Vector3(-45, 11, 210),
      new THREE.Vector3(-125, 3, 120),
      new THREE.Vector3(-58, 2, 55),
    ];
  }
  if (trackId === 'orbital_rift') {
    return [
      new THREE.Vector3(0, 4, 0),
      new THREE.Vector3(0, 4, -185),
      new THREE.Vector3(95, 16, -295),
      new THREE.Vector3(250, 26, -230),
      new THREE.Vector3(270, 8, -55),
      new THREE.Vector3(180, 2, 65),
      new THREE.Vector3(215, 12, 185),
      new THREE.Vector3(85, 19, 275),
      new THREE.Vector3(-85, 12, 240),
      new THREE.Vector3(-155, 5, 110),
      new THREE.Vector3(-90, 4, 40),
    ];
  }
  // Glacier Village (default signature circuit with village straight, bridge, hairpin, ice cave & tusk arch)
  return [
    new THREE.Vector3(0, 2, 0),
    new THREE.Vector3(0, 2, -130),
    new THREE.Vector3(62, 7, -235),
    new THREE.Vector3(178, 15, -245),
    new THREE.Vector3(242, 8, -145),
    new THREE.Vector3(175, 2.5, -45),
    new THREE.Vector3(218, 11, 78),
    new THREE.Vector3(155, 18, 195),
    new THREE.Vector3(15, 10, 220),
    new THREE.Vector3(-95, 3.5, 145),
    new THREE.Vector3(-72, 2, 55),
  ];
}

function makeRoadSurfaceTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Base packed-slate snow road strip (distinct from untouched bright terrain)
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0.0, '#dce8f6');  // outer snowbank edge
  grad.addColorStop(0.11, '#f0f6ff'); // raised snowbank crest
  grad.addColorStop(0.20, '#c8d6e8'); // soft loose shoulder left
  grad.addColorStop(0.29, '#8fa1b7'); // packed road shoulder
  grad.addColorStop(0.36, '#58697e'); // dark tire rut left
  grad.addColorStop(0.42, '#6b7e94'); // rut inner edge
  grad.addColorStop(0.50, '#9fb0c5'); // packed snow center crown
  grad.addColorStop(0.58, '#6b7e94'); // rut inner edge
  grad.addColorStop(0.64, '#58697e'); // dark tire rut right
  grad.addColorStop(0.71, '#8fa1b7'); // packed road shoulder
  grad.addColorStop(0.80, '#c8d6e8'); // soft loose shoulder right
  grad.addColorStop(0.89, '#f0f6ff'); // raised snowbank crest
  grad.addColorStop(1.0, '#dce8f6');  // outer snowbank edge
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle longitudinal tire tracks & grit streaks for strong forward speed cues
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const len = 14 + Math.random() * 64;
    const inRut = Math.abs(x - w * 0.36) < 34 || Math.abs(x - w * 0.64) < 34;
    ctx.fillStyle = inRut
      ? `rgba(30, 41, 59, ${0.12 + Math.random() * 0.16})`
      : `rgba(226, 232, 240, ${0.08 + Math.random() * 0.14})`;
    ctx.fillRect(x, y, inRut ? 3 + Math.random() * 4 : 2 + Math.random() * 5, len);
  }

  // Subtle packed center-line tire scuffs & chevron dashed guide on shoulders
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.38)';
  ctx.lineWidth = 4;
  ctx.setLineDash([28, 36]);
  for (const fx of [0.22, 0.78]) {
    ctx.beginPath();
    ctx.moveTo(w * fx, 0);
    ctx.lineTo(w * fx, h);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Fine snow/gravel grain
  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.12)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 32);
  tex.needsUpdate = true;
  return tex;
}

function makeCheckeredCanvasTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const cell = 16;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 16; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#f8fafc' : '#0f172a';
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeAlpineCabin(
  woodMat: THREE.Material,
  rockMat: THREE.Material,
  snowMat: THREE.Material,
  lanternHex: string
): { group: THREE.Group; light?: THREE.PointLight } {
  const g = new THREE.Group();
  // Stone foundation plinth
  const base = new THREE.Mesh(new THREE.BoxGeometry(9.4, 1.4, 7.2), rockMat);
  base.position.y = 0.7;
  base.receiveShadow = true;
  g.add(base);

  // Log walls
  const walls = new THREE.Mesh(new THREE.BoxGeometry(8.8, 4.4, 6.6), woodMat);
  walls.position.y = 3.5;
  walls.castShadow = true;
  walls.receiveShadow = true;
  g.add(walls);

  // Pitched A-frame snow-covered roof
  const roofGeo = new THREE.ConeGeometry(7.2, 4.2, 4);
  const roof = new THREE.Mesh(roofGeo, woodMat);
  roof.position.y = 7.4;
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.12, 1, 0.88);
  roof.castShadow = true;
  g.add(roof);

  const snowRoof = new THREE.Mesh(new THREE.ConeGeometry(7.35, 3.6, 4), snowMat);
  snowRoof.position.y = 7.95;
  snowRoof.rotation.y = Math.PI / 4;
  snowRoof.scale.set(1.13, 0.72, 0.89);
  g.add(snowRoof);

  // Stone chimney with warm faint smoke cap
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.4, 1.1), rockMat);
  chimney.position.set(2.4, 8.1, -1.2);
  g.add(chimney);

  // Glowing warm amber windows (strong warm/cool contrast!)
  const winMat = new THREE.MeshBasicMaterial({ color: lanternHex });
  for (const sx of [-2.2, 2.2]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.35), winMat);
    win.position.set(sx, 3.6, 3.33);
    g.add(win);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.16, 0.2), woodMat);
    frame.position.set(sx, 2.9, 3.36);
    g.add(frame);
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.5, 0.2), woodMat);
  door.position.set(0, 2.45, 3.32);
  g.add(door);

  // Warm porch roof & lantern
  const porch = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.22, 1.5), woodMat);
  porch.position.set(0, 4.1, 4.0);
  g.add(porch);
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), winMat);
  lantern.position.set(0, 3.7, 4.4);
  g.add(lantern);

  return { group: g };
}

export function buildRaceTrackWorld(
  trackId: RaceTrackId,
  assets: RacingAssetBundle,
  options: {
    isReversed: boolean;
    isNight: boolean;
    quality: 'low' | 'medium' | 'high';
  }
): BuiltRaceTrack {
  const baseTheme = RACE_TRACK_THEMES[trackId];
  const theme: RaceTrackTheme = options.isNight
    ? {
        ...baseTheme,
        fogDensity: baseTheme.fogDensity * 1.25,
        ambientIntensity: baseTheme.ambientIntensity * 0.62,
        sunIntensity: baseTheme.sunIntensity * 0.62,
        weatherLabel: `${baseTheme.weatherLabel} · Night`,
        isNightVariant: true,
      }
    : baseTheme;

  const group = new THREE.Group();
  const controlPts = getTrackControlPoints(trackId);
  if (options.isReversed) {
    controlPts.reverse();
  }
  const spline = new THREE.CatmullRomCurve3(controlPts, true, 'catmullrom', 0.5);
  const totalLength = spline.getLength();

  const SAMPLE_COUNT = 260;
  const samples: TrackSample[] = [];
  const worldUp = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const t = i / SAMPLE_COUNT;
    const pos = spline.getPointAt(t);
    const tangent = spline.getTangentAt(t).normalize();
    const flatRight = new THREE.Vector3().crossVectors(tangent, worldUp).normalize();
    // Banking tilts into corners automatically based on turn curvature
    const tNext = (t + 0.015) % 1;
    const tPrev = (t - 0.015 + 1) % 1;
    const tanA = spline.getTangentAt(tPrev);
    const tanB = spline.getTangentAt(tNext);
    const curveCross = tanA.x * tanB.z - tanA.z * tanB.x;
    const bank = THREE.MathUtils.clamp(curveCross * 1.65, -0.22, 0.22);

    const rotMat = new THREE.Matrix4().makeRotationAxis(tangent, bank);
    const right = flatRight.clone().applyMatrix4(rotMat).normalize();
    const up = new THREE.Vector3().crossVectors(right, tangent).normalize();

    // Dynamic road width (wider on start straight, tighter in hairpin & tunnel)
    const halfWidth =
      t < 0.09 || t > 0.93
        ? 11.8
        : t > 0.42 && t < 0.56
        ? 8.8
        : 9.8 + Math.sin(t * Math.PI * 6) * 0.9;

    const isBridge = t > 0.22 && t < 0.30;
    const isTunnel = t > 0.58 && t < 0.67;
    const isIce = (t > 0.36 && t < 0.46) || (t > 0.72 && t < 0.78);

    samples.push({
      t,
      s: t * totalLength,
      pos,
      tangent,
      right,
      up,
      halfWidth,
      bank,
      isIce,
      isBridge,
      isTunnel,
    });
  }

  const sampleAtS = (sRaw: number, target?: TrackSample): TrackSample => {
    const s = ((sRaw % totalLength) + totalLength) % totalLength;
    const samplePosition = (s / totalLength) * SAMPLE_COUNT;
    const idx = Math.floor(samplePosition) % SAMPLE_COUNT;
    const current = samples[idx];
    if (!target) return current;

    const next = samples[(idx + 1) % SAMPLE_COUNT];
    const alpha = samplePosition - Math.floor(samplePosition);
    target.t = THREE.MathUtils.lerp(current.t, next.t, alpha);
    target.s = s;
    target.pos.lerpVectors(current.pos, next.pos, alpha);
    target.tangent.lerpVectors(current.tangent, next.tangent, alpha).normalize();
    target.right.lerpVectors(current.right, next.right, alpha).normalize();
    target.up.lerpVectors(current.up, next.up, alpha).normalize();
    target.halfWidth = THREE.MathUtils.lerp(current.halfWidth, next.halfWidth, alpha);
    target.bank = THREE.MathUtils.lerp(current.bank, next.bank, alpha);
    target.isIce = alpha < 0.5 ? current.isIce : next.isIce;
    target.isBridge = alpha < 0.5 ? current.isBridge : next.isBridge;
    target.isTunnel = alpha < 0.5 ? current.isTunnel : next.isTunnel;
    return target;
  };

  // Shared real PBR materials generated by Gemini image API + derived normal/roughness
  const snowMapClone = assets.snowMap.clone();
  snowMapClone.repeat.set(22, 22);
  snowMapClone.needsUpdate = true;
  const snowNormClone = assets.snowNormal.clone();
  snowNormClone.repeat.set(22, 22);
  snowNormClone.needsUpdate = true;
  const terrainMat = new THREE.MeshStandardMaterial({
    map: snowMapClone,
    normalMap: snowNormClone,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: assets.snowRoughness,
    color: theme.snowTint,
    roughness: 0.82,
    metalness: 0.03,
  });

  const roadMapClone = makeRoadSurfaceTexture();
  roadMapClone.anisotropy = assets.roadMap.anisotropy || 4;
  const roadNormClone = assets.roadNormal.clone();
  roadNormClone.repeat.set(1, 32);
  roadNormClone.needsUpdate = true;
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadMapClone,
    normalMap: roadNormClone,
    normalScale: new THREE.Vector2(0.9, 0.9),
    vertexColors: true,
    roughness: 0.68,
    metalness: 0.06,
  });

  const iceMat = new THREE.MeshPhysicalMaterial({
    map: assets.iceMap,
    normalMap: assets.iceNormal,
    roughnessMap: assets.iceRoughness,
    color: theme.iceColor,
    roughness: 0.14,
    metalness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    reflectivity: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const rockMat = new THREE.MeshStandardMaterial({
    map: assets.rockMap,
    normalMap: assets.rockNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    color: '#b8c5d6',
    roughness: 0.86,
    metalness: 0.04,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    map: assets.woodMap,
    normalMap: assets.woodNormal,
    roughness: 0.78,
    metalness: 0.06,
  });

  const foliageMat = new THREE.MeshStandardMaterial({
    color: '#1b3d35',
    roughness: 0.88,
    metalness: 0.02,
  });
  const snowCapMat = new THREE.MeshStandardMaterial({
    color: '#e6f0ff',
    roughness: 0.74,
    metalness: 0.03,
  });
  const barkMat = new THREE.MeshStandardMaterial({
    color: '#4a3223',
    roughness: 0.94,
  });

  // 1) Custom Sculpted Ribbon Road Mesh (CCW outward normals pointing UP!)
  // Cross-section: outer berm -> bank crest -> loose shoulder -> tire rut -> packed crown -> rut -> shoulder -> crest -> berm
  const roadPositions: number[] = [];
  const roadUvs: number[] = [];
  const roadColors: number[] = [];
  const roadIndices: number[] = [];
  const colFracs = [-1.42, -1.24, -1.08, -0.96, -0.68, -0.36, 0, 0.36, 0.68, 0.96, 1.08, 1.24, 1.42];
  const colHeights = [-0.55, 1.55, 0.95, 0.16, 0.04, -0.09, 0.04, -0.09, 0.04, 0.16, 0.95, 1.55, -0.55];
  const cols = colFracs.length;
  const cOuter = new THREE.Color('#d2e2f4');
  const cBank = new THREE.Color('#eef5ff');
  const cLoose = new THREE.Color('#d4dfed');
  const cPacked = new THREE.Color('#cbd5e1');
  const cRut = new THREE.Color('#64748b');
  const cIceTint = new THREE.Color(theme.iceColor).lerp(new THREE.Color('#cbd5e1'), 0.25);
  const cWoodTint = new THREE.Color('#b08d6c');

  for (let i = 0; i <= SAMPLE_COUNT; i++) {
    const sp = samples[i % SAMPLE_COUNT];
    const vCoord = i / SAMPLE_COUNT;
    for (let j = 0; j < cols; j++) {
      const f = colFracs[j];
      const bridgeLip = sp.isBridge && Math.abs(f) > 1.0 && Math.abs(f) < 1.3 ? 0.25 : 0;
      const pt = sp.pos
        .clone()
        .addScaledVector(sp.right, f * sp.halfWidth)
        .addScaledVector(sp.up, colHeights[j] + bridgeLip);
      roadPositions.push(pt.x, pt.y, pt.z);
      roadUvs.push((f + 1.42) / 2.84, vCoord);

      const af = Math.abs(f);
      const c = sp.isBridge && af < 1.05
        ? cWoodTint
        : sp.isIce && af < 0.88
        ? cIceTint
        : af >= 1.32
        ? cOuter
        : af >= 1.04
        ? cBank
        : af >= 0.68
        ? cLoose
        : Math.abs(af - 0.36) < 0.05
        ? cRut
        : cPacked;
      roadColors.push(c.r, c.g, c.b);
    }
    if (i < SAMPLE_COUNT) {
      const rowA = i * cols;
      const rowB = (i + 1) * cols;
      for (let j = 0; j < cols - 1; j++) {
        // Check winding: (rowA+j, rowA+j+1, rowB+j) -> normal points along +up!
        roadIndices.push(rowA + j, rowA + j + 1, rowB + j);
        roadIndices.push(rowA + j + 1, rowB + j + 1, rowB + j);
      }
    }
  }
  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
  roadGeo.setAttribute('color', new THREE.Float32BufferAttribute(roadColors, 3));
  roadGeo.setIndex(roadIndices);
  roadGeo.computeVertexNormals();
  // Verify outward normals point upward; flip indices automatically if a reversed spline ever inverted them
  const nAttr = roadGeo.getAttribute('normal') as THREE.BufferAttribute;
  let nySum = 0;
  for (let i = 0; i < nAttr.count; i++) nySum += nAttr.getY(i);
  if (nySum < 0) {
    const idxArr = roadGeo.getIndex()!.array as Uint16Array | Uint32Array;
    for (let i = 0; i < idxArr.length; i += 3) {
      const tmp = idxArr[i + 1];
      idxArr[i + 1] = idxArr[i + 2];
      idxArr[i + 2] = tmp;
    }
    roadGeo.getIndex()!.needsUpdate = true;
    roadGeo.computeVertexNormals();
  }
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  roadMesh.castShadow = false;
  group.add(roadMesh);

  // Glossy ice overlay sheet flush over slippery ice patch segments
  const iceBasis = new THREE.Matrix4();
  for (let i = 0; i < SAMPLE_COUNT; i += 2) {
    const sp = samples[i];
    if (!sp.isIce) continue;
    const sp2 = samples[(i + 2) % SAMPLE_COUNT];
    const len = sp.pos.distanceTo(sp2.pos) + 0.65;
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(sp.halfWidth * 1.72, len), iceMat);
    const midPos = sp.pos.clone().lerp(sp2.pos, 0.5).addScaledVector(sp.up, 0.08);
    slab.position.copy(midPos);
    const localX = new THREE.Vector3().crossVectors(sp.up, sp.tangent).normalize();
    iceBasis.makeBasis(localX, sp.up, sp.tangent);
    slab.quaternion.setFromRotationMatrix(iceBasis);
    slab.rotateX(-Math.PI / 2);
    slab.receiveShadow = true;
    group.add(slab);
  }

  // 2) Heightmap Alpine Terrain with Surrounding Mountains & Valleys
  const tSegs = options.quality === 'low' ? 56 : 84;
  const terrainGeo = new THREE.PlaneGeometry(980, 980, tSegs, tSegs);
  terrainGeo.rotateX(-Math.PI / 2);
  const tPos = terrainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i);
    // Find nearest track sample to carve a clean bed beneath the road
    let minD = 9999;
    let roadY = 0;
    for (let k = 0; k < SAMPLE_COUNT; k += 4) {
      const sp = samples[k];
      const d = Math.hypot(x - sp.pos.x, z - sp.pos.z);
      if (d < minD) {
        minD = d;
        roadY = sp.pos.y;
      }
    }
    const distCenter = Math.hypot(x, z);
    const ridgeNoise =
      Math.sin(x * 0.017) * Math.cos(z * 0.015) * 18 +
      Math.sin(x * 0.041 + z * 0.029) * 8;
    const outerPeak = distCenter > 290 ? Math.pow((distCenter - 290) / 145, 1.85) * 88 : 0;
    const naturalH = ridgeNoise + outerPeak - 4;
    let h = naturalH;
    if (minD < 28) {
      h = roadY - 2.2;
    } else if (minD < 62) {
      const blend = (minD - 28) / 34;
      h = THREE.MathUtils.lerp(roadY - 2.2, naturalH, blend * blend);
    }
    tPos.setY(i, h);
  }
  terrainGeo.computeVertexNormals();
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  const groundRaycaster = new THREE.Raycaster();
  const groundOrigin = new THREE.Vector3();
  const groundDown = new THREE.Vector3(0, -1, 0);
  const groundHits: THREE.Intersection[] = [];
  const groundMeshes = [roadMesh, terrainMesh];
  const groundHeightAt = (x: number, z: number, fallbackY: number) => {
    groundOrigin.set(x, Math.max(100, fallbackY + 120), z);
    groundRaycaster.set(groundOrigin, groundDown);
    groundRaycaster.far = 260;
    groundHits.length = 0;
    groundRaycaster.intersectObjects(groundMeshes, false, groundHits);
    return groundHits[0]?.point.y ?? fallbackY;
  };
  const anchorToGround = (object: THREE.Object3D) => {
    group.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(object);
    const groundY = groundHeightAt(object.position.x, object.position.z, object.position.y);
    object.position.y += groundY - bounds.min.y;
  };

  // 3) Frozen Sapphire Lake + Animated Waterfall Stream Shader
  const waterUniforms = { uTime: { value: 0 } };
  const streamMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: waterUniforms.uTime,
      uColorA: { value: new THREE.Color('#0c4a6e') },
      uColorB: { value: new THREE.Color('#7dd3fc') },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec2 vUv;
      void main() {
        float flow = sin((vUv.y * 18.0 - uTime * 3.8) + sin(vUv.x * 12.0 + uTime) * 0.6);
        float foam = smoothstep(0.65, 1.0, flow);
        vec3 col = mix(uColorA, uColorB, foam * 0.72 + 0.12);
        gl_FragColor = vec4(col, 0.88);
      }
    `,
    transparent: true,
  });

  // Frozen reflective lake inside track loop
  const lake = new THREE.Mesh(new THREE.CircleGeometry(72, 36), iceMat);
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(55, -0.6, -28);
  lake.receiveShadow = true;
  group.add(lake);

  // Wooden bridge + animated stream & waterfall crossing at t ≈ 0.26
  const bridgeCenter = samples[Math.floor(SAMPLE_COUNT * 0.26)];
  const streamMesh = new THREE.Mesh(new THREE.PlaneGeometry(24, 150), streamMat);
  streamMesh.position.copy(bridgeCenter.pos).add(new THREE.Vector3(0, -3.4, 0));
  streamMesh.rotation.x = -Math.PI / 2;
  streamMesh.rotation.z = Math.atan2(bridgeCenter.right.x, bridgeCenter.right.z);
  group.add(streamMesh);

  // Waterfall cliff cascade off the bridge side
  const waterfall = new THREE.Mesh(new THREE.PlaneGeometry(22, 28), streamMat);
  waterfall.position
    .copy(bridgeCenter.pos)
    .addScaledVector(bridgeCenter.right, -52)
    .add(new THREE.Vector3(0, -14, 0));
  waterfall.lookAt(bridgeCenter.pos);
  group.add(waterfall);

  // Wooden bridge side trestles & plank deck beams
  for (let i = Math.floor(SAMPLE_COUNT * 0.22); i <= Math.floor(SAMPLE_COUNT * 0.30); i += 2) {
    const sp = samples[i % SAMPLE_COUNT];
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.65, 5.2, 0.65), woodMat);
      post.position.copy(sp.pos).addScaledVector(sp.right, side * (sp.halfWidth + 0.9)).add(new THREE.Vector3(0, -0.6, 0));
      group.add(post);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 9.2), woodMat);
      rail.position.copy(sp.pos).addScaledVector(sp.right, side * (sp.halfWidth + 0.9)).add(new THREE.Vector3(0, 1.5, 0));
      rail.lookAt(sp.pos.clone().add(sp.tangent).addScaledVector(sp.right, side * (sp.halfWidth + 0.9)).add(new THREE.Vector3(0, 1.5, 0)));
      group.add(rail);
    }
  }

  // 4) Ice-Cave Tunnel Arch Section (t ≈ 0.58..0.67)
  for (let i = Math.floor(SAMPLE_COUNT * 0.58); i <= Math.floor(SAMPLE_COUNT * 0.67); i += 2) {
    const sp = samples[i % SAMPLE_COUNT];
    const rib = new THREE.Mesh(new THREE.TorusGeometry(sp.halfWidth + 1.8, 1.7, 7, 14, Math.PI), iceMat);
    rib.position.copy(sp.pos).addScaledVector(sp.up, -0.6);
    rib.lookAt(sp.pos.clone().add(sp.tangent));
    group.add(rib);
  }

  // 5) Starting Gantry with live 3-2-1-GO Signal Lights + Checkered Finish Line
  const startSp = samples[0];
  const gantry = new THREE.Group();
  gantry.position.copy(startSp.pos);
  gantry.lookAt(startSp.pos.clone().add(startSp.tangent));
  for (const side of [-1, 1]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(1.5, 11.2, 1.8), woodMat);
    tower.position.set(side * (startSp.halfWidth + 1.6), 5.6, 0);
    tower.castShadow = true;
    gantry.add(tower);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(startSp.halfWidth * 2 + 5.2, 2.2, 1.6), woodMat);
  beam.position.set(0, 10.6, 0);
  beam.castShadow = true;
  gantry.add(beam);

  const checkerTex = makeCheckeredCanvasTexture();
  const checkerMat = new THREE.MeshBasicMaterial({ map: checkerTex, side: THREE.DoubleSide });
  const checkerLineMat = new THREE.MeshBasicMaterial({
    map: checkerTex,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(startSp.halfWidth * 1.9, 1.9), checkerMat);
  banner.position.set(0, 10.6, 0.85);
  gantry.add(banner);
  const finishLine = new THREE.Mesh(new THREE.PlaneGeometry(startSp.halfWidth * 1.95, 4.2), checkerLineMat);
  finishLine.rotation.x = -Math.PI / 2;
  finishLine.position.set(0, 0.14, 0);
  gantry.add(finishLine);

  const gantryLights: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 10, 10),
      new THREE.MeshBasicMaterial({ color: '#334155' })
    );
    bulb.position.set((i - 1.5) * 1.8, 9.0, 0.88);
    gantry.add(bulb);
    gantryLights.push(bulb);
  }
  group.add(gantry);

  const checkpointS = GAME_FEEL.race.checkpointFractions.map(
    (fraction) => fraction * totalLength
  );
  const checkpointGates: THREE.Group[] = [];
  const checkpointMaterial = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    metalness: 0.55,
    roughness: 0.34,
  });
  const checkpointAccent = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    emissive: '#0284c7',
    emissiveIntensity: 0.65,
    metalness: 0.25,
    roughness: 0.3,
  });
  const beaconMat = new THREE.MeshBasicMaterial({ color: '#fbbf24' });
  checkpointS.forEach((s) => {
    const sp = sampleAtS(s);
    const gate = new THREE.Group();
    gate.position.copy(sp.pos);
    gate.lookAt(sp.pos.clone().add(sp.tangent));
    const postGeometry = new THREE.CylinderGeometry(0.28, 0.36, GAME_FEEL.race.checkpointGateHeight + 1.2, 10);
    const beamGeometry = new THREE.BoxGeometry(sp.halfWidth * 2 + 2.4, 0.72, 0.52);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(postGeometry, checkpointMaterial);
      post.position.set(side * (sp.halfWidth + 1.15), (GAME_FEEL.race.checkpointGateHeight + 1.2) / 2, 0);
      post.castShadow = true;
      gate.add(post);
    }
    const beam = new THREE.Mesh(beamGeometry, checkpointAccent);
    beam.position.y = GAME_FEEL.race.checkpointGateHeight + 0.9;
    beam.castShadow = true;
    gate.add(beam);
    const cpBanner = new THREE.Mesh(new THREE.PlaneGeometry(sp.halfWidth * 1.95, 0.95), checkerMat);
    cpBanner.position.set(0, GAME_FEEL.race.checkpointGateHeight + 0.9, 0.28);
    gate.add(cpBanner);
    const cpBannerBack = cpBanner.clone();
    cpBannerBack.position.z = -0.28;
    cpBannerBack.rotation.y = Math.PI;
    gate.add(cpBannerBack);
    for (const side of [-1, 1]) {
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 10), beaconMat);
      beacon.position.set(side * (sp.halfWidth + 1.15), GAME_FEEL.race.checkpointGateHeight + 1.5, 0);
      gate.add(beacon);
    }
    group.add(gate);
    checkpointGates.push(gate);
  });

  // 6) Zone-Based Deliberate Scenery (Village Cabins + Bonfire, Grandstands, Pines, Rock Walls, Flags, Torches)
  const flickerLights: BuiltRaceTrack['flickerLights'] = [];
  const flags: THREE.Mesh[] = [];
  const crowdAnchors: CrowdAnchor[] = [];
  const flameMat = new THREE.MeshBasicMaterial({ color: '#ff8a2b' });

  // Village Start/Finish Grandstand + Cabins + Roaring Bonfire
  const villageOffsets: Array<[number, number, number]> = [
    [-26, 0, -24], [-34, 0, -8], [26, 0, -20], [32, 0, 18],
  ];
  villageOffsets.forEach(([ox, oy, oz], idx) => {
    const cabin = makeAlpineCabin(woodMat, rockMat, snowCapMat, theme.lanternColor);
    cabin.group.position.copy(startSp.pos).addScaledVector(startSp.right, ox).addScaledVector(startSp.tangent, oz);
    cabin.group.position.y += oy - 0.5;
    cabin.group.lookAt(startSp.pos);
    group.add(cabin.group);
    anchorToGround(cabin.group);
    if (idx < 2) {
      const pLight = new THREE.PointLight(theme.lanternColor, 26, 38, 1.5);
      pLight.position.copy(cabin.group.position).add(new THREE.Vector3(0, 5.2, 0));
      group.add(pLight);
      flickerLights.push({ light: pLight, baseIntensity: 26, phase: idx * 2.1 });
    }
  });

  // Grandstands tucked right beside the Start/Finish barriers with roof canopies & banners
  const canopyMat = new THREE.MeshStandardMaterial({
    color: theme.isNightVariant ? '#1e3a8a' : '#0284c7',
    roughness: 0.72,
    metalness: 0.12,
  });
  for (const side of [-1, 1]) {
    const stand = new THREE.Group();
    const standCrowdStart = crowdAnchors.length;
    const deckPos = startSp.pos
      .clone()
      .addScaledVector(startSp.right, side * (startSp.halfWidth + 4.2))
      .addScaledVector(startSp.tangent, 12);
    stand.position.copy(deckPos);
    stand.lookAt(startSp.pos.clone().addScaledVector(startSp.tangent, 12));
    for (let tier = 0; tier < 4; tier++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(28, 0.92, 2.5), woodMat);
      step.position.set(0, tier * 1.38 + 0.5, -tier * 1.95);
      step.castShadow = true;
      step.receiveShadow = true;
      stand.add(step);
      // Cheering spectators packed across each grandstand tier (varied poses/props)
      for (let seat = -12.4; seat <= 12.4; seat += 1.65) {
        const local = new THREE.Vector3(seat + (Math.random() - 0.5) * 0.3, tier * 1.38 + 0.96, -tier * 1.95);
        stand.localToWorld(local);
        const hSeed = Math.abs(Math.round(seat * 3 + tier * 7 + (side > 0 ? 13 : 0)));
        const isFlag = hSeed % 6 === 0;
        crowdAnchors.push({
          position: local,
          lookAt: startSp.pos.clone().addScaledVector(startSp.tangent, 12),
          animState: (isFlag ? 5 : hSeed % 5) as CrowdAnchor['animState'],
          phase: Math.random() * Math.PI * 2,
          speed: 0.8 + Math.random() * 0.45,
          scale: 0.9 + Math.random() * 0.22,
          colorIndex: (hSeed + Math.floor(Math.random() * 15)) % 15,
          prop: isFlag ? 'flag' : 'none',
        });
      }
    }
    // Roof canopy poles + awning overhead
    for (const px of [-13.2, 0, 13.2]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 7.6, 8), woodMat);
      pillar.position.set(px, 4.1, -6.2);
      stand.add(pillar);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(29.2, 0.48, 8.2), canopyMat);
    roof.position.set(0, 7.9, -2.9);
    roof.rotation.x = 0.14;
    roof.castShadow = true;
    stand.add(roof);
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(29.4, 0.72, 0.28), checkerMat);
    fascia.position.set(0, 7.25, 1.1);
    stand.add(fascia);
    // Safety front rail keeping spectators behind barrier visually
    const rail = new THREE.Mesh(new THREE.BoxGeometry(28.4, 0.18, 0.18), checkpointMaterial);
    rail.position.set(0, 1.65, 1.15);
    stand.add(rail);

    group.add(stand);
    const standYBeforeGrounding = stand.position.y;
    anchorToGround(stand);
    const standGroundOffset = stand.position.y - standYBeforeGrounding;
    for (let i = standCrowdStart; i < crowdAnchors.length; i += 1) {
      crowdAnchors[i].position.y += standGroundOffset;
    }
  }

  // Roaring village bonfire near start/finish with fire-lit circle of spectators & torches
  const bonfirePos = startSp.pos.clone().addScaledVector(startSp.right, -18).addScaledVector(startSp.tangent, -8);
  const firePit = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.2, 0.65, 10), rockMat);
  firePit.position.copy(bonfirePos);
  group.add(firePit);
  anchorToGround(firePit);
  const fireY = firePit.position.y;
  const fireFlame = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.6, 7), flameMat);
  fireFlame.position.set(bonfirePos.x, fireY + 1.5, bonfirePos.z);
  group.add(fireFlame);
  const fireLight = new THREE.PointLight('#ff7b1c', 55, 58, 1.4);
  fireLight.position.set(bonfirePos.x, fireY + 3.2, bonfirePos.z);
  group.add(fireLight);
  flickerLights.push({ light: fireLight, flame: fireFlame, baseIntensity: 55, phase: 0.4 });
  for (let i = 0; i < 16; i++) {
    const ring = i < 10 ? 3.8 : 6.1;
    const a = (i / (i < 10 ? 10 : 6)) * Math.PI * 2 + (i < 10 ? 0 : 0.35);
    const cx = bonfirePos.x + Math.cos(a) * ring;
    const cz = bonfirePos.z + Math.sin(a) * ring;
    crowdAnchors.push({
      position: new THREE.Vector3(cx, groundHeightAt(cx, cz, fireY), cz),
      lookAt: i % 3 === 0 ? bonfirePos.clone() : startSp.pos.clone(),
      animState: (i % 5) as CrowdAnchor['animState'],
      phase: Math.random() * 6.28,
      speed: 0.8 + Math.random() * 0.42,
      scale: 0.9 + Math.random() * 0.22,
      colorIndex: i % 15,
      prop: i % 4 === 0 ? 'torch' : i % 5 === 1 ? 'flag' : 'none',
      nearFire: true,
    });
  }

  // Key crowd clusters tightly lining barriers around corners, bridge, hairpin, cave, and finish
  const zones: TrackZoneMarker[] = [
    { t: 0.0, label: 'Village Start / Finish', crowdCount: 48, hasFire: true, hasGrandstand: true },
    { t: 0.14, label: 'Timberline Sweep', crowdCount: 38, hasFire: true },
    { t: 0.26, label: 'Waterfall Bridge', crowdCount: 34, hasFire: true },
    { t: 0.38, label: 'Pine Ridge Bend', crowdCount: 28, hasFire: false },
    { t: 0.48, label: 'Glacier Hairpin', crowdCount: 46, hasFire: true },
    { t: 0.62, label: 'Ice Cave Tunnel', crowdCount: 20 },
    { t: 0.74, label: 'Frost Chicanes', crowdCount: 28, hasFire: true },
    { t: 0.86, label: 'Final Ascent', crowdCount: 38, hasFire: true },
  ];

  zones.slice(1).forEach((zone, zIdx) => {
    const sp = samples[Math.floor(zone.t * SAMPLE_COUNT) % SAMPLE_COUNT];
    for (let i = 0; i < zone.crowdCount; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const row = Math.floor(i / 2) % 2;
      const spread = (i / zone.crowdCount - 0.5) * 38;
      const pos = sp.pos
        .clone()
        .addScaledVector(sp.right, side * (sp.halfWidth + 2.05 + row * 1.45))
        .addScaledVector(sp.tangent, spread);
      pos.y = groundHeightAt(pos.x, pos.z, pos.y);
      const isTorch = Boolean(zone.hasFire && i < 6 && i % 2 === 0);
      const isFlag = !isTorch && i % 6 === 0;
      crowdAnchors.push({
        position: pos,
        lookAt: sp.pos.clone(),
        animState: (isFlag ? 5 : (i + zIdx) % 5) as CrowdAnchor['animState'],
        phase: Math.random() * 6.28,
        speed: 0.78 + Math.random() * 0.48,
        scale: 0.88 + Math.random() * 0.24,
        colorIndex: (i * 3 + zIdx * 5) % 15,
        prop: isTorch ? 'torch' : isFlag ? 'flag' : 'none',
        nearFire: Boolean(zone.hasFire && i < 8),
      });
    }
    if (zone.hasFire) {
      const torchPos = sp.pos.clone().addScaledVector(sp.right, sp.halfWidth + 2.8);
      const tGroup = new THREE.Group();
      tGroup.position.copy(torchPos);
      const tPost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 3.2, 6), woodMat);
      tPost.position.set(0, 1.6, 0);
      tGroup.add(tPost);
      const tFlame = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.1, 6), flameMat);
      tFlame.position.set(0, 3.6, 0);
      tGroup.add(tFlame);
      group.add(tGroup);
      anchorToGround(tGroup);
      const tLight = new THREE.PointLight(theme.lanternColor, 34, 40, 1.5);
      tLight.position.set(tGroup.position.x, tGroup.position.y + 4.1, tGroup.position.z);
      group.add(tLight);
      flickerLights.push({ light: tLight, flame: tFlame, baseIntensity: 34, phase: zIdx * 1.9 });
    }
  });

  // 7) Hero Landmarks (unique unmistakable silhouette per track)
  let lighthouseBeam: THREE.Object3D | undefined;
  const lmSp = samples[Math.floor(SAMPLE_COUNT * 0.44)];
  const lmPos = lmSp.pos.clone().addScaledVector(lmSp.right, -34);
  lmPos.y = groundHeightAt(lmPos.x, lmPos.z, lmPos.y);

  if (theme.landmarkType === 'tusk_arch') {
    const archMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.42, metalness: 0.08 });
    for (const side of [-1, 1]) {
      const tusk = new THREE.Mesh(new THREE.TorusGeometry(18, 1.9, 10, 26, Math.PI * 0.56), archMat);
      tusk.position.copy(lmSp.pos).addScaledVector(lmSp.right, side * 1.6).add(new THREE.Vector3(0, -1, 0));
      tusk.lookAt(lmSp.pos.clone().add(lmSp.tangent));
      tusk.rotation.z = side > 0 ? Math.PI * 0.45 : Math.PI * 0.04;
      group.add(tusk);
    }
  } else if (theme.landmarkType === 'lighthouse') {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 5.2, 34, 14), rockMat);
    tower.position.copy(lmPos).add(new THREE.Vector3(0, 17, 0));
    group.add(tower);
    const lanternRoom = new THREE.Mesh(
      new THREE.CylinderGeometry(2.5, 2.5, 3.2, 12),
      new THREE.MeshBasicMaterial({ color: '#fde68a' })
    );
    lanternRoom.position.copy(lmPos).add(new THREE.Vector3(0, 35, 0));
    group.add(lanternRoom);
    const beamPivot = new THREE.Group();
    beamPivot.position.copy(lmPos).add(new THREE.Vector3(0, 35, 0));
    const beamCone = new THREE.Mesh(
      new THREE.ConeGeometry(9, 78, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#fef08a',
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    beamCone.rotation.z = Math.PI / 2;
    beamCone.position.x = 39;
    beamPivot.add(beamCone);
    group.add(beamPivot);
    lighthouseBeam = beamPivot;
  } else {
    const ruin = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.6, 26, 9), rockMat);
    ruin.position.copy(lmPos).add(new THREE.Vector3(0, 13, 0));
    group.add(ruin);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(3.2, 6, 7), flameMat);
    cap.position.copy(lmPos).add(new THREE.Vector3(0, 28, 0));
    group.add(cap);
    const bLight = new THREE.PointLight('#fb923c', 65, 95, 1.3);
    bLight.position.copy(lmPos).add(new THREE.Vector3(0, 30, 0));
    group.add(bLight);
    flickerLights.push({ light: bLight, flame: cap, baseIntensity: 65, phase: 1.2 });
  }

  // 8) Dense Pine Forests outside curves (multi-tier 3D pines + generated billboard sprites!)
  const billboardMat = new THREE.MeshBasicMaterial({
    map: assets.pineBillboardMap,
    transparent: true,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
  });
  const detailedPines: Array<{
    position: THREE.Vector3;
    groundY: number;
    scale: number;
    rotation: number;
  }> = [];
  const billboardPines: Array<{
    position: THREE.Vector3;
    groundY: number;
    height: number;
    width: number;
    rotation: number;
  }> = [];
  const pineStep =
    options.quality === 'low'
      ? 5
      : options.quality === 'high'
      ? GAME_FEEL.visuals.roadsidePineStepHigh
      : GAME_FEEL.visuals.roadsidePineStepMedium;
  for (let i = 0; i < SAMPLE_COUNT; i += pineStep) {
    const sp = samples[i];
    if (sp.isBridge || sp.isTunnel) continue;
    for (const side of [-1, 1]) {
      const dist = sp.halfWidth + 6.8 + ((i * 7 + (side > 0 ? 3 : 0)) % 16);
      const pos = sp.pos.clone().addScaledVector(sp.right, side * dist);
      if (i % (pineStep * 2) === 0) {
        detailedPines.push({
          position: pos,
          groundY: groundHeightAt(pos.x, pos.z, pos.y),
          scale: 0.92 + ((i * 13) % 48) / 100,
          rotation: (i * 1.7) % 6.28,
        });
      } else {
        const h = 13 + (i % 7);
        billboardPines.push({
          position: pos,
          groundY: groundHeightAt(pos.x, pos.z, pos.y),
          height: h,
          width: h * 0.85,
          rotation: i * 0.9,
        });
      }
    }
  }

  const pineDummy = new THREE.Object3D();
  if (detailedPines.length > 0) {
    const trunkInstances = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.28, 0.52, 5.2, 7),
      barkMat,
      detailedPines.length
    );
    trunkInstances.castShadow = false;
    for (let index = 0; index < detailedPines.length; index += 1) {
      const pine = detailedPines[index];
      pineDummy.position.set(
        pine.position.x,
        pine.groundY + 2.6 * pine.scale,
        pine.position.z
      );
      pineDummy.rotation.set(0, pine.rotation, 0);
      pineDummy.scale.setScalar(pine.scale);
      pineDummy.updateMatrix();
      trunkInstances.setMatrixAt(index, pineDummy.matrix);
    }
    trunkInstances.instanceMatrix.needsUpdate = true;
    trunkInstances.computeBoundingSphere();
    group.add(trunkInstances);

    const tiers = [
      { y: 3.1, radius: 3.1, height: 3.2 },
      { y: 5.0, radius: 2.55, height: 3.0 },
      { y: 6.7, radius: 1.95, height: 2.7 },
      { y: 8.2, radius: 1.35, height: 2.4 },
      { y: 9.5, radius: 0.78, height: 2.0 },
    ];
    tiers.forEach((tier, tierIndex) => {
      const boughInstances = new THREE.InstancedMesh(
        new THREE.ConeGeometry(tier.radius, tier.height, 9),
        foliageMat,
        detailedPines.length
      );
      const snowInstances = new THREE.InstancedMesh(
        new THREE.ConeGeometry(tier.radius * 0.94, tier.height * 0.42, 9),
        snowCapMat,
        detailedPines.length
      );
      boughInstances.castShadow = false;
      snowInstances.castShadow = false;
      for (let index = 0; index < detailedPines.length; index += 1) {
        const pine = detailedPines[index];
        pineDummy.position.set(
          pine.position.x,
          pine.groundY + tier.y * pine.scale,
          pine.position.z
        );
        pineDummy.rotation.set(0, pine.rotation + tierIndex * 0.65, 0);
        pineDummy.scale.setScalar(pine.scale);
        pineDummy.updateMatrix();
        boughInstances.setMatrixAt(index, pineDummy.matrix);

        pineDummy.position.y =
          pine.groundY + (tier.y + tier.height * 0.24) * pine.scale;
        pineDummy.rotation.y += 0.15;
        pineDummy.updateMatrix();
        snowInstances.setMatrixAt(index, pineDummy.matrix);
      }
      boughInstances.instanceMatrix.needsUpdate = true;
      snowInstances.instanceMatrix.needsUpdate = true;
      boughInstances.computeBoundingSphere();
      snowInstances.computeBoundingSphere();
      group.add(boughInstances, snowInstances);
    });
  }

  if (billboardPines.length > 0) {
    const billboardInstances = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      billboardMat,
      billboardPines.length * 2
    );
    billboardInstances.castShadow = false;
    let instanceIndex = 0;
    for (const pine of billboardPines) {
      pineDummy.position.set(
        pine.position.x,
        pine.groundY + pine.height * 0.48,
        pine.position.z
      );
      pineDummy.scale.set(pine.width, pine.height, 1);
      pineDummy.rotation.set(0, pine.rotation, 0);
      pineDummy.updateMatrix();
      billboardInstances.setMatrixAt(instanceIndex++, pineDummy.matrix);
      pineDummy.rotation.y += Math.PI / 2;
      pineDummy.updateMatrix();
      billboardInstances.setMatrixAt(instanceIndex++, pineDummy.matrix);
    }
    billboardInstances.instanceMatrix.needsUpdate = true;
    billboardInstances.computeBoundingSphere();
    group.add(billboardInstances);
  }

  // Snow-capped guardrails, waving flags & rocky cliffs on tight turns
  const flagMat = new THREE.MeshStandardMaterial({ color: '#f97316', side: THREE.DoubleSide, roughness: 0.55 });
  const barrierMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.76, metalness: 0.12 });
  const barrierSnowMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.84 });
  const barrierPostGeo = new THREE.BoxGeometry(0.18, 0.9, 0.18);
  const barrierRailGeo = new THREE.CylinderGeometry(0.23, 0.23, 5.2, 8);
  const barrierCapGeo = new THREE.BoxGeometry(0.44, 0.12, 5.2);
  for (let i = 0; i < SAMPLE_COUNT; i += 5) {
    const sp = samples[i];
    if (Math.abs(sp.bank) > 0.075 && !sp.isBridge) {
      const outSide = sp.bank > 0 ? -1 : 1;
      const barrierPos = sp.pos.clone().addScaledVector(sp.right, outSide * (sp.halfWidth + 1.2));
      const railGroup = new THREE.Group();
      railGroup.position.copy(barrierPos);
      railGroup.lookAt(barrierPos.clone().add(sp.tangent));
      for (const z of [-1.8, 0, 1.8]) {
        const post = new THREE.Mesh(barrierPostGeo, barrierMat);
        post.position.set(0, 0.45, z);
        railGroup.add(post);
      }
      const rail = new THREE.Mesh(barrierRailGeo, barrierMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.y = 0.78;
      railGroup.add(rail);
      const cap = new THREE.Mesh(barrierCapGeo, barrierSnowMat);
      cap.position.y = 1.04;
      railGroup.add(cap);
      group.add(railGroup);
      anchorToGround(railGroup);

      if (i % 10 === 0) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(3.2 + (i % 3), 1), rockMat);
        rock.position.copy(sp.pos).addScaledVector(sp.right, outSide * (sp.halfWidth + 6.5));
        rock.scale.set(1.15, 1.25, 1.45);
        group.add(rock);
        anchorToGround(rock);
      }
    }
    if (i % 10 === 0) {
      const side = (i / 10) % 2 === 0 ? 1 : -1;
      const pPos = sp.pos.clone().addScaledVector(sp.right, side * (sp.halfWidth + 2.0));
      const flagGroup = new THREE.Group();
      flagGroup.position.copy(pPos);
      flagGroup.rotation.y = Math.atan2(sp.tangent.x, sp.tangent.z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 5.4, 5), woodMat);
      pole.position.set(0, 2.7, 0);
      flagGroup.add(pole);
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.05, 4, 1), flagMat);
      fl.position.set(1.1, 4.75, 0);
      flagGroup.add(fl);
      group.add(flagGroup);
      anchorToGround(flagGroup);
      flags.push(fl);
    }
  }

  // Dense roadside boulders / snow drifts just outside the snowbanks for crisp parallax speed cues
  const boulderMax = SAMPLE_COUNT;
  const boulderInstances = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1.15, 0),
    rockMat,
    boulderMax
  );
  const boulderDummy = new THREE.Object3D();
  let boulderIndex = 0;
  for (let i = 0; i < SAMPLE_COUNT; i += 2) {
    const sp = samples[i];
    if (sp.isBridge || sp.isTunnel) continue;
    const side = i % 4 === 0 ? 1 : -1;
    const offset = sp.halfWidth + 3.4 + ((i * 11) % 30) * 0.12;
    const bx = sp.pos.x + sp.right.x * side * offset;
    const bz = sp.pos.z + sp.right.z * side * offset;
    const by = groundHeightAt(bx, bz, sp.pos.y);
    const sx = 0.7 + ((i * 17) % 10) * 0.1;
    const sy = 0.55 + ((i * 7) % 10) * 0.08;
    const sz = 0.75 + ((i * 13) % 10) * 0.11;
    boulderDummy.position.set(bx, by + sy * 0.35, bz);
    boulderDummy.rotation.set(i * 0.4, i * 1.1, i * 0.25);
    boulderDummy.scale.set(sx, sy, sz);
    boulderDummy.updateMatrix();
    boulderInstances.setMatrixAt(boulderIndex++, boulderDummy.matrix);
  }
  boulderInstances.count = boulderIndex;
  boulderInstances.instanceMatrix.needsUpdate = true;
  boulderInstances.computeBoundingSphere();
  group.add(boulderInstances);

  // High-frequency roadside snow poles with alternating amber turn / cyan straight reflector caps
  const markerCount = Math.ceil(SAMPLE_COUNT / GAME_FEEL.visuals.roadsideMarkerStep) * 2;
  const markerPost = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.11, GAME_FEEL.visuals.roadsideMarkerHeight, 0.11),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.72 }),
    markerCount
  );
  const markerCaps = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.22, 0.26, 0.18),
    new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    markerCount
  );
  markerPost.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  markerCaps.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  const markerDummy = new THREE.Object3D();
  const cyanCapColor = new THREE.Color('#38bdf8');
  const amberCapColor = new THREE.Color('#fb923c');
  let markerIndex = 0;
  for (let i = 0; i < SAMPLE_COUNT; i += GAME_FEEL.visuals.roadsideMarkerStep) {
    const sp = samples[i];
    if (sp.isTunnel) continue;
    const isTurnOuter = Math.abs(sp.bank) > 0.06;
    const outerSide = sp.bank > 0 ? -1 : 1;
    for (const side of [-1, 1]) {
      const x = sp.pos.x + sp.right.x * side * (sp.halfWidth + GAME_FEEL.visuals.roadsideMarkerOffset);
      const z = sp.pos.z + sp.right.z * side * (sp.halfWidth + GAME_FEEL.visuals.roadsideMarkerOffset);
      const groundY = groundHeightAt(x, z, sp.pos.y);
      markerDummy.position.set(x, groundY + GAME_FEEL.visuals.roadsideMarkerHeight / 2, z);
      markerDummy.rotation.set(0, Math.atan2(sp.tangent.x, sp.tangent.z), 0);
      markerDummy.updateMatrix();
      markerPost.setMatrixAt(markerIndex, markerDummy.matrix);
      markerDummy.position.y += GAME_FEEL.visuals.roadsideMarkerHeight * 0.36;
      markerDummy.updateMatrix();
      markerCaps.setMatrixAt(markerIndex, markerDummy.matrix);
      markerCaps.setColorAt(
        markerIndex,
        isTurnOuter && side === outerSide ? amberCapColor : cyanCapColor
      );
      markerIndex += 1;
    }
  }
  markerPost.count = markerIndex;
  markerCaps.count = markerIndex;
  markerPost.instanceMatrix.needsUpdate = true;
  markerCaps.instanceMatrix.needsUpdate = true;
  if (markerCaps.instanceColor) markerCaps.instanceColor.needsUpdate = true;
  markerPost.computeBoundingSphere();
  markerCaps.computeBoundingSphere();
  group.add(markerPost, markerCaps);

  // 9) Strategic Boost Pads & Pickups (before long straights & risky off-line corners)
  const boostPads: BoostPadZone[] = [];
  const boostMat = new THREE.MeshBasicMaterial({
    color: '#22d3ee',
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const padBasis = new THREE.Matrix4();
  const padLocalX = new THREE.Vector3();
  [0.10, 0.34, 0.56, 0.79, 0.91].forEach((frac, idx) => {
    const sp = sampleAtS(frac * totalLength);
    const lat = idx % 2 === 0 ? 0 : idx % 3 === 0 ? 3.5 : -3.5;
    const pad = new THREE.Group();
    pad.position.copy(sp.pos).addScaledVector(sp.right, lat).addScaledVector(sp.up, 0.16);
    padLocalX.crossVectors(sp.up, sp.tangent).normalize();
    padBasis.makeBasis(padLocalX, sp.up, sp.tangent);
    pad.quaternion.setFromRotationMatrix(padBasis);
    for (let row = -1; row <= 1; row += 1) {
      for (const side of [-1, 1]) {
        const chevron = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 2.3), boostMat);
        chevron.position.set(side * 0.54, 0, row * 1.75);
        chevron.rotation.y = side * 0.58;
        pad.add(chevron);
      }
    }
    group.add(pad);
    boostPads.push({ s: sp.s, lateral: lat, radius: 4.5, mesh: pad });
  });

  const pickupGlowCanvas = document.createElement('canvas');
  pickupGlowCanvas.width = 64;
  pickupGlowCanvas.height = 64;
  const pgCtx = pickupGlowCanvas.getContext('2d')!;
  const pgGrad = pgCtx.createRadialGradient(32, 32, 2, 32, 32, 32);
  pgGrad.addColorStop(0, 'rgba(255,255,255,0.9)');
  pgGrad.addColorStop(0.4, 'rgba(255,255,255,0.35)');
  pgGrad.addColorStop(1, 'rgba(255,255,255,0)');
  pgCtx.fillStyle = pgGrad;
  pgCtx.fillRect(0, 0, 64, 64);
  const pickupGlowTex = new THREE.CanvasTexture(pickupGlowCanvas);

  const pickups: TrackPickup[] = [];
  const pickupDefs: Array<{ frac: number; lat: number; kind: TrackPickup['kind'] }> = [
    { frac: 0.16, lat: -3.8, kind: 'nitro' },
    { frac: 0.25, lat: 0, kind: 'coin' },
    { frac: 0.39, lat: 4.5, kind: 'shield' },
    { frac: 0.52, lat: -4.2, kind: 'nitro' },
    { frac: 0.64, lat: 0, kind: 'coin' },
    { frac: 0.74, lat: 4.0, kind: 'magnet' },
    { frac: 0.86, lat: -2.8, kind: 'nitro' },
  ];
  pickupDefs.forEach((pd, idx) => {
    const sp = sampleAtS(pd.frac * totalLength);
    const pg = new THREE.Group();
    const color =
      pd.kind === 'nitro' ? '#22d3ee' : pd.kind === 'shield' ? '#a855f7' : pd.kind === 'magnet' ? '#10b981' : '#facc15';
    const iconMat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.4,
    });
    const icon = new THREE.Group();
    if (pd.kind === 'coin') {
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.35, 16), iconMat);
      coin.rotation.z = Math.PI / 2;
      icon.add(coin);
    } else if (pd.kind === 'nitro') {
      const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 1.3, 10), iconMat);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.65, 10), iconMat);
      nose.position.y = 0.95;
      icon.add(bottle, nose);
    } else if (pd.kind === 'shield') {
      const shieldShape = new THREE.Shape();
      shieldShape.moveTo(-0.9, 0.85);
      shieldShape.lineTo(0.9, 0.85);
      shieldShape.lineTo(0.75, -0.15);
      shieldShape.lineTo(0, -1.0);
      shieldShape.lineTo(-0.75, -0.15);
      shieldShape.closePath();
      icon.add(new THREE.Mesh(
        new THREE.ExtrudeGeometry(shieldShape, { depth: 0.22, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08 }),
        iconMat
      ));
    } else {
      const magnet = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.24, 8, 18, Math.PI), iconMat);
      magnet.rotation.z = Math.PI;
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.42), iconMat);
      pole.position.set(0.78, 0, 0);
      const otherPole = pole.clone();
      otherPole.position.x = -0.78;
      icon.add(magnet, pole, otherPole);
    }
    pg.add(icon);
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(1.5, 0.08, 6, 24),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.rotation.x = Math.PI / 2;
    pg.add(halo);
    const glowSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: pickupGlowTex,
        color,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    glowSprite.scale.set(4.4, 4.4, 1);
    pg.add(glowSprite);
    const worldPos = sp.pos.clone().addScaledVector(sp.right, pd.lat).addScaledVector(sp.up, 1.75);
    pg.position.copy(worldPos);
    group.add(pg);
    pickups.push({
      id: `pu_${idx}`,
      s: sp.s,
      lateral: pd.lat,
      kind: pd.kind,
      mesh: pg,
      respawnAt: 0,
      wx: worldPos.x,
      wy: worldPos.y,
      wz: worldPos.z,
    });
  });

  // Minimap outline normalized
  const minimapOutline = samples
    .filter((_, idx) => idx % 4 === 0)
    .map((sp) => ({ x: sp.pos.x, z: sp.pos.z }));

  return {
    theme,
    group,
    spline,
    totalLength,
    roadMesh,
    terrainMesh,
    checkpointS,
    checkpointGates,
    samples,
    sampleAtS,
    gantryLights,
    boostPads,
    pickups,
    crowdAnchors,
    zones,
    flickerLights,
    flags,
    waterUniforms,
    lighthouseBeam,
    minimapOutline,
    isReversed: options.isReversed,
    isNight: options.isNight,
    updateDynamic(time: number) {
      waterUniforms.uTime.value = time;
      for (const fl of flickerLights) {
        const pulse = 0.84 + Math.sin(time * 9.5 + fl.phase) * 0.14 + Math.sin(time * 21 + fl.phase) * 0.06;
        fl.light.intensity = fl.baseIntensity * pulse;
        if (fl.flame) {
          fl.flame.scale.set(0.92 + pulse * 0.15, 0.85 + pulse * 0.35, 0.92 + pulse * 0.15);
        }
      }
      for (let i = 0; i < flags.length; i++) {
        flags[i].rotation.y = Math.sin(time * 4.2 + i) * 0.28;
      }
      checkpointGates.forEach((gate, index) => {
        const beam = gate.children[2] as THREE.Mesh;
        (beam.material as THREE.MeshStandardMaterial).emissiveIntensity =
          0.7 + Math.sin(time * 1.5 + index) * 0.2;
      });
      if (lighthouseBeam) {
        lighthouseBeam.rotation.y = time * 0.55;
      }
      for (const p of pickups) {
        p.mesh.visible = time >= p.respawnAt;
        if (p.mesh.visible) {
          p.mesh.rotation.y = time * 2.1;
          p.mesh.position.y = p.wy + Math.sin(time * 3.2 + p.s * 0.1) * 0.32;
        }
      }
    },
    dispose() {
      group.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else if (mat) mat.dispose();
      });
      snowMapClone.dispose();
      snowNormClone.dispose();
      roadMapClone.dispose();
      roadNormClone.dispose();
      checkerTex.dispose();
      pickupGlowTex.dispose();
    },
  };
}
