import crypto from 'node:crypto';
import type {
  BotCrawlLogItem,
  SeoAuditSnapshot,
  SeoCompetitorRecord,
  SeoGa4Snapshot,
  SeoKeywordOpportunity,
  SeoKeywordStatus,
  SeoLocalPage,
  SeoPeriodWindow,
  SiteAdminSettings,
  SiteBehaviorSummary,
  SiteContactMessage,
  SiteFaqItem,
  SiteLegalTextsConfig,
  SitePublicSettings,
  SiteSeoConfig,
  SocialLinksConfig,
  ThemeMode,
} from '../../src/shared/types.ts';
import { getSupabaseAdmin } from './supabase.ts';
import { decryptSecretValue, encryptSecretValue } from './vault.ts';

function isMissingTableErr(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code || '');
  const msg = String(err.message || '').toLowerCase();
  if (code === '42P01' || code === 'PGRST205') return true;
  if (!msg && !code) return true;
  return (
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache')
  );
}

export function slugifySeo(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'page-locale';
}

export function renderCopyright(input: {
  copyrightTemplate: string;
  siteName: string;
  companyLegalName: string;
  developerCreditName: string;
}): string {
  const year = String(new Date().getFullYear());
  return (input.copyrightTemplate || '© {year} {siteName}')
    .replace(/\{year\}/gi, year)
    .replace(/\{siteName\}/gi, input.siteName || 'Geniis')
    .replace(/\{companyLegalName\}/gi, input.companyLegalName || 'Geniis · Groupe Genuis Box')
    .replace(/\{developerCreditName\}/gi, input.developerCreditName || 'Genuis Box');
}

const DEFAULT_ROBOTS_TXT = `User-agent: *
Allow: /
Allow: /secteur/
Allow: /a-propos
Disallow: /api/
Disallow: /auth/

User-agent: GPTBot
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: PerplexityBot
Allow: /

Sitemap: /sitemap.xml`;

const DEFAULT_SOCIAL_LINKS: SocialLinksConfig = {
  facebookUrl: 'https://facebook.com/geniisapp',
  xUrl: 'https://x.com/geniisapp',
  linkedinUrl: 'https://linkedin.com/company/geniis-app',
  instagramUrl: 'https://instagram.com/geniisapp',
  youtubeUrl: 'https://youtube.com/@geniisapp',
  tiktokUrl: 'https://tiktok.com/@geniisapp',
  telegramUrl: 'https://t.me/geniisapp',
  whatsappChannelUrl: 'https://whatsapp.com/channel/0029VaGeniisApp',
};

const DEFAULT_ABOUT_GALLERY: string[] = [
  '/src/assets/images/ai_world_professions_1797196758031.jpg',
  '/src/assets/images/hero_ai_workforce_1797195324115.jpg',
  '/src/assets/images/ai_studio_engineering_1797196760249.jpg',
  '/src/assets/images/ai_pedagogy_tutor_1797196757529.jpg',
  '/src/assets/images/sovereignty_defense_vault_1797195321464.jpg',
  '/src/assets/images/security_vault_trust_1797193931703.jpg',
];

const DEFAULT_LEGAL_TEXTS: SiteLegalTextsConfig = {
  legalNoticeIntro:
    'La plateforme Geniis appartient au groupe Genuis Box et est dédiée à l’orchestration d’équipes intelligentes multi-métiers pour les entreprises, institutions, indépendants et particuliers.',
  legalPublisherDetails:
    'Site et plateforme propriété exclusive et développés par le groupe Genuis Box · Directrice de la publication et coordination opérationnelle : Direction Groupe Genuis Box / Geniis.',
  legalHostingDetails:
    'L’ensemble des espaces de travail, documents et archives multimédias est hébergé sur des infrastructures hautement sécurisées dotées de redondance géographique et de cloisonnement logique strict entre organisations.',
  privacySummary:
    'Vos données professionnelles, scolaires et personnelles vous appartiennent intégralement. Le groupe Genuis Box ne vend, ne loue et n’exploite jamais vos fichiers, conversations, copies d’élèves ou documents internes à des fins publicitaires.',
  privacyDataRetention:
    'Conformément aux réglementations internationales (RGPD et cadres équivalents), vous pouvez consulter, exporter vos documents ou demander la suppression complète de votre compte à tout moment.',
  termsSummary:
    'Les présentes Conditions Générales d’Utilisation régissent l’accès aux services de la plateforme Geniis, propriété du groupe Genuis Box, par tout utilisateur particulier, établissement éducatif ou entreprise.',
  termsGovernance:
    'L’utilisateur conserve la responsabilité et l’autorité finale sur ses agents IA et leurs actions. Les opérations externes, publications ou transactions critiques restent soumises à approbation explicite.',
  aboutHeadline: 'Geniis (Groupe Genuis Box) — La main-d’œuvre IA souveraine pour chaque organisation et chaque famille.',
  aboutMission:
    'Rendre accessibles les meilleurs assistants spécialisés dans tous les métiers du monde (Direction, Finance, Droit, Santé, Éducation, Ingénierie, Artisanat, Commerce) avec une gouvernance humaine transparente au sein du groupe Genuis Box.',
  aboutVision:
    'Déployer des équipes autonomes adaptées à la langue, à la devise et aux réalités réglementaires de chaque pays, tout en protégeant strictement la vie privée.',
};

const DEFAULT_SEO_CONFIG: SiteSeoConfig = {
  metaTitle: 'Geniis · Équipes IA multi-métiers souveraines',
  metaDescription:
    'Pilotez des équipes et assistants IA spécialisés dans tous les métiers du monde pour entreprises, écoles et particuliers, avec validation humaine et coffre chiffré.',
  targetKeywords: [
    'equipe agents ia entreprise',
    'assistant ia multi metiers',
    'repetiteur scolaire ia socratic',
    'automatisation metiers afrique europe',
    'gouvernance ia validation humaine',
  ],
  ogTitle: 'Geniis · Équipes IA multi-métiers souveraines',
  ogDescription:
    'Créez vos agents, attribuez-leur un métier, des horaires et des permissions vérifiables pour entreprises et particuliers.',
  ogImageUrl: '/src/assets/images/hero_ai_workforce_1797195324115.jpg',
  twitterHandle: '@geniisapp',
  schemaJsonLdEnabled: true,
  autoPilotMinorGaps: false,
  autoPilotMinScore: 85,
  robotsTxt: DEFAULT_ROBOTS_TXT,
  sitemapExtraPaths: ['/a-propos', '/mentions-legales', '/confidentialite', '/cgu'],
  ga4MeasurementId: '',
  gscVerificationTag: '',
  gscPropertyUrl: '',
  genuisAnalyticsEnabled: true,
  indexNowKey: crypto.createHash('sha256').update('geniis-indexnow-default').digest('hex').slice(0, 32),
};

function createDefaultSiteAdminSettings(): SiteAdminSettings {
  const base: Omit<SiteAdminSettings, 'renderedCopyright'> = {
    id: 'default',
    siteName: 'Geniis',
    slogan: 'Équipes et assistants IA spécialisés dans tous les métiers du monde',
    logoUrl: '',
    faviconUrl: '',
    companyLegalName: 'Geniis · Groupe Genuis Box',
    developerCreditName: 'Genuis Box',
    copyrightTemplate: '© {year} {siteName} · Propriété du groupe Genuis Box · Développé par {developerCreditName}',
    siteDescription:
      'Geniis (Groupe Genuis Box) : plateforme mondiale d’équipes intelligentes pour entreprises et particuliers, tous les métiers par secteur, apprentissage adaptatif et coffre documentaire sécurisé.',
    defaultTheme: 'light',
    contactPhone1: '+229 01 60 00 00',
    contactPhone2: '+33 1 86 95 00 00',
    supportEmail: 'support@geniis.app',
    whatsappNumber: '+229 01 60 00 00',
    physicalAddress: 'Quartier Haie Vive, Cotonou · Paris · Montréal',
    supportHours: 'Lun – Sam · 08h00 – 20h00 UTC',
    dpoEmail: 'dpo@geniis.app',
    legalEmail: 'legal@geniis.app',
    supportSla: 'Réponse garantie sous 2h ouvrées',
    hotlineAvailability: 'Assistance continue 7j/7',
    withdrawalSla: 'Traitement sous 24h à 48h ouvrées',
    withdrawalFee: '0% frais plateforme (hors réseau)',
    bankBeneficiary: 'Geniis Treasury',
    bankName: 'Banque Atlantique / SEPA Partner',
    bankIban: 'FR76 3000 6000 0112 3456 7890 189',
    bankBic: 'BNPAFRPPXXX',
    socialLinks: { ...DEFAULT_SOCIAL_LINKS },
    aboutHeroUrl: '/src/assets/images/ai_world_professions_1797196758031.jpg',
    aboutGallery: [...DEFAULT_ABOUT_GALLERY],
    legalTexts: { ...DEFAULT_LEGAL_TEXTS },
    seoConfig: { ...DEFAULT_SEO_CONFIG },
    updatedAt: new Date().toISOString(),
    serpapiKeyMasked: '',
    hasSerpapiKey: false,
    gscTokenMasked: '',
    hasGscToken: false,
  };
  return {
    ...base,
    renderedCopyright: renderCopyright(base),
  };
}

