import React from 'react';

interface AureoSwitchProps {
  id?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
}

export const AureoSwitch: React.FC<AureoSwitchProps> = ({ id, checked, onChange, label, description }) => {
  return (
    <div className="aureo-switch-row" onClick={() => onChange(!checked)}>
      <div style={{ minWidth: 0 }}>
        <label
          htmlFor={id}
          style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-primary)', cursor: 'pointer', display: 'block' }}
          onClick={(e) => e.stopPropagation()}
        >
          {label}
        </label>
        {description && (
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 2, lineHeight: 1.4 }}>
            {description}
          </div>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        className={`aureo-switch ${checked ? 'is-on' : ''}`}
        onClick={(e) => {
          e.stopPropagation();
          onChange(!checked);
        }}
      >
        <span className="aureo-switch-knob" />
      </button>
    </div>
  );
};
