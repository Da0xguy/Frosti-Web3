import React, { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import { CHARACTER_ROSTER, getRosterCharacter, toRosterCharacterId } from '../data/characterRoster';
import { SONGBOOKS, SONG_TOTAL, countSongs, markEndingSeen } from '../data/songs';
import { useJourney } from '../lib/journeyContext';
import { drawHush, paintFire, paintLand, paintNotes, paintSky, paintSnowfall, paintSongStars } from '../lib/nightSky';
import { soundEngine } from '../lib/sound';
import { drawStickmanCharacter, type StickmanPose } from '../lib/stickmanRenderer';
import { useCanvasLoop } from './useCanvasLoop';

const LINES: [number, string][] = [
  [0.4, 'One song was left, and you had it.'],
  [4, 'The Hush came for it. Up close, it was not angry.'],
  [7.6, 'It took every song because it had never had one of its own.'],
  [11, 'So you played it one.'],
  [15.4, 'The ice heard it too, and everyone came to listen.'],
  [20, ''],
];
const END = 20;
/** Where the crew stands around the fire: across, up the slope, size. */
const SPOTS: [number, number, number][] = [[-104, -26, 0.82], [104, -26, 0.82], [-36, -32, 0.78], [38, -32, 0.78], [-150, 4, 1], [138, 4, 1], [190, -2, 0.92]];

const cl = (v: number): number => Math.min(1, Math.max(0, v));
const ease = (v: number): number => cl(v) ** 2 * (3 - 2 * cl(v));

/** How the story ends: the Hush gets a song of its own, and the whole crew comes to hear it. */
export const EndingScene: React.FC<{ songs: boolean[][]; closeLabel: string; onClose: () => void }> = ({ songs, closeLabel, onClose }) => {
  const { hero } = useJourney();
  const lead = toRosterCharacterId(hero.characterId);
  const crew = useRef(CHARACTER_ROSTER.filter((c) => c.id !== lead).map((c) => ({ id: c.id, key: {} }))).current;
  const leadKey = useRef({}).current;
  const clock = useRef(0);
  const tick = useRef(0);
  const [line, setLine] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const total = countSongs(songs);
  const all = total === SONG_TOTAL;
  const ended = line === LINES.length - 1;

  useEffect(() => {
    markEndingSeen(all);
    const back = document.activeElement as HTMLElement | null;
    boxRef.current?.focus();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) clock.current = END;
    // The level's own music is still being put away as this opens
    const start = window.setTimeout(() => {
      soundEngine.hushSong();
      soundEngine.startMusic('alpine_dawn', 'calm');
    }, 250);
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Tab') return;
      e.stopPropagation();
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (clock.current >= END) closeRef.current();
      else clock.current = END;
    };
    window.addEventListener('keydown', key, true);
    return () => {
      window.clearTimeout(start);
      window.removeEventListener('keydown', key, true);
      soundEngine.stopMusic();
      back?.focus?.();
    };
  }, [all]);

  const canvasRef = useCanvasLoop((ctx, w, h, t) => {
    // Real time, so the words and music keep pace on slow devices
    const now = performance.now();
    const T = (clock.current += tick.current ? Math.min(0.3, (now - tick.current) / 1000) : 0);
    tick.current = now;
    let at = -1;
    LINES.forEach(([from], i) => { if (T >= from) at = i; });
    if (at !== line) setLine(at);
    const wake = ease((T - 11.4) / 6);
    soundEngine.setSong(T < 11 ? 0.03 : cl((T - 11) / 6.5));

    const ground = h * 0.74;
    const s = Math.min(h / 330, w / 480);
    const cx = w / 2;
    paintSky(ctx, w, h, t, wake, 1.15);
    const calm = ease((T - 11.6) / 3);
    paintSongStars(ctx, { x: w * 0.06, y: h * 0.1, w: w * 0.88, h: h * 0.3 }, songs, t, Math.ceil(cl((T - 15.5) / 4) * total));
    // At first it stands behind the mountains, taller than all of them
    const rise = ease((T - 3.6) / 3);
    const big = Math.min(h * 0.66, w * 0.95);
    if (calm < 0.5) drawHush(ctx, cx + w * 0.17, h * 0.82 + (1 - rise) * h * 0.75, big * (1 - calm * 0.9), calm, t);
    paintLand(ctx, w, h, ground);

    const place = (id: typeof lead, key: object, x: number, y: number, size: number, facing: 1 | -1, pose: StickmanPose, phase = 0, colorwayId = getRosterCharacter(id).defaultColorway) =>
      drawStickmanCharacter(ctx, {
        animKey: key, x, y, facing, pose, animTime: t + phase, runPhase: t * 9 + phase, scale: size, isLofiYeti: true, characterId: id, colorwayId,
        hatId: 'hat_none', scarfId: 'scarf_lofi', outfitId: 'outfit_hoodie', hp: 1, maxHp: 1, hideNameplate: true,
      });
    const member = (i: number) => {
      const spot = SPOTS[i];
      const c = crew[i];
      if (!spot || !c) return;
      const go = ease((T - 14.6 - i * 0.28) / 2.4);
      if (go <= 0) return;
      const side = spot[0] < 0 ? -1 : 1;
      const x = cx + spot[0] * s + side * (1 - go) * (w * 0.5 + 60 * s);
      const hop = go >= 1 ? Math.abs(Math.sin(t * 4.6 + i * 0.7)) * 7 * s : 0;
      const pose: StickmanPose = go < 1 ? 'run' : i % 3 === 0 ? 'wave' : i % 3 === 1 ? 'victory' : 'idle';
      place(c.id, c.key, x, ground + spot[1] * s - hop, s * spot[2], side < 0 ? 1 : -1, pose, i);
    };
    for (let i = 0; i < 4; i++) member(i);
    paintFire(ctx, cx, ground, s, t);
    const walk = cl(T / 3);
    const hx = cx - 64 * s - (1 - walk) * (w * 0.5);
    place(lead, leadKey, hx, ground + 4 * s, s, 1, walk < 1 ? 'run' : T > 18 ? 'victory' : T > 11 && T < 14 ? 'wave' : 'idle', 0, hero.colorwayId);
    if (calm >= 0.5) {
      const k = ease((calm - 0.5) * 2);
      const size = (big * 0.35) * (1 - k) + 74 * s * k;
      drawHush(ctx, cx + (w * 0.17) * (1 - k) + 62 * s * k, ground + 4 * s - (1 - k) * h * 0.12, size, calm, t);
    }
    for (let i = 4; i < 7; i++) member(i);
    paintNotes(ctx, cx, ground, s, t, cl((T - 11) / 1.5));
    // The song crosses the fire to the Hush
    if (T > 11 && T < 13.6) for (let i = 0; i < 9; i++) {
      const p = cl((T - 11 - i * 0.13) / 1.2);
      if (p <= 0 || p >= 1) continue;
      ctx.fillStyle = SONGBOOKS[i % 6].color;
      ctx.font = `700 ${22 * s}px sans-serif`;
      ctx.fillText(i % 2 ? '♪' : '♫', hx + (cx + w * 0.17 - hx) * p, ground - 80 * s - Math.sin(p * Math.PI) * h * 0.2);
    }
    if (all && T > END - 1) for (let i = 0; i < 5; i++) {
      const p = (t * 0.55 + i * 0.21) % 1;
      const turn = Math.floor(t * 0.55 + i * 0.21);
      const bx = w * (0.12 + ((i * 0.37 + turn * 0.23) % 0.76));
      const by = h * (0.12 + ((i * 0.13 + turn * 0.11) % 0.24));
      ctx.globalAlpha = 1 - p;
      ctx.fillStyle = SONGBOOKS[(i + turn) % 6].color;
      for (let k = 0; k < 18; k++) {
        const r = (1 - (1 - p) ** 3) * h * 0.13;
        ctx.beginPath();
        ctx.arc(bx + Math.cos(k * 0.349) * r, by + Math.sin(k * 0.349) * r + p * p * 26, 3.2 * (1 - p) + 0.6, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    paintSnowfall(ctx, w, h, t);
    const dark = 1 - cl(T / 1.2);
    if (dark > 0) {
      ctx.fillStyle = `rgba(3,9,23,${dark})`;
      ctx.fillRect(0, 0, w, h);
    }
  });

  const button = 'inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-xl px-5 text-base font-bold cursor-pointer';
  return (
    <div ref={boxRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label="The ending" className="fixed inset-0 z-[80] overflow-hidden bg-[#030917] text-white outline-none">
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 block h-full w-full" />
      <div aria-hidden="true" className={`absolute inset-x-0 top-0 bg-black transition-[height] duration-700 ${ended ? 'h-0' : 'h-[7%]'}`} />
      {ended ? (
        <div className="absolute inset-x-0 bottom-0 bg-[linear-gradient(rgba(3,9,23,0),rgba(3,9,23,0.88)_38%)] px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-10">
          <div className="mx-auto flex max-w-[1100px] flex-col items-center gap-3 text-center sm:flex-row sm:justify-between sm:text-left">
            <div>
              <h2 className="text-balance font-display text-3xl leading-tight sm:text-4xl">{all ? 'Every song is home' : 'The music is back'}</h2>
              <p className="mt-1 text-sm font-semibold text-sky-100 sm:text-base">
                {all ? 'All 36 songs are playing again. Thank you for bringing them back.' : `${total} of ${SONG_TOTAL} songs are home. Each boss you beat lights another star.`}
              </p>
            </div>
            <div className="flex shrink-0 gap-2.5">
              <button type="button" onClick={() => { clock.current = 0; }} className={`${button} border border-white/40 bg-[#071226]/80 hover:bg-white hover:text-[#071226]`}>
                <RotateCcw className="h-4 w-4" /> Again
              </button>
              <button type="button" onClick={onClose} className={`${button} bg-white text-[#071226] hover:bg-amber-300`}>
                <Play className="h-4 w-4 fill-current" /> {closeLabel}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="absolute inset-x-0 bottom-0 flex min-h-[15%] items-center justify-center bg-black px-20 py-2">
          <p key={line} aria-live="polite" className="animate-[opening-in_0.6s_ease-out] text-balance text-center text-base font-semibold sm:text-xl">{LINES[line]?.[1]}</p>
          <button type="button" onClick={() => { clock.current = END; }} className="absolute right-2 top-1/2 min-h-[44px] -translate-y-1/2 rounded-lg px-3 text-sm font-bold text-sky-100 hover:bg-white/15 cursor-pointer">Skip</button>
        </div>
      )}
    </div>
  );
};
