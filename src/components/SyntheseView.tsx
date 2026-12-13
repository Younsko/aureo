import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, PieChart, BarChart3, ArrowUpRight, Plus } from 'lucide-react';
import type { AssetCategory, DashboardSummary, UiMode } from '../../shared/types';
import type { ResolvedTheme } from '../utils/theme';
import { CATEGORY_CONFIG, formatEur, formatPct, formatSignedEur, formatSplitMoney } from '../utils/format';
import { AureoSelect } from './AureoSelect';
import { BrandLogo } from './BrandLogo';
import { DonutChart, MiniSparkline, PatrimoineAreaChart } from './Charts';
import { HelpTip } from './HelpTip';
import { VisualSlot } from './VisualSlot';

interface SyntheseViewProps {
  data: DashboardSummary;
  range: string;
  onChangeRange: (r: string) => void;
  categoryFilter: string;
  onChangeCategory: (c: string) => void;
  hideBalances: boolean;
  theme: ResolvedTheme;
  uiMode?: UiMode;
  onNavigate: (tab: 'patrimoine' | 'budget' | 'analyse') => void;
  onQuickAdd: (cat: AssetCategory, institution?: string) => void;
}

const RANGES = ['1J', '7J', '1M', '1A', 'YTD', 'TOUT'] as const;

const QUICK_BROKERS: { label: string; institution: string; category: AssetCategory }[] = [
  { label: 'Interactive Brokers', institution: 'Interactive Brokers', category: 'cto' },
  { label: 'Trade Republic', institution: 'Trade Republic', category: 'cto' },
  { label: 'Revolut', institution: 'Revolut', category: 'checking' },
  { label: 'BoursoBank', institution: 'BoursoBank', category: 'checking' },
  { label: 'Fortuneo', institution: 'Fortuneo', category: 'pea' },
  { label: 'Binance / Kraken', institution: 'Binance', category: 'crypto' },
];

