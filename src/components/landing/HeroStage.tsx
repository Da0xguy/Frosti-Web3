import React, { useRef, useState } from 'react';
import type { RosterCharacterId, YetiColorId } from '../../types';
import { getRosterCharacter } from '../../data/characterRoster';
import { getHeroWeapon } from '../../data/weapons';
import { drawStickmanCharacter, type StickmanPose } from '../../lib/stickmanRenderer';
import { useCanvasLoop } from '../useCanvasLoop';

const INK = '#0b1a33';
type Ctx = CanvasRenderingContext2D;

/** Where each friend floats: distance from the middle in half-widths, and how near they are. */
const CREW: { id: RosterCharacterId; x: number; near: number }[] = [
  { id: 'blub', x: -0.86, near: 0.1 },
  { id: 'scallop', x: -0.66, near: 0.75 },
  { id: 'walrus', x: -0.45, near: 0.25 },
  { id: 'sui_droplet', x: 0.42, near: 0.8 },
  { id: 'ika', x: 0.57, near: 0.1 },
  { id: 'node_x', x: 0.73, near: 0.7 },
  { id: 'cetus', x: 0.9, near: 0.3 },
];
/** Phones only have room for four. */
const CREW_SMALL: typeof CREW = [
  { id: 'walrus', x: -0.8, near: 0.1 },
  { id: 'scallop', x: -0.52, near: 0.9 },
  { id: 'ika', x: 0.56, near: 0.9 },
  { id: 'node_x', x: 0.82, near: 0.1 },
];

const shape = (ctx: Ctx, pts: number[], fill: string, line = 0) => {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (!line) return;
  ctx.strokeStyle = INK;
  ctx.lineWidth = line;
  ctx.stroke();
};

/** A chunk of ice with its flat top at 0,0 and its foot in the water. */
const drawIce = (ctx: Ctx, w: number, h: number, t: number, line: number) => {
  ctx.lineJoin = 'round';
  // Rings on the water
  ctx.strokeStyle = INK;
  ctx.lineWidth = line * 0.7;
  for (let i = 0; i < 2; i++) {
    const grow = 1 + i * 0.22 + Math.sin(t * 1.4 + i) * 0.03;
    ctx.beginPath();
    ctx.ellipse(0, h, w * 0.68 * grow, h * 0.24 * grow, 0, 0.12 + i * 0.3, 1.1 + i * 0.3);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, h, w * 0.68 * grow, h * 0.24 * grow, 0, Math.PI - 1.2 - i * 0.2, Math.PI - 0.2 - i * 0.2);
    ctx.stroke();
  }
  shape(ctx, [-w * 0.44, -h * 0.02, -w * 0.12, -h * 0.13, w * 0.3, -h * 0.08, w * 0.46, h * 0.1, w * 0.56, h * 0.66, w * 0.4, h * 1.02, -w * 0.02, h * 1.12, -w * 0.42, h * 1, -w * 0.57, h * 0.6], '#79bfe0', line);
  shape(ctx, [-w * 0.42, 0, -w * 0.12, -h * 0.11, w * 0.29, -h * 0.06, w * 0.43, h * 0.1, w * 0.12, h * 0.24, -w * 0.22, h * 0.2], '#e9f8ff');
  shape(ctx, [-w * 0.22, h * 0.2, w * 0.12, h * 0.24, w * 0.05, h * 0.86, -w * 0.28, h * 0.78], '#a9dcf2');
  shape(ctx, [w * 0.12, h * 0.24, w * 0.43, h * 0.1, w * 0.5, h * 0.64, w * 0.3, h * 0.8], '#5aa3cb');
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = line * 0.8;
  ctx.beginPath();
  ctx.moveTo(-w * 0.42, h * 0.02);
  ctx.lineTo(-w * 0.22, h * 0.2);
  ctx.lineTo(w * 0.12, h * 0.24);
  ctx.lineTo(w * 0.42, h * 0.1);
  ctx.stroke();
};

