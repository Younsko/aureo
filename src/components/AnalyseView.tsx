import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Coins,
  Compass,
  Globe2,
  Info,
  Layers,
  Percent,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react';
import type { AssetCategory, DashboardSummary, UiMode } from '../../shared/types';
import { apiFetch } from '../utils/api';
import { formatEur } from '../utils/format';
import { AureoSwitch } from './AureoSwitch';
import { HelpTip } from './HelpTip';
import { OrdersBenchmarkSection } from './OrdersBenchmarkSection';

interface LookThroughPayload {
  coveredPct: number;
  regions: { name: string; valueEur: number; pct: number }[];
  sectors: { name: string; valueEur: number; pct: number }[];
  topExposures: {
    name: string;
    ticker: string;
    valueEur: number;
    pct: number;
    sources: string[];
    overlap: boolean;
  }[];
}

interface HealthCheckIssue {
  id: string;
  severity: 'info' | 'warning';
  title: string;
  details: string;
}

interface AnalyticsPayload {
  annualDividends: number;
  monthlyDividends: number;
  currentYieldPct: number;
  yieldOnCostPct: number;
  upcomingDividends12m: {
    monthIndex: number;
    label: string;
    amount: number;
    sources: string[];
  }[];
  annualFees: number;
  avgFeePct: number;
  feeImpact10y: number;
  feeImpact20y: number;
  dividendAssets: { name: string; ticker: string | null; annualDividend: number; yieldPct: number; months: number[] }[];
  feeAssets: { name: string; annualFee: number; feePct: number; value: number }[];
  currencies: { currency: string; value: number; pct: number }[];
  emergencyFund: {
    liquidCash: number;
    avgMonthlyEssentialOutflow: number;
    monthsCovered: number;
    recommendedMin: number;
    recommendedTarget: number;
    hasRealCashflowData: boolean;
  };
  cashflowStats: {
    avgMonthlyInflow: number;
    avgMonthlyOutflow: number;
    avgMonthlySavings: number;
    savingsRatePct: number;
  };
  allocationByCategory: { category: AssetCategory; label: string; value: number; pct: number }[];
  wealthScore: {
    total: number;
    emergencyPts: number;
    diversificationPts: number;
    feePts: number;
    debtPts: number;
  };
}

type RiskProfile = 'prudent' | 'equilibre' | 'dynamique' | 'agressif';
type Horizon = 'short' | 'medium' | 'long' | 'very_long';
type Priority = 'growth' | 'income' | 'security' | 'crypto';

