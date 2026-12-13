import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Coins,
  Filter,
  HeartHandshake,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AppSettings,
  Asset,
  AssetCategory,
  HalalEtfCatalogItem,
  PurificationLog,
  ShariahScreenResult,
  ShariahStandard,
} from '../../shared/types';
import { apiFetch } from '../utils/api';
import { formatEur } from '../utils/format';
import type { ResolvedTheme } from '../utils/theme';
import { BrandLogo } from './BrandLogo';
import { VisualSlot } from './VisualSlot';

interface IslamicViewProps {
  settings: AppSettings;
  assets: Asset[];
  hideBalances: boolean;
  theme: ResolvedTheme;
  onSettingsUpdated: () => void;
  onAddCatalogAsset: (item: { name: string; ticker: string; category: AssetCategory; currency: string }) => void;
}

interface ZakatReport {
  nisabBasis: 'gold' | 'silver';
  equityMethod: 'market' | 'net_assets_30';
  nisabEur: number;
  goldEurPerGram: number;
  silverEurPerGram: number;
  priceSource: string;
  grossZakatableEur: number;
  liabilitiesEur: number;
  netZakatableEur: number;
  eligible: boolean;
  zakatDueEur: number;
  breakdown: { label: string; category: string; rawEur: number; weightPct: number; zakatableEur: number }[];
}

interface PurificationReport {
  totalAnnualPurificationEur: number;
  donatedThisYearEur: number;
  remainingEur: number;
  items: {
    assetId: number;
    name: string;
    ticker: string | null;
    annualDivEur: number;
    purifPct: number;
    annualPurificationEur: number;
  }[];
  logs: PurificationLog[];
}

