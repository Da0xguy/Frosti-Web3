import React, { useEffect, useMemo, useState } from 'react';
import { Check, Download, Loader2, Play, Plus, Share2, Square, Trash2, X } from 'lucide-react';
import { TAPE_SHELF, readShelf, readTape, tapeTitle, type CueKind } from '../data/tapes';
import { getRosterCharacter } from '../data/characterRoster';
import { PLAYABLE_GAME_MODES } from '../data/gameCatalog';
import { toProgressionGameKey } from '../data/levelConfigs';
import { useJourney } from '../lib/journeyContext';
import { heroInstrument, playTape, recordTape, stopTape, useTapeDeck } from '../lib/tapePlayer';
import { HeroPortrait } from './HeroPortrait';

const CUE_COLOR: Record<CueKind, string> = { coin: '#fbbf24', move: '#38bdf8', strike: '#fb7185', boom: '#a78bfa', power: '#34d399' };
const CUE_NAME: Record<CueKind, string> = { coin: 'Coins', move: 'Moves', strike: 'Hits', boom: 'Blasts', power: 'Power-ups' };

const gameOf = (key: string) => PLAYABLE_GAME_MODES.find((g) => toProgressionGameKey(g.id) === key);

const Reel: React.FC<{ spinning: boolean }> = ({ spinning }) => (
  <svg viewBox="0 0 40 40" className={`h-6 w-6 shrink-0 sm:h-9 sm:w-9 ${spinning ? 'tape-reel' : ''}`} aria-hidden="true">
    <circle cx="20" cy="20" r="18" fill="#f1f8fe" />
    <circle cx="20" cy="20" r="10" fill="#071226" />
    {[0, 60, 120, 180, 240, 300].map((a) => <rect key={a} x="18" y="7.5" width="4" height="6" fill="#071226" transform={`rotate(${a} 20 20)`} />)}
  </svg>
);

