import React, { useEffect, useState } from 'react';
import { Coins, Globe2, Percent, ShieldAlert } from 'lucide-react';
import type { DashboardSummary } from '../../shared/types';
import { apiFetch } from '../utils/api';
import { formatEur } from '../utils/format';

interface AnalyticsPayload {
  annualDividends: number;
  monthlyDividends: number;
  annualFees: number;
  avgFeePct: number;
  dividendAssets: { name: string; ticker: string | null; annualDividend: number; yieldPct: number }[];
  feeAssets: { name: string; annualFee: number; feePct: number; value: number }[];
  currencies: { currency: string; value: number; pct: number }[];
}

export const AnalyseView: React.FC<{ dashboard: DashboardSummary; hideBalances: boolean }> = ({
  dashboard,
  hideBalances,
}) => {
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);

  useEffect(() => {
    apiFetch<AnalyticsPayload>('/api/analytics').then(setAnalytics).catch(() => {});
  }, [dashboard.grossWorth]);

  if (!analytics) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <h1 style={{ fontSize: '1.35rem', fontWeight: 700 }}>Analyse Avancée</h1>
        <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
          Dividendes projetés, scanner de frais cachés & exposition devises — débloqué sans abonnement
        </p>
      </div>

      {/* Top 4 summary KPIs */}
      <div className="perf-grid">
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
            <Coins size={16} color="var(--gold)" /> Revenus passifs / an
          </div>
          <div className="tabular" style={{ fontSize: '1.55rem', fontWeight: 700, marginTop: 8, color: 'var(--green)' }}>
            {formatEur(analytics.annualDividends, hideBalances)}
          </div>
          <div className="tabular" style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Soit {formatEur(analytics.monthlyDividends, hideBalances)} / mois
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
            <Percent size={16} color="var(--red)" /> Frais annuels estimés
          </div>
          <div className="tabular" style={{ fontSize: '1.55rem', fontWeight: 700, marginTop: 8, color: 'var(--red)' }}>
            -{formatEur(analytics.annualFees, hideBalances)}
          </div>
          <div className="tabular" style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Moyenne pondérée : {analytics.avgFeePct.toFixed(2).replace('.', ',')} % / an
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
            <ShieldAlert size={16} color="#A78BFA" /> Endettement (LTV)
          </div>
          <div className="tabular" style={{ fontSize: '1.55rem', fontWeight: 700, marginTop: 8 }}>
            {dashboard.grossWorth > 0
              ? `${((dashboard.totalLiabilities / dashboard.grossWorth) * 100).toFixed(1).replace('.', ',')} %`
              : '0 %'}
          </div>
          <div className="tabular" style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Dettes : {formatEur(dashboard.totalLiabilities, hideBalances)}
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
            <Globe2 size={16} color="#60A5FA" /> Devises exposées
          </div>
          <div style={{ fontSize: '1.55rem', fontWeight: 700, marginTop: 8 }}>{analytics.currencies.length}</div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>
            {analytics.currencies.map((c) => `${c.currency} ${c.pct}%`).join(' · ')}
          </div>
        </div>
      </div>

      <div className="dashboard-grid">
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Calendrier & Sources de Dividendes / Intérêts</h2>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {analytics.dividendAssets.length === 0 && (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                Aucun actif à dividende renseigné.
              </p>
            )}
            {analytics.dividendAssets.map((d) => (
              <div key={d.name} className="cat-row">
                <div>
                  <div style={{ fontWeight: 600 }}>{d.name}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Rendement : {d.yieldPct.toFixed(2)} %
                  </div>
                </div>
                <div className="tabular" style={{ fontWeight: 700, color: 'var(--green)' }}>
                  +{formatEur(d.annualDividend, hideBalances)} / an
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Scanner de Frais (ETF / Assurance Vie)</h2>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {analytics.feeAssets.length === 0 && (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Aucun frais annuel détecté.</p>
            )}
            {analytics.feeAssets.map((f) => (
              <div key={f.name} className="cat-row">
                <div>
                  <div style={{ fontWeight: 600 }}>{f.name}</div>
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
    </div>
  );
};
