import type { Account, Asset, Transaction } from '../shared/types.ts';

export interface EtfLookThroughProfile {
  tickers: string[];
  name: string;
  regions: Record<string, number>;
  sectors: Record<string, number>;
  topHoldings: { name: string; ticker: string; pct: number }[];
}

export const ETF_LOOKTHROUGH_DB: EtfLookThroughProfile[] = [
  {
    tickers: ['HIWS', 'HIWS.L', 'HIWS.AS', 'IE000X9FTI22'],
    name: 'HSBC MSCI World Islamic ESG',
    regions: { 'États-Unis': 72, Europe: 16, Japon: 6, 'Asie-Pacifique': 4, Autres: 2 },
    sectors: { Technologie: 37, Santé: 19, Industrie: 16, Consommation: 13, Énergie: 9, Matériaux: 6 },
    topHoldings: [
      { name: 'Microsoft', ticker: 'MSFT', pct: 12.4 },
      { name: 'NVIDIA', ticker: 'NVDA', pct: 9.8 },
      { name: 'Apple', ticker: 'AAPL', pct: 6.2 },
      { name: 'Tesla', ticker: 'TSLA', pct: 4.1 },
      { name: 'Eli Lilly', ticker: 'LLY', pct: 3.6 },
      { name: 'Exxon Mobil', ticker: 'XOM', pct: 3.1 },
    ],
  },
  {
    tickers: ['ISWD', 'ISWD.L', 'IE00B27YCN58'],
    name: 'iShares MSCI World Islamic',
    regions: { 'États-Unis': 65, Europe: 21, Japon: 7, 'Asie-Pacifique': 5, Autres: 2 },
    sectors: { Technologie: 28, Santé: 20, Énergie: 17, Industrie: 15, Consommation: 12, Matériaux: 8 },
    topHoldings: [
      { name: 'Microsoft', ticker: 'MSFT', pct: 11.2 },
      { name: 'Exxon Mobil', ticker: 'XOM', pct: 4.8 },
      { name: 'Procter & Gamble', ticker: 'PG', pct: 3.9 },
      { name: 'Johnson & Johnson', ticker: 'JNJ', pct: 3.6 },
      { name: 'Chevron', ticker: 'CVX', pct: 3.1 },
    ],
  },
  {
    tickers: ['ISUS', 'ISUS.L', 'IE00B296QM64', 'SPUS', 'HLAL'],
    name: 'US Islamic / Shariah Equity ETF',
    regions: { 'États-Unis': 100 },
    sectors: { Technologie: 44, Santé: 18, Consommation: 14, Industrie: 12, Énergie: 8, Matériaux: 4 },
    topHoldings: [
      { name: 'Microsoft', ticker: 'MSFT', pct: 13.5 },
      { name: 'Apple', ticker: 'AAPL', pct: 10.2 },
      { name: 'NVIDIA', ticker: 'NVDA', pct: 9.4 },
      { name: 'Tesla', ticker: 'TSLA', pct: 4.5 },
      { name: 'Exxon Mobil', ticker: 'XOM', pct: 3.8 },
    ],
  },
  {
    tickers: ['IGDA', 'IGDA.L', 'IE000UOXRAM8'],
    name: 'Invesco DJ Islamic Global Developed',
    regions: { 'États-Unis': 76, Europe: 14, Japon: 5, 'Asie-Pacifique': 3, Autres: 2 },
    sectors: { Technologie: 42, Santé: 17, Consommation: 15, Industrie: 13, Énergie: 8, Matériaux: 5 },
    topHoldings: [
      { name: 'Microsoft', ticker: 'MSFT', pct: 9.5 },
      { name: 'Apple', ticker: 'AAPL', pct: 8.9 },
      { name: 'NVIDIA', ticker: 'NVDA', pct: 8.4 },
      { name: 'Meta Platforms', ticker: 'META', pct: 4.2 },
      { name: 'Alphabet', ticker: 'GOOGL', pct: 4.0 },
    ],
  },
  {
    tickers: ['CW8', 'CW8.PA', 'LU1681043599', 'WPEA', 'WPEA.PA', 'VWCE', 'VWCE.DE'],
    name: 'MSCI World / FTSE All-World',
    regions: { 'États-Unis': 69, Europe: 16, Japon: 6, 'Asie-Pacifique': 5, Émergents: 4 },
    sectors: { Technologie: 25, Finance: 16, Santé: 12, Industrie: 11, Consommation: 21, Énergie: 5, Autres: 10 },
    topHoldings: [
      { name: 'Apple', ticker: 'AAPL', pct: 4.9 },
      { name: 'Microsoft', ticker: 'MSFT', pct: 4.6 },
      { name: 'NVIDIA', ticker: 'NVDA', pct: 4.4 },
      { name: 'Amazon', ticker: 'AMZN', pct: 2.8 },
      { name: 'Alphabet', ticker: 'GOOGL', pct: 2.5 },
    ],
  },
  {
    tickers: ['ESE', 'ESE.PA', 'FR0011550185', 'SPY', 'VOO', 'VUAA', 'CSPX'],
    name: 'S&P 500 ETF',
    regions: { 'États-Unis': 100 },
    sectors: { Technologie: 31, Finance: 13, Santé: 12, Consommation: 20, Industrie: 9, Énergie: 4, Autres: 11 },
    topHoldings: [
      { name: 'Apple', ticker: 'AAPL', pct: 7.1 },
      { name: 'Microsoft', ticker: 'MSFT', pct: 6.5 },
      { name: 'NVIDIA', ticker: 'NVDA', pct: 6.3 },
      { name: 'Amazon', ticker: 'AMZN', pct: 3.9 },
      { name: 'Meta Platforms', ticker: 'META', pct: 2.7 },
    ],
  },
  {
    tickers: ['GOLD.PA', 'SGLD', 'FR0013416716'],
    name: 'Or Physique (ETC)',
    regions: { 'Mondial (Métaux)': 100 },
    sectors: { 'Or Physique': 100 },
    topHoldings: [{ name: 'Lingots Or Alloué LBMA', ticker: 'XAU', pct: 100 }],
  },
];

