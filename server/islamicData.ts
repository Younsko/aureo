import { execute, queryOne } from './db.ts';
import { fetchYahooFundamentals } from './marketData.ts';
import type {
  Account,
  AppSettings,
  Asset,
  HalalEtfCatalogItem,
  PurificationLog,
  ShariahScreenResult,
  ShariahStandard,
} from '../shared/types.ts';

export const SHARIAH_STANDARDS: Record<
  Exclude<ShariahStandard, 'CUSTOM'>,
  { label: string; maxDebt: number; maxCash: number; maxHaramRev: number; description: string }
> = {
  AAOIFI: {
    label: 'AAOIFI (Standard Golfe / Référence)',
    maxDebt: 30,
    maxCash: 30,
    maxHaramRev: 5,
    description: 'Dette portant intérêt < 30 % cap., Cash + dépôts à intérêt < 30 % cap., Revenus non conformes < 5 %.',
  },
  MSCI: {
    label: 'MSCI Islamic Index Series',
    maxDebt: 33.33,
    maxCash: 33.33,
    maxHaramRev: 5,
    description: 'Utilisé par HIWS (HSBC) et ISWD (iShares). Ratios basés sur la moyenne de capitalisation 36 mois (< 33,33 %).',
  },
  FTSE: {
    label: 'FTSE Shariah Global Equity',
    maxDebt: 33,
    maxCash: 33,
    maxHaramRev: 5,
    description: 'Utilisé par Wahed (HLAL). Dette / Actifs totaux < 33 % et Cash / Actifs totaux < 33 %.',
  },
  DJIM: {
    label: 'Dow Jones Islamic Market (DJIM)',
    maxDebt: 33,
    maxCash: 33,
    maxHaramRev: 5,
    description: 'Utilisé par IGDA (Invesco) et UMMA. Dette totale / Cap. moyenne 24 mois < 33 %.',
  },
};

