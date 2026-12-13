import { execute, persistDatabase, queryAll, queryOne } from './db.ts';
import type { Asset } from '../shared/types.ts';

const YAHOO_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json',
};

export interface MarketSearchResult {
  name: string;
  ticker: string | null;
  coingecko_id: string | null;
  exchange: string;
  type: 'equity' | 'etf' | 'crypto' | 'metal';
  currency: string;
  price?: number;
}

export async function fetchFxRatesToEur(): Promise<Record<string, number>> {
  const rates: Record<string, number> = {
    EUR: 1,
    USD: 0.945,
    GBP: 1.19,
    CHF: 1.07,
    CAD: 0.67,
    AED: 0.257,
    SAR: 0.252,
    MAD: 0.093,
    JPY: 0.0061,
  };
  const pairs = [
    ['USD', 'EURUSD=X'],
    ['GBP', 'EURGBP=X'],
    ['CHF', 'EURCHF=X'],
    ['CAD', 'EURCAD=X'],
    ['AED', 'EURAED=X'],
    ['SAR', 'EURSAR=X'],
    ['MAD', 'EURMAD=X'],
  ] as const;

  await Promise.all(
    pairs.map(async ([ccy, symbol]) => {
      try {
        const res = await fetch(
          `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5d&interval=1d`,
          { headers: YAHOO_HEADERS, signal: AbortSignal.timeout(5000) }
        );
        if (!res.ok) return;
        const json = (await res.json()) as {
          chart?: { result?: Array<{ meta?: { regularMarketPrice?: number } }> };
        };
        const eurPerUnitInverse = json.chart?.result?.[0]?.meta?.regularMarketPrice;
        if (eurPerUnitInverse && eurPerUnitInverse > 0) {
          rates[ccy] = Number((1 / eurPerUnitInverse).toFixed(6));
        }
      } catch {
        // Keep fallback rate
      }
    })
  );

  return rates;
}

let cachedDisplayFx: { ts: number; rates: Record<string, number> } | null = null;

export async function getDisplayFxRatesFromEur(): Promise<Record<string, number>> {
  if (cachedDisplayFx && Date.now() - cachedDisplayFx.ts < 15 * 60 * 1000) {
    return cachedDisplayFx.rates;
  }
  const toEur = await fetchFxRatesToEur();
  const fromEur: Record<string, number> = { EUR: 1 };
  for (const [ccy, eurPerUnit] of Object.entries(toEur)) {
    if (eurPerUnit > 0) {
      fromEur[ccy] = Number((1 / eurPerUnit).toFixed(4));
    }
  }
  cachedDisplayFx = { ts: Date.now(), rates: fromEur };
  return fromEur;
}

export async function fetchGoldSilverEurPerGram(): Promise<{
  goldEurPerGram: number;
  silverEurPerGram: number;
  source: 'Live Yahoo' | 'Estimation locale';
}> {
  let goldEurPerGram = 82.0;
  let silverEurPerGram = 0.95;
  let source: 'Live Yahoo' | 'Estimation locale' = 'Estimation locale';

  try {
    const [fx, goldQ, silverQ] = await Promise.all([
      fetchFxRatesToEur(),
      fetchYahooQuote('GC=F'),
      fetchYahooQuote('SI=F'),
    ]);
    const usdToEur = fx.USD ?? 0.945;
    if (goldQ?.price && goldQ.price > 0) {
      goldEurPerGram = Number(((goldQ.price * usdToEur) / 31.1035).toFixed(2));
      source = 'Live Yahoo';
    }
    if (silverQ?.price && silverQ.price > 0) {
      silverEurPerGram = Number(((silverQ.price * usdToEur) / 31.1035).toFixed(3));
      source = 'Live Yahoo';
    }
  } catch {
    // Keep safe fallback
  }

  return { goldEurPerGram, silverEurPerGram, source };
}

