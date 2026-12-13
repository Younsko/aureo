import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, PieChart, BarChart3, ArrowUpRight } from 'lucide-react';
import type { DashboardSummary } from '../../shared/types';
import { CATEGORY_CONFIG, formatEur, formatPct, formatSignedEur } from '../utils/format';
import { DonutChart, MiniSparkline, PatrimoineAreaChart } from './Charts';

interface SyntheseViewProps {
  data: DashboardSummary;
  range: string;
  onChangeRange: (r: string) => void;
  categoryFilter: string;
  onChangeCategory: (c: string) => void;
  hideBalances: boolean;
  onNavigate: (tab: 'patrimoine' | 'budget' | 'analyse') => void;
}

const RANGES = ['1J', '7J', '1M', '1A', 'YTD', 'TOUT'] as const;

export const SyntheseView: React.FC<SyntheseViewProps> = ({
  data,
  range,
  onChangeRange,
  categoryFilter,
  onChangeCategory,
  hideBalances,
  onNavigate,
}) => {
  const [metric, setMetric] = useState<'gross' | 'net' | 'financial'>('gross');
  const [chartMode, setChartMode] = useState<'value' | 'performance'>('value');
  const [allocView, setAllocView] = useState<'donut' | 'bar'>('donut');
  const [sortBy, setSortBy] = useState<'value' | 'gainEur' | 'gainPct'>('value');
  const [perfFilter, setPerfFilter] = useState<string>('all');
  const [carouselOffset, setCarouselOffset] = useState(0);

  const heroValue =
    metric === 'net' ? data.netWorth : metric === 'financial' ? data.financialWorth : data.grossWorth;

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

  return (
    <>
      <div className="dashboard-grid">
        {/* Left Hero Card */}
        <section className="card">
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <select
                aria-label="Type de patrimoine"
                className="select-pill"
                value={metric}
                onChange={(e) => setMetric(e.target.value as 'gross' | 'net' | 'financial')}
                style={{ fontWeight: 600 }}
              >
                <option value="gross">Patrimoine brut</option>
                <option value="net">Patrimoine net</option>
                <option value="financial">Patrimoine financier</option>
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <select
                aria-label="Filtrer par catégorie"
                className="select-pill"
                value={categoryFilter}
                onChange={(e) => onChangeCategory(e.target.value)}
              >
                <option value="all">Toutes les catégories</option>
                {Object.entries(CATEGORY_CONFIG).map(([key, cfg]) => (
                  <option key={key} value={key}>
                    {cfg.label}
                  </option>
                ))}
              </select>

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

          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: 6 }}>
              {metric === 'net'
                ? `Dettes déduites (${formatEur(data.totalLiabilities, hideBalances)})`
                : metric === 'financial'
                  ? 'Actifs financiers liquides & investis'
                  : 'Total des actifs détenus'}
            </div>
            <div className="hero-figure tabular">{formatEur(heroValue, hideBalances)}</div>
            <div className="delta-row">
              <span
                className="tabular"
                style={{ color: data.periodDelta >= 0 ? 'var(--green)' : 'var(--red)' }}
              >
                {formatSignedEur(data.periodDelta, hideBalances)}
              </span>
              <span className={data.periodDelta >= 0 ? 'badge-pos tabular' : 'badge-neg tabular'}>
                {formatPct(data.periodDeltaPct, hideBalances)}
              </span>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem', fontWeight: 400 }}>
                sur la période ({range})
              </span>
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

        {/* Right Allocation Card */}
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
                  <div style={{ height: 7, borderRadius: 99, background: '#1E1E24', overflow: 'hidden' }}>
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

      {/* Bottom Ma Performance Section */}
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
            <select
              aria-label="Trier les actifs"
              className="select-pill"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'value' | 'gainEur' | 'gainPct')}
            >
              <option value="value">Trier par : Valeur</option>
              <option value="gainEur">Trier par : Plus-value €</option>
              <option value="gainPct">Trier par : Perf %</option>
            </select>

            <select
              aria-label="Catégorie d'actifs"
              className="select-pill"
              value={perfFilter}
              onChange={(e) => {
                setPerfFilter(e.target.value);
                setCarouselOffset(0);
              }}
            >
              <option value="all">Toutes catégories</option>
              {Object.entries(CATEGORY_CONFIG).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.shortLabel}
                </option>
              ))}
            </select>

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
                      background: `${cfg?.color || '#E8C082'}22`,
                      border: `1px solid ${cfg?.color || '#E8C082'}55`,
                      display: 'grid',
                      placeItems: 'center',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      color: cfg?.color || '#E8C082',
                      flexShrink: 0,
                    }}
                  >
                    {(asset.ticker || asset.name).slice(0, 3).toUpperCase()}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 6,
                      }}
                    >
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
      </section>
      <ChevronDown size={0} style={{ display: 'none' }} />
    </>
  );
};
