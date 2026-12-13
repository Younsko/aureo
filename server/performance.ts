import type { BenchmarkSeriesResult, PortfolioOrder, PortfolioSnapshot } from '../shared/types.ts';

const BENCHMARKS: Record<string, string> = {
  'HIWS.L': 'HSBC MSCI World Islamic (HIWS)',
  'CW8.PA': 'Amundi MSCI World (CW8)',
  'ESE.PA': 'BNP Paribas S&P 500 (ESE)',
  'BTC-EUR': 'Bitcoin (EUR)',
};

/**
 * Computes annualized Money-Weighted Return (XIRR) using Newton-Raphson over dated cashflows.
 */
export function computeXirrPct(cashflows: { date: string; amount: number }[]): number {
  if (cashflows.length < 2) return 0;
  const hasPos = cashflows.some((c) => c.amount > 0);
  const hasNeg = cashflows.some((c) => c.amount < 0);
  if (!hasPos || !hasNeg) return 0;

  const sorted = [...cashflows].sort((a, b) => a.date.localeCompare(b.date));
  const t0 = new Date(sorted[0].date).getTime();
  const days = sorted.map((c) => Math.max(0, (new Date(c.date).getTime() - t0) / (1000 * 3600 * 24)));
  const spanDays = days[days.length - 1];
  if (spanDays < 1) {
    const out = sorted.filter((c) => c.amount < 0).reduce((s, c) => s + Math.abs(c.amount), 0);
    const inn = sorted.filter((c) => c.amount > 0).reduce((s, c) => s + c.amount, 0);
    return out > 0 ? Number((((inn - out) / out) * 100).toFixed(2)) : 0;
  }

  let rate = 0.08;
  for (let iter = 0; iter < 40; iter++) {
    let f = 0;
    let df = 0;
    for (let i = 0; i < sorted.length; i++) {
      const yr = days[i] / 365;
      const base = Math.max(0.05, 1 + rate);
      const disc = Math.pow(base, yr);
      f += sorted[i].amount / disc;
      df -= (yr * sorted[i].amount) / (disc * base);
    }
    if (Math.abs(f) < 1e-4 || Math.abs(df) < 1e-9) break;
    const next = rate - f / df;
    if (!Number.isFinite(next) || next <= -0.95 || next > 10) break;
    rate = next;
  }

  // Clamp extreme annualized results on ultra-short (<30d) intervals to total ROI
  if (spanDays < 30) {
    const out = sorted.filter((c) => c.amount < 0).reduce((s, c) => s + Math.abs(c.amount), 0);
    const inn = sorted.filter((c) => c.amount > 0).reduce((s, c) => s + c.amount, 0);
    return out > 0 ? Number((((inn - out) / out) * 100).toFixed(2)) : 0;
  }

  return Number((rate * 100).toFixed(2));
}

/**
 * Computes cumulative Time-Weighted Return (TWR %) across snapshots adjusting for net invested inflows.
 */
export function computeTwrPct(snapshots: PortfolioSnapshot[]): number {
  if (snapshots.length < 2) return 0;
  let twrFactor = 1;
  for (let i = 1; i < snapshots.length; i++) {
    const prev = snapshots[i - 1];
    const curr = snapshots[i];
    const netFlow = curr.invested_amount - prev.invested_amount;
    const denom = prev.financial_worth > 0 ? prev.financial_worth + Math.max(0, netFlow) : prev.gross_worth;
    if (denom <= 0) continue;
    const startVal = prev.financial_worth > 0 ? prev.financial_worth : prev.gross_worth;
    const endVal = curr.financial_worth > 0 ? curr.financial_worth : curr.gross_worth;
    const subReturn = (endVal - netFlow) / Math.max(1, startVal);
    if (Number.isFinite(subReturn) && subReturn > 0.2 && subReturn < 3) {
      twrFactor *= subReturn;
    }
  }
  return Number(((twrFactor - 1) * 100).toFixed(2));
}

function getRangeYahooParams(range: string): { yahooRange: string; cutoffDate: string } {
  const today = new Date();
  const d = new Date(today);
  if (range === '1M') {
    d.setMonth(d.getMonth() - 1);
    return { yahooRange: '1mo', cutoffDate: d.toISOString().slice(0, 10) };
  }
  if (range === '3M') {
    d.setMonth(d.getMonth() - 3);
    return { yahooRange: '3mo', cutoffDate: d.toISOString().slice(0, 10) };
  }
  if (range === 'YTD') {
    return { yahooRange: 'ytd', cutoffDate: `${today.getUTCFullYear()}-01-01` };
  }
  if (range === 'TOUT') {
    return { yahooRange: '5y', cutoffDate: '2000-01-01' };
  }
  d.setFullYear(d.getFullYear() - 1);
  return { yahooRange: '1y', cutoffDate: d.toISOString().slice(0, 10) };
}