export const AnalyseView: React.FC<{
  dashboard: DashboardSummary;
  hideBalances: boolean;
  islamicMode?: boolean;
  uiMode?: UiMode;
}> = ({ dashboard, hideBalances, islamicMode = false, uiMode = 'expert' }) => {
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [lookThrough, setLookThrough] = useState<LookThroughPayload | null>(null);
  const [healthIssues, setHealthIssues] = useState<HealthCheckIssue[]>([]);
  const [subTab, setSubTab] = useState<'health' | 'allocator' | 'dividends' | 'fees' | 'lookthrough' | 'benchmark'>('health');
  const [targetMonths, setTargetMonths] = useState(6);
  const [customBurn, setCustomBurn] = useState<string>('');

  // Criteria Allocator state
  const [risk, setRisk] = useState<RiskProfile>('dynamique');
  const [horizon, setHorizon] = useState<Horizon>('long');
  const [priority, setPriority] = useState<Priority>('growth');
  const [amountToInvest, setAmountToInvest] = useState<string>('1000');
  const [prioritizeEmergency, setPrioritizeEmergency] = useState<boolean>(false);

  useEffect(() => {
    apiFetch<AnalyticsPayload>('/api/analytics')
      .then((res) => {
        setAnalytics(res);
        if (res.cashflowStats.avgMonthlySavings > 100) {
          setAmountToInvest(String(Math.round(res.cashflowStats.avgMonthlySavings)));
        }
      })
      .catch(() => {});
    apiFetch<LookThroughPayload>('/api/lookthrough').then(setLookThrough).catch(() => {});
    apiFetch<{ issues: HealthCheckIssue[] }>('/api/health-check')
      .then((res) => setHealthIssues(res.issues || []))
      .catch(() => {});
  }, [dashboard.grossWorth]);

  const emergencyCalc = useMemo(() => {
    if (!analytics) return null;
    const burn =
      Number(customBurn) > 0
        ? Number(customBurn)
        : analytics.emergencyFund.avgMonthlyEssentialOutflow > 0
          ? analytics.emergencyFund.avgMonthlyEssentialOutflow
          : 1800;
    const liquid = analytics.emergencyFund.liquidCash;
    const months = burn > 0 ? liquid / burn : 0;
    const targetEur = burn * targetMonths;
    const gap = targetEur - liquid;
    return { burn, liquid, months, targetEur, gap };
  }, [analytics, customBurn, targetMonths]);

  // Dynamic Target Allocation Engine based on User Criteria
  const allocationPlan = useMemo(() => {
    if (!analytics) return null;

    // Base target weights across buckets: [Livrets/Cash, Bourse (PEA/CTO/AV), Immo, Crypto, Métaux]
    const targets: Record<string, { label: string; pct: number; hint: string; color: string }> = islamicMode
      ? {
          cash: {
            label: 'Liquidités sans Riba (Compte courant)',
            pct: 15,
            hint: 'Matelas de sécurité sans intérêts',
            color: '#34D399',
          },
          stocks: {
            label: 'ETFs Halal & Actions conformes (CTO IBKR/TR)',
            pct: 55,
            hint: 'HIWS, ISWD, IGDA, SPUS (MSCI/AAOIFI)',
            color: '#E8C082',
          },
          realestate: {
            label: 'Immobilier physique & SCPI conformes',
            pct: 15,
            hint: 'Immobilier sans emprunt à Riba',
            color: '#A78BFA',
          },
          crypto: {
            label: 'Cryptomonnaies (BTC / ETH)',
            pct: 10,
            hint: 'Bitcoin, Ethereum via Ledger/Kraken',
            color: '#FB923C',
          },
          metals: {
            label: 'Or physique & Sukuk (GOLD.PA / SPSK)',
            pct: 5,
            hint: 'Or alloué LBMA & Sukuk',
            color: '#FBBF24',
          },
        }
      : {
          cash: { label: 'Liquidités & Livrets (Livret A / LDDS)', pct: 15, hint: 'Matelas de sécurité sans risque', color: '#34D399' },
          stocks: { label: 'Actions & ETFs (PEA / IBKR / Trade Republic)', pct: 55, hint: 'MSCI World (CW8/VWCE), S&P 500, Actions', color: '#E8C082' },
          realestate: { label: 'Immobilier & SCPI / Assurance Vie', pct: 15, hint: 'SCPI, Fonds Euros, Pierre', color: '#A78BFA' },
          crypto: { label: 'Cryptomonnaies (BTC / ETH)', pct: 10, hint: 'Bitcoin, Ethereum via Ledger/Kraken', color: '#FB923C' },
          metals: { label: 'Métaux précieux (Or physique / ETC)', pct: 5, hint: 'Couverture inflation (GOLD.PA)', color: '#FBBF24' },
        };

    if (risk === 'prudent') {
      targets.cash.pct = 35;
      targets.stocks.pct = 30;
      targets.realestate.pct = 25;
      targets.crypto.pct = 2;
      targets.metals.pct = 8;
    } else if (risk === 'equilibre') {
      targets.cash.pct = 20;
      targets.stocks.pct = 48;
      targets.realestate.pct = 20;
      targets.crypto.pct = 7;
      targets.metals.pct = 5;
    } else if (risk === 'dynamique') {
      targets.cash.pct = 10;
      targets.stocks.pct = 62;
      targets.realestate.pct = 12;
      targets.crypto.pct = 12;
      targets.metals.pct = 4;
    } else {
      targets.cash.pct = 5;
      targets.stocks.pct = 65;
      targets.realestate.pct = 5;
      targets.crypto.pct = 20;
      targets.metals.pct = 5;
    }

    if (horizon === 'short') {
      targets.cash.pct += 25;
      targets.stocks.pct = Math.max(10, targets.stocks.pct - 20);
      targets.crypto.pct = Math.max(0, targets.crypto.pct - 5);
    } else if (horizon === 'very_long') {
      targets.stocks.pct += 8;
      targets.cash.pct = Math.max(5, targets.cash.pct - 8);
    }

    if (priority === 'income') {
      targets.realestate.pct += 10;
      targets.stocks.pct = Math.max(20, targets.stocks.pct - 5);
      targets.crypto.pct = Math.max(0, targets.crypto.pct - 5);
      targets.stocks.hint = 'ETFs distribuants, Aristocrates dividendes, Obligations';
    } else if (priority === 'crypto') {
      targets.crypto.pct += 10;
      targets.realestate.pct = Math.max(0, targets.realestate.pct - 10);
    } else if (priority === 'security') {
      targets.cash.pct += 10;
      targets.metals.pct += 5;
      targets.stocks.pct = Math.max(15, targets.stocks.pct - 10);
      targets.crypto.pct = Math.max(0, targets.crypto.pct - 5);
    }

    // Normalize to 100%
    const sumPct = Object.values(targets).reduce((s, t) => s + t.pct, 0) || 100;
    for (const key of Object.keys(targets)) {
      targets[key].pct = Number(((targets[key].pct / sumPct) * 100).toFixed(1));
    }

    // Compute current bucket amounts
    const catMap = new Map(analytics.allocationByCategory.map((c) => [c.category, c.value]));
    const currentBuckets: Record<string, number> = {
      cash: (catMap.get('checking') ?? 0) + (catMap.get('savings') ?? 0),
      stocks: (catMap.get('pea') ?? 0) + (catMap.get('cto') ?? 0) + (catMap.get('startup') ?? 0),
      realestate: (catMap.get('real_estate') ?? 0) + (catMap.get('assurance_vie') ?? 0),
      crypto: catMap.get('crypto') ?? 0,
      metals: (catMap.get('metals') ?? 0) + (catMap.get('other') ?? 0),
    };

    const totalGross = Object.values(currentBuckets).reduce((s, v) => s + v, 0);
    const budget = Math.max(0, Number(amountToInvest) || 0);

    // Only top up emergency fund first if user explicitly enabled that option!
    const emergencyGap = Math.max(0, emergencyCalc?.gap ?? 0);
    let remainingBudget = budget;
    const cashTopUp = prioritizeEmergency ? Math.min(remainingBudget, emergencyGap) : 0;
    remainingBudget -= cashTopUp;

    const rows = Object.entries(targets).map(([key, t]) => {
      const currentEur = currentBuckets[key] ?? 0;
      const currentPct = totalGross > 0 ? (currentEur / totalGross) * 100 : 0;
      const idealFutureEur = (totalGross + budget) * (t.pct / 100);
      const deficitEur = Math.max(0, idealFutureEur - currentEur);
      return {
        key,
        ...t,
        currentEur,
        currentPct: Number(currentPct.toFixed(1)),
        deficitEur,
      };
    });

    const totalDeficit = rows.reduce((s, r) => s + r.deficitEur, 0);
    const recommendations = rows.map((r) => {
      let suggestedEur = 0;
      if (r.key === 'cash' && cashTopUp > 0) {
        suggestedEur += cashTopUp;
      }
      if (remainingBudget > 0) {
        if (totalDeficit > 0) {
          suggestedEur += (r.deficitEur / totalDeficit) * remainingBudget;
        } else {
          suggestedEur += (r.pct / 100) * remainingBudget;
        }
      }
      return {
        ...r,
        suggestedEur: Math.round(suggestedEur),
      };
    });

    return { recommendations, emergencyGap, cashTopUp };
  }, [analytics, risk, horizon, priority, amountToInvest, emergencyCalc, islamicMode, prioritizeEmergency]);

  if (!analytics || !emergencyCalc) return null;

  const maxDivMonth = Math.max(...analytics.upcomingDividends12m.map((m) => m.amount), 1);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: '1.35rem', fontWeight: 700 }}>Analyse & Stratégie Patrimoniale</h1>
          <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Épargne de précaution, allocation optimale selon tes critères, dividendes à venir et frais cachés
          </p>
        </div>

        <div className="pill-group" role="tablist">
          <button type="button" className={`pill-btn ${subTab === 'health' ? 'active' : ''}`} onClick={() => setSubTab('health')}>
            Bilan & Précaution
          </button>
          <button type="button" className={`pill-btn ${subTab === 'allocator' ? 'active' : ''}`} onClick={() => setSubTab('allocator')}>
            Où investir (Critères)
          </button>
          <button type="button" className={`pill-btn ${subTab === 'dividends' ? 'active' : ''}`} onClick={() => setSubTab('dividends')}>
            Dividendes & Rendement
          </button>
          <button type="button" className={`pill-btn ${subTab === 'fees' ? 'active' : ''}`} onClick={() => setSubTab('fees')}>
            Scanner de Frais
          </button>
          <button type="button" className={`pill-btn ${subTab === 'lookthrough' ? 'active' : ''}`} onClick={() => setSubTab('lookthrough')}>
            Look-Through & Santé{healthIssues.length > 0 ? ` (${healthIssues.length})` : ''}
          </button>
          <button type="button" className={`pill-btn ${subTab === 'benchmark' ? 'active' : ''}`} onClick={() => setSubTab('benchmark')}>
            Ordres & Benchmark
          </button>
        </div>
      </div>

      {/* Top 4 KPI summary */}
      <div className="perf-grid">
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
            <Compass size={16} color="var(--gold)" /> Score Patrimonial
            <HelpTip
              label="Score Patrimonial"
              text="Note sur 100 combinant matelas de précaution (30 pts), diversification (30 pts), faiblesse des frais (20 pts) et maîtrise de l’endettement (20 pts)."
            />
          </div>
          <div className="tabular" style={{ fontSize: '1.65rem', fontWeight: 700, marginTop: 8, color: 'var(--gold)' }}>
            {analytics.wealthScore.total} / 100
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Précaution {analytics.wealthScore.emergencyPts}/30 · Diversif {analytics.wealthScore.diversificationPts}/30
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
            <ShieldCheck size={16} color={emergencyCalc.months >= 3 ? 'var(--green)' : 'var(--gold)'} /> Matelas de sécurité
            <HelpTip
              label="Matelas de sécurité"
              text="Nombre de mois de dépenses essentielles couverts par tes liquidités disponibles immédiatement (comptes courants + livrets)."
            />
          </div>
          <div
            className="tabular"
            style={{
              fontSize: '1.65rem',
              fontWeight: 700,
              marginTop: 8,
              color: emergencyCalc.months >= targetMonths ? 'var(--green)' : emergencyCalc.months >= 3 ? 'var(--gold)' : 'var(--red)',
            }}
          >
            {emergencyCalc.months.toFixed(1).replace('.', ',')} mois
          </div>
          <div className="tabular" style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Liquidités : {formatEur(emergencyCalc.liquid, hideBalances)}
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
            <Coins size={16} color="var(--green)" /> Dividendes & Revenus / an
            <HelpTip
              label="Yield on Cost"
              text="Yield actuel = dividendes / valeur aujourd’hui. Yield sur PRU (Yield on Cost) = dividendes rapportés à ton prix d’achat initial."
            />
          </div>
          <div className="tabular" style={{ fontSize: '1.65rem', fontWeight: 700, marginTop: 8, color: 'var(--green)' }}>
            {formatEur(analytics.annualDividends, hideBalances)}
          </div>
          <div className="tabular" style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Yield actuel {analytics.currentYieldPct}% · Sur PRU {analytics.yieldOnCostPct}%
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
            <Percent size={16} color="var(--red)" /> Frais annuels & Impact 20 ans
          </div>
          <div className="tabular" style={{ fontSize: '1.65rem', fontWeight: 700, marginTop: 8, color: analytics.annualFees > 0 ? 'var(--red)' : 'var(--text-primary)' }}>
            {analytics.annualFees > 0 ? `-${formatEur(analytics.annualFees, hideBalances)}` : formatEur(0, hideBalances)}
          </div>
          <div className="tabular" style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Coût sur 20 ans : {analytics.feeImpact20y > 0 ? `-${formatEur(analytics.feeImpact20y, hideBalances)}` : formatEur(0, hideBalances)}
          </div>
        </div>
      </div>

      {subTab === 'health' && (
        <div className="dashboard-grid">
          {/* Emergency Fund Card */}
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="card-header" style={{ marginBottom: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <ShieldCheck size={18} color="var(--gold)" />
                <h2 className="card-title">Épargne de précaution (Matelas de sécurité)</h2>
              </div>
              <span className={emergencyCalc.gap <= 0 ? 'badge-pos' : 'badge-neg'}>
                {emergencyCalc.gap <= 0 ? 'Objectif atteint' : `Manque ${formatEur(emergencyCalc.gap, hideBalances)}`}
              </span>
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="ef-months">Objectif de sécurité : {targetMonths} mois de dépenses</label>
                <input
                  id="ef-months"
                  type="range"
                  min="3"
                  max="12"
                  step="1"
                  value={targetMonths}
                  onChange={(e) => setTargetMonths(Number(e.target.value))}
                />
              </div>
              <div className="field">
                <label htmlFor="ef-burn">
                  Dépenses mensuelles de base (€){' '}
                  {analytics.emergencyFund.hasRealCashflowData ? '(auto Cashflow)' : '(estimation)'}
                </label>
                <input
                  id="ef-burn"
                  type="number"
                  value={customBurn}
                  onChange={(e) => setCustomBurn(e.target.value)}
                  placeholder={String(Math.round(emergencyCalc.burn))}
                />
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: 6 }}>
                <span>Couverture actuelle : {formatEur(emergencyCalc.liquid, hideBalances)}</span>
                <span className="tabular" style={{ color: 'var(--gold)' }}>
                  Cible ({targetMonths} mois) : {formatEur(emergencyCalc.targetEur, hideBalances)}
                </span>
              </div>
              <div style={{ height: 10, borderRadius: 99, background: 'var(--bg-surface-soft)', overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${Math.min(100, (emergencyCalc.liquid / Math.max(1, emergencyCalc.targetEur)) * 100)}%`,
                    height: '100%',
                    background:
                      emergencyCalc.months >= targetMonths
                        ? '#22C55E'
                        : emergencyCalc.months >= 3
                          ? '#E8C082'
                          : '#EF4444',
                    borderRadius: 99,
                  }}
                />
              </div>
            </div>

            <div
              className="surface-soft"
              style={{
                fontSize: '0.84rem',
                color: 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
              }}
            >
              {emergencyCalc.gap <= 0 ? (
                <>
                  <CheckCircle2 size={18} color="var(--green)" style={{ flexShrink: 0 }} />
                  <span>
                    Tu disposes d’un excédent de <strong style={{ color: 'var(--green)' }}>{formatEur(-emergencyCalc.gap, hideBalances)}</strong> au-dessus de ton matelas de sécurité : ce surplus peut être investi sur PEA/CTO.
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangle size={18} color="var(--gold)" style={{ flexShrink: 0 }} />
                  <span>
                    Priorité recommandée : sécurise encore <strong style={{ color: 'var(--gold)' }}>{formatEur(emergencyCalc.gap, hideBalances)}</strong> sur un Livret A / LDDS / Compte rémunéré Trade Republic avant d’augmenter le risque.
                  </span>
                </>
              )}
            </div>
          </section>

          {/* Currency & Balance Sheet */}
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="card-header" style={{ marginBottom: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Globe2 size={18} color="#60A5FA" />
                <h2 className="card-title">Exposition Devises & Bilan</h2>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {analytics.currencies.length === 0 && (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>Ajoute des actifs pour voir la répartition par devise.</p>
              )}
              {analytics.currencies.map((c) => (
                <div key={c.currency} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem' }}>
                    <span style={{ fontWeight: 600 }}>{c.currency}</span>
                    <span className="tabular" style={{ color: 'var(--text-secondary)' }}>
                      {formatEur(c.value, hideBalances)} · {c.pct} %
                    </span>
                  </div>
                  <div style={{ height: 6, borderRadius: 99, background: 'var(--bg-surface-soft)', overflow: 'hidden' }}>
                    <div style={{ width: `${c.pct}%`, height: '100%', background: '#60A5FA', borderRadius: 99 }} />
                  </div>
                </div>
              ))}
            </div>

            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Épargne mensuelle moy.</div>
                <div className="tabular" style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--green)' }}>
                  {formatEur(analytics.cashflowStats.avgMonthlySavings, hideBalances)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span>Endettement (LTV)</span>
                  <HelpTip
                    label="Endettement LTV"
                    text="Loan-to-Value : ratio Dettes totales / Patrimoine brut. Un ratio inférieur à 50 % indique un levier maîtrisé."
                  />
                </div>
                <div className="tabular" style={{ fontSize: '1.1rem', fontWeight: 700 }}>
                  {dashboard.grossWorth > 0
                    ? `${((dashboard.totalLiabilities / dashboard.grossWorth) * 100).toFixed(1).replace('.', ',')} %`
                    : '0 %'}
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {subTab === 'allocator' && allocationPlan && (
        <div className="dashboard-grid">
          <section className="card">
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Target size={18} color="var(--gold)" />
                <h2 className="card-title">Mes critères d’investissement</h2>
                {islamicMode && <span className="brand-badge">Mode Halal</span>}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="field">
                <label>Profil de risque</label>
                <div className="pill-group" style={{ flexWrap: 'wrap' }}>
                  {(
                    [
                      ['prudent', 'Prudent'],
                      ['equilibre', 'Équilibré'],
                      ['dynamique', 'Dynamique'],
                      ['agressif', 'Agressif'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button key={val} type="button" className={`pill-btn ${risk === val ? 'active' : ''}`} onClick={() => setRisk(val)}>
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label>Horizon de placement</label>
                <div className="pill-group" style={{ flexWrap: 'wrap' }}>
                  {(
                    [
                      ['short', '< 3 ans'],
                      ['medium', '3 – 8 ans'],
                      ['long', '8 – 15 ans'],
                      ['very_long', '15+ ans'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button key={val} type="button" className={`pill-btn ${horizon === val ? 'active' : ''}`} onClick={() => setHorizon(val)}>
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label>Priorité stratégique</label>
                <div className="pill-group" style={{ flexWrap: 'wrap' }}>
                  {(
                    [
                      ['growth', 'Croissance ETF'],
                      ['income', 'Dividendes / Rente'],
                      ['security', 'Sécurité / Or'],
                      ['crypto', 'Conviction Crypto'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button key={val} type="button" className={`pill-btn ${priority === val ? 'active' : ''}`} onClick={() => setPriority(val)}>
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label htmlFor="crit-amt">Montant à placer (€)</label>
                <input
                  id="crit-amt"
                  type="number"
                  min="0"
                  step="50"
                  value={amountToInvest}
                  onChange={(e) => setAmountToInvest(e.target.value)}
                />
              </div>

              <AureoSwitch
                id="sw-prioritize-ef"
                checked={prioritizeEmergency}
                onChange={setPrioritizeEmergency}
                label="Compléter mon matelas de sécurité en priorité"
                description={
                  allocationPlan.emergencyGap > 0
                    ? `Optionnel : alloue d’abord vers tes liquidités (${formatEur(allocationPlan.emergencyGap, hideBalances)} sous la cible ${targetMonths} mois).`
                    : 'Ton matelas de sécurité est déjà au-dessus de ton objectif.'
                }
              />
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={18} color="var(--gold)" />
                <h2 className="card-title">Où placer tes {formatEur(Number(amountToInvest) || 0, hideBalances)} aujourd’hui</h2>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {allocationPlan.recommendations.map((rec) => (
                <div
                  key={rec.key}
                  className="surface-soft"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ width: 9, height: 9, borderRadius: '50%', background: rec.color }} />
                      <strong style={{ fontSize: '0.88rem' }}>{rec.label}</strong>
                    </div>
                    <span
                      className="tabular"
                      style={{
                        fontWeight: 700,
                        color: rec.suggestedEur > 0 ? 'var(--gold)' : 'var(--text-muted)',
                        fontSize: '0.96rem',
                      }}
                    >
                      +{formatEur(rec.suggestedEur, hideBalances)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                    <span>{rec.hint}</span>
                    <span className="tabular" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                      Actuel : {rec.currentPct}% → Cible : {rec.pct}%
                    </span>
                  </div>
                  <div style={{ height: 6, borderRadius: 99, background: 'var(--bg-input)', overflow: 'hidden', position: 'relative' }}>
                    <div style={{ width: `${Math.min(100, rec.currentPct)}%`, height: '100%', background: rec.color, borderRadius: 99 }} />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {subTab === 'dividends' && (
        <div className="dashboard-grid">
          <section className="card">
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CalendarDays size={18} color="var(--green)" />
                <h2 className="card-title">Calendrier des dividendes à venir (12 mois)</h2>
              </div>
              <span className="tabular" style={{ fontWeight: 700, color: 'var(--green)' }}>
                ~{formatEur(analytics.monthlyDividends, hideBalances)} / mois
              </span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
                gap: 8,
                alignItems: 'end',
                height: 210,
                paddingTop: 20,
              }}
            >
              {analytics.upcomingDividends12m.map((m) => {
                const barH = Math.max(6, Math.round((m.amount / maxDivMonth) * 140));
                return (
                  <div
                    key={m.label}
                    title={m.sources.length > 0 ? m.sources.join(', ') : 'Aucun versement prévu'}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      gap: 6,
                      height: '100%',
                    }}
                  >
                    <span className="tabular" style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                      {m.amount > 0 ? (hideBalances ? '••' : `${Math.round(m.amount)}€`) : ''}
                    </span>
                    <div
                      style={{
                        width: '100%',
                        maxWidth: 28,
                        height: barH,
                        borderRadius: '6px 6px 2px 2px',
                        background: m.amount > 0 ? 'linear-gradient(180deg, #34D399, #15803D)' : 'var(--bg-surface-soft)',
                      }}
                    />
                    <span style={{ fontSize: '0.66rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {m.label.split(' ')[0]}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Sources de rendement ({analytics.dividendAssets.length})</h2>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {analytics.dividendAssets.length === 0 && (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  Aucun actif à dividende renseigné. Ajoute des actions/ETFs distribuants ou renseigne le rendement % d’un actif (Livret, SCPI, Fonds Euros) pour voir le calendrier.
                </p>
              )}
              {analytics.dividendAssets.map((d) => (
                <div key={d.name} className="cat-row">
                  <div>
                    <div style={{ fontWeight: 600 }}>{d.name}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      Rendement : {d.yieldPct.toFixed(2)} % · Versement(s) mois {d.months.join(', ')}
                    </div>
                  </div>
                  <div className="tabular" style={{ fontWeight: 700, color: 'var(--green)' }}>
                    +{formatEur(d.annualDividend, hideBalances)} / an
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {subTab === 'fees' && (
        <div className="dashboard-grid">
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Impact des frais sur ton patrimoine (base 7 % / an)</h2>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12 }}>
              <div className="surface-soft">
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>Frais / an</div>
                <div className="tabular" style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--red)', marginTop: 6 }}>
                  -{formatEur(analytics.annualFees, hideBalances)}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{analytics.avgFeePct}% pondéré</div>
              </div>
              <div className="surface-soft">
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>Perte à 10 ans</div>
                <div className="tabular" style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--red)', marginTop: 6 }}>
                  -{formatEur(analytics.feeImpact10y, hideBalances)}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Intérêts composés perdus</div>
              </div>
              <div className="surface-soft">
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>Perte à 20 ans</div>
                <div className="tabular" style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--red)', marginTop: 6 }}>
                  -{formatEur(analytics.feeImpact20y, hideBalances)}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Surperformance perdue</div>
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Détail des frais par actif</h2>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {analytics.feeAssets.length === 0 && (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Aucun frais annuel détecté.</p>
              )}
              {analytics.feeAssets.map((f) => (
                <div key={f.name} className="cat-row">
                  <div>
                    <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span>{f.name}</span>
                      {f.feePct > 0.8 && <span className="badge-neg">Frais élevés</span>}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {f.feePct.toFixed(2)} % sur {formatEur(f.value, hideBalances)}
                    </div>
                  </div>
                  <div className="tabular" style={{ fontWeight: 700, color: 'var(--red)' }}>
                    -{formatEur(f.annualFee, hideBalances)} / an
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
      {subTab === 'lookthrough' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Health Check Diagnostic */}
          <section className="card">
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Activity size={18} color="var(--emerald)" />
                <h2 className="card-title">Health Check & Qualité des données</h2>
                {uiMode === 'simple' && <span className="brand-badge">Diagnostic auto</span>}
              </div>
              <span className={healthIssues.length === 0 ? 'badge-pos' : 'badge-neg'}>
                {healthIssues.length === 0 ? 'Sain (0 alerte)' : `${healthIssues.length} point(s) à vérifier`}
              </span>
            </div>

            {healthIssues.length === 0 ? (
              <div className="surface-soft" style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.86rem' }}>
                <CheckCircle2 size={18} color="var(--green)" style={{ flexShrink: 0 }} />
                <span>
                  Aucune anomalie détectée : tes PRU, synchronisations, concentrations et virements internes sont propres.
                </span>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {healthIssues.map((issue) => (
                  <div
                    key={issue.id}
                    className="surface-soft"
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 10,
                      borderColor: issue.severity === 'warning' ? 'rgba(230, 194, 122, 0.45)' : 'var(--border-subtle)',
                    }}
                  >
                    {issue.severity === 'warning' ? (
                      <AlertTriangle size={17} color="var(--gold)" style={{ flexShrink: 0, marginTop: 2 }} />
                    ) : (
                      <Info size={17} color="var(--emerald)" style={{ flexShrink: 0, marginTop: 2 }} />
                    )}
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{issue.title}</div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 2 }}>{issue.details}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* ETF Look-Through Transparency */}
          <div className="dashboard-grid">
            <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="card-header" style={{ marginBottom: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Layers size={18} color="var(--emerald)" />
                  <h2 className="card-title">Transparence Look-Through (Régions & Secteurs)</h2>
                  <HelpTip
                    label="Look-Through ETF"
                    text="Décompose tes ETFs (HIWS, ISWD, CW8, SPUS, ESE, GOLD.PA…) en exposition réelle par zone géographique, secteur et entreprise sous-jacente."
                  />
                </div>
                {lookThrough && (
                  <span className="brand-badge">Couverture : {lookThrough.coveredPct} %</span>
                )}
              </div>

              {!lookThrough || (lookThrough.regions.length === 0 && lookThrough.sectors.length === 0) ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: 0 }}>
                  Ajoute des ETFs (ex: HIWS.L, ISWD.L, CW8.PA, SPUS) ou actions pour décomposer ton exposition réelle par région et secteur.
                </p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 18 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Zones géographiques</div>
                    {lookThrough.regions.map((r) => (
                      <div key={r.name} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                          <span style={{ fontWeight: 500 }}>{r.name}</span>
                          <span className="tabular" style={{ color: 'var(--text-secondary)' }}>
                            {r.pct} % · {formatEur(r.valueEur, hideBalances)}
                          </span>
                        </div>
                        <div style={{ height: 6, borderRadius: 99, background: 'var(--bg-surface-soft)', overflow: 'hidden' }}>
                          <div style={{ width: `${Math.min(100, r.pct)}%`, height: '100%', background: 'var(--emerald)', borderRadius: 99 }} />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Secteurs économiques</div>
                    {lookThrough.sectors.map((s) => (
                      <div key={s.name} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                          <span style={{ fontWeight: 500 }}>{s.name}</span>
                          <span className="tabular" style={{ color: 'var(--text-secondary)' }}>
                            {s.pct} % · {formatEur(s.valueEur, hideBalances)}
                          </span>
                        </div>
                        <div style={{ height: 6, borderRadius: 99, background: 'var(--bg-surface-soft)', overflow: 'hidden' }}>
                          <div style={{ width: `${Math.min(100, s.pct)}%`, height: '100%', background: 'var(--gold)', borderRadius: 99 }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="card-header" style={{ marginBottom: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Globe2 size={18} color="var(--gold)" />
                  <h2 className="card-title">Top Entreprises & Chevauchements</h2>
                </div>
              </div>

              {!lookThrough || lookThrough.topExposures.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', margin: 0 }}>
                  Dès que tu détiens un ETF et/ou des actions, Aureo détecte automatiquement si une entreprise (ex: Microsoft, NVIDIA, Apple) se cumule sur plusieurs lignes.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {lookThrough.topExposures.map((c) => (
                    <div key={c.ticker} className="cat-row">
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '0.86rem', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span>{c.name}</span>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{c.ticker}</span>
                          {c.overlap && <span className="badge-neg">Chevauchement ({c.sources.length})</span>}
                        </div>
                        <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                          Via : {c.sources.join(' + ')}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div className="tabular" style={{ fontWeight: 700, fontSize: '0.88rem' }}>{c.pct} %</div>
                        <div className="tabular" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          {formatEur(c.valueEur, hideBalances)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {subTab === 'benchmark' && (
        <OrdersBenchmarkSection
          accounts={dashboard.accounts}
          hideBalances={hideBalances}
          islamicMode={islamicMode}
        />
      )}
    </div>
  );
};
