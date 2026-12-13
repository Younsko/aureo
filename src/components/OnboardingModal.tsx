import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Compass, Globe2, Monitor, Moon, Sparkles, Sun, X } from 'lucide-react';
import type {
  AppSettings,
  AssetCategory,
  DisplayCurrency,
  ShariahStandard,
  TaxCountryCode,
  UiMode,
} from '../../shared/types';
import { apiFetch } from '../utils/api';
import { applyTheme, getStoredThemePreference, type ThemePreference } from '../utils/theme';
import { AureoSelect } from './AureoSelect';
import { AureoSwitch } from './AureoSwitch';
import { BrandLogo } from './BrandLogo';

interface OnboardingModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onCompleted: () => void;
  onThemeChanged: () => void;
  onQuickAddAccount: (cat: AssetCategory, institution: string) => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  open,
  onClose,
  settings,
  onCompleted,
  onThemeChanged,
  onQuickAddAccount,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(1);
  const [country, setCountry] = useState<TaxCountryCode>(settings.country);
  const [currency, setCurrency] = useState<DisplayCurrency>(settings.currency);
  const [uiMode, setUiMode] = useState<UiMode>(settings.ui_mode);
  const [themePref, setThemePref] = useState<ThemePreference>(() => getStoredThemePreference());
  const [islamicMode, setIslamicMode] = useState<boolean>(settings.islamic_mode);
  const [shariahStandard, setShariahStandard] = useState<ShariahStandard>(settings.shariah_standard);
  const [goal, setGoal] = useState<string>('growth');

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) {
      setStep(1);
      setCountry(settings.country);
      setCurrency(settings.currency);
      setUiMode(settings.ui_mode);
      setIslamicMode(settings.islamic_mode);
      setShariahStandard(settings.shariah_standard);
      d.showModal();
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

  const finishAndSave = async (launchBroker?: { cat: AssetCategory; inst: string }) => {
    await apiFetch('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        country,
        currency,
        ui_mode: uiMode,
        islamic_mode: islamicMode,
        shariah_standard: shariahStandard,
        onboarding_done: true,
      }),
    });
    onCompleted();
    onClose();
    if (launchBroker) {
      onQuickAddAccount(launchBroker.cat, launchBroker.inst);
    }
  };

  return (
    <dialog ref={dialogRef} className="finary-dialog dialog-stable" aria-labelledby="onboarding-title">
      <div className="dialog-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <img src="/icon-192.png" alt="" width="28" height="28" style={{ borderRadius: 8 }} />
          <div>
            <h1 id="onboarding-title" style={{ fontSize: '1.1rem', fontWeight: 700 }}>
              Bienvenue sur Aureo — Étape {step}/4
            </h1>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              Personnalise ton espace en 30 secondes (modifiable à tout moment)
            </div>
          </div>
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label="Passer"
          onClick={() => finishAndSave()}
        >
          <X size={16} />
        </button>
      </div>

      {/* Progress Bar */}
      <div style={{ height: 3, background: 'var(--bg-surface-soft)' }}>
        <div
          style={{
            width: `${(step / 4) * 100}%`,
            height: '100%',
            background: 'var(--emerald)',
            transition: 'width 0.25s ease',
          }}
        />
      </div>

      <div className="dialog-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {step === 1 && (
          <div className="view-fade">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Globe2 size={18} color="var(--emerald)" />
              <h2 style={{ fontSize: '1.08rem', fontWeight: 700 }}>Où résides-tu fiscalement ?</h2>
            </div>
            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Aureo adapte automatiquement les enveloppes (PEA/CTO, ISA, CELI, 0 % EAU/KSA), les simulations fiscales et la devise d’affichage.
            </p>
            <div className="form-grid">
              <div className="field">
                <label>Pays fiscal</label>
                <AureoSelect
                  ariaLabel="Pays fiscal"
                  value={country}
                  onChange={(v) => {
                    const code = v as TaxCountryCode;
                    setCountry(code);
                    if (code === 'CH') setCurrency('CHF');
                    else if (code === 'UK') setCurrency('GBP');
                    else if (code === 'US') setCurrency('USD');
                    else if (code === 'AE') setCurrency('AED');
                    else if (code === 'SA') setCurrency('SAR');
                    else if (code === 'CA') setCurrency('CAD');
                    else if (code === 'MA') setCurrency('MAD');
                    else setCurrency('EUR');
                  }}
                  options={[
                    { value: 'FR', label: '🇫🇷 France' },
                    { value: 'BE', label: '🇧🇪 Belgique' },
                    { value: 'CH', label: '🇨🇭 Suisse' },
                    { value: 'UK', label: '🇬🇧 Royaume-Uni' },
                    { value: 'AE', label: '🇦🇪 Émirats Arabes Unis' },
                    { value: 'SA', label: '🇸🇦 Arabie Saoudite' },
                    { value: 'CA', label: '🇨🇦 Canada' },
                    { value: 'US', label: '🇺🇸 États-Unis' },
                    { value: 'DE', label: '🇩🇪 Allemagne' },
                    { value: 'MA', label: '🇲🇦 Maroc' },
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
          </div>
        )}

        {step === 2 && (
          <div className="view-fade">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={18} color="var(--emerald)" />
              <h2 style={{ fontSize: '1.08rem', fontWeight: 700 }}>Ton interface & tes préférences</h2>
            </div>

            <div className="field">
              <label>Niveau d’interface</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <button
                  type="button"
                  className={`theme-card-btn ${uiMode === 'simple' ? 'is-active' : ''}`}
                  onClick={() => setUiMode('simple')}
                >
                  <strong style={{ fontSize: '0.9rem' }}>Mode Simple (Débutant)</strong>
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                    L’essentiel sans jargon : solde, cashflow, guides pédagogiques
                  </span>
                </button>
                <button
                  type="button"
                  className={`theme-card-btn ${uiMode === 'expert' ? 'is-active' : ''}`}
                  onClick={() => setUiMode('expert')}
                >
                  <strong style={{ fontSize: '0.9rem' }}>Mode Expert (Complet)</strong>
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                    Look-Through ETF, Health Check, fiscalité multi-pays & métriques avancées
                  </span>
                </button>
              </div>
            </div>

            <div className="field">
              <label>Thème visuel</label>
              <div className="theme-cards-3">
                {(
                  [
                    ['system', 'Auto', <Monitor size={16} color="var(--emerald)" />],
                    ['dark', 'Obsidian', <Moon size={16} color="var(--gold)" />],
                    ['light', 'Botanical', <Sun size={16} color="var(--emerald)" />],
                  ] as const
                ).map(([id, lbl, icon]) => (
                  <button
                    key={id}
                    type="button"
                    className={`theme-card-btn ${themePref === id ? 'is-active' : ''}`}
                    onClick={() => {
                      setThemePref(id);
                      applyTheme(id);
                      onThemeChanged();
                    }}
                  >
                    {icon}
                    <strong style={{ fontSize: '0.84rem' }}>{lbl}</strong>
                  </button>
                ))}
              </div>
            </div>

            <AureoSwitch
              id="onb-islamic"
              checked={islamicMode}
              onChange={setIslamicMode}
              label="Activer le Mode Finance Islamique (optionnel)"
              description="Active le screening Charia (AAOIFI/MSCI), le catalogue ETFs Halal (HIWS, ISWD…), la Zakat al-Mal et la Purification."
            />

            {islamicMode && (
              <div className="pill-group" style={{ alignSelf: 'flex-start' }}>
                {(['AAOIFI', 'MSCI', 'FTSE', 'DJIM'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`pill-btn ${shariahStandard === s ? 'active' : ''}`}
                    onClick={() => setShariahStandard(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="view-fade">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Compass size={18} color="var(--emerald)" />
              <h2 style={{ fontSize: '1.08rem', fontWeight: 700 }}>Quel est ton objectif principal ?</h2>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
              {[
                { id: 'emergency', title: 'Sécuriser mon matelas', desc: 'Constituer 3 à 6 mois de dépenses de sécurité.' },
                { id: 'growth', title: 'Croissance Long Terme', desc: 'Investir régulièrement en ETFs Monde (PEA / CTO IBKR).' },
                { id: 'income', title: 'Revenus Passifs', desc: 'Développer dividendes, SCPI et flux récurrents.' },
                { id: 'fire', title: 'Indépendance Financière (FIRE)', desc: 'Piloter sa trajectoire vers la liberté financière.' },
              ].map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`theme-card-btn ${goal === g.id ? 'is-active' : ''}`}
                  onClick={() => setGoal(g.id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                    <strong style={{ fontSize: '0.9rem' }}>{g.title}</strong>
                    {goal === g.id && <Check size={15} color="var(--emerald)" />}
                  </div>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{g.desc}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="view-fade">
            <h2 style={{ fontSize: '1.08rem', fontWeight: 700 }}>Ajoute ton premier compte maintenant</h2>
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              Choisis un établissement pour démarrer en 1 clic (saisie live ou import CSV/OFX) ou termine pour explorer librement.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 10 }}>
              {[
                { label: 'Interactive Brokers', inst: 'Interactive Brokers', cat: 'cto' as AssetCategory },
                { label: 'Trade Republic', inst: 'Trade Republic', cat: 'cto' as AssetCategory },
                { label: 'Revolut', inst: 'Revolut', cat: 'checking' as AssetCategory },
                { label: 'BoursoBank', inst: 'BoursoBank', cat: 'checking' as AssetCategory },
                { label: 'Fortuneo (PEA)', inst: 'Fortuneo', cat: 'pea' as AssetCategory },
                { label: 'Binance / Crypto', inst: 'Binance', cat: 'crypto' as AssetCategory },
              ].map((b) => (
                <button
                  key={b.label}
                  type="button"
                  className="wealth-tile"
                  style={{ justifyContent: 'flex-start' }}
                  onClick={() => finishAndSave({ cat: b.cat, inst: b.inst })}
                >
                  <BrandLogo name={b.inst} size={30} />
                  <span style={{ fontWeight: 600, fontSize: '0.86rem' }}>{b.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Footer buttons */}
        <div
          style={{
            marginTop: 'auto',
            paddingTop: 14,
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          {step > 1 ? (
            <button type="button" className="btn-secondary" onClick={() => setStep((s) => s - 1)}>
              <ArrowLeft size={14} /> Précédent
            </button>
          ) : (
            <button type="button" className="btn-secondary" onClick={() => finishAndSave()}>
              Passer
            </button>
          )}

          {step < 4 ? (
            <button type="button" className="btn-gold" onClick={() => setStep((s) => s + 1)}>
              Continuer <ArrowRight size={14} />
            </button>
          ) : (
            <button type="button" className="btn-gold" onClick={() => finishAndSave()}>
              Terminer et accéder à Aureo
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
};
