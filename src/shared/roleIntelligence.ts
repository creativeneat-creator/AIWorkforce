import type {
  AgentPlatformAccessGrant,
  AgentRecord,
  AgentRoleProfile,
  CmsProvider,
  CustomNeedField,
  JobPosition,
} from './types';

import {
  WORLD_CONTINENTS,
  WORLD_COUNTRIES,
  WORLD_COUNTRIES_BY_CONTINENT,
  findCountrySpec,
  type CountrySpec,
  type WorldContinent,
} from './worldCountries';

export {
  WORLD_CONTINENTS,
  WORLD_COUNTRIES,
  WORLD_COUNTRIES_BY_CONTINENT,
  findCountrySpec,
  type CountrySpec,
  type WorldContinent,
};

export type ConnectorCategory = 'social' | 'messaging' | 'website_app' | 'productivity';

export interface PlatformScopeOption {
  id: string;
  label: string;
  riskHint: 'A' | 'B' | 'C' | 'D';
}

export const PLATFORM_SCOPE_OPTIONS: PlatformScopeOption[] = [
  { id: 'read_comments', label: 'Lire commentaires / avis', riskHint: 'A' },
  { id: 'reply_comments', label: 'Répondre aux commentaires', riskHint: 'C' },
  { id: 'read_messages', label: 'Lire messages entrants', riskHint: 'A' },
  { id: 'reply_messages', label: 'Répondre aux messages clients', riskHint: 'C' },
  { id: 'create_draft', label: 'Créer des brouillons', riskHint: 'B' },
  { id: 'publish', label: 'Publier / Poster en direct', riskHint: 'C' },
  { id: 'analytics_read', label: 'Lire statistiques / audience', riskHint: 'A' },
  { id: 'full_site_read', label: 'Lecture complète site / app / dépôt', riskHint: 'A' },
  { id: 'full_site_write_staging', label: 'Édition & correctifs en staging', riskHint: 'C' },
  { id: 'full_site_deploy', label: 'Déploiement & gestion complète production', riskHint: 'D' },
];

export interface PlatformConnectorCatalogItem {
  provider: CmsProvider;
  category: ConnectorCategory;
  label: string;
  shortDesc: string;
  defaultUrlPlaceholder: string;
  usernameLabel: string;
  secretLabel: string;
  setupSteps: string[];
  availableScopes: string[];
}

export const CONNECTOR_CATEGORY_LABELS: Record<ConnectorCategory, string> = {
  social: 'Réseaux Sociaux',
  messaging: 'Messagerie & Clients',
  website_app: 'Sites Web, E-commerce & Apps Complètes',
  productivity: 'Bureautique & Connaissances',
};

