import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  GraduationCap,
  Home,
  LineChart,
  Lock,
  Moon,
  MoonStar,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Wrench,
  Zap,
} from 'lucide-react';
import type { Asset, AssetCategory, DashboardSummary, UiMode } from '../shared/types';
import { apiFetch, setAuthToken } from './utils/api';
import { formatEur, setDisplayCurrency } from './utils/format';
import { applyTheme, getStoredThemePreference, resolveTheme, toggleThemeQuick, type ResolvedTheme } from './utils/theme';
import { SyntheseView } from './components/SyntheseView';
import { BudgetView } from './components/BudgetView';
import { PatrimoineView } from './components/PatrimoineView';
import { AnalyseView } from './components/AnalyseView';
import { OutilsView } from './components/OutilsView';
import { IslamicView } from './components/IslamicView';
import { AcademyView } from './components/AcademyView';
import { CompleteWealthModal } from './components/CompleteWealthModal';
import { SettingsModal, type SettingsSection } from './components/SettingsModal';
import { OnboardingModal } from './components/OnboardingModal';
import { CommandPalette } from './components/CommandPalette';
import { QuickCashflowModal } from './components/QuickCashflowFab';

type NavTab = 'synthese' | 'patrimoine' | 'budget' | 'analyse' | 'outils' | 'academy' | 'islamic';