function createDefaultFaqs(): SiteFaqItem[] {
  const now = new Date().toISOString();
  const items: { id: string; question: string; answer: string; category: string }[] = [
    {
      id: 'faq-1',
      category: 'Général & Métiers',
      question: 'Comment fonctionne le principe « 1 poste = 1 agent » dans mon entreprise ?',
      answer:
        'Chaque poste que vous recrutez (Comptable, Conducteur de travaux BTP, Répétiteur, Directeur Commercial...) déploie automatiquement son propre agent IA dédié, doté d’un avatar culturel, d’horaires de travail, d’objectifs KPI et de missions automatiques. Si vous licenciez un agent, son poste déployé et toutes ses traces opérationnelles sont retirés partout sans jamais toucher au catalogue des métiers du site.',
    },
    {
      id: 'faq-2',
      category: 'Général & Métiers',
      question: 'Les 199+ métiers du monde sont-ils modifiables ou personnalisables ?',
      answer:
        'Le catalogue mondial couvre 24 départements et 29 secteurs préconfigurés (Direction, BTP, Santé, Droit, Finance OHADA/IFRS, Éducation, Cinéma & Tournage, Logistique, E-Commerce, Énergie Solaire...). Les fiches métiers officielles du catalogue sont protégées et gérées exclusivement par l’administration, mais vous pouvez créer librement des postes adaptés à votre contexte en un clic.',
    },
    {
      id: 'faq-3',
      category: 'Général & Métiers',
      question: 'La plateforme convient-elle autant aux grandes entreprises qu’aux particuliers ?',
      answer:
        'Oui. Un particulier ou une famille peut activer immédiatement un Répétiteur scolaire, un coach de langues ou un assistant personnel. Une entreprise peut déployer plusieurs organisations, gérer des équipes mixtes humains + IA, connecter ses logiciels métier et imposer des validations hiérarchiques strictes.',
    },
    {
      id: 'faq-4',
      category: 'Éducation & Studios',
      question: 'Que propose l’espace Répétiteur & Assistant Enseignant ?',
      answer:
        'Le Répétiteur pratique l’explication pédagogique socratique adaptée au programme officiel de chaque pays, analyse les photos d’exercices, génère des quiz vocaux et offre un contrôle parental complet. L’Assistant Enseignant prépare les séances, corrige des lots de copies avec barème transparent et exporte les bulletins en PDF et Excel.',
    },
    {
      id: 'faq-5',
      category: 'Éducation & Studios',
      question: 'Quels livrables peuvent produire le Studio Créatif et les ateliers techniques ?',
      answer:
        'Selon les postes actifs, vos agents génèrent des dossiers PDF scellés, documents Word (.docx), tableaux Excel (.xlsx), présentations PowerPoint (.pptx), storyboards de tournage, visuels SVG/HD et pistes audio WAV. L’Atelier SEO réalise des audits techniques en 32 points et l’Atelier Développeur propose des correctifs avec diff unifié et restauration instantanée.',
    },
    {
      id: 'faq-6',
      category: 'Sécurité & Gouvernance',
      question: 'Comment mes données, documents et accès sont-ils protégés ?',
      answer:
        'Chaque organisation ou foyer dispose d’un espace hermétiquement cloisonné avec chiffrement des secrets et coffre documentaire privé. L’accès est renforcé par la double authentification (2FA par application TOTP ou code e-mail), et aucune donnée n’est jamais revendue ni utilisée à des fins publicitaires.',
    },
    {
      id: 'faq-7',
      category: 'Sécurité & Gouvernance',
      question: 'Comment fonctionne la matrice de risque A à E et la validation humaine ?',
      answer:
        'Chaque action d’un agent est classée selon son niveau de sensibilité (de A pour la lecture/brouillon jusqu’à E pour les actes critiques ou financiers). Dès qu’une tâche touche une publication externe, un paiement ou une décision réglementée (Santé, Droit, Finance), l’agent s’arrête automatiquement en attente de votre validation explicite.',
    },
    {
      id: 'faq-8',
      category: 'Tarifs & Crédits',
      question: 'Quelle est la différence entre crédits mensuels inclus et crédits achetés ?',
      answer:
        'Votre abonnement inclut chaque mois une dotation de crédits consommée en priorité. Les crédits supplémentaires achetés à la carte sont permanents et n’expirent jamais : ils prennent le relais uniquement si votre dotation mensuelle est épuisée.',
    },
    {
      id: 'faq-9',
      category: 'Tarifs & Crédits',
      question: 'Puis-je augmenter mon nombre d’agents ou changer de forfait à tout moment ?',
      answer:
        'Oui. Vous pouvez passer à un forfait supérieur à tout moment ou débloquer des emplacements d’agents individuels supplémentaires (+1 agent) directement depuis l’onglet Recrutement, sans perdre vos équipes ni vos archives.',
    },
    {
      id: 'faq-10',
      category: 'Applications & Technique',
      question: 'Comment fonctionnent les applications Windows, macOS, Linux, Android et iPhone ?',
      answer:
        'Vous pouvez installer la plateforme en fenêtre applicative native sur PC/Mac (via nos installateurs dédiés .cmd / .command / .sh) ou sur mobile Android & iPhone (PWA hors-ligne et manifest Capacitor). Le module Compagnon permet aussi de relier vos logiciels locaux et sites web autorisés.',
    },
    {
      id: 'faq-11',
      category: 'Applications & Technique',
      question: 'Puis-je connecter mes propres clés API ou modèles IA privés (BYOM) ?',
      answer:
        'Oui, dès le forfait Starter, le routeur BYOM (Bring Your Own Model) permet de brancher vos propres modèles cloud ou serveurs locaux chiffrés (OpenAI, Anthropic, Mistral, Ollama/vLLM...) et d’assigner un moteur différent selon le poste.',
    },
    {
      id: 'faq-12',
      category: 'Général & Métiers',
      question: 'Comment sont gérées les langues, les devises et les fuseaux horaires ?',
      answer:
        'La langue et la devise (20 devises internationales dont EUR, USD, FCFA XOF/XAF, GBP, CAD, MAD...) s’adaptent automatiquement à votre appareil sans traçage externe, avec possibilité de basculer manuellement à tout instant.',
    },
  ];

  return items.map((item, idx) => ({
    id: item.id,
    question: item.question,
    answer: item.answer,
    countryCode: 'ALL',
    category: item.category,
    published: true,
    sortOrder: idx + 1,
    createdAt: now,
    updatedAt: now,
  }));
}

