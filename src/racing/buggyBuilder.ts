import * as THREE from 'three';
import type { CharacterId, YetiColorId } from '../types';
import { buildYetiRig } from '../three/yetiBuilder';

export interface RallyBuggyRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheelPivots: THREE.Group[]; // [FL, FR, RL, RR]
  wheelMeshes: THREE.Group[];
  headlightCones: THREE.Mesh[];
  brakeLights: THREE.Mesh[];
  nitroFlames: THREE.Mesh[];
  shieldBubble: THREE.Mesh;
  driverRoot: THREE.Object3D;
  emoteSprite: THREE.Sprite | null;
  setFinishEmote: (emote: 'cheer' | 'frustrated' | null) => void;
  setCollisionEmote: (emote: 'bump' | 'angry' | 'shove' | null) => void;
  setHitFlash: (amount: number) => void;
  setDamageVisual: (healthFrac: number) => void;
  dispose: () => void;
}

function makeWheel(radius: number, width: number, tireMat: THREE.Material, rimMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 16),
    tireMat
  );
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  g.add(tire);

  // Knobby rally treads around tire circumference
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const lug = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.92, 0.08, 0.14),
      tireMat
    );
    lug.position.set(0, Math.sin(a) * radius, Math.cos(a) * radius);
    lug.rotation.x = -a;
    g.add(lug);
  }

  // Deep alloy hub & spokes
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width * 1.03, 12),
    rimMat
  );
  rim.rotation.z = Math.PI / 2;
  g.add(rim);

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.18, radius * 0.18, width * 1.08, 8),
    tireMat
  );
  hub.rotation.z = Math.PI / 2;
  g.add(hub);

  return g;
}

function makeHeadlightGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create the headlight glow texture.');
  const gradient = context.createRadialGradient(32, 32, 1, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,248,225,0.8)');
  gradient.addColorStop(0.18, 'rgba(255,241,200,0.42)');
  gradient.addColorStop(0.55, 'rgba(255,241,200,0.12)');
  gradient.addColorStop(1, 'rgba(255,241,200,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Builds a detailed multi-part arctic rally buggy with suspension struts,
 * roll cage, lightbar, volumetric headlight cones, spinning/steering knobby
 * wheels, nitro flames, brake lights, and the player's roster hero driving.
 */
export function buildRallyBuggyRig(options: {
  characterId: CharacterId;
  colorway: YetiColorId;
  accentHex: string;
  isPlayer: boolean;
  displayName?: string;
  personalityLabel?: string;
  bodyScale?: number;
  enableVolumetrics: boolean;
  furMap?: THREE.Texture;
}): RallyBuggyRig {
  const root = new THREE.Group();
  root.scale.setScalar(options.bodyScale ?? 1);
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const accentColor = new THREE.Color(options.accentHex);
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: options.isPlayer ? '#16293d' : '#1f2937',
    metalness: 0.62,
    roughness: 0.28,
    clearcoat: 0.85,
    clearcoatRoughness: 0.16,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    metalness: 0.35,
    roughness: 0.32,
    emissive: accentColor,
    emissiveIntensity: options.isPlayer ? 0.45 : 0.28,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    metalness: 0.85,
    roughness: 0.28,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#181c24',
    roughness: 0.92,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    metalness: 0.8,
    roughness: 0.22,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    metalness: 0.72,
    roughness: 0.4,
  });

  // Soft radial contact shadow quad (never a sharp black rectangle)
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 64;
  shadowCanvas.height = 64;
  const sCtx = shadowCanvas.getContext('2d')!;
  const sGrad = sCtx.createRadialGradient(32, 32, 4, 32, 32, 32);
  sGrad.addColorStop(0, 'rgba(2, 6, 23, 0.68)');
  sGrad.addColorStop(0.55, 'rgba(2, 6, 23, 0.34)');
  sGrad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 64, 64);
  const contactShadowTex = new THREE.CanvasTexture(shadowCanvas);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.1, 4.7),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.06;
  root.add(shadow);

  // Sculpted chassis tub
  const tub = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.42, 3.35), darkMetal);
  tub.position.y = 0.62;
  tub.castShadow = true;
  tub.receiveShadow = true;
  bodyGroup.add(tub);

  // Front angled skidplate & bumper bar
  const skid = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.14, 0.88), steelMat);
  skid.position.set(0, 0.52, 1.82);
  skid.rotation.x = -0.38;
  bodyGroup.add(skid);

  // Angled painted rally hood
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.34, 1.38), paintMat);
  hood.position.set(0, 0.96, 1.05);
  hood.rotation.x = 0.16;
  hood.castShadow = true;
  bodyGroup.add(hood);

  // Racing accent stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 1.42), trimMat);
  stripe.position.set(0, 0.97, 1.05);
  stripe.rotation.x = 0.16;
  bodyGroup.add(stripe);

  // Side armored rock rails / flares
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 2.25), paintMat);
    rail.position.set(side * 0.96, 0.72, 0.05);
    rail.castShadow = true;
    bodyGroup.add(rail);

    const sideStrip = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 1.85), trimMat);
    sideStrip.position.set(side * 0.97, 0.78, 0.05);
    bodyGroup.add(sideStrip);

    // Front A-arm suspension struts
    const armF = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.14), steelMat);
    armF.position.set(side * 0.92, 0.52, 1.18);
    bodyGroup.add(armF);
    const shockF = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.62, 6), trimMat);
    shockF.position.set(side * 0.78, 0.82, 1.18);
    shockF.rotation.z = side * 0.28;
    bodyGroup.add(shockF);

    // Rear trailing arm & coilover shock
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.09, 0.16), steelMat);
    armR.position.set(side * 0.92, 0.54, -1.16);
    bodyGroup.add(armR);
    const shockR = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.68, 6), trimMat);
    shockR.position.set(side * 0.76, 0.88, -1.16);
    shockR.rotation.z = side * 0.25;
    bodyGroup.add(shockR);
  }

  // Tubular Roll Cage
  const cagePosts: Array<[number, number, number, number, number]> = [
    [-0.66, 1.48, 0.42, 0.34, 0],
    [0.66, 1.48, 0.42, 0.34, 0],
    [-0.64, 1.52, -0.78, -0.22, 0],
    [0.64, 1.52, -0.78, -0.22, 0],
  ];
  cagePosts.forEach(([x, y, z, rx, rz]) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 1.18, 6), steelMat);
    p.position.set(x, y, z);
    p.rotation.set(rx, 0, rz);
    bodyGroup.add(p);
  });
  for (const side of [-1, 1]) {
    const roofBar = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 1.16, 6), steelMat);
    roofBar.position.set(side * 0.65, 2.02, -0.22);
    roofBar.rotation.x = Math.PI / 2;
    bodyGroup.add(roofBar);
  }
  const crossFront = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 1.32, 6), steelMat);
  crossFront.position.set(0, 2.02, 0.28);
  crossFront.rotation.z = Math.PI / 2;
  bodyGroup.add(crossFront);

  // Rear engine bay + dual spoiler wing
  const engine = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.48, 0.85), darkMetal);
  engine.position.set(0, 0.92, -1.28);
  bodyGroup.add(engine);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.09, 0.46), paintMat);
  wing.position.set(0, 1.66, -1.66);
  wing.rotation.x = 0.22;
  wing.castShadow = true;
  bodyGroup.add(wing);

  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.64, 0.22), trimMat);
    strut.position.set(side * 0.62, 1.34, -1.56);
    bodyGroup.add(strut);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.56), trimMat);
    fin.position.set(side * 1.02, 1.68, -1.66);
    bodyGroup.add(fin);
  }

  // Roof LED rally lightbar
  const lightbarBody = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 0.16), darkMetal);
  lightbarBody.position.set(0, 2.12, 0.34);
  bodyGroup.add(lightbarBody);
  const lightbarGlow = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.08, 0.08),
    new THREE.MeshBasicMaterial({ color: '#fff7ed' })
  );
  lightbarGlow.position.set(0, 2.12, 0.43);
  bodyGroup.add(lightbarGlow);

  // Headlights: two warm-white SpotLights + soft Fresnel/axial volumetric beam + lamp glow sprites
  const headlightCones: THREE.Mesh[] = [];
  const headlightTexture = makeHeadlightGlowTexture();
  const coneMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color('#fff2d1') },
      uOpacity: { value: options.isPlayer ? 0.15 : 0.06 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        // Axial fade from bright lamp tip (vUv.y = 1) down to zero at far rim (vUv.y = 0)
        float axial = smoothstep(0.0, 0.85, vUv.y) * pow(vUv.y, 1.15);
        // Fresnel edge fade so cone silhouette never shows hard polygon borders
        float fresnel = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 2.1);
        float alpha = axial * fresnel * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const glowMat = new THREE.SpriteMaterial({
    map: headlightTexture,
    color: '#fff3d6',
    transparent: true,
    opacity: options.isPlayer ? 0.72 : 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (const side of [-1, 1]) {
    const lamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.12, 10),
      new THREE.MeshBasicMaterial({ color: '#fffbeb' })
    );
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(side * 0.58, 0.92, 1.78);
    bodyGroup.add(lamp);

    if (options.isPlayer) {
      const target = new THREE.Object3D();
      target.position.set(side * 0.58, 0.35, 24);
      bodyGroup.add(target);
      const spot = new THREE.SpotLight(
        '#fff2d1',
        2.8,
        48,
        Math.PI / 6.5,
        0.6,
        1.15
      );
      spot.position.copy(lamp.position);
      spot.target = target;
      spot.castShadow = false;
      bodyGroup.add(spot);
    }

    const glow = new THREE.Sprite(glowMat);
    glow.position.copy(lamp.position);
    glow.scale.set(0.75, 0.75, 1);
    bodyGroup.add(glow);

    if (options.enableVolumetrics && options.isPlayer) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.35, 11.5, 18, 1, true), coneMat);
      cone.rotation.x = -Math.PI / 2 - 0.05;
      cone.position.set(side * 0.58, 0.56, 7.55);
      bodyGroup.add(cone);
      headlightCones.push(cone);
    }
  }

  // Brake lights & dual nitro exhaust flames
  const brakeLights: THREE.Mesh[] = [];
  const nitroFlames: THREE.Mesh[] = [];
  const flameMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (const side of [-1, 1]) {
    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.11, 0.08),
      new THREE.MeshBasicMaterial({ color: '#7f1d1d' })
    );
    tail.position.set(side * 0.58, 0.94, -1.7);
    bodyGroup.add(tail);
    brakeLights.push(tail);

    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.42, 8), steelMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(side * 0.42, 0.72, -1.76);
    bodyGroup.add(pipe);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.05, 8), flameMat);
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(side * 0.42, 0.72, -2.42);
    flame.visible = false;
    bodyGroup.add(flame);
    nitroFlames.push(flame);
  }

  // 4 Independent wheels [FL, FR, RL, RR]
  const wheelCoords: Array<[number, number, number, number]> = [
    [-1.12, 0.54, 1.18, 0.54],
    [1.12, 0.54, 1.18, 0.54],
    [-1.18, 0.6, -1.16, 0.6],
    [1.18, 0.6, -1.16, 0.6],
  ];
  const wheelPivots: THREE.Group[] = [];
  const wheelMeshes: THREE.Group[] = [];
  for (const [x, y, z, r] of wheelCoords) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const wheel = makeWheel(r, r * 0.74, tireMat, rimMat);
    pivot.add(wheel);
    root.add(pivot);
    wheelPivots.push(pivot);
    wheelMeshes.push(wheel);
  }

  // Driver hero (supports all 8 roster characters!)
  const driverRig = buildYetiRig({
    characterId: options.characterId,
    colorwayId: options.colorway,
    hatId: 'hat_goggles',
    scarfId: 'scarf_lofi',
    outfitId: 'outfit_hoodie',
    isPlayer: options.isPlayer,
  });
  driverRig.root.scale.setScalar(0.56);
  driverRig.root.position.set(0, 0.78, -0.18);
  bodyGroup.add(driverRig.root);

  // Protective energy shield dome
  const shieldBubble = new THREE.Mesh(
    new THREE.SphereGeometry(2.55, 18, 14),
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.2,
      wireframe: true,
    })
  );
  shieldBubble.position.y = 1.15;
  shieldBubble.visible = false;
  root.add(shieldBubble);

  // Floating light-text rival nameplate + finish-line cheer/frustration emote sprite
  const extraTextures: THREE.Texture[] = [];
  let emoteSprite: THREE.Sprite | null = null;
  let cheerEmoteTex: THREE.CanvasTexture | null = null;
  let frustratedEmoteTex: THREE.CanvasTexture | null = null;
  let currentEmote: 'cheer' | 'frustrated' | null = null;

  if (!options.isPlayer && options.displayName) {
    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 320;
    labelCanvas.height = 72;
    const lctx = labelCanvas.getContext('2d');
    if (lctx) {
      lctx.clearRect(0, 0, 320, 72);
      // Translucent dark slate pill for crisp light-text contrast on snow and night skies
      lctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      lctx.strokeStyle = options.accentHex;
      lctx.lineWidth = 3;
      lctx.beginPath();
      lctx.roundRect(12, 10, 296, 52, 14);
      lctx.fill();
      lctx.stroke();

      lctx.fillStyle = '#f8fafc';
      lctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
      lctx.textAlign = 'center';
      lctx.textBaseline = 'middle';
      const title = options.displayName.length > 16
        ? options.displayName.slice(0, 15) + '…'
        : options.displayName;
      lctx.fillText(title, 160, options.personalityLabel ? 30 : 37);
      if (options.personalityLabel) {
        lctx.fillStyle = '#cbd5e1';
        lctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
        lctx.fillText(options.personalityLabel.toUpperCase(), 160, 50);
      }
    }
    const labelTex = new THREE.CanvasTexture(labelCanvas);
    labelTex.colorSpace = THREE.SRGBColorSpace;
    extraTextures.push(labelTex);
    const labelSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: labelTex,
        transparent: true,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    labelSprite.position.set(0, 3.25, 0);
    labelSprite.scale.set(4.1, 0.92, 1);
    root.add(labelSprite);

    const makeEmoteTex = (kind: 'cheer' | 'frustrated') => {
      const ec = document.createElement('canvas');
      ec.width = 160;
      ec.height = 160;
      const ectx = ec.getContext('2d');
      if (ectx) {
        ectx.clearRect(0, 0, 160, 160);
        ectx.fillStyle = kind === 'cheer' ? 'rgba(250, 204, 21, 0.95)' : 'rgba(239, 68, 68, 0.92)';
        ectx.beginPath();
        ectx.arc(80, 80, 62, 0, Math.PI * 2);
        ectx.fill();
        ectx.strokeStyle = '#0f172a';
        ectx.lineWidth = 7;
        ectx.stroke();
        ectx.fillStyle = '#0f172a';
        ectx.font = 'bold 74px system-ui, sans-serif';
        ectx.textAlign = 'center';
        ectx.textBaseline = 'middle';
        ectx.fillText(kind === 'cheer' ? '★' : '!', 80, 84);
      }
      const tex = new THREE.CanvasTexture(ec);
      tex.colorSpace = THREE.SRGBColorSpace;
      extraTextures.push(tex);
      return tex;
    };
    cheerEmoteTex = makeEmoteTex('cheer');
    frustratedEmoteTex = makeEmoteTex('frustrated');
    emoteSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: cheerEmoteTex,
        transparent: true,
        depthWrite: false,
      })
    );
    emoteSprite.position.set(0, 4.4, 0);
    emoteSprite.scale.set(1.5, 1.5, 1);
    emoteSprite.visible = false;
    root.add(emoteSprite);
    const makeCollisionEmoteTex = (kind: 'bump' | 'angry' | 'shove') => {
      const ec = document.createElement('canvas');
      ec.width = 180;
      ec.height = 100;
      const ectx = ec.getContext('2d');
      if (ectx) {
        ectx.clearRect(0, 0, 180, 100);
        ectx.fillStyle =
          kind === 'shove'
            ? 'rgba(239, 68, 68, 0.95)'
            : kind === 'angry'
            ? 'rgba(249, 115, 22, 0.95)'
            : 'rgba(250, 204, 21, 0.95)';
        ectx.beginPath();
        ectx.roundRect(10, 12, 160, 74, 18);
        ectx.fill();
        ectx.strokeStyle = '#0f172a';
        ectx.lineWidth = 6;
        ectx.stroke();
        ectx.fillStyle = '#0f172a';
        ectx.font = '900 34px system-ui, sans-serif';
        ectx.textAlign = 'center';
        ectx.textBaseline = 'middle';
        ectx.fillText(kind === 'shove' ? 'SHOVE!' : kind === 'angry' ? 'HEY!' : 'BUMP!', 90, 50);
      }
      const tex = new THREE.CanvasTexture(ec);
      tex.colorSpace = THREE.SRGBColorSpace;
      extraTextures.push(tex);
      return tex;
    };
    const bumpTex = makeCollisionEmoteTex('bump');
    const angryTex = makeCollisionEmoteTex('angry');
    const shoveTex = makeCollisionEmoteTex('shove');
    (emoteSprite.userData as { collisionTex?: Record<'bump' | 'angry' | 'shove', THREE.CanvasTexture> }).collisionTex = {
      bump: bumpTex,
      angry: angryTex,
      shove: shoveTex,
    };
  }

  let currentCollisionEmote: 'bump' | 'angry' | 'shove' | null = null;
  const setFinishEmote = (emote: 'cheer' | 'frustrated' | null) => {
    if (!emoteSprite || currentEmote === emote) return;
    currentEmote = emote;
    if (!emote) {
      if (!currentCollisionEmote) emoteSprite.visible = false;
      return;
    }
    const mat = emoteSprite.material as THREE.SpriteMaterial;
    mat.map = emote === 'cheer' ? cheerEmoteTex : frustratedEmoteTex;
    mat.needsUpdate = true;
    emoteSprite.scale.set(1.5, 1.5, 1);
    emoteSprite.visible = true;
  };

  const setCollisionEmote = (emote: 'bump' | 'angry' | 'shove' | null) => {
    if (!emoteSprite || currentEmote || currentCollisionEmote === emote) return;
    currentCollisionEmote = emote;
    if (!emote) {
      emoteSprite.visible = false;
      return;
    }
    const mapSet = (emoteSprite.userData as { collisionTex?: Record<'bump' | 'angry' | 'shove', THREE.CanvasTexture> }).collisionTex;
    if (!mapSet) return;
    const mat = emoteSprite.material as THREE.SpriteMaterial;
    mat.map = mapSet[emote];
    mat.needsUpdate = true;
    emoteSprite.scale.set(2.8, 1.55, 1);
    emoteSprite.visible = true;
  };

  const basePaintColor = new THREE.Color(options.isPlayer ? '#16293d' : '#1f2937');
  const flashPaintColor = new THREE.Color('#fff7ed');
  const baseTrimEmissive = options.isPlayer ? 0.45 : 0.28;
  const setHitFlash = (amount: number) => {
    const amt = Math.max(0, Math.min(1, amount));
    paintMat.color.copy(basePaintColor).lerp(flashPaintColor, amt * 0.72);
    paintMat.emissive.set(amt > 0.02 ? '#fb923c' : '#000000');
    paintMat.emissiveIntensity = amt * 0.9;
    trimMat.emissiveIntensity = baseTrimEmissive + amt * 1.1;
  };

  const setDamageVisual = (healthFrac: number) => {
    const dmg = Math.max(0, Math.min(1, 1 - healthFrac));
    hood.rotation.z = dmg > 0.28 ? (dmg - 0.28) * 0.14 : 0;
    wing.rotation.z = dmg > 0.45 ? -(dmg - 0.45) * 0.16 : 0;
  };

  return {
    root,
    bodyGroup,
    wheelPivots,
    wheelMeshes,
    headlightCones,
    brakeLights,
    nitroFlames,
    shieldBubble,
    driverRoot: driverRig.root,
    emoteSprite,
    setFinishEmote,
    setCollisionEmote,
    setHitFlash,
    setDamageVisual,
    dispose() {
      root.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else if (mat) mat.dispose();
      });
      headlightTexture.dispose();
      contactShadowTex.dispose();
      extraTextures.forEach((tex) => tex.dispose());
    },
  };
}