export async function fetchYahooFundamentals(ticker: string): Promise<{
  available: boolean;
  name?: string;
  sector?: string;
  industry?: string;
  marketCap?: number;
  totalDebt?: number;
  totalCash?: number;
}> {
  try {
    const url = `https://query1.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(ticker)}?modules=assetProfile,financialData,defaultKeyStatistics,price`;
    const res = await fetch(url, { headers: YAHOO_HEADERS, signal: AbortSignal.timeout(5000) });
    if (!res.ok) return { available: false };
    const json = (await res.json()) as {
      quoteSummary?: {
        result?: Array<{
          assetProfile?: { sector?: string; industry?: string };
          financialData?: { totalDebt?: { raw?: number }; totalCash?: { raw?: number } };
          price?: { longName?: string; shortName?: string; marketCap?: { raw?: number } };
        }>;
      };
    };
    const r = json.quoteSummary?.result?.[0];
    if (!r) return { available: false };
    return {
      available: true,
      name: r.price?.longName || r.price?.shortName || ticker,
      sector: r.assetProfile?.sector || '',
      industry: r.assetProfile?.industry || '',
      marketCap: r.price?.marketCap?.raw,
      totalDebt: r.financialData?.totalDebt?.raw,
      totalCash: r.financialData?.totalCash?.raw,
    };
  } catch {
    return { available: false };
  }
}

export async function fetchYahooQuote(ticker: string): Promise<{
  price: number;
  previousClose: number;
  currency: string;
  sparkline: number[];
  dividendYieldPct: number | null;
  dividendMonths: number[];
} | null> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=1y&interval=1d&events=div`;
    const res = await fetch(url, { headers: YAHOO_HEADERS, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;

    const json = (await res.json()) as {
      chart?: {
        result?: Array<{
          meta?: {
            regularMarketPrice?: number;
            chartPreviousClose?: number;
            previousClose?: number;
            currency?: string;
          };
          events?: {
            dividends?: Record<string, { amount?: number; date?: number }>;
          };
          indicators?: {
            quote?: Array<{ close?: Array<number | null> }>;
          };
        }>;
      };
    };

    const result = json.chart?.result?.[0];
    if (!result?.meta?.regularMarketPrice) return null;

    const closes = (result.indicators?.quote?.[0]?.close ?? []).filter(
      (n): n is number => typeof n === 'number' && Number.isFinite(n)
    );
    const price = result.meta.regularMarketPrice;
    const previousClose =
      result.meta.previousClose ??
      (closes.length >= 2 ? closes[closes.length - 2] : result.meta.chartPreviousClose ?? price);

    // Extract real trailing 12m dividend yield & payout months
    const divMap = result.events?.dividends ?? {};
    const divEvents = Object.values(divMap).filter(
      (d): d is { amount: number; date: number } => typeof d.amount === 'number' && typeof d.date === 'number'
    );
    let dividendYieldPct: number | null = null;
    const monthSet = new Set<number>();

    if (divEvents.length > 0 && price > 0) {
      const totalDiv = divEvents.reduce((s, d) => s + d.amount, 0);
      dividendYieldPct = Number(((totalDiv / price) * 100).toFixed(2));
      for (const ev of divEvents) {
        const dt = new Date(ev.date * 1000);
        monthSet.add(dt.getUTCMonth() + 1); // 1..12
      }
    }

    return {
      price,
      previousClose,
      currency: (result.meta.currency || 'EUR').toUpperCase(),
      sparkline: closes.slice(-22),
      dividendYieldPct,
      dividendMonths: [...monthSet].sort((a, b) => a - b),
    };
  } catch {
    return null;
  }
}

export async function fetchOnChainBalance(
  chain: 'btc' | 'eth' | 'sol',
  address: string
): Promise<number | null> {
  const addr = address.trim();
  if (!addr) return null;

  try {
    if (chain === 'btc') {
      const res = await fetch(`https://blockstream.info/api/address/${encodeURIComponent(addr)}`, {
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        chain_stats?: { funded_txo_sum?: number; spent_txo_sum?: number };
      };
      const satoshis = (data.chain_stats?.funded_txo_sum ?? 0) - (data.chain_stats?.spent_txo_sum ?? 0);
      return Number((satoshis / 1e8).toFixed(8));
    }

    if (chain === 'eth') {
      const res = await fetch('https://ethereum-rpc.publicnode.com', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_getBalance', params: [addr, 'latest'] }),
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { result?: string };
      if (!data.result) return null;
      const wei = BigInt(data.result);
      return Number((Number(wei) / 1e18).toFixed(6));
    }

    if (chain === 'sol') {
      const res = await fetch('https://api.mainnet-beta.solana.com', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getBalance', params: [addr] }),
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { result?: { value?: number } };
      if (typeof data.result?.value !== 'number') return null;
      return Number((data.result.value / 1e9).toFixed(6));
    }
  } catch {
    return null;
  }
  return null;
}

