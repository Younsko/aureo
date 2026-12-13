import fs from 'node:fs';
import path from 'node:path';
import initSqlJs, { type Database } from 'sql.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = process.env.FINARY_DB_PATH
  ? path.resolve(process.env.FINARY_DB_PATH)
  : path.join(DATA_DIR, 'finary.sqlite');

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
  seedIfEmpty(dbInstance);
  persistDatabase();
  return dbInstance;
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
  `);
}

function getDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

function getMonthStr(monthsBack: number): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - monthsBack);
  return d.toISOString().slice(0, 7);
}

export function seedDemoData(db: Database): void {
  const now = new Date().toISOString();

  // Settings
  const defaultSettings: [string, string][] = [
    ['user_name', 'Mon Profil'],
    ['currency', 'EUR'],
    ['auto_refresh_minutes', '15'],
    ['last_full_refresh', now],
    ['pin_hash', ''],
    ['hide_balances', '0'],
    ['demo_seeded', '1'],
  ];
  for (const [k, v] of defaultSettings) {
    db.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [k, v]);
  }

  // Accounts matching Finary asset classes
  const accountsSeed = [
    ['Compte Courant', 'BoursoBank', 'checking', 'EUR', 4850, 0, '#60A5FA'],
    ['Livret A & LDDS', 'BoursoBank', 'savings', 'EUR', 22950, 0, '#34D399'],
    ['PEA', 'Fortuneo', 'pea', 'EUR', 54200, 0, '#E8C082'],
    ['Compte-Titres (CTO)', 'Trade Republic', 'cto', 'EUR', 28450, 0, '#818CF8'],
    ['Assurance Vie Linxea Spirit 2', 'Linxea / Spirica', 'assurance_vie', 'EUR', 31200, 0, '#F472B6'],
    ['Portefeuille Crypto', 'Ledger & Kraken', 'crypto', 'EUR', 24680, 0, '#FB923C'],
    ['Résidence Principale', 'Lyon 6e', 'real_estate', 'EUR', 245000, 0, '#A78BFA'],
    ['Crédit Immobilier', 'Crédit Agricole', 'loan', 'EUR', 142000, 1, '#EF4444'],
    ['Or & Métaux Précieux', 'Coffre / ETC', 'metals', 'EUR', 8500, 0, '#FBBF24'],
  ] as const;

  for (const a of accountsSeed) {
    db.run(
      `INSERT INTO accounts (name, institution, category, currency, balance, is_liability, color, last_synced_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [a[0], a[1], a[2], a[3], a[4], a[5], a[6], now]
    );
  }

  // Assets (with real Yahoo tickers & CoinGecko IDs so Live Refresh updates them immediately!)
  const assetsSeed = [
    // PEA (account_id 3)
    [3, 'Amundi MSCI World UCITS ETF', 'CW8.PA', 'LU1681043599', null, 'pea', 76, 445.0, 542.5, 'EUR', 542.5, 536.2, 0.0, 0.38, JSON.stringify([512, 518, 520, 525, 523, 529, 534, 536, 539, 542.5])],
    [3, 'BNP Paribas Easy S&P 500', 'ESE.PA', 'FR0011550185', null, 'pea', 480, 21.8, 27.02, 'EUR', 27.02, 26.78, 0.0, 0.15, JSON.stringify([25.4, 25.7, 25.9, 26.2, 26.1, 26.5, 26.7, 26.8, 27.02])],
    // CTO (account_id 4)
    [4, 'Apple Inc.', 'AAPL', 'US0378331005', null, 'cto', 48, 178.0, 226.4, 'USD', 214.6, 212.1, 0.45, 0.0, JSON.stringify([198, 201, 204, 203, 207, 210, 212, 214.6])],
    [4, 'NVIDIA Corporation', 'NVDA', 'US67066G1040', null, 'cto', 110, 88.0, 138.2, 'USD', 131.0, 128.4, 0.03, 0.0, JSON.stringify([118, 122, 125, 124, 127, 129, 128.4, 131.0])],
    [4, 'LVMH Moët Hennessy', 'MC.PA', 'FR0000121014', null, 'cto', 6, 675.0, 623.0, 'EUR', 623.0, 619.0, 2.08, 0.0, JSON.stringify([642, 638, 635, 629, 622, 618, 619, 623])],
    // Assurance Vie (account_id 5)
    [5, 'Fonds Euros Nouvelle Génération', null, null, null, 'assurance_vie', 1, 18000, 19200, 'EUR', 19200, 19200, 3.1, 0.5, JSON.stringify([18400, 18550, 18700, 18850, 19000, 19200])],
    [5, 'SCPI Remake Live', null, null, null, 'assurance_vie', 58, 204, 206.9, 'EUR', 206.9, 206.9, 7.2, 0.5, JSON.stringify([204, 204, 205, 205.5, 206, 206.9])],
    // Crypto (account_id 6)
    [6, 'Bitcoin', 'BTC', null, 'bitcoin', 'crypto', 0.215, 48500, 82400, 'EUR', 82400, 80950, 0.0, 0.0, JSON.stringify([74200, 76100, 77900, 79300, 80500, 80950, 82400])],
    [6, 'Ethereum', 'ETH', null, 'ethereum', 'crypto', 2.45, 2150, 2842, 'EUR', 2842, 2790, 3.2, 0.0, JSON.stringify([2490, 2540, 2620, 2680, 2740, 2790, 2842])],
    // Real Estate (account_id 7)
    [7, 'Appartement T3 Lyon 6e', null, null, null, 'real_estate', 1, 225000, 245000, 'EUR', 245000, 245000, 0.0, 0.0, JSON.stringify([232000, 236000, 239000, 241000, 243000, 245000])],
    // Metals (account_id 9)
    [9, 'Amundi Physical Gold ETC', 'GOLD.PA', 'FR0013416716', null, 'metals', 82, 82.0, 103.65, 'EUR', 103.65, 102.9, 0.0, 0.12, JSON.stringify([95.2, 97.1, 98.4, 100.1, 101.8, 102.9, 103.65])],
    // Savings & Checking balances mirrored as assets for unified performance tracking
    [1, 'Liquidités Compte Courant', null, null, null, 'checking', 1, 4850, 4850, 'EUR', 4850, 4850, 0.0, 0.0, JSON.stringify([4200, 4500, 4850])],
    [2, 'Livret A', null, null, null, 'savings', 1, 22950, 22950, 'EUR', 22950, 22950, 2.4, 0.0, JSON.stringify([21500, 22100, 22950])],
    // Loan (account_id 8)
    [8, 'Prêt Immobilier Principal (1,45%)', null, null, null, 'loan', 1, 142000, 142000, 'EUR', 142000, 142000, 0.0, 0.0, JSON.stringify([148000, 146500, 145000, 143500, 142000])],
  ] as const;

  for (const s of assetsSeed) {
    db.run(
      `INSERT INTO assets (
        account_id, name, ticker, isin, coingecko_id, category, quantity, buy_price,
        current_price, currency, price_eur, previous_close_eur, annual_dividend_yield,
        annual_fee_pct, sparkline_json, last_refreshed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], s[8], s[9], s[10], s[11], s[12], s[13], s[14], now]
    );
  }

  // Generate 6 months of realistic cashflow transactions matching Finary Budget screenshot
  for (let m = 5; m >= 0; m--) {
    const ym = getMonthStr(m);
    const txList: [number, string, string, string, number, 'inflow' | 'outflow' | 'transfer', string, number][] = [
      [1, `${ym}-01`, 'Salaire Net Entreprise', 'Employeur SAS', 3548, 'inflow', 'Revenus', 1],
      [1, `${ym}-04`, 'Virement Epargne / Remboursement', 'Virement interne', 600, 'inflow', 'Virements', 0],
      [3, `${ym}-12`, 'Dividendes & Couvertures', 'Fortuneo / Linxea', m % 2 === 0 ? 185 : 95, 'inflow', 'Dividendes', 0],
      [1, `${ym}-02`, 'Mensualité Crédit & Charges Copro', 'Crédit Agricole', -1180, 'outflow', 'Besoins essentiels', 1],
      [1, `${ym}-05`, 'Courses Supermarché & Marché', 'Grand Frais / Carrefour', -(420 + (m * 19) % 85), 'outflow', 'Besoins essentiels', 0],
      [1, `${ym}-07`, 'Électricité, Gaz & Eau', 'EDF / Veolia', -(135 + (m * 11) % 30), 'outflow', 'Besoins essentiels', 1],
      [1, `${ym}-08`, 'Assurance Habitation & Santé', 'Alan / Luko', -112, 'outflow', 'Besoins essentiels', 1],
      [1, `${ym}-06`, 'DCA Mensuel PEA + Crypto', 'Fortuneo / Kraken', -550, 'outflow', 'Investissements', 1],
      [1, `${ym}-10`, 'Virement vers Livret A', 'BoursoBank', -300, 'outflow', 'Virements', 1],
      [1, `${ym}-11`, 'Restaurants & Cafés', 'Bistrot / Uber Eats', -(165 + (m * 23) % 70), 'outflow', 'Alimentation et Boissons', 0],
      [1, `${ym}-14`, 'Sorties, Cinéma & Sport', 'Pathé / Basic-Fit', -(240 + (m * 37) % 140), 'outflow', 'Loisirs et Divertissements', 0],
      [1, `${ym}-16`, 'Navigo / Carburant & Péage', 'TotalEnergies / SNCF', -(190 + (m * 29) % 90), 'outflow', 'Auto et Transports', 0],
      [1, `${ym}-19`, 'Fibre, Mobile & Abonnements', 'Free / Spotify / iCloud', -91, 'outflow', 'Abonnements et Factures', 1],
    ];

    for (const t of txList) {
      db.run(
        `INSERT INTO transactions (account_id, date, label, merchant, amount, type, category, is_recurring)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [t[0], t[1], t[2], t[3], t[4], t[5], t[6], t[7]]
      );
    }
  }

  // Recurring rules
  const rulesSeed = [
    [1, 'Salaire Net Entreprise', 3548, 'inflow', 'Revenus', 1],
    [1, 'Mensualité Crédit & Charges', -1180, 'outflow', 'Besoins essentiels', 2],
    [1, 'DCA Mensuel PEA + Crypto', -550, 'outflow', 'Investissements', 6],
    [1, 'Fibre, Mobile & Abonnements', -91, 'outflow', 'Abonnements et Factures', 19],
  ] as const;
  for (const r of rulesSeed) {
    db.run(
      `INSERT INTO recurring_rules (account_id, label, amount, type, category, day_of_month, active, last_applied_month)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
      [r[0], r[1], r[2], r[3], r[4], r[5], getMonthStr(0)]
    );
  }

  // Categorization rules for CSV import
  const catRules = [
    ['SALAIRE', 'Revenus', 'inflow', 100],
    ['PAIE', 'Revenus', 'inflow', 95],
    ['DIVIDENDE', 'Dividendes', 'inflow', 90],
    ['CARREFOUR', 'Besoins essentiels', 'outflow', 80],
    ['LECLERC', 'Besoins essentiels', 'outflow', 80],
    ['AUCHAN', 'Besoins essentiels', 'outflow', 80],
    ['LIDL', 'Besoins essentiels', 'outflow', 80],
    ['LOYER', 'Besoins essentiels', 'outflow', 90],
    ['EDF', 'Besoins essentiels', 'outflow', 85],
    ['UBER EATS', 'Alimentation et Boissons', 'outflow', 80],
    ['DELIVEROO', 'Alimentation et Boissons', 'outflow', 80],
    ['RESTAURANT', 'Alimentation et Boissons', 'outflow', 75],
    ['SNCF', 'Auto et Transports', 'outflow', 80],
    ['TOTAL', 'Auto et Transports', 'outflow', 75],
    ['UBER', 'Auto et Transports', 'outflow', 70],
    ['NETFLIX', 'Abonnements et Factures', 'outflow', 85],
    ['SPOTIFY', 'Abonnements et Factures', 'outflow', 85],
    ['FREE', 'Abonnements et Factures', 'outflow', 80],
    ['FORTUNEO', 'Investissements', 'outflow', 90],
    ['TRADE REPUBLIC', 'Investissements', 'outflow', 90],
    ['KRAKEN', 'Investissements', 'outflow', 90],
  ] as const;
  for (const c of catRules) {
    db.run('INSERT INTO categorization_rules (keyword, category, type, priority) VALUES (?, ?, ?, ?)', [c[0], c[1], c[2], c[3]]);
  }

  // Generate 365 days of historical portfolio snapshots for 1J, 7J, 1M, 1A, YTD, TOUT charts
  const currentGross = 423817;
  const currentLiab = 142000;
  const currentFin = 178817;
  for (let d = 365; d >= 0; d--) {
    const date = getDateOffset(-d);
    const progress = (365 - d) / 365;
    const wave = Math.sin(d * 0.14) * 3200 + Math.cos(d * 0.05) * 2100;
    const gross = Math.round(372000 + progress * (currentGross - 372000) + (d === 0 ? 0 : wave));
    const liab = Math.round(currentLiab + d * 24);
    const net = gross - liab;
    const fin = Math.round(135000 + progress * (currentFin - 135000) + (d === 0 ? 0 : wave * 0.85));
    const invested = Math.round(335000 + progress * 48000);
    db.run(
      `INSERT OR REPLACE INTO snapshots (date, gross_worth, net_worth, financial_worth, invested_amount)
       VALUES (?, ?, ?, ?, ?)`,
      [date, gross, net, fin, invested]
    );
  }

  db.run(
    `INSERT INTO sync_logs (source, status, details, items_updated, duration_ms)
     VALUES ('Initialisation', 'ok', 'Portefeuille initialisé avec données de démonstration modifiables', 14, 12)`
  );
}

function seedIfEmpty(db: Database): void {
  const stmt = db.prepare('SELECT COUNT(*) as cnt FROM accounts');
  stmt.step();
  const row = stmt.getAsObject() as { cnt: number };
  stmt.free();

  const settingsStmt = db.prepare("SELECT value FROM settings WHERE key = 'demo_seeded'");
  let seededFlag: string | null = null;
  if (settingsStmt.step()) {
    seededFlag = (settingsStmt.getAsObject() as { value: string }).value;
  }
  settingsStmt.free();

  if (row.cnt === 0 && seededFlag !== 'cleared') {
    seedDemoData(db);
  }
}
