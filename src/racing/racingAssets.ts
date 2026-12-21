import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { RaceTrackId } from './racingTypes';

// Bundled real textures generated with Gemini image generation API (guaranteed zero-404 in Vite)
import snowAlbedoUrl from '../assets/images/snow_albedo_1797705591447.jpg';
import iceAlbedoUrl from '../assets/images/ice_albedo_1797705591524.jpg';
import rockAlbedoUrl from '../assets/images/rock_albedo_1797705590746.jpg';
import packedDirtAlbedoUrl from '../assets/images/packed_dirt_albedo_1797705606964.jpg';
import woodAlbedoUrl from '../assets/images/wood_albedo_1797705592177.jpg';
import furAlbedoUrl from '../assets/images/fur_albedo_1797705621339.jpg';
import pineBillboardUrl from '../assets/images/pine_billboard_1797705623239.jpg';
import skyGlacierUrl from '../assets/images/sky_glacier_village_1797705607224.jpg';
import skyAuroraUrl from '../assets/images/sky_aurora_ridge_1797705607756.jpg';
import skyOrbitalUrl from '../assets/images/sky_orbital_rift_1797705608903.jpg';

export interface RacingAssetBundle {
  snowMap: THREE.Texture;
  snowNormal: THREE.CanvasTexture;
  snowRoughness: THREE.CanvasTexture;
  iceMap: THREE.Texture;
  iceNormal: THREE.CanvasTexture;
  iceRoughness: THREE.CanvasTexture;
  rockMap: THREE.Texture;
  rockNormal: THREE.CanvasTexture;
  roadMap: THREE.Texture;
  roadNormal: THREE.CanvasTexture;
  woodMap: THREE.Texture;
  woodNormal: THREE.CanvasTexture;
  furMap: THREE.Texture;
  pineBillboardMap: THREE.CanvasTexture;
  skyMap: THREE.Texture;
  glbModels: Map<string, THREE.Group>;
  dispose: () => void;
}

const SKY_BY_TRACK: Record<RaceTrackId, string> = {
  glacier_well: skyGlacierUrl,
  blizzard_night: skyAuroraUrl,
  aurora_summit: skyAuroraUrl,
  ice_cave_tunnel: skyAuroraUrl,
  frozen_lake: skyGlacierUrl,
  volcanic_vents: skyOrbitalUrl,
  storm_canyon: skyGlacierUrl,
  neon_arcade: skyOrbitalUrl,
  orbital_rift: skyOrbitalUrl,
  monarch_citadel: skyOrbitalUrl,
};

const OPTIONAL_GLB_KEYS = [
  'pine_a',
  'pine_b',
  'pine_c',
  'rock_boulder',
  'wooden_bridge',
  'cabin',
  'start_gantry',
  'grandstand',
  'tire_barrier',
];
const OPTIONAL_MODEL_TIMEOUT_MS = 5000;

async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), OPTIONAL_MODEL_TIMEOUT_MS);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    window.clearTimeout(timeoutId);
  }
}

async function loadOptionalGlb(
  loader: GLTFLoader,
  modelUrl: string
): Promise<THREE.Group | null> {
  const controller = new AbortController();
  let timeoutId = 0;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = window.setTimeout(() => {
      controller.abort();
      reject(new Error(`Optional model request timed out after ${OPTIONAL_MODEL_TIMEOUT_MS}ms`));
    }, OPTIONAL_MODEL_TIMEOUT_MS);
  });
  const load = (async () => {
    const headResponse = await fetch(modelUrl, { method: 'HEAD', signal: controller.signal });
    const headContentType = headResponse.headers.get('content-type')?.toLowerCase() || '';
    const isModelContentType = (contentType: string) =>
      contentType.includes('model/gltf-binary') ||
      contentType.includes('application/octet-stream') ||
      contentType.includes('model/gltf+json') ||
      contentType.includes('application/json');
    if (
      headContentType.includes('text/html') ||
      (headResponse.ok && !isModelContentType(headContentType)) ||
      (!headResponse.ok && headResponse.status !== 405)
    ) {
      return null;
    }

    const response = await fetch(modelUrl, { signal: controller.signal });
    const contentType = response.headers.get('content-type')?.toLowerCase() || '';
    if (!response.ok || !isModelContentType(contentType) || contentType.includes('text/html')) return null;

    const data = await response.arrayBuffer();
    const modelBase = new URL('.', response.url || new URL(modelUrl, window.location.href).href).href;
    const gltf = await loader.parseAsync(data, modelBase);
    return gltf.scene;
  })();

  try {
    return await Promise.race([load, timeout]);
  } finally {
    window.clearTimeout(timeoutId);
    controller.abort();
  }
}

