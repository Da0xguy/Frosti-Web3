import React from 'react';
import { Wallet, X } from 'lucide-react';

/** Reminds guests to connect. Never shown once a wallet is connected, and never blocks play. */
export const WalletPrompt: React.FC<{
  /** Why the last attempt failed. */
  error: string | null;
  onAccept: () => void;
  onDismiss: () => void;
}> = ({ error, onAccept, onDismiss }) => {
  return (
    <aside
      aria-label="Wallet reminder"
      className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md rounded-2xl border border-sky-300/50 bg-[#0d2140] p-4 text-white shadow-[0_18px_44px_rgba(2,8,20,0.6)] md:bottom-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sky-400 text-slate-950">
          <Wallet className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg leading-tight">Don’t lose your progress</h2>
          <p className="mt-1 text-sm text-slate-200">Only this browser can open your save. Connect a wallet and sign once to open it anywhere. It’s free.</p>
        </div>
        <button type="button" onClick={onDismiss} aria-label="Not now" className="-mr-2 -mt-2 grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-300 transition-colors hover:text-white cursor-pointer">
          <X className="h-5 w-5" />
        </button>
      </div>
      {error && <p role="alert" className="mt-3 rounded-lg bg-rose-950 px-3 py-2 text-sm font-semibold text-rose-100">{error}</p>}
      <button type="button" onClick={onAccept} className="arcade-btn-primary mt-3 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold cursor-pointer">
        Connect wallet
      </button>
    </aside>
  );
};