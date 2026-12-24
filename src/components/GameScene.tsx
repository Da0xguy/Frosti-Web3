import React, { useRef } from 'react';
import type { CharacterId, GameModeId, YetiColorId } from '../types';
import {
  drawArcticOutpostParallax,
  drawPowerUpIcon,
  drawRaidParallaxBuildings,
  drawStickmanCharacter,
} from '../lib/stickmanRenderer';
import { drawBuggy } from '../games/driftRace';
import { drawWolf } from '../games/frostwellQuest';
import { StrikeFx } from '../lib/strikeFx';
import { useCanvasLoop } from './useCanvasLoop';

interface GameSceneProps {
  mode: GameModeId;
  characterId: CharacterId;
  colorwayId: YetiColorId;
  className?: string;
}

/** Looping vignette of a 2D game, staged with the same renderer the game uses. */
export const GameScene: React.FC<GameSceneProps> = ({ mode, characterId, colorwayId, className = '' }) => {
  const heroKey = useRef({}).current;
  const foeKey = useRef({}).current;
  const fx = useRef<StrikeFx | null>(null);
  fx.current ??= new StrikeFx();
  const beat = useRef(-1);

  const canvasRef = useCanvasLoop((ctx, cw, ch, t, dt) => {
    // Author at a fixed height so every card frames the action the same way
    const H = 260;
    const s = ch / H;
    const W = cw / s;
    const floor = 218;
    ctx.scale(s, s);
    const hero = {
      animKey: heroKey,
      isLofiYeti: true,
      characterId,
      colorwayId,
      hatId: 'hat_none',
      scarfId: 'scarf_lofi',
      outfitId: 'outfit_hoodie',
      hp: 1,
      maxHp: 1,
      hideNameplate: true,
    } as const;
    const foe = { animKey: foeKey, hp: 1, maxHp: 1, hideNameplate: true } as const;

    const sky = ctx.createLinearGradient(0, 0, 0, H);
    if (mode === 'car_racing') {
      sky.addColorStop(0, '#1b1f5e');
      sky.addColorStop(1, '#f0a58c');
    } else if (mode === 'frostwell_quest') {
      sky.addColorStop(0, '#07182f');
      sky.addColorStop(1, '#3c7fa6');
    } else if (mode === 'stickman_run') {
      sky.addColorStop(0, '#0d2d57');
      sky.addColorStop(1, '#6fb6de');
    } else if (mode === 'stickman_wrestling') {
      sky.addColorStop(0, '#1a1036');
      sky.addColorStop(1, '#a8425c');
    } else {
      sky.addColorStop(0, '#0b2231');
      sky.addColorStop(1, '#14505a');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    if (mode === 'car_racing') {
      const scroll = t * 330;
      drawArcticOutpostParallax(ctx, scroll * 0.5, W, floor - 46, '#fda4af', t);
      const road = (x: number) => floor - 14 - Math.max(0, Math.sin((x + scroll) * 0.0072)) * 34;
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W + 8; x += 8) ctx.lineTo(x, road(x) - 12);
      ctx.lineTo(W + 8, H);
      ctx.fillStyle = '#eef6fd';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W + 8; x += 8) ctx.lineTo(x, road(x) - 2);
      ctx.lineTo(W + 8, H);
      ctx.fillStyle = '#8fb2d3';
      ctx.fill();
      const buggy = (x: number, paint: string, key: object, driver: CharacterId, colors: YetiColorId, boost: boolean, s2: number) => {
        // Crests throw the buggy clear of the road
        const crest = Math.max(0, Math.sin((x + scroll) * 0.0072 - 2.1)) ** 2 * 34;
        const slope = Math.atan((road(x + 24) - road(x - 24)) / 48);
        ctx.save();
        ctx.translate(x, road(x) + 12 - crest);
        ctx.scale(s2, s2);
        ctx.rotate(slope - crest * 0.004);
        drawBuggy(ctx, {
          paint, wheel: t * 20, t, boost, throttle: 1,
          driver: () => drawStickmanCharacter(ctx, {
            ...hero, animKey: key, characterId: driver, colorwayId: colors, x: -8, y: 8, facing: 1, scale: 0.86, animTime: t,
            pose: 'guard',
          }),
        });
        ctx.restore();
        for (let i = 0; i < 5 && crest < 6; i++) {
          const q = (t * 3 + i / 5) % 1;
          ctx.fillStyle = `rgba(255,255,255,${0.7 * (1 - q)})`;
          ctx.beginPath();
          ctx.arc(x - 46 * s2 - q * 52, road(x) + 8 - q * 18 * (i % 3), 3 + q * 7, 0, Math.PI * 2);
          ctx.fill();
        }
      };
      buggy(W * 0.74 + Math.sin(t * 0.7) * 20, '#f97316', foeKey, 'walrus', 'classic_lofi', false, 0.82);
      buggy(W * 0.34 + Math.sin(t * 0.9 + 1) * 16, '#0ea5e9', heroKey, characterId, colorwayId, Math.sin(t * 0.9 + 1) > 0, 0.98);
    } else if (mode === 'frostwell_quest') {
      drawArcticOutpostParallax(ctx, 140 + Math.sin(t * 0.25) * 30, W, floor - 30, '#fbbf24', t);
      ctx.fillStyle = '#e6f4fd';
      ctx.fillRect(0, floor, W, H);
      ctx.fillStyle = '#86a9c6';
      ctx.fillRect(0, floor + 13, W, H);
      const cycle = t % 2.4;
      const step = cycle < 0.27 ? 1 : cycle < 0.56 ? 2 : cycle < 1 ? 3 : 0;
      const start = [0, 0, 0.27, 0.56][step];
      const p = step ? (cycle - start) / [1, 0.27, 0.29, 0.44][step] : 0;
      const hx = W * 0.36;
      const hit = step > 0 && p > 0.3;
      const fxNow = fx.current!;
      const mark = Math.floor(t / 2.4) * 4 + step;
      if (hit && beat.current !== mark) {
        beat.current = mark;
        fxNow.slash(hx + 12, floor - 60, 1, step, '#7dd3fc', 92);
        fxNow.impact(hx + 96, floor - 34, 1, '#e0f2fe', step === 3 ? 1.1 : 0.6);
      }
      fxNow.update(dt);
      const back = step === 3 && p > 0.3 ? (p - 0.3) * 46 : cycle > 1 ? Math.max(0, 32 * (1 - (cycle - 1) / 0.9)) : 0;
      drawWolf(ctx, hx + 116 + back, floor + 2, -1, t * 9, step ? 'stun' : 'chase', step ? 0 : Math.max(0, (cycle - 1.7) / 0.7), hit && p < 0.55, t);
      drawStickmanCharacter(ctx, {
        ...hero, x: hx, y: floor + 2, facing: 1, animTime: t, scale: 1.12, weapon: 'sword',
        pose: step === 1 ? 'slash1' : step === 2 ? 'slash2' : step === 3 ? 'slash3' : 'guard',
        actionProgress: p,
      });
      fxNow.draw(ctx);
    } else if (mode === 'stickman_run') {
      const scroll = t * 230;
      drawArcticOutpostParallax(ctx, scroll, W, floor - 30, '#38bdf8', t);
      ctx.fillStyle = '#e6f4fd';
      ctx.fillRect(0, floor, W, H);
      ctx.fillStyle = '#8fc1e2';
      ctx.fillRect(0, floor + 13, W, H);
      ctx.fillStyle = '#5d95bf';
      for (let x = -(scroll % 74); x < W; x += 74) ctx.fillRect(x, floor + 21, 40, 4);
      const p = t % 2.6;
      const u = (p - 0.9) / 0.9;
      const air = u > 0 && u < 1 ? 4 * u * (1 - u) : 0;
      for (let i = 0; i < 3; i++) {
        const gx = W * 0.35 + (((1.35 - p) * 230 + (i - 1) * 40) % 700);
        if (p < 1.35 + (i - 1) * 0.17) drawPowerUpIcon(ctx, 'drop', gx, 92 + Math.abs(i - 1) * 12, t);
      }
      const hx = W * 0.35;
      drawStickmanCharacter(ctx, {
        ...hero,
        x: hx,
        y: floor + 2 - air * 62,
        facing: 1,
        pose: air ? (u < 0.42 ? 'jump' : u < 0.6 ? 'apex' : 'fall') : 'run',
        animTime: t,
        scale: 1.12,
      });
      if (!air) {
        for (let i = 0; i < 6; i++) {
          const q = (t * 2.6 + i / 6) % 1;
          ctx.fillStyle = `rgba(255,255,255,${0.75 * (1 - q)})`;
          ctx.beginPath();
          ctx.arc(hx - 14 - q * 46, floor - q * 15 * ((i % 3) * 0.6 + 0.4), 2 + q * 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (mode === 'stickman_wrestling') {
      drawRaidParallaxBuildings(ctx, 120 + Math.sin(t * 0.3) * 30, W, floor, '#fb7185', t);
      ctx.fillStyle = '#181a30';
      ctx.fillRect(0, floor, W, H);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(0, floor, W, 3);
      const p = t % 1.9;
      const firing = p < 0.75;
      const shot = (p % 0.25) / 0.25;
      const heroX = W * 0.26;
      const foeX = W * 0.76;
      drawStickmanCharacter(ctx, {
        ...foe,
        x: foeX,
        y: floor + 2,
        facing: -1,
        pose: p > 0.2 && p < 0.95 ? 'hurt' : 'guard',
        flashHit: p > 0.2 && p < 0.9 && shot < 0.3,
        animTime: t,
        scale: 1.1,
        customStroke: '#fb7185',
        customAccent: '#facc15',
        weapon: 'pistols',
      });
      drawStickmanCharacter(ctx, {
        ...hero,
        x: heroX,
        y: floor + 2,
        facing: 1,
        pose: firing ? 'jab' : 'idle',
        actionProgress: firing ? 0.3 + shot * 0.4 : 0,
        animTime: t,
        scale: 1.12,
        weapon: 'pistols',
      });
      if (firing) {
        const bx = heroX + 62 + (foeX - heroX - 78) * shot;
        const trail = ctx.createLinearGradient(bx - 46, 0, bx, 0);
        trail.addColorStop(0, 'rgba(125,211,252,0)');
        trail.addColorStop(1, '#e0f2fe');
        ctx.strokeStyle = trail;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx - 46, 133);
        ctx.lineTo(bx, 133);
        ctx.stroke();
      }
    } else {
      // Station corridor under a sweeping alarm light
      const run = t * 150;
      ctx.fillStyle = '#0f3440';
      for (let x = -(run % 150); x < W; x += 150) {
        ctx.fillRect(x, 26, 118, 124);
        ctx.fillStyle = '#5eead4';
        ctx.fillRect(x + 14, 42, 26, 5);
        ctx.fillStyle = '#0a232c';
        ctx.fillRect(x + 54, 56, 48, 72);
        ctx.fillStyle = '#0f3440';
      }
      const alarm = 0.5 + Math.sin(t * 4.4) * 0.5;
      ctx.fillStyle = `rgba(244, 63, 94, ${alarm * 0.24})`;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#0b1f29';
      ctx.fillRect(0, floor, W, H);
      ctx.fillStyle = '#2dd4bf';
      ctx.fillRect(0, floor, W, 3);
      const gap = Math.sin(t * 0.9) * 14;
      drawStickmanCharacter(ctx, {
        ...foe,
        x: W * 0.25 + gap,
        y: floor + 2,
        facing: 1,
        pose: 'run',
        animTime: t * 0.94 + 0.4,
        scale: 1.12,
        imposterVisor: true,
        customStroke: '#ef4444',
        customAccent: '#fbbf24',
        weapon: 'sword',
      });
      drawStickmanCharacter(ctx, {
        ...hero,
        x: W * 0.68,
        y: floor + 2,
        facing: 1,
        pose: 'run',
        animTime: t,
        scale: 1.1,
        weapon: 'scanner',
      });
    }
  });

  return <canvas ref={canvasRef} aria-hidden="true" className={`block h-full w-full ${className}`} />;
};
