import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bitcoin,
  Building2,
  Coins,
  CreditCard,
  FileCheck2,
  Landmark,
  MoreHorizontal,
  PiggyBank,
  Rocket,
  Search,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import type { Account, AssetCategory } from '../../shared/types';
import type { MarketSearchResult } from '../../server/marketData';
import { apiFetch } from '../utils/api';
import { CATEGORY_CONFIG } from '../utils/format';

interface CompleteWealthModalProps {
  open: boolean;
  onClose: () => void;
  accounts: Account[];
  onSaved: () => void;
  initialCategory?: AssetCategory | null;
  initialInstitution?: string;
  initialAsset?: { name: string; ticker: string; category: AssetCategory; currency: string } | null;
}

const INSTITUTION_PRESETS: { name: string; defaultCat: AssetCategory; label: string; color: string }[] = [
  { name: 'Interactive Brokers', defaultCat: 'cto', label: 'IBKR (CTO)', color: '#D92D20' },
  { name: 'Trade Republic', defaultCat: 'cto', label: 'Trade Republic', color: '#E8C082' },
  { name: 'Revolut', defaultCat: 'checking', label: 'Revolut', color: '#60A5FA' },
  { name: 'BoursoBank', defaultCat: 'checking', label: 'BoursoBank', color: '#EC4899' },
  { name: 'Fortuneo', defaultCat: 'pea', label: 'Fortuneo (PEA)', color: '#34D399' },
  { name: 'Bourse Direct', defaultCat: 'pea', label: 'Bourse Direct', color: '#22C55E' },
  { name: 'Degiro', defaultCat: 'cto', label: 'Degiro', color: '#38BDF8' },
  { name: 'Trading 212', defaultCat: 'cto', label: 'Trading 212', color: '#0EA5E9' },
  { name: 'Scalable Capital', defaultCat: 'cto', label: 'Scalable', color: '#A855F7' },
  { name: 'Binance / Kraken', defaultCat: 'crypto', label: 'Binance / Kraken', color: '#FB923C' },
  { name: 'Ledger / MetaMask', defaultCat: 'crypto', label: 'Wallet On-Chain', color: '#F59E0B' },
  { name: 'Wise / N26', defaultCat: 'checking', label: 'Wise / N26', color: '#2DD4BF' },
  { name: 'Linxea', defaultCat: 'assurance_vie', label: 'Linxea (AV)', color: '#F472B6' },
  { name: 'Amundi EE (PEE)', defaultCat: 'other', label: 'PEE / PERCO', color: '#94A3B8' },
];

const WEALTH_TILES: { category: AssetCategory; icon: React.ReactNode }[] = [
  { category: 'checking', icon: <CreditCard size={24} color="#E8C082" /> },
  { category: 'savings', icon: <PiggyBank size={24} color="#34D399" /> },
  { category: 'cto', icon: <TrendingUp size={24} color="#818CF8" /> },
  { category: 'pea', icon: <TrendingUp size={24} color="#E8C082" /> },
  { category: 'crypto', icon: <Bitcoin size={24} color="#FB923C" /> },
  { category: 'assurance_vie', icon: <Landmark size={24} color="#F472B6" /> },
  { category: 'real_estate', icon: <Building2 size={24} color="#A78BFA" /> },
  { category: 'loan', icon: <FileCheck2 size={24} color="#EF4444" /> },
  { category: 'metals', icon: <Coins size={24} color="#FBBF24" /> },
  { category: 'startup', icon: <Rocket size={24} color="#38BDF8" /> },
  { category: 'other', icon: <MoreHorizontal size={24} color="#94A3B8" /> },
];

