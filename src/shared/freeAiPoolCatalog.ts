import type {
  AiRoleDomain,
  FreePoolDurationType,
  FreePoolModelSpec,
  FreePoolProviderId,
} from './types.ts';

export interface FreePoolProviderMeta {
  provider: FreePoolProviderId;
  label: string;
  description: string;
  portalUrl: string;
  apiBaseUrl: string;
  envVarHint: string;
  defaultDurationType: FreePoolDurationType;
  defaultTrialDays: number | null;
  defaultDailyRequestLimit: number;
  defaultMonthlyRequestLimit: number;
  defaultDailyTokenLimit: number;
  defaultPriorityOrder: number;
  durationHint: string;
}

export const FREE_POOL_PROVIDERS_META: FreePoolProviderMeta[] = [
  {
    provider: 'google_free',
    label: 'Google Gemini AI Studio (Free Tier)',
    description: 'Pédagogie, multimodal léger et raisonnement rapide sans facturation au démarrage.',
    portalUrl: 'https://aistudio.google.com/apikey',
    apiBaseUrl: 'https://generativelanguage.googleapis.com',
    envVarHint: 'GEMINI_FREE_POOL_API_KEY',
    defaultDurationType: 'permanent_daily',
    defaultTrialDays: null,
    defaultDailyRequestLimit: 1200,
    defaultMonthlyRequestLimit: 30000,
    defaultDailyTokenLimit: 1000000,
    defaultPriorityOrder: 1,
    durationHint: 'Quota gratuit permanent réinitialisé chaque jour (24h).',
  },
  {
    provider: 'groq',
    label: 'Groq Cloud (LPU Ultra-Rapide)',
    description: 'Exécution ultra-rapide Llama 3.3 70B, Qwen & Mixtral pour réponse quasi instantanée.',
    portalUrl: 'https://console.groq.com/keys',
    apiBaseUrl: 'https://api.groq.com/openai/v1/chat/completions',
    envVarHint: 'GROQ_FREE_API_KEY',
    defaultDurationType: 'permanent_daily',
    defaultTrialDays: null,
    defaultDailyRequestLimit: 1000,
    defaultMonthlyRequestLimit: 25000,
    defaultDailyTokenLimit: 500000,
    defaultPriorityOrder: 2,
    durationHint: 'Palier gratuit permanent à quota journalier (tokens/jour).',
  },
  {
    provider: 'openrouter_free',
    label: 'OpenRouter (:free Models)',
    description: 'Passerelle multi-modèles (:free) incluant DeepSeek V3/R1, Qwen Coder et Llama 3.3.',
    portalUrl: 'https://openrouter.ai/keys',
    apiBaseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    envVarHint: 'OPENROUTER_FREE_API_KEY',
    defaultDurationType: 'permanent_daily',
    defaultTrialDays: null,
    defaultDailyRequestLimit: 200,
    defaultMonthlyRequestLimit: 5000,
    defaultDailyTokenLimit: 400000,
    defaultPriorityOrder: 3,
    durationHint: 'Modèles tagués :free soumis à quota journalier par clé.',
  },
  {
    provider: 'nvidia_nim',
    label: 'NVIDIA NIM (Build Free Tier)',
    description: 'Crédits développeur gratuits pour DeepSeek, Mistral Large, Llama 70B/405B.',
    portalUrl: 'https://build.nvidia.com/',
    apiBaseUrl: 'https://integrate.api.nvidia.com/v1/chat/completions',
    envVarHint: 'NVIDIA_NIM_API_KEY',
    defaultDurationType: 'trial_days',
    defaultTrialDays: 90,
    defaultDailyRequestLimit: 400,
    defaultMonthlyRequestLimit: 5000,
    defaultDailyTokenLimit: 350000,
    defaultPriorityOrder: 4,
    durationHint: 'Crédits gratuits initiaux ou durée définie par l’Admin.',
  },
  {
    provider: 'github_models',
    label: 'GitHub Models (Azure Inference Free)',
    description: 'Accès gratuit aux modèles OpenAI GPT-4o-mini, Llama, Phi et Mistral avec PAT GitHub.',
    portalUrl: 'https://github.com/marketplace/models',
    apiBaseUrl: 'https://models.inference.ai.azure.com/chat/completions',
    envVarHint: 'GITHUB_MODELS_TOKEN',
    defaultDurationType: 'permanent_daily',
    defaultTrialDays: null,
    defaultDailyRequestLimit: 150,
    defaultMonthlyRequestLimit: 4000,
    defaultDailyTokenLimit: 300000,
    defaultPriorityOrder: 5,
    durationHint: 'Quota journalier par compte GitHub (150 req/j sur modèles légers).',
  },
  {
    provider: 'cohere_trial',
    label: 'Cohere (Trial Key)',
    description: 'Rédaction structurée, finance, conformité juridique et synthèse multilingue FR/EN.',
    portalUrl: 'https://dashboard.cohere.com/api-keys',
    apiBaseUrl: 'https://api.cohere.com/v2/chat',
    envVarHint: 'COHERE_TRIAL_API_KEY',
    defaultDurationType: 'monthly_limit',
    defaultTrialDays: null,
    defaultDailyRequestLimit: 200,
    defaultMonthlyRequestLimit: 1000,
    defaultDailyTokenLimit: 250000,
    defaultPriorityOrder: 6,
    durationHint: 'Clé Trial limitée à 1 000 requêtes / mois (réinitialisation mensuelle).',
  },
  {
    provider: 'cerebras_trial',
    label: 'Cerebras Inference (Free Tier)',
    description: 'Inférence ultra-haute vitesse sur Llama 3.3 70B & Qwen pour code et analyse.',
    portalUrl: 'https://cloud.cerebras.ai/',
    apiBaseUrl: 'https://api.cerebras.ai/v1/chat/completions',
    envVarHint: 'CEREBRAS_FREE_API_KEY',
    defaultDurationType: 'permanent_daily',
    defaultTrialDays: null,
    defaultDailyRequestLimit: 600,
    defaultMonthlyRequestLimit: 15000,
    defaultDailyTokenLimit: 1000000,
    defaultPriorityOrder: 7,
    durationHint: 'Palier gratuit à plafond journalier (1M tokens/jour).',
  },
];

