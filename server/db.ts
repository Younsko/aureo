import fs from 'node:fs';
import path from 'node:path';
import initSqlJs, { type Database } from 'sql.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = process.env.AUREO_DB_PATH
  ? path.resolve(process.env.AUREO_DB_PATH)
  : process.env.FINARY_DB_PATH
    ? path.resolve(process.env.FINARY_DB_PATH)
    : path.join(DATA_DIR, 'aureo.sqlite');

let dbInstance: Database | null = null;

export function getDbPath(): string {
  return DB_PATH;
}

export async function initDatabase(): Promise<Database> {
  if (dbInstance) return dbInstance;

  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    dbInstance = new SQL.Database(fileBuffer);
  } else {
    dbInstance = new SQL.Database();
  }

  createSchema(dbInstance);
  migrateSchema(dbInstance);
  ensureDefaults(dbInstance);
  persistDatabase();
  return dbInstance;
}

function migrateSchema(db: Database): void {
  const migrations = [
    "ALTER TABLE assets ADD COLUMN dividend_months_json TEXT NOT NULL DEFAULT '[]'",
    'ALTER TABLE assets ADD COLUMN wallet_address TEXT',
    'ALTER TABLE assets ADD COLUMN wallet_chain TEXT',
  ];
  for (const sql of migrations) {
    try {
      db.run(sql);
    } catch {
      // Column already exists
    }
  }
}

export function getDb(): Database {
  if (!dbInstance) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return dbInstance;
}

export function persistDatabase(): void {
  if (!dbInstance) return;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const data = dbInstance.export();
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, Buffer.from(data));
  fs.renameSync(tmpPath, DB_PATH);
}

export function queryAll<T = Record<string, unknown>>(sql: string, params: (string | number | null)[] = []): T[] {
  const db = getDb();
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows: T[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as T);
  }
  stmt.free();
  return rows;
}

