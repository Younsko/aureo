import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Lock,
  Monitor,
  Moon,
  MoonStar,
  RefreshCw,
  Server,
  Shield,
  Sliders,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  X,
  PlugZap,
} from 'lucide-react';
import type { AppSettings, DisplayCurrency, ShariahStandard, SyncLog, TaxCountryCode, UiMode } from '../../shared/types';
import { apiFetch } from '../utils/api';
import { applyTheme, getStoredThemePreference, type ThemePreference } from '../utils/theme';
import { AureoSelect } from './AureoSelect';
import { AureoSwitch } from './AureoSwitch';
import { ConnectionsPane } from './ConnectionsPane';

interface NetworkInfo {
  hostname: string;
  port: number;
  localUrl: string;
  lanUrls: string[];
  tailscaleUrl: string | null;
  tailscaleDnsUrl: string | null;
}

export type SettingsSection = 'general' | 'connections' | 'islamic' | 'network' | 'security';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onUpdated: () => void;
  onThemeChanged: () => void;
  onTriggerLiveRefresh: () => Promise<void>;
  refreshing: boolean;
  onReopenOnboarding?: () => void;
  initialSection?: SettingsSection;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  settings,
  onUpdated,
  onThemeChanged,
  onTriggerLiveRefresh,
  refreshing,
  onReopenOnboarding,
  initialSection = 'general',
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [userName, setUserName] = useState(settings.user_name);
  const [country, setCountry] = useState<TaxCountryCode>(settings.country);
  const [currency, setCurrency] = useState<DisplayCurrency>(settings.currency);
  const [uiMode, setUiMode] = useState<UiMode>(settings.ui_mode);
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
      setSection(initialSection);
      setUserName(settings.user_name);
      setCountry(settings.country);
      setCurrency(settings.currency);
      setUiMode(settings.ui_mode);
      setIslamicMode(settings.islamic_mode);
      setShariahStandard(settings.shariah_standard);
      setThemePref(getStoredThemePreference());
      setAutoMin(String(settings.auto_refresh_minutes));
      setConfirmClear(false);
      setRestoreMsg('');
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

  const saveSettings = async (e?: React.FormEvent) => {
    e?.preventDefault();
    await apiFetch('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        user_name: userName,
        country,
        currency,
        ui_mode: uiMode,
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

  const selectTheme = (p: ThemePreference) => {
    setThemePref(p);
    applyTheme(p);
    onThemeChanged();
  };

  return (
    <dialog ref={dialogRef} className="finary-dialog dialog-settings" aria-labelledby="settings-title">
      <div className="dialog-header">
        <div>
          <h1 id="settings-title" style={{ fontSize: '1.12rem', fontWeight: 700 }}>
            Paramètres Aureo
          </h1>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: 2 }}>
            Thème, fiscalité multi-pays, finance islamique & accès distant
          </div>
        </div>
        <button type="button" className="icon-btn" aria-label="Fermer" onClick={onClose}>
          <X size={16} />
        </button>
      </div>

      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Sections paramètres">
          {(
            [
              ['general', 'Général & Thème', <Sliders size={16} />],
              ['connections', 'Connexions API', <PlugZap size={16} />],
              ['islamic', 'Finance Islamique', <MoonStar size={16} />],
              ['network', 'Réseau & Tailscale', <Server size={16} />],
              ['security', 'Sécurité & Données', <Shield size={16} />],
            ] as const
          ).map(([id, label, icon]) => (
            <button
              key={id}
              type="button"
              className="nav-item-btn"
              aria-current={section === id ? 'page' : undefined}
              onClick={() => setSection(id)}
            >
              {icon}
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <form onSubmit={saveSettings} className="settings-pane">
          {section === 'general' && (
            <>
              <div>
                <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>
                  Apparence
                </div>
                <div className="theme-cards-3">
                  <button
                    type="button"
                    className={`theme-card-btn ${themePref === 'system' ? 'is-active' : ''}`}
                    onClick={() => selectTheme('system')}
                  >
                    <Monitor size={18} color="var(--emerald)" />
                    <strong style={{ fontSize: '0.84rem' }}>Auto</strong>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Suit ton OS</span>
                  </button>
                  <button
                    type="button"
                    className={`theme-card-btn ${themePref === 'dark' ? 'is-active' : ''}`}
                    onClick={() => selectTheme('dark')}
                  >
                    <Moon size={18} color="var(--gold)" />
                    <strong style={{ fontSize: '0.84rem' }}>Obsidian</strong>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Sombre & Émeraude</span>
                  </button>
                  <button
                    type="button"
                    className={`theme-card-btn ${themePref === 'light' ? 'is-active' : ''}`}
                    onClick={() => selectTheme('light')}
                  >
                    <Sun size={18} color="var(--emerald)" />
                    <strong style={{ fontSize: '0.84rem' }}>Botanical</strong>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Clair & Sauge</span>
                  </button>
                </div>
              </div>

              <div className="form-grid">
                <div className="field">
                  <label htmlFor="set-user">Nom affiché</label>
                  <input id="set-user" value={userName} onChange={(e) => setUserName(e.target.value)} />
                </div>

                <div className="field">
                  <label>Auto-refresh live</label>
                  <AureoSelect
                    ariaLabel="Fréquence d'actualisation"
                    value={autoMin}
                    onChange={setAutoMin}
                    options={[
                      { value: '1', label: 'Toutes les 1 min' },
                      { value: '5', label: 'Toutes les 5 min' },
                      { value: '15', label: 'Toutes les 15 min' },
                      { value: '30', label: 'Toutes les 30 min' },
                      { value: '60', label: 'Toutes les 60 min' },
                    ]}
                  />
                </div>

                <div className="field">
                  <label>Pays de résidence fiscale</label>
                  <AureoSelect
                    ariaLabel="Pays de résidence fiscale"
                    value={country}
                    onChange={(v) => setCountry(v as TaxCountryCode)}
                    options={[
                      { value: 'FR', label: 'France' },
                      { value: 'BE', label: 'Belgique' },
                      { value: 'CH', label: 'Suisse' },
                      { value: 'UK', label: 'Royaume-Uni' },
                      { value: 'AE', label: 'Émirats Arabes Unis' },
                      { value: 'SA', label: 'Arabie Saoudite' },
                      { value: 'CA', label: 'Canada' },
                      { value: 'US', label: 'États-Unis' },
                      { value: 'DE', label: 'Allemagne' },
                      { value: 'MA', label: 'Maroc' },
                    ]}
                  />
                </div>

                <div className="field">
                  <label>Devise d’affichage</label>
                  <AureoSelect
                    ariaLabel="Devise d'affichage"
                    value={currency}
                    onChange={(v) => setCurrency(v as DisplayCurrency)}
                    options={[
                      { value: 'EUR', label: 'EUR (€)' },
                      { value: 'USD', label: 'USD ($)' },
                      { value: 'CHF', label: 'CHF' },
                      { value: 'GBP', label: 'GBP (£)' },
                      { value: 'AED', label: 'AED' },
                      { value: 'SAR', label: 'SAR' },
                      { value: 'CAD', label: 'CAD ($)' },
                      { value: 'MAD', label: 'MAD' },
                    ]}
                  />
                </div>
              </div>

              <div className="surface-soft" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>Niveau d’interface</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                    Simple (épuré débutant) ou Expert (Look-Through, Health Check, fiscalité)
                  </div>
                </div>
                <div className="pill-group" role="group" aria-label="Mode Simple ou Expert">
                  <button type="button" className={`pill-btn ${uiMode === 'simple' ? 'active' : ''}`} onClick={() => setUiMode('simple')}>
                    Simple
                  </button>
                  <button type="button" className={`pill-btn ${uiMode === 'expert' ? 'active' : ''}`} onClick={() => setUiMode('expert')}>
                    Expert
                  </button>
                </div>
              </div>

              {onReopenOnboarding && (
                <div>
                  <button type="button" className="btn-secondary" onClick={onReopenOnboarding}>
                    <Sparkles size={14} color="var(--emerald)" /> Relancer l’assistant de démarrage (Onboarding)
                  </button>
                </div>
              )}
            </>
          )}

          {section === 'connections' && <ConnectionsPane onSynced={onUpdated} />}

          {section === 'islamic' && (
            <>
              <AureoSwitch
                id="sw-islamic"
                checked={islamicMode}
                onChange={setIslamicMode}
                label="Activer le Mode Finance Islamique"
                description="Ajoute l'onglet Charia (Screening AAOIFI/MSCI, ETFs Halal dont HIWS, Zakat al-Mal live, Purification) et filtre les produits à Riba."
              />

              {islamicMode && (
                <div className="surface-soft" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 600 }}>Standard de conformité par défaut</div>
                  <div className="pill-group" style={{ flexWrap: 'wrap' }}>
                    {(['AAOIFI', 'MSCI', 'FTSE', 'DJIM', 'CUSTOM'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        className={`pill-btn ${shariahStandard === s ? 'active' : ''}`}
                        onClick={() => setShariahStandard(s)}
                      >
                        {s === 'CUSTOM' ? 'Personnalisé' : s}
                      </button>
                    ))}
                  </div>
                  <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    Tu pourras affiner les 3 seuils (Dette, Cash, Revenus non conformes) directement dans l’onglet Charia.
                  </p>
                </div>
              )}
            </>
          )}

          {section === 'network' && (
            <>
              <div className="surface-soft" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>URLs d’accès (Tel + PC + Tailscale)</div>
                <p style={{ margin: 0, fontSize: '0.79rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  Écoute sur <code>0.0.0.0</code>. Sur iOS/Android, ouvre l’URL Tailscale puis fais « Ajouter à l’écran d’accueil ».
                </p>
                {network && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {[
                      { label: 'Localhost', url: network.localUrl },
                      ...(network.tailscaleUrl ? [{ label: 'Tailscale IP', url: network.tailscaleUrl }] : []),
                      ...(network.tailscaleDnsUrl ? [{ label: 'MagicDNS', url: network.tailscaleDnsUrl }] : []),
                      ...network.lanUrls.map((u) => ({ label: 'Wi-Fi (LAN)', url: u })),
                    ].map((entry) => (
                      <div
                        key={entry.url}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          padding: '8px 11px',
                          borderRadius: 10,
                          background: 'var(--bg-card)',
                          border: '1px solid var(--border-subtle)',
                          fontSize: '0.81rem',
                        }}
                      >
                        <div>
                          <span style={{ color: 'var(--text-secondary)', marginRight: 8 }}>{entry.label} :</span>
                          <code style={{ color: 'var(--emerald)', fontWeight: 600 }}>{entry.url}</code>
                        </div>
                        <button type="button" className="icon-btn" onClick={() => copyText(entry.url)} aria-label="Copier">
                          <Copy size={13} /> {copied === entry.url ? 'Copié' : ''}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Smartphone size={14} /> HTTPS partout : <code>tailscale serve --bg 3000</code> · Auto-start : <code>install-autostart.ps1</code>
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>Journal des syncs ({logs.length})</span>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={async () => {
                      await onTriggerLiveRefresh();
                      apiFetch<SyncLog[]>('/api/sync-logs').then(setLogs).catch(() => {});
                    }}
                    disabled={refreshing}
                  >
                    <RefreshCw size={13} className={refreshing ? 'spin' : ''} /> Tester Sync Live
                  </button>
                </div>
                <div style={{ maxHeight: 150, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {logs.map((l) => (
                    <div
                      key={l.id}
                      className="surface-soft"
                      style={{ padding: '8px 11px', display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}
                    >
                      <span>
                        <strong style={{ color: l.status === 'ok' ? 'var(--green)' : 'var(--gold)' }}>{l.source}</strong> ·{' '}
                        <span style={{ color: 'var(--text-secondary)' }}>{l.details}</span>
                      </span>
                      <span className="tabular" style={{ color: 'var(--text-muted)' }}>{l.duration_ms} ms</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {section === 'security' && (
            <>
              <div className="field">
                <label htmlFor="set-pin" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Lock size={13} /> Code PIN d’accès (Tailscale) — {settings.has_pin ? 'Actif' : 'Désactivé'}
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    id="set-pin"
                    type="password"
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value)}
                    placeholder="Nouveau code PIN (laisser vide pour ne pas changer)"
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
                      Retirer
                    </button>
                  )}
                </div>
              </div>

              <div className="surface-soft" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>Sauvegarde & Restauration SQLite / JSON</div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <a href="/api/backup" className="btn-secondary" style={{ textDecoration: 'none' }}>
                    <Download size={14} /> Exporter JSON
                  </a>
                  <label className="btn-secondary" style={{ cursor: 'pointer' }}>
                    <Upload size={14} /> Restaurer JSON
                    <input type="file" accept=".json" hidden onChange={handleRestoreBackup} />
                  </label>
                </div>
                {restoreMsg && <div style={{ fontSize: '0.82rem', color: 'var(--green)' }}>{restoreMsg}</div>}
              </div>

              <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid var(--border-subtle)' }}>
                {!confirmClear ? (
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ color: 'var(--red)' }}
                    onClick={() => setConfirmClear(true)}
                  >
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
                    Confirmer la suppression définitive
                  </button>
                )}
              </div>
            </>
          )}

          <div
            style={{
              marginTop: 'auto',
              paddingTop: 14,
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 10,
            }}
          >
            <button type="button" className="btn-secondary" onClick={onClose}>
              Fermer
            </button>
            {section !== 'connections' && (
              <button type="submit" className="btn-gold">
                Enregistrer
              </button>
            )}
          </div>
        </form>
      </div>
    </dialog>
  );
};