export function computeLookThrough(assets: Asset[]) {
  const regionTotals = new Map<string, number>();
  const sectorTotals = new Map<string, number>();
  const companyTotals = new Map<string, { name: string; ticker: string; valueEur: number; sources: Set<string> }>();

  let coveredValueEur = 0;
  let totalEquityValueEur = 0;

  for (const a of assets) {
    if (a.category === 'loan' || a.category === 'checking' || a.category === 'savings') continue;
    const val = a.quantity * a.price_eur;
    if (val <= 0) continue;
    totalEquityValueEur += val;

    const cleanT = (a.ticker || '').toUpperCase();
    const cleanIsin = (a.isin || '').toUpperCase();
    const match = ETF_LOOKTHROUGH_DB.find(
      (e) => e.tickers.includes(cleanT) || (cleanIsin && e.tickers.includes(cleanIsin))
    );

    if (match) {
      coveredValueEur += val;
      for (const [reg, pct] of Object.entries(match.regions)) {
        regionTotals.set(reg, (regionTotals.get(reg) ?? 0) + (val * pct) / 100);
      }
      for (const [sec, pct] of Object.entries(match.sectors)) {
        sectorTotals.set(sec, (sectorTotals.get(sec) ?? 0) + (val * pct) / 100);
      }
      for (const h of match.topHoldings) {
        const prev = companyTotals.get(h.ticker) ?? {
          name: h.name,
          ticker: h.ticker,
          valueEur: 0,
          sources: new Set<string>(),
        };
        prev.valueEur += (val * h.pct) / 100;
        prev.sources.add(a.ticker || a.name);
        companyTotals.set(h.ticker, prev);
      }
    } else if (a.category === 'crypto') {
      coveredValueEur += val;
      regionTotals.set('Mondial (Crypto)', (regionTotals.get('Mondial (Crypto)') ?? 0) + val);
      sectorTotals.set('Actifs Numériques', (sectorTotals.get('Actifs Numériques') ?? 0) + val);
    } else if (a.category === 'real_estate') {
      coveredValueEur += val;
      regionTotals.set('Immobilier Local', (regionTotals.get('Immobilier Local') ?? 0) + val);
      sectorTotals.set('Immobilier', (sectorTotals.get('Immobilier') ?? 0) + val);
    } else if (cleanT) {
      coveredValueEur += val;
      const isEu = cleanT.endsWith('.PA') || cleanT.endsWith('.DE') || cleanT.endsWith('.AS');
      regionTotals.set(isEu ? 'Europe' : 'États-Unis', (regionTotals.get(isEu ? 'Europe' : 'États-Unis') ?? 0) + val);
      sectorTotals.set('Actions Directes', (sectorTotals.get('Actions Directes') ?? 0) + val);
      const prev = companyTotals.get(cleanT) ?? {
        name: a.name,
        ticker: cleanT,
        valueEur: 0,
        sources: new Set<string>(),
      };
      prev.valueEur += val;
      prev.sources.add('Ligne directe');
      companyTotals.set(cleanT, prev);
    }
  }

  const denom = Math.max(coveredValueEur, 1);
  const regions = [...regionTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, valueEur]) => ({
      name,
      valueEur: Number(valueEur.toFixed(2)),
      pct: Number(((valueEur / denom) * 100).toFixed(1)),
    }));

  const sectors = [...sectorTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, valueEur]) => ({
      name,
      valueEur: Number(valueEur.toFixed(2)),
      pct: Number(((valueEur / denom) * 100).toFixed(1)),
    }));

  const topExposures = [...companyTotals.values()]
    .sort((a, b) => b.valueEur - a.valueEur)
    .slice(0, 8)
    .map((c) => ({
      name: c.name,
      ticker: c.ticker,
      valueEur: Number(c.valueEur.toFixed(2)),
      pct: Number(((c.valueEur / denom) * 100).toFixed(1)),
      sources: [...c.sources],
      overlap: c.sources.size > 1,
    }));

  return {
    coveredPct: totalEquityValueEur > 0 ? Number(((coveredValueEur / totalEquityValueEur) * 100).toFixed(0)) : 0,
    regions,
    sectors,
    topExposures,
  };
}

