import * as THREE from 'three';
import {
  NPC_CONFIG,
  NpcManager,
  type AmbientNpcActivity,
} from '../lib/npcManager';

export interface AmbientNpcPlacement {
  id: string;
  role: 'villager' | 'mechanic' | 'scout' | 'guide' | 'elder';
  activity: AmbientNpcActivity;
  position: THREE.Vector3;
  route?: THREE.Vector3[];
  lookTarget?: THREE.Vector3;
  colorHex: string;
  hatHex: string;
  lines: string[];
  kind?: 'ambient' | 'hint' | 'objective';
}

interface AmbientNpcRuntime {
  id: string;
  placement: AmbientNpcPlacement;
  x: number;
  y: number;
  z: number;
  yaw: number;
  routeIdx: number;
  state: AmbientNpcActivity;
  phase: number;
  chatTimer: number;
  bubbleVisible: boolean;
  bubbleUntil: number;
  reactUntil: number;
  lineIdx: number;
  lodTier: 0 | 1 | 2;
  group: THREE.Group;
  body: THREE.Mesh;
  head: THREE.Mesh;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  bubble: THREE.Sprite;
  bubbleMat: THREE.SpriteMaterial;
  bubbleTextures: THREE.CanvasTexture[];
}

export interface AmbientNpcSystem {
  group: THREE.Group;
  count: number;
  triggerEvent: (origin: THREE.Vector3, kind: 'cheer' | 'wave' | 'objective') => void;
  update: (time: number, dt: number, playerPos: THREE.Vector3, cameraPos: THREE.Vector3) => void;
  getStateSummary: () => {
    total: number;
    active: number;
    pooled: number;
    nearCount: number;
    midCount: number;
    farCount: number;
    updateMs: number;
    states: Record<string, number>;
  };
  dispose: () => void;
}

function makeSpeechBubbleTexture(
  text: string,
  kind: 'ambient' | 'hint' | 'objective' = 'ambient'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 384, 96);
    const borderCol =
      kind === 'objective' ? '#facc15' : kind === 'hint' ? '#38bdf8' : '#94a3b8';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(10, 8, 364, 66, 16);
    ctx.fill();
    ctx.stroke();

    // Small tail triangle
    ctx.beginPath();
    ctx.moveTo(180, 74);
    ctx.lineTo(192, 90);
    ctx.lineTo(204, 74);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Kind tag + crisp high-contrast light text
    if (kind !== 'ambient') {
      ctx.fillStyle = borderCol;
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(kind === 'objective' ? 'SIDE OBJECTIVE' : 'TIP', 192, 27);
    }
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 19px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const clipped = text.length > 34 ? text.slice(0, 33) + '…' : text;
    ctx.fillText(clipped, 192, kind === 'ambient' ? 42 : 49);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds ambient/friendly 3D village & menu NPCs powered by the shared `NpcManager`:
 * - Walking routes between cabins & start arch
 * - Fireside sitting NPCs warming hands
 * - Prop workers tending crates & pit gear
 * - Speech bubbles with casual chatter, hints, tutorials & side objectives
 * - Smooth turn & wave reaction when the player comes nearby
 */
