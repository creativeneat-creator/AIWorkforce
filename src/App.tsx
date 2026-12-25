import { Component, Suspense, lazy, useCallback, useEffect, useState, type ComponentType, type ErrorInfo, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { ExternalLink, Home, Loader2, Lock, LogOut, Moon, Search, ShieldCheck, Sparkles, Sun, UserCheck } from 'lucide-react';
import type {
  AgentRecord,
  AgentSchedule,
  AuditLogRecord,
  CreditLedgerEntry,
  CreditWallet,
  FreeTierEconomyConfig,
  IntegrationReadiness,
  MissionRecord,
  Organization,
  OrganizationPlanRuntime,
  PermissionPolicy,
  ProfessionDefinition,
  SeoLocalPage,
  SiteFaqItem,
  SitePublicSettings,
  SkillDefinition,
  StorageAsset,
  SupportedLanguage,
  ThemeMode,
  UiMode,
} from './shared/types';
import { computeUnlockedRoleCapabilities } from './shared/roleIntelligence';
import {
  DEFAULT_STUDIO_PRICING_MATRIX,
  type StudioDomainId,
  type StudioPricingMatrix,
  type UniversalStudioWorkbenchDomain,
} from './shared/verticalStudios';
import { resolveSponsorCardText } from './shared/planCapabilities';
import { getUiTexts, isRtlLanguage, type NavSectionId } from './lib/i18n';
import { useDynamicPageTranslator } from './lib/autoTranslator';
import {
  detectLocalGeoContext,
  formatCurrencyAmount,
  type DetectedGeoContext,
  type SupportedCurrency,
} from './lib/localeCurrency';
import {
  apiFetch,
  fetchPublicConfig,
  getPlatformSessionToken,
  getSupabaseBrowserClient,
  initSupabaseBrowserClient,
  setPlatformSessionToken,
} from './lib/supabaseClient';
import { resetAllBodyScrollLocks } from './lib/scrollLock';
import { confirmAndRunAction, emitGlobalToast } from './lib/actionConfirmBus';
import { trackSiteAction, trackSitePageview } from './lib/siteTracker';
import { LandingPage } from './components/LandingPage';
import type { LegalDocTab } from './components/LegalPagesView';
import { LocaleCurrencySelector } from './components/LocaleCurrencySelector';
import type { CatalogRecruitIntent } from './components/AgentAndProfessionViews';
import { DesktopSidebar, MobileBottomNav } from './components/Navigation';
import { WorkforceStudioView } from './components/WorkforceStudioView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallControls';
import { SmartBrandLogo } from './components/SmartBrandLogo';
import { SpotlightFinderModal } from './components/SpotlightFinderModal';
import { PublicExplorerView } from './components/PublicExplorerView';
import type { JarvisPrefillAgentPayload } from './components/JarvisCopilotWidget';
import {
  jarvisTracker,
  purgeAnonymousJarvisSession,
  type JarvisProactiveTrigger,
} from './lib/jarvisEventBus';

function lazyWithRetry<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
) {
  return lazy(async () => {
    let lastErr: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await loader();
      } catch (err) {
        lastErr = err;
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
        }
      }
    }
    throw lastErr;
  });
}

const CHUNK_RECOVER_TS_KEY = 'geniis_chunk_recover_ts';
const SECTION_RECOVER_KEY = 'geniis_active_section_recover';

function isChunkOrReactMismatchError(message: string): boolean {
  return /reading ['"]use(State|Effect|Context|Ref|Memo|Callback|Id)['"]|Outdated Optimize Dep|Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk/i.test(
    message || '',
  );
}

class ViewErrorBoundary extends Component<
  { children: ReactNode; activeSection?: string; onReset?: () => void },
  { hasError: boolean; message: string; isModuleMismatch: boolean }
> {
  constructor(props: { children: ReactNode; activeSection?: string; onReset?: () => void }) {
    super(props);
    this.state = { hasError: false, message: '', isModuleMismatch: false };
  }

  static getDerivedStateFromError(error: Error) {
    const message = error?.message || 'Erreur de chargement du module.';
    return {
      hasError: true,
      message,
      isModuleMismatch: isChunkOrReactMismatchError(message),
    };
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    const msg = error?.message || '';
    if (!isChunkOrReactMismatchError(msg)) return;
    try {
      const lastTs = Number(sessionStorage.getItem(CHUNK_RECOVER_TS_KEY) || '0');
      if (Date.now() - lastTs > 10000) {
        sessionStorage.setItem(CHUNK_RECOVER_TS_KEY, String(Date.now()));
        if (this.props.activeSection) {
          sessionStorage.setItem(SECTION_RECOVER_KEY, this.props.activeSection);
        }
        window.location.reload();
      }
    } catch {
      // Ignore storage restrictions and render manual recovery button
    }
  }

  private async hardReload() {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // ignore
    }
    window.location.reload();
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[45vh] flex flex-col items-center justify-center p-6 text-center space-y-3">
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 max-w-md w-full space-y-3 shadow-sm">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              Chargement interrompu
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {this.state.isModuleMismatch
                ? 'Mise à jour des modules détectée. Actualisez pour synchroniser cette vue.'
                : this.state.message}
            </p>
            <div className="flex justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (this.state.isModuleMismatch) {
                    if (this.props.activeSection) {
                      try {
                        sessionStorage.setItem(SECTION_RECOVER_KEY, this.props.activeSection);
                      } catch {
                        // ignore
                      }
                    }
                    void this.hardReload();
                    return;
                  }
                  this.setState({ hasError: false, message: '', isModuleMismatch: false });
                  this.props.onReset?.();
                }}
                className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold"
              >
                Réessayer
              </button>
              <button
                type="button"
                onClick={() => void this.hardReload()}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium"
              >
                Actualiser la page
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const AuthGate = lazyWithRetry(() =>
  import('./components/AuthGate').then((m) => ({ default: m.AuthGate })),
);
const AppsDownloadModal = lazyWithRetry(() =>
  import('./components/PWAInstallControls').then((m) => ({ default: m.AppsDownloadModal })),
);
const JarvisCopilotWidget = lazyWithRetry(() =>
  import('./components/JarvisCopilotWidget').then((m) => ({ default: m.JarvisCopilotWidget })),
);
const LegalPagesView = lazyWithRetry(() =>
  import('./components/LegalPagesView').then((m) => ({ default: m.LegalPagesView })),
);
const LocalSeoPageView = lazyWithRetry(() =>
  import('./components/LocalSeoPageView').then((m) => ({ default: m.LocalSeoPageView })),
);
const AdminSuperCenterView = lazyWithRetry(() =>
  import('./components/AdminSuperCenterView').then((m) => ({ default: m.AdminSuperCenterView })),
);
const ControlRoomView = lazyWithRetry(() =>
  import('./components/OverviewAndControl').then((m) => ({ default: m.ControlRoomView })),
);
const OverviewView = lazyWithRetry(() =>
  import('./components/OverviewAndControl').then((m) => ({ default: m.OverviewView })),
);
const MissionsView = lazyWithRetry(() =>
  import('./components/MissionsAndStorage').then((m) => ({ default: m.MissionsView })),
);
const StorageView = lazyWithRetry(() =>
  import('./components/MissionsAndStorage').then((m) => ({ default: m.StorageView })),
);
const SettingsView = lazyWithRetry(() =>
  import('./components/SettingsAndAuth').then((m) => ({ default: m.SettingsView })),
);
const TutorView = lazyWithRetry(() => import('./components/TutorView').then((m) => ({ default: m.TutorView })));
const TeacherView = lazyWithRetry(() => import('./components/TeacherView').then((m) => ({ default: m.TeacherView })));
const CreativeStudioView = lazyWithRetry(() =>
  import('./components/CreativeStudioView').then((m) => ({ default: m.CreativeStudioView })),
);
const VerticalArsenalStudioView = lazyWithRetry(() =>
  import('./components/VerticalArsenalStudioView').then((m) => ({ default: m.VerticalArsenalStudioView })),
);
const StudioUniversal3DWorkbench = lazyWithRetry(() =>
  import('./components/StudioUniversal3DWorkbench').then((m) => ({ default: m.StudioUniversal3DWorkbench })),
);
const SeoAndDevStudioView = lazyWithRetry(() =>
  import('./components/SeoAndDevStudioView').then((m) => ({ default: m.SeoAndDevStudioView })),
);
const SoftwareAndRuntimeView = lazyWithRetry(() =>
  import('./components/SoftwareAndRuntimeView').then((m) => ({ default: m.SoftwareAndRuntimeView })),
);
import { NotificationsBell } from './components/NotificationsBell';
import {
  GenuisSeoLaunchModal,
  type GenuisSeoLaunchRequest,
} from './components/GenuisSeoLaunchModal';
const NetworkAndPerformanceView = lazyWithRetry(() =>
  import('./components/NetworkAndPerformanceView').then((m) => ({ default: m.NetworkAndPerformanceView })),
);
const PaymentsAndTwinView = lazyWithRetry(() =>
  import('./components/PaymentsAndTwinView').then((m) => ({ default: m.PaymentsAndTwinView })),
);
const BYOMView = lazyWithRetry(() =>
  import('./components/ByomAndAdminView').then((m) => ({ default: m.BYOMView })),
);
const HelpAndSupportView = lazyWithRetry(() =>
  import('./components/ByomAndAdminView').then((m) => ({ default: m.HelpAndSupportView })),
);
const TeamAndAiWorkforceTab = lazyWithRetry(() =>
  import('./components/TeamAndAiWorkforceTab').then((m) => ({ default: m.TeamAndAiWorkforceTab })),
);
const AgentDeskView = lazyWithRetry(() =>
  import('./components/AgentDeskView').then((m) => ({ default: m.AgentDeskView })),
);
const TrainAgentView = lazyWithRetry(() =>
  import('./components/TrainAgentView').then((m) => ({ default: m.TrainAgentView })),
);
const IntegrationsHubView = lazyWithRetry(() =>
  import('./components/IntegrationsHubView').then((m) => ({ default: m.IntegrationsHubView })),
);
const NextGenPlatformHubView = lazyWithRetry(() =>
  import('./components/NextGenPlatformHubView').then((m) => ({ default: m.NextGenPlatformHubView })),
);
const RevenueHunterWhatsAdsView = lazyWithRetry(() =>
  import('./components/RevenueHunterWhatsAdsView').then((m) => ({ default: m.RevenueHunterWhatsAdsView })),
);
const DelegationAndAbsenceView = lazyWithRetry(() =>
  import('./components/DelegationAndAbsenceView').then((m) => ({ default: m.DelegationAndAbsenceView })),
);

