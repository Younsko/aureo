import React, { Suspense, lazy, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, PieChart, BarChart3, ArrowUpRight, Plus, TrendingUp, CreditCard } from 'lucide-react';
import type { AssetCategory, DashboardSummary } from '../../shared/types';
import type { ResolvedTheme } from '../utils/theme';
import { CATEGORY_CONFIG, formatEur, formatPct, formatSignedEur, formatSplitMoney } from '../utils/format';
import { AureoSelect } from './AureoSelect';
import { DonutChart, MiniSparkline, PatrimoineAreaChart } from './Charts';
import { VisualSlot } from './VisualSlot';

const AureoCard3D = lazy(() => import('./AureoCard3D'));

interface SyntheseViewProps {
  data: DashboardSummary;
  range: string;
  onChangeRange: (r: string) => void;
  categoryFilter: string;
  onChangeCategory: (c: string) => void;
  hideBalances: boolean;
  theme: ResolvedTheme;
  onNavigate: (tab: 'patrimoine' | 'budget' | 'analyse') => void;
  onQuickAdd: (cat: AssetCategory, institution?: string) => void;
}

const RANGES = ['1J', '7J', '1M', '1A', 'YTD', 'TOUT'] as const;

export const SyntheseView: React.FC<SyntheseViewProps> = ({
  data,
  range,
  onChangeRange,
  categoryFilter,
  onChangeCategory,
  hideBalances,
  theme,
  onNavigate,
  onQuickAdd,
}) => {
  const [metric, setMetric] = useState<'gross' | 'net' | 'financial'>('gross');
  const [chartMode, setChartMode] = useState<'value' | 'performance'>('value');
  const [allocView, setAllocView] = useState<'donut' | 'bar'>('donut');
  const [sortBy, setSortBy] = useState<'value' | 'gainEur' | 'gainPct'>('value');
  const [perfFilter, setPerfFilter] = useState<string>('all');
  const [carouselOffset, setCarouselOffset] = useState(0);

  const heroValue =
    metric === 'net' ? data.netWorth : metric === 'financial' ? data.financialWorth : data.grossWorth;
  const splitHero = formatSplitMoney(heroValue, hideBalances);

  const sortedAssets = useMemo(() => {
    const filtered =
      perfFilter === 'all' ? data.topAssets : data.topAssets.filter((a) => a.category === perfFilter);
    return [...filtered].sort((a, b) => {
      if (sortBy === 'gainEur') return b.gainEur - a.gainEur;
      if (sortBy === 'gainPct') return b.gainPct - a.gainPct;
      return b.totalValue - a.totalValue;
    });
  }, [data.topAssets, perfFilter, sortBy]);

  const visibleAssets = sortedAssets.slice(carouselOffset, carouselOffset + 5);

  if (data.accounts.length === 0) {
    return (
      <section className="hero-editorial">
        <VisualSlot slot="empty-portfolio" theme={theme} alt="Aureo patrimoine" />
        <div className="hero-editorial-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <span
              style={{
                alignSelf: 'flex-start',
                fontSize: '0.72rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                padding: '4px 10px',
                borderRadius: 999,
                background: 'rgba(255,255,255,0.14)',
              }}
            >
              Patrimoine réel · 0,00
            </span>
            <h1 style={{ fontSize: 'clamp(1.6rem, 2.8vw, 2.25rem)', fontWeight: 700, lineHeight: 1.15 }}>
              Construis ton patrimoine avec précision.
            </h1>
            <p style={{ margin: 0, color: 'var(--hero-text-muted)', maxWidth: 560, lineHeight: 1.55, fontSize: '0.92rem' }}>
              Connecte ou importe tes vrais comptes{' '}
              <strong>Interactive Brokers (IBKR)</strong>, <strong>Trade Republic</strong>, <strong>Revolut</strong>,{' '}
              <strong>BoursoBank</strong>, PEA, Cryptos ou Immobilier. Zéro donnée factice.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 4 }}>
              <button type="button" className="btn-gold" onClick={() => onQuickAdd('cto', 'Interactive Brokers')}>
                <TrendingUp size={15} /> Ajouter IBKR (CTO)
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{ background: 'rgba(255,255,255,0.12)', color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}
                onClick={() => onQuickAdd('cto', 'Trade Republic')}
              >
                <TrendingUp size={15} /> Trade Republic
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{ background: 'rgba(255,255,255,0.12)', color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}
                onClick={() => onQuickAdd('checking', 'Revolut')}
              >
                <CreditCard size={15} /> Revolut
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{ background: 'rgba(255,255,255,0.12)', color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}
                onClick={() => onQuickAdd('pea')}
              >
                <Plus size={15} /> Autre compte
              </button>
            </div>
          </div>

          <Suspense fallback={<div style={{ height: 184 }} />}>
            <AureoCard3D holderName={data.settings.user_name.toUpperCase()} subtitle="AUREO PRIVATE" />
          </Suspense>
        </div>
      </section>
    );
  }

  return (
    <>
      {/* Botanical Emerald & Obsidian Hero Banner + 3D Card */}
      <section className="hero-editorial">
        <VisualSlot slot="hero-botanical" theme={theme} alt="Fond botanique Aureo" />
        <div className="hero-editorial-grid">
          <div>
            <div style={{ fontSize: '0.78rem', color: 'var(--hero-text-muted)', marginBottom: 6, fontWeight: 500 }}>
              {metric === 'net'
                ? `Patrimoine net (dettes déduites : ${formatEur(data.totalLiabilities, hideBalances)})`
                : metric === 'financial'
                  ? 'Patrimoine financier liquide & investi'
                  : 'Patrimoine brut total'}
            </div>
            <div className="hero-figure tabular">
              <span>{splitHero.whole}</span>
              <span className="money-dec">{splitHero.decimals}</span>
            </div>
            <div className="delta-row" style={{ marginTop: 10 }}>
              <span
                className="tabular"
                style={{
                  padding: '3px 10px',
                  borderRadius: 999,
                  background: 'rgba(255,255,255,0.14)',
                  color: '#fff',
                  fontSize: '0.8rem',
                }}
              >
                {formatSignedEur(data.periodDelta, hideBalances)} ({formatPct(data.periodDeltaPct, hideBalances)}) · {range}
              </span>
            </div>
          </div>

          <Suspense fallback={<div style={{ height: 184 }} />}>
            <AureoCard3D holderName={data.settings.user_name.toUpperCase()} subtitle="AUREO WEALTH" />
          </Suspense>
        </div>
      </section>

      {/* 3-Column Private-Bank KPI Strip */}
      <div className="kpi-strip-3">
        <button
          type="button"
          className="card"
          style={{
            textAlign: 'left',
            borderColor: metric === 'net' ? 'var(--gold)' : undefined,
          }}
          onClick={() => setMetric('net')}
        >
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>Patrimoine net</div>
          <div className="tabular" style={{ fontSize: '1.35rem', fontWeight: 700, marginTop: 6 }}>
            {formatEur(data.netWorth, hideBalances)}
          </div>
        </button>

        <button
          type="button"
          className="card"
          style={{
            textAlign: 'left',
            borderColor: metric === 'gross' ? 'var(--gold)' : undefined,
          }}
          onClick={() => setMetric('gross')}
        >
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>Patrimoine brut</div>
          <div className="tabular" style={{ fontSize: '1.35rem', fontWeight: 700, marginTop: 6 }}>
            {formatEur(data.grossWorth, hideBalances)}
          </div>
        </button>

        <button
          type="button"
          className="card"
          style={{
            textAlign: 'left',
            borderColor: metric === 'financial' ? 'var(--gold)' : undefined,
          }}
          onClick={() => setMetric('financial')}
        >
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>Patrimoine financier</div>
          <div className="tabular" style={{ fontSize: '1.35rem', fontWeight: 700, marginTop: 6 }}>
            {formatEur(data.financialWorth, hideBalances)}
          </div>
        </button>
      </div>

      <div className="dashboard-grid">
        <section className="card">
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AureoSelect
                ariaLabel="Type de patrimoine"
                value={metric}
                onChange={(v) => setMetric(v as 'gross' | 'net' | 'financial')}
                options={[
                  { value: 'gross', label: 'Patrimoine brut' },
                  { value: 'net', label: 'Patrimoine net' },
                  { value: 'financial', label: 'Patrimoine financier' },
                ]}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <AureoSelect
                ariaLabel="Filtrer par catégorie"
                value={categoryFilter}
                onChange={onChangeCategory}
                options={[
                  { value: 'all', label: 'Toutes les catégories' },
                  ...Object.entries(CATEGORY_CONFIG).map(([key, cfg]) => ({
                    value: key,
                    label: cfg.label,
                    color: cfg.color,
                  })),
                ]}
              />

              <div className="pill-group" role="group" aria-label="Mode du graphique">
                <button
                  type="button"
                  className={`pill-btn ${chartMode === 'value' ? 'active' : ''}`}
                  onClick={() => setChartMode('value')}
                >
                  Valeur
                </button>
                <button
                  type="button"
                  className={`pill-btn ${chartMode === 'performance' ? 'active' : ''}`}
                  onClick={() => setChartMode('performance')}
                >
                  Performance
                </button>
              </div>
            </div>
          </div>

          <PatrimoineAreaChart
            snapshots={data.snapshots}
            metric={metric}
            mode={chartMode}
            hideBalances={hideBalances}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-start', marginTop: 12 }}>
            <div className="pill-group" role="group" aria-label="Période">
              {RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`pill-btn ${range === r ? 'active' : ''}`}
                  onClick={() => onChangeRange(r)}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div className="card-header">
            <h2 className="card-title">Allocation</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div className="pill-group">
                <button
                  type="button"
                  className={`pill-btn ${allocView === 'donut' ? 'active' : ''}`}
                  aria-label="Vue anneau"
                  onClick={() => setAllocView('donut')}
                >
                  <PieChart size={14} />
                </button>
                <button
                  type="button"
                  className={`pill-btn ${allocView === 'bar' ? 'active' : ''}`}
                  aria-label="Vue barres"
                  onClick={() => setAllocView('bar')}
                >
                  <BarChart3 size={14} />
                </button>
              </div>
              <button type="button" className="btn-secondary" onClick={() => onNavigate('patrimoine')}>
                Voir plus
              </button>
            </div>
          </div>

          {allocView === 'donut' ? (
            <DonutChart
              slices={data.allocation.map((a) => ({
                label: a.label,
                value: a.value,
                pct: a.pct,
                color: a.color,
              }))}
              centerTitle="Total"
              centerValue={formatEur(data.grossWorth, hideBalances)}
              hideBalances={hideBalances}
              onSelectSlice={() => onNavigate('patrimoine')}
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBlock: 'auto' }}>
              {data.allocation.map((a) => (
                <div key={a.category} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                    <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{a.label}</span>
                    <span className="tabular" style={{ color: 'var(--text-secondary)' }}>
                      {formatEur(a.value, hideBalances)} · {a.pct}%
                    </span>
                  </div>
                  <div style={{ height: 7, borderRadius: 99, background: 'var(--bg-input)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${Math.min(100, a.pct)}%`,
                        height: '100%',
                        background: a.color,
                        borderRadius: 99,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h2 className="card-title" style={{ fontSize: '1.05rem' }}>
              Ma performance
            </h2>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Plus-value latente totale:{' '}
              <strong
                className="tabular"
                style={{ color: data.totalGain >= 0 ? 'var(--green)' : 'var(--red)' }}
              >
                {formatSignedEur(data.totalGain, hideBalances)} ({formatPct(data.totalGainPct, hideBalances)})
              </strong>
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <AureoSelect
              ariaLabel="Trier les actifs"
              value={sortBy}
              onChange={(v) => setSortBy(v as 'value' | 'gainEur' | 'gainPct')}
              options={[
                { value: 'value', label: 'Trier : Valeur' },
                { value: 'gainEur', label: 'Trier : Plus-value' },
                { value: 'gainPct', label: 'Trier : Perf %' },
              ]}
            />

            <AureoSelect
              ariaLabel="Catégorie d'actifs"
              value={perfFilter}
              onChange={(v) => {
                setPerfFilter(v);
                setCarouselOffset(0);
              }}
              options={[
                { value: 'all', label: 'Toutes catégories' },
                ...Object.entries(CATEGORY_CONFIG).map(([k, v]) => ({
                  value: k,
                  label: v.shortLabel,
                  color: v.color,
                })),
              ]}
            />

            <button type="button" className="btn-secondary" onClick={() => onNavigate('patrimoine')}>
              Tout voir <ArrowUpRight size={14} />
            </button>

            <div style={{ display: 'flex', gap: 4 }}>
              <button
                type="button"
                className="icon-btn"
                aria-label="Actifs précédents"
                disabled={carouselOffset === 0}
                onClick={() => setCarouselOffset((o) => Math.max(0, o - 1))}
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="Actifs suivants"
                disabled={carouselOffset + 5 >= sortedAssets.length}
                onClick={() => setCarouselOffset((o) => Math.min(Math.max(0, sortedAssets.length - 5), o + 1))}
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </div>

        {visibleAssets.length === 0 ? (
          <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.86rem' }}>
            Aucun actif d’investissement ajouté pour le moment.
          </div>
        ) : (
          <div className="perf-grid">
            {visibleAssets.map((asset) => {
              const positive = asset.gainEur >= 0;
              const cfg = CATEGORY_CONFIG[asset.category];
              return (
                <div key={asset.id} className="perf-card">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <div
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: '50%',
                        background: `${cfg?.color || '#E2BE7F'}22`,
                        border: `1px solid ${cfg?.color || '#E2BE7F'}55`,
                        display: 'grid',
                        placeItems: 'center',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        color: cfg?.color || '#E2BE7F',
                        flexShrink: 0,
                      }}
                    >
                      {(asset.ticker || asset.name).slice(0, 3).toUpperCase()}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <span
                          style={{
                            fontWeight: 600,
                            fontSize: '0.86rem',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {asset.name}
                        </span>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', flexShrink: 0 }}>
                          #{asset.rank}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                        {asset.isin || asset.ticker || cfg?.label}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
                    <div>
                      <div className="tabular" style={{ fontSize: '1.05rem', fontWeight: 700 }}>
                        {formatEur(asset.totalValue, hideBalances)}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                        <span
                          className="tabular"
                          style={{
                            fontSize: '0.76rem',
                            fontWeight: 600,
                            color: positive ? 'var(--green)' : 'var(--red)',
                          }}
                        >
                          {formatSignedEur(asset.gainEur, hideBalances)}
                        </span>
                        <span className={positive ? 'badge-pos tabular' : 'badge-neg tabular'}>
                          {formatPct(asset.gainPct, hideBalances)}
                        </span>
                      </div>
                    </div>
                    <MiniSparkline data={asset.sparkline} positive={positive} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
};
