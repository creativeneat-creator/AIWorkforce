import { useCallback, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { Home, Moon, Sun } from 'lucide-react';
import type {
  AgentRecord,
  AgentSchedule,
  AuditLogRecord,
  CreditLedgerEntry,
  CreditWallet,
  IntegrationReadiness,
  MissionRecord,
  Organization,
  PermissionPolicy,
  ProfessionDefinition,
  SkillDefinition,
  StorageAsset,
  SupportedLanguage,
  ThemeMode,
  UiMode,
} from './shared/types';
import { getUiTexts, isRtlLanguage, type NavSectionId } from './lib/i18n';
import {
  detectLocalGeoContext,
  type DetectedGeoContext,
  type SupportedCurrency,
} from './lib/localeCurrency';
import {
  apiFetch,
  fetchPublicConfig,
  initSupabaseBrowserClient,
} from './lib/supabaseClient';
import { DesktopSidebar, MobileBottomNav } from './components/Navigation';
import { LandingPage } from './components/LandingPage';
import { AuthGate } from './components/AuthGate';
import { LegalPagesView, type LegalDocTab } from './components/LegalPagesView';
import { LocaleCurrencySelector } from './components/LocaleCurrencySelector';
import { ControlRoomView, OverviewView } from './components/OverviewAndControl';
import { WorkforceStudioView } from './components/WorkforceStudioView';
import { MissionsView, StorageView } from './components/MissionsAndStorage';
import { SettingsView } from './components/SettingsAndAuth';
import { TutorView } from './components/TutorView';
import { TeacherView } from './components/TeacherView';
import { CreativeStudioView } from './components/CreativeStudioView';
import { SeoAndDevStudioView } from './components/SeoAndDevStudioView';
import { SoftwareAndRuntimeView } from './components/SoftwareAndRuntimeView';
import { NetworkAndPerformanceView } from './components/NetworkAndPerformanceView';
import { PaymentsAndTwinView } from './components/PaymentsAndTwinView';
import {
  AdminBackOfficeView,
  BYOMView,
  HelpAndSupportView,
} from './components/ByomAndAdminView';

interface BootstrapPayload {
  readiness: IntegrationReadiness;
  organizations: Organization[];
  activeOrganization: Organization;
  professions: ProfessionDefinition[];
  skills: SkillDefinition[];
  agents: AgentRecord[];
  schedules: AgentSchedule[];
  permissions: PermissionPolicy[];
  missions: MissionRecord[];
  assets: StorageAsset[];
  auditLogs: AuditLogRecord[];
  wallet: CreditWallet;
  ledger: CreditLedgerEntry[];
  isPlatformAdmin?: boolean;
  userOrgRole?: string;
}

type AppView = 'landing' | 'auth' | 'workspace' | 'legal';

const LANG_STORAGE_KEY = 'uaw_preferred_language_v4';
const CURRENCY_STORAGE_KEY = 'uaw_preferred_currency_v4';
const HAS_MANUAL_SELECTION_KEY = 'uaw_manual_locale_override_v4';

export default function App() {
  const [geoContext, setGeoContext] = useState<DetectedGeoContext>(() => detectLocalGeoContext());
  const [appView, setAppView] = useState<AppView>('landing');
  const [returnViewFromLegal, setReturnViewFromLegal] = useState<Exclude<AppView, 'legal'>>('landing');
  const [legalTab, setLegalTab] = useState<LegalDocTab>('legal');
  const [authMode, setAuthMode] = useState<'signup' | 'signin'>('signup');
  const [activeSection, setActiveSection] = useState<NavSectionId>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [uiMode, setUiMode] = useState<UiMode>('simple');

  const [language, setLanguage] = useState<SupportedLanguage>(() => {
    try {
      const isManual = localStorage.getItem(HAS_MANUAL_SELECTION_KEY);
      if (isManual) {
        const saved = localStorage.getItem(LANG_STORAGE_KEY) as SupportedLanguage | null;
        if (saved) return saved;
      }
      return geoContext.language;
    } catch {
      return geoContext.language;
    }
  });
  const [currency, setCurrency] = useState<SupportedCurrency>(() => {
    try {
      const isManual = localStorage.getItem(HAS_MANUAL_SELECTION_KEY);
      if (isManual) {
        const saved = localStorage.getItem(CURRENCY_STORAGE_KEY) as SupportedCurrency | null;
        if (saved) return saved;
      }
      return geoContext.currency;
    } catch {
      return geoContext.currency;
    }
  });
  const [theme, setTheme] = useState<ThemeMode>('light');

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [publicReadiness, setPublicReadiness] = useState<IntegrationReadiness | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [previewBypassed, setPreviewBypassed] = useState(false);

  const [selectedOrgId, setSelectedOrgId] = useState<string | undefined>(undefined);
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleChangeLanguage = useCallback((next: SupportedLanguage) => {
    setLanguage(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
      localStorage.setItem(HAS_MANUAL_SELECTION_KEY, 'true');
    } catch {
      // ignore
    }
  }, []);

  const handleChangeCurrency = useCallback((next: SupportedCurrency) => {
    setCurrency(next);
    try {
      localStorage.setItem(CURRENCY_STORAGE_KEY, next);
      localStorage.setItem(HAS_MANUAL_SELECTION_KEY, 'true');
    } catch {
      // ignore
    }
  }, []);

  const handleResetAutoLocale = useCallback(() => {
    const fresh = detectLocalGeoContext();
    setGeoContext(fresh);
    setLanguage(fresh.language);
    setCurrency(fresh.currency);
    try {
      localStorage.removeItem(LANG_STORAGE_KEY);
      localStorage.removeItem(CURRENCY_STORAGE_KEY);
      localStorage.removeItem(HAS_MANUAL_SELECTION_KEY);
      localStorage.removeItem('uaw_preferred_language');
      localStorage.removeItem('uaw_preferred_currency');
    } catch {
      // ignore
    }
  }, []);

  const handleOpenLegal = useCallback((tab: LegalDocTab, from: Exclude<AppView, 'legal'>) => {
    setReturnViewFromLegal(from);
    setLegalTab(tab);
    setAppView('legal');
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = language;
    root.dir = isRtlLanguage(language) ? 'rtl' : 'ltr';
  }, [language]);

  const loadWorkspace = useCallback(async (orgId?: string) => {
    setLoading(true);
    setError(null);
    try {
      const qs = orgId ? `?orgId=${encodeURIComponent(orgId)}` : '';
      const payload = await apiFetch<BootstrapPayload>(`/api/workspace/bootstrap${qs}`);
      setData(payload);
    } catch (err: any) {
      const msg = err?.message || 'Erreur de chargement.';
      if (
        msg.includes('Authentification') ||
        msg.includes('401') ||
        msg.toLowerCase().includes('session')
      ) {
        setAppView('auth');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let unsub: (() => void) | null = null;
    (async () => {
      try {
        const cfg = await fetchPublicConfig();
        setPublicReadiness(cfg.readiness);
        if (cfg.supabase) {
          const client = initSupabaseBrowserClient(cfg.supabase);
          const sessionRes = await client.auth.getSession();
          const currentUser = sessionRes.data.session?.user ?? null;
          setAuthUser(currentUser);
          if (currentUser) {
            setAppView('workspace');
          }
          const { data: listener } = client.auth.onAuthStateChange((_evt, session) => {
            const nextUser = session?.user ?? null;
            setAuthUser(nextUser);
            if (nextUser) {
              setAppView('workspace');
              loadWorkspace(selectedOrgId);
            } else {
              setData(null);
              setAppView('landing');
            }
          });
          unsub = () => listener.subscription.unsubscribe();
        }
      } catch (e: any) {
        setError(e?.message || 'Erreur d’initialisation.');
      } finally {
        setAuthReady(true);
      }
    })();
    return () => {
      if (unsub) unsub();
    };
  }, [loadWorkspace, selectedOrgId]);

  useEffect(() => {
    if (authReady && appView === 'workspace') {
      if (!publicReadiness?.supabaseAuthReady && previewBypassed) {
        loadWorkspace(selectedOrgId);
      } else if (authUser || !publicReadiness?.supabaseAuthReady) {
        loadWorkspace(selectedOrgId);
      }
    }
  }, [authReady, appView, authUser, previewBypassed, publicReadiness?.supabaseAuthReady, selectedOrgId, loadWorkspace]);

  const texts = getUiTexts(language, uiMode);
  const pendingApprovalsCount =
    data?.missions.filter((m) => m.status === 'awaiting_approval').length || 0;

  if (appView === 'legal') {
    return (
      <LegalPagesView
        activeTab={legalTab}
        language={language}
        onSelectTab={setLegalTab}
        onBack={() => setAppView(returnViewFromLegal)}
      />
    );
  }

  if (appView === 'landing') {
    return (
      <LandingPage
        onOpenAuth={(mode) => {
          setAuthMode(mode);
          setAppView('auth');
        }}
        onOpenLegal={(tab) => handleOpenLegal(tab, 'landing')}
        onEnterWorkspaceIfAuthenticated={() => setAppView('workspace')}
        isAuthenticated={Boolean(authUser)}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        language={language}
        currency={currency}
        detectedCountryLabel={geoContext.countryLabel}
        onChangeLanguage={handleChangeLanguage}
        onChangeCurrency={handleChangeCurrency}
        onResetAutoLocale={handleResetAutoLocale}
      />
    );
  }

  if (appView === 'auth') {
    return (
      <AuthGate
        initialMode={authMode}
        readiness={publicReadiness}
        language={language}
        currency={currency}
        detectedCountryLabel={geoContext.countryLabel}
        theme={theme}
        onChangeLanguage={handleChangeLanguage}
        onChangeCurrency={handleChangeCurrency}
        onResetAuto={handleResetAutoLocale}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onOpenLegal={(tab) => handleOpenLegal(tab, 'auth')}
        onBackToLanding={() => setAppView('landing')}
        onSuccessOrPreview={(isPreview) => {
          if (isPreview) setPreviewBypassed(true);
          setAppView('workspace');
          loadWorkspace(selectedOrgId);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <DesktopSidebar
        activeSection={activeSection}
        onSelect={setActiveSection}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        language={language}
        uiMode={uiMode}
        pendingApprovalsCount={pendingApprovalsCount}
        isPlatformAdmin={Boolean(data?.isPlatformAdmin)}
      />

      <div className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-0">
        {/* Top Bar Contract */}
        <header className="h-16 px-4 lg:px-8 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden font-display font-semibold text-base whitespace-nowrap truncate">
              {texts.appTitle}
            </span>
            <button
              type="button"
              onClick={() => setAppView('landing')}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <Home className="w-3.5 h-3.5" />
              {texts.homeSite}
            </button>
            {data && (
              <select
                aria-label="Organisation active"
                value={data.activeOrganization.id}
                onChange={(e) => setSelectedOrgId(e.target.value)}
                className="max-w-[220px] truncate px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
              >
                {data.organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setUiMode('simple')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  uiMode === 'simple'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {texts.simpleMode}
              </button>
              <button
                type="button"
                onClick={() => setUiMode('expert')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  uiMode === 'expert'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {texts.expertMode}
              </button>
            </div>

            <div className="hidden sm:block">
              <LocaleCurrencySelector
                language={language}
                currency={currency}
                detectedCountryLabel={geoContext.countryLabel}
                onChangeLanguage={handleChangeLanguage}
                onChangeCurrency={handleChangeCurrency}
                onResetAuto={handleResetAutoLocale}
                compact
              />
            </div>

            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              aria-label="Basculer thème clair / sombre"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 lg:px-8 py-6 lg:py-8 max-w-[1240px] w-full mx-auto">
          {loading ? (
            <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
              Initialisation de votre espace de travail...
            </div>
          ) : error ? (
            <div className="p-6 rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          ) : data ? (
            <>
              {activeSection === 'overview' && (
                <OverviewView
                  uiMode={uiMode}
                  organization={data.activeOrganization}
                  readiness={data.readiness}
                  agents={data.agents}
                  professions={data.professions}
                  permissions={data.permissions}
                  missions={data.missions}
                  assets={data.assets}
                  wallet={data.wallet}
                  onNavigate={setActiveSection}
                />
              )}
              {activeSection === 'workforce' && (
                <WorkforceStudioView
                  uiMode={uiMode}
                  language={language}
                  organizationId={data.activeOrganization.id}
                  country={data.activeOrganization.country}
                  agents={data.agents}
                  professions={data.professions}
                  skills={data.skills}
                  schedules={data.schedules}
                  permissions={data.permissions}
                  missions={data.missions}
                  onRefreshWorkspace={() => loadWorkspace(data.activeOrganization.id)}
                  onNavigate={setActiveSection}
                />
              )}
              {activeSection === 'missions' && (
                <MissionsView
                  uiMode={uiMode}
                  language={language}
                  organizationId={data.activeOrganization.id}
                  agents={data.agents}
                  missions={data.missions}
                  onRefresh={() => loadWorkspace(data.activeOrganization.id)}
                />
              )}
              {activeSection === 'storage' && (
                <StorageView
                  uiMode={uiMode}
                  organizationId={data.activeOrganization.id}
                  readiness={data.readiness}
                  assets={data.assets}
                  onRefresh={() => loadWorkspace(data.activeOrganization.id)}
                />
              )}
              {activeSection === 'control' && (
                <ControlRoomView
                  uiMode={uiMode}
                  auditLogs={data.auditLogs}
                  wallet={data.wallet}
                  ledger={data.ledger}
                />
              )}
              {activeSection === 'settings' && (
                <SettingsView
                  uiMode={uiMode}
                  readiness={data.readiness}
                  organizations={data.organizations}
                  activeOrganization={data.activeOrganization}
                  authUser={authUser}
                  onSelectOrganization={(id) => setSelectedOrgId(id)}
                  onRefresh={() => loadWorkspace(data.activeOrganization.id)}
                />
              )}
              {activeSection === 'tutor' && (
                <TutorView
                  uiMode={uiMode}
                  language={language}
                  organizationId={data.activeOrganization.id}
                />
              )}
              {activeSection === 'teacher' && (
                <TeacherView
                  uiMode={uiMode}
                  language={language}
                  organizationId={data.activeOrganization.id}
                />
              )}
              {activeSection === 'creative' && (
                <CreativeStudioView
                  uiMode={uiMode}
                  language={language}
                  organizationId={data.activeOrganization.id}
                  readiness={data.readiness}
                  agents={data.agents}
                  onRefreshWorkspace={() => loadWorkspace(data.activeOrganization.id)}
                />
              )}
              {activeSection === 'seo_studio' && (
                <SeoAndDevStudioView
                  initialTab="seo"
                  uiMode={uiMode}
                  language={language}
                  organizationId={data.activeOrganization.id}
                  agents={data.agents}
                />
              )}
              {activeSection === 'dev_studio' && (
                <SeoAndDevStudioView
                  initialTab="dev"
                  uiMode={uiMode}
                  language={language}
                  organizationId={data.activeOrganization.id}
                  agents={data.agents}
                />
              )}
              {activeSection === 'runtime' && (
                <SoftwareAndRuntimeView
                  uiMode={uiMode}
                  language={language}
                  organizationId={data.activeOrganization.id}
                  agents={data.agents}
                  missions={data.missions}
                  onRefreshWorkspace={() => loadWorkspace(data.activeOrganization.id)}
                />
              )}
              {activeSection === 'network' && (
                <NetworkAndPerformanceView
                  uiMode={uiMode}
                  language={language}
                  organizationId={data.activeOrganization.id}
                  organizationName={data.activeOrganization.name}
                  professions={data.professions}
                  onRefreshWorkspace={() => loadWorkspace(data.activeOrganization.id)}
                />
              )}
              {activeSection === 'payments' && (
                <PaymentsAndTwinView
                  uiMode={uiMode}
                  language={language}
                  currency={currency}
                  organizationId={data.activeOrganization.id}
                  wallet={data.wallet}
                  onRefreshWorkspace={() => loadWorkspace(data.activeOrganization.id)}
                />
              )}
              {activeSection === 'byom' && (
                <BYOMView
                  uiMode={uiMode}
                  organizationId={data.activeOrganization.id}
                />
              )}
              {activeSection === 'admin_backoffice' && (
                <AdminBackOfficeView
                  organizationId={data.activeOrganization.id}
                  onRefreshWorkspace={() => loadWorkspace(data.activeOrganization.id)}
                />
              )}
              {activeSection === 'help' && (
                <HelpAndSupportView
                  uiMode={uiMode}
                  organizationId={data.activeOrganization.id}
                />
              )}
            </>
          ) : null}
        </main>

        <footer className="border-t border-slate-200 dark:border-slate-800 px-4 lg:px-8 py-4 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-3">
          <span>Universal AI Workforce · {geoContext.countryLabel}</span>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => handleOpenLegal('legal', 'workspace')} className="hover:text-slate-900 dark:hover:text-slate-200">
              {texts.legalNotice}
            </button>
            <button type="button" onClick={() => handleOpenLegal('privacy', 'workspace')} className="hover:text-slate-900 dark:hover:text-slate-200">
              {texts.privacyPolicy}
            </button>
            <button type="button" onClick={() => handleOpenLegal('terms', 'workspace')} className="hover:text-slate-900 dark:hover:text-slate-200">
              {texts.termsOfUse}
            </button>
          </div>
        </footer>
      </div>

      <MobileBottomNav activeSection={activeSection} onSelect={setActiveSection} />
    </div>
  );
}
