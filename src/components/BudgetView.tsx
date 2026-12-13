import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  Receipt,
  Repeat,
  Scale,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Account, CashflowSummary, RecurringRule, Transaction, TransactionType } from '../../shared/types';
import { apiFetch } from '../utils/api';
import {
  CASHFLOW_CATEGORIES,
  formatEur,
  formatMonthLabel,
  formatSignedEur,
  getCategoryColor,
  shiftMonth,
} from '../utils/format';
import { CashflowSankey, CategoryBubbles, DonutChart } from './Charts';

interface BudgetViewProps {
  accounts: Account[];
  hideBalances: boolean;
}

export const BudgetView: React.FC<BudgetViewProps> = ({ accounts, hideBalances }) => {
  const [month, setMonth] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [range, setRange] = useState<'1M' | '3M' | '1A' | 'YTD'>('1M');
  const [selectedAccounts, setSelectedAccounts] = useState<number[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [openFilterMenu, setOpenFilterMenu] = useState<'accounts' | 'categories' | null>(null);
  const [activeTab, setActiveTab] = useState<'cashflow' | 'transactions' | 'recurring'>('cashflow');
  const [kpiFocus, setKpiFocus] = useState<'in' | 'out' | 'left'>('out');
  const [distView, setDistView] = useState<'donut' | 'bubbles'>('donut');
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);

  const [cashflow, setCashflow] = useState<CashflowSummary | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [recurringRules, setRecurringRules] = useState<(RecurringRule & { account_name?: string })[]>([]);
  const [txSearch, setTxSearch] = useState('');

  // Add transaction dialog
  const txDialogRef = useRef<HTMLDialogElement>(null);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txAccountId, setTxAccountId] = useState<string>(() => String(accounts[0]?.id || 1));
  const [txDate, setTxDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [txLabel, setTxLabel] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txType, setTxType] = useState<TransactionType>('outflow');
  const [txCategory, setTxCategory] = useState('Besoins essentiels');
  const [txRecurring, setTxRecurring] = useState(false);

  // CSV Import dialog
  const csvDialogRef = useRef<HTMLDialogElement>(null);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvAccountId, setCsvAccountId] = useState<string>(() => String(accounts[0]?.id || 1));
  const [csvText, setCsvText] = useState('');
  const [csvResult, setCsvResult] = useState<string>('');

  // Recurring rule form
  const [recLabel, setRecLabel] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recType, setRecType] = useState<TransactionType>('outflow');
  const [recCategory, setRecCategory] = useState('Besoins essentiels');
  const [recDay, setRecDay] = useState('5');

  const loadBudgetData = useCallback(async () => {
    const accParam = selectedAccounts.length > 0 ? selectedAccounts.join(',') : 'all';
    const catParam = selectedCategories.length > 0 ? selectedCategories.join(',') : 'all';

    const [cf, txs, recs] = await Promise.all([
      apiFetch<CashflowSummary>(
        `/api/cashflow?month=${encodeURIComponent(month)}&range=${range}&accounts=${encodeURIComponent(accParam)}&categories=${encodeURIComponent(catParam)}`
      ),
      apiFetch<Transaction[]>(
        `/api/transactions?month=${encodeURIComponent(month)}&range=${range}&account_id=${encodeURIComponent(accParam)}&category=${encodeURIComponent(catParam)}&search=${encodeURIComponent(txSearch)}`
      ),
      apiFetch<(RecurringRule & { account_name?: string })[]>('/api/recurring'),
    ]);
    setCashflow(cf);
    setTransactions(txs);
    setRecurringRules(recs);
  }, [month, range, selectedAccounts, selectedCategories, txSearch]);

  useEffect(() => {
    loadBudgetData();
  }, [loadBudgetData]);

  useEffect(() => {
    if (accounts.length > 0 && !accounts.some((a) => String(a.id) === txAccountId)) {
      setTxAccountId(String(accounts[0].id));
      setCsvAccountId(String(accounts[0].id));
    }
  }, [accounts, txAccountId]);

  // Modal sync
  useEffect(() => {
    const d = txDialogRef.current;
    if (!d) return;
    if (txModalOpen && !d.open) d.showModal();
    else if (!txModalOpen && d.open) d.close();
  }, [txModalOpen]);

  useEffect(() => {
    const d = csvDialogRef.current;
    if (!d) return;
    if (csvModalOpen && !d.open) d.showModal();
    else if (!csvModalOpen && d.open) d.close();
  }, [csvModalOpen]);

  const toggleAccount = (id: number) => {
    setSelectedAccounts((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleCategory = (name: string) => {
    setSelectedCategories((prev) => (prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]));
  };

  const handleCreateTx = async (e: React.FormEvent) => {
    e.preventDefault();
    let targetAccId = Number(txAccountId);
    if (accounts.length === 0) {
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
        date: txDate,
        label: txLabel,
        amount: Number(txAmount),
        type: txType,
        category: txCategory,
        is_recurring: txRecurring,
      }),
    });
    if (txRecurring) {
      await apiFetch('/api/recurring', {
        method: 'POST',
        body: JSON.stringify({
          account_id: targetAccId,
          label: txLabel,
          amount: Number(txAmount),
          type: txType,
          category: txCategory,
          day_of_month: Number(txDate.slice(8, 10)) || 1,
        }),
      });
    }
    setTxLabel('');
    setTxAmount('');
    setTxRecurring(false);
    setTxModalOpen(false);
    loadBudgetData();
  };

  const handleUpdateTxCategory = async (txId: number, newCategory: string) => {
    await apiFetch(`/api/transactions/${txId}`, {
      method: 'PATCH',
      body: JSON.stringify({ category: newCategory }),
    });
    loadBudgetData();
  };

  const handleDeleteTx = async (txId: number) => {
    await apiFetch(`/api/transactions/${txId}`, { method: 'DELETE' });
    loadBudgetData();
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    let targetAccId = Number(csvAccountId);
    if (accounts.length === 0) {
      const created = await apiFetch<Account>('/api/accounts', {
        method: 'POST',
        body: JSON.stringify({ name: 'Compte Import CSV', institution: 'Revolut / Banque', category: 'checking', balance: 0 }),
      });
      targetAccId = created.id;
    }
    const res = await apiFetch<{ parsed: number; inserted: number; skipped: number }>(
      '/api/transactions/import-csv',
      {
        method: 'POST',
        body: JSON.stringify({ account_id: targetAccId, csv: csvText }),
      }
    );
    setCsvResult(
      `${res.inserted} transaction(s) ajoutée(s) (${res.skipped} doublon(s) ignoré(s) sur ${res.parsed} lignes lues).`
    );
    loadBudgetData();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCsvText(String(reader.result || ''));
    reader.readAsText(file);
  };

  const handleCreateRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/recurring', {
      method: 'POST',
      body: JSON.stringify({
        account_id: Number(txAccountId),
        label: recLabel,
        amount: Number(recAmount),
        type: recType,
        category: recCategory,
        day_of_month: Number(recDay) || 5,
      }),
    });
    setRecLabel('');
    setRecAmount('');
    loadBudgetData();
  };

  const distributionSlices = useMemo(() => {
    if (!cashflow) return [];
    const list = kpiFocus === 'in' ? cashflow.inflowsByCategory : cashflow.outflowsByCategory;
    return list.map((item) => ({
      label: item.category,
      value: item.amount,
      pct: item.pct,
      color: item.color,
    }));
  }, [cashflow, kpiFocus]);

  const distributionCenterVal = useMemo(() => {
    if (!cashflow) return '0 €';
    if (kpiFocus === 'in') return formatSignedEur(cashflow.totalInflow, hideBalances, 2);
    if (kpiFocus === 'left') return formatSignedEur(cashflow.available, hideBalances, 2);
    return formatEur(-cashflow.totalOutflow, hideBalances, 2);
  }, [cashflow, kpiFocus, hideBalances]);

  const savingsRate =
    cashflow && cashflow.totalInflow > 0
      ? ((cashflow.available / cashflow.totalInflow) * 100).toFixed(1).replace('.', ',')
      : '0,0';

  return (
    <>
      {/* Top Budget Toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="icon-btn"
              aria-label="Mois précédent"
              onClick={() => setMonth((m) => shiftMonth(m, -1))}
            >
              <ChevronLeft size={16} />
            </button>
            <span style={{ fontSize: '1.1rem', fontWeight: 700, minWidth: 148, textAlign: 'center' }}>
              {formatMonthLabel(month)}
            </span>
            <button
              type="button"
              className="icon-btn"
              aria-label="Mois suivant"
              onClick={() => setMonth((m) => shiftMonth(m, 1))}
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="pill-group">
            <button
              type="button"
              className={`pill-btn ${activeTab === 'cashflow' ? 'active' : ''}`}
              onClick={() => setActiveTab('cashflow')}
            >
              Cashflow
            </button>
            <button
              type="button"
              className={`pill-btn ${activeTab === 'transactions' ? 'active' : ''}`}
              onClick={() => setActiveTab('transactions')}
            >
              Transactions ({transactions.length})
            </button>
            <button
              type="button"
              className={`pill-btn ${activeTab === 'recurring' ? 'active' : ''}`}
              onClick={() => setActiveTab('recurring')}
            >
              Récurrents ({recurringRules.length})
            </button>
          </div>
        </div>

        {/* Filters matching Screenshot 1 & 4 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div className="dropdown-anchor">
            <button
              type="button"
              className="select-pill"
              onClick={() => setOpenFilterMenu((m) => (m === 'categories' ? null : 'categories'))}
            >
              <span>
                {selectedCategories.length === 0
                  ? 'Catégories'
                  : `${selectedCategories.length} cat.`}
              </span>
              <ChevronDown size={14} />
            </button>
            {openFilterMenu === 'categories' && (
              <div className="dropdown-panel" style={{ right: 0, left: 'auto' }}>
                <button
                  type="button"
                  className="dropdown-option"
                  style={{ color: 'var(--gold)', fontWeight: 600 }}
                  onClick={() => setSelectedCategories([])}
                >
                  Toutes les catégories
                </button>
                {CASHFLOW_CATEGORIES.map((cat) => {
                  const checked = selectedCategories.includes(cat.name);
                  return (
                    <button
                      key={cat.name}
                      type="button"
                      className="dropdown-option"
                      onClick={() => toggleCategory(cat.name)}
                    >
                      <span
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: '50%',
                          background: cat.color,
                          display: 'grid',
                          placeItems: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {checked && <Check size={12} color="#fff" />}
                      </span>
                      <span style={{ flex: 1 }}>{cat.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="dropdown-anchor">
            <button
              type="button"
              className="select-pill"
              onClick={() => setOpenFilterMenu((m) => (m === 'accounts' ? null : 'accounts'))}
            >
              <span>
                {selectedAccounts.length === 0 ? 'Comptes' : `${selectedAccounts.length} compte(s)`}
              </span>
              <ChevronDown size={14} />
            </button>
            {openFilterMenu === 'accounts' && (
              <div className="dropdown-panel" style={{ right: 0, left: 'auto' }}>
                <button
                  type="button"
                  className="dropdown-option"
                  style={{ color: 'var(--gold)', fontWeight: 600 }}
                  onClick={() => setSelectedAccounts([])}
                >
                  Tous les comptes
                </button>
                {accounts.map((acc) => {
                  const checked = selectedAccounts.includes(acc.id);
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      className="dropdown-option"
                      onClick={() => toggleAccount(acc.id)}
                    >
                      <span
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: '50%',
                          background: acc.color,
                          flexShrink: 0,
                        }}
                      />
                      <span style={{ flex: 1 }}>{acc.name}</span>
                      {checked && <Check size={14} color="var(--gold)" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pill-group" role="group" aria-label="Fenêtre Cashflow">
            {(['1M', '3M', '1A', 'YTD'] as const).map((r) => (
              <button
                key={r}
                type="button"
                className={`pill-btn ${range === r ? 'active' : ''}`}
                onClick={() => setRange(r)}
              >
                {r}
              </button>
            ))}
          </div>

          <button type="button" className="btn-secondary" onClick={() => setCsvModalOpen(true)}>
            <Upload size={14} /> Import CSV
          </button>
          <button type="button" className="btn-gold" onClick={() => setTxModalOpen(true)}>
            <Plus size={15} /> Opération
          </button>
        </div>
      </div>

      {activeTab === 'cashflow' && cashflow && (
        <div className="budget-grid">
          {/* Left Cashflow Sankey + KPIs + Category Breakdown */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <section className="card">
              <div className="card-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <h2 className="card-title">Cashflow</h2>
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                    Taux d’épargne :{' '}
                    <strong style={{ color: cashflow.available >= 0 ? 'var(--green)' : 'var(--red)' }}>
                      {savingsRate} %
                    </strong>
                  </span>
                </div>
                {selectedCategories.length > 0 && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setSelectedCategories([])}
                  >
                    Réinitialiser filtres ({selectedCategories.length})
                  </button>
                )}
              </div>

              <CashflowSankey
                inflows={cashflow.inflowsByCategory}
                outflows={cashflow.outflowsByCategory}
                totalInflow={cashflow.totalInflow}
                totalOutflow={cashflow.totalOutflow}
                available={cashflow.available}
                hideBalances={hideBalances}
                onSelectCategory={(cat) => {
                  setExpandedCategory((prev) => (prev === cat ? null : cat));
                }}
              />

              {/* Entrées / Sorties / Disponible */}
              <div className="cf-kpis">
                <button
                  type="button"
                  className={`cf-kpi-box ${kpiFocus === 'in' ? 'active' : ''}`}
                  style={{ textAlign: 'left' }}
                  onClick={() => setKpiFocus('in')}
                >
                  <div className="cf-kpi-label">
                    <ArrowDownLeft size={14} color="var(--green)" />
                    <span>Entrées</span>
                  </div>
                  <div className="cf-kpi-val tabular">
                    {formatSignedEur(cashflow.totalInflow, hideBalances)}
                  </div>
                </button>

                <button
                  type="button"
                  className={`cf-kpi-box ${kpiFocus === 'out' ? 'active' : ''}`}
                  style={{ textAlign: 'left' }}
                  onClick={() => setKpiFocus('out')}
                >
                  <div className="cf-kpi-label">
                    <ArrowUpRight size={14} color="var(--gold)" />
                    <span>Sorties</span>
                  </div>
                  <div className="cf-kpi-val tabular">
                    {formatEur(-cashflow.totalOutflow, hideBalances)}
                  </div>
                </button>

                <button
                  type="button"
                  className={`cf-kpi-box ${kpiFocus === 'left' ? 'active' : ''}`}
                  style={{ textAlign: 'left' }}
                  onClick={() => setKpiFocus('left')}
                >
                  <div className="cf-kpi-label">
                    <Scale size={14} color="var(--text-secondary)" />
                    <span>Disponible</span>
                  </div>
                  <div
                    className="cf-kpi-val tabular"
                    style={{ color: cashflow.available >= 0 ? 'var(--green)' : 'var(--red)' }}
                  >
                    {formatSignedEur(cashflow.available, hideBalances)}
                  </div>
                </button>

                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setActiveTab('transactions')}
                >
                  <Receipt size={15} /> Toutes mes transactions
                </button>
              </div>
            </section>

            {/* Expandable categories list matching Screenshots 1 & 4 */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', paddingInline: 4 }}>
                {kpiFocus === 'in'
                  ? `${cashflow.inflowsByCategory.length} source(s) d'entrées`
                  : `${cashflow.outflowsByCategory.length} catégories de sorties`}
              </div>

              {(kpiFocus === 'in' ? cashflow.inflowsByCategory : cashflow.outflowsByCategory).map((item) => {
                const isOpen = expandedCategory === item.category;
                const catTxs = transactions.filter((t) => t.category === item.category);
                return (
                  <div key={item.category} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <button
                      type="button"
                      className="cat-row"
                      onClick={() => setExpandedCategory(isOpen ? null : item.category)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <span className="cat-icon" style={{ background: item.color }}>
                          <Receipt size={15} />
                        </span>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>{item.category}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            {catTxs.length} opération(s)
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <div style={{ textAlign: 'right' }}>
                          <div className="tabular" style={{ fontWeight: 600 }}>
                            {kpiFocus === 'in'
                              ? formatSignedEur(item.amount, hideBalances, 2)
                              : formatEur(-item.amount, hideBalances, 2)}
                          </div>
                          <div className="tabular" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            {item.pct.toFixed(0)} %
                          </div>
                        </div>
                        <ChevronRight
                          size={16}
                          color="var(--text-muted)"
                          style={{
                            transform: isOpen ? 'rotate(90deg)' : 'none',
                            transition: 'transform 0.15s ease',
                          }}
                        />
                      </div>
                    </button>

                    {isOpen && (
                      <div
                        style={{
                          marginLeft: 20,
                          padding: 12,
                          borderRadius: 12,
                          background: 'var(--bg-surface-soft)',
                          border: '1px solid var(--border-subtle)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        {catTxs.map((tx) => (
                          <div
                            key={tx.id}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 10,
                              fontSize: '0.84rem',
                              padding: '4px 0',
                              borderBottom: '1px solid rgba(255,255,255,0.04)',
                            }}
                          >
                            <div>
                              <div style={{ fontWeight: 500 }}>{tx.label}</div>
                              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                                {tx.date} · {tx.account_name}
                              </div>
                            </div>
                            <span
                              className="tabular"
                              style={{
                                fontWeight: 600,
                                color: tx.amount >= 0 ? 'var(--green)' : 'var(--text-primary)',
                              }}
                            >
                              {formatSignedEur(tx.amount, hideBalances, 2)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Distribution Donut + Monthly Trend */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <section className="card">
              <div className="card-header">
                <h2 className="card-title">Distribution</h2>
                <div className="pill-group">
                  <button
                    type="button"
                    className={`pill-btn ${distView === 'donut' ? 'active' : ''}`}
                    onClick={() => setDistView('donut')}
                  >
                    Anneau
                  </button>
                  <button
                    type="button"
                    className={`pill-btn ${distView === 'bubbles' ? 'active' : ''}`}
                    onClick={() => setDistView('bubbles')}
                  >
                    Bulles
                  </button>
                </div>
              </div>
              {distView === 'donut' ? (
                <DonutChart
                  slices={distributionSlices}
                  centerTitle={kpiFocus === 'in' ? 'Somme entrées' : 'Somme sorties'}
                  centerValue={distributionCenterVal}
                  hideBalances={hideBalances}
                  onSelectSlice={(lbl) => setExpandedCategory((prev) => (prev === lbl ? null : lbl))}
                />
              ) : (
                <CategoryBubbles
                  slices={distributionSlices}
                  hideBalances={hideBalances}
                  onSelectSlice={(lbl) => setExpandedCategory((prev) => (prev === lbl ? null : lbl))}
                />
              )}
            </section>

            {/* Monthly Bar History */}
            <section className="card">
              <div className="card-header">
                <h2 className="card-title">Évolution mensuelle</h2>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {cashflow.monthlySeries.slice(-6).map((m) => {
                  const maxVal = Math.max(
                    ...cashflow.monthlySeries.map((x) => Math.max(x.inflow, x.outflow)),
                    1
                  );
                  return (
                    <div key={m.month} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                        <span style={{ color: 'var(--text-secondary)' }}>{formatMonthLabel(m.month)}</span>
                        <span
                          className="tabular"
                          style={{ color: m.net >= 0 ? 'var(--green)' : 'var(--red)', fontWeight: 600 }}
                        >
                          {formatSignedEur(m.net, hideBalances)}
                        </span>
                      </div>
                      <div style={{ display: 'grid', gap: 3 }}>
                        <div
                          style={{
                            height: 5,
                            width: `${(m.inflow / maxVal) * 100}%`,
                            background: '#4A7C66',
                            borderRadius: 99,
                          }}
                          title={`Entrées: ${formatEur(m.inflow, hideBalances)}`}
                        />
                        <div
                          style={{
                            height: 5,
                            width: `${(m.outflow / maxVal) * 100}%`,
                            background: '#7E349D',
                            borderRadius: 99,
                          }}
                          title={`Sorties: ${formatEur(m.outflow, hideBalances)}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {activeTab === 'transactions' && (
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Toutes mes transactions</h2>
            <div style={{ position: 'relative', minWidth: 240 }}>
              <Search
                size={15}
                style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
              />
              <input
                type="search"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                placeholder="Filtrer par libellé, catégorie..."
                style={{
                  width: '100%',
                  padding: '7px 12px 7px 34px',
                  borderRadius: 99,
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-input)',
                  fontSize: '0.84rem',
                }}
              />
            </div>
          </div>

          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Liste des transactions">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Libellé</th>
                  <th>Compte</th>
                  <th>Catégorie</th>
                  <th style={{ textAlign: 'right' }}>Montant</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td data-label="Date" className="tabular" style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                      {tx.date}
                    </td>
                    <td data-label="Libellé" style={{ fontWeight: 500 }}>
                      {tx.label}
                    </td>
                    <td data-label="Compte" style={{ color: 'var(--text-secondary)' }}>
                      {tx.account_name}
                    </td>
                    <td data-label="Catégorie">
                      <select
                        aria-label={`Catégorie pour ${tx.label}`}
                        value={tx.category}
                        onChange={(e) => handleUpdateTxCategory(tx.id, e.target.value)}
                        style={{
                          padding: '4px 8px',
                          borderRadius: 8,
                          border: `1px solid ${getCategoryColor(tx.category)}66`,
                          background: `${getCategoryColor(tx.category)}22`,
                          fontSize: '0.78rem',
                        }}
                      >
                        {CASHFLOW_CATEGORIES.map((c) => (
                          <option key={c.name} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td
                      data-label="Montant"
                      className="tabular"
                      style={{
                        textAlign: 'right',
                        fontWeight: 600,
                        color: tx.amount >= 0 ? 'var(--green)' : 'var(--text-primary)',
                      }}
                    >
                      {formatSignedEur(tx.amount, hideBalances, 2)}
                    </td>
                    <td data-label="Action">
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Supprimer ${tx.label}`}
                        onClick={() => handleDeleteTx(tx.id)}
                      >
                        <Trash2 size={14} color="var(--red)" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === 'recurring' && (
        <div className="dashboard-grid">
          <section className="card">
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CalendarClock size={18} color="var(--gold)" />
                <h2 className="card-title">Flux récurrents mensuels (Salaire, Loyer, DCA...)</h2>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {recurringRules.map((r) => (
                <div key={r.id} className="cat-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span className="cat-icon" style={{ background: getCategoryColor(r.category) }}>
                      <Repeat size={15} />
                    </span>
                    <div>
                      <div style={{ fontWeight: 600 }}>{r.label}</div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        Le {r.day_of_month} du mois · {r.category} · {r.account_name}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span
                      className="tabular"
                      style={{
                        fontWeight: 700,
                        color: r.amount >= 0 ? 'var(--green)' : 'var(--text-primary)',
                      }}
                    >
                      {formatSignedEur(r.amount, hideBalances)}
                    </span>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Supprimer ${r.label}`}
                      onClick={async () => {
                        await apiFetch(`/api/recurring/${r.id}`, { method: 'DELETE' });
                        loadBudgetData();
                      }}
                    >
                      <Trash2 size={14} color="var(--red)" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <h2 className="card-title" style={{ marginBottom: 14 }}>
              Nouvelle règle mensuelle
            </h2>
            <form onSubmit={handleCreateRecurring} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="field">
                <label htmlFor="rec-label">Libellé</label>
                <input
                  id="rec-label"
                  required
                  value={recLabel}
                  onChange={(e) => setRecLabel(e.target.value)}
                  placeholder="Ex: Salaire, Loyer, DCA ETF World..."
                />
              </div>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="rec-type">Type</label>
                  <select
                    id="rec-type"
                    value={recType}
                    onChange={(e) => {
                      const t = e.target.value as TransactionType;
                      setRecType(t);
                      setRecCategory(t === 'inflow' ? 'Revenus' : 'Besoins essentiels');
                    }}
                  >
                    <option value="inflow">Entrée (+)</option>
                    <option value="outflow">Sortie (-)</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="rec-amt">Montant (€)</label>
                  <input
                    id="rec-amt"
                    type="number"
                    step="0.01"
                    required
                    value={recAmount}
                    onChange={(e) => setRecAmount(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="rec-cat">Catégorie</label>
                  <select id="rec-cat" value={recCategory} onChange={(e) => setRecCategory(e.target.value)}>
                    {CASHFLOW_CATEGORIES.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="rec-day">Jour du mois</label>
                  <input
                    id="rec-day"
                    type="number"
                    min="1"
                    max="28"
                    value={recDay}
                    onChange={(e) => setRecDay(e.target.value)}
                  />
                </div>
              </div>
              <button type="submit" className="btn-gold" style={{ justifyContent: 'center', marginTop: 4 }}>
                <Plus size={15} /> Ajouter l’automatisation
              </button>
            </form>
          </section>
        </div>
      )}

      {/* Modal: Nouvelle transaction */}
      <dialog ref={txDialogRef} className="finary-dialog dialog-narrow" aria-labelledby="tx-modal-title">
        <div className="dialog-header">
          <h1 id="tx-modal-title" style={{ fontSize: '1.1rem', fontWeight: 700 }}>
            Ajouter une opération
          </h1>
          <button type="button" className="icon-btn" aria-label="Fermer" onClick={() => setTxModalOpen(false)}>
            <X size={16} />
          </button>
        </div>
        <div className="dialog-body">
          <form onSubmit={handleCreateTx} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="tx-type">Sens</label>
                <select
                  id="tx-type"
                  value={txType}
                  onChange={(e) => {
                    const t = e.target.value as TransactionType;
                    setTxType(t);
                    setTxCategory(t === 'inflow' ? 'Revenus' : 'Besoins essentiels');
                  }}
                >
                  <option value="outflow">Sortie (-)</option>
                  <option value="inflow">Entrée (+)</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="tx-amt">Montant (€)</label>
                <input
                  id="tx-amt"
                  type="number"
                  step="0.01"
                  required
                  autoFocus
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                />
              </div>
              <div className="field full">
                <label htmlFor="tx-label">Libellé</label>
                <input
                  id="tx-label"
                  required
                  value={txLabel}
                  onChange={(e) => setTxLabel(e.target.value)}
                  placeholder="Ex: Courses, Salaire, Achat CW8..."
                />
              </div>
              <div className="field">
                <label htmlFor="tx-acc">Compte</label>
                <select id="tx-acc" value={txAccountId} onChange={(e) => setTxAccountId(e.target.value)}>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="tx-date">Date</label>
                <input id="tx-date" type="date" required value={txDate} onChange={(e) => setTxDate(e.target.value)} />
              </div>
              <div className="field full">
                <label htmlFor="tx-cat">Catégorie</label>
                <select id="tx-cat" value={txCategory} onChange={(e) => setTxCategory(e.target.value)}>
                  {CASHFLOW_CATEGORIES.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', marginTop: 4 }}>
              <input type="checkbox" checked={txRecurring} onChange={(e) => setTxRecurring(e.target.checked)} />
              <span>Répéter automatiquement chaque mois</span>
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
              <button type="button" className="btn-secondary" onClick={() => setTxModalOpen(false)}>
                Annuler
              </button>
              <button type="submit" className="btn-gold">
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      </dialog>

      {/* Modal: Import CSV bancaire */}
      <dialog ref={csvDialogRef} className="finary-dialog" aria-labelledby="csv-modal-title">
        <div className="dialog-header">
          <h1 id="csv-modal-title" style={{ fontSize: '1.1rem', fontWeight: 700 }}>
            Importer un relevé bancaire (CSV)
          </h1>
          <button type="button" className="icon-btn" aria-label="Fermer" onClick={() => setCsvModalOpen(false)}>
            <X size={16} />
          </button>
        </div>
        <div className="dialog-body">
          <form onSubmit={handleImportCsv} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              Compatible BoursoBank, Fortuneo, Revolut, Trade Republic, N26, BNP, Crédit Agricole, Wise (CSV `;` ou `,`, dates FR/ISO, et fichiers <strong>.OFX</strong>). Les doublons sont ignorés automatiquement et les catégories sont détectées par mots-clés.
            </p>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="csv-acc">Compte cible</label>
                <select id="csv-acc" value={csvAccountId} onChange={(e) => setCsvAccountId(e.target.value)}>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.institution})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="csv-file">Fichier CSV / OFX</label>
                <input id="csv-file" type="file" accept=".csv,.txt,.ofx,.qif" onChange={handleFileUpload} />
              </div>
              <div className="field full">
                <label htmlFor="csv-raw">Ou collez votre CSV ici</label>
                <textarea
                  id="csv-raw"
                  rows={6}
                  required
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder={'Date;Libellé;Montant\n01/12/2026;SALAIRE ENTREPRISE;3548,00\n05/12/2026;CARREFOUR;-82,40'}
                />
              </div>
            </div>
            {csvResult && (
              <div style={{ color: 'var(--green)', fontSize: '0.86rem', fontWeight: 600 }}>{csvResult}</div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn-secondary" onClick={() => setCsvModalOpen(false)}>
                Fermer
              </button>
              <button type="submit" className="btn-gold">
                <Upload size={15} /> Importer & Catégoriser
              </button>
            </div>
          </form>
        </div>
      </dialog>
    </>
  );
};
