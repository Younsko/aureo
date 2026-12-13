import { execute, queryAll, queryOne } from './db.ts';
import { fetchFxRatesToEur, recalculateAccountBalancesAndSnapshot, refreshAllMarketData } from './marketData.ts';
import { fetchIbkrFlexStatement, parseIbkrFlexXml } from './connectors/ibkrFlex.ts';
import { fetchBinanceBalances, fetchKrakenBalances } from './connectors/cryptoExchange.ts';
import { fetchGoCardlessRequisitionData, getGoCardlessToken } from './connectors/openBanking.ts';
import type { Account, ConnectorProvider, ConnectorSummary } from '../shared/types.ts';

interface ConnectorRow {
  provider: ConnectorProvider;
  enabled: number;
  config_json: string;
  last_synced_at: string | null;
  last_status: string | null;
  last_message: string | null;
}

const PROVIDER_META: Record<ConnectorProvider, { label: string; secretFields: string[] }> = {
  ibkr_flex: { label: 'Interactive Brokers (Flex Web Service)', secretFields: ['flexToken'] },
  binance: { label: 'Binance (API Lecture Seule)', secretFields: ['apiKey', 'apiSecret'] },
  kraken: { label: 'Kraken (API Lecture Seule)', secretFields: ['apiKey', 'apiSecret'] },
  gocardless: { label: 'Open Banking UE (GoCardless)', secretFields: ['secretId', 'secretKey'] },
};

function maskSecret(val?: string): string {
  if (!val || val.length < 6) return val ? '••••••' : '';
  return `${val.slice(0, 4)}••••${val.slice(-4)}`;
}

export function getConnectorRow(provider: ConnectorProvider): {
  enabled: boolean;
  config: Record<string, string>;
  last_synced_at: string | null;
  last_status: string | null;
  last_message: string | null;
} {
  const row = queryOne<ConnectorRow>('SELECT * FROM connectors WHERE provider = ?', [provider]);
  if (!row) {
    return { enabled: true, config: {}, last_synced_at: null, last_status: null, last_message: null };
  }
  return {
    enabled: Boolean(row.enabled),
    config: JSON.parse(row.config_json || '{}') as Record<string, string>,
    last_synced_at: row.last_synced_at,
    last_status: row.last_status,
    last_message: row.last_message,
  };
}

export function listConnectorsMasked(): ConnectorSummary[] {
  const providers: ConnectorProvider[] = ['ibkr_flex', 'binance', 'kraken', 'gocardless'];
  return providers.map((provider) => {
    const row = getConnectorRow(provider);
    const meta = PROVIDER_META[provider];
    const secretKey = meta.secretFields.find((f) => Boolean(row.config[f]));
    const extraConfig: Record<string, string> = {};
    for (const [k, v] of Object.entries(row.config)) {
      if (!meta.secretFields.includes(k)) {
        extraConfig[k] = v;
      }
    }
    const configured = meta.secretFields.every((f) => Boolean(row.config[f]?.trim()));
    return {
      provider,
      label: meta.label,
      configured,
      enabled: row.enabled,
      maskedKey: secretKey ? maskSecret(row.config[secretKey]) : '',
      extraConfig,
      last_synced_at: row.last_synced_at,
      last_status: row.last_status,
      last_message: row.last_message,
    };
  });
}

export function saveConnectorConfig(
  provider: ConnectorProvider,
  updates: Record<string, string | boolean | undefined>
): ConnectorSummary {
  const current = getConnectorRow(provider);
  const nextConfig = { ...current.config };
  for (const [k, v] of Object.entries(updates)) {
    if (k === 'enabled' || v === undefined) continue;
    const str = String(v).trim();
    if (str.length > 0) {
      nextConfig[k] = str;
    } else if (updates[k] === '') {
      delete nextConfig[k];
    }
  }
  const enabled = updates.enabled !== undefined ? (updates.enabled ? 1 : 0) : current.enabled ? 1 : 0;

  execute(
    `INSERT INTO connectors (provider, enabled, config_json, last_synced_at, last_status, last_message, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(provider) DO UPDATE SET enabled = excluded.enabled, config_json = excluded.config_json, updated_at = datetime('now')`,
    [provider, enabled, JSON.stringify(nextConfig), current.last_synced_at, current.last_status, current.last_message]
  );

  return listConnectorsMasked().find((c) => c.provider === provider)!;
}

