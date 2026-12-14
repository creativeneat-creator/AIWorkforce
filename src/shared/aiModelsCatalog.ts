import type {
  AdminAiModelSpec,
  AiModelPriorityTier,
  AiRoleDomain,
  DirectAiProvider,
} from './types.ts';

export interface DirectProviderMeta {
  provider: DirectAiProvider;
  label: string;
  directApiBaseUrl: string;
  billingDashboardUrl: string;
  defaultHeaderStyle: 'bearer' | 'x-api-key' | 'google-genai';
  competitivenessNote: string;
}

export const DIRECT_AI_PROVIDERS: DirectProviderMeta[] = [
  {
    provider: 'deepseek',
    label: 'DeepSeek Direct (api.deepseek.com)',
    directApiBaseUrl: 'https://api.deepseek.com/v1/chat/completions',
    billingDashboardUrl: 'https://platform.deepseek.com/top_up',
    defaultHeaderStyle: 'bearer',
    competitivenessNote: 'Rapport puissance/prix imbattable pour code, finance, logique et raisonnement.',
  },
  {
    provider: 'google',
    label: 'Google Gemini Direct (Generative Language API)',
    directApiBaseUrl: 'https://generativelanguage.googleapis.com',
    billingDashboardUrl: 'https://aistudio.google.com/apikey',
    defaultHeaderStyle: 'google-genai',
    competitivenessNote: 'Moteur natif ultra-rapide, multimodal et recherche web en temps réel.',
  },
  {
    provider: 'mistral',
    label: 'Mistral AI Direct (api.mistral.ai)',
    directApiBaseUrl: 'https://api.mistral.ai/v1/chat/completions',
    billingDashboardUrl: 'https://console.mistral.ai/billing',
    defaultHeaderStyle: 'bearer',
    competitivenessNote: 'Excellence francophone, droit européen/OHADA et Codestral spécialisé code.',
  },
  {
    provider: 'qwen',
    label: 'Alibaba Qwen Direct (Model Studio)',
    directApiBaseUrl: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions',
    billingDashboardUrl: 'https://modelstudio.console.alibabacloud.com/',
    defaultHeaderStyle: 'bearer',
    competitivenessNote: 'Très faible coût sur le code (Qwen Coder) et le multilingue.',
  },
  {
    provider: 'openai',
    label: 'OpenAI Direct (api.openai.com)',
    directApiBaseUrl: 'https://api.openai.com/v1/chat/completions',
    billingDashboardUrl: 'https://platform.openai.com/settings/organization/billing/overview',
    defaultHeaderStyle: 'bearer',
    competitivenessNote: 'Polyvalence solide avec GPT-4.1 Mini abordable et GPT-4o.',
  },
  {
    provider: 'cohere',
    label: 'Cohere Direct (api.cohere.com)',
    directApiBaseUrl: 'https://api.cohere.com/v2/chat',
    billingDashboardUrl: 'https://dashboard.cohere.com/billing',
    defaultHeaderStyle: 'bearer',
    competitivenessNote: 'Spécialisé synthèse documentaire, recherche d’entreprise et support multilingue.',
  },
  {
    provider: 'anthropic',
    label: 'Anthropic Direct (api.anthropic.com)',
    directApiBaseUrl: 'https://api.anthropic.com/v1/messages',
    billingDashboardUrl: 'https://console.anthropic.com/settings/billing',
    defaultHeaderStyle: 'x-api-key',
    competitivenessNote: 'Rédaction & architecture complexe premium (tarif fournisseur plus élevé).',
  },
];

export const ROLE_DOMAIN_LABELS: Record<AiRoleDomain, string> = {
  coding: 'Développement, Code & Technique',
  finance_tax: 'Comptabilité, Finance & Fiscalité',
  legal: 'Juridique, Contrats & Conformité',
  pedagogy: 'Pédagogie, Répétiteur & Enseignement',
  marketing_social: 'Marketing, Réseaux Sociaux & SEO',
  creative_media: 'Studio Créatif, Vidéo & Design',
  support_ops: 'Support Client, WhatsApp & Opérations',
  general: 'Direction & Polyvalent Entreprise',
};