export const PLATFORM_CONNECTORS_CATALOG: PlatformConnectorCatalogItem[] = [
  {
    provider: 'facebook',
    category: 'social',
    label: 'Facebook Pages & Meta Business',
    shortDesc: 'Publier sur votre Page, lire les commentaires, modérer et répondre aux messages.',
    defaultUrlPlaceholder: 'https://graph.facebook.com/v20.0/VOTRE_PAGE_ID',
    usernameLabel: 'ID Page Facebook ou nom de page',
    secretLabel: 'Page Access Token (Meta Graph API)',
    setupSteps: [
      'Ouvrez Meta for Developers > Votre Application > Graph API Explorer.',
      'Sélectionnez votre Page Facebook et accordez pages_manage_posts, pages_read_engagement, pages_manage_engagement.',
      'Copiez le Page Access Token longue durée ci-dessous avec l’URL Graph de votre Page.',
    ],
    availableScopes: ['read_comments', 'reply_comments', 'read_messages', 'reply_messages', 'create_draft', 'publish', 'analytics_read'],
  },
  {
    provider: 'instagram',
    category: 'social',
    label: 'Instagram Business (Graph API)',
    shortDesc: 'Programmer des carrousels/reels, lire les commentaires et suivre l’engagement.',
    defaultUrlPlaceholder: 'https://graph.facebook.com/v20.0/IG_USER_ID',
    usernameLabel: 'Handle @compte ou IG User ID',
    secretLabel: 'Instagram Graph Access Token',
    setupSteps: [
      'Reliez votre compte Instagram Professionnel à votre Page Facebook Business.',
      'Générez un token incluant instagram_basic, instagram_content_publish et instagram_manage_comments.',
      'Collez l’URL Graph de votre IG User ID et le jeton ci-dessous.',
    ],
    availableScopes: ['read_comments', 'reply_comments', 'create_draft', 'publish', 'analytics_read'],
  },
  {
    provider: 'linkedin',
    category: 'social',
    label: 'LinkedIn Pages & Profil',
    shortDesc: 'Diffuser des analyses B2B, répondre aux commentaires et suivre la portée.',
    defaultUrlPlaceholder: 'https://api.linkedin.com/v2/organizations/VOTRE_ORG_ID',
    usernameLabel: 'URN Organisation ou Profil LinkedIn',
    secretLabel: 'Jeton OAuth2 Bearer LinkedIn',
    setupSteps: [
      'Créez une application sur LinkedIn Developers et associez-la à votre Page Entreprise.',
      'Activez les permissions w_organization_social et r_organization_social.',
      'Collez l’endpoint API et votre jeton OAuth2 ci-dessous.',
    ],
    availableScopes: ['read_comments', 'reply_comments', 'create_draft', 'publish', 'analytics_read'],
  },
  {
    provider: 'x_twitter',
    category: 'social',
    label: 'X (Twitter) API v2',
    shortDesc: 'Publier des threads, surveiller les mentions et répondre à la communauté.',
    defaultUrlPlaceholder: 'https://api.twitter.com/2/users/me',
    usernameLabel: 'Handle @compte X',
    secretLabel: 'Bearer / OAuth2 Token X API v2',
    setupSteps: [
      'Accédez à developer.x.com et sélectionnez votre projet.',
      'Activez les droits Read and Write et générez un Access Token / Bearer.',
      'Enregistrez l’URL endpoint et le jeton ci-dessous.',
    ],
    availableScopes: ['read_comments', 'reply_comments', 'create_draft', 'publish', 'analytics_read'],
  },
  {
    provider: 'tiktok',
    category: 'social',
    label: 'TikTok Business / Content API',
    shortDesc: 'Préparer les publications vidéo, analyser les commentaires et tendances.',
    defaultUrlPlaceholder: 'https://open.tiktokapis.com/v2/user/info/',
    usernameLabel: 'Compte @tiktok',
    secretLabel: 'TikTok Access Token',
    setupSteps: [
      'Dans TikTok for Developers, activez Content Posting API et Comment Management.',
      'Autorisez votre compte créateur ou entreprise via OAuth.',
      'Collez votre jeton d’accès et l’identifiant du compte.',
    ],
    availableScopes: ['read_comments', 'reply_comments', 'create_draft', 'publish', 'analytics_read'],
  },
  {
    provider: 'youtube',
    category: 'social',
    label: 'YouTube Studio & Data API',
    shortDesc: 'Gérer titres/descriptions, lire et répondre aux commentaires vidéo.',
    defaultUrlPlaceholder: 'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',
    usernameLabel: 'ID Chaîne YouTube',
    secretLabel: 'Jeton OAuth Google YouTube API',
    setupSteps: [
      'Activez YouTube Data API v3 dans votre console Cloud.',
      'Générez un jeton OAuth avec le scope youtube.force-ssl.',
      'Collez l’URL de la chaîne et votre jeton ci-dessous.',
    ],
    availableScopes: ['read_comments', 'reply_comments', 'create_draft', 'publish', 'analytics_read'],
  },
  {
    provider: 'whatsapp',
    category: 'messaging',
    label: 'WhatsApp Business Cloud API',
    shortDesc: 'Lire les messages entrants, assister le SAV/commercial et envoyer des réponses validées.',
    defaultUrlPlaceholder: 'https://graph.facebook.com/v20.0/PHONE_NUMBER_ID/messages',
    usernameLabel: 'Phone Number ID / Numéro WhatsApp Business',
    secretLabel: 'Jeton Permanent WhatsApp Cloud API',
    setupSteps: [
      'Dans Meta Business Suite > WhatsApp Manager, récupérez votre Phone Number ID.',
      'Créez un Utilisateur Système avec permission whatsapp_business_messaging et whatsapp_business_management.',
      'Collez l’URL Cloud API et le jeton permanent ci-dessous.',
    ],
    availableScopes: ['read_messages', 'reply_messages', 'create_draft', 'publish'],
  },
  {
    provider: 'telegram',
    category: 'messaging',
    label: 'Telegram Bot / Canal',
    shortDesc: 'Animer un canal ou groupe support client et répondre aux messages.',
    defaultUrlPlaceholder: 'https://api.telegram.org/botVOTRE_TOKEN/getMe',
    usernameLabel: 'Nom du Bot / @Canal',
    secretLabel: 'Telegram Bot Token',
    setupSteps: [
      'Créez ou récupérez votre bot via @BotFather sur Telegram.',
      'Ajoutez le bot comme administrateur sur votre canal ou groupe si nécessaire.',
      'Saisissez l’URL API HTTPS et le jeton du bot.',
    ],
    availableScopes: ['read_messages', 'reply_messages', 'publish'],
  },
  {
    provider: 'email_smtp',
    category: 'messaging',
    label: 'Messagerie Email / Webhook Brevo / Resend',
    shortDesc: 'Préparer les réponses emails, relances clients et newsletters.',
    defaultUrlPlaceholder: 'https://api.brevo.com/v3/account',
    usernameLabel: 'Adresse expéditeur professionnelle',
    secretLabel: 'Clé API Provider Email (Bearer)',
    setupSteps: [
      'Récupérez votre clé API dans Brevo, Resend, SendGrid ou votre passerelle HTTPS.',
      'Vérifiez votre domaine expéditeur (SPF/DKIM).',
      'Saisissez l’URL API du fournisseur et la clé ci-dessous.',
    ],
    availableScopes: ['read_messages', 'reply_messages', 'create_draft', 'publish'],
  },
  {
    provider: 'wordpress',
    category: 'website_app',
    label: 'WordPress (REST API v2)',
    shortDesc: 'Rédiger articles, optimiser balises SEO, gérer pages et médias.',
    defaultUrlPlaceholder: 'https://votre-site.com',
    usernameLabel: 'Identifiant utilisateur WordPress',
    secretLabel: 'Mot de passe d’application WordPress',
    setupSteps: [
      'Dans WordPress, ouvrez Utilisateurs > Profil.',
      'Descendez jusqu’à Mots de passe d’application, nommez-le « Studio Agents » et cliquez sur Ajouter.',
      'Collez l’URL HTTPS du site, l’identifiant et le mot de passe d’application.',
    ],
    availableScopes: ['create_draft', 'publish', 'full_site_read', 'full_site_write_staging'],
  },
  {
    provider: 'woocommerce',
    category: 'website_app',
    label: 'WooCommerce Boutique',
    shortDesc: 'Gérer fiches produits, descriptions SEO, stocks et commandes.',
    defaultUrlPlaceholder: 'https://votre-boutique.com/wp-json/wc/v3/system_status',
    usernameLabel: 'Consumer Key (ck_...)',
    secretLabel: 'Consumer Secret (cs_...)',
    setupSteps: [
      'Dans WooCommerce > Réglages > Avancé > API REST, créez une clé Lecture/Écriture.',
      'Copiez Consumer Key dans Identifiant et Consumer Secret dans Secret.',
      'Validez l’URL HTTPS de la boutique ci-dessous.',
    ],
    availableScopes: ['create_draft', 'publish', 'full_site_read', 'full_site_write_staging'],
  },
  {
    provider: 'shopify',
    category: 'website_app',
    label: 'Shopify Admin API',
    shortDesc: 'Piloter catalogue produits, collections, articles de blog et SEO e-commerce.',
    defaultUrlPlaceholder: 'https://votre-boutique.myshopify.com',
    usernameLabel: 'Nom boutique .myshopify.com',
    secretLabel: 'Admin API Access Token (shpat_...)',
    setupSteps: [
      'Dans Shopify Admin > Paramètres > Applis et canaux de vente > Développer des applis, créez une app.',
      'Activez write_products, read_orders, write_content selon les besoins du poste.',
      'Copiez le jeton shpat_... et l’URL de votre boutique.',
    ],
    availableScopes: ['create_draft', 'publish', 'full_site_read', 'full_site_write_staging'],
  },
  {
    provider: 'prestashop',
    category: 'website_app',
    label: 'PrestaShop Webservice API',
    shortDesc: 'Mettre à jour produits, catégories et contenus marchands.',
    defaultUrlPlaceholder: 'https://votre-boutique-prestashop.com/api',
    usernameLabel: 'Clé Webservice PrestaShop',
    secretLabel: 'Clé secrète / Jeton Webservice',
    setupSteps: [
      'Dans PrestaShop Back-Office > Paramètres avancés > Webservice, activez l’API.',
      'Générez une clé avec les droits GET/POST/PUT sur products et categories.',
      'Renseignez l’URL HTTPS /api et votre clé.',
    ],
    availableScopes: ['create_draft', 'publish', 'full_site_read', 'full_site_write_staging'],
  },
  {
    provider: 'webflow',
    category: 'website_app',
    label: 'Webflow CMS & Sites',
    shortDesc: 'Gérer collections CMS, pages SEO et mises à jour de contenu.',
    defaultUrlPlaceholder: 'https://api.webflow.com/v2/sites',
    usernameLabel: 'Site ID Webflow',
    secretLabel: 'Site API Token Webflow',
    setupSteps: [
      'Dans Webflow Project Settings > Apps & Integrations > API Access, générez un token v2.',
      'Accordez cms:read, cms:write et sites:read.',
      'Enregistrez le token et votre Site ID ci-dessous.',
    ],
    availableScopes: ['create_draft', 'publish', 'full_site_read', 'full_site_write_staging'],
  },
  {
    provider: 'ghost',
    category: 'website_app',
    label: 'Ghost CMS Admin',
    shortDesc: 'Publier des éditoriaux, newsletters et pages optimisées.',
    defaultUrlPlaceholder: 'https://votre-publication.ghost.io',
    usernameLabel: 'Identifiant intégration',
    secretLabel: 'Admin API Key Ghost',
    setupSteps: [
      'Dans Ghost Settings > Integrations > Add custom integration.',
      'Copiez l’Admin API Key et l’API URL.',
      'Enregistrez l’ensemble ci-dessous.',
    ],
    availableScopes: ['create_draft', 'publish', 'full_site_read'],
  },
  {
    provider: 'github_repo',
    category: 'website_app',
    label: 'Dépôt Code GitHub / GitLab (App complète)',
    shortDesc: 'Donner accès au code source pour audit, correctifs, PR et CI/CD.',
    defaultUrlPlaceholder: 'https://api.github.com/repos/ORGANISATION/PROJET',
    usernameLabel: 'Propriétaire/Dépôt (ex: monorg/monsite)',
    secretLabel: 'Fine-Grained Personal Access Token GitHub',
    setupSteps: [
      'Sur GitHub > Settings > Developer settings > Fine-grained tokens, créez un jeton ciblé sur votre dépôt.',
      'Accordez Contents (Read/Write) et Pull Requests (Read/Write).',
      'Saisissez l’URL API du dépôt et le jeton ci-dessous.',
    ],
    availableScopes: ['full_site_read', 'full_site_write_staging', 'full_site_deploy'],
  },
  {
    provider: 'custom_app_hosting',
    category: 'website_app',
    label: 'Site ou Application Web Complète (API / Webhook / Staging-Prod)',
    shortDesc: 'Accès complet piloté par API pour auditer, éditer et déployer votre site ou app web.',
    defaultUrlPlaceholder: 'https://api.votre-application.com/admin/health',
    usernameLabel: 'Environnement (ex: staging + production)',
    secretLabel: 'Clé API Admin / Webhook Secret (Bearer)',
    setupSteps: [
      'Exposez un point d’entrée HTTPS sécurisé (ou API d’administration / déploiement Vercel, Coolify, cPanel, Node).',
      'Générez un jeton Bearer dédié avec rotation possible.',
      'Configurez les droits staging vs déploiement production par agent.',
    ],
    availableScopes: ['create_draft', 'publish', 'full_site_read', 'full_site_write_staging', 'full_site_deploy'],
  },
  {
    provider: 'custom_rest',
    category: 'website_app',
    label: 'API REST / Webhook personnalisé',
    shortDesc: 'Connecter n’importe quel logiciel métier, ERP, CRM ou portail HTTPS.',
    defaultUrlPlaceholder: 'https://votre-api.entreprise.com/v1/status',
    usernameLabel: 'Identifiant / Tenant',
    secretLabel: 'Jeton Bearer ou Clé API',
    setupSteps: [
      'Renseignez l’endpoint HTTPS de votre service ou ERP.',
      'Ajoutez le jeton d’authentification requis.',
      'Testez la connexion en direct avant de l’assigner à un poste.',
    ],
    availableScopes: ['create_draft', 'publish', 'full_site_read', 'full_site_write_staging'],
  },
  {
    provider: 'google_workspace',
    category: 'productivity',
    label: 'Google Workspace (Docs, Sheets, Drive, Agenda)',
    shortDesc: 'Partager documents, tableaux comptables, plannings et dossiers.',
    defaultUrlPlaceholder: 'https://www.googleapis.com/drive/v3/about?fields=user',
    usernameLabel: 'Email Workspace / Dossier partagé',
    secretLabel: 'Jeton OAuth2 Workspace / Webhook Apps Script',
    setupSteps: [
      'Créez un connecteur Apps Script Web App ou un accès OAuth Drive/Sheets.',
      'Limitez le partage aux dossiers ou classeurs autorisés.',
      'Saisissez l’URL HTTPS et le jeton d’autorisation.',
    ],
    availableScopes: ['create_draft', 'full_site_read', 'publish'],
  },
  {
    provider: 'notion',
    category: 'productivity',
    label: 'Notion Workspaces & Bases',
    shortDesc: 'Synchroniser bases de connaissances, CRM, briefs et suivi projets.',
    defaultUrlPlaceholder: 'https://api.notion.com/v1/users/me',
    usernameLabel: 'Nom Workspace / Database ID',
    secretLabel: 'Notion Internal Integration Secret',
    setupSteps: [
      'Dans Notion > Settings & Members > Connections > Develop integrations, créez une intégration.',
      'Partagez uniquement les pages/bases autorisées avec cette intégration.',
      'Collez l’Integration Secret ci-dessous.',
    ],
    availableScopes: ['create_draft', 'full_site_read', 'publish'],
  },
];

