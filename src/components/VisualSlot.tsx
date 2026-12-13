import React, { useState } from 'react';
import type { ResolvedTheme } from '../utils/theme';

interface VisualSlotProps {
  slot: string;
  theme: ResolvedTheme;
  alt: string;
  className?: string;
}

export const VisualSlot: React.FC<VisualSlotProps> = ({ slot, theme, alt, className = '' }) => {
  const [stage, setStage] = useState<'themed' | 'generic' | 'none'>('themed');

  if (stage === 'none') return null;

  const src = stage === 'themed' ? `/visuals/${slot}-${theme}.webp` : `/visuals/${slot}.webp`;

  return (
    <div className={`visual-slot-bg ${className}`} aria-hidden="true">
      <img
        src={src}
        alt={alt}
        className="visual-slot-img"
        loading="lazy"
        onError={() => {
          setStage((s) => (s === 'themed' ? 'generic' : 'none'));
        }}
      />
    </div>
  );
};