export const FREE_POOL_DURATION_LABELS: Record<FreePoolDurationType, string> = {
  permanent_daily: 'Gratuit permanent · Reset quotidien (24h)',
  monthly_limit: 'Plafond mensuel · Reset le 1er du mois',
  trial_days: 'Essai temporaire · Durée limitée en jours',
};

export function createDefaultFreePoolModels(): FreePoolModelSpec[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'free-google-gemini-flash',
      provider: 'google_free',
      modelId: 'gemini-3.5-flash-lite',
      displayName: 'Gemini Flash Lite (Gratuit)',
      isEnabled: true,
      priorityRank: 1,
      domains: ['pedagogy', 'general', 'creative_media', 'support_ops'],
      bestForSummary: 'Répétiteur scolaire, explications pédagogiques claires et polyvalence FR/EN.',
      contextWindowK: 1000,
      maxOutputTokens: 4096,
      updatedAt: now,
    },
    {
      id: 'free-groq-llama33-70b',
      provider: 'groq',
      modelId: 'llama-3.3-70b-versatile',
      displayName: 'Llama 3.3 70B Versatile (Groq)',
      isEnabled: true,
      priorityRank: 2,
      domains: ['general', 'support_ops', 'marketing_social', 'pedagogy'],
      bestForSummary: 'Réponses rapides pour assistants support, rédaction commerciale et synthèse.',
      contextWindowK: 128,
      maxOutputTokens: 4096,
      updatedAt: now,
    },
    {
      id: 'free-groq-qwen-32b',
      provider: 'groq',
      modelId: 'qwen-qwq-32b',
      displayName: 'Qwen 32B Reasoning (Groq)',
      isEnabled: true,
      priorityRank: 3,
      domains: ['coding', 'finance_tax', 'legal'],
      bestForSummary: 'Logique analytique, calculs comptables et débogage structuré.',
      contextWindowK: 128,
      maxOutputTokens: 4096,
      updatedAt: now,
    },
    {
      id: 'free-openrouter-deepseek-v3',
      provider: 'openrouter_free',
      modelId: 'deepseek/deepseek-chat-v3-0324:free',
      displayName: 'DeepSeek V3 (:free)',
      isEnabled: true,
      priorityRank: 2,
      domains: ['coding', 'finance_tax', 'general'],
      bestForSummary: 'Développement web/Python, audit technique et analyse chiffrée.',
      contextWindowK: 64,
      maxOutputTokens: 4096,
      updatedAt: now,
    },
    {
      id: 'free-openrouter-qwen-coder',
      provider: 'openrouter_free',
      modelId: 'qwen/qwen-2.5-coder-32b-instruct:free',
      displayName: 'Qwen 2.5 Coder 32B (:free)',
      isEnabled: true,
      priorityRank: 1,
      domains: ['coding'],
      bestForSummary: 'Spécialiste code, scripts et architecture logicielle.',
      contextWindowK: 32,
      maxOutputTokens: 4096,
      updatedAt: now,
    },
    {
      id: 'free-openrouter-llama-33',
      provider: 'openrouter_free',
      modelId: 'meta-llama/llama-3.3-70b-instruct:free',
      displayName: 'Llama 3.3 70B (:free)',
      isEnabled: true,
      priorityRank: 4,
      domains: ['marketing_social', 'creative_media', 'pedagogy', 'general'],
      bestForSummary: 'Rédaction éditoriale, social media et fiches de révision.',
      contextWindowK: 128,
      maxOutputTokens: 4096,
      updatedAt: now,
    },
    {
      id: 'free-nvidia-llama-70b',
      provider: 'nvidia_nim',
      modelId: 'meta/llama-3.3-70b-instruct',
      displayName: 'Llama 3.3 70B (NVIDIA NIM)',
      isEnabled: true,
      priorityRank: 3,
      domains: ['coding', 'general', 'finance_tax'],
      bestForSummary: 'Relais robuste haute capacité pour missions d’entreprise.',
      contextWindowK: 128,
      maxOutputTokens: 4096,
      updatedAt: now,
    },
    {
      id: 'free-github-gpt4o-mini',
      provider: 'github_models',
      modelId: 'gpt-4o-mini',
      displayName: 'GPT-4o mini (GitHub Models)',
      isEnabled: true,
      priorityRank: 2,
      domains: ['coding', 'pedagogy', 'marketing_social', 'general'],
      bestForSummary: 'JSON fiable, synthèses structurées et assistance code.',
      contextWindowK: 128,
      maxOutputTokens: 4096,
      updatedAt: now,
    },
    {
      id: 'free-cohere-command-a',
      provider: 'cohere_trial',
      modelId: 'command-a-03-2025',
      displayName: 'Cohere Command A (Trial)',
      isEnabled: true,
      priorityRank: 3,
      domains: ['legal', 'finance_tax', 'support_ops'],
      bestForSummary: 'Rédaction juridique rigoureuse, contrats et conformité FR.',
      contextWindowK: 128,
      maxOutputTokens: 4096,
      updatedAt: now,
    },
    {
      id: 'free-cerebras-llama70b',
      provider: 'cerebras_trial',
      modelId: 'llama-3.3-70b',
      displayName: 'Llama 3.3 70B (Cerebras)',
      isEnabled: true,
      priorityRank: 2,
      domains: ['coding', 'general', 'support_ops'],
      bestForSummary: 'Inférence ultra-rapide et relais de haute disponibilité.',
      contextWindowK: 64,
      maxOutputTokens: 4096,
      updatedAt: now,
    },
  ];
}

