import type {
  AdminPlanSpec,
  AiModelPriorityTier,
  FreeTierEconomyConfig,
  PlanCustomOption,
  PlanFeatureKey,
  PlanModuleEntitlements,
} from './types.ts';

export interface PlanFeatureMetadata {
  key: PlanFeatureKey;
  label: string;
  shortDesc: string;
  category: 'modules' | 'security_exports' | 'ai_automation' | 'free_economy';
}

export const PLAN_FEATURE_CATALOG: PlanFeatureMetadata[] = [
  {
    key: 'tutorEducationEnabled',
    label: 'Répétiteur scolaire, Enseignant & Passeport éducatif',
    shortDesc: 'Débloque l’espace élève, classe enseignante, quiz et fiches de révision.',
    category: 'modules',
  },
  {
    key: 'enterpriseWorkforceEnabled',
    label: 'Équipes multi-métiers, Départements & Organigramme',
    shortDesc: 'Débloque la gestion complète d’entreprise et d’organigramme.',
    category: 'modules',
  },
  {
    key: 'studioCreationEnabled',
    label: 'Studio Créatif, Design, Vidéo & Atelier Dev',
    shortDesc: 'Débloque les studios de création média, code et prototypage.',
    category: 'modules',
  },
  {
    key: 'seoAuditEnabled',
    label: 'Audit visibilité Web, SEO & Connecteurs CMS/Boutiques',
    shortDesc: 'Débloque l’audit SEO technique 32 points et connecteurs WordPress/Shopify.',
    category: 'modules',
  },
  {
    key: 'vaultEnabled',
    label: 'Coffre documentaire chiffré R2 & Recherche plein texte',
    shortDesc: 'Autorise l’archivage de fichiers chiffrés et le coffre-fort organisationnel.',
    category: 'security_exports',
  },
  {
    key: 'exportsEnabled',
    label: 'Exports bureautiques (PDF, Word DOCX, Excel XLSX, PPTX, WAV)',
    shortDesc: 'Autorise les téléchargements professionnels de livrables et rapports.',
    category: 'security_exports',
  },
  {
    key: 'sharedNetworkEnabled',
    label: 'Réseau partagé privé & Packs de connaissances RAG',
    shortDesc: 'Autorise le partage et l’installation de compétences d’équipe.',
    category: 'modules',
  },
  {
    key: 'schedulerAutopilotEnabled',
    label: 'Automatisation planifiée 24/7 des agents (Horaires & Cron)',
    shortDesc: 'Permet aux agents d’exécuter des tâches automatiques en arrière-plan.',
    category: 'ai_automation',
  },
  {
    key: 'byomAllowed',
    label: 'Modèles IA externes BYOM (Clés OpenAI / Anthropic / Ollama)',
    shortDesc: 'Autorise la connexion de fournisseurs IA externes avec vos propres clés.',
    category: 'ai_automation',
  },
  {
    key: 'digitalTwinAllowed',
    label: 'Jumeau Numérique d’Entreprise & Débat Multi-Directeurs',
    shortDesc: 'Débloque le simulateur financier et opérationnel avant décision.',
    category: 'ai_automation',
  },
  {
    key: 'prioritySupport',
    label: 'Support prioritaire & Accompagnement dédié',
    shortDesc: 'Priorité sur les tickets d’assistance et SLA renforcé.',
    category: 'modules',
  },
  {
    key: 'exportWatermarkEnabled',
    label: 'Mention / Filigrane Geniis sur les exports',
    shortDesc: 'Ajoute la signature personnalisée sur les documents générés sur ce forfait.',
    category: 'free_economy',
  },
  {
    key: 'sponsorBannerEnabled',
    label: 'Encart Partenaire / Sponsor dans l’espace utilisateur',
    shortDesc: 'Affiche l’encart sponsor configuré par l’Admin pour financer ce palier.',
    category: 'free_economy',
  },
];

