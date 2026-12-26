import React from 'react';
import { Check, CloudOff, HardDrive, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import type { SaveSyncStatus } from '../types';

interface SaveStatusBadgeProps {
  status: SaveSyncStatus;
  onRetry?: () => void;
  className?: string;
}

export const SaveStatusBadge: React.FC<SaveStatusBadgeProps> = ({
  status,
  onRetry,
  className = '',
}) => {
  if (status === 'saving') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 text-[10px] font-bold text-sky-200 whitespace-nowrap ${className}`}
      >
        <Loader2 className="h-3 w-3 animate-spin text-sky-300" />
        Saving...
      </span>
    );
  }
  if (status === 'saved') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-200 whitespace-nowrap ${className}`}
      >
        <Check className="h-3 w-3 text-emerald-300" />
        Saved online
      </span>
    );
  }
  if (status === 'offline') {
    return (
      <button
        type="button"
        onClick={onRetry}
        className={`inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/15 px-2.5 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-500/25 whitespace-nowrap cursor-pointer ${className}`}
      >
        <CloudOff className="h-3 w-3 text-amber-300" />
        Offline, will sync
      </button>
    );
  }
  if (status === 'unsigned') {
    return (
      <button
        type="button"
        onClick={onRetry}
        className={`inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/15 px-2.5 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-500/25 whitespace-nowrap cursor-pointer ${className}`}
      >
        <RefreshCw className="h-3 w-3 text-amber-300" />
        This device only. Sync
      </button>
    );
  }
  if (status === 'guest') {
    return (
      <button
        type="button"
        onClick={onRetry}
        disabled={!onRetry}
        className={`inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/15 px-2.5 py-1 text-[10px] font-bold text-amber-200 enabled:hover:bg-amber-500/25 whitespace-nowrap enabled:cursor-pointer ${className}`}
      >
        <HardDrive className="h-3 w-3 text-amber-300" />
        {onRetry ? 'Not online yet. Try again' : 'Not online yet'}
      </button>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-1 text-[10px] font-bold text-cyan-200 whitespace-nowrap ${className}`}
    >
      <ShieldCheck className="h-3 w-3 text-cyan-300" />
      Cloud ready
    </span>
  );
};
