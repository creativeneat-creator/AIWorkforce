import React from 'react';
import {
  Activity,
  BookOpen,
  BriefcaseBusiness,
  Building2,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Code2,
  Cpu,
  CreditCard,
  FolderArchive,
  Globe2,
  GraduationCap,
  Grid2X2,
  Hammer,
  HeartPulse,
  HelpCircle,
  Home,
  Laptop,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  MessagesSquare,
  Moon,
  Package,
  Palette,
  Plane,
  Play,
  PlugZap,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  Target,
  Trees,
  Users,
  Workflow,
  Wrench,
  X,
} from 'lucide-react';
import type { AgentRecord, OrganizationPlanRuntime, SupportedLanguage, ThemeMode, UiMode } from '../shared/types';
import { computeUnlockedRoleCapabilities } from '../shared/roleIntelligence';
import {
  DEFAULT_STUDIO_PRICING_MATRIX,
  resolveAgentWorkshops,
  type StudioDomainId,
  type StudioPricingMatrix,
} from '../shared/verticalStudios';
import { getUiTexts, type NavSectionId } from '../lib/i18n';
import { SmartBrandLogo } from './SmartBrandLogo';

interface NavigationProps {
  activeSection: NavSectionId;
  onSelect: (section: NavSectionId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  language: SupportedLanguage;
  uiMode: UiMode;
  pendingApprovalsCount: number;
  isPlatformAdmin?: boolean;
  onSwitchToAdminView?: () => void;
  agents?: AgentRecord[];
  activeDepartmentFilter?: string | null;
  onSelectDepartment?: (department: string | null) => void;
  activeVerticalDomain?: StudioDomainId | null;
  onSelectVerticalDomain?: (domain: StudioDomainId) => void;
  studioMatrix?: StudioPricingMatrix | null;
  organizationId?: string | null;
  planRuntime?: OrganizationPlanRuntime | null;
  siteName?: string;
  logoUrl?: string;
  logoUrlLight?: string;
  logoUrlDark?: string;
  theme?: ThemeMode;
  brandDisplayMode?: 'logo_only' | 'name_only' | 'logo_and_name';
  brandLogoSize?: 'compact' | 'standard' | 'large';
  userEmail?: string | null;
  onSignOut?: () => void;
  absenceMandateActive?: boolean;
}

interface NavItemSpec {
  id: NavSectionId;
  icon: React.ComponentType<{ className?: string }>;
}

type NavGroupKey = 'cockpit' | 'workforce';

const CORE_GROUPS: { groupKey: NavGroupKey; items: NavItemSpec[] }[] = [
  {
    groupKey: 'cockpit',
    items: [
      { id: 'overview', icon: LayoutDashboard },
      { id: 'agent_desk', icon: MessagesSquare },
      { id: 'delegation_absence', icon: Plane },
      { id: 'agent_training', icon: Sparkles },
      { id: 'missions', icon: Play },
      { id: 'control', icon: Activity },
    ],
  },
  {
    groupKey: 'workforce',
    items: [
      { id: 'workforce', icon: BriefcaseBusiness },
      { id: 'team', icon: Users },
      { id: 'revenue_hunter', icon: Target },
    ],
  },
];

const ECOSYSTEM_ITEMS: NavItemSpec[] = [
  { id: 'integrations', icon: PlugZap },
  { id: 'nextgen_hub', icon: Workflow },
  { id: 'runtime', icon: Laptop },
  { id: 'network', icon: Share2 },
  { id: 'byom', icon: Cpu },
  { id: 'payments', icon: CreditCard },
  { id: 'storage', icon: FolderArchive },
  { id: 'help', icon: HelpCircle },
  { id: 'settings', icon: Settings },
];

export const DesktopSidebar: React.FC<NavigationProps> = ({
  activeSection,
  onSelect,
  collapsed,
  onToggleCollapse,
  language,
  uiMode,
  pendingApprovalsCount,
  isPlatformAdmin = false,
  onSwitchToAdminView,
  agents = [],
  activeDepartmentFilter = null,
  onSelectDepartment,
  activeVerticalDomain = null,
  onSelectVerticalDomain,
  studioMatrix = null,
  organizationId = null,
  planRuntime = null,
  siteName,
  logoUrl,
  logoUrlLight,
  logoUrlDark,
  theme,
  brandDisplayMode = 'logo_only',
  brandLogoSize = 'standard',
  userEmail,
  onSignOut,
  absenceMandateActive = false,
}) => {
  const texts = getUiTexts(language, uiMode);
  const effectivePlanTier = planRuntime?.planTier || null;
  const caps = computeUnlockedRoleCapabilities(agents, isPlatformAdmin, studioMatrix, {
    organizationId,
    planTier: effectivePlanTier,
  });

  const activeAgentsList = agents.filter((a) => a.status === 'active');
  const agentResolutions = activeAgentsList.map((a) =>
    resolveAgentWorkshops(a, studioMatrix, {
      organizationId,
      planTier: effectivePlanTier,
    }),
  );

  // If active agents exist and Admin explicitly configured every active agent to exclude local_storefront
  // (via mode: 'none', mode: 'custom' without 'local_storefront', or plan lock), hide Chasseur & Vitrines for non-admins.
  const isRevenueHunterExplicitlyBlocked =
    !isPlatformAdmin &&
    agentResolutions.length > 0 &&
    !agentResolutions.some((res) => {
      if (res.mode === 'none' || res.lockedByPlan) return false;
      if (res.mode === 'custom') return res.workshops.includes('local_storefront');
      return res.visibility.showInSidebar;
    }) &&
    agentResolutions.every(
      (res) =>
        res.mode === 'none' ||
        res.lockedByPlan ||
        (res.mode === 'custom' && !res.workshops.includes('local_storefront')) ||
        !res.visibility.showInSidebar,
    );

  const hasAdminWorkshopUnlockFor = (
    check: (res: ReturnType<typeof resolveAgentWorkshops>) => boolean,
  ): boolean =>
    agentResolutions.some((res) => res.source !== 'auto' && !res.lockedByPlan && check(res));

  const isLockedByPlan = (sectionId: NavSectionId): boolean => {
    const ent = planRuntime?.entitlements;
    if (!ent) return false;
    if (sectionId === 'storage') return !ent.vaultEnabled;
    if (sectionId === 'network') return !ent.sharedNetworkEnabled;
    if (sectionId === 'tutor') {
      if (hasAdminWorkshopUnlockFor((r) => r.workshops.includes('tutor_pedagogical'))) return false;
      return !ent.tutorEducationEnabled;
    }
    if (sectionId === 'teacher') {
      if (hasAdminWorkshopUnlockFor((r) => r.workshops.includes('teacher_assistant'))) return false;
      return !ent.tutorEducationEnabled;
    }
    if (sectionId === 'creative') {
      if (
        hasAdminWorkshopUnlockFor(
          (r) => r.workshops.includes('creative_studio') || r.studioDomains.includes('fashion'),
        )
      ) {
        return false;
      }
      return !ent.studioCreationEnabled;
    }
    if (sectionId === 'dev_studio') {
      if (hasAdminWorkshopUnlockFor((r) => r.workshops.includes('dev_studio'))) return false;
      return !ent.studioCreationEnabled;
    }
    if (sectionId === 'vertical_studio') {
      if (hasAdminWorkshopUnlockFor((r) => r.studioDomains.some((d) => d !== 'fashion'))) return false;
      return !ent.studioCreationEnabled;
    }
    if (sectionId === 'seo_studio') {
      if (hasAdminWorkshopUnlockFor((r) => r.workshops.includes('seo_studio'))) return false;
      return !ent.seoAuditEnabled;
    }
    if (sectionId === 'byom') {
      return !ent.byomAllowed && !planRuntime?.economyConfig?.allowFreeTierUserKeyOrLocal;
    }
    return false;
  };

  const unlockedSpecialtyStudios: NavItemSpec[] = [
    ...(caps.canTutor ? [{ id: 'tutor' as const, icon: BookOpen }] : []),
    ...(caps.canTeacher ? [{ id: 'teacher' as const, icon: GraduationCap }] : []),
    ...(caps.canCreative ? [{ id: 'creative' as const, icon: Palette }] : []),
    ...(caps.canSeoStudio ? [{ id: 'seo_studio' as const, icon: Globe2 }] : []),
    ...(caps.canDevStudio ? [{ id: 'dev_studio' as const, icon: Code2 }] : []),
  ];

  const unlockedVerticalDomains = caps.unlockedVerticalDomains.filter((d) => d !== 'fashion');

  const VERTICAL_DOMAIN_ICONS: Record<StudioDomainId, React.ComponentType<{ className?: string }>> = {
    fashion: Palette,
    btp_painting: Building2,
    repair_universal: Wrench,
    medical_health: HeartPulse,
    carpentry_metal: Hammer,
    jewelry_crafts: Sparkles,
    packaging_print: Package,
    landscape_staging: Trees,
    cinema_events_pastry: Clapperboard,
  };

  const hasDynamicRolesOrStudios =
    unlockedSpecialtyStudios.length > 0 ||
    unlockedVerticalDomains.length > 0 ||
    caps.activeDepartments.length > 0;

  const visibleEcosystemItems = ECOSYSTEM_ITEMS;

  const renderNavButton = (item: NavItemSpec) => {
    const Icon = item.icon;
    const active =
      activeSection === item.id &&
      !(item.id === 'workforce' && Boolean(activeDepartmentFilter));
    const label = texts.label(item.id);
    const locked = isLockedByPlan(item.id);
    return (
      <button
        key={item.id}
        type="button"
        data-jarvis-target={`nav-${item.id}`}
        onClick={() => {
          onSelectDepartment?.(null);
          onSelect(item.id);
        }}
        title={collapsed ? (locked ? `${label} (Forfait)` : label) : undefined}
        className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-sky-600 ${
          active
            ? 'bg-sky-50/90 text-sky-900 dark:bg-sky-950/70 dark:text-sky-200 font-semibold shadow-xs ring-1 ring-sky-200/70 dark:ring-sky-800/60'
            : locked
              ? 'text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-slate-100'
        }`}
      >
        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-sky-600 dark:text-sky-400' : ''}`} />
        {!collapsed && <span className="truncate flex-1 text-left">{label}</span>}
        {!collapsed && locked && (
          <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
        )}
        {!collapsed && item.id === 'missions' && pendingApprovalsCount > 0 && (
          <span className="font-mono-tabular text-xs font-semibold text-amber-700 dark:text-amber-400">
            {pendingApprovalsCount}
          </span>
        )}
        {!collapsed && item.id === 'delegation_absence' && absenceMandateActive && (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 text-[9px] font-bold shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
            ACTIF
          </span>
        )}
      </button>
    );
  };

