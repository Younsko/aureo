import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  GraduationCap,
  Home,
  LineChart,
  Moon,
  MoonStar,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react';
import type { Asset } from '../../shared/types';
import { formatEur } from '../utils/format';

export interface PaletteAction {
  id: string;
  label: string;
  hint: string;
  icon: React.ReactNode;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  assets: Asset[];
  hideBalances: boolean;
  islamicMode: boolean;
  onNavigate: (tab: 'synthese' | 'patrimoine' | 'budget' | 'analyse' | 'outils' | 'academy' | 'islamic') => void;
  onOpenAddAccount: () => void;
  onOpenSettings: (section?: 'general' | 'connections' | 'islamic' | 'network' | 'security') => void;
  onOpenExpressCashflow: () => void;
  onRefreshLive: () => void;
  onToggleTheme: () => void;
  onToggleUiMode: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  assets,
  hideBalances,
  islamicMode,
  onNavigate,
  onOpenAddAccount,
  onOpenSettings,
  onOpenExpressCashflow,
  onRefreshLive,
  onToggleTheme,
  onToggleUiMode,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) {
      setQuery('');
      setSelectedIdx(0);
      d.showModal();
      setTimeout(() => inputRef.current?.focus(), 20);
    } else if (!open && d.open) {
      d.close();
    }
  }, [open]);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    const onCloseEvt = () => onClose();
    d.addEventListener('close', onCloseEvt);
    return () => d.removeEventListener('close', onCloseEvt);
  }, [onClose]);

  const actions = useMemo<PaletteAction[]>(() => {
    const base: PaletteAction[] = [
      { id: 'express', label: 'Saisie Express Cashflow', hint: 'Pavé numérique rapide', icon: <Zap size={16} color="var(--gold)" />, run: onOpenExpressCashflow },
      { id: 'conn', label: 'Connexions API (IBKR, Binance, Open Banking)', hint: 'Connecteurs auto', icon: <Settings size={16} color="var(--emerald)" />, run: () => onOpenSettings('connections') },
      { id: 'add', label: 'Ajouter un compte ou actif', hint: 'Saisie ou CSV', icon: <Plus size={16} color="var(--gold)" />, run: onOpenAddAccount },
      { id: 'refresh', label: 'Actualiser les cours en direct', hint: 'Yahoo, CoinGecko & API', icon: <RefreshCw size={16} color="var(--emerald)" />, run: onRefreshLive },
      { id: 'theme', label: 'Changer de thème (Obsidian ↔ Botanical)', hint: 'Apparence', icon: <Moon size={16} />, run: onToggleTheme },
      { id: 'uimode', label: 'Basculer Mode Simple ↔ Expert', hint: 'Interface', icon: <Sparkles size={16} />, run: onToggleUiMode },
      { id: 'nav-syn', label: 'Aller à Synthèse', hint: 'Onglet', icon: <Home size={16} />, run: () => onNavigate('synthese') },
      { id: 'nav-pat', label: 'Aller à Patrimoine', hint: 'Actifs & Comptes', icon: <LineChart size={16} />, run: () => onNavigate('patrimoine') },
      { id: 'nav-ana', label: 'Aller à Analyse (Look-Through, Benchmark, Frais)', hint: 'Stratégie', icon: <Compass size={16} />, run: () => onNavigate('analyse') },
      { id: 'nav-bud', label: 'Aller à Budget & Cashflow', hint: 'Sankey & CSV', icon: <Receipt size={16} />, run: () => onNavigate('budget') },
      { id: 'nav-out', label: 'Aller à Outils (Trajectoires & Fiscalité)', hint: 'Simulateurs', icon: <Wrench size={16} />, run: () => onNavigate('outils') },
      { id: 'nav-aca', label: 'Aller à Académie (PEA/CTO, HIWS, ACC/DIST)', hint: 'Guides', icon: <GraduationCap size={16} />, run: () => onNavigate('academy') },
    ];
    if (islamicMode) {
      base.push({ id: 'nav-cha', label: 'Aller à Charia (Screening, Zakat, Purification)', hint: 'Halal', icon: <MoonStar size={16} color="var(--emerald)" />, run: () => onNavigate('islamic') });
    }
    for (const a of assets.slice(0, 20)) {
      base.push({
        id: `asset-${a.id}`,
        label: a.name,
        hint: `${a.ticker || a.account_name || a.category} · ${formatEur(a.quantity * a.price_eur, hideBalances)}`,
        icon: <LineChart size={15} color="var(--gold)" />,
        run: () => onNavigate('patrimoine'),
      });
    }
    return base;
  }, [
    assets,
    hideBalances,
    islamicMode,
    onNavigate,
    onOpenAddAccount,
    onOpenExpressCashflow,
    onOpenSettings,
    onRefreshLive,
    onToggleTheme,
    onToggleUiMode,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions.slice(0, 10);
    return actions
      .filter((a) => a.label.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q))
      .slice(0, 10);
  }, [actions, query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && filtered[selectedIdx]) {
      e.preventDefault();
      onClose();
      filtered[selectedIdx].run();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="finary-dialog"
      style={{ width: 'min(94vw, 600px)', marginTop: '10vh', marginBottom: 'auto' }}
      aria-label="Palette de commandes rapide"
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 18px', borderBottom: '1px solid var(--border-subtle)' }}>
        <Search size={17} color="var(--emerald)" />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelectedIdx(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Taper une commande, un actif (HIWS, IBKR, Zakat...)"
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            outline: 'none',
            color: 'var(--text-primary)',
            fontSize: '0.96rem',
          }}
        />
        <kbd
          style={{
            fontSize: '0.7rem',
            padding: '2px 7px',
            borderRadius: 6,
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-muted)',
          }}
        >
          ESC
        </kbd>
      </div>

      <div style={{ padding: 10, maxHeight: '55dvh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
        {filtered.length === 0 ? (
          <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.86rem' }}>
            Aucun résultat pour « {query} »
          </div>
        ) : (
          filtered.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              className="dropdown-option"
              style={{
                justifyContent: 'space-between',
                padding: '10px 12px',
                background: idx === selectedIdx ? 'var(--bg-hover)' : 'transparent',
                border: idx === selectedIdx ? '1px solid var(--border-strong)' : '1px solid transparent',
              }}
              onMouseEnter={() => setSelectedIdx(idx)}
              onClick={() => {
                onClose();
                item.run();
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 500 }}>
                {item.icon}
                <span>{item.label}</span>
              </span>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{item.hint}</span>
            </button>
          ))
        )}
      </div>
    </dialog>
  );
};