/** Frosti's own flag: a snowflake on a cloth that ripples away from the pole. */
const drawFlag = (ctx: Ctx, u: number, t: number) => {
  const top = -158 * u;
  const len = 104 * u;
  const tall = 62 * u;
  const wave = (k: number) => Math.sin(t * 3.4 - k * 5) * 7 * u * k;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const cloth = new Path2D();
  for (let i = 0; i <= 16; i++) cloth.lineTo((i / 16) * len, top + 6 * u + wave(i / 16) + (i / 16) * 5 * u);
  cloth.lineTo(len * 0.9, top + tall * 0.55 + wave(0.95));
  for (let i = 16; i >= 0; i--) cloth.lineTo((i / 16) * len, top + tall + wave(i / 16));
  cloth.closePath();
  ctx.fillStyle = '#1d5fe0';
  ctx.fill(cloth);
  ctx.save();
  ctx.clip(cloth);
  for (const k of [0.04, 0.42, 0.78]) {
    const x = (k + Math.sin(t * 3.4 - k * 5) * 0.03) * len;
    shape(ctx, [x, top - 20 * u, x + 9 * u, top - 20 * u, x + 15 * u, top + tall + 20 * u, x + 3 * u, top + tall + 20 * u], 'rgba(9, 32, 96, 0.35)');
  }
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4 * u;
  ctx.stroke(cloth);
  ctx.save();
  ctx.translate(len * 0.46, top + tall * 0.54 + wave(0.46));
  ctx.rotate(Math.cos(t * 3.4 - 2.3) * 0.1);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.4 * u;
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -18 * u);
    ctx.moveTo(-5 * u, -15 * u);
    ctx.lineTo(0, -9.5 * u);
    ctx.lineTo(5 * u, -15 * u);
    ctx.stroke();
  }
  ctx.restore();
  for (const [w, c] of [[8.5, INK], [4.6, '#8a5a3c']] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = w * u;
    ctx.beginPath();
    ctx.moveTo(5 * u, 8 * u);
    ctx.lineTo(0, top - 4 * u);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, top - 6 * u, 6.5 * u, 0, Math.PI * 2);
  ctx.fillStyle = '#a06a47';
  ctx.fill();
  ctx.lineWidth = 2.2 * u;
  ctx.strokeStyle = INK;
  ctx.stroke();
};

