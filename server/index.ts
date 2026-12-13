import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import express, { type Express } from 'express';
import {
  execute,
  getDb,
  getDbPath,
  initDatabase,
  persistDatabase,
  queryAll,
  queryOne,
} from './db.ts';
import {
  fetchFxRatesToEur,
  fetchGoldSilverEurPerGram,
  getDisplayFxRatesFromEur,
  recalculateAccountBalancesAndSnapshot,
  refreshAllMarketData,
  searchMarketInstruments,
} from './marketData.ts';
import {
  HALAL_ETF_CATALOG,
  SHARIAH_STANDARDS,
  computePurificationReport,
  computeZakatReport,
  screenTicker,
} from './islamicData.ts';
import { TAX_COUNTRIES, simulateExpatriation } from './taxData.ts';
import { computeLookThrough, computePortfolioHealthCheck } from './lookthroughData.ts';
import { parseBankStatement, parseBrokerPositionsCsv } from './csvImport.ts';
import {
  applyIbkrFlexXmlToDatabase,
  getConnectorRow,
  listConnectorsMasked,
  saveConnectorConfig,
  syncAllEnabledConnectors,
  syncConnector,
} from './connectorSync.ts';
import { createGoCardlessRequisition, getGoCardlessToken, listGoCardlessInstitutions } from './connectors/openBanking.ts';
import { fetchBenchmarkComparison } from './performance.ts';
import type {
  Account,
  AppSettings,
  Asset,
  AssetCategory,
  CategorizationRule,
  ConnectorProvider,
  DisplayCurrency,
  OrderSide,
  PortfolioOrder,
  PortfolioSnapshot,
  PurificationLog,
  RecurringRule,
  ShariahStandard,
  SyncLog,
  TaxCountryCode,
  Transaction,
  UiMode,
} from '../shared/types.ts';

const CATEGORY_LABELS: Record<AssetCategory, { label: string; color: string }> = {
  checking: { label: 'Comptes bancaires', color: '#60A5FA' },
  savings: { label: 'Livrets', color: '#34D399' },
  pea: { label: 'PEA', color: '#E8C082' },
  cto: { label: 'Compte-Titres', color: '#818CF8' },
  assurance_vie: { label: 'Assurance Vie', color: '#F472B6' },
  crypto: { label: 'Cryptos', color: '#FB923C' },
  real_estate: { label: 'Immobilier', color: '#A78BFA' },
  loan: { label: 'Emprunts', color: '#EF4444' },
  startup: { label: 'Startup & PME', color: '#38BDF8' },
  metals: { label: 'Métaux précieux', color: '#FBBF24' },
  other: { label: 'Autres actifs', color: '#94A3B8' },
};

export const CASHFLOW_CATEGORY_COLORS: Record<string, string> = {
  Revenus: '#4A7C66',
  Virements: '#2E6F73',
  Dividendes: '#4F6791',
  Remboursements: '#5B8A72',
  'Besoins essentiels': '#7E349D',
  Investissements: '#D4A55D',
  'Loisirs et Divertissements': '#53478D',
  'Auto et Transports': '#8F6A32',
  'Alimentation et Boissons': '#C79B68',
  'Abonnements et Factures': '#C45A4A',
  Santé: '#A855F7',
  Impôts: '#64748B',
  Autres: '#71717A',
};

function getSetting(key: string, fallback = ''): string {
  const row = queryOne<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key]);
  return row ? row.value : fallback;
}

function getAppSettings(): AppSettings {
  return {
    user_name: getSetting('user_name', 'Mon Profil'),
    country: (getSetting('country', 'FR') as TaxCountryCode) || 'FR',
    currency: (getSetting('currency', 'EUR') as DisplayCurrency) || 'EUR',
    auto_refresh_minutes: Number(getSetting('auto_refresh_minutes', '15')) || 15,
    last_full_refresh: getSetting('last_full_refresh', '') || null,
    has_pin: Boolean(getSetting('pin_hash', '')),
    hide_balances: getSetting('hide_balances', '0') === '1',
    ui_mode: (getSetting('ui_mode', 'expert') as UiMode) || 'expert',
    onboarding_done: getSetting('onboarding_done', '0') === '1',
    islamic_mode: getSetting('islamic_mode', '0') === '1',
    shariah_standard: (getSetting('shariah_standard', 'AAOIFI') as ShariahStandard) || 'AAOIFI',
    shariah_max_debt_pct: Number(getSetting('shariah_max_debt_pct', '30')) || 30,
    shariah_max_cash_pct: Number(getSetting('shariah_max_cash_pct', '30')) || 30,
    shariah_max_haram_rev_pct: Number(getSetting('shariah_max_haram_rev_pct', '5')) || 5,
    zakat_nisab_basis: (getSetting('zakat_nisab_basis', 'gold') as 'gold' | 'silver') || 'gold',
    zakat_equity_method: (getSetting('zakat_equity_method', 'net_assets_30') as 'market' | 'net_assets_30') || 'net_assets_30',
  };
}

function getMonthRangeBounds(month: string, range: string): { startMonth: string; endMonth: string } {
  const [y, m] = month.split('-').map(Number);
  const end = new Date(Date.UTC(y, m - 1, 1));
  const start = new Date(end);

  if (range === '3M') {
    start.setUTCMonth(start.getUTCMonth() - 2);
  } else if (range === '1A' || range === '1Y') {
    start.setUTCMonth(start.getUTCMonth() - 11);
  } else if (range === 'YTD') {
    start.setUTCMonth(0);
  }

  return {
    startMonth: start.toISOString().slice(0, 7),
    endMonth: end.toISOString().slice(0, 7),
  };
}