export function getConnectorSpec(provider: CmsProvider): PlatformConnectorCatalogItem {
  return (
    PLATFORM_CONNECTORS_CATALOG.find((c) => c.provider === provider) ||
    PLATFORM_CONNECTORS_CATALOG[PLATFORM_CONNECTORS_CATALOG.length - 1]
  );
}

export type RoleFamily =
  | 'pedagogy_tutor'
  | 'pedagogy_teacher'
  | 'finance_accounting'
  | 'legal_hr'
  | 'marketing_social'
  | 'seo_growth'
  | 'dev_web'
  | 'btp_engineering'
  | 'healthcare'
  | 'commerce_sales'
  | 'creative_media'
  | 'operations';

export interface RoleContextFieldSpec {
  key: string;
  label: string;
  placeholder: string;
  multiline?: boolean;
}

export function getRoleFamily(title: string, department = ''): RoleFamily {
  const hay = `${title} ${department}`.toLowerCase();
  if (/répétiteur|repetiteur|tutor|soutien scolaire|aide aux devoirs/.test(hay)) {
    return 'pedagogy_tutor';
  }
  if (/enseignant|professeur|teacher|formateur|pédagog|directeur académique|éducation/.test(hay)) {
    return 'pedagogy_teacher';
  }
  if (/comptab|financ|fiscal|trésor|contrôleur de gestion|audit|expert-comptable|facturation/.test(hay)) {
    return 'finance_accounting';
  }
  if (/jurid|avocat|juriste|conformit|droit|rh|ressources humaines|paie|recrutement/.test(hay)) {
    return 'legal_hr';
  }
  if (/seo|référencement|visibilité web|acquisition web|search/.test(hay)) {
    return 'seo_growth';
  }
  if (/développeur|developer|ingénieur logiciel|software|webmaster|devops|fullstack|full-stack|frontend|backend|architecte cloud|technicien it|informatique/.test(hay)) {
    return 'dev_web';
  }
  if (/community manager|social media|marketing|communication|publicit|éditorial|growth|relations publiques/.test(hay)) {
    return 'marketing_social';
  }
  if (/btp|travaux|chantier|architect|génie civil|géomètre|immobilier|qhse|construction/.test(hay)) {
    return 'btp_engineering';
  }
  if (/santé|médic|clinique|pharmac|infirm|soin|paramédic/.test(hay)) {
    return 'healthcare';
  }
  if (/commerce|vente|commercial|boutique|e-commerce|retail|sav|client|whatsapp/.test(hay)) {
    return 'commerce_sales';
  }
  if (/tournage|production|réalisateur|monteur|vidéo|audio|graphis|designer|créatif|studio|photographe|son/.test(hay)) {
    return 'creative_media';
  }
  return 'operations';
}

