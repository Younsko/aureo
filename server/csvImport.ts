import crypto from 'node:crypto';
import { queryAll } from './db.ts';
import type { CategorizationRule, TransactionType } from '../shared/types.ts';

export interface ParsedCsvTransaction {
  date: string;
  label: string;
  merchant: string;
  amount: number;
  currency: string;
  type: TransactionType;
  category: string;
  external_hash: string;
}

export interface ParsedPositionItem {
  ticker: string;
  name: string;
  quantity: number;
  buy_price: number;
  current_price: number;
  currency: string;
  isin: string | null;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeDate(raw: string): string | null {
  const s = raw.trim().replace(/^"|"$/g, '');
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    return s.slice(0, 10);
  }
  const fr = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  if (fr) {
    const day = fr[1].padStart(2, '0');
    const month = fr[2].padStart(2, '0');
    const year = fr[3].length === 2 ? `20${fr[3]}` : fr[3];
    return `${year}-${month}-${day}`;
  }
  return null;
}

function parseNumber(raw: string): number {
  const cleaned = raw
    .replace(/\s+/g, '')
    .replace(/€/g, '')
    .replace(/EUR|USD|GBP|CHF/gi, '')
    .replace(/"/g, '')
    .trim();
  if (!cleaned) return 0;

  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      return Number(cleaned.replace(/\./g, '').replace(',', '.')) || 0;
    }
    return Number(cleaned.replace(/,/g, '')) || 0;
  }
  if (cleaned.includes(',')) {
    return Number(cleaned.replace(',', '.')) || 0;
  }
  return Number(cleaned) || 0;
}

export function categorizeByRules(
  label: string,
  amount: number,
  rules: CategorizationRule[]
): { category: string; type: TransactionType } {
  const upper = label.toUpperCase();
  const sorted = [...rules].sort((a, b) => b.priority - a.priority);

  for (const rule of sorted) {
    if (upper.includes(rule.keyword.toUpperCase())) {
      const resolvedType: TransactionType =
        amount > 0 && rule.type === 'outflow' ? 'inflow' : rule.type;
      return { category: rule.category, type: resolvedType };
    }
  }

  if (amount >= 0) {
    if (upper.includes('VIREMENT') || upper.includes('TRANSFER') || upper.includes('TOP-UP')) {
      return { category: 'Virements', type: 'inflow' };
    }
    if (upper.includes('DIVIDEND') || upper.includes('INTERET') || upper.includes('INTEREST')) {
      return { category: 'Dividendes', type: 'inflow' };
    }
    return { category: 'Revenus', type: 'inflow' };
  }

  if (upper.includes('VIREMENT') || upper.includes('TRANSFER')) {
    return { category: 'Virements', type: 'outflow' };
  }
  return { category: 'Besoins essentiels', type: 'outflow' };
}

/**
 * Parses bank & broker CSV statements:
 * - Revolut (`Type, Product, Started Date, Completed Date, Description, Amount, Fee, Currency, State, Balance`)
 * - Trade Republic (`Date;Type;Description;Montant` / `Date,Description,Amount`)
 * - BoursoBank / Fortuneo / N26 / Wise / Generic French `;` or `,` CSVs
 */
