import React from 'react';
import { CloudUpload, Loader2, X } from 'lucide-react';

/** Offers the online save once a wallet is connected. Never blocks play. */
export const WalletPrompt: React.FC<{
  busy: boolean;
  /** Why the last attempt failed. */
  error: string | null;
  onSign: () => void;
  onDismiss: () => void;
}> = ({ busy, error, onSign, onDismiss }) => (
  <aside
    aria-label="Save online"
    className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md rounded-2xl border border-sky-300/50 bg-[#0d2140] p-4 text-white shadow-[0_18px_44px_rgba(2,8,20,0.6)] md:bottom-6"
  >
    <div className="flex items-start gap-3">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sky-400 text-slate-950">
        <CloudUpload className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="font-display text-lg leading-tight">Save your progress online</h2>
        <p className="mt-1 text-sm text-slate-200">Sign a free message once and your stars, coins and heroes follow this wallet.</p>
      </div>
      <button type="button" onClick={onDismiss} aria-label="Not now" className="-mr-2 -mt-2 grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-300 transition-colors hover:text-white cursor-pointer">
        <X className="h-5 w-5" />
      </button>
    </div>
    {error && !busy && <p role="alert" className="mt-3 rounded-lg bg-rose-950 px-3 py-2 text-sm font-semibold text-rose-100">{error}</p>}
    <button type="button" onClick={onSign} disabled={busy} className="arcade-btn-primary mt-3 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold disabled:opacity-70 cursor-pointer">
      {busy && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
      {busy ? 'Approve it in your wallet' : 'Sign and save online'}
    </button>
  </aside>
);