export async function fetchCoinGeckoBatch(
  ids: string[]
): Promise<Record<string, { priceEur: number; prevCloseEur: number; sparkline: number[] }>> {
  const out: Record<string, { priceEur: number; prevCloseEur: number; sparkline: number[] }> = {};
  if (ids.length === 0) return out;

  try {
    const uniqueIds = [...new Set(ids)].join(',');
    const url = `https://api.coingecko.com/api/v3/coins/markets?vs_currency=eur&ids=${encodeURIComponent(uniqueIds)}&sparkline=true&price_change_percentage=24h`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'aureo-wealth/1.0' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return out;

    const rows = (await res.json()) as Array<{
      id: string;
      current_price: number;
      price_change_percentage_24h?: number;
      sparkline_in_7d?: { price?: number[] };
    }>;

    for (const row of rows) {
      if (!row.id || typeof row.current_price !== 'number') continue;
      const pct24 = row.price_change_percentage_24h ?? 0;
      const prevCloseEur = pct24 !== -100 ? row.current_price / (1 + pct24 / 100) : row.current_price;
      const rawSpark = row.sparkline_in_7d?.price ?? [];
      const step = Math.max(1, Math.floor(rawSpark.length / 14));
      const sparkline: number[] = [];
      for (let i = 0; i < rawSpark.length; i += step) {
        sparkline.push(Number(rawSpark[i].toFixed(2)));
      }
      if (rawSpark.length > 0 && sparkline[sparkline.length - 1] !== rawSpark[rawSpark.length - 1]) {
        sparkline.push(Number(rawSpark[rawSpark.length - 1].toFixed(2)));
      }
      out[row.id] = {
        priceEur: row.current_price,
        prevCloseEur: Number(prevCloseEur.toFixed(4)),
        sparkline,
      };
    }
  } catch {
    // Graceful fallback
  }
  return out;
}

export async function searchMarketInstruments(query: string): Promise<MarketSearchResult[]> {
  const q = query.trim();
  if (!q) return [];
  const results: MarketSearchResult[] = [];

  await Promise.all([
    (async () => {
      try {
        const res = await fetch(
          `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=6&newsCount=0`,
          { headers: YAHOO_HEADERS, signal: AbortSignal.timeout(5000) }
        );
        if (!res.ok) return;
        const json = (await res.json()) as {
          quotes?: Array<{
            symbol?: string;
            shortname?: string;
            longname?: string;
            quoteType?: string;
            exchDisp?: string;
          }>;
        };
        for (const item of json.quotes ?? []) {
          if (!item.symbol) continue;
          const qt = (item.quoteType || '').toUpperCase();
          if (qt === 'CRYPTOCURRENCY') continue;
          results.push({
            name: item.longname || item.shortname || item.symbol,
            ticker: item.symbol,
            coingecko_id: null,
            exchange: item.exchDisp || 'Marché',
            type: qt === 'ETF' ? 'etf' : qt === 'FUTURE' ? 'metal' : 'equity',
            currency: item.symbol.endsWith('.PA') || item.symbol.endsWith('.DE') ? 'EUR' : 'USD',
          });
        }
      } catch {
        // Ignore
      }
    })(),
    (async () => {
      try {
        const res = await fetch(
          `https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(q)}`,
          { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(5000) }
        );
        if (!res.ok) return;
        const json = (await res.json()) as {
          coins?: Array<{ id: string; name: string; symbol: string; market_cap_rank?: number }>;
        };
        for (const coin of (json.coins ?? []).slice(0, 4)) {
          results.push({
            name: `${coin.name} (${coin.symbol.toUpperCase()})`,
            ticker: coin.symbol.toUpperCase(),
            coingecko_id: coin.id,
            exchange: coin.market_cap_rank ? `Crypto #${coin.market_cap_rank}` : 'Crypto',
            type: 'crypto',
            currency: 'EUR',
          });
        }
      } catch {
        // Ignore
      }
    })(),
  ]);

  return results;
}

