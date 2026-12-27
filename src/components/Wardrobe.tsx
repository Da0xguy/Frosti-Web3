import React, { useState } from 'react';
import { Check, Gem, Lock, Wallet } from 'lucide-react';
import type { CharacterId, CosmeticSlot, CustomCharacterColors, YetiColorId, YetiObject } from '../types';
import { COSMETICS_CATALOG } from '../data/moveContracts';
import { drawStickmanCharacter } from '../lib/stickmanRenderer';
import { useCanvasLoop } from './useCanvasLoop';
import { HeroPreview } from './HeroPreview';

type Item = (typeof COSMETICS_CATALOG)[number];
type Outfit = Record<CosmeticSlot, string>;

const SLOTS: { id: CosmeticSlot; label: string }[] = [
  { id: 'hat', label: 'Hats' },
  { id: 'scarf', label: 'Scarves' },
  { id: 'outfit', label: 'Clothes' },
  { id: 'trail', label: 'Trails' },
];

/** How tall a slice of the hero each picture shows, and how far down it the feet are. */
const FRAME: Record<CosmeticSlot, { units: number; feet: number; x: number }> = {
  hat: { units: 76, feet: 150, x: 0.5 },
  scarf: { units: 62, feet: 116, x: 0.5 },
  outfit: { units: 88, feet: 106, x: 0.5 },
  trail: { units: 150, feet: 138, x: 0.68 },
};

interface LookProps {
  characterId: CharacterId;
  colorwayId: YetiColorId;
  customColors?: CustomCharacterColors;
}

const ItemPicture: React.FC<LookProps & { slot: CosmeticSlot; wearing: Outfit }> = ({ slot, wearing, ...hero }) => {
  const canvasRef = useCanvasLoop((ctx, w, h, t) => {
    const frame = FRAME[slot];
    const scale = h / frame.units;
    drawStickmanCharacter(ctx, {
      ...hero,
      x: w * frame.x,
      y: frame.feet * scale,
      scale,
      facing: 1,
      pose: slot === 'trail' ? 'run' : 'idle',
      animTime: t,
      isLofiYeti: true,
      hatId: wearing.hat,
      scarfId: wearing.scarf,
      outfitId: wearing.outfit,
      trailId: wearing.trail,
      hp: 1,
      maxHp: 1,
      hideNameplate: true,
    });
  });
  return <canvas ref={canvasRef} aria-hidden="true" className="block h-28 w-full" />;
};

interface WardrobeProps extends LookProps {
  yeti: YetiObject | null;
  walletAddress?: string;
  onConnectWallet: () => void;
  busy: boolean;
  onKeep: (item: Item, owned: boolean) => void;
}