export const PRIORITY_TIER_LABELS: Record<AiModelPriorityTier, string> = {
  best_value_power: 'Puissant & Ultra-Économique (Recommandé #1)',
  affordable_elite: 'Haute Puissance Abordable',
  premium_frontier: 'Modèle Premium Spécialisé',
};

export const DEFAULT_ADMIN_AI_MODELS: AdminAiModelSpec[] = [
  {
    id: 'ds-v3-chat',
    provider: 'deepseek',
    providerLabel: 'DeepSeek Direct',
    modelId: 'deepseek-chat',
    displayName: 'DeepSeek-V3 (Ultra-Économique & Puissant)',
    priorityTier: 'best_value_power',
    priorityRank: 1,
    isEnabled: true,
    isDefaultPlatform: true,
    isDualBrainPrepCandidate: true,
    wholesaleInputPer1MTokensEur: 0.25,
    wholesaleOutputPer1MTokensEur: 1.02,
    markupPercent: 180,
    avgTokensPerMissionInput: 3500,
    avgTokensPerMissionOutput: 1800,
    overrideMissionPriceEur: null,
    overrideMissionCredits: null,
    eurPerCredit: 0.04,
    reliabilityByDomain: {
      coding: 96,
      finance_tax: 95,
      legal: 90,
      pedagogy: 93,
      marketing_social: 91,
      creative_media: 84,
      support_ops: 94,
      general: 94,
    },
    roleSkillsByDomain: {
      coding: ['Architecture full-stack & TypeScript', 'Débogage rapide', 'Coût 10x inférieur à Anthropic'],
      finance_tax: ['Calculs fiscaux & bilans OHADA/PCG', 'Tableaux chiffrés rigoureux', 'Analyse de marges'],
      pedagogy: ['Explications mathématiques & sciences pas à pas', 'Correction d’exercices structurée'],
      support_ops: ['Réponses structurées multi-canaux', 'Tri & résolution rapide'],
      general: ['Synthèse opérationnelle', 'Rédaction de livrables JSON propres'],
    },
    strengthsSummary: 'Meilleur rapport puissance/prix du marché pour coder, calculer et rédiger sans surcoût.',
    limitationsNote: 'Pas de génération d’images directe.',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'google-gemini-flash-lite',
    provider: 'google',
    providerLabel: 'Google Gemini Direct',
    modelId: 'gemini-3.5-flash-lite',
    displayName: 'Gemini Flash-Lite (Vitesse & Bas Coût)',
    priorityTier: 'best_value_power',
    priorityRank: 2,
    isEnabled: true,
    isDefaultPlatform: false,
    isDualBrainPrepCandidate: true,
    wholesaleInputPer1MTokensEur: 0.09,
    wholesaleOutputPer1MTokensEur: 0.37,
    markupPercent: 200,
    avgTokensPerMissionInput: 3500,
    avgTokensPerMissionOutput: 1800,
    overrideMissionPriceEur: null,
    overrideMissionCredits: null,
    eurPerCredit: 0.04,
    reliabilityByDomain: {
      coding: 87,
      finance_tax: 86,
      legal: 85,
      pedagogy: 94,
      marketing_social: 95,
      creative_media: 92,
      support_ops: 96,
      general: 91,
    },
    roleSkillsByDomain: {
      pedagogy: ['Tutorat interactif fluide', 'Quiz adaptatifs instantanés', 'Multilingue naturel'],
      marketing_social: ['Posts Facebook/Instagram/LinkedIn rapides', 'Calendriers éditoriaux', 'FAQ SEO'],
      support_ops: ['Réponses WhatsApp & SAV en < 2s', 'Qualification de leads'],
      creative_media: ['Scripts vidéo & storyboards rapides', 'Briefs créatifs'],
    },
    strengthsSummary: 'Coût minimal et latence quasi instantanée pour pédagogie, réseaux sociaux et relation client.',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'mistral-codestral',
    provider: 'mistral',
    providerLabel: 'Mistral AI Direct',
    modelId: 'codestral-latest',
    displayName: 'Mistral Codestral (Spécialiste Code Économique)',
    priorityTier: 'best_value_power',
    priorityRank: 3,
    isEnabled: true,
    isDefaultPlatform: false,
    wholesaleInputPer1MTokensEur: 0.28,
    wholesaleOutputPer1MTokensEur: 0.85,
    markupPercent: 170,
    avgTokensPerMissionInput: 4000,
    avgTokensPerMissionOutput: 2200,
    overrideMissionPriceEur: null,
    overrideMissionCredits: null,
    eurPerCredit: 0.04,
    reliabilityByDomain: {
      coding: 96,
      finance_tax: 82,
      legal: 80,
      pedagogy: 84,
      marketing_social: 80,
      creative_media: 78,
      support_ops: 85,
      general: 84,
    },
    roleSkillsByDomain: {
      coding: ['Génération de patchs & diff propres', 'Tests automatisés & refactoring', 'Respect strict des schémas'],
    },
    strengthsSummary: 'Modèle européen dédié au développement logiciel à tarif 8x inférieur aux modèles US premium.',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'qwen-coder-32b',
    provider: 'qwen',
    providerLabel: 'Alibaba Qwen Direct',
    modelId: 'qwen-2.5-coder-32b-instruct',
    displayName: 'Qwen Coder 32B (Code Haute Efficacité)',
    priorityTier: 'best_value_power',
    priorityRank: 4,
    isEnabled: true,
    isDefaultPlatform: false,
    wholesaleInputPer1MTokensEur: 0.18,
    wholesaleOutputPer1MTokensEur: 0.55,
    markupPercent: 180,
    avgTokensPerMissionInput: 4000,
    avgTokensPerMissionOutput: 2000,
    overrideMissionPriceEur: null,
    overrideMissionCredits: null,
    eurPerCredit: 0.04,
    reliabilityByDomain: {
      coding: 94,
      finance_tax: 84,
      legal: 78,
      pedagogy: 86,
      marketing_social: 82,
      creative_media: 80,
      support_ops: 86,
      general: 85,
    },
    roleSkillsByDomain: {
      coding: ['Code backend, SQL & scripts DevOps', 'Audit technique économique', 'Correction de bugs'],
    },
    strengthsSummary: 'Alternative ultra-compétitive pour développeurs, webmasters et automatisation technique.',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'ds-r1-reasoner',
    provider: 'deepseek',
    providerLabel: 'DeepSeek Direct',
    modelId: 'deepseek-reasoner',
    displayName: 'DeepSeek-R1 (Raisonnement Avancé & Audit)',
    priorityTier: 'affordable_elite',
    priorityRank: 5,
    isEnabled: true,
    isDefaultPlatform: false,
    wholesaleInputPer1MTokensEur: 0.51,
    wholesaleOutputPer1MTokensEur: 2.02,
    markupPercent: 150,
    avgTokensPerMissionInput: 4000,
    avgTokensPerMissionOutput: 2600,
    overrideMissionPriceEur: null,
    overrideMissionCredits: null,
    eurPerCredit: 0.04,
    reliabilityByDomain: {
      coding: 97,
      finance_tax: 97,
      legal: 93,
      pedagogy: 95,
      marketing_social: 86,
      creative_media: 82,
      support_ops: 88,
      general: 94,
    },
    roleSkillsByDomain: {
      coding: ['Architecture complexe & sécurité', 'Résolution de bugs difficiles'],
      finance_tax: ['Audit fiscal, liasses & modélisation', 'Contrôle de cohérence comptable'],
      legal: ['Analyse multi-clauses & conformité réglementaire'],
      pedagogy: ['Démonstrations mathématiques avancées (Lycée / Supérieur)'],
    },
    strengthsSummary: 'Raisonnement chaîne-de-pensée de niveau expert pour audit comptable, droit et code complexe.',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'google-gemini-hydrogen',
    provider: 'google',
    providerLabel: 'Google Gemini Direct',
    modelId: 'gemini-4-hydrogen',
    displayName: 'Gemini 4 Hydrogen (Recherche Pays & Multimodal)',
    priorityTier: 'affordable_elite',
    priorityRank: 6,
    isEnabled: true,
    isDefaultPlatform: false,
    wholesaleInputPer1MTokensEur: 0.45,
    wholesaleOutputPer1MTokensEur: 1.65,
    markupPercent: 160,
    avgTokensPerMissionInput: 4000,
    avgTokensPerMissionOutput: 2000,
    overrideMissionPriceEur: null,
    overrideMissionCredits: null,
    eurPerCredit: 0.04,
    reliabilityByDomain: {
      coding: 92,
      finance_tax: 93,
      legal: 92,
      pedagogy: 96,
      marketing_social: 95,
      creative_media: 96,
      support_ops: 94,
      general: 95,
    },
    roleSkillsByDomain: {
      finance_tax: ['Recherche des lois de finances en direct par pays', 'Synthèses chiffrées'],
      legal: ['Vérification textes locaux à jour via Google Search'],
      pedagogy: ['Adaptation précise aux programmes scolaires nationaux'],
      creative_media: ['Direction artistique, scripts & campagnes multimodales'],
      marketing_social: ['Stratégie SEO & tendances locales en temps réel'],
    },
    strengthsSummary: 'Idéal quand le poste exige des lois locales à jour (Google Search intégré) et du multimodal.',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'openai-gpt41-mini',
    provider: 'openai',
    providerLabel: 'OpenAI Direct',
    modelId: 'gpt-4.1-mini',
    displayName: 'GPT-4.1 Mini (Polyvalent Équilibré)',
    priorityTier: 'affordable_elite',
    priorityRank: 7,
    isEnabled: true,
    isDefaultPlatform: false,
    wholesaleInputPer1MTokensEur: 0.37,
    wholesaleOutputPer1MTokensEur: 1.48,
    markupPercent: 150,
    avgTokensPerMissionInput: 3500,
    avgTokensPerMissionOutput: 1800,
    overrideMissionPriceEur: null,
    overrideMissionCredits: null,
    eurPerCredit: 0.04,
    reliabilityByDomain: {
      coding: 91,
      finance_tax: 90,
      legal: 89,
      pedagogy: 92,
      marketing_social: 93,
      creative_media: 90,
      support_ops: 94,
      general: 93,
    },
    roleSkillsByDomain: {
      support_ops: ['Respect fidèle des consignes de service', 'Ton commercial fluide'],
      marketing_social: ['Copywriting multilingue', 'Fiches produits e-commerce'],
      coding: ['Scripts et intégrations API courantes'],
    },
    strengthsSummary: 'Équilibre fiable pour la rédaction commerciale, le e-commerce et le support structuré.',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'mistral-large-latest',
    provider: 'mistral',
    providerLabel: 'Mistral AI Direct',
    modelId: 'mistral-large-latest',
    displayName: 'Mistral Large (Expert Francophone & Juridique)',
    priorityTier: 'affordable_elite',
    priorityRank: 8,
    isEnabled: true,
    isDefaultPlatform: false,
    wholesaleInputPer1MTokensEur: 1.85,
    wholesaleOutputPer1MTokensEur: 5.55,
    markupPercent: 130,
    avgTokensPerMissionInput: 3500,
    avgTokensPerMissionOutput: 1800,
    overrideMissionPriceEur: null,
    overrideMissionCredits: null,
    eurPerCredit: 0.04,
    reliabilityByDomain: {
      coding: 90,
      finance_tax: 91,
      legal: 95,
      pedagogy: 93,
      marketing_social: 94,
      creative_media: 89,
      support_ops: 92,
      general: 93,
    },
    roleSkillsByDomain: {
      legal: ['Rédaction juridique en français impeccable', 'Analyse réglementaire OHADA & UE'],
      marketing_social: ['Rédaction éditoriale francophone nuancée'],
    },
    strengthsSummary: 'Référence francophone pour juristes, direction et rédaction institutionnelle exigeante.',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'anthropic-claude-haiku',
    provider: 'anthropic',
    providerLabel: 'Anthropic Direct',
    modelId: 'claude-3-5-haiku-latest',
    displayName: 'Claude 3.5 Haiku (Anthropic Abordable)',
    priorityTier: 'affordable_elite',
    priorityRank: 9,
    isEnabled: true,
    isDefaultPlatform: false,
    wholesaleInputPer1MTokensEur: 0.74,
    wholesaleOutputPer1MTokensEur: 3.7,
    markupPercent: 135,
    avgTokensPerMissionInput: 3500,
    avgTokensPerMissionOutput: 1800,
    overrideMissionPriceEur: null,
    overrideMissionCredits: null,
    eurPerCredit: 0.04,
    reliabilityByDomain: {
      coding: 90,
      finance_tax: 88,
      legal: 89,
      pedagogy: 91,
      marketing_social: 92,
      creative_media: 90,
      support_ops: 93,
      general: 91,
    },
    roleSkillsByDomain: {
      marketing_social: ['Style rédactionnel naturel sans clichés'],
      support_ops: ['Synthèse client claire et nuancée'],
    },
    strengthsSummary: 'Option Anthropic plus légère pour ceux qui apprécient le style Claude à budget modéré.',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'anthropic-claude-sonnet-4',
    provider: 'anthropic',
    providerLabel: 'Anthropic Direct',
    modelId: 'claude-sonnet-4-20250514',
    displayName: 'Claude Sonnet 4 (Premium Haute Précision)',
    priorityTier: 'premium_frontier',
    priorityRank: 10,
    isEnabled: true,
    isDefaultPlatform: false,
    wholesaleInputPer1MTokensEur: 2.78,
    wholesaleOutputPer1MTokensEur: 13.89,
    markupPercent: 115,
    avgTokensPerMissionInput: 3800,
    avgTokensPerMissionOutput: 2000,
    overrideMissionPriceEur: null,
    overrideMissionCredits: null,
    eurPerCredit: 0.04,
    reliabilityByDomain: {
      coding: 97,
      finance_tax: 94,
      legal: 96,
      pedagogy: 95,
      marketing_social: 95,
      creative_media: 94,
      support_ops: 94,
      general: 96,
    },
    roleSkillsByDomain: {
      coding: ['Refactoring critique multi-fichiers (coût premium)'],
      legal: ['Relecture contractuelle critique haute nuance'],
      creative_media: ['Rédaction stratégique longue & direction éditoriale'],
    },
    strengthsSummary: 'Modèle premium très puissant mais nettement plus coûteux que DeepSeek-V3 ou Codestral.',
    limitationsNote: 'Recommandé uniquement pour les dossiers critiques où le budget importe peu.',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

export function inferRoleDomain(title: string, department = ''): AiRoleDomain {
  const txt = `${title} ${department}`.toLowerCase();
  if (/d[ée]velopp|dev|ing[ée]nieur logiciel|code|webmaster|devops|tech|qa|architecte si|data/.test(txt)) {
    return 'coding';
  }
  if (/comptab|financ|fiscal|audit|tr[ée]sor|contr[ôo]le de gestion|facturation|paie/.test(txt)) {
    return 'finance_tax';
  }
  if (/jurid|avocat|juriste|conformit|rgpd|contrat|notaire|rh|social/.test(txt)) {
    return 'legal';
  }
  if (/r[ée]p[ée]tit|enseignant|prof|p[ée]dagog|format|tuteur|[ée]cole|cours/.test(txt)) {
    return 'pedagogy';
  }
  if (/community|marketing|seo|acquisition|growth|publicit|social media|r[ée]dacteur|e-commerce|commercial/.test(txt)) {
    return 'marketing_social';
  }
  if (/tournage|r[ée]alisateur|vid[ée]o|graphiste|design|monteur|son|studio cr[ée]atif|photo|cr[ée]atif/.test(txt)) {
    return 'creative_media';
  }
  if (/support|sav|service client|whatsapp|accueil|standard|secr[ée]t|assistant|op[ée]rations/.test(txt)) {
    return 'support_ops';
  }
  return 'general';
}

export interface ModelMissionEconomics {
  wholesaleCostPerMissionEur: number;
  clientPricePerMissionEur: number;
  netProfitPerMissionEur: number;
  creditsPerMission: number;
  monthlyWholesaleEur: number;
  monthlyClientPriceEur: number;
  monthlyNetProfitEur: number;
  monthlyCredits: number;
  effectiveMarginPercent: number;
}

export function computeModelMissionEconomics(
  model: AdminAiModelSpec,
  missionsPerMonth = 40,
): ModelMissionEconomics {
  const inM = Math.max(0.0001, (model.avgTokensPerMissionInput || 3500) / 1_000_000);
  const outM = Math.max(0.0001, (model.avgTokensPerMissionOutput || 1800) / 1_000_000);
  const wholesalePerMission =
    inM * Math.max(0, model.wholesaleInputPer1MTokensEur) +
    outM * Math.max(0, model.wholesaleOutputPer1MTokensEur);

  const markupFactor = 1 + Math.max(0, model.markupPercent) / 100;
  const computedPriceEur = wholesalePerMission * markupFactor;
  const eurPerCredit = Math.max(0.005, model.eurPerCredit || 0.04);

  const clientPricePerMissionEur =
    typeof model.overrideMissionPriceEur === 'number' && model.overrideMissionPriceEur > 0
      ? model.overrideMissionPriceEur
      : Math.max(0.002, Number(computedPriceEur.toFixed(4)));

  const creditsPerMission =
    typeof model.overrideMissionCredits === 'number' && model.overrideMissionCredits > 0
      ? model.overrideMissionCredits
      : Math.max(0.05, Number((clientPricePerMissionEur / eurPerCredit).toFixed(2)));

  const netProfitPerMissionEur = Math.max(0, clientPricePerMissionEur - wholesalePerMission);
  const safeMonths = Math.max(1, missionsPerMonth);
  const effectiveMarginPercent =
    clientPricePerMissionEur > 0
      ? Math.round((netProfitPerMissionEur / clientPricePerMissionEur) * 100)
      : 0;

  return {
    wholesaleCostPerMissionEur: wholesalePerMission,
    clientPricePerMissionEur,
    netProfitPerMissionEur,
    creditsPerMission,
    monthlyWholesaleEur: wholesalePerMission * safeMonths,
    monthlyClientPriceEur: clientPricePerMissionEur * safeMonths,
    monthlyNetProfitEur: netProfitPerMissionEur * safeMonths,
    monthlyCredits: Number((creditsPerMission * safeMonths).toFixed(1)),
    effectiveMarginPercent,
  };
}

export interface RecommendedModelItem {
  model: AdminAiModelSpec;
  domain: AiRoleDomain;
  reliabilityPercent: number;
  skillsForRole: string[];
  economics: ModelMissionEconomics;
  valueScore: number;
}

const TIER_WEIGHT: Record<AiModelPriorityTier, number> = {
  best_value_power: 1,
  affordable_elite: 2,
  premium_frontier: 3,
};

export function recommendModelsForRole(
  title: string,
  department: string,
  catalog: AdminAiModelSpec[],
  missionsPerMonth = 40,
): RecommendedModelItem[] {
  const domain = inferRoleDomain(title, department);
  const activeModels = catalog.filter((m) => m.isEnabled);

  const enriched: RecommendedModelItem[] = activeModels.map((model) => {
    const reliabilityPercent =
      model.reliabilityByDomain?.[domain] ?? model.reliabilityByDomain?.general ?? 88;
    const skillsForRole =
      model.roleSkillsByDomain?.[domain] ||
      model.roleSkillsByDomain?.general || [model.strengthsSummary];
    const economics = computeModelMissionEconomics(model, missionsPerMonth);
    // Cheapest-powerful ranking: reward high reliability & low mission price & best_value_power tier
    const tierPenalty = (TIER_WEIGHT[model.priorityTier] - 1) * 18;
    const costPenalty = Math.min(25, economics.clientPricePerMissionEur * 180);
    const valueScore = Number((reliabilityPercent - tierPenalty - costPenalty).toFixed(2));
    return {
      model,
      domain,
      reliabilityPercent,
      skillsForRole,
      economics,
      valueScore,
    };
  });

  // Sort strictly: best_value_power -> affordable_elite -> premium_frontier, then valueScore desc, then priorityRank asc
  return enriched.sort((a, b) => {
    const tierDiff = TIER_WEIGHT[a.model.priorityTier] - TIER_WEIGHT[b.model.priorityTier];
    if (tierDiff !== 0) return tierDiff;
    if (Math.abs(b.valueScore - a.valueScore) > 1.5) return b.valueScore - a.valueScore;
    return (a.model.priorityRank || 99) - (b.model.priorityRank || 99);
  });
}