export function recalculateAccountBalancesAndSnapshot(): {
  grossWorth: number;
  netWorth: number;
  financialWorth: number;
  investedAmount: number;
} {
  const accounts = queryAll<{ id: number; category: string; is_liability: number; balance: number }>(
    'SELECT id, category, is_liability, balance FROM accounts'
  );

  for (const acc of accounts) {
    const assets = queryAll<{ quantity: number; price_eur: number }>(
      'SELECT quantity, price_eur FROM assets WHERE account_id = ?',
      [acc.id]
    );
    if (assets.length > 0) {
      const total = assets.reduce((sum, a) => sum + a.quantity * a.price_eur, 0);
      execute('UPDATE accounts SET balance = ?, last_synced_at = ? WHERE id = ?', [
        Number(total.toFixed(2)),
        new Date().toISOString(),
        acc.id,
      ]);
    }
  }

  const updatedAccounts = queryAll<{ category: string; is_liability: number; balance: number }>(
    'SELECT category, is_liability, balance FROM accounts'
  );

  let grossWorth = 0;
  let liabilities = 0;
  let financialWorth = 0;

  for (const acc of updatedAccounts) {
    if (acc.is_liability) {
      liabilities += acc.balance;
    } else {
      grossWorth += acc.balance;
      if (['checking', 'savings', 'pea', 'cto', 'assurance_vie', 'crypto', 'metals', 'startup'].includes(acc.category)) {
        financialWorth += acc.balance;
      }
    }
  }

  const allAssets = queryAll<{ quantity: number; buy_price: number; category: string }>(
    'SELECT quantity, buy_price, category FROM assets'
  );
  const investedAmount = allAssets
    .filter((a) => a.category !== 'loan')
    .reduce((sum, a) => sum + a.quantity * a.buy_price, 0);

  const netWorth = grossWorth - liabilities;
  if (grossWorth > 0 || liabilities > 0) {
    const today = new Date().toISOString().slice(0, 10);
    execute(
      `INSERT OR REPLACE INTO snapshots (date, gross_worth, net_worth, financial_worth, invested_amount)
       VALUES (?, ?, ?, ?, ?)`,
      [
        today,
        Math.round(grossWorth),
        Math.round(netWorth),
        Math.round(financialWorth),
        Math.round(investedAmount),
      ]
    );
  }

  return {
    grossWorth: Number(grossWorth.toFixed(2)),
    netWorth: Number(netWorth.toFixed(2)),
    financialWorth: Number(financialWorth.toFixed(2)),
    investedAmount: Number(investedAmount.toFixed(2)),
  };
}

