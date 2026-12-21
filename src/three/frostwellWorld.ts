import * as THREE from 'three';
import {
  FROSTWELL_CAMPFIRES,
  FROSTWELL_CHESTS,
  FROSTWELL_PASS_CAIRNS,
  FROSTWELL_WORLD_ITEMS,
  type FrostwellWeather,
} from '../data/frostwellData';

export interface WorldCollider {
  x: number;
  z: number;
  r: number;
  kind?: 'solid' | 'ice_wall' | 'cave_gate';
  id?: string;
}

export interface ThinIcePatch {
  x: number;
  z: number;
  rx: number;
  rz: number;
  mesh: THREE.Mesh;
}

export interface BrazierHandle {
  id: string;
  orderIndex: number; // 0, 1, 2
  x: number;
  z: number;
  colorHex: string;
  flame: THREE.Mesh;
  light: THREE.PointLight;
}

export interface CampfireHandle {
  id: string;
  name: string;
  x: number;
  z: number;
  flame: THREE.Group;
  light: THREE.PointLight;
  emberPos: THREE.Vector3;
}

export interface FrostwellWorldHandles {
  root: THREE.Group;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  ambientFill: THREE.AmbientLight;
  windowMaterials: THREE.MeshStandardMaterial[];
  banners: THREE.Mesh[];
  chimneySmoke: THREE.Points;
  snowPoints: THREE.Points;
  waterfallMesh: THREE.Mesh;
  waterfallMist: THREE.Points;
  bridgeBrokenGroup: THREE.Group;
  bridgeRepairedGroup: THREE.Group;
  caveGateMesh: THREE.Group;
  iceWallMesh: THREE.Mesh;
  beaconFlame: THREE.Group;
  beaconLight: THREE.PointLight;
  crateMesh: THREE.Mesh;
  plateMesh: THREE.Mesh;
  cairnFlames: Map<string, THREE.Mesh>;
  campfires: Map<string, CampfireHandle>;
  braziers: BrazierHandle[];
  worldItemMeshes: Map<string, THREE.Group>;
  chestMeshes: Map<string, { root: THREE.Group; lid: THREE.Mesh }>;
  thinIcePatches: ThinIcePatch[];
  colliders: WorldCollider[];
  skyDome: THREE.Mesh;
  skyMat: THREE.ShaderMaterial;
  auroraGroup: THREE.Group;
  torchLight: THREE.PointLight;
  update: (
    dt: number,
    elapsed: number,
    dayTime: number,
    weather: FrostwellWeather,
    playerX: number,
    playerZ: number,
    inDarkCave: boolean,
    beaconLit: boolean
  ) => void;
  dispose: () => void;
}

function makeCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSnowTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#dde9f6';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 60; i++) {
        const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
        const y = (Math.sin(i * 78.233) * 24634.6345) % 1;
        const px = Math.abs(x) * s;
        const py = Math.abs(y) * s;
        const rad = 18 + (i % 5) * 12;
        const g = ctx.createRadialGradient(px, py, 2, px, py, rad);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(255,255,255,0.45)' : 'rgba(155,186,220,0.34)');
        g.addColorStop(1, 'rgba(221,233,246,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      // Subtle sparkling ice flecks
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 90; i++) {
        const px = Math.abs(Math.sin(i * 91.7)) * s;
        const py = Math.abs(Math.cos(i * 47.3)) * s;
        ctx.fillRect(px, py, 2, 2);
      }
    },
    18,
    18
  );
}

function createWoodTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#5c3c28';
      ctx.fillRect(0, 0, s, s);
      const planks = 6;
      const ph = s / planks;
      for (let p = 0; p < planks; p++) {
        const y = p * ph;
        ctx.fillStyle = p % 2 === 0 ? '#69442d' : '#533522';
        ctx.fillRect(0, y + 2, s, ph - 4);
        ctx.strokeStyle = 'rgba(25,14,8,0.45)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(s, y);
        ctx.stroke();
        // Grain lines
        ctx.strokeStyle = 'rgba(145,102,72,0.22)';
        ctx.lineWidth = 1.5;
        for (let g = 0; g < 5; g++) {
          ctx.beginPath();
          ctx.moveTo(0, y + 8 + g * 6);
          ctx.bezierCurveTo(s * 0.3, y + 5 + g * 6, s * 0.7, y + 11 + g * 6, s, y + 7 + g * 6);
          ctx.stroke();
        }
      }
    },
    2,
    2
  );
}

function createStoneTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, 0, s, s);
      const rows = 5;
      const rh = s / rows;
      for (let r = 0; r < rows; r++) {
        const off = r % 2 === 0 ? 0 : 32;
        for (let c = -1; c < 4; c++) {
          const x = c * 74 + off;
          const y = r * rh;
          const tone = 72 + ((r * 19 + c * 31 + 100) % 28);
          ctx.fillStyle = `rgb(${tone}, ${tone + 8}, ${tone + 20})`;
          ctx.beginPath();
          ctx.roundRect(x + 3, y + 3, 68, rh - 6, 7);
          ctx.fill();
          ctx.fillStyle = 'rgba(220,238,255,0.14)';
          ctx.fillRect(x + 6, y + 5, 58, 5);
        }
      }
    },
    2,
    2
  );
}

function createCrackedIceTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, s, s);
      grad.addColorStop(0, '#7dd3fc');
      grad.addColorStop(0.5, '#38bdf8');
      grad.addColorStop(1, '#0284c7');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(224,242,254,0.85)';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 8; i++) {
        const sx = (i * 37) % s;
        const sy = (i * 61) % s;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 48, sy + (i % 2 === 0 ? 34 : -28));
        ctx.lineTo(sx + 84, sy + (i % 2 === 0 ? 12 : -44));
        ctx.stroke();
      }
    },
    1,
    1
  );
}

/**
 * Exact continuous world height sampler (used by player, NPCs, physics, props).
 * Seamless transitions across village plateau, lake basin, pass stairs, watchtower summit.
 */
export function sampleFrostwellHeight(x: number, z: number): number {
  // Frozen lake basin (east)
  const lakeDx = (x - 46) / 22;
  const lakeDz = (z + 4) / 18;
  const lakeD = Math.hypot(lakeDx, lakeDz);
  if (lakeD < 1.15) {
    const t = Math.max(0, Math.min(1, (1.15 - lakeD) / 0.35));
    return -0.35 * t;
  }

  // Arched east bridge deck over stream (x ~ 17..27, z ~ -8.5..+0.5)
  if (x >= 16.5 && x <= 27.5 && z >= -8.0 && z <= 0.0) {
    const u = (x - 16.5) / 11;
    return Math.sin(u * Math.PI) * 0.88;
  }

  // Mountain pass climb (z from -30 to -82)
  if (z < -30 && z >= -82 && Math.abs(x) < 26) {
    const t = (-30 - z) / 52;
    return t * 6.2;
  }

  // Ruined Watchtower summit plateau (z < -82)
  if (z < -82) {
    return 6.2;
  }

  // Gentle organic snow rolling outside village center
  const dCenter = Math.hypot(x, z);
  const bump =
    dCenter > 16 && x < 28
      ? Math.sin(x * 0.09) * Math.cos(z * 0.08) * 0.25
      : 0;
  return bump;
}

