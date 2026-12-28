import React, { useEffect, useRef, useState } from 'react';
import { Check, Dices, Loader2, Lock, Pencil, X } from 'lucide-react';
import type { PlayerProgressDoc, RosterCharacterId } from '../types';
import { CHARACTER_ROSTER } from '../data/characterRoster';
import { PLAYABLE_GAME_MODES } from '../data/gameCatalog';
import { toProgressionGameKey } from '../data/levelConfigs';
import {
  BIO_MAX, NAME_MAX, NAME_MIN, PROFILE_COLORS, TITLES, cleanPlayerName, profileColor, profileStats, randomName, titleName, type ProfileDraft,
} from '../data/profile';
import { BADGES, type OwnedBadge } from '../data/badges';
import { HeroPortrait } from './HeroPortrait';

const GAMES = PLAYABLE_GAME_MODES.map((g) => ({ key: toProgressionGameKey(g.id), name: g.name }));

/** The player's card as it looks right now. */
export const PlayerCard: React.FC<{ profile: ProfileDraft; doc: PlayerProgressDoc; badges?: OwnedBadge[] | null }> = ({ profile, doc, badges }) => {
  const minted = BADGES.filter((b) => badges?.some((o) => o.kind === b.id));
  const { levels, stars, streak } = profileStats(doc);
  const game = GAMES.find((g) => g.key === profile.game)?.name;
  return (
    <div className="overflow-hidden rounded-2xl border-2 border-white text-[#071226]" style={{ background: profileColor(profile.color) }}>
      <div className="flex items-end gap-3 px-4 pt-4">
        <div className="h-32 w-28 shrink-0"><HeroPortrait key={profile.picture} characterId={profile.picture} active /></div>
        <div className="min-w-0 flex-1 self-center pb-3">
          <p className="break-words font-display text-2xl leading-tight sm:text-3xl">{profile.name || 'Your name'}</p>
          <p className="mt-1 text-sm font-bold">{titleName(profile.title)}</p>
        </div>
      </div>
      <div className="bg-[#0b1a33] px-4 py-3 text-white">
        {profile.bio && <p className="mb-2 break-words text-sm">{profile.bio}</p>}
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-bold tabular-nums text-sky-100">
          <span>{levels} {levels === 1 ? 'level' : 'levels'}</span>
          <span>{stars} {stars === 1 ? 'star' : 'stars'}</span>
          <span>Best streak {streak}</span>
        </p>
        {game && <p className="mt-1 text-sm text-slate-300">Favourite game: {game}</p>}
        {minted.length > 0 && (
          <ul aria-label="Minted badges" className="mt-3 flex flex-wrap gap-1.5">
            {minted.map((b) => <li key={b.id}><img src={`/badges/${b.id}.jpg`} alt={b.name} title={b.name} width={44} height={44} className="h-11 w-11 rounded-lg border-2 border-amber-300" /></li>)}
          </ul>
        )}
      </div>
    </div>
  );
};

/** The player's card on the home page, or an invitation to make one. */
export const ProfileSection: React.FC<{ doc: PlayerProgressDoc; hero: RosterCharacterId; badges?: OwnedBadge[] | null; onEdit: () => void }> = ({ doc, hero, badges, onEdit }) => {
  const saved = doc.journey?.profile;
  return (
    <section aria-labelledby="player-card" className="ice-grain relative bg-[linear-gradient(#2b2f7a,#1b2a5c)] text-white">
      <div className="mx-auto grid max-w-[1000px] items-center gap-8 px-4 py-14 sm:px-6 sm:py-20 md:grid-cols-2 md:gap-14">
        <div>
          <h2 id="player-card" className="ice-title text-balance font-display text-[clamp(2.2rem,5.5vw,3.8rem)] leading-none">{saved ? `Hey, ${saved.name}` : 'Who’s playing?'}</h2>
          <p className="mt-4 max-w-md text-lg font-medium text-sky-100">
            {saved ? 'This is your player card. Play more to earn new titles for it.' : 'Pick a name, a picture and a colour. Friends see your name when you send a song or a challenge.'}
          </p>
          <button type="button" onClick={onEdit} className="ice-press mt-6 inline-flex min-h-[54px] items-center gap-2.5 rounded-xl bg-white px-7 text-base font-bold text-[#071226] hover:bg-amber-300 cursor-pointer">
            <Pencil className="h-4 w-4" aria-hidden="true" />
            {saved ? 'Edit profile' : 'Make your player card'}
          </button>
        </div>
        <PlayerCard doc={doc} badges={badges} profile={saved ?? { name: '', picture: hero, color: 'sky', title: 'fresh', game: '', bio: '' }} />
      </div>
    </section>
  );
};