function createDefaultLocalPages(): SeoLocalPage[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'loc-bj-equipes-ia',
      countryCode: 'BJ',
      slug: 'equipes-ia-entreprises',
      serviceFocus: 'Équipes IA & Automatisation',
      title: 'Équipes IA pour Entreprises et PME au Bénin · Cotonou & Afrique de l’Ouest',
      h1: 'Déployez vos équipes d’agents IA spécialisés au Bénin',
      metaDescription:
        'Automatisez la direction commerciale, la comptabilité, le tutorat et la relation client au Bénin avec paiements XOF et contrôle humain.',
      heroSummary:
        'Adaptée aux entreprises de Cotonou, Porto-Novo et Parakou : devis en XOF, gestion multi-équipes et coffre documentaire sécurisé.',
      highlights: [
        'Facturation locale en Franc CFA (XOF) et Mobile Money via FeexPay',
        'Assistants conformes aux usages juridiques et fiscaux OHADA',
        'Répétiteur scolaire adapté aux programmes du Bénin (CEP, BEPC, BAC)',
      ],
      primaryKeyword: 'equipe agents ia cotonou benin',
      faqIds: ['faq-1', 'faq-3'],
      published: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'loc-fr-equipes-ia',
      countryCode: 'FR',
      slug: 'agents-ia-metiers-france',
      serviceFocus: 'Direction & Conformité RGPD',
      title: 'Agents IA Multi-Métiers en France · Conformité RGPD & Validation Humaine',
      h1: 'Orchestrez des collaborateurs IA conformes en France',
      metaDescription:
        'Plateforme française d’équipes IA pour PME, cabinets et familles : hébergement isolé, validation humaine obligatoire et exports Word/PDF.',
      heroSummary:
        'Conçue pour les directions d’entreprise, cabinets de conseil, établissements scolaires et indépendants en France.',
      highlights: [
        'Cloisonnement strict des données et journal d’audit horodaté',
        'Exports documentaires prêts en PDF, Word, Excel et PowerPoint',
        'Supervision parentale pour le soutien scolaire du primaire au lycée',
      ],
      primaryKeyword: 'plateforme agents ia entreprise france',
      faqIds: ['faq-1', 'faq-2'],
      published: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'loc-ci-equipes-ia',
      countryCode: 'CI',
      slug: 'assistants-ia-cote-divoire',
      serviceFocus: 'Commerce, Éducation & Ingénierie',
      title: 'Assistants IA Multi-Métiers en Côte d’Ivoire · Abidjan & PME',
      h1: 'Accélérez vos opérations en Côte d’Ivoire grâce aux agents IA',
      metaDescription:
        'Automatisation commerciale, audit web SEO, comptabilité et soutien scolaire à Abidjan avec contrôle humain complet.',
      heroSummary:
        'Équipes autonomes prêtes à l’emploi pour le e-commerce, la finance, les agences digitales et les écoles d’Abidjan.',
      highlights: [
        'Tarifs en XOF sans friction et connecteurs BYOM flexibles',
        'Audit SEO technique & création de contenus multi-langues',
        'Supervision en temps réel avec approbation avant envoi externe',
      ],
      primaryKeyword: 'assistant ia entreprise abidjan cote d ivoire',
      faqIds: ['faq-1', 'faq-4'],
      published: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function createDefaultKeywordOpportunities(): SeoKeywordOpportunity[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'kw-1',
      keyword: 'agent ia gestion entreprise cotonou benin',
      countryCode: 'BJ',
      serviceCategory: 'Équipes IA & Direction',
      periodWindow: '30d',
      source: 'google_suggest',
      volumeScore: 91,
      difficultyScore: 21,
      opportunityScore: 95,
      trendLabel: '+34% · Hausse forte 30j',
      intent: 'commercial',
      recommendedAction: 'Créer une FAQ dédiée + page /secteur/bj/agent-ia-gestion-entreprise',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'kw-2',
      keyword: 'repetiteur scolaire ia programme francophone',
      countryCode: 'CI',
      serviceCategory: 'Éducation & Tutorat',
      periodWindow: '30d',
      source: 'google_suggest',
      volumeScore: 88,
      difficultyScore: 24,
      opportunityScore: 92,
      trendLabel: '+28% · Demande rentrée / examens',
      intent: 'commercial',
      recommendedAction: 'Créer une FAQ dédiée + injecter Meta SEO',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'kw-3',
      keyword: 'automatiser service client ia pme abidjan',
      countryCode: 'CI',
      serviceCategory: 'Commerce & Relation Client',
      periodWindow: '7d',
      source: 'youtube_suggest',
      volumeScore: 84,
      difficultyScore: 22,
      opportunityScore: 90,
      trendLabel: '+19% · Pic hebdomadaire',
      intent: 'transactional',
      recommendedAction: 'Créer une page locale /secteur/ci/...',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'kw-4',
      keyword: 'logiciel gouvernance agents ia entreprise rgpd',
      countryCode: 'FR',
      serviceCategory: 'Finance, Droit & Conformité',
      periodWindow: 'forecast_30d',
      source: 'gemini_forecast',
      volumeScore: 86,
      difficultyScore: 29,
      opportunityScore: 89,
      trendLabel: '+41% · Anticipation +30j',
      intent: 'commercial',
      recommendedAction: 'Injecter Meta SEO + page conformité France',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'kw-5',
      keyword: 'assistant enseignant correction copies ia',
      countryCode: 'SN',
      serviceCategory: 'Éducation & Tutorat',
      periodWindow: '90d_seasonal',
      source: 'google_suggest',
      volumeScore: 82,
      difficultyScore: 19,
      opportunityScore: 91,
      trendLabel: '+25% · Saisonnalité trimestrielle',
      intent: 'informational',
      recommendedAction: 'Créer une FAQ SEO + page locale Sénégal',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'kw-6',
      keyword: 'creer organigramme entreprise avec ia',
      countryCode: 'MA',
      serviceCategory: 'Équipes IA & Direction',
      periodWindow: '30d',
      source: 'google_suggest',
      volumeScore: 79,
      difficultyScore: 22,
      opportunityScore: 87,
      trendLabel: '+16% · Croissance régulière',
      intent: 'commercial',
      recommendedAction: 'Créer une page locale /secteur/ma/...',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function createDefaultAnalyticsEvents(): (SiteBehaviorSummary['recentBotLogs'][number] & {
  sessionId: string;
  countryCode: string;
  city: string;
  serviceName: string;
  prevPath?: string;
  durationSec: number;
  scrollDepth: number;
  isBot: boolean;
})[] {
  return [];
}

interface SiteSeoMemoryState {
  settings: SiteAdminSettings;
  serpapiPlain: string;
  gscTokenPlain: string;
  faqs: SiteFaqItem[];
  localPages: SeoLocalPage[];
  keywords: SeoKeywordOpportunity[];
  competitors: SeoCompetitorRecord[];
  ga4Snapshots: SeoGa4Snapshot[];
  analyticsEvents: ReturnType<typeof createDefaultAnalyticsEvents>;
  auditSnapshots: SeoAuditSnapshot[];
  contactMessages: SiteContactMessage[];
}

const g = globalThis as unknown as { __uawSiteSeoMem?: SiteSeoMemoryState };
if (!g.__uawSiteSeoMem) {
  g.__uawSiteSeoMem = {
    settings: createDefaultSiteAdminSettings(),
    serpapiPlain: '',
    gscTokenPlain: '',
    faqs: createDefaultFaqs(),
    localPages: createDefaultLocalPages(),
    keywords: createDefaultKeywordOpportunities(),
    competitors: [],
    ga4Snapshots: [],
    analyticsEvents: createDefaultAnalyticsEvents(),
    auditSnapshots: [],
    contactMessages: [],
  };
}
const mem = g.__uawSiteSeoMem;

const PUBLIC_CACHE_TTL_MS = 30_000;
let settingsCache: { value: SiteAdminSettings; expiresAt: number } | null = null;
let faqsCache: { all?: SiteFaqItem[]; published?: SiteFaqItem[]; expiresAt: number } | null = null;
let localPagesCache: { all?: SeoLocalPage[]; published?: SeoLocalPage[]; expiresAt: number } | null = null;

function invalidatePublicSiteCaches() {
  settingsCache = null;
  faqsCache = null;
  localPagesCache = null;
}

function normalizeLegacyBrand(value: string | null | undefined, replacement: string, legacyValues: string[]): string {
  const trimmed = String(value || '').trim();
  if (!trimmed) return replacement;
  if (legacyValues.some((legacy) => trimmed.toLowerCase() === legacy.toLowerCase())) {
    return replacement;
  }
  return trimmed;
}

function rowToSettings(row: any): SiteAdminSettings {
  const defaults = createDefaultSiteAdminSettings();
  const socialLinks: SocialLinksConfig = {
    ...DEFAULT_SOCIAL_LINKS,
    ...(row.social_links || {}),
  };
  const legalTexts: SiteLegalTextsConfig = {
    ...DEFAULT_LEGAL_TEXTS,
    ...(row.legal_texts || {}),
  };
  const rawSeoConfig = row.seo_config || {};
  const seoConfig: SiteSeoConfig = {
    ...DEFAULT_SEO_CONFIG,
    ...rawSeoConfig,
    metaTitle: normalizeLegacyBrand(rawSeoConfig.metaTitle, DEFAULT_SEO_CONFIG.metaTitle, [
      'Universal AI Workforce · Équipes IA multi-métiers souveraines',
    ]),
    ogTitle: normalizeLegacyBrand(rawSeoConfig.ogTitle, DEFAULT_SEO_CONFIG.ogTitle, [
      'Universal AI Workforce · Équipes IA multi-métiers souveraines',
    ]),
    targetKeywords: Array.isArray(rawSeoConfig.targetKeywords)
      ? rawSeoConfig.targetKeywords
      : DEFAULT_SEO_CONFIG.targetKeywords,
    sitemapExtraPaths: Array.isArray(rawSeoConfig.sitemapExtraPaths)
      ? rawSeoConfig.sitemapExtraPaths
      : DEFAULT_SEO_CONFIG.sitemapExtraPaths,
  };

  const merged = {
    id: row.id || 'default',
    siteName: normalizeLegacyBrand(row.site_name, defaults.siteName, [
      'Universal AI Workforce',
      'Universal AI Workforce Platform',
    ]),
    slogan: row.slogan || defaults.slogan,
    logoUrl: row.logo_url || '',
    faviconUrl: row.favicon_url || '',
    companyLegalName: normalizeLegacyBrand(row.company_legal_name, defaults.companyLegalName, [
      'Universal AI Workforce · Groupe Genuis Box',
      'Universal AI Workforce Platform · Groupe Genuis Box',
    ]),
    developerCreditName: row.developer_credit_name || defaults.developerCreditName,
    copyrightTemplate: row.copyright_template || defaults.copyrightTemplate,
    siteDescription: row.site_description || defaults.siteDescription,
    defaultTheme: (row.default_theme === 'dark' ? 'dark' : 'light') as ThemeMode,
    contactPhone1: row.contact_phone_1 || defaults.contactPhone1,
    contactPhone2: row.contact_phone_2 || defaults.contactPhone2,
    supportEmail: normalizeLegacyBrand(row.support_email, defaults.supportEmail, [
      'support@universalworkforce.app',
    ]),
    whatsappNumber: row.whatsapp_number || defaults.whatsappNumber,
    physicalAddress: row.physical_address || defaults.physicalAddress,
    supportHours: row.support_hours || defaults.supportHours,
    dpoEmail: normalizeLegacyBrand(row.dpo_email, defaults.dpoEmail, ['dpo@universalworkforce.app']),
    legalEmail: normalizeLegacyBrand(row.legal_email, defaults.legalEmail, [
      'legal@universalworkforce.app',
    ]),
    supportSla: row.support_sla || defaults.supportSla,
    hotlineAvailability: row.hotline_availability || defaults.hotlineAvailability,
    withdrawalSla: row.withdrawal_sla || defaults.withdrawalSla,
    withdrawalFee: row.withdrawal_fee || defaults.withdrawalFee,
    bankBeneficiary: normalizeLegacyBrand(row.bank_beneficiary, defaults.bankBeneficiary, [
      'Universal AI Workforce Treasury',
    ]),
    bankName: row.bank_name || defaults.bankName,
    bankIban: row.bank_iban || defaults.bankIban,
    bankBic: row.bank_bic || defaults.bankBic,
    socialLinks,
    aboutHeroUrl: row.about_hero_url || defaults.aboutHeroUrl,
    aboutGallery:
      Array.isArray(row.about_gallery) && row.about_gallery.length > 0
        ? row.about_gallery
        : defaults.aboutGallery,
    legalTexts,
    seoConfig,
    updatedAt: row.updated_at || defaults.updatedAt,
    serpapiKeyMasked: row.serpapi_key_masked || '',
    hasSerpapiKey: Boolean(row.serpapi_key_enc || row.serpapi_key_masked),
    gscTokenMasked: row.gsc_token_masked || '',
    hasGscToken: Boolean(row.gsc_token_enc || row.gsc_token_masked),
  };

  return {
    ...merged,
    renderedCopyright: renderCopyright(merged),
  };
}

function stripSecretsForPublic(settings: SiteAdminSettings): SitePublicSettings {
  const {
    serpapiKeyMasked: _s,
    hasSerpapiKey: _hs,
    gscTokenMasked: _g,
    hasGscToken: _hg,
    ...pub
  } = settings;
  // Also do not leak internal indexNowKey or private API flags
  return {
    ...pub,
    seoConfig: {
      ...pub.seoConfig,
      indexNowKey: '',
    },
  };
}

function rowToFaq(r: any): SiteFaqItem {
  return {
    id: r.id,
    question: r.question,
    answer: r.answer,
    countryCode: r.country_code || 'ALL',
    category: r.category || 'Général',
    sourceKeyword: r.source_keyword || null,
    published: Boolean(r.published),
    sortOrder: Number(r.sort_order || 0),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function rowToLocalPage(r: any): SeoLocalPage {
  return {
    id: r.id,
    countryCode: r.country_code,
    slug: r.slug,
    serviceFocus: r.service_focus || 'Équipes IA',
    title: r.title,
    h1: r.h1,
    metaDescription: r.meta_description,
    heroSummary: r.hero_summary,
    highlights: Array.isArray(r.highlights) ? r.highlights : [],
    primaryKeyword: r.primary_keyword || '',
    faqIds: Array.isArray(r.faq_ids) ? r.faq_ids : [],
    published: Boolean(r.published),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function rowToKeyword(r: any): SeoKeywordOpportunity {
  return {
    id: r.id,
    keyword: r.keyword,
    countryCode: r.country_code,
    serviceCategory: r.service_category,
    periodWindow: (r.period_window || '30d') as SeoPeriodWindow,
    source: r.source || 'google_suggest',
    volumeScore: Number(r.volume_score || 50),
    difficultyScore: Number(r.difficulty_score || 25),
    opportunityScore: Number(r.opportunity_score || 70),
    trendLabel: r.trend_label || '+10%',
    intent: r.intent || 'commercial',
    recommendedAction: r.recommended_action || 'Créer FAQ SEO',
    status: (r.status || 'pending') as SeoKeywordStatus,
    notes: r.notes || null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function rowToCompetitor(r: any): SeoCompetitorRecord {
  return {
    id: r.id,
    url: r.url,
    name: r.name,
    countryCode: r.country_code || 'FR',
    lastTitle: r.last_title || '',
    lastH1: r.last_h1 || '',
    lastMetaDesc: r.last_meta_desc || '',
    ttfbMs: Number(r.ttfb_ms || 0),
    hasSchema: Boolean(r.has_schema),
    extractedKeywords: Array.isArray(r.extracted_keywords) ? r.extracted_keywords : [],
    strengths: Array.isArray(r.strengths) ? r.strengths : [],
    weaknesses: Array.isArray(r.weaknesses) ? r.weaknesses : [],
    overlapKeywords: Array.isArray(r.overlap_keywords) ? r.overlap_keywords : [],
    anticipatedMoves: Array.isArray(r.anticipated_moves) ? r.anticipated_moves : [],
    counterKeywords: Array.isArray(r.counter_keywords) ? r.counter_keywords : [],
    lastAuditedAt: r.last_audited_at || null,
    createdAt: r.created_at,
  };
}

export const siteSeoStore = {
  async checkMigrationReady(): Promise<{ ready: boolean; missingTables: string[] }> {
    const admin = getSupabaseAdmin();
    if (!admin) return { ready: false, missingTables: ['supabase_unconfigured'] };
    const required = [
      'site_global_settings',
      'site_faqs',
      'seo_local_pages',
      'seo_keyword_opportunities',
      'seo_competitors',
      'seo_ga4_snapshots',
      'site_analytics_events',
      'seo_audit_snapshots',
      'site_contact_messages',
    ];
    const checks = await Promise.all(
      required.map(async (tbl) => {
        const { error } = await admin.from(tbl).select('*').limit(1);
        return { tbl, ok: !error };
      }),
    );
    const missingTables = checks.filter((c) => !c.ok).map((c) => c.tbl);
    return { ready: missingTables.length === 0, missingTables };
  },

  async getAdminSettings(): Promise<SiteAdminSettings> {
    const now = Date.now();
    if (settingsCache && settingsCache.expiresAt > now) {
      return settingsCache.value;
    }
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('site_global_settings')
        .select('*')
        .eq('id', 'default')
        .maybeSingle();
      if (!error && data) {
        const parsed = rowToSettings(data);
        mem.settings = parsed;
        settingsCache = { value: parsed, expiresAt: now + PUBLIC_CACHE_TTL_MS };
        return parsed;
      }
    }
    const fallback = {
      ...mem.settings,
      renderedCopyright: renderCopyright(mem.settings),
    };
    settingsCache = { value: fallback, expiresAt: now + PUBLIC_CACHE_TTL_MS };
    return fallback;
  },

  async getPublicSettings(): Promise<SitePublicSettings> {
    const adminSettings = await this.getAdminSettings();
    return stripSecretsForPublic(adminSettings);
  },

  async getDecryptedExternalKeys(): Promise<{ serpapiKey: string; gscToken: string }> {
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('site_global_settings')
        .select('serpapi_key_enc, serpapi_key_iv, serpapi_key_tag, gsc_token_enc, gsc_token_iv, gsc_token_tag')
        .eq('id', 'default')
        .maybeSingle();
      if (!error && data) {
        let serpapiKey = mem.serpapiPlain;
        let gscToken = mem.gscTokenPlain;
        try {
          if (data.serpapi_key_enc && data.serpapi_key_iv && data.serpapi_key_tag) {
            serpapiKey = decryptSecretValue({
              encryptedPayload: data.serpapi_key_enc,
              ivHex: data.serpapi_key_iv,
              authTagHex: data.serpapi_key_tag,
            });
          }
        } catch {
          // keep memory fallback
        }
        try {
          if (data.gsc_token_enc && data.gsc_token_iv && data.gsc_token_tag) {
            gscToken = decryptSecretValue({
              encryptedPayload: data.gsc_token_enc,
              ivHex: data.gsc_token_iv,
              authTagHex: data.gsc_token_tag,
            });
          }
        } catch {
          // keep memory fallback
        }
        return { serpapiKey, gscToken };
      }
    }
    return { serpapiKey: mem.serpapiPlain, gscToken: mem.gscTokenPlain };
  },

  async saveAdminSettings(
    patch: Partial<SiteAdminSettings> & { serpapiKeyInput?: string; gscTokenInput?: string },
  ): Promise<SiteAdminSettings> {
    const current = await this.getAdminSettings();
    const next: SiteAdminSettings = {
      ...current,
      ...patch,
      socialLinks: { ...current.socialLinks, ...(patch.socialLinks || {}) },
      legalTexts: { ...current.legalTexts, ...(patch.legalTexts || {}) },
      seoConfig: { ...current.seoConfig, ...(patch.seoConfig || {}) },
      updatedAt: new Date().toISOString(),
    };
    next.renderedCopyright = renderCopyright(next);

    let serpSealed: ReturnType<typeof encryptSecretValue> | null = null;
    if (typeof patch.serpapiKeyInput === 'string' && patch.serpapiKeyInput.trim()) {
      mem.serpapiPlain = patch.serpapiKeyInput.trim();
      serpSealed = encryptSecretValue(mem.serpapiPlain);
      next.serpapiKeyMasked = serpSealed.keyMasked;
      next.hasSerpapiKey = true;
    }

    let gscSealed: ReturnType<typeof encryptSecretValue> | null = null;
    if (typeof patch.gscTokenInput === 'string' && patch.gscTokenInput.trim()) {
      mem.gscTokenPlain = patch.gscTokenInput.trim();
      gscSealed = encryptSecretValue(mem.gscTokenPlain);
      next.gscTokenMasked = gscSealed.keyMasked;
      next.hasGscToken = true;
    }

    mem.settings = next;

    const admin = getSupabaseAdmin();
    if (admin) {
      const dbPayload: Record<string, unknown> = {
        id: 'default',
        site_name: next.siteName,
        slogan: next.slogan,
        logo_url: next.logoUrl,
        favicon_url: next.faviconUrl,
        company_legal_name: next.companyLegalName,
        developer_credit_name: next.developerCreditName,
        copyright_template: next.copyrightTemplate,
        site_description: next.siteDescription,
        default_theme: next.defaultTheme,
        contact_phone_1: next.contactPhone1,
        contact_phone_2: next.contactPhone2,
        support_email: next.supportEmail,
        whatsapp_number: next.whatsappNumber,
        physical_address: next.physicalAddress,
        support_hours: next.supportHours,
        dpo_email: next.dpoEmail,
        legal_email: next.legalEmail,
        support_sla: next.supportSla,
        hotline_availability: next.hotlineAvailability,
        withdrawal_sla: next.withdrawalSla,
        withdrawal_fee: next.withdrawalFee,
        bank_beneficiary: next.bankBeneficiary,
        bank_name: next.bankName,
        bank_iban: next.bankIban,
        bank_bic: next.bankBic,
        social_links: next.socialLinks,
        about_hero_url: next.aboutHeroUrl,
        about_gallery: next.aboutGallery,
        legal_texts: next.legalTexts,
        seo_config: next.seoConfig,
        updated_at: next.updatedAt,
      };
      if (serpSealed) {
        dbPayload.serpapi_key_enc = serpSealed.encryptedPayload;
        dbPayload.serpapi_key_iv = serpSealed.ivHex;
        dbPayload.serpapi_key_tag = serpSealed.authTagHex;
        dbPayload.serpapi_key_masked = serpSealed.keyMasked;
      }
      if (gscSealed) {
        dbPayload.gsc_token_enc = gscSealed.encryptedPayload;
        dbPayload.gsc_token_iv = gscSealed.ivHex;
        dbPayload.gsc_token_tag = gscSealed.authTagHex;
        dbPayload.gsc_token_masked = gscSealed.keyMasked;
      }
      const { error } = await admin.from('site_global_settings').upsert(dbPayload, { onConflict: 'id' });
      if (error && !isMissingTableErr(error)) {
        throw new Error(error.message);
      }
    }

    invalidatePublicSiteCaches();
    return next;
  },

  // --- FAQs ---
  async listFaqs(publishedOnly = false): Promise<SiteFaqItem[]> {
    const now = Date.now();
    if (faqsCache && faqsCache.expiresAt > now) {
      const cached = publishedOnly ? faqsCache.published : faqsCache.all;
      if (cached) return cached;
    }
    const admin = getSupabaseAdmin();
    if (admin) {
      let q = admin.from('site_faqs').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: false });
      if (publishedOnly) q = q.eq('published', true);
      const { data, error } = await q;
      if (!error && data && data.length > 0) {
        const mapped = data.map(rowToFaq);
        // If DB still only contains the old 4 legacy seed items, serve the upgraded 12-item catalog
        const isLegacy4Only =
          mapped.length <= 4 &&
          mapped.every((f) => /^faq-[1-4]$/.test(f.id) || f.question.includes('Convient-elle autant'));
        const resolved = isLegacy4Only
          ? (publishedOnly ? mem.faqs.filter((f) => f.published) : mem.faqs)
          : mapped;
        faqsCache = {
          ...(faqsCache && faqsCache.expiresAt > now ? faqsCache : {}),
          ...(publishedOnly ? { published: resolved } : { all: resolved }),
          expiresAt: now + PUBLIC_CACHE_TTL_MS,
        };
        return resolved;
      }
      if (!error && data && data.length === 0 && mem.faqs.length > 0) {
        const resolved = publishedOnly ? mem.faqs.filter((f) => f.published) : mem.faqs;
        faqsCache = {
          ...(faqsCache && faqsCache.expiresAt > now ? faqsCache : {}),
          ...(publishedOnly ? { published: resolved } : { all: resolved }),
          expiresAt: now + PUBLIC_CACHE_TTL_MS,
        };
        return resolved;
      }
    }
    const resolved = publishedOnly ? mem.faqs.filter((f) => f.published) : mem.faqs;
    faqsCache = {
      ...(faqsCache && faqsCache.expiresAt > now ? faqsCache : {}),
      ...(publishedOnly ? { published: resolved } : { all: resolved }),
      expiresAt: now + PUBLIC_CACHE_TTL_MS,
    };
    return resolved;
  },

  async createFaq(input: {
    question: string;
    answer: string;
    countryCode?: string;
    category?: string;
    sourceKeyword?: string | null;
    published?: boolean;
  }): Promise<SiteFaqItem> {
    const now = new Date().toISOString();
    const item: SiteFaqItem = {
      id: crypto.randomUUID(),
      question: input.question.trim(),
      answer: input.answer.trim(),
      countryCode: (input.countryCode || 'ALL').toUpperCase(),
      category: input.category || 'SEO & Plateforme',
      sourceKeyword: input.sourceKeyword || null,
      published: input.published !== false,
      sortOrder: mem.faqs.length + 1,
      createdAt: now,
      updatedAt: now,
    };
    mem.faqs.unshift(item);
    invalidatePublicSiteCaches();
    const admin = getSupabaseAdmin();
    if (admin) {
      await admin.from('site_faqs').insert({
        id: item.id,
        question: item.question,
        answer: item.answer,
        country_code: item.countryCode,
        category: item.category,
        source_keyword: item.sourceKeyword,
        published: item.published,
        sort_order: item.sortOrder,
      });
    }
    return item;
  },

  async updateFaq(id: string, patch: Partial<SiteFaqItem>): Promise<SiteFaqItem | null> {
    const idx = mem.faqs.findIndex((f) => f.id === id);
    const now = new Date().toISOString();
    if (idx !== -1) {
      mem.faqs[idx] = { ...mem.faqs[idx], ...patch, updatedAt: now };
    }
    invalidatePublicSiteCaches();
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data } = await admin
        .from('site_faqs')
        .update({
          ...(patch.question !== undefined ? { question: patch.question } : {}),
          ...(patch.answer !== undefined ? { answer: patch.answer } : {}),
          ...(patch.countryCode !== undefined ? { country_code: patch.countryCode } : {}),
          ...(patch.category !== undefined ? { category: patch.category } : {}),
          ...(patch.published !== undefined ? { published: patch.published } : {}),
          updated_at: now,
        })
        .eq('id', id)
        .select('*')
        .maybeSingle();
      if (data) return rowToFaq(data);
    }
    return idx !== -1 ? mem.faqs[idx] : null;
  },

  async deleteFaq(id: string): Promise<void> {
    mem.faqs = mem.faqs.filter((f) => f.id !== id);
    invalidatePublicSiteCaches();
    const admin = getSupabaseAdmin();
    if (admin) {
      await admin.from('site_faqs').delete().eq('id', id);
    }
  },

  // --- Local Pages ---
  async listLocalPages(publishedOnly = false): Promise<SeoLocalPage[]> {
    const now = Date.now();
    if (localPagesCache && localPagesCache.expiresAt > now) {
      const cached = publishedOnly ? localPagesCache.published : localPagesCache.all;
      if (cached) return cached;
    }
    const admin = getSupabaseAdmin();
    if (admin) {
      let q = admin.from('seo_local_pages').select('*').order('created_at', { ascending: false });
      if (publishedOnly) q = q.eq('published', true);
      const { data, error } = await q;
      if (!error && data && data.length > 0) {
        const mapped = data.map(rowToLocalPage);
        localPagesCache = {
          ...(localPagesCache && localPagesCache.expiresAt > now ? localPagesCache : {}),
          ...(publishedOnly ? { published: mapped } : { all: mapped }),
          expiresAt: now + PUBLIC_CACHE_TTL_MS,
        };
        return mapped;
      }
    }
    const resolved = publishedOnly ? mem.localPages.filter((p) => p.published) : mem.localPages;
    localPagesCache = {
      ...(localPagesCache && localPagesCache.expiresAt > now ? localPagesCache : {}),
      ...(publishedOnly ? { published: resolved } : { all: resolved }),
      expiresAt: now + PUBLIC_CACHE_TTL_MS,
    };
    return resolved;
  },

  async getLocalPage(countryCode: string, slug: string): Promise<SeoLocalPage | null> {
    const pages = await this.listLocalPages(false);
    return (
      pages.find(
        (p) =>
          p.countryCode.toLowerCase() === countryCode.toLowerCase() &&
          p.slug.toLowerCase() === slug.toLowerCase(),
      ) || null
    );
  },

  async upsertLocalPage(input: {
    countryCode: string;
    slug: string;
    serviceFocus: string;
    title: string;
    h1: string;
    metaDescription: string;
    heroSummary: string;
    highlights: string[];
    primaryKeyword: string;
    faqIds?: string[];
    published?: boolean;
  }): Promise<SeoLocalPage> {
    const now = new Date().toISOString();
    const cleanCountry = input.countryCode.toUpperCase();
    const cleanSlug = slugifySeo(input.slug);
    const existingIdx = mem.localPages.findIndex(
      (p) => p.countryCode === cleanCountry && p.slug === cleanSlug,
    );
    const record: SeoLocalPage = {
      id: existingIdx !== -1 ? mem.localPages[existingIdx].id : crypto.randomUUID(),
      countryCode: cleanCountry,
      slug: cleanSlug,
      serviceFocus: input.serviceFocus,
      title: input.title,
      h1: input.h1,
      metaDescription: input.metaDescription,
      heroSummary: input.heroSummary,
      highlights: input.highlights,
      primaryKeyword: input.primaryKeyword,
      faqIds: input.faqIds || [],
      published: input.published !== false,
      createdAt: existingIdx !== -1 ? mem.localPages[existingIdx].createdAt : now,
      updatedAt: now,
    };
    if (existingIdx !== -1) mem.localPages[existingIdx] = record;
    else mem.localPages.unshift(record);
    invalidatePublicSiteCaches();

    const admin = getSupabaseAdmin();
    if (admin) {
      await admin.from('seo_local_pages').upsert(
        {
          id: record.id,
          country_code: record.countryCode,
          slug: record.slug,
          service_focus: record.serviceFocus,
          title: record.title,
          h1: record.h1,
          meta_description: record.metaDescription,
          hero_summary: record.heroSummary,
          highlights: record.highlights,
          primary_keyword: record.primaryKeyword,
          faq_ids: record.faqIds,
          published: record.published,
          updated_at: now,
        },
        { onConflict: 'country_code,slug' },
      );
    }
    return record;
  },

  // --- Keyword Radar ---
  async listKeywords(): Promise<SeoKeywordOpportunity[]> {
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('seo_keyword_opportunities')
        .select('*')
        .order('opportunity_score', { ascending: false })
        .limit(200);
      if (!error && data && data.length > 0) {
        return data.map(rowToKeyword);
      }
    }
    return [...mem.keywords].sort((a, b) => b.opportunityScore - a.opportunityScore);
  },

  async saveDiscoveredKeywords(
    items: Omit<SeoKeywordOpportunity, 'id' | 'createdAt' | 'updatedAt'>[],
  ): Promise<SeoKeywordOpportunity[]> {
    const now = new Date().toISOString();
    const existingSet = new Set(mem.keywords.map((k) => `${k.keyword.toLowerCase()}::${k.countryCode}`));
    const inserted: SeoKeywordOpportunity[] = [];
    for (const item of items) {
      const key = `${item.keyword.toLowerCase()}::${item.countryCode.toUpperCase()}`;
      if (existingSet.has(key)) continue;
      existingSet.add(key);
      const record: SeoKeywordOpportunity = {
        ...item,
        id: crypto.randomUUID(),
        countryCode: item.countryCode.toUpperCase(),
        createdAt: now,
        updatedAt: now,
      };
      mem.keywords.unshift(record);
      inserted.push(record);
    }

    const admin = getSupabaseAdmin();
    if (admin && inserted.length > 0) {
      await admin.from('seo_keyword_opportunities').insert(
        inserted.map((k) => ({
          id: k.id,
          keyword: k.keyword,
          country_code: k.countryCode,
          service_category: k.serviceCategory,
          period_window: k.periodWindow,
          source: k.source,
          volume_score: k.volumeScore,
          difficulty_score: k.difficultyScore,
          opportunity_score: k.opportunityScore,
          trend_label: k.trendLabel,
          intent: k.intent,
          recommended_action: k.recommendedAction,
          status: k.status,
          notes: k.notes || null,
        })),
      );
    }
    return inserted;
  },

  async updateKeywordStatus(
    id: string,
    status: SeoKeywordStatus,
    notes?: string,
  ): Promise<SeoKeywordOpportunity | null> {
    const idx = mem.keywords.findIndex((k) => k.id === id);
    const now = new Date().toISOString();
    if (idx !== -1) {
      mem.keywords[idx] = { ...mem.keywords[idx], status, notes: notes || mem.keywords[idx].notes, updatedAt: now };
    }
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data } = await admin
        .from('seo_keyword_opportunities')
        .update({ status, notes: notes || null, updated_at: now })
        .eq('id', id)
        .select('*')
        .maybeSingle();
      if (data) return rowToKeyword(data);
    }
    return idx !== -1 ? mem.keywords[idx] : null;
  },

  // --- Competitors ---
  async listCompetitors(): Promise<SeoCompetitorRecord[]> {
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin.from('seo_competitors').select('*').order('created_at', { ascending: false });
      if (!error && data && data.length > 0) {
        return data.map(rowToCompetitor);
      }
    }
    return mem.competitors;
  },

  async saveCompetitor(record: SeoCompetitorRecord): Promise<SeoCompetitorRecord> {
    const idx = mem.competitors.findIndex((c) => c.id === record.id || c.url === record.url);
    if (idx !== -1) mem.competitors[idx] = record;
    else mem.competitors.unshift(record);

    const admin = getSupabaseAdmin();
    if (admin) {
      await admin.from('seo_competitors').upsert(
        {
          id: record.id,
          url: record.url,
          name: record.name,
          country_code: record.countryCode,
          last_title: record.lastTitle,
          last_h1: record.lastH1,
          last_meta_desc: record.lastMetaDesc,
          ttfb_ms: record.ttfbMs,
          has_schema: record.hasSchema,
          extracted_keywords: record.extractedKeywords,
          strengths: record.strengths,
          weaknesses: record.weaknesses,
          overlap_keywords: record.overlapKeywords,
          anticipated_moves: record.anticipatedMoves,
          counter_keywords: record.counterKeywords,
          last_audited_at: record.lastAuditedAt,
        },
        { onConflict: 'id' },
      );
    }
    return record;
  },

  async deleteCompetitor(id: string): Promise<void> {
    mem.competitors = mem.competitors.filter((c) => c.id !== id);
    const admin = getSupabaseAdmin();
    if (admin) {
      await admin.from('seo_competitors').delete().eq('id', id);
    }
  },

  // --- GA4 Snapshots & Analytics ---
  async listGa4Snapshots(): Promise<SeoGa4Snapshot[]> {
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('seo_ga4_snapshots')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(10);
      if (!error && data && data.length > 0) {
        return data.map((r: any) => ({
          id: r.id,
          periodDays: Number(r.period_days || 7),
          sessions: Number(r.sessions || 0),
          users: Number(r.users || 0),
          pageviews: Number(r.pageviews || 0),
          conversions: Number(r.conversions || 0),
          bounceRate: Number(r.bounce_rate || 0),
          createdAt: r.created_at,
        }));
      }
    }
    return mem.ga4Snapshots;
  },

  async recordGa4Snapshot(input: {
    periodDays: number;
    sessions: number;
    users: number;
    pageviews: number;
    conversions: number;
    bounceRate: number;
  }): Promise<SeoGa4Snapshot> {
    const snap: SeoGa4Snapshot = {
      id: crypto.randomUUID(),
      ...input,
      createdAt: new Date().toISOString(),
    };
    mem.ga4Snapshots.unshift(snap);
    const admin = getSupabaseAdmin();
    if (admin) {
      await admin.from('seo_ga4_snapshots').insert({
        id: snap.id,
        period_days: snap.periodDays,
        sessions: snap.sessions,
        users: snap.users,
        pageviews: snap.pageviews,
        conversions: snap.conversions,
        bounce_rate: snap.bounceRate,
      });
    }
    return snap;
  },

  async recordAnalyticsEvent(input: {
    sessionId: string;
    path: string;
    countryCode?: string;
    city?: string;
    serviceName?: string;
    prevPath?: string;
    durationSec?: number;
    scrollDepth?: number;
    isBot?: boolean;
    botName?: string;
    httpStatus?: number;
    responseMs?: number;
  }): Promise<void> {
    const ev = {
      id: crypto.randomUUID(),
      sessionId: input.sessionId || 'anon',
      path: input.path || '/',
      countryCode: (input.countryCode || 'XX').toUpperCase(),
      city: input.city || 'Non localisé',
      serviceName: input.serviceName || 'landing',
      prevPath: input.prevPath,
      durationSec: Number(input.durationSec || 0),
      scrollDepth: Number(input.scrollDepth || 0),
      isBot: Boolean(input.isBot),
      botName: input.botName || '',
      httpStatus: Number(input.httpStatus || 200),
      responseMs: Number(input.responseMs || 12),
      createdAt: new Date().toISOString(),
    };
    mem.analyticsEvents.unshift(ev);
    if (mem.analyticsEvents.length > 300) mem.analyticsEvents.length = 300;

    const admin = getSupabaseAdmin();
    if (admin) {
      await admin
        .from('site_analytics_events')
        .insert({
          id: ev.id,
          session_id: ev.sessionId,
          path: ev.path,
          country_code: ev.countryCode,
          city: ev.city,
          service_name: ev.serviceName,
          prev_path: ev.prevPath || null,
          duration_sec: ev.durationSec,
          scroll_depth: ev.scrollDepth,
          is_bot: ev.isBot,
          bot_name: ev.botName || null,
          http_status: ev.httpStatus,
          response_ms: ev.responseMs,
        })
        .then(() => undefined, () => undefined);
    }
  },

  async getBehaviorSummary(): Promise<SiteBehaviorSummary> {
    let events = mem.analyticsEvents;
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('site_analytics_events')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200);
      if (!error && data && data.length > 0) {
        events = data.map((r: any) => ({
          id: r.id,
          sessionId: r.session_id,
          path: r.path,
          countryCode: r.country_code || 'XX',
          city: r.city || 'Non localisé',
          serviceName: r.service_name || 'landing',
          prevPath: r.prev_path || undefined,
          durationSec: Number(r.duration_sec || 0),
          scrollDepth: Number(r.scroll_depth || 0),
          isBot: Boolean(r.is_bot),
          botName: r.bot_name || '',
          httpStatus: Number(r.http_status || 200),
          responseMs: Number(r.response_ms || 12),
          createdAt: r.created_at,
        }));
      }
    }

    const humanEvents = events.filter((e) => !e.isBot);
    const botEvents = events.filter((e) => e.isBot);
    const uniqueSessions = new Set(humanEvents.map((e) => e.sessionId)).size;
    const avgDurationSec = humanEvents.length
      ? Math.round(humanEvents.reduce((acc, e) => acc + (e.durationSec || 0), 0) / humanEvents.length)
      : 0;

    const cityMap = new Map<string, number>();
    const svcMap = new Map<string, number>();
    const pathMap = new Map<string, number>();
    for (const e of humanEvents) {
      const ck = `${e.city} (${e.countryCode})`;
      cityMap.set(ck, (cityMap.get(ck) || 0) + 1);
      svcMap.set(e.serviceName, (svcMap.get(e.serviceName) || 0) + 1);
      if (e.prevPath && e.prevPath !== e.path) {
        const flow = `${e.prevPath} → ${e.path}`;
        pathMap.set(flow, (pathMap.get(flow) || 0) + 1);
      }
    }

    const botCountMap = new Map<string, number>();
    for (const b of botEvents) {
      const name = b.botName || 'Crawler';
      botCountMap.set(name, (botCountMap.get(name) || 0) + 1);
    }

    const recentBotLogs: BotCrawlLogItem[] = botEvents.slice(0, 15).map((b) => ({
      id: b.id,
      botName: b.botName || 'Crawler',
      path: b.path,
      httpStatus: b.httpStatus,
      responseMs: b.responseMs,
      createdAt: b.createdAt,
    }));

    return {
      sessions7d: uniqueSessions,
      pageviews7d: humanEvents.length,
      avgDurationSec,
      cities: [...cityMap.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([label, count]) => ({ label, count })),
      services: [...svcMap.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([label, count]) => ({
          label,
          count,
          sharePercent: humanEvents.length ? Math.round((count / humanEvents.length) * 100) : 0,
        })),
      paths: [...pathMap.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([flow, count]) => ({ flow, count })),
      botsSummary: [...botCountMap.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([botName, hits]) => ({ botName, hits })),
      recentBotLogs,
    };
  },

  // --- Audit Snapshots ---
  async saveAuditSnapshot(snapshot: SeoAuditSnapshot): Promise<void> {
    mem.auditSnapshots.unshift(snapshot);
    if (mem.auditSnapshots.length > 20) mem.auditSnapshots.length = 20;
    const admin = getSupabaseAdmin();
    if (admin) {
      await admin.from('seo_audit_snapshots').insert({
        id: snapshot.id,
        global_score: snapshot.globalScore,
        tech_score: snapshot.techScore,
        speed_score: snapshot.speedScore,
        indexability_score: snapshot.indexabilityScore,
        lcp_ms: snapshot.lcpMs,
        inp_ms: snapshot.inpMs,
        cls_score: snapshot.clsScore,
        ttfb_ms: snapshot.ttfbMs,
        heavy_media_count: snapshot.heavyMediaCount,
        decisions: snapshot.decisions,
        checks: snapshot.checks,
      });
    }
  },

  async getLatestAuditSnapshot(): Promise<SeoAuditSnapshot | null> {
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('seo_audit_snapshots')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!error && data) {
        return {
          id: data.id,
          globalScore: Number(data.global_score),
          techScore: Number(data.tech_score),
          speedScore: Number(data.speed_score),
          indexabilityScore: Number(data.indexability_score),
          lcpMs: data.lcp_ms,
          inpMs: data.inp_ms,
          clsScore: data.cls_score !== null ? Number(data.cls_score) : null,
          ttfbMs: data.ttfb_ms,
          heavyMediaCount: Number(data.heavy_media_count || 0),
          decisions: Array.isArray(data.decisions) ? data.decisions : [],
          checks: Array.isArray(data.checks) ? data.checks : [],
          createdAt: data.created_at,
        };
      }
    }
    return mem.auditSnapshots[0] || null;
  },

  // --- Contact Messages Inbox ---
  async createContactMessage(input: {
    senderName: string;
    senderEmail: string;
    sourceChannel?: string;
    subject?: string;
    message: string;
  }): Promise<SiteContactMessage> {
    const now = new Date().toISOString();
    const item: SiteContactMessage = {
      id: crypto.randomUUID(),
      senderName: input.senderName.trim(),
      senderEmail: input.senderEmail.trim().toLowerCase(),
      sourceChannel: input.sourceChannel || 'contact_form',
      subject: (input.subject || 'Demande depuis le site').trim(),
      message: input.message.trim(),
      status: 'new',
      createdAt: now,
      updatedAt: now,
    };
    mem.contactMessages.unshift(item);
    const admin = getSupabaseAdmin();
    if (admin) {
      await admin.from('site_contact_messages').insert({
        id: item.id,
        sender_name: item.senderName,
        sender_email: item.senderEmail,
        source_channel: item.sourceChannel,
        subject: item.subject,
        message: item.message,
        status: item.status,
      });
    }
    return item;
  },

  async listContactMessages(): Promise<SiteContactMessage[]> {
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('site_contact_messages')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      if (!error && data && data.length > 0) {
        return data.map((r: any) => ({
          id: r.id,
          senderName: r.sender_name,
          senderEmail: r.sender_email,
          sourceChannel: r.source_channel,
          subject: r.subject,
          message: r.message,
          status: r.status,
          adminNotes: r.admin_notes || null,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        }));
      }
    }
    return mem.contactMessages;
  },

  async updateContactMessage(
    id: string,
    patch: { status?: 'new' | 'in_progress' | 'resolved'; adminNotes?: string },
  ): Promise<SiteContactMessage | null> {
    const idx = mem.contactMessages.findIndex((m) => m.id === id);
    const now = new Date().toISOString();
    if (idx !== -1) {
      mem.contactMessages[idx] = { ...mem.contactMessages[idx], ...patch, updatedAt: now };
    }
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data } = await admin
        .from('site_contact_messages')
        .update({
          ...(patch.status ? { status: patch.status } : {}),
          ...(patch.adminNotes !== undefined ? { admin_notes: patch.adminNotes } : {}),
          updated_at: now,
        })
        .eq('id', id)
        .select('*')
        .maybeSingle();
      if (data) {
        return {
          id: data.id,
          senderName: data.sender_name,
          senderEmail: data.sender_email,
          sourceChannel: data.source_channel,
          subject: data.subject,
          message: data.message,
          status: data.status,
          adminNotes: data.admin_notes || null,
          createdAt: data.created_at,
          updatedAt: data.updated_at,
        };
      }
    }
    return idx !== -1 ? mem.contactMessages[idx] : null;
  },
};