export const HALAL_ETF_CATALOG: HalalEtfCatalogItem[] = [
  {
    ticker: 'HIWS',
    yahooTicker: 'HIWS.L',
    isin: 'IE000X9FTI22',
    name: 'HSBC MSCI World Islamic ESG UCITS ETF (ACC)',
    issuer: 'HSBC',
    distribution: 'ACC',
    replication: 'Physique',
    domicile: 'IE',
    usWhtPct: 15,
    terPct: 0.30,
    purificationEstPct: 0.8,
    currency: 'USD',
    wrappers: ['CTO (IBKR / Trade Republic)', 'ISA (UK)'],
    indexTracked: 'MSCI World Islamic ESG Universal',
    standard: 'MSCI Islamic',
    notes: 'Capitalisant (ACC), domicilié en Irlande (15 % WHT US au lieu de 30 %). Très populaire sur IBKR.',
  },
  {
    ticker: 'ISWD',
    yahooTicker: 'ISWD.L',
    isin: 'IE00B27YCN58',
    name: 'iShares MSCI World Islamic UCITS ETF (DIST)',
    issuer: 'BlackRock iShares',
    distribution: 'DIST',
    replication: 'Physique',
    domicile: 'IE',
    usWhtPct: 15,
    terPct: 0.30,
    purificationEstPct: 1.2,
    currency: 'USD',
    wrappers: ['CTO (IBKR / Trade Republic)', 'ISA (UK)'],
    indexTracked: 'MSCI World Islamic',
    standard: 'MSCI Islamic',
    notes: 'Version distribuante historique monde développé, domiciliée en Irlande.',
  },
  {
    ticker: 'ISUS',
    yahooTicker: 'ISUS.L',
    isin: 'IE00B296QM64',
    name: 'iShares MSCI USA Islamic UCITS ETF (DIST)',
    issuer: 'BlackRock iShares',
    distribution: 'DIST',
    replication: 'Physique',
    domicile: 'IE',
    usWhtPct: 15,
    terPct: 0.30,
    purificationEstPct: 0.9,
    currency: 'USD',
    wrappers: ['CTO (IBKR / Trade Republic)', 'ISA (UK)'],
    indexTracked: 'MSCI USA Islamic',
    standard: 'MSCI Islamic',
    notes: 'Exposition 100 % États-Unis conforme MSCI Islamic, domicile Irlande.',
  },
  {
    ticker: 'ISDE',
    yahooTicker: 'ISDE.L',
    isin: 'IE00B27YCP72',
    name: 'iShares MSCI EM Islamic UCITS ETF (DIST)',
    issuer: 'BlackRock iShares',
    distribution: 'DIST',
    replication: 'Physique',
    domicile: 'IE',
    usWhtPct: 15,
    terPct: 0.35,
    purificationEstPct: 1.4,
    currency: 'USD',
    wrappers: ['CTO (IBKR / Trade Republic)', 'ISA (UK)'],
    indexTracked: 'MSCI Emerging Markets Islamic',
    standard: 'MSCI Islamic',
    notes: 'Marchés émergents (Taïwan, Inde, Arabie Saoudite, Corée) conformes.',
  },
  {
    ticker: 'IGDA',
    yahooTicker: 'IGDA.L',
    isin: 'IE000UOXRAM8',
    name: 'Invesco Dow Jones Islamic Global Developed Markets (ACC)',
    issuer: 'Invesco',
    distribution: 'ACC',
    replication: 'Physique',
    domicile: 'IE',
    usWhtPct: 15,
    terPct: 0.40,
    purificationEstPct: 0.7,
    currency: 'USD',
    wrappers: ['CTO (IBKR)', 'ISA (UK)'],
    indexTracked: 'Dow Jones Islamic Market Developed',
    standard: 'DJIM',
    notes: 'Alternative capitalisante à HIWS suivant l’indice Dow Jones Islamic.',
  },
  {
    ticker: 'HLAL',
    yahooTicker: 'HLAL',
    isin: 'US53656F6566',
    name: 'Wahed FTSE USA Shariah ETF',
    issuer: 'Wahed',
    distribution: 'DIST',
    replication: 'Physique',
    domicile: 'US',
    usWhtPct: 15,
    terPct: 0.50,
    purificationEstPct: 0.8,
    currency: 'USD',
    wrappers: ['CTO US / IBKR (si éligible)'],
    indexTracked: 'FTSE USA Shariah',
    standard: 'FTSE Shariah',
    notes: 'ETF américain Wahed. Pour résidents UE, privilégier HIWS/ISUS (UCITS).',
  },
  {
    ticker: 'SPUS',
    yahooTicker: 'SPUS',
    isin: 'US8863648015',
    name: 'SP Funds S&P 500 Sharia Industry Exclusions ETF',
    issuer: 'SP Funds',
    distribution: 'DIST',
    replication: 'Physique',
    domicile: 'US',
    usWhtPct: 15,
    terPct: 0.45,
    purificationEstPct: 0.6,
    currency: 'USD',
    wrappers: ['CTO US / IBKR (si éligible)'],
    indexTracked: 'S&P 500 Shariah',
    standard: 'AAOIFI / S&P',
    notes: 'Réplique le S&P 500 filtré Charia (forte pondération Tech/Santé).',
  },
  {
    ticker: 'UMMA',
    yahooTicker: 'UMMA',
    isin: 'US53656F2680',
    name: 'Wahed Dow Jones Islamic World ETF',
    issuer: 'Wahed',
    distribution: 'DIST',
    replication: 'Physique',
    domicile: 'US',
    usWhtPct: 15,
    terPct: 0.65,
    purificationEstPct: 1.0,
    currency: 'USD',
    wrappers: ['CTO US / IBKR (si éligible)'],
    indexTracked: 'DJIM International',
    standard: 'DJIM',
    notes: 'Actions internationales hors États-Unis conformes Charia.',
  },
  {
    ticker: 'GOLD.PA',
    yahooTicker: 'GOLD.PA',
    isin: 'FR0013416716',
    name: 'Amundi Physical Gold ETC',
    issuer: 'Amundi',
    distribution: 'ACC',
    replication: 'Physique',
    domicile: 'FR',
    usWhtPct: 0,
    terPct: 0.12,
    purificationEstPct: 0,
    currency: 'EUR',
    wrappers: ['CTO (IBKR / Trade Republic / Bourse Direct)'],
    indexTracked: 'Or Physique (LBMA)',
    standard: 'AAOIFI Or',
    notes: 'Adossé à 100 % à de l’or physique alloué en coffre. 0 % de purification.',
  },
  {
    ticker: 'SPSK',
    yahooTicker: 'SPSK',
    isin: 'US8863647025',
    name: 'SP Funds Dow Jones Global Sukuk ETF',
    issuer: 'SP Funds',
    distribution: 'DIST',
    replication: 'Physique',
    domicile: 'US',
    usWhtPct: 0,
    terPct: 0.55,
    purificationEstPct: 0,
    currency: 'USD',
    wrappers: ['CTO US / IBKR'],
    indexTracked: 'Dow Jones Sukuk',
    standard: 'AAOIFI Sukuk',
    notes: 'Alternative conforme aux obligations conventionnelles (certificats Sukuk).',
  },
];

