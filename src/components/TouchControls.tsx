import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';

export interface StickDirs {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
}

export type MoveControl = 'stick' | 'arrows';

export type TouchTone = 'sky' | 'emerald' | 'amber' | 'cyan' | 'rose' | 'violet';

export interface TouchButton {
  id: string;
  label: string;
  tone: TouchTone;
  /** Place in the thumb arc: 0 is the big corner button, 7 the farthest. */
  slot: number;
  icon?: React.ReactNode;
  onPress: () => void;
  onRelease?: () => void;
  /** 0..1 ring for charge or ammo; the button lights up at 1. */
  meter?: number;
}

interface TouchControlsProps {
  buttons: TouchButton[];
  onStick: (dirs: StickDirs) => void;
  /** What the moving thumb gets. */
  moveControl: MoveControl;
  /** Large contextual button above the arc, such as Talk or Scan. */
  prompt?: { label: string; onPress: () => void } | null;
  swapHands: boolean;
  /** Below the canvas instead of over it. */
  docked?: boolean;
  /** Which ways the stick matters. */
  axes: 'horizontal' | 'both';
}

/** [distance from edge, distance from bottom, diameter] for each slot. */
const SLOTS: [number, number, number][] = [
  [0, 0, 74], [82, 0, 62], [65, 69, 58], [2, 81, 58],
  [151, 2, 50], [131, 62, 50], [98, 131, 50], [38, 145, 50],
];

const TONES: Record<TouchTone, { edge: string; fill: string; text: string }> = {
  sky: { edge: '#7dd3fc', fill: 'rgba(14,116,185,0.5)', text: '#f0f9ff' },
  emerald: { edge: '#6ee7b7', fill: 'rgba(5,120,85,0.52)', text: '#ecfdf5' },
  amber: { edge: '#fcd34d', fill: 'rgba(150,90,8,0.52)', text: '#fffbeb' },
  cyan: { edge: '#67e8f9', fill: 'rgba(14,116,144,0.52)', text: '#ecfeff' },
  rose: { edge: '#fda4af', fill: 'rgba(159,28,60,0.52)', text: '#fff1f2' },
  violet: { edge: '#d8b4fe', fill: 'rgba(107,40,170,0.52)', text: '#faf5ff' },
};

const buzz = (ms: number) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // Some browsers block vibration until the page is touched
  }
};

const capture = (e: React.PointerEvent<HTMLElement>) => {
  try {
    e.currentTarget.setPointerCapture(e.pointerId);
  } catch {
    // The pointer may already be gone
  }
};

const NO_DIRS: StickDirs = { left: false, right: false, up: false, down: false };

