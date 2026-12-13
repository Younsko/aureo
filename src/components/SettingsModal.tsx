import React, { useEffect, useRef, useState } from 'react';
import { Copy, Download, Lock, RefreshCw, Server, Smartphone, Trash2, Upload, X } from 'lucide-react';
import type { AppSettings, DisplayCurrency, ShariahStandard, SyncLog, TaxCountryCode } from '../../shared/types';
import { apiFetch } from '../utils/api';
import { applyTheme, getStoredThemePreference, type ThemePreference } from '../utils/theme';

interface NetworkInfo {
  hostname: string;
  port: number;
  localUrl: string;
  lanUrls: string[];
  tailscaleUrl: string | null;
  tailscaleDnsUrl: string | null;
}

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onUpdated: () => void;
  onThemeChanged: () => void;
  onTriggerLiveRefresh: () => Promise<void>;
  refreshing: boolean;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  settings,
  onUpdated,
  onThemeChanged,
  onTriggerLiveRefresh,
  refreshing,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [userName, setUserName] = useState(settings.user_name);
  const [country, setCountry] = useState<TaxCountryCode>(settings.country);
  const [currency, setCurrency] = useState<DisplayCurrency>(settings.currency);
  const [islamicMode, setIslamicMode] = useState<boolean>(settings.islamic_mode);
  const [shariahStandard, setShariahStandard] = useState<ShariahStandard>(settings.shariah_standard);
  const [themePref, setThemePref] = useState<ThemePreference>(() => getStoredThemePreference());
  const [autoMin, setAutoMin] = useState(String(settings.auto_refresh_minutes));
  const [newPin, setNewPin] = useState('');
  const [network, setNetwork] = useState<NetworkInfo | null>(null);
  const [logs, setLogs] = useState<SyncLog[]>([]);
  const [copied, setCopied] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [restoreMsg, setRestoreMsg] = useState('');

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) {
      setUserName(settings.user_name);
      setCountry(settings.country);
      setCurrency(settings.currency);
      setIslamicMode(settings.islamic_mode);
      setShariahStandard(settings.shariah_standard);
      setAutoMin(String(settings.auto_refresh_minutes));
      setConfirmClear(false);
      d.showModal();
      apiFetch<NetworkInfo>('/api/system/network').then(setNetwork).catch(() => {});
      apiFetch<SyncLog[]>('/api/sync-logs').then(setLogs).catch(() => {});
    } else if (!open && d.open) {
      d.close();
    }
  }, [open, settings]);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    const onCloseEvt = () => onClose();
    d.addEventListener('close', onCloseEvt);
    return () => d.removeEventListener('close', onCloseEvt);
  }, [onClose]);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        user_name: userName,
        country,
        currency,
        islamic_mode: islamicMode,
        shariah_standard: shariahStandard,
        auto_refresh_minutes: Number(autoMin) || 15,
        ...(newPin.trim() ? { new_pin: newPin.trim() } : {}),
      }),
    });
    setNewPin('');
    onUpdated();
    onClose();
  };

  const copyText = async (txt: string) => {
    await navigator.clipboard.writeText(txt).catch(() => {});
    setCopied(txt);
    setTimeout(() => setCopied(''), 1800);
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const res = await apiFetch<{ ok: boolean; accounts: number }>('/api/restore', {
        method: 'POST',
        body: JSON.stringify(json),
      });
      setRestoreMsg(`Sauvegarde restaurée (${res.accounts} comptes).`);
      onUpdated();
    } catch (err) {
      setRestoreMsg(err instanceof Error ? err.message : 'Fichier JSON invalide');
    }
  };

  return (
    <dialog ref={dialogRef} className="finary-dialog" aria-labelledby="settings-title">
      <div className="dialog-header">
        <h1 id="settings-title" style={{ fontSize: '1.12rem', fontWeight: 700 }}>
          Paramètres, Actualisation Live & Tailscale
        </h1>
        <button type="button" className="icon-btn" aria-label="Fermer" onClick={onClose}>
          <X size={16} />
        </button>
      </div>

      <div className="dialog-body" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <section style={{ background: '#18181E', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <Server size={16} color="var(--gold)" />
            <h2 style={{ fontSize: '0.94rem', fontWeight: 600 }}>Accès Local, Mobile & Tailscale</h2>
          </div>
          <p style={{ margin: '0 0 10px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            Le serveur écoute sur toutes les interfaces (`0.0.0.0`). Sur téléphone (Safari iOS / Chrome Android), ouvrez l’URL Tailscale puis faites « Ajouter à l’écran d’accueil » pour l’installer comme une app.
          </p>
          {network && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {[
                { label: 'Localhost (PC)', url: network.localUrl },
                ...(network.tailscaleUrl ? [{ label: 'Tailscale IP (Tel + PC)', url: network.tailscaleUrl }] : []),
                ...(network.tailscaleDnsUrl ? [{ label: 'Tailscale MagicDNS', url: network.tailscaleDnsUrl }] : []),
                ...network.lanUrls.map((u) => ({ label: 'Réseau local (Wi-Fi)', url: u })),
              ].map((entry) => (
                <div
                  key={entry.url}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '7px 10px',
                    borderRadius: 8,
                    background: '#0F0F13',
                    fontSize: '0.82rem',
                  }}
                >
                  <div>
                    <span style={{ color: 'var(--text-secondary)', marginRight: 8 }}>{entry.label} :</span>
                    <code style={{ color: 'var(--gold)' }}>{entry.url}</code>
                  </div>
                  <button type="button" className="icon-btn" onClick={() => copyText(entry.url)} aria-label="Copier URL">
                    <Copy size={13} /> {copied === entry.url ? 'Copié' : ''}
                  </button>
                </div>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10, fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Smartphone size={14} /> Compatible PWA Tel + PC avec interface tactile adaptative
            </div>
            <div>
              Astuce HTTPS & PWA iOS/Android partout : exécute{' '}
              <code style={{ color: 'var(--gold)' }}>tailscale serve --bg 3000</code> sur ce PC et lance{' '}
              <code style={{ color: 'var(--gold)' }}>install-autostart.ps1</code> pour qu’Aureo tourne même après redémarrage.
            </div>
          </div>
        </section>

        <form onSubmit={saveSettings} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="set-user">Nom affiché</label>
              <input id="set-user" value={userName} onChange={(e) => setUserName(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="set-theme">Thème de l’interface</label>
              <select
                id="set-theme"
                value={themePref}
                onChange={(e) => {
                  const p = e.target.value as ThemePreference;
                  setThemePref(p);
                  applyTheme(p);
                  onThemeChanged();
                }}
              >
                <option value="system">Système (Auto)</option>
                <option value="dark">Obsidian Emerald & Gold (Sombre)</option>
                <option value="light">Botanical Sage & Ivory (Clair)</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="set-country">Pays de résidence fiscale</label>
              <select id="set-country" value={country} onChange={(e) => setCountry(e.target.value as TaxCountryCode)}>
                <option value="FR">🇫🇷 France</option>
                <option value="BE">🇧🇪 Belgique</option>
                <option value="CH">🇨🇭 Suisse</option>
                <option value="UK">🇬🇧 Royaume-Uni</option>
                <option value="AE">🇦🇪 Émirats Arabes Unis</option>
                <option value="SA">🇸🇦 Arabie Saoudite</option>
                <option value="CA">🇨🇦 Canada</option>
                <option value="US">🇺🇸 États-Unis</option>
                <option value="DE">🇩🇪 Allemagne</option>
                <option value="MA">🇲🇦 Maroc</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="set-currency">Devise d’affichage</label>
              <select id="set-currency" value={currency} onChange={(e) => setCurrency(e.target.value as DisplayCurrency)}>
                <option value="EUR">EUR (€)</option>
                <option value="USD">USD ($)</option>
                <option value="CHF">CHF</option>
                <option value="GBP">GBP (£)</option>
                <option value="AED">AED</option>
                <option value="SAR">SAR</option>
                <option value="CAD">CAD ($)</option>
                <option value="MAD">MAD</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="set-refresh">Auto-refresh live (minutes)</label>
              <select id="set-refresh" value={autoMin} onChange={(e) => setAutoMin(e.target.value)}>
                <option value="1">Toutes les 1 min</option>
                <option value="5">Toutes les 5 min</option>
                <option value="15">Toutes les 15 min</option>
                <option value="30">Toutes les 30 min</option>
                <option value="60">Toutes les 60 min</option>
              </select>
            </div>
            <div className="field full" style={{ background: '#18181E', padding: 12, borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, cursor: 'pointer', color: 'var(--text-primary)' }}>
                <span>
                  <strong style={{ color: 'var(--gold)' }}>Mode Finance Islamique (Charia)</strong> — Screening, ETFs Halal (HIWS…), Zakat al-Mal & Purification
                </span>
                <input
                  type="checkbox"
                  checked={islamicMode}
                  onChange={(e) => setIslamicMode(e.target.checked)}
                />
              </label>
              {islamicMode && (
                <div style={{ marginTop: 10 }}>
                  <label htmlFor="set-shariah-std" style={{ display: 'block', marginBottom: 4 }}>Standard de conformité</label>
                  <select
                    id="set-shariah-std"
                    value={shariahStandard}
                    onChange={(e) => setShariahStandard(e.target.value as ShariahStandard)}
                    style={{ width: '100%' }}
                  >
                    <option value="AAOIFI">AAOIFI (30 % dette / 30 % cash / 5 %)</option>
                    <option value="MSCI">MSCI Islamic (33,33 % / 33,33 % / 5 %)</option>
                    <option value="FTSE">FTSE Shariah (33 % / 33 % / 5 %)</option>
                    <option value="DJIM">Dow Jones Islamic (33 % / 33 % / 5 %)</option>
                    <option value="CUSTOM">Personnalisé</option>
                  </select>
                </div>
              )}
            </div>
            <div className="field full">
              <label htmlFor="set-pin" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Lock size={13} /> Code PIN d’accès (optionnel, recommandé pour Tailscale) —{' '}
                {settings.has_pin ? 'Actif' : 'Désactivé'}
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  id="set-pin"
                  type="password"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  placeholder="Entrez un nouveau code PIN ou laissez vide"
                  style={{ flex: 1 }}
                />
                {settings.has_pin && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={async () => {
                      await apiFetch('/api/settings', { method: 'PATCH', body: JSON.stringify({ new_pin: '' }) });
                      onUpdated();
                    }}
                  >
                    Retirer le PIN
                  </button>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <a href="/api/backup" className="btn-secondary" style={{ textDecoration: 'none' }}>
                <Download size={14} /> Exporter JSON
              </a>
              <label className="btn-secondary" style={{ cursor: 'pointer' }}>
                <Upload size={14} /> Restaurer JSON
                <input type="file" accept=".json" hidden onChange={handleRestoreBackup} />
              </label>
              <button
                type="button"
                className="btn-secondary"
                onClick={async () => {
                  await onTriggerLiveRefresh();
                  apiFetch<SyncLog[]>('/api/sync-logs').then(setLogs).catch(() => {});
                }}
                disabled={refreshing}
              >
                <RefreshCw size={14} className={refreshing ? 'spin' : ''} /> Tester Refresh Live
              </button>
            </div>
            <button type="submit" className="btn-gold">
              Enregistrer
            </button>
          </div>
          {restoreMsg && <div style={{ fontSize: '0.82rem', color: 'var(--green)' }}>{restoreMsg}</div>}
        </form>

        <section>
          <h2 style={{ fontSize: '0.9rem', fontWeight: 600, marginBottom: 8 }}>
            Historique d’actualisation ({logs.length})
          </h2>
          <div style={{ maxHeight: 170, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {logs.length === 0 && (
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Aucune synchronisation enregistrée pour le moment.
              </p>
            )}
            {logs.map((l) => (
              <div
                key={l.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 10,
                  fontSize: '0.78rem',
                  padding: '7px 10px',
                  borderRadius: 8,
                  background: '#18181D',
                }}
              >
                <div>
                  <strong style={{ color: l.status === 'ok' ? 'var(--green)' : 'var(--gold)' }}>{l.source}</strong> ·{' '}
                  <span style={{ color: 'var(--text-secondary)' }}>{l.details}</span>
                </div>
                <span className="tabular" style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                  {l.duration_ms} ms
                </span>
              </div>
            ))}
          </div>
        </section>

        <section style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 14, display: 'flex', justifyContent: 'flex-end' }}>
          {!confirmClear ? (
            <button type="button" className="btn-secondary" style={{ color: 'var(--red)' }} onClick={() => setConfirmClear(true)}>
              <Trash2 size={14} /> Tout effacer (repartir de 0 €)
            </button>
          ) : (
            <button
              type="button"
              className="btn-secondary"
              style={{ background: 'var(--red-muted)', color: 'var(--red)', borderColor: 'var(--red)' }}
              onClick={async () => {
                await apiFetch('/api/settings/reset-empty', { method: 'POST' });
                onUpdated();
                onClose();
              }}
            >
              Confirmer : supprimer tous mes comptes & transactions
            </button>
          )}
        </section>
      </div>
    </dialog>
  );
};
