import React from 'react';
import { Check, Lock } from 'lucide-react';
import type { RosterCharacterId } from '../types';
import { HERO_WEAPONS, getHeroWeapon, type HeroWeapon } from '../data/weapons';
import { drawBlade, drawGun } from '../lib/weaponArt';
import { useCanvasLoop } from './useCanvasLoop';

const WeaponPicture: React.FC<{ weapon: HeroWeapon; active: boolean }> = ({ weapon, active }) => {
  const canvasRef = useCanvasLoop((ctx, w, h, t) => {
    ctx.translate(w / 2, h / 2 + (active ? Math.sin(t * 2.4) * 2.5 : 0));
    if (weapon.kind === 'gun') {
      const k = Math.min(w / 78, h / 50);
      ctx.rotate(-0.12);
      ctx.scale(k, k);
      ctx.translate(-7, 3);
      drawGun(ctx, weapon.look, weapon.color);
      return;
    }
    const k = Math.min(w / 100, h / 72);
    ctx.scale(k, k);
    ctx.rotate(1.05);
    const pair = weapon.look === 'daggers' || weapon.look === 'sickles';
    for (const side of pair ? [-1, 1] : [0]) {
      ctx.save();
      ctx.translate(side * 14, pair ? 16 : weapon.look === 'katana' || weapon.look === 'cleaver' || weapon.look === 'rapier' ? 28 : 30);
      drawBlade(ctx, weapon.color, weapon.look);
      ctx.restore();
    }
  });
  return <canvas ref={canvasRef} aria-hidden="true" className="block h-24 w-full" />;
};

const share = (v: number, low: number, high: number): number => Math.max(12, Math.min(100, Math.round(((v - low) / (high - low)) * 100)));

/** How the weapon compares, out of 100. */
function traits(w: HeroWeapon): { label: string; value: number }[] {
  if (w.kind === 'blade') {
    return [
      { label: 'Power', value: share(w.damage, 0.4, 2) },
      { label: 'Speed', value: share(1 / w.tempo, 0.45, 1.5) },
      { label: 'Reach', value: share(w.reach, 0.7, 1.35) },
    ];
  }
  return [
    { label: 'Power', value: share(w.damage * w.count, 0.3, 4.2) },
    { label: 'Speed', value: share(1 / w.cooldown, 0.6, 9) },
    { label: 'Reach', value: share(w.speed * w.life, 200, 1400) },
  ];
}

interface WeaponRackProps {
  heroId: RosterCharacterId;
  heroName: string;
  locked: boolean;
  onChoose: (heroId: RosterCharacterId, weaponId: string) => void;
}

/** The three weapons a hero can carry. */
export const WeaponRack: React.FC<WeaponRackProps> = ({ heroId, heroName, locked, onChoose }) => {
  const chosen = getHeroWeapon(heroId).id;
  return (
    <section aria-label={`${heroName}'s weapons`}>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h5 className="text-base font-bold text-white">Choose a weapon</h5>
        {locked && (
          <span className="inline-flex items-center gap-1 text-xs text-slate-300"><Lock className="h-3 w-3" aria-hidden="true" />Unlock {heroName} first</span>
        )}
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {HERO_WEAPONS[heroId].map((weapon) => {
          const active = weapon.id === chosen;
          return (
            <button
              key={weapon.id}
              type="button"
              aria-pressed={active}
              disabled={locked}
              onClick={() => onChoose(heroId, weapon.id)}
              className={`relative grid grid-cols-[7rem_1fr] items-center gap-3 overflow-hidden rounded-xl border-2 text-left transition-colors sm:flex sm:flex-col sm:items-stretch sm:gap-0 ${
                active ? 'border-sky-300 bg-sky-400/15' : 'border-slate-700 bg-[#0a182b] enabled:hover:border-sky-400/60'
              } ${locked ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
            >
              <span className="block" style={{ background: `radial-gradient(circle at 50% 55%, ${weapon.color}40, transparent 72%)` }}>
                <WeaponPicture weapon={weapon} active={active} />
              </span>
              <span className="block py-2 pr-3 sm:px-3 sm:pb-3 sm:pt-0">
                <span className="flex items-center justify-between gap-2 text-sm font-bold text-white">
                  {weapon.name}
                  {active && <Check className="h-4 w-4 shrink-0 text-sky-300" aria-label="Chosen" />}
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-slate-300">{weapon.blurb}</span>
                <span className="mt-2 block space-y-1">
                  {traits(weapon).map(({ label, value }) => (
                    <span key={label} className="flex items-center gap-2 text-[11px] text-slate-300">
                      <span className="w-9">{label}</span>
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                        <span className="block h-full rounded-full" style={{ width: `${value}%`, background: weapon.color }} />
                      </span>
                    </span>
                  ))}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