const LazyViewFallback = () => (
  <div className="min-h-[45vh] flex flex-col items-center justify-center gap-2.5 text-slate-500 dark:text-slate-400">
    <Loader2 className="w-6 h-6 animate-spin text-sky-600" />
    <span className="text-xs font-medium">Chargement de l’espace Geniis...</span>
  </div>
);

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
  planRuntime?: OrganizationPlanRuntime;
  isPlatformAdmin?: boolean;
  userOrgRole?: string;
  userFullName?: string;
}

type AppView = 'landing' | 'auth' | 'workspace' | 'legal' | 'local_seo' | 'explorer' | 'pro_showcase';

const LANG_STORAGE_KEY = 'uaw_preferred_language_v4';
const CURRENCY_STORAGE_KEY = 'uaw_preferred_currency_v4';
const HAS_MANUAL_SELECTION_KEY = 'uaw_manual_locale_override_v4';
const THEME_MANUAL_KEY = 'uaw_manual_theme_v1';

function parseInitialPathState(): {
  initialView: AppView;
  initialLegalTab: LegalDocTab;
  initialLocalRoute: { countryCode: string; slug: string } | null;
  initialProSlug: string | null;
} {
  if (typeof window === 'undefined') {
    return { initialView: 'landing', initialLegalTab: 'legal', initialLocalRoute: null, initialProSlug: null };
  }
  const p = window.location.pathname || '/';
  const sectorMatch = p.match(/^\/secteur\/([a-zA-Z]{2})\/([a-zA-Z0-9-]+)\/?$/);
  if (sectorMatch) {
    return {
      initialView: 'local_seo',
      initialLegalTab: 'legal',
      initialLocalRoute: { countryCode: sectorMatch[1].toUpperCase(), slug: sectorMatch[2] },
      initialProSlug: null,
    };
  }
  const proMatch = p.match(/^\/pro\/([a-z0-9-]+)\/?$/i);
  if (proMatch) {
    return {
      initialView: 'pro_showcase',
      initialLegalTab: 'legal',
      initialLocalRoute: null,
      initialProSlug: proMatch[1].toLowerCase(),
    };
  }
  if (p === '/explorer' || p === '/explorer/') {
    return { initialView: 'explorer', initialLegalTab: 'legal', initialLocalRoute: null, initialProSlug: null };
  }
  if (p === '/a-propos') return { initialView: 'legal', initialLegalTab: 'about', initialLocalRoute: null, initialProSlug: null };
  if (p === '/mentions-legales') return { initialView: 'legal', initialLegalTab: 'legal', initialLocalRoute: null, initialProSlug: null };
  if (p === '/confidentialite') return { initialView: 'legal', initialLegalTab: 'privacy', initialLocalRoute: null, initialProSlug: null };
  if (p === '/cgu') return { initialView: 'legal', initialLegalTab: 'terms', initialLocalRoute: null, initialProSlug: null };
  return { initialView: 'landing', initialLegalTab: 'legal', initialLocalRoute: null, initialProSlug: null };
}

function readSsrBootstrap(): {
  settings: SitePublicSettings | null;
  faqs: SiteFaqItem[];
  localPages: SeoLocalPage[];
  plans: any[];
  economyConfig: FreeTierEconomyConfig | null;
} {
  try {
    const raw = (window as Window & { __GENIIS_INITIAL_SITE__?: any }).__GENIIS_INITIAL_SITE__;
    if (raw && typeof raw === 'object') {
      return {
        settings: raw.settings || null,
        faqs: Array.isArray(raw.faqs) ? raw.faqs : [],
        localPages: Array.isArray(raw.localPages) ? raw.localPages : [],
        plans: Array.isArray(raw.plans) ? raw.plans : [],
        economyConfig: raw.economyConfig || null,
      };
    }
  } catch {
    // fallback to async fetch
  }
  return { settings: null, faqs: [], localPages: [], plans: [], economyConfig: null };
}