export function queryOne<T = Record<string, unknown>>(sql: string, params: (string | number | null)[] = []): T | null {
  const rows = queryAll<T>(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

export function execute(sql: string, params: (string | number | null)[] = []): { lastInsertRowId: number; changes: number } {
  const db = getDb();
  db.run(sql, params);
  const row = queryOne<{ id: number }>('SELECT last_insert_rowid() as id');
  const changesRow = queryOne<{ c: number }>('SELECT changes() as c');
  persistDatabase();
  return {
    lastInsertRowId: row?.id ?? 0,
    changes: changesRow?.c ?? 0,
  };
}

function createSchema(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      institution TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'EUR',
      balance REAL NOT NULL DEFAULT 0,
      is_liability INTEGER NOT NULL DEFAULT 0,
      color TEXT NOT NULL DEFAULT '#E8C082',
      last_synced_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      ticker TEXT,
      isin TEXT,
      coingecko_id TEXT,
      category TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 1,
      buy_price REAL NOT NULL DEFAULT 0,
      current_price REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'EUR',
      price_eur REAL NOT NULL DEFAULT 0,
      previous_close_eur REAL NOT NULL DEFAULT 0,
      annual_dividend_yield REAL NOT NULL DEFAULT 0,
      annual_fee_pct REAL NOT NULL DEFAULT 0,
      dividend_months_json TEXT NOT NULL DEFAULT '[]',
      wallet_address TEXT,
      wallet_chain TEXT,
      sparkline_json TEXT NOT NULL DEFAULT '[]',
      last_refreshed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      label TEXT NOT NULL,
      merchant TEXT NOT NULL DEFAULT '',
      amount REAL NOT NULL,
      type TEXT NOT NULL,
      category TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      is_recurring INTEGER NOT NULL DEFAULT 0,
      external_hash TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(date);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_tx_hash ON transactions(external_hash) WHERE external_hash IS NOT NULL;

    CREATE TABLE IF NOT EXISTS recurring_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL,
      label TEXT NOT NULL,
      amount REAL NOT NULL,
      type TEXT NOT NULL,
      category TEXT NOT NULL,
      day_of_month INTEGER NOT NULL DEFAULT 1,
      active INTEGER NOT NULL DEFAULT 1,
      last_applied_month TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS categorization_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      keyword TEXT NOT NULL,
      category TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'outflow',
      priority INTEGER NOT NULL DEFAULT 10
    );

    CREATE TABLE IF NOT EXISTS snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL UNIQUE,
      gross_worth REAL NOT NULL,
      net_worth REAL NOT NULL,
      financial_worth REAL NOT NULL,
      invested_amount REAL NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sync_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL,
      status TEXT NOT NULL,
      details TEXT NOT NULL,
      items_updated INTEGER NOT NULL DEFAULT 0,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS purification_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      asset_name TEXT NOT NULL,
      amount_eur REAL NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS shariah_cache (
      ticker TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      asset_name TEXT NOT NULL,
      ticker TEXT,
      side TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 0,
      price REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'EUR',
      fees REAL NOT NULL DEFAULT 0,
      total_eur REAL NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT 'Manuel',
      external_hash TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_hash ON orders(external_hash) WHERE external_hash IS NOT NULL;

    CREATE TABLE IF NOT EXISTS connectors (
      provider TEXT PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 1,
      config_json TEXT NOT NULL DEFAULT '{}',
      last_synced_at TEXT,
      last_status TEXT,
      last_message TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

function ensureDefaults(db: Database): void {
  const defaultSettings: [string, string][] = [
    ['user_name', 'Mon Profil'],
    ['country', 'FR'],
    ['currency', 'EUR'],
    ['auto_refresh_minutes', '15'],
    ['last_full_refresh', ''],
    ['pin_hash', ''],
    ['hide_balances', '0'],
    ['ui_mode', 'expert'],
    ['onboarding_done', '0'],
    ['islamic_mode', '0'],
    ['shariah_standard', 'AAOIFI'],
    ['shariah_max_debt_pct', '30'],
    ['shariah_max_cash_pct', '30'],
    ['shariah_max_haram_rev_pct', '5'],
    ['zakat_nisab_basis', 'gold'],
    ['zakat_equity_method', 'net_assets_30'],
  ];

  for (const [k, v] of defaultSettings) {
    db.run('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', [k, v]);
  }

  const rulesStmt = db.prepare('SELECT COUNT(*) as cnt FROM categorization_rules');
  rulesStmt.step();
  const rulesCount = (rulesStmt.getAsObject() as { cnt: number }).cnt;
  rulesStmt.free();

  if (rulesCount === 0) {
    const catRules = [
      ['SALAIRE', 'Revenus', 'inflow', 100],
      ['PAIE', 'Revenus', 'inflow', 95],
      ['DIVIDENDE', 'Dividendes', 'inflow', 90],
      ['INTEREST', 'Dividendes', 'inflow', 85],
      ['CARREFOUR', 'Besoins essentiels', 'outflow', 80],
      ['LECLERC', 'Besoins essentiels', 'outflow', 80],
      ['AUCHAN', 'Besoins essentiels', 'outflow', 80],
      ['LIDL', 'Besoins essentiels', 'outflow', 80],
      ['MONOPRIX', 'Besoins essentiels', 'outflow', 80],
      ['LOYER', 'Besoins essentiels', 'outflow', 90],
      ['EDF', 'Besoins essentiels', 'outflow', 85],
      ['UBER EATS', 'Alimentation et Boissons', 'outflow', 80],
      ['DELIVEROO', 'Alimentation et Boissons', 'outflow', 80],
      ['RESTAURANT', 'Alimentation et Boissons', 'outflow', 75],
      ['SNCF', 'Auto et Transports', 'outflow', 80],
      ['RATP', 'Auto et Transports', 'outflow', 80],
      ['TOTAL', 'Auto et Transports', 'outflow', 75],
      ['UBER', 'Auto et Transports', 'outflow', 70],
      ['NETFLIX', 'Abonnements et Factures', 'outflow', 85],
      ['SPOTIFY', 'Abonnements et Factures', 'outflow', 85],
      ['FREE', 'Abonnements et Factures', 'outflow', 80],
      ['ORANGE', 'Abonnements et Factures', 'outflow', 80],
      ['IBKR', 'Investissements', 'outflow', 95],
      ['INTERACTIVE BROKERS', 'Investissements', 'outflow', 95],
      ['TRADE REPUBLIC', 'Investissements', 'outflow', 95],
      ['FORTUNEO', 'Investissements', 'outflow', 90],
      ['BOURSO', 'Investissements', 'outflow', 85],
      ['KRAKEN', 'Investissements', 'outflow', 90],
      ['BINANCE', 'Investissements', 'outflow', 90],
      ['TOP-UP', 'Virements', 'inflow', 85],
      ['REVOLUT', 'Virements', 'outflow', 60],
    ] as const;

    for (const c of catRules) {
      db.run('INSERT INTO categorization_rules (keyword, category, type, priority) VALUES (?, ?, ?, ?)', [
        c[0],
        c[1],
        c[2],
        c[3],
      ]);
    }
  }
}