const PROHIBITED_SECTOR_REGEX = /bank|financial services|insurance|alcohol|gambling|casino|tobacco|defense|aerospace|weapon|adult/i;

export async function screenTicker(
  rawTicker: string,
  standard: ShariahStandard,
  thresholds: { maxDebt: number; maxCash: number; maxHaramRev: number }
): Promise<ShariahScreenResult> {
  const clean = rawTicker.trim().toUpperCase();
  const now = new Date().toISOString();

  // 1. Check curated catalog first (e.g. HIWS matches HIWS.L)
  const catalogMatch = HALAL_ETF_CATALOG.find(
    (item) =>
      item.ticker.toUpperCase() === clean ||
      item.yahooTicker.toUpperCase() === clean ||
      item.isin.toUpperCase() === clean
  );

  if (catalogMatch) {
    return {
      ticker: catalogMatch.ticker,
      name: catalogMatch.name,
      status: 'compliant',
      standard,
      credibility: 'Vérifié Catalogue',
      sector: `ETF / Actif (${catalogMatch.standard})`,
      prohibitedSectorHit: false,
      debtRatioPct: 0,
      cashRatioPct: 0,
      haramRevPct: catalogMatch.purificationEstPct,
      thresholds,
      purificationEstPct: catalogMatch.purificationEstPct,
      updatedAt: now,
      notes: catalogMatch.notes,
    };
  }

  // 2. Check 24h cache
  const cached = queryOne<{ payload_json: string; updated_at: string }>(
    'SELECT payload_json, updated_at FROM shariah_cache WHERE ticker = ?',
    [clean]
  );
  if (cached) {
    const ageHours = (Date.now() - new Date(cached.updated_at).getTime()) / 3600000;
    if (ageHours < 24) {
      return JSON.parse(cached.payload_json) as ShariahScreenResult;
    }
  }

  // 3. Fetch live fundamentals from Yahoo Finance
  const fund = await fetchYahooFundamentals(clean);
  if (!fund.available || !fund.marketCap || fund.marketCap <= 0) {
    return {
      ticker: clean,
      name: fund.name || clean,
      status: 'unknown',
      standard,
      credibility: 'À vérifier manuellement',
      sector: fund.sector || 'Non disponible',
      prohibitedSectorHit: false,
      debtRatioPct: null,
      cashRatioPct: null,
      haramRevPct: null,
      thresholds,
      purificationEstPct: 1.5,
      updatedAt: now,
      notes:
        'Données fondamentales Yahoo indisponibles pour ce ticker. Vérifiez le bilan annuel (dette / cash / activité) avant investissement.',
    };
  }

  const sectorStr = `${fund.sector || ''} ${fund.industry || ''}`.trim();
  const prohibitedSectorHit = PROHIBITED_SECTOR_REGEX.test(sectorStr);
  const debtRatioPct =
    typeof fund.totalDebt === 'number' ? Number(((fund.totalDebt / fund.marketCap) * 100).toFixed(2)) : null;
  const cashRatioPct =
    typeof fund.totalCash === 'number' ? Number(((fund.totalCash / fund.marketCap) * 100).toFixed(2)) : null;

  let status: ShariahScreenResult['status'] = 'compliant';
  if (prohibitedSectorHit) {
    status = 'non_compliant';
  } else if (
    (debtRatioPct !== null && debtRatioPct > thresholds.maxDebt) ||
    (cashRatioPct !== null && cashRatioPct > thresholds.maxCash)
  ) {
    status = 'non_compliant';
  } else if (debtRatioPct === null || cashRatioPct === null) {
    status = 'doubtful';
  }

  const result: ShariahScreenResult = {
    ticker: clean,
    name: fund.name || clean,
    status,
    standard,
    credibility: 'Live Fondamentaux',
    sector: sectorStr || 'Non précisé',
    prohibitedSectorHit,
    debtRatioPct,
    cashRatioPct,
    haramRevPct: prohibitedSectorHit ? 100 : 0,
    thresholds,
    purificationEstPct: status === 'compliant' ? 1.0 : 0,
    updatedAt: now,
    notes: prohibitedSectorHit
      ? `Secteur exclu détecté (${sectorStr}).`
      : status === 'compliant'
        ? `Ratios conformes aux seuils ${standard} (${thresholds.maxDebt}% dette / ${thresholds.maxCash}% cash).`
        : `Un ou plusieurs ratios dépassent les seuils ${standard}.`,
  };

  execute('INSERT OR REPLACE INTO shariah_cache (ticker, payload_json, updated_at) VALUES (?, ?, ?)', [
    clean,
    JSON.stringify(result),
    now,
  ]);

  return result;
}