export default function App() {
  const pathInit = parseInitialPathState();
  const ssrBoot = readSsrBootstrap();
  const [geoContext, setGeoContext] = useState<DetectedGeoContext>(() => detectLocalGeoContext());
  const [appView, setAppView] = useState<AppView>(pathInit.initialView);
  const [returnViewFromLegal, setReturnViewFromLegal] = useState<Exclude<AppView, 'legal'>>('landing');
  const [legalTab, setLegalTab] = useState<LegalDocTab>(pathInit.initialLegalTab);
  const [localRoute, setLocalRoute] = useState<{ countryCode: string; slug: string } | null>(
    pathInit.initialLocalRoute,
  );
  const [activeProSlug, setActiveProSlug] = useState<string | null>(pathInit.initialProSlug);
  const [explorerInitialQuery, setExplorerInitialQuery] = useState('');
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [genuisSeoLaunch, setGenuisSeoLaunch] = useState<GenuisSeoLaunchRequest | null>(null);
  const [settingsInitialTab, setSettingsInitialTab] = useState<'org_security' | 'profile' | 'team' | 'network_visibility'>('org_security');
  const [prefillDemandQuery, setPrefillDemandQuery] = useState('');
  const [authMode, setAuthMode] = useState<'signup' | 'signin'>('signup');
  const [activeSection, setActiveSection] = useState<NavSectionId>(() => {
    try {
      const recovered = sessionStorage.getItem(SECTION_RECOVER_KEY) as NavSectionId | null;
      if (recovered) {
        sessionStorage.removeItem(SECTION_RECOVER_KEY);
        return recovered;
      }
    } catch {
      // ignore
    }
    return 'overview';
  });
  const [activeVerticalDomain, setActiveVerticalDomain] = useState<StudioDomainId>(() => {
    try {
      const saved = sessionStorage.getItem('geniis_active_vertical_domain') as StudioDomainId | null;
      if (saved && saved !== 'fashion') return saved;
    } catch {
      // ignore
    }
    return 'btp_painting';
  });
  const [workspaceViewMode, setWorkspaceViewMode] = useState<'user' | 'admin'>('user');
  const [deskTargetAgentId, setDeskTargetAgentId] = useState<string | null>(null);
  const [selectedDepartmentFilter, setSelectedDepartmentFilter] = useState<string | null>(null);
  const [preselectedRecruitIntent, setPreselectedRecruitIntent] = useState<CatalogRecruitIntent | null>(null);
  const [preselectedPlanId, setPreselectedPlanId] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [uiMode, setUiMode] = useState<UiMode>('simple');
  const [appsModalOpen, setAppsModalOpen] = useState(false);

  const [siteSettings, setSiteSettings] = useState<SitePublicSettings | null>(ssrBoot.settings);
  const [publicFaqs, setPublicFaqs] = useState<SiteFaqItem[]>(ssrBoot.faqs);
  const [publicLocalPages, setPublicLocalPages] = useState<SeoLocalPage[]>(ssrBoot.localPages);
  const [publicPlans, setPublicPlans] = useState<any[]>(ssrBoot.plans);
  const [publicEconomyConfig, setPublicEconomyConfig] = useState<FreeTierEconomyConfig | null>(ssrBoot.economyConfig);
  const [studioMatrix, setStudioMatrix] = useState<StudioPricingMatrix>(DEFAULT_STUDIO_PRICING_MATRIX);

  useEffect(() => {
    let active = true;
    const fetchMatrix = () => {
      void apiFetch<{ pricing: StudioPricingMatrix }>('/api/studios/pricing', { skipConfirm: true })
        .then((res) => {
          if (active && res?.pricing) setStudioMatrix(res.pricing);
        })
        .catch(() => null);
    };
    fetchMatrix();
    window.addEventListener('geniis:studio-pricing-updated', fetchMatrix);
    return () => {
      active = false;
      window.removeEventListener('geniis:studio-pricing-updated', fetchMatrix);
    };
  }, []);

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
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_MANUAL_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore
    }
    return 'light';
  });

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [platformUser, setPlatformUser] = useState<{ userId: string; email: string; fullName?: string } | null>(null);
  const [publicReadiness, setPublicReadiness] = useState<IntegrationReadiness | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [previewBypassed, setPreviewBypassed] = useState(false);

  const [selectedOrgId, setSelectedOrgId] = useState<string | undefined>(undefined);
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [absenceMandateActive, setAbsenceMandateActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleChangeLanguage = useCallback((next: SupportedLanguage) => {
    void confirmAndRunAction(
      {
        title: 'Changer la langue de l’interface',
        description: `Confirmez le passage de l’interface en « ${next.toUpperCase()} ».`,
        successMessage: `Langue appliquée (${next.toUpperCase()}).`,
      },
      () => {
        setLanguage(next);
        try {
          localStorage.setItem(LANG_STORAGE_KEY, next);
          localStorage.setItem(HAS_MANUAL_SELECTION_KEY, 'true');
        } catch {
          // ignore
        }
      },
    );
  }, []);

  const handleChangeCurrency = useCallback((next: SupportedCurrency) => {
    void confirmAndRunAction(
      {
        title: 'Changer la devise d’affichage',
        description: `Confirmez la conversion des tarifs et montants en « ${next} ».`,
        successMessage: `Devise mise à jour (${next}).`,
      },
      () => {
        setCurrency(next);
        try {
          localStorage.setItem(CURRENCY_STORAGE_KEY, next);
          localStorage.setItem(HAS_MANUAL_SELECTION_KEY, 'true');
        } catch {
          // ignore
        }
      },
    );
  }, []);

  const handleResetAutoLocale = useCallback(() => {
    void confirmAndRunAction(
      {
        title: 'Réinitialiser la détection automatique',
        description: 'Confirmez la réinitialisation de la langue et de la devise selon votre fuseau horaire.',
        successMessage: 'Langue et devise réinitialisées automatiquement.',
      },
      () => {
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
      },
    );
  }, []);

  const handleOpenLegal = useCallback((tab: LegalDocTab, from: Exclude<AppView, 'legal'>) => {
    setReturnViewFromLegal(from === 'local_seo' ? 'landing' : from);
    setLegalTab(tab);
    setAppView('legal');
  }, []);

  const handleOpenLocalPage = useCallback((countryCode: string, slug: string) => {
    setLocalRoute({ countryCode: countryCode.toUpperCase(), slug });
    setAppView('local_seo');
    try {
      window.history.pushState({}, '', `/secteur/${countryCode.toLowerCase()}/${slug}`);
    } catch {
      // ignore
    }
  }, []);

  const handleOpenExplorer = useCallback((initialQ?: string) => {
    setExplorerInitialQuery(initialQ || '');
    setAppView('explorer');
    try {
      window.history.pushState({}, '', '/explorer');
    } catch {
      // ignore
    }
  }, []);

  const handleOpenProPage = useCallback((slug: string) => {
    setActiveProSlug(slug);
    setAppView('pro_showcase');
    try {
      window.history.pushState({}, '', `/pro/${slug}`);
    } catch {
      // ignore
    }
  }, []);

  const handleOpenPublishDemand = useCallback((prefill?: string) => {
    setPrefillDemandQuery(prefill || '');
    setSettingsInitialTab('network_visibility');
    setActiveSection('settings');
    setAppView('workspace');
  }, []);

  const handleSendBriefToIntegratedChat = useCallback((brief: string) => {
    setJarvisExternalPrompt({ id: `${Date.now()}`, text: brief });
    setActiveSection('agent_desk');
    setAppView('workspace');
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSpotlightOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleToggleTheme = useCallback(() => {
    const nextTheme: ThemeMode = theme === 'light' ? 'dark' : 'light';
    void confirmAndRunAction(
      {
        title: nextTheme === 'dark' ? 'Activer le thème sombre' : 'Activer le thème clair',
        description: `Confirmez le basculement vers le mode ${nextTheme === 'dark' ? 'sombre' : 'clair'}.`,
        successMessage: `Thème ${nextTheme === 'dark' ? 'sombre' : 'clair'} activé.`,
      },
      () => {
        setTheme(nextTheme);
        try {
          localStorage.setItem(THEME_MANUAL_KEY, nextTheme);
        } catch {
          // ignore
        }
      },
    );
  }, [theme]);

  const handleOpenAgentDesk = useCallback((agentId?: string) => {
    setDeskTargetAgentId(agentId || null);
    setActiveSection('agent_desk');
  }, []);

  const handleRecruitFromSpace = useCallback((intent: CatalogRecruitIntent) => {
    setPreselectedRecruitIntent(intent);
    setActiveSection('workforce');
  }, []);

  const consumePendingPlanChoice = useCallback(() => {
    try {
      const pendingPlan = localStorage.getItem('uaw_pending_plan_choice');
      if (pendingPlan) {
        localStorage.removeItem('uaw_pending_plan_choice');
        setPreselectedPlanId(pendingPlan);
        setWorkspaceViewMode('user');
        setActiveSection('payments');
        return true;
      }
    } catch {
      // ignore
    }
    return false;
  }, []);

  const handleSelectPlanFromLanding = useCallback(
    (planId: string) => {
      const isSignedIn = Boolean(authUser || platformUser || getPlatformSessionToken());
      trackSiteAction({
        eventType: 'plan_selected',
        actionLabel: `Choix forfait ${planId}`,
        goalName: 'plan_intent',
        serviceName: 'pricing',
        countryCode: geoContext.countryCode || 'XX',
      });
      if (isSignedIn) {
        setPreselectedPlanId(planId);
        setWorkspaceViewMode('user');
        setActiveSection('payments');
        setAppView('workspace');
      } else {
        try {
          localStorage.setItem('uaw_pending_plan_choice', planId);
        } catch {
          // ignore
        }
        setAuthMode('signup');
        setAppView('auth');
      }
    },
    [authUser, platformUser, geoContext.countryCode],
  );

  const handleSwitchWorkspaceView = useCallback((nextMode: 'user' | 'admin') => {
    setWorkspaceViewMode(nextMode);
    resetAllBodyScrollLocks();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('geniis:studio-pricing-updated'));
    }
    emitGlobalToast({
      type: 'success',
      title: nextMode === 'admin' ? 'Vue Admin Complet activée' : 'Vue Utilisateur activée',
      message:
        nextMode === 'admin'
          ? 'Console Super-Admin A→Z chargée (gestion plateforme séparée).'
          : 'Retour à l’espace de travail utilisateur standard.',
    });
  }, []);

  const handleSignOut = useCallback(async () => {
    await confirmAndRunAction(
      {
        title: 'Se déconnecter de la session',
        description: 'Confirmez votre déconnexion de cet espace de travail sécurisé.',
        confirmLabel: 'Confirmer la déconnexion',
        tone: 'danger',
        successMessage: 'Vous êtes déconnecté en toute sécurité.',
      },
      async () => {
        purgeAnonymousJarvisSession();
        try {
          sessionStorage.removeItem('uaw_jarvis_greeted_user');
        } catch {
          // ignore
        }
        setPlatformSessionToken(null);
        setPlatformUser(null);
        setPreviewBypassed(false);
        try {
          const client = getSupabaseBrowserClient();
          if (client) {
            await client.auth.signOut().catch(() => null);
          }
        } catch {
          // ignore
        }
        setData(null);
        setAppView('auth');
      },
    );
  }, []);

  const refreshPublicSiteConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/site/public-config');
      if (!res.ok) return;
      const json = (await res.json()) as {
        settings: SitePublicSettings;
        faqs: SiteFaqItem[];
        localPages: SeoLocalPage[];
        plans?: any[];
        economyConfig?: FreeTierEconomyConfig;
      };
      if (json.settings) {
        setSiteSettings(json.settings);
        if (json.settings.seoConfig?.metaTitle || json.settings.siteName) {
          document.title = json.settings.seoConfig?.metaTitle || json.settings.siteName;
        }
        try {
          if (!localStorage.getItem(THEME_MANUAL_KEY) && json.settings.defaultTheme) {
            setTheme(json.settings.defaultTheme);
          }
        } catch {
          // ignore
        }
      }
      if (Array.isArray(json.faqs)) setPublicFaqs(json.faqs);
      if (Array.isArray(json.localPages)) setPublicLocalPages(json.localPages);
      if (Array.isArray(json.plans) && json.plans.length > 0) setPublicPlans(json.plans);
      if (json.economyConfig) setPublicEconomyConfig(json.economyConfig);
    } catch {
      // keep fallback defaults
    }
  }, []);

  useEffect(() => {
    // If SSR bootstrap already provided initial site settings, schedule background refresh at browser idle so initial paint & LCP don't compete for bandwidth
    if (typeof window !== 'undefined' && (window as any).__GENIIS_INITIAL_SITE__?.settings) {
      const ric = (window as any).requestIdleCallback;
      if (typeof ric === 'function') {
        const handle = ric(() => refreshPublicSiteConfig(), { timeout: 2000 });
        return () => {
          if (typeof (window as any).cancelIdleCallback === 'function') (window as any).cancelIdleCallback(handle);
        };
      }
      const timer = window.setTimeout(refreshPublicSiteConfig, 1200);
      return () => window.clearTimeout(timer);
    }
    refreshPublicSiteConfig();
  }, [refreshPublicSiteConfig]);

  useEffect(() => {
    const path =
      appView === 'local_seo' && localRoute
        ? `/secteur/${localRoute.countryCode.toLowerCase()}/${localRoute.slug}`
        : appView === 'pro_showcase' && activeProSlug
          ? `/pro/${activeProSlug}`
          : appView === 'explorer'
            ? '/explorer'
            : appView === 'legal'
              ? `/${legalTab}`
              : appView === 'workspace'
                ? `/app/${activeSection}`
                : appView === 'auth'
                  ? '/auth'
                  : '/';
    const orgCountry = data?.activeOrganization?.country || geoContext.countryCode || 'XX';
    const orgSector = data?.activeOrganization?.sector;
    const isAdminAccount = data?.isPlatformAdmin;
    const targetAudience = orgSector
      ? `Entreprise · ${orgSector}`
      : isAdminAccount
        ? 'Administrateur'
        : authUser || platformUser
          ? 'Compte connecté'
          : undefined;
    trackSitePageview({
      path,
      serviceName: appView === 'workspace' ? activeSection : appView,
      countryCode: orgCountry,
      targetAudience,
    });
  }, [
    appView,
    activeSection,
    legalTab,
    localRoute,
    geoContext.countryCode,
    data?.activeOrganization?.country,
    data?.activeOrganization?.sector,
    data?.isPlatformAdmin,
    authUser,
    platformUser,
  ]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }, [theme]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const rawHref = (siteSettings?.faviconUrl || '').trim();
    const resolvedHref = rawHref || '/favicon.svg';
    const isIco = /\.ico(?:$|\?)/i.test(resolvedHref);
    const isSvg = /\.svg(?:$|\?)/i.test(resolvedHref);
    const mimeType = isSvg ? 'image/svg+xml' : isIco ? 'image/x-icon' : 'image/png';
    const applyIconLink = (rel: string) => {
      let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
      if (!link) {
        link = document.createElement('link');
        link.rel = rel;
        document.head.appendChild(link);
      }
      if (link.getAttribute('href') !== resolvedHref) {
        link.setAttribute('href', resolvedHref);
        link.setAttribute('type', mimeType);
      }
    };
    applyIconLink('icon');
    applyIconLink('shortcut icon');
  }, [siteSettings?.faviconUrl]);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = language;
    root.dir = isRtlLanguage(language) ? 'rtl' : 'ltr';
  }, [language]);

  useDynamicPageTranslator(language);

  const [jarvisProactive, setJarvisProactive] = useState<JarvisProactiveTrigger | null>(null);
  const [jarvisExternalPrompt, setJarvisExternalPrompt] = useState<{ id: string; text: string } | null>(null);
  const [jarvisTechError, setJarvisTechError] = useState<string | null>(null);

  useEffect(() => {
    if (error) setJarvisTechError(error);
  }, [error]);

  useEffect(() => {
    if (appView === 'workspace') {
      const trigger = jarvisTracker.recordNavigation(activeSection);
      if (trigger) setJarvisProactive(trigger);
    }
  }, [appView, activeSection]);

  useEffect(() => {
    let timerId: number | null = null;
    const resetInactivity = () => {
      if (timerId) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        const trigger = jarvisTracker.buildInactivityTrigger(
          appView === 'workspace' ? activeSection : undefined,
          appView,
          language,
        );
        if (trigger) setJarvisProactive(trigger);
      }, 26_000);
    };
    const onGlobalClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const key =
        target?.getAttribute?.('data-jarvis-target') ||
        target?.closest?.('button')?.textContent?.trim()?.slice(0, 32) ||
        '';
      window.requestAnimationFrame(() => {
        if (key) {
          const trigger = jarvisTracker.recordClick(key);
          if (trigger) setJarvisProactive(trigger);
        }
        resetInactivity();
      });
    };
    resetInactivity();
    window.addEventListener('click', onGlobalClick, { capture: true, passive: true });
    window.addEventListener('keydown', resetInactivity, { passive: true });
    return () => {
      if (timerId) window.clearTimeout(timerId);
      window.removeEventListener('click', onGlobalClick, true);
      window.removeEventListener('keydown', resetInactivity);
    };
  }, [appView, activeSection, language]);

  const handlePrefillAgentFromJarvis = useCallback((payload: JarvisPrefillAgentPayload) => {
    const role = payload.roleHint?.trim() || 'Assistant Polyvalent';
    setPreselectedRecruitIntent({
      title: role,
      department: /comptable|finance/i.test(role)
        ? 'Finance & Comptabilité'
        : /community|marketing|commercial/i.test(role)
          ? 'Marketing & Croissance'
          : /presse|journaliste/i.test(role)
            ? 'Médias & Presse'
            : 'Opérations & Direction',
      responsibilities: [],
      requiredSoftware: [],
      requiresHumanEscalation: /comptable|juriste/i.test(role),
      scheduleStart: payload.scheduleStart,
      scheduleEnd: payload.scheduleEnd,
    });
    setActiveSection('workforce');
  }, []);

  const loadWorkspace = useCallback(async (orgId?: string) => {
    setLoading(true);
    setError(null);
    try {
      const qs = orgId ? `?orgId=${encodeURIComponent(orgId)}` : '';
      const payload = await apiFetch<BootstrapPayload>(`/api/workspace/bootstrap${qs}`);
      setData(payload);
      if (payload?.activeOrganization?.id) {
        apiFetch<{ mandate: { active?: boolean } | null }>(
          `/api/desk/absence-mandate?organizationId=${encodeURIComponent(payload.activeOrganization.id)}`,
        )
          .then((res) => setAbsenceMandateActive(Boolean(res?.mandate?.active)))
          .catch(() => null);
      }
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
            consumePendingPlanChoice();
            setAppView('workspace');
          }
          const { data: listener } = client.auth.onAuthStateChange((evt, session) => {
            const nextUser = session?.user ?? null;
            setAuthUser(nextUser);
            if (nextUser) {
              consumePendingPlanChoice();
              setAppView('workspace');
            } else if (evt === 'SIGNED_OUT' && !getPlatformSessionToken()) {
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
  }, [loadWorkspace, selectedOrgId, consumePendingPlanChoice]);

  useEffect(() => {
    if (authReady && appView === 'workspace') {
      if (getPlatformSessionToken() || platformUser) {
        loadWorkspace(selectedOrgId);
      } else if (!publicReadiness?.supabaseAuthReady && previewBypassed) {
        loadWorkspace(selectedOrgId);
      } else if (authUser || !publicReadiness?.supabaseAuthReady) {
        loadWorkspace(selectedOrgId);
      }
    }
  }, [authReady, appView, authUser, platformUser, previewBypassed, publicReadiness?.supabaseAuthReady, selectedOrgId, loadWorkspace]);

  useEffect(() => {
    resetAllBodyScrollLocks();
  }, [appView, activeSection, workspaceViewMode]);

  useEffect(() => {
    if (!data?.isPlatformAdmin && workspaceViewMode === 'admin') {
      setWorkspaceViewMode('user');
    }
  }, [data?.isPlatformAdmin, workspaceViewMode]);

  const texts = getUiTexts(language, uiMode);
  const userEmailResolved = platformUser?.email || authUser?.email || null;
  const userDisplayName = (() => {
    const explicit =
      platformUser?.fullName?.trim() ||
      (typeof authUser?.user_metadata?.full_name === 'string'
        ? authUser.user_metadata.full_name.trim()
        : '') ||
      (typeof authUser?.user_metadata?.name === 'string'
        ? authUser.user_metadata.name.trim()
        : '') ||
      data?.userFullName?.trim() ||
      '';
    if (explicit) return explicit;
    if (userEmailResolved && userEmailResolved !== 'session@locale.privee') {
      const local = userEmailResolved.split('@')[0] || '';
      if (local) return local.charAt(0).toUpperCase() + local.slice(1);
    }
    return '';
  })();
  const pendingApprovalsCount =
    data?.missions.filter((m) => m.status === 'awaiting_approval').length || 0;
  const roleCapabilities = computeUnlockedRoleCapabilities(
    data?.agents || [],
    Boolean(data?.isPlatformAdmin),
    studioMatrix,
    {
      organizationId: data?.activeOrganization?.id || null,
      planTier: data?.activeOrganization?.planTier || null,
    },
  );

  const unlockedNonFashionDomains = roleCapabilities.unlockedVerticalDomains.filter(
    (d): d is Exclude<StudioDomainId, 'fashion'> => d !== 'fashion',
  );
  const resolvedVerticalDomain: Exclude<StudioDomainId, 'fashion'> =
    activeVerticalDomain !== 'fashion' && unlockedNonFashionDomains.includes(activeVerticalDomain)
      ? activeVerticalDomain
      : unlockedNonFashionDomains[0] ||
        (activeVerticalDomain !== 'fashion' ? activeVerticalDomain : 'btp_painting');

  const isSectionUnlocked = (section: NavSectionId): boolean => {
    const isAdmin = Boolean(data?.isPlatformAdmin);
    if (
      section === 'admin_backoffice' ||
      section === 'site_settings' ||
      section === 'genuis_seo' ||
      section === 'admin_database'
    ) {
      return isAdmin;
    }
    if (section === 'tutor') return roleCapabilities.canTutor;
    if (section === 'teacher') return roleCapabilities.canTeacher;
    if (section === 'creative') return roleCapabilities.canCreative;
    if (section === 'vertical_studio') return isAdmin || unlockedNonFashionDomains.length > 0;
    if (section === 'seo_studio') return isAdmin || roleCapabilities.canSeoStudio;
    if (section === 'dev_studio') return isAdmin || roleCapabilities.canDevStudio;
    return true;
  };

  const getPlanGateReason = (section: NavSectionId): string | null => {
    const ent = data?.planRuntime?.entitlements;
    const econ = data?.planRuntime?.economyConfig;
    if (!ent) return null;
    if ((section === 'tutor' || section === 'teacher') && !ent.tutorEducationEnabled) {
      return 'L’espace Éducation (Répétiteur scolaire, Enseignant & Passeport) n’est pas activé sur votre forfait actuel.';
    }
    if (
      (section === 'creative' || section === 'dev_studio' || section === 'vertical_studio') &&
      !ent.studioCreationEnabled
    ) {
      return 'Les Studios Créatif, Métiers 3D & Atelier Technique ne sont pas activés sur votre forfait actuel.';
    }
    if (section === 'seo_studio' && !ent.seoAuditEnabled) {
      return 'L’Audit SEO & Connecteurs Web est réservé aux forfaits disposant de cette option.';
    }
    if (section === 'network' && !ent.sharedNetworkEnabled) {
      return 'Le Réseau partagé privé & Packs RAG ne sont pas inclus dans votre forfait actuel.';
    }
    if (section === 'byom' && !ent.byomAllowed && !econ?.allowFreeTierUserKeyOrLocal) {
      return 'Le connecteur de modèles IA externes (BYOM) est réservé aux forfaits supérieurs.';
    }
    return null;
  };

  if (appView === 'local_seo' && localRoute) {
    return (
      <ViewErrorBoundary>
        <Suspense fallback={<LazyViewFallback />}>
          <LocalSeoPageView
            countryCode={localRoute.countryCode}
            slug={localRoute.slug}
            siteSettings={siteSettings}
            theme={theme}
            onBack={() => {
              setAppView('landing');
              try {
                window.history.pushState({}, '', '/');
              } catch {
                // ignore
              }
            }}
            onOpenAuth={(mode) => {
              setAuthMode(mode);
              setAppView('auth');
            }}
          />
        </Suspense>
      </ViewErrorBoundary>
    );
  }

  if (appView === 'explorer' || appView === 'pro_showcase') {
    const isAuthNow = Boolean(authUser || platformUser || getPlatformSessionToken());
    return (
      <>
        <PublicExplorerView
          mode={appView === 'pro_showcase' ? 'pro' : 'explorer'}
          proSlug={activeProSlug}
          initialQuery={explorerInitialQuery}
          siteSettings={siteSettings}
          theme={theme}
          isAuthenticated={isAuthNow}
          onBackHome={() => {
            setAppView('landing');
            try {
              window.history.pushState({}, '', '/');
            } catch {
              // ignore
            }
          }}
          onOpenExplorer={handleOpenExplorer}
          onOpenProPage={handleOpenProPage}
          onSendBriefToChat={handleSendBriefToIntegratedChat}
          onOpenPublishDemand={handleOpenPublishDemand}
          onOpenAuth={(mode) => {
            setAuthMode(mode);
            setAppView('auth');
          }}
        />
        <SpotlightFinderModal
          open={spotlightOpen}
          onClose={() => setSpotlightOpen(false)}
          isAuthenticated={isAuthNow}
          onOpenProPage={handleOpenProPage}
          onOpenExplorer={handleOpenExplorer}
          onSendBriefToChat={handleSendBriefToIntegratedChat}
          onOpenPublishDemand={handleOpenPublishDemand}
          onRequireAuth={() => {
            setAuthMode('signup');
            setAppView('auth');
          }}
        />
      </>
    );
  }

  if (appView === 'legal') {
    return (
      <ViewErrorBoundary>
        <Suspense fallback={<LazyViewFallback />}>
          <LegalPagesView
            activeTab={legalTab}
            language={language}
            onSelectTab={setLegalTab}
            onBack={() => setAppView(returnViewFromLegal)}
            siteSettings={siteSettings}
            theme={theme}
          />
        </Suspense>
      </ViewErrorBoundary>
    );
  }

  if (appView === 'landing') {
    return (
      <>
        <LandingPage
          onOpenAuth={(mode) => {
            setAuthMode(mode);
            setAppView('auth');
          }}
          onOpenLegal={(tab) => handleOpenLegal(tab, 'landing')}
          onEnterWorkspaceIfAuthenticated={() => setAppView('workspace')}
          isAuthenticated={Boolean(authUser || platformUser || getPlatformSessionToken())}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          language={language}
          currency={currency}
          detectedCountryLabel={geoContext.countryLabel}
          onChangeLanguage={handleChangeLanguage}
          onChangeCurrency={handleChangeCurrency}
          onResetAutoLocale={handleResetAutoLocale}
          siteSettings={siteSettings}
          faqs={publicFaqs}
          localPages={publicLocalPages}
          plans={publicPlans}
          economyConfig={publicEconomyConfig}
          onSelectPlan={handleSelectPlanFromLanding}
          onOpenLocalPage={handleOpenLocalPage}
          onOpenSpotlight={() => setSpotlightOpen(true)}
          onSignOut={handleSignOut}
        />
        <SpotlightFinderModal
          open={spotlightOpen}
          onClose={() => setSpotlightOpen(false)}
          isAuthenticated={Boolean(authUser || platformUser || getPlatformSessionToken())}
          onOpenProPage={handleOpenProPage}
          onOpenExplorer={handleOpenExplorer}
          onSendBriefToChat={handleSendBriefToIntegratedChat}
          onOpenPublishDemand={handleOpenPublishDemand}
          onRequireAuth={() => {
            setAuthMode('signup');
            setAppView('auth');
          }}
        />
        <Suspense fallback={null}>
          <JarvisCopilotWidget
            language={language}
            context={{
              isAuthenticated: Boolean(authUser || platformUser || getPlatformSessionToken()),
              appView: 'landing',
              userName: userDisplayName || null,
              userEmail: userEmailResolved,
            }}
            agents={data?.agents || []}
            proactiveTrigger={jarvisProactive}
            onDismissProactive={() => setJarvisProactive(null)}
            onNavigate={(sec) => {
              if (Boolean(authUser || platformUser || getPlatformSessionToken())) {
                setActiveSection(sec);
                setAppView('workspace');
              } else {
                setAuthMode('signup');
                setAppView('auth');
              }
            }}
            onOpenApps={() => setAppsModalOpen(true)}
          />
        </Suspense>
      </>
    );
  }

  if (appView === 'auth') {
    return (
      <>
        <ViewErrorBoundary>
          <Suspense fallback={<LazyViewFallback />}>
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
              onToggleTheme={handleToggleTheme}
              onOpenLegal={(tab) => handleOpenLegal(tab, 'auth')}
              onBackToLanding={() => setAppView('landing')}
              siteSettings={siteSettings}
              onSuccessOrPreview={(isPreview, userInfo) => {
                if (isPreview) setPreviewBypassed(true);
                if (userInfo) setPlatformUser(userInfo);
                const redirectedToPlan = consumePendingPlanChoice();
                if (!redirectedToPlan) {
                  setActiveSection('overview');
                }
                setAppView('workspace');
              }}
            />
          </Suspense>
        </ViewErrorBoundary>
        <Suspense fallback={null}>
          <JarvisCopilotWidget
            language={language}
            context={{
              isAuthenticated: false,
              appView: 'auth',
            }}
            agents={[]}
            proactiveTrigger={jarvisProactive}
            onDismissProactive={() => setJarvisProactive(null)}
            onOpenApps={() => setAppsModalOpen(true)}
          />
        </Suspense>
      </>
    );
  }

  if (appView === 'workspace' && workspaceViewMode === 'admin' && data?.isPlatformAdmin) {
    return (
      <ViewErrorBoundary>
        <Suspense fallback={<LazyViewFallback />}>
          <AdminSuperCenterView
            organizationId={data.activeOrganization.id}
            organizationName={data.activeOrganization.name}
            userEmail={platformUser?.email || authUser?.email || null}
            siteName={siteSettings?.siteName}
            logoUrl={siteSettings?.logoUrl}
            logoUrlLight={siteSettings?.logoUrlLight || siteSettings?.logoUrl}
            logoUrlDark={siteSettings?.logoUrlDark}
            language={language}
            currency={currency}
            theme={theme}
            onToggleTheme={handleToggleTheme}
            onSwitchToUserView={() => handleSwitchWorkspaceView('user')}
            onGoHomeLanding={() => setAppView('landing')}
            onSignOut={handleSignOut}
            onRefreshWorkspace={() => loadWorkspace(data.activeOrganization.id)}
            onSiteContentChanged={refreshPublicSiteConfig}
            onOpenLocalPagePreview={(countryCode, slug) => handleOpenLocalPage(countryCode, slug)}
          />
        </Suspense>
      </ViewErrorBoundary>
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Suspense fallback={null}>
        <DesktopSidebar
        activeSection={activeSection}
        onSelect={setActiveSection}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        language={language}
        uiMode={uiMode}
        pendingApprovalsCount={pendingApprovalsCount}
        isPlatformAdmin={Boolean(data?.isPlatformAdmin)}
        onSwitchToAdminView={
          data?.isPlatformAdmin ? () => handleSwitchWorkspaceView('admin') : undefined
        }
        agents={data?.agents || []}
        activeDepartmentFilter={selectedDepartmentFilter}
        onSelectDepartment={(dept) => setSelectedDepartmentFilter(dept)}
        activeVerticalDomain={resolvedVerticalDomain}
        onSelectVerticalDomain={(domain) => {
          setActiveVerticalDomain(domain);
          try {
            sessionStorage.setItem('geniis_active_vertical_domain', domain);
          } catch {
            // ignore
          }
        }}
        studioMatrix={studioMatrix}
        organizationId={data?.activeOrganization?.id || null}
        planRuntime={data?.planRuntime || null}
        siteName={siteSettings?.siteName}
        logoUrl={siteSettings?.logoUrl}
        logoUrlLight={siteSettings?.logoUrlLight || siteSettings?.logoUrl}
        logoUrlDark={siteSettings?.logoUrlDark}
        theme={theme}
        brandDisplayMode={siteSettings?.seoConfig?.brandDisplayMode}
        brandLogoSize={siteSettings?.seoConfig?.brandLogoSize}
        userEmail={platformUser?.email || authUser?.email || null}
        onSignOut={handleSignOut}
        absenceMandateActive={absenceMandateActive}
        />
      </Suspense>

      <div className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-0">
        {/* Top Bar Contract */}
        <header className="h-14 lg:h-20 px-3 sm:px-4 lg:px-8 safe-pt border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md flex items-center justify-between gap-2 sm:gap-4 shrink-0 sticky top-0 z-20">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            {(() => {
              const mode = siteSettings?.seoConfig?.brandDisplayMode || 'logo_only';
              const size = siteSettings?.seoConfig?.brandLogoSize || 'large';
              const mobH = size === 'large' ? 'h-7 max-w-[104px]' : size === 'compact' ? 'h-6 max-w-[92px]' : 'h-7 max-w-[98px]';
              const hasLogo = Boolean(siteSettings?.logoUrl || siteSettings?.logoUrlLight || siteSettings?.logoUrlDark);
              if (hasLogo && mode === 'logo_only') {
                return (
                  <SmartBrandLogo
                    src={siteSettings?.logoUrl}
                    logoUrlLight={siteSettings?.logoUrlLight || siteSettings?.logoUrl}
                    logoUrlDark={siteSettings?.logoUrlDark || siteSettings?.logoUrl}
                    theme={theme}
                    alt={siteSettings?.siteName || texts.appTitle}
                    className={`lg:hidden ${mobH} w-auto object-contain shrink-0`}
                  />
                );
              }
              if (hasLogo && mode === 'logo_and_name') {
                return (
                  <div className="lg:hidden flex items-center gap-1.5 min-w-0 shrink-0">
                    <SmartBrandLogo
                      src={siteSettings?.logoUrl}
                      logoUrlLight={siteSettings?.logoUrlLight || siteSettings?.logoUrl}
                      logoUrlDark={siteSettings?.logoUrlDark || siteSettings?.logoUrl}
                      theme={theme}
                      alt={siteSettings?.siteName || texts.appTitle}
                      className="h-7 w-auto max-w-[82px] object-contain shrink-0"
                    />
                    <span className="hidden sm:inline font-display font-semibold text-sm whitespace-nowrap truncate">
                      {siteSettings?.siteName || texts.appTitle}
                    </span>
                  </div>
                );
              }
              return (
                <span className="lg:hidden font-display font-semibold text-sm whitespace-nowrap truncate shrink-0">
                  {siteSettings?.siteName || texts.appTitle}
                </span>
              );
            })()}
            <button
              type="button"
              onClick={() => setAppView('landing')}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <Home className="w-3.5 h-3.5" />
              {texts.homeSite}
            </button>
            {data && (
              <select
                aria-label="Organisation active"
                value={data.activeOrganization.id}
                onChange={(e) => {
                  const nextOrgId = e.target.value;
                  const orgName =
                    data.organizations.find((o) => o.id === nextOrgId)?.name || 'Organisation';
                  void confirmAndRunAction(
                    {
                      title: `Changer vers « ${orgName} »`,
                      description: 'Confirmez le basculement vers cet espace d’organisation.',
                      successMessage: `Espace actif : ${orgName}.`,
                    },
                    () => setSelectedOrgId(nextOrgId),
                  );
                }}
                className="min-w-0 max-w-[140px] sm:max-w-[220px] truncate px-2 sm:px-2.5 py-1.5 text-[11.5px] sm:text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
              >
                {data.organizations.map((org) => (
                  <option key={org.id} value={org.id} data-no-translate="true">
                    {org.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {data?.isPlatformAdmin && (
              <div className="hidden md:flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => handleSwitchWorkspaceView('user')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs whitespace-nowrap"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">Vue Utilisateur</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchWorkspaceView('admin')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-900 hover:text-white dark:hover:bg-amber-600 transition-colors whitespace-nowrap"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Vue Admin Complet</span>
                </button>
              </div>
            )}

            <div className="hidden md:flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => {
                  if (uiMode === 'simple') return;
                  void confirmAndRunAction(
                    {
                      title: 'Passer en Mode Simple',
                      description: 'Confirmez l’affichage simplifié de l’espace de travail.',
                      successMessage: 'Mode Simple activé.',
                    },
                    () => setUiMode('simple'),
                  );
                }}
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
                onClick={() => {
                  if (uiMode === 'expert') return;
                  void confirmAndRunAction(
                    {
                      title: 'Passer en Mode Expert',
                      description: 'Confirmez l’affichage détaillé avec options avancées.',
                      successMessage: 'Mode Expert activé.',
                    },
                    () => setUiMode('expert'),
                  );
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  uiMode === 'expert'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {texts.expertMode}
              </button>
            </div>

            <div className="hidden md:block">
              <PWAInstallButton
                compact
                appInstallers={siteSettings?.appInstallers}
                onOpenAppsHub={() => setAppsModalOpen(true)}
              />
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

            {data?.activeOrganization?.id && (
              <NotificationsBell
                organizationId={data.activeOrganization.id}
                onAction={(action) => {
                  if (action.type === 'navigate_section' && action.section) {
                    setActiveSection(action.section as NavSectionId);
                    return;
                  }
                  if (
                    (action.type === 'launch_genuis_seo' || action.type === 'open_seo_snippet') &&
                    action.cmsConnectionId
                  ) {
                    setGenuisSeoLaunch({
                      cmsConnectionId: action.cmsConnectionId,
                      siteLabel: action.type === 'open_seo_snippet' ? 'Configuration du site' : 'Site connecté',
                      siteUrl: '',
                      target: action.target || (action.type === 'open_seo_snippet' ? 'setup' : 'analytics'),
                      initialTab: action.type === 'open_seo_snippet' ? 'snippet' : 'launch',
                    });
                  }
                }}
              />
            )}

            <button
              type="button"
              onClick={() => setSpotlightOpen(true)}
              title="Explorer les pros & demandes (Ctrl+K)"
              aria-label="Explorer les pros et demandes"
              className="w-8 h-8 sm:w-auto sm:h-auto sm:p-2 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="Basculer thème clair / sombre"
              className="w-8 h-8 sm:w-auto sm:h-auto sm:p-2 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              title={texts.signOut}
              aria-label={texts.signOut}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/40 text-red-700 dark:text-red-300 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="hidden xl:inline">{texts.signOut}</span>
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
              {data.planRuntime?.entitlements?.sponsorBannerEnabled &&
                data.planRuntime?.economyConfig?.sponsorCardEnabled &&
                activeSection !== 'payments' && (
                  <div className="mb-6 p-3.5 rounded-2xl border border-indigo-200/80 dark:border-indigo-900/70 bg-gradient-to-r from-indigo-50/90 via-white to-sky-50/90 dark:from-indigo-950/35 dark:via-slate-900 dark:to-sky-950/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                      <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5 sm:mt-0" />
                      <div className="min-w-0 text-xs">
                        <span className="font-bold text-indigo-700 dark:text-indigo-300 mr-2">
                          {data.planRuntime.economyConfig.sponsorCardBadge}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100 mr-1.5">
                          {data.planRuntime.economyConfig.sponsorCardTitle}
                        </span>
                        <span className="text-slate-600 dark:text-slate-400">
                          —{' '}
                          {resolveSponsorCardText(
                            data.planRuntime.economyConfig.sponsorCardText,
                            formatCurrencyAmount(
                              data.planRuntime.minPaidPlanPriceEur ?? 19,
                              currency,
                              language,
                              data.planRuntime.minPaidPlanPriceXof,
                            ),
                          )}
                        </span>
                      </div>
                    </div>
                    {data.planRuntime?.economyConfig?.sponsorCardUrl &&
                    data.planRuntime.economyConfig.sponsorCardUrl !== '#tarifs' &&
                    /^https?:\/\//i.test(data.planRuntime.economyConfig.sponsorCardUrl) ? (
                      <a
                        href={data.planRuntime.economyConfig.sponsorCardUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto"
                      >
                        <span>{data.planRuntime.economyConfig.sponsorCardCtaLabel || 'Découvrir'}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveSection('payments')}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto"
                      >
                        <span>{data.planRuntime.economyConfig.sponsorCardCtaLabel || 'Découvrir'}</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}

              {getPlanGateReason(activeSection) ? (
                <div className="p-8 rounded-2xl border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900 max-w-2xl mx-auto text-center space-y-4">
                  <Lock className="w-10 h-10 mx-auto text-amber-500" />
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                    Module verrouillé sur le forfait « {data.planRuntime?.planSpec?.name || data.activeOrganization.planTier} »
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    {getPlanGateReason(activeSection)}
                  </p>
                  <div className="flex flex-wrap justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveSection('payments')}
                      className="px-4 py-2 text-xs font-semibold rounded-lg bg-sky-700 hover:bg-sky-800 text-white"
                    >
                      Changer de forfait ou activer un Pass 24h
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSection('overview')}
                      className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      Retour au tableau de bord
                    </button>
                  </div>
                </div>
              ) : !isSectionUnlocked(activeSection) ? (
                <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 max-w-2xl mx-auto text-center space-y-4">
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                    Espace verrouillé selon vos postes actifs
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Cet atelier est masqué par défaut et ne s’active que lorsque vous recrutez et activez le poste correspondant (Répétiteur, Enseignant, Studio Créatif &amp; Mode, Studio Métiers 3D BTP/Menuiserie/Bijouterie/Réparation/Santé, SEO / Web ou Développeur).
                  </p>
                  <div className="flex justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveSection('workforce')}
                      className="px-4 py-2 text-xs font-semibold rounded-lg bg-sky-700 hover:bg-sky-800 text-white"
                    >
                      Recruter & activer un poste
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSection('overview')}
                      className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      Retour au tableau de bord
                    </button>
                  </div>
                </div>
              ) : (
                <ViewErrorBoundary key={activeSection} activeSection={activeSection}>
                <Suspense fallback={<LazyViewFallback />}>
                  {activeSection === 'overview' && (
                    <OverviewView
                      uiMode={uiMode}
                      language={language}
                      currency={currency}
                      organization={data.activeOrganization}
                      readiness={data.readiness}
                      agents={data.agents}
                      professions={data.professions}
                      permissions={data.permissions}
                      missions={data.missions}
                      assets={data.assets}
                      wallet={data.wallet}
                      isPlatformAdmin={Boolean(data.isPlatformAdmin)}
                      onNavigate={setActiveSection}
                      onOpenAgentDesk={handleOpenAgentDesk}
                      onRecruitFromSpace={handleRecruitFromSpace}
                    />
                  )}
                  {activeSection === 'agent_desk' && (
                    <AgentDeskView
                      uiMode={uiMode}
                      language={language}
                      currency={currency}
                      organizationId={data.activeOrganization.id}
                      organizationName={data.activeOrganization.name}
                      organizationCountry={data.activeOrganization.country}
                      planTier={data.activeOrganization.planTier}
                      studioMatrix={studioMatrix}
                      userName={userDisplayName || null}
                      agents={data.agents}
                      schedules={data.schedules}
                      isPlatformAdmin={Boolean(data.isPlatformAdmin)}
                      initialAgentId={deskTargetAgentId}
                      onClearInitialAgent={() => setDeskTargetAgentId(null)}
                      onNavigate={setActiveSection}
                      onRefreshWorkspace={() => loadWorkspace(data.activeOrganization.id)}
                      onOpenJarvisWithPrompt={(promptText) =>
                        setJarvisExternalPrompt({ id: `${Date.now()}`, text: promptText })
                      }
                      onOpenGenuisSeo={setGenuisSeoLaunch}
                    />
                  )}
                  {activeSection === 'delegation_absence' && (
                    <DelegationAndAbsenceView
                      uiMode={uiMode}
                      language={language}
                      currency={currency}
                      organizationId={data.activeOrganization.id}
                      organizationName={data.activeOrganization.name}
                      agents={data.agents}
                      onNavigate={setActiveSection}
                      onRefreshWorkspace={() => loadWorkspace(data.activeOrganization.id)}
                      onMandateStatusChange={(active) => setAbsenceMandateActive(active)}
                    />
                  )}
                  {activeSection === 'agent_training' && (
                    <TrainAgentView
                      uiMode={uiMode}
                      organizationId={data.activeOrganization.id}
                      organizationName={data.activeOrganization.name}
                      agents={data.agents}
                      onOpenAgentDesk={handleOpenAgentDesk}
                    />
                  )}
                  {activeSection === 'workforce' && (
                    <WorkforceStudioView
                      uiMode={uiMode}
                      language={language}
                      currency={currency}
                      organization={data.activeOrganization}
                      wallet={data.wallet}
                      organizationId={data.activeOrganization.id}
                      country={data.activeOrganization.country}
                      agents={data.agents}
                      professions={data.professions}
                      skills={data.skills}
                      schedules={data.schedules}
                      permissions={data.permissions}
                      missions={data.missions}
                      departmentFilter={selectedDepartmentFilter}
                      isPlatformAdmin={Boolean(data.isPlatformAdmin)}
                      preselectedRecruitIntent={preselectedRecruitIntent}
                      onClearRecruitIntent={() => setPreselectedRecruitIntent(null)}
                      onClearDepartmentFilter={() => setSelectedDepartmentFilter(null)}
                      onRefreshWorkspace={() => loadWorkspace(data.activeOrganization.id)}
                      onNavigate={setActiveSection}
                      onOpenAgentDesk={handleOpenAgentDesk}
                    />
                  )}
                  {activeSection === 'team' && (
                    <div className="space-y-6 studio-enter">
                      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
                        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                          {uiMode === 'simple'
                            ? 'Studio d’équipe · Postes actifs & Collaborateurs'
                            : 'Studio d’équipe · Effectif IA 1:1, Organigramme & Collaborateurs Humains'}
                        </h1>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                          Pilotez en un seul espace l’ensemble des agents déployés dans {data.activeOrganization.name} (1 poste = 1 agent), leur organigramme, leurs horaires, leur licenciement et vos collaborateurs humains.
                        </p>
                      </div>
                      <TeamAndAiWorkforceTab
                        organizationId={data.activeOrganization.id}
                        organizationName={data.activeOrganization.name}
                        language={language}
                        currency={currency}
                        country={data.activeOrganization.country}
                        agents={data.agents}
                        professions={data.professions}
                        schedules={data.schedules}
                        permissions={data.permissions}
                        missions={data.missions}
                        wallet={data.wallet}
                        isPlatformAdmin={Boolean(data.isPlatformAdmin)}
                        onRefreshWorkspace={() => loadWorkspace(data.activeOrganization.id)}
                        onNavigateToWorkforce={() => setActiveSection('workforce')}
                        onOpenAgentDesk={handleOpenAgentDesk}
                      />
                    </div>
                  )}
                  {activeSection === 'missions' && (
                    <MissionsView
                      uiMode={uiMode}
                      language={language}
                      organizationId={data.activeOrganization.id}
                      organizationCountry={data.activeOrganization.country}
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
                      planRuntime={data.planRuntime || null}
                      onOpenPayments={() => setActiveSection('payments')}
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
                      platformUserEmail={platformUser?.email || null}
                      agents={data.agents}
                      professions={data.professions}
                      schedules={data.schedules}
                      permissions={data.permissions}
                      initialTab={settingsInitialTab}
                      prefillDemandQuery={prefillDemandQuery}
                      onSelectOrganization={(id) => setSelectedOrgId(id)}
                      onRefresh={() => loadWorkspace(data.activeOrganization.id)}
                      onNavigateToWorkforce={() => setActiveSection('workforce')}
                      onOpenAgentDesk={handleOpenAgentDesk}
                      onOpenProPage={handleOpenProPage}
                      onOpenExplorer={() => handleOpenExplorer()}
                      onSignedOut={() => {
                        try {
                          sessionStorage.removeItem('uaw_jarvis_greeted_user');
                        } catch {
                          // ignore
                        }
                        setPlatformSessionToken(null);
                        setPlatformUser(null);
                        setData(null);
                        setAppView('auth');
                      }}
                    />
                  )}
                  {activeSection === 'tutor' && (
                    <TutorView
                      uiMode={uiMode}
                      language={language}
                      organizationId={data.activeOrganization.id}
                      onBackToDesk={() => setActiveSection('agent_desk')}
                    />
                  )}
                  {activeSection === 'teacher' && (
                    <TeacherView
                      uiMode={uiMode}
                      language={language}
                      organizationId={data.activeOrganization.id}
                      onBackToDesk={() => setActiveSection('agent_desk')}
                    />
                  )}
                  {activeSection === 'creative' && (
                    <CreativeStudioView
                      uiMode={uiMode}
                      language={language}
                      organizationId={data.activeOrganization.id}
                      organizationName={data.activeOrganization.name}
                      readiness={data.readiness}
                      agents={data.agents}
                      onRefreshWorkspace={() => loadWorkspace(data.activeOrganization.id)}
                    />
                  )}
                  {activeSection === 'vertical_studio' && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                        <div>
                          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                            {(studioMatrix?.studios?.[resolvedVerticalDomain] || DEFAULT_STUDIO_PRICING_MATRIX.studios[resolvedVerticalDomain])?.label || 'Studio Métier 3D'}
                          </h1>
                          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                            {(studioMatrix?.studios?.[resolvedVerticalDomain] || DEFAULT_STUDIO_PRICING_MATRIX.studios[resolvedVerticalDomain])?.description}
                          </p>
                        </div>
                        {unlockedNonFashionDomains.length > 1 && (
                          <div className="flex flex-wrap gap-1.5">
                            {unlockedNonFashionDomains.map((dom) => (
                              <button
                                key={dom}
                                type="button"
                                onClick={() => {
                                  setActiveVerticalDomain(dom);
                                  try {
                                    sessionStorage.setItem('geniis_active_vertical_domain', dom);
                                  } catch {
                                    // ignore
                                  }
                                }}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                                  resolvedVerticalDomain === dom
                                    ? 'bg-slate-900 dark:bg-sky-600 text-white border-transparent'
                                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                                }`}
                              >
                                {(studioMatrix?.studios?.[dom] || DEFAULT_STUDIO_PRICING_MATRIX.studios[dom])?.shortLabel || dom}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {resolvedVerticalDomain === 'btp_painting' ||
                      resolvedVerticalDomain === 'repair_universal' ||
                      resolvedVerticalDomain === 'medical_health' ? (
                        <VerticalArsenalStudioView
                          organizationId={data.activeOrganization.id}
                          domain={resolvedVerticalDomain}
                          currency={currency === 'EUR' || currency === 'USD' ? currency : 'XOF'}
                          onShareToChat={(pitchText) => {
                            setJarvisExternalPrompt({ id: `${Date.now()}`, text: pitchText });
                            setActiveSection('agent_desk');
                          }}
                          onRefreshWorkspace={() => loadWorkspace(data.activeOrganization.id)}
                        />
                      ) : (
                        <StudioUniversal3DWorkbench
                          organizationId={data.activeOrganization.id}
                          domain={resolvedVerticalDomain as UniversalStudioWorkbenchDomain}
                          currency={currency === 'EUR' || currency === 'USD' ? currency : 'XOF'}
                          onShareToChat={(pitchText) => {
                            setJarvisExternalPrompt({ id: `${Date.now()}`, text: pitchText });
                            setActiveSection('agent_desk');
                          }}
                          onRefreshWorkspace={() => loadWorkspace(data.activeOrganization.id)}
                        />
                      )}
                    </div>
                  )}
                  {activeSection === 'seo_studio' && (
                    <SeoAndDevStudioView
                      initialTab="seo"
                      uiMode={uiMode}
                      language={language}
                      organizationId={data.activeOrganization.id}
                      agents={data.agents}
                      isPlatformAdmin={Boolean(data.isPlatformAdmin)}
                      onOpenAgentDesk={handleOpenAgentDesk}
                      onOpenGenuisSeo={setGenuisSeoLaunch}
                    />
                  )}
                  {activeSection === 'dev_studio' && (
                    <SeoAndDevStudioView
                      initialTab="dev"
                      uiMode={uiMode}
                      language={language}
                      organizationId={data.activeOrganization.id}
                      agents={data.agents}
                      isPlatformAdmin={Boolean(data.isPlatformAdmin)}
                      onOpenAgentDesk={handleOpenAgentDesk}
                      onOpenGenuisSeo={setGenuisSeoLaunch}
                    />
                  )}
                  {activeSection === 'integrations' && (
                    <IntegrationsHubView
                      uiMode={uiMode}
                      organizationId={data.activeOrganization.id}
                      organizationName={data.activeOrganization.name}
                      onNavigate={setActiveSection}
                    />
                  )}
                  {activeSection === 'revenue_hunter' && (
                    <RevenueHunterWhatsAdsView
                      uiMode={uiMode}
                      currency={currency}
                      language={language}
                      organizationId={data.activeOrganization.id}
                      organizationName={data.activeOrganization.name}
                      organizationCountry={data.activeOrganization.country}
                      onRefreshWorkspace={() => loadWorkspace(data.activeOrganization.id)}
                    />
                  )}
                  {activeSection === 'nextgen_hub' && (
                    <NextGenPlatformHubView
                      uiMode={uiMode}
                      currency={currency}
                      language={language}
                      organizationId={data.activeOrganization.id}
                      organizationName={data.activeOrganization.name}
                      agents={data.agents}
                      onRefreshWorkspace={() => loadWorkspace(data.activeOrganization.id)}
                    />
                  )}
                  {activeSection === 'runtime' && (
                    <SoftwareAndRuntimeView
                      uiMode={uiMode}
                      language={language}
                      organizationId={data.activeOrganization.id}
                      organizations={data.organizations}
                      agents={data.agents}
                      missions={data.missions}
                      onRefreshWorkspace={() => loadWorkspace(data.activeOrganization.id)}
                      onOpenAgentDesk={handleOpenAgentDesk}
                      onOpenGenuisSeo={setGenuisSeoLaunch}
                    />
                  )}
                  {activeSection === 'network' && (
                    <NetworkAndPerformanceView
                      uiMode={uiMode}
                      language={language}
                      organizationId={data.activeOrganization.id}
                      organizationName={data.activeOrganization.name}
                      professions={data.professions}
                      isPlatformAdmin={Boolean(data.isPlatformAdmin)}
                      onRefreshWorkspace={() => loadWorkspace(data.activeOrganization.id)}
                    />
                  )}
                  {activeSection === 'payments' && (
                    <PaymentsAndTwinView
                      uiMode={uiMode}
                      language={language}
                      currency={currency}
                      organizationId={data.activeOrganization.id}
                      currentPlanTier={data.activeOrganization.planTier}
                      planRuntime={data.planRuntime || null}
                      wallet={data.wallet}
                      isPlatformAdmin={Boolean(data.isPlatformAdmin)}
                      preselectedPlanId={preselectedPlanId}
                      onClearPreselectedPlan={() => setPreselectedPlanId(null)}
                      onRefreshWorkspace={() => loadWorkspace(data.activeOrganization.id)}
                    />
                  )}
                  {activeSection === 'byom' && (
                    <BYOMView
                      uiMode={uiMode}
                      organizationId={data.activeOrganization.id}
                      isPlatformAdmin={Boolean(data.isPlatformAdmin)}
                      hideAdminTab={true}
                      currency={currency}
                      language={language}
                      wallet={data.wallet}
                      onRefreshWorkspace={() => loadWorkspace(data.activeOrganization.id)}
                      onOpenMediaStudio={() => setActiveSection('creative')}
                    />
                  )}
                  {(activeSection === 'admin_backoffice' ||
                    activeSection === 'site_settings' ||
                    activeSection === 'genuis_seo' ||
                    activeSection === 'admin_database') && (
                    <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 max-w-2xl mx-auto text-center space-y-4">
                      <ShieldCheck className="w-10 h-10 mx-auto text-amber-600" />
                      <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                        Outil déplacé dans la Vue Admin Complet
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        La Vue Utilisateur et la Console Super-Admin sont désormais entièrement séparées pour plus de clarté.
                      </p>
                      <div className="flex justify-center gap-3">
                        {data.isPlatformAdmin && (
                          <button
                            type="button"
                            onClick={() => handleSwitchWorkspaceView('admin')}
                            className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-slate-800 text-white"
                          >
                            Ouvrir Vue Admin Complet (1 clic)
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveSection('overview')}
                          className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                        >
                          Retour au tableau de bord
                        </button>
                      </div>
                    </div>
                  )}
                  {activeSection === 'help' && (
                    <HelpAndSupportView
                      uiMode={uiMode}
                      organizationId={data.activeOrganization.id}
                      agents={data.agents}
                      professions={data.professions}
                    />
                  )}
                </Suspense>
                </ViewErrorBoundary>
              )}
            </>
          ) : null}
        </main>

        <footer className="border-t border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-950/60 px-4 lg:px-8 py-4 lg:py-4 text-[11px] lg:text-xs text-slate-500 dark:text-slate-400 flex flex-col items-center text-center lg:flex-row lg:items-center lg:justify-between lg:text-left gap-2.5 lg:gap-3">
          <div className="flex flex-wrap items-center justify-center lg:justify-end gap-x-2.5 lg:gap-x-4 gap-y-1 lg:order-2">
            <button type="button" onClick={() => handleOpenLegal('about', 'workspace')} className="hover:text-slate-900 dark:hover:text-slate-200 whitespace-nowrap">
              À propos
            </button>
            <span className="lg:hidden opacity-40" aria-hidden="true">·</span>
            <button type="button" onClick={() => handleOpenLegal('legal', 'workspace')} className="hover:text-slate-900 dark:hover:text-slate-200 whitespace-nowrap">
              {texts.legalNotice}
            </button>
            <span className="lg:hidden opacity-40" aria-hidden="true">·</span>
            <button type="button" onClick={() => handleOpenLegal('privacy', 'workspace')} className="hover:text-slate-900 dark:hover:text-slate-200 whitespace-nowrap">
              {texts.privacyPolicy}
            </button>
            <span className="lg:hidden opacity-40" aria-hidden="true">·</span>
            <button type="button" onClick={() => handleOpenLegal('terms', 'workspace')} className="hover:text-slate-900 dark:hover:text-slate-200 whitespace-nowrap">
              {texts.termsOfUse}
            </button>
          </div>
          <div className="text-[10.5px] lg:text-xs text-slate-500/90 dark:text-slate-400 leading-snug lg:order-1">
            <span>
              {(() => {
                const copy =
                  siteSettings?.renderedCopyright ||
                  `${siteSettings?.siteName || 'Geniis'} · ${geoContext.countryLabel}`;
                return /genuis box/i.test(copy)
                  ? copy
                  : `${copy} · Propriété du groupe Genuis Box · Développé par ${siteSettings?.developerCreditName || 'Genuis Box'}`;
              })()}
            </span>
          </div>
        </footer>
      </div>

      <Suspense fallback={null}>
        <MobileBottomNav
          activeSection={activeSection}
          onSelect={setActiveSection}
          language={language}
          uiMode={uiMode}
          onToggleUiMode={() => setUiMode((m) => (m === 'simple' ? 'expert' : 'simple'))}
          pendingApprovalsCount={pendingApprovalsCount}
          isPlatformAdmin={Boolean(data?.isPlatformAdmin)}
          onSwitchToAdminView={
            data?.isPlatformAdmin ? () => handleSwitchWorkspaceView('admin') : undefined
          }
          agents={data?.agents || []}
          activeDepartmentFilter={selectedDepartmentFilter}
          onSelectDepartment={(dept) => setSelectedDepartmentFilter(dept)}
          activeVerticalDomain={resolvedVerticalDomain}
          onSelectVerticalDomain={(domain) => {
            setActiveVerticalDomain(domain);
            try {
              sessionStorage.setItem('geniis_active_vertical_domain', domain);
            } catch {
              // ignore
            }
          }}
          studioMatrix={studioMatrix}
          organizationId={data?.activeOrganization?.id || null}
          planRuntime={data?.planRuntime || null}
          organizationName={data?.activeOrganization?.name}
          userEmail={platformUser?.email || authUser?.email || null}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onOpenHome={() => setAppView('landing')}
          onSignOut={handleSignOut}
          absenceMandateActive={absenceMandateActive}
        />
        {appsModalOpen && (
          <AppsDownloadModal
            open={appsModalOpen}
            onClose={() => setAppsModalOpen(false)}
            organizationId={data?.activeOrganization?.id}
            appInstallers={siteSettings?.appInstallers}
          />
        )}
      </Suspense>
      <OfflineIndicator />
      <Suspense fallback={null}>
        <JarvisCopilotWidget
          language={language}
          context={{
            isAuthenticated: true,
            appView: 'workspace',
            userName: userDisplayName || null,
            userEmail: userEmailResolved,
            section: activeSection,
            organizationId: data?.activeOrganization?.id,
            organizationName: data?.activeOrganization?.name,
            agentsCount: data?.agents?.length || 0,
            absenceMandateActive,
            pendingValidationsCount: pendingApprovalsCount,
            creditsRemaining:
              Number(data?.wallet?.monthlyIncludedCredits || 0) +
              Number(data?.wallet?.purchasedCredits || 0),
          }}
          agents={data?.agents || []}
          studioMatrix={studioMatrix}
          planTier={data?.activeOrganization?.planTier || null}
          proactiveTrigger={jarvisProactive}
          onDismissProactive={() => setJarvisProactive(null)}
          externalPromptRequest={jarvisExternalPrompt}
          onConsumeExternalPrompt={() => setJarvisExternalPrompt(null)}
          recentTechnicalError={jarvisTechError}
          onClearTechnicalError={() => setJarvisTechError(null)}
          onNavigate={setActiveSection}
          onOpenApps={() => setAppsModalOpen(true)}
          onPrefillAgent={handlePrefillAgentFromJarvis}
        />
      </Suspense>
      <SpotlightFinderModal
        open={spotlightOpen}
        onClose={() => setSpotlightOpen(false)}
        isAuthenticated={true}
        onOpenProPage={handleOpenProPage}
        onOpenExplorer={handleOpenExplorer}
        onSendBriefToChat={handleSendBriefToIntegratedChat}
        onOpenPublishDemand={handleOpenPublishDemand}
      />
      {data?.activeOrganization?.id && (
        <GenuisSeoLaunchModal
          organizationId={data.activeOrganization.id}
          request={genuisSeoLaunch}
          onClose={() => setGenuisSeoLaunch(null)}
          onOpenLocalSeoStudio={() => setActiveSection('seo_studio')}
        />
      )}
    </div>
  );
}