function updateConnectorStatus(provider: ConnectorProvider, status: 'ok' | 'error', message: string): void {
  const now = new Date().toISOString();
  execute(
    `UPDATE connectors SET last_synced_at = ?, last_status = ?, last_message = ?, updated_at = datetime('now') WHERE provider = ?`,
    [now, status, message, provider]
  );
  execute(
    `INSERT INTO sync_logs (source, status, details, items_updated, duration_ms) VALUES (?, ?, ?, 1, 200)`,
    [PROVIDER_META[provider].label, status, message]
  );
}

function ensureConnectorAccount(name: string, institution: string, category: Account['category'], currency = 'EUR'): Account {
  const existing = queryOne<Account>(
    'SELECT * FROM accounts WHERE LOWER(institution) = LOWER(?) AND category = ?',
    [institution, category]
  );
  if (existing) return existing;

  const res = execute(
    `INSERT INTO accounts (name, institution, category, currency, balance, is_liability, color, last_synced_at)
     VALUES (?, ?, ?, ?, 0, 0, ?, ?)`,
    [name, institution, category, currency, '#818CF8', new Date().toISOString()]
  );
  return queryOne<Account>('SELECT * FROM accounts WHERE id = ?', [res.lastInsertRowId])!;
}

export async function applyIbkrFlexXmlToDatabase(xml: string, providerLabel = 'ibkr_flex'): Promise<{
  positionsSynced: number;
  tradesSynced: number;
  dividendsSynced: number;
}> {
  const parsed = parseIbkrFlexXml(xml);
  const acc = ensureConnectorAccount('CTO Interactive Brokers', 'Interactive Brokers', 'cto', 'EUR');
  const fxRates = await fetchFxRatesToEur();
  const now = new Date().toISOString();

  // Upsert positions
  for (const pos of parsed.positions) {
    const rate = fxRates[pos.currency] ?? 1;
    const priceEur = Number((pos.markPrice * rate).toFixed(4));
    const existing = queryOne<{ id: number; sparkline_json: string }>(
      'SELECT id, sparkline_json FROM assets WHERE account_id = ? AND UPPER(ticker) = UPPER(?)',
      [acc.id, pos.symbol]
    );
    if (existing) {
      execute(
        `UPDATE assets SET name = ?, isin = COALESCE(?, isin), quantity = ?, buy_price = ?,
         current_price = ?, currency = ?, price_eur = ?, last_refreshed_at = ? WHERE id = ?`,
        [pos.description, pos.isin, pos.quantity, pos.costBasisPrice, pos.markPrice, pos.currency, priceEur, now, existing.id]
      );
    } else {
      execute(
        `INSERT INTO assets (account_id, name, ticker, isin, category, quantity, buy_price, current_price, currency, price_eur, previous_close_eur, sparkline_json, last_refreshed_at)
         VALUES (?, ?, ?, ?, 'cto', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          acc.id,
          pos.description,
          pos.symbol,
          pos.isin,
          pos.quantity,
          pos.costBasisPrice,
          pos.markPrice,
          pos.currency,
          priceEur,
          priceEur,
          JSON.stringify([pos.costBasisPrice || pos.markPrice, pos.markPrice]),
          now,
        ]
      );
    }
  }

  // Upsert IBKR cash balances as cash assets inside the CTO
  for (const cash of parsed.cashBalances) {
    const rate = fxRates[cash.currency] ?? 1;
    const cashName = `Cash IBKR ${cash.currency}`;
    const existing = queryOne<{ id: number }>(
      'SELECT id FROM assets WHERE account_id = ? AND name = ?',
      [acc.id, cashName]
    );
    if (existing) {
      execute(
        'UPDATE assets SET quantity = ?, current_price = 1, price_eur = ?, last_refreshed_at = ? WHERE id = ?',
        [cash.endingCash, rate, now, existing.id]
      );
    } else {
      execute(
        `INSERT INTO assets (account_id, name, ticker, category, quantity, buy_price, current_price, currency, price_eur, previous_close_eur, sparkline_json, last_refreshed_at)
         VALUES (?, ?, NULL, 'cto', ?, 1, 1, ?, ?, ?, '[1,1]', ?)`,
        [acc.id, cashName, cash.endingCash, cash.currency, rate, rate, now]
      );
    }
  }

  // Insert deduplicated trades into orders table
  let tradesSynced = 0;
  for (const tr of parsed.trades) {
    const dup = queryOne<{ id: number }>('SELECT id FROM orders WHERE external_hash = ?', [tr.externalHash]);
    if (dup) continue;
    const rate = fxRates[tr.currency] ?? 1;
    const totalEur = Number((tr.quantity * tr.price * rate).toFixed(2));
    execute(
      `INSERT INTO orders (account_id, date, asset_name, ticker, side, quantity, price, currency, fees, total_eur, source, external_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'IBKR Flex', ?)`,
      [acc.id, tr.date, tr.description, tr.symbol, tr.side, tr.quantity, tr.price, tr.currency, tr.fees * rate, totalEur, tr.externalHash]
    );
    tradesSynced++;
  }

  // Insert deduplicated dividends into orders & budget transactions
  let dividendsSynced = 0;
  for (const div of parsed.dividends) {
    const rate = fxRates[div.currency] ?? 1;
    const eurAmt = Number((div.amount * rate).toFixed(2));
    const dupOrder = queryOne<{ id: number }>('SELECT id FROM orders WHERE external_hash = ?', [div.externalHash]);
    if (!dupOrder) {
      execute(
        `INSERT INTO orders (account_id, date, asset_name, ticker, side, quantity, price, currency, fees, total_eur, source, external_hash)
         VALUES (?, ?, ?, ?, 'DIVIDEND', 1, ?, ?, 0, ?, 'IBKR Flex', ?)`,
        [acc.id, div.date, div.description, div.symbol, div.amount, div.currency, eurAmt, div.externalHash]
      );
    }
    const dupTx = queryOne<{ id: number }>('SELECT id FROM transactions WHERE external_hash = ?', [div.externalHash]);
    if (!dupTx && eurAmt > 0) {
      execute(
        `INSERT INTO transactions (account_id, date, label, merchant, amount, type, category, external_hash)
         VALUES (?, ?, ?, 'Interactive Brokers', ?, 'inflow', 'Dividendes', ?)`,
        [acc.id, div.date, div.description, eurAmt, div.externalHash]
      );
      dividendsSynced++;
    }
  }

  await refreshAllMarketData('Sync IBKR Flex');
  recalculateAccountBalancesAndSnapshot();

  const summaryMsg = `${parsed.positions.length} position(s), ${tradesSynced} nouvel(aux) ordre(s), ${dividendsSynced} dividende(s)`;
  if (providerLabel === 'ibkr_flex') {
    updateConnectorStatus('ibkr_flex', 'ok', summaryMsg);
  }
  return {
    positionsSynced: parsed.positions.length,
    tradesSynced,
    dividendsSynced,
  };
}

export async function syncConnector(provider: ConnectorProvider): Promise<{ ok: boolean; message: string }> {
  const row = getConnectorRow(provider);
  try {
    if (provider === 'ibkr_flex') {
      const { flexToken, queryId } = row.config;
      if (!flexToken || !queryId) throw new Error('Configurez votre Flex Token et Query ID IBKR.');
      const xml = await fetchIbkrFlexStatement(flexToken, queryId);
      const res = await applyIbkrFlexXmlToDatabase(xml, 'ibkr_flex');
      return {
        ok: true,
        message: `IBKR Flex synchronisé : ${res.positionsSynced} positions, ${res.tradesSynced} ordres.`,
      };
    }

    if (provider === 'binance' || provider === 'kraken') {
      const { apiKey, apiSecret } = row.config;
      if (!apiKey || !apiSecret) throw new Error(`Configurez vos clés API lecture seule ${provider}.`);
      const holdings =
        provider === 'binance'
          ? await fetchBinanceBalances(apiKey, apiSecret)
          : await fetchKrakenBalances(apiKey, apiSecret);

      const instName = provider === 'binance' ? 'Binance' : 'Kraken';
      const acc = ensureConnectorAccount(`${instName} API`, instName, 'crypto', 'EUR');
      const now = new Date().toISOString();

      for (const h of holdings) {
        if (h.isFiat) continue;
        const existing = queryOne<{ id: number }>(
          'SELECT id FROM assets WHERE account_id = ? AND UPPER(ticker) = UPPER(?)',
          [acc.id, h.symbol]
        );
        if (existing) {
          execute(
            'UPDATE assets SET quantity = ?, coingecko_id = COALESCE(?, coingecko_id), last_refreshed_at = ? WHERE id = ?',
            [h.quantity, h.coingeckoId, now, existing.id]
          );
        } else {
          execute(
            `INSERT INTO assets (account_id, name, ticker, coingecko_id, category, quantity, buy_price, current_price, currency, price_eur, previous_close_eur, sparkline_json, last_refreshed_at)
             VALUES (?, ?, ?, ?, 'crypto', ?, 0, 0, 'EUR', 0, 0, '[]', ?)`,
            [acc.id, h.name, h.symbol, h.coingeckoId, h.quantity, now]
          );
        }
      }

      await refreshAllMarketData(`Sync API ${instName}`);
      const msg = `${holdings.length} actif(s) crypto synchronisé(s) via ${instName}`;
      updateConnectorStatus(provider, 'ok', msg);
      return { ok: true, message: msg };
    }

    if (provider === 'gocardless') {
      const { secretId, secretKey, requisitionId, institutionName } = row.config;
      if (!secretId || !secretKey) throw new Error('Configurez Secret ID et Secret Key GoCardless.');
      if (!requisitionId) throw new Error('Aucune connexion bancaire autorisée. Choisissez une banque ci-dessous.');
      const token = await getGoCardlessToken(secretId, secretKey);
      const accountsData = await fetchGoCardlessRequisitionData(token, requisitionId, institutionName || 'Banque');
      const fx = await fetchFxRatesToEur();

      let txInserted = 0;
      for (const remoteAcc of accountsData) {
        const localAcc = ensureConnectorAccount(remoteAcc.name, remoteAcc.institution, 'checking', remoteAcc.currency);
        const eurBalance = Number((remoteAcc.balance * (fx[remoteAcc.currency] ?? 1)).toFixed(2));
        execute('UPDATE accounts SET balance = ?, last_synced_at = ? WHERE id = ?', [
          eurBalance,
          new Date().toISOString(),
          localAcc.id,
        ]);

        for (const tx of remoteAcc.transactions) {
          const dup = queryOne<{ id: number }>('SELECT id FROM transactions WHERE external_hash = ?', [tx.externalHash]);
          if (dup) continue;
          const eurAmt = Number((tx.amount * (fx[remoteAcc.currency] ?? 1)).toFixed(2));
          execute(
            `INSERT INTO transactions (account_id, date, label, merchant, amount, type, category, external_hash)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [localAcc.id, tx.date, tx.label, tx.merchant, eurAmt, tx.type, tx.category, tx.externalHash]
          );
          txInserted++;
        }
      }

      recalculateAccountBalancesAndSnapshot();
      const msg = `${accountsData.length} compte(s) et ${txInserted} transaction(s) synchronisés`;
      updateConnectorStatus('gocardless', 'ok', msg);
      return { ok: true, message: msg };
    }

    return { ok: false, message: 'Connecteur inconnu' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erreur connecteur';
    updateConnectorStatus(provider, 'error', msg);
    return { ok: false, message: msg };
  }
}

export async function syncAllEnabledConnectors(): Promise<string[]> {
  const rows = queryAll<ConnectorRow>('SELECT * FROM connectors WHERE enabled = 1');
  const notes: string[] = [];
  for (const r of rows) {
    const cfg = JSON.parse(r.config_json || '{}') as Record<string, string>;
    const meta = PROVIDER_META[r.provider];
    if (!meta || !meta.secretFields.every((f) => Boolean(cfg[f]))) continue;
    const res = await syncConnector(r.provider);
    notes.push(`${r.provider}: ${res.message}`);
  }
  return notes;
}
