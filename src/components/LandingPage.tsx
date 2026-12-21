import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Bot,
  Building2,
  Check,
  ChevronDown,
  Cpu,
  CreditCard,
  Eye,
  FileCheck2,
  Globe2,
  GraduationCap,
  HelpCircle,
  Layers,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Moon,
  Phone,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type {
  FreeTierEconomyConfig,
  PlanTierSpec,
  SeoLocalPage,
  SiteFaqItem,
  SitePublicSettings,
  SupportedLanguage,
  ThemeMode,
} from '../shared/types';
import {
  formatStorageQuotaLabel,
  getDisplayOptionsForPlan,
  resolvePlanEntitlements,
} from '../shared/planCapabilities';
import { getUiTexts } from '../lib/i18n';
import { formatCurrencyAmount, type SupportedCurrency } from '../lib/localeCurrency';
import { LocaleCurrencySelector } from './LocaleCurrencySelector';
import type { LegalDocTab } from './LegalPagesView';
import { useBodyScrollLock } from '../lib/scrollLock';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import { trackSiteAction, trackSiteImpression } from '../lib/siteTracker';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { AppsDownloadHubContent, OfflineIndicator, PWAInstallButton } from './PWAInstallControls';
import {
  HeroAnimatedScene,
  PedagogyAnimatedScene,
  SecurityVaultAnimatedScene,
  StudioEngineeringAnimatedScene,
  WorldProfessionsAnimatedScene,
} from './LandingAnimatedScenes';
import { SmartBrandLogo } from './SmartBrandLogo';

interface LandingPageProps {
  onOpenAuth: (mode: 'signup' | 'signin') => void;
  onOpenLegal: (tab: LegalDocTab) => void;
  onEnterWorkspaceIfAuthenticated?: () => void;
  isAuthenticated: boolean;
  theme: ThemeMode;
  onToggleTheme: () => void;
  language: SupportedLanguage;
  currency: SupportedCurrency;
  detectedCountryLabel: string;
  onChangeLanguage: (lang: SupportedLanguage) => void;
  onChangeCurrency: (curr: SupportedCurrency) => void;
  onResetAutoLocale: () => void;
  siteSettings?: SitePublicSettings | null;
  faqs?: SiteFaqItem[];
  localPages?: SeoLocalPage[];
  plans?: any[];
  economyConfig?: FreeTierEconomyConfig | null;
  onSelectPlan?: (planId: string) => void;
  onOpenLocalPage?: (countryCode: string, slug: string) => void;
  onOpenSpotlight?: () => void;
  onSignOut?: () => void;
}

