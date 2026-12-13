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
}

const WEALTH_TILES: { category: AssetCategory; icon: React.ReactNode }[] = [
  { category: 'checking', icon: <CreditCard size={24} color="#E8C082" /> },
  { category: 'savings', icon: <PiggyBank size={24} color="#34D399" /> },
  { category: 'real_estate', icon: <Building2 size={24} color="#A78BFA" /> },
  { category: 'loan', icon: <FileCheck2 size={24} color="#EF4444" /> },
  { category: 'assurance_vie', icon: <Landmark size={24} color="#F472B6" /> },
  { category: 'pea', icon: <TrendingUp size={24} color="#E8C082" /> },
  { category: 'cto', icon: <TrendingUp size={24} color="#818CF8" /> },
  { category: 'startup', icon: <Rocket size={24} color="#38BDF8" /> },
  { category: 'crypto', icon: <Bitcoin size={24} color="#FB923C" /> },
  { category: 'metals', icon: <Coins size={24} color="#FBBF24" /> },
  { category: 'other', icon: <MoreHorizontal size={24} color="#94A3B8" /> },
];

export const CompleteWealthModal: React.FC<CompleteWealthModalProps> = ({
  open,
  onClose,
  accounts,
  onSaved,
  initialCategory = null,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selectedCat, setSelectedCat] = useState<AssetCategory | null>(initialCategory);
  const [mode, setMode] = useState<'asset' | 'account'>('asset');
  const [accountId, setAccountId] = useState<string>('');
  const [newAccountName, setNewAccountName] = useState('');
  const [institution, setInstitution] = useState('');
  const [assetName, setAssetName] = useState('');
  const [ticker, setTicker] = useState('');
  const [coingeckoId, setCoingeckoId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [buyPrice, setBuyPrice] = useState('');
  const [currentPrice, setCurrentPrice] = useState('');
  const [currency, setCurrency] = useState('EUR');
  const [dividendYield, setDividendYield] = useState('0');
  const [feePct, setFeePct] = useState('0');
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
      setError('');
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open, initialCategory]);

  // Light dismiss fallback for browsers without closedby="any"
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    const handleCancel = () => {
      onClose();
    };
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
    if (matching.length > 0) {
      setAccountId(String(matching[0].id));
      setMode('asset');
    } else {
      setAccountId('new');
      setNewAccountName(CATEGORY_CONFIG[selectedCat].label);
      setMode('asset');
    }
    setAssetName('');
    setTicker('');
    setCoingeckoId('');
    setQuantity('1');
    setBuyPrice('');
    setCurrentPrice('');
    setSearchQ('');
    setSearchResults([]);
  }, [selectedCat, accounts]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCat) return;
    setError('');
    setSubmitting(true);

    try {
      let targetAccountId = Number(accountId);
      if (accountId === 'new' || mode === 'account') {
        const createdAcc = await apiFetch<Account>('/api/accounts', {
          method: 'POST',
          body: JSON.stringify({
            name: newAccountName.trim() || CATEGORY_CONFIG[selectedCat].label,
            institution: institution.trim(),
            category: selectedCat,
            currency,
            balance: Number(currentPrice || buyPrice) || 0,
            is_liability: selectedCat === 'loan' ? 1 : 0,
          }),
        });
        targetAccountId = createdAcc.id;
      }

      if (mode === 'asset') {
        await apiFetch('/api/assets', {
          method: 'POST',
          body: JSON.stringify({
            account_id: targetAccountId,
            name: assetName.trim() || newAccountName.trim() || CATEGORY_CONFIG[selectedCat].label,
            ticker: ticker.trim() || null,
            coingecko_id: coingeckoId.trim() || null,
            category: selectedCat,
            quantity: Number(quantity) || 1,
            buy_price: Number(buyPrice) || Number(currentPrice) || 0,
            current_price: Number(currentPrice) || Number(buyPrice) || 0,
            currency,
            annual_dividend_yield: Number(dividendYield) || 0,
            annual_fee_pct: Number(feePct) || 0,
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

  return (
    <dialog
      ref={dialogRef}
      className="finary-dialog"
      aria-labelledby="complete-wealth-title"
    >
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
            {selectedCat ? CATEGORY_CONFIG[selectedCat].label : 'Compléter mon patrimoine'}
          </h1>
        </div>
        <button type="button" className="icon-btn" aria-label="Fermer" onClick={onClose}>
          <X size={17} />
        </button>
      </div>

      <div className="dialog-body">
        {!selectedCat ? (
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
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {supportsLiveTicker && (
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
                    placeholder="Ex: CW8.PA, Apple, Bitcoin, Solana, S&P 500, Gold..."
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
                      placeholder="Ex: PEA BoursoBank"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="new-acc-inst">Établissement</label>
                    <input
                      id="new-acc-inst"
                      value={institution}
                      onChange={(e) => setInstitution(e.target.value)}
                      placeholder="Ex: Fortuneo, Kraken, Ledger..."
                    />
                  </div>
                </>
              )}

              <div className="field">
                <label htmlFor="asset-name">Nom de l’actif / position</label>
                <input
                  id="asset-name"
                  required
                  autoFocus
                  value={assetName}
                  onChange={(e) => setAssetName(e.target.value)}
                  placeholder={selectedCat === 'loan' ? 'Ex: Prêt Résidence Principale' : 'Ex: Amundi MSCI World'}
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
                      placeholder="CW8.PA, AAPL, NVDA, GOLD.PA..."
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

              <div className="field">
                <label htmlFor="asset-buy">PRU / Montant initial (€)</label>
                <input
                  id="asset-buy"
                  type="number"
                  step="any"
                  value={buyPrice}
                  onChange={(e) => setBuyPrice(e.target.value)}
                  placeholder="Prix d'achat unitaire"
                />
              </div>

              <div className="field">
                <label htmlFor="asset-curr">Valeur actuelle unitaire (si manuel)</label>
                <input
                  id="asset-curr"
                  type="number"
                  step="any"
                  value={currentPrice}
                  onChange={(e) => setCurrentPrice(e.target.value)}
                  placeholder="Auto si ticker/crypto live"
                />
              </div>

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
            </div>

            {error && (
              <div style={{ color: 'var(--red)', fontSize: '0.84rem', fontWeight: 500 }}>{error}</div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
              <button type="button" className="btn-secondary" onClick={onClose}>
                Annuler
              </button>
              <button type="submit" className="btn-gold" disabled={submitting}>
                {submitting ? 'Enregistrement...' : 'Ajouter au patrimoine'}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
};
