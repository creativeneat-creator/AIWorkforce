import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Award,
  BadgeCheck,
  Bot,
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  Cpu,
  CreditCard,
  Database,
  Eye,
  FileText,
  Gift,
  Globe2,
  HelpCircle,
  Home,
  KeyRound,
  Layers,
  LifeBuoy,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Moon,
  Package,
  Pencil,
  Phone,
  Plus,
  Printer,
  Radar,
  RefreshCw,
  Save,
  Search,
  Send,
  Server,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Unlock,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AdminGatewayOverrides,
  AdminPlanSpec,
  AdminSuperOverviewStats,
  AdminSupportTicketView,
  AdminTeamSummary,
  AdminUserFullDetails,
  AdminUserSummary,
  AiModelPriorityTier,
  BillingIssuerSettings,
  CreditPackConfig,
  FreeTierEconomyConfig,
  GlobalRagRule,
  HelpArticleSpec,
  IntegrationLayer,
  InvoiceRecord,
  ManagedExtensionSpec,
  ManagedSoftwareSpec,
  PaymentOrder,
  PlanCustomOption,
  PlanFeatureKey,
  PlanModuleEntitlements,
  RenderReadinessReport,
  RiskClass,
  RuntimePlatform,
  SharedWorkforceResource,
  SiteContactMessage,
  SupportedLanguage,
  TaxRuleSpec,
  ThemeMode,
} from '../shared/types';
import {
  DEFAULT_FREE_TIER_ECONOMY_CONFIG,
  PLAN_FEATURE_CATALOG,
  formatStorageQuotaLabel,
  getDefaultEntitlementsForPlan,
  getDisplayOptionsForPlan,
  resolvePlanEntitlements,
} from '../shared/planCapabilities';
import {
  ALL_STUDIO_DOMAINS,
  DEFAULT_STUDIO_PRICING_MATRIX,
  computeEffectiveBtpFeatureCost,
  computeEffectiveTierCost,
  type StudioDomainId,
  type StudioPricingMatrix,
} from '../shared/verticalStudios';
import {
  BTP_ASSET_CATALOG,
  BTP_FEATURE_CATALOG,
  DEFAULT_BTP_FEATURE_PRICING,
  type BtpFeatureKey,
} from '../shared/btp3dCatalog';
import type { SupportedCurrency } from '../lib/localeCurrency';
import { apiFetch, downloadAuthenticatedBinary, isActionCancelled } from '../lib/supabaseClient';
import { confirmAndRunAction } from '../lib/actionConfirmBus';
import { AdminAiCatalogPanel } from './AdminAiCatalogPanel';
import { AdminSecurityConsole } from './AdminSecurityConsole';
import { AdminSiteSettingsView, type SiteSettingsTab } from './AdminSiteSettingsView';
import { GenuisSeoWarRoomView } from './GenuisSeoWarRoomView';
import { AdminDatabaseView } from './AdminDatabaseView';
import { AdminSupportHelpCenter } from './AdminSupportHelpCenter';
import { AdminWorkshopAttributionPanel } from './AdminWorkshopAttributionPanel';
import { SmartBrandLogo } from './SmartBrandLogo';

export type AdminCenterSectionId =
  | 'overview'
  | 'plans_packs'
  | 'users_roles'
  | 'teams_orgs'
  | 'billing_taxes'
  | 'extensions_software'
  | 'support_help'
  | 'ai_avatars'
  | 'security_oauth'
  | 'site_seo_mod'
  | 'global_rag'
  | 'database_sync';

interface AdminSuperCenterViewProps {
  organizationId: string;
  organizationName: string;
  userEmail: string | null;
  siteName?: string;
  logoUrl?: string;
  logoUrlLight?: string;
  logoUrlDark?: string;
  language: SupportedLanguage;
  currency: SupportedCurrency;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSwitchToUserView: () => void;
  onGoHomeLanding: () => void;
  onSignOut: () => void;
  onRefreshWorkspace: () => Promise<void>;
  onSiteContentChanged: () => void;
  onOpenLocalPagePreview: (countryCode: string, slug: string) => void;
}

const ADMIN_NAV_ITEMS: {
  id: AdminCenterSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeKey?: keyof AdminSuperOverviewStats;
}[] = [
  { id: 'overview', label: 'Vue Globale Admin', icon: Activity },
  { id: 'plans_packs', label: 'Forfaits & Packs Crédits', icon: CreditCard },
  { id: 'users_roles', label: 'Utilisateurs & Rôles', icon: Users },
  { id: 'teams_orgs', label: 'Équipes & Entreprises', icon: Building2 },
  { id: 'billing_taxes', label: 'Factures, Taxes & Paiements', icon: FileText, badgeKey: 'pendingPaymentsCount' },
  { id: 'extensions_software', label: 'Extensions & Logiciels', icon: Layers },
  { id: 'support_help', label: 'Support, Tickets & Aide', icon: LifeBuoy, badgeKey: 'openTicketsCount' },
  { id: 'ai_avatars', label: 'Modèles IA & Avatars 3D', icon: Cpu },
  { id: 'global_rag', label: 'RAG Général · Palier 1', icon: Sparkles },
  { id: 'security_oauth', label: 'Sécurité, OAuth & Démos', icon: ShieldAlert },
  { id: 'site_seo_mod', label: 'Site, SEO & Modération', icon: Radar, badgeKey: 'pendingResourcesCount' },
  { id: 'database_sync', label: 'Base de données & SQL', icon: Database },
];

