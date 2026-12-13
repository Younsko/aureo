export type AssetCategory =
  | 'checking'
  | 'savings'
  | 'pea'
  | 'cto'
  | 'assurance_vie'
  | 'crypto'
  | 'real_estate'
  | 'loan'
  | 'startup'
  | 'metals'
  | 'other';

export interface Account {
  id: number;
  name: string;
  institution: string;
  category: AssetCategory;
  currency: string;
  balance: number;
  is_liability: number;
  color: string;
  last_synced_at: string | null;
  created_at: string;
}

export interface Asset {
  id: number;
  account_id: number;
  name: string;
  ticker: string | null;
  isin: string | null;
  coingecko_id: string | null;
  category: AssetCategory;
  quantity: number;
  buy_price: number;
  current_price: number;
  currency: string;
  price_eur: number;
  previous_close_eur: number;
  annual_dividend_yield: number;
  annual_fee_pct: number;
  dividend_months?: number[];
  wallet_address?: string | null;
  wallet_chain?: 'btc' | 'eth' | 'sol' | null;
  sparkline: number[];
  last_refreshed_at: string | null;
  created_at: string;
  account_name?: string;
}

export type TransactionType = 'inflow' | 'outflow' | 'transfer';

export interface Transaction {
  id: number;
  account_id: number;
  date: string;
  label: string;
  merchant: string;
  amount: number;
  type: TransactionType;
  category: string;
  note: string;
  is_recurring: number;
  external_hash: string | null;
  created_at: string;
  account_name?: string;
}

export interface RecurringRule {
  id: number;
  account_id: number;
  label: string;
  amount: number;
  type: TransactionType;
  category: string;
  day_of_month: number;
  active: number;
  last_applied_month: string | null;
  created_at: string;
}

export interface CategorizationRule {
  id: number;
  keyword: string;
  category: string;
  type: TransactionType;
  priority: number;
}

export interface PortfolioSnapshot {
  id: number;
  date: string;
  gross_worth: number;
  net_worth: number;
  financial_worth: number;
  invested_amount: number;
}

export interface SyncLog {
  id: number;
  source: string;
  status: 'ok' | 'partial' | 'error';
  details: string;
  items_updated: number;
  duration_ms: number;
  created_at: string;
}

export interface CategoryMeta {
  name: string;
  color: string;
  type: 'inflow' | 'outflow';
  icon: string;
}

export interface CashflowSummary {
  month: string;
  range: '1M' | '3M' | '1A' | 'YTD';
  totalInflow: number;
  totalOutflow: number;
  available: number;
  inflowsByCategory: { category: string; amount: number; color: string; pct: number }[];
  outflowsByCategory: { category: string; amount: number; color: string; pct: number; count: number }[];
  monthlySeries: { month: string; inflow: number; outflow: number; net: number }[];
}

export interface DashboardSummary {
  grossWorth: number;
  netWorth: number;
  financialWorth: number;
  totalLiabilities: number;
  totalInvested: number;
  totalGain: number;
  totalGainPct: number;
  periodDelta: number;
  periodDeltaPct: number;
  allocation: {
    category: AssetCategory;
    label: string;
    value: number;
    pct: number;
    color: string;
  }[];
  snapshots: PortfolioSnapshot[];
  topAssets: (Asset & { totalValue: number; gainEur: number; gainPct: number; rank: number })[];
  accounts: Account[];
  settings: AppSettings;
}

export type DisplayCurrency = 'EUR' | 'USD' | 'CHF' | 'GBP' | 'AED' | 'SAR' | 'CAD' | 'MAD';
export type TaxCountryCode = 'FR' | 'BE' | 'CH' | 'UK' | 'AE' | 'SA' | 'CA' | 'US' | 'DE' | 'MA';
export type ShariahStandard = 'AAOIFI' | 'MSCI' | 'FTSE' | 'DJIM' | 'CUSTOM';

export interface HalalEtfCatalogItem {
  ticker: string;
  yahooTicker: string;
  isin: string;
  name: string;
  issuer: string;
  distribution: 'ACC' | 'DIST';
  replication: 'Physique';
  domicile: 'IE' | 'LU' | 'US' | 'FR';
  usWhtPct: number;
  terPct: number;
  purificationEstPct: number;
  currency: string;
  wrappers: string[];
  indexTracked: string;
  standard: string;
  notes: string;
}

export interface ShariahScreenResult {
  ticker: string;
  name: string;
  status: 'compliant' | 'doubtful' | 'non_compliant' | 'unknown';
  standard: ShariahStandard;
  credibility: 'Vérifié Catalogue' | 'Live Fondamentaux' | 'À vérifier manuellement';
  sector: string;
  prohibitedSectorHit: boolean;
  debtRatioPct: number | null;
  cashRatioPct: number | null;
  haramRevPct: number | null;
  thresholds: { maxDebt: number; maxCash: number; maxHaramRev: number };
  purificationEstPct: number;
  updatedAt: string;
  notes: string;
}

export interface PurificationLog {
  id: number;
  date: string;
  asset_name: string;
  amount_eur: number;
  note: string;
  created_at: string;
}

export interface CountryTaxProfile {
  code: TaxCountryCode;
  name: string;
  flag: string;
  defaultCurrency: DisplayCurrency;
  capitalGainsTaxPct: number;
  dividendTaxPct: number;
  wealthTaxNote: string;
  wrappers: { name: string; taxSummary: string; capNote: string }[];
  usWhtTreatyPct: number;
  irelandUcitsNote: string;
  foreignAccountNote: string;
  officialSourceUrl: string;
  lastUpdated: string;
}

export type UiMode = 'simple' | 'expert';

export type OrderSide = 'BUY' | 'SELL' | 'DIVIDEND' | 'FEE';

export interface PortfolioOrder {
  id: number;
  account_id: number;
  account_name?: string;
  date: string;
  asset_name: string;
  ticker: string | null;
  side: OrderSide;
  quantity: number;
  price: number;
  currency: string;
  fees: number;
  total_eur: number;
  source: string;
  external_hash: string | null;
  created_at: string;
}

export type ConnectorProvider = 'ibkr_flex' | 'binance' | 'kraken' | 'gocardless';

export interface ConnectorSummary {
  provider: ConnectorProvider;
  label: string;
  configured: boolean;
  enabled: boolean;
  maskedKey: string;
  extraConfig: Record<string, string>;
  last_synced_at: string | null;
  last_status: string | null;
  last_message: string | null;
}

export interface BenchmarkSeriesResult {
  range: string;
  benchTicker: string;
  benchName: string;
  portfolioTwrPct: number;
  portfolioMwrPct: number;
  benchmarkReturnPct: number;
  alphaPct: number;
  points: { date: string; portfolioIdx: number; benchmarkIdx: number }[];
}

export interface AppSettings {
  user_name: string;
  country: TaxCountryCode;
  currency: DisplayCurrency;
  fx_rates?: Record<string, number>;
  auto_refresh_minutes: number;
  last_full_refresh: string | null;
  has_pin: boolean;
  hide_balances: boolean;
  ui_mode: UiMode;
  onboarding_done: boolean;
  islamic_mode: boolean;
  shariah_standard: ShariahStandard;
  shariah_max_debt_pct: number;
  shariah_max_cash_pct: number;
  shariah_max_haram_rev_pct: number;
  zakat_nisab_basis: 'gold' | 'silver';
  zakat_equity_method: 'market' | 'net_assets_30';
}
