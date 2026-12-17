import type {
  IntegrationAuthProtocol,
  IntegrationCatalogItem,
  IntegrationRecipe,
} from './types.ts';

export const INTEGRATION_CATEGORIES: string[] = [
  'Communication & Messagerie',
  'Productivité & Bureautique',
  'CRM & Prospection B2B',
  'Finance, Comptabilité & Paie',
  'Mobile Money & Paiements',
  'E-Commerce & Boutiques',
  'CMS, Web & SEO',
  'Développement, Cloud & DevOps',
  'Bases de Données & Stockage',
  'IA, LLM & Serveurs MCP',
  'Automatisation & Webhooks',
  'Ressources Humaines & SIRH',
  'Support Client & Ticketing',
  'Marketing, Social Ads',
  'Marketing, Ads & Emailing',
  'Éducation, Écoles & LMS',
  'Juridique, Signatures & Conformité',
  'Logistique, Transport & GPS',
  'Santé, Cliniques & Télémedecine',
  'Immobilier, BTP & Architecture',
  'Réseaux Sociaux & Contenus',
  'Analytique, BI & Reporting',
  'Cybersécurité & Identité',
  'AgriTech, Industrie & IoT',
  'Hôtellerie, Restauration & Événements',
];

const FLAGSHIP_INTEGRATIONS: IntegrationCatalogItem[] = [
  {
    id: 'int-whatsads-bridge',
    slug: 'whatsads',
    name: 'WhatsAds (Relais Pub & Studio IA)',
    category: 'Marketing, Social Ads',
    description:
      'Pont natif OAuth2 + Webhooks HMAC : envoyez vos créations et campagnes vers WhatsApp Status, TikTok, Telegram, YouTube, Instagram et Facebook avec suivi anti-fraude Worth.',
    authProtocol: 'oauth2',
    baseUrl: 'https://whatsads.onrender.com',
    testEndpoint: 'https://whatsads.onrender.com/api/v1/reference/platform-summary',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: [
      'Connectez votre compte WhatsAds en 1 clic depuis l’onglet Chasseur Clients & WhatsAds (OAuth2 ou Jeton Bridge)',
      'Vos agents créent les visuels/vidéos via Geniis ou le Studio WhatsAds',
      'Le paiement s’effectue sur le formulaire natif WhatsAds avec votre solde WhatsAds et suivi temps réel',
    ],
    fieldGuides: {
      baseUrlHelp:
        'Adresse officielle du serveur WhatsAds déjà pré-remplie automatiquement. Ne la modifiez pas sauf si vous utilisez un autre domaine WhatsAds.',
      baseUrlLink:
        'https://whatsads.onrender.com/?utm_source=geniis&utm_medium=bridge_agent&geniis_agent=integrations_hub',
      baseUrlLinkLabel: 'Ouvrir WhatsAds',
      secretHelp:
        'Connectez-vous sur votre compte Annonceur WhatsAds pour copier votre jeton d’accès (ou utilisez la connexion OAuth en 1 clic ci-dessus).',
      secretLink:
        'https://whatsads.onrender.com/advertiser/campaigns?utm_source=geniis&utm_medium=bridge_agent&geniis_agent=integrations_hub',
      secretLinkLabel: 'Ouvrir mon compte Annonceur WhatsAds',
      webhookHelp:
        'Laissez vide si vous utilisez uniquement Geniis. À remplir uniquement si vous souhaitez aussi notifier un outil externe (Make, n8n, Zapier).',
      webhookLink: 'https://www.make.com/en/integrations/webhooks',
      webhookLinkLabel: 'En savoir plus sur les Webhooks (optionnel)',
    },
    popular: true,
    regions: ['Global', 'Afrique', 'Europe', 'Amériques', 'Asie'],
    capabilities: [
      'whatsads_oauth_bridge',
      'whatsads_ai_studio',
      'checkout_natif_wallet',
      'stats_worth_temps_reel',
    ],
  },
  {
    id: 'int-whatsapp-cloud',
    slug: 'whatsapp-business-cloud',
    name: 'WhatsApp Business Cloud',
    category: 'Communication & Messagerie',
    description: 'Réception et envoi en direct sur WhatsApp, devis PDF, relances et support client.',
    authProtocol: 'api_key',
    baseUrl: 'https://graph.facebook.com/v21.0',
    testEndpoint: 'https://graph.facebook.com/v21.0/me',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: [
      'Copiez votre jeton permanent Meta WhatsApp Cloud API',
      'Collez-le dans le champ ci-dessous (chiffré AES-256-GCM)',
      'Cliquez sur « Tester & Activer » pour relier vos agents',
    ],
    popular: true,
    regions: ['Global', 'Afrique', 'Europe', 'Amériques', 'Asie'],
    capabilities: ['messages_sortants', 'webhooks_entrants', 'envoi_pdf', 'relances_auto'],
  },
  {
    id: 'int-gmail-workspace',
    slug: 'google-gmail',
    name: 'Gmail & Google Workspace',
    category: 'Communication & Messagerie',
    description: 'Lecture, tri intelligent, brouillons et réponses e-mail depuis vos agents.',
    authProtocol: 'oauth2',
    baseUrl: 'https://gmail.googleapis.com/gmail/v1',
    testEndpoint: 'https://www.googleapis.com/oauth2/v3/userinfo',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: [
      'Autorisez l’accès Google Workspace OAuth 2.0 en 1 clic',
      'Choisissez les droits de lecture/envoi par agent',
      'Vos agents trient et préparent vos réponses automatiquement',
    ],
    popular: true,
    regions: ['Global'],
    capabilities: ['lecture_boite', 'brouillons', 'envoi_email', 'pieces_jointes'],
  },
  {
    id: 'int-google-sheets',
    slug: 'google-sheets',
    name: 'Google Sheets',
    category: 'Productivité & Bureautique',
    description: 'Synchronisez devis, factures, stocks, CRM et notes d’élèves en temps réel.',
    authProtocol: 'oauth2',
    baseUrl: 'https://sheets.googleapis.com/v4',
    testEndpoint: 'https://www.googleapis.com/oauth2/v3/userinfo',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: [
      'Connectez votre compte Google en 1 clic',
      'Sélectionnez la feuille ou collez son ID',
      'L’agent lit et ajoute des lignes sans erreur',
    ],
    popular: true,
    regions: ['Global'],
    capabilities: ['lecture_lignes', 'ajout_lignes', 'mise_a_jour_cellules'],
  },
  {
    id: 'int-google-drive',
    slug: 'google-drive',
    name: 'Google Drive & Docs',
    category: 'Productivité & Bureautique',
    description: 'Indexez automatiquement vos dossiers Drive dans le Grand RAG et exportez des Docs.',
    authProtocol: 'oauth2',
    baseUrl: 'https://www.googleapis.com/drive/v3',
    testEndpoint: 'https://www.googleapis.com/drive/v3/about?fields=user',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: [
      'Connectez Google Drive via OAuth ou jeton d’accès',
      'Activez l’indexation vectorielle automatique',
      'Partagez des livrables directement dans vos dossiers',
    ],
    popular: true,
    regions: ['Global'],
    capabilities: ['recherche_fichiers', 'lecture_docs', 'upload_livrables'],
  },
  {
    id: 'int-google-calendar',
    slug: 'google-calendar',
    name: 'Google Calendar',
    category: 'Productivité & Bureautique',
    description: 'Prise de rendez-vous, rappels de réunions et gestion d’agenda par vos agents.',
    authProtocol: 'oauth2',
    baseUrl: 'https://www.googleapis.com/calendar/v3',
    testEndpoint: 'https://www.googleapis.com/calendar/v3/users/me/calendarList',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: [
      'Connectez votre agenda Google',
      'Définissez vos plages disponibles',
      'Vos agents planifient et confirment les créneaux',
    ],
    popular: true,
    regions: ['Global'],
    capabilities: ['disponibilites', 'creation_rdv', 'invitations'],
  },
  {
    id: 'int-notion',
    slug: 'notion',
    name: 'Notion',
    category: 'Productivité & Bureautique',
    description: 'Bases de connaissances, wikis d’entreprise, tâches et comptes rendus synchronisés.',
    authProtocol: 'api_key',
    baseUrl: 'https://api.notion.com/v1',
    testEndpoint: 'https://api.notion.com/v1/users/me',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: [
      'Créez une intégration interne sur notion.so/my-integrations',
      'Collez le secret Notion (secret_...)',
      'Partagez vos pages Notion avec l’intégration Geniis',
    ],
    popular: true,
    regions: ['Global'],
    capabilities: ['lecture_pages', 'creation_bases', 'synchro_rag'],
  },
  {
    id: 'int-slack',
    slug: 'slack',
    name: 'Slack',
    category: 'Communication & Messagerie',
    description: 'Alertes en temps réel, validations humaines et agents disponibles dans vos canaux.',
    authProtocol: 'api_key',
    baseUrl: 'https://slack.com/api',
    testEndpoint: 'https://slack.com/api/auth.test',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: [
      'Collez votre Bot Token Slack (xoxb-...) ou Webhook Slack',
      'Testez la connexion en 1 clic',
      'Recevez les comptes rendus et validez les missions depuis Slack',
    ],
    popular: true,
    regions: ['Global'],
    capabilities: ['canaux_slack', 'notifications', 'commandes_slash'],
  },
  {
    id: 'int-telegram',
    slug: 'telegram-bot',
    name: 'Telegram Bot',
    category: 'Communication & Messagerie',
    description: 'Pilotez vos agents et recevez rapports vocaux et PDF directement sur Telegram.',
    authProtocol: 'api_key',
    baseUrl: 'https://api.telegram.org',
    setupSteps: [
      'Créez un bot via @BotFather et copiez le token',
      'Collez le token ou activez le Webhook Geniis',
      'Échangez avec votre équipe IA depuis Telegram',
    ],
    popular: true,
    regions: ['Global'],
    capabilities: ['bot_bidirectionnel', 'envoi_fichiers', 'alertes'],
  },
  {
    id: 'int-hubspot',
    slug: 'hubspot-crm',
    name: 'HubSpot CRM',
    category: 'CRM & Prospection B2B',
    description: 'Création de contacts, deals, notes d’appels et séquences de suivi automatisées.',
    authProtocol: 'api_key',
    baseUrl: 'https://api.hubapi.com',
    testEndpoint: 'https://api.hubapi.com/crm/v3/objects/contacts?limit=1',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: [
      'Générez une Private App Key dans HubSpot',
      'Collez votre jeton ci-dessous',
      'Vos agents commerciaux enrichissent et suivent vos deals',
    ],
    popular: true,
    regions: ['Global'],
    capabilities: ['contacts', 'deals', 'pipeline', 'notes_ia'],
  },
  {
    id: 'int-salesforce',
    slug: 'salesforce',
    name: 'Salesforce CRM',
    category: 'CRM & Prospection B2B',
    description: 'Synchronisation comptes grands comptes, opportunités et tickets service.',
    authProtocol: 'oauth2',
    baseUrl: 'https://login.salesforce.com',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: [
      'Connectez votre instance Salesforce via OAuth 2.0 ou Token',
      'Indiquez votre domaine MyDomain',
      'Activez le suivi d’opportunités par l’agent commercial',
    ],
    popular: true,
    regions: ['Global'],
    capabilities: ['soql_query', 'leads', 'opportunites', 'rapports'],
  },
  {
    id: 'int-pipedrive',
    slug: 'pipedrive',
    name: 'Pipedrive',
    category: 'CRM & Prospection B2B',
    description: 'Pipeline commercial, relances automatiques et qualification de prospects.',
    authProtocol: 'api_key',
    baseUrl: 'https://api.pipedrive.com/v1',
    setupSteps: [
      'Copiez votre API Token dans Réglages Pipedrive',
      'Collez-le et cliquez sur « Tester & Activer »',
    ],
    popular: true,
    regions: ['Global'],
    capabilities: ['deals', 'activites', 'contacts'],
  },
  {
    id: 'int-odoo',
    slug: 'odoo-erp',
    name: 'Odoo ERP / CRM / Facturation',
    category: 'Finance, Comptabilité & Paie',
    description: 'Factures, stocks, devis, RH et comptabilité sur Odoo Cloud ou On-Premise.',
    authProtocol: 'api_key',
    baseUrl: 'https://your-company.odoo.com',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: [
      'Renseignez l’URL HTTPS de votre instance Odoo',
      'Collez votre clé API Odoo',
      'L’agent comptable et commercial interroge Odoo en direct',
    ],
    popular: true,
    regions: ['Europe', 'Afrique', 'Global'],
    capabilities: ['factures', 'stocks', 'devis', 'clients'],
  },
  {
    id: 'int-feexpay',
    slug: 'feexpay-mobile-money',
    name: 'FeexPay (MTN, Moov, Celtiis, Wave)',
    category: 'Mobile Money & Paiements',
    description: 'Encaissements et liens de paiement Mobile Money instantanés en Afrique de l’Ouest.',
    authProtocol: 'api_key',
    baseUrl: 'https://api.feexpay.me/api',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: [
      'Renseignez votre Shop ID et clé API FeexPay',
      'Copiez l’URL Webhook Geniis dans votre dashboard FeexPay',
      'Vos agents génèrent des liens de paiement dans WhatsApp',
    ],
    popular: true,
    regions: ['Afrique'],
    capabilities: ['mtn_momo', 'moov_money', 'celtiis', 'cartes_locales'],
  },
  {
    id: 'int-wave',
    slug: 'wave-mobile-money',
    name: 'Wave Business',
    category: 'Mobile Money & Paiements',
    description: 'Liens de paiement Wave et confirmation automatique de règlement client.',
    authProtocol: 'api_key',
    baseUrl: 'https://api.wave.com/v1',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: [
      'Entrez votre clé API Wave Business',
      'Activez le webhook pour déclencher l’envoi automatique du reçu PDF',
    ],
    popular: true,
    regions: ['Afrique'],
    capabilities: ['checkout_wave', 'webhooks_paiement', 'payouts'],
  },
  {
    id: 'int-paystack',
    slug: 'paystack',
    name: 'Paystack',
    category: 'Mobile Money & Paiements',
    description: 'Paiements cartes, virements et Mobile Money (Nigeria, Ghana, Kenya, Côte d’Ivoire, Afrique du Sud).',
    authProtocol: 'api_key',
    baseUrl: 'https://api.paystack.co',
    testEndpoint: 'https://api.paystack.co/bank?perPage=1',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: [
      'Collez votre Secret Key Paystack (sk_live_... ou sk_test_...)',
      'Cliquez sur « Tester & Activer »',
    ],
    popular: true,
    regions: ['Afrique'],
    capabilities: ['liens_paiement', 'abonnements', 'virements'],
  },
  {
    id: 'int-flutterwave',
    slug: 'flutterwave',
    name: 'Flutterwave',
    category: 'Mobile Money & Paiements',
    description: 'Encaissements multi-devises africains et internationaux (XOF, XAF, NGN, KES, USD, EUR).',
    authProtocol: 'api_key',
    baseUrl: 'https://api.flutterwave.com/v3',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: ['Collez votre Secret Key Flutterwave', 'Activez le webhook de confirmation'],
    popular: true,
    regions: ['Afrique', 'Global'],
    capabilities: ['mobile_money', 'cartes', 'transferts'],
  },
  {
    id: 'int-cinetpay',
    slug: 'cinetpay',
    name: 'CinetPay',
    category: 'Mobile Money & Paiements',
    description: 'Agrégateur Mobile Money (Orange, MTN, Moov, Wave) dans 10+ pays africains.',
    authProtocol: 'api_key',
    baseUrl: 'https://api-checkout.cinetpay.com/v2',
    setupSteps: ['Collez votre API Key et Site ID CinetPay', 'Connectez le webhook Geniis'],
    popular: true,
    regions: ['Afrique'],
    capabilities: ['orange_money', 'mtn_momo', 'moov', 'wave'],
  },
  {
    id: 'int-stripe',
    slug: 'stripe',
    name: 'Stripe',
    category: 'Mobile Money & Paiements',
    description: 'Facturation internationale, liens de paiement, abonnements et suivi des impayés.',
    authProtocol: 'api_key',
    baseUrl: 'https://api.stripe.com/v1',
    testEndpoint: 'https://api.stripe.com/v1/balance',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: [
      'Collez votre clé restreinte Stripe (rk_live_... ou sk_test_...)',
      'Testez la connexion en 1 clic',
    ],
    popular: true,
    regions: ['Global', 'Europe', 'Amériques'],
    capabilities: ['payment_links', 'invoices', 'subscriptions'],
  },
  {
    id: 'int-quickbooks',
    slug: 'quickbooks-online',
    name: 'QuickBooks Online',
    category: 'Finance, Comptabilité & Paie',
    description: 'Synchronisation factures, dépenses, TVA et rapprochement comptable.',
    authProtocol: 'oauth2',
    baseUrl: 'https://quickbooks.api.intuit.com/v3',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: ['Connectez QuickBooks via OAuth 2.0', 'Sélectionnez votre société'],
    popular: true,
    regions: ['Amériques', 'Europe', 'Global'],
    capabilities: ['factures', 'depenses', 'grand_livre'],
  },
  {
    id: 'int-pennylane',
    slug: 'pennylane',
    name: 'Pennylane',
    category: 'Finance, Comptabilité & Paie',
    description: 'Comptabilité automatisée, devis/factures et suivi de trésorerie.',
    authProtocol: 'api_key',
    baseUrl: 'https://app.pennylane.com/api/external/v1',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: ['Générez un jeton API Pennylane', 'Collez-le et activez la synchronisation'],
    popular: true,
    regions: ['Europe'],
    capabilities: ['factures', 'transactions', 'fournisseurs'],
  },
  {
    id: 'int-shopify',
    slug: 'shopify',
    name: 'Shopify',
    category: 'E-Commerce & Boutiques',
    description: 'Gestion commandes, fiches produits SEO, SAV WhatsApp et suivi colis.',
    authProtocol: 'api_key',
    baseUrl: 'https://your-store.myshopify.com/admin/api/2025-01',
    authHeaderName: 'X-Shopify-Access-Token',
    authPrefix: '',
    setupSteps: [
      'Entrez l’URL de votre boutique Shopify',
      'Collez votre Admin API Access Token',
      'Vos agents répondent aux clients avec l’état réel des commandes',
    ],
    popular: true,
    regions: ['Global'],
    capabilities: ['commandes', 'produits', 'inventaire', 'clients'],
  },
  {
    id: 'int-woocommerce',
    slug: 'woocommerce',
    name: 'WooCommerce / WordPress',
    category: 'E-Commerce & Boutiques',
    description: 'Articles SEO, fiches produits, commandes et alertes rupture de stock.',
    authProtocol: 'api_key',
    baseUrl: 'https://your-site.com/wp-json/wc/v3',
    setupSteps: [
      'Entrez l’URL de votre site WordPress/WooCommerce',
      'Collez votre clé REST API',
    ],
    popular: true,
    regions: ['Global'],
    capabilities: ['commandes', 'produits', 'articles_seo'],
  },
  {
    id: 'int-airtable',
    slug: 'airtable',
    name: 'Airtable',
    category: 'Productivité & Bureautique',
    description: 'Bases de données relationnelles no-code pilotées en langage naturel par vos agents.',
    authProtocol: 'api_key',
    baseUrl: 'https://api.airtable.com/v0',
    testEndpoint: 'https://api.airtable.com/v0/meta/whoami',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: ['Créez un Personal Access Token sur airtable.com/create/tokens', 'Collez-le ci-dessous'],
    popular: true,
    regions: ['Global'],
    capabilities: ['lecture_tables', 'creation_records', 'filtrage'],
  },
  {
    id: 'int-github',
    slug: 'github',
    name: 'GitHub',
    category: 'Développement, Cloud & DevOps',
    description: 'Revue de PR, création d’issues, déploiement et suivi des commits par l’agent Dev.',
    authProtocol: 'api_key',
    baseUrl: 'https://api.github.com',
    testEndpoint: 'https://api.github.com/user',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: ['Créez un Fine-grained Personal Access Token GitHub', 'Collez-le et testez en 1 clic'],
    popular: true,
    regions: ['Global'],
    capabilities: ['repos', 'pull_requests', 'issues', 'actions'],
  },
  {
    id: 'int-render',
    slug: 'render-cloud',
    name: 'Render Cloud',
    category: 'Développement, Cloud & DevOps',
    description: 'Surveillance des déploiements Render, logs, redémarrages et alertes santé serveur.',
    authProtocol: 'api_key',
    baseUrl: 'https://api.render.com/v1',
    testEndpoint: 'https://api.render.com/v1/services?limit=1',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: ['Créez une clé API dans Render Account Settings', 'Collez-la pour piloter vos services'],
    popular: true,
    regions: ['Global'],
    capabilities: ['services', 'deploiements', 'health_monitoring'],
  },
  {
    id: 'int-supabase',
    slug: 'supabase',
    name: 'Supabase',
    category: 'Bases de Données & Stockage',
    description: 'Requêtes sécurisées, webhooks de base de données et synchronisation temps réel.',
    authProtocol: 'api_key',
    baseUrl: 'https://api.supabase.com/v1',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: ['Renseignez l’URL de votre projet Supabase et votre clé API'],
    popular: true,
    regions: ['Global'],
    capabilities: ['postgres', 'auth', 'storage', 'edge_functions'],
  },
  {
    id: 'int-microsoft-teams',
    slug: 'microsoft-teams',
    name: 'Microsoft Teams & 365',
    category: 'Communication & Messagerie',
    description: 'Messagerie d’équipe, réunions Teams, Outlook, Word et Excel 365.',
    authProtocol: 'oauth2',
    baseUrl: 'https://graph.microsoft.com/v1.0',
    testEndpoint: 'https://graph.microsoft.com/v1.0/me',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: ['Connectez Microsoft Graph via OAuth 2.0 ou Webhook Teams', 'Choisissez vos canaux'],
    popular: true,
    regions: ['Global'],
    capabilities: ['teams_messages', 'outlook', 'onedrive', 'calendar'],
  },
  {
    id: 'int-twilio-voice',
    slug: 'twilio-voice-sms',
    name: 'Twilio Voice & SMS',
    category: 'Communication & Messagerie',
    description: 'Appels téléphoniques IA entrants/sortants et SMS transactionnels mondiaux.',
    authProtocol: 'api_key',
    baseUrl: 'https://api.twilio.com/2010-04-01',
    setupSteps: ['Configurez votre SID & Token Twilio', 'Vos agents appellent vos clients en direct'],
    popular: true,
    regions: ['Global'],
    capabilities: ['appels_vocaux', 'sms', 'otp', 'twiml'],
  },
  {
    id: 'int-n8n',
    slug: 'n8n-automation',
    name: 'n8n (Self-Hosted & Cloud)',
    category: 'Automatisation & Webhooks',
    description: 'Connectez vos workflows n8n existants en tant qu’outils natifs pour vos agents Geniis.',
    authProtocol: 'webhook',
    setupSteps: ['Copiez votre URL Webhook n8n ou utilisez l’URL Geniis entrante'],
    popular: true,
    regions: ['Global'],
    capabilities: ['webhooks_bidirectionnels', 'workflows_custom'],
  },
  {
    id: 'int-make-zapier',
    slug: 'make-zapier-bridge',
    name: 'Make / Zapier / Activepieces',
    category: 'Automatisation & Webhooks',
    description: 'Pont universel vers vos scénarios Make, Zapier et Activepieces sans aucune ligne de code.',
    authProtocol: 'webhook',
    setupSteps: ['Collez l’URL du scénario Make/Zapier ou copiez le Webhook Geniis'],
    popular: true,
    regions: ['Global'],
    capabilities: ['declencheurs_instantanés', 'actions_multi_apps'],
  },
  {
    id: 'int-mcp-universal',
    slug: 'mcp-universal-server',
    name: 'Serveur MCP Universel (Model Context Protocol)',
    category: 'IA, LLM & Serveurs MCP',
    description: 'Connectez n’importe quel serveur MCP interne ou cloud en 10 secondes.',
    authProtocol: 'mcp_rest',
    setupSteps: ['Entrez l’URL HTTPS de votre serveur MCP', 'Ajoutez le jeton Bearer optionnel et testez'],
    popular: true,
    regions: ['Global'],
    capabilities: ['mcp_tools', 'mcp_resources', 'streaming'],
  },
  {
    id: 'int-google-classroom',
    slug: 'google-classroom',
    name: 'Google Classroom',
    category: 'Éducation, Écoles & LMS',
    description: 'Devoirs, cours, corrections et suivi des classes synchronisés pour l’Assistant Enseignant.',
    authProtocol: 'oauth2',
    baseUrl: 'https://classroom.googleapis.com/v1',
    testEndpoint: 'https://classroom.googleapis.com/v1/courses?pageSize=1',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: ['Connectez votre compte Google Éducation', 'Importez vos classes et devoirs'],
    popular: true,
    regions: ['Global'],
    capabilities: ['cours', 'devoirs', 'notes'],
  },
  {
    id: 'int-moodle',
    slug: 'moodle-lms',
    name: 'Moodle LMS',
    category: 'Éducation, Écoles & LMS',
    description: 'Plateforme e-learning Moodle : quiz, supports PDF, suivi de progression.',
    authProtocol: 'api_key',
    setupSteps: ['Entrez l’URL de votre Moodle et le Webservice Token', 'Synchronisez vos cours'],
    popular: true,
    regions: ['Global', 'Afrique', 'Europe'],
    capabilities: ['cours', 'etudiants', 'quiz'],
  },
  {
    id: 'int-brevo',
    slug: 'brevo-sendinblue',
    name: 'Brevo (ex-Sendinblue)',
    category: 'Marketing, Ads & Emailing',
    description: 'Campagnes e-mail, SMS marketing et automatisation CRM.',
    authProtocol: 'api_key',
    baseUrl: 'https://api.brevo.com/v3',
    testEndpoint: 'https://api.brevo.com/v3/account',
    authHeaderName: 'api-key',
    authPrefix: '',
    setupSteps: ['Copiez votre clé API v3 depuis Brevo', 'Testez en 1 clic'],
    popular: true,
    regions: ['Europe', 'Afrique', 'Global'],
    capabilities: ['emails_transactionnels', 'campagnes', 'sms'],
  },
  {
    id: 'int-docusign',
    slug: 'docusign',
    name: 'DocuSign',
    category: 'Juridique, Signatures & Conformité',
    description: 'Envoi automatique de contrats générés par l’Agent Juridique pour signature électronique.',
    authProtocol: 'oauth2',
    baseUrl: 'https://demo.docusign.net/restapi',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: ['Connectez DocuSign', 'Choisissez vos modèles d’enveloppes'],
    popular: true,
    regions: ['Global'],
    capabilities: ['enveloppes', 'signatures', 'statuts_contrats'],
  },
  {
    id: 'int-traccar',
    slug: 'traccar-gps-fleet',
    name: 'Traccar / Samsara GPS Fleet',
    category: 'Logistique, Transport & GPS',
    description: 'Suivi de flotte véhicules, alertes géofencing et rapports de tournées en temps réel.',
    authProtocol: 'api_key',
    setupSteps: ['Indiquez l’URL de votre serveur Traccar/Samsara et votre clé API'],
    popular: true,
    regions: ['Global', 'Afrique'],
    capabilities: ['positions_gps', 'alertes_trajet', 'rapports_flotte'],
  },
  {
    id: 'int-sage-business-cloud',
    slug: 'sage-business-cloud',
    name: 'Sage Business Cloud & Sage 100 WebAPI',
    category: 'Finance, Comptabilité & Paie',
    description:
      'Connexion Cloud directe (OAuth2 / API REST) pour consulter les stocks, créer des devis/factures et synchroniser vos écritures Sage.',
    authProtocol: 'oauth2',
    baseUrl: 'https://api.accounting.sage.com/v3.1',
    testEndpoint: 'https://api.accounting.sage.com/v3.1/businesses',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: [
      'Connectez votre espace Sage Business Cloud ou indiquez l’URL HTTPS de votre Sage 100 WebAPI',
      'Autorisez OAuth2 ou collez votre jeton d’accès sécurisé',
      'Vos agents consultent les stocks, génèrent des devis/factures et synchronisent la comptabilité',
    ],
    fieldGuides: {
      baseUrlHelp:
        'Adresse REST officielle Sage Business Cloud déjà remplie (remplacez par l’URL HTTPS de votre passerelle Sage 100 WebAPI si auto-hébergée).',
      baseUrlLink: 'https://developer.sage.com/accounting/',
      baseUrlLinkLabel: 'Documentation Sage Business Cloud API',
      secretHelp:
        'Créez vos identifiants API sur le portail Sage Developer (ou récupérez le jeton d’accès Sage 100 WebAPI).',
      secretLink: 'https://developer.sage.com/accounting/guides/getting-started/',
      secretLinkLabel: 'Ouvrir le portail Développeur Sage',
      webhookHelp:
        'Optionnel : URL de notification vers votre workflow interne à chaque nouvelle facture ou écriture.',
      webhookLink: 'https://developer.sage.com/accounting/',
      webhookLinkLabel: 'Guide événements & Webhooks Sage',
    },
    popular: true,
    regions: ['Europe', 'Afrique', 'Global'],
    capabilities: ['devis', 'factures', 'stocks', 'ecritures_comptables'],
  },
  {
    id: 'int-quickbooks',
    slug: 'quickbooks-online',
    name: 'QuickBooks Online',
    category: 'Finance, Comptabilité & Paie',
    description:
      'Synchronisation comptable Cloud OAuth2 : clients, factures, paiements, dépenses et rapprochement bancaire.',
    authProtocol: 'oauth2',
    baseUrl: 'https://quickbooks.api.intuit.com/v3',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    setupSteps: [
      'Ouvrez le portail Intuit Developer pour récupérer vos clés OAuth2 QuickBooks',
      'Collez votre jeton d’accès (chiffré AES-256-GCM dans le coffre)',
      'Activez la synchronisation des devis, factures et journaux',
    ],
    fieldGuides: {
      baseUrlHelp: 'Adresse officielle de l’API Cloud QuickBooks Online (Intuit).',
      baseUrlLink: 'https://developer.intuit.com/app/developer/qbo/docs/get-started',
      baseUrlLinkLabel: 'Documentation QuickBooks Online API',
      secretHelp: 'Générez votre jeton OAuth2 depuis le tableau de bord Intuit Developer > Keys & credentials.',
      secretLink: 'https://developer.intuit.com/app/developer/myapps',
      secretLinkLabel: 'Ouvrir Intuit Developer Portal',
      webhookHelp: 'Optionnel : URL Webhook de synchronisation comptable.',
      webhookLink: 'https://developer.intuit.com/app/developer/qbo/docs/develop/webhooks',
      webhookLinkLabel: 'Guide Webhooks QuickBooks',
    },
    popular: true,
    regions: ['Global', 'Europe', 'Amériques'],
    capabilities: ['factures', 'devis', 'clients', 'rapprochement'],
  },
  {
    id: 'int-sage-saari-local',
    slug: 'sage-100-saari-local',
    name: 'Sage 100 / Saari Local (PC Windows · Compta, Paie & Stock)',
    category: 'Finance, Comptabilité & Paie',
    description:
      'Version bureau installée sur PC Windows : reliez votre poste via la passerelle locale Geniis ou échangez automatiquement vos fichiers CSV, Excel et FEC.',
    authProtocol: 'webhook',
    setupSteps: [
      'Option A · Passerelle Locale : installez le compagnon PC depuis « Extensions, Sites & Appareils » sur le poste du comptable',
      'Option B · Sans installation serveur : déposez vos exports CSV / Excel / FEC depuis Sage dans le Coffre Geniis ou Google Drive',
      'L’agent lit stocks, balances et factures et prépare vos écritures ou devis prêts à réimporter en 1 clic',
    ],
    fieldGuides: {
      baseUrlHelp:
        'Un logiciel installé sur PC Windows n’a pas d’adresse Internet publique : laissez ce champ vide si vous utilisez l’échange de fichiers CSV/Excel/FEC, ou collez l’URL locale sécurisée de votre passerelle Geniis.',
      baseUrlLink: 'https://www.sage.com/fr-fr/produits/sage-100/',
      baseUrlLinkLabel: 'Découvrir les formats d’import/export Sage 100 / Saari',
      secretHelp:
        'Aucun jeton complexe requis en mode fichiers CSV/FEC. En mode Passerelle PC, collez le jeton affiché par votre compagnon dans Extensions, Sites & Appareils.',
      secretLink: 'https://www.impots.gouv.fr/professionnel/le-fichier-des-ecritures-comptables-fec',
      secretLinkLabel: 'En savoir plus sur le format normalisé FEC / CSV',
      webhookHelp:
        'Optionnel : Webhook de notification dès qu’un nouveau fichier d’écritures ou devis Sage prêt à importer est généré.',
      webhookLink: 'https://www.make.com/en/integrations/webhooks',
      webhookLinkLabel: 'Automatiser les dépôts via Webhook (optionnel)',
    },
    popular: true,
    regions: ['Afrique', 'Europe', 'OHADA'],
    capabilities: ['passerelle_pc_locale', 'import_export_csv_fec', 'stocks_saari', 'devis_factures'],
  },
  {
    id: 'int-perfecto-local',
    slug: 'perfecto-compta-local',
    name: 'Perfecto (Compta, Facturation, Devis & Stock · PC Local)',
    category: 'Finance, Comptabilité & Paie',
    description:
      'Logiciel de gestion et comptabilité SYSCOHADA sur PC Windows : passerelle locale sécurisée ou échange automatisé CSV / Excel / FEC via le Coffre Geniis ou Google Drive.',
    authProtocol: 'webhook',
    setupSteps: [
      'Option A · Passerelle Locale : reliez le PC du comptable via « Extensions, Sites & Appareils »',
      'Option B · Fichiers CSV / Excel / FEC : exportez vos journaux ou stocks Perfecto vers le Coffre Geniis ou Google Drive',
      'Vos agents analysent le stock et préparent devis, factures et écritures prêts à réimporter dans Perfecto',
    ],
    fieldGuides: {
      baseUrlHelp:
        'Logiciel local PC sans API Cloud : laissez vide pour fonctionner par dépôt automatisé CSV / Excel / FEC, ou indiquez l’URL locale de votre passerelle poste comptable.',
      baseUrlLink: 'https://www.google.com/search?q=Perfecto+comptabilit%C3%A9+SYSCOHADA+export+Excel+CSV',
      baseUrlLinkLabel: 'Guide d’export Excel / CSV Perfecto',
      secretHelp:
        'Optionnel en mode échange de fichiers. Si vous utilisez la passerelle locale Geniis sur le poste Perfecto, collez le jeton généré dans Extensions, Sites & Appareils.',
      secretLink: 'https://www.impots.gouv.fr/professionnel/le-fichier-des-ecritures-comptables-fec',
      secretLinkLabel: 'Format normalisé FEC / Excel comptable',
      webhookHelp:
        'Optionnel : déclenchez une alerte lorsqu’un export de stock ou lot d’écritures Perfecto est prêt.',
      webhookLink: 'https://www.make.com/en/integrations/webhooks',
      webhookLinkLabel: 'Configurer une notification (optionnel)',
    },
    popular: true,
    regions: ['Afrique', 'Bénin', 'OHADA'],
    capabilities: ['syscohada_perfecto', 'passerelle_pc_locale', 'import_export_excel_csv', 'gestion_stock'],
  },
  {
    id: 'int-ebp-ciel-local',
    slug: 'ebp-ciel-compta',
    name: 'EBP / Ciel Compta & Devis-Facturation',
    category: 'Finance, Comptabilité & Paie',
    description:
      'Synchronisation hybride (Cloud EBP ou PC Windows local) pour factures, devis, stocks et exports FEC / CSV automatisés.',
    authProtocol: 'webhook',
    setupSteps: [
      'Choisissez la passerelle poste comptable (PC Windows) ou le dossier d’échange CSV / Excel / FEC',
      'Reliez votre Coffre Geniis ou Google Drive pour déposer et récupérer vos fichiers comptables',
      'Validez les écritures et devis générés avant réimport en 1 clic dans EBP / Ciel',
    ],
    fieldGuides: {
      baseUrlHelp:
        'Laissez vide pour l’échange automatisé CSV / Excel / FEC (Coffre Geniis ou Google Drive), ou collez l’adresse de votre connecteur local.',
      baseUrlLink: 'https://www.ebp.com/',
      baseUrlLinkLabel: 'Consulter les formats d’import/export EBP',
      secretHelp:
        'Optionnel en mode fichiers normalisés. Renseignez votre clé API EBP Hub ou le jeton de passerelle locale.',
      secretLink: 'https://www.ebp.com/',
      secretLinkLabel: 'Espace client & support EBP',
      webhookHelp: 'Optionnel : URL de notification lors de la génération de nouveaux lots d’écritures.',
      webhookLink: 'https://www.make.com/en/integrations/webhooks',
      webhookLinkLabel: 'En savoir plus sur les Webhooks (optionnel)',
    },
    popular: true,
    regions: ['Europe', 'Afrique'],
    capabilities: ['devis_factures', 'import_export_fec', 'passerelle_pc_locale', 'stocks'],
  },
];

