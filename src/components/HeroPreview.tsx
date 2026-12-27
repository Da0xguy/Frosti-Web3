import { getHeroWeapon } from '../data/weapons';
import React, { useEffect, useRef, useState } from 'react';
import { FlipHorizontal2 } from 'lucide-react';
import type { CharacterId, CustomCharacterColors, YetiColorId } from '../types';
import { getCharacterSpec } from '../data/gameCatalog';
import { getRosterCharacter } from '../data/characterRoster';
import { drawStickmanCharacter, type StickmanPose } from '../lib/stickmanRenderer';
import { EnderRun, getEnder, poseEnder } from '../lib/comboEnders';
import { FinisherShow } from '../lib/finisher';
import { useCanvasLoop } from './useCanvasLoop';
import skyUrl from '../assets/images/sky_aurora_ridge.webp';

interface HeroPreviewProps {
  characterId?: CharacterId;
  colorwayId: YetiColorId;
  customColors?: CustomCharacterColors;
  hatId: string;
  scarfId: string;
  outfitId?: string;
  trailId?: string;
  /** Shows a move off whenever `key` changes. */
  demo?: { move: Move; key: string };
  heightClass?: string;
  roleLabel?: string;
}

export type Move = 'idle' | 'run' | 'jump' | 'attack' | 'finisher' | 'cheer';

const MOVES: { id: Move; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'run', label: 'Run' },
  { id: 'jump', label: 'Jump' },
  { id: 'attack', label: 'Attack' },
  { id: 'finisher', label: 'Finisher' },
  { id: 'cheer', label: 'Cheer' },
];

function sampleMove(move: Move, t: number, blade: boolean): { pose: StickmanPose; progress: number; air: number; landing: number } {
  if (move === 'run') return { pose: 'run', progress: 0, air: 0, landing: 0 };
  if (move === 'cheer') return { pose: 'victory', progress: 0, air: 0, landing: 0 };
  if (move === 'jump') {
    const p = t % 1.75;
    if (p < 0.16) return { pose: 'land', progress: 0, air: 0, landing: 0 };
    if (p < 0.98) {
      const u = (p - 0.16) / 0.82;
      return { pose: u < 0.4 ? 'jump' : u < 0.6 ? 'apex' : 'fall', progress: 0, air: 4 * u * (1 - u), landing: 0 };
    }
    if (p < 1.24) return { pose: 'land', progress: 0, air: 0, landing: (p - 0.98) / 0.26 };
    return { pose: 'idle', progress: 0, air: 0, landing: 0 };
  }
  if (move === 'attack') {
    const p = t % 1.9;
    const step = Math.floor(p / 0.36);
    if (step < 3) {
      const pose = blade ? (['slash1', 'slash2', 'slash3'] as const)[step] : 'shoot';
      return { pose, progress: (p % 0.36) / 0.36, air: 0, landing: 0 };
    }
    return { pose: 'guard', progress: 0, air: 0, landing: 0 };
  }
  return { pose: 'idle', progress: 0, air: 0, landing: 0 };
}

