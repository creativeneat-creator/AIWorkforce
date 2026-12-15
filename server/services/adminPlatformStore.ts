import crypto from 'node:crypto';
import type {
  AdminGatewayOverrides,
  AdminPlanSpec,
  AdminSupportTicketView,
  AdminTeamSummary,
  AdminUserSummary,
  BillingIssuerSettings,
  CreditPackConfig,
  HelpArticleSpec,
  InvoiceRecord,
  ManagedExtensionSpec,
  ManagedSoftwareSpec,
  PaymentOrder,
  RiskClass,
  SharedWorkforceResource,
  SiteContactMessage,
  SupportReplyMessage,
  SupportTicket,
  TaxRuleSpec,
} from '../../src/shared/types.ts';
import { PLATFORM_CONNECTORS_CATALOG } from '../../src/shared/roleIntelligence.ts';
import { PLAN_CATALOG } from './byomRouter.ts';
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
  suspendedUserIds: string[];
  adminUserOverrides: Record<string, boolean>;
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
    bonusCredits: idx === 2 ? 100 : idx === 1 ? 15 : 0,
    amountXof: pk.amountXof,
    amountEur: pk.amountEur,
    amountUsd: Math.round(pk.amountEur * 1.1),
    badge: idx === 1 ? 'Populaire' : idx === 2 ? 'Meilleur tarif' : '',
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
      companyName: 'Genuis Box Group · Universal AI Workforce',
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
    suspendedUserIds: [],
    adminUserOverrides: {},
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
    monthlyIncludedCredits: Number(r.monthly_included_credits || 50),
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
      if ((packsCount || 0) === 0) {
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
    const admin = getSupabaseAdmin();
    if (admin) {
      await this.seedDefaultsToSupabaseIfEmpty();
      const { data, error } = await admin
        .from('platform_plans')
        .select('*')
        .order('sort_order', { ascending: true });
      if (!error && data) {
        const mapped = data.map(mapPlanRow);
        return includeInactive ? mapped : mapped.filter((p) => p.isActive);
      }
    }
    const sorted = [...this.memFallback.plans].sort((a, b) => a.sortOrder - b.sortOrder);
    return includeInactive ? sorted : sorted.filter((p) => p.isActive);
  }

  async getPlanById(id: string): Promise<AdminPlanSpec> {
    const plans = await this.listPlans(true);
    return plans.find((p) => p.id === id) || plans[0];
  }

  async upsertPlan(input: Partial<AdminPlanSpec> & { name: string }): Promise<AdminPlanSpec> {
    const existingList = await this.listPlans(true);
    const now = new Date().toISOString();
    const safeId =
      (input.id || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_') || `plan_${crypto.randomUUID().slice(0, 6)}`;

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
      monthlyIncludedCredits: Math.max(0, Number(input.monthlyIncludedCredits ?? 50)),
      maxOrganizations: Math.max(1, Number(input.maxOrganizations ?? 1)),
      byomAllowed: Boolean(input.byomAllowed ?? true),
      digitalTwinAllowed: Boolean(input.digitalTwinAllowed ?? true),
      highlights: Array.isArray(input.highlights)
        ? input.highlights.map((h) => String(h).trim()).filter(Boolean)
        : [],
      isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
      isPopular: Boolean(input.isPopular),
      sortOrder: Number(input.sortOrder ?? (existingList.length + 1) * 10),
      updatedAt: now,
    };

    const admin = getSupabaseAdmin();
    if (admin) {
      await this.seedDefaultsToSupabaseIfEmpty();
      const { data, error } = await admin
        .from('platform_plans')
        .upsert(planToRow(nextPlan), { onConflict: 'id' })
        .select('*')
        .single();
      if (!error && data) return mapPlanRow(data);
      if (error && !isMissingSchemaTableError(error)) {
        throw new Error(error.message);
      }
    }

    const idx = this.memFallback.plans.findIndex((p) => p.id === safeId);
    if (idx >= 0) this.memFallback.plans[idx] = nextPlan;
    else this.memFallback.plans.push(nextPlan);
    return nextPlan;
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
        return includeInactive ? mapped : mapped.filter((p) => p.isActive);
      }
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

    return {
      readiness: {
        feexpayConfigured,
        bankTransferConfigured,
        cryptoTreasuryConfigured,
        missingSecrets,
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
      `Service Facturation — Universal AI Workforce Platform`,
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
    const admin = getSupabaseAdmin();
    if (admin) {
      await this.seedDefaultsToSupabaseIfEmpty();
      const { data, error } = await admin.from('platform_extensions').select('*').order('label');
      if (!error && data) {
        const mapped = data.map(mapExtensionRow);
        return includeInactive ? mapped : mapped.filter((e) => e.isActive);
      }
    }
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
    const admin = getSupabaseAdmin();
    if (admin) {
      await this.seedDefaultsToSupabaseIfEmpty();
      const { data, error } = await admin.from('platform_software_catalog').select('*').order('name');
      if (!error && data) {
        const mapped = data.map(mapSoftwareRow);
        return includeInactive ? mapped : mapped.filter((sw) => sw.isActive);
      }
    }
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
      const dbReplies = repliesByTicket.get(t.id);
      const replies = dbReplies || this.memFallback.ticketReplies[t.id] || [];
      return {
        ...t,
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

      const updatePayload: Record<string, any> = { updated_at: now };
      if (input.nextStatus) updatePayload.status = input.nextStatus;
      if (input.nextPriority) updatePayload.priority = input.nextPriority;
      if (input.authorRole === 'admin' && !input.isInternalNote) {
        updatePayload.admin_response = input.content.trim();
      }
      await admin
        .from('support_tickets')
        .update(updatePayload)
        .eq('id', input.ticketId)
        .then(() => null, () => null);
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

  async listAllTicketsCrossOrg(previewTickets: SupportTicket[] = []): Promise<AdminSupportTicketView[]> {
    const admin = getSupabaseAdmin();
    const orgs = await this.listAllOrganizations();
    const orgMap: Record<string, string> = {};
    for (const o of orgs) orgMap[o.id] = o.name;

    let rawTickets: SupportTicket[] = [...previewTickets];
    if (admin) {
      const { data, error } = await admin
        .from('support_tickets')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(120);
      if (!error && data) {
        rawTickets = data.map((r: any) => ({
          id: r.id,
          organizationId: r.organization_id,
          subject: r.subject,
          category: r.category,
          priority: r.priority,
          description: r.description,
          status: r.status,
          adminResponse: r.admin_response,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        }));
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

    if (!admin) {
      return [
        {
          id: 'preview-user',
          email: 'admin@workforce.local',
          fullName: 'Administrateur Plateforme',
          phone: '',
          country: 'FR',
          jobTitle: 'Super-Administrateur',
          isPlatformAdmin: true,
          isSuspended: false,
          twoFactorEnabled: false,
          organizationsCount: 1,
          primaryOrgId: 'preview-org-default',
          primaryOrgName: 'Mon Espace Principal',
          walletCredits: 100,
          createdAt: new Date().toISOString(),
          lastSignInAt: new Date().toISOString(),
        },
      ];
    }

    const [{ data: profiles }, { data: orgs }, { data: members }, { data: wallets }, { data: tfaRows }, authUsersRes] =
      await Promise.all([
        admin.from('user_profiles').select('*').limit(200),
        admin.from('organizations').select('id, name, owner_user_id'),
        admin.from('organization_members').select('organization_id, user_id, role'),
        admin.from('credit_wallets').select('organization_id, monthly_included_credits, purchased_credits'),
        admin.from('user_2fa_configs').select('user_id, enabled'),
        admin.auth.admin.listUsers({ perPage: 200 }).catch(() => ({ data: { users: [] } })),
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

    const userIds = new Set<string>();
    for (const p of profiles || []) userIds.add(p.id);
    for (const u of authUsers) userIds.add(u.id);

    const results: AdminUserSummary[] = [];
    for (const uid of userIds) {
      const p = profileMap.get(uid);
      const au = authUsers.find((u: any) => u.id === uid);
      const email = p?.email || au?.email || 'utilisateur@inconnu';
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

      results.push({
        id: uid,
        email,
        fullName:
          p?.full_name || au?.user_metadata?.full_name || email.split('@')[0] || 'Utilisateur',
        phone: p?.phone || '',
        country: p?.country || 'FR',
        jobTitle: p?.job_title || '',
        isPlatformAdmin: Boolean(p?.is_platform_admin),
        isSuspended: Boolean(p?.is_suspended) || this.memFallback.suspendedUserIds.includes(uid),
        twoFactorEnabled: tfaMap.get(uid) || false,
        organizationsCount: userOrgs.length,
        primaryOrgId: primaryOrg?.id || null,
        primaryOrgName: primaryOrg?.name || null,
        walletCredits: Number(totalCredits.toFixed(2)),
        createdAt: p?.created_at || au?.created_at || new Date().toISOString(),
        lastSignInAt: au?.last_sign_in_at || null,
      });
    }

    return results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async updateUserAdminFlags(
    targetUserId: string,
    patch: { isPlatformAdmin?: boolean; isSuspended?: boolean; fullName?: string },
  ): Promise<void> {
    const admin = getSupabaseAdmin();
    const profilePatch: Record<string, any> = { updated_at: new Date().toISOString() };

    if (patch.isPlatformAdmin !== undefined) {
      profilePatch.is_platform_admin = Boolean(patch.isPlatformAdmin);
      this.memFallback.adminUserOverrides[targetUserId] = Boolean(patch.isPlatformAdmin);
    }

    if (patch.isSuspended !== undefined) {
      profilePatch.is_suspended = Boolean(patch.isSuspended);
      if (patch.isSuspended && !this.memFallback.suspendedUserIds.includes(targetUserId)) {
        this.memFallback.suspendedUserIds.push(targetUserId);
      } else if (!patch.isSuspended) {
        this.memFallback.suspendedUserIds = this.memFallback.suspendedUserIds.filter((id) => id !== targetUserId);
      }
      if (admin) {
        await admin.auth.admin
          .updateUserById(targetUserId, {
            ban_duration: patch.isSuspended ? '87600h' : 'none',
          })
          .catch(() => null);
      }
    }

    if (patch.fullName && patch.fullName.trim()) {
      profilePatch.full_name = patch.fullName.trim();
    }

    if (admin && Object.keys(profilePatch).length > 1) {
      const { error } = await admin
        .from('user_profiles')
        .update(profilePatch)
        .eq('id', targetUserId);
      if (error && !isMissingSchemaTableError(error)) {
        throw new Error(error.message);
      }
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
}

export const adminPlatformStore = new AdminPlatformStore();