// Curated ecosystem seeds across all 24 categories so the 3,050+ directory consists of realistic, named tools
const ECOSYSTEM_SEEDS_BY_CATEGORY: Record<string, string[]> = {
  'Communication & Messagerie': [
    'Discord', 'Zoom', 'Google Meet', 'Signal Business', 'Mattermost', 'Rocket.Chat', 'Intercom Messenger',
    'Crisp Chat', 'Twilio Conversations', 'Vonage Messages', 'MessageBird', 'Infobip', 'Africa’s Talking SMS',
    'Termii SMS', 'Orange SMS API', 'Africell Gateway', 'RingCentral', 'Aircall', 'Dialpad', '8x8 Voice',
    'Front App', 'Missive', 'Proton Mail Bridge', 'Zoho Mail', 'Fastmail', 'Postmark', 'SendGrid', 'Mailgun',
    'Amazon SES', 'Resend', 'SparkPost', 'Wati WhatsApp', '360dialog', 'Respond.io', 'Trengo', 'ManyChat',
    'Chatwoot', 'JivoChat', 'LiveChat', 'Tawk.to', 'Drift', 'Webex Teams', 'Zulip', 'Matrix Element',
  ],
  'Productivité & Bureautique': [
    'Microsoft Word 365', 'Microsoft Excel 365', 'Microsoft PowerPoint', 'Microsoft OneDrive', 'Microsoft OneNote',
    'ClickUp', 'Asana', 'Trello', 'Monday.com', 'Coda', 'Linear', 'Jira', 'Basecamp', 'Todoist', 'TickTick',
    'Evernote', 'Obsidian Sync', 'Roam Research', 'Craft Docs', 'Slite', 'Confluence', 'Loom', 'Miro', 'FigJam',
    'Lucidchart', 'Whimsical', 'Smartsheet', 'Wrike', 'Teamwork', 'Shortcut', 'Height', 'Plane', 'Focalboard',
    'Calendly', 'Cal.com', 'Doodle', 'SavvyCal', 'Zoho Workplace', 'Nextcloud', 'OwnCloud', 'Dropbox', 'Box',
  ],
  'CRM & Prospection B2B': [
    'Zoho CRM', 'Close CRM', 'Copper CRM', 'Freshsales', 'Monday Sales CRM', 'Attio', 'Folk CRM', 'Nutshell',
    'SugarCRM', 'SuiteCRM', 'Dolibarr CRM', 'Axonaut', 'Sellsy', 'NoCRM.io', 'Apollo.io', 'Lemlist', 'Instantly.ai',
    'Smartlead', 'Hunter.io', 'Dropcontact', 'Kaspr', 'Lusha', 'Clearbit', 'ZoomInfo', 'Clay', 'Phantombuster',
    'Waalaxy', 'LaGrowthMachine', 'Reply.io', 'Outreach', 'Salesloft', 'Gong', 'Chorus', 'Keap', 'Capsule CRM',
    'Agile CRM', 'Insightly', 'Vtiger', 'Bitrix24', 'EspoCRM', 'Twenty CRM',
  ],
  'Finance, Comptabilité & Paie': [
    'Sage 100', 'Sage Business Cloud', 'Xero', 'Wave Accounting', 'FreshBooks', 'Zoho Books', 'Qonto', 'Shine',
    'Blank', 'Tiime', 'Indy', 'Spendesk', 'Pleo', 'Ramp', 'Brex', 'Mercury', 'Wise Business', 'Revolut Business',
    'PayFit', 'Silae', 'Deel', 'Remote.com', 'Oyster HR', 'Gusto', 'ADP', 'Rippling', 'SYSCOHADA Ledger',
    'Perfecto Compta', 'Saari Paie', 'Ciel Compta', 'EBP Comptabilité', 'Abacus ERP', 'SAP Business One',
    'Oracle NetSuite', 'Microsoft Dynamics 365', 'Dolibarr ERP', 'ERPNext', 'Akaunting', 'Invoice Ninja', 'Chargebee',
    'Recurly', 'Paddle', 'Lemon Squeezy', 'Lago Billing',
  ],
  'Mobile Money & Paiements': [
    'MTN MoMo OpenAPI', 'Moov Money Flooz', 'Orange Money WebPay', 'Celtiis Cash', 'M-Pesa Daraja', 'Airtel Money',
    'Tigo Pesa', 'Kkiapay', 'FedaPay', 'TouchPay InTouch', 'Bizao', 'DPO Group', 'Cellulant Tingg', 'Yoco',
    'Ozow', 'Monnify', 'Remita', 'Interswitch', 'SquadCo', 'PayDunya', 'LigdiCash', 'Semoa', 'PayPlug',
    'Mollie', 'Adyen', 'Checkout.com', 'Braintree', 'Square', 'GoCardless', 'SumUp', 'Viva Wallet', 'Mercado Pago',
    'Razorpay', 'Cashfree', 'PayU', 'Pix Brasil', 'UPI India', 'Alipay+', 'WeChat Pay', 'Coinbase Commerce',
    'NOWPayments', 'BTCPay Server',
  ],
  'E-Commerce & Boutiques': [
    'PrestaShop', 'Magento / Adobe Commerce', 'BigCommerce', 'Wix eCommerce', 'Squarespace Commerce', 'Square Online',
    'Ecwid', 'OpenCart', 'Shopware', 'Sylius', 'MedusaJS', 'Saleor', 'Gumroad', 'Payhip', 'Chariow', 'Maketou',
    'YouCan', 'Jumia Seller Center', 'Amazon Seller Central', 'Cdiscount Marketplace', 'Etsy', 'eBay', 'TikTok Shop',
    'Meta Commerce', 'Printful', 'Printify', 'Gelato', 'ShipStation', 'Sendcloud', 'Boxtal', 'DHL Express API',
    'FedEx API', 'UPS API', 'Chronopost', 'Colissimo', 'Gokada', 'Glovo Business', 'Yango Delivery',
  ],
  'CMS, Web & SEO': [
    'WordPress REST', 'Webflow', 'Ghost CMS', 'Strapi', 'Sanity', 'Contentful', 'Directus', 'Storyblok', 'Prismic',
    'Payload CMS', 'Drupal', 'Joomla', 'TYPO3', 'Hugo / Netlify CMS', 'Framer', 'Bubble.io', 'Carrd',
    'Google Search Console', 'Bing Webmaster Tools', 'Ahrefs', 'Semrush', 'Moz', 'Majestic', 'Screaming Frog',
    'PageSpeed Insights', 'GTmetrix', 'DataForSEO', 'Serper.dev', 'Tavily Search', 'Exa AI Search', 'Firecrawl',
    'Apify', 'Bright Data', 'Cloudflare Pages', 'IndexNow',
  ],
  'Développement, Cloud & DevOps': [
    'GitLab', 'Bitbucket', 'Vercel', 'Netlify', 'Fly.io', 'Railway', 'DigitalOcean', 'AWS Lambda', 'AWS EC2',
    'Google Cloud Run', 'Azure App Service', 'Cloudflare Workers', 'Docker Hub', 'Kubernetes API', 'Terraform Cloud',
    'Pulumi', 'CircleCI', 'GitHub Actions', 'Jenkins', 'Sentry', 'Datadog', 'New Relic', 'Grafana Cloud',
    'Prometheus', 'Better Stack', 'UptimeRobot', 'PagerDuty', 'Opsgenie', 'LaunchDarkly', 'PostHog', 'Postman',
    'Swagger / OpenAPI', 'LinearB', 'SonarCloud', 'Snyk', 'Dependabot',
  ],
  'Bases de Données & Stockage': [
    'PostgreSQL', 'MySQL', 'MariaDB', 'MongoDB Atlas', 'Redis Cloud', 'Upstash Redis', 'Neon Postgres', 'PlanetScale',
    'Turso LibSQL', 'CockroachDB', 'Pinecone', 'Qdrant', 'Weaviate', 'Milvus', 'ChromaDB', 'Pgvector',
    'Cloudflare R2', 'Amazon S3', 'Google Cloud Storage', 'Backblaze B2', 'Wasabi', 'MinIO', 'Firebase Firestore',
    'Snowflake', 'BigQuery', 'ClickHouse', 'DuckDB MotherDuck', 'Baserow', 'NocoDB', 'Grist',
  ],
  'IA, LLM & Serveurs MCP': [
    'Google Gemini AI', 'OpenAI API', 'Anthropic Claude', 'Mistral AI', 'Groq LPU', 'Cerebras', 'OpenRouter',
    'Together AI', 'Fireworks AI', 'DeepSeek', 'Cohere', 'Perplexity API', 'Hugging Face Inference', 'Replicate',
    'Fal.ai', 'ElevenLabs', 'Cartesia Voice', 'Deepgram', 'AssemblyAI', 'Runway Gen', 'Luma Dream Machine',
    'LangSmith', 'Langfuse', 'Helicone', 'E2B Cloud Sandbox', 'Modal Labs', 'Browserbase', 'Browserless',
  ],
  'Automatisation & Webhooks': [
    'Zapier', 'Make (Integromat)', 'Pipedream', 'Activepieces', 'Workato', 'Tray.io', 'IFTTT', 'Pabbly Connect',
    'Albato', 'Relay.app', 'Windmill', 'Trigger.dev', 'Inngest', 'Temporal', 'BullMQ Redis', 'Webhook.site',
    'Hookdeck', 'Svix Webhooks', 'Bardeen', 'Axiom.ai',
  ],
  'Ressources Humaines & SIRH': [
    'Lucca', 'Personio', 'Workday', 'BambooHR', 'HiBob', 'Factorial', 'CharlieHR', 'Lever', 'Greenhouse',
    'Workable', 'Ashby', 'Recruitee', 'Teamtailor', 'Welcome to the Jungle', 'LinkedIn Recruiter', 'Indeed Employer',
    'Combo (Snapshift)', 'Skello', 'Paylocity', 'Goco', 'Lattice', '15Five', 'Culture Amp', 'Alan Santé',
  ],
  'Support Client & Ticketing': [
    'Zendesk', 'Freshdesk', 'Help Scout', 'Gorgias', 'Kustomer', 'Gladly', 'ServiceNow', 'Jira Service Management',
    'Zoho Desk', 'HubSpot Service Hub', 'Dixa', 'Kayako', 'LiveAgent', 'Plain', 'Pylon', 'Typeform Support',
  ],
  'Marketing, Ads & Emailing': [
    'Mailchimp', 'Klaviyo', 'ActiveCampaign', 'ConvertKit (Kit)', 'Customer.io', 'HubSpot Marketing', 'Sarbacane',
    'MailerLite', 'GetResponse', 'Omnisend', 'Drip', 'Loops.so', 'Meta Ads Manager', 'Google Ads', 'TikTok Ads',
    'LinkedIn Ads', 'X Ads', 'Pinterest Ads', 'Snapchat Ads', 'Taboola', 'Outbrain', 'Google Tag Manager',
  ],
  'Éducation, Écoles & LMS': [
    'Canvas LMS', 'Blackboard', 'Schoology', 'Pronote', 'ÉcoleDirecte', '360Learning', 'Teachable', 'Thinkific',
    'Kajabi', 'Podia', 'Systeme.io', 'Kahoot!', 'Quizlet', 'Duolingo Schools', 'Khan Academy', 'Coursera',
    'OpenClassrooms', 'Edmodo', 'ClassDojo', 'Brightspace D2L', 'TalentLMS', 'LearnWorlds', 'Docebo',
  ],
  'Juridique, Signatures & Conformité': [
    'Yousign', 'PandaDoc', 'Dropbox Sign', 'Adobe Sign', 'Signaturit', 'Universign', 'Clio', 'Ironclad',
    'Juro', 'Contractbook', 'LegalPlace', 'Captain Contrat', 'LexisNexis', 'Doctrine.fr', 'Vanta', 'Drata',
    'Secureframe', 'OneTrust', 'Axeptio', 'Didomi',
  ],
  'Logistique, Transport & GPS': [
    'Wialon GPS', 'Samsara', 'Geotab', 'Fleetio', 'Project44', 'Shippo', 'EasyPost', 'AfterShip', '17TRACK',
    'ParcelPanel', 'Odoo Fleet', 'Uber Direct', 'Stuart Delivery', 'Maersk API', 'CMA CGM API', 'Bolloré Logistics',
    'Flexport', 'Freightos', 'Route4Me', 'OptimoRoute', 'Onfleet',
  ],
  'Santé, Cliniques & Télémedecine': [
    'Doctolib Pro', 'Maiia', 'Medesk', 'SimplePractice', 'Jane App', 'DrChrono', 'Athenahealth', 'Epic FHIR',
    'Cerner FHIR', 'OpenMRS', 'Dhis2', 'KoboToolbox', 'ODK Central', 'Veeva Vault', 'Healthie',
  ],
  'Immobilier, BTP & Architecture': [
    'Autodesk Construction Cloud', 'Procore', 'PlanGrid', 'Fieldwire', 'Archicad BIMcloud', 'Revit Cloud',
    'Buildertrend', 'CoConstruct', 'Hector Immobilier', 'Apimo', 'Rentila', 'AppFolio', 'Buildium', 'Yardi',
    'Airbnb Host API', 'Booking.com Connectivity', 'Lodgify', 'Guesty',
  ],
  'Réseaux Sociaux & Contenus': [
    'Instagram Graph API', 'Facebook Pages', 'LinkedIn Company API', 'X (Twitter) v2', 'YouTube Data API',
    'TikTok Content Posting', 'Threads API', 'Bluesky ATProto', 'Mastodon', 'Buffer', 'Hootsuite', 'Sprout Social',
    'Later', 'Metricool', 'Canva Connect', 'Figma API', 'Adobe Creative Cloud', 'Cloudinary', 'Mux Video',
  ],
  'Analytique, BI & Reporting': [
    'Google Analytics 4', 'Looker Studio', 'Power BI', 'Tableau', 'Metabase', 'Mixpanel', 'Amplitude', 'Heap',
    'Plausible', 'Matomo', 'Fathom Analytics', 'Segment', 'RudderStack', 'Fivetran', 'Airbyte', 'dbt Cloud',
    'Superset', 'Redash',
  ],
  'Cybersécurité & Identité': [
    'Cloudflare Zero Trust', 'Auth0', 'Okta', 'Keycloak', 'Clerk', 'WorkOS', '1Password Connect', 'Bitwarden Secrets',
    'HashiCorp Vault', 'Wazuh SIEM', 'CrowdStrike', 'SentinelOne', 'Snyk Security', 'SonarQube', 'HaveIBeenPwned',
    'VirusTotal', 'Shodan', 'CrowdSec',
  ],
  'AgriTech, Industrie & IoT': [
    'The Things Network (LoRaWAN)', 'AWS IoT Core', 'HiveMQ MQTT', 'EMQX', 'ThingsBoard', 'Blynk IoT',
    'Home Assistant', 'Arduino Cloud', 'Siemens MindSphere', 'Ignition SCADA', 'John Deere Operations',
    'Climate FieldView', 'OpenWeatherMap', 'Copernicus Sentinel',
  ],
  'Hôtellerie, Restauration & Événements': [
    'Toast POS', 'Square POS', 'Lightspeed Restaurant', 'SumUp POS', 'Zelty', 'L’Addition', 'TheFork Manager',
    'OpenTable', 'Mews PMS', 'Cloudbeds', 'Opera PMS', 'Eventbrite', 'Luma Events', 'Billetweb', 'Weezevent',
  ],
};

