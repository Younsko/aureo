import crypto from 'node:crypto';

export interface CryptoHolding {
  symbol: string;
  coingeckoId: string | null;
  name: string;
  quantity: number;
  isFiat: boolean;
}

const SYMBOL_TO_COINGECKO: Record<string, { id: string; name: string }> = {
  BTC: { id: 'bitcoin', name: 'Bitcoin' },
  XBT: { id: 'bitcoin', name: 'Bitcoin' },
  ETH: { id: 'ethereum', name: 'Ethereum' },
  SOL: { id: 'solana', name: 'Solana' },
  BNB: { id: 'binancecoin', name: 'BNB' },
  XRP: { id: 'ripple', name: 'XRP' },
  ADA: { id: 'cardano', name: 'Cardano' },
  AVAX: { id: 'avalanche-2', name: 'Avalanche' },
  LINK: { id: 'chainlink', name: 'Chainlink' },
  DOT: { id: 'polkadot', name: 'Polkadot' },
  TON: { id: 'the-open-network', name: 'Toncoin' },
  ARB: { id: 'arbitrum', name: 'Arbitrum' },
  OP: { id: 'optimism', name: 'Optimism' },
  SUI: { id: 'sui', name: 'Sui' },
  USDT: { id: 'tether', name: 'Tether USDt' },
  USDC: { id: 'usd-coin', name: 'USD Coin' },
};

const FIAT_SYMBOLS = new Set(['EUR', 'USD', 'GBP', 'CHF', 'CAD', 'AE', 'AED']);

export function mapExchangeSymbolToCoinGecko(rawSymbol: string): { symbol: string; coingeckoId: string | null; name: string; isFiat: boolean } {
  let sym = rawSymbol.trim().toUpperCase();
  // Kraken prefixes spot assets with X or Z, and staking suffixes like .F / .S
  sym = sym.replace(/\.(F|S|M)$/, '');
  if (sym === 'XXBT') sym = 'BTC';
  else if (sym === 'XETH') sym = 'ETH';
  else if (sym === 'XXRP') sym = 'XRP';
  else if (sym === 'ZEUR') sym = 'EUR';
  else if (sym === 'ZUSD') sym = 'USD';
  else if (sym === 'ZGBP') sym = 'GBP';
  else if (sym === 'ZCAD') sym = 'CAD';
  else if (sym.startsWith('LD') && sym.length > 3 && SYMBOL_TO_COINGECKO[sym.slice(2)]) {
    // Binance Simple Earn flexible tokens (e.g. LDBTC)
    sym = sym.slice(2);
  }

  const isFiat = FIAT_SYMBOLS.has(sym);
  const mapped = SYMBOL_TO_COINGECKO[sym];
  return {
    symbol: sym,
    coingeckoId: mapped ? mapped.id : null,
    name: mapped ? mapped.name : sym,
    isFiat,
  };
}

/**
 * Computes Binance REST API HMAC-SHA256 signature.
 */
export function signBinanceQuery(queryString: string, apiSecret: string): string {
  return crypto.createHmac('sha256', apiSecret).update(queryString).digest('hex');
}

export async function fetchBinanceBalances(apiKey: string, apiSecret: string): Promise<CryptoHolding[]> {
  const cleanKey = apiKey.trim();
  const cleanSecret = apiSecret.trim();
  if (!cleanKey || !cleanSecret) throw new Error('Clé API et Secret Binance requis.');

  const timestamp = Date.now();
  const qs = `omitZeroBalances=true&timestamp=${timestamp}`;
  const sig = signBinanceQuery(qs, cleanSecret);

  const res = await fetch(`https://api.binance.com/api/v3/account?${qs}&signature=${sig}`, {
    headers: {
      'X-MBX-APIKEY': cleanKey,
      'User-Agent': 'Aureo-Wealth/2.0',
    },
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Binance HTTP ${res.status} : ${errText.slice(0, 140)}`);
  }

  const json = (await res.json()) as {
    balances?: { asset: string; free: string; locked: string }[];
  };

  const merged = new Map<string, CryptoHolding>();
  for (const b of json.balances || []) {
    const qty = Number(b.free || 0) + Number(b.locked || 0);
    if (!Number.isFinite(qty) || qty <= 0.000001) continue;
    const info = mapExchangeSymbolToCoinGecko(b.asset);
    const prev = merged.get(info.symbol);
    if (prev) {
      prev.quantity += qty;
    } else {
      merged.set(info.symbol, {
        symbol: info.symbol,
        coingeckoId: info.coingeckoId,
        name: info.name,
        quantity: qty,
        isFiat: info.isFiat,
      });
    }
  }
  return [...merged.values()];
}

/**
 * Computes Kraken REST API HMAC-SHA512 signature (API-Sign header).
 */
export function signKrakenRequest(
  urlPath: string,
  nonce: string,
  postData: string,
  apiSecretBase64: string
): string {
  const secretBuffer = Buffer.from(apiSecretBase64, 'base64');
  const hash = crypto.createHash('sha256').update(nonce + postData).digest();
  const message = Buffer.concat([Buffer.from(urlPath, 'utf8'), hash]);
  return crypto.createHmac('sha512', secretBuffer).update(message).digest('base64');
}

export async function fetchKrakenBalances(apiKey: string, apiSecret: string): Promise<CryptoHolding[]> {
  const cleanKey = apiKey.trim();
  const cleanSecret = apiSecret.trim();
  if (!cleanKey || !cleanSecret) throw new Error('Clé API et Secret Kraken requis.');

  const urlPath = '/0/private/Balance';
  const nonce = String(Date.now() * 1000);
  const postData = `nonce=${nonce}`;
  const signature = signKrakenRequest(urlPath, nonce, postData, cleanSecret);

  const res = await fetch(`https://api.kraken.com${urlPath}`, {
    method: 'POST',
    headers: {
      'API-Key': cleanKey,
      'API-Sign': signature,
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'Aureo-Wealth/2.0',
    },
    body: postData,
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    throw new Error(`Kraken HTTP ${res.status}`);
  }

  const json = (await res.json()) as {
    error?: string[];
    result?: Record<string, string>;
  };
  if (json.error && json.error.length > 0) {
    throw new Error(`Kraken : ${json.error.join(', ')}`);
  }

  const merged = new Map<string, CryptoHolding>();
  for (const [assetKey, qtyStr] of Object.entries(json.result || {})) {
    const qty = Number(qtyStr);
    if (!Number.isFinite(qty) || qty <= 0.000001) continue;
    const info = mapExchangeSymbolToCoinGecko(assetKey);
    const prev = merged.get(info.symbol);
    if (prev) {
      prev.quantity += qty;
    } else {
      merged.set(info.symbol, {
        symbol: info.symbol,
        coingeckoId: info.coingeckoId,
        name: info.name,
        quantity: qty,
        isFiat: info.isFiat,
      });
    }
  }
  return [...merged.values()];
}