function deriveNormalAndRoughness(
  img: HTMLImageElement,
  size: number,
  strength: number,
  roughBase: number,
  roughContrast: number
): { normal: THREE.CanvasTexture; roughness: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0, size, size);
  const src = ctx.getImageData(0, 0, size, size).data;

  const luma = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    luma[i] = (src[i * 4] * 0.299 + src[i * 4 + 1] * 0.587 + src[i * 4 + 2] * 0.114) / 255;
  }

  // Sobel normal map
  const nCanvas = document.createElement('canvas');
  nCanvas.width = size;
  nCanvas.height = size;
  const nCtx = nCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);

  // Roughness map
  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (luma[y * size + xp] - luma[y * size + xm]) * strength;
      const dy = (luma[yp * size + x] - luma[ym * size + x]) * strength;
      const len = Math.hypot(dx, dy, 1);
      const idx = (y * size + x) * 4;
      nImg.data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      const rv = Math.max(
        0,
        Math.min(1, roughBase + (0.5 - luma[y * size + x]) * roughContrast)
      );
      const rb = Math.round(rv * 255);
      rImg.data[idx] = rb;
      rImg.data[idx + 1] = rb;
      rImg.data[idx + 2] = rb;
      rImg.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const normal = new THREE.CanvasTexture(nCanvas);
  normal.wrapS = THREE.RepeatWrapping;
  normal.wrapT = THREE.RepeatWrapping;
  normal.colorSpace = THREE.NoColorSpace;

  const roughness = new THREE.CanvasTexture(rCanvas);
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.colorSpace = THREE.NoColorSpace;

  return { normal, roughness };
}

function buildCutoutAlphaTexture(img: HTMLImageElement): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0, size, size);
  const id = ctx.getImageData(0, 0, size, size);
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = Math.max(d[i], d[i + 1], d[i + 2]);
    // Cleanly key out pure black background around the generated pine spruce silhouette
    const alpha = lum < 14 ? 0 : lum < 40 ? Math.round(((lum - 14) / 26) * 255) : 255;
    d[i + 3] = alpha;
  }
  ctx.putImageData(id, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function loadTextureAsync(
  loader: THREE.TextureLoader,
  url: string,
  wrap = true,
  aniso = 4
): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        if (wrap) {
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
        }
        tex.anisotropy = aniso;
        resolve(tex);
      },
      undefined,
      reject
    );
  });
}

/**
 * Lazy-loads textures, derived PBR normal/roughness maps, skybox, and optional
 * .glb models for the requested track with progress callbacks.
 */