const label = 'block text-sm font-bold text-white';
const field = 'mt-1.5 min-h-[48px] w-full rounded-xl border border-slate-500 bg-[#071226] px-3.5 text-base text-white placeholder:text-slate-400 focus:border-sky-300 focus:outline-2 focus:outline-sky-300';

/** The player's card at the top of the Heroes page, which turns into its editor in place. */
export const ProfilePanel: React.FC<{
  doc: PlayerProgressDoc;
  start: { name: string; picture: RosterCharacterId };
  badges?: OwnedBadge[] | null;
  editing: boolean;
  onEdit: () => void;
  onSave: (draft: ProfileDraft) => Promise<boolean>;
  onClose: () => void;
}> = ({ doc, start, badges, editing, onEdit, onSave, onClose }) => {
  const saved = doc.journey?.profile;
  if (editing) return <ProfileEditor doc={doc} badges={badges} start={start} onSave={onSave} onClose={onClose} />;
  return (
    <section aria-labelledby="my-card" className="grid items-center gap-4 rounded-2xl border border-slate-600 bg-[#13305f] p-4 text-white sm:gap-8 sm:p-6 md:grid-cols-[1fr_22rem]">
      <div>
        <h2 id="my-card" className="font-display text-2xl leading-tight sm:text-3xl">{saved ? `Hey, ${saved.name}` : 'Who’s playing?'}</h2>
        <p className="mt-1.5 max-w-md text-base text-sky-100">{saved ? 'This is your player card. Your heroes are below.' : 'Pick a name, a picture and a colour for your player card.'}</p>
        <button type="button" onClick={onEdit} className="arcade-btn-primary mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-xl px-6 text-sm font-bold cursor-pointer">
          <Pencil className="h-4 w-4" aria-hidden="true" />
          {saved ? 'Edit profile' : 'Make your player card'}
        </button>
      </div>
      <PlayerCard doc={doc} badges={badges} profile={saved ?? { name: '', picture: start.picture, color: 'sky', title: 'fresh', game: '', bio: '' }} />
    </section>
  );
};

