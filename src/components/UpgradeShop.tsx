import React, { useState } from 'react';
import { ChevronsUp, Coins, HeartPulse, Swords } from 'lucide-react';
import { GEAR_MAX, gearCost, readJourney, type GearKind } from '../data/journey';
import { useJourney } from '../lib/journeyContext';
import { soundEngine } from '../lib/sound';

const GEAR: { kind: GearKind; label: string; now: (level: number) => string; Icon: typeof Coins; tone: string }[] = [
  { kind: 'power', label: 'Power', now: (n) => `+${n * 5}% damage`, Icon: Swords, tone: 'text-rose-300' },
  { kind: 'health', label: 'Health', now: (n) => `+${n * 5}% health`, Icon: HeartPulse, tone: 'text-emerald-300' },
  { kind: 'income', label: 'Coins', now: (n) => `+${n * 20}% per run`, Icon: Coins, tone: 'text-amber-300' },
];

/** Permanent upgrades that count in every game. */
export const UpgradeShop: React.FC = () => {
  const { doc, upgrade } = useJourney();
  const [busy, setBusy] = useState(false);
  const [bought, setBought] = useState<{ kind: GearKind; n: number } | null>(null);
  const { gear } = readJourney(doc.journey);
  const buy = async (kind: GearKind) => {
    setBusy(true);
    const ok = await upgrade(kind);
    setBusy(false);
    if (!ok) return;
    soundEngine.playPickup('power');
    setBought((b) => ({ kind, n: (b?.n ?? 0) + 1 }));
  };
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-display text-lg leading-tight text-white">Upgrades</h3>
        <span className="inline-flex items-center gap-1 text-sm font-bold tabular-nums text-amber-300"><Coins className="h-4 w-4" />{doc.coins.toLocaleString()}</span>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {GEAR.map(({ kind, label, now, Icon, tone }) => {
          const level = gear[kind];
          const maxed = level >= GEAR_MAX;
          const cost = gearCost(level);
          const can = !maxed && doc.coins >= cost;
          return (
            <button
              key={kind}
              type="button"
              disabled={!can || busy}
              onClick={() => void buy(kind)}
              aria-label={maxed ? `${label} is fully upgraded` : `Upgrade ${label} to level ${level + 1} for ${cost} coins`}
              className={`flex min-h-[112px] flex-col items-center justify-between rounded-xl px-1.5 py-2 text-center transition-colors ${
                can ? 'cursor-pointer bg-[#15417a] hover:bg-[#1b539a]' : 'bg-[#0d2140]'
              }`}
            >
              <span key={bought?.kind === kind ? bought.n : 0} className={`inline-flex items-center gap-1 text-sm font-bold text-white ${bought?.kind === kind ? 'record-pop' : ''}`}>
                <Icon className={`h-4 w-4 ${tone}`} />{label} {level}
              </span>
              <span className="text-[11px] font-semibold leading-tight text-slate-200">{now(level)}</span>
              <span className={`inline-flex w-full items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-bold tabular-nums ${can ? 'bg-amber-300 text-slate-950' : 'bg-slate-800 text-slate-300'}`}>
                {maxed ? 'Max' : <>{can && <ChevronsUp className="h-3.5 w-3.5" />}{cost.toLocaleString()}</>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