export const IslamicView: React.FC<IslamicViewProps> = ({
  settings,
  assets,
  hideBalances,
  theme,
  onSettingsUpdated,
  onAddCatalogAsset,
}) => {
  const [subTab, setSubTab] = useState<'screener' | 'catalog' | 'zakat' | 'purification'>('screener');
  const [catalog, setCatalog] = useState<HalalEtfCatalogItem[]>([]);
  const [catFilter, setCatFilter] = useState<'all' | 'ACC' | 'DIST' | 'IE' | 'US' | 'OTHER'>('all');

  // Screener state
  const [standard, setStandard] = useState<ShariahStandard>(settings.shariah_standard);
  const [maxDebt, setMaxDebt] = useState(settings.shariah_max_debt_pct);
  const [maxCash, setMaxCash] = useState(settings.shariah_max_cash_pct);
  const [maxHaramRev, setMaxHaramRev] = useState(settings.shariah_max_haram_rev_pct);
  const [tickerQuery, setTickerQuery] = useState('HIWS');
  const [screenResults, setScreenResults] = useState<ShariahScreenResult[]>([]);
  const [screening, setScreening] = useState(false);

  // Zakat state
  const [zakat, setZakat] = useState<ZakatReport | null>(null);

  // Purification state
  const [purification, setPurification] = useState<PurificationReport | null>(null);
  const [donAsset, setDonAsset] = useState('');
  const [donAmount, setDonAmount] = useState('');
  const [donDate, setDonDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [donNote, setDonNote] = useState('');

  useEffect(() => {
    apiFetch<{ catalog: HalalEtfCatalogItem[] }>('/api/islamic/catalog')
      .then((res) => setCatalog(res.catalog))
      .catch(() => {});
  }, []);

  const loadZakat = useCallback(() => {
    apiFetch<ZakatReport>('/api/islamic/zakat').then(setZakat).catch(() => {});
  }, []);

  const loadPurification = useCallback(() => {
    apiFetch<PurificationReport>('/api/islamic/purification').then(setPurification).catch(() => {});
  }, []);

  useEffect(() => {
    if (subTab === 'zakat') loadZakat();
    if (subTab === 'purification') loadPurification();
  }, [subTab, loadZakat, loadPurification]);

  const applyStandardPreset = (std: ShariahStandard) => {
    setStandard(std);
    if (std === 'AAOIFI') {
      setMaxDebt(30);
      setMaxCash(30);
      setMaxHaramRev(5);
    } else if (std === 'MSCI') {
      setMaxDebt(33.33);
      setMaxCash(33.33);
      setMaxHaramRev(5);
    } else if (std === 'FTSE' || std === 'DJIM') {
      setMaxDebt(33);
      setMaxCash(33);
      setMaxHaramRev(5);
    }
  };

  const saveCriteria = async () => {
    await apiFetch('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        shariah_standard: standard,
        shariah_max_debt_pct: maxDebt,
        shariah_max_cash_pct: maxCash,
        shariah_max_haram_rev_pct: maxHaramRev,
      }),
    });
    onSettingsUpdated();
  };

  const runScreen = async (tickers: string[]) => {
    if (tickers.length === 0) return;
    setScreening(true);
    try {
      const results = await Promise.all(
        tickers.map((t) =>
          apiFetch<ShariahScreenResult>(
            `/api/islamic/screen?ticker=${encodeURIComponent(t)}&standard=${standard}&maxDebt=${maxDebt}&maxCash=${maxCash}&maxHaramRev=${maxHaramRev}`
          )
        )
      );
      setScreenResults(results);
    } finally {
      setScreening(false);
    }
  };

  const filteredCatalog = useMemo(() => {
    return catalog.filter((item) => {
      if (catFilter === 'ACC') return item.distribution === 'ACC';
      if (catFilter === 'DIST') return item.distribution === 'DIST';
      if (catFilter === 'IE') return item.domicile === 'IE';
      if (catFilter === 'US') return item.domicile === 'US';
      if (catFilter === 'OTHER') return item.ticker === 'GOLD.PA' || item.ticker === 'SPSK';
      return true;
    });
  }, [catalog, catFilter]);

  const handleRecordPurification = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/islamic/purification', {
      method: 'POST',
      body: JSON.stringify({
        date: donDate,
        asset_name: donAsset || 'Portefeuille global',
        amount_eur: Number(donAmount) || 0,
        note: donNote,
      }),
    });
    setDonAmount('');
    setDonNote('');
    loadPurification();
  };

  const portfolioTickers = [...new Set(assets.map((a) => a.ticker).filter((t): t is string => Boolean(t)))];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <section className={`hero-editorial ${theme === 'light' ? 'is-ivory-light' : ''}`} style={{ minBlockSize: 168, padding: '22px 26px' }}>
        <VisualSlot
          slot="islamic-banner"
          theme={theme}
          scrim={theme === 'light' ? 'light-ivory' : 'dark'}
          alt="Motif géométrique islamique Aureo"
        />
        <div className="hero-editorial-content" style={{ maxInlineSize: '100%', width: '100%' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h1 style={{ fontSize: '1.45rem', fontWeight: 700 }}>Finance Islamique & Charia</h1>
                <span className="brand-badge">Mode Actif</span>
              </div>
              <p
                style={{
                  margin: '5px 0 0',
                  fontSize: '0.85rem',
                  color: theme === 'light' ? '#465249' : 'rgba(244,246,245,0.8)',
                }}
              >
                Screening transparent multi-standards, ETFs Halal (HIWS, ISWD, SPUS…), Zakat al-Mal & Purification
              </p>
            </div>

            <div className="pill-group" role="tablist">
              <button type="button" className={`pill-btn ${subTab === 'screener' ? 'active' : ''}`} onClick={() => setSubTab('screener')}>
                Screener & Critères
              </button>
              <button type="button" className={`pill-btn ${subTab === 'catalog' ? 'active' : ''}`} onClick={() => setSubTab('catalog')}>
                ETFs Halal ({catalog.length})
              </button>
              <button type="button" className={`pill-btn ${subTab === 'zakat' ? 'active' : ''}`} onClick={() => setSubTab('zakat')}>
                Zakat al-Mal
              </button>
              <button type="button" className={`pill-btn ${subTab === 'purification' ? 'active' : ''}`} onClick={() => setSubTab('purification')}>
                Purification
              </button>
            </div>
          </div>
        </div>
      </section>

      {subTab === 'screener' && (
        <div className="dashboard-grid">
          {/* Left: Criteria & Standard */}
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="card-header" style={{ marginBottom: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Filter size={17} color="var(--gold)" />
                <h2 className="card-title">Mes critères Charia</h2>
              </div>
              <button type="button" className="btn-secondary" onClick={saveCriteria}>
                Sauvegarder
              </button>
            </div>

            <div className="field">
              <label htmlFor="sh-std">Référentiel</label>
              <select
                id="sh-std"
                value={standard}
                onChange={(e) => applyStandardPreset(e.target.value as ShariahStandard)}
              >
                <option value="AAOIFI">AAOIFI (30 % dette / 30 % cash / 5 %)</option>
                <option value="MSCI">MSCI Islamic (33,33 % / 33,33 % / 5 %)</option>
                <option value="FTSE">FTSE Shariah (33 % / 33 % / 5 %)</option>
                <option value="DJIM">Dow Jones Islamic (33 % / 33 % / 5 %)</option>
                <option value="CUSTOM">Personnalisé</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="sh-debt">Dette portant intérêt max : {maxDebt} %</label>
              <input
                id="sh-debt"
                type="range"
                min="10"
                max="40"
                step="0.5"
                value={maxDebt}
                onChange={(e) => {
                  setStandard('CUSTOM');
                  setMaxDebt(Number(e.target.value));
                }}
              />
            </div>

            <div className="field">
              <label htmlFor="sh-cash">Cash + placements à intérêt max : {maxCash} %</label>
              <input
                id="sh-cash"
                type="range"
                min="10"
                max="40"
                step="0.5"
                value={maxCash}
                onChange={(e) => {
                  setStandard('CUSTOM');
                  setMaxCash(Number(e.target.value));
                }}
              />
            </div>

            <div className="field">
              <label htmlFor="sh-haram">Revenus non conformes max : {maxHaramRev} %</label>
              <input
                id="sh-haram"
                type="range"
                min="0"
                max="10"
                step="0.5"
                value={maxHaramRev}
                onChange={(e) => {
                  setStandard('CUSTOM');
                  setMaxHaramRev(Number(e.target.value));
                }}
              />
            </div>

            <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
              Transparence : Aureo affiche les 3 ratios exacts et leur source sans boîte noire. Cet outil informe mais ne remplace pas l’avis d’un savant qualifié.
            </p>
          </section>

          {/* Right: Live Screener */}
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="card-header" style={{ marginBottom: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <ShieldCheck size={18} color="var(--gold)" />
                <h2 className="card-title">Vérifier un actif ou mon portefeuille</h2>
              </div>
              {portfolioTickers.length > 0 && (
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={screening}
                  onClick={() => runScreen(portfolioTickers)}
                >
                  <Sparkles size={14} /> Scanner mon portefeuille ({portfolioTickers.length})
                </button>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runScreen([tickerQuery]);
              }}
              style={{ display: 'flex', gap: 8 }}
            >
              <div style={{ position: 'relative', flex: 1 }}>
                <Search
                  size={15}
                  style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
                />
                <input
                  value={tickerQuery}
                  onChange={(e) => setTickerQuery(e.target.value)}
                  placeholder="Ticker ou ISIN (ex: HIWS, AAPL, MSFT, NVDA, BNP.PA...)"
                  style={{
                    width: '100%',
                    padding: '9px 12px 9px 36px',
                    borderRadius: 10,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-input)',
                  }}
                />
              </div>
              <button type="submit" className="btn-gold" disabled={screening}>
                {screening ? 'Analyse...' : 'Analyser'}
              </button>
            </form>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {screenResults.map((res) => (
                <div
                  key={res.ticker}
                  className="surface-soft"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <div>
                      <strong style={{ fontSize: '0.96rem' }}>{res.name}</strong>{' '}
                      <span style={{ color: 'var(--gold)', fontSize: '0.82rem' }}>({res.ticker})</span>
                    </div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <span
                        className={
                          res.status === 'compliant'
                            ? 'badge-pos'
                            : res.status === 'non_compliant'
                              ? 'badge-neg'
                              : 'brand-badge'
                        }
                      >
                        {res.status === 'compliant'
                          ? 'Conforme'
                          : res.status === 'non_compliant'
                            ? 'Non conforme'
                            : res.status === 'doubtful'
                              ? 'À vérifier'
                              : 'Données partielles'}
                      </span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{res.credibility}</span>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, fontSize: '0.78rem' }}>
                    <div style={{ background: 'var(--bg-card)', padding: 8, borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                      <div style={{ color: 'var(--text-muted)' }}>Dette / Cap.</div>
                      <div className="tabular" style={{ fontWeight: 700, marginTop: 2 }}>
                        {res.debtRatioPct !== null ? `${res.debtRatioPct} %` : 'N/D'} (max {res.thresholds.maxDebt}%)
                      </div>
                    </div>
                    <div style={{ background: 'var(--bg-card)', padding: 8, borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                      <div style={{ color: 'var(--text-muted)' }}>Cash / Cap.</div>
                      <div className="tabular" style={{ fontWeight: 700, marginTop: 2 }}>
                        {res.cashRatioPct !== null ? `${res.cashRatioPct} %` : 'N/D'} (max {res.thresholds.maxCash}%)
                      </div>
                    </div>
                    <div style={{ background: 'var(--bg-card)', padding: 8, borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                      <div style={{ color: 'var(--text-muted)' }}>Secteur / Activité</div>
                      <div style={{ fontWeight: 600, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {res.sector}
                      </div>
                    </div>
                  </div>

                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{res.notes}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {subTab === 'catalog' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(
              [
                ['all', 'Tous'],
                ['ACC', 'Capitalisant (ACC)'],
                ['DIST', 'Distribuant (DIST)'],
                ['IE', 'UCITS Irlande (IBKR / TR)'],
                ['US', 'US Direct'],
                ['OTHER', 'Or & Sukuk'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`pill-btn ${catFilter === id ? 'active' : ''}`}
                style={{ border: '1px solid var(--border-subtle)' }}
                onClick={() => setCatFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="perf-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
            {filteredCatalog.map((item) => (
              <div key={item.ticker} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <BrandLogo name={item.issuer || item.ticker} size={34} />
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: '1.05rem', color: 'var(--emerald)' }}>{item.ticker}</strong>
                      <span className="badge-pos">{item.distribution}</span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{item.domicile}</span>
                    </div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 600, marginTop: 4 }}>{item.name}</div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                      ISIN: {item.isin} · {item.standard}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, fontSize: '0.76rem' }}>
                  <div className="surface-soft" style={{ padding: 8 }}>
                    <div style={{ color: 'var(--text-muted)' }}>Frais (TER)</div>
                    <div className="tabular" style={{ fontWeight: 700 }}>{item.terPct.toFixed(2)} %</div>
                  </div>
                  <div className="surface-soft" style={{ padding: 8 }}>
                    <div style={{ color: 'var(--text-muted)' }}>WHT US</div>
                    <div className="tabular" style={{ fontWeight: 700 }}>{item.usWhtPct} %</div>
                  </div>
                  <div className="surface-soft" style={{ padding: 8 }}>
                    <div style={{ color: 'var(--text-muted)' }}>Purif. est.</div>
                    <div className="tabular" style={{ fontWeight: 700 }}>{item.purificationEstPct} %</div>
                  </div>
                </div>

                <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.4, flex: 1 }}>
                  {item.notes}
                </p>

                <button
                  type="button"
                  className="btn-secondary"
                  style={{ justifyContent: 'center' }}
                  onClick={() =>
                    onAddCatalogAsset({
                      name: item.name,
                      ticker: item.yahooTicker,
                      category: item.ticker === 'GOLD.PA' ? 'metals' : 'cto',
                      currency: item.currency,
                    })
                  }
                >
                  <Plus size={14} /> Ajouter au portefeuille
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'zakat' && zakat && (
        <div className="dashboard-grid">
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="card-header" style={{ marginBottom: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Coins size={18} color="var(--gold)" />
                <h2 className="card-title">Calculateur Zakat al-Mal (2,5 %)</h2>
              </div>
              <span className={zakat.eligible ? 'badge-pos' : 'brand-badge'}>
                {zakat.eligible ? 'Nisab atteint' : 'Sous le Nisab'}
              </span>
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="zak-nisab">Base du Nisab ({zakat.priceSource})</label>
                <select
                  id="zak-nisab"
                  value={zakat.nisabBasis}
                  onChange={async (e) => {
                    await apiFetch('/api/settings', {
                      method: 'PATCH',
                      body: JSON.stringify({ zakat_nisab_basis: e.target.value }),
                    });
                    onSettingsUpdated();
                    loadZakat();
                  }}
                >
                  <option value="gold">Or (85 g × {zakat.goldEurPerGram} €/g)</option>
                  <option value="silver">Argent (595 g × {zakat.silverEurPerGram} €/g)</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="zak-eq">Méthode Actions / ETFs</label>
                <select
                  id="zak-eq"
                  value={zakat.equityMethod}
                  onChange={async (e) => {
                    await apiFetch('/api/settings', {
                      method: 'PATCH',
                      body: JSON.stringify({ zakat_equity_method: e.target.value }),
                    });
                    onSettingsUpdated();
                    loadZakat();
                  }}
                >
                  <option value="net_assets_30">30 % (Actifs nets — investisseur long terme)</option>
                  <option value="market">100 % (Valeur de marché)</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
              <div className="surface-soft" style={{ padding: 12 }}>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>Seuil Nisab</div>
                <div className="tabular" style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: 4 }}>
                  {formatEur(zakat.nisabEur, hideBalances)}
                </div>
              </div>
              <div className="surface-soft" style={{ padding: 12 }}>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>Assiette nette</div>
                <div className="tabular" style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: 4 }}>
                  {formatEur(zakat.netZakatableEur, hideBalances)}
                </div>
              </div>
              <div className="surface-soft" style={{ background: 'var(--gold-muted)', borderColor: 'color-mix(in srgb, var(--gold) 40%, transparent)', padding: 12 }}>
                <div style={{ fontSize: '0.74rem', color: 'var(--gold)', fontWeight: 600 }}>Zakat due (2,5 %)</div>
                <div className="tabular" style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--gold)', marginTop: 4 }}>
                  {formatEur(zakat.zakatDueEur, hideBalances, 2)}
                </div>
              </div>
            </div>
          </section>

          <section className="card">
            <h2 className="card-title" style={{ marginBottom: 12 }}>Détail par compte</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {zakat.breakdown.map((b, i) => (
                <div key={i} className="cat-row">
                  <div>
                    <div style={{ fontWeight: 600 }}>{b.label}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                      {b.category} · Pondération {b.weightPct} %
                    </div>
                  </div>
                  <div className="tabular" style={{ fontWeight: 700 }}>
                    {formatEur(b.zakatableEur, hideBalances)}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {subTab === 'purification' && purification && (
        <div className="dashboard-grid">
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="card-header" style={{ marginBottom: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <HeartHandshake size={18} color="var(--gold)" />
                <h2 className="card-title">Purification des dividendes (Tathir)</h2>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
              <div className="surface-soft" style={{ padding: 12 }}>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>À purifier / an</div>
                <div className="tabular" style={{ fontSize: '1.2rem', fontWeight: 700, marginTop: 4 }}>
                  {formatEur(purification.totalAnnualPurificationEur, hideBalances, 2)}
                </div>
              </div>
              <div className="surface-soft" style={{ padding: 12 }}>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>Déjà reversé</div>
                <div className="tabular" style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--green)', marginTop: 4 }}>
                  {formatEur(purification.donatedThisYearEur, hideBalances, 2)}
                </div>
              </div>
              <div className="surface-soft" style={{ padding: 12 }}>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>Reste</div>
                <div className="tabular" style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--gold)', marginTop: 4 }}>
                  {formatEur(purification.remainingEur, hideBalances, 2)}
                </div>
              </div>
            </div>

            <form onSubmit={handleRecordPurification} className="form-grid">
              <div className="field">
                <label htmlFor="pur-asset">Actif / Libellé</label>
                <input id="pur-asset" value={donAsset} onChange={(e) => setDonAsset(e.target.value)} placeholder="Ex: HIWS / Dividendes 2026" />
              </div>
              <div className="field">
                <label htmlFor="pur-amt">Montant donné (€)</label>
                <input id="pur-amt" type="number" step="0.01" required value={donAmount} onChange={(e) => setDonAmount(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="pur-date">Date</label>
                <input id="pur-date" type="date" value={donDate} onChange={(e) => setDonDate(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="pur-note">Association / Note</label>
                <input id="pur-note" value={donNote} onChange={(e) => setDonNote(e.target.value)} placeholder="Ex: Sadaqa" />
              </div>
              <div className="field full">
                <button type="submit" className="btn-gold" style={{ justifyContent: 'center' }}>
                  <CheckCircle2 size={15} /> Enregistrer le don de purification
                </button>
              </div>
            </form>
          </section>

          <section className="card">
            <h2 className="card-title" style={{ marginBottom: 12 }}>Historique des purifications</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {purification.logs.length === 0 && (
                <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AlertCircle size={15} /> Aucun don enregistré cette année.
                </div>
              )}
              {purification.logs.map((l) => (
                <div key={l.id} className="cat-row">
                  <div>
                    <div style={{ fontWeight: 600 }}>{l.asset_name}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                      {l.date} {l.note ? `· ${l.note}` : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="tabular" style={{ fontWeight: 700, color: 'var(--green)' }}>
                      {formatEur(l.amount_eur, hideBalances, 2)}
                    </span>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Supprimer"
                      onClick={async () => {
                        await apiFetch(`/api/islamic/purification/${l.id}`, { method: 'DELETE' });
                        loadPurification();
                      }}
                    >
                      <Trash2 size={14} color="var(--red)" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
