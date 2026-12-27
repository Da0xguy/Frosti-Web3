import { getHeroWeapon, getStarterWeapon } from '../data/weapons';
import React, { useRef } from 'react';
import type { CharacterId, GameModeId, YetiColorId } from '../types';
import {
  drawArcticOutpostParallax,
  drawRaidParallaxBuildings,
  drawStickmanCharacter,
} from '../lib/stickmanRenderer';
import { drawRearBuggy } from '../games/rearBuggy';
import { RoadView } from '../games/roadView';
import { buildRaceTrack, roadAt } from '../games/raceTracks';
import { LEVEL_THEMES } from '../data/levelThemesAndVariety';
import { getYetiColorway } from '../data/gameCatalog';
import { drawDashThing, drawRunner, drawSled } from '../games/dashArt';
import type { DashItem } from '../games/dashCourse';
import { drawCrewGate, drawOrbitFoe, drawShip, drawSpace, drawSpaceCoin, drawWingman } from '../games/starPilotArt';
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
  const road = useRef<RoadView | null>(null);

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
      // The real chase camera on a real circuit, framed to the card
      const track = buildRaceTrack(6, true);
      road.current ??= new RoadView(track, LEVEL_THEMES.dawn_village);
      const s = 1400 + t * 560;
      const lane = 1.5 + Math.sin(t * 0.8) * 1.1;
      const steer = Math.cos(t * 0.8) * 0.7;
      const boost = Math.sin(t * 0.9) > 0.3;
      const height = (at: number) => roadAt(track, at % track.length).h;
      road.current.follow({ s, lane, y: height(s), steer, boost, speed: 560 }, dt);
      const cars = [
        { s, lane, steer, boost, paint: '#0ea5e9', id: characterId },
        { s: s + 210 + Math.sin(t * 0.6) * 60, lane: 2.6 + Math.sin(t * 0.5) * 0.4, steer: Math.cos(t * 0.5) * 0.3, boost: false, paint: '#f97316', id: 'walrus' as const },
        { s: s + 520 + Math.sin(t * 0.4) * 80, lane: 0.5, steer: 0, boost: false, paint: '#e11d48', id: 'ika' as const },
      ];
      ctx.save();
      const zoom = Math.max(H / 675, W / 1200);
      ctx.translate(W / 2 - 600 * zoom, H - 675 * zoom);
      ctx.scale(zoom, zoom);
      road.current.render(ctx, t, 0, cars.map((c, i) => ({
        s: c.s, lane: c.lane, up: height(c.s),
        draw: (g, p) => {
          g.save();
          g.translate(p.x, p.y);
          g.scale(p.k * 0.92, p.k * 0.92);
          const way = getYetiColorway(colorwayId);
          drawRearBuggy(g, {
            weapon: i === 0 ? getHeroWeapon(c.id) : getStarterWeapon(c.id),
            characterId: c.id, customColors: i === 0 && characterId === 'lofi_yeti' ? { furHex: way.furHex, accentHex: way.accentHex } : undefined,
            paint: c.paint, t: t + i, wheel: t * 22, steer: c.steer, throttle: 1, boost: c.boost, pose: 'guard', act: 0,
          });
          g.restore();
        },
      })));
      ctx.restore();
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
      // The real three-lane camera with a runner who knows the course
      const track = buildRaceTrack(6, true);
      road.current ??= new RoadView(track, LEVEL_THEMES.dawn_village, { lanes: 3, laneW: 118 });
      const s = 1400 + t * 430;
      const row = 760;
      const n = Math.floor((s + 330) / row);
      const laneOf = (k: number) => [0, 1, 2, 1][((k % 4) + 4) % 4];
      const u = Math.min(1, Math.max(0, ((s + 330) / row - n) * 3));
      const from = laneOf(n - 1);
      const lane = from + (laneOf(n) - from) * u;
      const height = (at: number) => roadAt(track, at % track.length).h;
      const near = s / row - Math.round(s / row);
      const z = Math.round(s / row) % 2 ? Math.max(0, 1 - (near * row / 230) ** 2) * 92 : 0;
      road.current.follow({ s, lane, y: height(s), steer: 0, boost: false, speed: 430 }, dt);
      const view = road.current;
      const things: DashItem[] = [];
      for (let k = Math.floor(s / row); k < s / row + 4; k++) {
        const safe = laneOf(k);
        const base = { s: k * row, len: 20, z: 0 };
        if (k % 2) things.push({ ...base, kind: 'hurdle', lane: safe });
        things.push({ ...base, kind: k % 3 ? 'wall' : 'boulder', lane: (safe + 1) % 3 });
        things.push({ ...base, kind: 'sled', lane: (safe + 2) % 3, len: 360 });
        for (let c = 0; c < 4; c++) things.push({ kind: 'coin', s: k * row + 230 + c * 62, lane: laneOf(k + 1), len: 0, z: 26 });
      }
      ctx.save();
      const zoom = Math.max(H / 675, W / 1200);
      ctx.translate(W / 2 - 600 * zoom, H - 675 * zoom);
      ctx.scale(zoom, zoom);
      view.render(ctx, t, 0, [
        ...things.filter((i) => i.s + i.len > s - 100 && !(i.kind === 'coin' && i.s < s)).map((i) => ({
          s: Math.max(i.s, s - 120), lane: i.lane, up: height(i.s) + i.z,
          draw: (g: CanvasRenderingContext2D, p: { x: number; y: number; k: number }) => {
            if (i.kind === 'sled') {
              const a = view.onLane(Math.max(i.s, s - 120), i.lane, height(i.s));
              const b = view.onLane(i.s + i.len, i.lane, height(i.s + i.len));
              if (a && b) drawSled(g, a, b, 118, false, null, t, LEVEL_THEMES.dawn_village, i.s > s - 120);
              return;
            }
            g.save();
            g.translate(p.x, p.y);
            g.scale(p.k, p.k);
            drawDashThing(g, i, t, LEVEL_THEMES.dawn_village);
            g.restore();
          },
        })),
        {
          s, lane, up: height(s) + z,
          draw: (g: CanvasRenderingContext2D, p: { x: number; y: number; k: number }) => {
            const way = getYetiColorway(colorwayId);
            g.save();
            g.translate(p.x, p.y);
            g.scale(p.k * 0.95, p.k * 0.95);
            drawRunner(g, {
              characterId, customColors: characterId === 'lofi_yeti' ? { furHex: way.furHex, accentHex: way.accentHex } : undefined,
              t, stride: t * 9.5, pose: z > 6 ? 'jump' : 'run', lean: (laneOf(n) - from) * (u > 0 && u < 1 ? 0.8 : 0), act: -1, swing: 0, flip: 0,
            });
            g.restore();
          },
        },
      ]);
      ctx.restore();
    } else if (mode === 'shooting') {
      const zoom = Math.max(H / 675, W / 1200);
      ctx.save();
      ctx.translate(W / 2 - 600 * zoom, H / 2 - 350 * zoom);
      ctx.scale(zoom, zoom);
      drawSpace(ctx, LEVEL_THEMES.orbital_space, t * 260, t, 0.2);
      const x = 380;
      const y = 360 + Math.sin(t * 1.1) * 95;
      const gate = 1500 - ((t * 260) % 1900);
      drawCrewGate(ctx, gate, [{ op: 'mul', value: 2 }, { op: 'add', value: 3 }], t, 60, 640);
      for (let i = 0; i < 4; i++) drawSpaceCoin(ctx, 1250 - ((t * 260 + i * 60) % 1500), 200 + Math.sin(i * 0.8) * 26, t);
      for (let i = 0; i < 3; i++) {
        const fx = 930 + Math.sin(t * 0.7 + i * 2) * 60;
        const fy = 190 + i * 165 + Math.sin(t * 1.3 + i) * 34;
        drawOrbitFoe(ctx, (['weaver', 'bomber', 'drone'] as const)[i], fx, fy, t + i, '#f43f5e', Math.abs(fy - y) < 50 && Math.sin(t * 40) > 0.4, 0);
      }
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const bx = x + 90 + ((t * 900 + i * 150) % 600);
        ctx.beginPath();
        ctx.moveTo(bx, y + 14);
        ctx.lineTo(bx + 34, y + 14);
        ctx.stroke();
      }
      for (const [i, wy] of [[0, -92], [1, 92]] as const) drawWingman(ctx, x - 80, y + wy + Math.sin(t * 3 + i) * 6, t + i, '#7dd3fc');
      ctx.translate(x, y);
      ctx.scale(1.25, 1.25);
      drawShip(ctx, { name: '', characterId, colorwayId, hatId: 'hat_none', scarfId: 'scarf_lofi', outfitId: 'outfit_hoodie' }, {
        x: 0, y: 0, tilt: Math.cos(t * 1.1) * 0.4, roll: 0, t, color: '#38bdf8', boost: true, flash: false, hurt: false,
      });
      ctx.restore();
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
        weapon: 'hero',
      });
    }
  });

  return <canvas ref={canvasRef} aria-hidden="true" className={`block h-full w-full ${className}`} />;
};