const Stick: React.FC<{ axes: 'horizontal' | 'both'; onStick: (d: StickDirs) => void }> = ({ axes, onStick }) => {
  const knob = useRef<HTMLDivElement | null>(null);
  const owner = useRef<number | null>(null);
  const last = useRef<StickDirs>(NO_DIRS);
  const report = useRef(onStick);
  report.current = onStick;

  const settle = useCallback((dirs: StickDirs, x: number, y: number) => {
    if (knob.current) knob.current.style.transform = `translate3d(${x * 38}px, ${y * 38}px, 0)`;
    const p = last.current;
    if (p.left === dirs.left && p.right === dirs.right && p.up === dirs.up && p.down === dirs.down) return;
    if (dirs.left !== p.left || dirs.right !== p.right) buzz(6);
    last.current = dirs;
    report.current(dirs);
  }, []);

  // A stick that disappears mid-push must not leave the hero running
  useEffect(() => () => report.current(NO_DIRS), []);

  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (owner.current !== e.pointerId) return;
    const r = e.currentTarget.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width * 0.4);
    let y = (e.clientY - r.top - r.height / 2) / (r.height * 0.4);
    const m = Math.hypot(x, y);
    if (m > 1) {
      x /= m;
      y /= m;
    }
    const v = axes === 'both' ? 0.4 : 0.55;
    settle({ left: x < -0.25, right: x > 0.25, up: axes === 'both' && y < -v, down: y > v }, x, y);
  };
  const end = (e: React.PointerEvent<HTMLDivElement>) => {
    if (owner.current !== e.pointerId) return;
    owner.current = null;
    settle(NO_DIRS, 0, 0);
  };

  return (
    <div
      role="application"
      aria-label="Movement stick"
      onPointerDown={(e) => {
        e.preventDefault();
        if (owner.current !== null) return;
        owner.current = e.pointerId;
        capture(e);
        move(e);
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      className="pointer-events-auto relative h-[136px] w-[136px] shrink-0 touch-none rounded-full border-2 border-sky-300/45 bg-[#061224]/55"
    >
      <ChevronLeft className="pointer-events-none absolute left-1.5 top-1/2 h-5 w-5 -translate-y-1/2 text-sky-200/80" />
      <ChevronRight className="pointer-events-none absolute right-1.5 top-1/2 h-5 w-5 -translate-y-1/2 text-sky-200/80" />
      {axes === 'both' && <ChevronUp className="pointer-events-none absolute left-1/2 top-1.5 h-5 w-5 -translate-x-1/2 text-sky-200/80" />}
      <ChevronDown className="pointer-events-none absolute bottom-1.5 left-1/2 h-5 w-5 -translate-x-1/2 text-sky-200/80" />
      <div
        ref={knob}
        className="pointer-events-none absolute left-1/2 top-1/2 -ml-[29px] -mt-[29px] h-[58px] w-[58px] rounded-full border-2 border-sky-200 bg-gradient-to-b from-sky-300/80 to-sky-600/70 shadow-[0_4px_14px_rgba(2,8,23,0.6)]"
      />
    </div>
  );
};

const KEYS = {
  left: { Icon: ChevronLeft, cross: 'left-0 top-[52px] h-[52px] w-[52px]', row: 'left-0 top-0 h-[78px] w-[76px]' },
  right: { Icon: ChevronRight, cross: 'right-0 top-[52px] h-[52px] w-[52px]', row: 'right-0 top-0 h-[78px] w-[76px]' },
  up: { Icon: ChevronUp, cross: 'left-[52px] top-0 h-[52px] w-[52px]', row: '' },
  down: { Icon: ChevronDown, cross: 'left-[52px] bottom-0 h-[52px] w-[52px]', row: 'bottom-0 left-0 h-[46px] w-full' },
} as const;

/** One touch surface, so a thumb can slide from key to key without lifting. */
const Arrows: React.FC<{ axes: 'horizontal' | 'both'; onStick: (d: StickDirs) => void }> = ({ axes, onStick }) => {
  const [dirs, setDirs] = useState<StickDirs>(NO_DIRS);
  const owner = useRef<number | null>(null);
  const last = useRef<StickDirs>(NO_DIRS);
  const report = useRef(onStick);
  report.current = onStick;
  const cross = axes === 'both';

  const settle = (next: StickDirs) => {
    const p = last.current;
    if (p.left === next.left && p.right === next.right && p.up === next.up && p.down === next.down) return;
    if (next.left || next.right || next.up || next.down) buzz(8);
    last.current = next;
    setDirs(next);
    report.current(next);
  };

  // Arrows that disappear mid-press must not leave the hero running
  useEffect(() => () => report.current(NO_DIRS), []);

  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (owner.current !== e.pointerId) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    if (cross) {
      // The corners between two arrows press both
      settle({ left: x < -1 / 6, right: x > 1 / 6, up: y < -1 / 6, down: y > 1 / 6 });
    } else {
      const down = y > 0.13;
      settle({ left: !down && x < 0, right: !down && x >= 0, up: false, down });
    }
  };
  const end = (e: React.PointerEvent<HTMLDivElement>) => {
    if (owner.current !== e.pointerId) return;
    owner.current = null;
    settle(NO_DIRS);
  };

  return (
    <div
      role="application"
      aria-label="Movement arrows"
      onPointerDown={(e) => {
        e.preventDefault();
        if (owner.current !== null) return;
        owner.current = e.pointerId;
        capture(e);
        move(e);
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      className={`pointer-events-auto relative shrink-0 touch-none ${cross ? 'h-[156px] w-[156px]' : 'h-[132px] w-[160px]'}`}
    >
      {(['left', 'right', 'up', 'down'] as const).filter((k) => cross || k !== 'up').map((k) => {
        const { Icon, cross: crossAt, row } = KEYS[k];
        return (
          <span
            key={k}
            data-key={k}
            data-on={dirs[k]}
            className={`pointer-events-none absolute grid place-items-center rounded-2xl border-2 transition-transform duration-75 ${cross ? crossAt : row} ${
              dirs[k]
                ? 'scale-95 border-white bg-sky-400 text-slate-950'
                : 'border-sky-300/60 bg-[#061224]/65 text-sky-100 shadow-[0_3px_10px_rgba(2,8,23,0.5)]'
            }`}
          >
            <Icon className={cross || k === 'down' ? 'h-7 w-7' : 'h-10 w-10'} strokeWidth={2.75} />
          </span>
        );
      })}
    </div>
  );
};

const ArcButton: React.FC<{ button: TouchButton; swap: boolean }> = ({ button, swap }) => {
  const [side, bottom, size] = SLOTS[button.slot];
  const tone = TONES[button.tone];
  const ready = button.meter === undefined || button.meter >= 1;
  const down = useRef(false);
  const release = () => {
    if (!down.current) return;
    down.current = false;
    button.onRelease?.();
  };
  const latest = useRef(release);
  latest.current = release;
  useEffect(() => () => latest.current(), []);

  return (
    <button
      type="button"
      aria-label={button.label}
      onPointerDown={(e) => {
        e.preventDefault();
        capture(e);
        down.current = true;
        buzz(ready ? 12 : 4);
        button.onPress();
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      className="pointer-events-auto absolute flex touch-none flex-col items-center justify-center rounded-full border-2 font-bold leading-none transition-transform duration-75 active:scale-90 active:brightness-150"
      style={{
        [swap ? 'left' : 'right']: side,
        bottom,
        width: size,
        height: size,
        borderColor: ready ? tone.edge : 'rgba(148,163,184,0.45)',
        background: tone.fill,
        color: tone.text,
        opacity: ready ? 1 : 0.78,
        fontSize: size > 60 ? 12 : 10.5,
        boxShadow: button.meter !== undefined && ready ? `0 0 18px ${tone.edge}` : '0 3px 10px rgba(2,8,23,0.5)',
      }}
    >
      {button.meter !== undefined && (
        <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
          <circle
            cx="50" cy="50" r="46" fill="none" stroke={tone.edge} strokeWidth="7" pathLength={100}
            strokeDasharray={`${Math.min(1, button.meter) * 100} 100`}
          />
        </svg>
      )}
      {button.icon}
      <span className="mt-0.5">{button.label}</span>
    </button>
  );
};

/** Thumb stick or arrows on one side, an arc of action buttons on the other. */
export const TouchControls: React.FC<TouchControlsProps> = ({ buttons, onStick, moveControl, prompt, swapHands, docked = false, axes }) => {
  const top = Math.max(...buttons.map((b) => SLOTS[b.slot][1] + SLOTS[b.slot][2]));
  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className={
        docked
          ? 'mobile-game-lock select-none touch-none rounded-2xl border border-sky-500/25 bg-gradient-to-b from-[#0b1a30] to-[#06101e] p-4'
          : 'mobile-game-lock pointer-events-none absolute inset-x-0 bottom-0 z-20 select-none pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(0.9rem,env(safe-area-inset-bottom))]'
      }
    >
      <div className={`flex items-end justify-between ${swapHands ? 'flex-row-reverse' : ''}`}>
        {moveControl === 'arrows' ? <Arrows axes={axes} onStick={onStick} /> : <Stick axes={axes} onStick={onStick} />}
        <div className="relative w-[202px] shrink-0" style={{ height: top }}>
          {buttons.map((b) => <ArcButton key={b.id} button={b} swap={swapHands} />)}
          {prompt && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                buzz(12);
                prompt.onPress();
              }}
              className={`pointer-events-auto absolute flex min-h-[46px] touch-none items-center whitespace-nowrap rounded-full border-2 border-amber-100 bg-amber-300 px-5 text-sm font-bold text-slate-950 shadow-[0_0_20px_rgba(251,191,36,0.55)] active:scale-95 ${swapHands ? 'left-[212px]' : 'right-[212px]'}`}
              style={{ bottom: 12 }}
            >
              {prompt.label}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
