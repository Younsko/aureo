import type { AssetCategory, DisplayCurrency } from '../../shared/types';

let activeCurrency: DisplayCurrency = 'EUR';
let activeRateFromEur = 1;

export function setDisplayCurrency(currency: DisplayCurrency, rateFromEur = 1) {
  activeCurrency = currency || 'EUR';
  activeRateFromEur = rateFromEur > 0 ? rateFromEur : 1;
}

export function getDisplayCurrency(): DisplayCurrency {
  return activeCurrency;
}

export function formatEur(valueEur: number, hide = false, decimals = 0): string {
  if (hide) return `•••• ${activeCurrency}`;
  const converted = valueEur * activeRateFromEur;
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: activeCurrency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(converted);
}

export function formatSplitMoney(valueEur: number, hide = false): { whole: string; decimals: string } {
  if (hide) return { whole: '••••', decimals: ` ${activeCurrency}` };
  const formatted = formatEur(valueEur, false, 2);
  const commaIdx = formatted.indexOf(',');
  if (commaIdx === -1) return { whole: formatted, decimals: '' };
  return {
    whole: formatted.slice(0, commaIdx),
    decimals: formatted.slice(commaIdx),
  };
}

export function formatSignedEur(value: number, hide = false, decimals = 0): string {
  if (hide) return '•••• €';
  const sign = value > 0 ? '+' : '';
  return `${sign}${formatEur(value, false, decimals)}`;
}

export function formatPct(value: number, hide = false): string {
  if (hide) return '•• %';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2).replace('.', ',')} %`;
}

export function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  const date = new Date(Date.UTC(y, m - 1, 15));
  const raw = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

export const CATEGORY_CONFIG: Record<
  AssetCategory,
  { label: string; subtitle: string; color: string; shortLabel: string }
> = {
  checking: {
    label: 'Comptes bancaires',
    shortLabel: 'Bancaires',
    subtitle: 'Comptes courants et cartes bancaires',
    color: '#60A5FA',
  },
  savings: {
    label: 'Livrets',
    shortLabel: 'Livrets',
    subtitle: 'Livret A, LDDS, LEP, comptes à terme',
    color: '#34D399',
  },
  real_estate: {
    label: 'Immobilier',
    shortLabel: 'Immobilier',
    subtitle: 'Immobilier physique et SCPI',
    color: '#A78BFA',
  },
  loan: {
    label: 'Emprunts',
    shortLabel: 'Emprunts',
    subtitle: 'Prêt amortissable, prêt in fine, crédit conso',
    color: '#EF4444',
  },
  assurance_vie: {
    label: 'Assurance Vie',
    shortLabel: 'Ass. Vie',
    subtitle: 'Contrats français, fonds euros et UC',
    color: '#F472B6',
  },
  pea: {
    label: 'PEA',
    shortLabel: 'PEA',
    subtitle: 'Plan d’Épargne en Actions (ETF, actions EU)',
    color: '#E8C082',
  },
  cto: {
    label: "Comptes d'investissement",
    shortLabel: 'CTO',
    subtitle: 'Compte-Titres Ordinaire (US, Monde, actions)',
    color: '#818CF8',
  },
  startup: {
    label: 'Startup & PME',
    shortLabel: 'Startup',
    subtitle: 'Titres non cotés, BSPCE, crowdfunding',
    color: '#38BDF8',
  },
  crypto: {
    label: 'Cryptos',
    shortLabel: 'Cryptos',
    subtitle: 'Exchanges, Ledger & cours CoinGecko live',
    color: '#FB923C',
  },
  metals: {
    label: 'Métaux précieux',
    shortLabel: 'Métaux',
    subtitle: 'Or, argent, ETC et lingots physiques',
    color: '#FBBF24',
  },
  other: {
    label: 'Autres actifs',
    shortLabel: 'Autres',
    subtitle: 'Montres, collections, actifs alternatifs',
    color: '#94A3B8',
  },
};

export const CASHFLOW_CATEGORIES: { name: string; color: string; type: 'inflow' | 'outflow' }[] = [
  { name: 'Revenus', color: '#4A7C66', type: 'inflow' },
  { name: 'Virements', color: '#2E6F73', type: 'inflow' },
  { name: 'Dividendes', color: '#4F6791', type: 'inflow' },
  { name: 'Remboursements', color: '#5B8A72', type: 'inflow' },
  { name: 'Besoins essentiels', color: '#7E349D', type: 'outflow' },
  { name: 'Investissements', color: '#D4A55D', type: 'outflow' },
  { name: 'Loisirs et Divertissements', color: '#53478D', type: 'outflow' },
  { name: 'Auto et Transports', color: '#8F6A32', type: 'outflow' },
  { name: 'Alimentation et Boissons', color: '#C79B68', type: 'outflow' },
  { name: 'Abonnements et Factures', color: '#C45A4A', type: 'outflow' },
  { name: 'Santé', color: '#A855F7', type: 'outflow' },
  { name: 'Impôts', color: '#64748B', type: 'outflow' },
  { name: 'Autres', color: '#71717A', type: 'outflow' },
];

export function getCategoryColor(name: string): string {
  return CASHFLOW_CATEGORIES.find((c) => c.name === name)?.color ?? '#71717A';
}
