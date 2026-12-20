import * as THREE from 'three';
import { GAME_FEEL } from '../three/gameFeel';

export interface CrowdAnchor {
  position: THREE.Vector3;
  lookAt: THREE.Vector3;
  animState: 0 | 1 | 2 | 3 | 4; // idle, cheer, wave, jump, clap
  phase: number;
  colorIndex: number;
  nearFire?: boolean;
}

export interface CrowdSystem {
  group: THREE.Group;
  count: number;
  fireClusters: THREE.Vector3[];
  update: (time: number, playerPos: THREE.Vector3, celebrateAll: boolean, playerSpeed?: number) => number; // returns crowd proximity 0..1
  dispose: () => void;
}

const PARKA_COLORS = [
  '#e11d48', '#f59e0b', '#0ea5e9', '#10b981', '#a855f7',
  '#f97316', '#38bdf8', '#fde047', '#ec4899', '#cbd5e1',
];

/**
 * Instanced cheering spectator crowd (200+ on desktop, scaled on mobile)
 * with torsos, heads, hats, and waving arms reacting to the player passing.
 */
export function buildInstancedCrowd(
  anchors: CrowdAnchor[],
  maxCount: number
): CrowdSystem {
  const used = anchors.slice(0, maxCount);
  const count = used.length;
  const group = new THREE.Group();

  const torsoGeo = new THREE.CapsuleGeometry(0.28, 0.56, 4, 8);
  const headGeo = new THREE.SphereGeometry(0.2, 8, 8);
  const armGeo = new THREE.BoxGeometry(0.11, 0.52, 0.11);
  armGeo.translate(0, 0.22, 0);

  const torsoMat = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.05 });
  const headMat = new THREE.MeshStandardMaterial({ color: '#fde6c4', roughness: 0.72 });
  const armMat = new THREE.MeshStandardMaterial({ roughness: 0.78 });

  const torsos = new THREE.InstancedMesh(torsoGeo, torsoMat, Math.max(1, count));
  const heads = new THREE.InstancedMesh(headGeo, headMat, Math.max(1, count));
  const leftArms = new THREE.InstancedMesh(armGeo, armMat, Math.max(1, count));
  const rightArms = new THREE.InstancedMesh(armGeo, armMat, Math.max(1, count));
  torsos.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  heads.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  leftArms.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  rightArms.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  torsos.count = count;
  heads.count = count;
  leftArms.count = count;
  rightArms.count = count;

  const col = new THREE.Color();
  for (let i = 0; i < count; i++) {
    col.set(PARKA_COLORS[used[i].colorIndex % PARKA_COLORS.length]);
    torsos.setColorAt(i, col);
    leftArms.setColorAt(i, col);
    rightArms.setColorAt(i, col);
  }
  if (torsos.instanceColor) torsos.instanceColor.needsUpdate = true;
  if (leftArms.instanceColor) leftArms.instanceColor.needsUpdate = true;
  if (rightArms.instanceColor) rightArms.instanceColor.needsUpdate = true;

  group.add(torsos, heads, leftArms, rightArms);

  // Breath steam puffs for fire-lit spectators
  const fireAnchors = used.filter((a) => a.nearFire);
  const fireClusters = fireAnchors.map((a) => a.position.clone());
  const steamCount = Math.min(48, fireAnchors.length * 2);
  let steamPoints: THREE.Points | null = null;
  let steamBase: Float32Array | null = null;
  if (steamCount > 0) {
    steamBase = new Float32Array(steamCount * 3);
    const pos = new Float32Array(steamCount * 3);
    for (let i = 0; i < steamCount; i++) {
      const a = fireAnchors[i % fireAnchors.length];
      steamBase[i * 3] = a.position.x + (Math.random() - 0.5) * 0.4;
      steamBase[i * 3 + 1] = a.position.y + 1.48;
      steamBase[i * 3 + 2] = a.position.z + (Math.random() - 0.5) * 0.4;
      pos[i * 3] = steamBase[i * 3];
      pos[i * 3 + 1] = steamBase[i * 3 + 1];
      pos[i * 3 + 2] = steamBase[i * 3 + 2];
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    steamPoints = new THREE.Points(
      sGeo,
      new THREE.PointsMaterial({
        color: '#e2e8f0',
        size: 0.36,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    );
    group.add(steamPoints);
  }

  const dummy = new THREE.Object3D();
  const baseYaws = used.map((a) => Math.atan2(a.lookAt.x - a.position.x, a.lookAt.z - a.position.z));

  return {
    group,
    count,
    fireClusters,
    update(time: number, playerPos: THREE.Vector3, celebrateAll: boolean, playerSpeed = 0) {
      let nearestDist = 999;
      for (let i = 0; i < count; i++) {
        const a = used[i];
        const dist = a.position.distanceTo(playerPos);
        if (dist < nearestDist) nearestDist = dist;

        const excited =
          celebrateAll ||
          (dist < GAME_FEEL.visuals.crowdReactDistance && Math.abs(playerSpeed) > 12);
        const t = time * (excited ? 7.8 : 2.6) + a.phase;
        // Turn head/body smoothly toward player as they pass
        const playerYaw = Math.atan2(playerPos.x - a.position.x, playerPos.z - a.position.z);
        const yaw = excited ? playerYaw : baseYaws[i];

        const bounce =
          a.animState === 3 || excited
            ? Math.abs(Math.sin(t)) * (excited ? 0.44 : 0.22)
            : Math.sin(t * 0.6) * 0.04;

        dummy.position.set(a.position.x, a.position.y + 0.68 + bounce, a.position.z);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.setScalar(GAME_FEEL.visuals.crowdScale);
        dummy.updateMatrix();
        torsos.setMatrixAt(i, dummy.matrix);

        dummy.position.set(a.position.x, a.position.y + 1.32 + bounce, a.position.z);
        dummy.rotation.set(excited ? -0.1 : 0, yaw + Math.sin(t * 0.5) * 0.14, 0);
        dummy.updateMatrix();
        heads.setMatrixAt(i, dummy.matrix);

        const waveL =
          a.animState === 1 || a.animState === 2 || excited
            ? 2.25 + Math.sin(t * 1.4) * 0.42
            : a.animState === 4
            ? 1.15 + Math.sin(t * 2.2) * 0.3
            : 0.22;
        const waveR =
          a.animState === 1 || excited
            ? -2.25 - Math.cos(t * 1.4) * 0.42
            : a.animState === 4
            ? -1.15 - Math.sin(t * 2.2) * 0.3
            : -0.22;

        const cosY = Math.cos(yaw);
        const sinY = Math.sin(yaw);
        dummy.position.set(
          a.position.x - cosY * 0.34,
          a.position.y + 0.92 + bounce,
          a.position.z + sinY * 0.34
        );
        dummy.rotation.set(0, yaw, waveL);
        dummy.updateMatrix();
        leftArms.setMatrixAt(i, dummy.matrix);

        dummy.position.set(
          a.position.x + cosY * 0.34,
          a.position.y + 0.92 + bounce,
          a.position.z - sinY * 0.34
        );
        dummy.rotation.set(0, yaw, waveR);
        dummy.updateMatrix();
        rightArms.setMatrixAt(i, dummy.matrix);
      }

      torsos.instanceMatrix.needsUpdate = true;
      heads.instanceMatrix.needsUpdate = true;
      leftArms.instanceMatrix.needsUpdate = true;
      rightArms.instanceMatrix.needsUpdate = true;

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

      return Math.max(0, Math.min(1, 1 - (nearestDist - 10) / 70));
    },
    dispose() {
      torsoGeo.dispose();
      headGeo.dispose();
      armGeo.dispose();
      torsoMat.dispose();
      headMat.dispose();
      armMat.dispose();
      steamPoints?.geometry.dispose();
      (steamPoints?.material as THREE.Material | undefined)?.dispose();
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
 * Procedural Web Audio synthesizer for crowd cheer (distance-attenuated),
 * countdown beeps, start horn, rally engine hum, drift snow hiss & fireworks.
 */
export class RacingAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private crowdGain: GainNode | null = null;
  private driftGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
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

      // Shared white noise buffer for crowd roar + drifting snow spray
      const bufLen = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;

      const crowdSrc = this.ctx.createBufferSource();
      crowdSrc.buffer = noiseBuf;
      crowdSrc.loop = true;
      const crowdFilter = this.ctx.createBiquadFilter();
      crowdFilter.type = 'bandpass';
      crowdFilter.frequency.value = 640;
      crowdFilter.Q.value = 1.4;
      this.crowdGain = this.ctx.createGain();
      this.crowdGain.gain.value = 0.0;
      crowdSrc.connect(crowdFilter);
      crowdFilter.connect(this.crowdGain);
      this.crowdGain.connect(this.masterGain);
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
      this.windFilter.type = 'lowpass';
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

  updateContinuous(speedNorm: number, drifting: boolean, crowdProximity: number, active: boolean) {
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
    this.engineOsc.frequency.setTargetAtTime(58 + speedNorm * 135, now, 0.06);
    this.engineGain.gain.setTargetAtTime(active ? 0.075 + speedNorm * 0.08 : 0, now, 0.08);
    this.crowdGain.gain.setTargetAtTime(active ? crowdProximity * 0.24 : 0, now, 0.14);
    this.driftGain.gain.setTargetAtTime(active && drifting ? 0.14 : 0, now, 0.06);
    this.windFilter.frequency.setTargetAtTime(
      GAME_FEEL.audio.windCutoffMinHz +
        speedNorm * (GAME_FEEL.audio.windCutoffMaxHz - GAME_FEEL.audio.windCutoffMinHz),
      now,
      0.1
    );
    this.windGain.gain.setTargetAtTime(
      active ? speedNorm * GAME_FEEL.audio.windMaxGain : 0,
      now,
      0.12
    );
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

  dispose() {
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
  }
}
