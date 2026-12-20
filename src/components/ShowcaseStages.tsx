import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { CharacterId, CustomCharacterColors, YetiColorId } from '../types';
import { drawPowerUpIcon, drawStickmanCharacter } from '../lib/stickmanRenderer';
import { animateYetiWalk, buildYetiRig } from '../three/yetiBuilder';
import {
  animateQuestMonster,
  buildQuestMonsterMesh,
  buildWeaponPodMesh,
  animateWeaponPod,
} from '../three/questEntities';

export type FeatureSpotlightId =
  | 'frost_shield'
  | 'loot_weapons'
  | 'squad_quest'
  | 'room_escape'
  | 'gun_fu';

interface FeatureShowcaseStageProps {
  featureId: FeatureSpotlightId;
  characterId?: CharacterId;
  colorway?: YetiColorId;
  customColors?: CustomCharacterColors;
  hatId?: string;
  scarfId?: string;
  outfitId?: string;
}

export const FeatureShowcaseStage: React.FC<FeatureShowcaseStageProps> = ({
  featureId,
  characterId = 'lofi_yeti',
  colorway = 'classic_lofi',
  customColors,
  hatId = 'hat_goggles',
  scarfId = 'scarf_lofi',
  outfitId = 'outfit_hoodie',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let rafId = 0;
    let disposed = false;
    const startMs = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const cw = Math.max(1, Math.round(rect.width || 680));
      const ch = Math.max(1, Math.round(rect.height || 380));
      const dpr = Math.min(window.devicePixelRatio || 1, cw < 640 ? 1.75 : 2);
      const w = Math.max(1, Math.round(cw * dpr));
      const h = Math.max(1, Math.round(ch * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    let resizeRaf = 0;
    const scheduleResize = () => {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        if (!disposed) resize();
      });
    };
    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleResize) : null;
    ro?.observe(canvas);
    window.addEventListener('resize', scheduleResize);

    const tick = (now: number) => {
      if (disposed) return;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const t = (now - startMs) / 1000;
        const W = 800;
        const H = 450;
        ctx.save();
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const s = Math.min(canvas.width / W, canvas.height / H);
        ctx.translate((canvas.width - W * s) * 0.5, (canvas.height - H * s) * 0.5);
        ctx.scale(s, s);

        // Backdrop grid & atmospheric sky (extended so any aspect fits seamlessly)
        const bg = ctx.createLinearGradient(0, -180, 0, H + 180);
        bg.addColorStop(0, '#050e1c');
        bg.addColorStop(1, '#0c223c');
        ctx.fillStyle = bg;
        ctx.fillRect(-300, -300, W + 600, H + 600);

        ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
        ctx.lineWidth = 1;
        const gridShift = (t * 40) % 44;
        for (let gx = -220 - gridShift; gx < W + 220; gx += 44) {
          ctx.beginPath();
          ctx.moveTo(gx, -220);
          ctx.lineTo(gx, H + 220);
          ctx.stroke();
        }
        for (let gy = -220; gy < H + 220; gy += 44) {
          ctx.beginPath();
          ctx.moveTo(-220, gy);
          ctx.lineTo(W + 220, gy);
          ctx.stroke();
        }

        // Arena Floor
        const floorY = 358;
        ctx.fillStyle = '#09192e';
        ctx.fillRect(-300, floorY, W + 600, H - floorY + 300);
        ctx.fillStyle = featureId === 'gun_fu' ? '#f59e0b' : featureId === 'room_escape' ? '#2dd4bf' : '#38bdf8';
        ctx.fillRect(-300, floorY, W + 600, 4);

        // Snowflakes
        ctx.fillStyle = 'rgba(186, 230, 253, 0.45)';
        for (let i = 0; i < 22; i++) {
          const fx = ((i * 97 + t * (28 + (i % 4) * 12)) % (W + 20)) - 10;
          const fy = ((i * 61 + t * (45 + (i % 3) * 16)) % (H + 20)) - 10;
          ctx.beginPath();
          ctx.arc(fx, fy, 1.6 + (i % 3) * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }

        if (featureId === 'frost_shield') {
          const cycle = t % 5.0;
          const shielded = cycle > 1.2;
          const timerPct = shielded ? Math.max(0, 1 - (cycle - 1.2) / 3.8) : 0;

          if (!shielded) {
            drawPowerUpIcon(ctx, 'shield', 390, floorY - 46, t);
          } else {
            // Deflection shockwave pulse
            const ringR = 52 + ((cycle - 1.2) % 1.0) * 88;
            ctx.strokeStyle = `rgba(56, 189, 248, ${Math.max(0, 1 - ((cycle - 1.2) % 1.0))})`;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(385, floorY - 58, ringR, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Charging Enemy Boss deflected off shield
          const enemyX = shielded ? 520 + Math.sin((cycle - 1.2) * 5) * 42 : 580 - cycle * 95;
          drawStickmanCharacter(ctx, {
            x: enemyX,
            y: floorY,
            facing: -1,
            pose: shielded ? 'hurt' : 'run',
            animTime: t + 0.4,
            scale: 1.22,
            isLofiYeti: false,
            bossAura: true,
            customStroke: '#fb7185',
            customAccent: '#fbbf24',
            hp: 100,
            maxHp: 100,
            label: shielded ? 'DEFLECTED!' : 'Boss Raider',
            weapon: 'sword',
          });

          drawStickmanCharacter(ctx, {
            x: 385,
            y: floorY,
            facing: 1,
            pose: shielded ? 'guard' : 'run',
            animTime: t,
            scale: 1.32,
            isLofiYeti: true,
            characterId,
            colorwayId: colorway,
            customColors,
            hatId,
            scarfId,
            outfitId,
            shielded,
            hp: 100,
            maxHp: 100,
            label: shielded ? `FROST SHIELD ${(timerPct * 10).toFixed(1)}s` : 'Lofi Hero',
            weapon: 'sword',
          });
        } else if (featureId === 'loot_weapons') {
          // 3 Floating Loot Crates / Weapon Pods & Frost Spear Piercing Shots
          drawPowerUpIcon(ctx, 'rage', 180, floorY - 62, t);
          drawPowerUpIcon(ctx, 'magnet', 270, floorY - 92, t + 1);
          drawPowerUpIcon(ctx, 'gem', 350, floorY - 62, t + 2);

          // Piercing Frost-Spear Beam
          const beamCycle = t % 1.4;
          const spearX = 320 + beamCycle * 460;
          ctx.fillStyle = '#60a5fa';
          ctx.beginPath();
          ctx.moveTo(spearX + 26, floorY - 58);
          ctx.lineTo(spearX - 24, floorY - 65);
          ctx.lineTo(spearX - 24, floorY - 51);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#bae6fd';
          ctx.lineWidth = 2;
          ctx.stroke();

          // Two armored enemies hit in a line
          drawStickmanCharacter(ctx, {
            x: 540,
            y: floorY,
            facing: -1,
            pose: Math.abs(spearX - 540) < 60 ? 'hurt' : 'guard',
            animTime: t + 0.3,
            scale: 1.16,
            isLofiYeti: false,
            customStroke: '#fb7185',
            customAccent: '#f43f5e',
            hp: 62,
            maxHp: 100,
            label: 'Frost Brute',
            weapon: 'sword',
          });

          drawStickmanCharacter(ctx, {
            x: 660,
            y: floorY,
            facing: -1,
            pose: Math.abs(spearX - 660) < 60 ? 'hurt' : 'jab',
            animTime: t + 0.9,
            scale: 1.24,
            isLofiYeti: false,
            bossAura: true,
            customStroke: '#c084fc',
            customAccent: '#fbbf24',
            hp: 45,
            maxHp: 100,
            label: 'Wraith Elite',
            weapon: 'blaster',
          });

          drawStickmanCharacter(ctx, {
            x: 240,
            y: floorY,
            facing: 1,
            pose: beamCycle < 0.35 ? 'heavy' : 'idle',
            actionProgress: beamCycle / 0.35,
            animTime: t,
            scale: 1.28,
            isLofiYeti: true,
            characterId,
            colorwayId: colorway,
            customColors,
            hatId,
            scarfId,
            outfitId,
            raged: true,
            hp: 100,
            maxHp: 100,
            label: 'Frost-Spear Equipped',
            weapon: 'sword',
          });
        } else if (featureId === 'squad_quest') {
          // Waystone Relic + 3 Squad Yetis vs Monster Boss
          const pulse = 0.6 + Math.sin(t * 4) * 0.25;
          ctx.fillStyle = `rgba(56, 189, 248, ${pulse * 0.2})`;
          ctx.fillRect(390, 60, 52, floorY - 60);
          ctx.fillStyle = '#1e293b';
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2.5;
          ctx.fillRect(398, floorY - 68, 36, 68);
          ctx.strokeRect(398, floorY - 68, 36, 68);

          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.moveTo(416, floorY - 122 + Math.sin(t * 3) * 6);
          ctx.lineTo(432, floorY - 96 + Math.sin(t * 3) * 6);
          ctx.lineTo(416, floorY - 70 + Math.sin(t * 3) * 6);
          ctx.lineTo(400, floorY - 96 + Math.sin(t * 3) * 6);
          ctx.closePath();
          ctx.fill();

          // Allies
          drawStickmanCharacter(ctx, {
            x: 165 + Math.sin(t * 2) * 18,
            y: floorY,
            facing: 1,
            pose: 'run',
            animTime: t + 0.5,
            scale: 1.05,
            isLofiYeti: true,
            characterId: 'street_yeti',
            colorwayId: 'classic_lofi',
            hatId: 'hat_bucket',
            outfitId: 'outfit_hoodie',
            hp: 95,
            maxHp: 100,
            label: 'Bucket Yeti',
            weapon: 'blaster',
          });
          drawStickmanCharacter(ctx, {
            x: 270 + Math.cos(t * 2.2) * 16,
            y: floorY,
            facing: 1,
            pose: 'jab',
            actionProgress: (t * 2) % 1,
            animTime: t,
            scale: 1.24,
            isLofiYeti: true,
            characterId,
            colorwayId: colorway,
            customColors,
            hatId,
            scarfId,
            outfitId,
            hp: 100,
            maxHp: 100,
            label: 'Squad Leader',
            weapon: 'sword',
          });

          // Giant Dread Boss
          drawStickmanCharacter(ctx, {
            x: 615 + Math.sin(t * 1.4) * 24,
            y: floorY,
            facing: -1,
            pose: Math.sin(t * 3) > 0.2 ? 'heavy' : 'guard',
            actionProgress: (t * 1.4) % 1,
            animTime: t,
            scale: 1.48,
            isLofiYeti: false,
            bossAura: true,
            customStroke: '#f43f5e',
            customAccent: '#fbbf24',
            hp: 78,
            maxHp: 100,
            label: 'Dread Frost Titan',
            weapon: 'sword',
          });
        } else if (featureId === 'room_escape') {
          // 2-Deck Side-View Station Cutaway + Ladder + Blast Door + Escape Shuttle
          const upperDeckY = 204;
          const lowerCeilingY = 224;
          const cycle = t % 5.4;
          const doorOpen = cycle > 2.6;

          ctx.fillStyle = '#08182a';
          ctx.strokeStyle = '#2dd4bf';
          ctx.lineWidth = 3;
          ctx.fillRect(62, 62, 676, floorY - 62);
          ctx.strokeRect(62, 62, 676, floorY - 62);

          // Upper/Lower Room Labels
          ctx.fillStyle = 'rgba(226,232,240,0.22)';
          ctx.font = '700 12px Oxanium, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText('MEDBAY · UPPER DECK', 80, 84);
          ctx.fillText('REACTOR CORRIDOR · LOWER DECK', 80, 244);
          ctx.fillText('AIRLOCK EXIT', 562, 244);

          // Inter-deck Floor Slab + Ladder Opening at x = 392
          ctx.fillStyle = '#050d18';
          ctx.fillRect(62, upperDeckY, 676, lowerCeilingY - upperDeckY);
          ctx.fillStyle = '#2dd4bf';
          ctx.fillRect(62, upperDeckY, 310, 3);
          ctx.fillRect(412, upperDeckY, 326, 3);

          // Vertical Ladder Shaft
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(380, upperDeckY - 6);
          ctx.lineTo(380, floorY);
          ctx.moveTo(404, upperDeckY - 6);
          ctx.lineTo(404, floorY);
          ctx.stroke();
          for (let ry = upperDeckY + 12; ry < floorY - 8; ry += 18) {
            ctx.beginPath();
            ctx.moveTo(380, ry);
            ctx.lineTo(404, ry);
            ctx.stroke();
          }

          // Medbay Cryo Tank + Clue Pad on Upper Deck
          ctx.fillStyle = 'rgba(45, 212, 191, 0.2)';
          ctx.strokeStyle = '#2dd4bf';
          ctx.lineWidth = 2;
          ctx.fillRect(130, upperDeckY - 78, 26, 78);
          ctx.strokeRect(130, upperDeckY - 78, 26, 78);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(268, upperDeckY - 34, 24, 34);
          ctx.fillStyle = doorOpen ? '#34d399' : '#fde047';
          ctx.fillRect(271, upperDeckY - 46, 18, 12);

          // Sliding Security Blast Door on Lower Deck
          const lift = doorOpen ? 68 : 0;
          ctx.fillStyle = doorOpen ? 'rgba(52, 211, 153, 0.22)' : 'rgba(244, 63, 94, 0.65)';
          ctx.strokeStyle = doorOpen ? '#34d399' : '#fb7185';
          ctx.lineWidth = 3;
          ctx.fillRect(528, floorY - 102 - lift, 14, 102);
          ctx.strokeRect(528, floorY - 102 - lift, 14, 102);

          // Side-view Escape Shuttle nose at right edge
          ctx.fillStyle = '#0f2744';
          ctx.strokeStyle = doorOpen ? '#34d399' : '#64748b';
          ctx.beginPath();
          ctx.moveTo(648, floorY - 18);
          ctx.lineTo(724, floorY - 18);
          ctx.lineTo(724, floorY - 66);
          ctx.lineTo(664, floorY - 66);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Player moves across upper deck -> climbs down ladder -> runs past opened door
          let pX = 210;
          let pY = upperDeckY;
          if (cycle < 1.8) {
            pX = 180 + (cycle / 1.8) * 125;
            pY = upperDeckY;
          } else if (cycle < 3.0) {
            const u = (cycle - 1.8) / 1.2;
            if (u < 0.45) {
              pX = 305 + (u / 0.45) * 87;
              pY = upperDeckY;
            } else {
              pX = 392;
              pY = upperDeckY + ((u - 0.45) / 0.55) * (floorY - upperDeckY);
            }
          } else {
            const u = (cycle - 3.0) / 2.4;
            pX = 392 + u * 215;
            pY = floorY;
          }

          drawStickmanCharacter(ctx, {
            x: pX,
            y: pY,
            facing: 1,
            pose: 'run',
            animTime: t,
            scale: 1.05,
            isLofiYeti: true,
            characterId,
            colorwayId: colorway,
            customColors,
            hatId,
            scarfId,
            outfitId,
            hp: 100,
            maxHp: 100,
            label: doorOpen ? 'AIRLOCK OPEN!' : 'Scanning Clue...',
            weapon: 'scanner',
          });

          drawStickmanCharacter(ctx, {
            x: 615 + Math.cos(t * 2.1) * 34,
            y: floorY,
            facing: -1,
            pose: 'jab',
            actionProgress: (t * 2) % 1,
            animTime: t + 0.6,
            scale: 1.15,
            isLofiYeti: false,
            imposterVisor: true,
            bossAura: true,
            customStroke: '#ef4444',
            customAccent: '#fbbf24',
            hp: 100,
            maxHp: 100,
            label: 'Airlock Warden',
            weapon: 'blaster',
          });
        } else {
          // Slow-Mo Gun-Fu Dive Raid
          const cycle = t % 3.6;
          const jumping = cycle > 0.8 && cycle < 2.3;
          const jumpY = jumping ? floorY - Math.sin(((cycle - 0.8) / 1.5) * Math.PI) * 115 : floorY;
          const pX = 160 + (cycle / 3.6) * 240;

          // Bullet tracer streaks
          ctx.fillStyle = '#fde047';
          const tx = pX + 52 + ((t * 640) % 280);
          ctx.fillRect(tx, jumpY - 56, 30, 4);
          ctx.fillRect(tx - 55, jumpY - 42, 24, 4);

          drawStickmanCharacter(ctx, {
            x: pX,
            y: jumpY,
            facing: 1,
            pose: jumping ? 'slide' : 'jab',
            actionProgress: (t * 4) % 1,
            animTime: t,
            scale: 1.25,
            isLofiYeti: true,
            characterId,
            colorwayId: colorway,
            customColors,
            hatId,
            scarfId,
            outfitId,
            raged: jumping,
            hp: 100,
            maxHp: 100,
            label: jumping ? 'SLOW-MO DIVE!' : 'Hero',
            weapon: 'pistols',
          });

          drawStickmanCharacter(ctx, {
            x: 565,
            y: floorY,
            facing: -1,
            pose: jumping ? 'hurt' : 'jab',
            animTime: t + 0.5,
            scale: 1.22,
            isLofiYeti: false,
            customStroke: '#fb7185',
            customAccent: '#fbbf24',
            hp: 75,
            maxHp: 100,
            label: 'Syndicate Guard',
            weapon: 'pistols',
          });

          drawStickmanCharacter(ctx, {
            x: 685,
            y: floorY,
            facing: -1,
            pose: 'guard',
            animTime: t + 1.1,
            scale: 1.32,
            isLofiYeti: false,
            bossAura: true,
            customStroke: '#f97316',
            customAccent: '#fbbf24',
            hp: 100,
            maxHp: 100,
            label: 'Vault Gate Boss',
            weapon: 'pistols',
          });
        }

        ctx.restore();
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      disposed = true;
      ro?.disconnect();
      cancelAnimationFrame(resizeRaf);
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleResize);
    };
  }, [featureId, characterId, colorway, customColors, hatId, scarfId, outfitId]);

  return (
    <canvas
      ref={canvasRef}
      className="h-full w-full block"
      aria-label={`Animated feature showcase for ${featureId}`}
    />
  );
};