export async function loadRacingAssetsForTrack(
  trackId: RaceTrackId,
  maxAnisotropy: number,
  onProgress?: (pct: number, stage: string) => void
): Promise<RacingAssetBundle> {
  const loader = new THREE.TextureLoader();
  const gltfLoader = new GLTFLoader();
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  onProgress?.(10, 'Loading snow & terrain materials...');
  const [snowMap, iceMap, rockMap] = await Promise.all([
    loadTextureAsync(loader, snowAlbedoUrl, true, aniso),
    loadTextureAsync(loader, iceAlbedoUrl, true, aniso),
    loadTextureAsync(loader, rockAlbedoUrl, true, aniso),
  ]);

  onProgress?.(35, 'Loading road, timber & foliage sprites...');
  const [roadMap, woodMap, furMap, pineRaw] = await Promise.all([
    loadTextureAsync(loader, packedDirtAlbedoUrl, true, aniso),
    loadTextureAsync(loader, woodAlbedoUrl, true, aniso),
    loadTextureAsync(loader, furAlbedoUrl, true, aniso),
    loadTextureAsync(loader, pineBillboardUrl, false, aniso),
  ]);

  onProgress?.(60, 'Loading panoramic skybox...');
  const skyMap = await loadTextureAsync(loader, SKY_BY_TRACK[trackId], false, aniso);
  skyMap.mapping = THREE.EquirectangularReflectionMapping;

  onProgress?.(76, 'Synthesizing PBR normal & roughness maps...');
  const snowDerived = deriveNormalAndRoughness(snowMap.image as HTMLImageElement, 128, 3.2, 0.72, 0.35);
  const iceDerived = deriveNormalAndRoughness(iceMap.image as HTMLImageElement, 128, 4.0, 0.14, 0.25);
  const rockDerived = deriveNormalAndRoughness(rockMap.image as HTMLImageElement, 128, 5.2, 0.8, 0.28);
  const roadDerived = deriveNormalAndRoughness(roadMap.image as HTMLImageElement, 128, 4.2, 0.82, 0.24);
  const woodDerived = deriveNormalAndRoughness(woodMap.image as HTMLImageElement, 128, 4.0, 0.76, 0.22);
  const pineBillboardMap = buildCutoutAlphaTexture(pineRaw.image as HTMLImageElement);
  pineRaw.dispose();

  // Attempt optional GLB manifest models (silent fast fallback to procedural multi-part geometry)
  onProgress?.(88, 'Checking optional 3D model packs...');
  const glbModels = new Map<string, THREE.Group>();
  try {
    const manifestRes = await fetchWithTimeout('/assets/racing/manifest.json');
    if (manifestRes.ok) {
      const manifest = (await manifestRes.json()) as { models?: Record<string, string> };
      const modelsObj = manifest.models || {};
      const results = await Promise.allSettled(
        OPTIONAL_GLB_KEYS.map(async (key) => {
          const modelUrl = modelsObj[key];
          if (!modelUrl) return null;
          const scene = await loadOptionalGlb(gltfLoader, modelUrl);
          return scene ? ([key, scene] as const) : null;
        })
      );
      for (const result of results) {
        if (result.status === 'fulfilled' && result.value) {
          glbModels.set(result.value[0], result.value[1]);
        }
      }
      if (glbModels.size === 0) {
        console.warn(
          '[SnowDrifterRacing] Optional .glb model files not found under /assets/racing/models/ — using detailed procedural multi-part fallbacks.'
        );
      }
    }
  } catch {
    console.warn(
      '[SnowDrifterRacing] Asset manifest unavailable — using detailed procedural multi-part fallbacks.'
    );
  }

  onProgress?.(100, 'Ready on the starting grid!');

  return {
    snowMap,
    snowNormal: snowDerived.normal,
    snowRoughness: snowDerived.roughness,
    iceMap,
    iceNormal: iceDerived.normal,
    iceRoughness: iceDerived.roughness,
    rockMap,
    rockNormal: rockDerived.normal,
    roadMap,
    roadNormal: roadDerived.normal,
    woodMap,
    woodNormal: woodDerived.normal,
    furMap,
    pineBillboardMap,
    skyMap,
    glbModels,
    dispose() {
      snowMap.dispose();
      snowDerived.normal.dispose();
      snowDerived.roughness.dispose();
      iceMap.dispose();
      iceDerived.normal.dispose();
      iceDerived.roughness.dispose();
      rockMap.dispose();
      rockDerived.normal.dispose();
      rockDerived.roughness.dispose();
      roadMap.dispose();
      roadDerived.normal.dispose();
      roadDerived.roughness.dispose();
      woodMap.dispose();
      woodDerived.normal.dispose();
      woodDerived.roughness.dispose();
      furMap.dispose();
      pineBillboardMap.dispose();
      skyMap.dispose();
    },
  };
}