export const DEFAULT_FREE_TIER_ECONOMY_CONFIG: FreeTierEconomyConfig = {
  earnedCreditsEnabled: true,
  signupBaseCredits: 0,
  emailVerifiedBonus: 10,
  appInstallBonus: 15,
  referralBonus: 25,
  preferCacheOnFreePlan: true,
  allowFreeTierUserKeyOrLocal: true,
  freeWatermarkText: 'Généré gratuitement avec Geniis · Passez Starter pour un export sans mention',
  sponsorCardEnabled: true,
  sponsorCardBadge: 'Partenaire Offre Découverte',
  sponsorCardTitle: 'Propulsez votre activité avec Geniis Pro & Packs Crédits',
  sponsorCardText: 'Débloquez les modèles IA premium, les exports sans mention et l’automatisation 24/7 dès {{MIN_PAID_PRICE}}/mois.',
  sponsorCardCtaLabel: 'Découvrir les offres',
  sponsorCardUrl: '#tarifs',
  microPassEnabled: true,
  microPassLabel: 'Pass Journée Illimité 24h',
  microPassDurationHours: 24,
  microPassPriceEur: 1.5,
  microPassPriceXof: 950,
  microPassCreditsGranted: 80,
  revenueHunterAddonEnabled: true,
  revenueHunterAddonLabel: 'Agent Chasseur Clients & Veille (Option autonome 30j)',
  revenueHunterAddonDurationDays: 30,
  revenueHunterAddonPriceEur: 15,
  revenueHunterAddonPriceXof: 9500,
};

export function resolveSponsorCardText(
  rawText: string | undefined | null,
  formattedMinPaidPrice: string,
): string {
  const base = String(rawText || DEFAULT_FREE_TIER_ECONOMY_CONFIG.sponsorCardText).trim();
  if (!base) return '';
  return base
    .replace(/\{\{\s*MIN_PAID_PRICE\s*\}\}/gi, formattedMinPaidPrice)
    .replace(/\b19\s*€/g, formattedMinPaidPrice);
}

export function getDefaultEntitlementsForPlan(
  planId: string,
  base?: { byomAllowed?: boolean; digitalTwinAllowed?: boolean },
): PlanModuleEntitlements {
  const id = (planId || 'free').toLowerCase();
  if (id === 'free') {
    return {
      vaultEnabled: false,
      exportsEnabled: true,
      tutorEducationEnabled: true,
      enterpriseWorkforceEnabled: true,
      studioCreationEnabled: true,
      seoAuditEnabled: false,
      sharedNetworkEnabled: false,
      schedulerAutopilotEnabled: false,
      byomAllowed: base?.byomAllowed ?? false,
      digitalTwinAllowed: base?.digitalTwinAllowed ?? false,
      prioritySupport: false,
      exportWatermarkEnabled: true,
      sponsorBannerEnabled: true,
      companionDevicesMax: 1,
      storageQuotaMb: 100,
      dailyMissionCap: 15,
      allowedAiModelTiers: ['best_value_power'],
    };
  }
  if (id === 'starter') {
    return {
      vaultEnabled: true,
      exportsEnabled: true,
      tutorEducationEnabled: true,
      enterpriseWorkforceEnabled: true,
      studioCreationEnabled: true,
      seoAuditEnabled: false,
      sharedNetworkEnabled: false,
      schedulerAutopilotEnabled: true,
      byomAllowed: base?.byomAllowed ?? true,
      digitalTwinAllowed: base?.digitalTwinAllowed ?? false,
      prioritySupport: false,
      exportWatermarkEnabled: false,
      sponsorBannerEnabled: false,
      companionDevicesMax: 3,
      storageQuotaMb: 2048,
      dailyMissionCap: 0,
      allowedAiModelTiers: ['best_value_power', 'affordable_elite'],
    };
  }
  if (id === 'pro') {
    return {
      vaultEnabled: true,
      exportsEnabled: true,
      tutorEducationEnabled: true,
      enterpriseWorkforceEnabled: true,
      studioCreationEnabled: true,
      seoAuditEnabled: true,
      sharedNetworkEnabled: true,
      schedulerAutopilotEnabled: true,
      byomAllowed: base?.byomAllowed ?? true,
      digitalTwinAllowed: base?.digitalTwinAllowed ?? true,
      prioritySupport: false,
      exportWatermarkEnabled: false,
      sponsorBannerEnabled: false,
      companionDevicesMax: 10,
      storageQuotaMb: 10240,
      dailyMissionCap: 0,
      allowedAiModelTiers: ['best_value_power', 'affordable_elite', 'premium_frontier'],
    };
  }
  // business, business_plus, enterprise, custom high plans
  return {
    vaultEnabled: true,
    exportsEnabled: true,
    tutorEducationEnabled: true,
    enterpriseWorkforceEnabled: true,
    studioCreationEnabled: true,
    seoAuditEnabled: true,
    sharedNetworkEnabled: true,
    schedulerAutopilotEnabled: true,
    byomAllowed: base?.byomAllowed ?? true,
    digitalTwinAllowed: base?.digitalTwinAllowed ?? true,
    prioritySupport: true,
    exportWatermarkEnabled: false,
    sponsorBannerEnabled: false,
    companionDevicesMax: -1,
    storageQuotaMb: id === 'enterprise' ? -1 : 51200,
    dailyMissionCap: 0,
    allowedAiModelTiers: ['best_value_power', 'affordable_elite', 'premium_frontier'],
  };
}

