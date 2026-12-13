import React, { useEffect, useState } from 'react';
import { LineChart, Plus, Trash2, TrendingUp } from 'lucide-react';
import type { Account, BenchmarkSeriesResult, OrderSide, PortfolioOrder } from '../../shared/types';
import { apiFetch } from '../utils/api';
import { formatEur, formatPct } from '../utils/format';
import { AureoSelect } from './AureoSelect';
import { HelpTip } from './HelpTip';

interface OrdersBenchmarkSectionProps {
  accounts: Account[];
  hideBalances: boolean;
  islamicMode: boolean;
}

export const OrdersBenchmarkSection: React.FC<OrdersBenchmarkSectionProps> = ({
  accounts,
  hideBalances,
  islamicMode,
}) => {
  const [range, setRange] = useState<'1M' | '3M' | '1A' | 'YTD' | 'TOUT'>('1A');
  const [bench, setBench] = useState<string>(islamicMode ? 'HIWS.L' : 'CW8.PA');
  const [benchmarkData, setBenchmarkData] = useState<BenchmarkSeriesResult | null>(null);
  const [orders, setOrders] = useState<PortfolioOrder[]>([]);

  // Quick Add Order form
  const [accountId, setAccountId] = useState<string>(() => String(accounts[0]?.id || ''));
  const [date, setDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [assetName, setAssetName] = useState('');
  const [ticker, setTicker] = useState('');
  const [side, setSide] = useState<OrderSide>('BUY');
  const [qty, setQty] = useState('1');
  const [price, setPrice] = useState('');
  const [fees, setFees] = useState('0');
  const [currency, setCurrency] = useState('EUR');

  const loadAll = async () => {
    const [bData, oList] = await Promise.all([
      apiFetch<BenchmarkSeriesResult>(
        `/api/performance/benchmark?range=${encodeURIComponent(range)}&bench=${encodeURIComponent(bench)}`
      ).catch(() => null),
      apiFetch<PortfolioOrder[]>('/api/orders').catch(() => []),
    ]);
    if (bData) setBenchmarkData(bData);
    setOrders(oList);
  };

  useEffect(() => {
    loadAll();
  }, [range, bench]);

  useEffect(() => {
    if (accounts.length > 0 && !accounts.some((a) => String(a.id) === accountId)) {
      setAccountId(String(accounts[0].id));
    }
  }, [accounts, accountId]);

  const handleAddOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountId || !assetName.trim()) return;
    await apiFetch('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        account_id: Number(accountId),
        date,
        asset_name: assetName,
        ticker: ticker || null,
        side,
        quantity: Number(qty) || 1,
        price: Number(price) || 0,
        fees: Number(fees) || 0,
        currency,
      }),
    });
    setAssetName('');
    setTicker('');
    setPrice('');
    await loadAll();
  };

  const w = 680;
  const h = 210;
  const padL = 46;
  const padR = 16;
  const padT = 14;
  const padB = 26;

  const pts = benchmarkData?.points || [];
  const allVals = pts.flatMap((p) => [p.portfolioIdx, p.benchmarkIdx]);
  const minVal = allVals.length ? Math.min(...allVals) * 0.98 : 95;
  const maxVal = allVals.length ? Math.max(...allVals) * 1.02 : 105;
  const span = Math.max(1, maxVal - minVal);

  const toPt = (idx: number, val: number) => {
    const x = padL + (idx / Math.max(1, pts.length - 1)) * (w - padL - padR);
    const y = padT + (h - padT - padB) * (1 - (val - minVal) / span);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* TWR, TRI (MWR), Benchmark & Alpha strip */}
      <div className="perf-grid">
        <div className="card">
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>Performance pondérée temps (TWR)</span>
            <HelpTip
              label="TWR (Time-Weighted Return)"
              text="Mesure la performance pure de tes placements sur la période, neutralisée de tes dépôts et retraits. C’est la métrique comparable aux indices ETF."
            />
          </div>
          <div
            className="tabular"
            style={{
              fontSize: '1.55rem',
              fontWeight: 700,
              marginTop: 6,
              color: (benchmarkData?.portfolioTwrPct ?? 0) >= 0 ? 'var(--emerald)' : 'var(--red)',
            }}
          >
            {formatPct(benchmarkData?.portfolioTwrPct ?? 0, hideBalances)}
          </div>
        </div>

        <div className="card">
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>TRI annualisé (MWR / XIRR)</span>
            <HelpTip
              label="TRI / MWR (Money-Weighted)"
              text="Taux de rendement interne calculé à partir des dates et montants exacts de tes ordres d’achat, ventes et dividendes."
            />
          </div>
          <div
            className="tabular"
            style={{
              fontSize: '1.55rem',
              fontWeight: 700,
              marginTop: 6,
              color: (benchmarkData?.portfolioMwrPct ?? 0) >= 0 ? 'var(--green)' : 'var(--red)',
            }}
          >
            {formatPct(benchmarkData?.portfolioMwrPct ?? 0, hideBalances)}
          </div>
        </div>

        <div className="card">
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            Indice {benchmarkData?.benchTicker || bench} ({range})
          </div>
          <div className="tabular" style={{ fontSize: '1.55rem', fontWeight: 700, marginTop: 6, color: 'var(--gold)' }}>
            {formatPct(benchmarkData?.benchmarkReturnPct ?? 0, false)}
          </div>
        </div>

        <div className="card">
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Alpha vs Benchmark</div>
          <div
            className="tabular"
            style={{
              fontSize: '1.55rem',
              fontWeight: 700,
              marginTop: 6,
              color: (benchmarkData?.alphaPct ?? 0) >= 0 ? 'var(--green)' : 'var(--red)',
            }}
          >
            {formatPct(benchmarkData?.alphaPct ?? 0, hideBalances)}
          </div>
        </div>
      </div>

      {/* Normalized Base 100 Comparison Chart */}
      <section className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <TrendingUp size={18} color="var(--emerald)" />
            <h2 className="card-title">Comparaison Base 100 vs {benchmarkData?.benchName || bench}</h2>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <AureoSelect
              ariaLabel="Benchmark"
              value={bench}
              onChange={setBench}
              options={[
                { value: 'HIWS.L', label: 'HIWS (MSCI World Islamic)' },
                { value: 'CW8.PA', label: 'CW8 (MSCI World)' },
                { value: 'ESE.PA', label: 'ESE (S&P 500)' },
                { value: 'BTC-EUR', label: 'Bitcoin (EUR)' },
              ]}
            />
            <div className="pill-group">
              {(['1M', '3M', '1A', 'YTD', 'TOUT'] as const).map((r) => (
                <button key={r} type="button" className={`pill-btn ${range === r ? 'active' : ''}`} onClick={() => setRange(r)}>
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>

        {pts.length < 2 ? (
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            Ajoute des ordres ou synchronise tes comptes pour tracer la courbe comparative live.
          </p>
        ) : (
          <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
            <line x1={padL} x2={w - padR} y1={padT + (h - padT - padB) * (1 - (100 - minVal) / span)} y2={padT + (h - padT - padB) * (1 - (100 - minVal) / span)} stroke="var(--border-subtle)" strokeDasharray="4 4" />
            <text x={padL - 8} y={padT + 10} textAnchor="end" fill="var(--text-muted)" fontSize="10" className="tabular">{Math.round(maxVal)}</text>
            <text x={padL - 8} y={h - padB} textAnchor="end" fill="var(--text-muted)" fontSize="10" className="tabular">{Math.round(minVal)}</text>
            <polyline fill="none" stroke="var(--gold)" strokeWidth="2" strokeDasharray="4 3" points={pts.map((p, i) => toPt(i, p.benchmarkIdx)).join(' ')} />
            <polyline fill="none" stroke="var(--emerald)" strokeWidth="2.5" points={pts.map((p, i) => toPt(i, p.portfolioIdx)).join(' ')} />
          </svg>
        )}

        <div style={{ display: 'flex', gap: 18, marginTop: 10, fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 12, height: 3, background: 'var(--emerald)', borderRadius: 2 }} /> Mon portefeuille Aureo
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 12, height: 3, background: 'var(--gold)', borderRadius: 2 }} /> Benchmark ({bench})
          </span>
        </div>
      </section>

      {/* Orders History + Quick Entry */}
      <div className="dashboard-grid">
        <section className="card">
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <LineChart size={18} color="var(--gold)" />
              <h2 className="card-title">Journal des ordres ({orders.length})</h2>
            </div>
          </div>

          {orders.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              Aucun ordre enregistré. Synchronise IBKR Flex ou ajoute tes achats/ventes/dividendes pour obtenir ton vrai TRI annuel.
            </p>
          ) : (
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Actif</th>
                    <th>Type</th>
                    <th>Qté × Prix</th>
                    <th>Total (€)</th>
                    <th>Source</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {orders.slice(0, 40).map((o) => (
                    <tr key={o.id}>
                      <td data-label="Date" className="tabular">{o.date}</td>
                      <td data-label="Actif">
                        <div style={{ fontWeight: 600 }}>{o.asset_name}</div>
                        {o.ticker && <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{o.ticker}</div>}
                      </td>
                      <td data-label="Type">
                        <span className={o.side === 'SELL' ? 'badge-neg' : 'badge-pos'}>{o.side}</span>
                      </td>
                      <td data-label="Qté × Prix" className="tabular">
                        {o.quantity} × {o.price} {o.currency}
                      </td>
                      <td data-label="Total" className="tabular" style={{ fontWeight: 600 }}>
                        {formatEur(o.total_eur, hideBalances)}
                      </td>
                      <td data-label="Source">
                        <span className="cred-badge">{o.source}</span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label="Supprimer l'ordre"
                          onClick={async () => {
                            await apiFetch(`/api/orders/${o.id}`, { method: 'DELETE' });
                            loadAll();
                          }}
                        >
                          <Trash2 size={13} color="var(--red)" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Ajouter un ordre (TRI / MWR)</h2>
          </div>

          <form onSubmit={handleAddOrder} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="field">
              <label>Compte</label>
              <AureoSelect
                ariaLabel="Compte de l'ordre"
                value={accountId}
                onChange={setAccountId}
                options={accounts.map((a) => ({ value: String(a.id), label: a.name }))}
              />
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="ord-date">Date</label>
                <input id="ord-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
              </div>
              <div className="field">
                <label>Opération</label>
                <AureoSelect
                  ariaLabel="Type d'ordre"
                  value={side}
                  onChange={(v) => setSide(v as OrderSide)}
                  options={[
                    { value: 'BUY', label: 'Achat (BUY)' },
                    { value: 'SELL', label: 'Vente (SELL)' },
                    { value: 'DIVIDEND', label: 'Dividende' },
                  ]}
                />
              </div>
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="ord-name">Actif</label>
                <input id="ord-name" value={assetName} onChange={(e) => setAssetName(e.target.value)} placeholder="Ex: HIWS" required />
              </div>
              <div className="field">
                <label htmlFor="ord-tkr">Ticker</label>
                <input id="ord-tkr" value={ticker} onChange={(e) => setTicker(e.target.value)} placeholder="Ex: HIWS.L" />
              </div>
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="ord-qty">Quantité</label>
                <input id="ord-qty" type="number" step="any" value={qty} onChange={(e) => setQty(e.target.value)} required />
              </div>
              <div className="field">
                <label htmlFor="ord-prc">Prix unitaire ({currency})</label>
                <input id="ord-prc" type="number" step="any" value={price} onChange={(e) => setPrice(e.target.value)} required />
              </div>
              <div className="field">
                <label htmlFor="ord-fee">Frais (€)</label>
                <input id="ord-fee" type="number" step="any" value={fees} onChange={(e) => setFees(e.target.value)} />
              </div>
              <div className="field">
                <label>Devise</label>
                <AureoSelect
                  ariaLabel="Devise ordre"
                  value={currency}
                  onChange={setCurrency}
                  options={[
                    { value: 'EUR', label: 'EUR' },
                    { value: 'USD', label: 'USD' },
                    { value: 'GBP', label: 'GBP' },
                    { value: 'CHF', label: 'CHF' },
                  ]}
                />
              </div>
            </div>

            <button type="submit" className="btn-gold" disabled={accounts.length === 0}>
              <Plus size={15} /> Enregistrer l’ordre
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
