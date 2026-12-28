import { graphicsChoice, setGraphics } from '../lib/cinema';
import { TOUCH_PREFS_CHANGED, notePrefsChanged } from '../lib/prefsSync';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  RotateCw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { MoveControl } from './TouchControls';

const PREFS_STORAGE_KEY = 'yeti_mobile_play_prefs_v1';
const PREFS_SYNC_EVENT = TOUCH_PREFS_CHANGED;

export type TouchControlsMode = 'auto' | 'on' | 'off';

export interface MobilePlayPrefs {
  touchControls: TouchControlsMode;
  moveControl: MoveControl;
  requireLandscape: boolean;
  swapHands: boolean;
  autoFire: boolean;
}

const DEFAULT_PREFS: MobilePlayPrefs = {
  touchControls: 'auto',
  moveControl: 'stick',
  requireLandscape: true,
  swapHands: false,
  autoFire: false,
};

function readStoredPrefs(): MobilePlayPrefs {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<MobilePlayPrefs>;
    return {
      touchControls:
        parsed.touchControls === 'on' || parsed.touchControls === 'off'
          ? parsed.touchControls
          : 'auto',
      moveControl: parsed.moveControl === 'arrows' ? 'arrows' : 'stick',
      requireLandscape:
        typeof parsed.requireLandscape === 'boolean' ? parsed.requireLandscape : true,
      swapHands: typeof parsed.swapHands === 'boolean' ? parsed.swapHands : false,
      autoFire: typeof parsed.autoFire === 'boolean' ? parsed.autoFire : false,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function useMobileViewportPrefs() {
  const [viewport, setViewport] = useState<{ w: number; h: number; coarse: boolean }>(() => {
    if (typeof window === 'undefined') return { w: 1200, h: 800, coarse: false };
    return {
      w: window.innerWidth,
      h: window.innerHeight,
      coarse: window.matchMedia?.('(pointer: coarse)').matches ?? false,
    };
  });

  const [prefs, setPrefs] = useState<MobilePlayPrefs>(readStoredPrefs);
  const prefsRef = React.useRef<MobilePlayPrefs>(prefs);
  prefsRef.current = prefs;

  useEffect(() => {
    const updateVp = () => {
      setViewport({
        w: window.innerWidth,
        h: window.innerHeight,
        coarse: window.matchMedia?.('(pointer: coarse)').matches ?? false,
      });
    };
    const onPrefsSync = () => {
      const latest = readStoredPrefs();
      prefsRef.current = latest;
      setPrefs(latest);
    };
    const mq = window.matchMedia?.('(pointer: coarse)');
    window.addEventListener('resize', updateVp);
    window.addEventListener('orientationchange', updateVp);
    window.addEventListener(PREFS_SYNC_EVENT, onPrefsSync);
    mq?.addEventListener?.('change', updateVp);
    return () => {
      window.removeEventListener('resize', updateVp);
      window.removeEventListener('orientationchange', updateVp);
      window.removeEventListener(PREFS_SYNC_EVENT, onPrefsSync);
      mq?.removeEventListener?.('change', updateVp);
    };
  }, []);

  const updatePrefs = useCallback(
    (updater: Partial<MobilePlayPrefs> | ((prev: MobilePlayPrefs) => MobilePlayPrefs)) => {
      const prev = prefsRef.current;
      const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
      prefsRef.current = next;
      setPrefs(next);
      try {
        window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
        notePrefsChanged();
      } catch {
        // Ignore storage unavailability
      }
      queueMicrotask(() => {
        try {
          window.dispatchEvent(new CustomEvent(PREFS_SYNC_EVENT));
        } catch {
          // Ignore dispatch errors in restricted environments
        }
      });
    },
    []
  );

  const isPortrait = viewport.h > viewport.w;
  const isLandscapeMobile = viewport.w > viewport.h && viewport.h <= 560;
  const isMobileDevice = viewport.coarse || viewport.w < 768 || isLandscapeMobile;
  const showTouchControls =
    prefs.touchControls === 'on' || (prefs.touchControls === 'auto' && isMobileDevice);

  return {
    viewport,
    isPortrait,
    isLandscapeMobile,
    isMobileDevice,
    showTouchControls,
    prefs,
    updatePrefs,
  };
}

export async function requestLandscapeOrientation(el: HTMLElement | null): Promise<void> {
  if (el && document.fullscreenEnabled && !document.fullscreenElement) {
    try {
      await el.requestFullscreen();
    } catch {
      // Fullscreen may be restricted in embedded views
    }
  }
  if (typeof screen !== 'undefined' && screen.orientation) {
    try {
      const orient = screen.orientation as ScreenOrientation & {
        lock?: (orientation: string) => Promise<void>;
      };
      if (typeof orient.lock === 'function') {
        await orient.lock('landscape');
      }
    } catch {
      // Orientation lock unsupported on iOS Safari or desktop browsers
    }
  }
}

interface SwitchRowProps {
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
  stateLabels?: [string, string];
}

const SwitchRow: React.FC<SwitchRowProps> = ({
  label,
  description,
  checked,
  onToggle,
  stateLabels = ['Off', 'On'],
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={onToggle}
    className="flex w-full min-h-[48px] items-center justify-between gap-3 rounded-xl border border-slate-700/80 bg-slate-900/90 px-3.5 py-2.5 text-left transition-colors hover:border-sky-400/60 focus-visible:outline-2 focus-visible:outline-sky-400 cursor-pointer"
  >
    <div className="min-w-0">
      <span className="block text-xs font-bold text-white">{label}</span>
      <span className="block text-[11px] text-slate-400">{description}</span>
    </div>
    <div className="flex items-center gap-2 shrink-0">
      <span
        className={`text-[11px] font-bold tabular-nums ${
          checked ? 'text-sky-300' : 'text-slate-400'
        }`}
      >
        {checked ? stateLabels[1] : stateLabels[0]}
      </span>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-6 w-11 items-center rounded-full border transition-colors ${
          checked
            ? 'border-sky-300 bg-sky-400'
            : 'border-slate-600 bg-slate-800'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-1'
          }`}
        />
      </span>
    </div>
  </button>
);

/** Joystick or arrow buttons, each shown as it looks in the game. */
const MoveControlPicker: React.FC<{ value: MoveControl; onChange: (value: MoveControl) => void }> = ({ value, onChange }) => (
  <fieldset className="rounded-xl border border-slate-700/80 bg-slate-900/90 p-3.5">
    <legend className="sr-only">Movement control</legend>
    <span aria-hidden="true" className="block text-xs font-bold text-white">Movement</span>
    <span className="block text-[11px] text-slate-400">What your thumb uses to move on a touch screen</span>
    <div className="mt-2.5 grid grid-cols-2 gap-2">
      {([['stick', 'Joystick'], ['arrows', 'Arrows']] as const).map(([id, label]) => (
        <label
          key={id}
          className={`flex min-h-[92px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 text-sm font-bold transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-sky-300 ${
            value === id ? 'border-sky-300 bg-sky-500/20 text-white' : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-sky-400/60'
          }`}
        >
          <input type="radio" name="move-control" className="sr-only" checked={value === id} onChange={() => onChange(id)} />
          {id === 'stick' ? (
            <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-full border-2 border-sky-300/60">
              <span className="h-5 w-5 translate-x-1 rounded-full bg-sky-300" />
            </span>
          ) : (
            <span aria-hidden="true" className="flex h-10 items-center gap-1">
              <span className="grid h-9 w-9 place-items-center rounded-lg border-2 border-sky-300/60"><ChevronLeft className="h-5 w-5" /></span>
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-sky-300 text-slate-950"><ChevronRight className="h-5 w-5" /></span>
            </span>
          )}
          {label}
        </label>
      ))}
    </div>
  </fieldset>
);

/** Lets a player insist on the full look, or drop it for speed. */
const GraphicsPicker: React.FC = () => {
  const [value, setValue] = useState(graphicsChoice);
  return (
    <fieldset className="rounded-xl border border-slate-700/80 bg-slate-900/90 p-3.5">
      <legend className="sr-only">Graphics</legend>
      <span aria-hidden="true" className="block text-xs font-bold text-white">Graphics</span>
      <span className="block text-[11px] text-slate-400">Pick Light if a game stutters</span>
      <div className="mt-2.5 grid grid-cols-3 gap-2">
        {([['auto', 'Auto'], ['full', 'Full'], ['light', 'Light']] as const).map(([id, label]) => (
          <label
            key={id}
            className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl border-2 text-sm font-bold transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-sky-300 ${
              value === id ? 'border-sky-300 bg-sky-500/20 text-white' : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-sky-400/60'
            }`}
          >
            <input type="radio" name="graphics" className="sr-only" checked={value === id} onChange={() => { setValue(id); setGraphics(id); }} />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
};

interface MobileRotatePromptProps {
  gameName: string;
  prefs: MobilePlayPrefs;
  showTouchControls: boolean;
  muted: boolean;
  onUpdatePrefs: (
    updater: Partial<MobilePlayPrefs> | ((prev: MobilePlayPrefs) => MobilePlayPrefs)
  ) => void;
  onToggleMute: () => void;
  onRotateNow: () => void;
  onReturnMenu: () => void;
}

export const MobileRotateOverlay: React.FC<MobileRotatePromptProps> = ({
  gameName,
  prefs,
  showTouchControls,
  muted,
  onUpdatePrefs,
  onToggleMute,
  onRotateNow,
  onReturnMenu,
}) => {
  const [showQuickToggles, setShowQuickToggles] = useState(false);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040B16]/96 backdrop-blur-md p-[max(1rem,env(safe-area-inset-top))] overflow-y-auto mobile-game-lock"
      role="dialog"
      aria-modal="true"
      aria-label="Rotate your phone to play"
    >
      <div className="w-full max-w-sm rounded-2xl border border-sky-400/40 bg-[#081322] p-5 text-center shadow-[0_24px_60px_rgba(2,8,20,0.9)] space-y-4">
        <div className="mx-auto flex h-20 w-24 items-center justify-center rounded-2xl border border-sky-400/30 bg-slate-900/90">
          <div className="rotate-phone-anim flex h-12 w-7 flex-col items-center justify-between rounded-md border-2 border-sky-300 bg-sky-500/20 py-1 shadow-[0_0_16px_rgba(56,189,248,0.35)]">
            <span className="h-0.5 w-2.5 rounded-full bg-sky-300/80" />
            <RotateCw className="h-3.5 w-3.5 text-sky-200" />
            <span className="h-1 w-1 rounded-full bg-sky-300" />
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-sky-300">{gameName}</p>
          <h3 className="font-display text-2xl text-white text-balance leading-tight">
            Rotate your phone to play
          </h3>
          <p className="text-xs text-slate-300 leading-relaxed">
            Game paused. Turn your device sideways for full widescreen play and touch controls.
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onRotateNow}
            className="arcade-btn-primary inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold whitespace-nowrap cursor-pointer"
          >
            <Maximize2 className="h-4 w-4" />
            Rotate &amp; Fullscreen
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onUpdatePrefs({ requireLandscape: false })}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-200 hover:border-sky-400 hover:text-white whitespace-nowrap cursor-pointer"
            >
              Play Vertical
            </button>
            <button
              type="button"
              onClick={() => setShowQuickToggles((prev) => !prev)}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold whitespace-nowrap cursor-pointer ${
                showQuickToggles
                  ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                  : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-400'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Toggles
            </button>
          </div>
        </div>

        {showQuickToggles && (
          <div className="space-y-2 border-t border-slate-800 pt-3 text-left">
            <SwitchRow
              label="Touch Controls"
              description="On-screen thumb pad and action buttons"
              checked={showTouchControls}
              onToggle={() =>
                onUpdatePrefs({ touchControls: showTouchControls ? 'off' : 'on' })
              }
            />
            <MoveControlPicker value={prefs.moveControl} onChange={(moveControl) => onUpdatePrefs({ moveControl })} />
            <GraphicsPicker />
            <SwitchRow
              label="Swap Sides"
              description="Move thumb pad to right and actions to left"
              checked={prefs.swapHands}
              onToggle={() => onUpdatePrefs((p) => ({ ...p, swapHands: !p.swapHands }))}
              stateLabels={['Left Pad', 'Right Pad']}
            />
            <SwitchRow
              label="Auto-Fire Assist"
              description="Continuously attack or blast in action modes"
              checked={prefs.autoFire}
              onToggle={() => onUpdatePrefs((p) => ({ ...p, autoFire: !p.autoFire }))}
            />
            <SwitchRow
              label="Sound Effects"
              description="Arcade hits, throws, and pickup audio"
              checked={!muted}
              onToggle={onToggleMute}
            />
          </div>
        )}

        <button
          type="button"
          onClick={onReturnMenu}
          className="text-xs font-semibold text-slate-400 hover:text-white underline underline-offset-4 cursor-pointer"
        >
          Back to levels
        </button>
      </div>
    </div>
  );
};

