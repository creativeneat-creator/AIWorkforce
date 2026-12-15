import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Coins,
  Copy,
  Cpu,
  CreditCard,
  Database,
  FileText,
  Globe2,
  HelpCircle,
  Home,
  Layers,
  LifeBuoy,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Moon,
  Package,
  Pencil,
  Plus,
  Printer,
  Radar,
  RefreshCw,
  Save,
  Search,
  Send,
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
  XCircle,
} from 'lucide-react';
import type {
  AdminGatewayOverrides,
  AdminPlanSpec,
  AdminSuperOverviewStats,
  AdminSupportTicketView,
  AdminTeamSummary,
  AdminUserSummary,
  BillingIssuerSettings,
  CreditPackConfig,
  GlobalRagRule,
  HelpArticleSpec,
  IntegrationLayer,
  InvoiceRecord,
  ManagedExtensionSpec,
  ManagedSoftwareSpec,
  PaymentOrder,
  RiskClass,
  RuntimePlatform,
  SharedWorkforceResource,
  SiteContactMessage,
  SupportedLanguage,
  TaxRuleSpec,
  ThemeMode,
} from '../shared/types';
import type { SupportedCurrency } from '../lib/localeCurrency';
import { apiFetch, downloadAuthenticatedBinary, isActionCancelled } from '../lib/supabaseClient';
import { confirmAndRunAction } from '../lib/actionConfirmBus';
import { AdminAiCatalogPanel } from './AdminAiCatalogPanel';
import { AdminSecurityConsole } from './AdminSecurityConsole';
import { AdminSiteSettingsView, type SiteSettingsTab } from './AdminSiteSettingsView';
import { GenuisSeoWarRoomView } from './GenuisSeoWarRoomView';
import { AdminDatabaseView } from './AdminDatabaseView';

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

  // 2. Plans & Packs
  const [plans, setPlans] = useState<AdminPlanSpec[]>([]);
  const [packs, setPacks] = useState<CreditPackConfig[]>([]);
  const [editingPlan, setEditingPlan] = useState<Partial<AdminPlanSpec> | null>(null);
  const [planHighlightsText, setPlanHighlightsText] = useState('');
  const [editingPack, setEditingPack] = useState<Partial<CreditPackConfig> | null>(null);

  // 3. Users & Teams
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [userSearch, setUserSearch] = useState('');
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
  const [ticketReplyText, setTicketReplyText] = useState<Record<string, string>>({});
  const [ticketReplyInternal, setTicketReplyInternal] = useState<Record<string, boolean>>({});
  const [ticketReplyStatus, setTicketReplyStatus] = useState<Record<string, string>>({});
  const [editingArticle, setEditingArticle] = useState<Partial<HelpArticleSpec> | null>(null);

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
      const res = await apiFetch<{
        stats: AdminSuperOverviewStats;
        recentTickets: AdminSupportTicketView[];
        recentPayments: PaymentOrder[];
        pendingResources: SharedWorkforceResource[];
      }>(`/api/admin/super/overview?organizationId=${encodeURIComponent(organizationId)}`);
      setOverviewStats(res.stats);
      setRecentTickets(res.recentTickets || []);
      setRecentPayments(res.recentPayments || []);
      setPendingResources(res.pendingResources || []);
    } catch (err: any) {
      setError(err?.message || 'Erreur chargement vue globale admin.');
    }
  }, [organizationId]);

  const loadPlansAndPacks = useCallback(async () => {
    const res = await apiFetch<{ plans: AdminPlanSpec[]; creditPacks: CreditPackConfig[] }>(
      `/api/admin/super/plans?organizationId=${encodeURIComponent(organizationId)}`,
    );
    setPlans(res.plans || []);
    setPacks(res.creditPacks || []);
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

  async function handleSavePlan(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPlan?.name) return;
    setBusy(true);
    try {
      const highlights = planHighlightsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      await apiFetch('/api/admin/super/plans', {
        method: 'POST',
        body: JSON.stringify({ organizationId, ...editingPlan, highlights }),
        confirmTitle: 'Enregistrer le forfait',
        confirmDescription: `Confirmez la mise à jour du forfait « ${editingPlan.name} ».`,
        successMessage: `Forfait « ${editingPlan.name} » enregistré.`,
      });
      setEditingPlan(null);
      setNotice(`Forfait « ${editingPlan.name} » enregistré et appliqué immédiatement.`);
      await Promise.all([loadPlansAndPacks(), loadOverview()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur sauvegarde forfait.');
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

  async function handleReplyTicket(t: AdminSupportTicketView) {
    const content = (ticketReplyText[t.id] || '').trim();
    if (!content) return;
    setBusy(true);
    try {
      await apiFetch(`/api/admin/super/support/tickets/${encodeURIComponent(t.id)}/reply`, {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          content,
          isInternalNote: Boolean(ticketReplyInternal[t.id]),
          status: ticketReplyStatus[t.id] || 'resolved',
        }),
        confirmTitle: 'Envoyer la réponse au ticket',
        confirmDescription: `Répondre à « ${t.subject} » (${t.organizationName || 'Organisation'}).`,
        successMessage: 'Réponse enregistrée sur le ticket.',
      });
      setTicketReplyText((p) => ({ ...p, [t.id]: '' }));
      await Promise.all([loadSupport(), loadOverview()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveHelpArticle(e: React.FormEvent) {
    e.preventDefault();
    if (!editingArticle?.title || !editingArticle?.body) return;
    setBusy(true);
    try {
      await apiFetch('/api/admin/super/help-articles', {
        method: 'POST',
        body: JSON.stringify({ organizationId, ...editingArticle }),
        confirmTitle: 'Publier l’article d’aide',
        confirmDescription: `Mettre à jour le guide « ${editingArticle.title} » dans le Centre d’aide utilisateur.`,
        successMessage: 'Article d’aide enregistré.',
      });
      setEditingArticle(null);
      await loadSupport();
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

  const filteredUsers = users.filter(
    (u) =>
      !userSearch.trim() ||
      u.email.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.fullName.toLowerCase().includes(userSearch.toLowerCase()),
  );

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
        <div className="h-16 px-4 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {logoUrl ? (
              <img src={logoUrl} alt={siteName || 'Admin'} className="w-6 h-6 rounded object-contain shrink-0" />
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
                        <div key={t.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{t.subject}</div>
                            <div className="text-slate-500 truncate">{t.organizationName} · {t.category}</div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[11px]">{t.status}</span>
                        </div>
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
                      setEditingPlan({
                        id: '',
                        name: '',
                        badge: '',
                        monthlyPriceEur: 29,
                        monthlyPriceXof: 19000,
                        monthlyPriceUsd: 32,
                        annualDiscountPercent: 20,
                        maxAgents: 50,
                        monthlyIncludedCredits: 300,
                        maxOrganizations: 3,
                        byomAllowed: true,
                        digitalTwinAllowed: true,
                        isActive: true,
                        isPopular: false,
                        sortOrder: (plans.length + 1) * 10,
                      });
                      setPlanHighlightsText('Agents IA multi-métiers\nSupport prioritaire');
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
                <form onSubmit={handleSavePlan} className="p-5 rounded-xl bg-white dark:bg-slate-900 border-2 border-sky-500/50 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold">{editingPlan.id ? `Éditer forfait « ${editingPlan.name} »` : 'Créer un nouveau forfait'}</h2>
                    <button type="button" onClick={() => setEditingPlan(null)} className="text-xs text-slate-500 hover:underline">Annuler</button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-xs">
                    <input
                      type="text"
                      required
                      placeholder="Identifiant (ex: agency_pro)"
                      value={editingPlan.id || ''}
                      onChange={(e) => setEditingPlan({ ...editingPlan, id: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Nom affiché (ex: Agence Pro)"
                      value={editingPlan.name || ''}
                      onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <input
                      type="text"
                      placeholder="Badge (ex: Populaire)"
                      value={editingPlan.badge || ''}
                      onChange={(e) => setEditingPlan({ ...editingPlan, badge: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <input
                      type="number"
                      placeholder="Ordre d'affichage"
                      value={editingPlan.sortOrder ?? 10}
                      onChange={(e) => setEditingPlan({ ...editingPlan, sortOrder: Number(e.target.value) })}
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Prix mensuel EUR</label>
                      <input
                        type="number"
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
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs">
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={Boolean(editingPlan.byomAllowed)}
                        onChange={(e) => setEditingPlan({ ...editingPlan, byomAllowed: e.target.checked })}
                      />
                      BYOM (Clés IA externes) autorisé
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={Boolean(editingPlan.digitalTwinAllowed)}
                        onChange={(e) => setEditingPlan({ ...editingPlan, digitalTwinAllowed: e.target.checked })}
                      />
                      Jumeau Numérique autorisé
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={editingPlan.isActive !== false}
                        onChange={(e) => setEditingPlan({ ...editingPlan, isActive: e.target.checked })}
                      />
                      Forfait actif (visible clients)
                    </label>
                  </div>
                  <textarea
                    rows={3}
                    value={planHighlightsText}
                    onChange={(e) => setPlanHighlightsText(e.target.value)}
                    placeholder="Un avantage par ligne..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-1.5">
                    <Save className="w-4 h-4" /> Enregistrer le forfait
                  </button>
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {plans.map((p) => (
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
                    <ul className="text-[11px] text-slate-500 space-y-1 list-disc list-inside">
                      {p.highlights.slice(0, 3).map((h, i) => <li key={i}>{h}</li>)}
                    </ul>
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPlan(p);
                          setPlanHighlightsText((p.highlights || []).join('\n'));
                        }}
                        className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                      >
                        <Pencil className="w-3 h-3" /> Éditer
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
                ))}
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
            </div>
          )}

          {/* 3. USERS & ROLES */}
          {section === 'users_roles' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl font-bold">Gestion Complète des Utilisateurs</h1>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Accordez les droits Admin, suspendez un compte, réinitialisez la 2FA ou ajustez les crédits.
                  </p>
                </div>
                <div className="relative w-64">
                  <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Rechercher email ou nom..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <tr>
                      <th className="p-3 text-left">Utilisateur</th>
                      <th className="p-3 text-left">Organisation</th>
                      <th className="p-3 text-left">Crédits</th>
                      <th className="p-3 text-left">Statut & Sécurité</th>
                      <th className="p-3 text-right">Actions Admin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {filteredUsers.map((u) => (
                      <tr key={u.id}>
                        <td className="p-3">
                          <div className="font-semibold">{u.fullName}</div>
                          <div className="text-slate-500">{u.email}</div>
                        </td>
                        <td className="p-3">
                          <div>{u.primaryOrgName || 'Aucune'}</div>
                          <div className="text-slate-500">{u.organizationsCount} espace(s)</div>
                        </td>
                        <td className="p-3 font-mono font-semibold">{u.walletCredits} cr.</td>
                        <td className="p-3 space-x-1">
                          {u.isPlatformAdmin && <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">Admin</span>}
                          {u.isSuspended ? (
                            <span className="px-2 py-0.5 rounded bg-red-100 text-red-700">Suspendu</span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700">Actif</span>
                          )}
                          {u.twoFactorEnabled && <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800">2FA</span>}
                        </td>
                        <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                          <button type="button" disabled={busy} onClick={() => handleToggleUserAdmin(u)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800">
                            {u.isPlatformAdmin ? 'Retirer Admin' : 'Nommer Admin'}
                          </button>
                          <button type="button" disabled={busy} onClick={() => handleToggleUserSuspend(u)} className="px-2.5 py-1 rounded border border-amber-300 text-amber-700">
                            {u.isSuspended ? 'Réactiver' : 'Suspendre'}
                          </button>
                          {u.twoFactorEnabled && (
                            <button type="button" disabled={busy} onClick={() => handleResetUser2fa(u)} className="px-2.5 py-1 rounded border border-red-200 text-red-600">
                              Reset 2FA
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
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
            <div className="space-y-6">
              <h1 className="font-display text-2xl font-bold">Support, Tickets, Assistances & Centre d’Aide</h1>

              <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
                <h2 className="text-sm font-bold">Tickets de Support (Toutes organisations : {allTickets.length})</h2>
                {allTickets.length === 0 ? (
                  <p className="text-slate-500">Aucun ticket client soumis.</p>
                ) : (
                  <div className="space-y-4">
                    {allTickets.map((t) => (
                      <div key={t.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-bold text-sm">{t.subject}</div>
                            <div className="text-slate-500">{t.organizationName} · {t.category} · Priorité {t.priority}</div>
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 font-semibold">{t.status}</span>
                        </div>
                        <p className="text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 p-3 rounded-lg">{t.description}</p>

                        {t.replies.length > 0 && (
                          <div className="space-y-1.5 pl-3 border-l-2 border-sky-400">
                            {t.replies.map((r) => (
                              <div key={r.id} className={`p-2 rounded-lg ${r.isInternalNote ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-800' : r.authorRole === 'admin' ? 'bg-sky-50 dark:bg-sky-950/30' : 'bg-slate-100 dark:bg-slate-800'}`}>
                                <span className="font-semibold">{r.authorName} {r.isInternalNote ? '(Note interne)' : ''}: </span>
                                {r.content}
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-wrap gap-2 items-center">
                          <input
                            type="text"
                            value={ticketReplyText[t.id] || ''}
                            onChange={(e) => setTicketReplyText((p) => ({ ...p, [t.id]: e.target.value }))}
                            placeholder="Votre réponse officielle ou note interne..."
                            className="flex-1 min-w-[220px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                          <select
                            value={ticketReplyStatus[t.id] || 'resolved'}
                            onChange={(e) => setTicketReplyStatus((p) => ({ ...p, [t.id]: e.target.value }))}
                            className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            <option value="in_progress">En cours</option>
                            <option value="resolved">Résolu</option>
                            <option value="closed">Fermé</option>
                          </select>
                          <label className="inline-flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={Boolean(ticketReplyInternal[t.id])}
                              onChange={(e) => setTicketReplyInternal((p) => ({ ...p, [t.id]: e.target.checked }))}
                            />
                            Note interne
                          </label>
                          <button type="button" disabled={busy} onClick={() => handleReplyTicket(t)} className="px-3.5 py-2 rounded-lg bg-sky-700 text-white font-semibold inline-flex items-center gap-1">
                            <Send className="w-3.5 h-3.5" /> Envoyer
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Contact Inbox */}
              <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                <h2 className="text-sm font-bold">Messages Contact Site Public ({contactMessages.length})</h2>
                {contactMessages.length === 0 ? (
                  <p className="text-slate-500">Aucun message reçu via le formulaire public.</p>
                ) : (
                  <div className="space-y-2">
                    {contactMessages.map((m) => (
                      <div key={m.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold">{m.subject} · <span className="text-slate-500">{m.senderName} ({m.senderEmail})</span></div>
                          <p className="text-slate-600 dark:text-slate-400">{m.message}</p>
                        </div>
                        <select
                          value={m.status}
                          onChange={async (e) => {
                            await apiFetch(`/api/admin/super/support/contacts/${encodeURIComponent(m.id)}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ organizationId, status: e.target.value }),
                              confirmTitle: 'Mettre à jour ce message',
                              confirmDescription: `Passer au statut ${e.target.value}.`,
                              successMessage: 'Message mis à jour.',
                            });
                            await loadSupport();
                          }}
                          className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          <option value="new">Nouveau</option>
                          <option value="in_progress">En cours</option>
                          <option value="resolved">Traité</option>
                        </select>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Help Articles CMS */}
              <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold">Articles & Guides du Centre d’Aide ({helpArticles.length})</h2>
                  <button type="button" onClick={() => setEditingArticle({ title: '', category: 'Guide', body: '', isPublished: true, sortOrder: (helpArticles.length + 1) * 10 })} className="px-3 py-1.5 rounded-lg bg-sky-700 text-white font-semibold inline-flex items-center gap-1">
                    <Plus className="w-3.5 h-3.5" /> Nouvel article
                  </button>
                </div>

                {editingArticle && (
                  <form onSubmit={handleSaveHelpArticle} className="p-4 rounded-lg border border-sky-400/50 space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input type="text" required placeholder="Titre du guide" value={editingArticle.title || ''} onChange={(e) => setEditingArticle({ ...editingArticle, title: e.target.value })} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                      <input type="text" placeholder="Catégorie" value={editingArticle.category || ''} onChange={(e) => setEditingArticle({ ...editingArticle, category: e.target.value })} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    </div>
                    <textarea rows={3} required placeholder="Contenu explicatif affiché aux utilisateurs..." value={editingArticle.body || ''} onChange={(e) => setEditingArticle({ ...editingArticle, body: e.target.value })} className="w-full px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <div className="flex gap-2">
                      <button type="submit" disabled={busy} className="px-3.5 py-1.5 rounded bg-sky-700 text-white font-semibold">Publier</button>
                      <button type="button" onClick={() => setEditingArticle(null)} className="px-3 py-1.5 rounded border border-slate-300">Annuler</button>
                    </div>
                  </form>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {helpArticles.map((art) => (
                    <div key={art.id} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="font-semibold">{art.title}</div>
                      <p className="text-slate-500 line-clamp-3">{art.body}</p>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setEditingArticle(art)} className="text-sky-700 hover:underline">Éditer</button>
                        <button type="button" onClick={async () => { await apiFetch(`/api/admin/super/help-articles/${encodeURIComponent(art.id)}?organizationId=${encodeURIComponent(organizationId)}`, { method: 'DELETE', confirmTitle: 'Supprimer cet article', confirmDescription: `Supprimer « ${art.title} »`, successMessage: 'Article supprimé.' }); await loadSupport(); }} className="text-red-600 hover:underline">Supprimer</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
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
    </div>
  );
};