/** One run as a cassette: the hero, its name, and every moment that became a note. */
export const FrostTape: React.FC<{ code: string; onRemove?: () => void; demo?: boolean }> = ({ code, onRemove, demo = false }) => {
  const tape = useMemo(() => readTape(code), [code]);
  const deck = useTapeDeck();
  const { doc, saveTape, shareTape } = useJourney();
  const [busy, setBusy] = useState<'keep' | 'file' | null>(null);
  useEffect(() => () => stopTape(code), [code]);
  if (!tape) return null;

  const playing = deck.code === code;
  const kept = readShelf(doc.journey?.tapes).includes(code);
  const title = tapeTitle(code, tape);
  const hero = getRosterCharacter(tape.hero);
  const action = 'inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg bg-white/10 px-3 text-sm font-bold text-white transition-colors hover:bg-white/20 disabled:opacity-60 cursor-pointer';

  const download = async () => {
    setBusy('file');
    try {
      const file = await recordTape(code);
      if (!file) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = `Frosti - ${title}.wav`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    } finally {
      setBusy(null);
    }
  };

  return (
    <article className="overflow-hidden rounded-xl bg-[#0b1a33] text-left text-white" aria-label={`${title}, a song from ${gameOf(tape.game)?.name ?? 'Frosti'}`}>
      <div className="flex items-stretch gap-2 pr-3 text-slate-950 sm:gap-3" style={{ background: hero.colors.accentHex }}>
        <span className="block h-[72px] w-[68px] shrink-0"><HeroPortrait characterId={tape.hero} active={playing} /></span>
        <div className="min-w-0 flex-1 self-center py-2">
          <h3 className="font-display text-base leading-tight sm:text-lg">{title}</h3>
          <p className="truncate text-xs font-bold">{gameOf(tape.game)?.name}{/^\d+$/.test(tape.level) ? `, level ${tape.level}` : ''} · {heroInstrument(tape.hero)}</p>
        </div>
        <div className="flex items-center gap-1.5 self-center rounded-full bg-[#071226] p-1">
          <Reel spinning={playing} /><Reel spinning={playing} />
        </div>
      </div>

      <div className="grid h-16 grid-cols-[repeat(32,minmax(0,1fr))] gap-px px-3 py-2" aria-hidden="true">
        {tape.notes.map((n, i) => (
          <span key={i} className={`relative rounded-sm ${playing && deck.step === i ? 'bg-white/30' : i % 8 === 0 ? 'bg-white/10' : 'bg-white/[0.04]'}`}>
            {n && <span className="absolute inset-x-0 h-2 rounded-sm" style={{ bottom: `${n.height * 20 + 2}%`, background: CUE_COLOR[n.kind] }} />}
          </span>
        ))}
      </div>

      <div className="flex items-center gap-2 px-3 pb-3">
        <button
          type="button"
          onClick={() => (playing ? stopTape() : playTape(code))}
          className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-white px-3 text-sm font-bold text-slate-950 transition-colors hover:bg-sky-200 whitespace-nowrap cursor-pointer"
        >
          {playing ? <Square className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
          {playing ? 'Stop' : 'Play'}
        </button>
        {onRemove ? (
          <button type="button" onClick={onRemove} aria-label={`Remove ${title}`} className={action}><Trash2 className="h-4 w-4" /></button>
        ) : !demo && (
          <button
            type="button"
            disabled={kept || busy === 'keep'}
            onClick={() => {
              setBusy('keep');
              void saveTape(code, true).finally(() => setBusy(null));
            }}
            className={action}
          >
            {kept ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}{kept ? 'Kept' : 'Keep'}
          </button>
        )}
        <button type="button" onClick={() => shareTape(code)} aria-label="Share this song" className={action}><Share2 className="h-4 w-4" /></button>
        <button type="button" onClick={() => void download()} disabled={busy === 'file'} aria-label="Download this song" className={action}>
          {busy === 'file' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
        </button>
      </div>
    </article>
  );
};

/** Plays before the visitor has a song of their own. */
const DEMO = 'glacierRun2d~7~lofi_yeti~1~2s0~a-bfaafc-ak-bagh-u-bfacf-kab-gau';

/** The player's kept songs on the landing page, or one to try. */
export const TapeShelf: React.FC<{ onPlay: () => void }> = ({ onPlay }) => {
  const { doc, saveTape } = useJourney();
  const shelf = readShelf(doc.journey?.tapes);
  return (
    <section aria-label="Frost Tapes" className="bg-[#fcd34d] text-slate-950">
      <div className="mx-auto grid max-w-[1200px] items-center gap-8 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
        <div>
          <h2 className="text-balance font-display text-3xl sm:text-4xl">You play. It writes a song.</h2>
          <p className="mt-3 max-w-md text-base font-medium">Every run in every game becomes a lofi track. Your coins, moves and hits are the notes, and your hero picks the instrument.</p>
          <ul className="mt-5 flex flex-wrap gap-2">
            {(Object.keys(CUE_NAME) as CueKind[]).map((k) => (
              <li key={k} className="inline-flex items-center gap-2 rounded-md bg-[#0b1a33] px-2.5 py-1.5 text-xs font-bold text-white">
                <span className="h-2 w-4 rounded-sm" style={{ background: CUE_COLOR[k] }} />{CUE_NAME[k]}
              </li>
            ))}
          </ul>
          <button type="button" onClick={onPlay} className="mt-6 inline-flex min-h-[52px] items-center gap-2.5 rounded-xl bg-[#071226] px-7 text-base font-bold text-white transition-colors hover:bg-white hover:text-slate-950 cursor-pointer">
            <Play className="h-4 w-4 fill-current" />
            {shelf.length ? 'Make another' : 'Make your first song'}
          </button>
          {shelf.length > 0 && <p className="mt-3 text-sm font-bold tabular-nums">{shelf.length} of {TAPE_SHELF} tapes kept{shelf.length === TAPE_SHELF ? '. A new one replaces the oldest.' : ''}</p>}
        </div>
        {shelf.length ? (
          <ul className={`grid gap-4 ${shelf.length > 1 ? 'sm:grid-cols-2' : ''}`}>
            {shelf.map((code) => <li key={code} className="min-w-0"><FrostTape code={code} onRemove={() => void saveTape(code, false)} /></li>)}
          </ul>
        ) : <FrostTape code={DEMO} demo />}
      </div>
    </section>
  );
};

/** What a friend sees when they open a shared song. */
export const SharedTape: React.FC<{ code: string; from: string; onPlay: () => void; onClose: () => void }> = ({ code, from, onPlay, onClose }) => {
  const tape = readTape(code);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);
  if (!tape) return null;
  const game = gameOf(tape.game)?.name ?? 'Frosti';
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="shared-tape" className="fixed inset-0 z-[60] flex overflow-y-auto bg-[#040b16]/85 p-4">
      <div className="relative m-auto w-full max-w-md space-y-4 rounded-2xl bg-[#fcd34d] p-5 text-slate-950">
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-lg hover:bg-black/10 cursor-pointer"><X className="h-5 w-5" /></button>
        <div className="pr-10">
          <h2 id="shared-tape" className="text-balance font-display text-2xl leading-tight">{from} made this song by playing {game}</h2>
          <p className="mt-2 text-sm font-bold tabular-nums">{tape.score.toLocaleString()} points. Each bar is something that happened in the run.</p>
        </div>
        <FrostTape code={code} />
        <button type="button" onClick={onPlay} className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#071226] px-6 text-base font-bold text-white transition-colors hover:bg-white hover:text-slate-950 cursor-pointer">
          Make your own in {game}
        </button>
      </div>
    </div>
  );
};
