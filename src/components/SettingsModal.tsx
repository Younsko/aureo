import React, { useEffect, useRef, useState } from 'react';
import { Copy, Download, Lock, RefreshCw, RotateCcw, Server, Smartphone, Trash2, X } from 'lucide-react';
import type { AppSettings, SyncLog } from '../../shared/types';
import { apiFetch } from '../utils/api';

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
  onTriggerLiveRefresh: () => Promise<void>;
  refreshing: boolean;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  settings,
  onUpdated,
  onTriggerLiveRefresh,
  refreshing,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [userName, setUserName] = useState(settings.user_name);
  const [autoMin, setAutoMin] = useState(String(settings.auto_refresh_minutes));
  const [newPin, setNewPin] = useState('');
  const [network, setNetwork] = useState<NetworkInfo | null>(null);
  const [logs, setLogs] = useState<SyncLog[]>([]);
  const [copied, setCopied] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) {
      setUserName(settings.user_name);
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
        {/* Tailscale & Mobile PWA URLs */}
        <section style={{ background: '#18181E', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <Server size={16} color="var(--gold)" />
            <h2 style={{ fontSize: '0.94rem', fontWeight: 600 }}>Accès Local, Mobile & Tailscale</h2>
          </div>
          <p style={{ margin: '0 0 10px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            Le serveur écoute sur toutes les interfaces (`0.0.0.0`). Sur téléphone (Safari iOS / Chrome Android), ouvrez l’URL Tailscale puis faites « Ajouter à l’écran d’accueil » pour l’installer comme une app native.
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 10, fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            <Smartphone size={14} /> Compatible PWA Tel + PC avec interface tactile adaptative
          </div>
        </section>

        {/* General + Auto-refresh + PIN */}
        <form onSubmit={saveSettings} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="set-user">Nom affiché</label>
              <input id="set-user" value={userName} onChange={(e) => setUserName(e.target.value)} />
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
            <div className="field full">
              <label htmlFor="set-pin" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Lock size={13} /> Code PIN d’accès (optionnel, utile via Tailscale) —{' '}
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
        </form>

        {/* Sync Logs */}
        <section>
          <h2 style={{ fontSize: '0.9rem', fontWeight: 600, marginBottom: 8 }}>
            Historique d’actualisation ({logs.length})
          </h2>
          <div style={{ maxHeight: 170, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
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

        {/* Reset / Empty Portfolio */}
        <section style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            className="btn-secondary"
            onClick={async () => {
              await apiFetch('/api/settings/restore-demo', { method: 'POST' });
              onUpdated();
              onClose();
            }}
          >
            <RotateCcw size={14} /> Restaurer données démo
          </button>

          {!confirmClear ? (
            <button type="button" className="btn-secondary" style={{ color: 'var(--red)' }} onClick={() => setConfirmClear(true)}>
              <Trash2 size={14} /> Vider la démo (démarrer à zéro)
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
              Confirmer : tout effacer et partir de 0 €
            </button>
          )}
        </section>
      </div>
    </dialog>
  );
};