// Regional & Enterprise Sub-adapters matrix that cleanly expands the catalog beyond 3,050 unique connectors
const ECOSYSTEM_MODULES_SUFFIXES: { suffix: string; cap: string; proto: IntegrationAuthProtocol }[] = [
  { suffix: 'REST API', cap: 'rest_api', proto: 'api_key' },
  { suffix: 'Webhook Temps Réel', cap: 'realtime_webhook', proto: 'webhook' },
  { suffix: 'Synchronisation Contacts & CRM', cap: 'sync_contacts', proto: 'api_key' },
  { suffix: 'Export Factures & PDF', cap: 'export_billing', proto: 'api_key' },
  { suffix: 'Connecteur OAuth / Bridge', cap: 'oauth_bridge', proto: 'oauth2' },
];

let cachedFullCatalog: IntegrationCatalogItem[] | null = null;

function slugify(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getIntegrationsCatalog3000(): IntegrationCatalogItem[] {
  if (cachedFullCatalog) return cachedFullCatalog;

  const bySlug = new Map<string, IntegrationCatalogItem>();
  for (const item of FLAGSHIP_INTEGRATIONS) {
    bySlug.set(item.slug, item);
  }

  // 1. Add all base curated tools across 24 categories
  const baseApps: Array<{ name: string; category: string }> = [];
  for (const [category, names] of Object.entries(ECOSYSTEM_SEEDS_BY_CATEGORY)) {
    for (const name of names) {
      baseApps.push({ name, category });
      const slug = slugify(name);
      if (!bySlug.has(slug)) {
        const isWebhook = /webhook|hook|ifttt|make|zapier/i.test(name);
        const isOAuth = /google|microsoft|oauth|auth0|okta|salesforce|quickbooks|hubspot|zoom|canva|figma|linkedin|youtube|instagram|facebook|tiktok/i.test(name);
        const isMcp = /mcp|langchain|langfuse/i.test(name);
        bySlug.set(slug, {
          id: `int-${slug}`,
          slug,
          name,
          category,
          description: `Connecteur natif ${name} : déclencheurs, actions automatisées et synchronisation sécurisée pour vos agents Geniis.`,
          authProtocol: isMcp ? 'mcp_rest' : isWebhook ? 'webhook' : isOAuth ? 'oauth2' : 'api_key',
          setupSteps: [
            `Sélectionnez « ${name} » et choisissez le mode d’authentification`,
            'Collez votre clé API / URL Webhook ou autorisez OAuth en 1 clic',
            'Testez la connexion et assignez les permissions à vos agents',
          ],
          popular: false,
          regions: ['Global'],
          capabilities: ['actions_api', 'webhooks', 'delegation_ia'],
        });
      }
    }
  }

  // 2. Expand into specialized action/module connectors (> 3,050 total) so users find exact sub-integrations
  // (e.g., "Stripe · Webhook Temps Réel", "HubSpot · Synchronisation Contacts & CRM", etc.)
  const allBaseNames = Array.from(bySlug.values()).map((i) => ({ name: i.name, category: i.category }));
  for (const base of allBaseNames) {
    for (const mod of ECOSYSTEM_MODULES_SUFFIXES) {
      if (bySlug.size >= 3120) break;
      const fullName = `${base.name} · ${mod.suffix}`;
      const slug = slugify(fullName);
      if (!bySlug.has(slug)) {
        bySlug.set(slug, {
          id: `int-${slug}`,
          slug,
          name: fullName,
          category: base.category,
          description: `Module natif ${mod.suffix} pour ${base.name} — prêt à l’emploi en moins de 30 secondes.`,
          authProtocol: mod.proto,
          setupSteps: [
            `Activez le module ${mod.suffix} pour ${base.name}`,
            mod.proto === 'webhook'
              ? 'Copiez l’URL Webhook chiffrée générée par Geniis'
              : 'Collez votre jeton API ou autorisez la connexion',
            'Validez avec le bouton « Tester & Activer »',
          ],
          popular: false,
          regions: ['Global'],
          capabilities: [mod.cap, 'automation_geniis'],
        });
      }
    }
    if (bySlug.size >= 3120) break;
  }

  cachedFullCatalog = Array.from(bySlug.values());
  return cachedFullCatalog;
}

export function searchIntegrationsCatalog(params: {
  query?: string;
  category?: string;
  protocol?: IntegrationAuthProtocol | 'all';
  popularOnly?: boolean;
  limit?: number;
  offset?: number;
}): {
  items: IntegrationCatalogItem[];
  totalCatalogCount: number;
  filteredCount: number;
} {
  const all = getIntegrationsCatalog3000();
  const q = (params.query || '').trim().toLowerCase();
  const cat = (params.category || '').trim();
  const proto = params.protocol || 'all';

  let filtered = all;
  if (params.popularOnly) {
    filtered = filtered.filter((item) => item.popular);
  }
  if (cat && cat !== 'ALL') {
    filtered = filtered.filter((item) => item.category === cat);
  }
  if (proto !== 'all') {
    filtered = filtered.filter((item) => item.authProtocol === proto);
  }
  if (q) {
    filtered = filtered.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.slug.includes(q),
    );
  }

  const offset = Math.max(0, Number(params.offset) || 0);
  const limit = Math.min(120, Math.max(1, Number(params.limit) || 48));

  return {
    items: filtered.slice(offset, offset + limit),
    totalCatalogCount: all.length,
    filteredCount: filtered.length,
  };
}