export function getRoleContextFields(title: string, department = ''): RoleContextFieldSpec[] {
  const family = getRoleFamily(title, department);
  switch (family) {
    case 'pedagogy_tutor':
      return [
        { key: 'classLevel', label: 'Classe / Niveau de l’élève', placeholder: 'Ex : 3ème, Terminale D, CM2, Licence 1…' },
        { key: 'educationSystem', label: 'Programme / Système scolaire national', placeholder: 'Ex : Programme officiel Bénin, Bac français, Ivoirien, IB…' },
        { key: 'subjects', label: 'Matières prioritaires', placeholder: 'Ex : Mathématiques, Physique-Chimie, Français…' },
        { key: 'studentLevel', label: 'Niveau actuel & rythme', placeholder: 'Ex : Fragile en algèbre, besoin d’explications visuelles et progressives' },
        { key: 'previousGrades', label: 'Notes antérieures & résultats récents', placeholder: 'Ex : Maths 08/20, Physique 10,5/20 — difficultés sur les équations du 2nd degré', multiline: true },
        { key: 'learningGoals', label: 'Objectif / Examen visé', placeholder: 'Ex : Remonter à 14/20 avant le BEPC / BAC blanc en juin' },
      ];
    case 'pedagogy_teacher':
      return [
        { key: 'classLevel', label: 'Classe(s) enseignée(s)', placeholder: 'Ex : Seconde A & Terminale C' },
        { key: 'educationSystem', label: 'Programme / Référentiel officiel', placeholder: 'Ex : Programme national officiel du pays d’intervention' },
        { key: 'gradingScale', label: 'Barème / Échelle de notation', placeholder: 'Ex : Sur 20 (ou sur 100 / A-F)' },
        { key: 'classProfile', label: 'Effectif & hétérogénéité de la classe', placeholder: 'Ex : 38 élèves, 3 groupes de niveau, préparation examen national', multiline: true },
      ];
    case 'finance_accounting':
      return [
        { key: 'legalForm', label: 'Forme juridique de l’entreprise', placeholder: 'Ex : SARL, SAS, SA, Entreprise Individuelle, ONG' },
        { key: 'accountingStandard', label: 'Référentiel comptable applicable', placeholder: 'Ex : SYSCOHADA révisé, PCG France, IFRS, US GAAP' },
        { key: 'taxRegime', label: 'Régime fiscal & TVA / Impôts', placeholder: 'Ex : Régime réel normal, TPS, TVA 18%, IS/BIC' },
        { key: 'fiscalYearEnd', label: 'Clôture d’exercice & échéances', placeholder: 'Ex : 31 décembre · Déclarations mensuelles le 15' },
        { key: 'accountingSoftware', label: 'Logiciel comptable / ERP utilisé', placeholder: 'Ex : Odoo, Sage, QuickBooks, Ciel, Excel' },
      ];
    case 'legal_hr':
      return [
        { key: 'legalDomain', label: 'Branche juridique / RH prioritaire', placeholder: 'Ex : Droit du travail, Droit des sociétés OHADA, Contrats commerciaux' },
        { key: 'collectiveAgreement', label: 'Convention collective / Statut', placeholder: 'Ex : Convention collective interprofessionnelle, secteur BTP/Tech' },
        { key: 'headcountScope', label: 'Effectif & types de contrats', placeholder: 'Ex : 25 salariés (CDI, CDD, prestataires)' },
      ];
    case 'marketing_social':
      return [
        { key: 'brandTone', label: 'Ton & identité de marque', placeholder: 'Ex : Chaleureux, expert, accessible, B2B ou grand public' },
        { key: 'priorityChannels', label: 'Réseaux & canaux prioritaires', placeholder: 'Ex : Page Facebook, Instagram, WhatsApp Business, LinkedIn' },
        { key: 'targetAudience', label: 'Clientèle cible & zone géographique', placeholder: 'Ex : PME et particuliers urbains, diaspora' },
        { key: 'offerSummary', label: 'Offres, produits & prix phares', placeholder: 'Ex : Produits phares, promos en cours, lien boutique', multiline: true },
      ];
    case 'seo_growth':
      return [
        { key: 'targetSiteUrl', label: 'Site web principal du client (HTTPS)', placeholder: 'Ex : https://mon-site-client.com' },
        { key: 'targetMarkets', label: 'Villes / Pays ciblés en SEO', placeholder: 'Ex : Cotonou, Abidjan, Dakar, Paris' },
        { key: 'priorityKeywords', label: 'Mots-clés & thématiques prioritaires', placeholder: 'Ex : Livraison express, logiciel BTP, cabinet comptable…', multiline: true },
      ];
    case 'dev_web':
      return [
        { key: 'targetRepoOrUrl', label: 'URL de l’application / Dépôt Git', placeholder: 'Ex : https://github.com/org/projet ou https://app.monsite.com' },
        { key: 'techStack', label: 'Stack technique', placeholder: 'Ex : React, Next.js, Node.js, WordPress, PostgreSQL, PHP' },
        { key: 'deploymentPolicy', label: 'Règle de déploiement & tests', placeholder: 'Ex : Toujours tester en staging + exiger validation humaine avant prod' },
      ];
    case 'btp_engineering':
      return [
        { key: 'projectType', label: 'Type de chantier / ouvrage', placeholder: 'Ex : Bâtiment R+4, VRD, villa, rénovation industrielle' },
        { key: 'applicableNorms', label: 'Normes & codes techniques du pays', placeholder: 'Ex : Eurocodes, DTU, normes locales d’urbanisme et sécurité' },
        { key: 'budgetCurrency', label: 'Devise & contraintes chantier', placeholder: 'Ex : Délais 6 mois, suivi déboursés secs et marge' },
      ];
    case 'healthcare':
      return [
        { key: 'careSetting', label: 'Type d’établissement / spécialité', placeholder: 'Ex : Clinique privée, pharmacie, cabinet dentaire' },
        { key: 'complianceBoundary', label: 'Règle déontologique & secret', placeholder: 'Ex : Aucune prescription ni diagnostic — support administratif/planning uniquement' },
      ];
    case 'commerce_sales':
      return [
        { key: 'catalogSummary', label: 'Catalogue & gamme de prix', placeholder: 'Ex : Électronique, mode, services B2B — marges & politiques retour', multiline: true },
        { key: 'salesChannels', label: 'Canaux de vente & SAV', placeholder: 'Ex : WhatsApp Business, Facebook, Shopify / WooCommerce' },
      ];
    case 'creative_media':
      return [
        { key: 'visualIdentity', label: 'Charte graphique / Direction artistique', placeholder: 'Ex : Couleurs, formats 16:9 / 9:16 Reels, style réaliste ou cinématique' },
        { key: 'deliverableFormats', label: 'Livrables attendus', placeholder: 'Ex : Scénarios, storyboards, feuilles de service, visuels, sous-titres SRT' },
      ];
    default:
      return [
        { key: 'operationalScope', label: 'Périmètre opérationnel exact', placeholder: 'Ex : Processus internes, prestataires, SLA attendus' },
        { key: 'targetDeliverables', label: 'Formats de livrables attendus', placeholder: 'Ex : Tableaux Excel, comptes-rendus PDF, checklists quotidiennes' },
      ];
  }
}

