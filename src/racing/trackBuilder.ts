import * as THREE from 'three';
import type { RacingAssetBundle } from './racingAssets';
import type { CrowdAnchor } from './crowdAndVfx';
import type { SolidObstacle } from './vehicleCollisions';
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
  kind: 'nitro' | 'shield' | 'coin' | 'magnet' | 'repair';
  mesh: THREE.Group;
  respawnAt: number;
  wx: number;
  wy: number;
  wz: number;
}

export interface MovingHazardZone {
  s: number;
  baseLateral: number;
  amplitude: number;
  speed: number;
  phase: number;
  lateral: number;
  radius: number;
  mesh: THREE.Group;
  wx: number;
  wy: number;
  wz: number;
}

export interface SteamVentZone {
  s: number;
  lateral: number;
  radius: number;
  cycleSec: number;
  phase: number;
  active: boolean;
  plume: THREE.Mesh;
  ring: THREE.Mesh;
  wx: number;
  wy: number;
  wz: number;
}

export interface ShortcutGateZone {
  s: number;
  lateral: number;
  width: number;
  mesh: THREE.Group;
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
  movingHazards: MovingHazardZone[];
  steamVents: SteamVentZone[];
  shortcutGates: ShortcutGateZone[];
  obstacles: SolidObstacle[];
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
    name: 'Dawn Village',
    subtitle: 'Clear Polar Dawn · Bridge & Tusk Arch',
    weatherLabel: 'Clear Polar Dawn',
    musicTag: 'alpine_dawn',
    fogColor: '#2d3f5e',
    fogDensity: 0.0021,
    ambientSky: '#ffd9b8',
    ambientGround: '#1a2436',
    ambientIntensity: 1.05,
    sunColor: '#ffe3bd',
    sunIntensity: 1.85,
    sunPos: [160, 105, -130],
    rimColor: '#f59e0b',
    rimIntensity: 0.78,
    snowTint: '#f1f5ff',
    roadTint: '#cbd5e1',
    snowfallRate: 0.45,
    snowWind: [3.2, 2.0],
    iceColor: '#38bdf8',
    lanternColor: '#ff8a2b',
    landmarkType: 'tusk_arch',
  },
  blizzard_night: {
    id: 'blizzard_night',
    name: 'Blizzard Night',
    subtitle: 'Whiteout Storm · Beacon & Headlights',
    weatherLabel: 'Blizzard Night',
    musicTag: 'night_wind',
    fogColor: '#0c182b',
    fogDensity: 0.0046,
    ambientSky: '#60a5fa',
    ambientGround: '#0a1220',
    ambientIntensity: 0.56,
    sunColor: '#bae6fd',
    sunIntensity: 0.9,
    sunPos: [-90, 110, -140],
    rimColor: '#38bdf8',
    rimIntensity: 1.05,
    snowTint: '#b8cde6',
    roadTint: '#94a3b8',
    snowfallRate: 1.75,
    snowWind: [16.0, 9.5],
    iceColor: '#0ea5e9',
    lanternColor: '#fbbf24',
    landmarkType: 'blizzard_beacon',
    isNightVariant: true,
  },
  aurora_summit: {
    id: 'aurora_summit',
    name: 'Aurora Ridge',
    subtitle: 'Northern Lights · Lighthouse & Moving Chicane',
    weatherLabel: 'Aurora Night',
    musicTag: 'aurora_synth',
    fogColor: '#0b1c2e',
    fogDensity: 0.0024,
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
    hasMovingObstacles: true,
  },
  ice_cave_tunnel: {
    id: 'ice_cave_tunnel',
    name: 'Ice Cave Tunnel',
    subtitle: 'Crystal Spires · Extended Glacier Cavern',
    weatherLabel: 'Crystal Echoes',
    musicTag: 'crystal_cave',
    fogColor: '#0e2845',
    fogDensity: 0.0034,
    ambientSky: '#7dd3fc',
    ambientGround: '#0d2238',
    ambientIntensity: 0.82,
    sunColor: '#e0f2fe',
    sunIntensity: 1.2,
    sunPos: [90, 130, 80],
    rimColor: '#22d3ee',
    rimIntensity: 1.1,
    snowTint: '#bfe8ff',
    roadTint: '#8ab4cf',
    snowfallRate: 0.75,
    snowWind: [5.5, 3.0],
    iceColor: '#38bdf8',
    lanternColor: '#22d3ee',
    landmarkType: 'ice_spire',
  },
  frozen_lake: {
    id: 'frozen_lake',
    name: 'Frozen Lake',
    subtitle: 'Wide Thin-Ice Basin · Boss Duel',
    weatherLabel: 'Thin-Ice Gale',
    musicTag: 'glacier_pulse',
    fogColor: '#274d73',
    fogDensity: 0.0023,
    ambientSky: '#bae6fd',
    ambientGround: '#1e3a5f',
    ambientIntensity: 1.0,
    sunColor: '#f0f9ff',
    sunIntensity: 1.75,
    sunPos: [140, 140, -90],
    rimColor: '#38bdf8',
    rimIntensity: 0.9,
    snowTint: '#dcf3ff',
    roadTint: '#93c5fd',
    snowfallRate: 0.85,
    snowWind: [10.0, 4.0],
    iceColor: '#0ea5e9',
    lanternColor: '#fbbf24',
    landmarkType: 'ice_spire',
  },
  volcanic_vents: {
    id: 'volcanic_vents',
    name: 'Volcanic Steam Vents',
    subtitle: 'Caldera Basin · Active Thermal Geysers',
    weatherLabel: 'Thermal Steam',
    musicTag: 'ember_drive',
    fogColor: '#33150f',
    fogDensity: 0.0029,
    ambientSky: '#fdba74',
    ambientGround: '#240f0a',
    ambientIntensity: 0.95,
    sunColor: '#fb923c',
    sunIntensity: 1.65,
    sunPos: [120, 95, -140],
    rimColor: '#ef4444',
    rimIntensity: 1.15,
    snowTint: '#c4b1a6',
    roadTint: '#78665d',
    snowfallRate: 0.6,
    snowWind: [5.0, -3.0],
    iceColor: '#f97316',
    lanternColor: '#ff5722',
    landmarkType: 'volcanic_caldera',
    hasSteamVents: true,
  },
  storm_canyon: {
    id: 'storm_canyon',
    name: 'Storm Canyon',
    subtitle: 'High Crosswinds · Suspension Gorge',
    weatherLabel: 'Crosswind Squall',
    musicTag: 'storm_drums',
    fogColor: '#232d3d',
    fogDensity: 0.0032,
    ambientSky: '#94a3b8',
    ambientGround: '#111827',
    ambientIntensity: 0.82,
    sunColor: '#cbd5e1',
    sunIntensity: 1.35,
    sunPos: [-160, 90, 120],
    rimColor: '#f59e0b',
    rimIntensity: 0.95,
    snowTint: '#cbd5e1',
    roadTint: '#8795a8',
    snowfallRate: 1.55,
    snowWind: [22.0, 5.5],
    iceColor: '#60a5fa',
    lanternColor: '#f59e0b',
    landmarkType: 'canyon_monolith',
    hasMovingObstacles: true,
  },
  neon_arcade: {
    id: 'neon_arcade',
    name: 'Neon Arcade Night',
    subtitle: 'Synthwave Circuit · Shortcut Gate',
    weatherLabel: 'Neon Night',
    musicTag: 'synthwave_race',
    fogColor: '#1f0c3d',
    fogDensity: 0.0026,
    ambientSky: '#e879f9',
    ambientGround: '#120726',
    ambientIntensity: 0.78,
    sunColor: '#c084fc',
    sunIntensity: 1.15,
    sunPos: [100, 115, -130],
    rimColor: '#22d3ee',
    rimIntensity: 1.25,
    snowTint: '#c4c9e6',
    roadTint: '#594f82',
    snowfallRate: 0.7,
    snowWind: [4.5, 2.5],
    iceColor: '#e879f9',
    lanternColor: '#22d3ee',
    landmarkType: 'neon_gantry',
    hasAurora: true,
    isNightVariant: true,
    hasShortcutGate: true,
  },
  orbital_rift: {
    id: 'orbital_rift',
    name: 'Orbital Space Track',
    subtitle: 'Zero-G Rim · Reverse Banked Drops',
    weatherLabel: 'Orbital Low-G',
    musicTag: 'orbital_drift',
    fogColor: '#09112b',
    fogDensity: 0.0017,
    ambientSky: '#a5b4fc',
    ambientGround: '#050816',
    ambientIntensity: 0.88,
    sunColor: '#e0e7ff',
    sunIntensity: 1.55,
    sunPos: [180, 75, -160],
    rimColor: '#60a5fa',
    rimIntensity: 1.1,
    snowTint: '#dbe3f8',
    roadTint: '#636694',
    snowfallRate: 0.4,
    snowWind: [2.2, 1.4],
    iceColor: '#818cf8',
    lanternColor: '#38bdf8',
    landmarkType: 'orbital_ring',
    hasAurora: true,
    isNightVariant: true,
    lowGravity: true,
  },
  monarch_citadel: {
    id: 'monarch_citadel',
    name: 'Monarch Citadel',
    subtitle: 'Eclipse Finale · Vents, Ice & Gusts',
    weatherLabel: 'Eclipse Blizzard',
    musicTag: 'boss_finale',
    fogColor: '#2b0b16',
    fogDensity: 0.0033,
    ambientSky: '#fda4af',
    ambientGround: '#14050b',
    ambientIntensity: 0.74,
    sunColor: '#fb7185',
    sunIntensity: 1.35,
    sunPos: [-130, 100, -160],
    rimColor: '#facc15',
    rimIntensity: 1.25,
    snowTint: '#cfc3c8',
    roadTint: '#6b535b',
    snowfallRate: 1.4,
    snowWind: [14.0, 6.0],
    iceColor: '#f43f5e',
    lanternColor: '#facc15',
    landmarkType: 'volcanic_caldera',
    hasAurora: true,
    isNightVariant: true,
    hasSteamVents: true,
    hasMovingObstacles: true,
    hasShortcutGate: true,
  },
};

