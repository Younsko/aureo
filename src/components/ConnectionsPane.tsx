import React, { useEffect, useState } from 'react';
import { Building2, CheckCircle2, ExternalLink, KeyRound, RefreshCw, Upload, AlertCircle } from 'lucide-react';
import type { ConnectorProvider, ConnectorSummary } from '../../shared/types';
import { apiFetch } from '../utils/api';
import { AureoSelect } from './AureoSelect';
import { BrandLogo } from './BrandLogo';

interface Institution {
  id: string;
  name: string;
  bic: string;
  logo: string;
}

interface ConnectionsPaneProps {
  onSynced: () => void;
}

export const ConnectionsPane: React.FC<ConnectionsPaneProps> = ({ onSynced }) => {
  const [connectors, setConnectors] = useState<ConnectorSummary[]>([]);
  const [busyProvider, setBusyProvider] = useState<ConnectorProvider | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // IBKR Flex inputs
  const [flexToken, setFlexToken] = useState('');
  const [queryId, setQueryId] = useState('');

  // Binance inputs
  const [binKey, setBinKey] = useState('');
  const [binSecret, setBinSecret] = useState('');

  // Kraken inputs
  const [krkKey, setKrkKey] = useState('');
  const [krkSecret, setKrkSecret] = useState('');

  // GoCardless inputs
  const [gcId, setGcId] = useState('');
  const [gcSecret, setGcSecret] = useState('');
  const [obCountry, setObCountry] = useState('FR');
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [selectedInstId, setSelectedInstId] = useState('');
  const [obLink, setObLink] = useState('');

  const loadConnectors = async () => {
    const list = await apiFetch<ConnectorSummary[]>('/api/connectors').catch(() => []);
    setConnectors(list);
    const ibkr = list.find((c) => c.provider === 'ibkr_flex');
    if (ibkr?.extraConfig.queryId) setQueryId(ibkr.extraConfig.queryId);
  };

  useEffect(() => {
    loadConnectors();
  }, []);

  const getSummary = (p: ConnectorProvider) => connectors.find((c) => c.provider === p);

  const saveAndSync = async (provider: ConnectorProvider, payload: Record<string, string>) => {
    setBusyProvider(provider);
    setStatusMsg(null);
    try {
      await apiFetch(`/api/connectors/${provider}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      const res = await apiFetch<{ ok: boolean; message: string }>(`/api/connectors/${provider}/sync`, {
        method: 'POST',
      });
      setStatusMsg({ type: 'ok', text: res.message });
      await loadConnectors();
      onSynced();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Échec synchronisation' });
      await loadConnectors();
    } finally {
      setBusyProvider(null);
    }
  };

  const handleSaveGoCardless = async () => {
    setBusyProvider('gocardless');
    setStatusMsg(null);
    try {
      await apiFetch('/api/connectors/gocardless', {
        method: 'PUT',
        body: JSON.stringify({ secretId: gcId, secretKey: gcSecret }),
      });
      const insts = await apiFetch<Institution[]>(
        `/api/connectors/openbanking/institutions?country=${encodeURIComponent(obCountry)}`
      );
      setInstitutions(insts);
      if (insts.length > 0) setSelectedInstId(insts[0].id);
      setStatusMsg({ type: 'ok', text: `${insts.length} banques chargées (${obCountry}). Sélectionnez la vôtre.` });
      await loadConnectors();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erreur GoCardless' });
    } finally {
      setBusyProvider(null);
    }
  };

  const handleConnectBank = async () => {
    if (!selectedInstId) return;
    setBusyProvider('gocardless');
    setStatusMsg(null);
    try {
      const inst = institutions.find((i) => i.id === selectedInstId);
      const res = await apiFetch<{ id: string; link: string }>('/api/connectors/openbanking/connect', {
        method: 'POST',
        body: JSON.stringify({
          institutionId: selectedInstId,
          institutionName: inst?.name || selectedInstId,
          redirectUrl: `${window.location.origin}/?openbanking=done`,
        }),
      });
      setObLink(res.link);
      setStatusMsg({
        type: 'ok',
        text: 'Lien OAuth prêt ! Autorisez votre banque puis cliquez sur « Synchroniser Open Banking ».',
      });
      await loadConnectors();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erreur OAuth bancaire' });
    } finally {
      setBusyProvider(null);
    }
  };

  const handleIbkrXmlFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyProvider('ibkr_flex');
    setStatusMsg(null);
    try {
      const xml = await file.text();
      const res = await apiFetch<{ positionsSynced: number; tradesSynced: number; dividendsSynced: number }>(
        '/api/connectors/ibkr_flex/import-xml',
        { method: 'POST', body: JSON.stringify({ xml }) }
      );
      setStatusMsg({
        type: 'ok',
        text: `XML IBKR importé : ${res.positionsSynced} position(s), ${res.tradesSynced} ordre(s), ${res.dividendsSynced} dividende(s).`,
      });
      onSynced();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'XML invalide' });
    } finally {
      setBusyProvider(null);
      e.target.value = '';
    }
  };

  const ibkr = getSummary('ibkr_flex');
  const binance = getSummary('binance');
  const kraken = getSummary('kraken');
  const gc = getSummary('gocardless');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="surface-soft" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
        <strong style={{ color: 'var(--text-primary)' }}>Architecture Zéro Fuite :</strong> tes tokens et secrets API sont signés uniquement côté serveur Node.js local et ne sont jamais renvoyés au navigateur.
      </div>

      {statusMsg && (
        <div
          className="surface-soft"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: '0.82rem',
            borderColor: statusMsg.type === 'ok' ? 'var(--emerald)' : 'var(--red)',
            color: statusMsg.type === 'ok' ? 'var(--emerald)' : 'var(--red)',
          }}
        >
          {statusMsg.type === 'ok' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* 1. IBKR Flex Web Service */}
      <div className="surface-soft" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BrandLogo name="Interactive Brokers" size={30} />
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Interactive Brokers (Flex Web Service)</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                API gratuite IBKR : sync positions (HIWS…), cash multi-devises, trades & dividendes
              </div>
            </div>
          </div>
          <span className={ibkr?.configured ? 'badge-pos' : 'cred-badge'}>
            {ibkr?.configured ? `Configuré (${ibkr.maskedKey})` : 'Non configuré'}
          </span>
        </div>

        <div className="form-grid">
          <div className="field">
            <label htmlFor="ibkr-token">Flex Token (Client Portal → Rapports → Flex)</label>
            <input
              id="ibkr-token"
              type="password"
              value={flexToken}
              onChange={(e) => setFlexToken(e.target.value)}
              placeholder={ibkr?.configured ? 'Conserver actuel ou saisir nouveau' : 'Ex: 7349182736451234...'}
            />
          </div>
          <div className="field">
            <label htmlFor="ibkr-qid">Query ID</label>
            <input
              id="ibkr-qid"
              value={queryId}
              onChange={(e) => setQueryId(e.target.value)}
              placeholder="Ex: 984125"
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className="btn-gold"
            disabled={busyProvider === 'ibkr_flex'}
            onClick={() => saveAndSync('ibkr_flex', { ...(flexToken ? { flexToken } : {}), queryId })}
          >
            <RefreshCw size={14} className={busyProvider === 'ibkr_flex' ? 'spin' : ''} /> Synchroniser IBKR Flex
          </button>
          <label className="btn-secondary" style={{ cursor: 'pointer' }}>
            <Upload size={14} /> Importer fichier XML Flex
            <input type="file" accept=".xml" hidden onChange={handleIbkrXmlFile} />
          </label>
        </div>
        {ibkr?.last_message && (
          <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>Dernier sync : {ibkr.last_message}</div>
        )}
      </div>

      {/* 2. Binance Read-Only */}
      <div className="surface-soft" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BrandLogo name="Binance" size={30} />
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Binance (API Lecture Seule)</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                Cochez uniquement « Enable Reading » sur Binance (zéro droit de trading/retrait)
              </div>
            </div>
          </div>
          <span className={binance?.configured ? 'badge-pos' : 'cred-badge'}>
            {binance?.configured ? `Configuré (${binance.maskedKey})` : 'Non configuré'}
          </span>
        </div>

        <div className="form-grid">
          <div className="field">
            <label htmlFor="bin-key">API Key</label>
            <input
              id="bin-key"
              value={binKey}
              onChange={(e) => setBinKey(e.target.value)}
              placeholder={binance?.configured ? binance.maskedKey : 'Clé API Binance'}
            />
          </div>
          <div className="field">
            <label htmlFor="bin-sec">API Secret</label>
            <input
              id="bin-sec"
              type="password"
              value={binSecret}
              onChange={(e) => setBinSecret(e.target.value)}
              placeholder="Secret Binance (HMAC-SHA256)"
            />
          </div>
        </div>

        <div>
          <button
            type="button"
            className="btn-secondary"
            disabled={busyProvider === 'binance'}
            onClick={() => saveAndSync('binance', { ...(binKey ? { apiKey: binKey } : {}), ...(binSecret ? { apiSecret: binSecret } : {}) })}
          >
            <KeyRound size={14} /> Enregistrer & Sync Binance
          </button>
        </div>
      </div>

      {/* 3. Kraken Read-Only */}
      <div className="surface-soft" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BrandLogo name="Kraken" size={30} />
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Kraken (API Lecture Seule)</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                Permission « Query Funds » uniquement, signature HMAC-SHA512 locale
              </div>
            </div>
          </div>
          <span className={kraken?.configured ? 'badge-pos' : 'cred-badge'}>
            {kraken?.configured ? `Configuré (${kraken.maskedKey})` : 'Non configuré'}
          </span>
        </div>

        <div className="form-grid">
          <div className="field">
            <label htmlFor="krk-key">API Key</label>
            <input
              id="krk-key"
              value={krkKey}
              onChange={(e) => setKrkKey(e.target.value)}
              placeholder={kraken?.configured ? kraken.maskedKey : 'Clé API Kraken'}
            />
          </div>
          <div className="field">
            <label htmlFor="krk-sec">Private Key (Base64)</label>
            <input
              id="krk-sec"
              type="password"
              value={krkSecret}
              onChange={(e) => setKrkSecret(e.target.value)}
              placeholder="Private Key Kraken"
            />
          </div>
        </div>

        <div>
          <button
            type="button"
            className="btn-secondary"
            disabled={busyProvider === 'kraken'}
            onClick={() => saveAndSync('kraken', { ...(krkKey ? { apiKey: krkKey } : {}), ...(krkSecret ? { apiSecret: krkSecret } : {}) })}
          >
            <KeyRound size={14} /> Enregistrer & Sync Kraken
          </button>
        </div>
      </div>

      {/* 4. Open Banking Européen (GoCardless) */}
      <div className="surface-soft" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 30,
                height: 30,
                borderRadius: 8,
                background: 'var(--emerald-muted)',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <Building2 size={16} color="var(--emerald)" />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Open Banking Européen (GoCardless)</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                Revolut, BoursoBank, BNP, Crédit Agricole, N26 — soldes & cashflow PSD2 (fallback CSV/OFX toujours dispo)
              </div>
            </div>
          </div>
          <span className={gc?.configured ? 'badge-pos' : 'cred-badge'}>
            {gc?.configured ? `Configuré (${gc.maskedKey})` : 'Non configuré'}
          </span>
        </div>

        <div className="form-grid">
          <div className="field">
            <label htmlFor="gc-id">Secret ID GoCardless</label>
            <input
              id="gc-id"
              value={gcId}
              onChange={(e) => setGcId(e.target.value)}
              placeholder={gc?.configured ? gc.maskedKey : 'Secret ID GoCardless'}
            />
          </div>
          <div className="field">
            <label htmlFor="gc-sec">Secret Key</label>
            <input
              id="gc-sec"
              type="password"
              value={gcSecret}
              onChange={(e) => setGcSecret(e.target.value)}
              placeholder="Secret Key GoCardless"
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <AureoSelect
            ariaLabel="Pays Open Banking"
            value={obCountry}
            onChange={setObCountry}
            options={[
              { value: 'FR', label: 'France (FR)' },
              { value: 'BE', label: 'Belgique (BE)' },
              { value: 'DE', label: 'Allemagne (DE)' },
              { value: 'GB', label: 'Royaume-Uni (UK)' },
              { value: 'LT', label: 'Revolut EU (LT)' },
            ]}
          />
          <button type="button" className="btn-secondary" disabled={busyProvider === 'gocardless'} onClick={handleSaveGoCardless}>
            Enregistrer & Lister banques
          </button>
          {gc?.extraConfig.requisitionId && (
            <button
              type="button"
              className="btn-gold"
              disabled={busyProvider === 'gocardless'}
              onClick={() => saveAndSync('gocardless', {})}
            >
              <RefreshCw size={14} className={busyProvider === 'gocardless' ? 'spin' : ''} /> Synchroniser Open Banking
            </button>
          )}
        </div>

        {institutions.length > 0 && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 4 }}>
            <AureoSelect
              ariaLabel="Choisir votre banque"
              value={selectedInstId}
              onChange={setSelectedInstId}
              options={institutions.map((i) => ({ value: i.id, label: i.name }))}
            />
            <button type="button" className="btn-gold" onClick={handleConnectBank}>
              Générer lien OAuth bancaire
            </button>
            {obLink && (
              <a href={obLink} target="_blank" rel="noreferrer" className="btn-secondary" style={{ textDecoration: 'none' }}>
                Autoriser dans ma banque <ExternalLink size={13} />
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