const DEFAULT_PLANS: PlanTierSpec[] = [
  {
    id: 'free',
    name: 'Découverte',
    monthlyPriceEur: 0,
    monthlyPriceXof: 0,
    maxAgents: 15,
    monthlyIncludedCredits: 50,
    maxOrganizations: 1,
    byomAllowed: false,
    digitalTwinAllowed: false,
    highlights: [
      'Jusqu’à 15 agents spécialisés actifs',
      '50 crédits mensuels inclus',
      'Illustrations et schémas vectoriels SVG 100% gratuits',
    ],
  },
  {
    id: 'starter',
    name: 'Starter',
    monthlyPriceEur: 19,
    monthlyPriceXof: 12500,
    maxAgents: 35,
    monthlyIncludedCredits: 150,
    maxOrganizations: 2,
    byomAllowed: true,
    digitalTwinAllowed: false,
    highlights: [
      'Jusqu’à 35 agents spécialisés actifs',
      '150 crédits mensuels + modèles IA externes',
      'Coffre documentaire chiffré & exports PDF, Word, Excel',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    monthlyPriceEur: 49,
    monthlyPriceXof: 32000,
    maxAgents: 80,
    monthlyIncludedCredits: 500,
    maxOrganizations: 5,
    byomAllowed: true,
    digitalTwinAllowed: true,
    highlights: [
      '80 agents multi-métiers coordonnés',
      'Audit visibilité web complet & Atelier technique',
      'Simulateur d’activité & connecteurs de sites web',
    ],
  },
  {
    id: 'business',
    name: 'Business',
    monthlyPriceEur: 119,
    monthlyPriceXof: 78000,
    maxAgents: 200,
    monthlyIncludedCredits: 1500,
    maxOrganizations: 15,
    byomAllowed: true,
    digitalTwinAllowed: true,
    highlights: [
      '200 agents & générateur d’organigramme complet',
      'Connexion multi-appareils sans limite',
      'Support prioritaire & gestion multi-équipes',
    ],
  },
  {
    id: 'business_plus',
    name: 'Business+',
    monthlyPriceEur: 249,
    monthlyPriceXof: 163000,
    maxAgents: 500,
    monthlyIncludedCredits: 3500,
    maxOrganizations: 40,
    byomAllowed: true,
    digitalTwinAllowed: true,
    highlights: [
      '500 agents & gouvernance par rôles avancée',
      'Bibliothèque d’équipe privée avec modération',
      'Facturation multi-devises & engagement de service',
    ],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    monthlyPriceEur: 590,
    monthlyPriceXof: 387000,
    maxAgents: 2000,
    monthlyIncludedCredits: 12000,
    maxOrganizations: 200,
    byomAllowed: true,
    digitalTwinAllowed: true,
    highlights: [
      'Déploiement dédié & volumes sur mesure',
      'Connecteurs IA privés et locaux illimités',
      'Accompagnement sécurité, audit & conformité',
    ],
  },
];

interface SectorCatalogGroup {
  id: string;
  sector: string;
  audience: string;
  description: string;
  professions: string[];
}

const WORLD_PROFESSIONS_BY_SECTOR: SectorCatalogGroup[] = [
  {
    id: 'direction',
    sector: 'Direction, Stratégie & Gestion',
    audience: 'PME, Grands Groupes & Indépendants',
    description:
      'Pilotez vos départements, vos plans trimestriels, vos comptes rendus de direction et votre coordination interne.',
    professions: [
      'Directeur général adjoint',
      'Directeur marketing & croissance',
      'Chef de projet opérationnel',
      'Responsable qualité & processus',
      'Assistant de direction exécutif',
      'Analyste stratégique',
    ],
  },
  {
    id: 'education',
    sector: 'Éducation, Tutorat & Formation',
    audience: 'Familles, Élèves, Écoles & Universités',
    description:
      'Explication pédagogique des cours, accompagnement socratique adapté aux programmes scolaires de chaque pays et assistance complète pour les enseignants.',
    professions: [
      'Répétiteur scolaire adaptatif',
      'Assistant enseignant & gestion de classe',
      'Explication pédagogique des cours',
      'Conseiller d’orientation académique',
      'Concepteur de parcours de formation',
      'Tuteur langues étrangères & examens',
      'Préparateur concours & certifications',
    ],
  },
  {
    id: 'finance_law',
    sector: 'Finance, Droit & Conformité',
    audience: 'Directions Financières, Cabinets & Entrepreneurs',
    description:
      'Structuration de pièces contractuelles, veille réglementaire datée, pré-comptabilité et contrôle budgétaire sous validation humaine.',
    professions: [
      'Assistant veille & dossiers juridiques',
      'Analyste financier & trésorerie',
      'Gestionnaire administratif & facturation',
      'Chargé de conformité réglementaire',
      'Préparateur d’appels d’offres',
      'Auditeur documentaire interne',
    ],
  },
  {
    id: 'health_care',
    sector: 'Santé, Social & Paramédical',
    audience: 'Cabinets, Cliniques & Structures Médico-Sociales',
    description:
      'Secrétariat structuré, organisation de plannings et synthèses administratives non médicales avec garde-fous stricts.',
    professions: [
      'Assistant organisationnel santé',
      'Coordinateur administratif de cabinet',
      'Documentaliste scientifique sourcé',
      'Chargé d’accueil & suivi rendez-vous',
      'Rédacteur de notices d’information patient',
      'Gestionnaire qualité établissement',
    ],
  },
  {
    id: 'tech_creative',
    sector: 'Ingénierie, Numérique & Création',
    audience: 'Studios, Agences, Éditeurs & Développeurs',
    description:
      'Équipe de tournage et de production, audits web complets, ateliers de correctifs logiciels avec point de restauration, design vectoriel et dossiers multimédias.',
    professions: [
      'Équipe de tournage et de production',
      'Ingénieur logiciel & déploiement contrôlé',
      'Auditeur visibilité & référencement web',
      'Designer graphique & identité visuelle',
      'Rédacteur & directeur éditorial',
      'Scénariste vidéo & présentations',
      'Webmaster WordPress / Shopify / Webflow',
    ],
  },
  {
    id: 'commerce_trades',
    sector: 'Commerce, Industrie, Artisanat & Services',
    audience: 'Commerçants, Artisans, Logistique & BTP',
    description:
      'Devis structurés, fiches produits multilingues, suivi fournisseurs, relation client locale et gestion des plannings terrain.',
    professions: [
      'Responsable e-commerce & fiches catalogue',
      'Chargé relation client multilingue',
      'Planificateur logistique & achats',
      'Assistant chiffrage & devis artisanat / BTP',
      'Coordinateur import-export & douanes',
      'Conseiller immobilier & gestion locative',
    ],
  },
  {
    id: 'data_cyber_gps',
    sector: 'Analyse DATA, Cybersécurité & Tracking GPS',
    audience: 'PME Data-Driven, RSSI/SOC, Gestionnaires de Flotte & IoT',
    description:
      'Pipelines ETL & tableaux de bord Power BI/Metabase, détection SOC Wazuh & audits OWASP, suivi temps réel de flottes GPS Traccar/Wialon et alertes géofencing 24/7.',
    professions: [
      'Data Analyst Power BI / Metabase & SQL',
      'Data Engineer ETL / BigQuery & Prévisions IA',
      'Analyste SOC N1/N2 & Détection SIEM Wazuh',
      'Pentester Web / API OWASP & RSSI ISO 27001',
      'Responsable Flotte & Tracking GPS Temps Réel',
      'Opérateur Géofencing, Carburant & IoT MQTT',
    ],
  },
];

interface LandingFaqEntry {
  q: string;
  a: string;
  category: string;
}

const FAQ_CATEGORIES = [
  'Toutes',
  'Général & Métiers',
  'Éducation & Studios',
  'Sécurité & Gouvernance',
  'Tarifs & Crédits',
  'Applications & Technique',
] as const;

const FAQ_ITEMS: LandingFaqEntry[] = [
  {
    category: 'Général & Métiers',
    q: 'Comment fonctionne le principe « 1 poste = 1 agent » dans mon entreprise ?',
    a: 'Chaque poste recruté (Comptable, Conducteur de travaux BTP, Répétiteur, Directeur Commercial...) déploie automatiquement son propre agent IA dédié, avec avatar culturel, horaires et missions automatiques. Si vous licenciez un agent, son poste déployé est supprimé de partout tout en gardant le métier intact dans le catalogue.',
  },
  {
    category: 'Général & Métiers',
    q: 'Les 199+ métiers du monde sont-ils protégés et personnalisables ?',
    a: 'Le catalogue mondial regroupe 24 départements et 29 secteurs préconfigurés. Les fiches métiers officielles sont protégées par l’administration afin de ne jamais être altérées par erreur, tandis que vous pouvez créer librement des postes adaptés à votre organisation en un clic.',
  },
  {
    category: 'Général & Métiers',
    q: 'La plateforme convient-elle autant aux grandes entreprises qu’aux particuliers ?',
    a: 'Oui. Un particulier ou une famille peut activer un répétiteur scolaire ou un assistant personnel en quelques secondes. Une entreprise peut structurer plusieurs départements, gérer ses équipes mixtes humains + IA et imposer une validation humaine hiérarchique.',
  },
  {
    category: 'Éducation & Studios',
    q: 'Que propose l’espace Répétiteur & Assistant Enseignant ?',
    a: 'Le Répétiteur pratique l’explication pédagogique socratique conforme au programme officiel de chaque pays, analyse les photos d’exercices et propose quiz vocaux et contrôle parental. L’Assistant Enseignant prépare les séances, corrige les copies par lot et exporte les bulletins PDF/XLSX.',
  },
  {
    category: 'Éducation & Studios',
    q: 'Quels livrables peuvent générer le Studio Créatif, SEO et Développeur ?',
    a: 'Vos agents génèrent des dossiers PDF scellés, Word (.docx), Excel (.xlsx), PowerPoint (.pptx), storyboards vidéo, SVG et audio WAV. L’Atelier SEO exécute des audits techniques en 32 points et l’Atelier Développeur produit des correctifs avec diff unifié et rollback instantané.',
  },
  {
    category: 'Sécurité & Gouvernance',
    q: 'Comment mes données, documents et accès sont-ils protégés ?',
    a: 'Chaque organisation ou foyer dispose d’un espace hermétiquement isolé avec chiffrement des secrets et coffre documentaire privé. L’accès est sécurisé par double authentification (2FA TOTP ou e-mail) et aucune donnée n’est jamais revendue ni utilisée à des fins publicitaires.',
  },
  {
    category: 'Sécurité & Gouvernance',
    q: 'Comment fonctionne la matrice de risque A à E et la validation humaine ?',
    a: 'Chaque tâche est classée de A (lecture/brouillon) à E (acte critique ou financier). Dès qu’une action implique une publication externe, un paiement ou un domaine réglementé (Santé, Droit, Finance), l’agent s’arrête et attend votre approbation explicite.',
  },
  {
    category: 'Tarifs & Crédits',
    q: 'Quelle est la différence entre crédits mensuels inclus et crédits achetés ?',
    a: 'Votre abonnement fournit chaque mois des crédits mensuels consommés en priorité. Les crédits achetés à la carte sont permanents et n’expirent jamais : ils prennent le relais uniquement si la dotation mensuelle est épuisée.',
  },
  {
    category: 'Tarifs & Crédits',
    q: 'Puis-je augmenter mon nombre d’agents ou changer de forfait à tout moment ?',
    a: 'Oui. Vous pouvez changer de forfait à tout moment ou ajouter des emplacements individuels (+1 agent) directement depuis l’onglet Recrutement sans perdre vos agents actifs ni vos documents.',
  },
  {
    category: 'Applications & Technique',
    q: 'Comment fonctionnent les applications Windows, macOS, Linux, Android et iPhone ?',
    a: 'Installez la plateforme en fenêtre native sur PC/Mac (via nos installateurs .cmd / .command / .sh) ou sur mobile Android & iPhone (PWA hors-ligne et manifest Capacitor), avec liaison directe au Compagnon pour piloter vos logiciels et sites autorisés.',
  },
  {
    category: 'Applications & Technique',
    q: 'Puis-je connecter mes propres clés API ou modèles IA privés (BYOM) ?',
    a: 'Oui, dès le forfait Starter, le routeur BYOM permet de connecter vos propres modèles cloud ou locaux chiffrés (OpenAI, Anthropic, Mistral, Ollama/vLLM...) et d’assigner un moteur spécifique par poste.',
  },
  {
    category: 'Tarifs & Crédits',
    q: 'Comment fonctionne le Mode Économie (Gratuit) et comment évitez-vous les coûts IA imprévus ?',
    a: 'Par défaut, les comptes gratuits utilisent le Mode Économie (0 crédit) : Micro + Voix Navigateur gratuite, recherche documentaire locale rapide, modèles gratuits et priorité automatique à votre clé personnelle BYOM (0 crédit plateforme). Aucun repli payant n’est jamais déclenché sans votre accord explicite.',
  },
  {
    category: 'Tarifs & Crédits',
    q: 'Quelles sont les limites entre Mode Économie (Gratuit) et Mode Premium (Voix Live, RAG, Essaims) ?',
    a: 'En Mode Économie (Découverte), la Voix Navigateur et la recherche documentaire locale coûtent 0 crédit, les tâches proactives planifiées sont espacées d’au moins 60 min (3 actives max) et les essaims à 2/jour. Avec un forfait payant, un Pass 24h ou votre clé BYOM, vous débloquez la Voix Live HD (<400 ms, plafonnée en durée), la recherche sémantique avancée avec cache et la planification dès 15 min.',
  },
  {
    category: 'Général & Métiers',
    q: 'Comment fonctionnent les langues, les devises et les fuseaux horaires ?',
    a: 'La langue et la devise (20 devises internationales dont EUR, USD, FCFA, GBP, CAD, MAD...) s’adaptent automatiquement à votre appareil sans aucun traçage externe, avec choix manuel libre à tout moment.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  onOpenAuth,
  onOpenLegal,
  onEnterWorkspaceIfAuthenticated,
  isAuthenticated,
  theme,
  onToggleTheme,
  language,
  currency,
  detectedCountryLabel,
  onChangeLanguage,
  onChangeCurrency,
  onResetAutoLocale,
  siteSettings,
  faqs,
  localPages,
  plans,
  economyConfig,
  onSelectPlan,
  onOpenLocalPage,
  onOpenSpotlight,
  onSignOut,
}) => {
  const activePlans = (plans && plans.length > 0) ? plans : DEFAULT_PLANS;
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [faqCategory, setFaqCategory] = useState<string>('Toutes');
  const [faqQuery, setFaqQuery] = useState('');
  const [activeSectorId, setActiveSectorId] = useState<string>(WORLD_PROFESSIONS_BY_SECTOR[0].id);
  const [showContactModal, setShowContactModal] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactSubject, setContactSubject] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactStatus, setContactStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [contactFeedback, setContactFeedback] = useState('');

  useBodyScrollLock(showContactModal);

  const texts = getUiTexts(language, 'simple');
  const brandName = siteSettings?.siteName || 'Geniis';
  const activeSector =
    WORLD_PROFESSIONS_BY_SECTOR.find((s) => s.id === activeSectorId) || WORLD_PROFESSIONS_BY_SECTOR[0];

  const displayedFaqs = useMemo<LandingFaqEntry[]>(() => {
    if (faqs && faqs.length > 0) {
      const isLegacy4 =
        faqs.length <= 4 &&
        faqs.every((f) => /^faq-[1-4]$/.test(f.id) || f.question.includes('Convient-elle autant'));
      if (!isLegacy4) {
        return faqs.map((f) => ({
          q: f.question,
          a: f.answer,
          category: f.category || 'Général & Métiers',
        }));
      }
    }
    return FAQ_ITEMS;
  }, [faqs]);

  const filteredFaqs = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    return displayedFaqs.filter((item) => {
      if (faqCategory !== 'Toutes') {
        const cat = item.category.toLowerCase();
        const sel = faqCategory.toLowerCase();
        if (cat !== sel && !sel.includes(cat) && !cat.includes(sel.split(' ')[0])) {
          return false;
        }
      }
      if (!q) return true;
      return `${item.q} ${item.a} ${item.category}`.toLowerCase().includes(q);
    });
  }, [displayedFaqs, faqCategory, faqQuery]);

  const socialEntries: { id: string; label: string; url: string }[] = siteSettings
    ? [
        { id: 'facebook', label: 'Facebook', url: siteSettings.socialLinks.facebookUrl },
        { id: 'x', label: 'X (Twitter)', url: siteSettings.socialLinks.xUrl },
        { id: 'linkedin', label: 'LinkedIn', url: siteSettings.socialLinks.linkedinUrl },
        { id: 'instagram', label: 'Instagram', url: siteSettings.socialLinks.instagramUrl },
        { id: 'youtube', label: 'YouTube', url: siteSettings.socialLinks.youtubeUrl },
        { id: 'tiktok', label: 'TikTok', url: siteSettings.socialLinks.tiktokUrl },
        { id: 'telegram', label: 'Telegram', url: siteSettings.socialLinks.telegramUrl },
        { id: 'whatsapp', label: 'WhatsApp', url: siteSettings.socialLinks.whatsappChannelUrl },
      ].filter((s) => Boolean(s.url && s.url.startsWith('http')))
    : [];

  const renderSocialIcon = (id: string) => {
    switch (id) {
      case 'facebook':
        return (
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
            <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.6-1.5H17V5c-.3 0-1.4-.1-2.6-.1-2.6 0-4.4 1.6-4.4 4.5V11H7.3v3H10v8h3.5z" />
          </svg>
        );
      case 'x':
        return (
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
          </svg>
        );
      case 'linkedin':
        return (
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
            <path d="M6.94 8.5H3.56V19.5H6.94V8.5ZM5.25 3.5C4.14 3.5 3.25 4.39 3.25 5.5C3.25 6.6 4.14 7.5 5.25 7.5C6.35 7.5 7.25 6.6 7.25 5.5C7.25 4.39 6.35 3.5 5.25 3.5ZM20.44 13.02C20.44 9.88 18.76 8.22 16.16 8.22C14.37 8.22 13.48 9.2 13.02 9.93V8.5H9.65C9.7 9.48 9.65 19.5 9.65 19.5H13.02V13.36C13.02 13.02 13.05 12.69 13.15 12.45C13.42 11.78 14.03 11.09 15.07 11.09C16.41 11.09 17.06 12.11 17.06 13.6V19.5H20.44V13.02Z" />
          </svg>
        );
      case 'instagram':
        return (
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
            <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
            <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
          </svg>
        );
      case 'youtube':
        return (
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
            <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31.2 31.2 0 0 0 0 12a31.2 31.2 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1A31.2 31.2 0 0 0 24 12a31.2 31.2 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z" />
          </svg>
        );
      case 'tiktok':
        return (
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
            <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.81a8.26 8.26 0 0 0 4.76 1.5V6.86a4.85 4.85 0 0 1-1-.17z" />
          </svg>
        );
      case 'telegram':
        return (
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
            <path d="M21.94 4.66a1.1 1.1 0 0 0-1.15-.18L3.08 11.4a1.1 1.1 0 0 0 .06 2.06l4.47 1.46 1.69 5.3a1 1 0 0 0 1.72.37l2.52-2.78 4.46 3.29a1.1 1.1 0 0 0 1.72-.65l2.53-14.6a1.1 1.1 0 0 0-.31-1.19zM9.42 14.37l7.97-5.02-6.13 6.08-.34 2.98-1.5-4.04z" />
          </svg>
        );
      case 'whatsapp':
        return (
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
            <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.2h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm5.79 14.12c-.24.68-1.42 1.31-1.97 1.39-.51.07-1.16.1-1.87-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07s.76-2.18 1.04-2.48c.27-.3.6-.37.8-.37h.58c.19 0 .44-.07.69.53.25.6.86 2.09.94 2.24.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.39-.45.52-.15.15-.3.31-.13.61.18.3.78 1.28 1.67 2.08 1.15 1.02 2.11 1.34 2.41 1.49.3.15.48.12.66-.07.17-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.34.08.13.08.73-.16 1.41z" />
          </svg>
        );
      default:
        return <Globe2 className="w-4 h-4" />;
    }
  };

  const { platform: detectedClientOs, canInstallNatively, promptInstall } = usePWAInstall();

  useEffect(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return;
    const targets = Array.from(document.querySelectorAll<HTMLElement>('[data-track-impression]'));
    if (targets.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || entry.intersectionRatio < 0.2) continue;
          const el = entry.target as HTMLElement;
          const targetKey = el.dataset.trackImpression;
          if (!targetKey) continue;
          trackSiteImpression({
            targetKey,
            actionLabel: el.dataset.impressionLabel || targetKey,
            serviceName: el.dataset.impressionService || 'landing',
            path: '/',
          });
          observer.unobserve(el);
        }
      },
      { threshold: [0.25] },
    );

    for (const el of targets) observer.observe(el);
    return () => observer.disconnect();
  }, [activePlans.length]);

  const copyrightDisplay = (() => {
    const base = siteSettings?.renderedCopyright || `© ${new Date().getFullYear()} ${brandName}`;
    if (/genuis box/i.test(base)) return base;
    return `${base} · Propriété du groupe Genuis Box · Développé par ${siteSettings?.developerCreditName || 'Genuis Box'}`;
  })();

  const handleSubmitContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactStatus('sending');
    setContactFeedback('');
    try {
      await apiFetch('/api/site/contact', {
        method: 'POST',
        body: JSON.stringify({
          senderName: contactName,
          senderEmail: contactEmail,
          subject: contactSubject || `Demande · ${brandName}`,
          message: contactMessage,
          sourceChannel: 'landing_modal',
        }),
      });
      setContactStatus('sent');
      setContactFeedback('Votre message a bien été transmis à notre équipe.');
      trackSiteAction({
        eventType: 'contact_submitted',
        actionLabel: 'Envoi formulaire contact',
        goalName: 'conversion_completed',
        serviceName: 'contact',
      });
      setContactName('');
      setContactEmail('');
      setContactSubject('');
      setContactMessage('');
    } catch (err: any) {
      if (isActionCancelled(err)) {
        setContactStatus('idle');
        return;
      }
      setContactStatus('error');
      setContactFeedback(err?.message || 'Erreur lors de l’envoi.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract: strictly 3 zones separated by gap-8 with right-aligned icon controls */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 shadow-sm">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-20 sm:h-[88px] flex items-center justify-between gap-4 lg:gap-8">
          <a
            href="#top"
            className="flex items-center gap-3 font-display font-bold text-lg tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 min-w-[170px] h-16 sm:h-20 group"
          >
            {(() => {
              const mode = siteSettings?.seoConfig?.brandDisplayMode || 'logo_only';
              const hasLogo = Boolean(siteSettings?.logoUrl || siteSettings?.logoUrlLight || siteSettings?.logoUrlDark);
              const size = siteSettings?.seoConfig?.brandLogoSize || 'standard';
              const logoHeightClass =
                size === 'large'
                  ? 'h-16 sm:h-[76px] max-w-[380px]'
                  : size === 'compact'
                    ? 'h-10 sm:h-12 max-w-[220px]'
                    : 'h-15 sm:h-[68px] max-w-[340px]';

              if (hasLogo && mode === 'logo_only') {
                return (
                  <SmartBrandLogo
                    src={siteSettings?.logoUrl}
                    logoUrlLight={siteSettings?.logoUrlLight || siteSettings?.logoUrl}
                    logoUrlDark={siteSettings?.logoUrlDark || siteSettings?.logoUrl}
                    theme={theme}
                    alt={brandName}
                    width={240}
                    height={72}
                    className={`${logoHeightClass} w-auto object-contain transition-transform duration-200 group-hover:scale-[1.02]`}
                  />
                );
              }
              if (hasLogo && mode === 'logo_and_name') {
                return (
                  <>
                    <SmartBrandLogo
                      src={siteSettings?.logoUrl}
                      logoUrlLight={siteSettings?.logoUrlLight || siteSettings?.logoUrl}
                      logoUrlDark={siteSettings?.logoUrlDark || siteSettings?.logoUrl}
                      theme={theme}
                      alt={brandName}
                      width={160}
                      height={50}
                      className="h-11 sm:h-14 w-auto max-w-[210px] object-contain"
                    />
                    <span className="text-xl font-bold tracking-tight">{brandName}</span>
                  </>
                );
              }
              if (mode === 'name_only') {
                return <span>{brandName}</span>;
              }
              return (
                <>
                  <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-sky-600 to-indigo-600 flex items-center justify-center text-white text-xs font-black shadow-md group-hover:scale-105 transition-transform">
                    G
                  </div>
                  <span>{brandName}</span>
                </>
              );
            })()}
          </a>

          <nav className="hidden lg:flex items-center gap-4 xl:gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#metiers" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors whitespace-nowrap">
              {texts.navProfessions}
            </a>
            <a href="#univers" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors whitespace-nowrap">
              {texts.navCapabilities}
            </a>
            <a href="#securite" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors whitespace-nowrap">
              {texts.navSecurity}
            </a>
            <a href="#tarifs" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors whitespace-nowrap">
              {texts.navPricing}
            </a>
            <a href="#applications" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors whitespace-nowrap">
              {texts.navApps}
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden md:block">
              <PWAInstallButton
                compact
                appInstallers={siteSettings?.appInstallers}
                onOpenAppsHub={() =>
                  document.getElementById('applications')?.scrollIntoView({ behavior: 'smooth' })
                }
              />
            </div>

            {/* Compact Header Language, Currency and Auto Reset controls */}
            <LocaleCurrencySelector
              language={language}
              currency={currency}
              detectedCountryLabel={detectedCountryLabel}
              onChangeLanguage={onChangeLanguage}
              onChangeCurrency={onChangeCurrency}
              onResetAuto={onResetAutoLocale}
              compact
            />

            {onOpenSpotlight && (
              <button
                type="button"
                onClick={onOpenSpotlight}
                title="Explorer les pros & demandes (Ctrl+K)"
                aria-label="Explorer les pros et demandes"
                className="p-1.5 sm:p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors shadow-sm"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Changer de thème clair ou sombre"
              className="p-1.5 sm:p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors shadow-sm"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>

            {isAuthenticated && onEnterWorkspaceIfAuthenticated ? (
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={onEnterWorkspaceIfAuthenticated}
                  className="px-3.5 sm:px-4 py-2 text-xs font-bold rounded-lg bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white shadow-md shadow-sky-500/20 hover:shadow-sky-500/40 hover:scale-105 active:scale-95 transition-all whitespace-nowrap"
                >
                  {texts.openDashboard}
                </button>
                {onSignOut && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    title={texts.signOut}
                    aria-label={texts.signOut}
                    className="p-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/40 text-red-700 dark:text-red-300 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => {
                    trackSiteAction({
                      eventType: 'auth_opened',
                      actionLabel: 'Clic Connexion Header',
                      goalName: 'checkout_started',
                      serviceName: 'landing',
                    });
                    onOpenAuth('signin');
                  }}
                  className="hidden sm:inline-flex px-3 py-1.5 text-xs font-semibold rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  {texts.signIn}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    trackSiteAction({
                      eventType: 'auth_opened',
                      actionLabel: 'Clic Inscription Header',
                      goalName: 'checkout_started',
                      serviceName: 'landing',
                    });
                    onOpenAuth('signup');
                  }}
                  className="px-3 sm:px-4 py-2 text-xs font-bold rounded-lg bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white shadow-md shadow-sky-500/20 hover:shadow-sky-500/40 hover:scale-105 active:scale-95 transition-all whitespace-nowrap"
                >
                  {texts.signUp}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Split — balanced 6/6 grid with full panoramic 1376x768 image */}
        <section
          data-track-impression="hero_accueil"
          data-impression-label="Section Héro Accueil"
          data-impression-service="landing"
          className="max-w-[1280px] mx-auto px-4 sm:px-6 py-10 lg:py-16"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            <div className="lg:col-span-6 flex flex-col">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300 text-xs font-semibold mb-4 w-fit shadow-sm">
                <span className="flex h-2 w-2 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-sky-500" />
                </span>
                Groupe Genuis Box · {texts.heroEyebrow}
              </div>

              <h1 className="font-display font-extrabold tracking-tight text-slate-900 dark:text-slate-100 leading-[1.08] text-[clamp(2rem,3.5vw,3.2rem)] text-balance">
                {texts.heroTitlePrefix}{' '}
                <span className="bg-gradient-to-r from-sky-600 via-indigo-600 to-cyan-500 bg-clip-text text-transparent">
                  {texts.heroTitleHighlight}
                </span>
              </h1>

              <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                {texts.heroSubtitle}
              </p>

              {/* Animated Interactive CTA Buttons */}
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => {
                    trackSiteAction({
                      eventType: 'hero_cta_click',
                      actionLabel: isAuthenticated ? 'Hero Ouvrir Tableau de Bord' : 'Hero Démarrer',
                      goalName: 'plan_intent',
                      serviceName: 'landing',
                    });
                    if (isAuthenticated && onEnterWorkspaceIfAuthenticated) {
                      onEnterWorkspaceIfAuthenticated();
                    } else {
                      onOpenAuth('signup');
                    }
                  }}
                  className="relative group overflow-hidden px-6 py-3.5 rounded-xl bg-gradient-to-r from-sky-600 via-sky-500 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white text-sm font-bold shadow-[0_0_25px_rgba(14,165,233,0.35)] hover:shadow-[0_0_35px_rgba(14,165,233,0.55)] transform hover:-translate-y-0.5 hover:scale-[1.03] active:scale-95 transition-all duration-300 inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <span className="absolute inset-0 w-1/2 h-full bg-white/20 skew-x-12 -translate-x-full group-hover:animate-[shimmer_1.2s_infinite]" />
                  <span>{isAuthenticated ? texts.openDashboard : texts.heroPrimaryCta}</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </button>

                {!isAuthenticated && (
                  <button
                    type="button"
                    onClick={() => {
                      trackSiteAction({
                        eventType: 'hero_cta_click',
                        actionLabel: 'Hero Se Connecter',
                        goalName: 'checkout_started',
                        serviceName: 'landing',
                      });
                      onOpenAuth('signin');
                    }}
                    className="px-5 py-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-sky-500/60 hover:text-sky-600 dark:hover:text-sky-400 text-sm font-semibold text-slate-800 dark:text-slate-200 shadow-sm hover:shadow-[0_0_15px_rgba(14,165,233,0.18)] transform hover:-translate-y-0.5 hover:scale-[1.02] active:scale-95 transition-all duration-300 whitespace-nowrap"
                  >
                    {texts.heroSecondaryCta}
                  </button>
                )}
              </div>
            </div>

            <div className="lg:col-span-6 lg:pt-[46px] space-y-4">
              <HeroAnimatedScene />

              {/* Required High-Impact Glowing Single-Line Feature Ribbon placed immediately below hero image */}
              <div className="relative group overflow-hidden rounded-2xl p-[1.5px] bg-gradient-to-r from-sky-400 via-emerald-400 to-indigo-500 shadow-[0_0_25px_rgba(14,165,233,0.35),0_0_45px_rgba(99,102,241,0.2)] animate-glow-pulse w-full max-w-full">
                {/* Continuous Luminous Shimmer Sweep Beam (Surbrillance) */}
                <div className="absolute inset-0 pointer-events-none z-20 overflow-hidden">
                  <div className="w-1/2 h-full bg-gradient-to-r from-transparent via-white/45 dark:via-white/30 to-transparent skew-x-[-22deg] animate-shimmer-sweep" />
                </div>

                {/* Inner Content balanced to never clip or overflow on any desktop/mobile width */}
                <div className="relative z-10 w-full rounded-[14px] bg-slate-900/90 dark:bg-slate-950/95 backdrop-blur-md px-2.5 sm:px-3 py-1.5 sm:py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-1.5 sm:gap-x-2 gap-y-1 text-white text-[8.5px] sm:text-[9.5px] tracking-tight font-semibold select-none">
                  <span className="inline-flex items-center gap-1 text-sky-300 font-bold shrink-0">
                    <Building2 className="w-3 h-3 text-sky-400 shrink-0 animate-pulse" />
                    Entreprises & particuliers
                  </span>
                  <span className="hidden sm:inline text-sky-400/80 font-black text-[10px] shrink-0">·</span>
                  <span className="inline-flex items-center gap-1 text-emerald-300 font-bold shrink-0">
                    <Lock className="w-3 h-3 text-emerald-400 shrink-0" />
                    Double authentification & chiffrement
                  </span>
                  <span className="hidden sm:inline text-emerald-400/80 font-black text-[10px] shrink-0">·</span>
                  <span className="inline-flex items-center gap-1 text-indigo-300 font-bold shrink-0">
                    <ShieldCheck className="w-3 h-3 text-indigo-400 shrink-0" />
                    Validation humaine obligatoire
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Full-Width 4-Column Proof Strip */}
        <section className="border-y border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="max-w-[1240px] mx-auto px-6 py-8 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <div className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-slate-100">
                Tous secteurs
              </div>
              <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Métiers du monde entier classés par catégorie et filière
              </div>
            </div>
            <div>
              <div className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-slate-100">
                5 niveaux
              </div>
              <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Autonomie graduée et matrice de contrôle des risques A à E
              </div>
            </div>
            <div>
              <div className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-slate-100">
                5 formats
              </div>
              <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Exports prêts à l’emploi en PDF, Word, Excel, PowerPoint et audio
              </div>
            </div>
            <div>
              <div className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-slate-100">
                100 % isolé
              </div>
              <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Coffre documentaire chiffré et cloisonnement strict par organisation
              </div>
            </div>
          </div>
        </section>

        {/* 01. Tous les métiers du monde entier par catégorie et secteur */}
        <section
          id="metiers"
          data-track-impression="section_metiers"
          data-impression-label="Catalogue Métiers du Monde"
          data-impression-service="workforce"
          className="cv-auto max-w-[1240px] mx-auto px-6 py-16 space-y-10"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-3">
              <div className="text-xs font-semibold text-sky-700 dark:text-sky-400">
                01. Annuaire mondial des compétences
              </div>
              <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
                {texts.professionsBannerTitle}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {texts.professionsBannerSubtitle}
              </p>
              <div className="pt-2 flex flex-wrap gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span>Entreprises & institutions</span>
                <span aria-hidden="true">·</span>
                <span>Artisans & professions libérales</span>
                <span aria-hidden="true">·</span>
                <span>Élèves, parents & enseignants</span>
              </div>
            </div>
            <div className="lg:col-span-6">
              <WorldProfessionsAnimatedScene />
            </div>
          </div>

          {/* Interactive Sector Selector */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 lg:p-8 space-y-6">
            <div className="flex flex-wrap gap-2">
              {WORLD_PROFESSIONS_BY_SECTOR.map((group) => {
                const isActive = group.id === activeSector.id;
                return (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => setActiveSectorId(group.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-sky-700 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {group.sector}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="lg:col-span-5 space-y-2">
                <div className="text-xs font-medium text-sky-700 dark:text-sky-400">
                  {activeSector.audience}
                </div>
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                  {activeSector.sector}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {activeSector.description}
                </p>
              </div>
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeSector.professions.map((profName) => (
                  <div
                    key={profName}
                    className="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-3 text-sm font-medium text-slate-800 dark:text-slate-200"
                  >
                    <span>{profName}</span>
                    <Check className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 02. Trois Univers Illustrés */}
        <section
          id="univers"
          data-track-impression="section_univers"
          data-impression-label="Univers & Capacités IA"
          data-impression-service="studios"
          className="cv-auto border-y border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
        >
          <div className="max-w-[1240px] mx-auto px-6 py-16 space-y-12">
            <div className="max-w-2xl">
              <div className="text-xs font-semibold text-sky-700 dark:text-sky-400 mb-2">
                02. Un environnement complet après inscription
              </div>
              <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight">
                Conçu pour travailler concrètement, du premier jour à l’échelle internationale
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Card 1: Education */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 overflow-hidden flex flex-col hover:border-sky-500/60 transition-colors shadow-sm">
                <PedagogyAnimatedScene />
                <div className="p-6 space-y-2 flex-1">
                  <div className="text-xs font-medium text-sky-700 dark:text-sky-400 flex items-center gap-1.5">
                    <GraduationCap className="w-3.5 h-3.5" /> Éducation & Familles
                  </div>
                  <h3 className="font-display text-lg font-bold">Répétiteur & Assistant Enseignant</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Explication pédagogique des cours, aide aux devoirs par questionnement guidé (photo d’exercice,
                    voix, minuteur d’examen) et correction de copies par lot avec validation finale par l’enseignant.
                  </p>
                </div>
              </div>

              {/* Card 2: Studio Creatif & Technique */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 overflow-hidden flex flex-col hover:border-indigo-500/60 transition-colors shadow-sm">
                <StudioEngineeringAnimatedScene />
                <div className="p-6 space-y-2 flex-1">
                  <div className="text-xs font-medium text-sky-700 dark:text-sky-400 flex items-center gap-1.5">
                    <FileCheck2 className="w-3.5 h-3.5" /> Production & Technique
                  </div>
                  <h3 className="font-display text-lg font-bold">Studios Créatifs, Web & Ingénierie</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Équipe de tournage et de production, rapports PDF, présentations PowerPoint, feuilles Excel,
                    visuels, audits de site web et correctifs logiciels avec point de restauration immédiat.
                  </p>
                </div>
              </div>

              {/* Card 3: Direction & Avatars */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 p-6 flex flex-col justify-between gap-6">
                <div className="space-y-2">
                  <div className="text-xs font-medium text-sky-700 dark:text-sky-400 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5" /> Entreprise & Personnalisation
                  </div>
                  <h3 className="font-display text-lg font-bold">Équipes structurées & Avatars sur mesure</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Décrivez votre organisation : créez vos agents, définissez leurs horaires, leurs remplacements,
                    leur identité visuelle et connectez vos outils sur Windows, macOS, Linux, Android ou iOS.
                  </p>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Avatars ultra-réalistes multi-continents
                    </span>
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
                      Photoréalistes
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2.5">
                    {[
                      { src: '/images/avatar_africa_executive.webp', label: 'Afrique', role: 'Direction' },
                      { src: '/images/avatar_asia_engineer.webp', label: 'Asie', role: 'Ingénierie' },
                      { src: '/images/avatar_americas_director.webp', label: 'Amériques', role: 'Opérations' },
                      { src: '/images/avatar_europe_strategist.webp', label: 'Europe', role: 'Gouvernance' },
                      { src: '/images/avatar_global_heritage.webp', label: 'Global', role: 'Affaires' },
                      { src: '/images/avatar_exec_classic.webp', label: 'Finance', role: 'Audit' },
                      { src: '/images/avatar_creative_studio.webp', label: 'Médias', role: 'Studio' },
                      { src: '/images/avatar_tutor_pedagogy.webp', label: 'Pédagogie', role: 'Socratique' },
                    ].map((av) => (
                      <div
                        key={av.src}
                        className="group relative rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 hover:border-sky-400 bg-slate-950 aspect-square transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_0_16px_rgba(56,189,248,0.35)]"
                      >
                        <img
                          src={av.src}
                          alt={`${av.role} - ${av.label}`}
                          width={400}
                          height={400}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute top-1 right-1 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-slate-950 animate-pulse"
                        />
                        <div className="absolute inset-x-0 bottom-0 p-1 bg-slate-950/80 backdrop-blur-xs text-[9px] font-semibold text-white text-center truncate">
                          {av.label}
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    Portraits photographiques haute fidélité et présence active en direct pour chaque continent.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 03. Confiance, Sécurité & Protection des données */}
        <section
          id="securite"
          data-track-impression="section_securite"
          data-impression-label="Sécurité & Souveraineté"
          data-impression-service="security"
          className="cv-auto max-w-[1240px] mx-auto px-6 py-16"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5">
              <SecurityVaultAnimatedScene />
            </div>

            <div className="lg:col-span-7 space-y-6">
              <div>
                <div className="text-xs font-semibold text-sky-700 dark:text-sky-400 mb-2">
                  03. Souveraineté et protection vérifiable
                </div>
                <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-balance">
                  {texts.securityTitle}
                </h2>
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {texts.securitySubtitle}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5">
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    <Lock className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                    Cloisonnement hermétique
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Vos documents, dossiers juridiques et exercices scolaires sont strictement isolés dans votre
                    coffre privé chiffré et jamais mélangés avec d’autres utilisateurs.
                  </p>
                </div>

                <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5">
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    <ShieldCheck className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                    Validation humaine obligatoire
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Toute publication externe, modification critique ou opération financière s’arrête en attente de
                    votre accord explicite avant exécution.
                  </p>
                </div>

                <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5">
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    <Eye className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                    Zéro revente ni publicité
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Vos données privées restent votre propriété exclusive : aucun partage commercial, aucune
                    exploitation publicitaire et suppression totale possible à tout moment.
                  </p>
                </div>

                <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5">
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    <Users className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                    Journal d’audit & double sécurité
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Chaque action est horodatée dans un registre infalsifiable, protégé par authentification à
                    double facteur et contrôle parental pour les mineurs.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 04. Tarifs Multi-Devises — Animated Living Plan Cards */}
        <section
          id="tarifs"
          data-track-impression="section_tarifs"
          data-impression-label="Grille Tarifs & Forfaits"
          data-impression-service="pricing"
          className="cv-auto border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
        >
          <div className="max-w-[1240px] mx-auto px-6 py-16">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-10">
              <div>
                <div className="text-xs font-semibold text-sky-700 dark:text-sky-400 mb-1 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                  <span>04. Forfaits & Abonnements</span>
                </div>
                <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight">
                  {texts.pricingTitle}
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                  Tarifs transparents selon vos volumes d’agents et de missions. Évolutifs en 1 clic à tout moment.
                </p>
              </div>

              <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 self-start">
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    billingCycle === 'monthly'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Facturation mensuelle
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('annual')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1.5 ${
                    billingCycle === 'annual'
                      ? 'bg-gradient-to-r from-sky-600 to-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <span>Annuel</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      billingCycle === 'annual'
                        ? 'bg-white/20 text-white'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    -15%
                  </span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {activePlans.map((plan: any) => {
                const isPro = plan.id === 'pro';
                const tierTheme: Record<
                  string,
                  { gradient: string; glow: string; iconBg: string; accentBorder: string }
                > = {
                  free: {
                    gradient: 'from-slate-500 via-sky-500 to-cyan-500',
                    glow: 'hover:shadow-[0_14px_34px_-12px_rgba(14,165,233,0.3)]',
                    iconBg: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
                    accentBorder: 'hover:border-sky-400/70',
                  },
                  starter: {
                    gradient: 'from-cyan-500 via-sky-500 to-blue-600',
                    glow: 'hover:shadow-[0_14px_34px_-12px_rgba(6,182,212,0.35)]',
                    iconBg: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400',
                    accentBorder: 'hover:border-cyan-400/70',
                  },
                  pro: {
                    gradient: 'from-sky-500 via-indigo-500 to-violet-600',
                    glow: 'shadow-[0_18px_45px_-12px_rgba(79,70,229,0.45)] hover:shadow-[0_22px_55px_-10px_rgba(14,165,233,0.55)]',
                    iconBg: 'bg-gradient-to-br from-sky-500 to-indigo-600 text-white',
                    accentBorder: 'border-sky-500/80 dark:border-sky-400/80',
                  },
                  business: {
                    gradient: 'from-indigo-500 via-purple-500 to-fuchsia-500',
                    glow: 'hover:shadow-[0_14px_34px_-12px_rgba(139,92,246,0.38)]',
                    iconBg: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
                    accentBorder: 'hover:border-indigo-400/70',
                  },
                  business_plus: {
                    gradient: 'from-emerald-500 via-teal-500 to-cyan-500',
                    glow: 'hover:shadow-[0_14px_34px_-12px_rgba(16,185,129,0.38)]',
                    iconBg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
                    accentBorder: 'hover:border-emerald-400/70',
                  },
                  enterprise: {
                    gradient: 'from-amber-500 via-orange-500 to-rose-500',
                    glow: 'hover:shadow-[0_14px_34px_-12px_rgba(245,158,11,0.38)]',
                    iconBg: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
                    accentBorder: 'hover:border-amber-400/70',
                  },
                };
                const themeCfg = tierTheme[plan.id] || tierTheme.starter;
                const priceFactor = billingCycle === 'annual' ? 0.85 : 1;
                const displayEur = Math.round((Number(plan.monthlyPriceEur) || 0) * priceFactor);
                const displayXof = Math.round((Number(plan.monthlyPriceXof) || 0) * priceFactor);

                const ent = resolvePlanEntitlements(plan);
                const displayOptions = getDisplayOptionsForPlan(plan);
                const deviceLabel =
                  ent.companionDevicesMax < 0
                    ? 'Appareils illimités'
                    : ent.companionDevicesMax === 0
                      ? 'Sans compagnon PC/Mobile'
                      : `${ent.companionDevicesMax} appareil${ent.companionDevicesMax > 1 ? 's' : ''} PC/Mobile`;

                return (
                  <div
                    key={plan.id}
                    data-track-impression={`plan_${plan.id}`}
                    data-impression-label={`Forfait ${plan.name}`}
                    data-impression-service="pricing"
                    className={`group relative overflow-hidden p-6 rounded-2xl bg-slate-50/80 dark:bg-slate-950/80 border flex flex-col justify-between transition-all duration-300 transform hover:-translate-y-1.5 ${
                      isPro
                        ? `${themeCfg.accentBorder} ${themeCfg.glow} scale-[1.01]`
                        : `border-slate-200 dark:border-slate-800 ${themeCfg.accentBorder} ${themeCfg.glow}`
                    }`}
                  >
                    {/* Animated gradient top accent bar */}
                    <div
                      className={`absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r ${themeCfg.gradient} animate-gradient-shift ${
                        isPro ? 'opacity-100' : 'opacity-65 group-hover:opacity-100'
                      }`}
                    />
                    {/* Shimmer sweep overlay on hover */}
                    <div className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity overflow-hidden">
                      <div className="w-1/2 h-full bg-gradient-to-r from-transparent via-white/25 dark:via-white/10 to-transparent skew-x-[-20deg] animate-shimmer-sweep" />
                    </div>

                    <div className="relative z-10">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className={`p-2 rounded-xl transition-transform duration-300 group-hover:scale-110 ${themeCfg.iconBg}`}>
                            <Zap className="w-4 h-4" />
                          </div>
                          <div>
                            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-slate-100">
                              {plan.name}
                            </h3>
                          </div>
                        </div>
                        {isPro ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-sky-600 to-indigo-600 text-white text-[10px] font-bold shadow-sm">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-ping" />
                            Recommandé
                          </span>
                        ) : plan.badge ? (
                          <span className="font-mono-tabular text-[10px] font-bold text-sky-700 dark:text-sky-300 px-2.5 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950 border border-sky-200 dark:border-sky-800">
                            {plan.badge}
                          </span>
                        ) : (
                          <span className="font-mono-tabular text-xs font-semibold text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                            {plan.maxAgents} agents
                          </span>
                        )}
                      </div>

                      <div className="mt-4 flex items-baseline gap-2">
                        <span className="font-mono-tabular text-3xl font-extrabold text-slate-900 dark:text-slate-100">
                          {formatCurrencyAmount(displayEur, currency, language, displayXof)}
                        </span>
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          / mois {billingCycle === 'annual' && displayEur > 0 ? '· annuel' : ''}
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] font-mono-tabular">
                        <div className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                          <Bot className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                          <span>{plan.maxAgents} agents max</span>
                        </div>
                        <div className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          <span>
                            {plan.monthlyPriceEur === 0 && Number(plan.monthlyIncludedCredits || 0) === 0
                              ? 'Selon serveur'
                              : `${Number(plan.monthlyIncludedCredits || 0).toLocaleString('fr-FR')} cr/mois`}
                          </span>
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-mono-tabular text-slate-500 dark:text-slate-400">
                        <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                          {formatStorageQuotaLabel(ent.storageQuotaMb)}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                          {deviceLabel}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                          {ent.dailyMissionCap > 0 ? `${ent.dailyMissionCap} req./jour` : 'Missions illimitées'}
                        </span>
                      </div>

                      <ul className="mt-4 space-y-2 text-xs text-slate-700 dark:text-slate-300">
                        {displayOptions.map((opt) => (
                          <li
                            key={opt.id}
                            className={`flex items-start gap-2 group-hover:translate-x-0.5 transition-transform ${
                              opt.enabled ? '' : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {opt.enabled ? (
                              <Check className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                            ) : (
                              <X className="w-3.5 h-3.5 text-slate-400 dark:text-slate-600 shrink-0 mt-0.5" />
                            )}
                            <span className={opt.enabled ? 'flex-1' : 'flex-1 line-through'}>
                              {opt.label}
                            </span>
                            {opt.valueBadge && (
                              <span className="px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-700 dark:text-sky-300 text-[10px] font-semibold shrink-0">
                                {opt.valueBadge}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        trackSiteAction({
                          eventType: 'plan_selected',
                          actionLabel: `Choix forfait ${plan.name}`,
                          goalName: 'plan_intent',
                          serviceName: 'pricing',
                        });
                        if (onSelectPlan) {
                          onSelectPlan(plan.id);
                        } else if (isAuthenticated && onEnterWorkspaceIfAuthenticated) {
                          onEnterWorkspaceIfAuthenticated();
                        } else {
                          try {
                            localStorage.setItem('uaw_pending_plan_choice', plan.id);
                          } catch {}
                          onOpenAuth('signup');
                        }
                      }}
                      className={`relative z-10 mt-6 w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-all overflow-hidden group/btn inline-flex items-center justify-center gap-2 ${
                        isPro
                          ? `bg-gradient-to-r ${themeCfg.gradient} text-white shadow-md hover:shadow-lg`
                          : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-sky-500 hover:bg-sky-50 dark:hover:bg-sky-950/60 text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      <span>{plan.monthlyPriceEur === 0 ? 'Commencer gratuitement' : `Choisir ${plan.name}`}</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover/btn:translate-x-0.5 transition-transform" />
                    </button>
                  </div>
                );
              })}
            </div>

            {economyConfig && (economyConfig.microPassEnabled || economyConfig.earnedCreditsEnabled) && (
              <div className="mt-8 p-5 rounded-2xl border border-sky-200/80 dark:border-sky-900/70 bg-gradient-to-r from-sky-50/80 via-white to-indigo-50/70 dark:from-slate-950 dark:via-slate-900 dark:to-sky-950/30 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 dark:text-sky-400">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Formule Flexible Découverte · Sans engagement mensuel</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <span>
                      Le mode Découverte fonctionne selon la disponibilité serveur partagée (sans dotation mensuelle fixe).{' '}
                    </span>
                    {economyConfig.earnedCreditsEnabled && (
                      <span>
                        Gagnez jusqu’à{' '}
                        <strong className="text-slate-900 dark:text-slate-100">
                          {Number(economyConfig.emailVerifiedBonus || 0) +
                            Number(economyConfig.appInstallBonus || 0) +
                            Number(economyConfig.referralBonus || 0)}{' '}
                          crédits offerts au mérite
                        </strong>{' '}
                        ou achetez des{' '}
                        <strong className="text-slate-900 dark:text-slate-100">
                          crédits ciblés pour un modèle précis
                        </strong>{' '}
                        sans engagement.{' '}
                      </span>
                    )}
                    {economyConfig.microPassEnabled && (
                      <span>
                        Besoin de tous les modules ponctuellement ? Activez le{' '}
                        <strong className="text-slate-900 dark:text-slate-100">
                          {economyConfig.microPassLabel} ({economyConfig.microPassDurationHours}h)
                        </strong>{' '}
                        à{' '}
                        <strong className="font-mono-tabular text-sky-700 dark:text-sky-300">
                          {formatCurrencyAmount(
                            economyConfig.microPassPriceEur,
                            currency,
                            language,
                            economyConfig.microPassPriceXof,
                          )}
                        </strong>{' '}
                        (+{economyConfig.microPassCreditsGranted} crédits).
                      </span>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (isAuthenticated && onEnterWorkspaceIfAuthenticated) {
                      onEnterWorkspaceIfAuthenticated();
                    } else {
                      onOpenAuth('signup');
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 text-white text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 shrink-0"
                >
                  <span>Tester gratuitement</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </section>

        {/* 05. Applications Desktop (Windows / Mac / Linux) & Mobile (Android / iOS) */}
        <section
          id="applications"
          data-track-impression="section_applications"
          data-impression-label="Hub Applications PC & Mobile"
          data-impression-service="applications"
          className="cv-auto border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/80"
        >
          <div className="max-w-[1240px] mx-auto px-6 py-16 space-y-8">
            <div className="max-w-2xl">
              <div className="text-xs font-semibold text-sky-700 dark:text-sky-400 mb-1">
                05. Applications Desktop & Mobile
              </div>
              <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight">
                Installez vos agents sur Windows, Mac, Android & iPhone
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Un accès direct depuis votre Bureau PC ou l’écran d’accueil mobile pour lancer vos agents, valider vos messages WhatsApp/E-mail et piloter vos logiciels sans ouvrir d’onglet navigateur.
              </p>
            </div>

            <AppsDownloadHubContent
              detectedPlatform={detectedClientOs}
              canInstallNatively={canInstallNatively}
              onPromptPwaInstall={promptInstall}
              appInstallers={siteSettings?.appInstallers}
            />
          </div>
        </section>

        {/* 06. FAQ — Interactive Knowledge Hub */}
        <section
          id="faq"
          data-track-impression="section_faq"
          data-impression-label="FAQ Interactive"
          data-impression-service="faq"
          className="cv-auto border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
        >
          <div className="max-w-[1180px] mx-auto px-6 py-16 space-y-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
              <div className="space-y-1.5 max-w-2xl">
                <div className="text-xs font-semibold text-sky-700 dark:text-sky-400 flex items-center gap-1.5">
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>06. Centre de réponses & Architecture</span>
                </div>
                <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {texts.faqTitle}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Tout savoir sur le modèle 1 poste = 1 agent, la sécurité 2FA, les crédits, les studios et les applications multiplateformes.
                </p>
              </div>

              <div className="relative w-full lg:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={faqQuery}
                  onChange={(e) => {
                    setFaqQuery(e.target.value);
                    setOpenFaq(0);
                  }}
                  placeholder="Rechercher (ex : licenciement, 2FA, SEO...)"
                  className="w-full pl-10 pr-3 py-2.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </div>
            </div>

            {/* Category Filter Strip */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 thin-h-scrollbar">
              {FAQ_CATEGORIES.map((cat) => {
                const active = faqCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setFaqCategory(cat);
                      setOpenFaq(0);
                    }}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-sky-600 bg-gradient-to-r from-sky-600 to-indigo-600 text-white shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-sky-400'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {filteredFaqs.length === 0 ? (
              <div className="p-8 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Aucune question ne correspond à « {faqQuery} ».
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setFaqQuery('');
                    setFaqCategory('Toutes');
                  }}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Afficher toutes les questions
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                {filteredFaqs.map((item, idx) => {
                  const isOpen = openFaq === idx;
                  const catLower = item.category.toLowerCase();
                  const CatIcon = catLower.includes('sécurité')
                    ? ShieldCheck
                    : catLower.includes('tarif')
                      ? CreditCard
                      : catLower.includes('éducation') || catLower.includes('studio')
                        ? GraduationCap
                        : catLower.includes('app') || catLower.includes('tech')
                          ? Cpu
                          : Layers;
                  return (
                    <div
                      key={`${item.q}-${idx}`}
                      className={`rounded-2xl border transition-all duration-300 overflow-hidden ${
                        isOpen
                          ? 'border-sky-500/70 bg-gradient-to-br from-sky-50/60 via-white to-indigo-50/40 dark:from-sky-950/40 dark:via-slate-900 dark:to-indigo-950/30 shadow-md'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 hover:border-sky-400/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        className="w-full p-5 flex items-start justify-between gap-3 text-left"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className={`p-2 rounded-xl shrink-0 transition-colors ${
                              isOpen
                                ? 'bg-gradient-to-br from-sky-600 to-indigo-600 text-white shadow-xs'
                                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sky-600 dark:text-sky-400'
                            }`}
                          >
                            <CatIcon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <span className="inline-block text-[10px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                              {item.category}
                            </span>
                            <div className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                              {item.q}
                            </div>
                          </div>
                        </div>
                        <ChevronDown
                          className={`w-4 h-4 shrink-0 mt-1 text-slate-500 transition-transform duration-300 ${
                            isOpen ? 'rotate-180 text-sky-600 dark:text-sky-400' : ''
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <div className="px-5 pb-5 pt-0 pl-[60px] studio-enter">
                          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                            {item.a}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Direct Assistance Card */}
            <div className="rounded-2xl border border-sky-200/80 dark:border-sky-800/70 bg-gradient-to-r from-sky-50 via-white to-indigo-50/80 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950/40 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="p-2.5 rounded-xl bg-gradient-to-br from-sky-600 to-indigo-600 text-white shadow-sm shrink-0">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    Vous avez un besoin spécifique pour votre entreprise ou établissement ?
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Notre équipe technique vous accompagne sur l’architecture des postes, les connecteurs API et la sécurité.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowContactModal(true)}
                className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 text-white text-xs font-bold whitespace-nowrap inline-flex items-center gap-2 transition-colors self-start sm:self-center"
              >
                <span>Contacter l’équipe</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* Local Country & Sector Pages Directory */}
        {localPages && localPages.length > 0 && (
          <section className="cv-auto border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70">
            <div className="max-w-[1240px] mx-auto px-6 py-8">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
                Déploiements locaux par pays et secteur
              </div>
              <div className="flex flex-wrap gap-2.5">
                {localPages.slice(0, 12).map((lp) => (
                  <a
                    key={lp.id}
                    href={`/secteur/${lp.countryCode.toLowerCase()}/${lp.slug}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenLocalPage?.(lp.countryCode, lp.slug);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-sky-600 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
                  >
                    {lp.countryCode} · {lp.serviceFocus}
                  </a>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="cv-auto border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-[1240px] mx-auto px-6 py-10 space-y-8 text-xs text-slate-500 dark:text-slate-400">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            <div className="lg:col-span-5 space-y-2.5">
              <div className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
                {(() => {
                  const mode = siteSettings?.seoConfig?.brandDisplayMode || 'logo_only';
                  const hasLogo = Boolean(siteSettings?.logoUrl || siteSettings?.logoUrlLight || siteSettings?.logoUrlDark);
                  const size = siteSettings?.seoConfig?.brandLogoSize || 'standard';
                  const footerLogoHeightClass =
                    size === 'large'
                      ? 'h-13 sm:h-[64px] max-w-[310px]'
                      : size === 'compact'
                        ? 'h-9 max-w-[195px]'
                        : 'h-11 sm:h-[52px] max-w-[260px]';

                  if (hasLogo && mode === 'logo_only') {
                    return (
                      <SmartBrandLogo
                        src={siteSettings?.logoUrl}
                        logoUrlLight={siteSettings?.logoUrlLight || siteSettings?.logoUrl}
                        logoUrlDark={siteSettings?.logoUrlDark || siteSettings?.logoUrl}
                        theme={theme}
                        alt={brandName}
                        className={`${footerLogoHeightClass} w-auto object-contain`}
                      />
                    );
                  }
                  if (hasLogo && mode === 'logo_and_name') {
                    return (
                      <>
                        <SmartBrandLogo
                          src={siteSettings?.logoUrl}
                          logoUrlLight={siteSettings?.logoUrlLight || siteSettings?.logoUrl}
                          logoUrlDark={siteSettings?.logoUrlDark || siteSettings?.logoUrl}
                          theme={theme}
                          alt={brandName}
                          className={`${footerLogoHeightClass} w-auto object-contain`}
                        />
                        <span>{brandName}</span>
                      </>
                    );
                  }
                  if (mode === 'name_only') {
                    return <span className="text-base font-bold">{brandName}</span>;
                  }
                  return (
                    <>
                      <Globe2 className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                      <span>{brandName}</span>
                    </>
                  );
                })()}
              </div>
              <p className="leading-relaxed max-w-md">
                {siteSettings?.slogan || 'Plateforme mondiale multi-métiers pour entreprises, établissements et particuliers.'}
              </p>
              {siteSettings && (
                <div className="space-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                  <p>{siteSettings.physicalAddress}</p>
                  <p>
                    {siteSettings.contactPhone1} · {siteSettings.supportEmail}
                  </p>
                </div>
              )}
            </div>

            <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-6">
              <div className="space-y-2.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-100">
                  Plateforme
                </div>
                <ul className="space-y-2">
                  <li>
                    <a href="#metiers" className="hover:text-slate-900 dark:hover:text-slate-200 transition-colors">
                      Métiers du monde
                    </a>
                  </li>
                  <li>
                    <a href="#univers" className="hover:text-slate-900 dark:hover:text-slate-200 transition-colors">
                      Capacités
                    </a>
                  </li>
                  <li>
                    <a href="#securite" className="hover:text-slate-900 dark:hover:text-slate-200 transition-colors">
                      Sécurité
                    </a>
                  </li>
                  <li>
                    <a href="#tarifs" className="hover:text-slate-900 dark:hover:text-slate-200 transition-colors">
                      Tarifs
                    </a>
                  </li>
                </ul>
              </div>

              <div className="space-y-2.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-100">
                  Ressources
                </div>
                <ul className="space-y-2">
                  <li>
                    <a href="#faq" className="hover:text-slate-900 dark:hover:text-slate-200 transition-colors">
                      FAQ
                    </a>
                  </li>
                  <li>
                    <a
                      href="/a-propos"
                      onClick={(e) => {
                        e.preventDefault();
                        onOpenLegal('about');
                      }}
                      className="hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
                    >
                      À propos
                    </a>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setShowContactModal(true)}
                      className="hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
                    >
                      Contact
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() =>
                        isAuthenticated && onEnterWorkspaceIfAuthenticated
                          ? onEnterWorkspaceIfAuthenticated()
                          : onOpenAuth('signin')
                      }
                      className="font-semibold text-slate-800 dark:text-slate-200 hover:text-sky-700 dark:hover:text-sky-400 transition-colors"
                    >
                      {isAuthenticated ? texts.openDashboard : texts.signIn}
                    </button>
                  </li>
                </ul>
              </div>

              <div className="space-y-2.5 col-span-2 sm:col-span-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-100">
                  Légal
                </div>
                <ul className="space-y-2">
                  <li>
                    <a
                      href="/mentions-legales"
                      onClick={(e) => {
                        e.preventDefault();
                        onOpenLegal('legal');
                      }}
                      className="hover:text-slate-900 dark:hover:text-slate-200 transition-colors text-left"
                    >
                      {texts.legalNotice}
                    </a>
                  </li>
                  <li>
                    <a
                      href="/confidentialite"
                      onClick={(e) => {
                        e.preventDefault();
                        onOpenLegal('privacy');
                      }}
                      className="hover:text-slate-900 dark:hover:text-slate-200 transition-colors text-left"
                    >
                      {texts.privacyPolicy}
                    </a>
                  </li>
                  <li>
                    <a
                      href="/cgu"
                      onClick={(e) => {
                        e.preventDefault();
                        onOpenLegal('terms');
                      }}
                      className="hover:text-slate-900 dark:hover:text-slate-200 transition-colors text-left"
                    >
                      {texts.termsOfUse}
                    </a>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="text-slate-600 dark:text-slate-400">
              {copyrightDisplay}
            </div>
            {socialEntries.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {socialEntries.map((s) => (
                  <a
                    key={s.id}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={s.label}
                    aria-label={s.label}
                    className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:border-sky-500 hover:text-sky-600 dark:hover:text-sky-400 transition-colors"
                  >
                    {renderSocialIcon(s.id)}
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </footer>

      {/* Public Contact & About Quick Modal */}
      {showContactModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label={`Contacter ${brandName}`}
            onClick={() => setShowContactModal(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl my-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-2xl max-h-[88vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                    Contacter {brandName}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {siteSettings?.supportSla || 'Réponse rapide de notre équipe.'} · {siteSettings?.supportHours}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowContactModal(false)}
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {siteSettings && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="font-semibold flex items-center gap-1.5 text-slate-900 dark:text-slate-100">
                      <Phone className="w-3.5 h-3.5 text-sky-700" /> Lignes directes & WhatsApp
                    </div>
                    <div>{siteSettings.contactPhone1} · {siteSettings.contactPhone2}</div>
                    <div>WhatsApp : {siteSettings.whatsappNumber}</div>
                    <div>{siteSettings.physicalAddress}</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="font-semibold flex items-center gap-1.5 text-slate-900 dark:text-slate-100">
                      <Mail className="w-3.5 h-3.5 text-sky-700" /> Emails & Facturation
                    </div>
                    <div>Support : {siteSettings.supportEmail}</div>
                    <div>DPO : {siteSettings.dpoEmail}</div>
                    <div>Juridique : {siteSettings.legalEmail}</div>
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmitContact} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Votre nom complet"
                    className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                  <input
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="Votre email professionnel ou personnel"
                    className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </div>
                <input
                  type="text"
                  value={contactSubject}
                  onChange={(e) => setContactSubject(e.target.value)}
                  placeholder="Objet de votre demande"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
                <textarea
                  required
                  rows={3}
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  placeholder="Décrivez votre besoin (entreprise, établissement scolaire, famille)..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
                {contactFeedback && (
                  <div
                    className={`text-xs font-medium ${
                      contactStatus === 'sent' ? 'text-emerald-600' : 'text-red-600'
                    }`}
                  >
                    {contactFeedback}
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowContactModal(false)}
                    className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
                  >
                    Fermer
                  </button>
                  <button
                    type="submit"
                    disabled={contactStatus === 'sending'}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {contactStatus === 'sending' ? 'Envoi...' : 'Envoyer le message'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}
      <OfflineIndicator />
    </div>
  );
};
