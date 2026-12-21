import crypto from 'node:crypto';
import type {
  AdminGatewayOverrides,
  AdminPlanSpec,
  AdminSupportTicketView,
  AdminTeamSummary,
  AdminUserFullDetails,
  AdminUserSummary,
  BillingIssuerSettings,
  CreditPackConfig,
  DirectAiProvider,
  FreeTierEconomyConfig,
  HelpArticleSpec,
  InvoiceRecord,
  ManagedExtensionSpec,
  ManagedSoftwareSpec,
  ModelTargetedCreditAllocation,
  PaymentOrder,
  PlanCustomOption,
  PlanFeatureKey,
  PlanModuleEntitlements,
  RiskClass,
  SharedWorkforceResource,
  SiteContactMessage,
  SupportReplyMessage,
  SupportTicket,
  SupportTicketAttachment,
  TaxRuleSpec,
} from '../../src/shared/types.ts';
import {
  DEFAULT_FREE_TIER_ECONOMY_CONFIG,
  buildDefaultCustomOptionsForPlan,
  resolvePlanEntitlements,
} from '../../src/shared/planCapabilities.ts';
import {
  ALL_STUDIO_DOMAINS,
  DEFAULT_STUDIO_PRICING_MATRIX,
  DEFAULT_WORKSHOP_ATTRIBUTION_MATRIX,
  normalizeWorkshopAttributionMatrix,
  type StudioPricingMatrix,
} from '../../src/shared/verticalStudios.ts';
import { DEFAULT_BTP_FEATURE_PRICING } from '../../src/shared/btp3dCatalog.ts';
import { PLATFORM_CONNECTORS_CATALOG } from '../../src/shared/roleIntelligence.ts';
import { listByomConfigs, PLAN_CATALOG } from './byomRouter.ts';
import { CREDIT_PACKS } from './paymentsPhase711.ts';
import { EXTENSIBLE_SOFTWARE_CATALOG } from './cmsAndRuntime.ts';
import { getSupabaseAdmin, isMissingSchemaTableError } from './supabase.ts';
import { readVaultSecret, storeVaultSecret } from './vault.ts';
import { repository } from './repository.ts';
import { exportToPdfBuffer } from './documentExporter.ts';
import { authSecurityStore } from './authSecurityStore.ts';
import { dispatchTransactionalEmail } from './otpEngine.ts';

const invoiceEmailLog = new Map<string, string>();

interface PersistedAdminPlatformState {
  plans: AdminPlanSpec[];
  creditPacks: CreditPackConfig[];
  taxRules: TaxRuleSpec[];
  billingIssuer: BillingIssuerSettings;
  gatewayOverrides: AdminGatewayOverrides;
  gatewaySecrets: {
    feexpayApiKey?: string;
    feexpayWebhookSecret?: string;
  };
  invoices: InvoiceRecord[];
  extensions: ManagedExtensionSpec[];
  software: ManagedSoftwareSpec[];
  helpArticles: HelpArticleSpec[];
  ticketReplies: Record<string, SupportReplyMessage[]>;
  ticketAdminOverrides: Record<
    string,
    { status?: SupportTicket['status']; priority?: SupportTicket['priority']; adminResponse?: string }
  >;
  ticketMetadata: Record<
    string,
    {
      category?: SupportTicket['category'];
      professionTarget?: string | null;
      professionTargetType?: SupportTicket['professionTargetType'];
      attachments?: SupportTicketAttachment[];
      isReadByAdmin?: boolean;
      isReadByUser?: boolean;
      creatorEmail?: string | null;
      creatorName?: string | null;
    }
  >;
  previewTickets: SupportTicket[];
  suspendedUserIds: string[];
  adminUserOverrides: Record<string, boolean>;
  userProfileOverrides: Record<
    string,
    {
      fullName?: string;
      email?: string;
      phone?: string;
      country?: string;
      city?: string;
      jobTitle?: string;
      companyName?: string;
      bio?: string;
      notifyMissions?: boolean;
      notifySecurity?: boolean;
      notifyApprovals?: boolean;
    }
  >;
  deletedUserIds: string[];
}

const PLATFORM_VAULT_SCOPE = 'PLATFORM_ADMIN';

function buildDefaultState(): PersistedAdminPlatformState {
  const now = new Date().toISOString();

  const plans: AdminPlanSpec[] = PLAN_CATALOG.map((p, idx) => ({
    id: p.id,
    name: p.name,
    badge: idx === 2 ? 'Recommandé' : idx === 5 ? 'Sur mesure' : '',
    monthlyPriceEur: p.monthlyPriceEur,
    monthlyPriceXof: p.monthlyPriceXof,
    monthlyPriceUsd: Math.round(p.monthlyPriceEur * 1.09),
    annualDiscountPercent: p.monthlyPriceEur > 0 ? 20 : 0,
    maxAgents: p.maxAgents,
    monthlyIncludedCredits: p.monthlyIncludedCredits,
    maxOrganizations: p.maxOrganizations,
    byomAllowed: p.byomAllowed,
    digitalTwinAllowed: p.digitalTwinAllowed,
    highlights: [...p.highlights],
    isActive: true,
    isPopular: p.id === 'pro',
    sortOrder: (idx + 1) * 10,
    updatedAt: now,
  }));

  const creditPacks: CreditPackConfig[] = CREDIT_PACKS.map((pk, idx) => ({
    id: pk.id,
    label: pk.label,
    credits: pk.credits,
    bonusCredits: [0, 15, 50, 200, 500, 2000][idx] || 0,
    amountXof: pk.amountXof,
    amountEur: pk.amountEur,
    amountUsd: Math.round(pk.amountEur * 1.1),
    badge: idx === 2 ? 'Populaire' : idx === 3 ? 'Recommandé' : idx === 4 ? 'Pro & PME' : idx === 5 ? 'Meilleur tarif' : '',
    isActive: true,
    sortOrder: (idx + 1) * 10,
  }));

  const taxRules: TaxRuleSpec[] = [
    {
      id: 'tax-fr',
      countryCode: 'FR',
      countryName: 'France',
      taxName: 'TVA France',
      ratePercent: 20,
      appliesToIndividuals: true,
      appliesToBusinesses: true,
      isActive: true,
      notes: 'Taux normal TVA métropole',
    },
    {
      id: 'tax-bj',
      countryCode: 'BJ',
      countryName: 'Bénin',
      taxName: 'TVA Bénin',
      ratePercent: 18,
      appliesToIndividuals: true,
      appliesToBusinesses: true,
      isActive: true,
      notes: 'Régime standard UEMOA',
    },
    {
      id: 'tax-sn',
      countryCode: 'SN',
      countryName: 'Sénégal',
      taxName: 'TVA Sénégal',
      ratePercent: 18,
      appliesToIndividuals: true,
      appliesToBusinesses: true,
      isActive: true,
    },
    {
      id: 'tax-ci',
      countryCode: 'CI',
      countryName: 'Côte d’Ivoire',
      taxName: 'TVA Côte d’Ivoire',
      ratePercent: 18,
      appliesToIndividuals: true,
      appliesToBusinesses: true,
      isActive: true,
    },
    {
      id: 'tax-uk',
      countryCode: 'GB',
      countryName: 'Royaume-Uni',
      taxName: 'UK VAT',
      ratePercent: 20,
      appliesToIndividuals: true,
      appliesToBusinesses: false,
      isActive: true,
    },
    {
      id: 'tax-us',
      countryCode: 'US',
      countryName: 'États-Unis',
      taxName: 'Sales Tax (Exonéré SaaS)',
      ratePercent: 0,
      appliesToIndividuals: false,
      appliesToBusinesses: false,
      isActive: true,
    },
    {
      id: 'tax-intl',
      countryCode: 'INTL',
      countryName: 'Reste du monde (Export)',
      taxName: 'Export Hors Taxe',
      ratePercent: 0,
      appliesToIndividuals: false,
      appliesToBusinesses: false,
      isActive: true,
    },
  ];

  const extensions: ManagedExtensionSpec[] = PLATFORM_CONNECTORS_CATALOG.map((c) => ({
    id: `ext-${c.provider}`,
    provider: c.provider,
    category: c.category,
    label: c.label,
    shortDesc: c.shortDesc,
    defaultUrlPlaceholder: c.defaultUrlPlaceholder,
    usernameLabel: c.usernameLabel,
    secretLabel: c.secretLabel,
    setupSteps: [...c.setupSteps],
    availableScopes: [...c.availableScopes],
    isActive: true,
    isBuiltIn: true,
    updatedAt: now,
  }));

  const software: ManagedSoftwareSpec[] = EXTENSIBLE_SOFTWARE_CATALOG.map((sw) => ({
    id: sw.id,
    name: sw.name,
    category: sw.category,
    platforms: [...sw.platforms],
    preferredLayer: sw.preferredLayer,
    fallbackLayer: sw.fallbackLayer,
    nativeProtocol: sw.nativeProtocol,
    defaultRiskClass: sw.preferredLayer === 'controlled_script' ? 'C' : 'B',
    isActive: true,
    isBuiltIn: true,
    updatedAt: now,
  }));

  const helpArticles: HelpArticleSpec[] = [
    {
      id: 'guide-1',
      title: '1. Choisir un métier ou créer une équipe',
      category: 'Démarrage',
      body: 'Depuis le Tableau de bord ou le Studio des Agents & Équipes, sélectionnez un métier (Répétiteur avec explication pédagogique des cours, Assistant Enseignant, Équipe de tournage et de production, Marketing, Juridique...) ou décrivez votre structure complète.',
      isPublished: true,
      sortOrder: 10,
      updatedAt: now,
    },
    {
      id: 'guide-2',
      title: '2. Garder le contrôle humain sur les validations',
      category: 'Gouvernance',
      body: 'Les actions sensibles (classes C, D, E : publication WordPress, notes officielles, suppressions) attendent toujours votre validation dans Missions & validations et dans le Bureau & Chat IA.',
      isPublished: true,
      sortOrder: 20,
      updatedAt: now,
    },
    {
      id: 'guide-3',
      title: '3. Garder vos accès confidentiels',
      category: 'Sécurité',
      body: 'Vos identifiants, clés de connexion, justificatifs et documents PDF sont chiffrés côté serveur sans jamais être exposés dans le navigateur.',
      isPublished: true,
      sortOrder: 30,
      updatedAt: now,
    },
  ];

  return {
    plans,
    creditPacks,
    taxRules,
    billingIssuer: {
      companyName: 'Genuis Box Group · Geniis',
      taxId: 'IFU / TVA : FR-GBX-90482100',
      address: 'Cotonou / Paris · Siège Digital Genuis Box',
      country: 'FR',
      email: 'billing@genuisbox.com',
      invoicePrefix: 'INV-GBX-',
      nextInvoiceNumber: 1001,
      defaultCurrency: 'EUR',
      legalFooter:
        'Propriété du groupe Genuis Box · Facture acquittée ou en attente de règlement selon statut.',
    },
    gatewayOverrides: {
      feexpayEnabled: undefined,
      feexpayShopId: '',
      bankTransferEnabled: undefined,
      bankAccountHolder: '',
      bankName: '',
      bankIban: '',
      bankBic: '',
      cryptoEnabled: undefined,
      cryptoNetwork: 'Polygon / Base USDC',
      cryptoAddress: '',
    },
    gatewaySecrets: {},
    invoices: [],
    extensions,
    software,
    helpArticles,
    ticketReplies: {},
    ticketAdminOverrides: {},
    ticketMetadata: {},
    previewTickets: [],
    suspendedUserIds: [],
    adminUserOverrides: {},
    userProfileOverrides: {},
    deletedUserIds: [],
  };
}

function computeSeniority(createdAtIso: string): { days: number; label: string } {
  const createdMs = new Date(createdAtIso).getTime();
  if (!Number.isFinite(createdMs)) return { days: 0, label: 'Aujourd’hui' };
  const days = Math.max(0, Math.floor((Date.now() - createdMs) / 86400000));
  if (days < 1) return { days: 0, label: 'Moins de 24h' };
  if (days < 30) return { days, label: `${days} jour${days > 1 ? 's' : ''}` };
  const months = Math.floor(days / 30);
  if (months < 12) {
    const remDays = days % 30;
    return {
      days,
      label: remDays > 0 ? `${months} mois · ${remDays}j` : `${months} mois`,
    };
  }
  const years = Math.floor(days / 365);
  const remMonths = Math.floor((days % 365) / 30);
  return {
    days,
    label:
      remMonths > 0
        ? `${years} an${years > 1 ? 's' : ''} · ${remMonths} mois`
        : `${years} an${years > 1 ? 's' : ''}`,
  };
}

function mapPlanRow(r: any): AdminPlanSpec {
  return {
    id: r.id,
    name: r.name,
    badge: r.badge || '',
    monthlyPriceEur: Number(r.monthly_price_eur || 0),
    monthlyPriceXof: Number(r.monthly_price_xof || 0),
    monthlyPriceUsd: Number(r.monthly_price_usd || 0),
    annualDiscountPercent: Number(r.annual_discount_percent || 0),
    maxAgents: Number(r.max_agents || 15),
    monthlyIncludedCredits:
      r.monthly_included_credits !== undefined && r.monthly_included_credits !== null
        ? Number(r.monthly_included_credits)
        : r.id === 'free'
          ? 0
          : 50,
    maxOrganizations: Number(r.max_organizations || 1),
    byomAllowed: Boolean(r.byom_allowed),
    digitalTwinAllowed: Boolean(r.digital_twin_allowed),
    highlights: Array.isArray(r.highlights) ? r.highlights : [],
    isActive: Boolean(r.is_active),
    isPopular: Boolean(r.is_popular),
    sortOrder: Number(r.sort_order || 10),
    updatedAt: r.updated_at || new Date().toISOString(),
  };
}

function planToRow(p: AdminPlanSpec) {
  return {
    id: p.id,
    name: p.name,
    badge: p.badge || '',
    monthly_price_eur: p.monthlyPriceEur,
    monthly_price_xof: p.monthlyPriceXof,
    monthly_price_usd: p.monthlyPriceUsd,
    annual_discount_percent: p.annualDiscountPercent,
    max_agents: p.maxAgents,
    monthly_included_credits: p.monthlyIncludedCredits,
    max_organizations: p.maxOrganizations,
    byom_allowed: p.byomAllowed,
    digital_twin_allowed: p.digitalTwinAllowed,
    highlights: p.highlights,
    is_active: p.isActive,
    is_popular: p.isPopular,
    sort_order: p.sortOrder,
    updated_at: p.updatedAt,
  };
}

function mapPackRow(r: any): CreditPackConfig {
  return {
    id: r.id,
    label: r.label,
    credits: Number(r.credits || 0),
    bonusCredits: Number(r.bonus_credits || 0),
    amountXof: Number(r.amount_xof || 0),
    amountEur: Number(r.amount_eur || 0),
    amountUsd: Number(r.amount_usd || 0),
    badge: r.badge || '',
    isActive: Boolean(r.is_active),
    sortOrder: Number(r.sort_order || 10),
  };
}

function packToRow(pk: CreditPackConfig) {
  return {
    id: pk.id,
    label: pk.label,
    credits: pk.credits,
    bonus_credits: pk.bonusCredits,
    amount_xof: pk.amountXof,
    amount_eur: pk.amountEur,
    amount_usd: pk.amountUsd,
    badge: pk.badge || '',
    is_active: pk.isActive,
    sort_order: pk.sortOrder,
    updated_at: new Date().toISOString(),
  };
}

function mapTaxRow(r: any): TaxRuleSpec {
  return {
    id: r.id,
    countryCode: r.country_code,
    countryName: r.country_name,
    taxName: r.tax_name,
    ratePercent: Number(r.rate_percent || 0),
    appliesToIndividuals: Boolean(r.applies_to_individuals),
    appliesToBusinesses: Boolean(r.applies_to_businesses),
    isActive: Boolean(r.is_active),
    notes: r.notes || '',
  };
}

function taxToRow(t: TaxRuleSpec) {
  return {
    id: t.id,
    country_code: t.countryCode,
    country_name: t.countryName,
    tax_name: t.taxName,
    rate_percent: t.ratePercent,
    applies_to_individuals: t.appliesToIndividuals,
    applies_to_businesses: t.appliesToBusinesses,
    is_active: t.isActive,
    notes: t.notes || '',
    updated_at: new Date().toISOString(),
  };
}

function mapInvoiceRow(r: any): InvoiceRecord {
  return {
    id: r.id,
    invoiceNumber: r.invoice_number,
    organizationId: r.organization_id,
    organizationName: r.organization_name,
    customerEmail: r.customer_email || undefined,
    paymentOrderId: r.payment_order_id || null,
    type: r.invoice_type === 'credit_note' ? 'credit_note' : 'invoice',
    description: r.description,
    subtotal: Number(r.subtotal || 0),
    taxName: r.tax_name || 'Exonéré (0%)',
    taxRatePercent: Number(r.tax_rate_percent || 0),
    taxAmount: Number(r.tax_amount || 0),
    totalAmount: Number(r.total_amount || 0),
    currency: r.currency || 'EUR',
    status: r.status || 'issued',
    issuedAt: r.issued_at,
    paidAt: r.paid_at || null,
    duplicateEmailedAt: invoiceEmailLog.get(r.id) || null,
    notes: r.notes || undefined,
  };
}

function mapExtensionRow(r: any): ManagedExtensionSpec {
  return {
    id: r.id,
    provider: r.provider,
    category: r.category,
    label: r.label,
    shortDesc: r.short_desc || '',
    defaultUrlPlaceholder: r.default_url_placeholder || '',
    usernameLabel: r.username_label || 'Identifiant',
    secretLabel: r.secret_label || 'Clé API',
    setupSteps: Array.isArray(r.setup_steps) ? r.setup_steps : [],
    availableScopes: Array.isArray(r.available_scopes) ? r.available_scopes : [],
    isActive: Boolean(r.is_active),
    isBuiltIn: Boolean(r.is_built_in),
    updatedAt: r.updated_at || new Date().toISOString(),
  };
}

function extensionToRow(e: ManagedExtensionSpec) {
  return {
    id: e.id,
    provider: e.provider,
    category: e.category,
    label: e.label,
    short_desc: e.shortDesc,
    default_url_placeholder: e.defaultUrlPlaceholder,
    username_label: e.usernameLabel,
    secret_label: e.secretLabel,
    setup_steps: e.setupSteps,
    available_scopes: e.availableScopes,
    is_active: e.isActive,
    is_built_in: e.isBuiltIn,
    updated_at: e.updatedAt,
  };
}

function mapSoftwareRow(r: any): ManagedSoftwareSpec {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    platforms: Array.isArray(r.platforms) ? r.platforms : [],
    preferredLayer: r.preferred_layer,
    fallbackLayer: r.fallback_layer,
    nativeProtocol: r.native_protocol || '',
    defaultRiskClass: r.default_risk_class || 'B',
    isActive: Boolean(r.is_active),
    isBuiltIn: Boolean(r.is_built_in),
    updatedAt: r.updated_at || new Date().toISOString(),
  };
}

