import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';

interface HelpTipProps {
  title?: string;
  label?: string;
  body?: string;
  text?: string;
}

export const HelpTip: React.FC<HelpTipProps> = ({ title, label, body, text }) => {
  const heading = title || label || 'Aide';
  const content = body || text || '';
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  return (
    <span ref={ref} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
      <button
        type="button"
        aria-label={`Explication : ${heading}`}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        style={{
          width: 20,
          height: 20,
          borderRadius: '50%',
          display: 'inline-grid',
          placeItems: 'center',
          color: 'var(--text-muted)',
        }}
      >
        <HelpCircle size={14} />
      </button>
      {open && (
        <div
          role="tooltip"
          style={{
            position: 'absolute',
            insetBlockStart: 'calc(100% + 6px)',
            insetInlineStart: 0,
            width: 'min(280px, 78vw)',
            padding: '11px 13px',
            borderRadius: 12,
            background: 'var(--bg-card)',
            border: '1px solid var(--border-strong)',
            boxShadow: 'var(--shadow-popover)',
            zIndex: 70,
            fontSize: '0.78rem',
            lineHeight: 1.45,
            color: 'var(--text-secondary)',
            textAlign: 'left',
          }}
        >
          <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>{heading}</div>
          <div>{content}</div>
        </div>
      )}
    </span>
  );
};
