import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDb = path.join(os.tmpdir(), `aureo-test-${Date.now()}.sqlite`);
process.env.AUREO_DB_PATH = tmpDb;

const { initDatabase } = await import('../db.ts');
await initDatabase();
const { createApp } = await import('../index.ts');
const { parseBankCsv, parseBankStatement, parseBrokerPositionsCsv } = await import('../csvImport.ts');
const { parseIbkrFlexXml } = await import('../connectors/ibkrFlex.ts');
const { signBinanceQuery, signKrakenRequest, mapExchangeSymbolToCoinGecko } = await import('../connectors/cryptoExchange.ts');
const { computeXirrPct } = await import('../performance.ts');

test('parseBankCsv parses French & Revolut CSVs accurately', () => {
  const sample = [
    'Date;Libellé;Montant',
    '12/03/2026;CARREFOUR CITY LYON;-45,80',
    '01/03/2026;VIREMENT SALAIRE ENTREPRISE;3 250,00',
    '15/03/2026;TRADE REPUBLIC DCA;-400,00',
  ].join('\n');

  const rows = parseBankCsv(sample);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].date, '2026-03-12');
  assert.equal(rows[0].amount, -45.8);
  assert.equal(rows[0].category, 'Besoins essentiels');
  assert.equal(rows[1].amount, 3250);
  assert.equal(rows[1].category, 'Revenus');
  assert.equal(rows[2].category, 'Investissements');

  const revolutSample = [
    'Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance',
    'CARD_PAYMENT,Current,2026-03-10 12:00:00,2026-03-11 08:00:00,Uber Eats,-24.50,0.00,EUR,COMPLETED,500.00',
    'CARD_PAYMENT,Current,2026-03-11 12:00:00,,Ignored Pending,-99.00,0.00,EUR,PENDING,500.00',
  ].join('\n');
  const revRows = parseBankCsv(revolutSample);
  assert.equal(revRows.length, 1);
  assert.equal(revRows[0].amount, -24.5);
  assert.equal(revRows[0].category, 'Alimentation et Boissons');
});

test('parseBrokerPositionsCsv parses IBKR Open Positions CSV', () => {
  const ibkrCsv = [
    'Open Positions,Header,DataDiscriminator,Asset Category,Currency,Symbol,Quantity,Mult,Cost Price,Cost Basis,Close Price,Value',
    'Open Positions,Data,Summary,Stocks,USD,AAPL,15,1,180.50,2707.50,225.00,3375.00',
    'Open Positions,Data,Summary,Stocks,EUR,VWCE,20,1,112.00,2240.00,130.00,2600.00',
  ].join('\n');
  const positions = parseBrokerPositionsCsv(ibkrCsv);
  assert.equal(positions.length, 2);
  assert.equal(positions[0].ticker, 'AAPL');
  assert.equal(positions[0].quantity, 15);
  assert.equal(positions[0].buy_price, 180.5);
  assert.equal(positions[1].ticker, 'VWCE');
  assert.equal(positions[1].currency, 'EUR');
});

