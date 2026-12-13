import React, { useEffect, useState } from 'react';
import type { ResolvedTheme } from '../utils/theme';

interface VisualSlotProps {
  slot: string;
  theme: ResolvedTheme;
  alt: string;
  scrim?: 'dark' | 'light-ivory' | 'light-sage';
  className?: string;
}

export const VisualSlot: React.FC<VisualSlotProps> = ({
  slot,
  theme,
  alt,
  scrim,
  className = '',
}) => {
  const [stage, setStage] = useState<'themed' | 'generic' | 'none'>('themed');

  useEffect(() => {
    setStage('themed');
  }, [slot, theme]);

  if (stage === 'none') return null;

  const src = stage === 'themed' ? `/visuals/${slot}-${theme}.webp` : `/visuals/${slot}.webp`;
  const resolvedScrim = scrim || (theme === 'dark' ? 'dark' : 'light-sage');

  return (
    <div className={`visual-slot-bg ${className}`} aria-hidden="true">
      <img
        src={src}
        alt={alt}
        className="visual-slot-img"
        loading="eager"
        onError={() => {
          setStage((s) => (s === 'themed' ? 'generic' : 'none'));
        }}
      />
      <div className={`visual-slot-scrim scrim-${resolvedScrim}`} />
    </div>
  );
};
