import React, { useRef } from 'react';
import type { RosterCharacterId, YetiColorId } from '../../types';
import { drawShip, drawSpaceCoin, drawWingman } from '../../games/starPilotArt';
import { useCanvasLoop } from '../useCanvasLoop';
import { Reveal } from './motion';

const INK = '#0b1a33';

/** One wall of the ice canyon, as [across, down] steps from the top corner. */
const WALL = [[0.98, 0], [0.86, 0.13], [0.9, 0.24], [0.66, 0.36], [0.7, 0.5], [0.44, 0.6], [0.5, 0.74], [0.3, 0.84], [0.34, 1.02]];

/** Scrolling flies the player's hero out of the canyon, crew and coins behind. */
export const FlightScene: React.FC<{ lead: RosterCharacterId; colorway: YetiColorId }> = ({ lead, colorway }) => {
  const eased = useRef<number | null>(null);
  const canvasRef = useCanvasLoop((ctx, w, h, t, dt) => {
    const r = ctx.canvas.getBoundingClientRect();
    const p = dt === 0 ? 0.5 : Math.min(1, Math.max(0, (window.innerHeight - r.top) / (window.innerHeight + r.height)));
    eased.current = eased.current === null ? p : eased.current + (p - eased.current) * Math.min(1, dt * 7);
    const k = eased.current;
    const small = w < 760;

    for (const side of [-1, 1]) {
      const reach = w * (small ? 0.24 : 0.3) * (1.15 - k * 0.45);
      const x = (n: number) => (side < 0 ? n * reach : w - n * reach);
      const wall = new Path2D();
      wall.moveTo(x(-0.2), -10);
      for (const [a, b] of WALL) wall.lineTo(x(a * (side < 0 ? 1 : 0.86)), b * h);
      wall.lineTo(x(-0.2), h + 10);
      wall.closePath();
      ctx.fillStyle = '#8fd0ea';
      ctx.fill(wall);
      ctx.save();
      ctx.clip(wall);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * 0.9;
        ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.4)' : 'rgba(47,125,176,0.28)';
        ctx.beginPath();
        ctx.moveTo(x(a), 0);
        ctx.lineTo(x(a + 0.06), 0);
        ctx.lineTo(x(a + 0.03), h * (0.35 + ((i * 5) % 7) / 10));
        ctx.fill();
      }
      ctx.restore();
      ctx.lineJoin = 'round';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.stroke(wall);
      // Snow along the lip
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 9;
      ctx.beginPath();
      for (const [a, b] of WALL) ctx.lineTo(x(a * (side < 0 ? 1 : 0.86) - 0.035), b * h);
      ctx.stroke();
    }

    // Snow bank that runs into the next section
    for (const [lift, c] of [[0, '#e6f5fd'], [26, '#3a6fc4']] as const) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(-10, h + 2);
      for (let x = -10; x <= w + 20; x += 20) ctx.lineTo(x, h - 58 + lift + Math.sin(x * 0.008 + 1) * 16 + Math.sin(x * 0.021) * 6);
      ctx.lineTo(w + 20, h + 2);
      ctx.fill();
    }

    const go = (k - 0.12) / 0.72;
    const at = (q: number): [number, number] => [w * (-0.12 + q * 1.2), h * (0.78 - q * 0.62) + Math.sin(q * 7) * h * 0.05];
    const size = Math.min(w / 620, h / 420) * (small ? 1.15 : 1) * (0.75 + Math.max(0, Math.min(1, go)) * 0.6);
    for (let i = 1; i <= 9; i++) {
      const q = 0.1 + i * 0.095;
      if (q < go + 0.05) continue;
      const [x, y] = at(q);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(size * 1.05, size * 1.05);
      drawSpaceCoin(ctx, 0, 0, t + i * 0.2);
      ctx.restore();
    }
    for (const [lag, off, c] of [[0.13, 34, '#f43f5e'], [0.17, -30, '#fbbf24'], [0.24, 10, '#34d399']] as const) {
      const [x, y] = at(go - lag);
      ctx.save();
      ctx.translate(x, y + off * size + Math.sin(t * 3 + lag * 40) * 5);
      ctx.rotate(-0.3);
      ctx.scale(size * 1.3, size * 1.3);
      drawWingman(ctx, 0, 0, t + lag, c);
      ctx.restore();
    }
    const [sx, sy] = at(go);
    ctx.save();
    ctx.translate(sx, sy + Math.sin(t * 2) * 5);
    ctx.rotate(-0.24);
    ctx.scale(size * 1.4, size * 1.4);
    drawShip(ctx, { name: '', characterId: lead, colorwayId: colorway, hatId: 'hat_none', scarfId: 'scarf_lofi', outfitId: 'outfit_hoodie' }, {
      x: 0, y: 0, tilt: Math.cos(t * 1.1) * 0.25, roll: 0, t, color: '#38bdf8', boost: true, flash: false, hurt: false,
    });
    ctx.restore();
  });

  return (
    <section aria-label="What Frosti is" className="ice-grain relative overflow-hidden bg-[linear-gradient(#d6effb,#8cc3ec_55%,#3a6fc4)]">
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
      <div className="relative mx-auto flex min-h-[112svh] max-w-[1200px] items-end px-4 pb-16 pt-[58svh] sm:px-6 lg:items-center lg:pb-0 lg:pt-0">
        <Reveal tilt={-3} className="w-full max-w-md lg:mt-[34svh]">
          <div className="ice-card rounded-2xl bg-[#1c4680]/90 p-6 text-white sm:p-8">
            <h2 className="text-balance font-display text-3xl leading-tight sm:text-4xl">Press play. That’s it.</h2>
            <p className="mt-3 text-base font-medium leading-relaxed">No install, no account and no wallet needed. Pick a game and you’re in it within seconds.</p>
            <dl className="mt-6 grid grid-cols-3 gap-3 border-t border-white/40 pt-5">
              {[['6', 'games'], ['180', 'levels'], ['36', 'boss fights']].map(([n, l]) => (
                <div key={l} className="flex flex-col-reverse">
                  <dt className="text-sm font-semibold text-sky-100">{l}</dt>
                  <dd className="font-display text-4xl sm:text-5xl">{n}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Reveal>
      </div>
    </section>
  );
};