export interface HealthCheckIssue {
  id: string;
  severity: 'info' | 'warning';
  title: string;
  details: string;
}

export function computePortfolioHealthCheck(
  accounts: Account[],
  assets: Asset[],
  transactions: Transaction[]
): HealthCheckIssue[] {
  const issues: HealthCheckIssue[] = [];
  const now = Date.now();

  // 1. Assets missing buy_price (PRU)
  const missingPru = assets.filter((a) => a.category !== 'loan' && a.category !== 'checking' && a.buy_price <= 0);
  if (missingPru.length > 0) {
    issues.push({
      id: 'missing-pru',
      severity: 'warning',
      title: `${missingPru.length} actif(s) sans prix d’achat (PRU)`,
      details: `Renseigne le PRU de ${missingPru.slice(0, 3).map((a) => a.name).join(', ')} pour une plus-value exacte.`,
    });
  }

  // 2. Stale accounts (> 30 days since sync)
  const staleAccounts = accounts.filter((acc) => {
    if (!acc.last_synced_at) return true;
    return (now - new Date(acc.last_synced_at).getTime()) / (1000 * 3600 * 24) > 30;
  });
  if (staleAccounts.length > 0) {
    issues.push({
      id: 'stale-accounts',
      severity: 'info',
      title: `${staleAccounts.length} compte(s) non actualisés depuis > 30 jours`,
      details: `Pense à lancer Sync ou mettre à jour : ${staleAccounts.slice(0, 3).map((a) => a.name).join(', ')}.`,
    });
  }

  // 3. Concentration check (> 45% in a single non-real-estate asset when >= 3 assets)
  const nonLoan = assets.filter((a) => a.category !== 'loan' && a.category !== 'real_estate');
  const totalNonLoan = nonLoan.reduce((s, a) => s + a.quantity * a.price_eur, 0);
  if (nonLoan.length >= 3 && totalNonLoan > 0) {
    for (const a of nonLoan) {
      const share = ((a.quantity * a.price_eur) / totalNonLoan) * 100;
      if (share > 45) {
        issues.push({
          id: `concentration-${a.id}`,
          severity: 'warning',
          title: `Forte concentration sur ${a.name} (${share.toFixed(0)} %)`,
          details: 'Plus de 45 % de ton patrimoine financier repose sur une seule ligne.',
        });
      }
    }
  }

  // 4. Potential duplicate internal transfers (same date, opposite exact amounts across different accounts)
  let duplicateTransferCount = 0;
  for (let i = 0; i < transactions.length; i++) {
    for (let j = i + 1; j < transactions.length; j++) {
      const a = transactions[i];
      const b = transactions[j];
      if (
        a.date === b.date &&
        a.account_id !== b.account_id &&
        Math.abs(a.amount + b.amount) < 0.01 &&
        a.category !== 'Virements'
      ) {
        duplicateTransferCount++;
      }
    }
  }
  if (duplicateTransferCount > 0) {
    issues.push({
      id: 'dup-transfers',
      severity: 'info',
      title: `${duplicateTransferCount} virement(s) interne(s) possiblement compté(s) en dépense`,
      details: 'Deux opérations opposées le même jour entre deux comptes — passe-les en catégorie "Virements".',
    });
  }

  return issues;
}