/** The crew adrift on ice. Tap anyone to make them jump. */
export const HeroStage: React.FC<{ lead: RosterCharacterId; colorway: YetiColorId }> = ({ lead, colorway }) => {
  const keys = useRef(new Map<string, object>()).current;
  const cheering = useRef(new Map<string, number>()).current;
  const spots = useRef<{ id: RosterCharacterId; x: number; y: number; w: number; h: number }[]>([]);
  const pointer = useRef(0);
  const lean = useRef(0);
  const hovered = useRef<string | null>(null);
  const clock = useRef(0);
  const [named, setNamed] = useState<RosterCharacterId | null>(null);

  const canvasRef = useCanvasLoop((ctx, w, h, t, dt) => {
    clock.current = t;
    lean.current += (pointer.current - lean.current) * Math.min(1, dt * 4);
    const small = w < 760;
    const sea = h * (small ? 0.66 : 0.68);
    const u = Math.min((h * (small ? 0.45 : 0.5)) / 128, w / (small ? 235 : 520));

    // Far ice on the horizon
    for (const [k, c, amp, base] of [[14, '#a9cfe8', 46, 0], [26, '#c9e4f4', 26, 3]] as const) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(-40, sea);
      const n = Math.ceil(w / 70) + 2;
      for (let i = 0; i <= n; i++) {
        const peak = (0.35 + (((i + base) * 37) % 13) / 13) * amp * u;
        ctx.lineTo(-40 + i * 70 - lean.current * k, sea - (i % 2 ? peak : peak * 0.3));
      }
      ctx.lineTo(w + 60, sea);
      ctx.fill();
    }

    const water = ctx.createLinearGradient(0, sea, 0, h);
    water.addColorStop(0, '#bfe6f7');
    water.addColorStop(0.35, '#86c8ea');
    water.addColorStop(1, '#3f86c4');
    ctx.fillStyle = water;
    ctx.fillRect(0, sea, w, h - sea);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= w + 12; x += 12) ctx.lineTo(x, sea + Math.sin(x * 0.02 + t) * 1.4);
    ctx.stroke();
    ctx.lineCap = 'round';
    for (let i = 0; i < 20; i++) {
      const d = ((i * 0.618) % 1) ** 1.3;
      const x = ((i * 211 + t * (8 + d * 22)) % (w + 200)) - 100;
      const y = sea + 14 + d * (h - sea - 20);
      const len = 24 + d * 70;
      ctx.strokeStyle = `rgba(255,255,255,${0.4 + d * 0.25})`;
      ctx.lineWidth = 2 + d * 3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + len / 2, y - 4 - d * 5, x + len, y + Math.sin(t * 1.5 + i) * 2);
      ctx.stroke();
    }

    // Whoever is picked takes the big block; Lofi fills their old spot
    const crew = (small ? CREW_SMALL : CREW).map((c) => (c.id === lead ? { ...c, id: 'lofi_yeti' as RosterCharacterId } : c)).sort((a, b) => a.near - b.near);
    const all = [...crew.map((c) => ({ ...c, scale: u * (small ? 0.4 : 0.42) * (0.88 + c.near * 0.3) })), { id: lead, x: 0, near: 1, scale: u }];

    spots.current = [];
    for (const c of all) {
      const main = c.id === lead;
      let key = keys.get(c.id);
      if (!key) {
        key = {};
        keys.set(c.id, key);
      }
      const s = c.scale;
      const phase = c.x * 9;
      const bob = Math.sin(t * 1.15 + phase) * 3.2 * s;
      const x = w / 2 + (c.x * w) / 2 - lean.current * (main ? 16 : 6 + c.near * 8);
      const iceW = (main ? 104 : 92) * s;
      const iceH = (main ? 46 : 34) * s;
      const y = (main ? sea - 14 * s : sea - 12 * s + c.near * 26 * u * 0.6) + bob;
      const since = t - (cheering.get(c.id) ?? -9);
      let pose: StickmanPose = hovered.current === c.id ? 'wave' : 'idle';
      let hop = 0;
      let landing = 0;
      if (since < 0.62) {
        const k = since / 0.62;
        pose = k < 0.45 ? 'jump' : 'fall';
        hop = 4 * k * (1 - k) * 34 * s;
      } else if (since < 0.8) {
        pose = 'land';
        landing = (since - 0.62) / 0.18;
      } else if (since < 2.2) pose = 'victory';

      ctx.save();
      ctx.translate(x, y + (landing ? Math.sin(landing * Math.PI) * 5 * s : 0));
      ctx.rotate(Math.sin(t * 0.9 + phase) * 0.018);
      drawIce(ctx, iceW, iceH, t + phase, main ? 2.6 : 2);
      if (main) {
        ctx.save();
        ctx.translate((small ? 30 : 40) * s, 2 * s);
        drawFlag(ctx, s * (small ? 0.76 : 0.92), t);
        ctx.restore();
      }
      drawStickmanCharacter(ctx, {
        animKey: key,
        x: main ? (small ? -14 : -6) * s : 0,
        y: 3 * s - hop,
        facing: main ? (lean.current < -0.25 ? -1 : 1) : c.x > 0 ? -1 : 1,
        pose,
        animTime: t + c.x * 5 + 8,
        landingImpact: landing,
        scale: s,
        isLofiYeti: true,
        characterId: c.id,
        colorwayId: main ? colorway : 'classic_lofi',
        hatId: 'hat_none',
        scarfId: main ? 'scarf_lofi' : 'scarf_none',
        outfitId: 'outfit_hoodie',
        hp: 1,
        maxHp: 1,
        hideNameplate: true,
      });
      ctx.restore();
      spots.current.push({ id: c.id, x, y: y - 55 * s, w: 38 * s, h: 80 * s });
    }

    for (let i = 0; i < 44; i++) {
      const d = 0.35 + ((i * 7) % 11) / 13;
      const sx = (((i * 97.3 + Math.sin(t * 0.6 + i) * 22 - t * 22 * d + lean.current * d * 30) % w) + w) % w;
      const sy = (i * 53.9 + t * 40 * d) % h;
      ctx.fillStyle = `rgba(255, 255, 255, ${0.35 + d * 0.5})`;
      ctx.beginPath();
      ctx.arc(sx, sy, d * 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  const hit = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    pointer.current = (x / r.width) * 2 - 1;
    // Drawn last means in front, so the front-most wins
    return [...spots.current].reverse().find((s) => Math.abs(s.x - x) < s.w && Math.abs(s.y - y) < s.h)?.id ?? null;
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Lofi the Yeti beside a snowflake flag on a block of ice, with the crew floating around"
        className={`absolute inset-0 h-full w-full ${named ? 'cursor-pointer' : ''}`}
        onPointerMove={(e) => {
          hovered.current = hit(e);
          setNamed(hovered.current as RosterCharacterId | null);
        }}
        onPointerLeave={() => {
          hovered.current = null;
          pointer.current = 0;
          setNamed(null);
        }}
        onPointerDown={(e) => {
          const id = hit(e);
          if (!id) return;
          cheering.set(id, clock.current);
          setNamed(id);
        }}
      />
      {named && (
        <p className="pointer-events-none absolute left-1/2 top-[62%] z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#071226] px-4 py-1.5 text-sm font-bold text-white md:top-[70%]">
          {getRosterCharacter(named).name}
          <span className="ml-2 font-semibold text-sky-300">{getHeroWeapon(named).name}</span>
        </p>
      )}
    </>
  );
};