export function App() {
  const [tab, setTab] = useState<NavTab>('synthese');
  const [range, setRange] = useState('1M');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [allAssets, setAllAssets] = useState<Asset[]>([]);
  const [hideBalances, setHideBalances] = useState(false);
  const [theme, setTheme] = useState<ResolvedTheme>(() => resolveTheme(getStoredThemePreference()));
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');

  const [wealthModalOpen, setWealthModalOpen] = useState(false);
  const [wealthInitialCat, setWealthInitialCat] = useState<AssetCategory | null>(null);
  const [wealthInitialInstitution, setWealthInitialInstitution] = useState('');
  const [wealthInitialAsset, setWealthInitialAsset] = useState<{
    name: string;
    ticker: string;
    category: AssetCategory;
    currency: string;
  } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('general');
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingAutoChecked, setOnboardingAutoChecked] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [expressOpen, setExpressOpen] = useState(false);

  const [pinLocked, setPinLocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4200);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [dash, assets] = await Promise.all([
        apiFetch<DashboardSummary>(
          `/api/dashboard?range=${encodeURIComponent(range)}&category=${encodeURIComponent(categoryFilter)}`
        ),
        apiFetch<Asset[]>('/api/assets'),
      ]);
      setDashboard(dash);
      setAllAssets(assets);
      setDisplayCurrency(dash.settings.currency, dash.settings.fx_rates?.[dash.settings.currency] ?? 1);
      setHideBalances(dash.settings.hide_balances);
      setPinLocked(false);
      if (!onboardingAutoChecked) {
        setOnboardingAutoChecked(true);
        if (dash.accounts.length === 0 && !dash.settings.onboarding_done) {
          setOnboardingOpen(true);
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('PIN')) {
        setPinLocked(true);
      }
    }
  }, [range, categoryFilter, onboardingAutoChecked]);

  const handleSetUiMode = async (mode: UiMode) => {
    if (!dashboard || dashboard.settings.ui_mode === mode) return;
    setDashboard((prev) => (prev ? { ...prev, settings: { ...prev.settings, ui_mode: mode } } : prev));
    await apiFetch('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({ ui_mode: mode }),
    }).catch(() => {});
    showToast(mode === 'simple' ? 'Mode Simple activé (vue épurée)' : 'Mode Expert activé (outils complets)');
  };

  useEffect(() => {
    const onPinReq = () => setPinLocked(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'aureo-theme') {
        setTheme(applyTheme(getStoredThemePreference()));
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('aureo:pin-required', onPinReq);
    window.addEventListener('storage', onStorage);
    window.addEventListener('keydown', onKeyDown);
    loadAll();
    return () => {
      window.removeEventListener('aureo:pin-required', onPinReq);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [loadAll]);

  const handleToggleHide = async () => {
    const next = !hideBalances;
    setHideBalances(next);
    await apiFetch('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({ hide_balances: next }),
    }).catch(() => {});
  };

  const handleLiveRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const res = await apiFetch<{ updated: number; failed: number; durationMs: number; details: string }>(
        '/api/refresh',
        { method: 'POST' }
      );
      await loadAll();
      showToast(`Refresh live (${res.durationMs} ms) : ${res.details}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur lors du refresh');
    } finally {
      setRefreshing(false);
    }
  };

  const handleUnlockPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');
    try {
      const res = await apiFetch<{ ok: boolean; token: string }>('/api/auth/verify', {
        method: 'POST',
        body: JSON.stringify({ pin: pinInput }),
      });
      setAuthToken(res.token);
      setPinInput('');
      setPinLocked(false);
      await loadAll();
    } catch {
      setPinError('Code PIN incorrect');
    }
  };

  const searchHits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !dashboard) return [];
    return allAssets
      .filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          (a.ticker || '').toLowerCase().includes(q) ||
          (a.account_name || '').toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [searchQuery, allAssets, dashboard]);

  if (pinLocked) {
    return (
      <div
        style={{
          minBlockSize: '100dvh',
          display: 'grid',
          placeItems: 'center',
          padding: 20,
          background: 'var(--bg-canvas)',
        }}
      >
        <form
          onSubmit={handleUnlockPin}
          className="card"
          style={{ width: 'min(92vw, 380px)', display: 'flex', flexDirection: 'column', gap: 16, textAlign: 'center' }}
        >
          <div style={{ display: 'grid', placeItems: 'center', marginTop: 6 }}>
            <div className="avatar-circle" style={{ width: 48, height: 48 }}>
              <Lock size={22} color="var(--gold)" />
            </div>
          </div>
          <h1 style={{ fontSize: '1.2rem' }}>Aureo verrouillé</h1>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Entrez votre code PIN pour accéder à votre patrimoine.
          </p>
          <div className="field">
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Code PIN"
              style={{ textAlign: 'center', letterSpacing: '0.25em', fontSize: '1.1rem' }}
            />
          </div>
          {pinError && <div style={{ color: 'var(--red)', fontSize: '0.82rem' }}>{pinError}</div>}
          <button type="submit" className="btn-gold" style={{ justifyContent: 'center' }}>
            Déverrouiller
          </button>
        </form>
      </div>
    );
  }

  const navItems: { id: NavTab; label: string; shortLabel: string; icon: React.ReactNode; badge?: string }[] = [
    { id: 'synthese', label: 'Synthèse', shortLabel: 'Synthèse', icon: <Home size={18} /> },
    { id: 'patrimoine', label: 'Patrimoine', shortLabel: 'Actifs', icon: <LineChart size={18} /> },
    { id: 'analyse', label: 'Analyse', shortLabel: 'Analyse', icon: <Compass size={18} /> },
    { id: 'budget', label: 'Budget', shortLabel: 'Budget', icon: <Receipt size={18} />, badge: 'LIVE' },
    { id: 'outils', label: 'Outils', shortLabel: 'Outils', icon: <Wrench size={18} /> },
    { id: 'academy', label: 'Académie', shortLabel: 'Guides', icon: <GraduationCap size={18} /> },
    ...(dashboard?.settings.islamic_mode
      ? [{ id: 'islamic' as NavTab, label: 'Charia', shortLabel: 'Charia', icon: <MoonStar size={18} />, badge: 'HALAL' }]
      : []),
  ];

  // Keep mobile bottom dock uncluttered (max 5-6 items; Académie is also accessible in mobile topbar)
  const mobileNavItems = dashboard?.settings.islamic_mode
    ? navItems.filter((item) => item.id !== 'academy')
    : navItems;

  const userName = dashboard?.settings.user_name || 'Mon Profil';
  const initials = userName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const lastSyncTime = dashboard?.settings.last_full_refresh
    ? new Date(dashboard.settings.last_full_refresh).toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Prêt';

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Navigation principale">
        <a
          href="#synthese"
          className="brand-logo"
          onClick={(e) => {
            e.preventDefault();
            setTab('synthese');
          }}
        >
          <img src="/icon-192.png" alt="" width="28" height="28" style={{ borderRadius: 8 }} />
          <span className="brand-wordmark">aureo</span>
          <span className="brand-badge">Perso</span>
        </a>

        <nav>
          <ul className="nav-list">
            {navItems.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="nav-item-btn"
                  aria-current={tab === item.id ? 'page' : undefined}
                  onClick={() => setTab(item.id)}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.badge && <span className="nav-pill">{item.badge}</span>}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="nav-item-btn"
            onClick={() => {
              setSettingsSection('general');
              setSettingsOpen(true);
            }}
          >
            <Settings size={18} />
            <span>Réglages & Tailscale</span>
          </button>

          <button
            type="button"
            className="user-chip"
            onClick={() => {
              setSettingsSection('general');
              setSettingsOpen(true);
            }}
          >
            <span className="avatar-circle">{initials || 'AU'}</span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-primary)' }}>{userName}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Self-hosted · {lastSyncTime}</div>
            </div>
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="mobile-only-brand">
            <svg width="20" height="20" viewBox="0 0 128 128" fill="none" aria-hidden="true">
              <path d="M64 18L108 106H88L78 84H50L40 106H20L64 18ZM64 49L56 68H72L64 49Z" fill="#E8C082" />
            </svg>
            <span>aureo</span>
          </div>

          <div className="search-box dropdown-anchor">
            <Search size={15} />
            <input
              type="search"
              className="search-input"
              aria-label="Rechercher un actif ou compte"
              placeholder="Rechercher (IBKR, Trade Republic, Revolut...)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchHits.length > 0 && (
              <div className="dropdown-panel" style={{ width: '100%' }}>
                {searchHits.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    className="dropdown-option"
                    style={{ justifyContent: 'space-between' }}
                    onClick={() => {
                      setSearchQuery('');
                      setTab('patrimoine');
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>{a.name}</span>
                    <span className="tabular" style={{ color: 'var(--gold)', fontSize: '0.8rem' }}>
                      {formatEur(a.quantity * a.price_eur, hideBalances)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="topbar-actions">
            {dashboard && (
              <div className="pill-group desktop-only-pill" role="group" aria-label="Niveau d'interface">
                <button
                  type="button"
                  className={`pill-btn ${dashboard.settings.ui_mode === 'simple' ? 'active' : ''}`}
                  onClick={() => handleSetUiMode('simple')}
                >
                  Simple
                </button>
                <button
                  type="button"
                  className={`pill-btn ${dashboard.settings.ui_mode === 'expert' ? 'active' : ''}`}
                  onClick={() => handleSetUiMode('expert')}
                >
                  Expert
                </button>
              </div>
            )}

            <button
              type="button"
              className={`icon-btn mobile-only-btn ${tab === 'academy' ? 'is-active' : ''}`}
              onClick={() => setTab('academy')}
              aria-label="Académie & Guides"
              title="Académie & Guides"
            >
              <GraduationCap size={16} color="var(--emerald)" />
            </button>

            <button
              type="button"
              className="icon-btn"
              onClick={handleLiveRefresh}
              disabled={refreshing}
              title={`Dernière actualisation : ${lastSyncTime}`}
              aria-label="Actualiser les cours en direct"
            >
              <RefreshCw size={15} className={refreshing ? 'spin' : ''} color="var(--gold)" />
              <span style={{ fontSize: '0.78rem' }}>{refreshing ? 'Sync...' : `Sync ${lastSyncTime}`}</span>
            </button>

            <button
              type="button"
              className={`icon-btn ${hideBalances ? 'is-active' : ''}`}
              onClick={handleToggleHide}
              aria-label={hideBalances ? 'Afficher les montants' : 'Masquer les montants'}
              title={hideBalances ? 'Afficher les montants' : 'Mode discret (masquer)'}
            >
              {hideBalances ? <Eye size={16} /> : <EyeOff size={16} />}
            </button>

            <button
              type="button"
              className="icon-btn"
              onClick={() => setTheme(toggleThemeQuick())}
              aria-label={theme === 'dark' ? 'Passer au thème clair Botanical Sage' : 'Passer au thème sombre Obsidian Emerald'}
              title={theme === 'dark' ? 'Thème clair (Botanical Sage)' : 'Thème sombre (Obsidian Emerald)'}
            >
              {theme === 'dark' ? <Sun size={16} color="var(--gold)" /> : <Moon size={16} color="var(--emerald)" />}
            </button>

            <button
              type="button"
              className="icon-btn desktop-only-pill"
              onClick={() => setPaletteOpen(true)}
              aria-label="Palette de commandes rapide (Ctrl+K)"
              title="Palette rapide (Ctrl+K)"
              style={{ gap: 6, paddingInline: 10 }}
            >
              <span style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Ctrl+K</span>
            </button>

            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                setSettingsSection('general');
                setSettingsOpen(true);
              }}
              aria-label="Paramètres et Tailscale"
              title="Paramètres & Tailscale"
            >
              <Settings size={16} />
            </button>

            <button
              type="button"
              className="btn-gold"
              onClick={() => {
                setWealthInitialCat(null);
                setWealthInitialInstitution('');
                setWealthModalOpen(true);
              }}
            >
              <Plus size={15} />
              <span>Ajouter un compte</span>
            </button>
          </div>
        </header>

        <main className="page-content">
          {!dashboard ? (
            <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--text-secondary)' }}>
              Chargement du patrimoine...
            </div>
          ) : (
            <div key={tab} className="view-fade">
              {tab === 'synthese' && (
                <SyntheseView
                  data={dashboard}
                  range={range}
                  onChangeRange={setRange}
                  categoryFilter={categoryFilter}
                  onChangeCategory={setCategoryFilter}
                  hideBalances={hideBalances}
                  theme={theme}
                  uiMode={dashboard.settings.ui_mode}
                  onNavigate={(t) => setTab(t)}
                  onQuickAdd={(cat, inst) => {
                    setWealthInitialCat(cat);
                    setWealthInitialInstitution(inst || '');
                    setWealthModalOpen(true);
                  }}
                />
              )}
              {tab === 'patrimoine' && (
                <PatrimoineView
                  accounts={dashboard.accounts}
                  assets={allAssets}
                  hideBalances={hideBalances}
                  onAddCategory={(cat) => {
                    setWealthInitialCat(cat);
                    setWealthInitialInstitution('');
                    setWealthModalOpen(true);
                  }}
                  onRefreshData={loadAll}
                  onTriggerLiveRefresh={handleLiveRefresh}
                  onOpenConnections={() => {
                    setSettingsSection('connections');
                    setSettingsOpen(true);
                  }}
                  refreshing={refreshing}
                />
              )}
              {tab === 'budget' && <BudgetView accounts={dashboard.accounts} hideBalances={hideBalances} />}
              {tab === 'analyse' && (
                <AnalyseView
                  dashboard={dashboard}
                  hideBalances={hideBalances}
                  islamicMode={dashboard.settings.islamic_mode}
                  uiMode={dashboard.settings.ui_mode}
                />
              )}
              {tab === 'outils' && (
                <OutilsView
                  initialCapital={dashboard.financialWorth}
                  hideBalances={hideBalances}
                  defaultCountry={dashboard.settings.country}
                />
              )}
              {tab === 'academy' && (
                <AcademyView
                  theme={theme}
                  country={dashboard.settings.country}
                  islamicMode={dashboard.settings.islamic_mode}
                  hideBalances={hideBalances}
                />
              )}
              {tab === 'islamic' && (
                <IslamicView
                  settings={dashboard.settings}
                  assets={allAssets}
                  hideBalances={hideBalances}
                  theme={theme}
                  onSettingsUpdated={loadAll}
                  onAddCatalogAsset={(item) => {
                    setWealthInitialCat(item.category);
                    setWealthInitialInstitution('Interactive Brokers');
                    setWealthInitialAsset(item);
                    setWealthModalOpen(true);
                  }}
                />
              )}
            </div>
          )}
        </main>
      </div>

      <nav className="mobile-bottom-nav" aria-label="Navigation mobile">
        {mobileNavItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className="mobile-nav-btn"
            aria-current={tab === item.id ? 'page' : undefined}
            onClick={() => setTab(item.id)}
          >
            {item.icon}
            <span>{item.shortLabel}</span>
          </button>
        ))}
      </nav>

      <button
        type="button"
        className="mobile-express-fab"
        onClick={() => setExpressOpen(true)}
        aria-label="Saisie Express Cashflow"
        title="Saisie Express Cashflow"
      >
        <Zap size={17} />
        <span>Express</span>
      </button>

      <CompleteWealthModal
        open={wealthModalOpen}
        onClose={() => {
          setWealthModalOpen(false);
          setWealthInitialAsset(null);
        }}
        accounts={dashboard?.accounts || []}
        onSaved={loadAll}
        initialCategory={wealthInitialCat}
        initialInstitution={wealthInitialInstitution}
        initialAsset={wealthInitialAsset}
      />

      {dashboard && (
        <>
          <SettingsModal
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            settings={dashboard.settings}
            onUpdated={loadAll}
            onThemeChanged={() => setTheme(resolveTheme(getStoredThemePreference()))}
            onTriggerLiveRefresh={handleLiveRefresh}
            refreshing={refreshing}
            initialSection={settingsSection}
            onReopenOnboarding={() => {
              setSettingsOpen(false);
              setOnboardingOpen(true);
            }}
          />

          <CommandPalette
            open={paletteOpen}
            onClose={() => setPaletteOpen(false)}
            assets={allAssets}
            hideBalances={hideBalances}
            islamicMode={dashboard.settings.islamic_mode}
            onNavigate={(t) => setTab(t)}
            onOpenAddAccount={() => {
              setWealthInitialCat(null);
              setWealthInitialInstitution('');
              setWealthModalOpen(true);
            }}
            onOpenSettings={(sec) => {
              setSettingsSection(sec || 'general');
              setSettingsOpen(true);
            }}
            onOpenExpressCashflow={() => setExpressOpen(true)}
            onRefreshLive={handleLiveRefresh}
            onToggleTheme={() => setTheme(toggleThemeQuick())}
            onToggleUiMode={() =>
              handleSetUiMode(dashboard.settings.ui_mode === 'simple' ? 'expert' : 'simple')
            }
          />

          <QuickCashflowModal
            open={expressOpen}
            onClose={() => setExpressOpen(false)}
            accounts={dashboard.accounts}
            onSaved={(msg) => {
              loadAll();
              showToast(msg);
            }}
          />

          <OnboardingModal
            open={onboardingOpen}
            onClose={() => setOnboardingOpen(false)}
            settings={dashboard.settings}
            onCompleted={loadAll}
            onThemeChanged={() => setTheme(resolveTheme(getStoredThemePreference()))}
            onQuickAddAccount={(cat, inst) => {
              setWealthInitialCat(cat);
              setWealthInitialInstitution(inst);
              setWealthModalOpen(true);
            }}
          />
        </>
      )}

      {toast && (
        <div role="status" className="aureo-toast">
          <CheckCircle2 size={17} color="var(--emerald)" style={{ flexShrink: 0 }} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default App;
