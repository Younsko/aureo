import crypto from 'node:crypto';
import { queryAll } from '../db.ts';
import { categorizeByRules } from '../csvImport.ts';
import type { CategorizationRule } from '../../shared/types.ts';

const GC_BASE = 'https://bankaccountdata.gocardless.com/api/v2';

export interface OpenBankingInstitution {
  id: string;
  name: string;
  bic: string;
  logo: string;
  countries: string[];
}

export interface OpenBankingSyncedAccount {
  externalId: string;
  name: string;
  institution: string;
  iban: string;
  currency: string;
  balance: number;
  transactions: {
    date: string;
    label: string;
    merchant: string;
    amount: number;
    type: 'inflow' | 'outflow';
    category: string;
    externalHash: string;
  }[];
}

export async function getGoCardlessToken(secretId: string, secretKey: string): Promise<string> {
  const res = await fetch(`${GC_BASE}/token/new/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ secret_id: secretId.trim(), secret_key: secretKey.trim() }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`GoCardless Auth HTTP ${res.status} : ${err.slice(0, 120)}`);
  }
  const json = (await res.json()) as { access?: string };
  if (!json.access) throw new Error('Token GoCardless non retourné.');
  return json.access;
}

export async function listGoCardlessInstitutions(
  accessToken: string,
  country = 'fr'
): Promise<OpenBankingInstitution[]> {
  const res = await fetch(`${GC_BASE}/institutions/?country=${encodeURIComponent(country.toLowerCase())}`, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`GoCardless Institutions HTTP ${res.status}`);
  return (await res.json()) as OpenBankingInstitution[];
}

export async function createGoCardlessRequisition(
  accessToken: string,
  institutionId: string,
  redirectUrl: string
): Promise<{ id: string; link: string }> {
  const reference = `aureo-${Date.now()}`;
  const res = await fetch(`${GC_BASE}/requisitions/`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      redirect: redirectUrl,
      institution_id: institutionId,
      reference,
      user_language: 'FR',
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`GoCardless Requisition HTTP ${res.status} : ${txt.slice(0, 140)}`);
  }
  return (await res.json()) as { id: string; link: string };
}

export async function fetchGoCardlessRequisitionData(
  accessToken: string,
  requisitionId: string,
  institutionName = 'Banque Open Banking'
): Promise<OpenBankingSyncedAccount[]> {
  const reqRes = await fetch(`${GC_BASE}/requisitions/${encodeURIComponent(requisitionId)}/`, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  });
  if (!reqRes.ok) throw new Error(`GoCardless Requisition HTTP ${reqRes.status}`);
  const reqJson = (await reqRes.json()) as { accounts?: string[]; status?: string };
  const accountIds = reqJson.accounts || [];
  if (accountIds.length === 0) {
    throw new Error(`Aucun compte autorisé (statut : ${reqJson.status || 'en attente'}). Complétez d'abord l'OAuth bancaire.`);
  }

  const rules = queryAll<CategorizationRule>('SELECT * FROM categorization_rules ORDER BY priority DESC');

  const synced: OpenBankingSyncedAccount[] = [];
  for (const extId of accountIds) {
    const [metaRes, balRes, txRes] = await Promise.all([
      fetch(`${GC_BASE}/accounts/${extId}/`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(10000),
      }),
      fetch(`${GC_BASE}/accounts/${extId}/balances/`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(10000),
      }),
      fetch(`${GC_BASE}/accounts/${extId}/transactions/`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(12000),
      }),
    ]);

    const meta = metaRes.ok
      ? ((await metaRes.json()) as { iban?: string; owner_name?: string; institution_id?: string })
      : {};
    const balJson = balRes.ok
      ? ((await balRes.json()) as {
          balances?: { balanceAmount?: { amount: string; currency: string }; balanceType?: string }[];
        })
      : {};
    const txJson = txRes.ok
      ? ((await txRes.json()) as {
          transactions?: {
            booked?: {
              transactionId?: string;
              bookingDate?: string;
              valueDate?: string;
              transactionAmount?: { amount: string; currency: string };
              remittanceInformationUnstructured?: string;
              creditorName?: string;
              debtorName?: string;
            }[];
          };
        })
      : {};

    const primaryBal =
      balJson.balances?.find((b) => b.balanceType === 'interimAvailable') ||
      balJson.balances?.[0];
    const balance = Number(primaryBal?.balanceAmount?.amount || 0) || 0;
    const currency = (primaryBal?.balanceAmount?.currency || 'EUR').toUpperCase();

    const transactions = (txJson.transactions?.booked || []).map((t) => {
      const amount = Number(t.transactionAmount?.amount || 0) || 0;
      const date = (t.bookingDate || t.valueDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
      const label = (
        t.remittanceInformationUnstructured ||
        t.creditorName ||
        t.debtorName ||
        'Opération bancaire'
      ).trim();
      const cat = categorizeByRules(label, amount, rules);
      const externalHash = crypto
        .createHash('sha1')
        .update(`gc:${extId}:${t.transactionId || `${date}|${label}|${amount}`}`)
        .digest('hex');

      return {
        date,
        label,
        merchant: (t.creditorName || t.debtorName || label).slice(0, 60),
        amount,
        type: cat.type === 'inflow' ? ('inflow' as const) : ('outflow' as const),
        category: cat.category,
        externalHash,
      };
    });

    synced.push({
      externalId: extId,
      name: `${institutionName} ${meta.iban ? `••${meta.iban.slice(-4)}` : ''}`.trim(),
      institution: meta.institution_id || institutionName,
      iban: meta.iban || '',
      currency,
      balance,
      transactions,
    });
  }

  return synced;
}
