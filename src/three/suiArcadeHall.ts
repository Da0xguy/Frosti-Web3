import * as THREE from 'three';
import { animateYetiWalk, buildYetiRig, type YetiRigParts } from './yetiBuilder';
import type { CharacterId, YetiColorId } from '../types';

export interface SuiArcadeHallHandle {
  group: THREE.Group;
  update: (t: number, dt: number) => void;
}

function createSuiBannerTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(0, 0, 256, 512);

  // Dark purple bottom notch cutout illusion
  ctx.fillStyle = '#1e1b4b';
  ctx.beginPath();
  ctx.moveTo(0, 512);
  ctx.lineTo(128, 432);
  ctx.lineTo(256, 512);
  ctx.closePath();
  ctx.fill();

  // Inner trim lines
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 228, 420);

  // Glowing gold/cream Sui droplet crest
  ctx.save();
  ctx.translate(128, 200);
  ctx.fillStyle = '#fef3c7';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(0, -96);
  ctx.bezierCurveTo(68, -14, 72, 74, 0, 92);
  ctx.bezierCurveTo(-72, 74, -68, -14, 0, -96);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#3b82f6';
  ctx.beginPath();
  ctx.moveTo(0, -56);
  ctx.bezierCurveTo(36, -8, 42, 46, 0, 62);
  ctx.bezierCurveTo(-42, 46, -36, -8, 0, -56);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.moveTo(-36, 12);
  ctx.quadraticCurveTo(0, -10, 36, 18);
  ctx.quadraticCurveTo(0, 38, -36, 12);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAniso);
  return tex;
}

function createArcadeScreenTexture(title: string, sub: string, accentHex: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 192);
  grad.addColorStop(0, '#1e3a8a');
  grad.addColorStop(0.55, '#3b82f6');
  grad.addColorStop(1, '#1d4ed8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 192);

  // Subtle CRT scanlines
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let y = 0; y < 192; y += 6) {
    ctx.fillRect(0, y, 256, 2);
  }

  // Border glow frame
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 240, 176);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 28px Oxanium, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 128, 84);

  ctx.fillStyle = accentHex;
  ctx.font = '800 18px Oxanium, sans-serif';
  ctx.fillText(sub, 128, 122);

  // Score bars
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(58, 144, 60, 6);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(130, 144, 68, 6);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAniso);
  return tex;
}

