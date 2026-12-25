import crypto from 'node:crypto';
import type {
  AnalyticsPeriodWindow,
  AppInstallerEntry,
  AppInstallerPlatform,
  BotCrawlLogItem,
  GenuisAnalyticsReport,
  GenuisSearchConsoleReport,
  SeoAuditSnapshot,
  SeoAutoHealEvent,
  SeoCompetitorRecord,
  SeoGa4Snapshot,
  SeoGscSnapshot,
  SeoKeywordOpportunity,
  SeoKeywordStatus,
  SeoLocalPage,
  SeoPeriodWindow,
  SeoTrendsReport,
  SiteAdminSettings,
  SiteBehaviorSummary,
  SiteContactMessage,
  SiteFaqItem,
  SiteFunnelStep,
  SiteGeoStat,
  SiteLegalTextsConfig,
  SitePageStat,
  SitePublicSettings,
  SiteSeoConfig,
  SiteTelemetryEventRecord,
  SiteTimeBucket,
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
Allow: /llms.txt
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
  '/images/ai_world_professions.webp',
  '/images/hero_ai_workforce.webp',
  '/images/ai_studio_engineering.webp',
  '/images/ai_pedagogy_tutor.webp',
  '/images/sovereignty_defense_vault.webp',
  '/images/security_vault_trust.webp',
];

const DEFAULT_LEGAL_TEXTS: SiteLegalTextsConfig = {
  legalNoticeIntro:
    'La plateforme Geniis appartient au groupe Genuis Box et est dédiée à l’orchestration d’équipes intelligentes multi-métiers pour les entreprises, institutions, indépendants et particuliers.',
  legalPublisherDetails:
    'Site et plateforme propriété exclusive et développés par le groupe Genuis Box · Directrice de la publication et coordination opérationnelle : Direction Groupe Genuis Box / Geniis.',
  legalHostingDetails:
    'L’ensemble des espaces de travail, documents et archives multimédias est hébergé sur des infrastructures hautement sécurisées dotées de redondance géographique et de cloisonnement logique strict entre organisations.',
  privacySummary:
    'Vos données professionnelles, scolaires et personnelles vous appartiennent intégralement. Le groupe Genuis Box ne vend ni ne loue jamais vos fichiers. En mode Découverte gratuit, les traitements passent par des moteurs partagés (évitez d’y soumettre des documents sensibles), tandis que les forfaits payants, Pass 24h et crédits ciblés utilisent des voies privées souveraines.',
  privacyDataRetention:
    'Conformément aux réglementations internationales (RGPD et cadres équivalents), vous pouvez consulter, exporter vos documents ou demander la suppression complète de votre compte à tout moment.',
  termsSummary:
    'Les présentes Conditions Générales d’Utilisation régissent l’accès aux services de la plateforme Geniis, propriété du groupe Genuis Box. Le forfait Découverte gratuit fonctionne selon la disponibilité serveur partagée et le Mode Économie (Gratuit, sans bascule payante automatique), avec passage libre à tout moment vers un Pass Journée 24h, des crédits ciblés pour un modèle précis, vos propres clés BYOM ou un forfait payant.',
  termsGovernance:
    'L’utilisateur conserve la responsabilité et l’autorité finale sur ses agents IA et leurs actions. Les opérations externes, publications ou transactions critiques restent soumises à approbation explicite.',
  aboutHeadline: 'Geniis (Groupe Genuis Box) — La main-d’œuvre IA souveraine pour chaque organisation et chaque famille.',
  aboutMission:
    'Rendre accessibles les meilleurs assistants spécialisés dans tous les métiers du monde (Direction, Finance, Droit, Santé, Éducation, Ingénierie, Artisanat, Commerce) avec une gouvernance humaine transparente au sein du groupe Genuis Box.',
  aboutVision:
    'Déployer des équipes autonomes adaptées à la langue, à la devise et aux réalités réglementaires de chaque pays, tout en protégeant strictement la vie privée.',
};

const DEFAULT_SEO_CONFIG: SiteSeoConfig = {
  metaTitle: 'Geniis · Équipes IA Multi-Métiers Souveraines',
  metaDescription:
    'Geniis (Groupe Genuis Box) : orchestrez des équipes IA multi-métiers pour entreprises, écoles et particuliers avec contrôle humain et coffre chiffré.',
  targetKeywords: [
    'equipe agents ia entreprise',
    'assistant ia multi metiers',
    'repetiteur scolaire ia socratic',
    'automatisation metiers afrique europe',
    'gouvernance ia validation humaine',
  ],
  ogTitle: 'Geniis · Équipes IA Multi-Métiers Souveraines',
  ogDescription:
    'Geniis (Groupe Genuis Box) : orchestrez des équipes IA multi-métiers pour entreprises, écoles et particuliers avec contrôle humain et coffre chiffré.',
  ogImageUrl: '/images/hero_ai_workforce.webp',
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
  brandDisplayMode: 'logo_only',
  brandLogoSize: 'standard',
};