export function buildDefaultCustomOptionsForPlan(
  plan: Pick<AdminPlanSpec, 'id' | 'maxAgents' | 'monthlyIncludedCredits' | 'highlights'>,
  entitlements: PlanModuleEntitlements,
): PlanCustomOption[] {
  const highlights = Array.isArray(plan.highlights) ? plan.highlights : [];
  if (highlights.length > 0) {
    return highlights.map((label, idx) => {
      const lower = label.toLowerCase();
      let linkedFeature: PlanFeatureKey | 'none' = 'none';
      if (lower.includes('coffre') || lower.includes('stockage')) linkedFeature = 'vaultEnabled';
      else if (lower.includes('export') || lower.includes('pdf')) linkedFeature = 'exportsEnabled';
      else if (lower.includes('répétiteur') || lower.includes('scolaire') || lower.includes('éduc')) linkedFeature = 'tutorEducationEnabled';
      else if (lower.includes('jumeau') || lower.includes('simulateur')) linkedFeature = 'digitalTwinAllowed';
      else if (lower.includes('byom') || lower.includes('externe') || lower.includes('ia priv')) linkedFeature = 'byomAllowed';
      else if (lower.includes('seo') || lower.includes('audit') || lower.includes('visibilité') || lower.includes('site')) linkedFeature = 'seoAuditEnabled';
      else if (lower.includes('réseau') || lower.includes('partagé') || lower.includes('bibliothèque')) linkedFeature = 'sharedNetworkEnabled';
      else if (lower.includes('support')) linkedFeature = 'prioritySupport';
      else if (lower.includes('studio')) linkedFeature = 'studioCreationEnabled';

      const enabled = linkedFeature !== 'none' ? Boolean(entitlements[linkedFeature]) : true;
      return {
        id: `opt-${plan.id}-${idx + 1}`,
        label,
        enabled,
        linkedFeature,
      };
    });
  }

  const creditOption: PlanCustomOption =
    plan.id === 'free'
      ? {
          id: `opt-${plan.id}-credits`,
          label: 'Accès IA selon disponibilité serveur (capacité partagée & limites journalières)',
          enabled: true,
          linkedFeature: 'none',
        }
      : {
          id: `opt-${plan.id}-credits`,
          label: `${Number(plan.monthlyIncludedCredits || 0).toLocaleString('fr-FR')} crédits mensuels inclus`,
          enabled: true,
          linkedFeature: 'none',
        };

  return [
    {
      id: `opt-${plan.id}-agents`,
      label: `Jusqu’à ${plan.maxAgents} agents spécialisés actifs`,
      enabled: true,
      linkedFeature: 'enterpriseWorkforceEnabled',
    },
    creditOption,
    {
      id: `opt-${plan.id}-vault`,
      label:
        plan.id === 'free'
          ? 'Option Pass Journée 24h ou crédits pour modèle précis'
          : 'Coffre documentaire chiffré & Exports PDF/DOCX/XLSX',
      enabled: plan.id === 'free' ? true : entitlements.vaultEnabled,
      linkedFeature: plan.id === 'free' ? 'none' : 'vaultEnabled',
    },
  ];
}