export type NpcRosterId =
  | 'lofi_hero'
  | 'glacier_ronin_hero'
  | 'street_hero'
  | 'neon_hero'
  | 'mecha_bot_hero'
  | 'mint_hero'
  | 'dread_boss'
  | 'cryo_brute'
  | 'abyssal_wraith'
  | 'frost_stalker'
  | 'syndicate_2d'
  | 'warden_2d';

interface NpcShowcaseStageProps {
  npcId: NpcRosterId;
  characterId?: CharacterId;
  colorway?: YetiColorId;
  customColors?: CustomCharacterColors;
  hatId?: string;
  scarfId?: string;
  outfitId?: string;
}

export const NpcShowcaseStage: React.FC<NpcShowcaseStageProps> = ({
  npcId,
  colorway = 'classic_lofi',
  customColors,
  hatId = 'hat_goggles',
  scarfId = 'scarf_lofi',
  outfitId = 'outfit_hoodie',
}) => {
  const mount3DRef = useRef<HTMLDivElement | null>(null);
  const canvas2DRef = useRef<HTMLCanvasElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const is2D = npcId === 'syndicate_2d' || npcId === 'warden_2d';

  useEffect(() => {
    if (!is2D) return;
    const canvas = canvas2DRef.current;
    if (!canvas) return;
    let rafId = 0;
    let disposed = false;
    const startMs = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const cw = Math.max(1, Math.round(rect.width || 620));
      const ch = Math.max(1, Math.round(rect.height || 400));
      const dpr = Math.min(window.devicePixelRatio || 1, cw < 640 ? 1.75 : 2);
      const w = Math.max(1, Math.round(cw * dpr));
      const h = Math.max(1, Math.round(ch * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    let resizeRaf = 0;
    const scheduleResize = () => {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        if (!disposed) resize();
      });
    };
    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleResize) : null;
    ro?.observe(canvas);
    window.addEventListener('resize', scheduleResize);

    const tick = (now: number) => {
      if (disposed) return;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const t = (now - startMs) / 1000;
        const W = 720;
        const H = 440;
        ctx.save();
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const s = Math.min(canvas.width / W, canvas.height / H);
        ctx.translate((canvas.width - W * s) * 0.5, (canvas.height - H * s) * 0.5);
        ctx.scale(s, s);

        const bg = ctx.createRadialGradient(W * 0.5, H * 0.48, 30, W * 0.5, H * 0.48, 520);
        bg.addColorStop(0, npcId === 'warden_2d' ? '#102e3a' : '#1f162b');
        bg.addColorStop(1, '#06101f');
        ctx.fillStyle = bg;
        ctx.fillRect(-260, -260, W + 520, H + 520);

        // Floor Deck
        ctx.fillStyle = '#09192e';
        ctx.fillRect(-260, 355, W + 520, 300);
        ctx.fillStyle = npcId === 'warden_2d' ? '#2dd4bf' : '#f59e0b';
        ctx.fillRect(-260, 355, W + 520, 3);

        if (npcId === 'warden_2d') {
          // Station Imposter Scout (Left)
          drawStickmanCharacter(ctx, {
            x: 190,
            y: 355,
            facing: 1,
            pose: Math.sin(t * 2.4) > 0.2 ? 'run' : 'jab',
            actionProgress: (t * 2.4) % 1,
            animTime: t,
            scale: 1.56,
            isLofiYeti: false,
            imposterVisor: true,
            customStroke: '#2dd4bf',
            customAccent: '#f43f5e',
            hp: 100,
            maxHp: 100,
            label: 'Station Imposter',
            weapon: 'blaster',
          });

          // Airlock Warden Final Boss (Right)
          drawStickmanCharacter(ctx, {
            x: 495,
            y: 355,
            facing: -1,
            pose: Math.cos(t * 2.1) > 0.2 ? 'heavy' : 'guard',
            actionProgress: (t * 2.1) % 1,
            animTime: t + 0.5,
            scale: 1.84,
            isLofiYeti: false,
            imposterVisor: true,
            bossAura: true,
            customStroke: '#ef4444',
            customAccent: '#fbbf24',
            hp: 100,
            maxHp: 100,
            label: 'Airlock Warden Boss',
            weapon: 'blaster',
          });
        } else {
          // Syndicate Enforcer (Left)
          drawStickmanCharacter(ctx, {
            x: 195,
            y: 355,
            facing: 1,
            pose: Math.sin(t * 2.5) > 0.35 ? 'jab' : 'guard',
            actionProgress: (t * 2.5) % 1,
            animTime: t,
            scale: 1.62,
            isLofiYeti: false,
            customStroke: '#fb7185',
            customAccent: '#f43f5e',
            hp: 100,
            maxHp: 100,
            label: 'Syndicate Enforcer',
            weapon: 'pistols',
          });

          // Vault Gate Boss (Right)
          drawStickmanCharacter(ctx, {
            x: 495,
            y: 355,
            facing: -1,
            pose: Math.cos(t * 2.1) > 0.3 ? 'heavy' : 'idle',
            actionProgress: (t * 2.1) % 1,
            animTime: t + 0.4,
            scale: 1.82,
            isLofiYeti: false,
            bossAura: true,
            customStroke: '#f97316',
            customAccent: '#fbbf24',
            hp: 100,
            maxHp: 100,
            label: 'Vault Gate Boss',
            weapon: 'pistols',
          });
        }

        ctx.restore();
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      disposed = true;
      ro?.disconnect();
      cancelAnimationFrame(resizeRaf);
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleResize);
    };
  }, [is2D, npcId]);

  useEffect(() => {
    if (is2D) return;
    const container = mount3DRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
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
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, (container.clientWidth || 600) < 640 ? 1.75 : 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setSize(container.clientWidth || 600, container.clientHeight || 400, false);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#071324');
    scene.fog = new THREE.FogExp2('#071324', 0.042);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const cw = container.clientWidth || 600;
    const ch = container.clientHeight || 400;
    const initAspect = cw / Math.max(1, ch);
    const camera = new THREE.PerspectiveCamera(initAspect < 1.0 ? 48 : 40, initAspect, 0.2, 80);

    // 3-Point Studio Lighting Rig
    scene.add(new THREE.HemisphereLight('#bae6fd', '#0b1c34', 0.85));
    const key = new THREE.DirectionalLight('#fff7ed', 1.75);
    key.position.set(6, 10, 7);
    key.castShadow = !isSoftwareGl;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    scene.add(key);

    const accentHex =
      npcId === 'dread_boss'
        ? '#f59e0b'
        : npcId === 'abyssal_wraith'
        ? '#e879f9'
        : npcId === 'cryo_brute'
        ? '#fb7185'
        : '#38bdf8';

    const rim = new THREE.DirectionalLight(accentHex, 1.35);
    rim.position.set(-7, 5, -6);
    scene.add(rim);

    // Turntable Pedestal Plinth
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(2.35, 2.65, 0.34, 36),
      new THREE.MeshStandardMaterial({
        color: '#0f213a',
        roughness: 0.45,
        metalness: 0.55,
      })
    );
    plinth.position.y = -0.17;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const plinthRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.38, 0.055, 8, 48),
      new THREE.MeshBasicMaterial({ color: accentHex })
    );
    plinthRing.rotation.x = Math.PI / 2;
    plinthRing.position.y = 0.01;
    scene.add(plinthRing);

    const heroStage = new THREE.Group();
    scene.add(heroStage);

    let monsterRig: ReturnType<typeof buildQuestMonsterMesh> | null = null;
    let yetiRig: ReturnType<typeof buildYetiRig> | null = null;
    let podRig: ReturnType<typeof buildWeaponPodMesh> | null = null;

    if (
      npcId === 'lofi_hero' ||
      npcId === 'glacier_ronin_hero' ||
      npcId === 'street_hero' ||
      npcId === 'neon_hero' ||
      npcId === 'mecha_bot_hero' ||
      npcId === 'mint_hero'
    ) {
      const heroMap: Record<string, { char: CharacterId; cw: YetiColorId; hat: string; scarf: string; outfit: string; wep?: 'sword' | 'blaster' }> = {
        lofi_hero: { char: 'lofi_yeti', cw: colorway, hat: hatId === 'hat_goggles' ? 'hat_none' : hatId, scarf: scarfId, outfit: outfitId === 'outfit_none' ? 'outfit_hoodie' : outfitId, wep: 'sword' },
        glacier_ronin_hero: { char: 'glacier_ronin', cw: 'obsidian_stealth', hat: 'hat_headband', scarf: 'scarf_none', outfit: 'outfit_none', wep: 'sword' },
        street_hero: { char: 'street_yeti', cw: 'classic_lofi', hat: 'hat_bucket', scarf: 'scarf_none', outfit: 'outfit_hoodie', wep: 'blaster' },
        neon_hero: { char: 'neon_yeti', cw: 'sakura_frost', hat: 'hat_none', scarf: 'scarf_none', outfit: 'outfit_jersey', wep: 'blaster' },
        mecha_bot_hero: { char: 'mecha_bot', cw: 'midnight_cyan', hat: 'hat_none', scarf: 'scarf_none', outfit: 'outfit_cyber', wep: 'blaster' },
        mint_hero: { char: 'mint_yeti', cw: 'glacier_mint', hat: 'hat_goggles', scarf: 'scarf_aurora', outfit: 'outfit_parka', wep: 'sword' },
      };
      const spec = heroMap[npcId];
      yetiRig = buildYetiRig({
        characterId: spec.char,
        colorwayId: spec.cw,
        customColors: npcId === 'lofi_hero' ? customColors : undefined,
        hatId: spec.hat,
        scarfId: spec.scarf,
        outfitId: spec.outfit,
        isPlayer: true,
        scale: 1.28,
        weapon: spec.wep,
      });
      yetiRig.shieldMesh.visible = npcId === 'lofi_hero';
      heroStage.add(yetiRig.root);

      podRig = buildWeaponPodMesh('ice_axe');
      podRig.root.position.set(-1.55, 0, 0.3);
      podRig.root.scale.setScalar(0.85);
      heroStage.add(podRig.root);

      camera.position.set(0, 2.35, 6.2);
      camera.lookAt(0, 1.45, 0);
    } else {
      const mKind =
        npcId === 'dread_boss'
          ? 'boss'
          : npcId === 'cryo_brute'
          ? 'brute'
          : npcId === 'abyssal_wraith'
          ? 'wraith'
          : 'stalker';
      monsterRig = buildQuestMonsterMesh(mKind, accentHex);
      monsterRig.hpBar.group.visible = false;
      heroStage.add(monsterRig.root);

      const distZ = mKind === 'boss' ? 8.6 : mKind === 'brute' ? 7.2 : 6.2;
      const lookY = mKind === 'boss' ? 2.4 : mKind === 'brute' ? 1.85 : 1.55;
      camera.position.set(0, lookY + 0.8, distZ);
      camera.lookAt(0, lookY, 0);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let disposed = false;
    let resizeRaf = 0;
    const onResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 600;
      const h = container.clientHeight || 400;
      const aspect = w / Math.max(1, h);
      camera.fov = aspect < 1.0 ? 48 : 40;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    const scheduleResize = () => {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        onResize();
      });
    };
    const ro3D = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleResize) : null;
    ro3D?.observe(container);
    window.addEventListener('resize', scheduleResize);

    let frameId = 0;
    const timer = new THREE.Timer();
    timer.connect(document);

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as Partial<WebGL2RenderingContext> | null;
      if (
        !gl ||
        typeof gl.fenceSync !== 'function' ||
        typeof gl.getSyncParameter !== 'function' ||
        typeof gl.deleteSync !== 'function' ||
        gl.SYNC_GPU_COMMANDS_COMPLETE === undefined
      ) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush?.();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter!(sync, gl.SYNC_STATUS!);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync!(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      timer.update();
      const dt = Math.min(0.05, timer.getDelta());
      const t = timer.getElapsed();

      heroStage.rotation.y = Math.sin(t * 0.52) * 0.55 + t * 0.32;

      if (monsterRig) {
        animateQuestMonster(monsterRig, {
          speed: 35,
          dt,
          elapsedTime: t,
          attacking: Math.sin(t * 1.4) > 0.65,
        });
      }
      if (yetiRig) {
        yetiRig.shieldMesh.rotation.y += dt * 1.2;
        animateYetiWalk(yetiRig, {
          speed: 72,
          dt,
          elapsedTime: t,
          emote: Math.sin(t * 0.8) > 0.6 ? 'wave' : 'none',
        });
      }
      if (podRig) {
        animateWeaponPod(podRig, dt, t);
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      ro3D?.disconnect();
      cancelAnimationFrame(resizeRaf);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', scheduleResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      envTex.dispose();
      timer.dispose();
      renderer.dispose();
    };
  }, [is2D, npcId, colorway, customColors, hatId, scarfId, outfitId]);

  if (is2D) {
    return (
      <canvas
        ref={canvas2DRef}
        className="h-full w-full block"
        aria-label="2D Syndicate and Imposter NPC roster showcase"
      />
    );
  }

  if (webglUnavailable) {
    return (
      <img
        src="/src/assets/images/frost_arena_banner_1794874871724.jpg"
        alt="Lofi Frost Arena character preview"
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover"
      />
    );
  }

  return <div ref={mount3DRef} className="h-full w-full" />;
};