export const CompleteWealthModal: React.FC<CompleteWealthModalProps> = ({
  open,
  onClose,
  accounts,
  onSaved,
  initialCategory = null,
  initialInstitution = '',
  initialAsset = null,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selectedCat, setSelectedCat] = useState<AssetCategory | null>(initialCategory);
  const [entryMode, setEntryMode] = useState<'single' | 'import_positions'>('single');
  const [accountId, setAccountId] = useState<string>('');
  const [newAccountName, setNewAccountName] = useState('');
  const [institution, setInstitution] = useState(initialInstitution);
  const [assetName, setAssetName] = useState('');
  const [ticker, setTicker] = useState('');
  const [coingeckoId, setCoingeckoId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [buyPrice, setBuyPrice] = useState('');
  const [currentPrice, setCurrentPrice] = useState('');
  const [currency, setCurrency] = useState('EUR');
  const [dividendYield, setDividendYield] = useState('0');
  const [feePct, setFeePct] = useState('0');
  const [walletChain, setWalletChain] = useState<'' | 'btc' | 'eth' | 'sol'>('');
  const [walletAddress, setWalletAddress] = useState('');
  const [positionsCsv, setPositionsCsv] = useState('');
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState<MarketSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      setSelectedCat(initialCategory);
      setInstitution(initialInstitution);
      setEntryMode('single');
      setError('');
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open, initialCategory, initialInstitution]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    const handleCancel = () => onClose();
    let pressedOut = false;
    const isOut = (e: PointerEvent) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOut = isOut(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOut && isOut(e)) onClose();
    };
    dlg.addEventListener('close', handleCancel);
    dlg.addEventListener('pointerdown', onDown);
    dlg.addEventListener('pointerup', onUp);
    return () => {
      dlg.removeEventListener('close', handleCancel);
      dlg.removeEventListener('pointerdown', onDown);
      dlg.removeEventListener('pointerup', onUp);
    };
  }, [onClose]);

  useEffect(() => {
    if (!selectedCat) return;
    const matching = accounts.filter((a) => a.category === selectedCat);
    if (matching.length > 0 && !initialInstitution) {
      setAccountId(String(matching[0].id));
    } else {
      setAccountId('new');
      setNewAccountName(
        initialInstitution ? `${initialInstitution}` : CATEGORY_CONFIG[selectedCat].label
      );
    }
    setAssetName(initialAsset?.name || '');
    setTicker(initialAsset?.ticker || '');
    setCoingeckoId('');
    setQuantity('1');
    setBuyPrice('');
    setCurrentPrice('');
    if (initialAsset?.currency) setCurrency(initialAsset.currency);
    setPositionsCsv('');
    setWalletChain('');
    setWalletAddress('');
    setSearchQ('');
    setSearchResults([]);
  }, [selectedCat, accounts, initialInstitution, initialAsset]);

  const runMarketSearch = async (query: string) => {
    setSearchQ(query);
    if (query.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const res = await apiFetch<MarketSearchResult[]>(`/api/market/search?q=${encodeURIComponent(query)}`);
      setSearchResults(res);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const pickSearchResult = (item: MarketSearchResult) => {
    setAssetName(item.name);
    setTicker(item.ticker || '');
    setCoingeckoId(item.coingecko_id || '');
    setCurrency(item.currency || 'EUR');
    setSearchResults([]);
    setSearchQ('');
  };

  const handlePositionsFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setPositionsCsv(String(reader.result || ''));
    reader.readAsText(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCat) return;
    setError('');
    setSubmitting(true);

    try {
      let targetAccountId = Number(accountId);
      if (accountId === 'new') {
        const createdAcc = await apiFetch<Account>('/api/accounts', {
          method: 'POST',
          body: JSON.stringify({
            name: newAccountName.trim() || institution.trim() || CATEGORY_CONFIG[selectedCat].label,
            institution: institution.trim(),
            category: selectedCat,
            currency,
            balance: Number(currentPrice || buyPrice) || 0,
            is_liability: selectedCat === 'loan' ? 1 : 0,
          }),
        });
        targetAccountId = createdAcc.id;
      }

      if (entryMode === 'import_positions') {
        if (!positionsCsv.trim()) {
          throw new Error('Collez ou importez un fichier CSV de positions.');
        }
        await apiFetch('/api/assets/import-positions', {
          method: 'POST',
          body: JSON.stringify({
            account_id: targetAccountId,
            category: selectedCat,
            csv: positionsCsv,
          }),
        });
      } else {
        const fallbackLabel =
          selectedCat === 'checking' || selectedCat === 'savings'
            ? `Solde ${newAccountName.trim() || institution.trim() || CATEGORY_CONFIG[selectedCat].label}`
            : newAccountName.trim() || CATEGORY_CONFIG[selectedCat].label;

        await apiFetch('/api/assets', {
          method: 'POST',
          body: JSON.stringify({
            account_id: targetAccountId,
            name: assetName.trim() || fallbackLabel,
            ticker: ticker.trim() || null,
            coingecko_id: coingeckoId.trim() || null,
            category: selectedCat,
            quantity: Number(quantity) || 1,
            buy_price: Number(buyPrice) || Number(currentPrice) || 0,
            current_price: Number(currentPrice) || Number(buyPrice) || 0,
            currency,
            annual_dividend_yield: Number(dividendYield) || 0,
            annual_fee_pct: Number(feePct) || 0,
            wallet_chain: walletChain || null,
            wallet_address: walletAddress.trim() || null,
            auto_fetch: true,
          }),
        });
      }

      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde');
    } finally {
      setSubmitting(false);
    }
  };

  const supportsLiveTicker = selectedCat && ['pea', 'cto', 'crypto', 'metals', 'assurance_vie'].includes(selectedCat);
  const isCashAccount = selectedCat === 'checking' || selectedCat === 'savings';

  return (
    <dialog ref={dialogRef} className="finary-dialog" aria-labelledby="complete-wealth-title">
      <div className="dialog-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {selectedCat && (
            <button
              type="button"
              className="icon-btn"
              aria-label="Retour aux catégories"
              onClick={() => setSelectedCat(null)}
            >
              <ArrowLeft size={16} />
            </button>
          )}
          <h1 id="complete-wealth-title" style={{ fontSize: '1.15rem', fontWeight: 700 }}>
            {selectedCat ? CATEGORY_CONFIG[selectedCat].label : 'Ajouter un compte ou actif'}
          </h1>
        </div>
        <button type="button" className="icon-btn" aria-label="Fermer" onClick={onClose}>
          <X size={17} />
        </button>
      </div>

      <div className="dialog-body">
        {!selectedCat ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--gold)', marginBottom: 8 }}>
                Accès rapide Courtiers & Banques populaires
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {INSTITUTION_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    className="select-pill"
                    style={{ borderColor: `${preset.color}44`, padding: '7px 13px' }}
                    onClick={() => {
                      setInstitution(preset.name);
                      setSelectedCat(preset.defaultCat);
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: preset.color,
                      }}
                    />
                    <span style={{ fontWeight: 600 }}>{preset.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="wealth-grid">
              {WEALTH_TILES.map((tile) => {
                const cfg = CATEGORY_CONFIG[tile.category];
                return (
                  <button
                    key={tile.category}
                    type="button"
                    className="wealth-tile"
                    onClick={() => setSelectedCat(tile.category)}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          fontWeight: 600,
                          fontSize: '0.96rem',
                          marginBottom: 4,
                        }}
                      >
                        <span>{cfg.label}</span>
                        <ArrowRight size={15} color="var(--text-secondary)" />
                      </div>
                      <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                        {cfg.subtitle}
                      </p>
                    </div>
                    <div
                      style={{
                        width: 46,
                        height: 46,
                        borderRadius: 12,
                        background: 'rgba(255,255,255,0.04)',
                        display: 'grid',
                        placeItems: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {tile.icon}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {supportsLiveTicker && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div className="pill-group">
                  <button
                    type="button"
                    className={`pill-btn ${entryMode === 'single' ? 'active' : ''}`}
                    onClick={() => setEntryMode('single')}
                  >
                    Ajout unitaire (Live)
                  </button>
                  <button
                    type="button"
                    className={`pill-btn ${entryMode === 'import_positions' ? 'active' : ''}`}
                    onClick={() => setEntryMode('import_positions')}
                  >
                    Import CSV Courtier (IBKR / TR)
                  </button>
                </div>
              </div>
            )}

            {entryMode === 'single' && supportsLiveTicker && (
              <div
                style={{
                  background: '#18181E',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 12,
                  padding: 14,
                }}
              >
                <label
                  htmlFor="market-autocomplete"
                  style={{ display: 'block', fontSize: '0.8rem', color: 'var(--gold)', fontWeight: 600, marginBottom: 8 }}
                >
                  Recherche Live (Actions, ETF Yahoo Finance & Cryptos CoinGecko)
                </label>
                <div style={{ position: 'relative' }}>
                  <Search
                    size={16}
                    style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
                  />
                  <input
                    id="market-autocomplete"
                    type="search"
                    value={searchQ}
                    onChange={(e) => runMarketSearch(e.target.value)}
                    placeholder="Ex: CW8.PA, VWCE.DE, AAPL, NVDA, Bitcoin, Solana..."
                    style={{
                      width: '100%',
                      padding: '9px 12px 9px 36px',
                      borderRadius: 10,
                      border: '1px solid var(--border-subtle)',
                      background: '#0D0D10',
                    }}
                  />
                </div>
                {searching && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 8 }}>
                    Recherche en direct...
                  </div>
                )}
                {searchResults.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8, maxHeight: 190, overflowY: 'auto' }}>
                    {searchResults.map((r, i) => (
                      <button
                        key={`${r.ticker}-${r.coingecko_id}-${i}`}
                        type="button"
                        className="dropdown-option"
                        style={{ background: '#111115', justifyContent: 'space-between' }}
                        onClick={() => pickSearchResult(r)}
                      >
                        <span style={{ fontWeight: 600 }}>{r.name}</span>
                        <span style={{ fontSize: '0.75rem', color: 'var(--gold)' }}>
                          {r.ticker || r.coingecko_id} · {r.exchange}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="form-grid">
              <div className="field">
                <label htmlFor="acc-select">Compte cible</label>
                <select id="acc-select" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                  {accounts
                    .filter((a) => a.category === selectedCat)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.institution || 'Perso'})
                      </option>
                    ))}
                  <option value="new">+ Créer un nouveau compte</option>
                </select>
              </div>

              {accountId === 'new' && (
                <>
                  <div className="field">
                    <label htmlFor="new-acc-name">Nom du compte</label>
                    <input
                      id="new-acc-name"
                      required
                      value={newAccountName}
                      onChange={(e) => setNewAccountName(e.target.value)}
                      placeholder="Ex: IBKR CTO, Trade Republic, Revolut EUR..."
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="new-acc-inst">Établissement / Courtier</label>
                    <input
                      id="new-acc-inst"
                      value={institution}
                      onChange={(e) => setInstitution(e.target.value)}
                      placeholder="Interactive Brokers, Trade Republic, Revolut..."
                    />
                  </div>
                </>
              )}

              {entryMode === 'import_positions' ? (
                <>
                  <div className="field">
                    <label htmlFor="pos-file">Fichier CSV (IBKR Activity Statement ou Courtier)</label>
                    <input id="pos-file" type="file" accept=".csv,.txt" onChange={handlePositionsFile} />
                  </div>
                  <div className="field full">
                    <label htmlFor="pos-csv">
                      Collez vos positions (IBKR <code>Open Positions</code> ou <code>Ticker;Nom;Quantité;PRU;Devise</code>)
                    </label>
                    <textarea
                      id="pos-csv"
                      rows={5}
                      required
                      value={positionsCsv}
                      onChange={(e) => setPositionsCsv(e.target.value)}
                      placeholder={'Ticker;Nom;Quantité;PRU;Devise\nAAPL;Apple;12;185;USD\nCW8.PA;Amundi MSCI World;25;490;EUR'}
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="field">
                    <label htmlFor="asset-name">
                      {isCashAccount ? 'Libellé du solde' : 'Nom de l’actif / position'}
                    </label>
                    <input
                      id="asset-name"
                      required={!isCashAccount}
                      autoFocus
                      value={assetName}
                      onChange={(e) => setAssetName(e.target.value)}
                      placeholder={
                        isCashAccount
                          ? 'Ex: Solde principal EUR'
                          : selectedCat === 'loan'
                            ? 'Ex: Prêt Immobilier'
                            : 'Ex: Amundi MSCI World / Apple / Bitcoin'
                      }
                    />
                  </div>

                  {supportsLiveTicker && (
                    <>
                      <div className="field">
                        <label htmlFor="asset-ticker">Ticker Yahoo (optionnel)</label>
                        <input
                          id="asset-ticker"
                          value={ticker}
                          onChange={(e) => setTicker(e.target.value)}
                          placeholder="CW8.PA, VWCE.DE, AAPL, NVDA..."
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="asset-cg">ID CoinGecko (crypto)</label>
                        <input
                          id="asset-cg"
                          value={coingeckoId}
                          onChange={(e) => setCoingeckoId(e.target.value)}
                          placeholder="bitcoin, ethereum, solana..."
                        />
                      </div>
                    </>
                  )}

                  {!isCashAccount && (
                    <div className="field">
                      <label htmlFor="asset-qty">Quantité / Parts</label>
                      <input
                        id="asset-qty"
                        type="number"
                        step="any"
                        required
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                      />
                    </div>
                  )}

                  <div className="field">
                    <label htmlFor="asset-buy">
                      {isCashAccount ? 'Solde actuel (€)' : 'PRU / Prix d’achat unitaire'}
                    </label>
                    <input
                      id="asset-buy"
                      type="number"
                      step="any"
                      required={isCashAccount}
                      value={buyPrice}
                      onChange={(e) => setBuyPrice(e.target.value)}
                      placeholder={isCashAccount ? 'Ex: 3450.00' : 'Prix unitaire'}
                    />
                  </div>

                  {!isCashAccount && (
                    <div className="field">
                      <label htmlFor="asset-curr">Cours actuel (si manuel)</label>
                      <input
                        id="asset-curr"
                        type="number"
                        step="any"
                        value={currentPrice}
                        onChange={(e) => setCurrentPrice(e.target.value)}
                        placeholder="Auto si ticker/crypto live"
                      />
                    </div>
                  )}

                  {selectedCat === 'crypto' && (
                    <>
                      <div className="field">
                        <label htmlFor="wallet-chain">Sync Wallet On-Chain (gratuit)</label>
                        <select
                          id="wallet-chain"
                          value={walletChain}
                          onChange={(e) => {
                            const c = e.target.value as '' | 'btc' | 'eth' | 'sol';
                            setWalletChain(c);
                            if (c === 'btc' && !coingeckoId) {
                              setCoingeckoId('bitcoin');
                              if (!assetName) setAssetName('Bitcoin Wallet');
                            } else if (c === 'eth' && !coingeckoId) {
                              setCoingeckoId('ethereum');
                              if (!assetName) setAssetName('Ethereum Wallet');
                            } else if (c === 'sol' && !coingeckoId) {
                              setCoingeckoId('solana');
                              if (!assetName) setAssetName('Solana Wallet');
                            }
                          }}
                        >
                          <option value="">Saisie manuelle (quantité)</option>
                          <option value="btc">Bitcoin (bc1 / 1 / 3...)</option>
                          <option value="eth">Ethereum (0x...)</option>
                          <option value="sol">Solana</option>
                        </select>
                      </div>
                      {walletChain && (
                        <div className="field">
                          <label htmlFor="wallet-addr">Adresse publique du Wallet</label>
                          <input
                            id="wallet-addr"
                            value={walletAddress}
                            onChange={(e) => setWalletAddress(e.target.value)}
                            placeholder="Colle ton adresse publique (lecture seule)"
                          />
                        </div>
                      )}
                    </>
                  )}

                  {supportsLiveTicker && (
                    <>
                      <div className="field">
                        <label htmlFor="asset-div">Rendement dividende (% / an)</label>
                        <input
                          id="asset-div"
                          type="number"
                          step="0.01"
                          value={dividendYield}
                          onChange={(e) => setDividendYield(e.target.value)}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="asset-fee">Frais annuels (% / an)</label>
                        <input
                          id="asset-fee"
                          type="number"
                          step="0.01"
                          value={feePct}
                          onChange={(e) => setFeePct(e.target.value)}
                        />
                      </div>
                    </>
                  )}
                </>
              )}
            </div>

            {error && (
              <div style={{ color: 'var(--red)', fontSize: '0.84rem', fontWeight: 500 }}>{error}</div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
              <button type="button" className="btn-secondary" onClick={onClose}>
                Annuler
              </button>
              <button type="submit" className="btn-gold" disabled={submitting}>
                {entryMode === 'import_positions' ? <Upload size={15} /> : null}
                {submitting
                  ? 'Synchronisation...'
                  : entryMode === 'import_positions'
                    ? 'Importer & Actualiser Live'
                    : 'Enregistrer'}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
};