export async function refreshAllMarketData(sourceLabel = 'Actualisation manuelle'): Promise<{
  updated: number;
  failed: number;
  durationMs: number;
  fxRates: Record<string, number>;
  details: string;
}> {
  const started = Date.now();
  const now = new Date().toISOString();
  const assets = queryAll<Asset & { sparkline_json?: string; wallet_address?: string; wallet_chain?: 'btc' | 'eth' | 'sol' }>(
    'SELECT * FROM assets WHERE ticker IS NOT NULL OR coingecko_id IS NOT NULL OR wallet_address IS NOT NULL'
  );

  const fxRates = await fetchFxRatesToEur();
  const cryptoIds = assets
    .map((a) => a.coingecko_id)
    .filter((id): id is string => Boolean(id && id.trim().length > 0));
  const cryptoQuotes = await fetchCoinGeckoBatch(cryptoIds);

  let updated = 0;
  let failed = 0;
  const updatedNames: string[] = [];

  // 1. Sync On-Chain Crypto Wallets if wallet_address is set
  await Promise.all(
    assets
      .filter((a) => a.wallet_address && a.wallet_chain)
      .map(async (asset) => {
        const bal = await fetchOnChainBalance(asset.wallet_chain!, asset.wallet_address!);
        if (bal !== null) {
          execute('UPDATE assets SET quantity = ?, last_refreshed_at = ? WHERE id = ?', [bal, now, asset.id]);
        }
      })
  );

  // 2. Sync Crypto Market Prices
  for (const asset of assets) {
    if (asset.coingecko_id) {
      const q = cryptoQuotes[asset.coingecko_id];
      if (q) {
        execute(
          `UPDATE assets SET current_price = ?, currency = 'EUR', price_eur = ?, previous_close_eur = ?,
           sparkline_json = ?, last_refreshed_at = ? WHERE id = ?`,
          [q.priceEur, q.priceEur, q.prevCloseEur, JSON.stringify(q.sparkline), now, asset.id]
        );
        updated++;
        updatedNames.push(asset.ticker || asset.name);
      } else {
        failed++;
      }
    }
  }

  // 3. Sync Yahoo Finance Stocks / ETFs / Metals + Real Dividend Events
  const equityAssets = assets.filter((a) => !a.coingecko_id && a.ticker);
  await Promise.all(
    equityAssets.map(async (asset) => {
      if (!asset.ticker) return;
      const q = await fetchYahooQuote(asset.ticker);
      if (!q) {
        failed++;
        return;
      }
      const fx = fxRates[q.currency] ?? 1;
      const priceEur = Number((q.price * fx).toFixed(4));
      const prevEur = Number((q.previousClose * fx).toFixed(4));
      const sparkEur = q.sparkline.map((v) => Number((v * fx).toFixed(2)));
      const divYield =
        q.dividendYieldPct !== null && (asset.annual_dividend_yield === 0 || q.dividendYieldPct > 0)
          ? q.dividendYieldPct
          : asset.annual_dividend_yield;

      execute(
        `UPDATE assets SET current_price = ?, currency = ?, price_eur = ?, previous_close_eur = ?,
         annual_dividend_yield = ?, dividend_months_json = ?, sparkline_json = ?, last_refreshed_at = ? WHERE id = ?`,
        [
          Number(q.price.toFixed(4)),
          q.currency,
          priceEur,
          prevEur,
          divYield,
          JSON.stringify(q.dividendMonths),
          JSON.stringify(sparkEur),
          now,
          asset.id,
        ]
      );
      updated++;
      updatedNames.push(asset.ticker);
    })
  );

  recalculateAccountBalancesAndSnapshot();
  execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('last_full_refresh', ?)", [now]);

  const durationMs = Date.now() - started;
  const status = failed === 0 ? 'ok' : updated > 0 ? 'partial' : 'error';
  const details =
    updated > 0
      ? `${updated} actif(s) actualisés (${updatedNames.slice(0, 6).join(', ')}${updatedNames.length > 6 ? '…' : ''})${failed > 0 ? `, ${failed} échec(s)` : ''}`
      : 'Aucun cours distant à actualiser';

  execute(
    `INSERT INTO sync_logs (source, status, details, items_updated, duration_ms)
     VALUES (?, ?, ?, ?, ?)`,
    [sourceLabel, status, details, updated, durationMs]
  );
  persistDatabase();

  void queryOne;

  return { updated, failed, durationMs, fxRates, details };
}