export function parseBankCsv(csvText: string): ParsedCsvTransaction[] {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) return [];

  const headerLine = lines[0];
  const semiCount = (headerLine.match(/;/g) || []).length;
  const commaCount = (headerLine.match(/,/g) || []).length;
  const tabCount = (headerLine.match(/\t/g) || []).length;
  const delimiter = tabCount > semiCount && tabCount > commaCount ? '\t' : semiCount >= commaCount ? ';' : ',';

  const headers = splitCsvLine(headerLine, delimiter).map((h) => h.toLowerCase());
  const dateIdx = headers.findIndex((h) => /completed date|started date|date|op[ée]ration|trade date/.test(h));
  const labelIdx = headers.findIndex((h) => /description|libell|label|motif|nom|merchant|title/.test(h));
  const amountIdx = headers.findIndex((h) => /^amount$|montant|valeur|somme|net/.test(h));
  const feeIdx = headers.findIndex((h) => /^fee$|frais/.test(h));
  const debitIdx = headers.findIndex((h) => /d[ée]bit/.test(h));
  const creditIdx = headers.findIndex((h) => /cr[ée]dit/.test(h));
  const currencyIdx = headers.findIndex((h) => /currency|devise/.test(h));
  const stateIdx = headers.findIndex((h) => /^state$|statut/.test(h));

  const rules = queryAll<CategorizationRule>('SELECT * FROM categorization_rules');
  const parsed: ParsedCsvTransaction[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], delimiter);
    if (cols.length < 2) continue;

    // Skip reverted/failed Revolut rows
    if (stateIdx >= 0) {
      const st = (cols[stateIdx] || '').toUpperCase();
      if (st && st !== 'COMPLETED' && st !== 'EXECUTED' && st !== 'SETTLED') continue;
    }

    const rawDate = dateIdx >= 0 ? cols[dateIdx] : cols[0];
    const date = normalizeDate(rawDate || '');
    if (!date) continue;

    const label =
      (labelIdx >= 0 ? cols[labelIdx] : cols[1])?.replace(/^"|"$/g, '').trim() || 'Opération importée';

    let amount = 0;
    if (amountIdx >= 0) {
      amount = parseNumber(cols[amountIdx] || '0');
      if (feeIdx >= 0) {
        const fee = Math.abs(parseNumber(cols[feeIdx] || '0'));
        if (fee > 0) amount -= fee;
      }
    } else if (debitIdx >= 0 || creditIdx >= 0) {
      const debit = debitIdx >= 0 ? Math.abs(parseNumber(cols[debitIdx] || '0')) : 0;
      const credit = creditIdx >= 0 ? Math.abs(parseNumber(cols[creditIdx] || '0')) : 0;
      amount = credit - debit;
    }

    if (amount === 0) continue;

    const currency = (currencyIdx >= 0 ? cols[currencyIdx] : 'EUR')?.toUpperCase() || 'EUR';
    const { category, type } = categorizeByRules(label, amount, rules);
    const hash = crypto
      .createHash('sha256')
      .update(`${date}|${amount.toFixed(2)}|${currency}|${label}`)
      .digest('hex')
      .slice(0, 24);

    parsed.push({
      date,
      label,
      merchant: label.split(/\s+/).slice(0, 3).join(' '),
      amount: Number(amount.toFixed(2)),
      currency,
      type,
      category,
      external_hash: hash,
    });
  }

  return parsed;
}

export function parseOfxTransactions(ofxText: string): ParsedCsvTransaction[] {
  const rules = queryAll<CategorizationRule>('SELECT * FROM categorization_rules');
  const blocks = ofxText.split(/<STMTTRN>/i).slice(1);
  const parsed: ParsedCsvTransaction[] = [];

  for (const block of blocks) {
    const dtMatch = block.match(/<DTPOSTED>(\d{8})/i);
    const amtMatch = block.match(/<TRNAMT>([-+]?\d+(?:[.,]\d+)?)/i);
    const nameMatch = block.match(/<NAME>([^\r\n<]+)/i) || block.match(/<MEMO>([^\r\n<]+)/i);
    if (!dtMatch || !amtMatch) continue;

    const rawDt = dtMatch[1];
    const date = `${rawDt.slice(0, 4)}-${rawDt.slice(4, 6)}-${rawDt.slice(6, 8)}`;
    const amount = parseNumber(amtMatch[1]);
    if (amount === 0) continue;

    const label = (nameMatch?.[1] || 'Opération OFX').trim();
    const { category, type } = categorizeByRules(label, amount, rules);
    const hash = crypto
      .createHash('sha256')
      .update(`${date}|${amount.toFixed(2)}|OFX|${label}`)
      .digest('hex')
      .slice(0, 24);

    parsed.push({
      date,
      label,
      merchant: label.split(/\s+/).slice(0, 3).join(' '),
      amount: Number(amount.toFixed(2)),
      currency: 'EUR',
      type,
      category,
      external_hash: hash,
    });
  }
  return parsed;
}

export function parseBankStatement(rawText: string): ParsedCsvTransaction[] {
  if (/<OFX>|<STMTTRN>/i.test(rawText)) {
    return parseOfxTransactions(rawText);
  }
  return parseBankCsv(rawText);
}

