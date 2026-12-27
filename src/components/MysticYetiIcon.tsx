import React, { useMemo } from 'react';
import { powerSprite } from '../lib/powerArt';
import type { PowerUp2DKind } from '../types';

/** A power-up and the mystic yeti who carries it, as a small framed portrait. */
export const MysticYetiIcon: React.FC<{ kind: PowerUp2DKind; className?: string }> = ({ kind, className }) => {
  const src = useMemo(() => powerSprite(kind, 144).toDataURL(), [kind]);
  return <img src={src} alt="" className={className} draggable={false} />;
};
