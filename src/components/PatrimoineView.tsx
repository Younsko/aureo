import React, { useMemo, useState } from 'react';
import { Pencil, Plus, PlugZap, RefreshCw, Trash2, Check, X } from 'lucide-react';
import type { Account, Asset, AssetCategory } from '../../shared/types';
import { apiFetch } from '../utils/api';
import { CATEGORY_CONFIG, formatEur, formatPct, formatSignedEur } from '../utils/format';
import { BrandLogo } from './BrandLogo';
import { HelpTip } from './HelpTip';

interface PatrimoineViewProps {
  accounts: Account[];
  assets: Asset[];
  hideBalances: boolean;
  onAddCategory: (cat: AssetCategory) => void;
  onRefreshData: () => void;
  onTriggerLiveRefresh: () => void;
  onOpenConnections?: () => void;
  refreshing: boolean;
}

export const PatrimoineView: React.FC<PatrimoineViewProps> = ({
  accounts,
  assets,
  hideBalances,
  onAddCategory,
  onRefreshData,
  onTriggerLiveRefresh,
  onOpenConnections,
  refreshing,
}) => {
  const [editingAssetId, setEditingAssetId] = useState<number | null>(null);
  const [editQty, setEditQty] = useState('');
  const [editBuy, setEditBuy] = useState('');
  const [editPrice, setEditPrice] = useState('');

  const grouped = useMemo(() => {
    const map = new Map<AssetCategory, { accounts: Account[]; total: number; isLiability: boolean }>();
    for (const acc of accounts) {
      const existing = map.get(acc.category) ?? {
        accounts: [],
        total: 0,
        isLiability: Boolean(acc.is_liability),
      };
      existing.accounts.push(acc);
      existing.total += acc.balance;
      map.set(acc.category, existing);
    }
    return [...map.entries()];
  }, [accounts]);

  const startEdit = (a: Asset) => {
    setEditingAssetId(a.id);
    setEditQty(String(a.quantity));
    setEditBuy(String(a.buy_price));
    setEditPrice(String(a.current_price));
  };

  const saveEdit = async (a: Asset) => {
    await apiFetch(`/api/assets/${a.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        quantity: Number(editQty),
        buy_price: Number(editBuy),
        current_price: Number(editPrice),
        price_eur: Number(editPrice),
      }),
    });
    setEditingAssetId(null);
    onRefreshData();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: '1.35rem', fontWeight: 700 }}>Mon Patrimoine</h1>
          <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Toutes vos enveloppes, positions live (Yahoo Finance & CoinGecko) et passifs
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {onOpenConnections && (
            <button type="button" className="btn-secondary" onClick={onOpenConnections}>
              <PlugZap size={15} color="var(--emerald)" /> Connexions API
            </button>
          )}
          <button type="button" className="btn-secondary" onClick={onTriggerLiveRefresh} disabled={refreshing}>
            <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
            {refreshing ? 'Actualisation...' : 'Actualiser les cours'}
          </button>
          <button type="button" className="btn-gold" onClick={() => onAddCategory('pea')}>
            <Plus size={15} /> Ajouter un actif
          </button>
        </div>
      </div>

      {grouped.length === 0 && (
        <div className="card" style={{ textAlign: 'center', padding: 40 }}>
          <p style={{ color: 'var(--text-secondary)', marginBottom: 16 }}>
            Votre patrimoine est vide. Ajoutez un premier compte ou actif !
          </p>
          <button type="button" className="btn-gold" onClick={() => onAddCategory('checking')}>
            <Plus size={15} /> Compléter mon patrimoine
          </button>
        </div>
      )}

      {grouped.map(([category, group]) => {
        const cfg = CATEGORY_CONFIG[category];
        return (
          <section key={category} className="card">
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span
                  style={{
                    width: 11,
                    height: 11,
                    borderRadius: '50%',
                    background: cfg?.color || '#E8C082',
                  }}
                />
                <h2 className="card-title" style={{ fontSize: '1.04rem' }}>
                  {cfg?.label || category}
                </h2>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  ({group.accounts.length} compte{group.accounts.length > 1 ? 's' : ''})
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span
                  className="tabular"
                  style={{
                    fontSize: '1.08rem',
                    fontWeight: 700,
                    color: group.isLiability ? 'var(--red)' : 'var(--text-primary)',
                  }}
                >
                  {group.isLiability ? `-${formatEur(group.total, hideBalances)}` : formatEur(group.total, hideBalances)}
                </span>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Ajouter dans ${cfg?.label}`}
                  onClick={() => onAddCategory(category)}
                >
                  <Plus size={15} />
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {group.accounts.map((acc) => {
                const accAssets = assets.filter((a) => a.account_id === acc.id);
                return (
                  <div
                    key={acc.id}
                    className="surface-soft"
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                        marginBottom: accAssets.length > 0 ? 10 : 0,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <BrandLogo name={acc.institution || acc.name} size={28} />
                        <div>
                          <span style={{ fontWeight: 600 }}>{acc.name}</span>
                          {acc.institution && (
                            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginLeft: 8 }}>
                              · {acc.institution}
                            </span>
                          )}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span className="tabular" style={{ fontWeight: 700 }}>
                          {formatEur(acc.balance, hideBalances)}
                        </span>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Supprimer le compte ${acc.name}`}
                          onClick={async () => {
                            await apiFetch(`/api/accounts/${acc.id}`, { method: 'DELETE' });
                            onRefreshData();
                          }}
                        >
                          <Trash2 size={14} color="var(--red)" />
                        </button>
                      </div>
                    </div>

                    {accAssets.length > 0 && (
                      <div className="table-wrapper" tabIndex={0} role="region" aria-label={`Positions de ${acc.name}`}>
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Actif</th>
                              <th>Qté</th>
                              <th>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                  PRU
                                  <HelpTip
                                    label="Prix de Revient Unitaire"
                                    text="Prix moyen d’achat d’une part (incluant tes frais de courtage). Il sert à calculer ta plus-value réelle."
                                  />
                                </span>
                              </th>
                              <th>Cours (€)</th>
                              <th>Valeur</th>
                              <th>Plus-value</th>
                              <th>Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {accAssets.map((asset) => {
                              const val = asset.quantity * asset.price_eur;
                              const cost = asset.quantity * asset.buy_price;
                              const gain = val - cost;
                              const gainPct = cost > 0 ? (gain / cost) * 100 : 0;
                              const isEditing = editingAssetId === asset.id;

                              return (
                                <tr key={asset.id}>
                                  <td data-label="Actif">
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                                      <span style={{ fontWeight: 600 }}>{asset.name}</span>
                                      {asset.wallet_address ? (
                                        <span className="cred-badge is-onchain">On-Chain</span>
                                      ) : asset.ticker || asset.coingecko_id ? (
                                        <span className="cred-badge is-live">Live</span>
                                      ) : (
                                        <span className="cred-badge">Manuel</span>
                                      )}
                                    </div>
                                    <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: 2 }}>
                                      {asset.ticker || asset.coingecko_id || 'Saisie manuelle'}
                                      {asset.last_refreshed_at && (
                                        <> · MAJ {new Date(asset.last_refreshed_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</>
                                      )}
                                    </div>
                                  </td>
                                  <td data-label="Qté" className="tabular">
                                    {isEditing ? (
                                      <input
                                        type="number"
                                        step="any"
                                        value={editQty}
                                        onChange={(e) => setEditQty(e.target.value)}
                                        style={{ width: 80, padding: '4px 6px', background: 'var(--bg-input)', border: '1px solid var(--emerald)', borderRadius: 6 }}
                                      />
                                    ) : (
                                      asset.quantity
                                    )}
                                  </td>
                                  <td data-label="PRU" className="tabular">
                                    {isEditing ? (
                                      <input
                                        type="number"
                                        step="any"
                                        value={editBuy}
                                        onChange={(e) => setEditBuy(e.target.value)}
                                        style={{ width: 85, padding: '4px 6px', background: 'var(--bg-input)', border: '1px solid var(--emerald)', borderRadius: 6 }}
                                      />
                                    ) : (
                                      formatEur(asset.buy_price, hideBalances, 2)
                                    )}
                                  </td>
                                  <td data-label="Cours (€)" className="tabular">
                                    {isEditing ? (
                                      <input
                                        type="number"
                                        step="any"
                                        value={editPrice}
                                        onChange={(e) => setEditPrice(e.target.value)}
                                        style={{ width: 85, padding: '4px 6px', background: 'var(--bg-input)', border: '1px solid var(--emerald)', borderRadius: 6 }}
                                      />
                                    ) : (
                                      formatEur(asset.price_eur, hideBalances, 2)
                                    )}
                                  </td>
                                  <td data-label="Valeur" className="tabular" style={{ fontWeight: 600 }}>
                                    {formatEur(val, hideBalances)}
                                  </td>
                                  <td data-label="Plus-value" className="tabular">
                                    <span style={{ color: gain >= 0 ? 'var(--green)' : 'var(--red)', fontWeight: 600 }}>
                                      {formatSignedEur(gain, hideBalances)}
                                    </span>{' '}
                                    <span className={gain >= 0 ? 'badge-pos' : 'badge-neg'}>
                                      {formatPct(gainPct, hideBalances)}
                                    </span>
                                  </td>
                                  <td data-label="Actions">
                                    <div style={{ display: 'flex', gap: 6 }}>
                                      {isEditing ? (
                                        <>
                                          <button type="button" className="icon-btn" aria-label="Valider" onClick={() => saveEdit(asset)}>
                                            <Check size={14} color="var(--green)" />
                                          </button>
                                          <button type="button" className="icon-btn" aria-label="Annuler" onClick={() => setEditingAssetId(null)}>
                                            <X size={14} />
                                          </button>
                                        </>
                                      ) : (
                                        <>
                                          <button type="button" className="icon-btn" aria-label={`Modifier ${asset.name}`} onClick={() => startEdit(asset)}>
                                            <Pencil size={13} />
                                          </button>
                                          <button
                                            type="button"
                                            className="icon-btn"
                                            aria-label={`Supprimer ${asset.name}`}
                                            onClick={async () => {
                                              await apiFetch(`/api/assets/${asset.id}`, { method: 'DELETE' });
                                              onRefreshData();
                                            }}
                                          >
                                            <Trash2 size={13} color="var(--red)" />
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
};