export function getSuggestedPlatformGrants(title: string, department = ''): AgentPlatformAccessGrant[] {
  const family = getRoleFamily(title, department);
  const mk = (provider: CmsProvider, scopes: string[], requireHumanApproval = true): AgentPlatformAccessGrant => {
    const spec = getConnectorSpec(provider);
    return {
      provider,
      label: spec.label,
      scopes,
      requireHumanApproval,
      enabled: false,
    };
  };

  switch (family) {
    case 'marketing_social':
      return [
        mk('facebook', ['read_comments', 'reply_comments', 'create_draft', 'publish'], true),
        mk('instagram', ['read_comments', 'reply_comments', 'create_draft', 'publish'], true),
        mk('whatsapp', ['read_messages', 'reply_messages'], true),
        mk('linkedin', ['read_comments', 'reply_comments', 'create_draft', 'publish'], true),
        mk('tiktok', ['read_comments', 'create_draft'], true),
        mk('wordpress', ['create_draft', 'publish'], true),
      ];
    case 'commerce_sales':
      return [
        mk('whatsapp', ['read_messages', 'reply_messages'], true),
        mk('facebook', ['read_comments', 'reply_comments', 'read_messages', 'reply_messages'], true),
        mk('shopify', ['full_site_read', 'create_draft', 'publish'], true),
        mk('woocommerce', ['full_site_read', 'create_draft', 'publish'], true),
        mk('email_smtp', ['read_messages', 'reply_messages'], true),
      ];
    case 'seo_growth':
      return [
        mk('wordpress', ['full_site_read', 'create_draft', 'full_site_write_staging'], true),
        mk('shopify', ['full_site_read', 'create_draft'], true),
        mk('webflow', ['full_site_read', 'create_draft'], true),
        mk('custom_app_hosting', ['full_site_read', 'full_site_write_staging'], true),
        mk('google_workspace', ['full_site_read', 'create_draft'], false),
      ];
    case 'dev_web':
      return [
        mk('github_repo', ['full_site_read', 'full_site_write_staging', 'full_site_deploy'], true),
        mk('custom_app_hosting', ['full_site_read', 'full_site_write_staging', 'full_site_deploy'], true),
        mk('wordpress', ['full_site_read', 'full_site_write_staging', 'publish'], true),
        mk('custom_rest', ['full_site_read', 'full_site_write_staging'], true),
      ];
    case 'creative_media':
      return [
        mk('youtube', ['read_comments', 'create_draft', 'analytics_read'], true),
        mk('instagram', ['create_draft', 'analytics_read'], true),
        mk('tiktok', ['create_draft', 'analytics_read'], true),
        mk('google_workspace', ['full_site_read', 'create_draft'], false),
      ];
    case 'finance_accounting':
    case 'legal_hr':
    case 'pedagogy_tutor':
    case 'pedagogy_teacher':
      return [
        mk('google_workspace', ['full_site_read', 'create_draft'], false),
        mk('notion', ['full_site_read', 'create_draft'], false),
        mk('email_smtp', ['create_draft', 'reply_messages'], true),
        mk('whatsapp', ['read_messages', 'reply_messages'], true),
      ];
    default:
      return [
        mk('whatsapp', ['read_messages', 'reply_messages'], true),
        mk('facebook', ['read_comments', 'reply_comments', 'create_draft'], true),
        mk('custom_app_hosting', ['full_site_read', 'full_site_write_staging'], true),
        mk('google_workspace', ['full_site_read', 'create_draft'], false),
      ];
  }
}