function createDefaultSiteAdminSettings(): SiteAdminSettings {
  const base: Omit<SiteAdminSettings, 'renderedCopyright'> = {
    id: 'default',
    siteName: 'Geniis',
    slogan: 'Équipes et assistants IA spécialisés dans tous les métiers du monde',
    logoUrl: '',
    logoUrlLight: '',
    logoUrlDark: '',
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
    bankBeneficiary: (process.env.BANK_TRANSFER_HOLDER || '').trim(),
    bankName: '',
    bankIban: (process.env.BANK_TRANSFER_IBAN || '').trim(),
    bankBic: (process.env.BANK_TRANSFER_BIC || '').trim(),
    socialLinks: { ...DEFAULT_SOCIAL_LINKS },
    aboutHeroUrl: '/images/ai_world_professions.webp',
    aboutGallery: [...DEFAULT_ABOUT_GALLERY],
    legalTexts: { ...DEFAULT_LEGAL_TEXTS },
    seoConfig: { ...DEFAULT_SEO_CONFIG },
    appInstallers: {},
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
      question: 'Quelle est la différence entre mode Découverte gratuit, crédits mensuels et crédits permanents ?',
      answer:
        'Le forfait Découverte gratuit fonctionne sans dotation mensuelle fixe : il dépend de la disponibilité en temps réel du serveur partagé et des plafonds journaliers d’usage raisonnable. Les forfaits payants incluent chaque mois une dotation prioritaire de crédits, tandis que les packs et crédits ciblés par modèle achetés à la carte n’expirent jamais.',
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
    {
      id: 'faq-13',
      category: 'Tarifs & Crédits',
      question: 'Pourquoi le forfait Découverte gratuit n’affiche-t-il pas un nombre fixe de crédits mensuels ?',
      answer:
        'Afin d’offrir des tests gratuits sans carte bancaire tout en garantissant la stabilité de la plateforme, le mode Découverte s’appuie sur la capacité disponible du serveur gratuit partagé et des limites journalières équitables. En cas de forte affluence, vous pouvez à tout instant activer un Pass Journée 24h ou acheter des crédits dédiés à un modèle précis sans abonnement.',
    },
    {
      id: 'faq-14',
      category: 'Tarifs & Crédits',
      question: 'Comment utiliser un modèle IA professionnel précis ou débloquer les modules sans abonnement mensuel ?',
      answer:
        'Depuis l’onglet Forfaits & Paiements, vous disposez de deux options ponctuelles sans engagement : le Pass Journée 24h (débloque les modules avancés pendant 24h) et l’achat de crédits ciblés pour le modèle IA de votre choix, qui exécutent vos missions via des voies privées dédiées même si votre compte reste sur le forfait Découverte.',
    },
    {
      id: 'faq-15',
      category: 'Tarifs & Crédits',
      question: 'Comment fonctionne le Mode Économie (Gratuit) et comment évitez-vous les coûts IA imprévus ?',
      answer:
        'Par défaut, les comptes gratuits utilisent le Mode Économie (0 crédit) : Micro + Voix Navigateur gratuite au lieu de la Voix Live serveur, moteur de recherche documentaire local rapide, routage sur modèles gratuits et priorité automatique à votre clé personnelle BYOM (0 crédit plateforme). Aucun repli payant n’est jamais déclenché automatiquement sans votre choix explicite.',
    },
    {
      id: 'faq-16',
      category: 'Tarifs & Crédits',
      question: 'Quelles sont les différences entre Mode Économie (Gratuit) et Mode Premium sur la Voix Live, la Recherche et les Essaims ?',
      answer:
        'En Mode Économie (forfait Découverte), la Voix Navigateur et la recherche documentaire locale sont illimitées sans crédit, les tâches automatiques sont espacées d’au moins 60 minutes (3 actives max) et les essaims multi-agents sont plafonnés à 2 par jour. Avec un forfait payant, un Pass 24h ou votre clé BYOM, vous accédez à la Voix Live HD (<400 ms avec durée plafonnée), à la recherche sémantique avancée (avec cache) et aux tâches proactives dès 15 minutes.',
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

const COUNTRY_NAMES: Record<string, string> = {
  BJ: 'Bénin',
  CI: 'Côte d’Ivoire',
  FR: 'France',
  SN: 'Sénégal',
  TG: 'Togo',
  CM: 'Cameroun',
  MA: 'Maroc',
  CA: 'Canada',
  BE: 'Belgique',
  CH: 'Suisse',
  US: 'États-Unis',
  GB: 'Royaume-Uni',
  DE: 'Allemagne',
  ES: 'Espagne',
  IT: 'Italie',
  PT: 'Portugal',
  BR: 'Brésil',
  NG: 'Nigeria',
  GH: 'Ghana',
  BF: 'Burkina Faso',
  ML: 'Mali',
  NE: 'Niger',
  GA: 'Gabon',
  CG: 'Congo',
  CD: 'RD Congo',
  TN: 'Tunisie',
  DZ: 'Algérie',
  AE: 'Émirats arabes unis',
  IN: 'Inde',
  JP: 'Japon',
};

export function resolveCountryName(code: string, explicitName?: string): string {
  const cleanExplicit = String(explicitName || '').trim();
  if (cleanExplicit && cleanExplicit.toLowerCase() !== 'international') return cleanExplicit;
  const upper = String(code || '').toUpperCase();
  return COUNTRY_NAMES[upper] || (upper && upper !== 'XX' ? upper : 'Non localisé');
}

export function parseUserAgentDetails(userAgentRaw?: string): {
  browser: string;
  os: string;
  deviceType: string;
} {
  const ua = String(userAgentRaw || '');
  if (!ua) return { browser: 'Inconnu', os: 'Inconnu', deviceType: 'desktop' };

  const verMatch = (re: RegExp) => {
    const m = ua.match(re);
    return m && m[1] ? ` ${m[1]}` : '';
  };

  let browser = 'Autre navigateur';
  if (/Edg\//i.test(ua)) browser = `Microsoft Edge${verMatch(/Edg\/(\d+)/i)}`;
  else if (/OPR\/|Opera/i.test(ua)) browser = `Opera${verMatch(/(?:OPR|Opera)\/(\d+)/i)}`;
  else if (/SamsungBrowser/i.test(ua)) browser = `Samsung Internet${verMatch(/SamsungBrowser\/(\d+)/i)}`;
  else if (/Firefox\//i.test(ua)) browser = `Firefox${verMatch(/Firefox\/(\d+)/i)}`;
  else if (/CriOS\//i.test(ua)) browser = `Chrome iOS${verMatch(/CriOS\/(\d+)/i)}`;
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = `Chrome${verMatch(/Chrome\/(\d+)/i)}`;
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = `Safari${verMatch(/Version\/(\d+)/i)}`;

  let os = 'Autre OS';
  if (/Windows NT/i.test(ua)) os = 'Windows';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS / iPadOS';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let deviceType = 'desktop';
  if (/iPad|Tablet|PlayBook/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) {
    deviceType = 'tablet';
  } else if (/Mobile|iPhone|iPod|Android.*Mobile|BlackBerry|IEMobile/i.test(ua)) {
    deviceType = 'mobile';
  }

  return { browser, os, deviceType };
}

function createDefaultAnalyticsEvents(): SiteTelemetryEventRecord[] {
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
  gscSnapshots: SeoGscSnapshot[];
  analyticsEvents: SiteTelemetryEventRecord[];
  auditSnapshots: SeoAuditSnapshot[];
  autoHealLogs: SeoAutoHealEvent[];
  latestTrends: SeoTrendsReport | null;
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
    gscSnapshots: [],
    analyticsEvents: createDefaultAnalyticsEvents(),
    auditSnapshots: [],
    autoHealLogs: [],
    latestTrends: null,
    contactMessages: [],
  };
}
const mem = g.__uawSiteSeoMem;
if (!Array.isArray(mem.gscSnapshots)) {
  mem.gscSnapshots = [];
}
if (!Array.isArray(mem.autoHealLogs)) {
  mem.autoHealLogs = [];
}
if (mem.latestTrends === undefined) {
  mem.latestTrends = null;
}

export interface InstallerStorageMeta {
  storageType: 'local' | 'r2';
  localFilename?: string;
  r2ObjectKey?: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
}

const gStorage = g as unknown as { __uawInstallerStorageMap?: Map<string, InstallerStorageMeta> };
if (!gStorage.__uawInstallerStorageMap) {
  gStorage.__uawInstallerStorageMap = new Map<string, InstallerStorageMeta>();
}
const installerStorageMap = gStorage.__uawInstallerStorageMap;

const PUBLIC_CACHE_TTL_MS = 30 * 60_000;
const PUBLIC_STALE_TTL_MS = 2 * 60 * 60_000;
let settingsCache: { value: SiteAdminSettings; expiresAt: number; staleUntil: number } | null = null;
let faqsCache: { all?: SiteFaqItem[]; published?: SiteFaqItem[]; expiresAt: number; staleUntil: number } | null = null;
let localPagesCache: { all?: SeoLocalPage[]; published?: SeoLocalPage[]; expiresAt: number; staleUntil: number } | null = null;
let settingsInflight: Promise<SiteAdminSettings> | null = null;
let faqsInflight: Promise<SiteFaqItem[]> | null = null;
let localPagesInflight: Promise<SeoLocalPage[]> | null = null;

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

function normalizeTrimmedLogoUrl(url?: string | null): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (trimmed.startsWith('data:image/webp;base64,UklGRpYcAQBXRUJQV')) {
    return '/images/logo_geniis.webp';
  }
  if (trimmed.startsWith('data:image/') && trimmed.length > 4096) {
    return '/images/logo_geniis.webp';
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
  const rawSeoConfig = { ...(row.seo_config || {}) };
  const rawInstallers =
    rawSeoConfig.appInstallers && typeof rawSeoConfig.appInstallers === 'object'
      ? (rawSeoConfig.appInstallers as Partial<Record<AppInstallerPlatform, AppInstallerEntry>>)
      : {};
  const rawInstallerStorageMeta =
    rawSeoConfig._installerStorageMeta && typeof rawSeoConfig._installerStorageMeta === 'object'
      ? (rawSeoConfig._installerStorageMeta as Record<string, InstallerStorageMeta>)
      : {};
  for (const [plat, meta] of Object.entries(rawInstallerStorageMeta)) {
    if (meta && typeof meta === 'object') {
      installerStorageMap.set(plat, meta);
    }
  }
  delete rawSeoConfig.appInstallers;
  delete rawSeoConfig._installerStorageMeta;

  const seoConfig: SiteSeoConfig = {
    ...DEFAULT_SEO_CONFIG,
    ...rawSeoConfig,
    brandLogoSize: (rawSeoConfig.brandLogoSize || DEFAULT_SEO_CONFIG.brandLogoSize) as 'compact' | 'standard' | 'large',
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

  const rawLogo = normalizeTrimmedLogoUrl(row.logo_url || (rawSeoConfig.logoUrlLight as string) || (rawSeoConfig.logoUrlDark as string) || (rawSeoConfig.logoUrl as string) || '');
  const rawLogoLight = normalizeTrimmedLogoUrl(
    rawSeoConfig.logoUrlLight !== undefined
      ? String(rawSeoConfig.logoUrlLight || '')
      : row.logo_url || '',
  );
  const rawLogoDark = normalizeTrimmedLogoUrl((rawSeoConfig.logoUrlDark as string) || '');

  const merged = {
    id: row.id || 'default',
    siteName: normalizeLegacyBrand(row.site_name, defaults.siteName, [
      'Universal AI Workforce',
      'Universal AI Workforce Platform',
    ]),
    slogan: row.slogan || defaults.slogan,
    logoUrl: rawLogo,
    logoUrlLight: rawLogoLight || rawLogo,
    logoUrlDark: rawLogoDark,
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
    appInstallers: rawInstallers,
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

  async _refreshSettingsFromDb(): Promise<SiteAdminSettings> {
    if (settingsInflight) return settingsInflight;
    settingsInflight = (async () => {
      const now = Date.now();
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
          settingsCache = {
            value: parsed,
            expiresAt: now + PUBLIC_CACHE_TTL_MS,
            staleUntil: now + PUBLIC_STALE_TTL_MS,
          };
          return parsed;
        }
      }
      const fallback = {
        ...mem.settings,
        renderedCopyright: renderCopyright(mem.settings),
      };
      settingsCache = {
        value: fallback,
        expiresAt: now + PUBLIC_CACHE_TTL_MS,
        staleUntil: now + PUBLIC_STALE_TTL_MS,
      };
      return fallback;
    })().finally(() => {
      settingsInflight = null;
    });
    return settingsInflight;
  },

  async getAdminSettings(): Promise<SiteAdminSettings> {
    const now = Date.now();
    if (settingsCache) {
      if (settingsCache.expiresAt > now) {
        return settingsCache.value;
      }
      if (settingsCache.staleUntil > now) {
        void this._refreshSettingsFromDb().catch(() => null);
        return settingsCache.value;
      }
    }
    return this._refreshSettingsFromDb();
  },

  async warmPublicSiteCaches(): Promise<void> {
    await Promise.all([
      this.getPublicSettings().catch(() => null),
      this.listFaqs(true).catch(() => []),
      this.listLocalPages(true).catch(() => []),
    ]);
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

  async getInstallerStorageMeta(platform: AppInstallerPlatform): Promise<InstallerStorageMeta | null> {
    await this.getAdminSettings();
    return installerStorageMap.get(platform) || null;
  },

  async saveInstallerBinaryMeta(
    platform: AppInstallerPlatform,
    meta: InstallerStorageMeta,
    entry: AppInstallerEntry,
  ): Promise<SiteAdminSettings> {
    installerStorageMap.set(platform, meta);
    const current = await this.getAdminSettings();
    return this.saveAdminSettings({
      appInstallers: {
        ...(current.appInstallers || {}),
        [platform]: entry,
      },
    });
  },

  async saveAdminSettings(
    patch: Partial<SiteAdminSettings> & { serpapiKeyInput?: string; gscTokenInput?: string },
  ): Promise<SiteAdminSettings> {
    const current = await this.getAdminSettings();
    const nextAppInstallers =
      patch.appInstallers !== undefined
        ? { ...(current.appInstallers || {}), ...patch.appInstallers }
        : current.appInstallers || {};

    for (const [plat, entry] of Object.entries(nextAppInstallers)) {
      if (!entry || entry.mode !== 'uploaded_file') {
        installerStorageMap.delete(plat);
      }
    }

    const next: SiteAdminSettings = {
      ...current,
      ...patch,
      socialLinks: { ...current.socialLinks, ...(patch.socialLinks || {}) },
      legalTexts: { ...current.legalTexts, ...(patch.legalTexts || {}) },
      seoConfig: { ...current.seoConfig, ...(patch.seoConfig || {}) },
      appInstallers: nextAppInstallers,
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

    const installerMetaObj: Record<string, InstallerStorageMeta> = {};
    for (const [k, v] of installerStorageMap.entries()) {
      installerMetaObj[k] = v;
    }

    const admin = getSupabaseAdmin();
    if (admin) {
      const dbPayload: Record<string, unknown> = {
        id: 'default',
        site_name: next.siteName,
        slogan: next.slogan,
        logo_url: normalizeTrimmedLogoUrl(next.logoUrlLight || next.logoUrlDark || next.logoUrl || ''),
        favicon_url: normalizeTrimmedLogoUrl(next.faviconUrl),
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
        seo_config: {
          ...next.seoConfig,
          logoUrlLight: next.logoUrlLight ?? '',
          logoUrlDark: next.logoUrlDark ?? '',
          appInstallers: next.appInstallers,
          _installerStorageMeta: installerMetaObj,
        },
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
  async _refreshFaqsFromDb(publishedOnly = false): Promise<SiteFaqItem[]> {
    if (faqsInflight && publishedOnly) return faqsInflight;
    const run = (async () => {
      const now = Date.now();
      const admin = getSupabaseAdmin();
      if (admin) {
        let q = admin.from('site_faqs').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: false });
        if (publishedOnly) q = q.eq('published', true);
        const { data, error } = await q;
        if (!error && data && data.length > 0) {
          const mapped = data.map(rowToFaq);
          const isLegacy4Only =
            mapped.length <= 4 &&
            mapped.every((f) => /^faq-[1-4]$/.test(f.id) || f.question.includes('Convient-elle autant'));
          let resolved = isLegacy4Only
            ? (publishedOnly ? mem.faqs.filter((f) => f.published) : mem.faqs)
            : mapped;
          if (!isLegacy4Only) {
            const existingIds = new Set(resolved.map((f) => f.id));
            const missingSystemFaqs = mem.faqs.filter(
              (f) =>
                (f.id === 'faq-13' || f.id === 'faq-14' || f.id === 'faq-15' || f.id === 'faq-16') &&
                !existingIds.has(f.id) &&
                (!publishedOnly || f.published),
            );
            if (missingSystemFaqs.length > 0) {
              resolved = [...resolved, ...missingSystemFaqs];
            }
          }
          faqsCache = {
            ...(faqsCache || {}),
            ...(publishedOnly ? { published: resolved } : { all: resolved }),
            expiresAt: now + PUBLIC_CACHE_TTL_MS,
            staleUntil: now + PUBLIC_STALE_TTL_MS,
          };
          return resolved;
        }
        if (!error && data && data.length === 0 && mem.faqs.length > 0) {
          const resolved = publishedOnly ? mem.faqs.filter((f) => f.published) : mem.faqs;
          faqsCache = {
            ...(faqsCache || {}),
            ...(publishedOnly ? { published: resolved } : { all: resolved }),
            expiresAt: now + PUBLIC_CACHE_TTL_MS,
            staleUntil: now + PUBLIC_STALE_TTL_MS,
          };
          return resolved;
        }
      }
      const resolved = publishedOnly ? mem.faqs.filter((f) => f.published) : mem.faqs;
      faqsCache = {
        ...(faqsCache || {}),
        ...(publishedOnly ? { published: resolved } : { all: resolved }),
        expiresAt: now + PUBLIC_CACHE_TTL_MS,
        staleUntil: now + PUBLIC_STALE_TTL_MS,
      };
      return resolved;
    })();
    if (publishedOnly) {
      faqsInflight = run.finally(() => {
        faqsInflight = null;
      });
      return faqsInflight;
    }
    return run;
  },

  async listFaqs(publishedOnly = false): Promise<SiteFaqItem[]> {
    const now = Date.now();
    if (faqsCache) {
      const cached = publishedOnly ? faqsCache.published : faqsCache.all;
      if (cached) {
        if (faqsCache.expiresAt > now) return cached;
        if (faqsCache.staleUntil > now) {
          void this._refreshFaqsFromDb(publishedOnly).catch(() => null);
          return cached;
        }
      }
    }
    return this._refreshFaqsFromDb(publishedOnly);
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
  async _refreshLocalPagesFromDb(publishedOnly = false): Promise<SeoLocalPage[]> {
    if (localPagesInflight && publishedOnly) return localPagesInflight;
    const run = (async () => {
      const now = Date.now();
      const admin = getSupabaseAdmin();
      if (admin) {
        let q = admin.from('seo_local_pages').select('*').order('created_at', { ascending: false });
        if (publishedOnly) q = q.eq('published', true);
        const { data, error } = await q;
        if (!error && data && data.length > 0) {
          const mapped = data.map(rowToLocalPage);
          localPagesCache = {
            ...(localPagesCache || {}),
            ...(publishedOnly ? { published: mapped } : { all: mapped }),
            expiresAt: now + PUBLIC_CACHE_TTL_MS,
            staleUntil: now + PUBLIC_STALE_TTL_MS,
          };
          return mapped;
        }
      }
      const resolved = publishedOnly ? mem.localPages.filter((p) => p.published) : mem.localPages;
      localPagesCache = {
        ...(localPagesCache || {}),
        ...(publishedOnly ? { published: resolved } : { all: resolved }),
        expiresAt: now + PUBLIC_CACHE_TTL_MS,
        staleUntil: now + PUBLIC_STALE_TTL_MS,
      };
      return resolved;
    })();
    if (publishedOnly) {
      localPagesInflight = run.finally(() => {
        localPagesInflight = null;
      });
      return localPagesInflight;
    }
    return run;
  },

  async listLocalPages(publishedOnly = false): Promise<SeoLocalPage[]> {
    const now = Date.now();
    if (localPagesCache) {
      const cached = publishedOnly ? localPagesCache.published : localPagesCache.all;
      if (cached) {
        if (localPagesCache.expiresAt > now) return cached;
        if (localPagesCache.staleUntil > now) {
          void this._refreshLocalPagesFromDb(publishedOnly).catch(() => null);
          return cached;
        }
      }
    }
    return this._refreshLocalPagesFromDb(publishedOnly);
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
        const memById = new Map(mem.ga4Snapshots.map((s) => [s.id, s]));
        return data.map((r: any) => {
          const cached = memById.get(r.id);
          return {
            id: r.id,
            periodDays: Number(r.period_days || 7),
            sessions: Number(r.sessions || 0),
            users: Number(r.users || 0),
            pageviews: Number(r.pageviews || 0),
            conversions: Number(r.conversions || 0),
            bounceRate: Number(r.bounce_rate || 0),
            avgDurationSec: cached?.avgDurationSec ?? (r.avg_duration_sec ? Number(r.avg_duration_sec) : undefined),
            topCountry: cached?.topCountry ?? (r.top_country || undefined),
            createdAt: r.created_at,
          };
        });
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
    avgDurationSec?: number;
    topCountry?: string;
  }): Promise<SeoGa4Snapshot> {
    const snap: SeoGa4Snapshot = {
      id: crypto.randomUUID(),
      periodDays: input.periodDays,
      sessions: input.sessions,
      users: input.users,
      pageviews: input.pageviews,
      conversions: input.conversions,
      bounceRate: input.bounceRate,
      avgDurationSec: typeof input.avgDurationSec === 'number' && input.avgDurationSec > 0 ? Math.round(input.avgDurationSec) : undefined,
      topCountry: input.topCountry?.trim() || undefined,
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

  // --- Google Search Console Manual / API Snapshots ---
  async listGscSnapshots(): Promise<SeoGscSnapshot[]> {
    return mem.gscSnapshots;
  },

  async recordGscSnapshot(input: {
    periodDays: number;
    clicks: number;
    impressions: number;
    ctrPercent: number;
    avgPosition: number;
    indexedPages: number;
    topQuery?: string;
  }): Promise<SeoGscSnapshot> {
    const snap: SeoGscSnapshot = {
      id: crypto.randomUUID(),
      periodDays: Math.max(1, Number(input.periodDays || 7)),
      clicks: Math.max(0, Number(input.clicks || 0)),
      impressions: Math.max(0, Number(input.impressions || 0)),
      ctrPercent: Math.max(0, Number(input.ctrPercent || 0)),
      avgPosition: Math.max(0, Number(input.avgPosition || 0)),
      indexedPages: Math.max(0, Number(input.indexedPages || 0)),
      topQuery: input.topQuery?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    mem.gscSnapshots.unshift(snap);
    if (mem.gscSnapshots.length > 30) mem.gscSnapshots.length = 30;
    return snap;
  },

  async recordAnalyticsEvent(input: {
    sessionId: string;
    visitorId?: string;
    eventType?: string;
    actionLabel?: string;
    path: string;
    pageTitle?: string;
    countryCode?: string;
    countryName?: string;
    region?: string;
    city?: string;
    district?: string;
    ipAddress?: string;
    isp?: string;
    connectionType?: string;
    downlinkMbps?: number | null;
    rttMs?: number | null;
    browser?: string;
    os?: string;
    deviceType?: string;
    screenResolution?: string;
    language?: string;
    currency?: string;
    referrer?: string;
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
    utmTerm?: string;
    targetAudience?: string;
    goalName?: string;
    ageRange?: string;
    serviceName?: string;
    prevPath?: string;
    durationSec?: number;
    scrollDepth?: number;
    lcpMs?: number | null;
    clsScore?: number | null;
    inpMs?: number | null;
    ttfbMs?: number | null;
    isBot?: boolean;
    botName?: string;
    httpStatus?: number;
    responseMs?: number;
    userAgent?: string;
  }): Promise<SiteTelemetryEventRecord> {
    const cleanCountry = (input.countryCode || 'XX').toUpperCase().slice(0, 4);
    const ev: SiteTelemetryEventRecord = {
      id: crypto.randomUUID(),
      sessionId: input.sessionId || 'anon',
      visitorId: input.visitorId || input.sessionId || 'anon-visitor',
      eventType: input.eventType || 'pageview',
      actionLabel: input.actionLabel || undefined,
      path: input.path || '/',
      pageTitle: input.pageTitle || undefined,
      countryCode: cleanCountry,
      countryName: resolveCountryName(cleanCountry, input.countryName),
      region: input.region?.trim() || 'Non renseigné',
      city: input.city?.trim() || 'Non localisé',
      district: input.district?.trim() || 'Non fourni par le FAI',
      ipAddress: input.ipAddress?.trim() || undefined,
      isp: input.isp?.trim() || undefined,
      connectionType: input.connectionType?.trim() || 'Inconnu',
      downlinkMbps:
        typeof input.downlinkMbps === 'number' && Number.isFinite(input.downlinkMbps)
          ? Number(input.downlinkMbps)
          : null,
      rttMs:
        typeof input.rttMs === 'number' && Number.isFinite(input.rttMs)
          ? Math.round(input.rttMs)
          : null,
      browser: input.browser?.trim() || 'Inconnu',
      os: input.os?.trim() || 'Inconnu',
      deviceType: input.deviceType?.trim() || 'desktop',
      screenResolution: input.screenResolution?.trim() || undefined,
      language: input.language?.trim() || undefined,
      currency: input.currency?.trim()?.toUpperCase() || undefined,
      referrer: input.referrer?.trim() || 'Direct',
      utmSource: input.utmSource?.trim() || undefined,
      utmMedium: input.utmMedium?.trim() || undefined,
      utmCampaign: input.utmCampaign?.trim() || undefined,
      utmTerm: input.utmTerm?.trim() || undefined,
      targetAudience: input.targetAudience?.trim() || 'Non qualifié',
      goalName: input.goalName?.trim() || undefined,
      ageRange: input.ageRange?.trim() || 'Non renseigné',
      serviceName: input.serviceName || 'landing',
      prevPath: input.prevPath,
      durationSec: Math.max(0, Math.round(Number(input.durationSec || 0))),
      scrollDepth: Math.min(100, Math.max(0, Math.round(Number(input.scrollDepth || 0)))),
      lcpMs: typeof input.lcpMs === 'number' && Number.isFinite(input.lcpMs) ? Math.round(input.lcpMs) : null,
      clsScore:
        typeof input.clsScore === 'number' && Number.isFinite(input.clsScore)
          ? Number(input.clsScore.toFixed(3))
          : null,
      inpMs: typeof input.inpMs === 'number' && Number.isFinite(input.inpMs) ? Math.round(input.inpMs) : null,
      ttfbMs: typeof input.ttfbMs === 'number' && Number.isFinite(input.ttfbMs) ? Math.round(input.ttfbMs) : null,
      isBot: Boolean(input.isBot),
      botName: input.botName || '',
      httpStatus: Number(input.httpStatus || 200),
      responseMs: Number(input.responseMs || 12),
      createdAt: new Date().toISOString(),
    };
    if (input.userAgent && ev.isBot) {
      (ev as SiteTelemetryEventRecord & { userAgent?: string }).userAgent = input.userAgent;
    }

    // If a dwell_update or page_exit event updates duration/scroll on the same session + path recently,
    // also update the latest pageview record for that session+path so page duration metrics stay exact.
    if (ev.eventType === 'page_dwell' || ev.eventType === 'page_exit') {
      const existingPv = mem.analyticsEvents.find(
        (item) =>
          !item.isBot &&
          item.sessionId === ev.sessionId &&
          item.path === ev.path &&
          item.eventType === 'pageview',
      );
      if (existingPv) {
        existingPv.durationSec = Math.max(existingPv.durationSec, ev.durationSec);
        existingPv.scrollDepth = Math.max(existingPv.scrollDepth, ev.scrollDepth);
        if (ev.lcpMs && !existingPv.lcpMs) existingPv.lcpMs = ev.lcpMs;
        if (ev.inpMs && !existingPv.inpMs) existingPv.inpMs = ev.inpMs;
        if (ev.clsScore !== null && existingPv.clsScore === null) existingPv.clsScore = ev.clsScore;
        if (ev.ttfbMs && !existingPv.ttfbMs) existingPv.ttfbMs = ev.ttfbMs;
        return existingPv;
      }
    }

    mem.analyticsEvents.unshift(ev);
    if (mem.analyticsEvents.length > 500) mem.analyticsEvents.length = 500;

    // Disable automatic DB inserts into site_analytics_events by default to protect 500MB Supabase Nano disk & IO budget.
    const isLocalHostIp =
      !ev.ipAddress ||
      ev.ipAddress === '127.0.0.1' ||
      ev.ipAddress === '::1' ||
      ev.ipAddress === '::ffff:127.0.0.1' ||
      ev.ipAddress.startsWith('127.');
    if (process.env.ENABLE_DB_ANALYTICS === 'true' && !(ev.isBot && isLocalHostIp)) {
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
    }
    return ev;
  },

  async _loadAllTelemetryEvents(): Promise<SiteTelemetryEventRecord[]> {
    if (mem.analyticsEvents.length > 0) return mem.analyticsEvents;
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('site_analytics_events')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500);
      if (!error && data && data.length > 0) {
        const mapped: SiteTelemetryEventRecord[] = data.map((r: any) => ({
          id: r.id,
          sessionId: r.session_id || 'anon',
          visitorId: r.session_id || 'anon',
          eventType: 'pageview',
          path: r.path || '/',
          countryCode: (r.country_code || 'XX').toUpperCase(),
          countryName: resolveCountryName(r.country_code || 'XX'),
          region: 'Non renseigné',
          city: r.city || 'Non localisé',
          district: 'Non fourni par le FAI',
          connectionType: 'Inconnu',
          browser: 'Inconnu',
          os: 'Inconnu',
          deviceType: 'desktop',
          referrer: 'Direct',
          targetAudience: 'Non qualifié',
          ageRange: 'Non renseigné',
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
        mem.analyticsEvents = mapped;
      }
    }
    return mem.analyticsEvents;
  },

  async getBehaviorSummary(): Promise<SiteBehaviorSummary> {
    const events = await this._loadAllTelemetryEvents();
    const humanEvents = events.filter((e) => !e.isBot);
    const botEvents = events.filter((e) => e.isBot);
    const uniqueSessions = new Set(humanEvents.map((e) => e.sessionId)).size;
    const pageviews = humanEvents.filter((e) => e.eventType === 'pageview');
    const pvList = pageviews.length > 0 ? pageviews : humanEvents;
    const avgDurationSec = pvList.length
      ? Math.round(pvList.reduce((acc, e) => acc + (e.durationSec || 0), 0) / pvList.length)
      : 0;

    const cityMap = new Map<string, number>();
    const svcMap = new Map<string, number>();
    const pathMap = new Map<string, number>();
    for (const e of pvList) {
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

    const recentBotLogs: BotCrawlLogItem[] = botEvents.slice(0, 25).map((b) => ({
      id: b.id,
      botName: b.botName || 'Crawler',
      path: b.path,
      httpStatus: b.httpStatus,
      responseMs: b.responseMs,
      ipAddress: b.ipAddress,
      userAgent: (b as SiteTelemetryEventRecord & { userAgent?: string }).userAgent,
      createdAt: b.createdAt,
    }));

    return {
      sessions7d: uniqueSessions,
      pageviews7d: pvList.length,
      avgDurationSec,
      cities: [...cityMap.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([label, count]) => ({ label, count })),
      services: [...svcMap.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([label, count]) => ({
          label,
          count,
          sharePercent: pvList.length ? Math.round((count / pvList.length) * 100) : 0,
        })),
      paths: [...pathMap.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([flow, count]) => ({ flow, count })),
      botsSummary: [...botCountMap.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([botName, hits]) => ({ botName, hits })),
      recentBotLogs,
    };
  },

  async getGenuisAnalyticsReport(
    periodWindow: AnalyticsPeriodWindow = '7d',
    countryFilter = 'ALL',
    startDate?: string,
    endDate?: string,
  ): Promise<GenuisAnalyticsReport> {
    const allEvents = await this._loadAllTelemetryEvents();
    const nowMs = Date.now();
    const nowDate = new Date(nowMs);
    const startOfTodayMs = new Date(
      nowDate.getFullYear(),
      nowDate.getMonth(),
      nowDate.getDate(),
      0,
      0,
      0,
      0,
    ).getTime();

    let cutoffMs = 0;
    let endCutoffMs = nowMs;
    if (periodWindow === '1h') {
      cutoffMs = nowMs - 3600_000;
    } else if (periodWindow === '01d') {
      cutoffMs = startOfTodayMs;
    } else if (periodWindow === '24h') {
      cutoffMs = nowMs - 24 * 3600_000;
    } else if (periodWindow === '7d') {
      cutoffMs = nowMs - 7 * 24 * 3600_000;
    } else if (periodWindow === '30d') {
      cutoffMs = nowMs - 30 * 24 * 3600_000;
    } else if (periodWindow === '90d') {
      cutoffMs = nowMs - 90 * 24 * 3600_000;
    } else if (periodWindow === '1y') {
      cutoffMs = nowMs - 365 * 24 * 3600_000;
    } else if (periodWindow === 'custom') {
      const parsedStart = startDate ? Date.parse(`${startDate}T00:00:00`) : NaN;
      const parsedEnd = endDate ? Date.parse(`${endDate}T23:59:59.999`) : NaN;
      cutoffMs = Number.isFinite(parsedStart) ? parsedStart : nowMs - 7 * 24 * 3600_000;
      endCutoffMs = Number.isFinite(parsedEnd) ? parsedEnd : nowMs;
      if (endCutoffMs < cutoffMs) {
        const tmp = cutoffMs;
        cutoffMs = endCutoffMs;
        endCutoffMs = tmp;
      }
    }

    const cleanCountryFilter = (countryFilter || 'ALL').toUpperCase();

    const humanEvents = allEvents.filter((e) => {
      if (e.isBot) return false;
      const ts = new Date(e.createdAt).getTime();
      if (cutoffMs > 0 && ts < cutoffMs) return false;
      if (periodWindow === 'custom' && ts > endCutoffMs) return false;
      if (cleanCountryFilter !== 'ALL' && e.countryCode !== cleanCountryFilter) return false;
      return true;
    });

    let previousTotals: GenuisAnalyticsReport['previousTotals'] = undefined;
    if (periodWindow !== 'all' && cutoffMs > 0) {
      const spanMs = Math.max(3600_000, endCutoffMs - cutoffMs);
      const prevStartMs = cutoffMs - spanMs;
      const prevEndMs = cutoffMs;
      const prevEvents = allEvents.filter((e) => {
        if (e.isBot) return false;
        const ts = new Date(e.createdAt).getTime();
        if (ts < prevStartMs || ts >= prevEndMs) return false;
        if (cleanCountryFilter !== 'ALL' && e.countryCode !== cleanCountryFilter) return false;
        return true;
      });
      const prevImps = prevEvents.filter((e) => e.eventType === 'impression').length;
      const prevSessions = new Set(prevEvents.map((e) => e.sessionId)).size;
      const prevVisitors = new Set(prevEvents.map((e) => e.visitorId || e.sessionId)).size;
      const prevPvs = prevEvents.filter((e) => e.eventType === 'pageview').length;
      const prevActs = prevEvents.filter((e) => e.eventType !== 'pageview' && e.eventType !== 'impression').length;
      const prevConvs = prevEvents.filter(
        (e) =>
          Boolean(e.goalName) ||
          ['signup_completed', 'checkout_initiated', 'contact_submitted', 'plan_selected'].includes(
            e.eventType,
          ),
      ).length;
      previousTotals = {
        impressions: prevImps,
        visits: prevSessions,
        uniqueVisitors: prevVisitors,
        pageviews: prevPvs,
        actions: prevActs,
        conversions: prevConvs,
      };
    }

    const pageviewEvents = humanEvents.filter((e) => e.eventType === 'pageview');
    const actionEvents = humanEvents.filter((e) => e.eventType !== 'pageview');
    const conversionEvents = humanEvents.filter(
      (e) =>
        Boolean(e.goalName) ||
        ['signup_completed', 'checkout_initiated', 'contact_submitted', 'plan_selected'].includes(
          e.eventType,
        ),
    );

    const uniqueVisitorSet = new Set(humanEvents.map((e) => e.visitorId || e.sessionId));
    const uniqueSessionSet = new Set(humanEvents.map((e) => e.sessionId));

    // Bounce rate: sessions with only 1 pageview and < 10s duration and no conversion
    const sessionPageCount = new Map<string, { pvs: number; maxDur: number; converted: boolean }>();
    for (const ev of humanEvents) {
      const st = sessionPageCount.get(ev.sessionId) || { pvs: 0, maxDur: 0, converted: false };
      if (ev.eventType === 'pageview') st.pvs += 1;
      st.maxDur = Math.max(st.maxDur, ev.durationSec || 0);
      if (ev.goalName || ev.eventType !== 'pageview') st.converted = true;
      sessionPageCount.set(ev.sessionId, st);
    }
    const bouncedSessions = [...sessionPageCount.values()].filter(
      (s) => s.pvs <= 1 && s.maxDur < 10 && !s.converted,
    ).length;

    const avgDurationSec = pageviewEvents.length
      ? Math.round(pageviewEvents.reduce((acc, e) => acc + (e.durationSec || 0), 0) / pageviewEvents.length)
      : 0;
    const avgScrollDepth = pageviewEvents.length
      ? Math.round(pageviewEvents.reduce((acc, e) => acc + (e.scrollDepth || 0), 0) / pageviewEvents.length)
      : 0;

    // Countries map aggregation
    const countryAgg = new Map<
      string,
      {
        countryName: string;
        visits: number;
        visitors: Set<string>;
        durationSum: number;
        pvCount: number;
        conversions: number;
      }
    >();
    const geoHierarchyMap = new Map<
      string,
      {
        countryCode: string;
        countryName: string;
        region: string;
        city: string;
        district: string;
        visits: number;
        visitors: Set<string>;
        actions: number;
        conversions: number;
        durationSum: number;
        pvCount: number;
      }
    >();

    for (const ev of humanEvents) {
      const cCode = ev.countryCode || 'XX';
      const cName = resolveCountryName(cCode, ev.countryName);
      const cObj = countryAgg.get(cCode) || {
        countryName: cName,
        visits: 0,
        visitors: new Set<string>(),
        durationSum: 0,
        pvCount: 0,
        conversions: 0,
      };
      if (ev.eventType === 'pageview') {
        cObj.visits += 1;
        cObj.durationSum += ev.durationSec || 0;
        cObj.pvCount += 1;
      }
      cObj.visitors.add(ev.visitorId || ev.sessionId);
      if (ev.goalName) cObj.conversions += 1;
      countryAgg.set(cCode, cObj);

      const gKey = `${cCode}|${ev.region || 'Non renseigné'}|${ev.city || 'Non localisé'}|${ev.district || 'Non fourni par le FAI'}`;
      const gObj = geoHierarchyMap.get(gKey) || {
        countryCode: cCode,
        countryName: cName,
        region: ev.region || 'Non renseigné',
        city: ev.city || 'Non localisé',
        district: ev.district || 'Non fourni par le FAI',
        visits: 0,
        visitors: new Set<string>(),
        actions: 0,
        conversions: 0,
        durationSum: 0,
        pvCount: 0,
      };
      if (ev.eventType === 'pageview') {
        gObj.visits += 1;
        gObj.durationSum += ev.durationSec || 0;
        gObj.pvCount += 1;
      } else {
        gObj.actions += 1;
      }
      if (ev.goalName) gObj.conversions += 1;
      gObj.visitors.add(ev.visitorId || ev.sessionId);
      geoHierarchyMap.set(gKey, gObj);
    }

    const totalVisitsForShare = pageviewEvents.length || humanEvents.length || 1;
    const countriesMap = [...countryAgg.entries()]
      .map(([countryCode, c]) => ({
        countryCode,
        countryName: c.countryName,
        visits: c.visits || c.visitors.size,
        uniqueVisitors: c.visitors.size,
        avgDurationSec: c.pvCount > 0 ? Math.round(c.durationSum / c.pvCount) : 0,
        conversions: c.conversions,
        sharePercent: Math.round(((c.visits || c.visitors.size) / totalVisitsForShare) * 100),
      }))
      .sort((a, b) => b.visits - a.visits);

    const geoHierarchy: SiteGeoStat[] = [...geoHierarchyMap.values()]
      .map((gObj) => ({
        countryCode: gObj.countryCode,
        countryName: gObj.countryName,
        region: gObj.region,
        city: gObj.city,
        district: gObj.district,
        visits: gObj.visits || gObj.visitors.size,
        uniqueVisitors: gObj.visitors.size,
        actions: gObj.actions,
        conversions: gObj.conversions,
        avgDurationSec: gObj.pvCount > 0 ? Math.round(gObj.durationSum / gObj.pvCount) : 0,
      }))
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 40);

    // Pages breakdown with exact time spent per page
    const pageMap = new Map<
      string,
      {
        pageviews: number;
        visitors: Set<string>;
        totalDurationSec: number;
        scrollSum: number;
        entrances: number;
        exits: number;
        actions: number;
      }
    >();
    for (const ev of humanEvents) {
      const p = ev.path || '/';
      const st = pageMap.get(p) || {
        pageviews: 0,
        visitors: new Set<string>(),
        totalDurationSec: 0,
        scrollSum: 0,
        entrances: 0,
        exits: 0,
        actions: 0,
      };
      st.visitors.add(ev.visitorId || ev.sessionId);
      if (ev.eventType === 'pageview') {
        st.pageviews += 1;
        st.totalDurationSec += ev.durationSec || 0;
        st.scrollSum += ev.scrollDepth || 0;
        if (!ev.prevPath || ev.prevPath === ev.path) st.entrances += 1;
      } else {
        st.actions += 1;
        if (ev.eventType === 'page_exit') st.exits += 1;
      }
      pageMap.set(p, st);
    }

    const pagesBreakdown: SitePageStat[] = [...pageMap.entries()]
      .map(([p, st]) => ({
        path: p,
        pageviews: st.pageviews,
        uniqueVisitors: st.visitors.size,
        avgDurationSec: st.pageviews > 0 ? Math.round(st.totalDurationSec / st.pageviews) : 0,
        totalDurationSec: st.totalDurationSec,
        avgScrollDepth: st.pageviews > 0 ? Math.round(st.scrollSum / st.pageviews) : 0,
        entrances: st.entrances,
        exits: st.exits,
        exitRatePct: st.pageviews > 0 ? Math.min(100, Math.round((st.exits / st.pageviews) * 100)) : 0,
        actions: st.actions,
      }))
      .sort((a, b) => b.pageviews - a.pageviews)
      .slice(0, 40);

    // Tracked Actions breakdown
    const actionAgg = new Map<string, { eventType: string; actionLabel: string; count: number; lastSeenAt: string }>();
    for (const ev of actionEvents) {
      const key = `${ev.eventType}::${ev.actionLabel || ev.goalName || ev.path}`;
      const existing = actionAgg.get(key) || {
        eventType: ev.eventType,
        actionLabel: ev.actionLabel || ev.goalName || ev.eventType,
        count: 0,
        lastSeenAt: ev.createdAt,
      };
      existing.count += 1;
      if (ev.createdAt > existing.lastSeenAt) existing.lastSeenAt = ev.createdAt;
      actionAgg.set(key, existing);
    }
    const actionsBreakdown = [...actionAgg.values()].sort((a, b) => b.count - a.count).slice(0, 30);

    // Helper for share distributions (deduplicated per session where appropriate, or per pageview)
    const countDistribution = (extract: (ev: SiteTelemetryEventRecord) => string) => {
      const m = new Map<string, number>();
      const base = pageviewEvents.length > 0 ? pageviewEvents : humanEvents;
      for (const ev of base) {
        const val = extract(ev) || 'Non renseigné';
        m.set(val, (m.get(val) || 0) + 1);
      }
      const total = base.length || 1;
      return [...m.entries()]
        .map(([label, count]) => ({ label, count, sharePercent: Math.round((count / total) * 100) }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 12);
    };

    const connAgg = new Map<
      string,
      { count: number; dlSum: number; dlCount: number; rttSum: number; rttCount: number }
    >();
    for (const ev of pageviewEvents.length > 0 ? pageviewEvents : humanEvents) {
      const label = ev.connectionType || 'Inconnu';
      const cur = connAgg.get(label) || { count: 0, dlSum: 0, dlCount: 0, rttSum: 0, rttCount: 0 };
      cur.count += 1;
      if (typeof ev.downlinkMbps === 'number') {
        cur.dlSum += ev.downlinkMbps;
        cur.dlCount += 1;
      }
      if (typeof ev.rttMs === 'number') {
        cur.rttSum += ev.rttMs;
        cur.rttCount += 1;
      }
      connAgg.set(label, cur);
    }
    const connections = [...connAgg.entries()]
      .map(([label, cur]) => ({
        label,
        count: cur.count,
        avgDownlinkMbps: cur.dlCount > 0 ? Number((cur.dlSum / cur.dlCount).toFixed(1)) : null,
        avgRttMs: cur.rttCount > 0 ? Math.round(cur.rttSum / cur.rttCount) : null,
      }))
      .sort((a, b) => b.count - a.count);

    const campAgg = new Map<string, { source: string; medium: string; campaign: string; count: number }>();
    for (const ev of humanEvents) {
      if (!ev.utmSource && !ev.utmMedium && !ev.utmCampaign) continue;
      const src = ev.utmSource || 'direct';
      const med = ev.utmMedium || 'none';
      const cmp = ev.utmCampaign || '—';
      const k = `${src}|${med}|${cmp}`;
      const existing = campAgg.get(k) || { source: src, medium: med, campaign: cmp, count: 0 };
      existing.count += 1;
      campAgg.set(k, existing);
    }

    // Conversion goal funnel built from real recorded sessions (6 surgical stages)
    const funnelSessions = {
      visit: uniqueVisitorSet.size,
      intent: new Set(
        humanEvents
          .filter(
            (e) =>
              ['hero_cta_click', 'plan_selected', 'select_credit_pack', 'app_install_click'].includes(e.eventType) ||
              e.goalName === 'plan_intent',
          )
          .map((e) => e.visitorId || e.sessionId),
      ).size,
      signup: new Set(
        humanEvents
          .filter((e) => e.eventType === 'signup_completed')
          .map((e) => e.visitorId || e.sessionId),
      ).size,
      agentCreated: new Set(
        humanEvents
          .filter((e) => e.eventType === 'agent_created' || e.goalName === 'agent_created')
          .map((e) => e.visitorId || e.sessionId),
      ).size,
      checkoutStarted: new Set(
        humanEvents
          .filter(
            (e) =>
              ['checkout_initiated', 'payment_modal_opened', 'auth_opened', 'signup_started'].includes(e.eventType) ||
              e.goalName === 'checkout_started',
          )
          .map((e) => e.visitorId || e.sessionId),
      ).size,
      paymentConfirmed: new Set(
        humanEvents
          .filter(
            (e) =>
              ['payment_confirmed', 'plan_activated', 'contact_submitted'].includes(e.eventType) ||
              (e.goalName === 'conversion_completed' && e.eventType !== 'signup_completed' && e.eventType !== 'signin_completed'),
          )
          .map((e) => e.visitorId || e.sessionId),
      ).size,
    };
    const baseFunnel = funnelSessions.visit || 1;
    const funnel: SiteFunnelStep[] = [
      {
        id: 'step-visit',
        label: '1. Visiteur unique',
        goalName: 'session_start',
        count: funnelSessions.visit,
        conversionRatePct: funnelSessions.visit > 0 ? 100 : 0,
      },
      {
        id: 'step-intent',
        label: '2. Clic Offre / CTA',
        goalName: 'plan_intent',
        count: funnelSessions.intent,
        conversionRatePct: funnelSessions.visit > 0 ? Math.round((funnelSessions.intent / baseFunnel) * 100) : 0,
      },
      {
        id: 'step-signup',
        label: '3. Inscription réussie',
        goalName: 'signup_completed',
        count: funnelSessions.signup,
        conversionRatePct: funnelSessions.visit > 0 ? Math.round((funnelSessions.signup / baseFunnel) * 100) : 0,
      },
      {
        id: 'step-agent',
        label: '4. Premier Agent créé',
        goalName: 'agent_created',
        count: funnelSessions.agentCreated,
        conversionRatePct: funnelSessions.visit > 0 ? Math.round((funnelSessions.agentCreated / baseFunnel) * 100) : 0,
      },
      {
        id: 'step-checkout',
        label: '5. Commande / Paiement initié',
        goalName: 'checkout_started',
        count: funnelSessions.checkoutStarted,
        conversionRatePct: funnelSessions.visit > 0 ? Math.round((funnelSessions.checkoutStarted / baseFunnel) * 100) : 0,
      },
      {
        id: 'step-confirmed',
        label: '6. Paiement confirmé',
        goalName: 'payment_confirmed',
        count: funnelSessions.paymentConfirmed,
        conversionRatePct: funnelSessions.visit > 0 ? Math.round((funnelSessions.paymentConfirmed / baseFunnel) * 100) : 0,
      },
    ];

    // Time series buckets (5-min for 1h, hourly for 01d/24h, monthly for 90d/1y/all, daily otherwise)
    const bucketMap = new Map<string, SiteTimeBucket>();
    const useMonthlyBuckets =
      periodWindow === '90d' ||
      periodWindow === '1y' ||
      periodWindow === 'all' ||
      (periodWindow === 'custom' && endCutoffMs - cutoffMs > 45 * 24 * 3600_000);
    for (const ev of humanEvents) {
      const dt = new Date(ev.createdAt);
      const label =
        periodWindow === '1h'
          ? `${String(dt.getHours()).padStart(2, '0')}:${String(Math.floor(dt.getMinutes() / 5) * 5).padStart(2, '0')}`
          : periodWindow === '24h' || periodWindow === '01d'
            ? `${String(dt.getHours()).padStart(2, '0')}h`
            : useMonthlyBuckets
              ? dt.toISOString().slice(0, 7)
              : dt.toISOString().slice(5, 10);
      const b = bucketMap.get(label) || { label, visits: 0, pageviews: 0, actions: 0, conversions: 0 };
      if (ev.eventType === 'pageview') {
        b.visits += 1;
        b.pageviews += 1;
      } else if (ev.eventType !== 'impression') {
        b.actions += 1;
      }
      if (ev.goalName) b.conversions += 1;
      bucketMap.set(label, b);
    }
    const timeseries = [...bucketMap.values()].sort((a, b) => a.label.localeCompare(b.label));

    const impressionEvents = humanEvents.filter((e) => e.eventType === 'impression');
    const visitorSessionsMap = new Map<string, Set<string>>();
    for (const ev of humanEvents) {
      const vid = ev.visitorId || ev.sessionId;
      let s = visitorSessionsMap.get(vid);
      if (!s) {
        s = new Set<string>();
        visitorSessionsMap.set(vid, s);
      }
      s.add(ev.sessionId);
    }
    const returningVisitors = [...visitorSessionsMap.values()].filter((s) => s.size > 1).length;
    const newVisitors = Math.max(0, uniqueVisitorSet.size - returningVisitors);
    const engagedSessions = [...sessionPageCount.values()].filter(
      (s) => s.pvs >= 2 || s.maxDur >= 10 || s.converted,
    ).length;

    const impAgg = new Map<string, { targetKey: string; label: string; impressions: number; clicks: number }>();
    for (const ev of impressionEvents) {
      const targetKey = ev.serviceName || ev.path || 'unknown';
      const cur = impAgg.get(targetKey) || {
        targetKey,
        label: ev.actionLabel || targetKey,
        impressions: 0,
        clicks: 0,
      };
      cur.impressions += 1;
      impAgg.set(targetKey, cur);
    }
    for (const ev of actionEvents) {
      if (ev.eventType === 'impression') continue;
      const targetKey = ev.serviceName || ev.path || 'unknown';
      const cur = impAgg.get(targetKey);
      if (cur) cur.clicks += 1;
    }
    const impressionsBreakdown = [...impAgg.values()]
      .map((item) => ({
        ...item,
        ctrPct: item.impressions > 0 ? Math.round((item.clicks / item.impressions) * 100) : 0,
      }))
      .sort((a, b) => b.impressions - a.impressions)
      .slice(0, 20);

    const goalAgg = new Map<string, { goalName: string; label: string; completions: number; visitors: Set<string> }>();
    for (const ev of conversionEvents) {
      const gName = ev.goalName || ev.eventType;
      const cur = goalAgg.get(gName) || {
        goalName: gName,
        label: ev.actionLabel || gName,
        completions: 0,
        visitors: new Set<string>(),
      };
      cur.completions += 1;
      cur.visitors.add(ev.visitorId || ev.sessionId);
      goalAgg.set(gName, cur);
    }
    const goalsBreakdown = [...goalAgg.values()]
      .map((g) => ({
        goalName: g.goalName,
        label: g.label,
        completions: g.completions,
        uniqueVisitors: g.visitors.size,
        conversionRatePct: uniqueVisitorSet.size > 0 ? Math.round((g.visitors.size / uniqueVisitorSet.size) * 100) : 0,
      }))
      .sort((a, b) => b.completions - a.completions);

    const flowMap = new Map<string, number>();
    for (const ev of pageviewEvents) {
      if (ev.prevPath && ev.prevPath !== ev.path) {
        const flow = `${ev.prevPath} → ${ev.path}`;
        flowMap.set(flow, (flowMap.get(flow) || 0) + 1);
      }
    }
    const navigationFlows = [...flowMap.entries()]
      .map(([flow, count]) => ({ flow, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 15);

    const totalVisitorsCount = uniqueVisitorSet.size;
    const visitorLoyalty = [
      {
        label: 'Nouveaux visiteurs',
        count: newVisitors,
        sharePercent: totalVisitorsCount > 0 ? Math.round((newVisitors / totalVisitorsCount) * 100) : 0,
      },
      {
        label: 'Visiteurs récurrents',
        count: returningVisitors,
        sharePercent: totalVisitorsCount > 0 ? Math.round((returningVisitors / totalVisitorsCount) * 100) : 0,
      },
    ];

    return {
      periodWindow,
      ...(periodWindow === 'custom' && startDate ? { startDate } : {}),
      ...(periodWindow === 'custom' && endDate ? { endDate } : {}),
      countryFilter: cleanCountryFilter,
      totals: {
        impressions: impressionEvents.length,
        visits: uniqueSessionSet.size,
        totalVisitors: totalVisitorsCount,
        uniqueVisitors: totalVisitorsCount,
        newVisitors,
        returningVisitors,
        returningRatePct: totalVisitorsCount > 0 ? Math.round((returningVisitors / totalVisitorsCount) * 100) : 0,
        sessions: uniqueSessionSet.size,
        engagedSessions,
        engagementRatePct: uniqueSessionSet.size > 0 ? Math.round((engagedSessions / uniqueSessionSet.size) * 100) : 0,
        pageviews: pageviewEvents.length,
        actions: actionEvents.filter((e) => e.eventType !== 'impression').length,
        conversions: conversionEvents.length,
        conversionRatePct: uniqueSessionSet.size
          ? Math.round((new Set(conversionEvents.map((e) => e.sessionId)).size / uniqueSessionSet.size) * 100)
          : 0,
        avgDurationSec,
        avgScrollDepth,
        bounceRatePct: uniqueSessionSet.size ? Math.round((bouncedSessions / uniqueSessionSet.size) * 100) : 0,
      },
      previousTotals,
      countriesMap,
      geoHierarchy,
      pagesBreakdown,
      impressionsBreakdown,
      actionsBreakdown,
      goalsBreakdown,
      navigationFlows,
      visitorLoyalty,
      browsers: countDistribution((e) => e.browser || 'Inconnu'),
      operatingSystems: countDistribution((e) => e.os || 'Inconnu'),
      devices: countDistribution((e) => e.deviceType || 'desktop'),
      connections,
      referrers: countDistribution((e) => e.referrer || 'Direct'),
      campaigns: [...campAgg.values()].sort((a, b) => b.count - a.count).slice(0, 20),
      targets: countDistribution((e) => e.targetAudience || 'Non qualifié'),
      ageRanges: countDistribution((e) => e.ageRange || 'Non renseigné'),
      funnel,
      timeseries,
      recentVisits: humanEvents.slice(0, 80),
    };
  },

  async resetRumTelemetry(): Promise<{ clearedCount: number }> {
    let clearedCount = 0;
    for (const ev of mem.analyticsEvents) {
      if (
        ev.lcpMs !== null && ev.lcpMs !== undefined ||
        ev.inpMs !== null && ev.inpMs !== undefined ||
        ev.clsScore !== null && ev.clsScore !== undefined ||
        ev.ttfbMs !== null && ev.ttfbMs !== undefined
      ) {
        ev.lcpMs = null;
        ev.inpMs = null;
        ev.clsScore = null;
        ev.ttfbMs = null;
        clearedCount += 1;
      }
    }
    return { clearedCount };
  },

  async getGenuisSearchConsoleReport(): Promise<GenuisSearchConsoleReport> {
    const allEvents = await this._loadAllTelemetryEvents();
    const humanEvents = allEvents.filter((e) => !e.isBot);
    const botEvents = allEvents.filter((e) => e.isBot);

    // Official Google CrUX alignment: only evaluate public indexable SEO routes over recent 28-day window using p75
    const cutoff28dMs = Date.now() - 28 * 86_400_000;
    const isPublicSeoRoute = (p?: string) => {
      const clean = (p || '/').trim() || '/';
      return !clean.startsWith('/app') && !clean.startsWith('/auth') && !clean.startsWith('/api');
    };
    const publicRumEvents = humanEvents.filter((e) => {
      if (!isPublicSeoRoute(e.path)) return false;
      const ts = new Date(e.createdAt).getTime();
      return !Number.isFinite(ts) || ts >= cutoff28dMs;
    });

    const lcpList = publicRumEvents.map((e) => e.lcpMs).filter((v): v is number => typeof v === 'number' && v > 0);
    const inpList = publicRumEvents.map((e) => e.inpMs).filter((v): v is number => typeof v === 'number' && v >= 0);
    const clsList = publicRumEvents.map((e) => e.clsScore).filter((v): v is number => typeof v === 'number' && v >= 0);
    const ttfbList = publicRumEvents.map((e) => e.ttfbMs).filter((v): v is number => typeof v === 'number' && v > 0);

    const p75OrNull = (arr: number[], decimals = 0): number | null => {
      if (arr.length === 0) return null;
      const sorted = [...arr].sort((a, b) => a - b);
      const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * 0.75) - 1));
      const val = sorted[idx];
      return decimals > 0 ? Number(val.toFixed(decimals)) : Math.round(val);
    };

    // Bot stats
    const byBotMap = new Map<string, { hits: number; lastSeenAt: string; msSum: number }>();
    let errBotCount = 0;
    let totalBotMs = 0;
    for (const b of botEvents) {
      const name = b.botName || 'Crawler';
      const cur = byBotMap.get(name) || { hits: 0, lastSeenAt: b.createdAt, msSum: 0 };
      cur.hits += 1;
      cur.msSum += b.responseMs || 0;
      if (b.createdAt > cur.lastSeenAt) cur.lastSeenAt = b.createdAt;
      byBotMap.set(name, cur);
      if (b.httpStatus >= 400) errBotCount += 1;
      totalBotMs += b.responseMs || 0;
    }

    // URL Coverage across public routes + local SEO pages + observed visits
    const [settings, localPages] = await Promise.all([this.getAdminSettings(), this.listLocalPages(true)]);
    const coverageMap = new Map<
      string,
      {
        source: 'core' | 'local_seo' | 'legal' | 'observed';
        humanViews: number;
        botHits: number;
        lastHttpStatus: number | null;
        lcpSum: number;
        lcpCount: number;
        inpSum: number;
        inpCount: number;
        clsSum: number;
        clsCount: number;
        ttfbSum: number;
        ttfbCount: number;
        lastSeenAt: string | null;
      }
    >();
    const registerUrl = (p: string, source: 'core' | 'local_seo' | 'legal' | 'observed') => {
      if (!coverageMap.has(p)) {
        coverageMap.set(p, {
          source,
          humanViews: 0,
          botHits: 0,
          lastHttpStatus: null,
          lcpSum: 0,
          lcpCount: 0,
          inpSum: 0,
          inpCount: 0,
          clsSum: 0,
          clsCount: 0,
          ttfbSum: 0,
          ttfbCount: 0,
          lastSeenAt: null,
        });
      }
    };
    registerUrl('/', 'core');
    registerUrl('/robots.txt', 'core');
    registerUrl('/sitemap.xml', 'core');
    for (const extra of settings.seoConfig.sitemapExtraPaths || []) {
      const p = extra.startsWith('/') ? extra : `/${extra}`;
      registerUrl(p, 'legal');
    }
    for (const lp of localPages) {
      registerUrl(`/secteur/${lp.countryCode.toLowerCase()}/${lp.slug}`, 'local_seo');
    }

    for (const ev of allEvents) {
      const p = ev.path || '/';
      registerUrl(p, 'observed');
      const cur = coverageMap.get(p)!;
      if (ev.isBot) cur.botHits += 1;
      else if (ev.eventType === 'pageview') cur.humanViews += 1;
      if (!cur.lastSeenAt || ev.createdAt >= cur.lastSeenAt) {
        cur.lastSeenAt = ev.createdAt;
        cur.lastHttpStatus = ev.httpStatus;
      }
      if (typeof ev.lcpMs === 'number' && ev.lcpMs > 0) {
        cur.lcpSum += ev.lcpMs;
        cur.lcpCount += 1;
      }
      if (typeof ev.inpMs === 'number' && ev.inpMs >= 0) {
        cur.inpSum += ev.inpMs;
        cur.inpCount += 1;
      }
      if (typeof ev.clsScore === 'number' && ev.clsScore >= 0) {
        cur.clsSum += ev.clsScore;
        cur.clsCount += 1;
      }
      if (typeof ev.ttfbMs === 'number' && ev.ttfbMs > 0) {
        cur.ttfbSum += ev.ttfbMs;
        cur.ttfbCount += 1;
      }
    }

    const urlCoverage = [...coverageMap.entries()].map(([p, cur]) => {
      const status: 'indexed_ready' | 'crawled' | 'error_404' | 'pending' =
        cur.lastHttpStatus && cur.lastHttpStatus >= 400
          ? 'error_404'
          : cur.botHits > 0
            ? 'crawled'
            : cur.humanViews > 0
              ? 'indexed_ready'
              : 'pending';
      return {
        path: p,
        source: cur.source,
        status,
        humanViews: cur.humanViews,
        botHits: cur.botHits,
        lastHttpStatus: cur.lastHttpStatus,
        avgLcpMs: cur.lcpCount > 0 ? Math.round(cur.lcpSum / cur.lcpCount) : null,
        avgInpMs: cur.inpCount > 0 ? Math.round(cur.inpSum / cur.inpCount) : null,
        avgClsScore: cur.clsCount > 0 ? Number((cur.clsSum / cur.clsCount).toFixed(3)) : null,
        avgTtfbMs: cur.ttfbCount > 0 ? Math.round(cur.ttfbSum / cur.ttfbCount) : null,
        lastSeenAt: cur.lastSeenAt,
      };
    });

    // Entry queries from real utmTerm or search engine query params
    const queryMap = new Map<
      string,
      { query: string; source: string; visits: number; durSum: number; conversions: number }
    >();
    for (const ev of humanEvents) {
      const q = ev.utmTerm?.trim();
      if (!q) continue;
      const src = ev.utmSource || ev.referrer || 'Recherche';
      const k = `${q.toLowerCase()}|${src}`;
      const cur = queryMap.get(k) || { query: q, source: src, visits: 0, durSum: 0, conversions: 0 };
      cur.visits += 1;
      cur.durSum += ev.durationSec || 0;
      if (ev.goalName) cur.conversions += 1;
      queryMap.set(k, cur);
    }

    return {
      rum: {
        sampleCount: Math.max(lcpList.length, inpList.length, clsList.length, ttfbList.length),
        avgLcpMs: p75OrNull(lcpList),
        avgInpMs: p75OrNull(inpList),
        avgClsScore: p75OrNull(clsList, 3),
        avgTtfbMs: p75OrNull(ttfbList),
      },
      crawlers: {
        totalBotHits: botEvents.length,
        uniqueBots: byBotMap.size,
        avgResponseMs: botEvents.length ? Math.round(totalBotMs / botEvents.length) : 0,
        error4xx5xxCount: errBotCount,
        byBot: [...byBotMap.entries()]
          .map(([botName, cur]) => ({
            botName,
            hits: cur.hits,
            lastSeenAt: cur.lastSeenAt,
            avgResponseMs: cur.hits ? Math.round(cur.msSum / cur.hits) : 0,
          }))
          .sort((a, b) => b.hits - a.hits),
        recentLogs: botEvents.slice(0, 40).map((b) => ({
          id: b.id,
          botName: b.botName || 'Crawler',
          path: b.path,
          httpStatus: b.httpStatus,
          responseMs: b.responseMs,
          ipAddress: b.ipAddress,
          userAgent: (b as SiteTelemetryEventRecord & { userAgent?: string }).userAgent,
          createdAt: b.createdAt,
        })),
      },
      urlCoverage,
      entryQueries: [...queryMap.values()]
        .map((q) => ({
          query: q.query,
          source: q.source,
          visits: q.visits,
          avgDurationSec: q.visits ? Math.round(q.durSum / q.visits) : 0,
          conversions: q.conversions,
        }))
        .sort((a, b) => b.visits - a.visits)
        .slice(0, 30),
      gscSnapshots: mem.gscSnapshots,
    };
  },

  // --- Audit Snapshots, Self-Healing & Google Trends ---
  async recordAutoHealEvents(events: SeoAutoHealEvent[]): Promise<void> {
    if (!events.length) return;
    mem.autoHealLogs.unshift(...events);
    if (mem.autoHealLogs.length > 100) mem.autoHealLogs.length = 100;
  },

  async listAutoHealEvents(): Promise<SeoAutoHealEvent[]> {
    return mem.autoHealLogs.slice(0, 50);
  },

  async saveTrendsReport(report: SeoTrendsReport): Promise<void> {
    mem.latestTrends = report;
  },

  async getLatestTrendsReport(): Promise<SeoTrendsReport | null> {
    return mem.latestTrends;
  },

  async saveAuditSnapshot(snapshot: SeoAuditSnapshot): Promise<void> {
    mem.auditSnapshots.unshift(snapshot);
    if (mem.auditSnapshots.length > 20) mem.auditSnapshots.length = 20;
    // Only persist SEO snapshots to Supabase when explicitly enabled to prevent unbounded JSON bloat.
    if (process.env.ENABLE_DB_SEO_SNAPSHOTS !== 'true') {
      return;
    }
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
      // Keep only the 10 most recent snapshots in DB.
      const { data: oldRows } = await admin
        .from('seo_audit_snapshots')
        .select('id')
        .order('created_at', { ascending: false })
        .range(10, 60);
      if (Array.isArray(oldRows) && oldRows.length > 0) {
        const idsToDelete = oldRows.map((r: any) => r.id).filter(Boolean);
        if (idsToDelete.length > 0) {
          await admin.from('seo_audit_snapshots').delete().in('id', idsToDelete);
        }
      }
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
        const memMatch = mem.auditSnapshots.find((s) => s.id === data.id) || mem.auditSnapshots[0];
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
          dynamicChecks: memMatch?.dynamicChecks,
          autoHealedEvents: memMatch?.autoHealedEvents,
          pageSpeed: memMatch?.pageSpeed,
          cruxField: memMatch?.cruxField,
          allGreenPass: memMatch?.allGreenPass,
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
  extraProSlugs: Array<{ slug: string; updatedAt?: string }> = [],
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const nowDate = new Date().toISOString().split('T')[0];
  const urls: { loc: string; priority: string; changefreq: string }[] = [
    { loc: `${cleanBase}/`, priority: '1.0', changefreq: 'daily' },
    { loc: `${cleanBase}/explorer`, priority: '0.8', changefreq: 'daily' },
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

  for (const pro of extraProSlugs) {
    if (pro.slug && /^[a-z0-9-]+$/.test(pro.slug)) {
      urls.push({
        loc: `${cleanBase}/pro/${pro.slug}`,
        priority: '0.75',
        changefreq: 'weekly',
      });
    }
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
  localPage?: SeoLocalPage | null,
): Record<string, unknown>[] {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const sameAs = Object.values(settings.socialLinks || {}).filter(
    (u) => typeof u === 'string' && u.startsWith('http'),
  );
  const org = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${cleanBase}/#organization`,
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
    ...(settings.logoUrl
      ? {
          logo:
            settings.logoUrl.startsWith('data:') && settings.logoUrl.length > 512
              ? `${cleanBase}/api/site/media/logo`
              : settings.logoUrl,
        }
      : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };

  const webApp = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    '@id': `${cleanBase}/#software`,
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
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'EUR',
      availability: 'https://schema.org/InStock',
    },
  };

  const result: Record<string, unknown>[] = [org, webApp];
  if (localPage) {
    result.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: settings.siteName, item: `${cleanBase}/` },
        {
          '@type': 'ListItem',
          position: 2,
          name: `${localPage.countryCode} · ${localPage.serviceFocus}`,
          item: `${cleanBase}/secteur/${localPage.countryCode.toLowerCase()}/${localPage.slug}`,
        },
      ],
    });
  }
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