export function computeZakatReport(
  accounts: Account[],
  assets: Asset[],
  settings: AppSettings,
  metalPrices: { goldEurPerGram: number; silverEurPerGram: number; source: string }
) {
  const nisabEur =
    settings.zakat_nisab_basis === 'silver'
      ? Number((595 * metalPrices.silverEurPerGram).toFixed(2))
      : Number((85 * metalPrices.goldEurPerGram).toFixed(2));

  const breakdown: { label: string; category: string; rawEur: number; weightPct: number; zakatableEur: number }[] = [];
  let totalZakatable = 0;
  let liabilitiesEur = 0;

  for (const acc of accounts) {
    if (acc.is_liability) {
      liabilitiesEur += acc.balance;
      continue;
    }
    if (acc.category === 'real_estate') {
      breakdown.push({
        label: acc.name,
        category: 'Immobilier (résidence exclue)',
        rawEur: acc.balance,
        weightPct: 0,
        zakatableEur: 0,
      });
      continue;
    }

    const isEquity = ['pea', 'cto', 'assurance_vie', 'startup'].includes(acc.category);
    const weightPct = isEquity && settings.zakat_equity_method === 'net_assets_30' ? 30 : 100;
    const zakatableEur = Number(((acc.balance * weightPct) / 100).toFixed(2));
    totalZakatable += zakatableEur;

    breakdown.push({
      label: acc.name,
      category: acc.category,
      rawEur: acc.balance,
      weightPct,
      zakatableEur,
    });
  }

  void assets;
  const netZakatable = Math.max(0, Number((totalZakatable - liabilitiesEur).toFixed(2)));
  const eligible = netZakatable >= nisabEur;
  const zakatDueEur = eligible ? Number((netZakatable * 0.025).toFixed(2)) : 0;

  return {
    nisabBasis: settings.zakat_nisab_basis,
    equityMethod: settings.zakat_equity_method,
    nisabEur,
    goldEurPerGram: metalPrices.goldEurPerGram,
    silverEurPerGram: metalPrices.silverEurPerGram,
    priceSource: metalPrices.source,
    grossZakatableEur: Number(totalZakatable.toFixed(2)),
    liabilitiesEur: Number(liabilitiesEur.toFixed(2)),
    netZakatableEur: netZakatable,
    eligible,
    zakatDueEur,
    breakdown,
  };
}

export function computePurificationReport(assets: Asset[], logs: PurificationLog[]) {
  const items = assets
    .filter((a) => a.category !== 'loan' && a.annual_dividend_yield > 0)
    .map((a) => {
      const valueEur = a.quantity * a.price_eur;
      const annualDivEur = valueEur * (a.annual_dividend_yield / 100);
      const catMatch = HALAL_ETF_CATALOG.find(
        (c) =>
          (a.ticker && c.ticker.toUpperCase() === a.ticker.toUpperCase()) ||
          (a.ticker && c.yahooTicker.toUpperCase() === a.ticker.toUpperCase())
      );
      const purifPct = catMatch ? catMatch.purificationEstPct : a.category === 'metals' ? 0 : 1.5;
      const annualPurificationEur = Number(((annualDivEur * purifPct) / 100).toFixed(2));
      return {
        assetId: a.id,
        name: a.name,
        ticker: a.ticker,
        annualDivEur: Number(annualDivEur.toFixed(2)),
        purifPct,
        annualPurificationEur,
      };
    });

  const totalAnnualPurificationEur = Number(items.reduce((s, i) => s + i.annualPurificationEur, 0).toFixed(2));
  const currentYear = new Date().toISOString().slice(0, 4);
  const donatedThisYearEur = Number(
    logs
      .filter((l) => l.date.startsWith(currentYear))
      .reduce((s, l) => s + l.amount_eur, 0)
      .toFixed(2)
  );
  const remainingEur = Math.max(0, Number((totalAnnualPurificationEur - donatedThisYearEur).toFixed(2)));

  return {
    totalAnnualPurificationEur,
    donatedThisYearEur,
    remainingEur,
    items,
    logs,
  };
}
