import React, { useEffect, useState } from 'react';
import { Bug, X } from 'lucide-react';
import { npcDebugStore, type NpcDebugSnapshot } from '../lib/npcManager';

/**
 * Collapsible debug toggle showing live NPC counts, pooling, LOD breakdown,
 * AI state histogram, crowd count, and AI update time (ms).
 * Uses solid rgba surfaces (zero backdrop-filter over WebGL).
 */
export const NpcDebugOverlay: React.FC<{ className?: string; compact?: boolean }> = ({
  className = '',
  compact = false,
}) => {
  const [open, setOpen] = useState(() => npcDebugStore.isOpen());
  const [snap, setSnap] = useState<NpcDebugSnapshot>(() => npcDebugStore.getSnapshot());

  useEffect(() => {
    let lastEmit = 0;
    return npcDebugStore.subscribe(() => {
      setOpen(npcDebugStore.isOpen());
      const now = performance.now();
      if (now - lastEmit > 160 || !npcDebugStore.isOpen()) {
        lastEmit = now;
        setSnap(npcDebugStore.getSnapshot());
      }
    });
  }, []);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => npcDebugStore.setOpen(true)}
        className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-500/70 bg-slate-950/90 ${
          compact ? 'h-9 px-2' : 'px-2.5 py-1.5'
        } text-[11px] font-bold tracking-wide text-slate-100 hover:border-cyan-400 hover:text-cyan-200 cursor-pointer ${className}`}
        title="Show NPC & AI Debug Metrics"
        aria-label="Toggle NPC debug overlay"
      >
        <Bug className="h-3.5 w-3.5 text-cyan-300" />
        {!compact && <span>NPC Debug</span>}
      </button>
    );
  }

  const stateEntries = Object.entries(snap.states).filter(([, n]) => n > 0);

  return (
    <div
      className={`pointer-events-auto w-60 rounded-xl border border-cyan-400/50 bg-slate-950/95 p-3 text-slate-100 shadow-xl ${className}`}
    >
      <div className="mb-2 flex items-center justify-between border-b border-slate-700/80 pb-1.5">
        <div className="flex items-center gap-1.5">
          <Bug className="h-3.5 w-3.5 text-cyan-300" />
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-cyan-200">
            NPC / AI Debug
          </span>
        </div>
        <button
          type="button"
          onClick={() => npcDebugStore.setOpen(false)}
          className="rounded p-0.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          aria-label="Close NPC Debug"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-1.5 text-[11px]">
        <div className="flex justify-between">
          <span className="text-slate-300">Scene</span>
          <span className="font-bold text-white">{snap.scene}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-300">AI Step Time</span>
          <span className="font-mono font-bold text-emerald-300">
            {snap.updateMs.toFixed(2)} ms
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-900 p-1.5 text-center">
          <div>
            <div className="text-[9px] uppercase text-slate-400">Total</div>
            <div className="font-mono font-bold text-white">{snap.total}</div>
          </div>
          <div>
            <div className="text-[9px] uppercase text-slate-400">Active</div>
            <div className="font-mono font-bold text-sky-300">{snap.active}</div>
          </div>
          <div>
            <div className="text-[9px] uppercase text-slate-400">Pooled</div>
            <div className="font-mono font-bold text-amber-300">{snap.pooled}</div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-1 text-[10px]">
          <div className="rounded bg-slate-900/90 px-2 py-1 flex justify-between">
            <span className="text-slate-300">Crowd</span>
            <span className="font-mono font-bold text-white">{snap.crowdCount}</span>
          </div>
          <div className="rounded bg-slate-900/90 px-2 py-1 flex justify-between">
            <span className="text-slate-300">Ambient</span>
            <span className="font-mono font-bold text-white">{snap.ambientCount}</span>
          </div>
        </div>
        <div className="rounded bg-slate-900/90 px-2 py-1 text-[10px] flex justify-between">
          <span className="text-slate-300">LOD (N / M / F)</span>
          <span className="font-mono font-bold text-cyan-200">
            {snap.nearCount} / {snap.midCount} / {snap.farCount}
          </span>
        </div>
        <div className="pt-1">
          <div className="mb-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">
            States
          </div>
          {stateEntries.length === 0 ? (
            <div className="text-[10px] text-slate-400">No active NPC states</div>
          ) : (
            <div className="flex flex-wrap gap-1">
              {stateEntries.map(([stateName, count]) => (
                <span
                  key={stateName}
                  className="rounded border border-slate-600/70 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-100"
                >
                  {stateName}:{count}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
