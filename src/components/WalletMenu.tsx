import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, CloudUpload, Copy, Loader2, LogOut, RefreshCw, Wallet } from 'lucide-react';

const short = (address: string): string => `${address.slice(0, 6)}…${address.slice(-4)}`;

interface WalletMenuProps {
  address: string;
  /** Every account the wallet shared, this one included. */
  accounts: string[];
  onSwitch: (address: string) => void;
  onDisconnect: () => void;
  /** Set until this device has signed in and shares the wallet's save. */
  onSync?: () => void;
  syncing?: boolean;
  /** Set once the player has a hero to keep on Sui. */
  onSaveToSui?: () => void;
}

/** The connected wallet in the header, with a disconnect button that fits every screen. */
export const WalletMenu: React.FC<WalletMenuProps> = ({ address, accounts, onSwitch, onDisconnect, onSync, syncing = false, onSaveToSui }) => {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard is blocked; the address is still readable in the menu
    }
  };

  const row = 'flex min-h-[48px] w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-bold transition-colors cursor-pointer';

  return (
    <div ref={box} className="relative flex items-center gap-2">
      {onSync && (
        <button
          type="button"
          disabled={syncing}
          onClick={onSync}
          title="Sign once, for free, to use the same progress on every device"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-300 px-3 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-200 disabled:opacity-70 whitespace-nowrap cursor-pointer"
        >
          {syncing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
          {syncing ? 'Syncing' : 'Sync'}
        </button>
      )}
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Wallet ${short(address)}`}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-sky-300/50 bg-[#0d2140] px-3 text-sm font-bold tabular-nums text-white transition-colors hover:border-sky-300 whitespace-nowrap cursor-pointer"
      >
        <Wallet className="h-4 w-4 text-sky-300" aria-hidden="true" />
        <span className={onSync ? 'hidden sm:inline' : undefined}>{short(address)}</span>
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-[min(280px,calc(100vw-24px))] rounded-xl border border-sky-300/30 bg-[#0a1a33] p-2 shadow-[0_18px_40px_rgba(2,8,20,0.7)]">
          {accounts.length > 1 && accounts.map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => {
                if (a !== address) onSwitch(a);
                setOpen(false);
              }}
              className={`${row} tabular-nums ${a === address ? 'text-white' : 'text-slate-300 hover:bg-white/10'}`}
            >
              <span className="flex-1">{short(a)}</span>
              {a === address && <Check className="h-4 w-4 text-sky-300" aria-label="In use" />}
            </button>
          ))}
          <button type="button" onClick={() => void copy()} className={`${row} text-slate-100 hover:bg-white/10`}>
            {copied ? <Check className="h-4 w-4 text-emerald-300" aria-hidden="true" /> : <Copy className="h-4 w-4 text-sky-300" aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy address'}
          </button>
          {onSaveToSui && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onSaveToSui();
              }}
              className={`${row} text-slate-100 hover:bg-white/10`}
            >
              <CloudUpload className="h-4 w-4 text-sky-300" aria-hidden="true" />
              Save hero to Sui
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onDisconnect();
            }}
            className={`${row} text-rose-300 hover:bg-rose-500/15`}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Disconnect wallet
          </button>
        </div>
      )}
    </div>
  );
};
