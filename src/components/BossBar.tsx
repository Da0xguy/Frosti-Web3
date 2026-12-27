import React from 'react';

interface BossBarProps {
  name: string;
  hp: number;
  maxHp: number;
  phases: number;
  accentHex: string;
}

/** Wide health bar with a notch where each new phase starts; a pale trail shows what the last hits took. */
export const BossBar: React.FC<BossBarProps> = ({ name, hp, maxHp, phases, accentHex }) => {
  const left = Math.max(0, Math.min(100, (hp / Math.max(1, maxHp)) * 100));
  return (
    <div className="pointer-events-none mx-auto w-[min(56%,560px)]" role="img" aria-label={`${name}: ${Math.round(left)}% health left`}>
      <p className="truncate text-center font-display text-base leading-tight text-white [text-shadow:0_2px_6px_#030814] sm:text-xl">{name}</p>
      <div className="relative mt-1 h-3 overflow-hidden rounded-sm border-2 border-[#030814] bg-[#1c2333] sm:h-4">
        <div className="absolute inset-y-0 left-0 bg-white/80 transition-[width] delay-200 duration-500" style={{ width: `${left}%` }} />
        <div className="absolute inset-y-0 left-0" style={{ width: `${left}%`, background: accentHex }} />
        {Array.from({ length: Math.max(0, phases - 1) }, (_, i) => (
          <span key={i} className="absolute inset-y-0 w-0.5 bg-[#030814]" style={{ left: `${((i + 1) / phases) * 100}%` }} />
        ))}
      </div>
    </div>
  );
};

/** Tells the player that their finishing move will end it. */
export const FinishPrompt: React.FC<{ name: string; touch: boolean }> = ({ name, touch }) => (
  <div className="pointer-events-none absolute inset-x-0 top-[42%] z-20 text-center" role="status">
    <p className="font-display text-3xl text-white motion-safe:animate-pulse [text-shadow:0_3px_0_#030814,0_0_18px_#f43f5e] sm:text-5xl">Finish it!</p>
    <p className="mt-1 text-sm font-bold text-amber-200 [text-shadow:0_2px_4px_#030814] sm:text-lg">
      {touch ? 'Tap Finish' : <>Press <kbd className="rounded border-2 border-amber-200 bg-[#030814] px-2">L</kbd></>} for {name}
    </p>
  </div>
);
