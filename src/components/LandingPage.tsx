import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  Eye,
  FileCheck2,
  Globe2,
  GraduationCap,
  Lock,
  LogOut,
  Mail,
  Moon,
  Phone,
  Send,
  ShieldCheck,
  Sun,
  Users,
  X,
} from 'lucide-react';
import type {
  PlanTierSpec,
  SeoLocalPage,
  SiteFaqItem,
  SitePublicSettings,
  SupportedLanguage,
  ThemeMode,
} from '../shared/types';
import { getUiTexts } from '../lib/i18n';
import { formatCurrencyAmount, type SupportedCurrency } from '../lib/localeCurrency';
import { LocaleCurrencySelector } from './LocaleCurrencySelector';
import type { LegalDocTab } from './LegalPagesView';
import { useBodyScrollLock } from '../lib/scrollLock';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { AppsDownloadHubContent, OfflineIndicator, PWAInstallButton } from './PWAInstallControls';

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
  onOpenLocalPage?: (countryCode: string, slug: string) => void;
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
      'Répétiteur scolaire, Entreprises & Studio de base',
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
];

const FAQ_ITEMS = [
  {
    q: 'Convient-elle autant aux grandes entreprises qu’aux particuliers ?',
    a: 'Oui. Un particulier ou une famille peut activer en quelques clics un répétiteur scolaire, un assistant administratif ou un créateur de présentations. Une grande entreprise peut structurer des dizaines de départements, attribuer des droits par équipe et imposer une validation humaine avant chaque décision sensible.',
  },
  {
    q: 'Tous les métiers du monde sont-ils vraiment disponibles ?',
    a: 'La plateforme regroupe tous les grands secteurs d’activité mondiaux (Direction, Éducation, Santé, Droit, Finance, Ingénierie, Artisanat, Commerce, Industrie, Création) et s’adapte aux usages et programmes de chaque pays. Si votre métier est très spécifique, vous le créez en décrivant simplement ses missions et logiciels.',
  },
  {
    q: 'Comment mes données et documents sont-ils protégés ?',
    a: 'Chaque organisation ou foyer dispose d’un espace hermétiquement isolé. Vos documents, copies scolaires, bilans financiers et secrets sont chiffrés, accessibles uniquement par votre espace, et ne sont jamais revendus ni exploités à des fins publicitaires.',
  },
  {
    q: 'Comment fonctionnent les langues et les devises ?',
    a: 'La langue et la devise s’ajustent automatiquement selon votre fuseau horaire et les réglages de votre appareil, sans aucun traçage externe. Vous pouvez à tout moment choisir manuellement une langue parmi tous les continents et l’une des 20 devises prises en charge.',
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
  onOpenLocalPage,
  onSignOut,
}) => {
  const activePlans = (plans && plans.length > 0) ? plans : DEFAULT_PLANS;
  const [openFaq, setOpenFaq] = useState<number | null>(0);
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
  const brandName = siteSettings?.siteName || 'Universal AI Workforce';
  const activeSector =
    WORLD_PROFESSIONS_BY_SECTOR.find((s) => s.id === activeSectorId) || WORLD_PROFESSIONS_BY_SECTOR[0];

  const displayedFaqs =
    faqs && faqs.length > 0
      ? faqs.map((f) => ({ q: f.question, a: f.answer }))
      : FAQ_ITEMS;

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
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 lg:gap-8">
          <a
            href="#top"
            className="flex items-center gap-2.5 font-display font-bold text-lg tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 group"
          >
            {siteSettings?.logoUrl ? (
              <img
                src={siteSettings.logoUrl}
                alt={brandName}
                className="w-8 h-8 rounded-lg object-contain bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-0.5"
              />
            ) : (
              <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-sky-600 to-indigo-600 flex items-center justify-center text-white text-xs font-black shadow-md group-hover:scale-105 transition-transform">
                AI
              </div>
            )}
            <span>{brandName}</span>
          </a>

          <nav className="hidden lg:flex items-center gap-3.5 xl:gap-5 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#metiers" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors whitespace-nowrap">
              Métiers du monde
            </a>
            <a href="#univers" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors whitespace-nowrap">
              Capacités
            </a>
            <a href="#securite" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors whitespace-nowrap">
              Sécurité
            </a>
            <a href="#tarifs" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors whitespace-nowrap">
              Tarifs
            </a>
            <a href="#applications" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors whitespace-nowrap">
              Applications
            </a>
            <a href="#faq" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors whitespace-nowrap">
              FAQ
            </a>
            <button
              type="button"
              onClick={() => onOpenLegal('about')}
              className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors whitespace-nowrap"
            >
              À propos
            </button>
            <button
              type="button"
              onClick={() => setShowContactModal(true)}
              className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors whitespace-nowrap"
            >
              Contact
            </button>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden md:block">
              <PWAInstallButton
                compact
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
                  onClick={() => onOpenAuth('signin')}
                  className="hidden sm:inline-flex px-3 py-1.5 text-xs font-semibold rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  {texts.signIn}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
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
        {/* Hero Split */}
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6 py-10 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-7 flex flex-col justify-center">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300 text-xs font-semibold mb-4 w-fit shadow-sm">
                <span className="flex h-2 w-2 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-sky-500" />
                </span>
                Groupe Genuis Box · {texts.heroEyebrow}
              </div>

              <h1
                className="font-display font-extrabold tracking-tight text-slate-900 dark:text-slate-100 leading-[1.08]"
                style={{ fontSize: 'clamp(2.1rem, 3.8vw, 3.4rem)', textWrap: 'balance' }}
              >
                Remplacez et automatisez vos fonctions par l’IA dans{' '}
                <span className="bg-gradient-to-r from-sky-600 via-indigo-600 to-cyan-500 bg-clip-text text-transparent">
                  tous les métiers du monde.
                </span>
              </h1>

              <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                {texts.heroSubtitle}
              </p>

              {/* Animated Interactive CTA Buttons */}
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() =>
                    isAuthenticated && onEnterWorkspaceIfAuthenticated
                      ? onEnterWorkspaceIfAuthenticated()
                      : onOpenAuth('signup')
                  }
                  className="relative group overflow-hidden px-6 py-3.5 rounded-xl bg-gradient-to-r from-sky-600 via-sky-500 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white text-sm font-bold shadow-[0_0_25px_rgba(14,165,233,0.35)] hover:shadow-[0_0_35px_rgba(14,165,233,0.55)] transform hover:-translate-y-0.5 hover:scale-[1.03] active:scale-95 transition-all duration-300 inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <span className="absolute inset-0 w-1/2 h-full bg-white/20 skew-x-12 -translate-x-full group-hover:animate-[shimmer_1.2s_infinite]" />
                  <span>{isAuthenticated ? texts.openDashboard : texts.heroPrimaryCta}</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </button>

                {!isAuthenticated && (
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signin')}
                    className="px-5 py-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-sky-500/60 hover:text-sky-600 dark:hover:text-sky-400 text-sm font-semibold text-slate-800 dark:text-slate-200 shadow-sm hover:shadow-[0_0_15px_rgba(14,165,233,0.18)] transform hover:-translate-y-0.5 hover:scale-[1.02] active:scale-95 transition-all duration-300 whitespace-nowrap"
                  >
                    {texts.heroSecondaryCta}
                  </button>
                )}
              </div>

              {/* Required High-Impact Glowing Single-Line Feature Ribbon */}
              <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800/80">
                <div className="relative group overflow-hidden rounded-2xl p-[1.5px] bg-gradient-to-r from-sky-400 via-emerald-400 to-indigo-500 shadow-[0_0_25px_rgba(14,165,233,0.35),0_0_45px_rgba(99,102,241,0.2)] animate-glow-pulse w-full max-w-full">
                  {/* Continuous Luminous Shimmer Sweep Beam (Surbrillance) */}
                  <div className="absolute inset-0 pointer-events-none z-20 overflow-hidden">
                    <div className="w-1/2 h-full bg-gradient-to-r from-transparent via-white/45 dark:via-white/30 to-transparent skew-x-[-22deg] animate-shimmer-sweep" />
                  </div>

                  {/* Inner Content with strictly zero scrollbar and perfectly proportioned sizes */}
                  <div className="relative z-10 w-full overflow-hidden rounded-[14px] bg-slate-900/90 dark:bg-slate-950/95 backdrop-blur-md px-2.5 sm:px-3.5 py-2 flex items-center justify-between text-white text-[9.5px] sm:text-[10.5px] xl:text-[11.5px] tracking-tight font-semibold whitespace-nowrap select-none no-scrollbar">
                    <span className="inline-flex items-center gap-1 sm:gap-1.5 text-sky-300 font-bold shrink-0">
                      <Building2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-sky-400 shrink-0 animate-pulse" />
                      Entreprises & particuliers
                    </span>
                    <span className="text-sky-400/80 font-black text-xs shrink-0 px-0.5">·</span>
                    <span className="inline-flex items-center gap-1 sm:gap-1.5 text-emerald-300 font-bold shrink-0">
                      <Lock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-400 shrink-0" />
                      Double authentification & chiffrement
                    </span>
                    <span className="text-emerald-400/80 font-black text-xs shrink-0 px-0.5">·</span>
                    <span className="inline-flex items-center gap-1 sm:gap-1.5 text-indigo-300 font-bold shrink-0">
                      <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-indigo-400 shrink-0" />
                      Validation humaine obligatoire
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="relative w-full h-[320px] sm:h-[380px] lg:h-[420px] rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800 bg-slate-900 shadow-2xl group">
                <img
                  src="/src/assets/images/hero_ai_workforce_1797195324115.jpg"
                  alt="Équipe autonome d'agents et collaborateurs IA remplaçant les fonctions traditionnelles"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-700"
                />

                {/* Floating HUD Badge */}
                <div className="absolute top-4 right-4 px-3 py-1.5 rounded-lg bg-slate-950/80 backdrop-blur-md border border-sky-500/40 text-xs font-semibold text-sky-300 flex items-center gap-2 shadow-lg">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  Agents IA Opérationnels Actifs
                </div>

                <div className="absolute inset-x-0 bottom-0 p-6 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-transparent text-white">
                  <div className="text-xs font-semibold text-sky-400 mb-1 flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-400" /> Remplacement & Automatisation Intelligente
                  </div>
                  <div className="text-sm font-medium leading-snug text-slate-100">
                    Organigrammes complets, délégations autonomes et contrôle humain garanti sur chaque validation sensible.
                  </div>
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
        <section id="metiers" className="max-w-[1240px] mx-auto px-6 py-16 space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-3">
              <div className="text-xs font-semibold text-sky-700 dark:text-sky-400">
                01. Annuaire mondial des compétences
              </div>
              <h2
                className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100"
                style={{ textWrap: 'balance' }}
              >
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
              <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 aspect-video shadow-xl group">
                <img
                  src="/src/assets/images/ai_world_professions_1797196758031.jpg"
                  alt="Centre d’opérations mondial où des agents IA spécialisés remplacent les fonctions traditionnelles en médecine, finance, ingénierie et droit"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
                />
              </div>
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
        <section id="univers" className="border-y border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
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
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 overflow-hidden flex flex-col">
                <div className="aspect-[4/3] bg-slate-200 dark:bg-slate-800 overflow-hidden group">
                  <img
                    src="/src/assets/images/ai_pedagogy_tutor_1797196757529.jpg"
                    alt="Agent répétiteur IA holographique accompagnant un élève avec modélisation 3D et pédagogie socratique"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                </div>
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
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 overflow-hidden flex flex-col">
                <div className="aspect-[4/3] bg-slate-200 dark:bg-slate-800 overflow-hidden group">
                  <img
                    src="/src/assets/images/ai_studio_engineering_1797196760249.jpg"
                    alt="Poste de travail autonome d'ingénierie et création IA générant code, diffs, architectures 3D et médias"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                </div>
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
                      { src: '/src/assets/images/avatar_africa_executive_1797195324855.jpg', label: 'Afrique', role: 'Direction' },
                      { src: '/src/assets/images/avatar_asia_engineer_1797195323665.jpg', label: 'Asie', role: 'Ingénierie' },
                      { src: '/src/assets/images/avatar_americas_director_1797195323988.jpg', label: 'Amériques', role: 'Opérations' },
                      { src: '/src/assets/images/avatar_europe_strategist_1797195324285.jpg', label: 'Europe', role: 'Gouvernance' },
                      { src: '/src/assets/images/avatar_global_heritage_1797192277674.jpg', label: 'Global', role: 'Affaires' },
                      { src: '/src/assets/images/avatar_exec_classic_1797192275768.jpg', label: 'Finance', role: 'Audit' },
                      { src: '/src/assets/images/avatar_creative_studio_1797192275289.jpg', label: 'Médias', role: 'Studio' },
                      { src: '/src/assets/images/avatar_tutor_pedagogy_1797192276921.jpg', label: 'Pédagogie', role: 'Socratique' },
                    ].map((av) => (
                      <div key={av.src} className="group relative rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 aspect-square">
                        <img
                          src={av.src}
                          alt={`${av.role} - ${av.label}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-x-0 bottom-0 p-1 bg-slate-950/80 backdrop-blur-xs text-[9px] font-semibold text-white text-center truncate">
                          {av.label}
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    Portraits photographiques haute fidélité représentant chaque continent — aucune caricature ni cartoon.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 03. Confiance, Sécurité & Protection des données */}
        <section id="securite" className="max-w-[1240px] mx-auto px-6 py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5">
              <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 aspect-[4/3] relative shadow-xl group">
                <img
                  src="/src/assets/images/sovereignty_defense_vault_1797195321464.jpg"
                  alt="Poste de cybersécurité souveraine avec portail de validation humaine biométrique"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
                />
                <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-slate-950/95 via-slate-950/60 to-transparent text-white">
                  <div className="text-xs font-semibold text-sky-400 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    Contrôle humain obligatoire & Souveraineté
                  </div>
                  <div className="text-[11px] text-slate-300 mt-0.5">
                    Chaque action critique nécessite un accord explicite d’un superviseur avant exécution.
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-6">
              <div>
                <div className="text-xs font-semibold text-sky-700 dark:text-sky-400 mb-2">
                  03. Souveraineté et protection vérifiable
                </div>
                <h2
                  className="font-display text-2xl lg:text-3xl font-bold tracking-tight"
                  style={{ textWrap: 'balance' }}
                >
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

        {/* 04. Tarifs Multi-Devises */}
        <section id="tarifs" className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="max-w-[1240px] mx-auto px-6 py-16">
            <div className="mb-10">
              <div className="text-xs font-semibold text-sky-700 dark:text-sky-400 mb-1">
                04. Forfaits & Abonnements
              </div>
              <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight">
                {texts.pricingTitle}
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Tarifs transparents selon vos volumes d’agents et de missions. Aucune surprise, ajustables à tout moment.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {activePlans.map((plan: any) => (
                <div
                  key={plan.id}
                  className={`p-6 rounded-2xl bg-slate-50/70 dark:bg-slate-950/70 border flex flex-col justify-between ${
                    plan.id === 'pro'
                      ? 'border-sky-600 dark:border-sky-500'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display font-semibold text-lg">{plan.name}</h3>
                      <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                        {plan.maxAgents} agents max
                      </span>
                    </div>
                    <div className="mt-3 font-mono-tabular text-3xl font-bold text-slate-900 dark:text-slate-100">
                      {formatCurrencyAmount(plan.monthlyPriceEur, currency, language, plan.monthlyPriceXof)}
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400"> / mois</span>
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                      {plan.monthlyIncludedCredits.toLocaleString('fr-FR')} crédits mensuels · {plan.maxOrganizations} espace(s)
                    </div>

                    <ul className="mt-5 space-y-2 text-xs text-slate-700 dark:text-slate-300">
                      {(plan.highlights || []).map((h: string) => (
                        <li key={h} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400 shrink-0 mt-0.5" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      isAuthenticated && onEnterWorkspaceIfAuthenticated
                        ? onEnterWorkspaceIfAuthenticated()
                        : onOpenAuth('signup')
                    }
                    className={`mt-6 w-full py-2.5 px-4 rounded-lg text-xs font-semibold transition-colors ${
                      plan.id === 'pro'
                        ? 'bg-sky-700 hover:bg-sky-800 text-white'
                        : 'border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {plan.monthlyPriceEur === 0 ? 'Commencer gratuitement' : `Choisir ${plan.name}`}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 05. Applications Desktop (Windows / Mac / Linux) & Mobile (Android / iOS) */}
        <section
          id="applications"
          className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/80"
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
            />
          </div>
        </section>

        {/* 06. FAQ */}
        <section id="faq" className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="max-w-[900px] mx-auto px-6 py-16">
            <h2 className="font-display text-2xl font-bold tracking-tight mb-8">
              06. {texts.faqTitle}
            </h2>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
              {displayedFaqs.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={`${item.q}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full py-4 flex items-center justify-between gap-4 text-left text-sm font-semibold text-slate-900 dark:text-slate-100"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 text-slate-500 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="pb-4 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Local Country & Sector Pages Directory */}
        {localPages && localPages.length > 0 && (
          <section className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70">
            <div className="max-w-[1240px] mx-auto px-6 py-8">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
                Déploiements locaux par pays et secteur
              </div>
              <div className="flex flex-wrap gap-2.5">
                {localPages.slice(0, 8).map((lp) => (
                  <button
                    key={lp.id}
                    type="button"
                    onClick={() => onOpenLocalPage?.(lp.countryCode, lp.slug)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-sky-600 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
                  >
                    {lp.countryCode} · {lp.serviceFocus}
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-[1240px] mx-auto px-6 py-10 space-y-8 text-xs text-slate-500 dark:text-slate-400">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            <div className="lg:col-span-5 space-y-2.5">
              <div className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                {siteSettings?.logoUrl ? (
                  <img src={siteSettings.logoUrl} alt={brandName} className="w-5 h-5 rounded object-contain" />
                ) : (
                  <Globe2 className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                )}
                <span>{brandName}</span>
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
                    <button
                      type="button"
                      onClick={() => onOpenLegal('about')}
                      className="hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
                    >
                      À propos
                    </button>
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
                    <button
                      type="button"
                      onClick={() => onOpenLegal('legal')}
                      className="hover:text-slate-900 dark:hover:text-slate-200 transition-colors text-left"
                    >
                      {texts.legalNotice}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => onOpenLegal('privacy')}
                      className="hover:text-slate-900 dark:hover:text-slate-200 transition-colors text-left"
                    >
                      {texts.privacyPolicy}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => onOpenLegal('terms')}
                      className="hover:text-slate-900 dark:hover:text-slate-200 transition-colors text-left"
                    >
                      {texts.termsOfUse}
                    </button>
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