interface MobileTogglesDrawerProps {
  open: boolean;
  onClose: () => void;
  prefs: MobilePlayPrefs;
  showTouchControls: boolean;
  muted: boolean;
  isFullscreen: boolean;
  onUpdatePrefs: (
    updater: Partial<MobilePlayPrefs> | ((prev: MobilePlayPrefs) => MobilePlayPrefs)
  ) => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
}

export const MobileTogglesDrawer: React.FC<MobileTogglesDrawerProps> = ({
  open,
  onClose,
  prefs,
  showTouchControls,
  muted,
  isFullscreen,
  onUpdatePrefs,
  onToggleMute,
  onToggleFullscreen,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#040B16]/82 backdrop-blur-sm p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-sky-400/30 bg-[#081322] p-4 sm:p-5 shadow-2xl space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-2.5">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-sky-400" />
            <h3 className="font-display text-lg text-white">Controls</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close toggles"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-400 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2 max-h-[min(68vh,calc(100dvh-12.5rem))] overflow-y-auto pr-0.5">
          <SwitchRow
            label="Touch Pad"
            description="Show on-screen movement and action buttons"
            checked={showTouchControls}
            onToggle={() =>
              onUpdatePrefs({ touchControls: showTouchControls ? 'off' : 'on' })
            }
          />
          <MoveControlPicker value={prefs.moveControl} onChange={(moveControl) => onUpdatePrefs({ moveControl })} />
          <GraphicsPicker />
          <SwitchRow
            label="Sideways Rotate Prompt"
            description="Remind to rotate phone sideways when launched vertically"
            checked={prefs.requireLandscape}
            onToggle={() =>
              onUpdatePrefs((p) => ({ ...p, requireLandscape: !p.requireLandscape }))
            }
          />
          <SwitchRow
            label="Swap Sides"
            description="Flip movement pad and action buttons left/right"
            checked={prefs.swapHands}
            onToggle={() => onUpdatePrefs((p) => ({ ...p, swapHands: !p.swapHands }))}
            stateLabels={['Left Pad', 'Right Pad']}
          />
          <SwitchRow
            label="Auto-Fire Assist"
            description="Automatically throw, blast, or attack for mobile comfort"
            checked={prefs.autoFire}
            onToggle={() => onUpdatePrefs((p) => ({ ...p, autoFire: !p.autoFire }))}
          />
          <SwitchRow
            label="Sound Effects"
            description="Toggle arcade SFX and audio cues"
            checked={!muted}
            onToggle={onToggleMute}
          />
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="flex w-full min-h-[48px] items-center justify-between gap-3 rounded-xl border border-slate-700/80 bg-slate-900/90 px-3.5 py-2.5 text-left transition-colors hover:border-sky-400/60 cursor-pointer"
          >
            <div>
              <span className="block text-xs font-bold text-white">
                {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Mode'}
              </span>
              <span className="block text-[11px] text-slate-400">
                Expand game viewport across the entire screen
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-300 shrink-0">
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              {isFullscreen ? 'Exit' : 'Expand'}
            </span>
          </button>
        </div>

        <div className="pt-1 flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={onToggleMute}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 text-slate-200 hover:border-sky-400 cursor-pointer"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            {muted ? 'Unmute' : 'Mute'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="arcade-btn-primary inline-flex min-h-[42px] items-center justify-center rounded-xl px-5 font-bold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