interface Hero2DActionStageProps {
  shotId: 'sanctuary' | 'arcade' | 'comic_2d';
  characterId?: CharacterId;
  colorway?: YetiColorId;
  customColors?: CustomCharacterColors;
  hatId?: string;
  scarfId?: string;
  outfitId?: string;
}

export const Hero2DActionStage: React.FC<Hero2DActionStageProps> = ({
  shotId,
  characterId = 'lofi_yeti',
  colorway = 'classic_lofi',
  customColors,
  hatId = 'hat_none',
  scarfId = 'scarf_none',
  outfitId = 'outfit_hoodie',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (shotId !== 'comic_2d') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let rafId = 0;
    let disposed = false;
    const startMs = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const cw = Math.max(1, Math.round(rect.width || 1280));
      const ch = Math.max(1, Math.round(rect.height || 720));
      const dpr = Math.min(window.devicePixelRatio || 1, cw < 640 ? 1.75 : 2);
      const w = Math.max(1, Math.round(cw * dpr));
      const h = Math.max(1, Math.round(ch * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    let resizeRaf = 0;
    const scheduleResize = () => {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        if (!disposed) resize();
      });
    };
    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleResize) : null;
    ro?.observe(canvas);
    window.addEventListener('resize', scheduleResize);

    const tick = (now: number) => {
      if (disposed) return;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const t = (now - startMs) / 1000;
        const W = 1280;
        const H = 720;
        const aspect = canvas.width / Math.max(1, canvas.height);
        const isPortrait = aspect < 1.0;
        const s = isPortrait
          ? Math.max(canvas.width / 660, canvas.height / 940)
          : Math.max(canvas.width / W, canvas.height / H);
        const focusWorldX = isPortrait ? 845 : W * 0.5;
        ctx.save();
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.translate(
          canvas.width * 0.5 - focusWorldX * s,
          isPortrait ? canvas.height * 0.42 - 390 * s : (canvas.height - H * s) * 0.5
        );
        ctx.scale(s, s);

        // Full-Bleed Comic Arctic Aurora Night Sky (Shot 03 of 1->3 Hero Cycle)
        const sky = ctx.createLinearGradient(0, -350, 0, H + 350);
        sky.addColorStop(0, '#040b18');
        sky.addColorStop(0.55, '#0b1e3b');
        sky.addColorStop(1, '#081427');
        ctx.fillStyle = sky;
        ctx.fillRect(-350, -350, W + 700, H + 700);

        // Twinkling Arctic Stars
        for (let i = 0; i < 48; i++) {
          const sx = (i * 173) % W;
          const sy = (i * 89) % 390;
          const alpha = 0.25 + 0.5 * Math.abs(Math.sin(t * 1.4 + i));
          ctx.fillStyle = `rgba(186, 230, 253, ${alpha})`;
          ctx.beginPath();
          ctx.arc(sx, sy, (i % 3) * 0.6 + 0.9, 0, Math.PI * 2);
          ctx.fill();
        }

        // Flowing Aurora Borealis Curtains
        const auroraCols = ['rgba(56, 189, 248, 0.16)', 'rgba(45, 212, 191, 0.14)', 'rgba(167, 139, 250, 0.12)'];
        auroraCols.forEach((col, band) => {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(0, 175 + band * 28);
          for (let gx = 0; gx <= W; gx += 64) {
            const wave = Math.sin(gx * 0.006 + t * 0.75 + band * 1.4) * 38;
            ctx.lineTo(gx, 160 + band * 26 + wave);
          }
          ctx.lineTo(W, 330 + band * 22);
          ctx.lineTo(0, 330 + band * 22);
          ctx.closePath();
          ctx.fill();
        });

        // Distant Snow-Capped Glacier Ridge
        ctx.fillStyle = '#0d2240';
        ctx.beginPath();
        ctx.moveTo(0, 560);
        ctx.lineTo(140, 445);
        ctx.lineTo(310, 510);
        ctx.lineTo(510, 405);
        ctx.lineTo(680, 495);
        ctx.lineTo(860, 388);
        ctx.lineTo(1045, 475);
        ctx.lineTo(1210, 410);
        ctx.lineTo(W, 470);
        ctx.lineTo(W, H);
        ctx.lineTo(0, H);
        ctx.closePath();
        ctx.fill();

        // Sculpted 2D Comic Glacier Well Silhouette on Right Horizon (matches lofi_well_emblem)
        const wellX = 955;
        const floorY = 568;
        ctx.save();
        ctx.translate(wellX, floorY);
        // Well glow halo
        const wellGlow = ctx.createRadialGradient(0, -68, 12, 0, -68, 160);
        wellGlow.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
        wellGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = wellGlow;
        ctx.beginPath();
        ctx.arc(0, -68, 160, 0, Math.PI * 2);
        ctx.fill();

        // Stone Arch + Pulley
        ctx.strokeStyle = '#7dd3fc';
        ctx.fillStyle = '#10294a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, -108, 48, Math.PI, 0);
        ctx.lineTo(54, -46);
        ctx.lineTo(38, -46);
        ctx.lineTo(38, -108);
        ctx.arc(0, -108, 34, 0, Math.PI, true);
        ctx.lineTo(-38, -46);
        ctx.lineTo(-54, -46);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Well Cylinder + Glowing Runes
        ctx.fillStyle = '#0f2848';
        ctx.strokeStyle = '#38bdf8';
        ctx.beginPath();
        ctx.roundRect(-64, -52, 128, 54, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#38bdf8';
        [-38, -12, 14, 40].forEach((rx, rIdx) => {
          ctx.fillRect(rx - 4, -34 + (rIdx % 2) * 5, 8, 13);
        });
        ctx.restore();

        // Comic Snow Floor & Glowing Ice Edge (extended downward for tall portrait viewports)
        const groundGrad = ctx.createLinearGradient(0, floorY, 0, H + 350);
        groundGrad.addColorStop(0, '#133158');
        groundGrad.addColorStop(0.25, '#0b1e38');
        groundGrad.addColorStop(1, '#06101f');
        ctx.fillStyle = groundGrad;
        ctx.fillRect(-350, floorY, W + 700, H - floorY + 450);

        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(-350, floorY, W + 700, 3);

        // Drifting Foreground Snowflakes
        ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
        for (let i = 0; i < 34; i++) {
          const fx = ((i * 113 + t * (45 + (i % 5) * 14)) % (W + 40)) - 20;
          const fy = ((i * 71 + t * (55 + (i % 4) * 16)) % (H + 20)) - 10;
          ctx.beginPath();
          ctx.arc(fx, fy, 1.5 + (i % 3) * 0.8, 0, Math.PI * 2);
          ctx.fill();
        }

        // 2D Yeti Squad Slow-Mo Comic Action Sequence on Right Side (keeping left clean for typography)
        const cycle = t % 4.0;
        const heroJump = cycle > 0.7 && cycle < 2.25;
        const heroY = heroJump ? floorY - Math.sin(((cycle - 0.7) / 1.55) * Math.PI) * 98 : floorY;
        const heroX = 760 + Math.sin(t * 1.1) * 44;

        // Frost Tracer Bolts fired by Main Lofi Yeti during slow-mo leap
        if (heroJump) {
          ctx.fillStyle = '#7dd3fc';
          const boltX = heroX + 44 + ((t * 540) % 240);
          ctx.fillRect(boltX, heroY - 58, 28, 4.5);
          ctx.fillRect(boltX - 64, heroY - 44, 22, 4.5);
        }

        // Back Crew: Street Bucket Yeti cheering near the Glacier Well
        drawStickmanCharacter(ctx, {
          x: 635,
          y: floorY,
          facing: 1,
          pose: 'wave',
          animTime: t + 0.6,
          scale: 1.02,
          isLofiYeti: true,
          characterId: 'street_yeti',
          hatId: 'hat_bucket',
          outfitId: 'outfit_hoodie',
          hp: 100,
          maxHp: 100,
          label: 'Bucket Yeti',
        });

        // Main Hero: @lofitheyeti Comic Yeti performing slow-mo Frost Shield & Blaster leap
        drawStickmanCharacter(ctx, {
          x: heroX,
          y: heroY,
          facing: 1,
          pose: heroJump ? 'slide' : 'jab',
          actionProgress: (t * 3.5) % 1,
          animTime: t,
          scale: 1.24,
          isLofiYeti: true,
          characterId,
          colorwayId: colorway,
          customColors,
          hatId: hatId === 'hat_goggles' ? 'hat_none' : hatId,
          scarfId,
          outfitId: outfitId === 'outfit_none' ? 'outfit_hoodie' : outfitId,
          shielded: heroJump,
          hp: 100,
          maxHp: 100,
          label: 'Lofi the Yeti',
          weapon: 'pistols',
        });

        // Dojo Yeti sparring on the right
        drawStickmanCharacter(ctx, {
          x: 1065 + Math.cos(t * 1.6) * 28,
          y: floorY,
          facing: -1,
          pose: Math.sin(t * 2.2) > 0.25 ? 'heavy' : 'guard',
          actionProgress: (t * 2.2) % 1,
          animTime: t + 0.9,
          scale: 1.16,
          isLofiYeti: true,
          characterId: 'glacier_ronin',
          hatId: 'hat_headband',
          outfitId: 'outfit_none',
          hp: 100,
          maxHp: 100,
          label: 'Dojo Yeti',
          weapon: 'sword',
        });

        // Neon Arcade Yeti dancing near right edge
        drawStickmanCharacter(ctx, {
          x: 1185,
          y: floorY,
          facing: -1,
          pose: 'victory',
          animTime: t + 1.4,
          scale: 1.06,
          isLofiYeti: true,
          characterId: 'neon_yeti',
          hatId: 'hat_none',
          outfitId: 'outfit_jersey',
          hp: 100,
          maxHp: 100,
          label: 'Neon Yeti',
        });

        ctx.restore();
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      disposed = true;
      ro?.disconnect();
      cancelAnimationFrame(resizeRaf);
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleResize);
    };
  }, [shotId, characterId, colorway, customColors, hatId, scarfId, outfitId]);

  if (shotId !== 'comic_2d') {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      className="h-full w-full block pointer-events-none"
      aria-hidden="true"
    />
  );
};