export function buildSuiArcadeHall(maxAniso: number, isSoftwareGl: boolean): SuiArcadeHallHandle {
  const group = new THREE.Group();

  // Floor (purple-violet arcade carpet with neon grid lines)
  const floorMat = new THREE.MeshStandardMaterial({
    color: '#4c1d95',
    roughness: 0.72,
    metalness: 0.14,
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(28, 48), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = !isSoftwareGl;
  group.add(floor);

  const neonRing = new THREE.Mesh(
    new THREE.RingGeometry(8.5, 8.78, 64),
    new THREE.MeshBasicMaterial({ color: '#c084fc', side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
  );
  neonRing.rotation.x = -Math.PI / 2;
  neonRing.position.y = 0.02;
  group.add(neonRing);

  // Starry Portal Archway Backdrop
  const archBackdrop = new THREE.Mesh(
    new THREE.CircleGeometry(6.8, 40, 0, Math.PI),
    new THREE.MeshBasicMaterial({ color: '#090d24', side: THREE.DoubleSide })
  );
  archBackdrop.position.set(0, 0, -6.2);
  group.add(archBackdrop);

  // Inner Pillars + Curved Gold/Purple Arcade Arch
  const pillarMat = new THREE.MeshStandardMaterial({ color: '#3b0764', roughness: 0.5, metalness: 0.28 });
  const goldNeonMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
  const violetArchMat = new THREE.MeshStandardMaterial({
    color: '#7c3aed',
    emissive: '#4c1d95',
    emissiveIntensity: 0.5,
    roughness: 0.35,
  });

  const outerArch = new THREE.Mesh(new THREE.TorusGeometry(7.3, 0.52, 12, 48, Math.PI), violetArchMat);
  outerArch.position.set(0, 1.5, -5.8);
  group.add(outerArch);

  const innerGoldTrim = new THREE.Mesh(new THREE.TorusGeometry(6.6, 0.14, 8, 48, Math.PI), goldNeonMat);
  innerGoldTrim.position.set(0, 1.5, -5.65);
  group.add(innerGoldTrim);

  const topGoldTrim = new THREE.Mesh(new THREE.TorusGeometry(8.05, 0.14, 8, 48, Math.PI), goldNeonMat);
  topGoldTrim.position.set(0, 1.5, -5.65);
  group.add(topGoldTrim);

  // Left & Right Arcade Wall Panels with horizontal neon gold & violet stripes
  [-1, 1].forEach((side) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(11, 11.5, 0.8), pillarMat);
    wall.position.set(side * 10.6, 5.4, -3.5);
    wall.rotation.y = -side * 0.48;
    group.add(wall);

    for (let s = 0; s < 5; s++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.22, 0.12), goldNeonMat);
      bar.position.set(side * 10.2, 2.2 + s * 1.65, -3.1);
      bar.rotation.y = -side * 0.48;
      bar.rotation.z = side * 0.14;
      group.add(bar);
    }
  });

  // Hanging Blue Sui Water-Drop Banners
  const bannerTex = createSuiBannerTexture(maxAniso);
  const bannerMat = new THREE.MeshStandardMaterial({
    map: bannerTex,
    roughness: 0.5,
    side: THREE.DoubleSide,
  });
  const banners: THREE.Mesh[] = [];
  [-5.2, 5.2].forEach((bx) => {
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 2.4, 8),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.8, roughness: 0.25 })
    );
    rod.rotation.z = Math.PI / 2;
    rod.position.set(bx, 7.6, -3.8);
    group.add(rod);

    const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 3.6, 4, 8), bannerMat);
    banner.position.set(bx, 5.75, -3.8);
    group.add(banner);
    banners.push(banner);
  });

  // 6 Retro Arcade Cabinets in Curved Arc + Hovering Yeti Hologram Heroes + Animated Yeti Crew
  const cabinetSpecs: {
    x: number;
    z: number;
    rotY: number;
    title: string;
    sub: string;
    accent: string;
    holoChar: CharacterId;
    holoCw?: YetiColorId;
    holoHat?: string;
    holoOutfit?: string;
  }[] = [
    {
      x: -6.2,
      z: -1.4,
      rotY: 0.42,
      title: 'DOJO YETI',
      sub: 'SHADOW DUEL',
      accent: '#fb7185',
      holoChar: 'glacier_ronin',
      holoHat: 'hat_headband',
      holoOutfit: 'outfit_none',
    },
    {
      x: -3.7,
      z: -2.4,
      rotY: 0.22,
      title: 'BUCKET',
      sub: 'STREET DRIFT',
      accent: '#fbbf24',
      holoChar: 'street_yeti',
      holoHat: 'hat_bucket',
      holoOutfit: 'outfit_hoodie',
    },
    {
      x: -1.2,
      z: -2.9,
      rotY: 0.07,
      title: 'START',
      sub: 'CRYO-MECH',
      accent: '#22d3ee',
      holoChar: 'mecha_bot',
      holoHat: 'hat_none',
      holoOutfit: 'outfit_cyber',
    },
    {
      x: 1.3,
      z: -2.9,
      rotY: -0.07,
      title: 'LOFI YETI',
      sub: 'MAIN HERO',
      accent: '#38bdf8',
      holoChar: 'lofi_yeti',
      holoHat: 'hat_none',
      holoOutfit: 'outfit_hoodie',
    },
    {
      x: 3.8,
      z: -2.4,
      rotY: -0.22,
      title: 'EMERALD',
      sub: 'WELL SCOUT',
      accent: '#10b981',
      holoChar: 'mint_yeti',
      holoHat: 'hat_goggles',
      holoOutfit: 'outfit_parka',
    },
    {
      x: 6.2,
      z: -1.4,
      rotY: -0.42,
      title: 'NEON',
      sub: 'SYNTH BEAT!',
      accent: '#f472b6',
      holoChar: 'neon_yeti',
      holoHat: 'hat_none',
      holoOutfit: 'outfit_jersey',
    },
  ];

  const cabinetBodyMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.42,
    metalness: 0.45,
  });
  const trimNeonMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });

  const holograms: { rig: YetiRigParts; baseY: number; phase: number; aura: THREE.Mesh }[] = [];

  cabinetSpecs.forEach((spec, idx) => {
    const cab = new THREE.Group();
    cab.position.set(spec.x, 0, spec.z);
    cab.rotation.y = spec.rotY;

    // Main upright cabinet base
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.55, 1.38), cabinetBodyMat);
    base.position.y = 0.775;
    base.castShadow = !isSoftwareGl;
    base.receiveShadow = !isSoftwareGl;
    cab.add(base);

    // Control deck ledge + yellow joystick + colored buttons
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.18, 0.65), cabinetBodyMat);
    deck.position.set(0, 1.56, 0.56);
    cab.add(deck);

    const stickStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8 })
    );
    stickStem.position.set(-0.45, 1.74, 0.62);
    cab.add(stickStem);

    const stickBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 12, 10),
      new THREE.MeshStandardMaterial({ color: idx % 2 === 0 ? '#fde047' : '#38bdf8', roughness: 0.2 })
    );
    stickBall.position.set(-0.45, 1.87, 0.62);
    cab.add(stickBall);

    ['#f43f5e', '#38bdf8', '#fde047', '#34d399'].forEach((btnHex, bIdx) => {
      const btn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.05, 10),
        new THREE.MeshBasicMaterial({ color: btnHex })
      );
      btn.position.set(0.05 + bIdx * 0.16, 1.67, 0.62 + (bIdx % 2) * 0.09);
      cab.add(btn);
    });

    // Upper monitor housing + glowing CRT screen
    const topHousing = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.48, 1.05), cabinetBodyMat);
    topHousing.position.set(0, 2.38, -0.06);
    cab.add(topHousing);

    const screenTex = createArcadeScreenTexture(spec.title, spec.sub, spec.accent, maxAniso);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.48, 1.12),
      new THREE.MeshBasicMaterial({ map: screenTex })
    );
    screen.position.set(0, 2.35, 0.475);
    screen.rotation.x = -0.08;
    cab.add(screen);

    // Side neon cabinet vertical trim rails + marquee
    const cabAccentMat = new THREE.MeshBasicMaterial({ color: spec.accent });
    const topMarquee = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.14, 1.12), cabAccentMat);
    topMarquee.position.set(0, 3.16, -0.04);
    cab.add(topMarquee);

    [-0.91, 0.91].forEach((sx) => {
      const sideStrip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.9, 0.08), trimNeonMat);
      sideStrip.position.set(sx, 1.6, 0.56);
      cab.add(sideStrip);
    });

    group.add(cab);

    // Hovering Hologram Hero above Cabinet
    const holoRig = buildYetiRig({
      characterId: spec.holoChar,
      colorwayId: spec.holoCw || 'classic_lofi',
      hatId: spec.holoHat || 'hat_none',
      scarfId: 'scarf_none',
      outfitId: spec.holoOutfit || 'outfit_none',
      isPlayer: false,
      scale: 0.84,
    });
    holoRig.root.position.set(spec.x, 3.35, spec.z - 0.1);
    holoRig.root.rotation.y = spec.rotY;
    group.add(holoRig.root);

    const aura = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 0.68, 0.18, 24),
      new THREE.MeshBasicMaterial({
        color: spec.accent,
        transparent: true,
        opacity: 0.48,
      })
    );
    aura.position.set(spec.x, 3.24, spec.z - 0.1);
    group.add(aura);

    holograms.push({ rig: holoRig, baseY: 3.32, phase: idx * 1.1, aura });
  });

  // Animated Yeti Arcade Crew Playing & Hanging Out in Front of Cabinets
  const crewMembers: {
    rig: YetiRigParts;
    baseX: number;
    baseZ: number;
    rotY: number;
    emote: 'none' | 'wave' | 'dance';
    phase: number;
    seated?: boolean;
  }[] = [
    // Left Main Lofi Yeti in blue LOFI Sui-droplet jacket sitting on red arcade stool
    {
      rig: buildYetiRig({
        characterId: 'lofi_yeti',
        colorwayId: 'midnight_cyan',
        hatId: 'hat_none',
        scarfId: 'scarf_none',
        outfitId: 'outfit_hoodie',
        isPlayer: false,
        scale: 0.9,
      }),
      baseX: -5.45,
      baseZ: -0.35,
      rotY: 2.85,
      emote: 'none',
      phase: 0.2,
      seated: true,
    },
    // Neon Pink Shaggy Yeti working the arcade joystick
    {
      rig: buildYetiRig({
        characterId: 'neon_yeti',
        colorwayId: 'classic_lofi',
        hatId: 'hat_none',
        scarfId: 'scarf_none',
        outfitId: 'outfit_jersey',
        isPlayer: false,
        scale: 0.9,
      }),
      baseX: -3.25,
      baseZ: -1.15,
      rotY: 2.95,
      emote: 'dance',
      phase: 1.4,
    },
    // Emerald Mint Yeti playing center cabinet
    {
      rig: buildYetiRig({
        characterId: 'mint_yeti',
        colorwayId: 'glacier_mint',
        hatId: 'hat_goggles',
        scarfId: 'scarf_none',
        outfitId: 'outfit_none',
        isPlayer: false,
        scale: 0.88,
      }),
      baseX: 1.15,
      baseZ: -1.65,
      rotY: 3.1,
      emote: 'dance',
      phase: 2.2,
    },
    // Dark Navy Dojo Yeti with tied pink headband & diagonal sash
    {
      rig: buildYetiRig({
        characterId: 'glacier_ronin',
        colorwayId: 'crimson_blaze',
        hatId: 'hat_headband',
        scarfId: 'scarf_none',
        outfitId: 'outfit_none',
        isPlayer: false,
        scale: 0.9,
      }),
      baseX: 2.55,
      baseZ: -1.45,
      rotY: 3.05,
      emote: 'wave',
      phase: 3.1,
    },
    // Foreground Classic Street Bucket Yeti wearing shades + brown bucket hat cheering
    {
      rig: buildYetiRig({
        characterId: 'street_yeti',
        colorwayId: 'classic_lofi',
        hatId: 'hat_bucket',
        scarfId: 'scarf_none',
        outfitId: 'outfit_hoodie',
        isPlayer: false,
        scale: 1.04,
      }),
      baseX: -2.25,
      baseZ: 2.1,
      rotY: 0.4,
      emote: 'wave',
      phase: 0.9,
    },
    // Foreground Cryo-Mech Yeti vibing beside Street Bucket Yeti
    {
      rig: buildYetiRig({
        characterId: 'mecha_bot',
        colorwayId: 'midnight_cyan',
        hatId: 'hat_none',
        scarfId: 'scarf_none',
        outfitId: 'outfit_cyber',
        isPlayer: false,
        scale: 1.0,
      }),
      baseX: 2.4,
      baseZ: 1.95,
      rotY: -0.45,
      emote: 'dance',
      phase: 4.0,
    },
  ];

  // Red arcade stool for the seated LOFI jacket Yeti
  const stoolTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 0.14, 18),
    new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.35 })
  );
  stoolTop.position.set(-5.45, 0.62, -0.35);
  group.add(stoolTop);
  const stoolLeg = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.32, 0.58, 12),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.75, roughness: 0.25 })
  );
  stoolLeg.position.set(-5.45, 0.29, -0.35);
  group.add(stoolLeg);

  crewMembers.forEach((member) => {
    member.rig.root.position.set(member.baseX, member.seated ? 0.35 : 0, member.baseZ);
    member.rig.root.rotation.y = member.rotY;
    group.add(member.rig.root);
  });

  // Floating neon arcade confetti sparkles
  const sparkGeo = new THREE.OctahedronGeometry(0.11, 0);
  const sparkMats = [
    new THREE.MeshBasicMaterial({ color: '#fde047' }),
    new THREE.MeshBasicMaterial({ color: '#f472b6' }),
    new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
  ];
  const sparks: { mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number }[] = [];
  for (let i = 0; i < 18; i++) {
    const m = new THREE.Mesh(sparkGeo, sparkMats[i % sparkMats.length]);
    const bx = -7.5 + ((i * 3.7) % 15);
    const by = 2.0 + ((i * 1.9) % 5.5);
    const bz = -4.5 + ((i * 2.3) % 7);
    m.position.set(bx, by, bz);
    group.add(m);
    sparks.push({ mesh: m, baseX: bx, baseY: by, baseZ: bz, phase: i * 0.7 });
  }

  return {
    group,
    update: (t: number, dt: number) => {
      banners.forEach((b, i) => {
        b.rotation.x = Math.sin(t * 1.8 + i * 1.3) * 0.06;
        b.rotation.z = Math.cos(t * 1.2 + i) * 0.025;
      });

      holograms.forEach((h) => {
        h.rig.root.position.y = h.baseY + Math.sin(t * 2.4 + h.phase) * 0.14;
        h.rig.root.rotation.y += Math.sin(t * 1.1 + h.phase) * dt * 0.4;
        h.aura.scale.setScalar(1 + Math.sin(t * 3.5 + h.phase) * 0.06);
        animateYetiWalk(h.rig, {
          speed: 18,
          dt,
          elapsedTime: t + h.phase,
          emote: Math.sin(t * 0.8 + h.phase) > 0.35 ? 'wave' : 'none',
        });
      });

      crewMembers.forEach((m) => {
        animateYetiWalk(m.rig, {
          speed: m.seated ? 24 : 52,
          dt,
          elapsedTime: t + m.phase,
          emote: m.emote,
        });
      });

      sparks.forEach((s) => {
        s.mesh.position.y = s.baseY + Math.sin(t * 1.9 + s.phase) * 0.35;
        s.mesh.rotation.y += dt * 2.4;
        s.mesh.rotation.x += dt * 1.6;
      });
    },
  };
}
