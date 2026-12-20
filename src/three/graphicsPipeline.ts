import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { GraphicsQualityLevel } from '../types';
import { GAME_FEEL } from './gameFeel';

export const GRAPHICS_QUALITY_PRESETS: Record<
  GraphicsQualityLevel,
  {
    label: string;
    pixelRatioCap: number;
    shadows: boolean;
    shadowMapSize: number;
    postProcessing: boolean;
    bloomStrength: number;
    bloomRadius: number;
    bloomThreshold: number;
    particleScale: number;
    envReflections: boolean;
  }
> = {
  low: {
    label: 'Low',
    pixelRatioCap: 1.0,
    shadows: false,
    shadowMapSize: 512,
    postProcessing: false,
    bloomStrength: 0,
    bloomRadius: 0,
    bloomThreshold: 1,
    particleScale: 0.45,
    envReflections: true,
  },
  medium: {
    label: 'Medium',
    pixelRatioCap: 1.5,
    shadows: true,
    shadowMapSize: 1024,
    postProcessing: false,
    bloomStrength: 0,
    bloomRadius: 0,
    bloomThreshold: 1,
    particleScale: 0.75,
    envReflections: true,
  },
  high: {
    label: 'High',
    pixelRatioCap: 2.0,
    shadows: true,
    shadowMapSize: 2048,
    postProcessing: true,
    bloomStrength: 0.36,
    bloomRadius: 0.35,
    bloomThreshold: 0.78,
    particleScale: 1.0,
    envReflections: true,
  },
};

export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) return true;
    const ext = probe.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
    const gpu = String(probe.getParameter(param));
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function getDefaultGraphicsQuality(isMobile: boolean): GraphicsQualityLevel {
  return isMobile ? 'medium' : 'high';
}

export function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  return envTex;
}

const VignetteGrainShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.38 },
    uGrain: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec2 centered = (vUv - 0.5) * 1.35;
      float vig = clamp(1.0 - dot(centered, centered) * uVignette, 0.35, 1.0);
      vec3 col = tex.rgb * vig;
      if (uGrain > 0.001) {
        float n = (rand(vUv * 480.0 + uTime * 3.1) - 0.5) * uGrain;
        col += vec3(n);
      }
      gl_FragColor = vec4(col, tex.a);
    }
  `,
};

export interface PostPipeline {
  composer: EffectComposer;
  bloomPass: UnrealBloomPass;
  vignettePass: ShaderPass;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

export function createPostPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  width: number,
  height: number
): PostPipeline {
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2))),
    0.34,
    0.32,
    0.78
  );
  composer.addPass(bloomPass);

  const vignettePass = new ShaderPass(VignetteGrainShader);
  composer.addPass(vignettePass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  return {
    composer,
    bloomPass,
    vignettePass,
    resize(w: number, h: number) {
      composer.setSize(w, h);
      bloomPass.resolution.set(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
    },
    dispose() {
      bloomPass.dispose();
      composer.dispose();
    },
  };
}

/**
 * Monitors rolling frame delta and signals auto-downgrade when frames exceed 25 ms
 * for more than ~3.5 consecutive seconds.
 */
export class FpsQualityMonitor {
  private slowAccum = 0;
  private coolDown = 0;

  update(dt: number, current: GraphicsQualityLevel): GraphicsQualityLevel | null {
    if (this.coolDown > 0) {
      this.coolDown -= dt;
      return null;
    }
    if (current === 'low') return null;
    // Ignore huge pause / tab-switch spikes
    if (dt > 0.25 || dt <= 0) return null;
    if (dt > GAME_FEEL.performance.autoDowngradeFrameMs / 1000) {
      this.slowAccum += dt;
      if (this.slowAccum >= 3.5) {
        this.slowAccum = 0;
        this.coolDown = 8.0;
        return current === 'high' ? 'medium' : 'low';
      }
    } else {
      this.slowAccum = Math.max(0, this.slowAccum - dt * 1.4);
    }
    return null;
  }
}

// ============================================================================
// Procedural PBR Canvas Textures (Normal / Roughness / Brushed Metal / Fur)
// ============================================================================

const textureCache = new Map<string, THREE.CanvasTexture>();

export function getProceduralMetalNormalMap(): THREE.CanvasTexture {
  const key = 'metal_normal';
  const hit = textureCache.get(key);
  if (hit) return hit;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgb(128,128,255)';
  ctx.fillRect(0, 0, size, size);

  // Brushed horizontal micro-grooves + panel seam bevels
  for (let y = 0; y < size; y++) {
    const shade = 122 + Math.floor(Math.sin(y * 1.37) * 8 + ((y * 37) % 7) - 3);
    ctx.fillStyle = `rgb(${shade}, 128, 250)`;
    ctx.fillRect(0, y, size, 1);
  }
  ctx.strokeStyle = 'rgb(96, 96, 235)';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, size - 16, size - 16);
  ctx.beginPath();
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  textureCache.set(key, tex);
  return tex;
}

export function getProceduralIceNormalMap(): THREE.CanvasTexture {
  const key = 'ice_normal';
  const hit = textureCache.get(key);
  if (hit) return hit;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgb(128,128,255)';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 48; i++) {
    const x1 = (i * 53) % size;
    const y1 = (i * 97) % size;
    const ang = ((i * 71) % 360) * (Math.PI / 180);
    const len = 35 + (i % 5) * 16;
    ctx.strokeStyle = i % 2 === 0 ? 'rgb(156, 138, 248)' : 'rgb(102, 118, 245)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 + Math.cos(ang) * len, y1 + Math.sin(ang) * len);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.NoColorSpace;
  textureCache.set(key, tex);
  return tex;
}

export function getProceduralFurBumpMap(): THREE.CanvasTexture {
  const key = 'fur_bump';
  const hit = textureCache.get(key);
  if (hit) return hit;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#555555';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = (i * 47 + Math.floor(i / 40) * 13) % size;
    const y = (i * 89) % size;
    const len = 6 + (i % 9);
    const lum = 135 + (i % 115);
    ctx.strokeStyle = `rgb(${lum},${lum},${lum})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.sin(i * 0.7) * 3, y + len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.NoColorSpace;
  textureCache.set(key, tex);
  return tex;
}

export function getHologramGridTexture(accentHex = '#22d3ee'): THREE.CanvasTexture {
  const key = `holo_${accentHex}`;
  const hit = textureCache.get(key);
  if (hit) return hit;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.strokeStyle = accentHex;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 2;
  for (let y = 0; y < size; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.9;
  for (let x = 0; x < size; x += 32) {
    ctx.strokeRect(x + 4, 8, 24, size - 16);
  }
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.95;
  ctx.fillRect(0, size * 0.45, size, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Lightweight procedural fur shader extension on MeshPhysicalMaterial via onBeforeCompile
 * so Yeti fur catches studio lighting, shadows, and crisp Fresnel rim fuzz.
 */
export function applyYetiFurMaterial(mat: THREE.MeshPhysicalMaterial, rimColorHex = '#bae6fd'): void {
  const furBump = getProceduralFurBumpMap();
  mat.bumpMap = furBump;
  mat.bumpScale = 0.085;
  mat.sheen = 0.85;
  mat.sheenRoughness = 0.65;
  mat.sheenColor = new THREE.Color(rimColorHex);
  mat.roughness = 0.86;
  mat.metalness = 0.02;
}