export function resolvePlanEntitlements(
  plan?: Partial<Pick<AdminPlanSpec, 'id' | 'byomAllowed' | 'digitalTwinAllowed' | 'entitlements' | 'customOptions'>> | null,
): PlanModuleEntitlements {
  const planId = plan?.id || 'free';
  const defaults = getDefaultEntitlementsForPlan(planId, {
    byomAllowed: plan?.byomAllowed,
    digitalTwinAllowed: plan?.digitalTwinAllowed,
  });
  const raw = plan?.entitlements;
  const merged: PlanModuleEntitlements = {
    ...defaults,
    ...(raw || {}),
    byomAllowed: raw?.byomAllowed !== undefined ? Boolean(raw.byomAllowed) : Boolean(plan?.byomAllowed ?? defaults.byomAllowed),
    digitalTwinAllowed:
      raw?.digitalTwinAllowed !== undefined
        ? Boolean(raw.digitalTwinAllowed)
        : Boolean(plan?.digitalTwinAllowed ?? defaults.digitalTwinAllowed),
    allowedAiModelTiers:
      Array.isArray(raw?.allowedAiModelTiers) && raw.allowedAiModelTiers.length > 0
        ? (raw.allowedAiModelTiers.filter((t): t is AiModelPriorityTier =>
            t === 'best_value_power' || t === 'affordable_elite' || t === 'premium_frontier',
          ) as AiModelPriorityTier[])
        : defaults.allowedAiModelTiers,
  };

  // Apply explicit linked option toggles if customOptions explicitly override a linked feature
  if (Array.isArray(plan?.customOptions)) {
    const linkedValues = new Map<PlanFeatureKey, boolean>();
    for (const opt of plan.customOptions) {
      if (opt.linkedFeature && opt.linkedFeature !== 'none') {
        const prev = linkedValues.get(opt.linkedFeature);
        // Enabled if at least one option linked to that feature is enabled
        linkedValues.set(opt.linkedFeature, Boolean(prev || opt.enabled));
      }
    }
    linkedValues.forEach((val, key) => {
      (merged as any)[key] = val;
    });
  }

  return merged;
}

export function formatStorageQuotaLabel(mb: number): string {
  if (mb < 0) return 'Stockage illimité';
  if (mb >= 1024) return `${(mb / 1024).toFixed(mb % 1024 === 0 ? 0 : 1)} Go`;
  return `${mb} Mo`;
}

export function getDisplayOptionsForPlan(plan: Partial<AdminPlanSpec>): PlanCustomOption[] {
  const ent = resolvePlanEntitlements(plan);
  if (Array.isArray(plan.customOptions) && plan.customOptions.length > 0) {
    return plan.customOptions;
  }
  return buildDefaultCustomOptionsForPlan(
    {
      id: plan.id || 'free',
      maxAgents: plan.maxAgents ?? 15,
      monthlyIncludedCredits: plan.monthlyIncludedCredits ?? (plan.id === 'free' ? 0 : 50),
      highlights: plan.highlights || [],
    },
    ent,
  );
}
