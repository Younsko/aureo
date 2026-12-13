import React, { useEffect, useRef, useState } from 'react';
import { Delete, Plus, X, Zap } from 'lucide-react';
import type { Account, TransactionType } from '../../shared/types';
import { apiFetch } from '../utils/api';
import { AureoSelect } from './AureoSelect';

interface QuickCashflowModalProps {
  open: boolean;
  onClose: () => void;
  accounts: Account[];
  onSaved: (msg: string) => void;
}

const EXPRESS_CATEGORIES: Record<'outflow' | 'inflow', string[]> = {
  outflow: [
    'Alimentation et Boissons',
    'Besoins essentiels',
    'Auto et Transports',
    'Loisirs et Divertissements',
    'Investissements',
    'Santé',
  ],
  inflow: ['Revenus', 'Dividendes', 'Remboursements', 'Virements'],
};

export const QuickCashflowModal: React.FC<QuickCashflowModalProps> = ({
  open,
  onClose,
  accounts,
  onSaved,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [amtStr, setAmtStr] = useState('0');
  const [type, setType] = useState<'outflow' | 'inflow'>('outflow');
  const [category, setCategory] = useState('Alimentation et Boissons');
  const [label, setLabel] = useState('');
  const [accountId, setAccountId] = useState<string>(() => String(accounts[0]?.id || ''));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) {
      setAmtStr('0');
      setLabel('');
      if (accounts.length > 0 && !accountId) setAccountId(String(accounts[0].id));
      d.showModal();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open, accounts, accountId]);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    const onCloseEvt = () => onClose();
    d.addEventListener('close', onCloseEvt);
    return () => d.removeEventListener('close', onCloseEvt);
  }, [onClose]);

  const pressKey = (k: string) => {
    if (k === 'C') {
      setAmtStr('0');
      return;
    }
    if (k === 'BACK') {
      setAmtStr((s) => (s.length <= 1 ? '0' : s.slice(0, -1)));
      return;
    }
    if (k === '.') {
      setAmtStr((s) => (s.includes('.') ? s : `${s}.`));
      return;
    }
    setAmtStr((s) => {
      if (s === '0') return k;
      if (s.includes('.') && s.split('.')[1].length >= 2) return s;
      return s.length < 9 ? `${s}${k}` : s;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amtStr);
    if (!Number.isFinite(numeric) || numeric <= 0 || saving) return;
    setSaving(true);
    try {
      let targetAccId = Number(accountId);
      if (!targetAccId || accounts.length === 0) {
        const created = await apiFetch<Account>('/api/accounts', {
          method: 'POST',
          body: JSON.stringify({ name: 'Compte Courant', institution: 'Perso', category: 'checking', balance: 0 }),
        });
        targetAccId = created.id;
      }
      await apiFetch('/api/transactions', {
        method: 'POST',
        body: JSON.stringify({
          account_id: targetAccId,
          date: new Date().toISOString().slice(0, 10),
          label: label.trim() || category,
          amount: numeric,
          type: type as TransactionType,
          category,
        }),
      });
      onSaved(`${type === 'outflow' ? 'Dépense' : 'Revenu'} express (${numeric.toFixed(2)} €) enregistré`);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog ref={dialogRef} className="finary-dialog" style={{ width: 'min(95vw, 440px)' }} aria-labelledby="express-title">
      <div className="dialog-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Zap size={18} color="var(--gold)" />
          <h1 id="express-title" style={{ fontSize: '1.05rem', fontWeight: 700 }}>Saisie Express Cashflow</h1>
        </div>
        <button type="button" className="icon-btn" aria-label="Fermer" onClick={onClose}>
          <X size={16} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="dialog-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div className="pill-group">
            <button
              type="button"
              className={`pill-btn ${type === 'outflow' ? 'active' : ''}`}
              onClick={() => {
                setType('outflow');
                setCategory(EXPRESS_CATEGORIES.outflow[0]);
              }}
            >
              Dépense
            </button>
            <button
              type="button"
              className={`pill-btn ${type === 'inflow' ? 'active' : ''}`}
              onClick={() => {
                setType('inflow');
                setCategory(EXPRESS_CATEGORIES.inflow[0]);
              }}
            >
              Revenu
            </button>
          </div>

          {accounts.length > 0 && (
            <AureoSelect
              ariaLabel="Compte"
              value={accountId || String(accounts[0].id)}
              onChange={setAccountId}
              options={accounts.map((a) => ({ value: String(a.id), label: a.name }))}
            />
          )}
        </div>

        {/* Big Numeric Display */}
        <div
          className="surface-soft tabular"
          style={{
            textAlign: 'center',
            padding: '14px 16px',
            fontSize: '2.1rem',
            fontWeight: 700,
            color: type === 'outflow' ? 'var(--red)' : 'var(--green)',
          }}
        >
          {type === 'outflow' ? '-' : '+'}
          {amtStr} €
        </div>

        {/* Category Chips */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {EXPRESS_CATEGORIES[type].map((c) => (
            <button
              key={c}
              type="button"
              className={`pill-btn ${category === c ? 'active' : ''}`}
              style={{
                border: category === c ? '1px solid var(--emerald)' : '1px solid var(--border-subtle)',
                fontSize: '0.73rem',
              }}
              onClick={() => setCategory(c)}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="field">
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Libellé (optionnel)"
          />
        </div>

        {/* Tactile Numeric Keypad */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'BACK'].map((k) => (
            <button
              key={k}
              type="button"
              className="btn-secondary"
              style={{ justifyContent: 'center', minBlockSize: 44, fontSize: '1.05rem', fontWeight: 600 }}
              onClick={() => pressKey(k)}
              aria-label={k === 'BACK' ? 'Effacer' : k}
            >
              {k === 'BACK' ? <Delete size={18} /> : k}
            </button>
          ))}
        </div>

        <button type="submit" className="btn-gold" style={{ justifyContent: 'center' }} disabled={saving || Number(amtStr) <= 0}>
          <Plus size={16} /> Enregistrer maintenant
        </button>
      </form>
    </dialog>
  );
};
