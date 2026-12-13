import crypto from 'node:crypto';
import { queryAll } from './db.ts';
import type { CategorizationRule, TransactionType } from '../shared/types.ts';

export interface ParsedCsvTransaction {
  date: string;
  label: string;
  merchant: string;
  amount: number;
  type: TransactionType;
  category: string;
  external_hash: string;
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
  // YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    return s.slice(0, 10);
  }
  // DD/MM/YYYY or DD-MM-YYYY
  const fr = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  if (fr) {
    const day = fr[1].padStart(2, '0');
    const month = fr[2].padStart(2, '0');
    const year = fr[3].length === 2 ? `20${fr[3]}` : fr[3];
    return `${year}-${month}-${day}`;
  }
  return null;
}

function parseFrenchAmount(raw: string): number {
  const cleaned = raw
    .replace(/\s+/g, '')
    .replace(/€/g, '')
    .replace(/EUR/gi, '')
    .replace(/"/g, '')
    .trim();
  if (!cleaned) return 0;

  // Handle French format 1.234,56 or 1234,56 vs US 1,234.56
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
    if (upper.includes('VIREMENT') || upper.includes('VIR ')) {
      return { category: 'Virements', type: 'inflow' };
    }
    if (upper.includes('DIVIDEND') || upper.includes('INTERET')) {
      return { category: 'Dividendes', type: 'inflow' };
    }
    return { category: 'Revenus', type: 'inflow' };
  }

  if (upper.includes('VIREMENT') || upper.includes('VIR ')) {
    return { category: 'Virements', type: 'outflow' };
  }
  return { category: 'Besoins essentiels', type: 'outflow' };
}

export function parseBankCsv(csvText: string): ParsedCsvTransaction[] {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) return [];

  // Detect delimiter from header line
  const headerLine = lines[0];
  const semiCount = (headerLine.match(/;/g) || []).length;
  const commaCount = (headerLine.match(/,/g) || []).length;
  const tabCount = (headerLine.match(/\t/g) || []).length;
  const delimiter = tabCount > semiCount && tabCount > commaCount ? '\t' : semiCount >= commaCount ? ';' : ',';

  const headers = splitCsvLine(headerLine, delimiter).map((h) => h.toLowerCase());
  const dateIdx = headers.findIndex((h) => /date|op[ée]ration|started/.test(h));
  const labelIdx = headers.findIndex((h) => /libell|label|description|motif|nom|merchant/.test(h));
  const amountIdx = headers.findIndex((h) => /montant|amount|valeur|somme/.test(h));
  const debitIdx = headers.findIndex((h) => /d[ée]bit/.test(h));
  const creditIdx = headers.findIndex((h) => /cr[ée]dit/.test(h));

  const rules = queryAll<CategorizationRule>('SELECT * FROM categorization_rules');
  const parsed: ParsedCsvTransaction[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], delimiter);
    if (cols.length < 2) continue;

    const rawDate = dateIdx >= 0 ? cols[dateIdx] : cols[0];
    const date = normalizeDate(rawDate || '');
    if (!date) continue;

    const label = (labelIdx >= 0 ? cols[labelIdx] : cols[1])?.replace(/^"|"$/g, '').trim() || 'Opération importée';

    let amount = 0;
    if (amountIdx >= 0) {
      amount = parseFrenchAmount(cols[amountIdx] || '0');
    } else if (debitIdx >= 0 || creditIdx >= 0) {
      const debit = debitIdx >= 0 ? Math.abs(parseFrenchAmount(cols[debitIdx] || '0')) : 0;
      const credit = creditIdx >= 0 ? Math.abs(parseFrenchAmount(cols[creditIdx] || '0')) : 0;
      amount = credit - debit;
    }

    if (amount === 0) continue;

    const { category, type } = categorizeByRules(label, amount, rules);
    const hash = crypto
      .createHash('sha256')
      .update(`${date}|${amount.toFixed(2)}|${label}`)
      .digest('hex')
      .slice(0, 24);

    parsed.push({
      date,
      label,
      merchant: label.split(/\s+/).slice(0, 3).join(' '),
      amount: Number(amount.toFixed(2)),
      type,
      category,
      external_hash: hash,
    });
  }

  return parsed;
}