export function inferRoleDomainForFreePool(
  role?: string | null,
  prompt?: string | null,
): AiRoleDomain {
  const combined = `${role || ''} ${prompt || ''}`.toLowerCase();
  if (/(code|développ|python|react|api|script|bug|sql|html|css|svg|logiciel|dev)/.test(combined)) {
    return 'coding';
  }
  if (/(répétiteur|élève|cours|exercice|maths|physique|enseign|leçon|quiz|bac|brevet|école)/.test(combined)) {
    return 'pedagogy';
  }
  if (/(comptab|fiscal|tva|bilan|trésorerie|finance|budget|facture|devis|audit financier)/.test(combined)) {
    return 'finance_tax';
  }
  if (/(juridique|contrat|rgpd|cgu|avocat|droit|conformité|litige|clause|statuts)/.test(combined)) {
    return 'legal';
  }
  if (/(marketing|seo|post|linkedin|instagram|facebook|campagne|publicité|copywriting|emailing)/.test(combined)) {
    return 'marketing_social';
  }
  if (/(design|image|visuel|vidéo|affiche|logo|studio|créa|story|illustration)/.test(combined)) {
    return 'creative_media';
  }
  if (/(support|client|ticket|sav|secrétariat|assistant|accueil|rh|planning)/.test(combined)) {
    return 'support_ops';
  }
  return 'general';
}

export interface TargetedModelCreditPackOption {
  credits: number;
  label: string;
  discountPercent: number;
}

export const TARGETED_MODEL_CREDIT_PACKS: TargetedModelCreditPackOption[] = [
  { credits: 15, label: 'Pack Essai Modèle (15 cr.)', discountPercent: 0 },
  { credits: 40, label: 'Pack Atelier Modèle (40 cr.)', discountPercent: 10 },
  { credits: 100, label: 'Pack Intensif Modèle (100 cr.)', discountPercent: 18 },
  { credits: 250, label: 'Pack Studio Modèle (250 cr.)', discountPercent: 25 },
];