function applyDueRecurringRules(): number {
  const currentMonth = new Date().toISOString().slice(0, 7);
  const todayDay = new Date().getDate();
  const rules = queryAll<RecurringRule>('SELECT * FROM recurring_rules WHERE active = 1');
  let applied = 0;

  for (const r of rules) {
    if (r.last_applied_month === currentMonth) continue;
    if (todayDay < r.day_of_month) continue;

    const txDate = `${currentMonth}-${String(Math.min(r.day_of_month, 28)).padStart(2, '0')}`;
    execute(
      `INSERT INTO transactions (account_id, date, label, merchant, amount, type, category, is_recurring)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [r.account_id, txDate, r.label, 'Récurrent', r.amount, r.type, r.category]
    );
    execute('UPDATE recurring_rules SET last_applied_month = ? WHERE id = ?', [currentMonth, r.id]);
    applied++;
  }
  return applied;
}

function detectNetworkEndpoints(port: number) {
  const interfaces = os.networkInterfaces();
  const lanUrls: string[] = [];
  let tailscaleIp: string | null = null;
  let tailscaleDns: string | null = null;

  for (const [name, addrs] of Object.entries(interfaces)) {
    for (const addr of addrs ?? []) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue;
      const parts = addr.address.split('.').map(Number);
      const isCgnat = parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127;
      if (isCgnat || (name.toLowerCase().includes('tailscale') && isCgnat)) {
        tailscaleIp = addr.address;
      } else {
        lanUrls.push(`http://${addr.address}:${port}`);
      }
    }
  }

  try {
    const raw = execSync('tailscale status --json', { timeout: 1500, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    const parsed = JSON.parse(raw) as { Self?: { DNSName?: string; TailscaleIPs?: string[] } };
    if (parsed.Self?.DNSName) {
      tailscaleDns = parsed.Self.DNSName.replace(/\.$/, '');
    }
    if (!tailscaleIp && parsed.Self?.TailscaleIPs?.length) {
      const v4 = parsed.Self.TailscaleIPs.find((ip) => !ip.includes(':'));
      if (v4) tailscaleIp = v4;
    }
  } catch {
    // Tailscale CLI optional
  }

  return {
    hostname: os.hostname(),
    port,
    localUrl: `http://localhost:${port}`,
    lanUrls,
    tailscaleUrl: tailscaleIp ? `http://${tailscaleIp}:${port}` : null,
    tailscaleDnsUrl: tailscaleDns ? `http://${tailscaleDns}:${port}` : null,
  };
}

export async function createApp(): Promise<Express> {
  await initDatabase();
  applyDueRecurringRules();

  const app = express();
  app.use(express.json({ limit: '10mb' }));

  const sessionTokens = new Set<string>();

  app.use('/api', (req, res, next) => {
    const pinHash = getSetting('pin_hash', '');
    if (!pinHash) return next();

    const openPaths = ['/health', '/auth/status', '/auth/verify'];
    if (openPaths.includes(req.path)) return next();

    const token = req.header('x-aureo-token');
    if (token && sessionTokens.has(token)) return next();

    res.status(401).json({ error: 'PIN_REQUIRED' });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, dbPath: getDbPath(), timestamp: new Date().toISOString() });
  });

  app.get('/api/auth/status', (_req, res) => {
    res.json({ hasPin: Boolean(getSetting('pin_hash', '')) });
  });

  app.post('/api/auth/verify', (req, res) => {
    const { pin } = req.body as { pin?: string };
    const stored = getSetting('pin_hash', '');
    if (!stored) {
      const token = crypto.randomBytes(24).toString('hex');
      sessionTokens.add(token);
      res.json({ ok: true, token });
      return;
    }
    const candidate = crypto.createHash('sha256').update(String(pin ?? '')).digest('hex');
    if (candidate !== stored) {
      res.status(403).json({ error: 'Code PIN incorrect' });
      return;
    }
    const token = crypto.randomBytes(24).toString('hex');
    sessionTokens.add(token);
    res.json({ ok: true, token });
  });

  app.get('/api/system/network', (req, res) => {
    const port = Number(process.env.PORT || 3000);
    const info = detectNetworkEndpoints(port);
    res.json({ ...info, requestHost: req.get('host') || `localhost:${port}` });
  });

  app.get('/api/dashboard', async (req, res) => {
    const range = String(req.query.range || '1M').toUpperCase();
    const categoryFilter = String(req.query.category || 'all');

    const accounts = queryAll<Account>('SELECT * FROM accounts ORDER BY is_liability ASC, balance DESC');
    const rawAssets = queryAll<Asset & { sparkline_json: string; account_name: string }>(
      `SELECT a.*, acc.name as account_name
       FROM assets a
       JOIN accounts acc ON acc.id = a.account_id
       ORDER BY (a.quantity * a.price_eur) DESC`
    );

    const assets = rawAssets.map((a) => ({
      ...a,
      sparkline: JSON.parse(a.sparkline_json || '[]') as number[],
    }));

    const filteredAccounts =
      categoryFilter === 'all' ? accounts : accounts.filter((a) => a.category === categoryFilter);

    let grossWorth = 0;
    let totalLiabilities = 0;
    let financialWorth = 0;

    for (const acc of filteredAccounts) {
      if (acc.is_liability) {
        totalLiabilities += acc.balance;
      } else {
        grossWorth += acc.balance;
        if (['checking', 'savings', 'pea', 'cto', 'assurance_vie', 'crypto', 'metals', 'startup'].includes(acc.category)) {
          financialWorth += acc.balance;
        }
      }
    }

    const netWorth = grossWorth - totalLiabilities;

    const filteredAssets =
      categoryFilter === 'all'
        ? assets.filter((a) => a.category !== 'loan')
        : assets.filter((a) => a.category === categoryFilter && a.category !== 'loan');

    const totalInvested = filteredAssets.reduce((s, a) => s + a.quantity * a.buy_price, 0);
    const totalCurrentAssets = filteredAssets.reduce((s, a) => s + a.quantity * a.price_eur, 0);
    const totalGain = totalCurrentAssets - totalInvested;
    const totalGainPct = totalInvested > 0 ? (totalGain / totalInvested) * 100 : 0;

    const byCat = new Map<AssetCategory, number>();
    for (const acc of accounts) {
      if (acc.is_liability) continue;
      byCat.set(acc.category, (byCat.get(acc.category) ?? 0) + acc.balance);
    }

    const totalAllGross = [...byCat.values()].reduce((s, v) => s + v, 0);
    const allocation = [...byCat.entries()]
      .filter(([, value]) => value > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([cat, value]) => ({
        category: cat,
        label: CATEGORY_LABELS[cat]?.label ?? cat,
        value: Number(value.toFixed(2)),
        pct: totalAllGross > 0 ? Number(((value / totalAllGross) * 100).toFixed(1)) : 0,
        color: CATEGORY_LABELS[cat]?.color ?? '#94A3B8',
      }));

    const allSnapshots = queryAll<PortfolioSnapshot>('SELECT * FROM snapshots ORDER BY date ASC');
    let snapshots = allSnapshots;
    const today = new Date();
    let cutoff = new Date(today);
    if (range === '1J') cutoff.setDate(today.getDate() - 2);
    else if (range === '7J') cutoff.setDate(today.getDate() - 7);
    else if (range === '1M') cutoff.setMonth(today.getMonth() - 1);
    else if (range === '1A') cutoff.setFullYear(today.getFullYear() - 1);
    else if (range === 'YTD') cutoff = new Date(Date.UTC(today.getUTCFullYear(), 0, 1));
    else cutoff = new Date('2000-01-01');

    const cutoffStr = cutoff.toISOString().slice(0, 10);
    if (range !== 'TOUT') {
      snapshots = allSnapshots.filter((s) => s.date >= cutoffStr);
    }
    if (snapshots.length === 0 && allSnapshots.length > 0) {
      snapshots = allSnapshots.slice(-7);
    }

    const firstSnap = snapshots[0];
    const lastSnap = snapshots[snapshots.length - 1];
    const periodDelta = firstSnap && lastSnap ? lastSnap.gross_worth - firstSnap.gross_worth : 0;
    const periodDeltaPct =
      firstSnap && firstSnap.gross_worth > 0 ? (periodDelta / firstSnap.gross_worth) * 100 : 0;

    const topAssets = assets
      .filter((a) => a.category !== 'loan' && a.category !== 'checking')
      .map((a, idx) => {
        const totalValue = a.quantity * a.price_eur;
        const cost = a.quantity * a.buy_price;
        const gainEur = totalValue - cost;
        const gainPct = cost > 0 ? (gainEur / cost) * 100 : 0;
        return {
          ...a,
          totalValue: Number(totalValue.toFixed(2)),
          gainEur: Number(gainEur.toFixed(2)),
          gainPct: Number(gainPct.toFixed(2)),
          rank: idx + 1,
        };
      });

    res.json({
      grossWorth: Number(grossWorth.toFixed(2)),
      netWorth: Number(netWorth.toFixed(2)),
      financialWorth: Number(financialWorth.toFixed(2)),
      totalLiabilities: Number(totalLiabilities.toFixed(2)),
      totalInvested: Number(totalInvested.toFixed(2)),
      totalGain: Number(totalGain.toFixed(2)),
      totalGainPct: Number(totalGainPct.toFixed(2)),
      periodDelta: Number(periodDelta.toFixed(2)),
      periodDeltaPct: Number(periodDeltaPct.toFixed(2)),
      allocation,
      snapshots,
      topAssets,
      accounts,
      settings: {
        ...getAppSettings(),
        fx_rates: await getDisplayFxRatesFromEur(),
      },
    });
  });

  app.get('/api/accounts', (_req, res) => {
    res.json(queryAll<Account>('SELECT * FROM accounts ORDER BY is_liability ASC, balance DESC'));
  });

  app.post('/api/accounts', (req, res) => {
    const { name, institution, category, currency, balance, is_liability, color } = req.body as Partial<Account>;
    if (!name || !category) {
      res.status(400).json({ error: 'Nom et catégorie requis' });
      return;
    }
    const meta = CATEGORY_LABELS[category];
    const result = execute(
      `INSERT INTO accounts (name, institution, category, currency, balance, is_liability, color, last_synced_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name.trim(),
        (institution || '').trim(),
        category,
        currency || 'EUR',
        Number(balance) || 0,
        is_liability || category === 'loan' ? 1 : 0,
        color || meta?.color || '#E8C082',
        new Date().toISOString(),
      ]
    );
    recalculateAccountBalancesAndSnapshot();
    res.status(201).json(queryOne<Account>('SELECT * FROM accounts WHERE id = ?', [result.lastInsertRowId]));
  });

  app.patch('/api/accounts/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = queryOne<Account>('SELECT * FROM accounts WHERE id = ?', [id]);
    if (!existing) {
      res.status(404).json({ error: 'Compte introuvable' });
      return;
    }
    const { name, institution, balance, color } = req.body as Partial<Account>;
    execute(
      `UPDATE accounts SET name = ?, institution = ?, balance = ?, color = ?, last_synced_at = ? WHERE id = ?`,
      [
        name ?? existing.name,
        institution ?? existing.institution,
        balance !== undefined ? Number(balance) : existing.balance,
        color ?? existing.color,
        new Date().toISOString(),
        id,
      ]
    );
    recalculateAccountBalancesAndSnapshot();
    res.json(queryOne<Account>('SELECT * FROM accounts WHERE id = ?', [id]));
  });

  app.delete('/api/accounts/:id', (req, res) => {
    const id = Number(req.params.id);
    execute('DELETE FROM assets WHERE account_id = ?', [id]);
    execute('DELETE FROM transactions WHERE account_id = ?', [id]);
    execute('DELETE FROM recurring_rules WHERE account_id = ?', [id]);
    execute('DELETE FROM accounts WHERE id = ?', [id]);
    recalculateAccountBalancesAndSnapshot();
    res.json({ ok: true });
  });

  app.get('/api/assets', (_req, res) => {
    const rows = queryAll<Asset & { sparkline_json: string; dividend_months_json?: string; account_name: string }>(
      `SELECT a.*, acc.name as account_name
       FROM assets a
       JOIN accounts acc ON acc.id = a.account_id
       ORDER BY (a.quantity * a.price_eur) DESC`
    );
    res.json(
      rows.map((r) => ({
        ...r,
        sparkline: JSON.parse(r.sparkline_json || '[]') as number[],
        dividend_months: JSON.parse(r.dividend_months_json || '[]') as number[],
      }))
    );
  });

  app.post('/api/assets', async (req, res) => {
    const body = req.body as Partial<Asset> & { auto_fetch?: boolean };
    if (!body.account_id || !body.name || !body.category) {
      res.status(400).json({ error: 'Compte, nom et catégorie requis' });
      return;
    }
    const qty = Number(body.quantity) || 1;
    const buyPrice = Number(body.buy_price) || 0;
    const currentPrice = Number(body.current_price) || buyPrice;
    const currency = (body.currency || 'EUR').toUpperCase();
    const sparkline = [buyPrice || currentPrice, currentPrice];

    const result = execute(
      `INSERT INTO assets (
        account_id, name, ticker, isin, coingecko_id, category, quantity, buy_price,
        current_price, currency, price_eur, previous_close_eur, annual_dividend_yield,
        annual_fee_pct, wallet_address, wallet_chain, sparkline_json, last_refreshed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(body.account_id),
        body.name.trim(),
        body.ticker ? body.ticker.trim().toUpperCase() : null,
        body.isin ? body.isin.trim().toUpperCase() : null,
        body.coingecko_id ? body.coingecko_id.trim().toLowerCase() : null,
        body.category,
        qty,
        buyPrice,
        currentPrice,
        currency,
        currentPrice,
        currentPrice,
        Number(body.annual_dividend_yield) || 0,
        Number(body.annual_fee_pct) || 0,
        body.wallet_address ? body.wallet_address.trim() : null,
        body.wallet_chain || null,
        JSON.stringify(sparkline),
        new Date().toISOString(),
      ]
    );

    if (body.auto_fetch !== false && (body.ticker || body.coingecko_id || body.wallet_address)) {
      await refreshAllMarketData('Ajout actif');
    } else {
      recalculateAccountBalancesAndSnapshot();
    }

    const created = queryOne<Asset & { sparkline_json: string }>('SELECT * FROM assets WHERE id = ?', [
      result.lastInsertRowId,
    ]);
    res.status(201).json(
      created ? { ...created, sparkline: JSON.parse(created.sparkline_json || '[]') } : null
    );
  });

  // Import Broker Open Positions CSV (IBKR Activity Statement, Trade Republic, Degiro, generic)
  app.post('/api/assets/import-positions', async (req, res) => {
    const { account_id, category, csv } = req.body as {
      account_id?: number;
      category?: AssetCategory;
      csv?: string;
    };
    if (!account_id || !csv) {
      res.status(400).json({ error: 'Compte cible et CSV requis' });
      return;
    }

    const acc = queryOne<Account>('SELECT * FROM accounts WHERE id = ?', [Number(account_id)]);
    if (!acc) {
      res.status(404).json({ error: 'Compte introuvable' });
      return;
    }

    const parsed = parseBrokerPositionsCsv(csv);
    const targetCategory = category || acc.category;
    let inserted = 0;

    for (const pos of parsed) {
      execute(
        `INSERT INTO assets (
          account_id, name, ticker, isin, coingecko_id, category, quantity, buy_price,
          current_price, currency, price_eur, previous_close_eur, sparkline_json, last_refreshed_at
        ) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          acc.id,
          pos.name,
          pos.ticker || null,
          pos.isin,
          targetCategory,
          pos.quantity,
          pos.buy_price,
          pos.current_price,
          pos.currency,
          pos.current_price,
          pos.current_price,
          JSON.stringify([pos.buy_price || pos.current_price, pos.current_price]),
          new Date().toISOString(),
        ]
      );
      inserted++;
    }

    if (inserted > 0) {
      await refreshAllMarketData('Import positions courtier');
    }

    res.json({ parsed: parsed.length, inserted });
  });

  app.patch('/api/assets/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = queryOne<Asset & { sparkline_json: string }>('SELECT * FROM assets WHERE id = ?', [id]);
    if (!existing) {
      res.status(404).json({ error: 'Actif introuvable' });
      return;
    }
    const body = req.body as Partial<Asset>;
    const newPrice = body.current_price !== undefined ? Number(body.current_price) : existing.current_price;
    const newPriceEur = body.price_eur !== undefined ? Number(body.price_eur) : newPrice;
    execute(
      `UPDATE assets SET name = ?, ticker = ?, quantity = ?, buy_price = ?, current_price = ?,
       price_eur = ?, annual_dividend_yield = ?, annual_fee_pct = ?, last_refreshed_at = ? WHERE id = ?`,
      [
        body.name ?? existing.name,
        body.ticker !== undefined ? body.ticker : existing.ticker,
        body.quantity !== undefined ? Number(body.quantity) : existing.quantity,
        body.buy_price !== undefined ? Number(body.buy_price) : existing.buy_price,
        newPrice,
        newPriceEur,
        body.annual_dividend_yield !== undefined
          ? Number(body.annual_dividend_yield)
          : existing.annual_dividend_yield,
        body.annual_fee_pct !== undefined ? Number(body.annual_fee_pct) : existing.annual_fee_pct,
        new Date().toISOString(),
        id,
      ]
    );
    recalculateAccountBalancesAndSnapshot();
    res.json(queryOne('SELECT * FROM assets WHERE id = ?', [id]));
  });

  app.delete('/api/assets/:id', (req, res) => {
    execute('DELETE FROM assets WHERE id = ?', [Number(req.params.id)]);
    recalculateAccountBalancesAndSnapshot();
    res.json({ ok: true });
  });

  app.get('/api/market/search', async (req, res) => {
    const q = String(req.query.q || '');
    const results = await searchMarketInstruments(q);
    res.json(results);
  });

  app.post('/api/refresh', async (_req, res) => {
    await syncAllEnabledConnectors().catch(() => []);
    const summary = await refreshAllMarketData('Actualisation manuelle');
    res.json(summary);
  });

  app.get('/api/sync-logs', (_req, res) => {
    res.json(queryAll<SyncLog>('SELECT * FROM sync_logs ORDER BY id DESC LIMIT 30'));
  });

  app.get('/api/cashflow', (req, res) => {
    const month = String(req.query.month || new Date().toISOString().slice(0, 7));
    const range = String(req.query.range || '1M').toUpperCase() as '1M' | '3M' | '1A' | 'YTD';
    const accountIdsParam = String(req.query.accounts || 'all');
    const categoriesParam = String(req.query.categories || 'all');

    const { startMonth, endMonth } = getMonthRangeBounds(month, range);

    let sql = `
      SELECT t.*, a.name as account_name
      FROM transactions t
      JOIN accounts a ON a.id = t.account_id
      WHERE substr(t.date, 1, 7) >= ? AND substr(t.date, 1, 7) <= ?
    `;
    const params: (string | number)[] = [startMonth, endMonth];

    if (accountIdsParam !== 'all' && accountIdsParam.trim().length > 0) {
      const ids = accountIdsParam
        .split(',')
        .map(Number)
        .filter((n) => Number.isFinite(n) && n > 0);
      if (ids.length > 0) {
        sql += ` AND t.account_id IN (${ids.map(() => '?').join(',')})`;
        params.push(...ids);
      }
    }

    if (categoriesParam !== 'all' && categoriesParam.trim().length > 0) {
      const cats = categoriesParam
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
      if (cats.length > 0) {
        sql += ` AND t.category IN (${cats.map(() => '?').join(',')})`;
        params.push(...cats);
      }
    }

    const txs = queryAll<Transaction>(sql, params);

    const inflowMap = new Map<string, number>();
    const outflowMap = new Map<string, { amount: number; count: number }>();
    let totalInflow = 0;
    let totalOutflow = 0;

    for (const tx of txs) {
      if (tx.type === 'inflow' || tx.amount > 0) {
        const amt = Math.abs(tx.amount);
        totalInflow += amt;
        inflowMap.set(tx.category, (inflowMap.get(tx.category) ?? 0) + amt);
      } else {
        const amt = Math.abs(tx.amount);
        totalOutflow += amt;
        const prev = outflowMap.get(tx.category) ?? { amount: 0, count: 0 };
        outflowMap.set(tx.category, { amount: prev.amount + amt, count: prev.count + 1 });
      }
    }

    const inflowsByCategory = [...inflowMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([category, amount]) => ({
        category,
        amount: Number(amount.toFixed(2)),
        color: CASHFLOW_CATEGORY_COLORS[category] ?? '#4A7C66',
        pct: totalInflow > 0 ? Number(((amount / totalInflow) * 100).toFixed(1)) : 0,
      }));

    const outflowsByCategory = [...outflowMap.entries()]
      .sort((a, b) => b[1].amount - a[1].amount)
      .map(([category, data]) => ({
        category,
        amount: Number(data.amount.toFixed(2)),
        count: data.count,
        color: CASHFLOW_CATEGORY_COLORS[category] ?? '#7E349D',
        pct: totalOutflow > 0 ? Number(((data.amount / totalOutflow) * 100).toFixed(1)) : 0,
      }));

    const monthTotals = queryAll<{ ym: string; inflow: number; outflow: number }>(
      `SELECT substr(date, 1, 7) as ym,
              SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END) as inflow,
              SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END) as outflow
       FROM transactions
       GROUP BY substr(date, 1, 7)
       ORDER BY ym ASC
       LIMIT 12`
    );

    const monthlySeries = monthTotals.map((m) => ({
      month: m.ym,
      inflow: Number((m.inflow || 0).toFixed(2)),
      outflow: Number((m.outflow || 0).toFixed(2)),
      net: Number(((m.inflow || 0) - (m.outflow || 0)).toFixed(2)),
    }));

    res.json({
      month,
      range,
      totalInflow: Number(totalInflow.toFixed(2)),
      totalOutflow: Number(totalOutflow.toFixed(2)),
      available: Number((totalInflow - totalOutflow).toFixed(2)),
      inflowsByCategory,
      outflowsByCategory,
      monthlySeries,
    });
  });

  app.get('/api/transactions', (req, res) => {
    const month = String(req.query.month || '');
    const range = String(req.query.range || '1M').toUpperCase();
    const category = String(req.query.category || 'all');
    const accountId = String(req.query.account_id || 'all');
    const search = String(req.query.search || '').trim().toLowerCase();

    let sql = `
      SELECT t.*, a.name as account_name
      FROM transactions t
      JOIN accounts a ON a.id = t.account_id
      WHERE 1=1
    `;
    const params: (string | number)[] = [];

    if (month) {
      const { startMonth, endMonth } = getMonthRangeBounds(month, range);
      sql += ` AND substr(t.date, 1, 7) >= ? AND substr(t.date, 1, 7) <= ?`;
      params.push(startMonth, endMonth);
    }

    if (category !== 'all' && category !== '') {
      const cats = category.split(',').map((c) => c.trim()).filter(Boolean);
      if (cats.length > 0) {
        sql += ` AND t.category IN (${cats.map(() => '?').join(',')})`;
        params.push(...cats);
      }
    }

    if (accountId !== 'all' && accountId !== '') {
      const ids = accountId.split(',').map(Number).filter((n) => Number.isFinite(n) && n > 0);
      if (ids.length > 0) {
        sql += ` AND t.account_id IN (${ids.map(() => '?').join(',')})`;
        params.push(...ids);
      }
    }

    if (search) {
      sql += ` AND (LOWER(t.label) LIKE ? OR LOWER(t.category) LIKE ? OR LOWER(t.merchant) LIKE ?)`;
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    sql += ` ORDER BY t.date DESC, t.id DESC LIMIT 500`;
    res.json(queryAll<Transaction>(sql, params));
  });

  app.post('/api/transactions', (req, res) => {
    const body = req.body as Partial<Transaction>;
    if (!body.account_id || !body.date || !body.label || body.amount === undefined) {
      res.status(400).json({ error: 'Compte, date, libellé et montant requis' });
      return;
    }
    const rawAmt = Number(body.amount);
    const type = body.type || (rawAmt >= 0 ? 'inflow' : 'outflow');
    const signedAmt = type === 'outflow' ? -Math.abs(rawAmt) : Math.abs(rawAmt);

    const result = execute(
      `INSERT INTO transactions (account_id, date, label, merchant, amount, type, category, note, is_recurring)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(body.account_id),
        body.date,
        body.label.trim(),
        (body.merchant || body.label).trim(),
        signedAmt,
        type,
        body.category || (type === 'inflow' ? 'Revenus' : 'Besoins essentiels'),
        body.note || '',
        body.is_recurring ? 1 : 0,
      ]
    );
    res.status(201).json(queryOne('SELECT * FROM transactions WHERE id = ?', [result.lastInsertRowId]));
  });

  app.patch('/api/transactions/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = queryOne<Transaction>('SELECT * FROM transactions WHERE id = ?', [id]);
    if (!existing) {
      res.status(404).json({ error: 'Transaction introuvable' });
      return;
    }
    const body = req.body as Partial<Transaction>;
    const type = body.type ?? existing.type;
    const rawAmt = body.amount !== undefined ? Number(body.amount) : existing.amount;
    const signedAmt = type === 'outflow' ? -Math.abs(rawAmt) : Math.abs(rawAmt);

    execute(
      `UPDATE transactions SET date = ?, label = ?, amount = ?, type = ?, category = ?, note = ? WHERE id = ?`,
      [
        body.date ?? existing.date,
        body.label ?? existing.label,
        signedAmt,
        type,
        body.category ?? existing.category,
        body.note ?? existing.note,
        id,
      ]
    );
    res.json(queryOne('SELECT * FROM transactions WHERE id = ?', [id]));
  });

  app.delete('/api/transactions/:id', (req, res) => {
    execute('DELETE FROM transactions WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  });

  app.post('/api/transactions/import-csv', async (req, res) => {
    const { account_id, csv } = req.body as { account_id?: number; csv?: string };
    if (!account_id || !csv) {
      res.status(400).json({ error: 'Compte et contenu CSV requis' });
      return;
    }
    const parsed = parseBankStatement(csv);
    const hasForeignCcy = parsed.some((p) => p.currency !== 'EUR');
    const fxRates = hasForeignCcy ? await fetchFxRatesToEur() : { EUR: 1 };

    let inserted = 0;
    let skipped = 0;

    for (const item of parsed) {
      const exists = queryOne<{ id: number }>(
        'SELECT id FROM transactions WHERE external_hash = ?',
        [item.external_hash]
      );
      if (exists) {
        skipped++;
        continue;
      }
      const rate = fxRates[item.currency] ?? 1;
      const eurAmount = Number((item.amount * rate).toFixed(2));
      execute(
        `INSERT INTO transactions (account_id, date, label, merchant, amount, type, category, note, external_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          Number(account_id),
          item.date,
          item.label,
          item.merchant,
          eurAmount,
          item.type,
          item.category,
          item.currency !== 'EUR' ? `Origine ${item.amount} ${item.currency}` : '',
          item.external_hash,
        ]
      );
      inserted++;
    }

    execute(
      `INSERT INTO sync_logs (source, status, details, items_updated, duration_ms)
       VALUES ('Import CSV', 'ok', ?, ?, 15)`,
      [`${inserted} transaction(s) importée(s), ${skipped} doublon(s) ignoré(s)`, inserted]
    );

    res.json({ parsed: parsed.length, inserted, skipped });
  });

  app.get('/api/recurring', (_req, res) => {
    res.json(
      queryAll<RecurringRule & { account_name: string }>(
        `SELECT r.*, a.name as account_name
         FROM recurring_rules r
         JOIN accounts a ON a.id = r.account_id
         ORDER BY r.day_of_month ASC`
      )
    );
  });

  app.post('/api/recurring', (req, res) => {
    const body = req.body as Partial<RecurringRule>;
    if (!body.account_id || !body.label || body.amount === undefined) {
      res.status(400).json({ error: 'Champs requis manquants' });
      return;
    }
    const type = body.type || (Number(body.amount) >= 0 ? 'inflow' : 'outflow');
    const signedAmt = type === 'outflow' ? -Math.abs(Number(body.amount)) : Math.abs(Number(body.amount));
    const result = execute(
      `INSERT INTO recurring_rules (account_id, label, amount, type, category, day_of_month, active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [
        Number(body.account_id),
        body.label.trim(),
        signedAmt,
        type,
        body.category || (type === 'inflow' ? 'Revenus' : 'Besoins essentiels'),
        Math.min(28, Math.max(1, Number(body.day_of_month) || 1)),
      ]
    );
    res.status(201).json(queryOne('SELECT * FROM recurring_rules WHERE id = ?', [result.lastInsertRowId]));
  });

  app.delete('/api/recurring/:id', (req, res) => {
    execute('DELETE FROM recurring_rules WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  });

  app.post('/api/recurring/apply', (_req, res) => {
    const applied = applyDueRecurringRules();
    res.json({ applied });
  });

  app.get('/api/rules', (_req, res) => {
    res.json(queryAll<CategorizationRule>('SELECT * FROM categorization_rules ORDER BY priority DESC'));
  });

  app.post('/api/rules', (req, res) => {
    const { keyword, category, type } = req.body as Partial<CategorizationRule>;
    if (!keyword || !category) {
      res.status(400).json({ error: 'Mot-clé et catégorie requis' });
      return;
    }
    const result = execute(
      'INSERT INTO categorization_rules (keyword, category, type, priority) VALUES (?, ?, ?, 95)',
      [keyword.trim().toUpperCase(), category, type || 'outflow']
    );
    res.status(201).json(queryOne('SELECT * FROM categorization_rules WHERE id = ?', [result.lastInsertRowId]));
  });

  app.delete('/api/rules/:id', (req, res) => {
    execute('DELETE FROM categorization_rules WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  });

  app.get('/api/analytics', (_req, res) => {
    const accounts = queryAll<Account>('SELECT * FROM accounts');
    const assets = queryAll<Asset & { dividend_months_json?: string }>('SELECT * FROM assets WHERE category != ?', [
      'loan',
    ]);

    let annualDividends = 0;
    let annualFees = 0;
    let totalCost = 0;
    const currencyTotals = new Map<string, number>();
    const dividendAssets: {
      name: string;
      ticker: string | null;
      annualDividend: number;
      yieldPct: number;
      months: number[];
    }[] = [];
    const feeAssets: { name: string; annualFee: number; feePct: number; value: number }[] = [];

    for (const a of assets) {
      const value = a.quantity * a.price_eur;
      const cost = a.quantity * a.buy_price;
      totalCost += cost;
      const div = value * ((a.annual_dividend_yield || 0) / 100);
      const fee = value * ((a.annual_fee_pct || 0) / 100);
      annualDividends += div;
      annualFees += fee;
      currencyTotals.set(a.currency, (currencyTotals.get(a.currency) ?? 0) + value);

      const parsedMonths = JSON.parse(a.dividend_months_json || '[]') as number[];
      const months =
        parsedMonths.length > 0
          ? parsedMonths
          : a.category === 'savings' || a.category === 'assurance_vie'
            ? [12]
            : div > 0
              ? [3, 6, 9, 12]
              : [];

      if (div > 0) {
        dividendAssets.push({
          name: a.name,
          ticker: a.ticker,
          annualDividend: Number(div.toFixed(2)),
          yieldPct: a.annual_dividend_yield,
          months,
        });
      }
      if (fee > 0) {
        feeAssets.push({
          name: a.name,
          annualFee: Number(fee.toFixed(2)),
          feePct: a.annual_fee_pct,
          value: Number(value.toFixed(2)),
        });
      }
    }

    // Build 12-month upcoming dividend projection starting next month
    const monthNames = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];
    const now = new Date();
    const upcomingDividends12m = Array.from({ length: 12 }, (_, idx) => {
      const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + idx, 15));
      const mNum = dt.getUTCMonth() + 1;
      let amount = 0;
      const sources: string[] = [];
      for (const da of dividendAssets) {
        if (da.months.includes(mNum)) {
          const slice = da.annualDividend / da.months.length;
          amount += slice;
          sources.push(`${da.ticker || da.name} (${slice.toFixed(0)} €)`);
        }
      }
      return {
        monthIndex: mNum,
        label: `${monthNames[mNum - 1]} ${String(dt.getUTCFullYear()).slice(2)}`,
        amount: Number(amount.toFixed(2)),
        sources,
      };
    });

    const totalAssetsValue = assets.reduce((s, a) => s + a.quantity * a.price_eur, 0);
    const avgFeePct = totalAssetsValue > 0 ? (annualFees / totalAssetsValue) * 100 : 0;
    // Compounded fee drag over 10y & 20y at 7% gross return
    const gross10 = totalAssetsValue * Math.pow(1.07, 10);
    const net10 = totalAssetsValue * Math.pow(1 + Math.max(0, 0.07 - avgFeePct / 100), 10);
    const gross20 = totalAssetsValue * Math.pow(1.07, 20);
    const net20 = totalAssetsValue * Math.pow(1 + Math.max(0, 0.07 - avgFeePct / 100), 20);

    // Cashflow averages & Emergency Fund (Épargne de précaution)
    const monthlyTx = queryAll<{ ym: string; inflow: number; outflow: number; essentialOutflow: number }>(
      `SELECT substr(date, 1, 7) as ym,
              SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END) as inflow,
              SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END) as outflow,
              SUM(CASE WHEN amount < 0 AND category NOT IN ('Investissements', 'Virements') THEN ABS(amount) ELSE 0 END) as essentialOutflow
       FROM transactions
       GROUP BY substr(date, 1, 7)
       ORDER BY ym DESC
       LIMIT 3`
    );

    const avgMonthlyInflow =
      monthlyTx.length > 0 ? monthlyTx.reduce((s, r) => s + r.inflow, 0) / monthlyTx.length : 0;
    const avgMonthlyOutflow =
      monthlyTx.length > 0 ? monthlyTx.reduce((s, r) => s + r.outflow, 0) / monthlyTx.length : 0;
    const avgEssentialOutflow =
      monthlyTx.length > 0 ? monthlyTx.reduce((s, r) => s + r.essentialOutflow, 0) / monthlyTx.length : 0;
    const avgMonthlySavings = avgMonthlyInflow - avgMonthlyOutflow;
    const savingsRatePct = avgMonthlyInflow > 0 ? (avgMonthlySavings / avgMonthlyInflow) * 100 : 0;

    const liquidCash = accounts
      .filter((a) => !a.is_liability && (a.category === 'checking' || a.category === 'savings'))
      .reduce((s, a) => s + a.balance, 0);

    const burnBasis = avgEssentialOutflow > 0 ? avgEssentialOutflow : 1800;
    const monthsCovered = burnBasis > 0 ? liquidCash / burnBasis : 0;

    // Asset class allocation breakdown
    const grossWorth = accounts.filter((a) => !a.is_liability).reduce((s, a) => s + a.balance, 0);
    const liabilities = accounts.filter((a) => a.is_liability).reduce((s, a) => s + a.balance, 0);
    const catTotals = new Map<AssetCategory, number>();
    for (const a of accounts) {
      if (a.is_liability) continue;
      catTotals.set(a.category, (catTotals.get(a.category) ?? 0) + a.balance);
    }

    // Diversification & Wealth Health Score (0-100)
    const activeCats = [...catTotals.values()].filter((v) => v > 0).length;
    const maxCatShare =
      grossWorth > 0 ? Math.max(...[...catTotals.values()].map((v) => v / grossWorth), 0) : 1;
    const emergencyPts = Math.min(30, Math.round((monthsCovered / 6) * 30));
    const diversificationPts = Math.min(30, activeCats * 6 + (maxCatShare < 0.5 ? 10 : 0));
    const feePts = avgFeePct <= 0.3 ? 20 : avgFeePct <= 0.8 ? 14 : 6;
    const ltv = grossWorth > 0 ? liabilities / grossWorth : 0;
    const debtPts = ltv <= 0.35 ? 20 : ltv <= 0.65 ? 12 : 5;
    const wealthScore = grossWorth === 0 ? 0 : Math.min(100, emergencyPts + diversificationPts + feePts + debtPts);

    const currencies = [...currencyTotals.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([currency, value]) => ({
        currency,
        value: Number(value.toFixed(2)),
        pct: totalAssetsValue > 0 ? Number(((value / totalAssetsValue) * 100).toFixed(1)) : 0,
      }));

    res.json({
      annualDividends: Number(annualDividends.toFixed(2)),
      monthlyDividends: Number((annualDividends / 12).toFixed(2)),
      currentYieldPct: totalAssetsValue > 0 ? Number(((annualDividends / totalAssetsValue) * 100).toFixed(2)) : 0,
      yieldOnCostPct: totalCost > 0 ? Number(((annualDividends / totalCost) * 100).toFixed(2)) : 0,
      upcomingDividends12m,
      annualFees: Number(annualFees.toFixed(2)),
      avgFeePct: Number(avgFeePct.toFixed(2)),
      feeImpact10y: Number((gross10 - net10).toFixed(0)),
      feeImpact20y: Number((gross20 - net20).toFixed(0)),
      dividendAssets: dividendAssets.sort((a, b) => b.annualDividend - a.annualDividend),
      feeAssets: feeAssets.sort((a, b) => b.annualFee - a.annualFee),
      currencies,
      emergencyFund: {
        liquidCash: Number(liquidCash.toFixed(2)),
        avgMonthlyEssentialOutflow: Number(avgEssentialOutflow.toFixed(2)),
        monthsCovered: Number(monthsCovered.toFixed(1)),
        recommendedMin: Math.round(burnBasis * 3),
        recommendedTarget: Math.round(burnBasis * 6),
        hasRealCashflowData: avgEssentialOutflow > 0,
      },
      cashflowStats: {
        avgMonthlyInflow: Number(avgMonthlyInflow.toFixed(2)),
        avgMonthlyOutflow: Number(avgMonthlyOutflow.toFixed(2)),
        avgMonthlySavings: Number(avgMonthlySavings.toFixed(2)),
        savingsRatePct: Number(savingsRatePct.toFixed(1)),
      },
      allocationByCategory: [...catTotals.entries()].map(([category, value]) => ({
        category,
        label: CATEGORY_LABELS[category]?.label ?? category,
        value: Number(value.toFixed(2)),
        pct: grossWorth > 0 ? Number(((value / grossWorth) * 100).toFixed(1)) : 0,
      })),
      wealthScore: {
        total: wealthScore,
        emergencyPts,
        diversificationPts,
        feePts,
        debtPts,
      },
    });
  });

  app.post('/api/restore', (req, res) => {
    const body = req.body as {
      accounts?: Record<string, unknown>[];
      assets?: Record<string, unknown>[];
      transactions?: Record<string, unknown>[];
      recurring_rules?: Record<string, unknown>[];
    };
    if (!Array.isArray(body.accounts)) {
      res.status(400).json({ error: 'Format de sauvegarde JSON invalide' });
      return;
    }
    const db = getDb();
    db.run('DELETE FROM transactions; DELETE FROM recurring_rules; DELETE FROM assets; DELETE FROM accounts;');
    for (const a of body.accounts) {
      db.run(
        `INSERT INTO accounts (id, name, institution, category, currency, balance, is_liability, color, last_synced_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          Number(a.id),
          String(a.name || ''),
          String(a.institution || ''),
          String(a.category || 'other'),
          String(a.currency || 'EUR'),
          Number(a.balance || 0),
          Number(a.is_liability || 0),
          String(a.color || '#E8C082'),
          a.last_synced_at ? String(a.last_synced_at) : null,
        ]
      );
    }
    for (const s of body.assets ?? []) {
      db.run(
        `INSERT INTO assets (id, account_id, name, ticker, isin, coingecko_id, category, quantity, buy_price, current_price, currency, price_eur, previous_close_eur, annual_dividend_yield, annual_fee_pct, sparkline_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          Number(s.id),
          Number(s.account_id),
          String(s.name || ''),
          s.ticker ? String(s.ticker) : null,
          s.isin ? String(s.isin) : null,
          s.coingecko_id ? String(s.coingecko_id) : null,
          String(s.category || 'other'),
          Number(s.quantity || 1),
          Number(s.buy_price || 0),
          Number(s.current_price || 0),
          String(s.currency || 'EUR'),
          Number(s.price_eur || 0),
          Number(s.previous_close_eur || 0),
          Number(s.annual_dividend_yield || 0),
          Number(s.annual_fee_pct || 0),
          String(s.sparkline_json || '[]'),
        ]
      );
    }
    for (const t of body.transactions ?? []) {
      db.run(
        `INSERT INTO transactions (id, account_id, date, label, merchant, amount, type, category, note, is_recurring, external_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          Number(t.id),
          Number(t.account_id),
          String(t.date || ''),
          String(t.label || ''),
          String(t.merchant || ''),
          Number(t.amount || 0),
          String(t.type || 'outflow'),
          String(t.category || 'Autres'),
          String(t.note || ''),
          Number(t.is_recurring || 0),
          t.external_hash ? String(t.external_hash) : null,
        ]
      );
    }
    recalculateAccountBalancesAndSnapshot();
    persistDatabase();
    res.json({ ok: true, accounts: body.accounts.length });
  });

  app.get('/api/settings', async (_req, res) => {
    res.json({
      ...getAppSettings(),
      fx_rates: await getDisplayFxRatesFromEur(),
    });
  });

  app.patch('/api/settings', (req, res) => {
    const body = req.body as Partial<AppSettings> & { new_pin?: string };
    if (body.user_name !== undefined) {
      execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('user_name', ?)", [body.user_name.trim() || 'Mon Profil']);
    }
    if (body.country !== undefined) {
      execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('country', ?)", [body.country]);
    }
    if (body.currency !== undefined) {
      execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('currency', ?)", [body.currency]);
    }
    if (body.auto_refresh_minutes !== undefined) {
      execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('auto_refresh_minutes', ?)", [
        String(Math.max(1, Number(body.auto_refresh_minutes) || 15)),
      ]);
    }
    if (body.hide_balances !== undefined) {
      execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('hide_balances', ?)", [
        body.hide_balances ? '1' : '0',
      ]);
    }
    if (body.ui_mode !== undefined) {
      execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('ui_mode', ?)", [body.ui_mode]);
    }
    if (body.onboarding_done !== undefined) {
      execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('onboarding_done', ?)", [
        body.onboarding_done ? '1' : '0',
      ]);
    }
    if (body.islamic_mode !== undefined) {
      execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('islamic_mode', ?)", [
        body.islamic_mode ? '1' : '0',
      ]);
    }
    if (body.shariah_standard !== undefined) {
      execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('shariah_standard', ?)", [body.shariah_standard]);
    }
    if (body.shariah_max_debt_pct !== undefined) {
      execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('shariah_max_debt_pct', ?)", [
        String(Number(body.shariah_max_debt_pct) || 30),
      ]);
    }
    if (body.shariah_max_cash_pct !== undefined) {
      execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('shariah_max_cash_pct', ?)", [
        String(Number(body.shariah_max_cash_pct) || 30),
      ]);
    }
    if (body.shariah_max_haram_rev_pct !== undefined) {
      execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('shariah_max_haram_rev_pct', ?)", [
        String(Number(body.shariah_max_haram_rev_pct) || 5),
      ]);
    }
    if (body.zakat_nisab_basis !== undefined) {
      execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('zakat_nisab_basis', ?)", [body.zakat_nisab_basis]);
    }
    if (body.zakat_equity_method !== undefined) {
      execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('zakat_equity_method', ?)", [body.zakat_equity_method]);
    }
    if (body.new_pin !== undefined) {
      const hash = body.new_pin.trim()
        ? crypto.createHash('sha256').update(body.new_pin.trim()).digest('hex')
        : '';
      execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('pin_hash', ?)", [hash]);
    }
    res.json(getAppSettings());
  });

  // Islamic Finance Endpoints
  app.get('/api/islamic/catalog', (_req, res) => {
    res.json({ catalog: HALAL_ETF_CATALOG, standards: SHARIAH_STANDARDS });
  });

  app.get('/api/islamic/screen', async (req, res) => {
    const ticker = String(req.query.ticker || '').trim();
    if (!ticker) {
      res.status(400).json({ error: 'Ticker requis' });
      return;
    }
    const s = getAppSettings();
    const standard = (String(req.query.standard || s.shariah_standard) as ShariahStandard) || s.shariah_standard;
    const maxDebt = req.query.maxDebt ? Number(req.query.maxDebt) : s.shariah_max_debt_pct;
    const maxCash = req.query.maxCash ? Number(req.query.maxCash) : s.shariah_max_cash_pct;
    const maxHaramRev = req.query.maxHaramRev ? Number(req.query.maxHaramRev) : s.shariah_max_haram_rev_pct;

    const result = await screenTicker(ticker, standard, { maxDebt, maxCash, maxHaramRev });
    res.json(result);
  });

  app.get('/api/islamic/zakat', async (_req, res) => {
    const accounts = queryAll<Account>('SELECT * FROM accounts');
    const assets = queryAll<Asset>('SELECT * FROM assets');
    const settings = getAppSettings();
    const metals = await fetchGoldSilverEurPerGram();
    res.json(computeZakatReport(accounts, assets, settings, metals));
  });

  app.get('/api/islamic/purification', (_req, res) => {
    const assets = queryAll<Asset>('SELECT * FROM assets');
    const logs = queryAll<PurificationLog>('SELECT * FROM purification_logs ORDER BY date DESC, id DESC');
    res.json(computePurificationReport(assets, logs));
  });

  app.post('/api/islamic/purification', (req, res) => {
    const { date, asset_name, amount_eur, note } = req.body as Partial<PurificationLog>;
    if (!date || !asset_name || amount_eur === undefined) {
      res.status(400).json({ error: 'Date, actif et montant requis' });
      return;
    }
    const result = execute(
      'INSERT INTO purification_logs (date, asset_name, amount_eur, note) VALUES (?, ?, ?, ?)',
      [date, asset_name.trim(), Number(amount_eur) || 0, (note || '').trim()]
    );
    res.status(201).json(queryOne('SELECT * FROM purification_logs WHERE id = ?', [result.lastInsertRowId]));
  });

  app.delete('/api/islamic/purification/:id', (req, res) => {
    execute('DELETE FROM purification_logs WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  });

  // Multi-Country Tax Endpoints
  app.get('/api/tax/countries', (_req, res) => {
    res.json(TAX_COUNTRIES);
  });

  app.get('/api/tax/simulate', (req, res) => {
    const from = (String(req.query.from || 'FR').toUpperCase() as TaxCountryCode) || 'FR';
    const to = (String(req.query.to || 'AE').toUpperCase() as TaxCountryCode) || 'AE';
    const gain = Number(req.query.gain || 0);
    const dividends = Number(req.query.dividends || 0);
    res.json(simulateExpatriation(from, to, gain, dividends));
  });

  // Look-Through ETF Transparency & Data Health Check
  app.get('/api/lookthrough', (_req, res) => {
    const assets = queryAll<Asset>('SELECT * FROM assets');
    res.json(computeLookThrough(assets));
  });

  app.get('/api/health-check', (_req, res) => {
    const accounts = queryAll<Account>('SELECT * FROM accounts');
    const assets = queryAll<Asset>('SELECT * FROM assets');
    const transactions = queryAll<Transaction>('SELECT * FROM transactions ORDER BY date DESC LIMIT 300');
    res.json({ issues: computePortfolioHealthCheck(accounts, assets, transactions) });
  });

  // Lot 3: Automated Connectors (IBKR Flex, Binance, Kraken, Open Banking GoCardless)
  app.get('/api/connectors', (_req, res) => {
    res.json(listConnectorsMasked());
  });

  app.put('/api/connectors/:provider', (req, res) => {
    const provider = req.params.provider as ConnectorProvider;
    const allowed: ConnectorProvider[] = ['ibkr_flex', 'binance', 'kraken', 'gocardless'];
    if (!allowed.includes(provider)) {
      res.status(400).json({ error: 'Connecteur inconnu' });
      return;
    }
    const updated = saveConnectorConfig(provider, (req.body || {}) as Record<string, string | boolean | undefined>);
    res.json(updated);
  });

  app.post('/api/connectors/:provider/sync', async (req, res) => {
    const provider = req.params.provider as ConnectorProvider;
    const result = await syncConnector(provider);
    res.status(result.ok ? 200 : 400).json(result);
  });

  app.post('/api/connectors/ibkr_flex/import-xml', async (req, res) => {
    const { xml } = (req.body || {}) as { xml?: string };
    if (!xml || !xml.includes('<Flex')) {
      res.status(400).json({ error: 'Contenu XML IBKR Flex invalide' });
      return;
    }
    const summary = await applyIbkrFlexXmlToDatabase(xml, 'manual-xml');
    res.json({ ok: true, ...summary });
  });

  app.get('/api/connectors/openbanking/institutions', async (req, res) => {
    try {
      const country = String(req.query.country || 'FR');
      const row = getConnectorRow('gocardless');
      if (!row.config.secretId || !row.config.secretKey) {
        res.status(400).json({ error: 'Enregistrez Secret ID et Secret Key GoCardless d’abord.' });
        return;
      }
      const token = await getGoCardlessToken(row.config.secretId, row.config.secretKey);
      const list = await listGoCardlessInstitutions(token, country);
      res.json(list.slice(0, 60));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erreur GoCardless' });
    }
  });

  app.post('/api/connectors/openbanking/connect', async (req, res) => {
    try {
      const { institutionId, institutionName, redirectUrl } = (req.body || {}) as {
        institutionId?: string;
        institutionName?: string;
        redirectUrl?: string;
      };
      if (!institutionId) {
        res.status(400).json({ error: 'institutionId requis' });
        return;
      }
      const row = getConnectorRow('gocardless');
      if (!row.config.secretId || !row.config.secretKey) {
        res.status(400).json({ error: 'Secret ID / Secret Key GoCardless requis' });
        return;
      }
      const token = await getGoCardlessToken(row.config.secretId, row.config.secretKey);
      const reqCreated = await createGoCardlessRequisition(
        token,
        institutionId,
        redirectUrl || `${req.protocol}://${req.get('host')}/?openbanking=done`
      );
      saveConnectorConfig('gocardless', {
        requisitionId: reqCreated.id,
        institutionName: institutionName || institutionId,
      });
      res.json({ id: reqCreated.id, link: reqCreated.link });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erreur création lien bancaire' });
    }
  });

  // Lot 3: Orders History, TWR / TRI (MWR) & Live Benchmark Comparison
  app.get('/api/orders', (_req, res) => {
    const orders = queryAll<PortfolioOrder & { account_name: string }>(
      `SELECT o.*, a.name as account_name
       FROM orders o
       JOIN accounts a ON a.id = o.account_id
       ORDER BY o.date DESC, o.id DESC`
    );
    res.json(orders);
  });

  app.post('/api/orders', async (req, res) => {
    const body = (req.body || {}) as Partial<PortfolioOrder>;
    if (!body.account_id || !body.date || !body.asset_name || !body.side) {
      res.status(400).json({ error: 'Compte, date, actif et type d’ordre requis' });
      return;
    }
    const side = (body.side.toUpperCase() as OrderSide) || 'BUY';
    const qty = Number(body.quantity || 0);
    const price = Number(body.price || 0);
    const fees = Number(body.fees || 0);
    const currency = (body.currency || 'EUR').toUpperCase();
    const fx = currency === 'EUR' ? { EUR: 1 } : await fetchFxRatesToEur();
    const rate = fx[currency] ?? 1;
    const totalEur =
      body.total_eur !== undefined ? Number(body.total_eur) : Number((qty * price * rate).toFixed(2));

    const ins = execute(
      `INSERT INTO orders (account_id, date, asset_name, ticker, side, quantity, price, currency, fees, total_eur, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(body.account_id),
        body.date,
        body.asset_name.trim(),
        body.ticker ? body.ticker.trim().toUpperCase() : null,
        side,
        qty,
        price,
        currency,
        fees,
        totalEur,
        body.source || 'Manuel',
      ]
    );
    res.status(201).json(queryOne('SELECT * FROM orders WHERE id = ?', [ins.lastInsertRowId]));
  });

  app.delete('/api/orders/:id', (req, res) => {
    execute('DELETE FROM orders WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  });

  app.get('/api/performance/benchmark', async (req, res) => {
    const range = String(req.query.range || '1A');
    const bench = String(req.query.bench || 'HIWS.L');
    const snapshots = queryAll<PortfolioSnapshot>('SELECT * FROM snapshots ORDER BY date ASC');
    const orders = queryAll<PortfolioOrder>('SELECT * FROM orders ORDER BY date ASC');
    const assets = queryAll<Asset>('SELECT * FROM assets WHERE category != ?', ['loan']);
    const accounts = queryAll<Account>('SELECT * FROM accounts WHERE is_liability = 0');

    const currentFinancialWorth = accounts
      .filter((a) => ['checking', 'savings', 'pea', 'cto', 'assurance_vie', 'crypto', 'metals', 'startup'].includes(a.category))
      .reduce((s, a) => s + a.balance, 0);
    const totalInvested = assets.reduce((s, a) => s + a.quantity * a.buy_price, 0);

    const data = await fetchBenchmarkComparison(
      range,
      bench,
      snapshots,
      orders,
      currentFinancialWorth,
      totalInvested
    );
    res.json(data);
  });

  app.post('/api/settings/reset-empty', (_req, res) => {
    const db = getDb();
    db.run('DELETE FROM orders; DELETE FROM transactions; DELETE FROM recurring_rules; DELETE FROM assets; DELETE FROM accounts; DELETE FROM snapshots; DELETE FROM sync_logs;');
    persistDatabase();
    res.json({ ok: true });
  });

  app.get('/api/backup', (_req, res) => {
    const payload = {
      exported_at: new Date().toISOString(),
      accounts: queryAll('SELECT * FROM accounts'),
      assets: queryAll('SELECT * FROM assets'),
      orders: queryAll('SELECT * FROM orders'),
      transactions: queryAll('SELECT * FROM transactions'),
      recurring_rules: queryAll('SELECT * FROM recurring_rules'),
      categorization_rules: queryAll('SELECT * FROM categorization_rules'),
      snapshots: queryAll('SELECT * FROM snapshots'),
    };
    res.setHeader('Content-Disposition', `attachment; filename="aureo-backup-${new Date().toISOString().slice(0, 10)}.json"`);
    res.json(payload);
  });

  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isMain) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '0.0.0.0';

  createApp().then((app) => {
    app.listen(port, host, () => {
      const net = detectNetworkEndpoints(port);
      console.log(`\n  Aureo server running on:`);
      console.log(`  - Local:     ${net.localUrl}`);
      for (const lan of net.lanUrls) console.log(`  - LAN:       ${lan}`);
      if (net.tailscaleUrl) console.log(`  - Tailscale: ${net.tailscaleUrl}`);
      if (net.tailscaleDnsUrl) console.log(`  - MagicDNS:  ${net.tailscaleDnsUrl}`);
      console.log('');
    });

    setInterval(async () => {
      const minutes = Number(getSetting('auto_refresh_minutes', '15')) || 15;
      const last = getSetting('last_full_refresh', '');
      const elapsedMin = last ? (Date.now() - new Date(last).getTime()) / 60000 : 999;
      if (elapsedMin >= minutes) {
        await refreshAllMarketData('Auto-refresh planifié');
      }
    }, 60 * 1000);
  });
}