export const INTEGRATION_RECIPES: IntegrationRecipe[] = [
  {
    id: 'recipe-whatsapp-devis-feexpay',
    title: 'WhatsApp → Devis PDF → Paiement Mobile Money',
    summary:
      'Un client demande un devis sur WhatsApp ; l’Essaim Commercial + Compta génère le PDF et envoie un lien FeexPay/Wave.',
    triggerAppSlug: 'whatsapp-business-cloud',
    actionAppSlugs: ['feexpay-mobile-money', 'google-sheets'],
    category: 'Ventes & Encaissement',
    estimatedSetupSeconds: 30,
  },
  {
    id: 'recipe-gmail-notion-slack',
    title: 'Gmail → Résumé IA → Notion & Alerte Slack',
    summary:
      'Chaque e-mail client prioritaire est résumé, classé dans votre base Notion et notifié dans Slack.',
    triggerAppSlug: 'google-gmail',
    actionAppSlugs: ['notion', 'slack'],
    category: 'Productivité',
    estimatedSetupSeconds: 25,
  },
  {
    id: 'recipe-shopify-sav-whatsapp',
    title: 'Shopify Commande → Facture & Suivi WhatsApp',
    summary:
      'À chaque commande Shopify, l’agent envoie la confirmation et le suivi de livraison sur WhatsApp.',
    triggerAppSlug: 'shopify',
    actionAppSlugs: ['whatsapp-business-cloud', 'pennylane'],
    category: 'E-Commerce',
    estimatedSetupSeconds: 30,
  },
  {
    id: 'recipe-classroom-parent-bilan',
    title: 'Google Classroom → Correction & Bilan Parent',
    summary:
      'Les devoirs déposés sont corrigés selon le programme officiel avec bilan envoyé aux parents.',
    triggerAppSlug: 'google-classroom',
    actionAppSlugs: ['whatsapp-business-cloud', 'google-drive'],
    category: 'Éducation',
    estimatedSetupSeconds: 20,
  },
  {
    id: 'recipe-compta-cloud-sage-odoo',
    title: 'Compta Cloud (Sage / Odoo / QuickBooks) → Devis & Stock',
    summary:
      'Lecture des stocks en direct, création automatique de devis/factures et synchronisation des écritures comptables via API REST / OAuth2.',
    triggerAppSlug: 'sage-business-cloud',
    actionAppSlugs: ['odoo-erp', 'quickbooks-online'],
    category: 'Finance & Comptabilité Cloud',
    estimatedSetupSeconds: 30,
  },
  {
    id: 'recipe-compta-locale-saari-perfecto',
    title: 'Compta Locale PC (Sage Saari / Perfecto) → Coffre & Drive',
    summary:
      'Passerelle locale comptable ou échange automatisé CSV / Excel / FEC via le Coffre Geniis ou Google Drive pour réimporter devis et écritures en 1 clic.',
    triggerAppSlug: 'sage-100-saari-local',
    actionAppSlugs: ['perfecto-compta-local', 'google-drive'],
    category: 'Comptabilité Locale Windows',
    estimatedSetupSeconds: 30,
  },
  {
    id: 'recipe-webhook-crm-github',
    title: 'Webhook Universel → HubSpot / CRM / GitHub',
    summary:
      'Reliez n8n, Make, Zapier ou votre ERP interne pour déclencher vos agents Geniis en temps réel.',
    triggerAppSlug: 'n8n-automation',
    actionAppSlugs: ['hubspot-crm', 'github'],
    category: 'Développement & Ops',
    estimatedSetupSeconds: 20,
  },
];
