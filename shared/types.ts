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

export interface AppSettings {
  user_name: string;
  currency: string;
  auto_refresh_minutes: number;
  last_full_refresh: string | null;
  has_pin: boolean;
  hide_balances: boolean;
}
