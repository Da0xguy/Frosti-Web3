import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { SONG_PARTS, soundEngine } from '../lib/sound';

const HUES = ['#34d399', '#22d3ee', '#a5b4fc', '#f0abfc'];

const TAUGHT_KEY = 'frosti_song_hint';

/** Four bars that wake up as the song returns, with a word whenever one comes or goes. */
export const SongMeter: React.FC = () => {
  const parts = useSyncExternalStore(soundEngine.onSong, () => soundEngine.songParts);
  const before = useRef(parts);
  const [news, setNews] = useState<{ text: string; good: boolean; id: number } | null>(null);

  // Explained once per device, on the first level played
  const [hint, setHint] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem(TAUGHT_KEY)) return;
    } catch {
      return;
    }
    setHint(true);
    const timer = window.setTimeout(() => {
      setHint(false);
      try {
        localStorage.setItem(TAUGHT_KEY, '1');
      } catch {
        // Storage is blocked, so the hint may show again
      }
    }, 8000);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const was = before.current;
    before.current = parts;
    // A fresh level goes quiet without comment
    if (parts === was || parts === 0 && was > 1) return;
    const good = parts > was;
    const name = SONG_PARTS[good ? parts - 1 : parts];
    setNews({ good, id: Date.now(), text: good ? (parts === SONG_PARTS.length ? 'The whole song is back!' : `${name} back`) : `${name} lost` });
    const timer = window.setTimeout(() => setNews(null), 1900);
    return () => window.clearTimeout(timer);
  }, [parts]);

  return (
    <div className="flex items-center gap-2 rounded-lg bg-[#061224]/80 px-2.5 py-1.5" role="status">
      <span className="flex h-6 items-end gap-1" role="img" aria-label={`Song: ${parts} of ${SONG_PARTS.length} parts back`}>
        {HUES.map((hex, i) => (
          <span
            key={hex}
            className={`song-bar w-2 rounded-sm ${i < parts ? 'is-on' : ''}`}
            style={{ background: i < parts ? hex : '#94a3b8', animationDelay: `${i * -0.23}s` }}
          />
        ))}
      </span>
      {hint && !news && <span className="max-w-[15rem] text-sm font-bold leading-tight text-white sm:max-w-none">Coins and hits bring the music back. Getting hurt costs you some.</span>}
      {news && <span key={news.id} className={`record-pop whitespace-nowrap text-sm font-bold ${news.good ? 'text-white' : 'text-rose-300'}`}>{news.text}</span>}
    </div>
  );
};
