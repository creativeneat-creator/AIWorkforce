import React, { useState } from 'react';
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
  Moon,
  ShieldCheck,
  Sun,
  Users,
} from 'lucide-react';
import type { PlanTierSpec, SupportedLanguage, ThemeMode } from '../shared/types';
import { getUiTexts } from '../lib/i18n';
import { formatCurrencyAmount, type SupportedCurrency } from '../lib/localeCurrency';
import { LocaleCurrencySelector } from './LocaleCurrencySelector';
import type { LegalDocTab } from './LegalPagesView';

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
}

const DEFAULT_PLANS: PlanTierSpec[] = [
  {
    id: 'free',
    name: 'Découverte',
    monthlyPriceEur: 0,
    monthlyPriceXof: 0,
    maxAgents: 2,
    monthlyIncludedCredits: 25,
    maxOrganizations: 1,
    byomAllowed: false,
    digitalTwinAllowed: false,
    highlights: [
      'Jusqu’à 2 agents spécialisés actifs',
      '25 crédits mensuels inclus',
      'Répétiteur scolaire & Studio de base',
    ],
  },
  {
    id: 'starter',
    name: 'Starter',
    monthlyPriceEur: 19,
    monthlyPriceXof: 12500,
    maxAgents: 8,
    monthlyIncludedCredits: 120,
    maxOrganizations: 2,
    byomAllowed: true,
    digitalTwinAllowed: false,
    highlights: [
      'Jusqu’à 8 agents spécialisés actifs',
      '120 crédits mensuels + modèles IA externes',
      'Coffre documentaire chiffré & exports PDF, Word, Excel',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    monthlyPriceEur: 49,
    monthlyPriceXof: 32000,
    maxAgents: 25,
    monthlyIncludedCredits: 400,
    maxOrganizations: 5,
    byomAllowed: true,
    digitalTwinAllowed: true,
    highlights: [
      '25 agents multi-métiers coordonnés',
      'Audit visibilité web complet & Atelier technique',
      'Simulateur d’activité & connecteurs de sites web',
    ],
  },
  {
    id: 'business',
    name: 'Business',
    monthlyPriceEur: 119,
    monthlyPriceXof: 78000,
    maxAgents: 75,
    monthlyIncludedCredits: 1200,
    maxOrganizations: 15,
    byomAllowed: true,
    digitalTwinAllowed: true,
    highlights: [
      '75 agents & générateur d’organigramme complet',
      'Connexion multi-appareils sans limite',
      'Support prioritaire & gestion multi-équipes',
    ],
  },
  {
    id: 'business_plus',
    name: 'Business+',
    monthlyPriceEur: 249,
    monthlyPriceXof: 163000,
    maxAgents: 200,
    monthlyIncludedCredits: 3000,
    maxOrganizations: 40,
    byomAllowed: true,
    digitalTwinAllowed: true,
    highlights: [
      '200 agents & gouvernance par rôles avancée',
      'Bibliothèque d’équipe privée avec modération',
      'Facturation multi-devises & engagement de service',
    ],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    monthlyPriceEur: 590,
    monthlyPriceXof: 387000,
    maxAgents: 1000,
    monthlyIncludedCredits: 10000,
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
      'Accompagnement socratique adapté aux programmes scolaires de chaque pays et assistance complète pour les enseignants.',
    professions: [
      'Répétiteur scolaire adaptatif',
      'Assistant enseignant & gestion de classe',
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
      'Audits web complets, ateliers de correctifs logiciels avec point de restauration, design vectoriel et dossiers multimédias.',
    professions: [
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
}) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [activeSectorId, setActiveSectorId] = useState<string>(WORLD_PROFESSIONS_BY_SECTOR[0].id);

  const texts = getUiTexts(language, 'simple');
  const activeSector =
    WORLD_PROFESSIONS_BY_SECTOR.find((s) => s.id === activeSectorId) || WORLD_PROFESSIONS_BY_SECTOR[0];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract: strictly 3 zones separated by gap-8 with right-aligned icon controls */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 shadow-sm">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 lg:gap-8">
          <a
            href="#top"
            className="flex items-center gap-2.5 font-display font-bold text-lg tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 group"
          >
            <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-sky-600 to-indigo-600 flex items-center justify-center text-white text-xs font-black shadow-md group-hover:scale-105 transition-transform">
              AI
            </div>
            <span>Universal AI Workforce</span>
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              LIVE
            </span>
          </a>

          <nav className="hidden lg:flex items-center gap-3.5 xl:gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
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
            <a href="#faq" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors whitespace-nowrap">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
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
              <button
                type="button"
                onClick={onEnterWorkspaceIfAuthenticated}
                className="px-3.5 sm:px-4 py-2 text-xs font-bold rounded-lg bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white shadow-md shadow-sky-500/20 hover:shadow-sky-500/40 hover:scale-105 active:scale-95 transition-all whitespace-nowrap"
              >
                {texts.openDashboard}
              </button>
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
                {texts.heroEyebrow}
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
              <div className="h-full min-h-[340px] lg:min-h-[460px] rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800 bg-slate-900 relative shadow-2xl group">
                <img
                  src="/src/assets/images/hero_ai_workforce_1797195324115.jpg"
                  alt="Équipe autonome d'agents et collaborateurs IA remplaçant les fonctions traditionnelles"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-700"
                />

                {/* Floating HUD Badges */}
                <div className="absolute top-4 right-4 px-3 py-1.5 rounded-lg bg-slate-950/80 backdrop-blur-md border border-sky-500/40 text-xs font-semibold text-sky-300 flex items-center gap-2 shadow-lg">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  Agents IA Opérationnels Actifs
                </div>

                <div className="absolute inset-x-0 bottom-0 p-6 bg-gradient-to-t from-slate-950/95 via-slate-950/60 to-transparent text-white">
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
                    Aide aux devoirs par questionnement guidé (photo d’exercice, voix, minuteur d’examen) et
                    correction de copies par lot avec validation finale par l’enseignant.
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
                    Générez vos rapports PDF, présentations PowerPoint, feuilles Excel, visuels, audits de site web
                    et correctifs logiciels avec point de restauration immédiat.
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
              {DEFAULT_PLANS.map((plan) => (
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
                      {plan.highlights.map((h) => (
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

        {/* 05. FAQ */}
        <section id="faq" className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
          <div className="max-w-[900px] mx-auto px-6 py-16">
            <h2 className="font-display text-2xl font-bold tracking-tight mb-8">
              05. {texts.faqTitle}
            </h2>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q}>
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
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-[1240px] mx-auto px-6 py-10 flex flex-col md:flex-row md:items-center justify-between gap-6 text-xs text-slate-500 dark:text-slate-400">
          <div className="space-y-1">
            <div className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Globe2 className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              Universal AI Workforce
            </div>
            <p>Plateforme mondiale multi-métiers pour entreprises, établissements et particuliers.</p>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <a href="#metiers" className="hover:text-slate-900 dark:hover:text-slate-200">
              Métiers du monde
            </a>
            <a href="#securite" className="hover:text-slate-900 dark:hover:text-slate-200">
              Sécurité
            </a>
            <a href="#tarifs" className="hover:text-slate-900 dark:hover:text-slate-200">
              Tarifs
            </a>
            <button
              type="button"
              onClick={() => onOpenLegal('legal')}
              className="hover:text-slate-900 dark:hover:text-slate-200"
            >
              {texts.legalNotice}
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="hover:text-slate-900 dark:hover:text-slate-200"
            >
              {texts.privacyPolicy}
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="hover:text-slate-900 dark:hover:text-slate-200"
            >
              {texts.termsOfUse}
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signin')}
              className="font-semibold text-slate-800 dark:text-slate-200 hover:text-sky-700 dark:hover:text-sky-400"
            >
              {texts.signIn}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