function softwareToRow(sw: ManagedSoftwareSpec) {
  return {
    id: sw.id,
    name: sw.name,
    category: sw.category,
    platforms: sw.platforms,
    preferred_layer: sw.preferredLayer,
    fallback_layer: sw.fallbackLayer,
    native_protocol: sw.nativeProtocol,
    default_risk_class: sw.defaultRiskClass,
    is_active: sw.isActive,
    is_built_in: sw.isBuiltIn,
    updated_at: sw.updatedAt,
  };
}

function mapHelpRow(r: any): HelpArticleSpec {
  return {
    id: r.id,
    title: r.title,
    category: r.category || 'Général',
    body: r.body,
    isPublished: Boolean(r.is_published),
    sortOrder: Number(r.sort_order || 10),
    updatedAt: r.updated_at || new Date().toISOString(),
  };
}

class AdminPlatformStore {
  private memFallback: PersistedAdminPlatformState = buildDefaultState();
  private seededSupabase = false;
  private planMetaLoaded = false;
  private planMetaRegistry: Record<
    string,
    { entitlements?: PlanModuleEntitlements; customOptions?: PlanCustomOption[] }
  > = {};
  private economyConfigLoaded = false;
  private economyConfigCache: FreeTierEconomyConfig = { ...DEFAULT_FREE_TIER_ECONOMY_CONFIG };
  private microPassesLoaded = false;
  private activeMicroPasses = new Map<
    string,
    { expiresAt: string; activatedAt: string; label: string }
  >();
  private revenueHunterAddonsLoaded = false;
  private activeRevenueHunterAddons = new Map<
    string,
    { expiresAt: string; activatedAt: string; label: string }
  >();
  private earnedBonusesLoaded = false;
  private earnedBonusesMap = new Map<string, string[]>();
  private modelCreditsLoaded = false;
  private modelCreditsByOrg = new Map<string, Record<string, ModelTargetedCreditAllocation>>();
  private dailyUsageLoaded = false;
  private dailyUsageCounter = new Map<string, { date: string; count: number }>();
  private previewTicketImages = new Map<
    string,
    { id: string; organizationId: string; filename: string; mimeType: string; sizeBytes: number; buffer: Buffer }
  >();