export function buildAmbientVillageNpcs(
  placements: AmbientNpcPlacement[],
  options?: { isMobile?: boolean; scale?: number }
): AmbientNpcSystem {
  const isMobile = Boolean(options?.isMobile);
  const maxAllowed = isMobile ? NPC_CONFIG.ambientMaxMobile : NPC_CONFIG.ambientMaxDesktop;
  const used = placements.slice(0, maxAllowed);
  const scale = options?.scale ?? 1.25;
  const root = new THREE.Group();

  // Shared geometries for minimal draw overhead
  const torsoGeo = new THREE.CapsuleGeometry(0.26, 0.52, 4, 8);
  const headGeo = new THREE.SphereGeometry(0.2, 8, 8);
  const hatGeo = new THREE.ConeGeometry(0.22, 0.28, 8);
  const armGeo = new THREE.BoxGeometry(0.11, 0.46, 0.11);
  armGeo.translate(0, 0.2, 0);
  const skinMat = new THREE.MeshStandardMaterial({ color: '#fde6c4', roughness: 0.72 });

  const manager = new NpcManager<AmbientNpcRuntime>(
    () => {
      const group = new THREE.Group();
      const body = new THREE.Mesh(
        torsoGeo,
        new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.82 })
      );
      body.position.y = 0.62;
      const head = new THREE.Mesh(headGeo, skinMat);
      head.position.y = 1.22;
      const hat = new THREE.Mesh(
        hatGeo,
        new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.86 })
      );
      hat.position.y = 0.24;
      head.add(hat);
      const armL = new THREE.Mesh(armGeo, body.material);
      armL.position.set(-0.34, 0.88, 0);
      const armR = new THREE.Mesh(armGeo, body.material);
      armR.position.set(0.34, 0.88, 0);
      const bubbleMat = new THREE.SpriteMaterial({
        transparent: true,
        depthWrite: false,
      });
      const bubble = new THREE.Sprite(bubbleMat);
      bubble.position.set(0, 2.38, 0);
      bubble.scale.set(3.2, 0.8, 1);
      bubble.visible = false;
      group.add(body, head, armL, armR, bubble);
      return {
        id: '',
        placement: used[0],
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        routeIdx: 0,
        state: 'walk',
        phase: 0,
        chatTimer: 2,
        bubbleVisible: false,
        bubbleUntil: 0,
        reactUntil: 0,
        lineIdx: 0,
        lodTier: 0,
        group,
        body,
        head,
        armL,
        armR,
        bubble,
        bubbleMat,
        bubbleTextures: [],
      };
    },
    (rt) => {
      rt.bubble.visible = false;
      rt.bubbleVisible = false;
      rt.bubbleUntil = 0;
      rt.reactUntil = 0;
      rt.lineIdx = 0;
      rt.routeIdx = 0;
    },
    used.length
  );

  used.forEach((p, idx) => {
    const rt = manager.acquire();
    rt.id = p.id;
    rt.placement = p;
    rt.x = p.position.x;
    rt.y = p.position.y;
    rt.z = p.position.z;
    rt.state = p.activity;
    rt.phase = idx * 1.37;
    rt.chatTimer = 2.0 + idx * 1.9;
    rt.group.position.set(rt.x, rt.y, rt.z);
    rt.group.scale.setScalar(scale);

    (rt.body.material as THREE.MeshStandardMaterial).color.set(p.colorHex);
    const hatMesh = rt.head.children[0] as THREE.Mesh | undefined;
    if (hatMesh) {
      (hatMesh.material as THREE.MeshStandardMaterial).color.set(p.hatHex);
    }

    rt.bubbleTextures = p.lines.map((line) => makeSpeechBubbleTexture(line, p.kind ?? 'ambient'));
    if (rt.bubbleTextures.length > 0) {
      rt.bubbleMat.map = rt.bubbleTextures[0];
      rt.bubbleMat.needsUpdate = true;
    }
    if (p.lookTarget) {
      rt.yaw = Math.atan2(p.lookTarget.x - rt.x, p.lookTarget.z - rt.z);
    }
    root.add(rt.group);
  });

  const statesCount: Record<string, number> = {};

  return {
    group: root,
    count: manager.active.length,
    triggerEvent(origin, kind) {
      for (let i = 0; i < manager.active.length; i += 1) {
        const rt = manager.active[i];
        const dx = rt.x - origin.x;
        const dz = rt.z - origin.z;
        if (dx * dx + dz * dz < 68 * 68) {
          rt.reactUntil = kind === 'cheer' ? 3.2 : 2.2;
          rt.state = kind === 'cheer' ? 'cheer' : 'wave';
          if (rt.bubbleTextures.length > 0) {
            rt.lineIdx = (rt.lineIdx + 1) % rt.bubbleTextures.length;
            rt.bubbleMat.map = rt.bubbleTextures[rt.lineIdx];
            rt.bubbleMat.needsUpdate = true;
            rt.bubbleVisible = true;
            rt.bubbleUntil = 3.2;
            rt.bubble.visible = true;
          }
        }
      }
    },
    update(time, dt, playerPos, cameraPos) {
      const started = manager.beginTick();
      const nearSq = NPC_CONFIG.lodMidDist3d * NPC_CONFIG.lodMidDist3d;
      const farSq = NPC_CONFIG.lodFarDist3d * NPC_CONFIG.lodFarDist3d;

      for (let i = 0; i < manager.active.length; i += 1) {
        const rt = manager.active[i];
        const dCamX = rt.x - cameraPos.x;
        const dCamZ = rt.z - cameraPos.z;
        const dCamSq = dCamX * dCamX + dCamZ * dCamZ;
        rt.lodTier = dCamSq < nearSq ? 0 : dCamSq < farSq ? 1 : 2;
        if (rt.lodTier === 2) continue;

        const dPx = playerPos.x - rt.x;
        const dPz = playerPos.z - rt.z;
        const dPSq = dPx * dPx + dPz * dPz;
        const playerClose = dPSq < 18 * 18;

        // Staggered AI decisions (route, chat bubble timing, player greeting)
        if (manager.shouldUpdateIndex(i)) {
          if (rt.reactUntil > 0) {
            rt.reactUntil = Math.max(0, rt.reactUntil - dt * NPC_CONFIG.staggerBuckets);
            if (rt.reactUntil <= 0) rt.state = rt.placement.activity;
          } else if (playerClose && rt.placement.activity !== 'sit') {
            rt.state = 'wave';
            if (!rt.bubbleVisible && rt.bubbleTextures.length > 0 && dPSq < 13 * 13) {
              rt.bubbleVisible = true;
              rt.bubbleUntil = 4.2;
              rt.bubble.visible = true;
            }
          } else {
            rt.state = rt.placement.activity;
          }

          if (rt.bubbleUntil > 0) {
            rt.bubbleUntil -= dt * NPC_CONFIG.staggerBuckets;
            if (rt.bubbleUntil <= 0) {
              rt.bubbleVisible = false;
              rt.bubble.visible = false;
            }
          } else if (rt.placement.lines.length > 0) {
            rt.chatTimer -= dt * NPC_CONFIG.staggerBuckets;
            if (rt.chatTimer <= 0) {
              rt.chatTimer = 7.5 + ((i * 2.3) % 5.5);
              if (rt.lodTier === 0 && dCamSq < 46 * 46) {
                rt.lineIdx = (rt.lineIdx + 1) % rt.bubbleTextures.length;
                rt.bubbleMat.map = rt.bubbleTextures[rt.lineIdx];
                rt.bubbleMat.needsUpdate = true;
                rt.bubbleVisible = true;
                rt.bubbleUntil = 3.8;
                rt.bubble.visible = true;
              }
            }
          }
        }

        // Smooth motion along route or facing target
        if (rt.state === 'walk' && rt.placement.route && rt.placement.route.length > 1) {
          const target = rt.placement.route[rt.routeIdx];
          const dx = target.x - rt.x;
          const dz = target.z - rt.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.7) {
            rt.routeIdx = (rt.routeIdx + 1) % rt.placement.route.length;
          } else {
            const step = Math.min(dist, 2.2 * dt);
            rt.x += (dx / dist) * step;
            rt.z += (dz / dist) * step;
            rt.yaw = Math.atan2(dx, dz);
          }
          rt.group.position.set(rt.x, rt.y, rt.z);
        } else if (playerClose || rt.state === 'wave') {
          const targetYaw = Math.atan2(dPx, dPz);
          let diff = targetYaw - rt.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          rt.yaw += diff * (1 - Math.exp(-7 * dt));
        } else if (rt.placement.lookTarget) {
          rt.yaw = Math.atan2(rt.placement.lookTarget.x - rt.x, rt.placement.lookTarget.z - rt.z);
        }

        // Articulated pose
        const t = time * 4.2 + rt.phase;
        rt.group.rotation.y = rt.yaw;
        if (rt.state === 'sit') {
          rt.body.position.y = 0.42;
          rt.head.position.y = 1.0 + Math.sin(t * 0.4) * 0.02;
          rt.armL.position.y = 0.68;
          rt.armR.position.y = 0.68;
          // Gently warming hands over fire
          rt.armL.rotation.set(0.95 + Math.sin(t * 0.8) * 0.12, 0, 0.25);
          rt.armR.rotation.set(0.95 - Math.sin(t * 0.8) * 0.12, 0, -0.25);
        } else if (rt.state === 'work') {
          rt.body.position.y = 0.6 + Math.abs(Math.sin(t)) * 0.03;
          rt.head.position.y = 1.2;
          rt.armL.position.y = 0.88;
          rt.armR.position.y = 0.88;
          rt.armL.rotation.set(0.45, 0, 0.25);
          rt.armR.rotation.set(0.9 + Math.sin(t * 2.1) * 0.65, 0, -0.2);
        } else if (rt.state === 'wave') {
          rt.body.position.y = 0.62 + Math.abs(Math.sin(t * 0.9)) * 0.05;
          rt.head.position.y = 1.22;
          rt.armL.position.y = 0.88;
          rt.armR.position.y = 0.88;
          rt.armL.rotation.set(0, 0, 0.18);
          rt.armR.rotation.set(0, 0, -2.55 - Math.sin(t * 2.2) * 0.45);
        } else if (rt.state === 'cheer') {
          const hop = Math.abs(Math.sin(t * 1.8)) * 0.34;
          rt.body.position.y = 0.62 + hop;
          rt.head.position.y = 1.22 + hop;
          rt.armL.position.y = 0.88 + hop;
          rt.armR.position.y = 0.88 + hop;
          rt.armL.rotation.set(0, 0, 2.5 + Math.sin(t * 2.2) * 0.35);
          rt.armR.rotation.set(0, 0, -2.5 - Math.cos(t * 2.2) * 0.35);
        } else {
          // walk
          const stride = Math.abs(Math.sin(t * 1.35)) * 0.06;
          rt.body.position.y = 0.62 + stride;
          rt.head.position.y = 1.22 + stride;
          rt.armL.position.y = 0.88 + stride;
          rt.armR.position.y = 0.88 + stride;
          rt.armL.rotation.set(Math.sin(t * 1.35) * 0.55, 0, 0.15);
          rt.armR.rotation.set(-Math.sin(t * 1.35) * 0.55, 0, -0.15);
        }

        if (rt.bubble.visible) {
          rt.bubble.position.y = (rt.state === 'sit' ? 2.08 : 2.38) + Math.sin(time * 2.6 + rt.phase) * 0.08;
        }
      }
      manager.endTick(started);
    },
    getStateSummary() {
      for (const k of Object.keys(statesCount)) statesCount[k] = 0;
      let nearCount = 0;
      let midCount = 0;
      let farCount = 0;
      for (let i = 0; i < manager.active.length; i += 1) {
        const rt = manager.active[i];
        statesCount[rt.state] = (statesCount[rt.state] || 0) + 1;
        if (rt.lodTier === 0) nearCount += 1;
        else if (rt.lodTier === 1) midCount += 1;
        else farCount += 1;
      }
      return {
        total: manager.active.length + manager.pooledCount,
        active: manager.active.length,
        pooled: manager.pooledCount,
        nearCount,
        midCount,
        farCount,
        updateMs: manager.lastUpdateMs,
        states: { ...statesCount },
      };
    },
    dispose() {
      for (let i = 0; i < manager.active.length; i += 1) {
        const rt = manager.active[i];
        (rt.body.material as THREE.Material).dispose();
        const hatMesh = rt.head.children[0] as THREE.Mesh | undefined;
        if (hatMesh) (hatMesh.material as THREE.Material).dispose();
        rt.bubbleMat.dispose();
        rt.bubbleTextures.forEach((tex) => tex.dispose());
      }
      torsoGeo.dispose();
      headGeo.dispose();
      hatGeo.dispose();
      armGeo.dispose();
      skinMat.dispose();
      manager.dispose();
    },
  };
}