/** Every accessory as a picture on the player's own hero, with a big preview before wearing or buying it. */
export const Wardrobe: React.FC<WardrobeProps> = ({ yeti, walletAddress, onConnectWallet, busy, onKeep, ...hero }) => {
  const [slot, setSlot] = useState<CosmeticSlot>('hat');
  const [tryOn, setTryOn] = useState<Partial<Outfit>>({});
  const worn: Outfit = {
    hat: yeti?.equipped.hat || 'hat_goggles',
    scarf: yeti?.equipped.scarf || 'scarf_lofi',
    outfit: yeti?.equipped.outfit || 'outfit_hoodie',
    trail: yeti?.equipped.trail || 'trail_powder',
  };
  const shown: Outfit = { ...worn, ...tryOn };
  const items = COSMETICS_CATALOG.filter((c) => c.slot === slot);
  const item = items.find((c) => c.id === shown[slot]) ?? items[0];
  const owns = (c: Item) => c.costGems === 0 || Boolean(yeti?.unlockedCosmetics.includes(c.id));
  const owned = owns(item);
  const wearing = worn[slot] === item.id;
  const short = yeti ? item.costGems - yeti.frostGems : 0;
  const keep = 'inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 text-base font-bold transition-colors sm:w-auto';

  return (
    <section className="rounded-2xl border border-slate-800 bg-[#0D1C30] p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display text-2xl text-white">Clothes and accessories</h3>
        {yeti && (
          <span className="inline-flex items-center gap-1.5 text-base font-bold tabular-nums text-cyan-200">
            <Gem className="h-4 w-4" aria-hidden="true" />
            {yeti.frostGems} gems
          </span>
        )}
      </div>
      <p className="mt-1 text-sm text-slate-300">Tap anything to try it on.</p>

      <div className="mt-4 grid gap-4 lg:grid-cols-[0.85fr_1.15fr]">
        <div className="lg:self-start">
        <HeroPreview
          {...hero}
          hatId={shown.hat}
          scarfId={shown.scarf}
          outfitId={shown.outfit}
          trailId={shown.trail}
          heightClass="h-64 lg:h-[21.5rem]"
          demo={{ move: slot === 'trail' ? 'run' : 'idle', key: `${slot}:${shown[slot]}` }}
        />
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#071426] p-1" role="group" aria-label="Kind of accessory">
            {SLOTS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={slot === id}
                onClick={() => setSlot(id)}
                className={`min-h-[44px] rounded-lg text-sm font-bold transition-colors cursor-pointer ${slot === id ? 'bg-sky-400 text-slate-950' : 'text-slate-200 hover:bg-white/10'}`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1 sm:grid sm:grid-cols-4 sm:overflow-visible">
            {items.map((c) => {
              const active = c.id === item.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTryOn((v) => ({ ...v, [slot]: c.id }))}
                  className={`w-32 shrink-0 snap-start overflow-hidden rounded-xl border-2 text-left transition-colors sm:w-auto cursor-pointer ${active ? 'border-sky-300' : 'border-slate-700 hover:border-sky-400/60'}`}
                >
                  <span className="block" style={{ background: `linear-gradient(165deg, ${c.colorHex}66, #0d2140 78%)` }}>
                    <ItemPicture {...hero} slot={slot} wearing={{ ...worn, [slot]: c.id }} />
                  </span>
                  <span className="block bg-[#091627] px-2.5 py-2">
                    <span className="block truncate text-xs font-bold text-white">{c.name}</span>
                    <span className="mt-0.5 flex items-center gap-1 text-xs text-slate-300">
                      {worn[slot] === c.id
                        ? <><Check className="h-3 w-3 text-emerald-300" aria-hidden="true" />Wearing</>
                        : owns(c) ? 'Yours' : <><Lock className="h-3 w-3" aria-hidden="true" />{c.costGems} gems</>}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-auto flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#071426] p-4">
            <div className="min-w-0 flex-1 basis-56">
              <p className="text-lg font-bold text-white">{item.name}</p>
              <p className="text-sm text-slate-300">{item.description}</p>
            </div>
            {!walletAddress && !wearing ? (
              <button type="button" onClick={onConnectWallet} className={`${keep} bg-sky-400 text-slate-950 hover:bg-white cursor-pointer`}>
                <Wallet className="h-4 w-4" aria-hidden="true" />
                Connect wallet to wear it
              </button>
            ) : !yeti && !wearing ? (
              <p className="text-sm font-bold text-amber-200">Name your hero to wear it</p>
            ) : (
              <button
                type="button"
                disabled={busy || wearing || (!owned && short > 0)}
                onClick={() => onKeep(item, owned)}
                className={`${keep} ${wearing ? 'bg-emerald-500/15 text-emerald-200' : 'bg-sky-400 text-slate-950 enabled:hover:bg-white enabled:cursor-pointer disabled:bg-slate-700 disabled:text-slate-200'}`}
              >
                {wearing ? <><Check className="h-4 w-4" aria-hidden="true" />Wearing it</>
                  : owned ? 'Wear it'
                    : short > 0 ? `${short} more gems needed` : <><Gem className="h-4 w-4" aria-hidden="true" />Get it for {item.costGems} gems</>}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