const ProfileEditor: React.FC<{
  doc: PlayerProgressDoc;
  badges?: OwnedBadge[] | null;
  /** Name and picture to start from when there is no profile yet. */
  start: { name: string; picture: RosterCharacterId };
  /** False when it could not be saved. */
  onSave: (draft: ProfileDraft) => Promise<boolean>;
  onClose: () => void;
}> = ({ doc, badges, start, onSave, onClose }) => {
  const [draft, setDraft] = useState<ProfileDraft>(() => {
    const p = doc.journey?.profile;
    return p
      ? { name: p.name, picture: p.picture, color: p.color, title: p.title, game: p.game, bio: p.bio }
      : { name: cleanPlayerName(start.name), picture: start.picture, color: 'sky', title: 'fresh', game: '', bio: '' };
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const box = useRef<HTMLElement>(null);
  const set = (change: Partial<ProfileDraft>) => {
    setError('');
    setDraft((d) => ({ ...d, ...change }));
  };

  useEffect(() => {
    box.current?.scrollIntoView({ block: 'start' });
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const name = cleanPlayerName(draft.name);
    if (Array.from(name).length < NAME_MIN) {
      setError(`Use at least ${NAME_MIN} letters or numbers for your name.`);
      document.getElementById('profile-name')?.focus();
      return;
    }
    setBusy(true);
    const ok = await onSave({ ...draft, name });
    setBusy(false);
    if (ok) onClose();
    else setError('Your profile was not saved. Check your connection and try again.');
  };

  return (
    <section ref={box} aria-labelledby="profile-title" className="scroll-mt-20 rounded-2xl border-2 border-white bg-[#13305f] text-white">
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="flex items-center justify-between gap-3 px-4 pt-3 sm:px-6 sm:pt-5">
          <h2 id="profile-title" className="font-display text-2xl sm:text-3xl">Your profile</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 grid h-11 w-11 place-items-center rounded-lg hover:bg-white/10 cursor-pointer"><X className="h-5 w-5" /></button>
        </div>
        <div className="grid gap-6 px-4 py-4 sm:px-6 md:grid-cols-[17rem_1fr]">
          <div className="md:sticky md:top-24 md:self-start"><PlayerCard doc={doc} badges={badges} profile={{ ...draft, name: cleanPlayerName(draft.name) }} /></div>
          <div className="min-w-0 space-y-5">
            <div>
              <label htmlFor="profile-name" className={label}>Player name</label>
              <div className="flex gap-2">
                <input
                  id="profile-name"
                  value={draft.name}
                  onChange={(e) => set({ name: e.target.value })}
                  maxLength={NAME_MAX}
                  autoComplete="nickname"
                  spellCheck={false}
                  placeholder="Frosty Yeti"
                  aria-describedby="profile-name-hint"
                  className={field}
                />
                <button type="button" onClick={() => set({ name: randomName() })} aria-label="Suggest a name" title="Suggest a name" className="mt-1.5 grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-slate-500 bg-[#071226] hover:bg-sky-400 hover:text-slate-950 cursor-pointer"><Dices className="h-5 w-5" /></button>
              </div>
              <p id="profile-name-hint" className="mt-1.5 text-sm text-sky-100">Friends see this, so a nickname is best.</p>
            </div>

            <fieldset>
              <legend className={label}>Picture</legend>
              <div className="mt-1.5 grid grid-cols-4 gap-2">
                {CHARACTER_ROSTER.map((c) => (
                  <button key={c.id} type="button" aria-pressed={draft.picture === c.id} aria-label={c.name} title={c.name} onClick={() => set({ picture: c.id })} style={{ background: c.colors.accentHex }} className={`h-16 overflow-hidden rounded-xl border-[3px] cursor-pointer ${draft.picture === c.id ? 'border-white' : 'border-transparent opacity-70 hover:opacity-100'}`}>
                    <HeroPortrait characterId={c.id} />
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className={label}>Card colour</legend>
              <div className="mt-1.5 grid grid-cols-8 gap-1.5 sm:gap-2">
                {PROFILE_COLORS.map((c) => (
                  <button key={c.id} type="button" aria-pressed={draft.color === c.id} aria-label={c.name} title={c.name} onClick={() => set({ color: c.id })} style={{ background: c.hex }} className={`grid h-11 place-items-center rounded-lg border-[3px] text-[#071226] cursor-pointer ${draft.color === c.id ? 'border-white' : 'border-transparent'}`}>
                    {draft.color === c.id && <Check className="h-5 w-5" strokeWidth={3} aria-hidden="true" />}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className={label}>Title</legend>
              <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                {TITLES.map((t) => {
                  const earned = t.earned(doc);
                  const on = draft.title === t.id;
                  return (
                    <button key={t.id} type="button" disabled={!earned} aria-pressed={on} onClick={() => set({ title: t.id })} className={`flex min-h-[52px] items-center gap-2 rounded-xl border px-3 py-2 text-left ${on ? 'border-white bg-sky-400 text-slate-950' : earned ? 'border-slate-500 bg-[#071226] hover:border-sky-300' : 'border-slate-600 bg-[#0f2549] text-slate-300'} ${earned ? 'cursor-pointer' : 'cursor-not-allowed'}`}>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold">{t.name}</span>
                        <span className="block text-xs">{t.how}</span>
                      </span>
                      {on ? <Check className="h-4 w-4 shrink-0" aria-hidden="true" /> : !earned && <Lock className="h-4 w-4 shrink-0" aria-label="Locked" />}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div>
              <label htmlFor="profile-game" className={label}>Favourite game</label>
              <select id="profile-game" value={draft.game} onChange={(e) => set({ game: e.target.value as ProfileDraft['game'] })} className={field}>
                <option value="">Not chosen</option>
                {GAMES.map((g) => <option key={g.key} value={g.key}>{g.name}</option>)}
              </select>
            </div>

            <div>
              <label htmlFor="profile-bio" className={label}>About you</label>
              <textarea id="profile-bio" rows={2} value={draft.bio} maxLength={BIO_MAX} onChange={(e) => set({ bio: e.target.value.replace(/\n/g, ' ') })} placeholder="Here for the bosses and the beats" className={`${field} resize-none py-2.5`} />
              <p className="mt-1 text-right text-sm tabular-nums text-sky-100">{draft.bio.length}/{BIO_MAX}</p>
            </div>
          </div>
        </div>
        <div className="sticky bottom-[calc(54px+env(safe-area-inset-bottom))] rounded-b-2xl border-t border-white/20 bg-[#0d2140] px-4 py-3 sm:px-6 md:bottom-0">
          {error && <p role="alert" className="mb-2 text-sm font-bold text-rose-200">{error}</p>}
          <button type="submit" disabled={busy} className="arcade-btn-primary inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl px-6 text-base font-bold cursor-pointer">
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {busy ? 'Saving' : 'Save profile'}
          </button>
        </div>
      </form>
    </section>
  );
};
