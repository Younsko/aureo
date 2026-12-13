import React, { useEffect, useMemo, useState } from 'react';
import { Building2, Calculator, ExternalLink, Flame, Globe2, Scale } from 'lucide-react';
import type { CountryTaxProfile, TaxCountryCode } from '../../shared/types';
import { apiFetch } from '../utils/api';
import { formatEur } from '../utils/format';
import { AureoSelect } from './AureoSelect';

interface AnalyticsMini {
  cashflowStats: { avgMonthlySavings: number; avgMonthlyOutflow: number };
}

interface ExpatSimResult {
  from: CountryTaxProfile;
  to: CountryTaxProfile;
  gainTaxFrom: number;
  gainTaxTo: number;
  divTaxFrom: number;
  divTaxTo: number;
  taxSavedOnGain: number;
  annualDivTaxSaved: number;
  taxSaved: number;
}

export const OutilsView: React.FC<{
  initialCapital: number;
  hideBalances: boolean;
  defaultCountry?: TaxCountryCode;
}> = ({ initialCapital, hideBalances, defaultCountry = 'FR' }) => {
  const [subTab, setSubTab] = useState<'trajectory' | 'pea_cto' | 'loan'>('trajectory');
  const [capital, setCapital] = useState<number>(Math.round(initialCapital || 0));
  const [monthlyDca, setMonthlyDca] = useState<number>(800);
  const [annualReturn, setAnnualReturn] = useState<number>(8);
  const [years, setYears] = useState<number>(20);
  const [monthlyExpenseFire, setMonthlyExpenseFire] = useState<number>(2200);
  const [eventYear, setEventYear] = useState<number>(0);
  const [eventAmount, setEventAmount] = useState<number>(0);

  // Loan / Immo simulator
  const [loanAmount, setLoanAmount] = useState<number>(200000);
  const [loanRate, setLoanRate] = useState<number>(3.4);
  const [loanYears, setLoanYears] = useState<number>(20);
  const [monthlyIncome, setMonthlyIncome] = useState<number>(3500);

  // Multi-country Tax & Expatriation state
  const [countries, setCountries] = useState<CountryTaxProfile[]>([]);
  const [fromCountry, setFromCountry] = useState<TaxCountryCode>(defaultCountry);
  const [toCountry, setToCountry] = useState<TaxCountryCode>(defaultCountry === 'AE' ? 'CH' : 'AE');
  const [simGain, setSimGain] = useState<number>(50000);
  const [simDivs, setSimDivs] = useState<number>(2000);
  const [expatResult, setExpatResult] = useState<ExpatSimResult | null>(null);

  useEffect(() => {
    setCapital(Math.round(initialCapital || 0));
  }, [initialCapital]);

  useEffect(() => {
    apiFetch<CountryTaxProfile[]>('/api/tax/countries').then(setCountries).catch(() => {});
  }, []);

  // Prefetch tax simulation immediately on mount (zero jump when clicking Fiscalité Multi-Pays!)
  useEffect(() => {
    apiFetch<ExpatSimResult>(
      `/api/tax/simulate?from=${fromCountry}&to=${toCountry}&gain=${simGain}&dividends=${simDivs}`
    )
      .then(setExpatResult)
      .catch(() => {});
  }, [fromCountry, toCountry, simGain, simDivs]);

  useEffect(() => {
    apiFetch<AnalyticsMini>('/api/analytics')
      .then((res) => {
        if (res.cashflowStats.avgMonthlySavings > 0) {
          setMonthlyDca(Math.round(res.cashflowStats.avgMonthlySavings));
        }
        if (res.cashflowStats.avgMonthlyOutflow > 0) {
          setMonthlyExpenseFire(Math.round(res.cashflowStats.avgMonthlyOutflow));
        }
      })
      .catch(() => {});
  }, []);

  const projection = useMemo(() => {
    const rows: { year: number; invested: number; base: number; low: number; high: number }[] = [];
    let curBase = capital;
    let curLow = capital;
    let curHigh = capital;
    let invested = capital;
    const rBase = annualReturn / 100 / 12;
    const rLow = Math.max(0, annualReturn - 2) / 100 / 12;
    const rHigh = (annualReturn + 2) / 100 / 12;

    for (let y = 0; y <= years; y++) {
      rows.push({
        year: y,
        invested: Math.round(invested),
        base: Math.round(curBase),
        low: Math.round(curLow),
        high: Math.round(curHigh),
      });
      for (let m = 0; m < 12; m++) {
        curBase = curBase * (1 + rBase) + monthlyDca;
        curLow = curLow * (1 + rLow) + monthlyDca;
        curHigh = curHigh * (1 + rHigh) + monthlyDca;
        invested += monthlyDca;
      }
      if (eventYear > 0 && y + 1 === eventYear && eventAmount !== 0) {
        curBase = Math.max(0, curBase + eventAmount);
        curLow = Math.max(0, curLow + eventAmount);
        curHigh = Math.max(0, curHigh + eventAmount);
        if (eventAmount > 0) invested += eventAmount;
      }
    }
    return rows;
  }, [capital, monthlyDca, annualReturn, years, eventYear, eventAmount]);

  const finalRow = projection[projection.length - 1];
  const fireTarget = (monthlyExpenseFire * 12) / 0.04;
  const fireYear = projection.find((r) => r.base >= fireTarget)?.year ?? null;
  const milestones = [100_000, 250_000, 500_000, 1_000_000].map((target) => ({
    target,
    year: projection.find((r) => r.base >= target)?.year ?? null,
  }));

  // PEA vs CTO tax calculation
  const peaVsCto = useMemo(() => {
    const grossGain = Math.max(0, finalRow.base - finalRow.invested);
    const peaNet = finalRow.invested + grossGain * (1 - 0.172); // 17.2% PS after 5y
    const ctoNet = finalRow.invested + grossGain * (1 - 0.3); // 30% PFU
    return { peaNet, ctoNet, taxSaved: peaNet - ctoNet };
  }, [finalRow]);

  // Loan calculation
  const loanCalc = useMemo(() => {
    const monthlyR = loanRate / 100 / 12;
    const n = loanYears * 12;
    const monthlyPayment =
      monthlyR > 0 ? (loanAmount * monthlyR) / (1 - Math.pow(1 + monthlyR, -n)) : loanAmount / n;
    const totalPaid = monthlyPayment * n;
    const totalInterest = totalPaid - loanAmount;
    const debtRatio = monthlyIncome > 0 ? (monthlyPayment / monthlyIncome) * 100 : 0;
    return { monthlyPayment, totalInterest, debtRatio };
  }, [loanAmount, loanRate, loanYears, monthlyIncome]);

  const w = 680;
  const h = 235;
  const padL = 64;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const maxY = Math.max(finalRow.high, fireTarget, 1);

  const toPt = (idx: number, val: number) => {
    const x = padL + (idx / Math.max(1, projection.length - 1)) * (w - padL - padR);
    const y = padT + (h - padT - padB) * (1 - val / maxY);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: '1.35rem', fontWeight: 700 }}>Trajectoires & Simulateurs</h1>
          <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Projection de patrimoine multi-scénarios, seuil FIRE, fiscalité PEA vs CTO et capacité d’emprunt
          </p>
        </div>

        <div className="pill-group">
          <button type="button" className={`pill-btn ${subTab === 'trajectory' ? 'active' : ''}`} onClick={() => setSubTab('trajectory')}>
            Trajectoire & FIRE
          </button>
          <button type="button" className={`pill-btn ${subTab === 'pea_cto' ? 'active' : ''}`} onClick={() => setSubTab('pea_cto')}>
            Fiscalité Multi-Pays
          </button>
          <button type="button" className={`pill-btn ${subTab === 'loan' ? 'active' : ''}`} onClick={() => setSubTab('loan')}>
            Emprunt & HCSF 35%
          </button>
        </div>
      </div>

      {subTab === 'trajectory' && (
        <>
          <div className="dashboard-grid">
            <section className="card">
              <div className="card-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Flame size={18} color="var(--gold)" />
                  <h2 className="card-title">Trajectoire sur {years} ans (Scénarios ±2 %)</h2>
                </div>
                <div className="tabular" style={{ fontSize: '1.45rem', fontWeight: 700, color: 'var(--gold)' }}>
                  {formatEur(finalRow.base, hideBalances)}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginBottom: 14, fontSize: '0.84rem' }}>
                <div>
                  Pessimiste : <strong className="tabular">{formatEur(finalRow.low, hideBalances)}</strong>
                </div>
                <div>
                  Optimiste : <strong className="tabular" style={{ color: 'var(--green)' }}>{formatEur(finalRow.high, hideBalances)}</strong>
                </div>
                <div>
                  Objectif FIRE ({formatEur(monthlyExpenseFire, hideBalances)}/mois) :{' '}
                  <strong className="tabular" style={{ color: 'var(--gold)' }}>
                    {formatEur(fireTarget, hideBalances)} {fireYear !== null ? `(An ${fireYear})` : '(> horizon)'}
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
                        {hideBalances ? '•••' : val >= 1_000_000 ? `${(val / 1_000_000).toFixed(1)}M€` : `${Math.round(val / 1000)}K€`}
                      </text>
                    </g>
                  );
                })}
                {/* FIRE target line */}
                {fireTarget <= maxY && (
                  <line
                    x1={padL}
                    x2={w - padR}
                    y1={padT + (h - padT - padB) * (1 - fireTarget / maxY)}
                    y2={padT + (h - padT - padB) * (1 - fireTarget / maxY)}
                    stroke="#22C55E"
                    strokeOpacity="0.45"
                    strokeDasharray="4 4"
                  />
                )}
                <polyline fill="none" stroke="#64748B" strokeWidth="1.6" strokeDasharray="5 4" points={projection.map((r, i) => toPt(i, r.invested)).join(' ')} />
                <polyline fill="none" stroke="#9A9AA4" strokeWidth="1.5" strokeOpacity="0.55" points={projection.map((r, i) => toPt(i, r.low)).join(' ')} />
                <polyline fill="none" stroke="#22C55E" strokeWidth="1.5" strokeOpacity="0.6" points={projection.map((r, i) => toPt(i, r.high)).join(' ')} />
                <polyline fill="none" stroke="#E8C082" strokeWidth="2.6" points={projection.map((r, i) => toPt(i, r.base)).join(' ')} />
              </svg>

              {/* Milestones strip */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8, marginTop: 14 }}>
                {milestones.map((m) => (
                  <div key={m.target} className="surface-soft" style={{ padding: '10px', textAlign: 'center' }}>
                    <div className="tabular" style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--gold)' }}>
                      {m.target >= 1_000_000 ? '1 M€' : `${m.target / 1000} K€`}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                      {m.year !== null ? `Année ${m.year} (${new Date().getFullYear() + m.year})` : 'Au-delà'}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="card">
              <div className="card-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Calculator size={17} color="var(--gold)" />
                  <h2 className="card-title">Paramètres & Événement de vie</h2>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="field">
                  <label htmlFor="sim-cap">Patrimoine financier de départ (€)</label>
                  <input id="sim-cap" type="number" value={capital} onChange={(e) => setCapital(Number(e.target.value) || 0)} />
                </div>
                <div className="field">
                  <label htmlFor="sim-dca">Investissement mensuel : {monthlyDca} € / mois</label>
                  <input id="sim-dca" type="range" min="0" max="6000" step="50" value={monthlyDca} onChange={(e) => setMonthlyDca(Number(e.target.value))} />
                </div>
                <div className="field">
                  <label htmlFor="sim-ret">Rendement annuel espéré : {annualReturn} %</label>
                  <input id="sim-ret" type="range" min="2" max="14" step="0.5" value={annualReturn} onChange={(e) => setAnnualReturn(Number(e.target.value))} />
                </div>
                <div className="field">
                  <label htmlFor="sim-yrs">Horizon : {years} ans</label>
                  <input id="sim-yrs" type="range" min="5" max="40" step="1" value={years} onChange={(e) => setYears(Number(e.target.value))} />
                </div>
                <div className="field">
                  <label htmlFor="sim-fire">Dépenses cibles FIRE (€ / mois)</label>
                  <input id="sim-fire" type="number" value={monthlyExpenseFire} onChange={(e) => setMonthlyExpenseFire(Number(e.target.value) || 0)} />
                </div>
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="ev-yr">Événement année (0=off)</label>
                    <input id="ev-yr" type="number" min="0" max={years} value={eventYear} onChange={(e) => setEventYear(Number(e.target.value) || 0)} />
                  </div>
                  <div className="field">
                    <label htmlFor="ev-amt">Apport / Retrait (€)</label>
                    <input id="ev-amt" type="number" value={eventAmount} onChange={(e) => setEventAmount(Number(e.target.value) || 0)} />
                  </div>
                </div>
              </div>
            </section>
          </div>
        </>
      )}

      {subTab === 'pea_cto' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="card">
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Globe2 size={18} color="var(--gold)" />
                <h2 className="card-title">Comparateur Fiscal Multi-Pays & Expatriation (10 pays)</h2>
              </div>
            </div>

            <div className="form-grid" style={{ marginBottom: 16 }}>
              <div className="field">
                <label>Pays de résidence actuel</label>
                <AureoSelect
                  ariaLabel="Pays de résidence actuel"
                  value={fromCountry}
                  onChange={(v) => setFromCountry(v as TaxCountryCode)}
                  options={countries.map((c) => ({ value: c.code, label: `${c.flag} ${c.name}` }))}
                />
              </div>
              <div className="field">
                <label>Pays comparé (Expatriation / Cible)</label>
                <AureoSelect
                  ariaLabel="Pays comparé"
                  value={toCountry}
                  onChange={(v) => setToCountry(v as TaxCountryCode)}
                  options={countries.map((c) => ({ value: c.code, label: `${c.flag} ${c.name}` }))}
                />
              </div>
              <div className="field">
                <label htmlFor="tax-gain">Plus-value latente simulée (€)</label>
                <input id="tax-gain" type="number" value={simGain} onChange={(e) => setSimGain(Number(e.target.value) || 0)} />
              </div>
              <div className="field">
                <label htmlFor="tax-div">Dividendes annuels simulés (€)</label>
                <input id="tax-div" type="number" value={simDivs} onChange={(e) => setSimDivs(Number(e.target.value) || 0)} />
              </div>
            </div>

            {!expatResult ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
                <div className="skeleton" style={{ height: 92 }} />
                <div className="skeleton" style={{ height: 92 }} />
                <div className="skeleton" style={{ height: 92 }} />
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                <div className="surface-soft">
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    Impôt {expatResult.from.flag} {expatResult.from.name}
                  </div>
                  <div className="tabular" style={{ fontSize: '1.35rem', fontWeight: 700, marginTop: 6, color: 'var(--red)' }}>
                    -{formatEur(expatResult.gainTaxFrom + expatResult.divTaxFrom, hideBalances)}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4 }}>
                    PV {expatResult.from.capitalGainsTaxPct}% · Div {expatResult.from.dividendTaxPct}%
                  </div>
                </div>
                <div className="surface-soft">
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    Impôt {expatResult.to.flag} {expatResult.to.name}
                  </div>
                  <div className="tabular" style={{ fontSize: '1.35rem', fontWeight: 700, marginTop: 6 }}>
                    -{formatEur(expatResult.gainTaxTo + expatResult.divTaxTo, hideBalances)}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4 }}>
                    PV {expatResult.to.capitalGainsTaxPct}% · Div {expatResult.to.dividendTaxPct}%
                  </div>
                </div>
                <div className="surface-soft" style={{ background: 'var(--green-muted)', borderColor: 'color-mix(in srgb, var(--green) 35%, transparent)' }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--green)', fontWeight: 600 }}>Différence fiscale nette</div>
                  <div className="tabular" style={{ fontSize: '1.35rem', fontWeight: 700, marginTop: 6, color: 'var(--green)' }}>
                    {expatResult.taxSaved >= 0 ? '+' : ''}
                    {formatEur(expatResult.taxSaved, hideBalances)}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                    WHT US : {expatResult.from.usWhtTreatyPct}% → {expatResult.to.usWhtTreatyPct}%
                  </div>
                </div>
              </div>
            )}
          </section>

          {expatResult && (
            <div className="dashboard-grid">
              {[expatResult.from, expatResult.to].map((country) => (
                <section key={country.code} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div className="card-header" style={{ marginBottom: 0 }}>
                    <h3 className="card-title">
                      {country.flag} {country.name} ({country.defaultCurrency})
                    </h3>
                    <a
                      href={country.officialSourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      style={{ fontSize: '0.75rem', color: 'var(--gold)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    >
                      Source officielle <ExternalLink size={12} />
                    </a>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{country.wealthTaxNote}</div>
                  {country.wrappers.map((w) => (
                    <div key={w.name} className="surface-soft" style={{ padding: 11, fontSize: '0.8rem' }}>
                      <div style={{ fontWeight: 600, color: 'var(--gold)' }}>{w.name}</div>
                      <div style={{ marginTop: 2 }}>{w.taxSummary}</div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 2 }}>{w.capNote}</div>
                    </div>
                  ))}
                  <div style={{ fontSize: '0.77rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                    <strong>ETFs Irlande (ex: HIWS) :</strong> {country.irelandUcitsNote}
                  </div>
                  <div style={{ fontSize: '0.77rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                    <strong>Comptes étrangers :</strong> {country.foreignAccountNote}
                  </div>
                </section>
              ))}
            </div>
          )}

          <section className="card">
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Scale size={18} color="var(--gold)" />
                <h2 className="card-title">Comparatif PEA (17,2 %) vs CTO (30 %) sur {years} ans</h2>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
              <div className="surface-soft" style={{ padding: 18, borderColor: 'color-mix(in srgb, var(--gold) 40%, transparent)' }}>
                <div style={{ fontSize: '0.82rem', color: 'var(--gold)', fontWeight: 600 }}>PEA (après 5 ans · 17,2 %)</div>
                <div className="tabular" style={{ fontSize: '1.65rem', fontWeight: 700, marginTop: 8 }}>
                  {formatEur(peaVsCto.peaNet, hideBalances)}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 4 }}>Net après prélèvements sociaux</div>
              </div>
              <div className="surface-soft" style={{ padding: 18 }}>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 600 }}>CTO / IBKR / TR (PFU 30 %)</div>
                <div className="tabular" style={{ fontSize: '1.65rem', fontWeight: 700, marginTop: 8 }}>
                  {formatEur(peaVsCto.ctoNet, hideBalances)}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 4 }}>Net après Flat Tax</div>
              </div>
              <div className="surface-soft" style={{ padding: 18 }}>
                <div style={{ fontSize: '0.82rem', color: 'var(--green)', fontWeight: 600 }}>Économie fiscale PEA</div>
                <div className="tabular" style={{ fontSize: '1.65rem', fontWeight: 700, marginTop: 8, color: 'var(--green)' }}>
                  +{formatEur(peaVsCto.taxSaved, hideBalances)}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 4 }}>Plafond versements PEA : 150 000 €</div>
              </div>
            </div>
          </section>
        </div>
      )}

      {subTab === 'loan' && (
        <div className="dashboard-grid">
          <section className="card">
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Building2 size={18} color="#A78BFA" />
                <h2 className="card-title">Simulateur Crédit & Taux d’endettement HCSF (35 %)</h2>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12 }}>
              <div className="surface-soft" style={{ padding: 16 }}>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Mensualité (hors ass.)</div>
                <div className="tabular" style={{ fontSize: '1.45rem', fontWeight: 700, marginTop: 6, color: 'var(--gold)' }}>
                  {formatEur(loanCalc.monthlyPayment, hideBalances)}
                </div>
              </div>
              <div className="surface-soft" style={{ padding: 16 }}>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Coût total intérêts</div>
                <div className="tabular" style={{ fontSize: '1.45rem', fontWeight: 700, marginTop: 6, color: 'var(--red)' }}>
                  {formatEur(loanCalc.totalInterest, hideBalances)}
                </div>
              </div>
              <div className="surface-soft" style={{ padding: 16 }}>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Endettement HCSF</div>
                <div
                  className="tabular"
                  style={{
                    fontSize: '1.45rem',
                    fontWeight: 700,
                    marginTop: 6,
                    color: loanCalc.debtRatio <= 35 ? 'var(--green)' : 'var(--red)',
                  }}
                >
                  {loanCalc.debtRatio.toFixed(1).replace('.', ',')} %
                </div>
              </div>
            </div>
          </section>

          <section className="card">
            <div className="form-grid">
              <div className="field">
                <label htmlFor="loan-amt">Montant emprunté (€)</label>
                <input id="loan-amt" type="number" value={loanAmount} onChange={(e) => setLoanAmount(Number(e.target.value) || 0)} />
              </div>
              <div className="field">
                <label htmlFor="loan-rate">Taux nominal (%)</label>
                <input id="loan-rate" type="number" step="0.05" value={loanRate} onChange={(e) => setLoanRate(Number(e.target.value) || 0)} />
              </div>
              <div className="field">
                <label htmlFor="loan-yrs">Durée (années)</label>
                <input id="loan-yrs" type="number" min="5" max="30" value={loanYears} onChange={(e) => setLoanYears(Number(e.target.value) || 20)} />
              </div>
              <div className="field">
                <label htmlFor="loan-inc">Revenus nets mensuels (€)</label>
                <input id="loan-inc" type="number" value={monthlyIncome} onChange={(e) => setMonthlyIncome(Number(e.target.value) || 0)} />
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