test('API starts completely empty with 0 demo data and supports real account + CSV import', async () => {
  const app = await createApp();
  const server = app.listen(0);
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const base = `http://127.0.0.1:${address.port}`;

  try {
    const dashRes = await fetch(`${base}/api/dashboard?range=1M`);
    assert.equal(dashRes.status, 200);
    const dash = (await dashRes.json()) as {
      grossWorth: number;
      accounts: unknown[];
      topAssets: unknown[];
    };
    assert.equal(dash.grossWorth, 0);
    assert.equal(dash.accounts.length, 0);
    assert.equal(dash.topAssets.length, 0);

    // Create a real Revolut account and import CSV
    const accRes = await fetch(`${base}/api/accounts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Revolut EUR', institution: 'Revolut', category: 'checking', balance: 1500 }),
    });
    assert.equal(accRes.status, 201);
    const acc = (await accRes.json()) as { id: number };

    const csvPayload = 'Date;Libellé;Montant\n05/03/2026;NETFLIX ABONNEMENT;-17,99';
    const imp1 = await fetch(`${base}/api/transactions/import-csv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ account_id: acc.id, csv: csvPayload }),
    });
    const imp1Json = (await imp1.json()) as { inserted: number; skipped: number };
    assert.equal(imp1Json.inserted, 1);

    const imp2 = await fetch(`${base}/api/transactions/import-csv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ account_id: acc.id, csv: csvPayload }),
    });
    const imp2Json = (await imp2.json()) as { inserted: number; skipped: number };
    assert.equal(imp2Json.inserted, 0);
    assert.equal(imp2Json.skipped, 1);

    // Verify OFX statement parsing
    const ofxSample = `<OFX><BANKMSGSRSV1><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20260318<TRNAMT>-62.40<NAME>CARREFOUR MARKET</STMTTRN></BANKMSGSRSV1></OFX>`;
    const ofxRows = parseBankStatement(ofxSample);
    assert.equal(ofxRows.length, 1);
    assert.equal(ofxRows[0].date, '2026-03-18');
    assert.equal(ofxRows[0].amount, -62.4);

    // Verify analytics endpoint (emergency fund, dividends 12m, wealth score, fee impact)
    const anaRes = await fetch(`${base}/api/analytics`);
    assert.equal(anaRes.status, 200);
    const ana = (await anaRes.json()) as {
      upcomingDividends12m: unknown[];
      emergencyFund: { liquidCash: number; monthsCovered: number };
      wealthScore: { total: number };
    };
    assert.equal(ana.upcomingDividends12m.length, 12);
    assert.equal(ana.emergencyFund.liquidCash, 1500);
    assert.ok(ana.wealthScore.total >= 0);

    // Verify default settings (islamic_mode OFF by default, country FR, ui_mode expert, onboarding_done false)
    const setRes = await fetch(`${base}/api/settings`);
    assert.equal(setRes.status, 200);
    const setJson = (await setRes.json()) as {
      islamic_mode: boolean;
      country: string;
      currency: string;
      ui_mode: string;
      onboarding_done: boolean;
    };
    assert.equal(setJson.islamic_mode, false);
    assert.equal(setJson.country, 'FR');
    assert.equal(setJson.currency, 'EUR');
    assert.equal(setJson.ui_mode, 'expert');
    assert.equal(setJson.onboarding_done, false);

    // Update ui_mode and onboarding_done
    const patchSet = await fetch(`${base}/api/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ui_mode: 'simple', onboarding_done: true }),
    });
    assert.equal(patchSet.status, 200);
    const patchedSet = (await patchSet.json()) as { ui_mode: string; onboarding_done: boolean };
    assert.equal(patchedSet.ui_mode, 'simple');
    assert.equal(patchedSet.onboarding_done, true);

    // Verify Islamic Finance catalog & HIWS screening
    const catRes = await fetch(`${base}/api/islamic/catalog`);
    assert.equal(catRes.status, 200);
    const catJson = (await catRes.json()) as { catalog: { ticker: string }[] };
    assert.ok(catJson.catalog.some((c) => c.ticker === 'HIWS'));

    const scrRes = await fetch(`${base}/api/islamic/screen?ticker=HIWS`);
    assert.equal(scrRes.status, 200);
    const scrJson = (await scrRes.json()) as { status: string; credibility: string };
    assert.equal(scrJson.status, 'compliant');
    assert.equal(scrJson.credibility, 'Vérifié Catalogue');

    // Verify Zakat & Purification
    const zakRes = await fetch(`${base}/api/islamic/zakat`);
    assert.equal(zakRes.status, 200);
    const zakJson = (await zakRes.json()) as { nisabEur: number; zakatDueEur: number };
    assert.ok(zakJson.nisabEur > 0);
    assert.ok(zakJson.zakatDueEur >= 0);

    const purPost = await fetch(`${base}/api/islamic/purification`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: '2026-12-13', asset_name: 'HIWS', amount_eur: 25.5, note: 'Sadaqa' }),
    });
    assert.equal(purPost.status, 201);
    const purGet = await fetch(`${base}/api/islamic/purification`);
    const purJson = (await purGet.json()) as { donatedThisYearEur: number; logs: unknown[] };
    assert.equal(purJson.donatedThisYearEur, 25.5);
    assert.equal(purJson.logs.length, 1);

    // Verify 10-country tax database & expatriation simulator
    const taxRes = await fetch(`${base}/api/tax/countries`);
    assert.equal(taxRes.status, 200);
    const taxCountries = (await taxRes.json()) as { code: string }[];
    assert.equal(taxCountries.length, 10);

    const simRes = await fetch(`${base}/api/tax/simulate?from=FR&to=AE&gain=50000&dividends=2000`);
    assert.equal(simRes.status, 200);
    const simJson = (await simRes.json()) as { taxSaved: number };
    assert.ok(simJson.taxSaved > 0);

    // Verify ETF Look-Through (HIWS.L + direct MSFT overlap) & Health Check (missing PRU)
    const ibkrAccRes = await fetch(`${base}/api/accounts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'CTO IBKR', institution: 'Interactive Brokers', category: 'cto', balance: 0 }),
    });
    assert.equal(ibkrAccRes.status, 201);
    const ibkrAcc = (await ibkrAccRes.json()) as { id: number };

    await fetch(`${base}/api/assets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        account_id: ibkrAcc.id,
        name: 'HSBC MSCI World Islamic ESG',
        ticker: 'HIWS.L',
        category: 'cto',
        quantity: 100,
        buy_price: 25,
        current_price: 30,
        price_eur: 30,
      }),
    });
    await fetch(`${base}/api/assets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        account_id: ibkrAcc.id,
        name: 'Microsoft Corp',
        ticker: 'MSFT',
        category: 'cto',
        quantity: 5,
        buy_price: 0,
        current_price: 400,
        price_eur: 400,
      }),
    });

    const ltRes = await fetch(`${base}/api/lookthrough`);
    assert.equal(ltRes.status, 200);
    const ltJson = (await ltRes.json()) as {
      coveredPct: number;
      regions: { name: string; pct: number }[];
      topExposures: { ticker: string; overlap: boolean }[];
    };
    assert.equal(ltJson.coveredPct, 100);
    assert.ok(ltJson.regions.some((r) => r.name === 'États-Unis'));
    const msftExp = ltJson.topExposures.find((e) => e.ticker === 'MSFT');
    assert.ok(msftExp);
    assert.equal(msftExp.overlap, true);

    const hcRes = await fetch(`${base}/api/health-check`);
    assert.equal(hcRes.status, 200);
    const hcJson = (await hcRes.json()) as { issues: { id: string }[] };
    assert.ok(hcJson.issues.some((i) => i.id === 'missing-pru'));

    // Lot 3: Verify Connector secret masking + IBKR Flex XML import -> Orders + Benchmark
    const putConn = await fetch(`${base}/api/connectors/ibkr_flex`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ flexToken: 'SECRET_FLEX_TOKEN_123456', queryId: '987654' }),
    });
    assert.equal(putConn.status, 200);
    const connJson = (await putConn.json()) as { configured: boolean; maskedKey: string; extraConfig: { queryId: string } };
    assert.equal(connJson.configured, true);
    assert.ok(!connJson.maskedKey.includes('SECRET_FLEX_TOKEN'));
    assert.equal(connJson.extraConfig.queryId, '987654');

    const ibkrFlexXml = `
      <FlexQueryResponse queryName="Aureo" type="AF">
        <FlexStatements count="1">
          <FlexStatement accountId="U123456">
            <OpenPositions>
              <OpenPosition symbol="HIWS" isin="IE000X9FTI22" description="HSBC MSCI WORLD ISLAMIC ESG" currency="USD" position="50" costBasisPrice="28.5" markPrice="31.2" levelOfDetail="SUMMARY" />
            </OpenPositions>
            <CashReport>
              <CashReportCurrency currency="EUR" endingCash="1250.50" />
            </CashReport>
            <Trades>
              <Trade tradeID="T-1001" tradeDate="2026-01-15" symbol="HIWS" description="HSBC MSCI WORLD ISLAMIC ESG" buySell="BUY" quantity="50" tradePrice="28.5" ibCommission="-1.5" currency="USD" levelOfDetail="EXECUTION" />
            </Trades>
          </FlexStatement>
        </FlexStatements>
      </FlexQueryResponse>
    `;
    const xmlRes = await fetch(`${base}/api/connectors/ibkr_flex/import-xml`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ xml: ibkrFlexXml }),
    });
    assert.equal(xmlRes.status, 200);
    const xmlJson = (await xmlRes.json()) as { positionsSynced: number; tradesSynced: number };
    assert.equal(xmlJson.positionsSynced, 1);
    assert.equal(xmlJson.tradesSynced, 1);

    const ordRes = await fetch(`${base}/api/orders`);
    assert.equal(ordRes.status, 200);
    const ordList = (await ordRes.json()) as { ticker: string; side: string }[];
    assert.ok(ordList.some((o) => o.ticker === 'HIWS' && o.side === 'BUY'));

    const benchRes = await fetch(`${base}/api/performance/benchmark?range=1A&bench=HIWS.L`);
    assert.equal(benchRes.status, 200);
    const benchJson = (await benchRes.json()) as { benchTicker: string; portfolioMwrPct: number };
    assert.equal(benchJson.benchTicker, 'HIWS.L');
    assert.equal(typeof benchJson.portfolioMwrPct, 'number');
  } finally {
    server.close();
    if (fs.existsSync(tmpDb)) fs.unlinkSync(tmpDb);
  }
});

test('Lot 3 unit tests: IBKR XML parser, Binance/Kraken HMAC signatures & XIRR', () => {
  const xml = `
    <FlexQueryResponse>
      <OpenPosition symbol="AAPL" description="Apple Inc" currency="USD" position="10" costBasisPrice="180" markPrice="220" levelOfDetail="SUMMARY" />
      <Trade tradeID="EX-1" tradeDate="20260201" symbol="AAPL" buySell="BUY" quantity="10" tradePrice="180" ibCommission="-1" currency="USD" levelOfDetail="EXECUTION" />
      <CashTransaction transactionID="DIV-1" dateTime="20260301" symbol="AAPL" type="Dividends" amount="12.50" currency="USD" />
    </FlexQueryResponse>
  `;
  const parsed = parseIbkrFlexXml(xml);
  assert.equal(parsed.positions.length, 1);
  assert.equal(parsed.trades.length, 1);
  assert.equal(parsed.trades[0].date, '2026-02-01');
  assert.equal(parsed.dividends.length, 1);

  const binSig = signBinanceQuery('timestamp=1700000000000', 'my_secret');
  assert.equal(binSig.length, 64);
  const krkSig = signKrakenRequest('/0/private/Balance', '1700000000', 'nonce=1700000000', Buffer.from('secret').toString('base64'));
  assert.ok(krkSig.length > 20);
  assert.equal(mapExchangeSymbolToCoinGecko('XXBT').coingeckoId, 'bitcoin');

  const xirr = computeXirrPct([
    { date: '2025-01-01', amount: -1000 },
    { date: '2026-01-01', amount: 1100 },
  ]);
  assert.ok(xirr > 9.5 && xirr < 10.5);
});
