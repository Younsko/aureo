import crypto from 'node:crypto';
import type { OrderSide } from '../../shared/types.ts';

export interface IbkrParsedPosition {
  symbol: string;
  isin: string | null;
  description: string;
  currency: string;
  quantity: number;
  costBasisPrice: number;
  markPrice: number;
  fifoPnlUnrealized: number;
}

export interface IbkrParsedCash {
  currency: string;
  endingCash: number;
}

export interface IbkrParsedTrade {
  date: string;
  symbol: string;
  description: string;
  side: OrderSide;
  quantity: number;
  price: number;
  fees: number;
  currency: string;
  externalHash: string;
}

export interface IbkrFlexParsedStatement {
  positions: IbkrParsedPosition[];
  cashBalances: IbkrParsedCash[];
  trades: IbkrParsedTrade[];
  dividends: {
    date: string;
    symbol: string;
    description: string;
    amount: number;
    currency: string;
    externalHash: string;
  }[];
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function parseAttributes(attrText: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([A-Za-z0-9_:-]+)\s*=\s*"([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(attrText)) !== null) {
    attrs[m[1]] = decodeXmlEntities(m[2]);
  }
  return attrs;
}

function normalizeIbkrDate(raw: string): string {
  const trimmed = (raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  if (/^\d{8}/.test(trimmed)) return `${trimmed.slice(0, 4)}-${trimmed.slice(4, 6)}-${trimmed.slice(6, 8)}`;
  return new Date().toISOString().slice(0, 10);
}

/**
 * Parses an IBKR Flex Web Service XML statement (OpenPosition, CashReportCurrency, Trade, CashTransaction).
 */
export function parseIbkrFlexXml(xml: string): IbkrFlexParsedStatement {
  const positions: IbkrParsedPosition[] = [];
  const cashBalances: IbkrParsedCash[] = [];
  const trades: IbkrParsedTrade[] = [];
  const dividends: IbkrFlexParsedStatement['dividends'] = [];

  const tagRe = /<(OpenPosition|CashReportCurrency|Trade|CashTransaction)\b([^>]*?)\/?>/g;
  let match: RegExpExecArray | null;

  while ((match = tagRe.exec(xml)) !== null) {
    const tag = match[1];
    const attrs = parseAttributes(match[2]);

    if (tag === 'OpenPosition') {
      const symbol = (attrs.symbol || '').trim();
      const qty = Number(attrs.position || attrs.quantity || 0);
      if (!symbol || !Number.isFinite(qty) || qty === 0) continue;
      // Only take Summary or un-specified levelOfDetail to avoid duplicate lots
      if (attrs.levelOfDetail && attrs.levelOfDetail.toUpperCase() === 'LOT') continue;

      const markPrice = Number(attrs.markPrice || attrs.closePrice || 0);
      const costPrice = Number(attrs.costBasisPrice || attrs.openPrice || 0);
      positions.push({
        symbol,
        isin: attrs.isin ? attrs.isin.trim().toUpperCase() : null,
        description: (attrs.description || symbol).trim(),
        currency: (attrs.currency || 'USD').toUpperCase(),
        quantity: Math.abs(qty),
        costBasisPrice: Number.isFinite(costPrice) ? costPrice : 0,
        markPrice: Number.isFinite(markPrice) && markPrice > 0 ? markPrice : costPrice,
        fifoPnlUnrealized: Number(attrs.fifoPnlUnrealized || 0) || 0,
      });
    } else if (tag === 'CashReportCurrency') {
      const ccy = (attrs.currency || '').toUpperCase();
      if (!ccy || ccy === 'BASE_SUMMARY') continue;
      const endingCash = Number(attrs.endingCash || attrs.endingSettledCash || 0);
      if (Number.isFinite(endingCash) && Math.abs(endingCash) > 0.01) {
        cashBalances.push({ currency: ccy, endingCash });
      }
    } else if (tag === 'Trade') {
      if (attrs.levelOfDetail && attrs.levelOfDetail.toUpperCase() === 'ORDER') continue;
      const symbol = (attrs.symbol || '').trim();
      const qty = Math.abs(Number(attrs.quantity || 0));
      const price = Number(attrs.tradePrice || attrs.price || 0);
      if (!symbol || !Number.isFinite(qty) || qty === 0) continue;
      const buySell = (attrs.buySell || 'BUY').toUpperCase();
      const side: OrderSide = buySell.startsWith('SELL') ? 'SELL' : 'BUY';
      const date = normalizeIbkrDate(attrs.tradeDate || attrs.dateTime || '');
      const fees = Math.abs(Number(attrs.ibCommission || attrs.commission || 0)) || 0;
      const currency = (attrs.currency || 'USD').toUpperCase();
      const tradeId = attrs.tradeID || attrs.ibExecID || `${date}|${symbol}|${side}|${qty}|${price}`;
      const externalHash = crypto.createHash('sha1').update(`ibkr-trade:${tradeId}`).digest('hex');

      trades.push({
        date,
        symbol,
        description: (attrs.description || symbol).trim(),
        side,
        quantity: qty,
        price,
        fees,
        currency,
        externalHash,
      });
    } else if (tag === 'CashTransaction') {
      const txType = (attrs.type || '').toLowerCase();
      if (!txType.includes('dividend')) continue;
      const amount = Number(attrs.amount || 0);
      if (!Number.isFinite(amount) || amount === 0) continue;
      const symbol = (attrs.symbol || '').trim();
      const date = normalizeIbkrDate(attrs.dateTime || attrs.settleDate || attrs.reportDate || '');
      const currency = (attrs.currency || 'USD').toUpperCase();
      const externalHash = crypto
        .createHash('sha1')
        .update(`ibkr-div:${attrs.transactionID || `${date}|${symbol}|${amount}`}`)
        .digest('hex');

      dividends.push({
        date,
        symbol,
        description: (attrs.description || `Dividende ${symbol}`).trim(),
        amount,
        currency,
        externalHash,
      });
    }
  }

  return { positions, cashBalances, trades, dividends };
}

function extractXmlTagText(xml: string, tag: string): string | null {
  const m = new RegExp(`<${tag}>([^<]+)</${tag}>`, 'i').exec(xml);
  return m ? decodeXmlEntities(m[1].trim()) : null;
}

/**
 * Fetches a live statement from the official IBKR Flex Web Service v3 API.
 */
export async function fetchIbkrFlexStatement(token: string, queryId: string): Promise<string> {
  const cleanToken = token.trim();
  const cleanQuery = queryId.trim();
  if (!cleanToken || !cleanQuery) {
    throw new Error('Flex Token et Query ID IBKR requis.');
  }

  const sendUrl = `https://ndcdyn.interactivebrokers.com/AccountManagement/FlexWebService/SendRequest?t=${encodeURIComponent(cleanToken)}&q=${encodeURIComponent(cleanQuery)}&v=3`;
  const sendRes = await fetch(sendUrl, {
    headers: { 'User-Agent': 'Aureo-Wealth/2.0' },
    signal: AbortSignal.timeout(12000),
  });
  const sendXml = await sendRes.text();
  const status = extractXmlTagText(sendXml, 'Status');
  if (status !== 'Success') {
    const errMsg = extractXmlTagText(sendXml, 'ErrorMessage') || 'Erreur SendRequest IBKR Flex';
    throw new Error(`IBKR Flex : ${errMsg}`);
  }

  const refCode = extractXmlTagText(sendXml, 'ReferenceCode');
  const baseUrl =
    extractXmlTagText(sendXml, 'Url') ||
    'https://ndcdyn.interactivebrokers.com/AccountManagement/FlexWebService/GetStatement';
  if (!refCode) {
    throw new Error('IBKR Flex : ReferenceCode manquant.');
  }

  // IBKR often takes 1-3 seconds to assemble the XML statement
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, 2000));
    }
    const stmtUrl = `${baseUrl}?t=${encodeURIComponent(cleanToken)}&q=${encodeURIComponent(refCode)}&v=3`;
    const stmtRes = await fetch(stmtUrl, {
      headers: { 'User-Agent': 'Aureo-Wealth/2.0' },
      signal: AbortSignal.timeout(15000),
    });
    const stmtXml = await stmtRes.text();
    if (stmtXml.includes('<FlexQueryResponse')) {
      return stmtXml;
    }
    const errCode = extractXmlTagText(stmtXml, 'ErrorCode');
    if (errCode === '1019') {
      // Statement generation in progress
      continue;
    }
    const errMsg = extractXmlTagText(stmtXml, 'ErrorMessage');
    if (errMsg) throw new Error(`IBKR Flex : ${errMsg}`);
  }

  throw new Error('IBKR Flex : délai de génération dépassé, réessayez dans quelques secondes.');
}