export const AdminSuperCenterView: React.FC<AdminSuperCenterViewProps> = ({
  organizationId,
  organizationName,
  userEmail,
  siteName,
  logoUrl,
  logoUrlLight,
  logoUrlDark,
  language,
  currency,
  theme,
  onToggleTheme,
  onSwitchToUserView,
  onGoHomeLanding,
  onSignOut,
  onRefreshWorkspace,
  onSiteContentChanged,
  onOpenLocalPagePreview,
}) => {
  const [section, setSection] = useState<AdminCenterSectionId>('overview');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 1. Overview
  const [overviewStats, setOverviewStats] = useState<AdminSuperOverviewStats | null>(null);
  const [recentTickets, setRecentTickets] = useState<AdminSupportTicketView[]>([]);
  const [recentPayments, setRecentPayments] = useState<PaymentOrder[]>([]);
  const [pendingResources, setPendingResources] = useState<SharedWorkforceResource[]>([]);
  const [renderReport, setRenderReport] = useState<RenderReadinessReport | null>(null);

  // 2. Plans & Packs
  const [plans, setPlans] = useState<AdminPlanSpec[]>([]);
  const [packs, setPacks] = useState<CreditPackConfig[]>([]);
  const [editingPlan, setEditingPlan] = useState<Partial<AdminPlanSpec> | null>(null);
  const [editingEntitlements, setEditingEntitlements] = useState<PlanModuleEntitlements>(
    getDefaultEntitlementsForPlan('free'),
  );
  const [editingCustomOptions, setEditingCustomOptions] = useState<PlanCustomOption[]>([]);
  const [newOptionLabel, setNewOptionLabel] = useState('');
  const [newOptionBadge, setNewOptionBadge] = useState('');
  const [newOptionFeature, setNewOptionFeature] = useState<PlanFeatureKey | 'none'>('none');
  const [economyConfig, setEconomyConfig] = useState<FreeTierEconomyConfig>(DEFAULT_FREE_TIER_ECONOMY_CONFIG);
  const [studioPricing, setStudioPricing] = useState<StudioPricingMatrix>(DEFAULT_STUDIO_PRICING_MATRIX);
  const [editingPack, setEditingPack] = useState<Partial<CreditPackConfig> | null>(null);

  // 3. Users & Teams
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'admins' | 'suspended' | 'tfa' | 'paid'>('all');
  const [selectedUserDetail, setSelectedUserDetail] = useState<AdminUserFullDetails | null>(null);
  const [userDetailLoading, setUserDetailLoading] = useState(false);
  const [userDetailTab, setUserDetailTab] = useState<'overview' | 'plan_credits' | 'agents' | 'models' | 'edit'>('overview');
  const [userEditDraft, setUserEditDraft] = useState<{
    userId: string;
    fullName: string;
    email: string;
    phone: string;
    country: string;
    city: string;
    jobTitle: string;
    companyName: string;
    bio: string;
    notifyMissions: boolean;
    notifySecurity: boolean;
    notifyApprovals: boolean;
    isPlatformAdmin: boolean;
    isSuspended: boolean;
    resetTwoFactor: boolean;
    targetOrganizationId: string;
    planTier: string;
    extraAgentSlots: number;
    creditDelta: string;
    creditReason: string;
  } | null>(null);
  const [teams, setTeams] = useState<AdminTeamSummary[]>([]);
  const [teamSearch, setTeamSearch] = useState('');
  const [creditDeltaByOrg, setCreditDeltaByOrg] = useState<Record<string, string>>({});
  const [slotsByOrg, setSlotsByOrg] = useState<Record<string, string>>({});

  // 4. Billing, Taxes & Invoices
  const [taxRules, setTaxRules] = useState<TaxRuleSpec[]>([]);
  const [billingIssuer, setBillingIssuer] = useState<BillingIssuerSettings | null>(null);
  const [gatewayOverrides, setGatewayOverrides] = useState<AdminGatewayOverrides>({});
  const [feexpaySecretInput, setFeexpaySecretInput] = useState('');
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [allPaymentOrders, setAllPaymentOrders] = useState<PaymentOrder[]>([]);
  const [editingTax, setEditingTax] = useState<Partial<TaxRuleSpec> | null>(null);
  const [newInvoiceDraft, setNewInvoiceDraft] = useState({
    targetOrganizationId: organizationId,
    description: 'Abonnement / Crédits complémentaires',
    subtotal: 49,
    taxRatePercent: 20,
    currency: 'EUR',
    type: 'invoice' as 'invoice' | 'credit_note',
  });

  // 5. Extensions & Software
  const [extensions, setExtensions] = useState<ManagedExtensionSpec[]>([]);
  const [softwareList, setSoftwareList] = useState<ManagedSoftwareSpec[]>([]);
  const [editingExt, setEditingExt] = useState<Partial<ManagedExtensionSpec> | null>(null);
  const [extStepsText, setExtStepsText] = useState('');
  const [editingSw, setEditingSw] = useState<Partial<ManagedSoftwareSpec> | null>(null);

  // 6. Support, Contact Inbox & Help Articles
  const [allTickets, setAllTickets] = useState<AdminSupportTicketView[]>([]);
  const [contactMessages, setContactMessages] = useState<SiteContactMessage[]>([]);
  const [helpArticles, setHelpArticles] = useState<HelpArticleSpec[]>([]);
  const [initialSupportTicketId, setInitialSupportTicketId] = useState<string | null>(null);

  // 7. Site / SEO / Moderation subtab & 3D Avatars
  const [siteSeoSubTab, setSiteSeoSubTab] = useState<'site' | 'warroom' | 'moderation'>('site');
  const [targetSiteSettingsTab, setTargetSiteSettingsTab] = useState<SiteSettingsTab>('identity');
  const [avatar3dStats, setAvatar3dStats] = useState({ generatedCount: 0, totalCount: 540 });
  const [avatarContinent, setAvatarContinent] = useState('ALL');
  const [avatarBatchCount, setAvatarBatchCount] = useState(3);
  const [generating3dBatch, setGenerating3dBatch] = useState(false);

  // 8. Global Tier 1 RAG (Admin Entraînement Général)
  const [globalRagRules, setGlobalRagRules] = useState<GlobalRagRule[]>([]);
  const [editingGlobalRag, setEditingGlobalRag] = useState<Partial<GlobalRagRule> | null>(null);
  const [globalRagDomainFilter, setGlobalRagDomainFilter] = useState('ALL');

  const loadOverview = useCallback(async () => {
    try {
      const [res, infraRes] = await Promise.all([
        apiFetch<{
          stats: AdminSuperOverviewStats;
          recentTickets: AdminSupportTicketView[];
          recentPayments: PaymentOrder[];
          pendingResources: SharedWorkforceResource[];
        }>(`/api/admin/super/overview?organizationId=${encodeURIComponent(organizationId)}`),
        apiFetch<{ report: RenderReadinessReport }>(
          `/api/nextgen/render-readiness?organizationId=${encodeURIComponent(organizationId)}`,
        ).catch(() => ({ report: null as RenderReadinessReport | null })),
      ]);
      setOverviewStats(res.stats);
      setRecentTickets(res.recentTickets || []);
      setRecentPayments(res.recentPayments || []);
      setPendingResources(res.pendingResources || []);
      if (infraRes?.report) {
        setRenderReport(infraRes.report);
      }
    } catch (err: any) {
      setError(err?.message || 'Erreur chargement vue globale admin.');
    }
  }, [organizationId]);

  const loadPlansAndPacks = useCallback(async () => {
    const [res, ecoRes, studioRes] = await Promise.all([
      apiFetch<{ plans: AdminPlanSpec[]; creditPacks: CreditPackConfig[] }>(
        `/api/admin/super/plans?organizationId=${encodeURIComponent(organizationId)}`,
      ),
      apiFetch<{ economyConfig: FreeTierEconomyConfig }>(
        `/api/admin/super/economy-config?organizationId=${encodeURIComponent(organizationId)}`,
      ).catch(() => ({ economyConfig: DEFAULT_FREE_TIER_ECONOMY_CONFIG })),
      apiFetch<{ pricing: StudioPricingMatrix }>(
        `/api/admin/super/studio-pricing?organizationId=${encodeURIComponent(organizationId)}`,
      ).catch(() => ({ pricing: DEFAULT_STUDIO_PRICING_MATRIX })),
    ]);
    setPlans(res.plans || []);
    setPacks(res.creditPacks || []);
    if (ecoRes?.economyConfig) {
      setEconomyConfig(ecoRes.economyConfig);
    }
    if (studioRes?.pricing) {
      setStudioPricing({
        ...DEFAULT_STUDIO_PRICING_MATRIX,
        ...studioRes.pricing,
        btpFeatures: {
          ...DEFAULT_BTP_FEATURE_PRICING,
          ...(studioRes.pricing.btpFeatures || {}),
        },
        btpAssetOverrides: studioRes.pricing.btpAssetOverrides || {},
      });
    }
  }, [organizationId]);

  useEffect(() => {
    const syncStudioPricingFromAttribution = () => {
      void apiFetch<{ pricing: StudioPricingMatrix }>(
        `/api/admin/super/studio-pricing?organizationId=${encodeURIComponent(organizationId)}`,
        { skipConfirm: true },
      )
        .then((res) => {
          if (res?.pricing) {
            setStudioPricing({
              ...DEFAULT_STUDIO_PRICING_MATRIX,
              ...res.pricing,
              btpFeatures: {
                ...DEFAULT_BTP_FEATURE_PRICING,
                ...(res.pricing.btpFeatures || {}),
              },
              btpAssetOverrides: res.pricing.btpAssetOverrides || {},
            });
          }
        })
        .catch(() => null);
    };
    window.addEventListener('geniis:studio-pricing-updated', syncStudioPricingFromAttribution);
    return () => window.removeEventListener('geniis:studio-pricing-updated', syncStudioPricingFromAttribution);
  }, [organizationId]);

  const loadUsersAndTeams = useCallback(async () => {
    const [uRes, tRes] = await Promise.all([
      apiFetch<{ users: AdminUserSummary[] }>(
        `/api/admin/super/users?organizationId=${encodeURIComponent(organizationId)}`,
      ),
      apiFetch<{ organizations: AdminTeamSummary[] }>(
        `/api/admin/super/organizations?organizationId=${encodeURIComponent(organizationId)}`,
      ),
    ]);
    setUsers(uRes.users || []);
    setTeams(tRes.organizations || []);
  }, [organizationId]);

  const loadBilling = useCallback(async () => {
    const [bRes, tRes] = await Promise.all([
      apiFetch<{
        taxRules: TaxRuleSpec[];
        billingIssuer: BillingIssuerSettings;
        gatewayOverrides: AdminGatewayOverrides;
        invoices: InvoiceRecord[];
        paymentOrders: PaymentOrder[];
      }>(`/api/admin/super/billing?organizationId=${encodeURIComponent(organizationId)}`),
      apiFetch<{ organizations: AdminTeamSummary[] }>(
        `/api/admin/super/organizations?organizationId=${encodeURIComponent(organizationId)}`,
      ),
    ]);
    setTaxRules(bRes.taxRules || []);
    setBillingIssuer(bRes.billingIssuer || null);
    setGatewayOverrides(bRes.gatewayOverrides || {});
    setInvoices(bRes.invoices || []);
    setAllPaymentOrders(bRes.paymentOrders || []);
    setTeams(tRes.organizations || []);
  }, [organizationId]);

  const loadCatalog = useCallback(async () => {
    const res = await apiFetch<{
      extensions: ManagedExtensionSpec[];
      software: ManagedSoftwareSpec[];
    }>(`/api/admin/super/catalog?organizationId=${encodeURIComponent(organizationId)}`);
    setExtensions(res.extensions || []);
    setSoftwareList(res.software || []);
  }, [organizationId]);

  const loadSupport = useCallback(async () => {
    const res = await apiFetch<{
      tickets: AdminSupportTicketView[];
      contactMessages: SiteContactMessage[];
      helpArticles: HelpArticleSpec[];
    }>(`/api/admin/super/support?organizationId=${encodeURIComponent(organizationId)}`);
    setAllTickets(res.tickets || []);
    setContactMessages(res.contactMessages || []);
    setHelpArticles(res.helpArticles || []);
  }, [organizationId]);

  const loadAvatarStats = useCallback(async () => {
    try {
      const res = await apiFetch<{ generatedCount: number; totalCount: number }>(
        '/api/phase2/avatars-3d-library',
      );
      setAvatar3dStats({
        generatedCount: res.generatedCount || 0,
        totalCount: res.totalCount || 540,
      });
    } catch {
      // non-blocking
    }
  }, []);

  const loadGlobalRag = useCallback(async () => {
    const res = await apiFetch<{ rules: GlobalRagRule[] }>(
      `/api/admin/super/global-rag?organizationId=${encodeURIComponent(organizationId)}`,
    );
    setGlobalRagRules(res.rules || []);
  }, [organizationId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    setError(null);
    if (section === 'overview') void loadOverview();
    else if (section === 'plans_packs') void loadPlansAndPacks();
    else if (section === 'users_roles' || section === 'teams_orgs') void Promise.all([loadUsersAndTeams(), loadPlansAndPacks()]);
    else if (section === 'billing_taxes') void loadBilling();
    else if (section === 'extensions_software') void loadCatalog();
    else if (section === 'support_help') void loadSupport();
    else if (section === 'ai_avatars') void loadAvatarStats();
    else if (section === 'global_rag') void loadGlobalRag();
    else if (section === 'site_seo_mod') void loadOverview();
  }, [
    section,
    loadOverview,
    loadPlansAndPacks,
    loadUsersAndTeams,
    loadBilling,
    loadCatalog,
    loadSupport,
    loadAvatarStats,
    loadGlobalRag,
  ]);

  // ==================== HANDLERS ====================

  function openPlanEditor(plan: Partial<AdminPlanSpec>) {
    const resolved = resolvePlanEntitlements(plan);
    const options = getDisplayOptionsForPlan(plan);
    setEditingPlan({
      ...plan,
      byomAllowed: resolved.byomAllowed,
      digitalTwinAllowed: resolved.digitalTwinAllowed,
    });
    setEditingEntitlements(resolved);
    setEditingCustomOptions(options);
    setNewOptionLabel('');
    setNewOptionBadge('');
    setNewOptionFeature('none');
  }

  function handleEntitlementToggle(key: PlanFeatureKey, checked: boolean) {
    setEditingEntitlements((prev) => ({ ...prev, [key]: checked }));
    if (key === 'byomAllowed' || key === 'digitalTwinAllowed') {
      setEditingPlan((prev) => (prev ? { ...prev, [key]: checked } : prev));
    }
    setEditingCustomOptions((prev) =>
      prev.map((opt) => (opt.linkedFeature === key ? { ...opt, enabled: checked } : opt)),
    );
  }

  function handleAddCustomOption() {
    const clean = newOptionLabel.trim();
    if (!clean) return;
    const enabled =
      newOptionFeature !== 'none' ? Boolean(editingEntitlements[newOptionFeature]) : true;
    const item: PlanCustomOption = {
      id: `opt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      label: clean,
      enabled,
      linkedFeature: newOptionFeature,
      valueBadge: newOptionBadge.trim() || undefined,
    };
    setEditingCustomOptions((prev) => [...prev, item]);
    setNewOptionLabel('');
    setNewOptionBadge('');
    setNewOptionFeature('none');
  }

  async function handleSavePlan(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPlan?.name) return;
    setBusy(true);
    try {
      const cleanedOptions = editingCustomOptions
        .map((o) => ({ ...o, label: o.label.trim() }))
        .filter((o) => o.label.length > 0);
      const syncedHighlights = cleanedOptions
        .filter((o) => o.enabled)
        .map((o) => (o.valueBadge ? `${o.label} (${o.valueBadge})` : o.label));
      await apiFetch('/api/admin/super/plans', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          ...editingPlan,
          byomAllowed: editingEntitlements.byomAllowed,
          digitalTwinAllowed: editingEntitlements.digitalTwinAllowed,
          entitlements: editingEntitlements,
          customOptions: cleanedOptions,
          highlights: syncedHighlights,
        }),
        confirmTitle: 'Enregistrer le forfait & ses droits',
        confirmDescription: `Les options et modules du forfait « ${editingPlan.name} » prendront immédiatement effet sur le site et chez tous les utilisateurs abonnés.`,
        successMessage: `Forfait « ${editingPlan.name} » enregistré et activé.`,
      });
      setEditingPlan(null);
      setNotice(`Forfait « ${editingPlan.name} » enregistré et appliqué en temps réel.`);
      await Promise.all([loadPlansAndPacks(), loadOverview(), onRefreshWorkspace()]);
      onSiteContentChanged();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur sauvegarde forfait.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveEconomyConfig(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch<{ economyConfig: FreeTierEconomyConfig }>('/api/admin/super/economy-config', {
        method: 'PUT',
        body: JSON.stringify({ organizationId, ...economyConfig }),
        confirmTitle: 'Enregistrer la stratégie Forfait Gratuit & Micro-Pass',
        confirmDescription: 'Met à jour les bonus au mérite, le sponsoring, le filigrane et le Micro-Pass 24h en temps réel.',
        successMessage: 'Stratégie économique enregistrée.',
      });
      if (res.economyConfig) setEconomyConfig(res.economyConfig);
      setNotice('Stratégie Forfait Gratuit, Bonus & Micro-Pass enregistrée et appliquée.');
      await onRefreshWorkspace();
      onSiteContentChanged();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur sauvegarde stratégie économique.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveStudioPricing(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { workshopAttribution: _omitAttribution, ...pricingPayload } = studioPricing;
      const res = await apiFetch<{ pricing: StudioPricingMatrix }>('/api/admin/super/studio-pricing', {
        method: 'POST',
        body: JSON.stringify({ organizationId, pricing: pricingPayload }),
        confirmTitle: 'Mettre à jour les tarifs des Ateliers Métiers',
        confirmDescription: 'Synchronise immédiatement les coûts (Palier 1/2), promotions et micro-packs sur tous les ateliers (Mode, BTP, Dépannage, Médical).',
        successMessage: 'Tarifs des ateliers métiers mis à jour.',
      });
      if (res.pricing) {
        setStudioPricing({
          ...DEFAULT_STUDIO_PRICING_MATRIX,
          ...res.pricing,
          btpFeatures: {
            ...DEFAULT_BTP_FEATURE_PRICING,
            ...(res.pricing.btpFeatures || {}),
          },
          btpAssetOverrides: res.pricing.btpAssetOverrides || {},
        });
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('geniis:studio-pricing-updated'));
      }
      setNotice('Matrice tarifaire des Ateliers Métiers & Micro-Packs synchronisée partout.');
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur sauvegarde tarifs ateliers métiers.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDuplicatePlan(planId: string) {
    setBusy(true);
    try {
      await apiFetch(`/api/admin/super/plans/${encodeURIComponent(planId)}/duplicate`, {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
        confirmTitle: 'Dupliquer ce forfait',
        confirmDescription: 'Créer une copie modifiable de ce forfait.',
        successMessage: 'Forfait dupliqué.',
      });
      await loadPlansAndPacks();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeletePlan(planId: string, name: string) {
    setBusy(true);
    try {
      await apiFetch(
        `/api/admin/super/plans/${encodeURIComponent(planId)}?organizationId=${encodeURIComponent(organizationId)}`,
        {
          method: 'DELETE',
          confirmTitle: `Supprimer le forfait « ${name} »`,
          confirmDescription: 'Cette action retire définitivement ce forfait du catalogue.',
          successMessage: 'Forfait supprimé.',
        },
      );
      await loadPlansAndPacks();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSavePack(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPack?.label) return;
    setBusy(true);
    try {
      await apiFetch('/api/admin/super/packs', {
        method: 'POST',
        body: JSON.stringify({ organizationId, ...editingPack }),
        confirmTitle: 'Enregistrer le pack de crédits',
        confirmDescription: `Confirmez la sauvegarde de « ${editingPack.label} ».`,
        successMessage: 'Pack de crédits enregistré.',
      });
      setEditingPack(null);
      await loadPlansAndPacks();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDuplicatePack(packId: string) {
    setBusy(true);
    try {
      await apiFetch(`/api/admin/super/packs/${encodeURIComponent(packId)}/duplicate`, {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
        confirmTitle: 'Dupliquer ce pack de crédits',
        confirmDescription: 'Créer un nouveau pack à partir de celui-ci.',
        successMessage: 'Pack dupliqué.',
      });
      await loadPlansAndPacks();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeletePack(packId: string) {
    setBusy(true);
    try {
      await apiFetch(
        `/api/admin/super/packs/${encodeURIComponent(packId)}?organizationId=${encodeURIComponent(organizationId)}`,
        {
          method: 'DELETE',
          confirmTitle: 'Supprimer ce pack de crédits',
          confirmDescription: 'Ce pack ne sera plus proposé à l’achat.',
          successMessage: 'Pack supprimé.',
        },
      );
      await loadPlansAndPacks();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message);
    } finally {
      setBusy(false);
    }
  }

  async function openUserDetailModal(
    u: { id: string; email?: string; fullName?: string },
    initialTab: 'overview' | 'plan_credits' | 'agents' | 'models' | 'edit' = 'overview',
  ) {
    setUserDetailTab(initialTab);
    setUserDetailLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ details: AdminUserFullDetails }>(
        `/api/admin/super/users/${encodeURIComponent(u.id)}/details?organizationId=${encodeURIComponent(organizationId)}`,
      );
      const d = res.details;
      setSelectedUserDetail(d);
      const primaryOrg =
        d.organizations.find((o) => o.id === d.user.primaryOrgId) || d.organizations[0] || null;
      setUserEditDraft({
        userId: d.user.id,
        fullName: d.user.fullName || '',
        email: d.user.email || '',
        phone: d.user.phone || '',
        country: d.user.country || 'FR',
        city: d.user.city || '',
        jobTitle: d.user.jobTitle || '',
        companyName: d.user.companyName || '',
        bio: d.user.bio || '',
        notifyMissions: d.user.notifyMissions ?? true,
        notifySecurity: d.user.notifySecurity ?? true,
        notifyApprovals: d.user.notifyApprovals ?? true,
        isPlatformAdmin: d.user.isPlatformAdmin,
        isSuspended: d.user.isSuspended,
        resetTwoFactor: false,
        targetOrganizationId: primaryOrg?.id || '',
        planTier: primaryOrg?.planTier || 'free',
        extraAgentSlots: primaryOrg?.extraAgentSlots ?? 0,
        creditDelta: '',
        creditReason: 'Ajustement administratif fiche utilisateur',
      });
    } catch (err: any) {
      setError(err?.message || 'Impossible de charger la fiche utilisateur.');
      setSelectedUserDetail(null);
    } finally {
      setUserDetailLoading(false);
    }
  }

  async function handleSaveUserFullEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!userEditDraft) return;
    setBusy(true);
    setError(null);
    try {
      const parsedDelta = userEditDraft.creditDelta.trim() ? Number(userEditDraft.creditDelta) : 0;
      await apiFetch(`/api/admin/super/users/${encodeURIComponent(userEditDraft.userId)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          organizationId,
          fullName: userEditDraft.fullName,
          email: userEditDraft.email,
          phone: userEditDraft.phone,
          country: userEditDraft.country,
          city: userEditDraft.city,
          jobTitle: userEditDraft.jobTitle,
          companyName: userEditDraft.companyName,
          bio: userEditDraft.bio,
          notifyMissions: userEditDraft.notifyMissions,
          notifySecurity: userEditDraft.notifySecurity,
          notifyApprovals: userEditDraft.notifyApprovals,
          isPlatformAdmin: userEditDraft.isPlatformAdmin,
          isSuspended: userEditDraft.isSuspended,
          resetTwoFactor: userEditDraft.resetTwoFactor,
          targetOrganizationId: userEditDraft.targetOrganizationId || undefined,
          planTier: userEditDraft.targetOrganizationId ? userEditDraft.planTier : undefined,
          extraAgentSlots: userEditDraft.targetOrganizationId ? Number(userEditDraft.extraAgentSlots || 0) : undefined,
          creditDelta: userEditDraft.targetOrganizationId && parsedDelta !== 0 ? parsedDelta : undefined,
          creditReason: userEditDraft.creditReason,
        }),
        confirmTitle: `Enregistrer la fiche de ${userEditDraft.fullName || userEditDraft.email}`,
        confirmDescription:
          'Mettre à jour les informations personnelles, les rôles, la sécurité et le forfait/crédits de cet utilisateur.',
        successMessage: 'Fiche utilisateur mise à jour avec succès.',
      });
      setNotice(`Utilisateur « ${userEditDraft.fullName || userEditDraft.email} » mis à jour.`);
      await Promise.all([
        loadUsersAndTeams(),
        onRefreshWorkspace(),
        openUserDetailModal({ id: userEditDraft.userId }, 'overview'),
      ]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur mise à jour fiche utilisateur.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteUser(u: { id: string; email: string; fullName: string }) {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(
        `/api/admin/super/users/${encodeURIComponent(u.id)}?organizationId=${encodeURIComponent(organizationId)}`,
        {
          method: 'DELETE',
          confirmTitle: `Supprimer définitivement ${u.fullName || u.email}`,
          confirmDescription:
            'Attention : le compte utilisateur et ses accès seront supprimés. Cette opération est irréversible.',
          successMessage: 'Compte utilisateur supprimé.',
        },
      );
      if (selectedUserDetail?.user.id === u.id) {
        setSelectedUserDetail(null);
        setUserEditDraft(null);
      }
      setNotice(`Utilisateur « ${u.email} » supprimé.`);
      await loadUsersAndTeams();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de supprimer cet utilisateur.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleUserAdmin(u: AdminUserSummary) {
    setBusy(true);
    try {
      const next = !u.isPlatformAdmin;
      await apiFetch(`/api/admin/super/users/${encodeURIComponent(u.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ organizationId, isPlatformAdmin: next }),
        confirmTitle: next ? `Promouvoir ${u.email} Admin` : `Retirer droits Admin à ${u.email}`,
        confirmDescription: next
          ? 'Cet utilisateur aura accès à l’ensemble de la Vue Admin Complet.'
          : 'Cet utilisateur n’aura plus accès aux outils d’administration.',
        successMessage: next ? 'Rôle Super-Admin accordé.' : 'Rôle Super-Admin retiré.',
      });
      await loadUsersAndTeams();
      if (selectedUserDetail?.user.id === u.id) {
        await openUserDetailModal(u, userDetailTab);
      }
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleUserSuspend(u: AdminUserSummary) {
    setBusy(true);
    try {
      const next = !u.isSuspended;
      await apiFetch(`/api/admin/super/users/${encodeURIComponent(u.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ organizationId, isSuspended: next }),
        confirmTitle: next ? `Suspendre ${u.email}` : `Réactiver ${u.email}`,
        confirmDescription: next
          ? 'Le compte sera temporairement bloqué.'
          : 'Le compte pourra à nouveau se connecter.',
        successMessage: next ? 'Compte suspendu.' : 'Compte réactivé.',
      });
      await loadUsersAndTeams();
      if (selectedUserDetail?.user.id === u.id) {
        await openUserDetailModal(u, userDetailTab);
      }
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleResetUser2fa(u: AdminUserSummary) {
    setBusy(true);
    try {
      await apiFetch(`/api/admin/super/users/${encodeURIComponent(u.id)}/reset-2fa`, {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
        confirmTitle: `Réinitialiser la 2FA de ${u.email}`,
        confirmDescription: 'Désactive le code TOTP/2FA actuel pour débloquer l’accès.',
        successMessage: '2FA réinitialisée.',
      });
      await loadUsersAndTeams();
      if (selectedUserDetail?.user.id === u.id) {
        await openUserDetailModal(u, userDetailTab);
      }
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateOrgAdmin(
    targetOrgId: string,
    patch: { planTier?: string; extraAgentSlots?: number; creditDelta?: number },
  ) {
    setBusy(true);
    try {
      await apiFetch(`/api/admin/super/organizations/${encodeURIComponent(targetOrgId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ organizationId, ...patch }),
        confirmTitle: 'Mettre à jour l’organisation',
        confirmDescription: 'Appliquer les modifications de forfait, quota d’agents ou crédits.',
        successMessage: 'Organisation mise à jour.',
      });
      setCreditDeltaByOrg((p) => ({ ...p, [targetOrgId]: '' }));
      await Promise.all([loadUsersAndTeams(), onRefreshWorkspace()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveIssuer(e: React.FormEvent) {
    e.preventDefault();
    if (!billingIssuer) return;
    setBusy(true);
    try {
      await apiFetch('/api/admin/super/billing/issuer', {
        method: 'PUT',
        body: JSON.stringify({ organizationId, ...billingIssuer }),
        confirmTitle: 'Enregistrer l’émetteur de facturation',
        confirmDescription: 'Met à jour les mentions légales et numérotation des factures.',
        successMessage: 'Paramètres de facturation enregistrés.',
      });
      await loadBilling();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveGateways(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/admin/super/billing/gateways', {
        method: 'PUT',
        body: JSON.stringify({
          organizationId,
          ...gatewayOverrides,
          feexpayApiKeyPlain: feexpaySecretInput.trim() || undefined,
        }),
        confirmTitle: 'Enregistrer les passerelles de paiement',
        confirmDescription: 'Met à jour Mobile Money / Carte, Virement IBAN et Trésorerie Crypto.',
        successMessage: 'Passerelles de paiement mises à jour.',
      });
      setFeexpaySecretInput('');
      await loadBilling();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveTaxRule(e: React.FormEvent) {
    e.preventDefault();
    if (!editingTax?.countryCode || !editingTax?.taxName) return;
    setBusy(true);
    try {
      await apiFetch('/api/admin/super/taxes', {
        method: 'POST',
        body: JSON.stringify({ organizationId, ...editingTax }),
        confirmTitle: 'Enregistrer la règle fiscale / TVA',
        confirmDescription: `Appliquer ${editingTax.ratePercent ?? 0}% (${editingTax.taxName}) pour ${editingTax.countryCode}.`,
        successMessage: 'Règle fiscale enregistrée.',
      });
      setEditingTax(null);
      await loadBilling();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteTaxRule(id: string) {
    setBusy(true);
    try {
      await apiFetch(
        `/api/admin/super/taxes/${encodeURIComponent(id)}?organizationId=${encodeURIComponent(organizationId)}`,
        {
          method: 'DELETE',
          confirmTitle: 'Supprimer cette taxe',
          confirmDescription: 'Retirer ce taux de TVA / taxe du moteur de facturation.',
          successMessage: 'Taxe supprimée.',
        },
      );
      await loadBilling();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateInvoice(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/admin/super/invoices', {
        method: 'POST',
        body: JSON.stringify({ organizationId, ...newInvoiceDraft }),
        confirmTitle: 'Émettre ce document comptable',
        confirmDescription: `Générer une ${newInvoiceDraft.type === 'credit_note' ? 'note d’avoir' : 'facture'} pour ${newInvoiceDraft.subtotal} ${newInvoiceDraft.currency} HT.`,
        successMessage: 'Facture générée.',
      });
      await loadBilling();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateInvoiceStatus(id: string, status: InvoiceRecord['status']) {
    setBusy(true);
    try {
      await apiFetch(`/api/admin/super/invoices/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ organizationId, status }),
        confirmTitle: 'Modifier le statut de la facture',
        confirmDescription: `Passer la facture au statut « ${status} ».`,
        successMessage: 'Statut facture mis à jour.',
      });
      await loadBilling();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSendInvoiceDuplicate(inv: InvoiceRecord) {
    setBusy(true);
    try {
      const res = await apiFetch<{ message?: string; emailed?: boolean }>(
        `/api/admin/super/invoices/${encodeURIComponent(inv.id)}/send-duplicate`,
        {
          method: 'POST',
          body: JSON.stringify({ organizationId: inv.organizationId || organizationId }),
          confirmTitle: `Envoyer le duplicata PDF (${inv.invoiceNumber})`,
          confirmDescription: `Expédier la facture PDF scellée par e-mail à ${inv.customerEmail || inv.organizationName}.`,
        },
      );
      setNotice(res.message || `Duplicata PDF traité pour ${inv.invoiceNumber}.`);
      await loadBilling();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDownloadInvoicePdf(inv: InvoiceRecord) {
    try {
      const orgParam = encodeURIComponent(inv.organizationId || organizationId);
      await downloadAuthenticatedBinary(
        `/api/phase711/invoices/${encodeURIComponent(inv.id)}/pdf?organizationId=${orgParam}`,
        `${inv.invoiceNumber}.pdf`,
      );
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur téléchargement facture PDF.');
    }
  }

  async function handleConfirmOrder(order: PaymentOrder) {
    setBusy(true);
    try {
      await apiFetch(`/api/phase711/payments/${encodeURIComponent(order.id)}/confirm-admin`, {
        method: 'POST',
        body: JSON.stringify({ organizationId: order.organizationId }),
        confirmTitle: `Valider paiement ${order.referenceCode}`,
        confirmDescription: `Créditer +${order.creditsToGrant} crédits sur l’organisation et générer la facture acquittée.`,
        successMessage: 'Paiement validé et facture générée.',
      });
      await Promise.all([loadBilling(), loadOverview()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message);
    } finally {
      setBusy(false);
    }
  }

  function handleDownloadInvoiceText(inv: InvoiceRecord) {
    void confirmAndRunAction(
      {
        title: `Exporter ${inv.invoiceNumber}`,
        description: 'Télécharger un reçu officiel prêt à imprimer ou archiver.',
        successMessage: `Document ${inv.invoiceNumber} téléchargé.`,
      },
      () => {
        const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"/><title>${inv.invoiceNumber}</title>
<style>body{font-family:system-ui,sans-serif;padding:40px;max-width:760px;margin:auto;color:#0f172a}
.head{display:flex;justify-content:space-between;border-bottom:2px solid #e2e8f0;padding-bottom:16px}
table{width:100%;border-collapse:collapse;margin-top:24px}th,td{padding:10px;border-bottom:1px solid #e2e8f0;text-align:left}
.tot{margin-top:20px;text-align:right;font-size:15px}</style></head><body>
<div class="head"><div><h2>${billingIssuer?.companyName || 'Genuis Box Group'}</h2><p>${billingIssuer?.taxId || ''}<br/>${billingIssuer?.address || ''}</p></div>
<div><h3>${inv.type === 'credit_note' ? 'AVOIR' : 'FACTURE'} ${inv.invoiceNumber}</h3><p>Date : ${new Date(inv.issuedAt).toLocaleDateString('fr-FR')}<br/>Statut : ${inv.status.toUpperCase()}</p></div></div>
<p><strong>Client :</strong> ${inv.organizationName} ${inv.customerEmail ? `(${inv.customerEmail})` : ''}</p>
<table><thead><tr><th>Description</th><th>Montant HT</th><th>Taxe (${inv.taxName})</th><th>Total TTC</th></tr></thead>
<tbody><tr><td>${inv.description}</td><td>${inv.subtotal} ${inv.currency}</td><td>${inv.taxAmount} ${inv.currency} (${inv.taxRatePercent}%)</td><td><strong>${inv.totalAmount} ${inv.currency}</strong></td></tr></tbody></table>
<div class="tot"><p>${billingIssuer?.legalFooter || ''}</p></div></body></html>`;
        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${inv.invoiceNumber}.html`;
        a.click();
        URL.revokeObjectURL(url);
      },
    );
  }

  async function handleSaveExtension(e: React.FormEvent) {
    e.preventDefault();
    if (!editingExt?.label || !editingExt?.provider) return;
    setBusy(true);
    try {
      const setupSteps = extStepsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      await apiFetch('/api/admin/super/extensions', {
        method: 'POST',
        body: JSON.stringify({ organizationId, ...editingExt, setupSteps }),
        confirmTitle: 'Enregistrer cette extension',
        confirmDescription: `Rendre disponible le connecteur « ${editingExt.label} » pour les organisations.`,
        successMessage: 'Extension enregistrée.',
      });
      setEditingExt(null);
      await loadCatalog();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveSoftware(e: React.FormEvent) {
    e.preventDefault();
    if (!editingSw?.name || !editingSw?.category) return;
    setBusy(true);
    try {
      await apiFetch('/api/admin/super/software', {
        method: 'POST',
        body: JSON.stringify({ organizationId, ...editingSw }),
        confirmTitle: 'Enregistrer ce logiciel',
        confirmDescription: `Mettre à jour « ${editingSw.name} » dans le catalogue multi-appareils.`,
        successMessage: 'Logiciel enregistré.',
      });
      setEditingSw(null);
      await loadCatalog();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerate3dAvatarsBatch() {
    setGenerating3dBatch(true);
    try {
      const res = await apiFetch<{ generatedCount: number; totalCount: number; message: string }>(
        '/api/phase2/admin/generate-3d-avatars-batch',
        {
          method: 'POST',
          body: JSON.stringify({ organizationId, continent: avatarContinent, count: avatarBatchCount }),
          confirmTitle: 'Générer un lot d’avatars 3D',
          confirmDescription: 'Utilise la clé serveur sans consommer de crédits client.',
          successMessage: 'Lot d’avatars 3D généré.',
        },
      );
      setAvatar3dStats({ generatedCount: res.generatedCount || 0, totalCount: res.totalCount || 540 });
      setNotice(res.message);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message);
    } finally {
      setGenerating3dBatch(false);
    }
  }

  async function handleSaveGlobalRagRule(e: React.FormEvent) {
    e.preventDefault();
    if (!editingGlobalRag?.title || !editingGlobalRag?.content) return;
    setBusy(true);
    try {
      await apiFetch('/api/admin/super/global-rag', {
        method: 'POST',
        body: JSON.stringify({ organizationId, ...editingGlobalRag }),
        confirmTitle: 'Publier dans le RAG Général (Palier 1)',
        confirmDescription: `Cette règle socle sera injectée dans tous les agents de la plateforme et invalidera les anciens caches.`,
        successMessage: 'Directive RAG Général enregistrée.',
      });
      setEditingGlobalRag(null);
      setNotice('Socle RAG Général (Palier 1) mis à jour pour toute la plateforme.');
      await loadGlobalRag();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur sauvegarde RAG Général.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleGlobalRagRule(rule: GlobalRagRule) {
    setBusy(true);
    try {
      await apiFetch('/api/admin/super/global-rag', {
        method: 'POST',
        body: JSON.stringify({ organizationId, ...rule, isActive: !rule.isActive }),
        confirmTitle: rule.isActive ? 'Désactiver cette règle socle' : 'Réactiver cette règle socle',
        confirmDescription: rule.title,
        successMessage: 'Statut mis à jour.',
      });
      await loadGlobalRag();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur mise à jour règle.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteGlobalRagRule(rule: GlobalRagRule) {
    setBusy(true);
    try {
      await apiFetch(
        `/api/admin/super/global-rag/${encodeURIComponent(rule.id)}?organizationId=${encodeURIComponent(organizationId)}`,
        {
          method: 'DELETE',
          confirmTitle: `Supprimer « ${rule.title} »`,
          confirmDescription: 'Retirer définitivement cette règle du socle RAG Général (Palier 1).',
          successMessage: 'Règle supprimée.',
        },
      );
      await loadGlobalRag();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur suppression règle.');
    } finally {
      setBusy(false);
    }
  }

  const filteredUsers = users.filter((u) => {
    if (userFilter === 'admins' && !u.isPlatformAdmin) return false;
    if (userFilter === 'suspended' && !u.isSuspended) return false;
    if (userFilter === 'tfa' && !u.twoFactorEnabled) return false;
    if (userFilter === 'paid' && (u.planTier || 'free') === 'free') return false;
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.email.toLowerCase().includes(q) ||
      u.fullName.toLowerCase().includes(q) ||
      (u.country || '').toLowerCase().includes(q) ||
      (u.city || '').toLowerCase().includes(q) ||
      (u.companyName || '').toLowerCase().includes(q) ||
      (u.jobTitle || '').toLowerCase().includes(q) ||
      (u.planName || '').toLowerCase().includes(q) ||
      (u.primaryOrgName || '').toLowerCase().includes(q) ||
      (u.modelsUsed || []).some((m) => m.toLowerCase().includes(q))
    );
  });

  const filteredTeams = teams.filter(
    (t) =>
      !teamSearch.trim() ||
      t.name.toLowerCase().includes(teamSearch.toLowerCase()) ||
      (t.ownerEmail || '').toLowerCase().includes(teamSearch.toLowerCase()),
  );

  return (
    <div className="min-h-screen flex bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Dedicated Standalone Super-Admin Sidebar */}
      <aside className="w-[270px] shrink-0 hidden lg:flex flex-col bg-slate-900 text-slate-100 border-r border-slate-800">
        <div className="h-20 px-4 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {logoUrlDark || logoUrlLight || logoUrl ? (
              <SmartBrandLogo
                src={logoUrlDark || logoUrlLight || logoUrl}
                alt={siteName || 'Admin'}
                className="h-10 w-auto max-w-[130px] rounded object-contain shrink-0"
              />
            ) : (
              <div className="w-7 h-7 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-xs shrink-0">
                A
              </div>
            )}
            <div className="min-w-0">
              <div className="text-sm font-display font-bold truncate">Vue Admin Complet</div>
              <div className="text-[10px] text-amber-300 font-semibold uppercase tracking-wider truncate">
                Gouvernance A → Z
              </div>
            </div>
          </div>
        </div>

        <div className="p-3 border-b border-slate-800">
          <button
            type="button"
            onClick={onSwitchToUserView}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold shadow-sm transition"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            Basculer en Vue Utilisateur
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-1">
          {ADMIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            const badgeVal =
              item.badgeKey && overviewStats ? Number(overviewStats[item.badgeKey] || 0) : 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium transition ${
                  active
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40 font-semibold'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-amber-300' : 'text-slate-400'}`} />
                <span className="flex-1 text-left truncate">{item.label}</span>
                {badgeVal > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-bold">
                    {badgeVal}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800 space-y-2 text-xs">
          {userEmail && (
            <div className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 truncate text-slate-300">
              {userEmail}
            </div>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-red-950/50 hover:bg-red-900/60 text-red-300 border border-red-800/50 font-semibold"
          >
            <LogOut className="w-4 h-4" />
            Déconnexion
          </button>
        </div>
      </aside>

      {/* Main Super-Admin Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-4 lg:px-8 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-800 text-xs font-semibold shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" />
              Super-Admin · {siteName || 'Plateforme'}
            </span>
            <button
              type="button"
              onClick={onSwitchToUserView}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold transition whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Vue Utilisateur (1 clic)
            </button>
            <button
              type="button"
              onClick={onGoHomeLanding}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Home className="w-3.5 h-3.5" />
              Site public
            </button>
          </div>

          <div className="flex items-center gap-2">
            {/* Mobile Section Switcher */}
            <select
              aria-label="Section Admin"
              value={section}
              onChange={(e) => setSection(e.target.value as AdminCenterSectionId)}
              className="lg:hidden px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold"
            >
              {ADMIN_NAV_ITEMS.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Basculer thème clair / sombre"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="lg:hidden p-2 rounded-lg border border-red-200 text-red-600"
              aria-label="Déconnexion"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {notice && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between">
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice(null)} className="underline">
                Fermer
              </button>
            </div>
          )}
          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200 flex items-center justify-between">
              <span>{error}</span>
              <button type="button" onClick={() => setError(null)} className="underline">
                Fermer
              </button>
            </div>
          )}

          {/* 1. OVERVIEW */}
          {section === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl font-bold">Tour de Contrôle Plateforme A → Z</h1>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Pilotage global sur toutes les organisations, utilisateurs, forfaits, paiements, extensions et tickets.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => loadOverview()}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-slate-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Actualiser
                </button>
              </div>

              {overviewStats && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                  {[
                    { label: 'Utilisateurs inscrits', value: overviewStats.totalUsers, target: 'users_roles' as const },
                    { label: 'Équipes / Entreprises', value: overviewStats.totalOrganizations, target: 'teams_orgs' as const },
                    { label: 'Agents IA actifs', value: overviewStats.totalActiveAgents, target: 'teams_orgs' as const },
                    { label: 'Tickets ouverts', value: overviewStats.openTicketsCount, target: 'support_help' as const },
                    { label: 'Paiements en attente', value: overviewStats.pendingPaymentsCount, target: 'billing_taxes' as const },
                    { label: 'Messages contact', value: overviewStats.unreadContactMessagesCount, target: 'support_help' as const },
                    { label: 'Forfaits actifs', value: overviewStats.activePlansCount, target: 'plans_packs' as const },
                    { label: 'Extensions actives', value: overviewStats.activeExtensionsCount, target: 'extensions_software' as const },
                    { label: 'Logiciels gérés', value: overviewStats.activeSoftwareCount, target: 'extensions_software' as const },
                    { label: 'Modérations en attente', value: overviewStats.pendingResourcesCount, target: 'site_seo_mod' as const },
                  ].map((kpi) => (
                    <button
                      key={kpi.label}
                      type="button"
                      onClick={() => setSection(kpi.target)}
                      className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-400 transition space-y-1"
                    >
                      <div className="text-[11px] text-slate-500">{kpi.label}</div>
                      <div className="text-2xl font-display font-bold font-mono-tabular">{kpi.value}</div>
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold">Derniers tickets clients (toutes organisations)</h2>
                    <button type="button" onClick={() => setSection('support_help')} className="text-xs text-sky-700 hover:underline">
                      Tout gérer →
                    </button>
                  </div>
                  {recentTickets.length === 0 ? (
                    <p className="text-xs text-slate-500">Aucun ticket enregistré.</p>
                  ) : (
                    <div className="space-y-2">
                      {recentTickets.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setInitialSupportTicketId(t.id);
                            setSection('support_help');
                          }}
                          className="w-full text-left p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-sky-400 transition-colors text-xs flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold truncate flex items-center gap-1.5">
                              {t.isReadByAdmin === false && (
                                <span className="w-2 h-2 rounded-full bg-sky-600 shrink-0" />
                              )}
                              <span className="truncate">{t.subject}</span>
                            </div>
                            <div className="text-slate-500 truncate">
                              {t.creatorName || t.organizationName} · {t.category === 'profession' || t.category === 'education' ? 'Métier' : t.category}
                              {t.attachments && t.attachments.length > 0 ? ` · ${t.attachments.length} img` : ''}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[11px] shrink-0">
                            {t.status}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold">Derniers ordres de paiement</h2>
                    <button type="button" onClick={() => setSection('billing_taxes')} className="text-xs text-sky-700 hover:underline">
                      Facturation & validation →
                    </button>
                  </div>
                  {recentPayments.length === 0 ? (
                    <p className="text-xs text-slate-500">Aucun paiement récent.</p>
                  ) : (
                    <div className="space-y-2">
                      {recentPayments.map((o) => (
                        <div key={o.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold font-mono">{o.referenceCode} · {o.amount} {o.currency}</div>
                            <div className="text-slate-500">{o.rail} · +{o.creditsToGrant} cr.</div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px]">{o.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {renderReport && (
                <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <Server className="w-4 h-4 text-sky-600" />
                        Diagnostic Infrastructure & Serveur (Admin Uniquement)
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Node {renderReport.nodeVersion} · Port effectif {renderReport.effectivePort} · Blueprint render.yaml {renderReport.renderBlueprintPresent ? 'présent' : 'absent'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {[
                      {
                        label: 'Port dynamique process.env.PORT',
                        ok: renderReport.portBoundEnv,
                        detail: `Lié à 0.0.0.0:${renderReport.effectivePort}`,
                      },
                      {
                        label: 'Pont WebSocket /ws/live-voice',
                        ok: renderReport.websocketServerReady,
                        detail: renderReport.websocketServerReady ? 'Actif sur HTTP upgrade' : 'Inactif',
                      },
                      {
                        label: 'File Proactive Durable',
                        ok: renderReport.durableQueueBackend === 'supabase_postgres',
                        detail:
                          renderReport.durableQueueBackend === 'supabase_postgres'
                            ? 'PostgreSQL Supabase (multi-instances)'
                            : 'Mémoire RAM (configurer Supabase)',
                      },
                      {
                        label: 'Stockage Fichiers Persistant (R2)',
                        ok: renderReport.r2ObjectStorageReady,
                        detail: renderReport.r2ObjectStorageReady
                          ? 'Cloudflare R2 actif (disque sûr)'
                          : 'Non configuré (disque éphémère)',
                      },
                      {
                        label: 'Audio Duplex & Embeddings',
                        ok: renderReport.geminiLiveReady,
                        detail: renderReport.geminiLiveReady ? 'Clé API vocale active' : 'Clé manquante',
                      },
                      {
                        label: 'Téléphonie Vocale Twilio PSTN',
                        ok: renderReport.twilioVoiceReady,
                        detail: renderReport.twilioVoiceReady ? 'Prêt pour appels sortants' : 'Optionnel non configuré',
                      },
                    ].map((c, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-start gap-2.5"
                      >
                        {c.ok ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        )}
                        <div className="text-xs">
                          <div className="font-bold text-slate-900 dark:text-slate-100">{c.label}</div>
                          <div className="text-slate-500 dark:text-slate-400 mt-0.5">{c.detail}</div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {renderReport.warnings.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 space-y-1">
                      <div className="text-xs font-bold text-amber-800 dark:text-amber-300">
                        Actions recommandées dans vos Variables d’Environnement Serveur :
                      </div>
                      <ul className="list-disc list-inside text-xs text-amber-800/90 dark:text-amber-200/90 space-y-0.5">
                        {renderReport.warnings.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 2. PLANS & CREDIT PACKS */}
          {section === 'plans_packs' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl font-bold">Forfaits, Quotas & Packs de Crédits</h1>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Créez, éditez, dupliquez ou supprimez vos formules. Les clients voient immédiatement ces tarifs et quotas.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      openPlanEditor({
                        id: '',
                        name: '',
                        badge: 'Nouveau',
                        monthlyPriceEur: 79,
                        monthlyPriceXof: 51500,
                        monthlyPriceUsd: 85,
                        annualDiscountPercent: 20,
                        maxAgents: 120,
                        monthlyIncludedCredits: 1000,
                        maxOrganizations: 3,
                        byomAllowed: true,
                        digitalTwinAllowed: true,
                        isActive: true,
                        isPopular: false,
                        sortOrder: (plans.length + 1) * 10,
                        highlights: ['Agents IA multi-métiers', 'Coffre documentaire & Exports', 'Support prioritaire'],
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold"
                  >
                    <Plus className="w-4 h-4" /> Nouveau forfait
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingPack({
                        id: '',
                        label: '',
                        credits: 500,
                        bonusCredits: 50,
                        amountEur: 60,
                        amountXof: 39000,
                        amountUsd: 65,
                        badge: 'Nouveau',
                        isActive: true,
                        sortOrder: (packs.length + 1) * 10,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
                  >
                    <Plus className="w-4 h-4" /> Nouveau pack crédits
                  </button>
                </div>
              </div>

              {editingPlan && (
                <form onSubmit={handleSavePlan} className="p-5 rounded-xl bg-white dark:bg-slate-900 border-2 border-sky-500/50 space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold">{editingPlan.id ? `Éditer forfait « ${editingPlan.name} »` : 'Créer un nouveau forfait'}</h2>
                      <p className="text-[11px] text-slate-500">Toute modification des modules, quotas ou options ci-dessous agit immédiatement sur le site public et les comptes clients.</p>
                    </div>
                    <button type="button" onClick={() => setEditingPlan(null)} className="text-xs text-slate-500 hover:underline">Annuler</button>
                  </div>

                  {/* Tarifs & Quotas de base */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-xs">
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Identifiant technique</label>
                      <input
                        type="text"
                        required
                        placeholder="ex: free, pro, agency_pro"
                        value={editingPlan.id || ''}
                        onChange={(e) => setEditingPlan({ ...editingPlan, id: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Nom affiché</label>
                      <input
                        type="text"
                        required
                        placeholder="ex: Découverte, Pro..."
                        value={editingPlan.name || ''}
                        onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Badge promotionnel</label>
                      <input
                        type="text"
                        placeholder="ex: Recommandé, Nouveau"
                        value={editingPlan.badge || ''}
                        onChange={(e) => setEditingPlan({ ...editingPlan, badge: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Ordre d&apos;affichage</label>
                      <input
                        type="number"
                        value={editingPlan.sortOrder ?? 10}
                        onChange={(e) => setEditingPlan({ ...editingPlan, sortOrder: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Prix mensuel EUR</label>
                      <input
                        type="number"
                        step="0.5"
                        value={editingPlan.monthlyPriceEur ?? 0}
                        onChange={(e) => setEditingPlan({ ...editingPlan, monthlyPriceEur: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Prix mensuel FCFA</label>
                      <input
                        type="number"
                        value={editingPlan.monthlyPriceXof ?? 0}
                        onChange={(e) => setEditingPlan({ ...editingPlan, monthlyPriceXof: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Max Agents IA</label>
                      <input
                        type="number"
                        value={editingPlan.maxAgents ?? 15}
                        onChange={(e) => setEditingPlan({ ...editingPlan, maxAgents: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Crédits mensuels inclus</label>
                      <input
                        type="number"
                        value={editingPlan.monthlyIncludedCredits ?? 50}
                        onChange={(e) => setEditingPlan({ ...editingPlan, monthlyIncludedCredits: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Max Organisations</label>
                      <input
                        type="number"
                        value={editingPlan.maxOrganizations ?? 1}
                        onChange={(e) => setEditingPlan({ ...editingPlan, maxOrganizations: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">
                        Appareils compagnons max (-1 = illimité, 0 = désactivé)
                      </label>
                      <input
                        type="number"
                        value={editingEntitlements.companionDevicesMax}
                        onChange={(e) =>
                          setEditingEntitlements({ ...editingEntitlements, companionDevicesMax: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">
                        Stockage Coffre Mo (-1 = illimité) · <span className="font-semibold text-sky-600">{formatStorageQuotaLabel(editingEntitlements.storageQuotaMb)}</span>
                      </label>
                      <input
                        type="number"
                        value={editingEntitlements.storageQuotaMb}
                        onChange={(e) =>
                          setEditingEntitlements({ ...editingEntitlements, storageQuotaMb: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">
                        Plafond requêtes / jour (0 = illimité)
                      </label>
                      <input
                        type="number"
                        value={editingEntitlements.dailyMissionCap}
                        onChange={(e) =>
                          setEditingEntitlements({ ...editingEntitlements, dailyMissionCap: Math.max(0, Number(e.target.value)) })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                  </div>

                  {/* Visibilité & Mise en avant */}
                  <div className="flex flex-wrap gap-4 text-xs border-y border-slate-200 dark:border-slate-800 py-3">
                    <label className="inline-flex items-center gap-1.5 font-medium">
                      <input
                        type="checkbox"
                        checked={editingPlan.isActive !== false}
                        onChange={(e) => setEditingPlan({ ...editingPlan, isActive: e.target.checked })}
                      />
                      Forfait actif (visible clients & site)
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-medium">
                      <input
                        type="checkbox"
                        checked={Boolean(editingPlan.isPopular)}
                        onChange={(e) => setEditingPlan({ ...editingPlan, isPopular: e.target.checked })}
                      />
                      Mettre en avant (Carte recommandée)
                    </label>
                  </div>

                  {/* Paliers de modèles IA autorisés */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      Paliers de modèles IA autorisés sur ce forfait
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      {(
                        [
                          { id: 'best_value_power', label: 'Économique & Rapide (Coût minimal)', desc: 'Idéal pour absorber le forfait gratuit' },
                          { id: 'affordable_elite', label: 'Élite Polyvalente', desc: 'Modèles rapides haute qualité' },
                          { id: 'premium_frontier', label: 'Frontier Haute Puissance', desc: 'Raisonnement complexe & multimédia' },
                        ] as { id: AiModelPriorityTier; label: string; desc: string }[]
                      ).map((tier) => {
                        const checked = editingEntitlements.allowedAiModelTiers.includes(tier.id);
                        return (
                          <label
                            key={tier.id}
                            className={`p-2.5 rounded-lg border cursor-pointer flex items-start gap-2 ${
                              checked
                                ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/30'
                                : 'border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            <input
                              type="checkbox"
                              className="mt-0.5"
                              checked={checked}
                              onChange={(e) => {
                                const next = e.target.checked
                                  ? Array.from(new Set([...editingEntitlements.allowedAiModelTiers, tier.id]))
                                  : editingEntitlements.allowedAiModelTiers.filter((x) => x !== tier.id);
                                setEditingEntitlements({
                                  ...editingEntitlements,
                                  allowedAiModelTiers: next.length > 0 ? next : ['best_value_power'],
                                });
                              }}
                            />
                            <div>
                              <div className="font-semibold">{tier.label}</div>
                              <div className="text-[10px] text-slate-500">{tier.desc}</div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Modules et capacités réelles du programme */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      Capacités & Modules système contrôlés par ce forfait (Effet immédiat)
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                      {PLAN_FEATURE_CATALOG.map((feat) => {
                        const isChecked = Boolean(editingEntitlements[feat.key]);
                        return (
                          <label
                            key={feat.key}
                            className={`p-2.5 rounded-lg border cursor-pointer flex items-start gap-2 transition-colors ${
                              isChecked
                                ? 'border-emerald-500/60 bg-emerald-50/50 dark:bg-emerald-950/20'
                                : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40'
                            }`}
                          >
                            <input
                              type="checkbox"
                              className="mt-0.5"
                              checked={isChecked}
                              onChange={(e) => handleEntitlementToggle(feat.key, e.target.checked)}
                            />
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-white">{feat.label}</div>
                              <div className="text-[10px] text-slate-500">{feat.shortDesc}</div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Constructeur dynamique d'options affichées & liées */}
                  <div className="space-y-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Options dynamiques de la carte forfait ({editingCustomOptions.length})
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Ajoutez, éditez, ordonnez, activez/désactivez ou supprimez librement les options. Une option liée à une capacité pilote automatiquement l&apos;accès dans l&apos;application.
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {editingCustomOptions.map((opt, idx) => (
                        <div
                          key={opt.id}
                          className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-center p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                        >
                          <label className="lg:col-span-1 inline-flex items-center gap-1.5 font-medium">
                            <input
                              type="checkbox"
                              checked={opt.enabled}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setEditingCustomOptions((prev) =>
                                  prev.map((o, i) => (i === idx ? { ...o, enabled: checked } : o)),
                                );
                                if (opt.linkedFeature && opt.linkedFeature !== 'none') {
                                  handleEntitlementToggle(opt.linkedFeature, checked);
                                }
                              }}
                            />
                            <span>{opt.enabled ? 'Actif' : 'Off'}</span>
                          </label>
                          <input
                            type="text"
                            value={opt.label}
                            onChange={(e) =>
                              setEditingCustomOptions((prev) =>
                                prev.map((o, i) => (i === idx ? { ...o, label: e.target.value } : o)),
                              )
                            }
                            placeholder="Libellé de l'option..."
                            className="lg:col-span-5 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                          <input
                            type="text"
                            value={opt.valueBadge || ''}
                            onChange={(e) =>
                              setEditingCustomOptions((prev) =>
                                prev.map((o, i) => (i === idx ? { ...o, valueBadge: e.target.value || undefined } : o)),
                              )
                            }
                            placeholder="Badge valeur (ex: 100 Mo)"
                            className="lg:col-span-2 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                          <select
                            value={opt.linkedFeature || 'none'}
                            onChange={(e) => {
                              const nextFeat = e.target.value as PlanFeatureKey | 'none';
                              setEditingCustomOptions((prev) =>
                                prev.map((o, i) => (i === idx ? { ...o, linkedFeature: nextFeat } : o)),
                              );
                            }}
                            className="lg:col-span-3 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            <option value="none">Option informative libre</option>
                            {PLAN_FEATURE_CATALOG.map((f) => (
                              <option key={f.key} value={f.key}>
                                Lié à : {f.label.slice(0, 42)}
                              </option>
                            ))}
                          </select>
                          <div className="lg:col-span-1 flex items-center justify-end gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() =>
                                setEditingCustomOptions((prev) => {
                                  if (idx === 0) return prev;
                                  const next = [...prev];
                                  [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                  return next;
                                })
                              }
                              className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30"
                              title="Monter"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === editingCustomOptions.length - 1}
                              onClick={() =>
                                setEditingCustomOptions((prev) => {
                                  if (idx >= prev.length - 1) return prev;
                                  const next = [...prev];
                                  [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                                  return next;
                                })
                              }
                              className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30"
                              title="Descendre"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingCustomOptions((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="p-1 rounded border border-red-200 text-red-600 hover:bg-red-50"
                              title="Supprimer cette option"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                      <input
                        type="text"
                        value={newOptionLabel}
                        onChange={(e) => setNewOptionLabel(e.target.value)}
                        placeholder="Nouvelle option (ex: Accès coffre documentaire chiffré, Exports illimités...)"
                        className="lg:col-span-5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                      <input
                        type="text"
                        value={newOptionBadge}
                        onChange={(e) => setNewOptionBadge(e.target.value)}
                        placeholder="Badge (optionnel)"
                        className="lg:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                      <select
                        value={newOptionFeature}
                        onChange={(e) => setNewOptionFeature(e.target.value as PlanFeatureKey | 'none')}
                        className="lg:col-span-3 px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      >
                        <option value="none">Option libre (non liée)</option>
                        {PLAN_FEATURE_CATALOG.map((f) => (
                          <option key={f.key} value={f.key}>
                            Lier à : {f.label.slice(0, 42)}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleAddCustomOption}
                        className="lg:col-span-2 px-3 py-2 rounded-lg bg-slate-900 dark:bg-sky-700 text-white font-semibold inline-flex items-center justify-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Ajouter option
                      </button>
                    </div>
                  </div>

                  <button type="submit" disabled={busy} className="px-4 py-2.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-1.5">
                    <Save className="w-4 h-4" /> Enregistrer le forfait & appliquer en temps réel
                  </button>
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {plans.map((p) => {
                  const ent = resolvePlanEntitlements(p);
                  const opts = getDisplayOptionsForPlan(p);
                  return (
                    <div key={p.id} className={`p-5 rounded-xl bg-white dark:bg-slate-900 border space-y-3 ${p.isActive ? 'border-slate-200 dark:border-slate-800' : 'border-red-300 opacity-75'}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-display font-bold text-base flex items-center gap-2">
                            {p.name}
                            {!p.isActive && <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-100 text-red-700">Inactif</span>}
                            {p.badge && <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">{p.badge}</span>}
                          </div>
                          <div className="text-xs text-slate-500 font-mono">{p.id}</div>
                        </div>
                        <div className="text-right font-mono text-xs">
                          <div className="font-bold text-sm">{p.monthlyPriceEur} € / mois</div>
                          <div className="text-slate-500">{p.monthlyPriceXof.toLocaleString('fr-FR')} FCFA</div>
                        </div>
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-400">
                        <strong>{p.maxAgents}</strong> agents · <strong>{p.monthlyIncludedCredits}</strong> crédits/mois · {p.maxOrganizations} org(s)
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[10px]">
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {formatStorageQuotaLabel(ent.storageQuotaMb)}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {ent.companionDevicesMax < 0 ? 'Postes illimités' : `${ent.companionDevicesMax} poste(s)`}
                        </span>
                        {ent.dailyMissionCap > 0 && (
                          <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300">
                            Max {ent.dailyMissionCap} req./jour
                          </span>
                        )}
                        {ent.vaultEnabled && (
                          <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300">
                            Coffre actif
                          </span>
                        )}
                      </div>
                      <ul className="text-[11px] text-slate-500 space-y-1">
                        {opts.slice(0, 5).map((o) => (
                          <li key={o.id} className={o.enabled ? 'text-slate-700 dark:text-slate-300' : 'line-through opacity-50'}>
                            {o.enabled ? '✓' : '✕'} {o.label}
                            {o.valueBadge ? ` (${o.valueBadge})` : ''}
                          </li>
                        ))}
                      </ul>
                      <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                        <button
                          type="button"
                          onClick={() => openPlanEditor(p)}
                          className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                        >
                          <Pencil className="w-3 h-3" /> Éditer tout
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicatePlan(p.id)}
                          className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                        >
                          <Copy className="w-3 h-3" /> Dupliquer
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePlan(p.id, p.name)}
                          className="px-2.5 py-1 rounded border border-red-200 text-red-600 hover:bg-red-50 inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" /> Supprimer
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {editingPack && (
                <form onSubmit={handleSavePack} className="p-5 rounded-xl bg-white dark:bg-slate-900 border-2 border-amber-500/50 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold">{editingPack.id ? 'Modifier le pack de crédits' : 'Créer un pack de crédits'}</h2>
                    <button type="button" onClick={() => setEditingPack(null)} className="text-xs text-slate-500">Annuler</button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                    <input type="text" placeholder="ID (ex: pack_500)" value={editingPack.id || ''} onChange={(e) => setEditingPack({ ...editingPack, id: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <input type="text" required placeholder="Libellé" value={editingPack.label || ''} onChange={(e) => setEditingPack({ ...editingPack, label: e.target.value })} className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <input type="number" placeholder="Crédits" value={editingPack.credits ?? 50} onChange={(e) => setEditingPack({ ...editingPack, credits: Number(e.target.value) })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <input type="number" placeholder="Bonus crédits" value={editingPack.bonusCredits ?? 0} onChange={(e) => setEditingPack({ ...editingPack, bonusCredits: Number(e.target.value) })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <input type="number" placeholder="Prix EUR" value={editingPack.amountEur ?? 8} onChange={(e) => setEditingPack({ ...editingPack, amountEur: Number(e.target.value) })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <input type="number" placeholder="Prix FCFA" value={editingPack.amountXof ?? 5000} onChange={(e) => setEditingPack({ ...editingPack, amountXof: Number(e.target.value) })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  </div>
                  <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold">Enregistrer le pack</button>
                </form>
              )}

              <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <h2 className="text-sm font-bold">Packs de Crédits Permanents ({packs.length})</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {packs.map((pk) => (
                    <div key={pk.id} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-2">
                      <div className="font-semibold">{pk.label}</div>
                      <div className="font-mono text-slate-500">
                        {pk.credits} cr. {pk.bonusCredits > 0 ? `(+${pk.bonusCredits} bonus)` : ''} · {pk.amountEur} € / {pk.amountXof.toLocaleString('fr-FR')} FCFA
                      </div>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setEditingPack(pk)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Éditer</button>
                        <button type="button" onClick={() => handleDuplicatePack(pk.id)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Dupliquer</button>
                        <button type="button" onClick={() => handleDeletePack(pk.id)} className="px-2 py-1 rounded border border-red-200 text-red-600">Supprimer</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Matrice tarifaire unifiée des Ateliers Métiers & Micro-Packs */}
              <form onSubmit={handleSaveStudioPricing} className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-amber-500/40 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold flex items-center gap-2">
                      <SlidersHorizontal className="w-4 h-4 text-amber-600" />
                      Tarifs Ateliers Métiers &amp; Studios 3D (9 Domaines + Micro-Packs)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Source unique de vérité : chaque modification s’applique immédiatement au frontend, aux badges, aux micro-packs FeexPay et au débit serveur.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <label className="flex items-center gap-1.5">
                      <span className="text-slate-500">Réf. FCFA/crédit</span>
                      <input
                        type="number"
                        min={10}
                        value={studioPricing.xofPerCreditRef}
                        onChange={(e) => setStudioPricing({ ...studioPricing, xofPerCreditRef: Number(e.target.value) })}
                        className="w-20 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                      />
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {ALL_STUDIO_DOMAINS.map((domainId) => {
                    const st = studioPricing.studios[domainId] || DEFAULT_STUDIO_PRICING_MATRIX.studios[domainId];
                    const t1Eff = computeEffectiveTierCost(st, 'tier1');
                    const t2Eff = computeEffectiveTierCost(st, 'tier2');
                    return (
                      <div key={domainId} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900 dark:text-slate-100">{st.label}</span>
                          <label className="inline-flex items-center gap-1.5 font-medium">
                            <input
                              type="checkbox"
                              checked={st.enabled}
                              onChange={(e) =>
                                setStudioPricing({
                                  ...studioPricing,
                                  studios: {
                                    ...studioPricing.studios,
                                    [domainId]: { ...st, enabled: e.target.checked },
                                  },
                                })
                              }
                            />
                            Actif
                          </label>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <label className="space-y-0.5">
                            <span className="text-[10px] text-slate-500">Palier 1 (cr.)</span>
                            <input
                              type="number"
                              step="0.1"
                              min={0}
                              value={st.tier1CostCredits}
                              onChange={(e) =>
                                setStudioPricing({
                                  ...studioPricing,
                                  studios: {
                                    ...studioPricing.studios,
                                    [domainId]: { ...st, tier1CostCredits: Number(e.target.value) },
                                  },
                                })
                              }
                              className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className="text-[10px] text-slate-500">Palier 2 (cr.)</span>
                            <input
                              type="number"
                              step="0.1"
                              min={0}
                              value={st.tier2CostCredits}
                              onChange={(e) =>
                                setStudioPricing({
                                  ...studioPricing,
                                  studios: {
                                    ...studioPricing.studios,
                                    [domainId]: { ...st, tier2CostCredits: Number(e.target.value) },
                                  },
                                })
                              }
                              className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className="text-[10px] text-slate-500">Promo (%)</span>
                            <input
                              type="number"
                              min={0}
                              max={80}
                              value={st.promoDiscountPercent}
                              onChange={(e) =>
                                setStudioPricing({
                                  ...studioPricing,
                                  studios: {
                                    ...studioPricing.studios,
                                    [domainId]: { ...st, promoDiscountPercent: Number(e.target.value) },
                                  },
                                })
                              }
                              className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className="text-[10px] text-slate-500">Label promo</span>
                            <input
                              type="text"
                              placeholder="Ex: -20% Tabaski"
                              value={st.promoLabel}
                              onChange={(e) =>
                                setStudioPricing({
                                  ...studioPricing,
                                  studios: {
                                    ...studioPricing.studios,
                                    [domainId]: { ...st, promoLabel: e.target.value },
                                  },
                                })
                              }
                              className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                            />
                          </label>
                        </div>
                        <div className="text-[10.5px] text-slate-500">
                          Coût effectif : Éco <strong>{t1Eff} cr.</strong> · HD/Expert <strong>{t2Eff} cr.</strong> (Palier 0 toujours gratuit)
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Options BTP 2D↔3D, Assets 3D & Arsenal Peintre 3D (Gratuit vs Payant en crédits) */}
                <div className="p-4 rounded-xl border border-sky-200 dark:border-sky-800/70 bg-sky-50/40 dark:bg-sky-950/20 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-slate-900 dark:text-slate-100">
                        Options BTP 2D↔3D, Assets 3D &amp; Arsenal Peintre 3D (Gratuit = 0 cr. ou Payant)
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Définissez librement quels modules ou packs d’assets sont gratuits (0 cr.) ou payants en crédits (mode 3D ultra-réaliste, packs d’assets, import .GLB, vectorisation IA, recherche prix pays).
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {BTP_FEATURE_CATALOG.map((meta) => {
                      const currentMap = studioPricing.btpFeatures || DEFAULT_BTP_FEATURE_PRICING;
                      const defaultVal = DEFAULT_BTP_FEATURE_PRICING[meta.key as BtpFeatureKey] ?? 0;
                      const rawCost = Number(currentMap[meta.key as BtpFeatureKey] ?? defaultVal);
                      const effCost = computeEffectiveBtpFeatureCost(studioPricing, meta.key);
                      const isFree = rawCost <= 0;
                      return (
                        <div
                          key={meta.key}
                          className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-bold text-[11.5px] text-slate-900 dark:text-slate-100 leading-tight">
                              {meta.label}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const nextVal = isFree ? Math.max(1, defaultVal || 2) : 0;
                                setStudioPricing({
                                  ...studioPricing,
                                  btpFeatures: {
                                    ...DEFAULT_BTP_FEATURE_PRICING,
                                    ...(studioPricing.btpFeatures || {}),
                                    [meta.key]: nextVal,
                                  },
                                });
                              }}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 cursor-pointer ${
                                isFree
                                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              {isFree ? 'Gratuit' : `${effCost} cr.`}
                            </button>
                          </div>
                          <p className="text-[10px] text-slate-500 leading-snug">{meta.description}</p>
                          <label className="flex items-center justify-between gap-2 text-[10.5px] pt-1">
                            <span className="text-slate-500">Crédits (0 = gratuit)</span>
                            <input
                              type="number"
                              min={0}
                              max={50}
                              step="0.5"
                              value={rawCost}
                              onChange={(e) =>
                                setStudioPricing({
                                  ...studioPricing,
                                  btpFeatures: {
                                    ...DEFAULT_BTP_FEATURE_PRICING,
                                    ...(studioPricing.btpFeatures || {}),
                                    [meta.key]: Math.max(0, Math.min(50, Number(e.target.value))),
                                  },
                                })
                              }
                              className="w-20 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-right"
                            />
                          </label>
                        </div>
                      );
                    })}
                  </div>

                  {/* Contrôle granulaire par Asset 3D individuel (Gratuit vs Pack Intérieur vs Pack Premium) */}
                  <details className="pt-2 border-t border-sky-200/70 dark:border-sky-800/50">
                    <summary className="cursor-pointer font-bold text-slate-800 dark:text-slate-200 select-none">
                      Contrôle individuel des {BTP_ASSET_CATALOG.length} Assets 3D (Salon, Chambre, Cuisine, Piscine, Garage…)
                    </summary>
                    <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-60 overflow-y-auto pr-1">
                      {BTP_ASSET_CATALOG.map((asset) => {
                        const effectiveTier = studioPricing.btpAssetOverrides?.[asset.id] || asset.tierCategory;
                        return (
                          <div
                            key={asset.id}
                            className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-[11px] truncate text-slate-900 dark:text-slate-100">
                                {asset.label}
                              </div>
                              <div className="text-[9.5px] text-slate-500 uppercase">{asset.category}</div>
                            </div>
                            <select
                              value={effectiveTier}
                              onChange={(e) => {
                                const val = e.target.value as 'free' | 'interior_pack' | 'premium_exterior';
                                setStudioPricing({
                                  ...studioPricing,
                                  btpAssetOverrides: {
                                    ...(studioPricing.btpAssetOverrides || {}),
                                    [asset.id]: val,
                                  },
                                });
                              }}
                              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[10.5px] font-semibold"
                            >
                              <option value="free">Gratuit (0 cr.)</option>
                              <option value="interior_pack">Pack Intérieur</option>
                              <option value="premium_exterior">Pack Premium</option>
                            </select>
                          </div>
                        );
                      })}
                    </div>
                  </details>
                </div>

                {/* Micro-packs editor */}
                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold">Micro-packs Ateliers ({studioPricing.microPacks.length})</h3>
                    <button
                      type="button"
                      onClick={() =>
                        setStudioPricing({
                          ...studioPricing,
                          microPacks: [
                            ...studioPricing.microPacks,
                            {
                              id: `micro-${Date.now()}`,
                              label: 'Nouveau micro-pack',
                              priceXof: 1000,
                              priceEur: 1.5,
                              priceUsd: 1.65,
                              credits: 10,
                              highlight: 'Outils Palier 0 gratuits + crédits valables sur tous les ateliers',
                              isActive: true,
                              domains: [...ALL_STUDIO_DOMAINS] as StudioDomainId[],
                            },
                          ],
                        })
                      }
                      className="px-2.5 py-1 rounded-lg border border-amber-400 text-amber-700 dark:text-amber-300 font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Ajouter un micro-pack
                    </button>
                  </div>
                  <div className="space-y-2">
                    {studioPricing.microPacks.map((mp, idx) => (
                      <div key={mp.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
                        <label className="col-span-2 space-y-0.5">
                          <span className="text-[10px] text-slate-500">Libellé</span>
                          <input
                            value={mp.label}
                            onChange={(e) => {
                              const next = [...studioPricing.microPacks];
                              next[idx] = { ...mp, label: e.target.value };
                              setStudioPricing({ ...studioPricing, microPacks: next });
                            }}
                            className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-slate-500">FCFA</span>
                          <input
                            type="number"
                            value={mp.priceXof}
                            onChange={(e) => {
                              const next = [...studioPricing.microPacks];
                              next[idx] = { ...mp, priceXof: Number(e.target.value) };
                              setStudioPricing({ ...studioPricing, microPacks: next });
                            }}
                            className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-slate-500">EUR / Crédits</span>
                          <div className="flex gap-1">
                            <input
                              type="number"
                              step="0.05"
                              value={mp.priceEur}
                              onChange={(e) => {
                                const next = [...studioPricing.microPacks];
                                next[idx] = { ...mp, priceEur: Number(e.target.value) };
                                setStudioPricing({ ...studioPricing, microPacks: next });
                              }}
                              className="w-1/2 px-1.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                            />
                            <input
                              type="number"
                              value={mp.credits}
                              onChange={(e) => {
                                const next = [...studioPricing.microPacks];
                                next[idx] = { ...mp, credits: Number(e.target.value) };
                                setStudioPricing({ ...studioPricing, microPacks: next });
                              }}
                              className="w-1/2 px-1.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                            />
                          </div>
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-slate-500">USD</span>
                          <input
                            type="number"
                            step="0.05"
                            value={mp.priceUsd}
                            onChange={(e) => {
                              const next = [...studioPricing.microPacks];
                              next[idx] = { ...mp, priceUsd: Number(e.target.value) };
                              setStudioPricing({ ...studioPricing, microPacks: next });
                            }}
                            className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                          />
                        </label>
                        <div className="flex items-center justify-end gap-2">
                          <label className="inline-flex items-center gap-1 text-[11px]">
                            <input
                              type="checkbox"
                              checked={mp.isActive}
                              onChange={(e) => {
                                const next = [...studioPricing.microPacks];
                                next[idx] = { ...mp, isActive: e.target.checked };
                                setStudioPricing({ ...studioPricing, microPacks: next });
                              }}
                            />
                            Actif
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setStudioPricing({
                                ...studioPricing,
                                microPacks: studioPricing.microPacks.filter((_, i) => i !== idx),
                              })
                            }
                            aria-label="Supprimer micro-pack"
                            className="p-1.5 rounded border border-rose-200 text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <input
                          placeholder="Avantage affiché sur la carte"
                          value={mp.highlight}
                          onChange={(e) => {
                            const next = [...studioPricing.microPacks];
                            next[idx] = { ...mp, highlight: e.target.value };
                            setStudioPricing({ ...studioPricing, microPacks: next });
                          }}
                          className="col-span-2 sm:col-span-6 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Enregistrer &amp; synchroniser tous les tarifs ateliers
                  </button>
                </div>
              </form>

              {/* Matrice d'attribution dynamique Ateliers & Studios <-> Postes / Départements / Entreprises */}
              <AdminWorkshopAttributionPanel
                organizationId={organizationId}
                currentPricingMatrix={studioPricing}
                onMatrixSaved={(nextPricing) => setStudioPricing(nextPricing)}
              />

              {/* Stratégie économique Forfait Gratuit, Bonus au Mérite, Sponsoring & Micro-Pass */}
              <form onSubmit={handleSaveEconomyConfig} className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-500/40 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold flex items-center gap-2">
                      <Gift className="w-4 h-4 text-emerald-600" />
                      Stratégie Forfait Gratuit, Bonus au Mérite, Sponsoring &amp; Micro-Pass 24h
                    </h2>
                    <p className="text-xs text-slate-500">
                      Maîtrisez vos coûts d&apos;API sur le palier gratuit, récompensez les vraies actions utilisateurs, activez un encart sponsor et proposez un Pass Journée à petit prix.
                    </p>
                  </div>
                </div>

                {/* 1. Crédits au mérite + Coûts API */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <label className="md:col-span-2 lg:col-span-4 inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
                    <input
                      type="checkbox"
                      checked={economyConfig.earnedCreditsEnabled}
                      onChange={(e) => setEconomyConfig({ ...economyConfig, earnedCreditsEnabled: e.target.checked })}
                    />
                    Activer les crédits progressifs « au mérite » (évite le gaspillage sur les comptes inactifs)
                  </label>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Crédits base inscription</label>
                    <input
                      type="number"
                      value={economyConfig.signupBaseCredits}
                      onChange={(e) => setEconomyConfig({ ...economyConfig, signupBaseCredits: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Bonus e-mail / compte vérifié</label>
                    <input
                      type="number"
                      value={economyConfig.emailVerifiedBonus}
                      onChange={(e) => setEconomyConfig({ ...economyConfig, emailVerifiedBonus: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Bonus installation App PC / Mobile</label>
                    <input
                      type="number"
                      value={economyConfig.appInstallBonus}
                      onChange={(e) => setEconomyConfig({ ...economyConfig, appInstallBonus: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Bonus parrainage actif</label>
                    <input
                      type="number"
                      value={economyConfig.referralBonus}
                      onChange={(e) => setEconomyConfig({ ...economyConfig, referralBonus: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs border-t border-slate-200 dark:border-slate-800 pt-3">
                  <label className="inline-flex items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      checked={economyConfig.preferCacheOnFreePlan}
                      onChange={(e) => setEconomyConfig({ ...economyConfig, preferCacheOnFreePlan: e.target.checked })}
                    />
                    Prioriser le Cache Intelligence &amp; modèles économiques sur le forfait gratuit
                  </label>
                  <label className="inline-flex items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      checked={economyConfig.allowFreeTierUserKeyOrLocal}
                      onChange={(e) => setEconomyConfig({ ...economyConfig, allowFreeTierUserKeyOrLocal: e.target.checked })}
                    />
                    Autoriser les clés API personnelles / IA locale (Ollama) gratuitement sur palier Découverte
                  </label>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] text-slate-500 mb-0.5">Texte du filigrane / signature sur les exports gratuits (lorsque activé sur le forfait)</label>
                    <input
                      type="text"
                      value={economyConfig.freeWatermarkText}
                      onChange={(e) => setEconomyConfig({ ...economyConfig, freeWatermarkText: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>

                {/* 2. Sponsoring */}
                <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3 text-xs">
                  <label className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
                    <input
                      type="checkbox"
                      checked={economyConfig.sponsorCardEnabled}
                      onChange={(e) => setEconomyConfig({ ...economyConfig, sponsorCardEnabled: e.target.checked })}
                    />
                    Afficher l&apos;encart Sponsor / Promotion interne sur les forfaits marqués « Encart Sponsor »
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Badge sponsor</label>
                      <input
                        type="text"
                        value={economyConfig.sponsorCardBadge}
                        onChange={(e) => setEconomyConfig({ ...economyConfig, sponsorCardBadge: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Titre encart</label>
                      <input
                        type="text"
                        value={economyConfig.sponsorCardTitle}
                        onChange={(e) => setEconomyConfig({ ...economyConfig, sponsorCardTitle: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Texte bouton CTA</label>
                      <input
                        type="text"
                        value={economyConfig.sponsorCardCtaLabel}
                        onChange={(e) => setEconomyConfig({ ...economyConfig, sponsorCardCtaLabel: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] text-slate-500 mb-0.5">Message encart</label>
                      <input
                        type="text"
                        value={economyConfig.sponsorCardText}
                        onChange={(e) => setEconomyConfig({ ...economyConfig, sponsorCardText: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">URL de destination</label>
                      <input
                        type="text"
                        value={economyConfig.sponsorCardUrl}
                        onChange={(e) => setEconomyConfig({ ...economyConfig, sponsorCardUrl: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                  </div>
                </div>

                {/* 3. Micro-Pass Journée */}
                <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3 text-xs">
                  <label className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
                    <input
                      type="checkbox"
                      checked={economyConfig.microPassEnabled}
                      onChange={(e) => setEconomyConfig({ ...economyConfig, microPassEnabled: e.target.checked })}
                    />
                    Proposer le Micro-Pass temporaire (débloque tous les modules + crédits sans engagement mensuel)
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                    <div className="sm:col-span-2 lg:col-span-1">
                      <label className="block text-[10px] text-slate-500 mb-0.5">Nom du Micro-Pass</label>
                      <input
                        type="text"
                        value={economyConfig.microPassLabel}
                        onChange={(e) => setEconomyConfig({ ...economyConfig, microPassLabel: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Durée (heures)</label>
                      <input
                        type="number"
                        value={economyConfig.microPassDurationHours}
                        onChange={(e) => setEconomyConfig({ ...economyConfig, microPassDurationHours: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Prix EUR</label>
                      <input
                        type="number"
                        step="0.5"
                        value={economyConfig.microPassPriceEur}
                        onChange={(e) => setEconomyConfig({ ...economyConfig, microPassPriceEur: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Prix FCFA</label>
                      <input
                        type="number"
                        value={economyConfig.microPassPriceXof}
                        onChange={(e) => setEconomyConfig({ ...economyConfig, microPassPriceXof: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Crédits offerts avec le Pass</label>
                      <input
                        type="number"
                        value={economyConfig.microPassCreditsGranted}
                        onChange={(e) => setEconomyConfig({ ...economyConfig, microPassCreditsGranted: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                  </div>
                </div>

                {/* 4. Agent Chasseur de Clients (Option autonome séparée) */}
                <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3 text-xs">
                  <label className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
                    <input
                      type="checkbox"
                      checked={economyConfig.revenueHunterAddonEnabled ?? true}
                      onChange={(e) =>
                        setEconomyConfig({ ...economyConfig, revenueHunterAddonEnabled: e.target.checked })
                      }
                    />
                    Proposer l&apos;Agent Chasseur de Clients &amp; Veille en paiement séparé (Mobile Money, Carte, Virement, Crypto) en plus de l&apos;inclusion forfait
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="sm:col-span-2 lg:col-span-1">
                      <label className="block text-[10px] text-slate-500 mb-0.5">Libellé option autonome</label>
                      <input
                        type="text"
                        value={
                          economyConfig.revenueHunterAddonLabel ??
                          'Agent Chasseur Clients & Veille (Option autonome 30j)'
                        }
                        onChange={(e) =>
                          setEconomyConfig({ ...economyConfig, revenueHunterAddonLabel: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Durée (jours)</label>
                      <input
                        type="number"
                        min={1}
                        value={economyConfig.revenueHunterAddonDurationDays ?? 30}
                        onChange={(e) =>
                          setEconomyConfig({
                            ...economyConfig,
                            revenueHunterAddonDurationDays: Number(e.target.value),
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Prix EUR</label>
                      <input
                        type="number"
                        step="0.5"
                        min={1}
                        value={economyConfig.revenueHunterAddonPriceEur ?? 15}
                        onChange={(e) =>
                          setEconomyConfig({
                            ...economyConfig,
                            revenueHunterAddonPriceEur: Number(e.target.value),
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Prix FCFA (XOF)</label>
                      <input
                        type="number"
                        min={500}
                        value={economyConfig.revenueHunterAddonPriceXof ?? 9500}
                        onChange={(e) =>
                          setEconomyConfig({
                            ...economyConfig,
                            revenueHunterAddonPriceXof: Number(e.target.value),
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                  </div>
                </div>

                <button type="submit" disabled={busy} className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5">
                  <Save className="w-4 h-4" /> Enregistrer la stratégie Forfait Gratuit, Micro-Pass &amp; Options
                </button>
              </form>
            </div>
          )}

          {/* 3. USERS & ROLES */}
          {section === 'users_roles' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl font-bold">Gestion Complète des Utilisateurs ({users.length})</h1>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Cliquez sur n’importe quel utilisateur pour ouvrir sa fiche complète (forfait, agents, modèles IA, fréquence de travail, ancienneté) ou éditer l’intégralité de son compte.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-72">
                    <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Nom, email, entreprise, pays, forfait, modèle..."
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadUsersAndTeams()}
                    className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Actualiser
                  </button>
                </div>
              </div>

              {/* KPI Summary Strip */}
              <div className="grid grid-cols-2 md:grid-cols-6 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500">Total inscrits</div>
                  <div className="text-lg font-display font-bold">{users.length}</div>
                </div>
                <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500">Actifs</div>
                  <div className="text-lg font-display font-bold text-emerald-600">{users.filter((u) => !u.isSuspended).length}</div>
                </div>
                <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500">Forfaits payants</div>
                  <div className="text-lg font-display font-bold text-sky-600">{users.filter((u) => (u.planTier || 'free') !== 'free').length}</div>
                </div>
                <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500">Super-Admins</div>
                  <div className="text-lg font-display font-bold text-amber-600">{users.filter((u) => u.isPlatformAdmin).length}</div>
                </div>
                <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500">2FA activée</div>
                  <div className="text-lg font-display font-bold text-indigo-600">{users.filter((u) => u.twoFactorEnabled).length}</div>
                </div>
                <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500">Suspendus</div>
                  <div className="text-lg font-display font-bold text-red-600">{users.filter((u) => u.isSuspended).length}</div>
                </div>
              </div>

              {/* Quick Filter Tabs */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {[
                  { id: 'all', label: `Tous (${users.length})` },
                  { id: 'paid', label: `Forfaits payants (${users.filter((u) => (u.planTier || 'free') !== 'free').length})` },
                  { id: 'admins', label: `Admins (${users.filter((u) => u.isPlatformAdmin).length})` },
                  { id: 'tfa', label: `2FA active (${users.filter((u) => u.twoFactorEnabled).length})` },
                  { id: 'suspended', label: `Suspendus (${users.filter((u) => u.isSuspended).length})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setUserFilter(tab.id as any)}
                    className={`px-3 py-1.5 rounded-lg border font-medium transition ${
                      userFilter === tab.id
                        ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-200'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <tr>
                      <th className="p-3 text-left">Utilisateur & Coordonnées</th>
                      <th className="p-3 text-left">Forfait & Espace</th>
                      <th className="p-3 text-left">Agents & Modèles IA</th>
                      <th className="p-3 text-left">Ancienneté & Inscription</th>
                      <th className="p-3 text-left">Crédits & Activité</th>
                      <th className="p-3 text-left">Statut & Sécurité</th>
                      <th className="p-3 text-right">Actions Complètes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-slate-500">
                          Aucun utilisateur ne correspond aux filtres sélectionnés.
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u) => (
                        <tr
                          key={u.id}
                          onClick={() => void openUserDetailModal(u, 'overview')}
                          className="cursor-pointer hover:bg-sky-50/50 dark:hover:bg-slate-800/60 transition-colors"
                        >
                          <td className="p-3">
                            <div className="flex items-center gap-2">
                              <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-sky-900/60 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                                {(u.fullName || u.email || 'U').slice(0, 2).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 dark:text-slate-100 hover:text-sky-700 dark:hover:text-sky-300 truncate">
                                  {u.fullName}
                                </div>
                                <div className="text-slate-500 truncate">{u.email}</div>
                                <div className="text-[11px] text-slate-400 truncate">
                                  {[u.companyName || u.jobTitle, u.city, u.country].filter(Boolean).join(' · ') || 'Profil standard'}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="p-3">
                            <span
                              className={`inline-block px-2 py-0.5 rounded font-semibold ${
                                (u.planTier || 'free') === 'free'
                                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                                  : 'bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-200'
                              }`}
                            >
                              {u.planName || u.planTier || 'Découverte'}
                            </span>
                            <div className="mt-1 font-medium truncate max-w-[170px]">{u.primaryOrgName || 'Aucune'}</div>
                            <div className="text-[11px] text-slate-500">{u.organizationsCount} espace(s)</div>
                          </td>
                          <td className="p-3">
                            <div className="font-semibold">
                              {u.activeAgentsCount}/{u.agentsCount} agent(s) · {u.missionsCount} mission(s)
                            </div>
                            <div className="mt-1 flex flex-wrap gap-1 max-w-[200px]">
                              {(u.modelsUsed || []).slice(0, 2).map((m) => (
                                <span
                                  key={m}
                                  className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-mono truncate max-w-[130px]"
                                >
                                  {m}
                                </span>
                              ))}
                              {(u.modelsUsed || []).length > 2 && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-500">
                                  +{u.modelsUsed.length - 2}
                                </span>
                              )}
                              {(!u.modelsUsed || u.modelsUsed.length === 0) && (
                                <span className="text-[11px] text-slate-400">Aucun modèle consommé</span>
                              )}
                            </div>
                          </td>
                          <td className="p-3">
                            <div className="font-semibold text-slate-800 dark:text-slate-200">
                              {u.seniorityLabel || `${u.seniorityDays ?? 0} j`}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Inscrit le {new Date(u.createdAt).toLocaleDateString('fr-FR')}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {u.lastSignInAt
                                ? `Vu le ${new Date(u.lastSignInAt).toLocaleDateString('fr-FR')}`
                                : 'Connexion non tracée'}
                            </div>
                          </td>
                          <td className="p-3 font-mono">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{u.walletCredits} cr.</div>
                            <div className="text-[11px] text-slate-500">-{u.totalCreditsSpent ?? 0} cr. utilisés</div>
                          </td>
                          <td className="p-3">
                            <div className="flex flex-wrap gap-1">
                              {u.isPlatformAdmin && (
                                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">Admin</span>
                              )}
                              {u.isSuspended ? (
                                <span className="px-2 py-0.5 rounded bg-red-100 text-red-700 font-semibold">Suspendu</span>
                              ) : (
                                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 font-semibold">Actif</span>
                              )}
                              {u.twoFactorEnabled && (
                                <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 font-semibold">2FA</span>
                              )}
                              {u.authProvider && (
                                <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase text-[10px]">
                                  {u.authProvider}
                                </span>
                              )}
                            </div>
                          </td>
                          <td
                            className="p-3 text-right space-x-1 whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => void openUserDetailModal(u, 'overview')}
                              className="px-2 py-1 rounded bg-sky-700 hover:bg-sky-800 text-white font-semibold inline-flex items-center gap-1"
                              title="Ouvrir la fiche complète"
                            >
                              <Eye className="w-3 h-3" /> Fiche
                            </button>
                            <button
                              type="button"
                              onClick={() => void openUserDetailModal(u, 'edit')}
                              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                              title="Édition complète"
                            >
                              <Pencil className="w-3 h-3" /> Éditer
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleToggleUserAdmin(u)}
                              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              {u.isPlatformAdmin ? 'Retirer Admin' : 'Admin'}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleToggleUserSuspend(u)}
                              className="px-2 py-1 rounded border border-amber-300 text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                            >
                              {u.isSuspended ? 'Réactiver' : 'Suspendre'}
                            </button>
                            {u.twoFactorEnabled && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleResetUser2fa(u)}
                                className="px-2 py-1 rounded border border-indigo-200 text-indigo-700 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                              >
                                Reset 2FA
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDeleteUser(u)}
                              className="px-2 py-1 rounded border border-red-200 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center"
                              title="Supprimer ce compte"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. TEAMS & ORGANIZATIONS */}
          {section === 'teams_orgs' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl font-bold">Toutes les Équipes & Entreprises ({teams.length})</h1>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Modifiez directement le forfait, le quota d’agents supplémentaires et le solde de crédits de n’importe quelle organisation.
                  </p>
                </div>
                <input
                  type="text"
                  value={teamSearch}
                  onChange={(e) => setTeamSearch(e.target.value)}
                  placeholder="Filtrer entreprise ou propriétaire..."
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 w-64"
                />
              </div>

              <div className="space-y-3">
                {filteredTeams.map((org) => (
                  <div key={org.id} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
                    <div className="space-y-1">
                      <div className="font-display font-bold text-sm">{org.name} <span className="font-normal text-slate-500">({org.country} · {org.sector})</span></div>
                      <div className="text-slate-500">
                        Propriétaire : {org.ownerEmail || org.ownerUserId} · {org.membersCount} membre(s) · {org.activeAgentsCount}/{org.agentsCount} agents IA · Solde : <strong>{(org.walletMonthlyCredits + org.walletPurchasedCredits).toFixed(1)} cr.</strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={org.planTier}
                        onChange={(e) => handleUpdateOrgAdmin(org.id, { planTier: e.target.value })}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium"
                      >
                        {plans.map((pl) => (
                          <option key={pl.id} value={pl.id}>{pl.name} ({pl.maxAgents} ag.)</option>
                        ))}
                      </select>

                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          placeholder={`Slots (${org.extraAgentSlots})`}
                          value={slotsByOrg[org.id] ?? ''}
                          onChange={(e) => setSlotsByOrg((p) => ({ ...p, [org.id]: e.target.value }))}
                          className="w-24 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                        <button
                          type="button"
                          onClick={() => handleUpdateOrgAdmin(org.id, { extraAgentSlots: Number(slotsByOrg[org.id] ?? org.extraAgentSlots) })}
                          className="px-2.5 py-1.5 rounded bg-slate-800 text-white"
                        >
                          Slots
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          placeholder="+/- Crédits"
                          value={creditDeltaByOrg[org.id] ?? ''}
                          onChange={(e) => setCreditDeltaByOrg((p) => ({ ...p, [org.id]: e.target.value }))}
                          className="w-24 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                        <button
                          type="button"
                          disabled={!creditDeltaByOrg[org.id]}
                          onClick={() => handleUpdateOrgAdmin(org.id, { creditDelta: Number(creditDeltaByOrg[org.id]) })}
                          className="px-2.5 py-1.5 rounded bg-emerald-700 text-white disabled:opacity-40"
                        >
                          Créditer
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5. BILLING, TAXES, INVOICES & GATEWAYS */}
          {section === 'billing_taxes' && (
            <div className="space-y-6">
              <h1 className="font-display text-2xl font-bold">Factures, Taxes (TVA), Paiements & Passerelles</h1>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {billingIssuer && (
                  <form onSubmit={handleSaveIssuer} className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                    <h2 className="text-sm font-bold">Identité Facturier & Numérotation</h2>
                    <input type="text" value={billingIssuer.companyName} onChange={(e) => setBillingIssuer({ ...billingIssuer, companyName: e.target.value })} placeholder="Raison sociale" className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <div className="grid grid-cols-2 gap-2">
                      <input type="text" value={billingIssuer.taxId} onChange={(e) => setBillingIssuer({ ...billingIssuer, taxId: e.target.value })} placeholder="IFU / N° TVA" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                      <input type="email" value={billingIssuer.email} onChange={(e) => setBillingIssuer({ ...billingIssuer, email: e.target.value })} placeholder="Email facturation" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                      <input type="text" value={billingIssuer.invoicePrefix} onChange={(e) => setBillingIssuer({ ...billingIssuer, invoicePrefix: e.target.value })} placeholder="Préfixe (INV-)" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                      <input type="number" value={billingIssuer.nextInvoiceNumber} onChange={(e) => setBillingIssuer({ ...billingIssuer, nextInvoiceNumber: Number(e.target.value) })} placeholder="Prochain N°" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    </div>
                    <input type="text" value={billingIssuer.legalFooter} onChange={(e) => setBillingIssuer({ ...billingIssuer, legalFooter: e.target.value })} placeholder="Pied de page légal" className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-sky-700 text-white font-semibold">Enregistrer émetteur</button>
                  </form>
                )}

                <form onSubmit={handleSaveGateways} className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                  <h2 className="text-sm font-bold">Passerelles de Paiement & Trésorerie</h2>
                  <div className="grid grid-cols-2 gap-2">
                    <input type="text" value={gatewayOverrides.feexpayShopId || ''} onChange={(e) => setGatewayOverrides({ ...gatewayOverrides, feexpayShopId: e.target.value })} placeholder="FeexPay Shop ID" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <input type="password" value={feexpaySecretInput} onChange={(e) => setFeexpaySecretInput(e.target.value)} placeholder="FeexPay API Key (nouvelle)" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <input type="text" value={gatewayOverrides.bankAccountHolder || ''} onChange={(e) => setGatewayOverrides({ ...gatewayOverrides, bankAccountHolder: e.target.value })} placeholder="Titulaire IBAN" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <input type="text" value={gatewayOverrides.bankIban || ''} onChange={(e) => setGatewayOverrides({ ...gatewayOverrides, bankIban: e.target.value })} placeholder="IBAN Virement" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <input type="text" value={gatewayOverrides.cryptoNetwork || ''} onChange={(e) => setGatewayOverrides({ ...gatewayOverrides, cryptoNetwork: e.target.value })} placeholder="Réseau Crypto (ex: Polygon USDC)" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <input type="text" value={gatewayOverrides.cryptoAddress || ''} onChange={(e) => setGatewayOverrides({ ...gatewayOverrides, cryptoAddress: e.target.value })} placeholder="Adresse Wallet Trésorerie" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  </div>
                  <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-emerald-700 text-white font-semibold">Sauvegarder passerelles</button>
                </form>
              </div>

              {/* Taxes / VAT Rules */}
              <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold">Règles de Taxes & TVA par Pays ({taxRules.length})</h2>
                  <button
                    type="button"
                    onClick={() => setEditingTax({ countryCode: '', countryName: '', taxName: 'TVA', ratePercent: 18, appliesToIndividuals: true, appliesToBusinesses: true, isActive: true })}
                    className="px-3 py-1.5 rounded-lg bg-sky-700 text-white font-semibold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Ajouter une taxe
                  </button>
                </div>

                {editingTax && (
                  <form onSubmit={handleSaveTaxRule} className="p-3 rounded-lg border border-sky-400/50 bg-sky-50/40 dark:bg-sky-950/20 grid grid-cols-1 sm:grid-cols-5 gap-2">
                    <input type="text" required placeholder="Code pays (FR, BJ...)" value={editingTax.countryCode || ''} onChange={(e) => setEditingTax({ ...editingTax, countryCode: e.target.value })} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <input type="text" placeholder="Nom du pays" value={editingTax.countryName || ''} onChange={(e) => setEditingTax({ ...editingTax, countryName: e.target.value })} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <input type="text" required placeholder="Nom taxe (TVA...)" value={editingTax.taxName || ''} onChange={(e) => setEditingTax({ ...editingTax, taxName: e.target.value })} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <input type="number" step="0.1" placeholder="Taux %" value={editingTax.ratePercent ?? 0} onChange={(e) => setEditingTax({ ...editingTax, ratePercent: Number(e.target.value) })} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <div className="flex gap-1.5">
                      <button type="submit" className="px-3 py-1.5 rounded bg-sky-700 text-white font-semibold">Valider</button>
                      <button type="button" onClick={() => setEditingTax(null)} className="px-2 py-1.5 rounded border border-slate-300">Annuler</button>
                    </div>
                  </form>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {taxRules.map((tx) => (
                    <div key={tx.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
                      <div className="flex items-center justify-between font-semibold">
                        <span>{tx.countryCode} · {tx.countryName}</span>
                        <span className="font-mono text-sky-700 dark:text-sky-400">{tx.ratePercent}%</span>
                      </div>
                      <div className="text-slate-500">{tx.taxName}</div>
                      <div className="flex gap-2 pt-1">
                        <button type="button" onClick={() => setEditingTax(tx)} className="text-sky-700 hover:underline">Éditer</button>
                        <button type="button" onClick={() => handleDeleteTaxRule(tx.id)} className="text-red-600 hover:underline">Supprimer</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Invoices + Manual Invoice Generator */}
              <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
                <h2 className="text-sm font-bold">Factures, Avoirs & Ordres de Paiement</h2>
                <form onSubmit={handleCreateInvoice} className="grid grid-cols-1 sm:grid-cols-6 gap-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <select value={newInvoiceDraft.targetOrganizationId} onChange={(e) => setNewInvoiceDraft({ ...newInvoiceDraft, targetOrganizationId: e.target.value })} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                    {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                  <select value={newInvoiceDraft.type} onChange={(e) => setNewInvoiceDraft({ ...newInvoiceDraft, type: e.target.value as 'invoice' | 'credit_note' })} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                    <option value="invoice">Facture</option>
                    <option value="credit_note">Avoir / Remboursement</option>
                  </select>
                  <input type="text" value={newInvoiceDraft.description} onChange={(e) => setNewInvoiceDraft({ ...newInvoiceDraft, description: e.target.value })} placeholder="Objet" className="sm:col-span-2 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                  <input type="number" value={newInvoiceDraft.subtotal} onChange={(e) => setNewInvoiceDraft({ ...newInvoiceDraft, subtotal: Number(e.target.value) })} placeholder="Montant HT" className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                  <button type="submit" disabled={busy} className="px-3 py-1.5 rounded bg-sky-700 text-white font-semibold">Émettre</button>
                </form>

                {allPaymentOrders.filter((o) => o.status !== 'confirmed').length > 0 && (
                  <div className="space-y-2">
                    <h3 className="font-semibold text-amber-700">Paiements à vérifier ({allPaymentOrders.filter((o) => o.status !== 'confirmed').length})</h3>
                    {allPaymentOrders.filter((o) => o.status !== 'confirmed').map((o) => (
                      <div key={o.id} className="p-3 rounded-lg border border-amber-200 dark:border-amber-900/50 flex items-center justify-between">
                        <div>
                          <div className="font-semibold font-mono">{o.referenceCode} · {o.amount} {o.currency} (+{o.creditsToGrant} cr.)</div>
                          <div className="text-slate-500">{o.rail} · {o.status} · {o.statusNotes}</div>
                        </div>
                        <button type="button" disabled={busy || o.status === 'pending_gateway_setup'} onClick={() => handleConfirmOrder(o)} className="px-3 py-1.5 rounded bg-emerald-700 text-white font-semibold disabled:opacity-40">
                          Valider & Facturer
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  {invoices.length === 0 ? (
                    <p className="text-slate-500">Aucune facture émise pour l’instant.</p>
                  ) : (
                    invoices.map((inv) => (
                      <div key={inv.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold font-mono">{inv.invoiceNumber} · {inv.organizationName} · {inv.totalAmount} {inv.currency} TTC</div>
                          <div className="text-slate-500">
                            {inv.description} (HT {inv.subtotal} + TVA {inv.taxRatePercent}%) · Statut : <strong>{inv.status}</strong>
                            {inv.duplicateEmailedAt && (
                              <span className="ml-2 text-emerald-700 dark:text-emerald-400">
                                · Duplicata envoyé le {new Date(inv.duplicateEmailedAt).toLocaleDateString('fr-FR')}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button type="button" onClick={() => void handleDownloadInvoicePdf(inv)} className="px-2.5 py-1 rounded border border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300 inline-flex items-center gap-1 font-medium">
                            <FileText className="w-3.5 h-3.5" /> PDF Scellé
                          </button>
                          <button type="button" onClick={() => handleDownloadInvoiceText(inv)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1">
                            <Printer className="w-3.5 h-3.5" /> Reçu HTML
                          </button>
                          <button type="button" disabled={busy} onClick={() => void handleSendInvoiceDuplicate(inv)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1">
                            <Mail className="w-3.5 h-3.5" /> Duplicata Email
                          </button>
                          {inv.status !== 'paid' && (
                            <button type="button" onClick={() => handleUpdateInvoiceStatus(inv.id, 'paid')} className="px-2.5 py-1 rounded bg-emerald-700 text-white">Marquer payée</button>
                          )}
                          {inv.status === 'paid' && (
                            <button type="button" onClick={() => handleUpdateInvoiceStatus(inv.id, 'refunded')} className="px-2.5 py-1 rounded border border-red-300 text-red-600">Rembourser</button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 6. EXTENSIONS & SOFTWARE */}
          {section === 'extensions_software' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl font-bold">Extensions Plateformes & Logiciels Gérés</h1>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Ajoutez ou personnalisez des extensions (CMS, API, Réseaux) et des logiciels contrôlés par les agents.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingExt({
                        provider: '',
                        category: 'website_app',
                        label: '',
                        shortDesc: '',
                        defaultUrlPlaceholder: 'https://api.service.com/v1',
                        usernameLabel: 'Identifiant',
                        secretLabel: 'Clé API / Token',
                        isActive: true,
                      });
                      setExtStepsText('Générez votre clé API.\nCollez l’URL HTTPS et le jeton.');
                    }}
                    className="px-3.5 py-2 rounded-lg bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> Ajouter une extension
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingSw({
                        id: '',
                        name: '',
                        category: 'Productivité',
                        platforms: ['windows', 'macos', 'web'],
                        preferredLayer: 'native_api',
                        fallbackLayer: 'extension',
                        nativeProtocol: 'REST API / Plugin',
                        defaultRiskClass: 'B',
                        isActive: true,
                      })
                    }
                    className="px-3.5 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> Ajouter un logiciel
                  </button>
                </div>
              </div>

              {editingExt && (
                <form onSubmit={handleSaveExtension} className="p-5 rounded-xl bg-white dark:bg-slate-900 border-2 border-sky-500/50 space-y-3 text-xs">
                  <div className="flex justify-between font-bold text-sm">
                    <span>{editingExt.id ? `Éditer extension « ${editingExt.label} »` : 'Nouvelle extension'}</span>
                    <button type="button" onClick={() => setEditingExt(null)} className="text-xs text-slate-500">Annuler</button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input type="text" required placeholder="Clé technique (ex: odoo_erp)" value={editingExt.provider || ''} onChange={(e) => setEditingExt({ ...editingExt, provider: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <input type="text" required placeholder="Nom public (ex: Odoo ERP)" value={editingExt.label || ''} onChange={(e) => setEditingExt({ ...editingExt, label: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <select value={editingExt.category || 'website_app'} onChange={(e) => setEditingExt({ ...editingExt, category: e.target.value as any })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                      <option value="social">Réseaux Sociaux</option>
                      <option value="messaging">Messagerie</option>
                      <option value="website_app">Sites, Apps & E-commerce</option>
                      <option value="productivity">Bureautique & ERP</option>
                      <option value="data_bi">Analyse DATA & BI</option>
                      <option value="cybersecurity">Cybersécurité & SOC</option>
                      <option value="gps_tracking">Tracking & GPS Flotte</option>
                    </select>
                  </div>
                  <input type="text" placeholder="Description courte" value={editingExt.shortDesc || ''} onChange={(e) => setEditingExt({ ...editingExt, shortDesc: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input type="text" placeholder="Placeholder URL" value={editingExt.defaultUrlPlaceholder || ''} onChange={(e) => setEditingExt({ ...editingExt, defaultUrlPlaceholder: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <input type="text" placeholder="Libellé identifiant" value={editingExt.usernameLabel || ''} onChange={(e) => setEditingExt({ ...editingExt, usernameLabel: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <input type="text" placeholder="Libellé secret" value={editingExt.secretLabel || ''} onChange={(e) => setEditingExt({ ...editingExt, secretLabel: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  </div>
                  <textarea rows={2} value={extStepsText} onChange={(e) => setExtStepsText(e.target.value)} placeholder="Étapes d'installation (1 par ligne)" className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-sky-700 text-white font-semibold">Enregistrer l’extension</button>
                </form>
              )}

              {editingSw && (
                <form onSubmit={handleSaveSoftware} className="p-5 rounded-xl bg-white dark:bg-slate-900 border-2 border-amber-500/50 space-y-3 text-xs">
                  <div className="flex justify-between font-bold text-sm">
                    <span>{editingSw.id ? `Éditer logiciel « ${editingSw.name} »` : 'Nouveau logiciel contrôlé'}</span>
                    <button type="button" onClick={() => setEditingSw(null)} className="text-xs text-slate-500">Annuler</button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <input type="text" required placeholder="Nom (ex: AutoCAD)" value={editingSw.name || ''} onChange={(e) => setEditingSw({ ...editingSw, name: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <input type="text" required placeholder="Catégorie (ex: Ingénierie BTP)" value={editingSw.category || ''} onChange={(e) => setEditingSw({ ...editingSw, category: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <input type="text" placeholder="Protocole natif" value={editingSw.nativeProtocol || ''} onChange={(e) => setEditingSw({ ...editingSw, nativeProtocol: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <select value={editingSw.defaultRiskClass || 'B'} onChange={(e) => setEditingSw({ ...editingSw, defaultRiskClass: e.target.value as RiskClass })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                      {(['A', 'B', 'C', 'D', 'E'] as RiskClass[]).map((r) => <option key={r} value={r}>Risque Classe {r}</option>)}
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {(['windows', 'macos', 'linux', 'web', 'android', 'ios'] as RuntimePlatform[]).map((pl) => (
                      <label key={pl} className="inline-flex items-center gap-1 capitalize">
                        <input
                          type="checkbox"
                          checked={(editingSw.platforms || []).includes(pl)}
                          onChange={(e) => {
                            const cur = new Set(editingSw.platforms || []);
                            if (e.target.checked) cur.add(pl);
                            else cur.delete(pl);
                            setEditingSw({ ...editingSw, platforms: Array.from(cur) });
                          }}
                        />
                        {pl}
                      </label>
                    ))}
                  </div>
                  <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-amber-600 text-white font-semibold">Enregistrer le logiciel</button>
                </form>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
                <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                  <h2 className="text-sm font-bold">Extensions & Connecteurs ({extensions.length})</h2>
                  <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
                    {extensions.map((ext) => (
                      <div key={ext.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold">{ext.label} <span className="font-mono text-[10px] text-slate-400">({ext.provider})</span></div>
                          <div className="text-slate-500 truncate">{ext.shortDesc}</div>
                        </div>
                        <div className="flex gap-1.5 shrink-0">
                          <button type="button" onClick={() => { setEditingExt(ext); setExtStepsText((ext.setupSteps || []).join('\n')); }} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Éditer</button>
                          <button type="button" onClick={async () => { await apiFetch(`/api/admin/super/extensions/${encodeURIComponent(ext.id)}/duplicate`, { method: 'POST', body: JSON.stringify({ organizationId }), confirmTitle: 'Dupliquer extension', confirmDescription: `Copier ${ext.label}`, successMessage: 'Extension dupliquée.' }); await loadCatalog(); }} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Copier</button>
                          <button type="button" onClick={async () => { await apiFetch(`/api/admin/super/extensions/${encodeURIComponent(ext.id)}?organizationId=${encodeURIComponent(organizationId)}`, { method: 'DELETE', confirmTitle: 'Supprimer extension', confirmDescription: `Retirer ${ext.label}`, successMessage: 'Extension supprimée.' }); await loadCatalog(); }} className="px-2 py-1 rounded border border-red-200 text-red-600">Suppr.</button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                  <h2 className="text-sm font-bold">Logiciels Multi-OS ({softwareList.length})</h2>
                  <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
                    {softwareList.map((sw) => (
                      <div key={sw.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold">{sw.name} · <span className="text-slate-500">{sw.category}</span></div>
                          <div className="text-slate-500 font-mono text-[10px]">{sw.nativeProtocol} · Risque {sw.defaultRiskClass} · {sw.platforms.join(', ')}</div>
                        </div>
                        <div className="flex gap-1.5 shrink-0">
                          <button type="button" onClick={() => setEditingSw(sw)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Éditer</button>
                          <button type="button" onClick={async () => { await apiFetch(`/api/admin/super/software/${encodeURIComponent(sw.id)}/duplicate`, { method: 'POST', body: JSON.stringify({ organizationId }), confirmTitle: 'Dupliquer logiciel', confirmDescription: `Copier ${sw.name}`, successMessage: 'Logiciel dupliqué.' }); await loadCatalog(); }} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Copier</button>
                          <button type="button" onClick={async () => { await apiFetch(`/api/admin/super/software/${encodeURIComponent(sw.id)}?organizationId=${encodeURIComponent(organizationId)}`, { method: 'DELETE', confirmTitle: 'Supprimer logiciel', confirmDescription: `Retirer ${sw.name}`, successMessage: 'Logiciel supprimé.' }); await loadCatalog(); }} className="px-2 py-1 rounded border border-red-200 text-red-600">Suppr.</button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 7. SUPPORT, TICKETS, CONTACTS & HELP CENTER */}
          {section === 'support_help' && (
            <AdminSupportHelpCenter
              organizationId={organizationId}
              allTickets={allTickets}
              contactMessages={contactMessages}
              helpArticles={helpArticles}
              initialSelectedTicketId={initialSupportTicketId}
              onReloadSupport={loadSupport}
              onReloadOverview={loadOverview}
              onOptimisticTicketsChange={setAllTickets}
              onNotify={setNotice}
              onError={setError}
            />
          )}

          {/* 8. AI MODELS & 3D AVATARS */}
          {section === 'ai_avatars' && (
            <div className="space-y-6">
              <AdminAiCatalogPanel
                organizationId={organizationId}
                currency={currency}
                language={language}
                onRefreshWorkspace={onRefreshWorkspace}
              />

              <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-sm">Studio Avatars 3D Uniques (Admin · 0 crédit utilisateur)</div>
                  <span className="font-mono">{avatar3dStats.generatedCount} / {avatar3dStats.totalCount} générés</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <select value={avatarContinent} onChange={(e) => setAvatarContinent(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="ALL">Tous continents (540)</option>
                    <option value="Afrique">Afrique</option>
                    <option value="Europe">Europe</option>
                    <option value="Amériques">Amériques</option>
                    <option value="Asie">Asie</option>
                    <option value="Océanie">Océanie</option>
                  </select>
                  <select value={avatarBatchCount} onChange={(e) => setAvatarBatchCount(Number(e.target.value))} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value={3}>3 portraits par lot</option>
                    <option value={5}>5 portraits par lot</option>
                  </select>
                  <button type="button" disabled={generating3dBatch} onClick={handleGenerate3dAvatarsBatch} className="px-4 py-2 rounded-lg bg-sky-700 text-white font-semibold inline-flex items-center gap-2">
                    {generating3dBatch ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    Générer un lot 3D réaliste
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 9. SECURITY, OAUTH & DEMOS */}
          {section === 'security_oauth' && (
            <AdminSecurityConsole
              organizationId={organizationId}
              onRefreshWorkspace={onRefreshWorkspace}
            />
          )}

          {/* 10. SITE SETTINGS, SEO WAR ROOM & MODERATION */}
          {section === 'site_seo_mod' && (
            <div className="space-y-6">
              <div className="flex flex-wrap gap-2 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 w-fit text-xs font-semibold">
                <button type="button" onClick={() => setSiteSeoSubTab('site')} className={`px-3.5 py-2 rounded-lg ${siteSeoSubTab === 'site' ? 'bg-white dark:bg-slate-900 shadow-xs' : 'text-slate-600 dark:text-slate-300'}`}>Identité Site & Pages</button>
                <button type="button" onClick={() => setSiteSeoSubTab('warroom')} className={`px-3.5 py-2 rounded-lg ${siteSeoSubTab === 'warroom' ? 'bg-white dark:bg-slate-900 shadow-xs' : 'text-slate-600 dark:text-slate-300'}`}>Genuis SEO War Room</button>
                <button type="button" onClick={() => setSiteSeoSubTab('moderation')} className={`px-3.5 py-2 rounded-lg ${siteSeoSubTab === 'moderation' ? 'bg-white dark:bg-slate-900 shadow-xs' : 'text-slate-600 dark:text-slate-300'}`}>Modération Communauté ({pendingResources.length})</button>
              </div>

              {siteSeoSubTab === 'site' && (
                <AdminSiteSettingsView
                  organizationId={organizationId}
                  initialTab={targetSiteSettingsTab}
                  onJumpToWarRoom={() => setSiteSeoSubTab('warroom')}
                  onSiteSettingsSaved={onSiteContentChanged}
                />
              )}

              {siteSeoSubTab === 'warroom' && (
                <GenuisSeoWarRoomView
                  organizationId={organizationId}
                  onOpenSettingsTab={(tab) => {
                    setTargetSiteSettingsTab(tab);
                    setSiteSeoSubTab('site');
                  }}
                  onOpenLocalPagePreview={onOpenLocalPagePreview}
                  onSiteContentChanged={onSiteContentChanged}
                />
              )}

              {siteSeoSubTab === 'moderation' && (
                <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                  <h2 className="text-sm font-bold">Ressources Partagées en Attente de Modération ({pendingResources.length})</h2>
                  {pendingResources.length === 0 ? (
                    <p className="text-slate-500">Aucune ressource communautaire en attente.</p>
                  ) : (
                    pendingResources.map((r) => (
                      <div key={r.id} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="font-semibold">{r.title} · {r.domain}</div>
                        <p className="text-slate-500">{r.description}</p>
                        <div className="flex gap-2">
                          <button type="button" onClick={async () => { await apiFetch(`/api/admin/super/moderation/${encodeURIComponent(r.id)}`, { method: 'POST', body: JSON.stringify({ organizationId, targetOrganizationId: r.sourceOrganizationId, decision: 'approved' }), confirmTitle: 'Approuver cette ressource', confirmDescription: `Publier « ${r.title} » dans le réseau partagé.`, successMessage: 'Ressource approuvée.' }); await loadOverview(); }} className="px-3 py-1 rounded bg-emerald-700 text-white">Approuver</button>
                          <button type="button" onClick={async () => { await apiFetch(`/api/admin/super/moderation/${encodeURIComponent(r.id)}`, { method: 'POST', body: JSON.stringify({ organizationId, targetOrganizationId: r.sourceOrganizationId, decision: 'rejected' }), confirmTitle: 'Refuser cette ressource', confirmDescription: `Rejeter « ${r.title} ».`, successMessage: 'Ressource refusée.' }); await loadOverview(); }} className="px-3 py-1 rounded border border-red-200 text-red-600">Refuser</button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {/* 10b. GLOBAL ADMIN RAG (PALIER 1) */}
          {section === 'global_rag' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl font-bold">
                    RAG Général Plateforme · Palier 1 (Entraînement Maître)
                  </h1>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Définissez ici le socle universel de conformité, posture loyale et sécurité injecté dans tous les agents avant les clauses privées des clients (Palier 2 & 3).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setEditingGlobalRag({
                      title: '',
                      domain: 'Tous secteurs',
                      content: '',
                      priority: 1,
                      isActive: true,
                    })
                  }
                  className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> Ajouter une règle socle
                </button>
              </div>

              <div className="p-4 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <strong>Architecture Hiérarchique en 3 Paliers :</strong> Le <strong>Palier 1 (Admin)</strong> fixe les invariants déontologiques, la matrice A–E et les standards omnicanaux ; le <strong>Palier 2 (Patron / Entreprise)</strong> impose les clauses, tarifs et chartes privées ; le <strong>Palier 3 (Agent)</strong> mémorise ses livrables d’excellence. Toute modification ici invalide automatiquement les caches obsolètes.
              </div>

              {editingGlobalRag && (
                <form
                  onSubmit={handleSaveGlobalRagRule}
                  className="p-5 rounded-xl bg-white dark:bg-slate-900 border-2 border-sky-500/50 space-y-3 text-xs"
                >
                  <div className="flex items-center justify-between font-bold text-sm">
                    <span>
                      {editingGlobalRag.id ? `Modifier : ${editingGlobalRag.title}` : 'Nouvelle règle socle Palier 1'}
                    </span>
                    <button type="button" onClick={() => setEditingGlobalRag(null)} className="text-slate-500">
                      Annuler
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      placeholder="Titre (ex. : Protocole Réponse WhatsApp)"
                      value={editingGlobalRag.title || ''}
                      onChange={(e) => setEditingGlobalRag({ ...editingGlobalRag, title: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <input
                      type="text"
                      placeholder="Secteur / Domaine (ex. : Tous secteurs, Santé...)"
                      value={editingGlobalRag.domain || ''}
                      onChange={(e) => setEditingGlobalRag({ ...editingGlobalRag, domain: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <select
                      value={editingGlobalRag.priority || 1}
                      onChange={(e) =>
                        setEditingGlobalRag({
                          ...editingGlobalRag,
                          priority: Number(e.target.value) as 1 | 2 | 3,
                        })
                      }
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value={1}>Priorité 1 · Critique</option>
                      <option value={2}>Priorité 2 · Standard</option>
                      <option value={3}>Priorité 3 · Complément</option>
                    </select>
                  </div>
                  <textarea
                    rows={3}
                    required
                    placeholder="Directive claire appliquée par tous les agents..."
                    value={editingGlobalRag.content || ''}
                    onChange={(e) => setEditingGlobalRag({ ...editingGlobalRag, content: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold inline-flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" /> Enregistrer & propager
                  </button>
                </form>
              )}

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-slate-500">Filtrer par domaine :</span>
                {['ALL', ...Array.from(new Set(globalRagRules.map((r) => r.domain)))].map((dom) => (
                  <button
                    key={dom}
                    type="button"
                    onClick={() => setGlobalRagDomainFilter(dom)}
                    className={`px-3 py-1.5 rounded-lg border font-medium transition-colors ${
                      globalRagDomainFilter === dom
                        ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-200'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {dom === 'ALL' ? `Tous (${globalRagRules.length})` : dom}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {globalRagRules
                  .filter((r) => globalRagDomainFilter === 'ALL' || r.domain === globalRagDomainFilter)
                  .map((rule) => (
                    <div
                      key={rule.id}
                      className={`p-4 rounded-xl border bg-white dark:bg-slate-900 space-y-2.5 ${
                        rule.isActive
                          ? 'border-slate-200 dark:border-slate-800'
                          : 'border-slate-200/60 dark:border-slate-800/50 opacity-65'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-sm text-slate-900 dark:text-slate-100">{rule.title}</div>
                          <div className="text-[11px] font-mono-tabular text-sky-700 dark:text-sky-400">
                            {rule.domain} · Priorité {rule.priority} · {rule.isActive ? 'Actif' : 'Suspendu'}
                          </div>
                        </div>
                        <div className="flex gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setEditingGlobalRag(rule)}
                            className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            Éditer
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleToggleGlobalRagRule(rule)}
                            className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            {rule.isActive ? 'Désactiver' : 'Activer'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeleteGlobalRagRule(rule)}
                            className="px-2.5 py-1 rounded border border-red-200 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                          >
                            Suppr.
                          </button>
                        </div>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{rule.content}</p>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* 11. DATABASE & SQL */}
          {section === 'database_sync' && (
            <AdminDatabaseView
              organizationId={organizationId}
              onRefreshWorkspace={onRefreshWorkspace}
            />
          )}
        </main>
      </div>

      {/* MODAL FICHE UTILISATEUR COMPLÈTE & ÉDITION */}
      {(userDetailLoading || selectedUserDetail) && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          onClick={() => {
            if (!userDetailLoading) {
              setSelectedUserDetail(null);
              setUserEditDraft(null);
            }
          }}
        >
          <div
            className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {userDetailLoading && !selectedUserDetail ? (
              <div className="p-12 flex flex-col items-center justify-center gap-3 text-slate-500">
                <Loader2 className="w-7 h-7 animate-spin text-sky-600" />
                <div className="text-sm font-medium">Chargement de la fiche utilisateur complète...</div>
              </div>
            ) : (
              selectedUserDetail && (
                <>
                  {/* Modal Header */}
                  <div className="px-5 py-4 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-start justify-between gap-4 shrink-0">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-slate-900 dark:bg-sky-900 text-white font-display font-bold text-lg flex items-center justify-center shrink-0">
                        {(selectedUserDetail.user.fullName || selectedUserDetail.user.email || 'U')
                          .slice(0, 2)
                          .toUpperCase()}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                            {selectedUserDetail.user.fullName}
                          </h2>
                          {selectedUserDetail.user.isPlatformAdmin && (
                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[11px] font-bold">
                              Super-Admin
                            </span>
                          )}
                          {selectedUserDetail.user.isSuspended ? (
                            <span className="px-2 py-0.5 rounded bg-red-100 text-red-700 text-[11px] font-bold">
                              Suspendu
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[11px] font-bold">
                              Actif
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-200 text-[11px] font-semibold">
                            Forfait : {selectedUserDetail.user.planName}
                          </span>
                          {selectedUserDetail.user.twoFactorEnabled && (
                            <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[11px] font-semibold">
                              2FA ({selectedUserDetail.user.twoFactorMethod || 'totp'})
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="inline-flex items-center gap-1">
                            <Mail className="w-3.5 h-3.5" /> {selectedUserDetail.user.email}
                          </span>
                          {selectedUserDetail.user.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="w-3.5 h-3.5" /> {selectedUserDetail.user.phone}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <Globe2 className="w-3.5 h-3.5" />{' '}
                            {[selectedUserDetail.user.city, selectedUserDetail.user.country].filter(Boolean).join(', ') || 'FR'}
                          </span>
                          {(selectedUserDetail.user.companyName || selectedUserDetail.user.jobTitle) && (
                            <span className="inline-flex items-center gap-1">
                              <BriefcaseBusiness className="w-3.5 h-3.5" />{' '}
                              {[selectedUserDetail.user.jobTitle, selectedUserDetail.user.companyName]
                                .filter(Boolean)
                                .join(' @ ')}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-3">
                          <span>
                            Membre depuis le{' '}
                            <strong>{new Date(selectedUserDetail.user.createdAt).toLocaleDateString('fr-FR')}</strong> (
                            {selectedUserDetail.user.seniorityLabel})
                          </span>
                          <span>
                            Fournisseur auth :{' '}
                            <strong className="uppercase">{selectedUserDetail.user.authProvider || 'email'}</strong> ·{' '}
                            {selectedUserDetail.user.emailVerified ? 'E-mail vérifié' : 'E-mail non vérifié'}
                          </span>
                          <span>
                            Dernière connexion :{' '}
                            <strong>
                              {selectedUserDetail.user.lastSignInAt
                                ? new Date(selectedUserDetail.user.lastSignInAt).toLocaleString('fr-FR')
                                : 'Non enregistrée'}
                            </strong>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setUserDetailTab('edit')}
                        className="px-2.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Édition complète
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleUserAdmin(selectedUserDetail.user)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        {selectedUserDetail.user.isPlatformAdmin ? 'Retirer Admin' : 'Nommer Admin'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleUserSuspend(selectedUserDetail.user)}
                        className="px-2.5 py-1.5 rounded-lg border border-amber-300 text-amber-700 text-xs font-medium hover:bg-amber-50 dark:hover:bg-amber-950/40"
                      >
                        {selectedUserDetail.user.isSuspended ? 'Réactiver' : 'Suspendre'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDeleteUser(selectedUserDetail.user)}
                        className="px-2.5 py-1.5 rounded-lg border border-red-300 text-red-600 text-xs font-medium hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Supprimer
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedUserDetail(null);
                          setUserEditDraft(null);
                        }}
                        className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                        aria-label="Fermer la fiche utilisateur"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Modal Tabs */}
                  <div className="px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap gap-2 text-xs shrink-0">
                    {[
                      { id: 'overview', label: 'Aperçu & Fréquence de travail', icon: Activity },
                      {
                        id: 'plan_credits',
                        label: `Forfait, Orgs & Crédits (${selectedUserDetail.organizations.length})`,
                        icon: CreditCard,
                      },
                      {
                        id: 'agents',
                        label: `Agents IA & Horaires (${selectedUserDetail.agents.length})`,
                        icon: Bot,
                      },
                      {
                        id: 'models',
                        label: `Modèles IA & BYOM (${selectedUserDetail.modelsUsed.length})`,
                        icon: Cpu,
                      },
                      { id: 'edit', label: 'Édition Complète', icon: Pencil },
                    ].map((tb) => {
                      const TbIcon = tb.icon;
                      return (
                        <button
                          key={tb.id}
                          type="button"
                          onClick={() => setUserDetailTab(tb.id as any)}
                          className={`px-3 py-1.5 rounded-lg border font-medium inline-flex items-center gap-1.5 transition ${
                            userDetailTab === tb.id
                              ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-200 font-semibold'
                              : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <TbIcon className="w-3.5 h-3.5" />
                          {tb.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Modal Body */}
                  <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
                    {/* TAB 1: OVERVIEW & WORK FREQUENCY */}
                    {userDetailTab === 'overview' && (
                      <div className="space-y-5">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                            <div className="text-slate-500 inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-sky-600" /> Ancienneté
                            </div>
                            <div className="text-base font-display font-bold mt-1">
                              {selectedUserDetail.user.seniorityLabel}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Inscrit le {new Date(selectedUserDetail.user.createdAt).toLocaleDateString('fr-FR')}
                            </div>
                          </div>

                          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                            <div className="text-slate-500 inline-flex items-center gap-1">
                              <Activity className="w-3.5 h-3.5 text-emerald-600" /> Fréquence (30j)
                            </div>
                            <div className="text-base font-display font-bold mt-1">
                              {selectedUserDetail.workFrequency.activeDaysLast30d} jour(s) actif(s)
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {selectedUserDetail.workFrequency.avgMissionsPerWeek} missions/sem ·{' '}
                              {selectedUserDetail.workFrequency.avgDeskMessagesPerWeek} msg/sem
                            </div>
                          </div>

                          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                            <div className="text-slate-500 inline-flex items-center gap-1">
                              <Award className="w-3.5 h-3.5 text-amber-600" /> Volume de travail
                            </div>
                            <div className="text-base font-display font-bold mt-1">
                              {selectedUserDetail.workFrequency.totalMissions} missions
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {selectedUserDetail.workFrequency.completedMissions} terminées ·{' '}
                              {selectedUserDetail.workFrequency.totalDeskMessages} échanges Bureau IA
                            </div>
                          </div>

                          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                            <div className="text-slate-500 inline-flex items-center gap-1">
                              <Coins className="w-3.5 h-3.5 text-indigo-600" /> Crédits & Stockage
                            </div>
                            <div className="text-base font-display font-bold mt-1 font-mono">
                              {selectedUserDetail.user.walletCredits} cr. dispo
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {selectedUserDetail.workFrequency.storageAssetsCount} fichier(s) (
                              {(selectedUserDetail.workFrequency.storageBytes / (1024 * 1024)).toFixed(2)} Mo)
                            </div>
                          </div>
                        </div>

                        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
                          <div className="font-bold text-sm">Profil & Préférences enregistrées</div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-slate-600 dark:text-slate-300">
                            <div>
                              <span className="text-slate-400">Identifiant :</span>{' '}
                              <span className="font-mono">{selectedUserDetail.user.id}</span>
                            </div>
                            <div>
                              <span className="text-slate-400">Poste / Entreprise :</span>{' '}
                              {[selectedUserDetail.user.jobTitle, selectedUserDetail.user.companyName]
                                .filter(Boolean)
                                .join(' · ') || 'Non renseigné'}
                            </div>
                            <div>
                              <span className="text-slate-400">Dernière activité :</span>{' '}
                              {selectedUserDetail.workFrequency.lastActivityAt
                                ? new Date(selectedUserDetail.workFrequency.lastActivityAt).toLocaleString('fr-FR')
                                : 'Aucune activité récente'}
                            </div>
                          </div>
                          {selectedUserDetail.user.bio && (
                            <p className="text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 p-2.5 rounded-lg">
                              {selectedUserDetail.user.bio}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-2 pt-1">
                            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                              Alertes missions : {selectedUserDetail.user.notifyMissions ? 'Oui' : 'Non'}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                              Alertes sécurité : {selectedUserDetail.user.notifySecurity ? 'Oui' : 'Non'}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                              Alertes approbations : {selectedUserDetail.user.notifyApprovals ? 'Oui' : 'Non'}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                            <div className="font-bold text-sm">Dernières Missions ({selectedUserDetail.recentMissions.length})</div>
                            {selectedUserDetail.recentMissions.length === 0 ? (
                              <div className="text-slate-400">Aucune mission exécutée.</div>
                            ) : (
                              <div className="space-y-2">
                                {selectedUserDetail.recentMissions.map((m) => (
                                  <div
                                    key={m.id}
                                    className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <div className="font-semibold truncate">{m.title}</div>
                                      <div className="text-[11px] text-slate-500">
                                        {m.modelUsed || 'Modèle auto'} · {new Date(m.createdAt).toLocaleString('fr-FR')}
                                      </div>
                                    </div>
                                    <div className="text-right shrink-0">
                                      <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-semibold">
                                        {m.status}
                                      </span>
                                      <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                                        -{m.creditsSpent} cr.
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                            <div className="font-bold text-sm">Journal d’Audit Récent ({selectedUserDetail.recentAuditLogs.length})</div>
                            {selectedUserDetail.recentAuditLogs.length === 0 ? (
                              <div className="text-slate-400">Aucun événement d’audit.</div>
                            ) : (
                              <div className="space-y-1.5">
                                {selectedUserDetail.recentAuditLogs.map((al) => (
                                  <div
                                    key={al.id}
                                    className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                                        {al.action}
                                      </span>
                                      <span className="ml-2 text-[11px] text-slate-500">({al.actorType})</span>
                                    </div>
                                    <div className="text-[11px] text-slate-400 shrink-0">
                                      {new Date(al.createdAt).toLocaleString('fr-FR')}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* TAB 2: PLAN, ORGS & CREDITS */}
                    {userDetailTab === 'plan_credits' && (
                      <div className="space-y-5">
                        <div className="space-y-3">
                          <div className="font-bold text-sm">Espaces & Forfaits rattachés ({selectedUserDetail.organizations.length})</div>
                          {selectedUserDetail.organizations.length === 0 ? (
                            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500">
                              Aucune organisation rattachée.
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              {selectedUserDetail.organizations.map((org) => (
                                <div
                                  key={org.id}
                                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-1.5"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="font-bold text-sm">{org.name}</div>
                                    <span className="px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-900 text-sky-800 dark:text-sky-200 font-semibold">
                                      {org.planName}
                                    </span>
                                  </div>
                                  <div className="text-slate-500">
                                    Rôle : <strong>{org.role}</strong> · Secteur : {org.sector} · {org.country} ({org.currency})
                                  </div>
                                  <div className="text-slate-600 dark:text-slate-300 font-mono">
                                    Solde : <strong>{org.totalCredits} cr.</strong> ({org.monthlyCredits} mensuels + {org.purchasedCredits} achetés)
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {org.agentsCount} agent(s) · +{org.extraAgentSlots} slot(s) extra · Créée le{' '}
                                    {new Date(org.createdAt).toLocaleDateString('fr-FR')}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                            <div className="font-bold text-sm">Mouvements de Crédits ({selectedUserDetail.recentCreditLedger.length})</div>
                            {selectedUserDetail.recentCreditLedger.length === 0 ? (
                              <div className="text-slate-400">Aucun mouvement de crédits.</div>
                            ) : (
                              <div className="space-y-1.5">
                                {selectedUserDetail.recentCreditLedger.map((l) => (
                                  <div
                                    key={l.id}
                                    className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <div className="font-medium truncate">{l.description || l.resourceType}</div>
                                      <div className="text-[11px] text-slate-400">
                                        {new Date(l.createdAt).toLocaleString('fr-FR')}
                                      </div>
                                    </div>
                                    <span
                                      className={`font-mono font-bold shrink-0 ${
                                        l.deltaCredits >= 0 ? 'text-emerald-600' : 'text-rose-600'
                                      }`}
                                    >
                                      {l.deltaCredits >= 0 ? `+${l.deltaCredits}` : l.deltaCredits} cr.
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                            <div className="font-bold text-sm">Commandes & Paiements ({selectedUserDetail.recentPaymentOrders.length})</div>
                            {selectedUserDetail.recentPaymentOrders.length === 0 ? (
                              <div className="text-slate-400">Aucun paiement enregistré.</div>
                            ) : (
                              <div className="space-y-1.5">
                                {selectedUserDetail.recentPaymentOrders.map((po) => (
                                  <div
                                    key={po.id}
                                    className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-2"
                                  >
                                    <div>
                                      <div className="font-semibold">
                                        {po.planOrPack} · {po.amount} {po.currency}
                                      </div>
                                      <div className="text-[11px] text-slate-500">
                                        {po.rail} · {new Date(po.createdAt).toLocaleDateString('fr-FR')}
                                      </div>
                                    </div>
                                    <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-semibold">
                                      {po.status}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* TAB 3: AGENTS & WORK SCHEDULES */}
                    {userDetailTab === 'agents' && (
                      <div className="space-y-3">
                        <div className="font-bold text-sm">
                          Agents IA déployés & Horaires de travail ({selectedUserDetail.agents.length})
                        </div>
                        {selectedUserDetail.agents.length === 0 ? (
                          <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-slate-500">
                            Cet utilisateur n’a encore recruté aucun agent IA.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {selectedUserDetail.agents.map((ag) => (
                              <div
                                key={ag.id}
                                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <div className="font-bold text-sm text-slate-900 dark:text-slate-100">{ag.name}</div>
                                    <div className="text-slate-600 dark:text-slate-300">{ag.roleTitle}</div>
                                    <div className="text-[11px] text-slate-500">
                                      {ag.department} · {ag.organizationName}
                                    </div>
                                  </div>
                                  <span
                                    className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                      ag.status === 'active'
                                        ? 'bg-emerald-100 text-emerald-700'
                                        : 'bg-slate-200 text-slate-700'
                                    }`}
                                  >
                                    {ag.status}
                                  </span>
                                </div>
                                <div className="flex flex-wrap gap-1.5 text-[11px]">
                                  <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                                    Autonomie N{ag.autonomyLevel}
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                                    Risque max {ag.riskCeiling}
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                                    Palier {ag.preferredModelTier}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-200/70 dark:border-slate-800">
                                  Horaires : <strong>{ag.startTime} – {ag.endTime}</strong> ({ag.timezone}) ·{' '}
                                  {ag.workDays.join(', ')} ({ag.availabilityMode})
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* TAB 4: MODELS USED & BYOM */}
                    {userDetailTab === 'models' && (
                      <div className="space-y-5">
                        <div className="space-y-2.5">
                          <div className="font-bold text-sm">
                            Modèles IA consommés ({selectedUserDetail.modelsUsed.length})
                          </div>
                          {selectedUserDetail.modelsUsed.length === 0 ? (
                            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500">
                              Aucune exécution de modèle enregistrée pour cet utilisateur.
                            </div>
                          ) : (
                            <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
                              <table className="w-full text-xs">
                                <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                                  <tr>
                                    <th className="p-3 text-left">Modèle IA</th>
                                    <th className="p-3 text-right">Missions</th>
                                    <th className="p-3 text-right">Messages Bureau IA</th>
                                    <th className="p-3 text-right">Crédits dépensés</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                  {selectedUserDetail.modelsUsed.map((mu) => (
                                    <tr key={mu.model}>
                                      <td className="p-3 font-mono font-semibold text-indigo-700 dark:text-indigo-300">
                                        {mu.model}
                                      </td>
                                      <td className="p-3 text-right font-mono">{mu.missionsCount}</td>
                                      <td className="p-3 text-right font-mono">{mu.deskMessagesCount}</td>
                                      <td className="p-3 text-right font-mono font-semibold">{mu.creditsSpent} cr.</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>

                        <div className="space-y-2.5">
                          <div className="font-bold text-sm flex items-center gap-1.5">
                            <KeyRound className="w-4 h-4 text-sky-600" /> Modèles BYOM connectés (
                            {selectedUserDetail.byomConfigs.length})
                          </div>
                          {selectedUserDetail.byomConfigs.length === 0 ? (
                            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500">
                              Aucun fournisseur BYOM personnel configuré.
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              {selectedUserDetail.byomConfigs.map((bc) => (
                                <div
                                  key={bc.id}
                                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-1"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-bold">{bc.label}</span>
                                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-semibold">
                                      {bc.status}
                                    </span>
                                  </div>
                                  <div className="font-mono text-indigo-700 dark:text-indigo-300">
                                    {bc.provider} · {bc.modelName}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    Organisation : {bc.organizationName} {bc.isDefault ? '· Par défaut' : ''}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* TAB 5: FULL USER EDIT FORM */}
                    {userDetailTab === 'edit' && userEditDraft && (
                      <form onSubmit={handleSaveUserFullEdit} className="space-y-5">
                        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                          <div className="font-bold text-sm">Identité, Coordonnées & Entreprise</div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            <label className="space-y-1">
                              <span className="text-[11px] font-semibold text-slate-500">Nom complet</span>
                              <input
                                type="text"
                                required
                                value={userEditDraft.fullName}
                                onChange={(e) => setUserEditDraft({ ...userEditDraft, fullName: e.target.value })}
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                              />
                            </label>
                            <label className="space-y-1">
                              <span className="text-[11px] font-semibold text-slate-500">Adresse e-mail</span>
                              <input
                                type="email"
                                required
                                value={userEditDraft.email}
                                onChange={(e) => setUserEditDraft({ ...userEditDraft, email: e.target.value })}
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                              />
                            </label>
                            <label className="space-y-1">
                              <span className="text-[11px] font-semibold text-slate-500">Téléphone</span>
                              <input
                                type="text"
                                value={userEditDraft.phone}
                                onChange={(e) => setUserEditDraft({ ...userEditDraft, phone: e.target.value })}
                                placeholder="+33 6 ..."
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                              />
                            </label>
                            <label className="space-y-1">
                              <span className="text-[11px] font-semibold text-slate-500">Pays (ISO 2)</span>
                              <input
                                type="text"
                                value={userEditDraft.country}
                                onChange={(e) => setUserEditDraft({ ...userEditDraft, country: e.target.value.toUpperCase() })}
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                              />
                            </label>
                            <label className="space-y-1">
                              <span className="text-[11px] font-semibold text-slate-500">Ville</span>
                              <input
                                type="text"
                                value={userEditDraft.city}
                                onChange={(e) => setUserEditDraft({ ...userEditDraft, city: e.target.value })}
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                              />
                            </label>
                            <label className="space-y-1">
                              <span className="text-[11px] font-semibold text-slate-500">Fonction / Métier</span>
                              <input
                                type="text"
                                value={userEditDraft.jobTitle}
                                onChange={(e) => setUserEditDraft({ ...userEditDraft, jobTitle: e.target.value })}
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                              />
                            </label>
                            <label className="space-y-1 sm:col-span-2 lg:col-span-3">
                              <span className="text-[11px] font-semibold text-slate-500">Entreprise / Organisation affichée</span>
                              <input
                                type="text"
                                value={userEditDraft.companyName}
                                onChange={(e) => setUserEditDraft({ ...userEditDraft, companyName: e.target.value })}
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                              />
                            </label>
                            <label className="space-y-1 sm:col-span-2 lg:col-span-3">
                              <span className="text-[11px] font-semibold text-slate-500">Notes / Biographie</span>
                              <textarea
                                rows={2}
                                value={userEditDraft.bio}
                                onChange={(e) => setUserEditDraft({ ...userEditDraft, bio: e.target.value })}
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                              />
                            </label>
                          </div>
                        </div>

                        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                          <div className="font-bold text-sm">Droits, Statut, Sécurité & Notifications</div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            <label className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={userEditDraft.isPlatformAdmin}
                                onChange={(e) => setUserEditDraft({ ...userEditDraft, isPlatformAdmin: e.target.checked })}
                              />
                              <span className="font-semibold">Droits Super-Admin</span>
                            </label>
                            <label className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={userEditDraft.isSuspended}
                                onChange={(e) => setUserEditDraft({ ...userEditDraft, isSuspended: e.target.checked })}
                              />
                              <span className="font-semibold text-red-600">Compte suspendu / bloqué</span>
                            </label>
                            <label className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={userEditDraft.resetTwoFactor}
                                onChange={(e) => setUserEditDraft({ ...userEditDraft, resetTwoFactor: e.target.checked })}
                              />
                              <span className="font-semibold text-indigo-700 dark:text-indigo-300">Réinitialiser la 2FA</span>
                            </label>
                            <label className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={userEditDraft.notifyMissions}
                                onChange={(e) => setUserEditDraft({ ...userEditDraft, notifyMissions: e.target.checked })}
                              />
                              <span>Notifications missions</span>
                            </label>
                            <label className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={userEditDraft.notifySecurity}
                                onChange={(e) => setUserEditDraft({ ...userEditDraft, notifySecurity: e.target.checked })}
                              />
                              <span>Alertes sécurité</span>
                            </label>
                            <label className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={userEditDraft.notifyApprovals}
                                onChange={(e) => setUserEditDraft({ ...userEditDraft, notifyApprovals: e.target.checked })}
                              />
                              <span>Alertes approbations</span>
                            </label>
                          </div>
                        </div>

                        {selectedUserDetail.organizations.length > 0 && (
                          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                            <div className="font-bold text-sm">Forfait, Quota Agents & Ajustement Crédits</div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                              <label className="space-y-1">
                                <span className="text-[11px] font-semibold text-slate-500">Organisation cible</span>
                                <select
                                  value={userEditDraft.targetOrganizationId}
                                  onChange={(e) => {
                                    const orgObj = selectedUserDetail.organizations.find(
                                      (o) => o.id === e.target.value,
                                    );
                                    setUserEditDraft({
                                      ...userEditDraft,
                                      targetOrganizationId: e.target.value,
                                      planTier: orgObj?.planTier || userEditDraft.planTier,
                                      extraAgentSlots: orgObj?.extraAgentSlots ?? 0,
                                    });
                                  }}
                                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                                >
                                  {selectedUserDetail.organizations.map((org) => (
                                    <option key={org.id} value={org.id}>
                                      {org.name} ({org.totalCredits} cr.)
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="space-y-1">
                                <span className="text-[11px] font-semibold text-slate-500">Forfait appliqué</span>
                                <select
                                  value={userEditDraft.planTier}
                                  onChange={(e) => setUserEditDraft({ ...userEditDraft, planTier: e.target.value })}
                                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                                >
                                  {plans.map((pl) => (
                                    <option key={pl.id} value={pl.id}>
                                      {pl.name} ({pl.maxAgents} agents)
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="space-y-1">
                                <span className="text-[11px] font-semibold text-slate-500">Slots agents supplémentaires</span>
                                <input
                                  type="number"
                                  min={0}
                                  value={userEditDraft.extraAgentSlots}
                                  onChange={(e) =>
                                    setUserEditDraft({
                                      ...userEditDraft,
                                      extraAgentSlots: Math.max(0, Number(e.target.value || 0)),
                                    })
                                  }
                                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                                />
                              </label>
                              <label className="space-y-1">
                                <span className="text-[11px] font-semibold text-slate-500">Ajustement crédits (+/-)</span>
                                <input
                                  type="number"
                                  placeholder="ex: +500 ou -100"
                                  value={userEditDraft.creditDelta}
                                  onChange={(e) => setUserEditDraft({ ...userEditDraft, creditDelta: e.target.value })}
                                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                                />
                              </label>
                              <label className="space-y-1 sm:col-span-2 lg:col-span-4">
                                <span className="text-[11px] font-semibold text-slate-500">Motif de l’ajustement crédits</span>
                                <input
                                  type="text"
                                  value={userEditDraft.creditReason}
                                  onChange={(e) => setUserEditDraft({ ...userEditDraft, creditReason: e.target.value })}
                                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                                />
                              </label>
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeleteUser(selectedUserDetail.user)}
                            className="px-4 py-2 rounded-lg border border-red-300 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 font-semibold inline-flex items-center gap-1.5"
                          >
                            <Trash2 className="w-4 h-4" /> Supprimer définitivement le compte
                          </button>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setUserDetailTab('overview')}
                              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium"
                            >
                              Annuler
                            </button>
                            <button
                              type="submit"
                              disabled={busy}
                              className="px-5 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold inline-flex items-center gap-1.5"
                            >
                              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                              Enregistrer toutes les modifications
                            </button>
                          </div>
                        </div>
                      </form>
                    )}
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
};