export const SyntheseView: React.FC<SyntheseViewProps> = ({
  data,
  range,
  onChangeRange,
  categoryFilter,
  onChangeCategory,
  hideBalances,
  theme,
  uiMode = 'expert',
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
    const isLight = theme === 'light';
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <section className={`hero-editorial ${isLight ? 'is-ivory-light' : ''}`} style={{ minBlockSize: 330 }}>
          <VisualSlot
            slot="empty-portfolio"
            theme={theme}
            scrim={isLight ? 'light-ivory' : 'dark'}
            alt="Carte métallique Aureo sur pierre et mousse"
          />
          <div className="hero-editorial-content">
            <span className="brand-badge" style={{ alignSelf: 'flex-start' }}>
              Patrimoine réel · 0,00
            </span>
            <h1 style={{ fontSize: 'clamp(1.75rem, 3vw, 2.4rem)', fontWeight: 700, lineHeight: 1.12 }}>
              Pilote tout ton patrimoine au même endroit.
            </h1>
            <p
              style={{
                margin: 0,
                color: isLight ? '#465249' : 'rgba(244,246,245,0.82)',
                maxWidth: 520,
                lineHeight: 1.55,
                fontSize: '0.94rem',
              }}
            >
              Ajoute ou importe en CSV tes comptes <strong>IBKR</strong>, <strong>Trade Republic</strong>,{' '}
              <strong>Revolut</strong>, PEA, Cryptos ou Immobilier. Cours mis à jour en direct, cashflow mensuel et zéro donnée factice.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 6 }}>
              <button type="button" className="btn-gold" onClick={() => onQuickAdd('cto', 'Interactive Brokers')}>
                <Plus size={16} /> Ajouter mon premier compte
              </button>
              <button type="button" className="btn-secondary" onClick={() => onNavigate('budget')}>
                Importer un relevé bancaire
              </button>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Connexion rapide par établissement</h2>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Saisie live, import CSV / OFX ou Wallet On-Chain
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 12 }}>
            {QUICK_BROKERS.map((b) => (
              <button
                key={b.label}
                type="button"
                className="wealth-tile"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => onQuickAdd(b.category, b.institution)}
              >
                <BrandLogo name={b.institution} size={34} />
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{b.label}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                    {CATEGORY_CONFIG[b.category].shortLabel}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  return (
    <>
      <section className="hero-editorial">
        <VisualSlot
          slot="hero-botanical"
          theme={theme}
          scrim={theme === 'light' ? 'light-sage' : 'dark'}
          alt="Fond architectural Aureo"
        />
        <div className="hero-editorial-content">
          <div style={{ fontSize: '0.8rem', color: 'var(--hero-text-muted)', fontWeight: 500 }}>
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
          <div className="delta-row" style={{ marginTop: 4 }}>
            <span
              className="tabular"
              style={{
                padding: '4px 12px',
                borderRadius: 999,
                background: 'rgba(255,255,255,0.16)',
                backdropFilter: 'blur(8px)',
                color: '#fff',
                fontSize: '0.8rem',
              }}
            >
              {formatSignedEur(data.periodDelta, hideBalances)} ({formatPct(data.periodDeltaPct, hideBalances)}) · {range}
            </span>
          </div>
        </div>
      </section>

      <div className="kpi-strip-3">
        <button
          type="button"
          className="card"
          style={{ textAlign: 'left', borderColor: metric === 'net' ? 'var(--emerald)' : undefined }}
          onClick={() => setMetric('net')}
        >
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>Patrimoine net</span>
            <HelpTip
              label="Patrimoine net"
              text="Total de tes actifs moins tes dettes et emprunts en cours. C’est ta richesse réelle nette."
            />
          </div>
          <div className="tabular" style={{ fontSize: '1.35rem', fontWeight: 700, marginTop: 6 }}>
            {formatEur(data.netWorth, hideBalances)}
          </div>
        </button>

        <button
          type="button"
          className="card"
          style={{ textAlign: 'left', borderColor: metric === 'gross' ? 'var(--emerald)' : undefined }}
          onClick={() => setMetric('gross')}
        >
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>Patrimoine brut</span>
            <HelpTip
              label="Patrimoine brut"
              text="Valeur totale de tous tes comptes, placements et biens avant déduction de tes crédits."
            />
          </div>
          <div className="tabular" style={{ fontSize: '1.35rem', fontWeight: 700, marginTop: 6 }}>
            {formatEur(data.grossWorth, hideBalances)}
          </div>
        </button>

        <button
          type="button"
          className="card"
          style={{ textAlign: 'left', borderColor: metric === 'financial' ? 'var(--emerald)' : undefined }}
          onClick={() => setMetric('financial')}
        >
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>Patrimoine financier</span>
            <HelpTip
              label="Patrimoine financier"
              text="Uniquement tes liquidités, livrets, bourse (PEA/CTO/AV) et cryptos — hors immobilier physique et dettes."
            />
          </div>
          <div className="tabular" style={{ fontSize: '1.35rem', fontWeight: 700, marginTop: 6 }}>
            {formatEur(data.financialWorth, hideBalances)}
          </div>
        </button>
      </div>

      <div className="dashboard-grid">
        <section className="card">
          <div className="card-header">
            <div className="pill-group" role="group" aria-label="Métrique">
              {(
                [
                  ['gross', 'Brut'],
                  ['net', 'Net'],
                  ['financial', 'Financier'],
                ] as const
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  className={`pill-btn ${metric === id ? 'active' : ''}`}
                  onClick={() => setMetric(id)}
                >
                  {lbl}
                </button>
              ))}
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
                  <div style={{ height: 7, borderRadius: 99, background: 'var(--bg-surface-soft)', overflow: 'hidden' }}>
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
              Plus-value latente :{' '}
              <strong
                className="tabular"
                style={{ color: data.totalGain >= 0 ? 'var(--green)' : 'var(--red)' }}
              >
                {formatSignedEur(data.totalGain, hideBalances)} ({formatPct(data.totalGainPct, hideBalances)})
              </strong>
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {uiMode === 'expert' && (
              <>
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
              </>
            )}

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
                    <BrandLogo name={asset.ticker || asset.name} size={34} />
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