  return (
    <aside
      className={`hidden lg:flex flex-col shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 transition-all duration-200 ${
        collapsed ? 'w-[72px]' : 'w-[272px]'
      }`}
    >
      <div className="h-20 flex items-center justify-between px-4 border-b border-slate-200 dark:border-slate-800">
        {!collapsed && (
          <div className="flex items-center gap-2.5 min-w-0">
            {(logoUrl || logoUrlLight || logoUrlDark) && brandDisplayMode === 'logo_only' ? (
              <SmartBrandLogo
                src={logoUrl}
                logoUrlLight={logoUrlLight}
                logoUrlDark={logoUrlDark}
                theme={theme}
                alt={siteName || texts.appTitle}
                className={`${
                  brandLogoSize === 'compact' ? 'h-9 max-w-[160px]' : 'h-13 sm:h-14 max-w-[215px]'
                } w-auto object-contain`}
              />
            ) : (logoUrl || logoUrlLight || logoUrlDark) && brandDisplayMode === 'logo_and_name' ? (
              <>
                <SmartBrandLogo
                  src={logoUrl}
                  logoUrlLight={logoUrlLight}
                  logoUrlDark={logoUrlDark}
                  theme={theme}
                  alt={siteName || texts.appTitle}
                  className="h-9 w-auto max-w-[115px] object-contain shrink-0"
                />
                <span className="font-display font-semibold text-base tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
                  {siteName || texts.appTitle}
                </span>
              </>
            ) : brandDisplayMode === 'name_only' ? (
              <span className="font-display font-semibold text-base tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
                {siteName || texts.appTitle}
              </span>
            ) : (
              <>
                <div className="w-6 h-6 rounded-md bg-sky-700 dark:bg-sky-500 text-white flex items-center justify-center text-xs font-display font-bold shrink-0">
                  G
                </div>
                <span className="font-display font-semibold text-base tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
                  {siteName || texts.appTitle}
                </span>
              </>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Déplier la barre latérale' : 'Replier la barre latérale'}
          className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-sky-600"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5" aria-label="Navigation principale">
        {CORE_GROUPS.map((group) => (
          <div key={group.groupKey}>
            {!collapsed && (
              <div className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {texts.navGroups[group.groupKey]}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items
                .filter((item) => !(item.id === 'revenue_hunter' && isRevenueHunterExplicitlyBlocked))
                .map(renderNavButton)}
            </div>
          </div>
        ))}

        {hasDynamicRolesOrStudios && (
          <div>
            {!collapsed && (
              <div className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {texts.navGroups.activeStudios}
              </div>
            )}
            <div className="space-y-0.5">
              {unlockedSpecialtyStudios.map(renderNavButton)}
              {unlockedVerticalDomains.map((domain) => {
                const VIcon = VERTICAL_DOMAIN_ICONS[domain] || Layers;
                const studioMeta =
                  studioMatrix?.studios?.[domain] || DEFAULT_STUDIO_PRICING_MATRIX.studios[domain];
                const label = studioMeta?.shortLabel || domain;
                const isDomainActive =
                  activeSection === 'vertical_studio' && activeVerticalDomain === domain;
                const unlockedByAdminRule = hasAdminWorkshopUnlockFor((r) =>
                  r.studioDomains.includes(domain),
                );
                const locked = unlockedByAdminRule ? false : isLockedByPlan('vertical_studio');
                return (
                  <button
                    key={`vertical-${domain}`}
                    type="button"
                    data-jarvis-target={`nav-vertical-${domain}`}
                    onClick={() => {
                      onSelectDepartment?.(null);
                      onSelectVerticalDomain?.(domain);
                      onSelect('vertical_studio');
                    }}
                    title={collapsed ? (locked ? `${label} (Forfait)` : studioMeta?.label || label) : studioMeta?.label}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-sky-600 ${
                      isDomainActive
                        ? 'bg-sky-50/90 text-sky-900 dark:bg-sky-950/70 dark:text-sky-200 font-semibold shadow-xs ring-1 ring-sky-200/70 dark:ring-sky-800/60'
                        : locked
                          ? 'text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <VIcon
                      className={`w-4 h-4 shrink-0 ${
                        isDomainActive ? 'text-sky-600 dark:text-sky-400' : ''
                      }`}
                    />
                    {!collapsed && <span className="truncate flex-1 text-left">{label}</span>}
                    {!collapsed && locked && (
                      <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    )}
                  </button>
                );
              })}
              {caps.activeDepartments.map((dept) => {
                const isDeptActive =
                  activeSection === 'workforce' && activeDepartmentFilter === dept.department;
                return (
                  <button
                    key={dept.id}
                    type="button"
                    onClick={() => {
                      onSelectDepartment?.(dept.department);
                      onSelect('workforce');
                    }}
                    title={
                      collapsed
                        ? `${dept.department} (${dept.count})`
                        : `${dept.sampleTitles.join(', ')}`
                    }
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-sky-600 ${
                      isDeptActive
                        ? 'bg-sky-50/90 text-sky-900 dark:bg-sky-950/70 dark:text-sky-200 font-semibold shadow-xs ring-1 ring-sky-200/70 dark:ring-sky-800/60'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <Layers
                      className={`w-4 h-4 shrink-0 ${
                        isDeptActive ? 'text-sky-600 dark:text-sky-400' : ''
                      }`}
                    />
                    {!collapsed && (
                      <>
                        <span className="truncate flex-1 text-left">{dept.department}</span>
                        <span className="font-mono-tabular text-xs font-semibold text-slate-400 dark:text-slate-500">
                          {dept.count}
                        </span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div>
          {!collapsed && (
            <div className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              {texts.navGroups.ecosystem}
            </div>
          )}
          <div className="space-y-0.5">{visibleEcosystemItems.map(renderNavButton)}</div>
        </div>
      </nav>

      <div className="border-t border-slate-200 dark:border-slate-800 p-3 space-y-2 shrink-0">
        {isPlatformAdmin && onSwitchToAdminView && (
          <button
            type="button"
            onClick={onSwitchToAdminView}
            title={texts.adminWorkspaceBtn}
            aria-label={texts.adminWorkspaceBtn}
            className={`w-full flex items-center ${
              collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
            } py-2.5 rounded-xl text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-amber-600 dark:hover:bg-amber-500 shadow-xs transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-500`}
          >
            <ShieldCheck className="w-4 h-4 shrink-0 text-amber-400 dark:text-white" />
            {!collapsed && <span className="truncate flex-1 text-left">{texts.adminWorkspaceBtn}</span>}
          </button>
        )}
        {!collapsed && (
          <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 space-y-1">
            {userEmail && (
              <div data-no-translate="true" className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 truncate">
                {userEmail}
              </div>
            )}
            <div className="flex items-center justify-between gap-1.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
              <span className="truncate">
                {planRuntime?.planSpec?.name ? `Forfait ${planRuntime.planSpec.name}` : (siteName || texts.appTitle)}
              </span>
              {planRuntime?.microPassActive && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold shrink-0">
                  Pass 24h
                </span>
              )}
            </div>
          </div>
        )}
        {onSignOut && (
          <button
            type="button"
            onClick={onSignOut}
            title={texts.signOut}
            aria-label={texts.signOut}
            className={`w-full flex items-center ${
              collapsed ? 'justify-center px-2' : 'gap-3 px-3'
            } py-2.5 rounded-lg text-sm font-semibold text-red-700 dark:text-red-300 bg-red-50/70 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/40 border border-red-200/80 dark:border-red-900/60 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-red-600`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span className="truncate">{texts.signOut}</span>}
          </button>
        )}
      </div>
    </aside>
  );
};

export const MobileBottomNav: React.FC<{
  activeSection: NavSectionId;
  onSelect: (section: NavSectionId) => void;
  language?: SupportedLanguage;
  uiMode?: UiMode;
  onToggleUiMode?: () => void;
  pendingApprovalsCount?: number;
  isPlatformAdmin?: boolean;
  onSwitchToAdminView?: () => void;
  agents?: AgentRecord[];
  activeDepartmentFilter?: string | null;
  onSelectDepartment?: (department: string | null) => void;
  activeVerticalDomain?: StudioDomainId | null;
  onSelectVerticalDomain?: (domain: StudioDomainId) => void;
  studioMatrix?: StudioPricingMatrix | null;
  organizationId?: string | null;
  planRuntime?: OrganizationPlanRuntime | null;
  organizationName?: string;
  userEmail?: string | null;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
  onOpenHome?: () => void;
  onSignOut?: () => void;
  absenceMandateActive?: boolean;
}> = ({
  activeSection,
  onSelect,
  language = 'fr',
  uiMode = 'simple',
  onToggleUiMode,
  pendingApprovalsCount = 0,
  isPlatformAdmin = false,
  onSwitchToAdminView,
  agents = [],
  activeDepartmentFilter = null,
  onSelectDepartment,
  activeVerticalDomain = null,
  onSelectVerticalDomain,
  studioMatrix = null,
  organizationId = null,
  planRuntime = null,
  organizationName,
  userEmail,
  theme,
  onToggleTheme,
  onOpenHome,
  onSignOut,
  absenceMandateActive = false,
}) => {
  const [launcherOpen, setLauncherOpen] = React.useState(false);
  const texts = getUiTexts(language, uiMode);
  const effectivePlanTier = planRuntime?.planTier || null;
  const caps = computeUnlockedRoleCapabilities(agents, isPlatformAdmin, studioMatrix, {
    organizationId,
    planTier: effectivePlanTier,
  });

  const quickItems: { id: NavSectionId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: texts.mobileQuickNav.overview, icon: LayoutDashboard },
    { id: 'agent_desk', label: texts.mobileQuickNav.agentDesk, icon: MessagesSquare },
    { id: 'workforce', label: texts.mobileQuickNav.workforce, icon: BriefcaseBusiness },
    { id: 'missions', label: texts.mobileQuickNav.missions, icon: Play },
  ];

  const isQuickActive = quickItems.some((q) => q.id === activeSection);

  const ALL_MORE_ITEMS: NavItemSpec[] = [
    { id: 'delegation_absence', icon: Plane },
    { id: 'agent_training', icon: Sparkles },
    { id: 'control', icon: Activity },
    { id: 'team', icon: Users },
    { id: 'revenue_hunter', icon: Target },
    ...(caps.canTutor ? [{ id: 'tutor' as const, icon: BookOpen }] : []),
    ...(caps.canTeacher ? [{ id: 'teacher' as const, icon: GraduationCap }] : []),
    ...(caps.canCreative ? [{ id: 'creative' as const, icon: Palette }] : []),
    ...(caps.canSeoStudio ? [{ id: 'seo_studio' as const, icon: Globe2 }] : []),
    ...(caps.canDevStudio ? [{ id: 'dev_studio' as const, icon: Code2 }] : []),
    ...ECOSYSTEM_ITEMS,
  ];

  const VERTICAL_ICONS: Record<StudioDomainId, React.ComponentType<{ className?: string }>> = {
    fashion: Palette,
    btp_painting: Building2,
    repair_universal: Wrench,
    medical_health: HeartPulse,
    carpentry_metal: Hammer,
    jewelry_crafts: Sparkles,
    packaging_print: Package,
    landscape_staging: Trees,
    cinema_events_pastry: Clapperboard,
  };

  const unlockedVerticalDomains = caps.unlockedVerticalDomains.filter((d) => d !== 'fashion');

  const navigateAndClose = (sectionId: NavSectionId) => {
    onSelectDepartment?.(null);
    onSelect(sectionId);
    setLauncherOpen(false);
  };

  return (
    <>
      <nav
        aria-label="Navigation mobile"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 safe-pb bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/90 dark:border-slate-800 shadow-[0_-4px_20px_rgba(15,23,42,0.06)]"
      >
        <div className="h-[60px] flex items-center justify-around px-1">
          {quickItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateAndClose(item.id)}
                className={`relative flex-1 h-full flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium transition-colors whitespace-nowrap active:scale-95 ${
                  active
                    ? 'text-sky-700 dark:text-sky-400 font-semibold'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 w-8 h-0.5 rounded-full bg-gradient-to-r from-sky-500 to-indigo-500"
                  />
                )}
                <div className="relative">
                  <Icon className="w-[18px] h-[18px]" />
                  {item.id === 'missions' && pendingApprovalsCount > 0 && (
                    <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white text-[9px] font-bold flex items-center justify-center font-mono-tabular">
                      {pendingApprovalsCount > 9 ? '9+' : pendingApprovalsCount}
                    </span>
                  )}
                </div>
                <span className="truncate max-w-[68px]">{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setLauncherOpen(true)}
            aria-label="Ouvrir tous les modules"
            className={`relative flex-1 h-full flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium transition-colors whitespace-nowrap active:scale-95 ${
              launcherOpen || !isQuickActive
                ? 'text-sky-700 dark:text-sky-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {!isQuickActive && !launcherOpen && (
              <span
                aria-hidden="true"
                className="absolute top-0 w-8 h-0.5 rounded-full bg-gradient-to-r from-sky-500 to-indigo-500"
              />
            )}
            <Grid2X2 className="w-[18px] h-[18px]" />
            <span>Plus</span>
          </button>
        </div>
      </nav>

      {/* Native Mobile App Launcher Bottom Sheet */}
      {launcherOpen && (
        <div
          className="lg:hidden fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-xs flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label="Tous les modules et réglages"
          onClick={() => setLauncherOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[85vh] overflow-y-auto rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 pt-3 pb-6 safe-pb shadow-2xl animate-sheet-up space-y-4"
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto" />

            <div className="flex items-center justify-between gap-2 px-1">
              <div className="min-w-0">
                <div className="font-display font-bold text-base text-slate-900 dark:text-slate-100 truncate">
                  {organizationName || 'Menu complet'}
                </div>
                {userEmail && (
                  <div data-no-translate="true" className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {userEmail}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLauncherOpen(false)}
                aria-label="Fermer"
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Mode & Theme Controls Row */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {onOpenHome && (
                <button
                  type="button"
                  onClick={() => {
                    setLauncherOpen(false);
                    onOpenHome();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>Accueil</span>
                </button>
              )}
              {onToggleUiMode && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleUiMode();
                    setLauncherOpen(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-xs font-semibold text-sky-700 dark:text-sky-300 whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Mode {uiMode === 'simple' ? 'Simple → Expert' : 'Expert → Simple'}</span>
                </button>
              )}
              {onToggleTheme && (
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
                >
                  {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                  <span>{theme === 'light' ? 'Sombre' : 'Clair'}</span>
                </button>
              )}
            </div>

            {isPlatformAdmin && onSwitchToAdminView && (
              <button
                type="button"
                onClick={() => {
                  setLauncherOpen(false);
                  onSwitchToAdminView();
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl bg-slate-900 dark:bg-amber-600 text-white text-xs font-bold shadow-sm whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4 text-amber-400 dark:text-white" />
                <span>{texts.adminWorkspaceBtn}</span>
              </button>
            )}

            {/* Icon Grid of All Modules */}
            <div className="space-y-2">
              <div className="px-1 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Modules & Écosystème
              </div>
              <div className="grid grid-cols-3 gap-2">
                {ALL_MORE_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateAndClose(item.id)}
                      className={`relative p-3 rounded-2xl border flex flex-col items-center justify-center gap-1.5 text-center transition-colors active:scale-95 ${
                        active
                          ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                          : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <Icon className={`w-5 h-5 ${active ? 'text-sky-600 dark:text-sky-400' : 'text-slate-600 dark:text-slate-300'}`} />
                      <span className="text-[11px] font-semibold leading-tight line-clamp-2">
                        {texts.label(item.id)}
                      </span>
                      {item.id === 'delegation_absence' && absenceMandateActive && (
                        <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active 3D Vertical Studios */}
            {unlockedVerticalDomains.length > 0 && (
              <div className="space-y-2">
                <div className="px-1 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Studios 3D actifs
                </div>
                <div className="flex overflow-x-auto no-scrollbar gap-2 pb-1">
                  {unlockedVerticalDomains.map((domain) => {
                    const VIcon = VERTICAL_ICONS[domain] || Layers;
                    const studioMeta =
                      studioMatrix?.studios?.[domain] || DEFAULT_STUDIO_PRICING_MATRIX.studios[domain];
                    const active = activeSection === 'vertical_studio' && activeVerticalDomain === domain;
                    return (
                      <button
                        key={domain}
                        type="button"
                        onClick={() => {
                          onSelectDepartment?.(null);
                          onSelectVerticalDomain?.(domain);
                          onSelect('vertical_studio');
                          setLauncherOpen(false);
                        }}
                        className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 ${
                          active
                            ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <VIcon className="w-4 h-4 shrink-0" />
                        <span>{studioMeta?.shortLabel || domain}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Active Departments */}
            {caps.activeDepartments.length > 0 && (
              <div className="space-y-2">
                <div className="px-1 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Départements
                </div>
                <div className="flex overflow-x-auto no-scrollbar gap-2 pb-1">
                  {caps.activeDepartments.map((dept) => {
                    const active = activeSection === 'workforce' && activeDepartmentFilter === dept.department;
                    return (
                      <button
                        key={dept.id}
                        type="button"
                        onClick={() => {
                          onSelectDepartment?.(dept.department);
                          onSelect('workforce');
                          setLauncherOpen(false);
                        }}
                        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 ${
                          active
                            ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <span>{dept.department}</span>
                        <span className="font-mono-tabular text-[10px] opacity-70">{dept.count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {onSignOut && (
              <button
                type="button"
                onClick={() => {
                  setLauncherOpen(false);
                  onSignOut();
                }}
                className="w-full py-2.5 rounded-2xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs font-bold inline-flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                <span>{texts.signOut}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
};