export function generateSitemapXml(
  baseUrl: string,
  settings: SitePublicSettings | SiteAdminSettings,
  localPages: SeoLocalPage[],
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const nowDate = new Date().toISOString().split('T')[0];
  const urls: { loc: string; priority: string; changefreq: string }[] = [
    { loc: `${cleanBase}/`, priority: '1.0', changefreq: 'daily' },
  ];

  for (const extra of settings.seoConfig.sitemapExtraPaths || []) {
    const p = extra.startsWith('/') ? extra : `/${extra}`;
    if (!urls.some((u) => u.loc === `${cleanBase}${p}`)) {
      urls.push({ loc: `${cleanBase}${p}`, priority: '0.7', changefreq: 'weekly' });
    }
  }

  for (const page of localPages.filter((l) => l.published)) {
    urls.push({
      loc: `${cleanBase}/secteur/${page.countryCode.toLowerCase()}/${page.slug}`,
      priority: '0.85',
      changefreq: 'weekly',
    });
  }

  const body = urls
    .map(
      (u) => `  <url>
    <loc>${u.loc.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</loc>
    <lastmod>${nowDate}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</urlset>`;
}

export function buildSiteJsonLd(
  settings: SitePublicSettings | SiteAdminSettings,
  baseUrl: string,
  faqs: SiteFaqItem[],
): Record<string, unknown>[] {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const sameAs = Object.values(settings.socialLinks || {}).filter(
    (u) => typeof u === 'string' && u.startsWith('http'),
  );
  const org = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: settings.siteName,
    legalName: settings.companyLegalName,
    parentOrganization: {
      '@type': 'Organization',
      name: 'Groupe Genuis Box',
    },
    url: cleanBase,
    description: settings.siteDescription,
    email: settings.supportEmail,
    telephone: settings.contactPhone1,
    address: {
      '@type': 'PostalAddress',
      streetAddress: settings.physicalAddress,
    },
    ...(settings.logoUrl ? { logo: settings.logoUrl } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };

  const webApp = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: settings.siteName,
    creator: {
      '@type': 'Organization',
      name: settings.developerCreditName || 'Genuis Box',
    },
    publisher: {
      '@type': 'Organization',
      name: 'Groupe Genuis Box',
    },
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web, Windows, macOS, Linux, Android, iOS',
    description: settings.seoConfig.metaDescription,
    url: cleanBase,
  };

  const result: Record<string, unknown>[] = [org, webApp];
  const pubFaqs = faqs.filter((f) => f.published);
  if (pubFaqs.length > 0) {
    result.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: pubFaqs.slice(0, 15).map((f) => ({
        '@type': 'Question',
        name: f.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: f.answer,
        },
      })),
    });
  }
  return result;
}