/**
 * Parses Broker Open Positions CSV:
 * 1. Interactive Brokers (IBKR) Activity Statement CSV (`Open Positions,Data,Summary,Stocks,USD,AAPL,10,1,180.5,...`)
 * 2. Generic / Trade Republic / Degiro Positions CSV (`Ticker/Symbol, Name, Quantity, BuyPrice, CurrentPrice, Currency, ISIN`)
 */
export function parseBrokerPositionsCsv(csvText: string): ParsedPositionItem[] {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return [];
  const positions: ParsedPositionItem[] = [];

  // Check if IBKR Activity Statement format
  const ibkrHeaderLine = lines.find((l) => /^Open Positions,Header,/i.test(l));
  if (ibkrHeaderLine) {
    const headers = splitCsvLine(ibkrHeaderLine, ',').map((h) => h.toLowerCase());
    const discIdx = headers.indexOf('datadiscriminator');
    const symIdx = headers.indexOf('symbol');
    const ccyIdx = headers.indexOf('currency');
    const qtyIdx = headers.indexOf('quantity');
    const costIdx = headers.indexOf('cost price');
    const closeIdx = headers.indexOf('close price');

    for (const line of lines) {
      if (!/^Open Positions,Data,/i.test(line)) continue;
      const cols = splitCsvLine(line, ',');
      if (discIdx >= 0 && cols[discIdx] && cols[discIdx].toLowerCase() !== 'summary') continue;
      const ticker = cols[symIdx] || '';
      const qty = parseNumber(cols[qtyIdx] || '0');
      if (!ticker || qty === 0) continue;

      const buyPrice = costIdx >= 0 ? parseNumber(cols[costIdx] || '0') : 0;
      const currPrice = closeIdx >= 0 ? parseNumber(cols[closeIdx] || '0') : buyPrice;
      const currency = (ccyIdx >= 0 ? cols[ccyIdx] : 'USD').toUpperCase();

      positions.push({
        ticker,
        name: ticker,
        quantity: qty,
        buy_price: buyPrice,
        current_price: currPrice || buyPrice,
        currency,
        isin: null,
      });
    }
    return positions;
  }

  // Generic / Trade Republic / Degiro positions CSV
  if (lines.length < 2) return [];
  const headerLine = lines[0];
  const semiCount = (headerLine.match(/;/g) || []).length;
  const commaCount = (headerLine.match(/,/g) || []).length;
  const delimiter = semiCount >= commaCount ? ';' : ',';
  const headers = splitCsvLine(headerLine, delimiter).map((h) => h.toLowerCase());

  const tickerIdx = headers.findIndex((h) => /ticker|symbol|symbole|code/.test(h));
  const nameIdx = headers.findIndex((h) => /name|nom|titre|instrument|asset|produit/.test(h));
  const qtyIdx = headers.findIndex((h) => /qty|quant|shares|parts|nombre/.test(h));
  const buyIdx = headers.findIndex((h) => /buy|pru|cost|prix.*achat|avg/.test(h));
  const currIdx = headers.findIndex((h) => /current|price|cours|last|valeur/.test(h) && !/buy|cost|achat/.test(h));
  const ccyIdx = headers.findIndex((h) => /currency|devise|ccy/.test(h));
  const isinIdx = headers.findIndex((h) => /isin/.test(h));

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], delimiter);
    const ticker = (tickerIdx >= 0 ? cols[tickerIdx] : cols[0])?.trim() || '';
    const name = (nameIdx >= 0 ? cols[nameIdx] : ticker)?.trim() || ticker;
    const qty = parseNumber((qtyIdx >= 0 ? cols[qtyIdx] : cols[1]) || '0');
    if ((!ticker && !name) || qty === 0) continue;

    const buyPrice = buyIdx >= 0 ? parseNumber(cols[buyIdx] || '0') : 0;
    const currentPrice = currIdx >= 0 ? parseNumber(cols[currIdx] || '0') : buyPrice;
    const currency = (ccyIdx >= 0 ? cols[ccyIdx] : 'EUR')?.toUpperCase() || 'EUR';
    const isin = isinIdx >= 0 ? cols[isinIdx]?.trim() || null : null;

    positions.push({
      ticker: ticker.toUpperCase(),
      name,
      quantity: qty,
      buy_price: buyPrice,
      current_price: currentPrice || buyPrice,
      currency,
      isin,
    });
  }

  return positions;
}
