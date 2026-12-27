import React, { useRef } from 'react';
import { Play } from 'lucide-react';
import type { CharacterId, YetiColorId } from '../../types';
import { hash } from '../../lib/sceneryKit';
import { drawStickmanCharacter } from '../../lib/stickmanRenderer';
import { useCanvasLoop } from '../useCanvasLoop';
import { Reveal } from './motion';

const LIGHTS = ['#34d399', '#22d3ee', '#818cf8', '#e879f9'];

const ridge = (ctx: CanvasRenderingContext2D, w: number, h: number, base: number, rise: number, salt: number, fill: string) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, h);
  const n = 9;
  for (let i = 0; i <= n * 2; i++) {
    const peak = i % 2 ? rise * (0.55 + hash(i, salt) * 0.6) : rise * 0.12 * hash(i, salt);
    ctx.lineTo((i / (n * 2)) * w, base - peak);
  }
  ctx.lineTo(w, h);
  ctx.fill();
};

/** The story: a silent sky whose northern lights come back as the bars of a song while the visitor scrolls. */
export const HushScene: React.FC<{ lead: CharacterId; colorway: YetiColorId; onPlay: () => void }> = ({ lead, colorway, onPlay }) => {
  const key = useRef({}).current;
  const woke = useRef(0);
  const canvasRef = useCanvasLoop((ctx, w, h, t, dt) => {
    const box = canvasRef.current!.getBoundingClientRect();
    const still = dt === 0;
    const goal = still ? 1 : Math.min(1, Math.max(0, (window.innerHeight * 0.62 - box.top) / (window.innerHeight * 0.5)));
    woke.current = still ? 1 : woke.current + (goal - woke.current) * Math.min(1, dt * 3);
    const on = woke.current;
    const ground = h * 0.86;

    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#030917');
    sky.addColorStop(0.6, '#0b2547');
    sky.addColorStop(1, '#1f4a73');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e0f2fe';
    for (let i = 0; i < 130; i++) {
      ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(t * 0.7 + i));
      const r = 0.5 + hash(i, 3) * 1.1;
      ctx.fillRect(hash(i, 1) * w, hash(i, 2) * h * 0.66, r * 1.6, r * 1.6);
    }
    ctx.globalAlpha = 1;

    // Northern lights that behave like a music meter
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const bars = Math.max(26, Math.round(w / 26));
    const bw = w / bars;
    for (let i = 0; i < bars; i++) {
      const f = i / bars;
      const beat = 0.5 + 0.5 * Math.sin(t * (2.1 + (i % 5) * 0.55) + i * 0.9);
      const wave = Math.sin(f * 7 + t * 0.35) * h * 0.05;
      const foot = h * 0.6 + wave;
      const tall = h * (0.05 + on * (0.16 + beat * 0.24) * (0.6 + 0.4 * Math.sin(f * Math.PI)));
      const lit = Math.min(1, Math.max(0, on * 1.6 - Math.abs(f - 0.5)));
      const hex = LIGHTS[Math.min(3, Math.floor(f * 4))];
      const g = ctx.createLinearGradient(0, foot - tall, 0, foot);
      g.addColorStop(0, `${hex}00`);
      g.addColorStop(0.75, hex + Math.round(30 + lit * 150).toString(16).padStart(2, '0'));
      g.addColorStop(1, `${hex}00`);
      ctx.globalAlpha = 0.25 + lit * 0.75;
      ctx.fillStyle = g;
      ctx.fillRect(i * bw + bw * 0.12, foot - tall, bw * 0.76, tall);
      ctx.globalAlpha *= 0.3;
      ctx.fillRect((i - 1) * bw, foot - tall * 1.08, bw * 3, tall * 1.08);
    }
    ctx.restore();

    ridge(ctx, w, h, h * 0.7, h * 0.2, 21, '#12345a');
    ridge(ctx, w, h, h * 0.79, h * 0.15, 33, '#0d2747');
    const snow = ctx.createLinearGradient(0, ground, 0, h);
    snow.addColorStop(0, '#bcd9ef');
    snow.addColorStop(1, '#3e6a93');
    ctx.fillStyle = snow;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, ground + 14);
    ctx.quadraticCurveTo(w * 0.3, ground - 16, w * 0.6, ground + 4);
    ctx.quadraticCurveTo(w * 0.85, ground + 16, w, ground - 6);
    ctx.lineTo(w, h);
    ctx.fill();

    const small = w < 760;
    const s = Math.min(3.1, h / 270) * (small ? 0.72 : 1);
    const x = w * (small ? 0.62 : 0.74);
    const fx = x - 62 * s;
    // Camp fire
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const warm = ctx.createRadialGradient(fx, ground - 14 * s, 4, fx, ground - 14 * s, 150 * s);
    warm.addColorStop(0, `rgba(251,146,60,${0.6 + Math.sin(t * 11) * 0.05})`);
    warm.addColorStop(1, 'rgba(251,146,60,0)');
    ctx.fillStyle = warm;
    ctx.fillRect(fx - 150 * s, ground - 170 * s, 300 * s, 320 * s);
    ctx.restore();
    ctx.strokeStyle = '#5b3a22';
    ctx.lineWidth = 5 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(fx - 15 * s, ground + 2 * s);
    ctx.lineTo(fx + 13 * s, ground - 5 * s);
    ctx.moveTo(fx + 15 * s, ground + 2 * s);
    ctx.lineTo(fx - 13 * s, ground - 5 * s);
    ctx.stroke();
    for (const [size, hex] of [[1, '#f97316'], [0.66, '#fbbf24'], [0.34, '#fff7d6']] as const) {
      const tip = Math.sin(t * 9 + size * 4) * 4 * s;
      const r = 11 * s * size;
      const top = ground - (12 + 30 * size) * s;
      ctx.fillStyle = hex;
      ctx.beginPath();
      ctx.moveTo(fx + tip, top);
      ctx.quadraticCurveTo(fx + r * 1.5, ground - 12 * s, fx, ground - 2 * s);
      ctx.quadraticCurveTo(fx - r * 1.5, ground - 12 * s, fx + tip, top);
      ctx.fill();
    }
    drawStickmanCharacter(ctx, {
      animKey: key, x, y: ground + 4 * s, facing: -1, pose: 'idle', animTime: t, scale: s, isLofiYeti: true, characterId: lead,
      colorwayId: colorway, hatId: 'hat_none', scarfId: 'scarf_lofi', outfitId: 'outfit_hoodie', hp: 1, maxHp: 1, hideNameplate: true, weapon: 'hero',
    });

    // Notes rise from the fire once the sky is awake
    ctx.textAlign = 'center';
    for (let i = 0; i < 7; i++) {
      const life = (t * 0.16 + i / 7) % 1;
      ctx.globalAlpha = on * Math.sin(life * Math.PI) * 0.9;
      ctx.fillStyle = LIGHTS[i % 4];
      ctx.font = `700 ${(12 + (i % 3) * 5) * s * 0.8}px sans-serif`;
      ctx.fillText(i % 2 ? '♪' : '♫', fx + Math.sin(t + i * 2) * 26 * s, ground - (40 + life * 150) * s);
    }
    ctx.fillStyle = '#f0f9ff';
    for (let i = 0; i < 60; i++) {
      const near = 0.3 + hash(i, 7);
      ctx.globalAlpha = 0.25 + near * 0.45;
      ctx.beginPath();
      ctx.arc((((hash(i, 5) * w - t * 26 * near) % w) + w) % w, (hash(i, 6) * h + t * 46 * near) % h, near * 2.3, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  });

  return (
    <section className="relative h-[92svh] min-h-[600px] overflow-hidden bg-[#030917] text-white">
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 block h-full w-full" />
      <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,rgba(3,9,23,0.72),rgba(3,9,23,0.1)_62%)] md:bg-[linear-gradient(90deg,rgba(3,9,23,0.82),rgba(3,9,23,0)_62%)]" />
      <div className="relative mx-auto flex h-full max-w-[1200px] flex-col justify-start px-4 pt-14 sm:px-6 md:justify-center md:pt-0">
        <Reveal className="max-w-xl">
          <h2 className="ice-title text-balance font-display text-[clamp(2.5rem,6.4vw,4.9rem)] leading-[0.98]">One night, the music stopped</h2>
          <p className="mt-5 max-w-md text-lg font-medium leading-relaxed text-sky-100">
            A silence called the Hush rolled over the ice and took every song with it. Race, fly and fight your way through, and each run brings one back.
          </p>
          <button type="button" onClick={onPlay} className="ice-press mt-7 inline-flex min-h-[54px] items-center gap-2.5 rounded-xl bg-white px-7 text-base font-bold text-[#071226] hover:bg-amber-300 cursor-pointer">
            <Play className="h-4 w-4 fill-current" /> Bring back a song
          </button>
        </Reveal>
      </div>
    </section>
  );
};