  private async ensurePlanMetaLoaded(): Promise<void> {
    if (this.planMetaLoaded) return;
    try {
      const raw = await readVaultSecret({
        organizationId: PLATFORM_VAULT_SCOPE,
        kind: 'platform_secret',
        targetId: 'plan_entitlements_registry_v1',
      });
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          this.planMetaRegistry = parsed;
        }
      }
    } catch {
      // keep empty fallback
    } finally {
      this.planMetaLoaded = true;
    }
  }

  private async savePlanMetaRegistry(): Promise<void> {
    await storeVaultSecret({
      organizationId: PLATFORM_VAULT_SCOPE,
      kind: 'platform_secret',
      targetId: 'plan_entitlements_registry_v1',
      plaintext: JSON.stringify(this.planMetaRegistry),
    }).catch(() => undefined);
  }

  private hydratePlan(plan: AdminPlanSpec): AdminPlanSpec {
    const stored = this.planMetaRegistry[plan.id];
    const sanitizedHighlights =
      plan.id === 'free'
        ? plan.highlights.map((h) =>
            /50\s*cr[eé]dits?\s*mensuels?/i.test(h)
              ? 'Accès IA selon disponibilité serveur (capacité partagée & limites journalières)'
              : h,
          )
        : plan.highlights;
    const sanitizedPlan: AdminPlanSpec =
      plan.id === 'free'
        ? {
            ...plan,
            monthlyIncludedCredits:
              sanitizedHighlights.some((h) => h !== plan.highlights[plan.highlights.indexOf(h)]) &&
              plan.monthlyIncludedCredits === 50
                ? 0
                : plan.monthlyIncludedCredits,
            highlights: sanitizedHighlights,
          }
        : plan;

    const customOptions = stored?.customOptions
      ? stored.customOptions.map((opt) =>
          plan.id === 'free' && /50\s*cr[eé]dits?\s*mensuels?/i.test(opt.label)
            ? {
                ...opt,
                label: 'Accès IA selon disponibilité serveur (capacité partagée & limites journalières)',
              }
            : opt,
        )
      : buildDefaultCustomOptionsForPlan(
          sanitizedPlan,
          resolvePlanEntitlements({ ...sanitizedPlan, entitlements: stored?.entitlements }),
        );
    const entitlements = resolvePlanEntitlements({
      ...sanitizedPlan,
      entitlements: stored?.entitlements || sanitizedPlan.entitlements,
      customOptions,
    });
    const enabledHighlights = customOptions
      .filter((opt) => opt.enabled && opt.label.trim())
      .map((opt) => (opt.valueBadge ? `${opt.label} (${opt.valueBadge})` : opt.label));

    return {
      ...sanitizedPlan,
      byomAllowed: entitlements.byomAllowed,
      digitalTwinAllowed: entitlements.digitalTwinAllowed,
      entitlements,
      customOptions,
      highlights: enabledHighlights.length > 0 ? enabledHighlights : sanitizedPlan.highlights,
    };
  }

  async getEconomyConfig(): Promise<FreeTierEconomyConfig> {
    if (!this.economyConfigLoaded) {
      try {
        const raw = await readVaultSecret({
          organizationId: PLATFORM_VAULT_SCOPE,
          kind: 'platform_secret',
          targetId: 'free_economy_config_v1',
        });
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            this.economyConfigCache = { ...DEFAULT_FREE_TIER_ECONOMY_CONFIG, ...parsed };
          }
        }
      } catch {
        // default config
      } finally {
        this.economyConfigLoaded = true;
      }
    }
    return { ...this.economyConfigCache };
  }

  async saveEconomyConfig(patch: Partial<FreeTierEconomyConfig>): Promise<FreeTierEconomyConfig> {
    const current = await this.getEconomyConfig();
    const next: FreeTierEconomyConfig = {
      ...current,
      ...patch,
      signupBaseCredits: Math.max(0, Number(patch.signupBaseCredits ?? current.signupBaseCredits)),
      emailVerifiedBonus: Math.max(0, Number(patch.emailVerifiedBonus ?? current.emailVerifiedBonus)),
      appInstallBonus: Math.max(0, Number(patch.appInstallBonus ?? current.appInstallBonus)),
      referralBonus: Math.max(0, Number(patch.referralBonus ?? current.referralBonus)),
      microPassDurationHours: Math.max(1, Number(patch.microPassDurationHours ?? current.microPassDurationHours)),
      microPassPriceEur: Math.max(0.5, Number(patch.microPassPriceEur ?? current.microPassPriceEur)),
      microPassPriceXof: Math.max(100, Number(patch.microPassPriceXof ?? current.microPassPriceXof)),
      microPassCreditsGranted: Math.max(0, Number(patch.microPassCreditsGranted ?? current.microPassCreditsGranted)),
      freeWatermarkText: String(patch.freeWatermarkText ?? current.freeWatermarkText).trim(),
      sponsorCardBadge: String(patch.sponsorCardBadge ?? current.sponsorCardBadge).trim(),
      sponsorCardTitle: String(patch.sponsorCardTitle ?? current.sponsorCardTitle).trim(),
      sponsorCardText: String(patch.sponsorCardText ?? current.sponsorCardText).trim(),
      sponsorCardCtaLabel: String(patch.sponsorCardCtaLabel ?? current.sponsorCardCtaLabel).trim(),
      sponsorCardUrl: String(patch.sponsorCardUrl ?? current.sponsorCardUrl).trim() || '#tarifs',
      microPassLabel: String(patch.microPassLabel ?? current.microPassLabel).trim() || 'Pass Journée 24h',
      revenueHunterAddonEnabled: Boolean(
        patch.revenueHunterAddonEnabled ?? current.revenueHunterAddonEnabled ?? true,
      ),
      revenueHunterAddonLabel:
        String(patch.revenueHunterAddonLabel ?? current.revenueHunterAddonLabel ?? '').trim() ||
        'Agent Chasseur Clients & Veille (Option autonome 30j)',
      revenueHunterAddonDurationDays: Math.max(
        1,
        Number(patch.revenueHunterAddonDurationDays ?? current.revenueHunterAddonDurationDays ?? 30),
      ),
      revenueHunterAddonPriceEur: Math.max(
        1,
        Number(patch.revenueHunterAddonPriceEur ?? current.revenueHunterAddonPriceEur ?? 15),
      ),
      revenueHunterAddonPriceXof: Math.max(
        500,
        Number(patch.revenueHunterAddonPriceXof ?? current.revenueHunterAddonPriceXof ?? 9500),
      ),
    };
    this.economyConfigCache = next;
    this.economyConfigLoaded = true;
    await storeVaultSecret({
      organizationId: PLATFORM_VAULT_SCOPE,
      kind: 'platform_secret',
      targetId: 'free_economy_config_v1',
      plaintext: JSON.stringify(next),
    }).catch(() => undefined);
    return { ...next };
  }

  private async ensureMicroPassesLoaded(): Promise<void> {
    if (this.microPassesLoaded) return;
    try {
      const raw = await readVaultSecret({
        organizationId: PLATFORM_VAULT_SCOPE,
        kind: 'platform_secret',
        targetId: 'micro_passes_v1',
      });
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          Object.entries(parsed).forEach(([orgId, val]: [string, any]) => {
            if (val?.expiresAt) {
              this.activeMicroPasses.set(orgId, val);
            }
          });
        }
      }
    } catch {
      // ignore
    } finally {
      this.microPassesLoaded = true;
    }
  }

  async activateMicroPass(
    organizationId: string,
    durationHours?: number,
    label?: string,
  ): Promise<{ expiresAt: string; activatedAt: string; label: string }> {
    await this.ensureMicroPassesLoaded();
    const cfg = await this.getEconomyConfig();
    const hours = Math.max(1, durationHours ?? cfg.microPassDurationHours ?? 24);
    const now = Date.now();
    const existing = this.activeMicroPasses.get(organizationId);
    const baseMs =
      existing && Date.parse(existing.expiresAt) > now ? Date.parse(existing.expiresAt) : now;
    const record = {
      activatedAt: new Date(now).toISOString(),
      expiresAt: new Date(baseMs + hours * 3600 * 1000).toISOString(),
      label: label || cfg.microPassLabel || `Pass ${hours}h`,
    };
    this.activeMicroPasses.set(organizationId, record);
    await storeVaultSecret({
      organizationId: PLATFORM_VAULT_SCOPE,
      kind: 'platform_secret',
      targetId: 'micro_passes_v1',
      plaintext: JSON.stringify(Object.fromEntries(this.activeMicroPasses.entries())),
    }).catch(() => undefined);
    return record;
  }

  private async ensureRevenueHunterAddonsLoaded(): Promise<void> {
    if (this.revenueHunterAddonsLoaded) return;
    try {
      const raw = await readVaultSecret({
        organizationId: PLATFORM_VAULT_SCOPE,
        kind: 'platform_secret',
        targetId: 'revenue_hunter_addons_v1',
      });
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          Object.entries(parsed).forEach(([orgId, val]: [string, any]) => {
            if (val?.expiresAt) {
              this.activeRevenueHunterAddons.set(orgId, val);
            }
          });
        }
      }
    } catch {
      // ignore
    } finally {
      this.revenueHunterAddonsLoaded = true;
    }
  }

  async activateRevenueHunterAddon(
    organizationId: string,
    durationDays?: number,
    label?: string,
  ): Promise<{ expiresAt: string; activatedAt: string; label: string }> {
    await this.ensureRevenueHunterAddonsLoaded();
    const cfg = await this.getEconomyConfig();
    const days = Math.max(1, durationDays ?? cfg.revenueHunterAddonDurationDays ?? 30);
    const now = Date.now();
    const existing = this.activeRevenueHunterAddons.get(organizationId);
    const baseMs =
      existing && Date.parse(existing.expiresAt) > now ? Date.parse(existing.expiresAt) : now;
    const record = {
      activatedAt: new Date(now).toISOString(),
      expiresAt: new Date(baseMs + days * 24 * 3600 * 1000).toISOString(),
      label: label || cfg.revenueHunterAddonLabel || `Agent Chasseur ${days}j`,
    };
    this.activeRevenueHunterAddons.set(organizationId, record);
    await storeVaultSecret({
      organizationId: PLATFORM_VAULT_SCOPE,
      kind: 'platform_secret',
      targetId: 'revenue_hunter_addons_v1',
      plaintext: JSON.stringify(Object.fromEntries(this.activeRevenueHunterAddons.entries())),
    }).catch(() => undefined);
    return record;
  }

  async getRevenueHunterEntitlement(organizationId: string): Promise<{
    hasAccess: boolean;
    mode: 'included_in_plan' | 'standalone_addon' | 'micro_pass' | 'available_as_addon';
    planName: string;
    standaloneActive: boolean;
    standaloneExpiresAt: string | null;
    standaloneEnabled: boolean;
    addonLabel: string;
    addonDurationDays: number;
    addonPriceEur: number;
    addonPriceXof: number;
  }> {
    await this.ensureRevenueHunterAddonsLoaded();
    const runtime = await this.getOrganizationPlanRuntime(organizationId);
    const cfg = runtime.economyConfig;
    const rec = this.activeRevenueHunterAddons.get(organizationId);
    const standaloneActive = Boolean(rec && Date.parse(rec.expiresAt) > Date.now());
    const includedInPlan = Boolean(runtime.entitlements.enterpriseWorkforceEnabled);
    const mode = runtime.microPassActive
      ? 'micro_pass'
      : standaloneActive
        ? 'standalone_addon'
        : includedInPlan
          ? 'included_in_plan'
          : 'available_as_addon';

    return {
      hasAccess: Boolean(includedInPlan || standaloneActive || runtime.microPassActive),
      mode,
      planName: runtime.planSpec.name,
      standaloneActive,
      standaloneExpiresAt: standaloneActive && rec ? rec.expiresAt : null,
      standaloneEnabled: Boolean(cfg.revenueHunterAddonEnabled ?? true),
      addonLabel: cfg.revenueHunterAddonLabel || 'Agent Chasseur Clients & Veille (Option autonome 30j)',
      addonDurationDays: Number(cfg.revenueHunterAddonDurationDays || 30),
      addonPriceEur: Number(cfg.revenueHunterAddonPriceEur || 15),
      addonPriceXof: Number(cfg.revenueHunterAddonPriceXof || 9500),
    };
  }

  private async ensureEarnedBonusesLoaded(): Promise<void> {
    if (this.earnedBonusesLoaded) return;
    try {
      const raw = await readVaultSecret({
        organizationId: PLATFORM_VAULT_SCOPE,
        kind: 'platform_secret',
        targetId: 'earned_bonuses_v1',
      });
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          Object.entries(parsed).forEach(([orgId, list]) => {
            if (Array.isArray(list)) {
              this.earnedBonusesMap.set(orgId, list.map(String));
            }
          });
        }
      }
    } catch {
      // ignore
    } finally {
      this.earnedBonusesLoaded = true;
    }
  }

  async claimEarnedCreditBonus(
    organizationId: string,
    bonusType: 'email_verified' | 'app_install' | 'referral',
  ): Promise<{ credited: boolean; creditsAdded: number; claimedBonuses: string[]; message: string }> {
    await this.ensureEarnedBonusesLoaded();
    const cfg = await this.getEconomyConfig();
    if (!cfg.earnedCreditsEnabled) {
      return {
        credited: false,
        creditsAdded: 0,
        claimedBonuses: this.earnedBonusesMap.get(organizationId) || [],
        message: 'Les bonus au mérite sont désactivés par l’administrateur.',
      };
    }
    const existing = this.earnedBonusesMap.get(organizationId) || [];
    if (existing.includes(bonusType)) {
      return {
        credited: false,
        creditsAdded: 0,
        claimedBonuses: existing,
        message: 'Bonus déjà réclamé pour ce compte.',
      };
    }
    const amount =
      bonusType === 'email_verified'
        ? cfg.emailVerifiedBonus
        : bonusType === 'app_install'
          ? cfg.appInstallBonus
          : cfg.referralBonus;
    if (amount <= 0) {
      return {
        credited: false,
        creditsAdded: 0,
        claimedBonuses: existing,
        message: 'Aucun crédit configuré pour ce palier.',
      };
    }
    const nextClaimed = [...existing, bonusType];
    this.earnedBonusesMap.set(organizationId, nextClaimed);
    await storeVaultSecret({
      organizationId: PLATFORM_VAULT_SCOPE,
      kind: 'platform_secret',
      targetId: 'earned_bonuses_v1',
      plaintext: JSON.stringify(Object.fromEntries(this.earnedBonusesMap.entries())),
    }).catch(() => undefined);

    const labels = {
      email_verified: 'Bonus vérification email / compte humain',
      app_install: 'Bonus installation application PC/Mobile',
      referral: 'Bonus parrainage actif',
    };
    await repository.meterCredits(
      organizationId,
      'purchase',
      amount,
      labels[bonusType],
      `earned-${bonusType}-${organizationId}`,
    );
    return {
      credited: true,
      creditsAdded: amount,
      claimedBonuses: nextClaimed,
      message: `+${amount} crédits ajoutés (${labels[bonusType]}).`,
    };
  }

  private async ensureModelCreditsLoaded(): Promise<void> {
    if (this.modelCreditsLoaded) return;
    try {
      const raw = await readVaultSecret({
        organizationId: PLATFORM_VAULT_SCOPE,
        kind: 'platform_secret',
        targetId: 'model_credit_balances_v1',
      });
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          Object.entries(parsed).forEach(([orgId, mapObj]: [string, any]) => {
            if (mapObj && typeof mapObj === 'object') {
              this.modelCreditsByOrg.set(orgId, mapObj);
            }
          });
        }
      }
    } catch {
      // ignore
    } finally {
      this.modelCreditsLoaded = true;
    }
  }

  private async persistModelCredits(): Promise<void> {
    await storeVaultSecret({
      organizationId: PLATFORM_VAULT_SCOPE,
      kind: 'platform_secret',
      targetId: 'model_credit_balances_v1',
      plaintext: JSON.stringify(Object.fromEntries(this.modelCreditsByOrg.entries())),
    }).catch((err) => console.warn('[Vault] Erreur persistance crédits modèles:', err));
  }

  private async ensureDailyUsageLoaded(): Promise<void> {
    if (this.dailyUsageLoaded) return;
    try {
      const raw = await readVaultSecret({
        organizationId: PLATFORM_VAULT_SCOPE,
        kind: 'platform_secret',
        targetId: 'daily_usage_counter_v1',
      });
      if (raw) {
        const parsed = JSON.parse(raw);
        const today = new Date().toISOString().slice(0, 10);
        if (parsed && typeof parsed === 'object') {
          Object.entries(parsed).forEach(([orgId, val]: [string, any]) => {
            if (val && val.date === today && typeof val.count === 'number') {
              this.dailyUsageCounter.set(orgId, { date: val.date, count: val.count });
            }
          });
        }
      }
    } catch {
      // ignore
    } finally {
      this.dailyUsageLoaded = true;
    }
  }

  private async persistDailyUsage(): Promise<void> {
    const today = new Date().toISOString().slice(0, 10);
    const compacted: Record<string, { date: string; count: number }> = {};
    for (const [orgId, val] of this.dailyUsageCounter.entries()) {
      if (val.date === today) compacted[orgId] = val;
    }
    await storeVaultSecret({
      organizationId: PLATFORM_VAULT_SCOPE,
      kind: 'platform_secret',
      targetId: 'daily_usage_counter_v1',
      plaintext: JSON.stringify(compacted),
    }).catch((err) => console.warn('[Vault] Erreur persistance quota journalier:', err));
  }

  async listModelCreditBalances(organizationId: string): Promise<ModelTargetedCreditAllocation[]> {
    await this.ensureModelCreditsLoaded();
    const mapObj = this.modelCreditsByOrg.get(organizationId) || {};
    return Object.values(mapObj)
      .filter((m) => Number(m.creditsRemaining || 0) > 0 || Number(m.totalPurchased || 0) > 0)
      .sort((a, b) => b.creditsRemaining - a.creditsRemaining);
  }

  async getModelTargetedBalance(organizationId: string, modelCatalogId: string): Promise<number> {
    await this.ensureModelCreditsLoaded();
    const mapObj = this.modelCreditsByOrg.get(organizationId) || {};
    return Number(mapObj[modelCatalogId]?.creditsRemaining || 0);
  }

  async grantModelTargetedCredits(
    organizationId: string,
    spec: {
      modelCatalogId: string;
      modelId: string;
      displayName: string;
      provider: DirectAiProvider;
    },
    creditsToAdd: number,
  ): Promise<ModelTargetedCreditAllocation> {
    await this.ensureModelCreditsLoaded();
    const mapObj = { ...(this.modelCreditsByOrg.get(organizationId) || {}) };
    const prev = mapObj[spec.modelCatalogId];
    const now = new Date().toISOString();
    const updated: ModelTargetedCreditAllocation = {
      modelCatalogId: spec.modelCatalogId,
      modelId: spec.modelId,
      displayName: spec.displayName,
      provider: spec.provider,
      creditsRemaining: Number((Number(prev?.creditsRemaining || 0) + Math.max(0, creditsToAdd)).toFixed(2)),
      totalPurchased: Number((Number(prev?.totalPurchased || 0) + Math.max(0, creditsToAdd)).toFixed(2)),
      updatedAt: now,
    };
    mapObj[spec.modelCatalogId] = updated;
    this.modelCreditsByOrg.set(organizationId, mapObj);
    await this.persistModelCredits();
    return updated;
  }

  async consumeModelTargetedCredits(
    organizationId: string,
    modelCatalogId: string,
    amount: number,
  ): Promise<{ consumed: boolean; remaining: number }> {
    await this.ensureModelCreditsLoaded();
    const mapObj = { ...(this.modelCreditsByOrg.get(organizationId) || {}) };
    const entry = mapObj[modelCatalogId];
    const cost = Math.max(0.01, Number(amount || 1));
    if (!entry || entry.creditsRemaining <= 0) {
      return { consumed: false, remaining: 0 };
    }
    const nextRemaining = Math.max(0, Number((entry.creditsRemaining - cost).toFixed(2)));
    mapObj[modelCatalogId] = {
      ...entry,
      creditsRemaining: nextRemaining,
      updatedAt: new Date().toISOString(),
    };
    this.modelCreditsByOrg.set(organizationId, mapObj);
    await this.persistModelCredits();
    return { consumed: true, remaining: nextRemaining };
  }

  async getOrganizationPlanRuntime(organizationId: string): Promise<{
    planTier: string;
    planSpec: AdminPlanSpec;
    entitlements: PlanModuleEntitlements;
    economyConfig: FreeTierEconomyConfig;
    microPassActive: boolean;
    microPassExpiresAt: string | null;
    microPassLabel: string | null;
    dailyUsed: number;
    claimedBonuses: string[];
    modelCreditBalances: ModelTargetedCreditAllocation[];
    minPaidPlanPriceEur: number;
    minPaidPlanPriceXof: number;
    minPaidPlanPriceUsd: number;
  }> {
    await Promise.all([
      this.ensurePlanMetaLoaded(),
      this.ensureMicroPassesLoaded(),
      this.ensureRevenueHunterAddonsLoaded(),
      this.ensureEarnedBonusesLoaded(),
      this.ensureModelCreditsLoaded(),
      this.ensureDailyUsageLoaded(),
    ]);
    const [snapshot, economyConfig, modelCreditBalances, activePlans] = await Promise.all([
      repository.getOrganizationQuotaSnapshot(organizationId).catch(() => null),
      this.getEconomyConfig(),
      this.listModelCreditBalances(organizationId),
      this.listPlans(false).catch(() => []),
    ]);
    const planTier = snapshot?.organization?.planTier || 'free';
    const planSpec = await this.getPlanById(planTier);
    const mp = this.activeMicroPasses.get(organizationId);
    const microPassActive = Boolean(mp && Date.parse(mp.expiresAt) > Date.now());
    const baseEntitlements = resolvePlanEntitlements(planSpec);

    const effectiveEntitlements: PlanModuleEntitlements = microPassActive
      ? {
          ...baseEntitlements,
          vaultEnabled: true,
          exportsEnabled: true,
          studioCreationEnabled: true,
          tutorEducationEnabled: true,
          enterpriseWorkforceEnabled: true,
          seoAuditEnabled: true,
          digitalTwinAllowed: true,
          exportWatermarkEnabled: false,
          sponsorBannerEnabled: false,
          dailyMissionCap: 0,
          allowedAiModelTiers: ['best_value_power', 'affordable_elite', 'premium_frontier'],
        }
      : baseEntitlements;

    const paidPlans = (activePlans || [])
      .filter((p) => Number(p.monthlyPriceEur) > 0)
      .sort((a, b) => Number(a.monthlyPriceEur) - Number(b.monthlyPriceEur));
    const minPaid = paidPlans[0];
    const minPaidPlanPriceEur = minPaid ? Number(minPaid.monthlyPriceEur) : 19;
    const minPaidPlanPriceXof = minPaid ? Number(minPaid.monthlyPriceXof) : 12500;
    const minPaidPlanPriceUsd = minPaid
      ? Number(minPaid.monthlyPriceUsd || Math.round(minPaid.monthlyPriceEur * 1.09))
      : 21;

    const today = new Date().toISOString().slice(0, 10);
    const counter = this.dailyUsageCounter.get(organizationId);
    const dailyUsed = counter && counter.date === today ? counter.count : 0;

    return {
      planTier: planSpec.id,
      planSpec,
      entitlements: effectiveEntitlements,
      economyConfig,
      microPassActive,
      microPassExpiresAt: microPassActive && mp ? mp.expiresAt : null,
      microPassLabel: microPassActive && mp ? mp.label : null,
      dailyUsed,
      claimedBonuses: this.earnedBonusesMap.get(organizationId) || [],
      modelCreditBalances,
      minPaidPlanPriceEur,
      minPaidPlanPriceXof,
      minPaidPlanPriceUsd,
    };
  }

  async assertPlanFeature(
    organizationId: string,
    feature: PlanFeatureKey,
    customErrorMessage?: string,
  ): Promise<PlanModuleEntitlements> {
    const runtime = await this.getOrganizationPlanRuntime(organizationId);
    if (!runtime.entitlements[feature]) {
      throw new Error(
        customErrorMessage ||
          `Cette fonctionnalité n’est pas incluse dans votre forfait actuel (« ${runtime.planSpec.name} »). Passez à une formule supérieure ou activez un Pass 24h.`,
      );
    }
    return runtime.entitlements;
  }

  async consumeDailyMissionSlot(
    organizationId: string,
    capOverride?: number,
  ): Promise<{ used: number; cap: number }> {
    const runtime = await this.getOrganizationPlanRuntime(organizationId);
    const cap =
      capOverride !== undefined
        ? Math.max(0, Number(capOverride))
        : Number(runtime.entitlements.dailyMissionCap || 0);
    if (cap <= 0 || runtime.microPassActive) {
      return { used: runtime.dailyUsed, cap: 0 };
    }
    const today = new Date().toISOString().slice(0, 10);
    const cur = this.dailyUsageCounter.get(organizationId);
    const nextCount = cur && cur.date === today ? cur.count + 1 : 1;
    if (nextCount > cap) {
      throw new Error(
        `Limite journalière du mode Découverte atteinte (${cap} requêtes/jour). Revenez demain, activez le ${runtime.economyConfig.microPassLabel} ou achetez des crédits pour un modèle précis.`,
      );
    }
    this.dailyUsageCounter.set(organizationId, { date: today, count: nextCount });
    await this.persistDailyUsage();
    return { used: nextCount, cap };
  }

  savePreviewTicketImage(
    organizationId: string,
    payload: { id: string; filename: string; mimeType: string; buffer: Buffer },
  ): void {
    if (this.previewTicketImages.size >= 100) {
      const oldestKey = this.previewTicketImages.keys().next().value;
      if (oldestKey) this.previewTicketImages.delete(oldestKey);
    }
    this.previewTicketImages.set(payload.id, {
      id: payload.id,
      organizationId,
      filename: payload.filename,
      mimeType: payload.mimeType,
      sizeBytes: payload.buffer.byteLength,
      buffer: payload.buffer,
    });
  }

  getPreviewTicketImage(organizationId: string, assetId: string, allowAnyOrg = false) {
    const entry = this.previewTicketImages.get(assetId);
    if (!entry) return null;
    if (!allowAnyOrg && entry.organizationId !== organizationId) return null;
    return entry;
  }

  setTicketMetadata(
    ticketId: string,
    meta: {
      category?: SupportTicket['category'];
      professionTarget?: string | null;
      professionTargetType?: SupportTicket['professionTargetType'];
      attachments?: SupportTicketAttachment[];
      isReadByAdmin?: boolean;
      isReadByUser?: boolean;
      creatorEmail?: string | null;
      creatorName?: string | null;
    },
  ): void {
    this.memFallback.ticketMetadata[ticketId] = {
      ...(this.memFallback.ticketMetadata[ticketId] || {}),
      ...meta,
    };
  }

  savePreviewTicket(ticket: SupportTicket): void {
    this.memFallback.previewTickets.unshift(ticket);
    this.setTicketMetadata(ticket.id, {
      category: ticket.category,
      professionTarget: ticket.professionTarget ?? null,
      professionTargetType: ticket.professionTargetType ?? null,
      attachments: ticket.attachments || [],
      isReadByAdmin: ticket.isReadByAdmin ?? false,
      isReadByUser: ticket.isReadByUser ?? true,
      creatorEmail: ticket.creatorEmail ?? null,
      creatorName: ticket.creatorName ?? null,
    });
  }

  listPreviewTickets(organizationId?: string): SupportTicket[] {
    return organizationId
      ? this.memFallback.previewTickets.filter((t) => t.organizationId === organizationId)
      : [...this.memFallback.previewTickets];
  }

  updatePreviewTicket(
    organizationId: string,
    ticketId: string,
    patch: { status?: SupportTicket['status']; adminResponse?: string; updatedAt: string },
  ): SupportTicket | null {
    const idx = this.memFallback.previewTickets.findIndex(
      (t) => t.id === ticketId && t.organizationId === organizationId,
    );
    if (idx === -1) return null;
    this.memFallback.previewTickets[idx] = {
      ...this.memFallback.previewTickets[idx],
      ...(patch.status ? { status: patch.status } : {}),
      ...(patch.adminResponse !== undefined ? { adminResponse: patch.adminResponse } : {}),
      updatedAt: patch.updatedAt,
    };
    return this.memFallback.previewTickets[idx];
  }

  async seedDefaultsToSupabaseIfEmpty(): Promise<void> {
    const admin = getSupabaseAdmin();
    if (!admin || this.seededSupabase) return;

    const defaults = buildDefaultState();
    try {
      const [
        { count: plansCount, error: pErr },
        { count: packsCount },
        { count: taxCount },
        { data: billingRow },
        { count: extCount },
        { count: swCount },
        { count: helpCount },
      ] = await Promise.all([
        admin.from('platform_plans').select('id', { count: 'exact', head: true }),
        admin.from('platform_credit_packs').select('id', { count: 'exact', head: true }),
        admin.from('platform_tax_rules').select('id', { count: 'exact', head: true }),
        admin.from('platform_billing_settings').select('id').eq('id', 'default').maybeSingle(),
        admin.from('platform_extensions').select('id', { count: 'exact', head: true }),
        admin.from('platform_software_catalog').select('id', { count: 'exact', head: true }),
        admin.from('platform_help_articles').select('id', { count: 'exact', head: true }),
      ]);

      if (pErr && isMissingSchemaTableError(pErr)) return;

      const ops: PromiseLike<unknown>[] = [];
      if ((plansCount || 0) === 0) {
        ops.push(admin.from('platform_plans').upsert(defaults.plans.map(planToRow), { onConflict: 'id' }));
      }
      if ((packsCount || 0) < defaults.creditPacks.length) {
        ops.push(admin.from('platform_credit_packs').upsert(defaults.creditPacks.map(packToRow), { onConflict: 'id' }));
      }
      if ((taxCount || 0) === 0) {
        ops.push(admin.from('platform_tax_rules').upsert(defaults.taxRules.map(taxToRow), { onConflict: 'id' }));
      }
      if (!billingRow) {
        ops.push(
          admin.from('platform_billing_settings').upsert(
            {
              id: 'default',
              billing_issuer: defaults.billingIssuer,
              gateway_overrides: defaults.gatewayOverrides,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'id' },
          ),
        );
      }
      if ((extCount || 0) === 0) {
        ops.push(admin.from('platform_extensions').upsert(defaults.extensions.map(extensionToRow), { onConflict: 'id' }));
      }
      if ((swCount || 0) === 0) {
        ops.push(admin.from('platform_software_catalog').upsert(defaults.software.map(softwareToRow), { onConflict: 'id' }));
      }
      if ((helpCount || 0) === 0) {
        ops.push(
          admin.from('platform_help_articles').upsert(
            defaults.helpArticles.map((h) => ({
              id: h.id,
              title: h.title,
              category: h.category,
              body: h.body,
              is_published: h.isPublished,
              sort_order: h.sortOrder,
              updated_at: h.updatedAt,
            })),
            { onConflict: 'id' },
          ),
        );
      }
      if (ops.length > 0) await Promise.all(ops);
      this.seededSupabase = true;
    } catch {
      // Allow retry if table creation happens right after
    }
  }

  // ==================== PLANS ====================

  async listPlans(includeInactive = false): Promise<AdminPlanSpec[]> {
    await this.ensurePlanMetaLoaded();
    const admin = getSupabaseAdmin();
    if (admin) {
      await this.seedDefaultsToSupabaseIfEmpty();
      const { data, error } = await admin
        .from('platform_plans')
        .select('*')
        .order('sort_order', { ascending: true });
      if (!error && data) {
        const mapped = data.map(mapPlanRow).map((p) => this.hydratePlan(p));
        return includeInactive ? mapped : mapped.filter((p) => p.isActive);
      }
    }
    const sorted = [...this.memFallback.plans]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((p) => this.hydratePlan(p));
    return includeInactive ? sorted : sorted.filter((p) => p.isActive);
  }

  async getPlanById(id: string): Promise<AdminPlanSpec> {
    const plans = await this.listPlans(true);
    return plans.find((p) => p.id === id) || plans[0];
  }

  async upsertPlan(input: Partial<AdminPlanSpec> & { name: string }): Promise<AdminPlanSpec> {
    await this.ensurePlanMetaLoaded();
    const existingList = await this.listPlans(true);
    const now = new Date().toISOString();
    const safeId =
      (input.id || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_') || `plan_${crypto.randomUUID().slice(0, 6)}`;

    const existing = existingList.find((p) => p.id === safeId);
    const mergedCustomOptions = Array.isArray(input.customOptions)
      ? input.customOptions
          .map((opt, idx) => ({
            id: String(opt.id || `opt-${safeId}-${idx + 1}`),
            label: String(opt.label || '').trim(),
            enabled: Boolean(opt.enabled),
            linkedFeature: (opt.linkedFeature || 'none') as PlanCustomOption['linkedFeature'],
            valueBadge: opt.valueBadge ? String(opt.valueBadge).trim() : undefined,
          }))
          .filter((opt) => opt.label.length > 0)
      : existing?.customOptions;

    const resolvedEntitlements = resolvePlanEntitlements({
      id: safeId,
      byomAllowed: input.byomAllowed ?? input.entitlements?.byomAllowed ?? existing?.byomAllowed,
      digitalTwinAllowed:
        input.digitalTwinAllowed ?? input.entitlements?.digitalTwinAllowed ?? existing?.digitalTwinAllowed,
      entitlements: input.entitlements || existing?.entitlements,
      customOptions: mergedCustomOptions,
    });

    const syncedHighlights =
      mergedCustomOptions && mergedCustomOptions.length > 0
        ? mergedCustomOptions
            .filter((o) => o.enabled)
            .map((o) => (o.valueBadge ? `${o.label} (${o.valueBadge})` : o.label))
        : Array.isArray(input.highlights)
          ? input.highlights.map((h) => String(h).trim()).filter(Boolean)
          : [];

    const nextPlan: AdminPlanSpec = {
      id: safeId,
      name: String(input.name).trim(),
      badge: input.badge !== undefined ? String(input.badge).trim() : '',
      monthlyPriceEur: Math.max(0, Number(input.monthlyPriceEur ?? 0)),
      monthlyPriceXof: Math.max(0, Number(input.monthlyPriceXof ?? 0)),
      monthlyPriceUsd: Math.max(
        0,
        Number(input.monthlyPriceUsd ?? Math.round(Number(input.monthlyPriceEur ?? 0) * 1.09)),
      ),
      annualDiscountPercent: Math.min(80, Math.max(0, Number(input.annualDiscountPercent ?? 20))),
      maxAgents: Math.max(1, Number(input.maxAgents ?? 15)),
      monthlyIncludedCredits: Math.max(0, Number(input.monthlyIncludedCredits ?? (safeId === 'free' ? 0 : 50))),
      maxOrganizations: Math.max(1, Number(input.maxOrganizations ?? 1)),
      byomAllowed: resolvedEntitlements.byomAllowed,
      digitalTwinAllowed: resolvedEntitlements.digitalTwinAllowed,
      highlights: syncedHighlights,
      entitlements: resolvedEntitlements,
      customOptions: mergedCustomOptions,
      isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
      isPopular: Boolean(input.isPopular),
      sortOrder: Number(input.sortOrder ?? (existingList.length + 1) * 10),
      updatedAt: now,
    };

    this.planMetaRegistry[safeId] = {
      entitlements: resolvedEntitlements,
      customOptions: mergedCustomOptions,
    };
    await this.savePlanMetaRegistry();

    const admin = getSupabaseAdmin();
    if (admin) {
      await this.seedDefaultsToSupabaseIfEmpty();
      const { data, error } = await admin
        .from('platform_plans')
        .upsert(planToRow(nextPlan), { onConflict: 'id' })
        .select('*')
        .single();
      if (!error && data) return this.hydratePlan(mapPlanRow(data));
      if (error && !isMissingSchemaTableError(error)) {
        throw new Error(error.message);
      }
    }

    const idx = this.memFallback.plans.findIndex((p) => p.id === safeId);
    if (idx >= 0) this.memFallback.plans[idx] = nextPlan;
    else this.memFallback.plans.push(nextPlan);
    return this.hydratePlan(nextPlan);
  }

  async duplicatePlan(sourceId: string): Promise<AdminPlanSpec> {
    const plans = await this.listPlans(true);
    const src = plans.find((p) => p.id === sourceId);
    if (!src) throw new Error('Forfait source introuvable.');
    return this.upsertPlan({
      ...src,
      id: `${src.id}_copie_${Date.now().toString(36).slice(-4)}`,
      name: `${src.name} (Copie)`,
      isPopular: false,
      sortOrder: src.sortOrder + 5,
      highlights: [...src.highlights],
      entitlements: src.entitlements ? { ...src.entitlements } : undefined,
      customOptions: src.customOptions ? src.customOptions.map((o) => ({ ...o })) : undefined,
    });
  }

  async deletePlan(id: string): Promise<void> {
    const plans = await this.listPlans(true);
    if (plans.length <= 1) {
      throw new Error('Au moins un forfait actif doit rester configuré sur la plateforme.');
    }
    const admin = getSupabaseAdmin();
    if (admin) {
      const { error } = await admin.from('platform_plans').delete().eq('id', id);
      if (error && !isMissingSchemaTableError(error)) {
        throw new Error(error.message);
      }
    }
    this.memFallback.plans = this.memFallback.plans.filter((p) => p.id !== id);
    delete this.planMetaRegistry[id];
    await this.savePlanMetaRegistry();
  }

  // ==================== CREDIT PACKS ====================

  async listCreditPacks(includeInactive = false): Promise<CreditPackConfig[]> {
    const admin = getSupabaseAdmin();
    if (admin) {
      await this.seedDefaultsToSupabaseIfEmpty();
      const { data, error } = await admin
        .from('platform_credit_packs')
        .select('*')
        .order('sort_order', { ascending: true });
      if (!error && data) {
        const mapped = data.map(mapPackRow);
        const knownIds = new Set(mapped.map((p) => p.id));
        const missingDefaults = buildDefaultState().creditPacks.filter((p) => !knownIds.has(p.id));
        const combined = [...mapped, ...missingDefaults].sort((a, b) => a.sortOrder - b.sortOrder);
        return includeInactive ? combined : combined.filter((p) => p.isActive);
      }
    }
    const defaults = buildDefaultState().creditPacks;
    const knownMemIds = new Set(this.memFallback.creditPacks.map((p) => p.id));
    const missingMem = defaults.filter((p) => !knownMemIds.has(p.id));
    if (missingMem.length > 0) {
      this.memFallback.creditPacks.push(...missingMem);
    }
    const sorted = [...this.memFallback.creditPacks].sort((a, b) => a.sortOrder - b.sortOrder);
    return includeInactive ? sorted : sorted.filter((p) => p.isActive);
  }

  async upsertCreditPack(input: Partial<CreditPackConfig> & { label: string }): Promise<CreditPackConfig> {
    const list = await this.listCreditPacks(true);
    const safeId =
      (input.id || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_') || `pack_${crypto.randomUUID().slice(0, 6)}`;
    const pack: CreditPackConfig = {
      id: safeId,
      label: String(input.label).trim(),
      credits: Math.max(1, Number(input.credits ?? 50)),
      bonusCredits: Math.max(0, Number(input.bonusCredits ?? 0)),
      amountXof: Math.max(0, Number(input.amountXof ?? 5000)),
      amountEur: Math.max(0, Number(input.amountEur ?? 8)),
      amountUsd: Math.max(0, Number(input.amountUsd ?? Math.round(Number(input.amountEur ?? 8) * 1.1))),
      badge: input.badge !== undefined ? String(input.badge).trim() : '',
      isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
      sortOrder: Number(input.sortOrder ?? (list.length + 1) * 10),
    };

    const admin = getSupabaseAdmin();
    if (admin) {
      await this.seedDefaultsToSupabaseIfEmpty();
      const { data, error } = await admin
        .from('platform_credit_packs')
        .upsert(packToRow(pack), { onConflict: 'id' })
        .select('*')
        .single();
      if (!error && data) return mapPackRow(data);
      if (error && !isMissingSchemaTableError(error)) throw new Error(error.message);
    }

    const idx = this.memFallback.creditPacks.findIndex((p) => p.id === safeId);
    if (idx >= 0) this.memFallback.creditPacks[idx] = pack;
    else this.memFallback.creditPacks.push(pack);
    return pack;
  }

  async duplicateCreditPack(sourceId: string): Promise<CreditPackConfig> {
    const list = await this.listCreditPacks(true);
    const src = list.find((p) => p.id === sourceId);
    if (!src) throw new Error('Pack source introuvable.');
    return this.upsertCreditPack({
      ...src,
      id: `${src.id}_${Date.now().toString(36).slice(-4)}`,
      label: `${src.label} (Copie)`,
      sortOrder: src.sortOrder + 5,
    });
  }

  async deleteCreditPack(id: string): Promise<void> {
    const admin = getSupabaseAdmin();
    if (admin) {
      const { error } = await admin.from('platform_credit_packs').delete().eq('id', id);
      if (error && !isMissingSchemaTableError(error)) throw new Error(error.message);
    }
    this.memFallback.creditPacks = this.memFallback.creditPacks.filter((p) => p.id !== id);
  }

  // ==================== TAXES, BILLING ISSUER & GATEWAYS ====================

  private async readBillingSettingsFromDb(): Promise<{
    billingIssuer: BillingIssuerSettings;
    gatewayOverrides: AdminGatewayOverrides;
    hasCustomFeexpayKey: boolean;
  }> {
    const defaults = buildDefaultState();
    const admin = getSupabaseAdmin();
    if (admin) {
      await this.seedDefaultsToSupabaseIfEmpty();
      const [{ data }, feexpaySecret] = await Promise.all([
        admin.from('platform_billing_settings').select('*').eq('id', 'default').maybeSingle(),
        readVaultSecret({
          organizationId: PLATFORM_VAULT_SCOPE,
          kind: 'gateway_secret',
          targetId: 'feexpay_api_key',
        }),
      ]);
      if (data) {
        return {
          billingIssuer: { ...defaults.billingIssuer, ...(data.billing_issuer || {}) },
          gatewayOverrides: { ...defaults.gatewayOverrides, ...(data.gateway_overrides || {}) },
          hasCustomFeexpayKey: Boolean(feexpaySecret),
        };
      }
    }
    return {
      billingIssuer: this.memFallback.billingIssuer,
      gatewayOverrides: this.memFallback.gatewayOverrides,
      hasCustomFeexpayKey: Boolean(this.memFallback.gatewaySecrets.feexpayApiKey),
    };
  }

  async listTaxRules(): Promise<TaxRuleSpec[]> {
    const admin = getSupabaseAdmin();
    if (admin) {
      await this.seedDefaultsToSupabaseIfEmpty();
      const { data, error } = await admin.from('platform_tax_rules').select('*').order('country_name');
      if (!error && data) return data.map(mapTaxRow);
    }
    return this.memFallback.taxRules;
  }

  async getBillingConfig() {
    const [taxRules, settings] = await Promise.all([
      this.listTaxRules(),
      this.readBillingSettingsFromDb(),
    ]);
    return {
      taxRules,
      billingIssuer: settings.billingIssuer,
      gatewayOverrides: settings.gatewayOverrides,
      hasCustomFeexpayKey: settings.hasCustomFeexpayKey,
    };
  }

  async getEffectiveTreasuryAndReadiness() {
    const settings = await this.readBillingSettingsFromDb();
    const g = settings.gatewayOverrides;
    const vaultFeexpayKey = await readVaultSecret({
      organizationId: PLATFORM_VAULT_SCOPE,
      kind: 'gateway_secret',
      targetId: 'feexpay_api_key',
    });

    const envFeexpayKey = (process.env.FEEXPAY_API_KEY || '').trim();
    const envFeexpayShop = (process.env.FEEXPAY_SHOP_ID || '').trim();
    const envBankIban = (process.env.BANK_TRANSFER_IBAN || '').trim();
    const envCryptoAddr = (process.env.CRYPTO_TREASURY_ADDRESS || '').trim();

    const effectiveFeexpayKey = (
      vaultFeexpayKey ||
      this.memFallback.gatewaySecrets.feexpayApiKey ||
      envFeexpayKey
    ).trim();
    const effectiveFeexpayShop = (g.feexpayShopId || envFeexpayShop).trim();
    const effectiveBankIban = (g.bankIban || envBankIban).trim();
    const effectiveCryptoAddr = (g.cryptoAddress || envCryptoAddr).trim();

    const feexpayConfigured =
      g.feexpayEnabled === false ? false : Boolean(effectiveFeexpayKey && effectiveFeexpayShop);
    const bankTransferConfigured =
      g.bankTransferEnabled === false ? false : Boolean(effectiveBankIban);
    const cryptoTreasuryConfigured =
      g.cryptoEnabled === false ? false : Boolean(effectiveCryptoAddr);

    const missingSecrets: string[] = [];
    if (!feexpayConfigured) missingSecrets.push('FEEXPAY_API_KEY / SHOP_ID');
    if (!bankTransferConfigured) missingSecrets.push('BANK_TRANSFER_IBAN');
    if (!cryptoTreasuryConfigured) missingSecrets.push('CRYPTO_TREASURY_ADDRESS');

    const isSandbox =
      effectiveFeexpayKey.startsWith('test_key_') ||
      effectiveFeexpayShop.startsWith('test_') ||
      process.env.FEEXPAY_SANDBOX === 'true';

    return {
      readiness: {
        feexpayConfigured,
        feexpayShopId: effectiveFeexpayShop || null,
        feexpayIsSandbox: isSandbox,
        bankTransferConfigured,
        cryptoTreasuryConfigured,
        missingSecrets,
      },
      feexpayInfo: {
        isConfigured: feexpayConfigured,
        shopId: effectiveFeexpayShop || null,
        isSandbox,
        supportedMethods: ['mobile_money', 'card'],
        supportedCurrencies: ['XOF', 'EUR', 'USD'],
        availableOperatorsByCountry: [
          { country: 'Bénin', code: 'BJ', prefix: '+229', operators: ['MTN', 'Moov', 'Celtiis'] },
          { country: 'Côte d’Ivoire', code: 'CI', prefix: '+225', operators: ['Orange', 'MTN', 'Moov', 'Wave'] },
          { country: 'Togo', code: 'TG', prefix: '+228', operators: ['Togocom T-Money', 'Moov'] },
          { country: 'Sénégal', code: 'SN', prefix: '+221', operators: ['Orange', 'Wave', 'Free'] },
          { country: 'Burkina Faso', code: 'BF', prefix: '+226', operators: ['Orange', 'Moov'] },
          { country: 'Congo', code: 'CG', prefix: '+242', operators: ['MTN', 'Airtel'] },
          { country: 'Mali', code: 'ML', prefix: '+223', operators: ['Orange', 'Moov'] },
        ],
      },
      credentials: {
        effectiveFeexpayKey,
        effectiveFeexpayShop,
      },
      treasury: {
        bankAccountHolder:
          (g.bankAccountHolder || process.env.BANK_TRANSFER_HOLDER || '').trim() || null,
        bankName: (g.bankName || '').trim() || null,
        bankIbanMasked: effectiveBankIban || null,
        bankBic: (g.bankBic || process.env.BANK_TRANSFER_BIC || '').trim() || null,
        cryptoNetwork: (
          g.cryptoNetwork ||
          process.env.CRYPTO_TREASURY_NETWORK ||
          'Polygon / Base USDC'
        ).trim(),
        cryptoAddress: effectiveCryptoAddr || null,
      },
    };
  }

  async updateBillingIssuer(patch: Partial<BillingIssuerSettings>): Promise<BillingIssuerSettings> {
    const current = await this.readBillingSettingsFromDb();
    const next: BillingIssuerSettings = {
      ...current.billingIssuer,
      ...patch,
      nextInvoiceNumber: Math.max(1, Number(patch.nextInvoiceNumber ?? current.billingIssuer.nextInvoiceNumber)),
    };
    const admin = getSupabaseAdmin();
    if (admin) {
      await this.seedDefaultsToSupabaseIfEmpty();
      const { error } = await admin.from('platform_billing_settings').upsert(
        {
          id: 'default',
          billing_issuer: next,
          gateway_overrides: current.gatewayOverrides,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
      );
      if (error && !isMissingSchemaTableError(error)) throw new Error(error.message);
    }
    this.memFallback.billingIssuer = next;
    return next;
  }

  async updateGatewayOverrides(
    patch: AdminGatewayOverrides & { feexpayApiKeyPlain?: string },
  ): Promise<AdminGatewayOverrides> {
    const current = await this.readBillingSettingsFromDb();
    const { feexpayApiKeyPlain, ...clean } = patch;
    const nextOverrides: AdminGatewayOverrides = { ...current.gatewayOverrides, ...clean };

    if (feexpayApiKeyPlain && feexpayApiKeyPlain.trim()) {
      const k = feexpayApiKeyPlain.trim();
      const masked = await storeVaultSecret({
        organizationId: PLATFORM_VAULT_SCOPE,
        kind: 'gateway_secret',
        targetId: 'feexpay_api_key',
        plaintext: k,
      });
      this.memFallback.gatewaySecrets.feexpayApiKey = k;
      nextOverrides.feexpayApiKeyMasked = masked || `${k.slice(0, 4)}••••${k.slice(-4)}`;
    }

    const admin = getSupabaseAdmin();
    if (admin) {
      await this.seedDefaultsToSupabaseIfEmpty();
      const { error } = await admin.from('platform_billing_settings').upsert(
        {
          id: 'default',
          billing_issuer: current.billingIssuer,
          gateway_overrides: nextOverrides,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
      );
      if (error && !isMissingSchemaTableError(error)) throw new Error(error.message);
    }

    this.memFallback.gatewayOverrides = nextOverrides;
    return nextOverrides;
  }

  async upsertTaxRule(rule: Partial<TaxRuleSpec> & { countryCode: string; taxName: string }): Promise<TaxRuleSpec> {
    const id = rule.id?.trim() || `tax-${rule.countryCode.toLowerCase()}-${Date.now().toString(36).slice(-3)}`;
    const next: TaxRuleSpec = {
      id,
      countryCode: rule.countryCode.trim().toUpperCase(),
      countryName: (rule.countryName || rule.countryCode).trim(),
      taxName: rule.taxName.trim(),
      ratePercent: Math.max(0, Math.min(100, Number(rule.ratePercent ?? 0))),
      appliesToIndividuals: rule.appliesToIndividuals !== undefined ? Boolean(rule.appliesToIndividuals) : true,
      appliesToBusinesses: rule.appliesToBusinesses !== undefined ? Boolean(rule.appliesToBusinesses) : true,
      isActive: rule.isActive !== undefined ? Boolean(rule.isActive) : true,
      notes: rule.notes ? String(rule.notes).trim() : '',
    };

    const admin = getSupabaseAdmin();
    if (admin) {
      await this.seedDefaultsToSupabaseIfEmpty();
      const { data, error } = await admin
        .from('platform_tax_rules')
        .upsert(taxToRow(next), { onConflict: 'id' })
        .select('*')
        .single();
      if (!error && data) return mapTaxRow(data);
      if (error && !isMissingSchemaTableError(error)) throw new Error(error.message);
    }

    const idx = this.memFallback.taxRules.findIndex((r) => r.id === id);
    if (idx >= 0) this.memFallback.taxRules[idx] = next;
    else this.memFallback.taxRules.push(next);
    return next;
  }

  async deleteTaxRule(id: string): Promise<void> {
    const admin = getSupabaseAdmin();
    if (admin) {
      const { error } = await admin.from('platform_tax_rules').delete().eq('id', id);
      if (error && !isMissingSchemaTableError(error)) throw new Error(error.message);
    }
    this.memFallback.taxRules = this.memFallback.taxRules.filter((r) => r.id !== id);
  }

  // ==================== INVOICES & GLOBAL PAYMENTS ====================

  async listInvoices(): Promise<InvoiceRecord[]> {
    const admin = getSupabaseAdmin();
    if (admin) {
      const [invRes, logRes] = await Promise.all([
        admin.from('platform_invoices').select('*').order('issued_at', { ascending: false }).limit(200),
        admin
          .from('audit_logs')
          .select('target_id, metadata, created_at')
          .eq('action', 'invoice.duplicate_emailed')
          .order('created_at', { ascending: false })
          .limit(200),
      ]);
      if (!logRes.error && Array.isArray(logRes.data)) {
        for (const l of logRes.data as any[]) {
          if (l.target_id && !invoiceEmailLog.has(String(l.target_id))) {
            invoiceEmailLog.set(String(l.target_id), String(l.metadata?.sentAt || l.created_at));
          }
        }
      }
      if (!invRes.error && invRes.data) return invRes.data.map(mapInvoiceRow);
    }
    return [...this.memFallback.invoices]
      .map((inv) => ({
        ...inv,
        duplicateEmailedAt: inv.duplicateEmailedAt || invoiceEmailLog.get(inv.id) || null,
      }))
      .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
  }

  async getInvoiceById(id: string): Promise<InvoiceRecord | null> {
    const list = await this.listInvoices();
    return list.find((i) => i.id === id) || null;
  }

  async resolveOrganizationInvoiceContext(organizationId: string): Promise<{
    organizationName: string;
    country: string;
    taxRatePercent: number;
    taxName: string;
    ownerEmail?: string;
  }> {
    let organizationName = organizationId;
    let country = 'FR';
    let ownerEmail: string | undefined;

    const admin = getSupabaseAdmin();
    if (admin) {
      const { data: org } = await admin
        .from('organizations')
        .select('id, name, country, owner_user_id')
        .eq('id', organizationId)
        .maybeSingle();
      if (org) {
        organizationName = org.name || organizationId;
        country = String(org.country || 'FR').toUpperCase();
        if (org.owner_user_id) {
          const allOrgs = await this.listAllOrganizations().catch(() => []);
          const matched = allOrgs.find((o) => o.id === organizationId);
          ownerEmail = matched?.ownerEmail || undefined;
        }
      }
    }

    const rules = await this.listTaxRules().catch(() => []);
    const activeRule =
      rules.find((r) => r.isActive && r.countryCode.toUpperCase() === country) ||
      rules.find((r) => r.isActive && ['ALL', 'DEFAULT', 'GLOBAL'].includes(r.countryCode.toUpperCase())) ||
      rules.find((r) => r.isActive);

    return {
      organizationName,
      country,
      taxRatePercent: activeRule ? Number(activeRule.ratePercent || 0) : 0,
      taxName: activeRule ? activeRule.taxName : 'Exonéré (0%)',
      ownerEmail,
    };
  }

  async createInvoice(input: {
    organizationId: string;
    organizationName: string;
    customerEmail?: string;
    paymentOrderId?: string | null;
    type?: 'invoice' | 'credit_note';
    description: string;
    subtotal: number;
    taxRatePercent?: number;
    taxName?: string;
    currency?: string;
    status?: InvoiceRecord['status'];
    notes?: string;
  }): Promise<InvoiceRecord> {
    const settings = await this.readBillingSettingsFromDb();
    const num = settings.billingIssuer.nextInvoiceNumber;
    await this.updateBillingIssuer({ nextInvoiceNumber: num + 1 });

    const prefix = input.type === 'credit_note' ? 'AV-' : settings.billingIssuer.invoicePrefix || 'INV-';
    const invoiceNumber = `${prefix}${String(num).padStart(5, '0')}`;
    const rate = Math.max(0, Number(input.taxRatePercent ?? 0));
    const sub = Number(input.subtotal || 0);
    const taxAmount = Number(((sub * rate) / 100).toFixed(2));
    const totalAmount = Number((sub + taxAmount).toFixed(2));
    const now = new Date().toISOString();

    const record: InvoiceRecord = {
      id: crypto.randomUUID(),
      invoiceNumber,
      organizationId: input.organizationId,
      organizationName: input.organizationName,
      customerEmail: input.customerEmail,
      paymentOrderId: input.paymentOrderId || null,
      type: input.type || 'invoice',
      description: input.description.trim(),
      subtotal: sub,
      taxName: input.taxName || (rate > 0 ? `TVA ${rate}%` : 'Exonéré (0%)'),
      taxRatePercent: rate,
      taxAmount,
      totalAmount,
      currency: input.currency || settings.billingIssuer.defaultCurrency || 'EUR',
      status: input.status || 'issued',
      issuedAt: now,
      paidAt: input.status === 'paid' ? now : null,
      duplicateEmailedAt: null,
      notes: input.notes,
    };

    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('platform_invoices')
        .insert({
          id: record.id,
          invoice_number: record.invoiceNumber,
          organization_id: record.organizationId,
          organization_name: record.organizationName,
          customer_email: record.customerEmail || null,
          payment_order_id: record.paymentOrderId || null,
          invoice_type: record.type,
          description: record.description,
          subtotal: record.subtotal,
          tax_name: record.taxName,
          tax_rate_percent: record.taxRatePercent,
          tax_amount: record.taxAmount,
          total_amount: record.totalAmount,
          currency: record.currency,
          status: record.status,
          issued_at: record.issuedAt,
          paid_at: record.paidAt,
          notes: record.notes || null,
        })
        .select('*')
        .single();
      if (!error && data) return mapInvoiceRow(data);
      if (error && !isMissingSchemaTableError(error)) throw new Error(error.message);
    }

    this.memFallback.invoices.unshift(record);
    return record;
  }

  async updateInvoiceStatus(
    id: string,
    status: InvoiceRecord['status'],
    notes?: string,
  ): Promise<InvoiceRecord> {
    const paidAt = status === 'paid' ? new Date().toISOString() : undefined;
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('platform_invoices')
        .update({
          status,
          ...(paidAt ? { paid_at: paidAt } : {}),
          ...(notes !== undefined ? { notes } : {}),
        })
        .eq('id', id)
        .select('*')
        .single();
      if (!error && data) return mapInvoiceRow(data);
      if (error && !isMissingSchemaTableError(error)) throw new Error(error.message);
    }

    const idx = this.memFallback.invoices.findIndex((inv) => inv.id === id);
    if (idx === -1) throw new Error('Facture introuvable.');
    this.memFallback.invoices[idx] = {
      ...this.memFallback.invoices[idx],
      status,
      paidAt: status === 'paid' ? new Date().toISOString() : this.memFallback.invoices[idx].paidAt,
      duplicateEmailedAt:
        this.memFallback.invoices[idx].duplicateEmailedAt || invoiceEmailLog.get(id) || null,
      notes: notes !== undefined ? notes : this.memFallback.invoices[idx].notes,
    };
    return this.memFallback.invoices[idx];
  }

  async buildInvoicePdfBuffer(invoice: InvoiceRecord): Promise<Buffer> {
    const settings = await this.readBillingSettingsFromDb();
    const issuer = settings.billingIssuer;
    const statusLabel =
      invoice.status === 'paid'
        ? 'ACQUITTÉE / PAYÉE'
        : invoice.status === 'cancelled'
          ? 'ANNULÉE'
          : invoice.status === 'refunded'
            ? 'REMBOURSÉE'
            : 'ÉMISE (EN ATTENTE DE RÈGLEMENT)';

    return exportToPdfBuffer({
      title: `${invoice.type === 'credit_note' ? 'Avoir Officiel' : 'Facture Officielle'} ${invoice.invoiceNumber}`,
      subtitle: `Émis par ${issuer.companyName} · Statut : ${statusLabel}`,
      sections: [
        {
          heading: 'Émetteur & Informations Fiscales',
          body: [
            issuer.companyName,
            issuer.taxId,
            issuer.address,
            `Pays : ${issuer.country} | Contact : ${issuer.email}`,
          ]
            .filter(Boolean)
            .join('\n'),
        },
        {
          heading: 'Client Facturé',
          body: [
            `Organisation : ${invoice.organizationName} (${invoice.organizationId})`,
            invoice.customerEmail ? `E-mail de facturation : ${invoice.customerEmail}` : '',
            `Date d’émission : ${new Date(invoice.issuedAt).toLocaleString('fr-FR')}`,
            invoice.paidAt ? `Date d’acquittement : ${new Date(invoice.paidAt).toLocaleString('fr-FR')}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
        },
        {
          heading: 'Détail des Prestations & Montants',
          body: [
            `Prestation : ${invoice.description}`,
            `Sous-total HT : ${invoice.subtotal.toFixed(2)} ${invoice.currency}`,
            `${invoice.taxName} (${invoice.taxRatePercent}%) : ${invoice.taxAmount.toFixed(2)} ${invoice.currency}`,
            `Total TTC : ${invoice.totalAmount.toFixed(2)} ${invoice.currency}`,
            invoice.notes ? `Notes : ${invoice.notes}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
        },
        {
          heading: 'Mentions Légales',
          body: issuer.legalFooter,
        },
      ],
      sealMetadata: {
        issuer: issuer.companyName,
      },
    });
  }

  async sendInvoiceDuplicatePdfEmail(
    invoice: InvoiceRecord,
    overrideEmail?: string,
  ): Promise<{
    sent: boolean;
    previewMode: boolean;
    targetEmail: string | null;
    reason?: string;
    duplicateEmailedAt?: string | null;
  }> {
    let targetEmail = (overrideEmail || invoice.customerEmail || '').trim();
    if (!targetEmail) {
      const orgs = await this.listAllOrganizations().catch(() => []);
      const org = orgs.find((o) => o.id === invoice.organizationId);
      targetEmail = (org?.ownerEmail || '').trim();
    }
    if (!targetEmail || !targetEmail.includes('@')) {
      return {
        sent: false,
        previewMode: true,
        targetEmail: null,
        reason: 'Aucune adresse e-mail client renseignée sur cette organisation.',
      };
    }

    const pdfBuffer = await this.buildInvoicePdfBuffer(invoice);
    const provider = await authSecurityStore.getActiveEmailProviderRuntime();
    const subject = `Duplicata officiel — Facture ${invoice.invoiceNumber} (${invoice.totalAmount.toFixed(2)} ${invoice.currency})`;
    const text = [
      `Bonjour,`,
      ``,
      `Veuillez trouver ci-joint votre duplicata officiel scellé PDF pour la facture ${invoice.invoiceNumber}.`,
      `Prestation : ${invoice.description}`,
      `Montant TTC : ${invoice.totalAmount.toFixed(2)} ${invoice.currency}`,
      `Statut : ${invoice.status}`,
      ``,
      `Cordialement,`,
      `Service Facturation — Geniis`,
    ].join('\n');
    const html = `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:20px;border:1px solid #e2e8f0;border-radius:12px;">
      <h2 style="color:#0f172a;margin:0 0 8px;">Facture ${invoice.invoiceNumber}</h2>
      <p style="color:#334155;font-size:14px;">Veuillez trouver en pièce jointe le duplicata PDF scellé de votre facture.</p>
      <p style="color:#0f172a;font-size:14px;"><strong>Prestation :</strong> ${invoice.description}<br/><strong>Total TTC :</strong> ${invoice.totalAmount.toFixed(2)} ${invoice.currency}</p>
    </div>`;

    const dispatchRes = await dispatchTransactionalEmail(provider, {
      to: targetEmail,
      subject,
      text,
      html,
      purpose: 'invoice_duplicate',
      attachments: [
        {
          filename: `facture-${invoice.invoiceNumber}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf',
        },
      ],
    });

    if (dispatchRes.dispatched) {
      const nowIso = new Date().toISOString();
      invoiceEmailLog.set(invoice.id, nowIso);
      const admin = getSupabaseAdmin();
      if (admin) {
        await admin
          .from('audit_logs')
          .insert({
            organization_id: invoice.organizationId,
            actor_type: 'system',
            actor_id: 'billing-mailer',
            action: 'invoice.duplicate_emailed',
            target_type: 'platform_invoice',
            target_id: invoice.id,
            risk_class: 'A',
            decision: 'allowed',
            metadata: { sentAt: nowIso, targetEmail, invoiceNumber: invoice.invoiceNumber },
          })
          .then(() => undefined, () => undefined);
      }
      const idx = this.memFallback.invoices.findIndex((i) => i.id === invoice.id);
      if (idx >= 0) {
        this.memFallback.invoices[idx] = {
          ...this.memFallback.invoices[idx],
          duplicateEmailedAt: nowIso,
        };
      }
      return {
        sent: true,
        previewMode: false,
        targetEmail,
        duplicateEmailedAt: nowIso,
      };
    }

    return {
      sent: false,
      previewMode: dispatchRes.previewMode,
      targetEmail,
      reason:
        dispatchRes.error ||
        (dispatchRes.previewMode
          ? 'Aucun fournisseur SMTP/Resend/Brevo actif : le PDF scellé reste téléchargeable directement.'
          : 'Échec de l’envoi e-mail.'),
    };
  }

  async listAllPaymentOrders(localPreviewOrders: PaymentOrder[] = []): Promise<PaymentOrder[]> {
    const admin = getSupabaseAdmin();
    if (!admin) return localPreviewOrders;
    const { data, error } = await admin
      .from('payment_orders')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(120);
    if (error && isMissingSchemaTableError(error)) return localPreviewOrders;
    if (error || !data) return localPreviewOrders;

    return data.map((r: any) => ({
      id: r.id,
      organizationId: r.organization_id,
      rail: r.rail,
      planOrPack: r.plan_or_pack,
      creditsToGrant: Number(r.credits_to_grant || 0),
      amount: Number(r.amount || 0),
      currency: r.currency,
      referenceCode: r.reference_code,
      gatewayTransactionId: r.gateway_transaction_id,
      cryptoNetwork: r.crypto_network,
      cryptoTxHash: r.crypto_tx_hash,
      proofR2AssetId: r.proof_r2_asset_id,
      status: r.status,
      statusNotes: r.status_notes,
      verifiedAt: r.verified_at,
      createdAt: r.created_at,
    }));
  }

  // ==================== EXTENSIONS & SOFTWARE CATALOG ====================

  async listExtensions(includeInactive = false): Promise<ManagedExtensionSpec[]> {
    const builtInDefaults = buildDefaultState().extensions;
    const mergeMissingBuiltIns = (existing: ManagedExtensionSpec[]): ManagedExtensionSpec[] => {
      const seenProviders = new Set(existing.map((e) => e.provider));
      const missing = builtInDefaults.filter((d) => !seenProviders.has(d.provider));
      return missing.length > 0 ? [...existing, ...missing] : existing;
    };

    const admin = getSupabaseAdmin();
    if (admin) {
      await this.seedDefaultsToSupabaseIfEmpty();
      const { data, error } = await admin.from('platform_extensions').select('*').order('label');
      if (!error && data) {
        const mapped = mergeMissingBuiltIns(data.map(mapExtensionRow));
        return includeInactive ? mapped : mapped.filter((e) => e.isActive);
      }
    }
    this.memFallback.extensions = mergeMissingBuiltIns(this.memFallback.extensions);
    return includeInactive
      ? this.memFallback.extensions
      : this.memFallback.extensions.filter((e) => e.isActive);
  }

  async upsertExtension(
    input: Partial<ManagedExtensionSpec> & { label: string; provider: string },
  ): Promise<ManagedExtensionSpec> {
    const list = await this.listExtensions(true);
    const cleanProvider = input.provider
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_');
    const id = input.id?.trim() || `ext-${cleanProvider}`;
    const prev = list.find((e) => e.id === id || e.provider === cleanProvider) || null;
    const next: ManagedExtensionSpec = {
      id: prev?.id || id,
      provider: cleanProvider,
      category: input.category || prev?.category || 'website_app',
      label: input.label.trim(),
      shortDesc: (input.shortDesc ?? prev?.shortDesc ?? 'Connecteur personnalisé configuré par l’administrateur.').trim(),
      defaultUrlPlaceholder: (
        input.defaultUrlPlaceholder ??
        prev?.defaultUrlPlaceholder ??
        'https://api.votre-service.com/v1'
      ).trim(),
      usernameLabel: (input.usernameLabel ?? prev?.usernameLabel ?? 'Identifiant / Compte').trim(),
      secretLabel: (input.secretLabel ?? prev?.secretLabel ?? 'Clé API / Token Bearer').trim(),
      setupSteps: Array.isArray(input.setupSteps)
        ? input.setupSteps.filter(Boolean)
        : prev?.setupSteps || [
            'Créez une clé API ou un jeton OAuth sur votre service.',
            'Saisissez l’URL HTTPS de base et le jeton ci-dessous.',
          ],
      availableScopes: Array.isArray(input.availableScopes)
        ? input.availableScopes.filter(Boolean)
        : prev?.availableScopes || ['create_draft', 'full_site_read', 'publish'],
      isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
      isBuiltIn: prev?.isBuiltIn ?? false,
      updatedAt: new Date().toISOString(),
    };

    const admin = getSupabaseAdmin();
    if (admin) {
      await this.seedDefaultsToSupabaseIfEmpty();
      const { data, error } = await admin
        .from('platform_extensions')
        .upsert(extensionToRow(next), { onConflict: 'id' })
        .select('*')
        .single();
      if (!error && data) return mapExtensionRow(data);
      if (error && !isMissingSchemaTableError(error)) throw new Error(error.message);
    }

    const idx = this.memFallback.extensions.findIndex((e) => e.id === next.id);
    if (idx >= 0) this.memFallback.extensions[idx] = next;
    else this.memFallback.extensions.unshift(next);
    return next;
  }

  async duplicateExtension(id: string): Promise<ManagedExtensionSpec> {
    const list = await this.listExtensions(true);
    const src = list.find((e) => e.id === id);
    if (!src) throw new Error('Extension introuvable.');
    const suffix = Date.now().toString(36).slice(-4);
    return this.upsertExtension({
      ...src,
      id: `${src.id}_copy_${suffix}`,
      provider: `${src.provider}_${suffix}`,
      label: `${src.label} (Copie)`,
      isBuiltIn: false,
    });
  }

  async deleteExtension(id: string): Promise<void> {
    const admin = getSupabaseAdmin();
    if (admin) {
      const { error } = await admin.from('platform_extensions').delete().eq('id', id);
      if (error && !isMissingSchemaTableError(error)) throw new Error(error.message);
    }
    this.memFallback.extensions = this.memFallback.extensions.filter((e) => e.id !== id);
  }

  async listSoftware(includeInactive = false): Promise<ManagedSoftwareSpec[]> {
    const builtInDefaults = buildDefaultState().software;
    const mergeMissingBuiltIns = (existing: ManagedSoftwareSpec[]): ManagedSoftwareSpec[] => {
      const seenIds = new Set(existing.map((sw) => sw.id));
      const missing = builtInDefaults.filter((d) => !seenIds.has(d.id));
      return missing.length > 0 ? [...existing, ...missing] : existing;
    };

    const admin = getSupabaseAdmin();
    if (admin) {
      await this.seedDefaultsToSupabaseIfEmpty();
      const { data, error } = await admin.from('platform_software_catalog').select('*').order('name');
      if (!error && data) {
        const mapped = mergeMissingBuiltIns(data.map(mapSoftwareRow));
        return includeInactive ? mapped : mapped.filter((sw) => sw.isActive);
      }
    }
    this.memFallback.software = mergeMissingBuiltIns(this.memFallback.software);
    return includeInactive
      ? this.memFallback.software
      : this.memFallback.software.filter((sw) => sw.isActive);
  }

  async upsertSoftware(
    input: Partial<ManagedSoftwareSpec> & { name: string; category: string },
  ): Promise<ManagedSoftwareSpec> {
    const list = await this.listSoftware(true);
    const safeId =
      (input.id || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_') || `sw_${crypto.randomUUID().slice(0, 6)}`;
    const prev = list.find((sw) => sw.id === safeId) || null;
    const next: ManagedSoftwareSpec = {
      id: safeId,
      name: input.name.trim(),
      category: input.category.trim(),
      platforms:
        Array.isArray(input.platforms) && input.platforms.length > 0
          ? input.platforms
          : prev?.platforms || ['windows', 'macos', 'web'],
      preferredLayer: input.preferredLayer || prev?.preferredLayer || 'native_api',
      fallbackLayer: input.fallbackLayer || prev?.fallbackLayer || 'extension',
      nativeProtocol: (input.nativeProtocol ?? prev?.nativeProtocol ?? 'REST / Plugin Bridge').trim(),
      defaultRiskClass: (['A', 'B', 'C', 'D', 'E'].includes(String(input.defaultRiskClass))
        ? input.defaultRiskClass
        : prev?.defaultRiskClass || 'B') as RiskClass,
      isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
      isBuiltIn: prev?.isBuiltIn ?? false,
      updatedAt: new Date().toISOString(),
    };

    const admin = getSupabaseAdmin();
    if (admin) {
      await this.seedDefaultsToSupabaseIfEmpty();
      const { data, error } = await admin
        .from('platform_software_catalog')
        .upsert(softwareToRow(next), { onConflict: 'id' })
        .select('*')
        .single();
      if (!error && data) return mapSoftwareRow(data);
      if (error && !isMissingSchemaTableError(error)) throw new Error(error.message);
    }

    const idx = this.memFallback.software.findIndex((sw) => sw.id === safeId);
    if (idx >= 0) this.memFallback.software[idx] = next;
    else this.memFallback.software.unshift(next);
    return next;
  }

  async duplicateSoftware(id: string): Promise<ManagedSoftwareSpec> {
    const list = await this.listSoftware(true);
    const src = list.find((sw) => sw.id === id);
    if (!src) throw new Error('Logiciel introuvable.');
    const suffix = Date.now().toString(36).slice(-4);
    return this.upsertSoftware({
      ...src,
      id: `${src.id}_${suffix}`,
      name: `${src.name} (Copie)`,
      isBuiltIn: false,
    });
  }

  async deleteSoftware(id: string): Promise<void> {
    const admin = getSupabaseAdmin();
    if (admin) {
      const { error } = await admin.from('platform_software_catalog').delete().eq('id', id);
      if (error && !isMissingSchemaTableError(error)) throw new Error(error.message);
    }
    this.memFallback.software = this.memFallback.software.filter((sw) => sw.id !== id);
  }

  // ==================== HELP ARTICLES & SUPPORT TICKETS ====================

  async listHelpArticles(onlyPublished = true): Promise<HelpArticleSpec[]> {
    const isHelpArticle = (a: HelpArticleSpec) =>
      !a.id.startsWith('grag-') && !String(a.category || '').startsWith('global_rag:');
    const admin = getSupabaseAdmin();
    if (admin) {
      await this.seedDefaultsToSupabaseIfEmpty();
      const { data, error } = await admin
        .from('platform_help_articles')
        .select('*')
        .order('sort_order', { ascending: true });
      if (!error && data) {
        const mapped = data.map(mapHelpRow).filter(isHelpArticle);
        return onlyPublished ? mapped.filter((a) => a.isPublished) : mapped;
      }
    }
    const sorted = [...this.memFallback.helpArticles]
      .filter(isHelpArticle)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    return onlyPublished ? sorted.filter((a) => a.isPublished) : sorted;
  }

  async upsertHelpArticle(
    input: Partial<HelpArticleSpec> & { title: string; body: string },
  ): Promise<HelpArticleSpec> {
    const list = await this.listHelpArticles(false);
    const id = input.id?.trim() || `guide-${crypto.randomUUID().slice(0, 6)}`;
    const next: HelpArticleSpec = {
      id,
      title: input.title.trim(),
      category: (input.category || 'Général').trim(),
      body: input.body.trim(),
      isPublished: input.isPublished !== undefined ? Boolean(input.isPublished) : true,
      sortOrder: Number(input.sortOrder ?? (list.length + 1) * 10),
      updatedAt: new Date().toISOString(),
    };

    const admin = getSupabaseAdmin();
    if (admin) {
      await this.seedDefaultsToSupabaseIfEmpty();
      const { data, error } = await admin
        .from('platform_help_articles')
        .upsert(
          {
            id: next.id,
            title: next.title,
            category: next.category,
            body: next.body,
            is_published: next.isPublished,
            sort_order: next.sortOrder,
            updated_at: next.updatedAt,
          },
          { onConflict: 'id' },
        )
        .select('*')
        .single();
      if (!error && data) return mapHelpRow(data);
      if (error && !isMissingSchemaTableError(error)) throw new Error(error.message);
    }

    const idx = this.memFallback.helpArticles.findIndex((a) => a.id === id);
    if (idx >= 0) this.memFallback.helpArticles[idx] = next;
    else this.memFallback.helpArticles.push(next);
    return next;
  }

  async deleteHelpArticle(id: string): Promise<void> {
    const admin = getSupabaseAdmin();
    if (admin) {
      const { error } = await admin.from('platform_help_articles').delete().eq('id', id);
      if (error && !isMissingSchemaTableError(error)) throw new Error(error.message);
    }
    this.memFallback.helpArticles = this.memFallback.helpArticles.filter((a) => a.id !== id);
  }

  async enrichTicketsWithReplies(
    tickets: SupportTicket[],
    orgNameMap: Record<string, string> = {},
  ): Promise<AdminSupportTicketView[]> {
    const repliesByTicket = new Map<string, SupportReplyMessage[]>();
    const admin = getSupabaseAdmin();
    if (admin && tickets.length > 0) {
      const ticketIds = tickets.map((t) => t.id);
      const { data, error } = await admin
        .from('support_ticket_replies')
        .select('*')
        .in('ticket_id', ticketIds)
        .order('created_at', { ascending: true });
      if (!error && data) {
        for (const r of data) {
          const list = repliesByTicket.get(r.ticket_id) || [];
          list.push({
            id: r.id,
            ticketId: r.ticket_id,
            authorName: r.author_name,
            authorRole: r.author_role,
            content: r.content,
            isInternalNote: Boolean(r.is_internal_note),
            createdAt: r.created_at,
          });
          repliesByTicket.set(r.ticket_id, list);
        }
      }
    }

    return tickets.map((t) => {
      const ov = this.memFallback.ticketAdminOverrides[t.id] || {};
      const meta = this.memFallback.ticketMetadata[t.id] || {};
      const dbReplies = repliesByTicket.get(t.id);
      const replies = dbReplies || this.memFallback.ticketReplies[t.id] || [];
      return {
        ...t,
        category: meta.category || t.category,
        professionTarget: t.professionTarget ?? meta.professionTarget ?? null,
        professionTargetType: t.professionTargetType ?? meta.professionTargetType ?? null,
        attachments:
          Array.isArray(t.attachments) && t.attachments.length > 0
            ? t.attachments
            : meta.attachments || [],
        isReadByAdmin:
          meta.isReadByAdmin !== undefined
            ? meta.isReadByAdmin
            : t.isReadByAdmin !== undefined
              ? t.isReadByAdmin
              : false,
        isReadByUser:
          meta.isReadByUser !== undefined
            ? meta.isReadByUser
            : t.isReadByUser !== undefined
              ? t.isReadByUser
              : true,
        creatorEmail: t.creatorEmail ?? meta.creatorEmail ?? null,
        creatorName: t.creatorName ?? meta.creatorName ?? null,
        status: ov.status || t.status,
        priority: ov.priority || t.priority,
        adminResponse: ov.adminResponse ?? t.adminResponse,
        organizationName: orgNameMap[t.organizationId] || t.organizationId,
        replies,
      };
    });
  }

  async addTicketReply(input: {
    ticketId: string;
    authorName: string;
    authorRole: 'admin' | 'user';
    content: string;
    isInternalNote?: boolean;
    nextStatus?: SupportTicket['status'];
    nextPriority?: SupportTicket['priority'];
  }): Promise<SupportReplyMessage> {
    const now = new Date().toISOString();
    const msg: SupportReplyMessage = {
      id: crypto.randomUUID(),
      ticketId: input.ticketId,
      authorName: input.authorName,
      authorRole: input.authorRole,
      content: input.content.trim(),
      isInternalNote: Boolean(input.isInternalNote),
      createdAt: now,
    };

    const nextReadByAdmin = input.authorRole === 'admin';
    const nextReadByUser =
      input.authorRole === 'user' ? true : input.isInternalNote ? undefined : false;

    this.setTicketMetadata(input.ticketId, {
      isReadByAdmin: nextReadByAdmin,
      ...(nextReadByUser !== undefined ? { isReadByUser: nextReadByUser } : {}),
    });
    const prevIdx = this.memFallback.previewTickets.findIndex((t) => t.id === input.ticketId);
    if (prevIdx >= 0) {
      this.memFallback.previewTickets[prevIdx] = {
        ...this.memFallback.previewTickets[prevIdx],
        isReadByAdmin: nextReadByAdmin,
        ...(nextReadByUser !== undefined ? { isReadByUser: nextReadByUser } : {}),
        ...(input.nextStatus ? { status: input.nextStatus } : {}),
        ...(input.nextPriority ? { priority: input.nextPriority } : {}),
        ...(input.authorRole === 'admin' && !input.isInternalNote
          ? { adminResponse: input.content.trim() }
          : {}),
        updatedAt: now,
      };
    }

    const admin = getSupabaseAdmin();
    if (admin) {
      const { error: repErr } = await admin.from('support_ticket_replies').insert({
        id: msg.id,
        ticket_id: msg.ticketId,
        author_name: msg.authorName,
        author_role: msg.authorRole,
        content: msg.content,
        is_internal_note: msg.isInternalNote,
        created_at: now,
      });
      if (repErr && isMissingSchemaTableError(repErr)) {
        if (!this.memFallback.ticketReplies[input.ticketId]) {
          this.memFallback.ticketReplies[input.ticketId] = [];
        }
        this.memFallback.ticketReplies[input.ticketId].push(msg);
      }

      const updatePayload: Record<string, any> = {
        updated_at: now,
        is_read_by_admin: nextReadByAdmin,
      };
      if (nextReadByUser !== undefined) updatePayload.is_read_by_user = nextReadByUser;
      if (input.nextStatus) updatePayload.status = input.nextStatus;
      if (input.nextPriority) updatePayload.priority = input.nextPriority;
      if (input.authorRole === 'admin' && !input.isInternalNote) {
        updatePayload.admin_response = input.content.trim();
      }
      const { error: upErr } = await admin
        .from('support_tickets')
        .update(updatePayload)
        .eq('id', input.ticketId);
      if (upErr) {
        // Fallback when legacy DB schema lacks read columns
        const fallbackUpdate: Record<string, any> = { updated_at: now };
        if (input.nextStatus) fallbackUpdate.status = input.nextStatus;
        if (input.nextPriority) fallbackUpdate.priority = input.nextPriority;
        if (input.authorRole === 'admin' && !input.isInternalNote) {
          fallbackUpdate.admin_response = input.content.trim();
        }
        await admin
          .from('support_tickets')
          .update(fallbackUpdate)
          .eq('id', input.ticketId)
          .then(() => null, () => null);
      }
    } else {
      if (!this.memFallback.ticketReplies[input.ticketId]) {
        this.memFallback.ticketReplies[input.ticketId] = [];
      }
      this.memFallback.ticketReplies[input.ticketId].push(msg);
      const prevOv = this.memFallback.ticketAdminOverrides[input.ticketId] || {};
      this.memFallback.ticketAdminOverrides[input.ticketId] = {
        ...prevOv,
        status: input.nextStatus || prevOv.status,
        priority: input.nextPriority || prevOv.priority,
        adminResponse:
          input.authorRole === 'admin' && !input.isInternalNote
            ? input.content.trim()
            : prevOv.adminResponse,
      };
    }

    return msg;
  }

  async bulkUpdateTickets(input: {
    ticketIds: string[];
    scope: 'admin' | 'user';
    organizationId?: string;
    isRead?: boolean;
    status?: SupportTicket['status'];
    priority?: SupportTicket['priority'];
  }): Promise<{ updatedCount: number }> {
    const cleanIds = Array.from(new Set(input.ticketIds.map((id) => String(id).trim()).filter(Boolean)));
    if (cleanIds.length === 0) return { updatedCount: 0 };
    const now = new Date().toISOString();
    const admin = getSupabaseAdmin();

    let allowedIds = cleanIds;
    if (input.scope === 'user') {
      if (!input.organizationId) {
        throw new Error('organizationId requis pour la mise à jour des tickets.');
      }
      const orgId = input.organizationId;
      const previewOwned = new Set(
        this.memFallback.previewTickets
          .filter((t) => t.organizationId === orgId && cleanIds.includes(t.id))
          .map((t) => t.id),
      );
      if (admin) {
        const { data: rows, error } = await admin
          .from('support_tickets')
          .select('id')
          .eq('organization_id', orgId)
          .in('id', cleanIds);
        if (!error && rows) {
          const dbOwned = new Set(rows.map((r: any) => String(r.id)));
          allowedIds = cleanIds.filter((id) => dbOwned.has(id) || previewOwned.has(id));
        } else {
          allowedIds = cleanIds.filter((id) => previewOwned.has(id));
        }
      } else {
        allowedIds = cleanIds.filter((id) => previewOwned.has(id));
      }
    }

    if (allowedIds.length === 0) return { updatedCount: 0 };

    for (const tid of allowedIds) {
      if (input.isRead !== undefined) {
        this.setTicketMetadata(tid, {
          ...(input.scope === 'admin' ? { isReadByAdmin: input.isRead } : { isReadByUser: input.isRead }),
        });
      }
      if (input.status || input.priority) {
        const prevOv = this.memFallback.ticketAdminOverrides[tid] || {};
        this.memFallback.ticketAdminOverrides[tid] = {
          ...prevOv,
          ...(input.status ? { status: input.status } : {}),
          ...(input.priority ? { priority: input.priority } : {}),
        };
      }
      const pIdx = this.memFallback.previewTickets.findIndex((t) => t.id === tid);
      if (pIdx >= 0) {
        this.memFallback.previewTickets[pIdx] = {
          ...this.memFallback.previewTickets[pIdx],
          ...(input.isRead !== undefined
            ? input.scope === 'admin'
              ? { isReadByAdmin: input.isRead }
              : { isReadByUser: input.isRead }
            : {}),
          ...(input.status ? { status: input.status } : {}),
          ...(input.priority ? { priority: input.priority } : {}),
          updatedAt: now,
        };
      }
    }

    if (admin) {
      const fullPatch: Record<string, any> = { updated_at: now };
      if (input.isRead !== undefined) {
        fullPatch[input.scope === 'admin' ? 'is_read_by_admin' : 'is_read_by_user'] = input.isRead;
      }
      if (input.status) fullPatch.status = input.status;
      if (input.priority) fullPatch.priority = input.priority;

      let query = admin.from('support_tickets').update(fullPatch).in('id', allowedIds);
      if (input.scope === 'user' && input.organizationId) {
        query = query.eq('organization_id', input.organizationId);
      }
      const { error } = await query;
      if (error && (input.status || input.priority)) {
        const corePatch: Record<string, any> = { updated_at: now };
        if (input.status) corePatch.status = input.status;
        if (input.priority) corePatch.priority = input.priority;
        let retry = admin.from('support_tickets').update(corePatch).in('id', allowedIds);
        if (input.scope === 'user' && input.organizationId) {
          retry = retry.eq('organization_id', input.organizationId);
        }
        await retry.then(() => null, () => null);
      }
    }

    return { updatedCount: allowedIds.length };
  }

  async listAllTicketsCrossOrg(previewTickets: SupportTicket[] = []): Promise<AdminSupportTicketView[]> {
    const admin = getSupabaseAdmin();
    const orgs = await this.listAllOrganizations();
    const orgMap: Record<string, string> = {};
    for (const o of orgs) orgMap[o.id] = o.name;

    let rawTickets: SupportTicket[] =
      previewTickets.length > 0 ? [...previewTickets] : [...this.memFallback.previewTickets];
    if (admin) {
      const [{ data, error }, { data: profiles }] = await Promise.all([
        admin
          .from('support_tickets')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(200),
        admin.from('user_profiles').select('id, full_name, email').limit(300),
      ]);
      const userMap = new Map<string, { fullName?: string; email?: string }>();
      for (const p of profiles || []) {
        userMap.set(p.id, { fullName: p.full_name || undefined, email: p.email || undefined });
      }
      if (!error && data) {
        rawTickets = data.map((r: any) => {
          const creator = r.created_by ? userMap.get(r.created_by) : undefined;
          return {
            id: r.id,
            organizationId: r.organization_id,
            subject: r.subject,
            category: r.category,
            professionTarget: r.profession_target || null,
            professionTargetType: r.profession_target_type || null,
            priority: r.priority,
            description: r.description,
            attachments: Array.isArray(r.attachments) ? r.attachments : [],
            isReadByAdmin: typeof r.is_read_by_admin === 'boolean' ? r.is_read_by_admin : undefined,
            isReadByUser: typeof r.is_read_by_user === 'boolean' ? r.is_read_by_user : undefined,
            creatorEmail: r.created_by_email || creator?.email || null,
            creatorName: creator?.fullName || null,
            status: r.status,
            adminResponse: r.admin_response,
            createdAt: r.created_at,
            updatedAt: r.updated_at,
          };
        });
      }
    }

    return this.enrichTicketsWithReplies(rawTickets, orgMap);
  }

  // ==================== GLOBAL CONTACT MESSAGES ====================

  async listAllContactMessages(): Promise<SiteContactMessage[]> {
    const admin = getSupabaseAdmin();
    if (!admin) return [];
    const { data, error } = await admin
      .from('site_contact_messages')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(120);
    if (error || !data) return [];
    return data.map((r: any) => ({
      id: r.id,
      senderName: r.sender_name,
      senderEmail: r.sender_email,
      sourceChannel: r.source_channel || 'contact_form',
      subject: r.subject,
      message: r.message,
      status: r.status || 'new',
      adminNotes: r.admin_notes || '',
      createdAt: r.created_at,
      updatedAt: r.updated_at || r.created_at,
    }));
  }

  async updateContactMessage(
    id: string,
    patch: { status?: SiteContactMessage['status']; adminNotes?: string },
  ): Promise<void> {
    const admin = getSupabaseAdmin();
    if (!admin) return;
    await admin
      .from('site_contact_messages')
      .update({
        ...(patch.status ? { status: patch.status } : {}),
        ...(patch.adminNotes !== undefined ? { admin_notes: patch.adminNotes } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);
  }

  // ==================== GLOBAL USERS & ORGANIZATIONS ====================

  async listAllUsers(): Promise<AdminUserSummary[]> {
    const admin = getSupabaseAdmin();
    const plans = await this.listPlans(true);
    const planNameMap = new Map<string, string>(plans.map((pl) => [pl.id, pl.name]));
    const deletedSet = new Set(this.memFallback.deletedUserIds || []);

    if (!admin) {
      if (deletedSet.has('preview-user')) return [];
      const boot = await repository.getBootstrapData('preview-user', 'admin@geniis.app');
      const ov = this.memFallback.userProfileOverrides?.['preview-user'] || {};
      const createdAt = boot.activeOrganization?.createdAt || '2026-01-15T08:00:00.000Z';
      const seniority = computeSeniority(createdAt);
      const missions = boot.missions || [];
      const modelsSet = new Set<string>();
      let creditsSpent = 0;
      for (const m of missions) {
        if (m.modelUsed) modelsSet.add(m.modelUsed);
        creditsSpent += Number(m.creditsSpent || 0);
      }
      const planTier = boot.activeOrganization?.planTier || 'free';
      const activeAgents = (boot.agents || []).filter((a) => a.status === 'active').length;
      const walletCredits =
        Number(boot.wallet?.monthlyIncludedCredits || 0) +
        Number(boot.wallet?.purchasedCredits || 0);

      return [
        {
          id: 'preview-user',
          email: ov.email || 'admin@geniis.app',
          fullName: ov.fullName || 'Administrateur Plateforme',
          phone: ov.phone || '',
          country: ov.country || boot.activeOrganization?.country || 'FR',
          city: ov.city || 'Paris',
          jobTitle: ov.jobTitle || 'Super-Administrateur',
          companyName: ov.companyName || boot.activeOrganization?.name || 'Geniis Box',
          isPlatformAdmin:
            this.memFallback.adminUserOverrides['preview-user'] ?? true,
          isSuspended: this.memFallback.suspendedUserIds.includes('preview-user'),
          twoFactorEnabled: false,
          organizationsCount: boot.organizations?.length || 1,
          primaryOrgId: boot.activeOrganization?.id || 'preview-org-default',
          primaryOrgName: boot.activeOrganization?.name || 'Mon Espace Principal',
          planTier,
          planName: planNameMap.get(planTier) || planTier,
          agentsCount: (boot.agents || []).length,
          activeAgentsCount: activeAgents,
          missionsCount: missions.length,
          totalCreditsSpent: Number(creditsSpent.toFixed(2)),
          modelsUsed: Array.from(modelsSet),
          seniorityDays: seniority.days,
          seniorityLabel: seniority.label,
          authProvider: 'email',
          emailVerified: true,
          walletCredits: Number(walletCredits.toFixed(2)),
          createdAt,
          lastSignInAt: new Date().toISOString(),
        },
      ];
    }

    const [
      { data: profiles },
      { data: orgs },
      { data: members },
      { data: wallets },
      { data: tfaRows },
      { data: agentsRows },
      { data: missionsRows },
      { data: deskMsgRows },
      authUsersRes,
    ] = await Promise.all([
      admin.from('user_profiles').select('*').limit(300),
      admin.from('organizations').select('id, name, owner_user_id, plan_tier, extra_agent_slots, created_at'),
      admin.from('organization_members').select('organization_id, user_id, role'),
      admin.from('credit_wallets').select('organization_id, monthly_included_credits, purchased_credits'),
      admin.from('user_2fa_configs').select('user_id, enabled'),
      admin.from('agents').select('id, organization_id, status'),
      admin.from('missions').select('id, organization_id, model_used, credits_spent').limit(1000),
      admin.from('agent_desk_messages').select('organization_id, model_used').not('model_used', 'is', null).limit(1000),
      admin.auth.admin.listUsers({ perPage: 300 }).catch(() => ({ data: { users: [] } })),
    ]);

    const authUsers = authUsersRes?.data?.users || [];
    const profileMap = new Map<string, any>();
    for (const p of profiles || []) profileMap.set(p.id, p);

    const tfaMap = new Map<string, boolean>();
    for (const t of tfaRows || []) tfaMap.set(t.user_id, Boolean(t.enabled));

    const walletMap = new Map<string, number>();
    for (const w of wallets || []) {
      walletMap.set(
        w.organization_id,
        Number(w.monthly_included_credits || 0) + Number(w.purchased_credits || 0),
      );
    }

    const agentsByOrg = new Map<string, { total: number; active: number }>();
    for (const ag of agentsRows || []) {
      const cur = agentsByOrg.get(ag.organization_id) || { total: 0, active: 0 };
      cur.total += 1;
      if (ag.status === 'active') cur.active += 1;
      agentsByOrg.set(ag.organization_id, cur);
    }

    const statsByOrg = new Map<string, { missions: number; creditsSpent: number; models: Set<string> }>();
    for (const m of missionsRows || []) {
      const cur = statsByOrg.get(m.organization_id) || { missions: 0, creditsSpent: 0, models: new Set() };
      cur.missions += 1;
      cur.creditsSpent += Number(m.credits_spent || 0);
      if (m.model_used) cur.models.add(String(m.model_used));
      statsByOrg.set(m.organization_id, cur);
    }
    for (const dm of deskMsgRows || []) {
      if (!dm.model_used) continue;
      const cur = statsByOrg.get(dm.organization_id) || { missions: 0, creditsSpent: 0, models: new Set() };
      cur.models.add(String(dm.model_used));
      statsByOrg.set(dm.organization_id, cur);
    }

    const userIds = new Set<string>();
    for (const p of profiles || []) userIds.add(p.id);
    for (const u of authUsers) userIds.add(u.id);

    const results: AdminUserSummary[] = [];
    for (const uid of userIds) {
      if (deletedSet.has(uid)) continue;
      const p = profileMap.get(uid);
      const au = authUsers.find((u: any) => u.id === uid);
      const ov = this.memFallback.userProfileOverrides?.[uid] || {};
      const email = ov.email || p?.email || au?.email || 'utilisateur@inconnu';
      const userOrgs = (orgs || []).filter(
        (o: any) =>
          o.owner_user_id === uid ||
          (members || []).some((m: any) => m.organization_id === o.id && m.user_id === uid),
      );
      const primaryOrg = userOrgs[0] || null;
      const totalCredits = userOrgs.reduce(
        (acc: number, o: any) => acc + (walletMap.get(o.id) || 0),
        0,
      );
      let agentsCount = 0;
      let activeAgentsCount = 0;
      let missionsCount = 0;
      let totalCreditsSpent = 0;
      const modelsSet = new Set<string>();
      for (const o of userOrgs) {
        const ag = agentsByOrg.get(o.id);
        if (ag) {
          agentsCount += ag.total;
          activeAgentsCount += ag.active;
        }
        const st = statsByOrg.get(o.id);
        if (st) {
          missionsCount += st.missions;
          totalCreditsSpent += st.creditsSpent;
          for (const mod of st.models) modelsSet.add(mod);
        }
      }

      const createdAt = p?.created_at || au?.created_at || new Date().toISOString();
      const seniority = computeSeniority(createdAt);
      const planTier = primaryOrg?.plan_tier || 'free';

      results.push({
        id: uid,
        email,
        fullName:
          ov.fullName ||
          p?.full_name ||
          au?.user_metadata?.full_name ||
          email.split('@')[0] ||
          'Utilisateur',
        phone: ov.phone ?? (p?.phone || ''),
        country: ov.country ?? (p?.country || 'FR'),
        city: ov.city ?? (p?.city || ''),
        jobTitle: ov.jobTitle ?? (p?.job_title || ''),
        companyName: ov.companyName ?? (p?.company_name || ''),
        isPlatformAdmin:
          this.memFallback.adminUserOverrides[uid] !== undefined
            ? this.memFallback.adminUserOverrides[uid]
            : Boolean(p?.is_platform_admin),
        isSuspended: Boolean(p?.is_suspended) || this.memFallback.suspendedUserIds.includes(uid),
        twoFactorEnabled: tfaMap.get(uid) || false,
        organizationsCount: userOrgs.length,
        primaryOrgId: primaryOrg?.id || null,
        primaryOrgName: primaryOrg?.name || null,
        planTier,
        planName: planNameMap.get(planTier) || planTier,
        agentsCount,
        activeAgentsCount,
        missionsCount,
        totalCreditsSpent: Number(totalCreditsSpent.toFixed(2)),
        modelsUsed: Array.from(modelsSet),
        seniorityDays: seniority.days,
        seniorityLabel: seniority.label,
        authProvider:
          String(au?.app_metadata?.provider || au?.identities?.[0]?.provider || 'email'),
        emailVerified: Boolean(au?.email_confirmed_at),
        walletCredits: Number(totalCredits.toFixed(2)),
        createdAt,
        lastSignInAt: au?.last_sign_in_at || null,
      });
    }

    return results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getUserFullDetails(targetUserId: string): Promise<AdminUserFullDetails> {
    const allUsers = await this.listAllUsers();
    const baseUser = allUsers.find((u) => u.id === targetUserId);
    if (!baseUser) {
      throw new Error('Utilisateur introuvable.');
    }

    const admin = getSupabaseAdmin();
    const plans = await this.listPlans(true);
    const planNameMap = new Map<string, string>(plans.map((pl) => [pl.id, pl.name]));
    const nowMs = Date.now();
    const thirtyDaysAgoMs = nowMs - 30 * 86400000;

    if (!admin) {
      const boot = await repository.getBootstrapData(targetUserId, baseUser.email);
      const ov = this.memFallback.userProfileOverrides?.[targetUserId] || {};
      const byomList = await listByomConfigs(boot.activeOrganization.id).catch(() => []);
      const orgsSummary = (boot.organizations || []).map((o) => ({
        id: o.id,
        name: o.name,
        role: 'owner',
        sector: o.sector,
        country: o.country,
        currency: o.currency,
        planTier: o.planTier,
        planName: planNameMap.get(o.planTier) || o.planTier,
        extraAgentSlots: o.extraAgentSlots || 0,
        monthlyCredits: Number(boot.wallet?.monthlyIncludedCredits || 0),
        purchasedCredits: Number(boot.wallet?.purchasedCredits || 0),
        totalCredits:
          Number(boot.wallet?.monthlyIncludedCredits || 0) +
          Number(boot.wallet?.purchasedCredits || 0),
        agentsCount: (boot.agents || []).filter((a) => a.organizationId === o.id).length,
        createdAt: o.createdAt,
      }));

      const scheduleMap = new Map((boot.schedules || []).map((s) => [s.agentId, s]));
      const agentsDetails = (boot.agents || []).map((a) => {
        const sc = scheduleMap.get(a.id);
        return {
          id: a.id,
          organizationId: a.organizationId,
          organizationName: boot.activeOrganization.name,
          name: a.name,
          roleTitle: a.roleTitle,
          department: a.department,
          status: a.status,
          autonomyLevel: a.autonomyLevel,
          riskCeiling: a.riskCeiling,
          preferredModelTier: a.preferredModelTier,
          workDays: sc?.workDays || ['mon', 'tue', 'wed', 'thu', 'fri'],
          startTime: sc?.startTime || '08:30',
          endTime: sc?.endTime || '17:30',
          availabilityMode: sc?.availabilityMode || 'business_hours',
          timezone: sc?.timezone || 'Europe/Paris',
          createdAt: a.createdAt,
        };
      });

      const modelBuckets = new Map<string, { missionsCount: number; deskMessagesCount: number; creditsSpent: number }>();
      const activeDaySet = new Set<string>();
      const activityTimestamps: string[] = [];

      for (const m of boot.missions || []) {
        const mod = m.modelUsed || 'gemini-2.5-flash';
        const cur = modelBuckets.get(mod) || { missionsCount: 0, deskMessagesCount: 0, creditsSpent: 0 };
        cur.missionsCount += 1;
        cur.creditsSpent += Number(m.creditsSpent || 0);
        modelBuckets.set(mod, cur);
        if (m.createdAt) {
          activityTimestamps.push(m.createdAt);
          if (new Date(m.createdAt).getTime() >= thirtyDaysAgoMs) {
            activeDaySet.add(m.createdAt.slice(0, 10));
          }
        }
      }

      const weeksSinceJoin = Math.max(1, (baseUser.seniorityDays || 1) / 7);
      const completedMissions = (boot.missions || []).filter((m) => m.status === 'completed').length;
      const awaitingMissions = (boot.missions || []).filter((m) => m.status === 'awaiting_approval').length;
      const storageBytes = (boot.assets || []).reduce((acc, a) => acc + Number(a.sizeBytes || 0), 0);

      return {
        user: {
          ...baseUser,
          bio: ov.bio ?? '',
          avatarUrl: '',
          notifyMissions: ov.notifyMissions ?? true,
          notifySecurity: ov.notifySecurity ?? true,
          notifyApprovals: ov.notifyApprovals ?? true,
          twoFactorMethod: 'none',
          twoFactorVerifiedAt: null,
        },
        organizations: orgsSummary,
        agents: agentsDetails,
        modelsUsed: Array.from(modelBuckets.entries()).map(([model, stats]) => ({
          model,
          missionsCount: stats.missionsCount,
          deskMessagesCount: stats.deskMessagesCount,
          creditsSpent: Number(stats.creditsSpent.toFixed(2)),
        })),
        byomConfigs: (byomList || []).map((c: any) => ({
          id: c.id,
          organizationName: boot.activeOrganization.name,
          provider: c.provider,
          label: c.label,
          modelName: c.modelName,
          isDefault: Boolean(c.isDefault),
          status: c.status || 'configured',
        })),
        workFrequency: {
          totalMissions: (boot.missions || []).length,
          completedMissions,
          awaitingApprovalMissions: awaitingMissions,
          totalDeskMessages: 0,
          totalDeskTasks: 0,
          activeDaysLast30d: activeDaySet.size,
          avgMissionsPerWeek: Number(((boot.missions || []).length / weeksSinceJoin).toFixed(1)),
          avgDeskMessagesPerWeek: 0,
          lastActivityAt: activityTimestamps.sort().reverse()[0] || baseUser.lastSignInAt || null,
          storageAssetsCount: (boot.assets || []).length,
          storageBytes,
        },
        recentMissions: (boot.missions || []).slice(0, 10).map((m) => ({
          id: m.id,
          title: m.title,
          status: m.status,
          modelUsed: m.modelUsed || null,
          creditsSpent: Number(m.creditsSpent || 0),
          createdAt: m.createdAt,
        })),
        recentCreditLedger: (boot.ledger || []).slice(0, 12).map((l) => ({
          id: l.id,
          resourceType: l.resourceType,
          deltaCredits: Number(l.deltaCredits || 0),
          description: l.description,
          createdAt: l.createdAt,
        })),
        recentPaymentOrders: [],
        recentAuditLogs: (boot.auditLogs || []).slice(0, 12).map((al) => ({
          id: al.id,
          action: al.action,
          actorType: al.actorType,
          decision: al.decision,
          createdAt: al.createdAt,
        })),
      };
    }

    const [
      { data: profile },
      { data: tfaRow },
      { data: orgs },
      { data: memberRows },
    ] = await Promise.all([
      admin.from('user_profiles').select('*').eq('id', targetUserId).maybeSingle(),
      admin.from('user_2fa_configs').select('method, enabled, verified_at').eq('user_id', targetUserId).maybeSingle(),
      admin.from('organizations').select('*').order('created_at', { ascending: false }),
      admin.from('organization_members').select('organization_id, role').eq('user_id', targetUserId),
    ]);

    const memberRoleMap = new Map<string, string>();
    for (const mr of memberRows || []) memberRoleMap.set(mr.organization_id, mr.role);

    const userOrgs = (orgs || []).filter(
      (o: any) => o.owner_user_id === targetUserId || memberRoleMap.has(o.id),
    );
    const orgIds = userOrgs.map((o: any) => o.id);
    const orgNameMap = new Map<string, string>(userOrgs.map((o: any) => [o.id, o.name]));

    let wallets: any[] = [];
    let agents: any[] = [];
    let schedules: any[] = [];
    let missions: any[] = [];
    let deskMessages: any[] = [];
    let deskTasks: any[] = [];
    let byomConfigs: any[] = [];
    let creditLedger: any[] = [];
    let paymentOrders: any[] = [];
    let auditLogs: any[] = [];
    let storageAssets: any[] = [];

    if (orgIds.length > 0) {
      const [
        wRes,
        agRes,
        scRes,
        mRes,
        dmRes,
        dtRes,
        byRes,
        clRes,
        poRes,
        alRes,
        saRes,
      ] = await Promise.all([
        admin.from('credit_wallets').select('organization_id, monthly_included_credits, purchased_credits').in('organization_id', orgIds),
        admin.from('agents').select('*').in('organization_id', orgIds).order('created_at', { ascending: false }),
        admin.from('agent_schedules').select('*').in('organization_id', orgIds),
        admin.from('missions').select('id, organization_id, title, status, model_used, credits_spent, created_at').in('organization_id', orgIds).order('created_at', { ascending: false }).limit(250),
        admin.from('agent_desk_messages').select('id, organization_id, sender_type, model_used, created_at').in('organization_id', orgIds).order('created_at', { ascending: false }).limit(500),
        admin.from('agent_desk_tasks').select('id, organization_id, status, created_at').in('organization_id', orgIds).order('created_at', { ascending: false }).limit(300),
        admin.from('byom_provider_configs').select('id, organization_id, provider, label, model_name, is_default, status').in('organization_id', orgIds),
        admin.from('credit_ledger').select('id, resource_type, delta_credits, description, created_at').in('organization_id', orgIds).order('created_at', { ascending: false }).limit(20),
        admin.from('payment_orders').select('id, rail, plan_or_pack, amount, currency, status, created_at').in('organization_id', orgIds).order('created_at', { ascending: false }).limit(15),
        admin.from('audit_logs').select('id, action, actor_type, decision, created_at').in('organization_id', orgIds).order('created_at', { ascending: false }).limit(25),
        admin.from('storage_assets').select('id, size_bytes').in('organization_id', orgIds),
      ]);
      wallets = wRes.data || [];
      agents = agRes.data || [];
      schedules = scRes.data || [];
      missions = mRes.data || [];
      deskMessages = dmRes.data || [];
      deskTasks = dtRes.data || [];
      byomConfigs = byRes.data || [];
      creditLedger = clRes.data || [];
      paymentOrders = poRes.data || [];
      auditLogs = alRes.data || [];
      storageAssets = saRes.data || [];
    }

    const walletByOrg = new Map<string, { monthly: number; purchased: number }>();
    for (const w of wallets) {
      walletByOrg.set(w.organization_id, {
        monthly: Number(w.monthly_included_credits || 0),
        purchased: Number(w.purchased_credits || 0),
      });
    }
    const scheduleByAgent = new Map<string, any>();
    for (const sc of schedules) scheduleByAgent.set(sc.agent_id, sc);

    const modelBuckets = new Map<
      string,
      { missionsCount: number; deskMessagesCount: number; creditsSpent: number }
    >();
    const activeDaySet = new Set<string>();
    const activityTimestamps: string[] = [];

    for (const m of missions) {
      if (m.model_used) {
        const cur = modelBuckets.get(m.model_used) || {
          missionsCount: 0,
          deskMessagesCount: 0,
          creditsSpent: 0,
        };
        cur.missionsCount += 1;
        cur.creditsSpent += Number(m.credits_spent || 0);
        modelBuckets.set(m.model_used, cur);
      }
      if (m.created_at) {
        activityTimestamps.push(m.created_at);
        if (new Date(m.created_at).getTime() >= thirtyDaysAgoMs) {
          activeDaySet.add(String(m.created_at).slice(0, 10));
        }
      }
    }

    for (const dm of deskMessages) {
      if (dm.model_used) {
        const cur = modelBuckets.get(dm.model_used) || {
          missionsCount: 0,
          deskMessagesCount: 0,
          creditsSpent: 0,
        };
        cur.deskMessagesCount += 1;
        modelBuckets.set(dm.model_used, cur);
      }
      if (dm.created_at) {
        activityTimestamps.push(dm.created_at);
        if (new Date(dm.created_at).getTime() >= thirtyDaysAgoMs) {
          activeDaySet.add(String(dm.created_at).slice(0, 10));
        }
      }
    }

    for (const al of auditLogs) {
      if (al.created_at) {
        activityTimestamps.push(al.created_at);
        if (new Date(al.created_at).getTime() >= thirtyDaysAgoMs) {
          activeDaySet.add(String(al.created_at).slice(0, 10));
        }
      }
    }

    const weeksSinceJoin = Math.max(1, (baseUser.seniorityDays || 1) / 7);
    const ov = this.memFallback.userProfileOverrides?.[targetUserId] || {};

    return {
      user: {
        ...baseUser,
        bio: ov.bio ?? (profile?.bio || ''),
        avatarUrl: profile?.avatar_url || '',
        notifyMissions: ov.notifyMissions ?? (profile?.notify_missions ?? true),
        notifySecurity: ov.notifySecurity ?? (profile?.notify_security ?? true),
        notifyApprovals: ov.notifyApprovals ?? (profile?.notify_approvals ?? true),
        twoFactorMethod: tfaRow?.method || 'none',
        twoFactorVerifiedAt: tfaRow?.verified_at || null,
      },
      organizations: userOrgs.map((o: any) => {
        const w = walletByOrg.get(o.id) || { monthly: 0, purchased: 0 };
        const pTier = o.plan_tier || 'free';
        const orgAgentsCount = agents.filter((a) => a.organization_id === o.id).length;
        return {
          id: o.id,
          name: o.name,
          role: o.owner_user_id === targetUserId ? 'owner' : memberRoleMap.get(o.id) || 'member',
          sector: o.sector || 'Polyvalent',
          country: o.country || 'FR',
          currency: o.currency || 'EUR',
          planTier: pTier,
          planName: planNameMap.get(pTier) || pTier,
          extraAgentSlots: Math.max(
            Number(o.extra_agent_slots || 0),
            Number(o.digital_twin_summary?.extraAgentSlots || 0),
          ),
          monthlyCredits: w.monthly,
          purchasedCredits: w.purchased,
          totalCredits: Number((w.monthly + w.purchased).toFixed(2)),
          agentsCount: orgAgentsCount,
          createdAt: o.created_at,
        };
      }),
      agents: agents.map((a: any) => {
        const sc = scheduleByAgent.get(a.id);
        return {
          id: a.id,
          organizationId: a.organization_id,
          organizationName: orgNameMap.get(a.organization_id) || 'Organisation',
          name: a.name,
          roleTitle: a.role_title,
          department: a.department,
          status: a.status,
          autonomyLevel: Number(a.autonomy_level || 2),
          riskCeiling: a.risk_ceiling || 'B',
          preferredModelTier: a.preferred_model_tier || 'balanced',
          workDays: Array.isArray(sc?.work_days) ? sc.work_days : ['mon', 'tue', 'wed', 'thu', 'fri'],
          startTime: sc?.start_time || '09:00',
          endTime: sc?.end_time || '18:00',
          availabilityMode: sc?.availability_mode || 'business_hours',
          timezone: sc?.timezone || 'Europe/Paris',
          createdAt: a.created_at,
        };
      }),
      modelsUsed: Array.from(modelBuckets.entries())
        .map(([model, stats]) => ({
          model,
          missionsCount: stats.missionsCount,
          deskMessagesCount: stats.deskMessagesCount,
          creditsSpent: Number(stats.creditsSpent.toFixed(2)),
        }))
        .sort((a, b) => b.missionsCount + b.deskMessagesCount - (a.missionsCount + a.deskMessagesCount)),
      byomConfigs: byomConfigs.map((c: any) => ({
        id: c.id,
        organizationName: orgNameMap.get(c.organization_id) || 'Organisation',
        provider: c.provider,
        label: c.label,
        modelName: c.model_name,
        isDefault: Boolean(c.is_default),
        status: c.status || 'configured',
      })),
      workFrequency: {
        totalMissions: missions.length,
        completedMissions: missions.filter((m) => m.status === 'completed').length,
        awaitingApprovalMissions: missions.filter((m) => m.status === 'awaiting_approval').length,
        totalDeskMessages: deskMessages.length,
        totalDeskTasks: deskTasks.length,
        activeDaysLast30d: activeDaySet.size,
        avgMissionsPerWeek: Number((missions.length / weeksSinceJoin).toFixed(1)),
        avgDeskMessagesPerWeek: Number((deskMessages.length / weeksSinceJoin).toFixed(1)),
        lastActivityAt: activityTimestamps.sort().reverse()[0] || baseUser.lastSignInAt || null,
        storageAssetsCount: storageAssets.length,
        storageBytes: storageAssets.reduce((acc, s) => acc + Number(s.size_bytes || 0), 0),
      },
      recentMissions: missions.slice(0, 10).map((m) => ({
        id: m.id,
        title: m.title,
        status: m.status,
        modelUsed: m.model_used || null,
        creditsSpent: Number(m.credits_spent || 0),
        createdAt: m.created_at,
      })),
      recentCreditLedger: creditLedger.slice(0, 12).map((l) => ({
        id: l.id,
        resourceType: l.resource_type,
        deltaCredits: Number(l.delta_credits || 0),
        description: l.description,
        createdAt: l.created_at,
      })),
      recentPaymentOrders: paymentOrders.slice(0, 10).map((po) => ({
        id: po.id,
        rail: po.rail,
        planOrPack: po.plan_or_pack,
        amount: Number(po.amount || 0),
        currency: po.currency || 'EUR',
        status: po.status,
        createdAt: po.created_at,
      })),
      recentAuditLogs: auditLogs.slice(0, 15).map((al) => ({
        id: al.id,
        action: al.action,
        actorType: al.actor_type,
        decision: al.decision,
        createdAt: al.created_at,
      })),
    };
  }

  async updateUserFullProfile(
    actorId: string,
    targetUserId: string,
    patch: {
      isPlatformAdmin?: boolean;
      isSuspended?: boolean;
      fullName?: string;
      email?: string;
      phone?: string;
      country?: string;
      city?: string;
      jobTitle?: string;
      companyName?: string;
      bio?: string;
      notifyMissions?: boolean;
      notifySecurity?: boolean;
      notifyApprovals?: boolean;
      resetTwoFactor?: boolean;
      targetOrganizationId?: string;
      planTier?: string;
      extraAgentSlots?: number;
      creditDelta?: number;
      creditReason?: string;
    },
  ): Promise<void> {
    if (actorId === targetUserId) {
      if (patch.isSuspended === true) {
        throw new Error('Auto-protection : vous ne pouvez pas suspendre votre propre compte administrateur.');
      }
      if (patch.isPlatformAdmin === false) {
        throw new Error('Auto-protection : vous ne pouvez pas retirer vos propres droits Super-Admin.');
      }
    }

    const admin = getSupabaseAdmin();
    const profilePatch: Record<string, any> = { updated_at: new Date().toISOString() };
    const memOverride = { ...(this.memFallback.userProfileOverrides?.[targetUserId] || {}) };

    if (patch.isPlatformAdmin !== undefined) {
      profilePatch.is_platform_admin = Boolean(patch.isPlatformAdmin);
      this.memFallback.adminUserOverrides[targetUserId] = Boolean(patch.isPlatformAdmin);
    }

    if (patch.isSuspended !== undefined) {
      profilePatch.is_suspended = Boolean(patch.isSuspended);
      if (patch.isSuspended && !this.memFallback.suspendedUserIds.includes(targetUserId)) {
        this.memFallback.suspendedUserIds.push(targetUserId);
      } else if (!patch.isSuspended) {
        this.memFallback.suspendedUserIds = this.memFallback.suspendedUserIds.filter(
          (id) => id !== targetUserId,
        );
      }
      if (admin) {
        await admin.auth.admin
          .updateUserById(targetUserId, {
            ban_duration: patch.isSuspended ? '87600h' : 'none',
          })
          .catch(() => null);
      }
    }

    if (patch.fullName !== undefined && patch.fullName.trim()) {
      profilePatch.full_name = patch.fullName.trim().slice(0, 120);
      memOverride.fullName = profilePatch.full_name;
    }
    if (patch.email !== undefined && patch.email.trim()) {
      const cleanEmail = patch.email.trim().toLowerCase().slice(0, 180);
      profilePatch.email = cleanEmail;
      memOverride.email = cleanEmail;
      if (admin) {
        await admin.auth.admin.updateUserById(targetUserId, { email: cleanEmail }).catch(() => null);
      }
    }
    if (patch.phone !== undefined) {
      profilePatch.phone = String(patch.phone).trim().slice(0, 40);
      memOverride.phone = profilePatch.phone;
    }
    if (patch.country !== undefined && patch.country.trim()) {
      profilePatch.country = String(patch.country).trim().toUpperCase().slice(0, 8);
      memOverride.country = profilePatch.country;
    }
    if (patch.city !== undefined) {
      profilePatch.city = String(patch.city).trim().slice(0, 80);
      memOverride.city = profilePatch.city;
    }
    if (patch.jobTitle !== undefined) {
      profilePatch.job_title = String(patch.jobTitle).trim().slice(0, 120);
      memOverride.jobTitle = profilePatch.jobTitle;
    }
    if (patch.companyName !== undefined) {
      profilePatch.company_name = String(patch.companyName).trim().slice(0, 120);
      memOverride.companyName = profilePatch.companyName;
    }
    if (patch.bio !== undefined) {
      profilePatch.bio = String(patch.bio).trim().slice(0, 800);
      memOverride.bio = profilePatch.bio;
    }
    if (patch.notifyMissions !== undefined) {
      profilePatch.notify_missions = Boolean(patch.notifyMissions);
      memOverride.notifyMissions = Boolean(patch.notifyMissions);
    }
    if (patch.notifySecurity !== undefined) {
      profilePatch.notify_security = Boolean(patch.notifySecurity);
      memOverride.notifySecurity = Boolean(patch.notifySecurity);
    }
    if (patch.notifyApprovals !== undefined) {
      profilePatch.notify_approvals = Boolean(patch.notifyApprovals);
      memOverride.notifyApprovals = Boolean(patch.notifyApprovals);
    }

    this.memFallback.userProfileOverrides = {
      ...(this.memFallback.userProfileOverrides || {}),
      [targetUserId]: memOverride,
    };

    if (admin && Object.keys(profilePatch).length > 1) {
      const { error } = await admin
        .from('user_profiles')
        .upsert({ id: targetUserId, ...profilePatch }, { onConflict: 'id' });
      if (error && !isMissingSchemaTableError(error)) {
        throw new Error(error.message);
      }
    }

    if (patch.resetTwoFactor) {
      await this.resetUserTwoFactor(targetUserId);
    }

    if (
      patch.targetOrganizationId &&
      (patch.planTier !== undefined ||
        patch.extraAgentSlots !== undefined ||
        (patch.creditDelta !== undefined && Number(patch.creditDelta) !== 0))
    ) {
      await this.updateOrganizationAdmin(actorId, patch.targetOrganizationId, {
        planTier: patch.planTier,
        extraAgentSlots: patch.extraAgentSlots,
        creditDelta: patch.creditDelta,
        creditReason: patch.creditReason || 'Édition administrative fiche utilisateur',
      });
    }
  }

  async updateUserAdminFlags(
    targetUserId: string,
    patch: { isPlatformAdmin?: boolean; isSuspended?: boolean; fullName?: string },
  ): Promise<void> {
    await this.updateUserFullProfile('system', targetUserId, patch);
  }

  async deleteUserAdmin(actorId: string, targetUserId: string): Promise<void> {
    if (actorId === targetUserId) {
      throw new Error('Auto-protection : impossible de supprimer votre propre compte administrateur.');
    }
    if (targetUserId === 'preview-user') {
      throw new Error('Le compte principal du mode aperçu local ne peut pas être supprimé.');
    }

    const admin = getSupabaseAdmin();
    if (admin) {
      await admin.from('organization_members').delete().eq('user_id', targetUserId);
      await admin.from('user_2fa_configs').delete().eq('user_id', targetUserId);
      await admin.from('user_profiles').delete().eq('id', targetUserId);
      const { error } = await admin.auth.admin.deleteUser(targetUserId);
      if (error && !String(error.message || '').toLowerCase().includes('not found')) {
        throw new Error(error.message);
      }
    }

    if (!this.memFallback.deletedUserIds.includes(targetUserId)) {
      this.memFallback.deletedUserIds.push(targetUserId);
    }
  }

  async resetUserTwoFactor(targetUserId: string): Promise<void> {
    const admin = getSupabaseAdmin();
    if (!admin) return;
    await admin
      .from('user_2fa_configs')
      .update({
        enabled: false,
        method: 'none',
        encrypted_totp_secret: '',
        iv_hex: '',
        auth_tag_hex: '',
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', targetUserId);
  }

  async listAllOrganizations(): Promise<AdminTeamSummary[]> {
    const admin = getSupabaseAdmin();
    if (!admin) {
      return [
        {
          id: 'preview-org-default',
          name: 'Mon Espace Principal',
          slug: 'mon-espace-principal',
          sector: 'Polyvalent',
          country: 'FR',
          currency: 'EUR',
          planTier: 'free',
          extraAgentSlots: 0,
          ownerUserId: 'preview-user',
          ownerEmail: 'admin@workforce.local',
          membersCount: 1,
          agentsCount: 0,
          activeAgentsCount: 0,
          walletMonthlyCredits: 50,
          walletPurchasedCredits: 50,
          createdAt: new Date().toISOString(),
        },
      ];
    }

    const [{ data: orgs }, { data: members }, { data: agents }, { data: wallets }, { data: profiles }] =
      await Promise.all([
        admin.from('organizations').select('*').order('created_at', { ascending: false }).limit(200),
        admin.from('organization_members').select('organization_id, user_id'),
        admin.from('agents').select('organization_id, status'),
        admin.from('credit_wallets').select('organization_id, monthly_included_credits, purchased_credits'),
        admin.from('user_profiles').select('id, email'),
      ]);

    const emailMap = new Map<string, string>();
    for (const p of profiles || []) emailMap.set(p.id, p.email);

    return (orgs || []).map((o: any) => {
      const orgAgents = (agents || []).filter((a: any) => a.organization_id === o.id);
      const orgMembers = (members || []).filter((m: any) => m.organization_id === o.id);
      const wallet = (wallets || []).find((w: any) => w.organization_id === o.id);
      const summarySlots = Number(o.digital_twin_summary?.extraAgentSlots || 0);
      return {
        id: o.id,
        name: o.name,
        slug: o.slug,
        sector: o.sector || 'Polyvalent',
        country: o.country || 'FR',
        currency: o.currency || 'EUR',
        planTier: o.plan_tier || 'free',
        extraAgentSlots: Math.max(Number(o.extra_agent_slots || 0), summarySlots),
        ownerUserId: o.owner_user_id,
        ownerEmail: emailMap.get(o.owner_user_id) || undefined,
        membersCount: Math.max(1, orgMembers.length),
        agentsCount: orgAgents.length,
        activeAgentsCount: orgAgents.filter((a: any) => a.status === 'active').length,
        walletMonthlyCredits: Number(wallet?.monthly_included_credits || 0),
        walletPurchasedCredits: Number(wallet?.purchased_credits || 0),
        createdAt: o.created_at,
      };
    });
  }

  async updateOrganizationAdmin(
    actorId: string,
    orgId: string,
    patch: {
      name?: string;
      planTier?: string;
      extraAgentSlots?: number;
      creditDelta?: number;
      creditReason?: string;
    },
  ): Promise<void> {
    const admin = getSupabaseAdmin();

    if (patch.planTier) {
      const plan = await this.getPlanById(patch.planTier);
      await repository.updateOrganizationPlan(
        actorId,
        orgId,
        plan.id as any,
        plan.monthlyIncludedCredits,
      );
    }

    if (admin && (patch.name !== undefined || patch.extraAgentSlots !== undefined)) {
      const updates: Record<string, any> = { updated_at: new Date().toISOString() };
      if (patch.name && patch.name.trim()) updates.name = patch.name.trim();
      if (patch.extraAgentSlots !== undefined) {
        const safeSlots = Math.max(0, Number(patch.extraAgentSlots));
        updates.extra_agent_slots = safeSlots;
        const { data: currOrg } = await admin
          .from('organizations')
          .select('digital_twin_summary')
          .eq('id', orgId)
          .maybeSingle();
        updates.digital_twin_summary = {
          ...(currOrg?.digital_twin_summary || {}),
          extraAgentSlots: safeSlots,
        };
      }
      if (Object.keys(updates).length > 1) {
        const { error } = await admin.from('organizations').update(updates).eq('id', orgId);
        if (error && !isMissingSchemaTableError(error)) throw new Error(error.message);
      }
    }

    if (patch.creditDelta && Number(patch.creditDelta) !== 0) {
      await repository.meterCredits(
        orgId,
        Number(patch.creditDelta) > 0 ? 'purchase' : 'ai_reasoning',
        Number(patch.creditDelta),
        patch.creditReason?.trim() || 'Ajustement administratif manuel',
        `admin-adj-${Date.now()}`,
      );
    }
  }

  async listAllSharedResources(previewResources: SharedWorkforceResource[] = []): Promise<SharedWorkforceResource[]> {
    const admin = getSupabaseAdmin();
    if (!admin) return previewResources;
    const { data, error } = await admin
      .from('shared_workforce_resources')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error && isMissingSchemaTableError(error)) return previewResources;
    if (error || !data) return previewResources;
    return data.map((r: any) => ({
      id: r.id,
      sourceOrganizationId: r.source_organization_id,
      creatorAttribution: r.creator_attribution,
      resourceType: r.resource_type,
      title: r.title,
      domain: r.domain,
      description: r.description,
      payload: r.payload || r.payload_json || {},
      version: r.version || 1,
      licenseType: r.license_type,
      moderationStatus: r.moderation_status,
      moderationNotes: r.moderation_notes,
      installCount: r.install_count || 0,
      createdAt: r.created_at,
    }));
  }

  private studioPricingLoaded = false;
  private studioPricingMatrix: StudioPricingMatrix = DEFAULT_STUDIO_PRICING_MATRIX;

  async getStudioPricingMatrix(): Promise<StudioPricingMatrix> {
    if (this.studioPricingLoaded) return this.studioPricingMatrix;
    try {
      const raw = await readVaultSecret({
        organizationId: PLATFORM_VAULT_SCOPE,
        kind: 'platform_secret',
        targetId: 'studio_pricing_matrix_v1',
      });
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StudioPricingMatrix>;
        if (parsed && typeof parsed === 'object' && parsed.studios) {
          const mergedStudios = { ...DEFAULT_STUDIO_PRICING_MATRIX.studios };
          for (const d of ALL_STUDIO_DOMAINS) {
            if (parsed.studios[d]) {
              mergedStudios[d] = { ...DEFAULT_STUDIO_PRICING_MATRIX.studios[d], ...parsed.studios[d], domain: d };
            }
          }
          this.studioPricingMatrix = {
            xofPerCreditRef: Number(parsed.xofPerCreditRef) || DEFAULT_STUDIO_PRICING_MATRIX.xofPerCreditRef,
            eurRateXof: Number(parsed.eurRateXof) || DEFAULT_STUDIO_PRICING_MATRIX.eurRateXof,
            usdRateXof: Number(parsed.usdRateXof) || DEFAULT_STUDIO_PRICING_MATRIX.usdRateXof,
            studios: mergedStudios,
            btpFeatures: {
              ...DEFAULT_BTP_FEATURE_PRICING,
              ...(parsed.btpFeatures && typeof parsed.btpFeatures === 'object' ? parsed.btpFeatures : {}),
            },
            btpAssetOverrides:
              parsed.btpAssetOverrides && typeof parsed.btpAssetOverrides === 'object' ? parsed.btpAssetOverrides : {},
            microPacks: Array.isArray(parsed.microPacks) && parsed.microPacks.length > 0
              ? parsed.microPacks
              : DEFAULT_STUDIO_PRICING_MATRIX.microPacks,
            workshopAttribution: normalizeWorkshopAttributionMatrix(
              parsed.workshopAttribution,
              DEFAULT_WORKSHOP_ATTRIBUTION_MATRIX,
            ),
            updatedAt: parsed.updatedAt || new Date().toISOString(),
          };
        }
      }
    } catch {
      // keep defaults
    } finally {
      this.studioPricingLoaded = true;
    }
    return this.studioPricingMatrix;
  }

  async saveStudioPricingMatrix(next: StudioPricingMatrix): Promise<StudioPricingMatrix> {
    this.studioPricingMatrix = next;
    this.studioPricingLoaded = true;
    await storeVaultSecret({
      organizationId: PLATFORM_VAULT_SCOPE,
      kind: 'platform_secret',
      targetId: 'studio_pricing_matrix_v1',
      plaintext: JSON.stringify(next),
    });
    return this.studioPricingMatrix;
  }

  async listAgentsForWorkshopAttribution(): Promise<
    Array<{
      id: string;
      name: string;
      roleTitle: string;
      department: string;
      organizationId: string;
      professionId: string | null;
      status: string;
    }>
  > {
    const admin = getSupabaseAdmin();
    if (!admin) return [];
    const { data } = await admin
      .from('agents')
      .select('id, name, role_title, department, organization_id, profession_id, status')
      .order('created_at', { ascending: false })
      .limit(250);
    return (data || []).map((a: any) => ({
      id: a.id,
      name: a.name || 'Employé IA',
      roleTitle: a.role_title || '',
      department: a.department || 'Opérations',
      organizationId: a.organization_id || '',
      professionId: a.profession_id || null,
      status: a.status || 'active',
    }));
  }
}

export const adminPlatformStore = new AdminPlatformStore();