function getTrackControlPoints(trackId: RaceTrackId): THREE.Vector3[] {
  switch (trackId) {
    case 'blizzard_night':
      // Tight alpine switchbacks with steep summit crest & fast drop
      return [
        new THREE.Vector3(0, 2, 0),
        new THREE.Vector3(-45, 5, -120),
        new THREE.Vector3(55, 16, -210),
        new THREE.Vector3(-25, 24, -295),
        new THREE.Vector3(140, 18, -320),
        new THREE.Vector3(210, 6, -200),
        new THREE.Vector3(120, 4, -85),
        new THREE.Vector3(230, 13, 35),
        new THREE.Vector3(150, 9, 175),
        new THREE.Vector3(-10, 4, 155),
        new THREE.Vector3(-105, 2, 95),
      ];
    case 'aurora_summit':
      // Sweeping coastal lighthouse ridge with S-bend chicanes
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
    case 'ice_cave_tunnel':
      // Technical compact twisting cavern loop with sharp hairpin
      return [
        new THREE.Vector3(0, 2, 0),
        new THREE.Vector3(35, 3, -115),
        new THREE.Vector3(135, 9, -155),
        new THREE.Vector3(185, 14, -70),
        new THREE.Vector3(95, 6, -15),
        new THREE.Vector3(170, 2, 95),
        new THREE.Vector3(120, 11, 200),
        new THREE.Vector3(-25, 15, 225),
        new THREE.Vector3(-135, 9, 150),
        new THREE.Vector3(-90, 4, 60),
      ];
    case 'frozen_lake':
      // Very wide, ultra-fast flat ice lake oval with sweeping kidney chicane
      return [
        new THREE.Vector3(0, 1.5, 0),
        new THREE.Vector3(10, 1.5, -170),
        new THREE.Vector3(130, 2.5, -260),
        new THREE.Vector3(285, 4, -210),
        new THREE.Vector3(320, 1.5, -60),
        new THREE.Vector3(250, 2, 110),
        new THREE.Vector3(165, 1.5, 215),
        new THREE.Vector3(20, 3, 250),
        new THREE.Vector3(-130, 2, 185),
        new THREE.Vector3(-115, 1.5, 60),
      ];
    case 'volcanic_vents':
      // Dramatic caldera climb + plunging back-straight hairpins
      return [
        new THREE.Vector3(0, 3, 0),
        new THREE.Vector3(-20, 10, -145),
        new THREE.Vector3(90, 22, -265),
        new THREE.Vector3(240, 28, -215),
        new THREE.Vector3(260, 14, -80),
        new THREE.Vector3(130, 6, 10),
        new THREE.Vector3(245, 9, 145),
        new THREE.Vector3(140, 21, 265),
        new THREE.Vector3(-40, 12, 235),
        new THREE.Vector3(-165, 6, 130),
        new THREE.Vector3(-90, 3, 45),
      ];
    case 'storm_canyon':
      // Long narrow wind-carved canyon straight + twin bridges + sharp apexes
      return [
        new THREE.Vector3(0, 4, 0),
        new THREE.Vector3(0, 6, -210),
        new THREE.Vector3(65, 18, -325),
        new THREE.Vector3(210, 24, -305),
        new THREE.Vector3(270, 12, -170),
        new THREE.Vector3(260, 14, 15),
        new THREE.Vector3(200, 6, 185),
        new THREE.Vector3(55, 10, 290),
        new THREE.Vector3(-95, 18, 220),
        new THREE.Vector3(-140, 8, 85),
        new THREE.Vector3(-75, 4, 30),
      ];
    case 'neon_arcade':
      // High-speed angular cyber-loop with double apex straightaway & inner shortcut curve
      return [
        new THREE.Vector3(0, 2, 0),
        new THREE.Vector3(0, 2, -160),
        new THREE.Vector3(110, 8, -245),
        new THREE.Vector3(235, 6, -185),
        new THREE.Vector3(215, 14, -35),
        new THREE.Vector3(120, 4, 55),
        new THREE.Vector3(225, 10, 170),
        new THREE.Vector3(90, 16, 260),
        new THREE.Vector3(-75, 9, 230),
        new THREE.Vector3(-135, 4, 120),
        new THREE.Vector3(-85, 2, 35),
      ];
    case 'orbital_rift':
      // Grand high-elevation space track with banked roller-coaster drops
      return [
        new THREE.Vector3(0, 4, 0),
        new THREE.Vector3(0, 4, -185),
        new THREE.Vector3(95, 18, -305),
        new THREE.Vector3(260, 30, -235),
        new THREE.Vector3(285, 9, -55),
        new THREE.Vector3(180, 2, 65),
        new THREE.Vector3(225, 16, 195),
        new THREE.Vector3(85, 24, 290),
        new THREE.Vector3(-95, 14, 250),
        new THREE.Vector3(-165, 6, 110),
        new THREE.Vector3(-90, 4, 40),
      ];
    case 'monarch_citadel':
      // Epic finale circuit combining long straight, double hairpin, summit ridge & cavern plunge
      return [
        new THREE.Vector3(0, 3, 0),
        new THREE.Vector3(-15, 5, -185),
        new THREE.Vector3(95, 19, -315),
        new THREE.Vector3(255, 29, -270),
        new THREE.Vector3(310, 12, -110),
        new THREE.Vector3(205, 3, -10),
        new THREE.Vector3(265, 15, 130),
        new THREE.Vector3(170, 26, 275),
        new THREE.Vector3(-15, 17, 295),
        new THREE.Vector3(-160, 9, 195),
        new THREE.Vector3(-125, 4, 80),
      ];
    default:
      // Dawn Village (signature flowing opener circuit)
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

    const isBridge =
      trackId === 'storm_canyon'
        ? (t > 0.18 && t < 0.28) || (t > 0.68 && t < 0.76)
        : trackId === 'frozen_lake'
        ? false
        : t > 0.22 && t < 0.30;
    const isTunnel =
      trackId === 'ice_cave_tunnel'
        ? (t > 0.28 && t < 0.44) || (t > 0.60 && t < 0.74)
        : trackId === 'frozen_lake'
        ? false
        : t > 0.58 && t < 0.67;
    const isIce =
      trackId === 'frozen_lake'
        ? t > 0.14 && t < 0.86
        : trackId === 'ice_cave_tunnel'
        ? (t > 0.26 && t < 0.48) || (t > 0.58 && t < 0.78)
        : trackId === 'volcanic_vents'
        ? t > 0.74 && t < 0.80
        : (t > 0.36 && t < 0.46) || (t > 0.72 && t < 0.78);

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
  } else if (theme.landmarkType === 'blizzard_beacon') {
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 3.8, 32, 8), rockMat);
    pylon.position.copy(lmPos).add(new THREE.Vector3(0, 16, 0));
    group.add(pylon);
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(3.2, 0),
      new THREE.MeshBasicMaterial({ color: '#38bdf8' })
    );
    orb.position.copy(lmPos).add(new THREE.Vector3(0, 34, 0));
    group.add(orb);
    const blLight = new THREE.PointLight('#38bdf8', 85, 110, 1.2);
    blLight.position.copy(lmPos).add(new THREE.Vector3(0, 34, 0));
    group.add(blLight);
    flickerLights.push({ light: blLight, baseIntensity: 85, phase: 0.7 });
  } else if (theme.landmarkType === 'ice_spire') {
    const spireMat = new THREE.MeshPhysicalMaterial({
      color: theme.iceColor,
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: 0.88,
      clearcoat: 1.0,
    });
    for (let sIdx = 0; sIdx < 4; sIdx++) {
      const h = 24 + (sIdx % 2) * 14;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(4.2 - sIdx * 0.5, h, 6), spireMat);
      cone.position.copy(lmPos).add(new THREE.Vector3((sIdx - 1.5) * 6.5, h * 0.45, (sIdx % 2) * 5));
      cone.rotation.z = (sIdx - 1.5) * 0.12;
      group.add(cone);
    }
  } else if (theme.landmarkType === 'volcanic_caldera') {
    const caldera = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 16.5, 22, 12), rockMat);
    caldera.position.copy(lmPos).add(new THREE.Vector3(0, 10, 0));
    group.add(caldera);
    const lavaPool = new THREE.Mesh(
      new THREE.CircleGeometry(8.5, 16),
      new THREE.MeshBasicMaterial({ color: '#f97316' })
    );
    lavaPool.rotation.x = -Math.PI / 2;
    lavaPool.position.copy(lmPos).add(new THREE.Vector3(0, 21.2, 0));
    group.add(lavaPool);
    const vLight = new THREE.PointLight('#fb923c', 120, 140, 1.1);
    vLight.position.copy(lmPos).add(new THREE.Vector3(0, 28, 0));
    group.add(vLight);
    flickerLights.push({ light: vLight, baseIntensity: 120, phase: 2.1 });
  } else if (theme.landmarkType === 'canyon_monolith') {
    for (const side of [-1, 1]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(10, 38, 12), rockMat);
      slab.position.copy(lmSp.pos).addScaledVector(lmSp.right, side * 24).add(new THREE.Vector3(0, 16, 0));
      group.add(slab);
    }
    const span = new THREE.Mesh(new THREE.BoxGeometry(56, 5, 8), rockMat);
    span.position.copy(lmSp.pos).add(new THREE.Vector3(0, 34, 0));
    group.add(span);
  } else if (theme.landmarkType === 'neon_gantry') {
    const neonMat = new THREE.MeshBasicMaterial({ color: '#e879f9' });
    const cyanMat = new THREE.MeshBasicMaterial({ color: '#22d3ee' });
    for (const gFrac of [0.18, 0.44, 0.72]) {
      const gSp = samples[Math.floor(SAMPLE_COUNT * gFrac)];
      const arch = new THREE.Mesh(new THREE.TorusGeometry(gSp.halfWidth + 2.5, 0.65, 8, 24, Math.PI), gFrac === 0.44 ? cyanMat : neonMat);
      arch.position.copy(gSp.pos).add(new THREE.Vector3(0, 0.5, 0));
      arch.lookAt(gSp.pos.clone().add(gSp.tangent));
      group.add(arch);
    }
  } else if (theme.landmarkType === 'orbital_ring') {
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#a5b4fc',
      emissive: '#4f46e5',
      emissiveIntensity: 0.75,
      metalness: 0.6,
      roughness: 0.25,
    });
    const bigRing = new THREE.Mesh(new THREE.TorusGeometry(42, 1.8, 10, 48), ringMat);
    bigRing.position.copy(lmPos).add(new THREE.Vector3(0, 46, 0));
    bigRing.rotation.x = 0.55;
    bigRing.rotation.y = 0.4;
    group.add(bigRing);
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

  // 7b) Signature Interactive Props: Moving Barrels, Volcanic Steam Vents & Shortcut Gates
  const movingHazards: MovingHazardZone[] = [];
  if (theme.hasMovingObstacles) {
    const hazardMat = new THREE.MeshStandardMaterial({
      color: '#f43f5e',
      emissive: '#9f1239',
      emissiveIntensity: 0.38,
      roughness: 0.45,
      metalness: 0.35,
    });
    const stripeMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
    for (const frac of [0.16, 0.34, 0.51, 0.79]) {
      const hSp = samples[Math.floor(SAMPLE_COUNT * frac)];
      const hGrp = new THREE.Group();
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 2.3, 12), hazardMat);
      barrel.position.y = 1.15;
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.19, 1.19, 0.36, 12), stripeMat);
      stripe.position.y = 1.25;
      hGrp.add(barrel, stripe);
      hGrp.position.copy(hSp.pos);
      group.add(hGrp);
      movingHazards.push({
        s: hSp.s,
        baseLateral: 0,
        amplitude: Math.max(3.5, hSp.halfWidth - 2.6),
        speed: 1.35 + frac * 1.1,
        phase: frac * 11,
        lateral: 0,
        radius: 1.65,
        mesh: hGrp,
        wx: hSp.pos.x,
        wy: hSp.pos.y,
        wz: hSp.pos.z,
      });
    }
  }

  const steamVents: SteamVentZone[] = [];
  if (theme.hasSteamVents) {
    const ventRingMat = new THREE.MeshBasicMaterial({
      color: '#f97316',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75,
    });
    const ventPlumeMat = new THREE.MeshBasicMaterial({
      color: '#ffedd5',
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    for (let vi = 0; vi < 6; vi++) {
      const frac = 0.14 + vi * 0.13;
      const vSp = samples[Math.floor(SAMPLE_COUNT * frac)];
      const lat = (vi % 2 === 0 ? -1 : 1) * 3.8;
      const vPos = vSp.pos.clone().addScaledVector(vSp.right, lat);
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.2, 2.35, 18), ventRingMat.clone());
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(vPos.x, vPos.y + 0.14, vPos.z);
      const plume = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 2.1, 8.5, 10, 1, true), ventPlumeMat.clone());
      plume.position.set(vPos.x, vPos.y + 4.3, vPos.z);
      group.add(ring, plume);
      steamVents.push({
        s: vSp.s,
        lateral: lat,
        radius: 2.55,
        cycleSec: 3.4,
        phase: vi * 0.9,
        active: false,
        plume,
        ring,
        wx: vPos.x,
        wy: vPos.y,
        wz: vPos.z,
      });
    }
  }

  const shortcutGates: ShortcutGateZone[] = [];
  if (theme.hasShortcutGate) {
    const gateMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.72,
    });
    for (const frac of [0.32, 0.69]) {
      const gSp = samples[Math.floor(SAMPLE_COUNT * frac)];
      const lat = -gSp.halfWidth * 0.56;
      const gGrp = new THREE.Group();
      const postL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 0.45), gateMat);
      const postR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 0.45), gateMat);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.5, 0.5), gateMat);
      postL.position.set(-2.2, 2.6, 0);
      postR.position.set(2.2, 2.6, 0);
      bar.position.set(0, 5.2, 0);
      gGrp.add(postL, postR, bar);
      gGrp.position.copy(gSp.pos).addScaledVector(gSp.right, lat);
      gGrp.lookAt(gGrp.position.clone().add(gSp.tangent));
      group.add(gGrp);
      shortcutGates.push({ s: gSp.s, lateral: lat, width: 4.8, mesh: gGrp });
    }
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
  const obstacles: SolidObstacle[] = [];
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
        const rockRadius = 3.2 + (i % 3);
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rockRadius, 1), rockMat);
        rock.position.copy(sp.pos).addScaledVector(sp.right, outSide * (sp.halfWidth + 6.5));
        rock.scale.set(1.15, 1.25, 1.45);
        group.add(rock);
        anchorToGround(rock);
        obstacles.push({
          wx: rock.position.x,
          wy: rock.position.y,
          wz: rock.position.z,
          radius: rockRadius * 1.15,
          kind: 'rock',
        });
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
    if (offset < sp.halfWidth + 5.6) {
      obstacles.push({
        wx: bx,
        wy: by,
        wz: bz,
        radius: Math.max(sx, sz) * 0.95,
        kind: 'rock',
      });
    }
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
  const padCandidates = [0.28, 0.72, 0.48, 0.88];
  padCandidates.slice(0, GAME_FEEL.nitro.boostPadsMax).forEach((frac, idx) => {
    const sp = sampleAtS(frac * totalLength);
    const lat = idx % 2 === 0 ? -2.2 : 2.2;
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
  const canisterSpots: Array<{ frac: number; lat: number; kind: 'nitro' }> = [
    { frac: 0.21, lat: -3.6, kind: 'nitro' }, // Exit of first hard bend / risky outer line
    { frac: 0.62, lat: 4.1, kind: 'nitro' },  // End of mid-lap straight / shortcut side
    { frac: 0.84, lat: -2.8, kind: 'nitro' }, // Backup if config ever raises canistersPerLap to 3
  ];
  const pickupDefs: Array<{ frac: number; lat: number; kind: TrackPickup['kind'] }> = [
    ...canisterSpots.slice(0, Math.max(1, Math.min(3, GAME_FEEL.nitro.canistersPerLap))),
    { frac: 0.25, lat: 0, kind: 'coin' },
    { frac: 0.39, lat: 4.5, kind: 'shield' },
    { frac: 0.46, lat: -2.0, kind: 'repair' },
    { frac: 0.64, lat: 0, kind: 'coin' },
    { frac: 0.74, lat: 4.0, kind: 'magnet' },
    { frac: 0.81, lat: 2.2, kind: 'repair' },
  ];
  pickupDefs.forEach((pd, idx) => {
    const sp = sampleAtS(pd.frac * totalLength);
    const pg = new THREE.Group();
    const color =
      pd.kind === 'nitro'
        ? '#22d3ee'
        : pd.kind === 'shield'
        ? '#a855f7'
        : pd.kind === 'magnet'
        ? '#10b981'
        : pd.kind === 'repair'
        ? '#4ade80'
        : '#facc15';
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
    } else if (pd.kind === 'repair') {
      const barH = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.52, 0.4), iconMat);
      const barV = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.65, 0.4), iconMat);
      icon.add(barH, barV);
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
    movingHazards,
    steamVents,
    shortcutGates,
    obstacles,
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
      for (const mh of movingHazards) {
        const lat = mh.baseLateral + Math.sin(time * mh.speed + mh.phase) * mh.amplitude;
        mh.lateral = lat;
        const mSp = sampleAtS(mh.s);
        mh.wx = mSp.pos.x + mSp.right.x * lat;
        mh.wy = mSp.pos.y + mSp.right.y * lat;
        mh.wz = mSp.pos.z + mSp.right.z * lat;
        mh.mesh.position.set(mh.wx, mh.wy, mh.wz);
        mh.mesh.rotation.y = time * 1.8;
      }
      for (const sv of steamVents) {
        const cyc = ((time + sv.phase) % sv.cycleSec) / sv.cycleSec;
        sv.active = cyc > 0.56;
        sv.plume.visible = sv.active;
        if (sv.active) {
          const pScale = 0.65 + Math.sin((cyc - 0.56) * Math.PI * 2.2) * 0.45;
          sv.plume.scale.set(1, Math.max(0.25, pScale), 1);
          sv.plume.position.y = sv.wy + 4.3 * Math.max(0.25, pScale);
        }
        (sv.ring.material as THREE.MeshBasicMaterial).color.set(
          sv.active ? '#ef4444' : cyc > 0.36 ? '#facc15' : '#f97316'
        );
      }
      for (const sg of shortcutGates) {
        sg.mesh.scale.setScalar(1 + Math.sin(time * 4.5 + sg.s) * 0.04);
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
