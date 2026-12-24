import React, { useRef } from 'react';
import type { CharacterId, YetiColorId } from '../types';
import { drawStickmanCharacter } from '../lib/stickmanRenderer';
import { useCanvasLoop } from './useCanvasLoop';

interface HeroPortraitProps {
  characterId: CharacterId;
  colorwayId?: YetiColorId;
  active?: boolean;
  locked?: boolean;
  className?: string;
}

/** Live head-and-shoulders portrait of a hero. */
export const HeroPortrait: React.FC<HeroPortraitProps> = ({
  characterId,
  colorwayId = 'classic_lofi',
  active = false,
  locked = false,
  className = '',
}) => {
  const animKey = useRef({}).current;
  const canvasRef = useCanvasLoop((ctx, w, h, t) => {
    const scale = (h / 80) * (active ? 1.06 : 1);
    drawStickmanCharacter(ctx, {
      animKey,
      x: w / 2 - 2 * scale,
      y: h + 56 * scale,
      facing: 1,
      pose: active ? 'wave' : 'idle',
      animTime: t + characterId.length * 0.7,
      scale,
      isLofiYeti: true,
      characterId,
      colorwayId,
      hatId: 'hat_none',
      scarfId: 'scarf_none',
      outfitId: characterId === 'lofi_yeti' ? 'outfit_hoodie' : 'outfit_none',
      hp: 1,
      maxHp: 1,
      hideNameplate: true,
    });
  });
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`block h-full w-full transition-[filter] duration-300 ${locked ? 'brightness-[0.55] saturate-50' : ''} ${className}`}
    />
  );
};
