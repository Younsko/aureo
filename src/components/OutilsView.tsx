import React, { useMemo, useState } from 'react';
import { Calculator, Flame } from 'lucide-react';
import { formatEur } from '../utils/format';

export const OutilsView: React.FC<{ initialCapital: number; hideBalances: boolean }> = ({
  initialCapital,
  hideBalances,
}) => {
  const [capital, setCapital] = useState<number>(Math.round(initialCapital || 50000));
  const [monthlyDca, setMonthlyDca] = useState<number>(800);
  const [annualReturn, setAnnualReturn] = useState<number>(8);
  const [years, setYears] = useState<number>(20);

  const projection = useMemo(() => {
    const rows: { year: number; invested: number; total: number }[] = [];
    let current = capital;
    let invested = capital;
    const monthlyRate = annualReturn / 100 / 12;

    for (let y = 0; y <= years; y++) {
      rows.push({ year: y, invested: Math.round(invested), total: Math.round(current) });
      for (let m = 0; m < 12; m++) {
        current = current * (1 + monthlyRate) + monthlyDca;
        invested += monthlyDca;
      }
    }
    return rows;
  }, [capital, monthlyDca, annualReturn, years]);

  const finalRow = projection[projection.length - 1];
  const interestEarned = finalRow.total - finalRow.invested;
  const fireMonthly4Pct = (finalRow.total * 0.04) / 12;

  const w = 680;
  const h = 220;
  const padL = 62;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const maxY = Math.max(finalRow.total, 1);

  const toPt = (idx: number, val: number) => {
    const x = padL + (idx / Math.max(1, projection.length - 1)) * (w - padL - padR);
    const y = padT + (h - padT - padB) * (1 - val / maxY);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  };

  const totalLine = projection.map((r, i) => toPt(i, r.total)).join(' ');
  const investedLine = projection.map((r, i) => toPt(i, r.invested)).join(' ');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <h1 style={{ fontSize: '1.35rem', fontWeight: 700 }}>Outils & Projections FIRE</h1>
        <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
          Simulateur d’intérêts composés et indépendance financière (règle des 4 %)
        </p>
      </div>

      <div className="dashboard-grid">
        <section className="card">
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Flame size={18} color="var(--gold)" />
              <h2 className="card-title">Projection dans {years} ans</h2>
            </div>
            <div className="tabular" style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--gold)' }}>
              {formatEur(finalRow.total, hideBalances)}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', marginBottom: 14, fontSize: '0.85rem' }}>
            <div>
              Capital versé : <strong className="tabular">{formatEur(finalRow.invested, hideBalances)}</strong>
            </div>
            <div>
              Intérêts composés :{' '}
              <strong className="tabular" style={{ color: 'var(--green)' }}>
                +{formatEur(interestEarned, hideBalances)}
              </strong>
            </div>
            <div>
              Rente FIRE (4%/an) :{' '}
              <strong className="tabular" style={{ color: 'var(--gold)' }}>
                {formatEur(fireMonthly4Pct, hideBalances)} / mois
              </strong>
            </div>
          </div>

          <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
            {[0, 0.5, 1].map((f) => {
              const y = padT + (h - padT - padB) * f;
              const val = Math.round(maxY * (1 - f));
              return (
                <g key={f}>
                  <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="rgba(255,255,255,0.07)" strokeDasharray="3 4" />
                  <text x={padL - 8} y={y + 4} textAnchor="end" fill="#666672" fontSize="11" className="tabular">
                    {hideBalances ? '•••' : `${Math.round(val / 1000)}K€`}
                  </text>
                </g>
              );
            })}
            <polyline fill="none" stroke="#64748B" strokeWidth="2" strokeDasharray="5 4" points={investedLine} />
            <polyline fill="none" stroke="#E8C082" strokeWidth="2.5" points={totalLine} />
          </svg>
        </section>

        <section className="card">
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Calculator size={17} color="var(--gold)" />
              <h2 className="card-title">Paramètres DCA</h2>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="field">
              <label htmlFor="sim-cap">Capital de départ (€) : {formatEur(capital, hideBalances)}</label>
              <input
                id="sim-cap"
                type="number"
                value={capital}
                onChange={(e) => setCapital(Number(e.target.value) || 0)}
              />
            </div>
            <div className="field">
              <label htmlFor="sim-dca">Versement mensuel (€ / mois) : {monthlyDca} €</label>
              <input
                id="sim-dca"
                type="range"
                min="0"
                max="5000"
                step="50"
                value={monthlyDca}
                onChange={(e) => setMonthlyDca(Number(e.target.value))}
              />
            </div>
            <div className="field">
              <label htmlFor="sim-ret">Rendement annuel espéré : {annualReturn} %</label>
              <input
                id="sim-ret"
                type="range"
                min="1"
                max="15"
                step="0.5"
                value={annualReturn}
                onChange={(e) => setAnnualReturn(Number(e.target.value))}
              />
            </div>
            <div className="field">
              <label htmlFor="sim-yrs">Horizon : {years} ans</label>
              <input
                id="sim-yrs"
                type="range"
                min="3"
                max="40"
                step="1"
                value={years}
                onChange={(e) => setYears(Number(e.target.value))}
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