export function isPointOverStream(x: number, z: number): boolean {
  if (z < -26 || z > 24) return false;
  const streamX = 22 + Math.sin(z * 0.09) * 1.6;
  return Math.abs(x - streamX) < 3.4;
}

export function buildFrostwellWorld(quality: 'low' | 'medium' | 'high' = 'high'): FrostwellWorldHandles {
  const root = new THREE.Group();
  const colliders: WorldCollider[] = [];
  const windowMaterials: THREE.MeshStandardMaterial[] = [];
  const banners: THREE.Mesh[] = [];
  const thinIcePatches: ThinIcePatch[] = [];
  const campfires = new Map<string, CampfireHandle>();
  const braziers: BrazierHandle[] = [];
  const worldItemMeshes = new Map<string, THREE.Group>();
  const chestMeshes = new Map<string, { root: THREE.Group; lid: THREE.Mesh }>();
  const cairnFlames = new Map<string, THREE.Mesh>();
  const disposables: Array<{ dispose: () => void }> = [];

  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  // Shared procedural textures & materials
  const snowTex = track(createSnowTexture());
  const woodTex = track(createWoodTexture());
  const stoneTex = track(createStoneTexture());
  const iceTex = track(createCrackedIceTexture());

  const snowMat = track(
    new THREE.MeshStandardMaterial({ map: snowTex, color: '#e6f0fa', roughness: 0.92, metalness: 0.02 })
  );
  const deepSnowMat = track(
    new THREE.MeshStandardMaterial({ color: '#d0e2f4', roughness: 0.96, metalness: 0.02 })
  );
  const woodMat = track(
    new THREE.MeshStandardMaterial({ map: woodTex, color: '#8f6244', roughness: 0.88, metalness: 0.05 })
  );
  const darkWoodMat = track(
    new THREE.MeshStandardMaterial({ map: woodTex, color: '#4c3222', roughness: 0.92 })
  );
  const stoneMat = track(
    new THREE.MeshStandardMaterial({ map: stoneTex, color: '#8494a8', roughness: 0.9, metalness: 0.06 })
  );
  const darkStoneMat = track(
    new THREE.MeshStandardMaterial({ map: stoneTex, color: '#536275', roughness: 0.95 })
  );
  const tuskMat = track(
    new THREE.MeshStandardMaterial({ color: '#f3e9d2', roughness: 0.55, metalness: 0.08 })
  );
  const iceMat = track(
    new THREE.MeshStandardMaterial({
      color: '#7dd3fc',
      emissive: '#0c4a6e',
      emissiveIntensity: 0.35,
      roughness: 0.16,
      metalness: 0.25,
      transparent: true,
      opacity: 0.88,
    })
  );
  const thinIceMat = track(
    new THREE.MeshStandardMaterial({
      map: iceTex,
      color: '#bae6fd',
      emissive: '#0284c7',
      emissiveIntensity: 0.4,
      roughness: 0.14,
      transparent: true,
      opacity: 0.82,
    })
  );
  const bannerRedMat = track(
    new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.85, side: THREE.DoubleSide })
  );
  const bannerTealMat = track(
    new THREE.MeshStandardMaterial({ color: '#0e7490', roughness: 0.85, side: THREE.DoubleSide })
  );
  const bannerGoldMat = track(
    new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.8, side: THREE.DoubleSide })
  );

  // ---- Sky Dome Shader (day / sunset / night) ----
  const skyMat = track(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#1d4f82') },
        horizonColor: { value: new THREE.Color('#8cb5d9') },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y * 1.65, 0.0, 1.0);
          gl_FragColor = vec4(mix(horizonColor, topColor, pow(h, 0.72)), 1.0);
        }
      `,
    })
  );
  const skyDome = new THREE.Mesh(track(new THREE.SphereGeometry(220, 20, 14)), skyMat);
  root.add(skyDome);

  // ---- Aurora ribbons (fade in at dusk/night or when beacon is lit!) ----
  const auroraGroup = new THREE.Group();
  const auroraMat = track(
    new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  for (let i = 0; i < 3; i++) {
    const ribbon = new THREE.Mesh(track(new THREE.PlaneGeometry(130, 22, 16, 1)), auroraMat);
    const pos = ribbon.geometry.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v++) {
      const px = pos.getX(v);
      pos.setZ(v, Math.sin(px * 0.05 + i * 1.4) * 9);
    }
    ribbon.geometry.computeVertexNormals();
    ribbon.position.set((i - 1) * 32, 46 + i * 6, -110 - i * 12);
    ribbon.rotation.x = 0.25;
    auroraGroup.add(ribbon);
  }
  root.add(auroraGroup);

  // ---- Lighting ----
  const hemiLight = new THREE.HemisphereLight('#a5c9f2', '#263a54', 0.92);
  root.add(hemiLight);
  const ambientFill = new THREE.AmbientLight('#8fb5de', 0.28);
  root.add(ambientFill);
  const sunLight = new THREE.DirectionalLight('#fff2d6', 1.45);
  sunLight.position.set(38, 62, 34);
  if (quality !== 'low') {
    sunLight.castShadow = true;
    const shSize = quality === 'high' ? 1024 : 512;
    sunLight.shadow.mapSize.set(shSize, shSize);
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 220;
    sunLight.shadow.camera.left = -85;
    sunLight.shadow.camera.right = 85;
    sunLight.shadow.camera.top = 115;
    sunLight.shadow.camera.bottom = -55;
    sunLight.shadow.bias = -0.0005;
  }
  root.add(sunLight);

  // Player carryable torch light (follows player inside dark cave & at night)
  const torchLight = new THREE.PointLight('#ff9d42', 0, 22, 1.45);
  root.add(torchLight);

  // ---- Sculpted Snow Terrain ----
  const terrainGeo = track(new THREE.PlaneGeometry(185, 195, 72, 72));
  terrainGeo.rotateX(-Math.PI / 2);
  const tPos = terrainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < tPos.count; i++) {
    const tx = tPos.getX(i);
    const tz = tPos.getZ(i) - 42;
    tPos.setZ(i, tz);
    tPos.setY(i, sampleFrostwellHeight(tx, tz));
  }
  terrainGeo.computeVertexNormals();
  const terrainMesh = new THREE.Mesh(terrainGeo, snowMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // Winding dirt/packed-snow village paths
  const pathMat = track(new THREE.MeshStandardMaterial({ color: '#8f9db0', roughness: 0.98 }));
  const addPathStrip = (pts: Array<[number, number]>, width: number) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, z1] = pts[i];
      const [x2, z2] = pts[i + 1];
      const len = Math.hypot(x2 - x1, z2 - z1);
      const seg = new THREE.Mesh(track(new THREE.BoxGeometry(width, 0.08, len + 0.6)), pathMat);
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      const h1 = sampleFrostwellHeight(x1, z1);
      const h2 = sampleFrostwellHeight(x2, z2);
      seg.position.set(mx, (h1 + h2) * 0.5 + 0.03, mz);
      seg.rotation.y = Math.atan2(x2 - x1, z2 - z1);
      seg.rotation.x = -Math.atan2(h2 - h1, len);
      seg.receiveShadow = true;
      root.add(seg);
    }
  };
  // Village -> Forest
  addPathStrip([[0, 0], [-12, -2], [-25, -5], [-42, -10]], 3.6);
  // Village -> East Bridge -> Lake
  addPathStrip([[0, 0], [12, -3], [18, -4]], 3.4);
  addPathStrip([[26, -4], [35, -5], [46, -4]], 3.4);
  // Lake -> Ice Cave
  addPathStrip([[46, -4], [48, -18], [50, -34]], 3.2);
  // Village -> Howling Pass -> Watchtower
  addPathStrip([[0, -8], [0, -28], [0, -52], [0, -82], [0, -96]], 4.4);

  // ---- Stone Stair Steps climbing Howling Pass ----
  for (let s = 0; s < 22; s++) {
    const sz = -31 - s * 2.3;
    const sy = sampleFrostwellHeight(0, sz);
    const step = new THREE.Mesh(track(new THREE.BoxGeometry(6.8, 0.38, 1.45)), stoneMat);
    step.position.set(Math.sin(s * 0.35) * 1.4, sy - 0.08, sz);
    step.receiveShadow = true;
    step.castShadow = quality !== 'low';
    root.add(step);
  }

  // ---- Helper: Build Cozy Detailed Arctic Hut ----
  const buildHut = (x: number, z: number, rotY: number, scale = 1, bannerMat = bannerRedMat) => {
    const g = new THREE.Group();
    const gy = sampleFrostwellHeight(x, z);
    g.position.set(x, gy, z);
    g.rotation.y = rotY;
    g.scale.setScalar(scale);

    // Stone foundation plinth
    const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(5.6, 0.75, 4.9)), darkStoneMat);
    plinth.position.y = 0.35;
    plinth.castShadow = quality !== 'low';
    plinth.receiveShadow = true;
    g.add(plinth);

    // Timber log cabin walls
    const walls = new THREE.Mesh(track(new THREE.BoxGeometry(5.0, 2.75, 4.3)), woodMat);
    walls.position.y = 2.05;
    walls.castShadow = quality !== 'low';
    walls.receiveShadow = true;
    g.add(walls);

    // Corner log posts for architectural silhouette
    const postGeo = track(new THREE.CylinderGeometry(0.24, 0.27, 2.95, 7));
    for (const sx of [-2.52, 2.52]) {
      for (const sz of [-2.18, 2.18]) {
        const p = new THREE.Mesh(postGeo, darkWoodMat);
        p.position.set(sx, 2.05, sz);
        g.add(p);
      }
    }

    // Overhanging pitched timber roof + thick snow cap
    const roofL = new THREE.Mesh(track(new THREE.BoxGeometry(3.85, 0.32, 5.3)), darkWoodMat);
    roofL.position.set(-1.38, 4.18, 0);
    roofL.rotation.z = 0.62;
    roofL.castShadow = quality !== 'low';
    g.add(roofL);

    const roofR = new THREE.Mesh(track(new THREE.BoxGeometry(3.85, 0.32, 5.3)), darkWoodMat);
    roofR.position.set(1.38, 4.18, 0);
    roofR.rotation.z = -0.62;
    roofR.castShadow = quality !== 'low';
    g.add(roofR);

    const snowRoofL = new THREE.Mesh(track(new THREE.BoxGeometry(3.7, 0.38, 5.15)), snowMat);
    snowRoofL.position.set(-1.32, 4.44, 0);
    snowRoofL.rotation.z = 0.62;
    g.add(snowRoofL);

    const snowRoofR = new THREE.Mesh(track(new THREE.BoxGeometry(3.7, 0.38, 5.15)), snowMat);
    snowRoofR.position.set(1.32, 4.44, 0);
    snowRoofR.rotation.z = -0.62;
    g.add(snowRoofR);

    // Ridge beam
    const ridge = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.22, 5.6, 8)), darkWoodMat);
    ridge.rotation.x = Math.PI / 2;
    ridge.position.y = 5.15;
    g.add(ridge);

    // Stone chimney
    const chimney = new THREE.Mesh(track(new THREE.BoxGeometry(1.05, 3.2, 1.05)), stoneMat);
    chimney.position.set(1.45, 4.6, -1.15);
    chimney.castShadow = quality !== 'low';
    g.add(chimney);

    // Framed doorway + step + hanging lantern
    const doorFrame = new THREE.Mesh(track(new THREE.BoxGeometry(1.45, 2.05, 0.28)), darkWoodMat);
    doorFrame.position.set(0, 1.6, 2.18);
    g.add(doorFrame);
    const door = new THREE.Mesh(track(new THREE.BoxGeometry(1.08, 1.75, 0.32)), woodMat);
    door.position.set(0, 1.5, 2.2);
    g.add(door);
    const step = new THREE.Mesh(track(new THREE.BoxGeometry(1.8, 0.32, 0.75)), stoneMat);
    step.position.set(0, 0.2, 2.55);
    g.add(step);

    // Warm glowing mullioned windows
    const winMat = track(
      new THREE.MeshStandardMaterial({
        color: '#fde68a',
        emissive: '#f59e0b',
        emissiveIntensity: 1.0,
        roughness: 0.25,
      })
    );
    windowMaterials.push(winMat);
    for (const wx of [-1.5, 1.5]) {
      const wPane = new THREE.Mesh(track(new THREE.BoxGeometry(0.86, 0.86, 0.16)), winMat);
      wPane.position.set(wx, 2.15, 2.16);
      g.add(wPane);
      const wFrame = new THREE.Mesh(track(new THREE.BoxGeometry(1.0, 0.08, 0.24)), darkWoodMat);
      wFrame.position.set(wx, 1.72, 2.2);
      g.add(wFrame);
    }
    const sideWin = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.86, 1.0)), winMat);
    sideWin.position.set(-2.52, 2.15, 0);
    g.add(sideWin);

    // Hanging porch lantern
    const lantern = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.42, 0.32)), winMat);
    lantern.position.set(0.92, 2.38, 2.58);
    g.add(lantern);

    // Small draped banner beside door
    const banner = new THREE.Mesh(track(new THREE.PlaneGeometry(0.62, 1.35)), bannerMat);
    banner.position.set(-0.98, 2.3, 2.34);
    banners.push(banner);
    g.add(banner);

    root.add(g);
    colliders.push({ x, z, r: 3.15 * scale, kind: 'solid' });
  };

  // Place 5 organic huts around Frostwell Village
  buildHut(-13.5, -5.5, 0.65, 1.02, bannerRedMat); // Kora's Hearth Hut
  buildHut(12.0, -7.8, -0.58, 1.0, bannerGoldMat); // Borin's Bridgewright Workshop
  buildHut(-12.5, 8.8, 1.05, 0.96, bannerTealMat); // Sanna's Herbalist Hut
  buildHut(-5.8, 12.2, 2.65, 0.9, bannerRedMat);   // Mila's Loom Hut
  buildHut(9.2, 9.8, -2.3, 0.92, bannerTealMat);   // Guest Supply Cabin

  // ---- Mammoth-Tusk Great Hall (signature north landmark of Frostwell Village) ----
  const hall = new THREE.Group();
  hall.position.set(0, 0, -16.5);
  const hallPlinth = new THREE.Mesh(track(new THREE.BoxGeometry(12.8, 1.15, 8.8)), darkStoneMat);
  hallPlinth.position.y = 0.55;
  hallPlinth.receiveShadow = true;
  hallPlinth.castShadow = quality !== 'low';
  hall.add(hallPlinth);

  const hallWalls = new THREE.Mesh(track(new THREE.BoxGeometry(11.4, 4.4, 7.6)), woodMat);
  hallWalls.position.y = 3.25;
  hallWalls.castShadow = quality !== 'low';
  hall.add(hallWalls);

  // Sweeping A-frame snow-laden roof
  for (const side of [-1, 1]) {
    const r = new THREE.Mesh(track(new THREE.BoxGeometry(7.2, 0.52, 9.4)), darkWoodMat);
    r.position.set(side * 2.5, 6.9, 0);
    r.rotation.z = side * -0.7;
    r.castShadow = quality !== 'low';
    hall.add(r);
    const sr = new THREE.Mesh(track(new THREE.BoxGeometry(7.0, 0.52, 9.1)), snowMat);
    sr.position.set(side * 2.42, 7.28, 0);
    sr.rotation.z = side * -0.7;
    hall.add(sr);
  }
  // Twin curved Mammoth Tusks framing the entrance!
  for (const side of [-1, 1]) {
    const tuskCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 3.8, 0.8, 4.4),
      new THREE.Vector3(side * 3.4, 3.8, 5.4),
      new THREE.Vector3(side * 2.0, 6.4, 5.8),
      new THREE.Vector3(side * 0.2, 7.6, 5.5),
    ]);
    const tuskGeo = track(new THREE.TubeGeometry(tuskCurve, 18, 0.42, 9, false));
    const tusk = new THREE.Mesh(tuskGeo, tuskMat);
    tusk.castShadow = quality !== 'low';
    hall.add(tusk);
  }
  // Hall warm windows & entrance
  const hallWinMat = track(
    new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#f59e0b',
      emissiveIntensity: 1.25,
    })
  );
  windowMaterials.push(hallWinMat);
  for (const wx of [-3.7, 3.7]) {
    const w = new THREE.Mesh(track(new THREE.BoxGeometry(1.75, 1.45, 0.22)), hallWinMat);
    w.position.set(wx, 3.3, 3.82);
    hall.add(w);
  }
  const hallDoor = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 3.1, 0.35)), darkWoodMat);
  hallDoor.position.set(0, 2.6, 3.84);
  hall.add(hallDoor);
  const crest = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.9, 0)), bannerGoldMat);
  crest.position.set(0, 6.2, 4.3);
  hall.add(crest);
  // Great Hall banners
  for (const bx of [-5.2, 5.2]) {
    const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.14, 6.8, 6)), darkWoodMat);
    pole.position.set(bx, 3.4, 5.2);
    hall.add(pole);
    const fl = new THREE.Mesh(track(new THREE.PlaneGeometry(1.1, 2.8)), bx < 0 ? bannerRedMat : bannerTealMat);
    fl.position.set(bx, 4.9, 5.35);
    banners.push(fl);
    hall.add(fl);
  }
  root.add(hall);
  colliders.push({ x: 0, z: -16.5, r: 5.5, kind: 'solid' });

  // ---- Drying Racks, Kettle, Workbench & Village Props ----
  const buildDryingRack = (x: number, z: number, rotY: number) => {
    const g = new THREE.Group();
    g.position.set(x, sampleFrostwellHeight(x, z), z);
    g.rotation.y = rotY;
    const poleGeo = track(new THREE.CylinderGeometry(0.08, 0.1, 2.1, 6));
    const p1 = new THREE.Mesh(poleGeo, darkWoodMat);
    p1.position.set(-1.1, 1.0, 0);
    const p2 = new THREE.Mesh(poleGeo, darkWoodMat);
    p2.position.set(1.1, 1.0, 0);
    const bar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.07, 0.07, 2.5, 6)), woodMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.y = 1.9;
    g.add(p1, p2, bar);
    for (let f = -1; f <= 1; f++) {
      const cloth = new THREE.Mesh(
        track(new THREE.PlaneGeometry(0.45, 0.95)),
        f === 0 ? bannerGoldMat : bannerTealMat
      );
      cloth.position.set(f * 0.65, 1.4, 0.04);
      banners.push(cloth);
      g.add(cloth);
    }
    root.add(g);
  };
  buildDryingRack(-6.5, 6.2, 0.4);
  buildDryingRack(6.8, 3.2, -0.5);

  // Cooking Kettle beside the village hearth (-4.2, 1.5)
  const kettleGroup = new THREE.Group();
  kettleGroup.position.set(-4.2, 0, 1.5);
  const kettle = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.72, 12, 10)),
    track(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.72 }))
  );
  kettle.position.y = 0.78;
  kettleGroup.add(kettle);
  const stewTop = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.55, 10)),
    track(new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 0.65 }))
  );
  stewTop.rotation.x = -Math.PI / 2;
  stewTop.position.y = 1.24;
  kettleGroup.add(stewTop);
  root.add(kettleGroup);

  // Crafting Workbench near Borin's hut (10.5, -1.5)
  const bench = new THREE.Group();
  bench.position.set(10.5, 0, -1.5);
  const bTop = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, 0.22, 1.1)), woodMat);
  bTop.position.y = 1.05;
  bench.add(bTop);
  for (const lx of [-0.95, 0.95]) {
    for (const lz of [-0.4, 0.4]) {
      const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 1.05, 0.18)), darkWoodMat);
      leg.position.set(lx, 0.52, lz);
      bench.add(leg);
    }
  }
  root.add(bench);

  // Village Lantern Posts (warm golden glow framing paths)
  const addLanternPost = (x: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, sampleFrostwellHeight(x, z), z);
    const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.1, 0.14, 3.2, 6)), darkWoodMat);
    pole.position.y = 1.6;
    const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.7, 0.1, 0.1)), darkWoodMat);
    arm.position.set(0.3, 3.05, 0);
    const glowMat = track(
      new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#fbbf24',
        emissiveIntensity: 1.5,
      })
    );
    windowMaterials.push(glowMat);
    const orb = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.42, 0.32)), glowMat);
    orb.position.set(0.58, 2.75, 0);
    g.add(pole, arm, orb);
    root.add(g);
  };
  [
    [-6, -4], [6, -4], [-18, -3], [15, -5.5], [0, -24], [0, -36],
  ].forEach(([lx, lz]) => addLanternPost(lx, lz));

  // ---- Stream & Waterfall (east border of village) ----
  const streamMat = track(
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0c4a6e',
      emissiveIntensity: 0.42,
      roughness: 0.15,
      metalness: 0.3,
      transparent: true,
      opacity: 0.88,
    })
  );
  const streamGeo = track(new THREE.PlaneGeometry(6.8, 52, 8, 24));
  streamGeo.rotateX(-Math.PI / 2);
  const sPos = streamGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sPos.count; i++) {
    const z = sPos.getZ(i) - 2;
    sPos.setX(i, sPos.getX(i) + 22 + Math.sin(z * 0.09) * 1.6);
    sPos.setY(i, -0.05);
  }
  streamGeo.computeVertexNormals();
  const streamMesh = new THREE.Mesh(streamGeo, streamMat);
  root.add(streamMesh);

  // Waterfall cliff & cascading ribbon at (22, 14) — hides the Buried Lantern!
  const wfCliff = new THREE.Mesh(track(new THREE.DodecahedronGeometry(4.2, 1)), darkStoneMat);
  wfCliff.scale.set(1.6, 1.35, 0.9);
  wfCliff.position.set(22, 2.8, 17.5);
  root.add(wfCliff);
  const waterfallMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(4.4, 6.2)),
    track(
      new THREE.MeshStandardMaterial({
        color: '#bae6fd',
        emissive: '#0ea5e9',
        emissiveIntensity: 0.5,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
      })
    )
  );
  waterfallMesh.position.set(22, 2.7, 13.8);
  root.add(waterfallMesh);

  // Waterfall mist particles
  const mistCount = 32;
  const mistPos = new Float32Array(mistCount * 3);
  for (let i = 0; i < mistCount; i++) {
    mistPos[i * 3] = 22 + (Math.random() - 0.5) * 4.5;
    mistPos[i * 3 + 1] = Math.random() * 1.8;
    mistPos[i * 3 + 2] = 13.2 + (Math.random() - 0.5) * 2.5;
  }
  const mistGeo = track(new THREE.BufferGeometry());
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
  const waterfallMist = new THREE.Points(
    mistGeo,
    track(new THREE.PointsMaterial({ color: '#e0f2fe', size: 0.75, transparent: true, opacity: 0.5, depthWrite: false }))
  );
  root.add(waterfallMist);

  // ---- East Bridge (Broken vs Repaired visual swap!) ----
  const bridgeBrokenGroup = new THREE.Group();
  bridgeBrokenGroup.position.set(22, 0.1, -4);
  for (let i = -3; i <= 3; i++) {
    if (i === 0 || i === -1) continue; // missing center span
    const plank = new THREE.Mesh(track(new THREE.BoxGeometry(1.15, 0.24, 3.8)), woodMat);
    plank.position.set(i * 1.45, Math.abs(i) < 2 ? -0.15 : 0.08, (i % 2) * 0.18);
    plank.rotation.z = i * 0.09;
    bridgeBrokenGroup.add(plank);
  }
  root.add(bridgeBrokenGroup);

  const bridgeRepairedGroup = new THREE.Group();
  bridgeRepairedGroup.position.set(22, 0, -4);
  for (let i = 0; i < 11; i++) {
    const u = i / 10;
    const x = -5 + u * 10;
    const y = Math.sin(u * Math.PI) * 0.88;
    const plank = new THREE.Mesh(track(new THREE.BoxGeometry(1.02, 0.26, 4.2)), woodMat);
    plank.position.set(x, y, 0);
    bridgeRepairedGroup.add(plank);
    if (i % 2 === 0) {
      for (const rz of [-1.95, 1.95]) {
        const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.1, 0.12, 1.25, 6)), darkWoodMat);
        post.position.set(x, y + 0.65, rz);
        bridgeRepairedGroup.add(post);
      }
    }
  }
  bridgeRepairedGroup.visible = false;
  root.add(bridgeRepairedGroup);

  // ---- Mirror Lake & Thin-Ice Patches ----
  const lakeMesh = new THREE.Mesh(track(new THREE.CircleGeometry(21, 32)), iceMat);
  lakeMesh.rotation.x = -Math.PI / 2;
  lakeMesh.position.set(46, -0.22, -4);
  lakeMesh.receiveShadow = true;
  root.add(lakeMesh);

  // Ice fishing hole at (40, -10)
  const holeMesh = new THREE.Mesh(
    track(new THREE.CircleGeometry(1.25, 14)),
    track(new THREE.MeshBasicMaterial({ color: '#03253d' }))
  );
  holeMesh.rotation.x = -Math.PI / 2;
  holeMesh.position.set(40, -0.18, -10);
  root.add(holeMesh);
  const rodPole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.08, 2.5, 6)), woodMat);
  rodPole.position.set(38.9, 0.8, -10.5);
  rodPole.rotation.z = -0.65;
  root.add(rodPole);

  // Thin-ice danger patches across Mirror Lake
  const patchCoords: Array<[number, number, number, number]> = [
    [44, -2, 3.6, 3.0],
    [50, -6, 3.8, 3.2],
    [48, -14, 4.0, 3.0],
    [52, 2, 3.4, 2.8],
  ];
  for (const [px, pz, rx, rz] of patchCoords) {
    const pMesh = new THREE.Mesh(track(new THREE.CircleGeometry(1, 14)), thinIceMat);
    pMesh.rotation.x = -Math.PI / 2;
    pMesh.scale.set(rx, rz, 1);
    pMesh.position.set(px, -0.16, pz);
    root.add(pMesh);
    thinIcePatches.push({ x: px, z: pz, rx, rz, mesh: pMesh });
  }

  // ---- Crystal Hollow Ice Cave (NE corner: 50, -48) ----
  const caveGroup = new THREE.Group();
  caveGroup.position.set(50, 0, -48);
  const caveFloor = new THREE.Mesh(
    track(new THREE.CircleGeometry(18, 24)),
    track(new THREE.MeshStandardMaterial({ color: '#1b2b44', roughness: 0.72 }))
  );
  caveFloor.rotation.x = -Math.PI / 2;
  caveFloor.position.y = 0.04;
  caveGroup.add(caveFloor);

  // Sculpted glacier ring cliffs forming the cavern walls & entrance arch
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    if (Math.sin(a) > 0.72) continue; // open south entrance
    const rock = new THREE.Mesh(track(new THREE.DodecahedronGeometry(4.8, 1)), darkStoneMat);
    rock.scale.set(1.2, 1.5 + (i % 3) * 0.25, 1.1);
    rock.position.set(Math.cos(a) * 16.5, 4.2, Math.sin(a) * 14.5);
    caveGroup.add(rock);
    colliders.push({ x: 50 + Math.cos(a) * 16.5, z: -48 + Math.sin(a) * 14.5, r: 4.1, kind: 'solid' });
  }
  // Glowing crystal stalagmites inside cave
  const crystalMat = track(
    new THREE.MeshStandardMaterial({
      color: '#67e8f9',
      emissive: '#0891b2',
      emissiveIntensity: 1.0,
      roughness: 0.15,
    })
  );
  for (let c = 0; c < 10; c++) {
    const ca = (c / 10) * Math.PI * 1.4 + 0.8;
    const crys = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.9 + (c % 3) * 0.35, 0)), crystalMat);
    crys.scale.set(0.75, 2.4, 0.75);
    crys.position.set(Math.cos(ca) * 12, 1.8, Math.sin(ca) * 10);
    crys.rotation.z = (c % 2 === 0 ? 1 : -1) * 0.22;
    caveGroup.add(crys);
  }
  root.add(caveGroup);

  // 3 Ancient Order Braziers inside Crystal Hollow (Cyan -> Gold -> Violet)
  const brazierConfigs = [
    { id: 'braz_1', orderIndex: 0, x: 44, z: -46, colorHex: '#22d3ee' },
    { id: 'braz_2', orderIndex: 1, x: 50, z: -42, colorHex: '#facc15' },
    { id: 'braz_3', orderIndex: 2, x: 56, z: -46, colorHex: '#c084fc' },
  ];
  for (const bc of brazierConfigs) {
    const bg = new THREE.Group();
    bg.position.set(bc.x, 0, bc.z);
    const bowl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.9, 0.55, 1.3, 8)), darkStoneMat);
    bowl.position.y = 0.65;
    bg.add(bowl);
    const rune = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.65, 0.08, 6, 16)),
      track(new THREE.MeshBasicMaterial({ color: bc.colorHex }))
    );
    rune.rotation.x = Math.PI / 2;
    rune.position.y = 1.25;
    bg.add(rune);
    const flame = new THREE.Mesh(
      track(new THREE.ConeGeometry(0.5, 1.4, 7)),
      track(new THREE.MeshBasicMaterial({ color: bc.colorHex }))
    );
    flame.position.y = 1.85;
    flame.visible = false;
    bg.add(flame);
    const light = new THREE.PointLight(bc.colorHex, 0, 14, 1.5);
    light.position.y = 2.4;
    bg.add(light);
    root.add(bg);
    braziers.push({ ...bc, flame, light });
  }

  // Pushable Cave Crate + Pressure Plate
  const crateMesh = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 1.5, 1.5)), woodMat);
  crateMesh.position.set(52, 0.78, -51);
  crateMesh.castShadow = quality !== 'low';
  root.add(crateMesh);

  const plateMesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(1.15, 1.25, 0.16, 12)),
    track(new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.7 }))
  );
  plateMesh.position.set(56, 0.09, -52);
  root.add(plateMesh);

  // Cave Vault Gate (opens when braziers + plate solved!)
  const caveGateMesh = new THREE.Group();
  caveGateMesh.position.set(50, 0, -56);
  for (let b = -2; b <= 2; b++) {
    const bar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.12, 0.12, 3.8, 6)), iceMat);
    bar.position.set(b * 0.85, 1.9, 0);
    caveGateMesh.add(bar);
  }
  root.add(caveGateMesh);
  colliders.push({ x: 50, z: -56, r: 2.3, kind: 'cave_gate', id: 'cave_gate' });

  // Smashable Cracked Ice Wall (Walrus Tusk Smash or Heavy Strike!)
  const iceWallMesh = new THREE.Mesh(track(new THREE.BoxGeometry(4.6, 3.8, 1.3)), thinIceMat);
  iceWallMesh.position.set(50, 1.9, -36.5);
  root.add(iceWallMesh);
  colliders.push({ x: 50, z: -36.5, r: 2.2, kind: 'ice_wall', id: 'ice_wall_cave' });

  // ---- Pass Timed Cairns (Side Quest sq_06_trial) ----
  for (const cn of FROSTWELL_PASS_CAIRNS) {
    const cy = sampleFrostwellHeight(cn.x, cn.z);
    const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.65, 0.85, 1.4, 7)), stoneMat);
    base.position.set(cn.x, cy + 0.7, cn.z);
    root.add(base);
    const fl = new THREE.Mesh(
      track(new THREE.OctahedronGeometry(0.42, 0)),
      track(new THREE.MeshBasicMaterial({ color: '#38bdf8' }))
    );
    fl.position.set(cn.x, cy + 1.95, cn.z);
    fl.visible = false;
    root.add(fl);
    cairnFlames.set(cn.id, fl);
  }

  // ---- Ruined Watchtower & Summit Signal Beacon (0, -96) ----
  const tower = new THREE.Group();
  tower.position.set(0, 6.2, -96);
  const courtyard = new THREE.Mesh(track(new THREE.CylinderGeometry(16, 17, 0.6, 24)), darkStoneMat);
  courtyard.position.y = -0.25;
  courtyard.receiveShadow = true;
  tower.add(courtyard);
  // Crumbling circular tower battlements around perimeter
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    if (Math.sin(a) > 0.75) continue; // wide south entrance
    const h = 2.4 + (i % 3) * 1.1;
    const merlon = new THREE.Mesh(track(new THREE.BoxGeometry(2.8, h, 1.6)), stoneMat);
    merlon.position.set(Math.cos(a) * 14.5, h * 0.5, Math.sin(a) * 14.5);
    merlon.rotation.y = -a + Math.PI / 2;
    merlon.castShadow = quality !== 'low';
    tower.add(merlon);
  }
  // Towering Signal Beacon Pedestal (north edge of courtyard at z=-102 world)
  const pedestal = new THREE.Mesh(track(new THREE.CylinderGeometry(2.4, 3.2, 4.2, 8)), stoneMat);
  pedestal.position.set(0, 2.1, -6);
  tower.add(pedestal);
  const beaconBowl = new THREE.Mesh(track(new THREE.CylinderGeometry(2.8, 1.8, 1.2, 10)), darkStoneMat);
  beaconBowl.position.set(0, 4.6, -6);
  tower.add(beaconBowl);
  const beaconFlame = new THREE.Group();
  beaconFlame.position.set(0, 5.8, -6);
  const bfCore = new THREE.Mesh(
    track(new THREE.ConeGeometry(1.55, 4.4, 8)),
    track(new THREE.MeshBasicMaterial({ color: '#fde047' }))
  );
  const bfOuter = new THREE.Mesh(
    track(new THREE.ConeGeometry(2.1, 3.6, 8)),
    track(new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.78 }))
  );
  beaconFlame.add(bfOuter, bfCore);
  beaconFlame.visible = false;
  tower.add(beaconFlame);
  const beaconLight = new THREE.PointLight('#ff9d2e', 0, 80, 1.1);
  beaconLight.position.set(0, 8.2, -6);
  tower.add(beaconLight);
  root.add(tower);

  // ---- Campfires (Checkpoints / Save Points) ----
  for (const cf of FROSTWELL_CAMPFIRES) {
    const g = new THREE.Group();
    const cy = sampleFrostwellHeight(cf.x, cf.z);
    g.position.set(cf.x, cy, cf.z);
    // Stone ring
    for (let r = 0; r < 8; r++) {
      const a = (r / 8) * Math.PI * 2;
      const st = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.32, 0)), darkStoneMat);
      st.position.set(Math.cos(a) * 1.15, 0.16, Math.sin(a) * 1.15);
      g.add(st);
    }
    // Crossed logs
    for (let l = 0; l < 3; l++) {
      const log = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.16, 1.85, 6)), darkWoodMat);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = (l / 3) * Math.PI;
      log.position.y = 0.22;
      g.add(log);
    }
    const flame = new THREE.Group();
    flame.position.y = 0.75;
    const f1 = new THREE.Mesh(
      track(new THREE.ConeGeometry(0.55, 1.45, 7)),
      track(new THREE.MeshBasicMaterial({ color: '#f97316' }))
    );
    const f2 = new THREE.Mesh(
      track(new THREE.ConeGeometry(0.34, 0.95, 7)),
      track(new THREE.MeshBasicMaterial({ color: '#fde047' }))
    );
    f2.position.y = 0.1;
    flame.add(f1, f2);
    flame.visible = cf.startsLit;
    g.add(flame);

    const light = new THREE.PointLight('#ff9b42', cf.startsLit ? 12 : 0, 18, 1.5);
    light.position.y = 1.9;
    g.add(light);
    root.add(g);
    campfires.set(cf.id, {
      id: cf.id,
      name: cf.name,
      x: cf.x,
      z: cf.z,
      flame,
      light,
      emberPos: new THREE.Vector3(cf.x, cy + 1.2, cf.z),
    });
  }

  // ---- Instanced Multi-Tier Snow-Laden Pine Forest ----
  const treePositions: Array<{ x: number; z: number; s: number; r: number }> = [];
  const tryAddTree = (x: number, z: number, s: number) => {
    // Keep clear of village center, paths, lake, stream, cave, watchtower
    if (Math.hypot(x, z) < 21) return;
    if (Math.abs(x) < 9.5 && z < 0) return;
    if (isPointOverStream(x, z)) return;
    if (Math.hypot(x - 46, z + 4) < 23) return;
    if (Math.hypot(x - 50, z + 48) < 19) return;
    if (Math.hypot(x, z + 96) < 20) return;
    if (Math.hypot(x + 34, z + 12) < 5) return; // pine camp clearing
    if (Math.hypot(x + 54, z + 20.5) < 5) return; // Pip clearing
    treePositions.push({ x, z, s, r: Math.random() * Math.PI * 2 });
  };
  const treeTarget = quality === 'low' ? 110 : quality === 'medium' ? 160 : 210;
  for (let i = 0; i < treeTarget * 2 && treePositions.length < treeTarget; i++) {
    const isForestBias = i % 2 === 0;
    const tx = isForestBias ? -22 - Math.random() * 56 : (Math.random() - 0.5) * 155;
    const tz = isForestBias ? -32 + Math.random() * 56 : -118 + Math.random() * 145;
    tryAddTree(tx, tz, 0.8 + Math.random() * 0.72);
  }
  const tCount = treePositions.length;
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: '#4a3121', roughness: 0.96 }));
  const pineMat = track(new THREE.MeshStandardMaterial({ color: '#1b473e', roughness: 0.9 }));
  const trunks = new THREE.InstancedMesh(track(new THREE.CylinderGeometry(0.24, 0.36, 2.2, 6)), trunkMat, tCount);
  const tier1 = new THREE.InstancedMesh(track(new THREE.ConeGeometry(2.1, 3.2, 7)), pineMat, tCount);
  const tier2 = new THREE.InstancedMesh(track(new THREE.ConeGeometry(1.55, 2.7, 7)), pineMat, tCount);
  const tierCap = new THREE.InstancedMesh(track(new THREE.ConeGeometry(1.15, 1.45, 7)), deepSnowMat, tCount);
  const td = new THREE.Object3D();
  for (let i = 0; i < tCount; i++) {
    const tp = treePositions[i];
    const y = sampleFrostwellHeight(tp.x, tp.z);
    td.position.set(tp.x, y + 1.0 * tp.s, tp.z);
    td.rotation.set(0, tp.r, 0);
    td.scale.setScalar(tp.s);
    td.updateMatrix();
    trunks.setMatrixAt(i, td.matrix);

    td.position.set(tp.x, y + 3.0 * tp.s, tp.z);
    td.updateMatrix();
    tier1.setMatrixAt(i, td.matrix);

    td.position.set(tp.x, y + 4.7 * tp.s, tp.z);
    td.updateMatrix();
    tier2.setMatrixAt(i, td.matrix);

    td.position.set(tp.x, y + 5.75 * tp.s, tp.z);
    td.updateMatrix();
    tierCap.setMatrixAt(i, td.matrix);

    if (i < 75) colliders.push({ x: tp.x, z: tp.z, r: 0.72 * tp.s, kind: 'solid' });
  }
  root.add(trunks, tier1, tier2, tierCap);

  // ---- Collectible World Item Meshes ----
  for (const wi of FROSTWELL_WORLD_ITEMS) {
    const g = new THREE.Group();
    const wy = sampleFrostwellHeight(wi.x, wi.z);
    g.position.set(wi.x, wy, wi.z);
    const col =
      wi.visual === 'firewood'
        ? '#b45309'
        : wi.visual === 'herb'
        ? '#34d399'
        : wi.visual === 'timber'
        ? '#92400e'
        : wi.visual === 'rope'
        ? '#f59e0b'
        : wi.visual === 'crystal'
        ? '#a78bfa'
        : wi.visual === 'lantern'
        ? '#67e8f9'
        : '#f43f5e';
    const orbMat = track(
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.45, roughness: 0.45 })
    );
    if (wi.visual === 'firewood' || wi.visual === 'timber') {
      const log = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.2, 1.35, 6)), orbMat);
      log.rotation.z = Math.PI / 2;
      log.position.y = 0.35;
      g.add(log);
    } else if (wi.visual === 'crystal') {
      const cr = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.55, 0)), orbMat);
      cr.scale.set(0.75, 1.5, 0.75);
      cr.position.y = 0.9;
      g.add(cr);
    } else if (wi.visual === 'lantern') {
      const lt = new THREE.Mesh(track(new THREE.BoxGeometry(0.55, 0.75, 0.55)), orbMat);
      lt.position.y = 0.7;
      g.add(lt);
    } else {
      const sp = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.42, 0)), orbMat);
      sp.position.y = 0.55;
      g.add(sp);
    }
    const ring = new THREE.Mesh(
      track(new THREE.RingGeometry(0.65, 0.85, 16)),
      track(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, side: THREE.DoubleSide }))
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    g.add(ring);
    root.add(g);
    worldItemMeshes.set(wi.id, g);
  }

  // ---- Interactive Treasure Chests ----
  for (const ch of FROSTWELL_CHESTS) {
    const g = new THREE.Group();
    const cy = sampleFrostwellHeight(ch.x, ch.z);
    g.position.set(ch.x, cy, ch.z);
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 0.85, 1.05)), darkWoodMat);
    body.position.y = 0.42;
    g.add(body);
    const lid = new THREE.Mesh(track(new THREE.BoxGeometry(1.56, 0.35, 1.1)), bannerGoldMat);
    lid.position.set(0, 0.96, 0);
    g.add(lid);
    root.add(g);
    chestMeshes.set(ch.id, { root: g, lid });
  }

  // ---- Chimney Smoke & Falling Snow Particles ----
  const smokeCount = 24;
  const smokePos = new Float32Array(smokeCount * 3);
  for (let i = 0; i < smokeCount; i++) {
    smokePos[i * 3] = -12 + (Math.random() - 0.5) * 1.2;
    smokePos[i * 3 + 1] = 6.5 + Math.random() * 6;
    smokePos[i * 3 + 2] = -6 + (Math.random() - 0.5) * 1.2;
  }
  const smokeGeo = track(new THREE.BufferGeometry());
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const chimneySmoke = new THREE.Points(
    smokeGeo,
    track(new THREE.PointsMaterial({ color: '#cbd5e1', size: 0.9, transparent: true, opacity: 0.35, depthWrite: false }))
  );
  root.add(chimneySmoke);

  const snowCount = quality === 'low' ? 280 : quality === 'medium' ? 520 : 820;
  const snowArr = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    snowArr[i * 3] = (Math.random() - 0.5) * 76;
    snowArr[i * 3 + 1] = Math.random() * 28;
    snowArr[i * 3 + 2] = (Math.random() - 0.5) * 76;
  }
  const snowGeo = track(new THREE.BufferGeometry());
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowArr, 3));
  const snowPoints = new THREE.Points(
    snowGeo,
    track(new THREE.PointsMaterial({ color: '#f1f5f9', size: 0.28, transparent: true, opacity: 0.72, depthWrite: false }))
  );
  root.add(snowPoints);

  // Reusable colors (zero per-frame allocations)
  const _skyTop = new THREE.Color();
  const _skyHor = new THREE.Color();
  const _sunCol = new THREE.Color();

  const update: FrostwellWorldHandles['update'] = (
    dt,
    elapsed,
    dayTime,
    weather,
    playerX,
    playerZ,
    inDarkCave,
    beaconLit
  ) => {
    // Smooth day/night curve: 0.28 morning, 0.5 noon, 0.78 dusk, 0.95/0.05 night
    const sunElev = Math.sin((dayTime - 0.2) * Math.PI * 2);
    const dayFactor = THREE.MathUtils.clamp((sunElev + 0.18) / 0.85, 0, 1);
    const duskFactor = THREE.MathUtils.clamp(1 - Math.abs(sunElev) * 3.5, 0, 1);

    if (inDarkCave) {
      _skyTop.set('#050b18');
      _skyHor.set('#0d1c36');
      hemiLight.intensity = 0.22;
      ambientFill.intensity = 0.1;
      sunLight.intensity = 0.18;
    } else {
      _skyTop.set('#0a152e').lerp(new THREE.Color('#21558a'), dayFactor).lerp(new THREE.Color('#3e2d5c'), duskFactor * 0.55);
      _skyHor.set('#13284a').lerp(new THREE.Color('#97c1e3'), dayFactor).lerp(new THREE.Color('#e08d6c'), duskFactor * 0.65);
      const blizzardDim = weather === 'blizzard' ? 0.62 : weather === 'snowfall' ? 0.88 : 1;
      hemiLight.intensity = (0.34 + dayFactor * 0.66) * blizzardDim;
      ambientFill.intensity = (0.14 + dayFactor * 0.18) * blizzardDim;
      sunLight.intensity = (0.28 + dayFactor * 1.32) * blizzardDim;
      _sunCol.set('#93b5e1').lerp(new THREE.Color('#fff1d4'), dayFactor).lerp(new THREE.Color('#ffb478'), duskFactor * 0.6);
      sunLight.color.copy(_sunCol);
    }
    skyMat.uniforms.topColor.value.copy(_skyTop);
    skyMat.uniforms.horizonColor.value.copy(_skyHor);

    // Aurora visibility peaks at night or once the Signal Beacon shines
    auroraMat.opacity = THREE.MathUtils.clamp((1 - dayFactor) * 0.42 + (beaconLit ? 0.3 : 0), 0, 0.58);
    auroraGroup.rotation.y = Math.sin(elapsed * 0.08) * 0.08;

    // Warm cabin windows brighten at night
    const winGlow = 0.55 + (1 - dayFactor) * 1.35 + Math.sin(elapsed * 3.1) * 0.06;
    for (const wm of windowMaterials) wm.emissiveIntensity = winGlow;

    // Banner sway
    const windMul = weather === 'blizzard' ? 2.4 : 1;
    for (let i = 0; i < banners.length; i++) {
      banners[i].rotation.x = Math.sin(elapsed * (2.6 * windMul) + i * 0.8) * 0.14 * windMul;
    }

    // Flicker campfires
    campfires.forEach((cf) => {
      if (cf.flame.visible) {
        const flick = 0.92 + Math.sin(elapsed * 13 + cf.x) * 0.12;
        cf.flame.scale.set(1, flick, 1);
        cf.light.intensity = 11 + Math.sin(elapsed * 11 + cf.z) * 2.2;
      }
    });

    // Beacon glow
    beaconFlame.visible = beaconLit;
    if (beaconLit) {
      const bf = 0.92 + Math.sin(elapsed * 10) * 0.14;
      beaconFlame.scale.set(1, bf, 1);
      beaconLight.intensity = 32 + Math.sin(elapsed * 8) * 5;
    } else {
      beaconLight.intensity = 0;
    }

    // Chimney smoke rising
    const sp = smokeGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < smokeCount; i++) {
      let y = sp.getY(i) + dt * 1.35;
      let x = sp.getX(i) + dt * (weather === 'blizzard' ? 1.8 : 0.45);
      if (y > 13.5) {
        y = 6.2;
        x = -12 + (Math.random() - 0.5) * 0.7;
      }
      sp.setXY(i, x, y);
    }
    sp.needsUpdate = true;

    // Waterfall mist shimmer
    waterfallMesh.rotation.y = Math.sin(elapsed * 1.2) * 0.01;
    const mp = mistGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < mistCount; i++) {
      let y = mp.getY(i) + dt * 0.85;
      if (y > 2.2) y = 0.1;
      mp.setY(i, y);
    }
    mp.needsUpdate = true;

    // Snowfall particles centered tightly around player
    const snowMatPoints = snowPoints.material as THREE.PointsMaterial;
    const showSnow = weather !== 'clear' && !inDarkCave;
    snowPoints.visible = showSnow;
    if (showSnow) {
      snowMatPoints.opacity = weather === 'blizzard' ? 0.92 : 0.65;
      const fallSpd = weather === 'blizzard' ? 9.5 : 3.6;
      const driftX = weather === 'blizzard' ? 10.5 : 1.8;
      snowPoints.position.set(playerX, 0, playerZ);
      const snp = snowGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < snowCount; i++) {
        let sx = snp.getX(i) + driftX * dt;
        let sy = snp.getY(i) - fallSpd * dt;
        if (sy < -1) sy = 27;
        if (sx > 38) sx = -38;
        snp.setXY(i, sx, sy);
      }
      snp.needsUpdate = true;
    }
  };

  return {
    root,
    sunLight,
    hemiLight,
    ambientFill,
    windowMaterials,
    banners,
    chimneySmoke,
    snowPoints,
    waterfallMesh,
    waterfallMist,
    bridgeBrokenGroup,
    bridgeRepairedGroup,
    caveGateMesh,
    iceWallMesh,
    beaconFlame,
    beaconLight,
    crateMesh,
    plateMesh,
    cairnFlames,
    campfires,
    braziers,
    worldItemMeshes,
    chestMeshes,
    thinIcePatches,
    colliders,
    skyDome,
    skyMat,
    auroraGroup,
    torchLight,
    update,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
