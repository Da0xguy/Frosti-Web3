import React, { useRef, useState } from 'react';
import { Play } from 'lucide-react';
import type { CharacterId, YetiColorId } from '../../types';
import { SONGBOOKS, SONG_TOTAL, countSongs, metTheHush, songsBack } from '../../data/songs';
import { useJourney } from '../../lib/journeyContext';
import { drawHush, paintFire, paintLand, paintNotes, paintSky, paintSnowfall, paintSongStars } from '../../lib/nightSky';
import { drawStickmanCharacter } from '../../lib/stickmanRenderer';
import { useCanvasLoop } from '../useCanvasLoop';
import { EndingScene } from '../EndingScene';
import { Reveal } from './motion';

/** The story: a silent sky whose northern lights come back as the bars of a song while the visitor scrolls. */
export const HushScene: React.FC<{ lead: CharacterId; colorway: YetiColorId; onPlay: () => void }> = ({ lead, colorway, onPlay }) => {
  const key = useRef({}).current;
  const woke = useRef(0);
  const { doc } = useJourney();
  const songs = songsBack(doc);
  const total = countSongs(songs);
  const friend = metTheHush(songs);
  const [ending, setEnding] = useState(false);
  const canvasRef = useCanvasLoop((ctx, w, h, t, dt) => {
    const box = canvasRef.current!.getBoundingClientRect();
    const still = dt === 0;
    const goal = still ? 1 : Math.min(1, Math.max(0, (window.innerHeight * 0.62 - box.top) / (window.innerHeight * 0.5)));
    woke.current = still ? 1 : woke.current + (goal - woke.current) * Math.min(1, dt * 3);
    const on = woke.current;
    const ground = h * 0.86;

    const small = w < 760;
    paintSky(ctx, w, h, t, on, 0.85 + (total / SONG_TOTAL) * 0.5);
    // Phones have no room for star pictures beside the words; the list below them says the same
    if (!small) paintSongStars(ctx, { x: w * 0.5, y: h * 0.13, w: w * 0.47, h: h * 0.38 }, songs, t);
    paintLand(ctx, w, h, ground);
    const s = Math.min(3.1, h / 270) * (small ? 0.72 : 1);
    const x = w * (small ? 0.62 : 0.74);
    const fx = x - 62 * s;
    paintFire(ctx, fx, ground, s, t);
    if (friend) drawHush(ctx, fx - (small ? 34 : 58) * s, ground + 4 * s, (small ? 40 : 66) * s, 1, t);
    drawStickmanCharacter(ctx, {
      animKey: key, x, y: ground + 4 * s, facing: -1, pose: 'idle', animTime: t, scale: s, isLofiYeti: true, characterId: lead,
      colorwayId: colorway, hatId: 'hat_none', scarfId: 'scarf_lofi', outfitId: 'outfit_hoodie', hp: 1, maxHp: 1, hideNameplate: true, weapon: 'hero',
    });

    paintNotes(ctx, fx, ground, s, t, on);
    paintSnowfall(ctx, w, h, t);
  });

  return (
    <section className="relative h-[92svh] min-h-[600px] overflow-hidden bg-[#030917] text-white">
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 block h-full w-full" />
      <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,rgba(3,9,23,0.72),rgba(3,9,23,0.1)_62%)] md:bg-[linear-gradient(90deg,rgba(3,9,23,0.82),rgba(3,9,23,0)_62%)]" />
      <div className="relative mx-auto flex h-full max-w-[1200px] flex-col justify-start px-4 pt-14 sm:px-6 md:justify-center md:pt-0">
        <Reveal className="max-w-xl">
          <h2 className="ice-title text-balance font-display text-[clamp(2.5rem,6.4vw,4.9rem)] leading-[0.98]">{friend ? 'The music came back' : 'One night, the music stopped'}</h2>
          <p className="mt-5 max-w-md text-lg font-medium leading-relaxed text-sky-100">
            {friend
              ? 'The Hush only wanted a song of its own. Now it sits by your fire, and every boss you beat still lights another star.'
              : 'A silence called the Hush rolled over the ice and took every song with it. Beat the bosses to win them back and light the sky.'}
          </p>
          <p className="mt-6 text-sm font-bold tabular-nums">{total} of {SONG_TOTAL} songs are home</p>
          <ul className="mt-2 grid max-w-md grid-cols-3 gap-x-5 gap-y-2.5">
            {SONGBOOKS.map((b, i) => (
              <li key={b.game}>
                <span className="text-xs font-semibold text-sky-100">{b.label}<span className="sr-only">: {songs[i].filter(Boolean).length} of 6</span></span>
                <span aria-hidden="true" className="mt-1 flex gap-1">
                  {songs[i].map((back, k) => (
                    <span key={k} className="h-1.5 flex-1 rounded-full" style={{ background: back ? b.color : 'rgba(186,230,253,0.22)' }} />
                  ))}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-7 flex flex-wrap gap-3">
            <button type="button" onClick={onPlay} className="ice-press inline-flex min-h-[54px] items-center gap-2.5 rounded-xl bg-white px-7 text-base font-bold text-[#071226] hover:bg-amber-300 cursor-pointer">
              <Play className="h-4 w-4 fill-current" /> Bring back a song
            </button>
            {friend && (
              <button type="button" onClick={() => setEnding(true)} className="ice-press inline-flex min-h-[54px] items-center rounded-xl border-2 border-white/60 bg-[#071226]/60 px-6 text-base font-bold text-white hover:bg-white hover:text-[#071226] cursor-pointer">Watch the ending</button>
            )}
          </div>
        </Reveal>
      </div>
      {ending && <EndingScene songs={songs} closeLabel="Back" onClose={() => setEnding(false)} />}
    </section>
  );
};