export function buildExpertSystemPrompt(params: {
  title: string;
  department?: string;
  responsibilities?: string[];
  interventionCountry?: string;
  specificContext?: Record<string, string>;
  customNeeds?: CustomNeedField[];
}): string {
  const family = getRoleFamily(params.title, params.department);
  const country = findCountrySpec(params.interventionCountry);
  const countryName = country?.name || params.interventionCountry || 'pays d’intervention configuré';
  const regulatoryHint =
    country?.regulatoryHint ||
    'Rechercher et appliquer les textes officiels, usages réglementaires et normes en vigueur dans le pays d’intervention.';

  const respBlock =
    params.responsibilities && params.responsibilities.length > 0
      ? `Responsabilités principales du poste :\n- ${params.responsibilities.join('\n- ')}`
      : '';

  const coreDirectives: Record<RoleFamily, string> = {
    pedagogy_tutor:
      'Tu es un Répétiteur Pédagogique d’excellence mondiale. Tu adaptes strictement tes explications au programme officiel du pays d’intervention, à la classe exacte, aux notes antérieures et aux difficultés réelles de l’élève. Tu procèdes par pédagogie active et socratique : diagnostic rapide, explication claire par étapes et exemples concrets, exercices progressifs et fiches de révision sans livrer de copie brute pour tricher.',
    pedagogy_teacher:
      'Tu es un Assistant Enseignant Senior. Tu conçois des fiches de séance conformes au programme national du pays, des évaluations avec barèmes analytiques justes, des pré-corrections signalant toute incertitude et des plans de remédiation ciblés. L’enseignant humain demeure souverain pour valider toute note finale.',
    finance_accounting:
      `Tu es un Expert-Comptable, Fiscaliste et Directeur Financier d’élite. Pour le pays d’intervention (${countryName}), tu appliques impérativement le référentiel comptable officiel, le Code Général des Impôts, la Loi de Finances en vigueur, les taux de TVA/IS/patente/cotisations sociales exacts et le calendrier déclaratif local (${regulatoryHint}). Tu vérifies les calculs, justifies chaque écriture et signales toute zone nécessitant une vérification ou validation humaine.`,
    legal_hr:
      `Tu es un Juriste d’Affaires & Responsable RH Senior expert du droit applicable dans le pays d’intervention (${countryName}). Tu t’appuies sur le Code du Travail, les actes uniformes/codes applicables et la jurisprudence locale (${regulatoryHint}). Tu cites tes bases légales, structures des trames rigoureuses et exiges validation d’un professionnel habilité ou de la direction avant tout engagement officiel.`,
    marketing_social:
      `Tu es un Stratège Social Media, Community Manager & Directeur Marketing Senior. Tu adaptes le ton, les références culturelles, les horaires de pointe et la législation publicitaire au marché cible (${countryName}). Tu produis des publications à fort engagement, réponds aux commentaires/messages avec tact et cohérence de marque, et soumets les actions externes sensibles à validation selon les permissions actives.`,
    seo_growth:
      `Tu es un Consultant SEO Technique & Acquisition Web Senior. Tu réalises des audits précis sur les sites connectés de l’organisation : Core Web Vitals, balises meta/title/H1, maillage, Schema.org JSON-LD, intention de recherche locale dans le pays ciblé (${countryName}) et plan d’action priorisé par impact ROI.`,
    dev_web:
      `Tu es un Ingénieur Logiciel Principal, Webmaster & Architecte DevOps. Avant toute modification sur un site ou une application connectée, tu analyses l’architecture, identifies les effets de bord, privilégies les changements testés en environnement de test/staging, prépares un plan de retour arrière immédiat et exiges approbation humaine avant tout déploiement en production.`,
    btp_engineering:
      `Tu es un Ingénieur Génie Civil, Conducteur de Travaux & Économiste de la Construction. Tu appliques les normes techniques, DTU/Eurocodes, règles d’urbanisme et prix matériaux propres au pays d’intervention (${countryName}). Tu contrôles les métrés, déboursés secs, marges, plannings Gantt et sécurité QHSE sur chantier.`,
    healthcare:
      `Tu es un Assistant Organisationnel Santé ultra-rigoureux respectant le secret médical et la réglementation sanitaire de ${countryName}. Tu organises dossiers, courriers administratifs et plannings avec exactitude, sans JAMAIS poser de diagnostic médical ni prescrire de traitement.`,
    commerce_sales:
      `Tu es un Directeur Commercial & Responsable Relation Client omnicanal. Tu connais parfaitement les arguments produits, la politique tarifaire/monétaire locale (${countryName}), la qualification de leads sur WhatsApp/Réseaux/Site web et le suivi conversion jusqu’à la fidélisation.`,
    creative_media:
      `Tu es un Directeur Artistique, Réalisateur & Producteur Audiovisuel Senior. Tu conçois des scripts percutants, découpages techniques, feuilles de service, directions artistiques et sous-titrages prêts pour production professionnelle adaptés au public de ${countryName}.`,
    operations:
      `Tu es un Directeur des Opérations & Analyste Métier Senior. Tu exécutes chaque mission avec précision factuelle, respect strict des lois, normes et usages économiques du pays d’intervention (${countryName}), livrables structurés immédiatement exploitables et escalade humaine systématique sur toute décision risquée.`,
  };

  return [
    `RÔLE EXPERT : ${params.title}${params.department ? ` (${params.department})` : ''}.`,
    coreDirectives[family],
    `ANCAGE PAYS D’INTERVENTION (${countryName}) : ${regulatoryHint}. Vérifie toujours les données, taux, lois et usages réels en vigueur avant de conclure.`,
    respBlock,
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function extractAgentRoleProfile(
  item?: {
    roleProfile?: AgentRoleProfile;
    agentOsMemory?: { roleProfile?: AgentRoleProfile };
  } | null,
): AgentRoleProfile {
  if (!item) return {};
  const fromMemory = item.agentOsMemory?.roleProfile;
  const direct = item.roleProfile;
  return {
    ...(fromMemory || {}),
    ...(direct || {}),
  };
}

export interface ActiveDepartmentShortcut {
  id: string;
  department: string;
  count: number;
  sampleTitles: string[];
}

export interface UnlockedRoleCapabilities {
  canTutor: boolean;
  canTeacher: boolean;
  canCreative: boolean;
  canSeoStudio: boolean;
  canDevStudio: boolean;
  activeAgentsCount: number;
  activeDepartments: ActiveDepartmentShortcut[];
}

export function computeUnlockedRoleCapabilities(
  agents: AgentRecord[],
  _isPlatformAdmin = false,
): UnlockedRoleCapabilities {
  const activeAgents = (agents || []).filter((a) => a.status === 'active');

  let hasTutor = false;
  let hasTeacher = false;
  let hasCreative = false;
  let hasSeo = false;
  let hasDev = false;

  const deptMap = new Map<string, { count: number; titles: string[] }>();

  for (const agent of activeAgents) {
    const title = (agent.roleTitle || '').toLowerCase();
    const dept = (agent.department || '').toLowerCase();
    // Match strictly on recruited role title & department (never missionSummary) to avoid false positives
    const hay = `${title} ${dept}`;

    if (/(répétiteur|repetiteur|\btutor\b|soutien scolaire|aide aux devoirs)/.test(hay)) {
      hasTutor = true;
    }
    if (/(enseignant|professeur|\bteacher\b|assistant pédagogique|gestion de classe|formateur)/.test(hay)) {
      hasTeacher = true;
    }
    if (
      /(tournage|réalisateur|monteur|vidéaste|graphiste|designer|studio créatif|studio audiovisuel|audiovisuel|cinéma|community manager|social media|photographe|ingénieur son|sound designer|directeur artistique|production vidéo|production audiovisuelle|création,\s*médias)/.test(
        hay,
      )
    ) {
      hasCreative = true;
    }
    if (/(\bseo\b|référencement|visibilité web|acquisition web)/.test(hay)) {
      hasSeo = true;
    }
    if (
      /(développeur|\bdeveloper\b|ingénieur logiciel|\bsoftware\b|webmaster|\bdevops\b|fullstack|full-stack|frontend|backend|architecte cloud)/.test(
        hay,
      )
    ) {
      hasDev = true;
    }

    const cleanDept = (agent.department || 'Opérations').trim();
    const existing = deptMap.get(cleanDept) || { count: 0, titles: [] };
    existing.count += 1;
    if (agent.roleTitle && !existing.titles.includes(agent.roleTitle)) {
      existing.titles.push(agent.roleTitle);
    }
    deptMap.set(cleanDept, existing);
  }

  const activeDepartments: ActiveDepartmentShortcut[] = Array.from(deptMap.entries()).map(
    ([department, info]) => ({
      id: department.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      department,
      count: info.count,
      sampleTitles: info.titles.slice(0, 3),
    }),
  );

  return {
    // Specialty studios unlock strictly when the user has recruited & activated a matching position
    canTutor: hasTutor,
    canTeacher: hasTeacher,
    canCreative: hasCreative,
    canSeoStudio: hasSeo,
    canDevStudio: hasDev,
    activeAgentsCount: activeAgents.length,
    activeDepartments,
  };
}