export async function fetchBenchmarkComparison(
  range: string,
  benchTicker: string,
  snapshots: PortfolioSnapshot[],
  orders: PortfolioOrder[],
  currentFinancialWorth: number,
  totalInvested: number
): Promise<BenchmarkSeriesResult> {
  const cleanBench = BENCHMARKS[benchTicker] ? benchTicker : 'HIWS.L';
  const benchName = BENCHMARKS[cleanBench];
  const { yahooRange, cutoffDate } = getRangeYahooParams(range.toUpperCase());

  const filteredSnaps = snapshots.filter((s) => s.date >= cutoffDate);
  const snaps = filteredSnaps.length >= 2 ? filteredSnaps : snapshots;

  // Compute TWR & MWR (TRI)
  let twrPct = computeTwrPct(snaps);
  if (twrPct === 0 && totalInvested > 0) {
    twrPct = Number((((currentFinancialWorth - totalInvested) / totalInvested) * 100).toFixed(2));
  }

  let mwrPct = 0;
  if (orders.length > 0 && currentFinancialWorth > 0) {
    const flows: { date: string; amount: number }[] = orders.map((o) => ({
      date: o.date,
      amount: o.side === 'BUY' ? -Math.abs(o.total_eur + o.fees) : Math.abs(o.total_eur - o.fees),
    }));
    flows.push({ date: new Date().toISOString().slice(0, 10), amount: currentFinancialWorth });
    mwrPct = computeXirrPct(flows);
  } else if (totalInvested > 0) {
    mwrPct = Number((((currentFinancialWorth - totalInvested) / totalInvested) * 100).toFixed(2));
  }

  // Fetch Yahoo Finance benchmark history
  const benchMap = new Map<string, number>();
  let benchDates: string[] = [];
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(cleanBench)}?interval=1d&range=${yahooRange}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        chart?: {
          result?: {
            timestamp?: number[];
            indicators?: { quote?: { close?: (number | null)[] }[] };
          }[];
        };
      };
      const result = json.chart?.result?.[0];
      const ts = result?.timestamp || [];
      const closes = result?.indicators?.quote?.[0]?.close || [];
      for (let i = 0; i < ts.length; i++) {
        const c = closes[i];
        if (typeof c === 'number' && Number.isFinite(c) && c > 0) {
          const dt = new Date(ts[i] * 1000).toISOString().slice(0, 10);
          if (dt >= cutoffDate) {
            benchMap.set(dt, c);
            benchDates.push(dt);
          }
        }
      }
    }
  } catch {
    // Offline fallback
  }

  benchDates = [...new Set(benchDates)].sort();
  const baseBench = benchDates.length > 0 ? benchMap.get(benchDates[0]) || 1 : 1;
  const endBench = benchDates.length > 0 ? benchMap.get(benchDates[benchDates.length - 1]) || baseBench : baseBench;
  const benchmarkReturnPct = baseBench > 0 ? Number((((endBench - baseBench) / baseBench) * 100).toFixed(2)) : 0;

  // Build normalized Base-100 points aligning benchmark dates and portfolio snapshots
  const snapByDate = new Map(snaps.map((s) => [s.date, s.financial_worth > 0 ? s.financial_worth : s.gross_worth]));
  const allDates = [...new Set([...benchDates, ...snaps.map((s) => s.date)])].sort();

  const firstPortVal = snaps.length > 0 ? (snaps[0].financial_worth > 0 ? snaps[0].financial_worth : snaps[0].gross_worth) : 0;
  let lastPortVal = firstPortVal || currentFinancialWorth;
  let lastBenchVal = baseBench;

  const sampledDates = allDates.length > 60
    ? allDates.filter((_, i) => i % Math.ceil(allDates.length / 60) === 0 || i === allDates.length - 1)
    : allDates;

  const points = sampledDates.map((date) => {
    if (snapByDate.has(date)) lastPortVal = snapByDate.get(date)!;
    if (benchMap.has(date)) lastBenchVal = benchMap.get(date)!;

    const portfolioIdx = firstPortVal > 0 ? Number(((lastPortVal / firstPortVal) * 100).toFixed(2)) : 100;
    const benchmarkIdx = baseBench > 0 ? Number(((lastBenchVal / baseBench) * 100).toFixed(2)) : 100;
    return { date, portfolioIdx, benchmarkIdx };
  });

  const alphaPct = Number((twrPct - benchmarkReturnPct).toFixed(2));

  return {
    range,
    benchTicker: cleanBench,
    benchName,
    portfolioTwrPct: twrPct,
    portfolioMwrPct: mwrPct,
    benchmarkReturnPct,
    alphaPct,
    points,
  };
}