/** Animated character stage used by the roster, the mint form and the profile. */
export const HeroPreview: React.FC<HeroPreviewProps> = ({
  characterId = 'lofi_yeti',
  colorwayId,
  customColors,
  hatId,
  scarfId,
  outfitId = 'outfit_hoodie',
  trailId,
  demo,
  heightClass = 'h-64',
  roleLabel,
}) => {
  const [move, setMove] = useState<Move>('idle');
  const [facing, setFacing] = useState<1 | -1>(1);
  const animKey = useRef({}).current;
  const [finisher] = useState(() => new FinisherShow());
  const drawn = useRef(0);
  const moveStart = useRef<number | null>(null);
  const spec = getCharacterSpec(characterId);
  const shownOff = useRef(demo?.key);
  useEffect(() => {
    if (!demo || shownOff.current === demo.key) return;
    shownOff.current = demo.key;
    moveStart.current = null;
    setMove(demo.move);
  }, [demo]);
  const { accentHex } = getRosterCharacter(characterId).colors;

  const canvasRef = useCanvasLoop((ctx, w, h, t) => {
    if (moveStart.current === null) moveStart.current = t;
    const weapon = getHeroWeapon(characterId);
    const s = sampleMove(move, t - moveStart.current, weapon.kind === 'blade');
    // Three blows, then the hero's own combo ender
    let ender: EnderRun | null = null;
    let burst = -1;
    if (move === 'attack') {
      const closing = getEnder(characterId);
      const at = ((t - moveStart.current) % (1.08 + closing.dur + 0.7)) - 1.08;
      const third = Math.max(0, at + 1.08);
      Object.assign(s, sampleMove('attack', Math.min(1.5, third), weapon.kind === 'blade'));
      if (at >= 0) {
        burst = (at - closing.hits[closing.hits.length - 1].at * closing.dur) / 0.5;
        if (at < closing.dur) {
          ender = new EnderRun(closing);
          ender.t = at;
          [s.pose, s.progress] = closing.pose(ender.u);
        }
      }
    }
    const scale = h / 178;
    const cx = w / 2;
    const floor = h * 0.86;

    // Ice plinth
    ctx.save();
    ctx.translate(cx, floor);
    ctx.scale(1, 0.2);
    const ice = ctx.createRadialGradient(0, 0, 4, 0, 0, 84 * scale);
    ice.addColorStop(0, '#e0f2fe');
    ice.addColorStop(0.7, '#7fb4dc');
    ice.addColorStop(1, '#2f618f');
    ctx.fillStyle = '#12304f';
    ctx.beginPath();
    ctx.arc(0, 40 * scale, 84 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ice;
    ctx.beginPath();
    ctx.arc(0, 0, 84 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    ctx.stroke();
    if (move === 'run') {
      // Skate marks rush past under the feet
      ctx.beginPath();
      ctx.arc(0, 0, 82 * scale, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = 'rgba(18, 48, 79, 0.35)';
      ctx.lineWidth = 7;
      for (let i = 0; i < 7; i++) {
        const lx = (((i * 53 - t * 250 * facing) % 260) + 260) % 260 - 130;
        const ly = ((i * 37) % 130) - 65;
        ctx.beginPath();
        ctx.moveTo(lx * scale, ly * scale);
        ctx.lineTo((lx + 26) * scale, ly * scale);
        ctx.stroke();
      }
    }
    ctx.restore();

    ctx.save();
    poseEnder(ctx, ender, cx, floor, facing, scale * 0.6);
    drawStickmanCharacter(ctx, {
      animKey,
      x: cx,
      y: floor - s.air * 34 * scale,
      facing,
      pose: s.pose,
      weapon: move === 'cheer' ? undefined : 'hero',
      animTime: t,
      actionProgress: s.progress,
      landingImpact: s.landing,
      scale,
      isLofiYeti: true,
      characterId,
      colorwayId,
      customColors,
      hatId,
      scarfId,
      outfitId,
      trailId,
      hp: 1,
      maxHp: 1,
      hideNameplate: true,
    });
    ctx.restore();
    if (burst > 0 && burst < 1) {
      ctx.save();
      ctx.translate(cx, floor);
      ctx.scale(facing * scale * 0.7, scale * 0.7);
      ctx.lineJoin = 'round';
      getEnder(characterId).paint(ctx, burst, weapon.color);
      ctx.restore();
    }

    // The finishing move, on a wide picture that fills the frame
    const dt = Math.min(0.05, Math.max(0, t - drawn.current));
    drawn.current = t;
    if (finisher.playing) {
      const k = Math.max(w / 1200, h / 675);
      ctx.save();
      ctx.translate((w - 1200 * k) / 2, (h - 675 * k) / 2);
      ctx.scale(k, k);
      if (finisher.update(dt)) setMove('idle');
      finisher.draw(ctx, 1200, 675, t);
      ctx.restore();
    }

    for (let i = 0; i < 26; i++) {
      const depth = 0.4 + ((i * 7) % 10) / 14;
      const x = (((i * 61.7 + Math.sin(t * 0.7 + i) * 14 - t * 9 * depth) % w) + w) % w;
      const y = (i * 43.3 + t * 26 * depth) % h;
      ctx.fillStyle = `rgba(240, 249, 255, ${0.25 + depth * 0.45})`;
      ctx.beginPath();
      ctx.arc(x, y, depth * 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  return (
    <div className="overflow-hidden rounded-xl border border-sky-300/20 bg-[#071226]">
      <div className={`relative ${heightClass}`}>
        <img src={skyUrl} alt="" className="absolute inset-0 h-full w-full object-cover object-bottom opacity-70" />
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={`${spec.name}, ${MOVES.find((m) => m.id === move)?.label} animation`}
          className="absolute inset-0 h-full w-full"
        />
        <div className="absolute left-3 top-3 text-sm font-bold text-white drop-shadow-[0_1px_4px_rgba(2,8,23,0.9)]">
          {spec.name}
          {roleLabel && <span className="block text-xs font-semibold text-sky-200">{roleLabel}</span>}
        </div>
        <button
          type="button"
          onClick={() => setFacing((f) => (f === 1 ? -1 : 1))}
          aria-label="Turn character around"
          className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-lg bg-[#071226]/70 text-sky-100 transition-colors hover:bg-sky-400 hover:text-slate-950 cursor-pointer"
        >
          <FlipHorizontal2 className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-6" role="group" aria-label="Preview animation">
        {MOVES.map((m) => (
          <button
            key={m.id}
            type="button"
            aria-pressed={move === m.id}
            onClick={() => {
              moveStart.current = null;
              setMove(m.id);
              if (m.id === 'finisher') finisher.play({ full: true, kill: false }, { characterId, colorwayId, customColors, hatId, scarfId, outfitId }, 600, 330);
              else finisher.cancel();
            }}
            className={`min-h-[44px] text-xs font-bold transition-colors cursor-pointer ${
              move === m.id ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:bg-sky-400/15 hover:text-white'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>
    </div>
  );
};
