import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDb = path.join(os.tmpdir(), `finary-test-${Date.now()}.sqlite`);
process.env.FINARY_DB_PATH = tmpDb;

const { initDatabase } = await import('../db.ts');
await initDatabase();
const { createApp } = await import('../index.ts');
const { parseBankCsv } = await import('../csvImport.ts');

test('parseBankCsv parses French semicolon CSV with comma amounts and categorizes', () => {
  const sample = [
    'Date;Libellé;Montant',
    '12/03/2026;CARREFOUR CITY LYON;-45,80',
    '01/03/2026;VIREMENT SALAIRE ENTREPRISE;3 250,00',
    '15/03/2026;FORTUNEO PEA DCA;-400,00',
  ].join('\n');

  const rows = parseBankCsv(sample);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].date, '2026-03-12');
  assert.equal(rows[0].amount, -45.8);
  assert.equal(rows[0].category, 'Besoins essentiels');

  assert.equal(rows[1].amount, 3250);
  assert.equal(rows[1].type, 'inflow');
  assert.equal(rows[1].category, 'Revenus');

  assert.equal(rows[2].amount, -400);
  assert.equal(rows[2].category, 'Investissements');
});

test('API endpoints serve dashboard, cashflow, CRUD, and CSV import', async () => {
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
      netWorth: number;
      allocation: unknown[];
      topAssets: unknown[];
    };
    assert.ok(dash.grossWorth > 0);
    assert.ok(dash.netWorth < dash.grossWorth);
    assert.ok(dash.allocation.length > 0);
    assert.ok(dash.topAssets.length > 0);

    const currentMonth = new Date().toISOString().slice(0, 7);
    const cfRes = await fetch(`${base}/api/cashflow?month=${currentMonth}&range=1M`);
    assert.equal(cfRes.status, 200);
    const cf = (await cfRes.json()) as {
      totalInflow: number;
      totalOutflow: number;
      inflowsByCategory: unknown[];
      outflowsByCategory: unknown[];
    };
    assert.ok(cf.totalInflow > 0);
    assert.ok(cf.totalOutflow > 0);
    assert.ok(cf.inflowsByCategory.length > 0);
    assert.ok(cf.outflowsByCategory.length > 0);

    // Import CSV & verify duplicate skipping
    const csvPayload = 'Date;Libellé;Montant\n05/03/2026;NETFLIX ABONNEMENT;-17,99';
    const imp1 = await fetch(`${base}/api/transactions/import-csv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ account_id: 1, csv: csvPayload }),
    });
    const imp1Json = (await imp1.json()) as { inserted: number; skipped: number };
    assert.equal(imp1Json.inserted, 1);
    assert.equal(imp1Json.skipped, 0);

    const imp2 = await fetch(`${base}/api/transactions/import-csv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ account_id: 1, csv: csvPayload }),
    });
    const imp2Json = (await imp2.json()) as { inserted: number; skipped: number };
    assert.equal(imp2Json.inserted, 0);
    assert.equal(imp2Json.skipped, 1);
  } finally {
    server.close();
    if (fs.existsSync(tmpDb)) fs.unlinkSync(tmpDb);
  }
});
