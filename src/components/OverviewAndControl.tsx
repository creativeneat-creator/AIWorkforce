import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Bot,
  BriefcaseBusiness,
  Building,
  Building2,
  Calculator,
  CheckCircle2,
  Clapperboard,
  Clock,
  Code2,
  Download,
  FolderArchive,
  Globe2,
  GraduationCap,
  HardHat,
  HeartPulse,
  Info,
  Languages,
  Layers,
  Megaphone,
  MessagesSquare,
  Phone,
  Play,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sun,
  TrendingUp,
  Truck,
  UserCheck,
  Users,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AgentPerformanceSummary,
  AgentRecord,
  AuditLogRecord,
  CreditLedgerEntry,
  CreditWallet,
  IntegrationReadiness,
  MissionRecord,
  NextGenEconomyPolicy,
  Organization,
  PermissionPolicy,
  ProfessionDefinition,
  StorageAsset,
  SupportedLanguage,
  UiMode,
  UserFreeAvailabilityStatus,
} from '../shared/types';
import type { NavSectionId } from '../lib/i18n';
import { RISK_LABELS } from '../lib/i18n';
import { formatCurrencyAmount, type SupportedCurrency } from '../lib/localeCurrency';
import { computeUnlockedRoleCapabilities } from '../shared/roleIntelligence';
import { apiFetch } from '../lib/supabaseClient';
import { ModernDoubleRowRail } from './ModernDoubleRowRail';
import { PhoneStepUpModal } from './PhoneStepUpModal';
import type { CatalogRecruitIntent } from './AgentAndProfessionViews';

interface OverviewProps {
  uiMode: UiMode;
  language?: SupportedLanguage;
  currency?: SupportedCurrency;
  organization: Organization;
  readiness: IntegrationReadiness;
  agents: AgentRecord[];
  professions: ProfessionDefinition[];
  permissions: PermissionPolicy[];
  missions: MissionRecord[];
  assets: StorageAsset[];
  wallet: CreditWallet;
  isPlatformAdmin?: boolean;
  onNavigate: (section: NavSectionId) => void;
  onOpenAgentDesk?: (agentId?: string) => void;
  onRecruitFromSpace?: (intent: CatalogRecruitIntent) => void;
}

type SpaceCategoryId =
  | 'ALL'
  | 'pilotage'
  | 'education'
  | 'studios'
  | 'reglemente'
  | 'industrie'
  | 'commerce';

interface SpecializedSpaceItem {
  id: string;
  title: string;
  subtitle: string;
  domainLabel: string;
  category: Exclude<SpaceCategoryId, 'ALL'>;
  target: NavSectionId;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
  recruitIntent?: CatalogRecruitIntent;
}

const SPACE_CATEGORIES: { id: SpaceCategoryId; label: string }[] = [
  { id: 'ALL', label: 'Tous les espaces (24)' },
  { id: 'pilotage', label: 'Pilotage & IA' },
  { id: 'education', label: 'Éducation & Savoir' },
  { id: 'studios', label: 'Studios & Tech' },
  { id: 'reglemente', label: 'Réglementé A→E' },
  { id: 'industrie', label: 'BTP & Industrie' },
  { id: 'commerce', label: 'Commerce & Services' },
];

const SPECIALIZED_SPACES: SpecializedSpaceItem[] = [
  {
    id: 'company',
    title: 'Recruter pour mon entreprise',
    subtitle: 'BTP, Agence Comm, Studio, Santé, École : 1 poste = 1 agent avec missions automatiques et horaires.',
    domainLabel: 'Entreprises & Postes',
    category: 'pilotage',
    target: 'workforce',
    accentClass: 'bg-sky-500/10 text-sky-700 dark:text-sky-400',
    icon: Building2,
  },
  {
    id: 'agent_desk',
    title: 'Bureau & Chat IA 1-à-1',
    subtitle: 'Messagerie temps réel, pièces jointes, réunions multi-agents et objectifs mesurés.',
    domainLabel: 'Communication',
    category: 'pilotage',
    target: 'agent_desk',
    accentClass: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400',
    icon: MessagesSquare,
  },
  {
    id: 'btp_quick',
    title: 'Créer un poste directement',
    subtitle: 'Sélection parmi 370+ métiers mondiaux & ateliers 3D, avatar éditable et démarrage immédiat.',
    domainLabel: 'Création directe 1:1',
    category: 'pilotage',
    target: 'workforce',
    accentClass: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-400',
    icon: BriefcaseBusiness,
  },
  {
    id: 'governance_ae',
    title: 'Gouvernance & Garde-fous A→E',
    subtitle: 'Matrice de risque stricte, validation humaine obligatoire et plages horaires.',
    domainLabel: 'Contrôle & Sécurité',
    category: 'pilotage',
    target: 'workforce',
    accentClass: 'bg-slate-500/10 text-slate-700 dark:text-slate-300',
    icon: ShieldCheck,
  },
  {
    id: 'tutor',
    title: 'Répétiteur scolaire adaptatif',
    subtitle: 'Explication socratique des cours, photo d’exercice, quiz, voix et contrôle parental.',
    domainLabel: 'Pédagogie & Élèves',
    category: 'education',
    target: 'tutor',
    accentClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    icon: GraduationCap,
    recruitIntent: {
      title: 'Répétiteur scolaire à domicile',
      department: 'Éducation & Pédagogie',
      responsibilities: [
        'Expliquer les leçons étape par étape selon la méthode socratique',
        'Corriger les devoirs photo et préparer des quiz adaptés',
        'Produire des bilans hebdomadaires pour les parents',
      ],
      requiredSoftware: ['Tableau interactif', 'Générateur Quiz', 'Synthèse vocale'],
      requiresHumanEscalation: false,
      hierarchyTier: 3,
    },
  },
  {
    id: 'teacher',
    title: 'Assistant enseignant & correction',
    subtitle: 'Fiches de séance, correction par lot, barème personnalisé et bulletins PDF/XLSX.',
    domainLabel: 'Enseignement & Classes',
    category: 'education',
    target: 'teacher',
    accentClass: 'bg-teal-500/10 text-teal-700 dark:text-teal-400',
    icon: BookOpen,
    recruitIntent: {
      title: 'Assistant enseignant & correction',
      department: 'Éducation & Pédagogie',
      responsibilities: [
        'Préparer les plans de séance et exercices différenciés',
        'Corriger des lots de copies avec barème transparent',
        'Générer les bulletins et synthèses de classe PDF/XLSX',
      ],
      requiredSoftware: ['Éditeur de barème', 'Export PDF/XLSX'],
      requiresHumanEscalation: true,
      hierarchyTier: 2,
    },
  },
  {
    id: 'languages_coach',
    title: 'Coach Langues & Concours',
    subtitle: 'Pratique orale multilingue, préparation TOEFL/IELTS/DELF et examens blancs.',
    domainLabel: 'Langues & Examens',
    category: 'education',
    target: 'workforce',
    accentClass: 'bg-violet-500/10 text-violet-700 dark:text-violet-400',
    icon: Languages,
    recruitIntent: {
      title: 'Formateur Langues & Préparation Concours',
      department: 'Éducation & Pédagogie',
      responsibilities: [
        'Conduire des simulations orales et corrections grammaticales',
        'Concevoir des plans de révision intensifs personnalisés',
      ],
      requiredSoftware: ['Audio Studio', 'Fiches Anki/Quiz'],
      requiresHumanEscalation: false,
      hierarchyTier: 3,
    },
  },
  {
    id: 'lms_architect',
    title: 'Ingénierie Pédagogique & LMS',
    subtitle: 'Structuration de formations en ligne, syllabus, modules vidéo et certifications.',
    domainLabel: 'Formation Pro',
    category: 'education',
    target: 'workforce',
    accentClass: 'bg-sky-500/10 text-sky-700 dark:text-sky-400',
    icon: Layers,
    recruitIntent: {
      title: 'Concepteur E-Learning & LMS',
      department: 'Éducation & Pédagogie',
      responsibilities: [
        'Scénariser les parcours de formation et évaluations',
        'Produire les supports PPTX, PDF et guides formateurs',
      ],
      requiredSoftware: ['LMS Builder', 'Export PPTX/PDF'],
      requiresHumanEscalation: false,
      hierarchyTier: 2,
    },
  },
  {
    id: 'creative',
    title: 'Studio Créatif & Production',
    subtitle: 'Équipe de tournage, storyboards vidéo, SVG, PPTX, Word/PDF et audio WAV.',
    domainLabel: 'Tournage & Médias',
    category: 'studios',
    target: 'creative',
    accentClass: 'bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-400',
    icon: Clapperboard,
    recruitIntent: {
      title: 'Directeur Artistique & Studio Production',
      department: 'Création, Médias & Production',
      responsibilities: [
        'Réaliser des storyboards, visuels HD et présentations clients',
        'Orchestrer la production vidéo, audio et documentaire',
      ],
      requiredSoftware: ['Studio Créatif', 'Générateur PPTX/PDF/WAV'],
      requiresHumanEscalation: false,
      hierarchyTier: 2,
    },
  },
  {
    id: 'seo',
    title: 'Audit SEO 32 points & SGEO',
    subtitle: 'Analyse HTTP technique réelle, balises, sécurité et Schema.org JSON-LD.',
    domainLabel: 'Visibilité Web',
    category: 'studios',
    target: 'seo_studio',
    accentClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    icon: Globe2,
    recruitIntent: {
      title: 'Consultant SEO & Visibilité Web',
      department: 'Marketing, SEO & Croissance',
      responsibilities: [
        'Exécuter des audits techniques 32 points et corriger le maillage',
        'Optimiser les pages locales et données structurées Schema.org',
      ],
      requiredSoftware: ['Labo SEO 32 pts', 'Analyseur HTTP'],
      requiresHumanEscalation: false,
      hierarchyTier: 2,
    },
  },
  {
    id: 'dev',
    title: 'Atelier Développeur & Code',
    subtitle: 'Correctifs structurés avec diff unifié, revue de risque et restauration immédiate.',
    domainLabel: 'Ingénierie Code',
    category: 'studios',
    target: 'dev_studio',
    accentClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
    icon: Code2,
    recruitIntent: {
      title: 'Ingénieur Full-Stack & DevOps',
      department: 'Technologie, Cloud & IA',
      responsibilities: [
        'Analyser les journaux d’erreur et proposer des patchs sécurisés',
        'Vérifier la qualité TypeScript, API REST et sécurité',
      ],
      requiredSoftware: ['Git Diff Reviewer', 'Terminal & CI'],
      requiresHumanEscalation: true,
      hierarchyTier: 2,
    },
  },
  {
    id: 'omnichannel',
    title: 'Pôle Omnicanal & Réseaux',
    subtitle: 'Animation WhatsApp, Telegram, calendriers éditoriaux et support client 24/7.',
    domainLabel: 'Social & Support',
    category: 'studios',
    target: 'workforce',
    accentClass: 'bg-pink-500/10 text-pink-700 dark:text-pink-400',
    icon: Megaphone,
    recruitIntent: {
      title: 'Community Manager & Omnicanal',
      department: 'Marketing, SEO & Croissance',
      responsibilities: [
        'Planifier les campagnes multicanales et répondre aux prospects',
        'Mesurer l’engagement et qualifier les demandes entrantes',
      ],
      requiredSoftware: ['Hub Omnicanal', 'Calendrier Éditorial'],
      requiresHumanEscalation: false,
      hierarchyTier: 3,
    },
  },
  {
    id: 'accounting_ohada',
    title: 'Comptabilité & Finance OHADA',
    subtitle: 'Saisie comptable, rapprochements bancaires, TVA et clôtures sous contrôle.',
    domainLabel: 'Finance & Audit',
    category: 'reglemente',
    target: 'workforce',
    accentClass: 'bg-blue-500/10 text-blue-700 dark:text-blue-400',
    icon: Calculator,
    recruitIntent: {
      title: 'Expert-Comptable & Fiscalité',
      department: 'Finance, Comptabilité & Audit',
      responsibilities: [
        'Contrôler les écritures comptables et rapprochements bancaires',
        'Préparer les déclarations fiscales et états financiers OHADA/IFRS',
      ],
      requiredSoftware: ['Excel / Ledger', 'Export Liasse PDF'],
      requiresHumanEscalation: true,
      hierarchyTier: 1,
    },
  },
  {
    id: 'legal_compliance',
    title: 'Juridique, Contrats & RGPD',
    subtitle: 'Analyse de clauses critiques, baux, CGV/CGU et registres de conformité.',
    domainLabel: 'Droit & Conformité',
    category: 'reglemente',
    target: 'workforce',
    accentClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
    icon: Scale,
    recruitIntent: {
      title: 'Juriste Contrats & Conformité',
      department: 'Juridique & Gouvernance',
      responsibilities: [
        'Relire les contrats commerciaux et signaler les risques juridiques',
        'Rédiger les politiques de confidentialité, CGU et avenants',
      ],
      requiredSoftware: ['Word Scellé', 'Matrice Risque A→E'],
      requiresHumanEscalation: true,
      hierarchyTier: 2,
    },
  },
  {
    id: 'health_coordination',
    title: 'Santé & Coordination Patients',
    subtitle: 'Triage administratif, dossiers médicaux, rappels de rendez-vous et protocoles.',
    domainLabel: 'Santé Encadrée',
    category: 'reglemente',
    target: 'workforce',
    accentClass: 'bg-rose-500/10 text-rose-700 dark:text-rose-400',
    icon: HeartPulse,
    recruitIntent: {
      title: 'Coordinateur Santé & Dossier Patient',
      department: 'Santé & Sciences Médicales',
      responsibilities: [
        'Organiser les plannings médicaux et comptes rendus administratifs',
        'Escalade immédiate au praticien humain pour tout avis clinique',
      ],
      requiredSoftware: ['Agenda Clinique', 'Coffre Chiffré'],
      requiresHumanEscalation: true,
      hierarchyTier: 2,
    },
  },
  {
    id: 'hr_payroll',
    title: 'Direction RH, Paie & Talents',
    subtitle: 'Contrats d’embauche, préparation paie, congés et bilans annuels d’équipe.',
    domainLabel: 'Ressources Humaines',
    category: 'reglemente',
    target: 'workforce',
    accentClass: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400',
    icon: Users,
    recruitIntent: {
      title: 'Responsable RH & Administration Paie',
      department: 'Ressources Humaines',
      responsibilities: [
        'Préparer les contrats, variables de paie et dossiers du personnel',
        'Suivre les entretiens annuels et plans de formation',
      ],
      requiredSoftware: ['SIRH & Excel Paie', 'Coffre RH'],
      requiresHumanEscalation: true,
      hierarchyTier: 2,
    },
  },
  {
    id: 'btp_site',
    title: 'Conducteur de Travaux & BTP',
    subtitle: 'Devis gros œuvre, planning chantier, sous-traitants et rapports sécurité.',
    domainLabel: 'BTP & Chantiers',
    category: 'industrie',
    target: 'workforce',
    accentClass: 'bg-orange-500/10 text-orange-700 dark:text-orange-400',
    icon: HardHat,
    recruitIntent: {
      title: 'Conducteur de Travaux BTP',
      department: 'BTP, Génie Civil & Architecture',
      responsibilities: [
        'Suivre l’avancement des lots, métrés et approvisionnements',
        'Rédiger les PV de chantier hebdomadaires et contrôles HSE',
      ],
      requiredSoftware: ['Planning Gantt', 'Tableur Métrés'],
      requiresHumanEscalation: true,
      hierarchyTier: 2,
    },
  },
  {
    id: 'architecture_design',
    title: 'Architecture & Bureau d’Études',
    subtitle: 'Cahiers des charges techniques, CCTP, normes d’urbanisme et appels d’offres.',
    domainLabel: 'Maîtrise d’Œuvre',
    category: 'industrie',
    target: 'workforce',
    accentClass: 'bg-stone-500/10 text-stone-700 dark:text-stone-300',
    icon: Building,
    recruitIntent: {
      title: 'Architecte & Maître d’Œuvre',
      department: 'BTP, Génie Civil & Architecture',
      responsibilities: [
        'Structurer les dossiers d’appels d’offres et notices descriptives',
        'Coordonner les bureaux d’études techniques et permis',
      ],
      requiredSoftware: ['Dossier CCTP', 'Export PDF Plans'],
      requiresHumanEscalation: true,
      hierarchyTier: 1,
    },
  },
  {
    id: 'supply_chain',
    title: 'Logistique, Transit & Douane',
    subtitle: 'Suivi import-export, connaissements, stocks entrepôt et plans de tournées.',
    domainLabel: 'Supply Chain',
    category: 'industrie',
    target: 'workforce',
    accentClass: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-400',
    icon: Truck,
    recruitIntent: {
      title: 'Responsable Logistique & Import-Export',
      department: 'Logistique, Transport & Douane',
      responsibilities: [
        'Préparer les dossiers douaniers et suivre les expéditions maritimes/aériennes',
        'Optimiser les niveaux de stock et coûts de transport',
      ],
      requiredSoftware: ['Suivi Conteneurs', 'Excel Stocks'],
      requiresHumanEscalation: false,
      hierarchyTier: 2,
    },
  },
  {
    id: 'solar_energy',
    title: 'Énergie Solaire & Transition',
    subtitle: 'Dimensionnement photovoltaïque, audits énergétiques et maintenance réseau.',
    domainLabel: 'Énergie & Climat',
    category: 'industrie',
    target: 'workforce',
    accentClass: 'bg-yellow-500/10 text-yellow-700 dark:text-yellow-400',
    icon: Sun,
    recruitIntent: {
      title: 'Ingénieur Énergie Solaire & Audits',
      department: 'Énergie, Environnement & Agro',
      responsibilities: [
        'Calculer le dimensionnement des centrales solaires et ROI client',
        'Établir les bilans carbone et plans de maintenance préventive',
      ],
      requiredSoftware: ['Calculateur PV', 'Rapport Technique PDF'],
      requiresHumanEscalation: false,
      hierarchyTier: 2,
    },
  },
  {
    id: 'sales_b2b',
    title: 'Direction Commerciale & B2B',
    subtitle: 'Prospection ciblée, propositions commerciales, relances CRM et closing.',
    domainLabel: 'Ventes & Pipeline',
    category: 'commerce',
    target: 'workforce',
    accentClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    icon: TrendingUp,
    recruitIntent: {
      title: 'Directeur Commercial B2B',
      department: 'Ventes & Développement Commercial',
      responsibilities: [
        'Qualifier les comptes stratégiques et rédiger des offres gagnantes',
        'Piloter le pipeline de ventes et relancer les devis en attente',
      ],
      requiredSoftware: ['CRM & Pipeline', 'Générateur Devis'],
      requiresHumanEscalation: false,
      hierarchyTier: 1,
    },
  },
  {
    id: 'ecommerce_retail',
    title: 'E-Commerce & Conversion Retail',
    subtitle: 'Fiches produits multilingues, merchandising, pricing et fidélisation client.',
    domainLabel: 'Boutiques & Retail',
    category: 'commerce',
    target: 'workforce',
    accentClass: 'bg-purple-500/10 text-purple-700 dark:text-purple-400',
    icon: ShoppingBag,
    recruitIntent: {
      title: 'Responsable E-Commerce & Conversion',
      department: 'Commerce, Retail & E-Commerce',
      responsibilities: [
        'Optimiser les catalogues produits SEO et fiches de vente',
        'Réduire l’abandon panier et automatiser les réponses SAV',
      ],
      requiredSoftware: ['Catalogue E-Commerce', 'Analytics'],
      requiresHumanEscalation: false,
      hierarchyTier: 2,
    },
  },
  {
    id: 'real_estate',
    title: 'Immobilier, Syndic & Gestion',
    subtitle: 'Estimations de biens, mandats, quittances locatives et visites qualifiées.',
    domainLabel: 'Immobilier',
    category: 'commerce',
    target: 'workforce',
    accentClass: 'bg-sky-500/10 text-sky-700 dark:text-sky-400',
    icon: Building2,
    recruitIntent: {
      title: 'Gestionnaire Immobilier & Syndic',
      department: 'Immobilier & Gestion Locative',
      responsibilities: [
        'Gérer les baux, quittances, relances loyers et états des lieux',
        'Rédiger les annonces immobilières et dossiers acquéreurs',
      ],
      requiredSoftware: ['Registre Locatif', 'Word/PDF Mandats'],
      requiresHumanEscalation: true,
      hierarchyTier: 2,
    },
  },
  {
    id: 'hospitality_food',
    title: 'Hôtellerie, Tourisme & Food',
    subtitle: 'Réservations, conciergerie multilingue, cartes/menus et réponses avis clients.',
    domainLabel: 'Accueil & Tourisme',
    category: 'commerce',
    target: 'workforce',
    accentClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
    icon: Utensils,
    recruitIntent: {
      title: 'Directeur Hôtellerie & Conciergerie',
      department: 'Hôtellerie, Restauration & Tourisme',
      responsibilities: [
        'Gérer les réservations VIP et recommandations touristiques multilingues',
        'Répondre aux avis en ligne et optimiser les plannings d’accueil',
      ],
      requiredSoftware: ['Booking Desk', 'Traducteur Multilingue'],
      requiresHumanEscalation: false,
      hierarchyTier: 2,
    },
  },
];

export const OverviewView: React.FC<OverviewProps> = ({
  uiMode,
  language = 'fr',
  currency = 'XOF',
  organization,
  readiness,
  agents,
  professions,
  permissions,
  missions,
  assets,
  wallet,
  isPlatformAdmin = false,
  onNavigate,
  onOpenAgentDesk,
  onRecruitFromSpace,
}) => {
  const [goalQuery, setGoalQuery] = useState('');
  const [spaceCategory, setSpaceCategory] = useState<SpaceCategoryId>('ALL');
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const [perfList, setPerfList] = useState<AgentPerformanceSummary[]>([]);
  const [freeAvailability, setFreeAvailability] = useState<UserFreeAvailabilityStatus | null>(null);
  const [economyPolicy, setEconomyPolicy] = useState<NextGenEconomyPolicy | null>(null);
  const [economyInfoOpen, setEconomyInfoOpen] = useState(false);
  const [phoneStepUpOpen, setPhoneStepUpOpen] = useState(false);

  const reloadFreeAvailability = () => {
    apiFetch<{ status?: UserFreeAvailabilityStatus }>(
      `/api/phase711/free-availability?organizationId=${encodeURIComponent(organization.id)}`,
      { skipConfirm: true },
    )
      .then((res) => {
        if (res.status) setFreeAvailability(res.status);
      })
      .catch(() => {
        // non-blocking
      });
  };

  useEffect(() => {
    let cancelled = false;
    apiFetch<{ performance?: AgentPerformanceSummary[] }>(
      `/api/phase711/state?organizationId=${encodeURIComponent(organization.id)}`,
    )
      .then((res) => {
        if (!cancelled && Array.isArray(res.performance)) {
          setPerfList(res.performance);
        }
      })
      .catch(() => {
        // non-blocking telemetry
      });
    apiFetch<{ status?: UserFreeAvailabilityStatus }>(
      `/api/phase711/free-availability?organizationId=${encodeURIComponent(organization.id)}`,
      { skipConfirm: true },
    )
      .then((res) => {
        if (!cancelled && res.status) {
          setFreeAvailability(res.status);
        }
      })
      .catch(() => {
        // non-blocking
      });
    apiFetch<{ policy?: NextGenEconomyPolicy }>(
      `/api/nextgen/economy-policy?organizationId=${encodeURIComponent(organization.id)}`,
      { skipConfirm: true },
    )
      .then((res) => {
        if (!cancelled && res.policy) {
          setEconomyPolicy(res.policy);
        }
      })
      .catch(() => {
        // non-blocking
      });
    return () => {
      cancelled = true;
    };
  }, [organization.id]);

  const caps = useMemo(
    () => computeUnlockedRoleCapabilities(agents, isPlatformAdmin),
    [agents, isPlatformAdmin],
  );

  const isTargetUnlocked = (target: NavSectionId) => {
    if (target === 'tutor') return caps.canTutor;
    if (target === 'teacher') return caps.canTeacher;
    if (target === 'creative') return caps.canCreative;
    if (target === 'seo_studio') return caps.canSeoStudio;
    if (target === 'dev_studio') return caps.canDevStudio;
    return true;
  };

  const visibleAgents = useMemo(() => agents.filter((a) => a.status !== 'archived'), [agents]);
  const pendingApprovals = missions.filter((m) => m.status === 'awaiting_approval');
  const activeAgents = visibleAgents.filter((a) => a.status === 'active').length;
  const activePolicies = permissions.filter((p) => !p.revokedAt).length;
  const totalCredits = wallet.purchasedCredits + wallet.monthlyIncludedCredits;

  const filteredSpaces = useMemo(() => {
    const q = goalQuery.trim().toLowerCase();
    return SPECIALIZED_SPACES.filter((item) => {
      if (spaceCategory !== 'ALL' && item.category !== spaceCategory) return false;
      if (!q) return true;
      const hay = `${item.title} ${item.subtitle} ${item.domainLabel} ${item.recruitIntent?.department || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [spaceCategory, goalQuery]);

  function handleOpenSpecializedSpace(item: SpecializedSpaceItem) {
    const unlocked = isTargetUnlocked(item.target);
    if (unlocked && item.target !== 'workforce') {
      onNavigate(item.target);
      return;
    }
    if (item.recruitIntent && onRecruitFromSpace) {
      onRecruitFromSpace(item.recruitIntent);
      return;
    }
    onNavigate(unlocked ? item.target : 'workforce');
  }

  function handleCustomGoalSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = goalQuery.trim().toLowerCase();
    if (!q) {
      onNavigate('workforce');
      return;
    }
    if (q.includes('répétiteur') || q.includes('repetiteur') || q.includes('élève') || q.includes('devoir')) {
      const tutorItem = SPECIALIZED_SPACES.find((s) => s.id === 'tutor')!;
      handleOpenSpecializedSpace(tutorItem);
      return;
    }
    if (q.includes('enseignant') || q.includes('classe') || q.includes('copie') || q.includes('bulletin')) {
      const teacherItem = SPECIALIZED_SPACES.find((s) => s.id === 'teacher')!;
      handleOpenSpecializedSpace(teacherItem);
      return;
    }
    if (q.includes('seo') || q.includes('référencement')) {
      const seoItem = SPECIALIZED_SPACES.find((s) => s.id === 'seo')!;
      handleOpenSpecializedSpace(seoItem);
      return;
    }
    if (q.includes('code') || q.includes('dev') || q.includes('patch')) {
      const devItem = SPECIALIZED_SPACES.find((s) => s.id === 'dev')!;
      handleOpenSpecializedSpace(devItem);
      return;
    }
    if (q.includes('créa') || q.includes('vidéo') || q.includes('tournage') || q.includes('image') || q.includes('pdf')) {
      const creativeItem = SPECIALIZED_SPACES.find((s) => s.id === 'creative')!;
      handleOpenSpecializedSpace(creativeItem);
      return;
    }
    const matchedSpace = SPECIALIZED_SPACES.find((item) =>
      `${item.title} ${item.subtitle} ${item.domainLabel} ${item.recruitIntent?.department || ''}`
        .toLowerCase()
        .includes(q),
    );
    if (matchedSpace) {
      handleOpenSpecializedSpace(matchedSpace);
      return;
    }
    onNavigate('workforce');
  }

  const workflowStages = [
    {
      step: '01',
      title: 'Entreprise ou Poste',
      detail: 'Choisissez un secteur (BTP, Agence, Studio...) ou créez un poste directement.',
      done: visibleAgents.length > 0,
      target: 'workforce' as NavSectionId,
      icon: Building2,
    },
    {
      step: '02',
      title: 'Agent, Avatar & Horaires',
      detail: '1 poste = 1 agent avec avatar mondial et plage horaire configurée.',
      done: visibleAgents.length > 0,
      target: 'workforce' as NavSectionId,
      icon: UserCheck,
    },
    {
      step: '03',
      title: 'Missions Automatiques',
      detail: 'Chaque recrutement génère immédiatement les premières missions du poste.',
      done: missions.length > 0,
      target: 'missions' as NavSectionId,
      icon: Layers,
    },
    {
      step: '04',
      title: 'Validation & Livrables',
      detail: 'Approuvez les actions sensibles et archivez les fichiers au coffre.',
      done: pendingApprovals.length === 0 && missions.length > 0,
      target: pendingApprovals.length > 0 ? ('missions' as NavSectionId) : ('storage' as NavSectionId),
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="space-y-5 sm:space-y-8 studio-enter">
      {/* Executive Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 sm:gap-4 border-b border-slate-200 dark:border-slate-800 pb-4 sm:pb-6">
        <div className="space-y-1">
          <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
            <span className="font-semibold text-slate-700 dark:text-slate-300">{organization.name}</span>
            <span aria-hidden="true">·</span>
            <span>{organization.sector}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              {organization.country} / {organization.currency}
            </span>
          </div>
          <h1 className="font-display text-lg sm:text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance leading-snug">
            {uiMode === 'simple'
              ? 'Pilotage de votre organisation et équipes IA'
              : 'Console de pilotage · Capital Humain, Missions & Conformité'}
          </h1>
          <p className="text-[12px] sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl leading-snug">
            Supervision humaine en direct : chaque poste créé déploie son agent, son avatar, ses KPI et ses missions.
          </p>
        </div>

        <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-2 shrink-0 pb-0.5">
          <button
            type="button"
            onClick={() => (onOpenAgentDesk ? onOpenAgentDesk() : onNavigate('agent_desk'))}
            className="px-3.5 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-medium rounded-xl sm:rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/40 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 sm:gap-2"
          >
            <MessagesSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>Bureau & Chat IA</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('workforce')}
            className="px-3.5 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-medium rounded-xl sm:rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 sm:gap-2"
          >
            <BriefcaseBusiness className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <span>Créer un poste</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('missions')}
            className="px-3.5 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold rounded-xl sm:rounded-lg bg-sky-700 hover:bg-sky-800 text-white transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 sm:gap-2"
          >
            <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>Mission</span>
          </button>
        </div>
      </div>

      {/* Onboarding Banner (clean hairline surface, zero pill/dot clutter) */}
      {visibleAgents.length === 0 && !onboardingDismissed && (
        <div className="p-5 rounded-xl border border-sky-200 dark:border-sky-800/70 bg-sky-50/70 dark:bg-sky-950/30 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Bienvenue dans votre espace {organization.name}
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 max-w-3xl leading-relaxed">
              Démarrez en sélectionnant une entreprise préconfigurée (BTP, Agence de communication, Équipe de tournage et de production, École avec Répétiteur & explication pédagogique des cours, Clinique...) ou créez un poste directement en un clic.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOnboardingDismissed(true)}
            aria-label="Fermer l’aide de démarrage"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-sky-100 dark:hover:bg-sky-900/40 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Guided 4-Step Operational Chain — Horizontal swipeable stepper on mobile */}
      <section className="rounded-2xl sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-3 sm:space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2">
          <div>
            <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
              Chaîne logique de déploiement
            </h2>
            <p className="text-[11.5px] sm:text-xs text-slate-500 dark:text-slate-400">
              4 étapes continues du poste jusqu’aux livrables.
            </p>
          </div>
          <span className="text-[11px] sm:text-xs font-mono-tabular text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {activeAgents} actif(s) · {missions.length} mission(s) · {pendingApprovals.length} à valider
          </span>
        </div>

        <div className="flex overflow-x-auto snap-x snap-mandatory gap-2.5 no-scrollbar sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:gap-3 pt-0.5">
          {workflowStages.map((stage) => {
            const Icon = stage.icon;
            return (
              <button
                key={stage.step}
                type="button"
                onClick={() => onNavigate(stage.target)}
                className="snap-start shrink-0 w-[68vw] max-w-[235px] sm:w-auto sm:max-w-none p-3.5 sm:p-4 rounded-xl sm:rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-sky-500 dark:hover:border-sky-500 text-left transition-colors group space-y-1.5 sm:space-y-2"
              >
                <div className="flex items-center justify-between text-[11px] sm:text-xs">
                  <span className="font-mono-tabular font-semibold text-sky-700 dark:text-sky-400">
                    Étape {stage.step}
                  </span>
                  {stage.done ? (
                    <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors" />
                  )}
                </div>
                <div className="text-[13px] sm:text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                  {stage.title}
                </div>
                <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2 sm:line-clamp-none">
                  {stage.detail}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4 Primary KPI strip — Spacious 2x2 Bento Grid on mobile (zero overflow) */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="p-3.5 sm:p-5 rounded-2xl sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between overflow-hidden min-w-0">
          <div>
            <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="truncate">Postes actifs</span>
              <Bot className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-1.5">
              <span className="text-xl sm:text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100 leading-none">
                {activeAgents}{' '}
                <span className="text-xs sm:text-sm font-normal text-slate-400">/ {visibleAgents.length}</span>
              </span>
              <button
                type="button"
                onClick={() => onNavigate('workforce')}
                className="hidden sm:inline-flex text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline items-center gap-1 whitespace-nowrap"
              >
                Gérer <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <p className="mt-1.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-snug">
              <span className="sm:hidden">199+ métiers mondiaux</span>
              <span className="hidden sm:inline">199+ métiers & qualifications mondiales disponibles</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('workforce')}
            className="sm:hidden mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 w-full flex items-center justify-between text-[11px] font-semibold text-sky-700 dark:text-sky-400 whitespace-nowrap"
          >
            <span>Gérer</span>
            <ArrowRight className="w-3 h-3 shrink-0" />
          </button>
        </div>

        <div className="p-3.5 sm:p-5 rounded-2xl sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between overflow-hidden min-w-0">
          <div>
            <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="truncate">Validations</span>
              <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-1.5">
              <span className="text-xl sm:text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100 leading-none">
                {pendingApprovals.length}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('missions')}
                className="hidden sm:inline-flex text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline items-center gap-1 whitespace-nowrap"
              >
                Voir <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <p className="mt-1.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono-tabular truncate">
              {missions.length} mission(s)
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('missions')}
            className="sm:hidden mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 w-full flex items-center justify-between text-[11px] font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap"
          >
            <span>Voir</span>
            <ArrowRight className="w-3 h-3 shrink-0" />
          </button>
        </div>

        <div className="p-3.5 sm:p-5 rounded-2xl sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between overflow-hidden min-w-0">
          <div>
            <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="truncate">Garde-fous</span>
              <Scale className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-1.5">
              <span className="text-xl sm:text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100 leading-none">
                {activePolicies}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('workforce')}
                className="hidden sm:inline-flex text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline items-center gap-1 whitespace-nowrap"
              >
                Règles <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <p className="mt-1.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
              Risques A à E actifs
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('workforce')}
            className="sm:hidden mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 w-full flex items-center justify-between text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 whitespace-nowrap"
          >
            <span>Règles</span>
            <ArrowRight className="w-3 h-3 shrink-0" />
          </button>
        </div>

        <div className="relative p-3.5 sm:p-5 rounded-2xl sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between min-w-0">
          <div>
            <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="truncate">{freeAvailability?.isFreeTier && totalCredits <= 0 ? 'Découverte' : 'Crédits'}</span>
              <Wallet className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            </div>
            {freeAvailability?.isFreeTier && totalCredits <= 0 ? (
              <>
                <div className="mt-2 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 sm:gap-2">
                  <span className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate leading-tight">
                    {freeAvailability.availabilityLevel === 'optimal'
                      ? 'Serveur dispo'
                      : freeAvailability.availabilityLevel === 'moderate'
                      ? 'Affluence mod.'
                      : 'Capacité lim.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('payments')}
                    className="hidden sm:inline-flex text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline items-center gap-1 shrink-0 whitespace-nowrap"
                  >
                    Pass 24h / Crédits <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono-tabular truncate">
                  {freeAvailability.dailyCap > 0
                    ? `${freeAvailability.dailyUsed}/${freeAvailability.dailyCap} req./j`
                    : 'Accès partagé'}
                  {freeAvailability.modelCreditsTotal > 0
                    ? ` · +${freeAvailability.modelCreditsTotal} cr.`
                    : ` · ${assets.length} fich.`}
                </p>
                {freeAvailability.phoneStepUpRequired && (
                  <button
                    type="button"
                    onClick={() => setPhoneStepUpOpen(true)}
                    className="mt-2 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[10.5px] font-semibold whitespace-nowrap"
                  >
                    <Phone className="w-3 h-3 shrink-0" />
                    <span>Vérifier SMS</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <div className="mt-2 flex items-baseline justify-between gap-1.5">
                  <span className="text-xl sm:text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100 leading-none truncate">
                    {totalCredits.toFixed(1)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('payments')}
                    className="hidden sm:inline-flex text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline items-center gap-1 shrink-0 whitespace-nowrap"
                  >
                    Recharger <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono-tabular truncate">
                  <span className="sm:hidden">{wallet.purchasedCredits.toFixed(0)} permanents · {assets.length} fich.</span>
                  <span className="hidden sm:inline">
                    {assets.length} fichier(s) · {wallet.purchasedCredits.toFixed(0)} permanents
                    {freeAvailability && freeAvailability.modelCreditsTotal > 0
                      ? ` · +${freeAvailability.modelCreditsTotal} cr. modèle`
                      : ''}
                  </span>
                </p>
              </>
            )}
          </div>

          <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="sm:hidden inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap"
            >
              <span>Recharger</span>
              <ArrowRight className="w-3 h-3 shrink-0" />
            </button>
            {economyPolicy ? (
              <>
                <span
                  className={`hidden sm:inline font-semibold truncate ${
                    economyPolicy.hasPersonalGeminiByomKey
                      ? 'text-sky-700 dark:text-sky-400'
                      : economyPolicy.isFreePlan
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {economyPolicy.hasPersonalGeminiByomKey
                    ? 'Clé BYOM active · 0 cr.'
                    : economyPolicy.isFreePlan
                      ? `Mode Économie (${formatCurrencyAmount(0, currency, language)}) actif`
                      : `${economyPolicy.planName} · Routage dédié`}
                </span>
                <button
                  type="button"
                  onClick={() => setEconomyInfoOpen((prev) => !prev)}
                  aria-expanded={economyInfoOpen}
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-sky-700 dark:text-slate-400 dark:hover:text-sky-300 font-medium shrink-0 whitespace-nowrap"
                >
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Détails</span>
                  <span className="sm:hidden">Éco</span>
                </button>
              </>
            ) : (
              <span className="sm:hidden" />
            )}
          </div>

          {economyPolicy && economyInfoOpen && (
            <div className="absolute right-0 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl z-30 text-xs space-y-2">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Gestion transparente des coûts IA
                </span>
                <button
                  type="button"
                  onClick={() => setEconomyInfoOpen(false)}
                  className="text-slate-400 hover:text-slate-600"
                  aria-label="Fermer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <ul className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                <li>
                  <strong>Voix :</strong>{' '}
                  {economyPolicy.hasPersonalGeminiByomKey
                    ? 'Voix Live HD sur votre clé BYOM (0 cr. plateforme).'
                    : economyPolicy.liveVoiceGeminiAllowed
                      ? `Voix Live HD autorisée (${economyPolicy.liveVoiceCreditsPerMinute} cr./min) ou Voix Navigateur gratuite.`
                      : `Micro + Voix Navigateur gratuite (${formatCurrencyAmount(0, currency, language)}) par défaut.`}
                </li>
                <li>
                  <strong>Recherche documentaire :</strong>{' '}
                  {economyPolicy.ragDefaultMode === 'gemini_embedding_2'
                    ? 'Recherche sémantique avancée avec cache (ou moteur local gratuit au choix).'
                    : `Moteur de recherche rapide gratuit (${formatCurrencyAmount(0, currency, language)}).`}
                </li>
                <li>
                  <strong>Essaims & CRON :</strong>{' '}
                  {economyPolicy.isFreePlan
                    ? `${economyPolicy.swarmsUsedToday}/${economyPolicy.swarmsDailyFreeLimit} essaims aujourd’hui · CRON min ${economyPolicy.proactiveMinCronMinutes} min · aucun repli payant.`
                    : `CRON dès ${economyPolicy.proactiveMinCronMinutes} min · Mode Éco ou Standard au choix.`}
                </li>
              </ul>
              <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setEconomyInfoOpen(false);
                    onNavigate('nextgen_hub');
                  }}
                  className="font-semibold text-sky-700 dark:text-sky-400 hover:underline"
                >
                  Régler dans le Hub IA
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEconomyInfoOpen(false);
                    onNavigate('byom');
                  }}
                  className="font-medium text-slate-600 dark:text-slate-300 hover:underline"
                >
                  Clés BYOM
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Active Squad Mosaic (Live 1:1 Position = Agent = Avatar + Missions) */}
      <section className="rounded-2xl sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-3.5 sm:space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-3 sm:pb-4">
          <div>
            <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
              Équipe active et missions assignées ({visibleAgents.length})
            </h2>
            <p className="text-[11.5px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Collaborateurs IA déployés, avatar et missions liées.
            </p>
          </div>
          <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const perfMap = Object.fromEntries(perfList.map((p) => [p.agentId, p]));
                const headers = [
                  'Identifiant',
                  'Collaborateur IA',
                  'Poste',
                  'Département',
                  'Statut',
                  'Missions Terminées',
                  'Taux de Réussite %',
                  'Score de Mérite /100',
                  'Palier Prime Annuelle',
                ];
                const rows = visibleAgents.map((ag) => {
                  const p = perfMap[ag.id];
                  const agMissions = missions.filter((m) => m.agentId === ag.id);
                  const completed = p?.completedMissions ?? agMissions.filter((m) => m.status === 'completed').length;
                  const rate = p?.completionRatePercent ?? (agMissions.length > 0 ? Math.round((completed / agMissions.length) * 100) : 0);
                  const score = p?.globalScore ?? 0;
                  const reward = p?.grantedRewardLabel || p?.annualRewardTier || 'standard';
                  return [
                    ag.id,
                    `"${ag.name.replace(/"/g, '""')}"`,
                    `"${ag.roleTitle.replace(/"/g, '""')}"`,
                    `"${(ag.department || 'Opérations').replace(/"/g, '""')}"`,
                    ag.status,
                    completed,
                    `${rate}%`,
                    `${score}/100`,
                    `"${String(reward).replace(/"/g, '""')}"`,
                  ];
                });
                const csv = '\uFEFF' + [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\r\n');
                const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `evaluations_rh_${organization.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
              }}
              className="px-2.5 py-1.5 sm:px-0 sm:py-0 rounded-lg sm:rounded-none border border-emerald-200 dark:border-emerald-900 sm:border-0 bg-emerald-50/70 dark:bg-emerald-950/30 sm:bg-transparent text-[11px] sm:text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Export RH</span>
              <span className="hidden sm:inline">Exporter Évaluations RH</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('team')}
              className="px-2.5 py-1.5 sm:px-0 sm:py-0 rounded-lg sm:rounded-none border border-sky-200 dark:border-sky-900 sm:border-0 bg-sky-50/70 dark:bg-sky-950/30 sm:bg-transparent text-[11px] sm:text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span className="sm:hidden">Studio équipe</span>
              <span className="hidden sm:inline">Ouvrir le studio d’équipe</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </div>

        {visibleAgents.length === 0 ? (
          <div className="py-6 sm:py-8 text-center space-y-3">
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Aucun poste ni agent actif dans cette organisation pour le moment.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('workforce')}
              className="px-4 py-2 text-xs font-semibold rounded-xl sm:rounded-lg bg-sky-700 hover:bg-sky-800 text-white inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Building2 className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">Créer un poste IA</span>
              <span className="hidden sm:inline">Recruter pour mon entreprise ou créer un poste</span>
            </button>
          </div>
        ) : (
          <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 -mx-4 px-4 pb-1.5 thin-h-scrollbar md:mx-0 md:px-0 md:pb-0 md:overflow-visible md:grid md:grid-cols-2 xl:grid-cols-3 md:gap-4">
            {visibleAgents.slice(0, 6).map((ag) => {
              const linkedMissions = missions.filter((m) => m.agentId === ag.id);
              const pendingForAgent = linkedMissions.filter((m) => m.status === 'awaiting_approval').length;
              const imgUrl = (ag.avatarConfig as { imageUrl?: string } | undefined)?.imageUrl;
              const perf = perfList.find((p) => p.agentId === ag.id);
              const remainingCount =
                perf?.remainingUnfinishedTasks ??
                linkedMissions.filter((m) => m.status !== 'completed' && m.status !== 'cancelled').length;
              const rewardText =
                perf?.grantedRewardLabel ||
                (perf?.annualRewardTier === 'or'
                  ? 'Excellence Or'
                  : perf?.annualRewardTier === 'argent'
                    ? 'Tableau Argent'
                    : perf?.annualRewardTier === 'bronze'
                      ? 'Mention Bronze'
                      : perf?.annualRewardTier === 'encouragement'
                        ? 'En progression'
                        : null);
              return (
                <button
                  key={ag.id}
                  type="button"
                  onClick={() => (onOpenAgentDesk ? onOpenAgentDesk(ag.id) : onNavigate('agent_desk'))}
                  className="snap-start shrink-0 w-[82vw] max-w-[310px] md:w-auto md:max-w-none p-3.5 sm:p-4 rounded-xl sm:rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 hover:border-sky-500 text-left flex items-start gap-3 transition-colors"
                >
                  {imgUrl ? (
                    <img
                      src={imgUrl}
                      alt={ag.name}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-100 dark:bg-slate-800"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 flex items-center justify-center font-display font-bold text-sm shrink-0">
                      {ag.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {ag.name}
                      </span>
                      <span className="text-[11px] font-mono-tabular text-slate-600 dark:text-slate-300 shrink-0">
                        {perf?.globalScore != null ? `${perf.globalScore}/100` : `${linkedMissions.length} mission(s)`}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 truncate">
                      {ag.roleTitle} · {ag.department}
                    </div>
                    <div className="text-[11px] text-slate-700 dark:text-slate-300 truncate">
                      {pendingForAgent > 0
                        ? `En attente : ${pendingForAgent} validation(s)`
                        : perf?.activeTaskTitle
                          ? `En cours : ${perf.activeTaskTitle}`
                          : linkedMissions[0]?.title || ag.missionSummary}
                    </div>
                    <div className="pt-1 border-t border-slate-200/70 dark:border-slate-800/70 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                        {(perf?.serviceHoursLogged ?? 0).toFixed(1)}h · {perf?.scheduleSummary || '09:00–18:00'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{remainingCount} restante(s)</span>
                      {perf && (perf.overdueTasksCount ?? 0) > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-700 dark:text-amber-400">
                            {perf.overdueTasksCount} retard ({perf.totalDelayMinutes ?? 0} min)
                          </span>
                        </>
                      )}
                      {perf && (perf.creditBlockedCount ?? 0) > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-600 dark:text-slate-300">
                            Crédit épuisé (non pénalisé)
                          </span>
                        </>
                      )}
                      {rewardText && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                            <Award className="w-3 h-3" /> {rewardText}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Specialized Studios & Objective Launcher (2-Row Horizontal Modern Rail) */}
      <section className="p-4 sm:p-6 rounded-2xl sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4 sm:space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100">
                Espaces métiers et ateliers spécialisés
              </h2>
              <span className="px-2 py-0.5 text-[10.5px] sm:text-[11px] font-mono-tabular font-semibold rounded-md bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                {filteredSpaces.length}
              </span>
            </div>
            <p className="text-[11.5px] sm:text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Défilement horizontal fluide sur 2 lignes : glissez ou filtrez par pôle.
            </p>
          </div>
          <form onSubmit={handleCustomGoalSubmit} className="flex gap-2 w-full lg:w-auto">
            <div className="relative flex-1 lg:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={goalQuery}
                onChange={(e) => setGoalQuery(e.target.value)}
                placeholder="Ex. : BTP, répétiteur, comptable..."
                className="w-full pl-8 pr-3 py-2 text-xs rounded-xl sm:rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 sm:px-4 py-2 text-xs font-semibold rounded-xl sm:rounded-lg bg-slate-900 dark:bg-sky-700 text-white hover:bg-slate-800 dark:hover:bg-sky-600 transition-colors whitespace-nowrap shrink-0"
            >
              Ouvrir
            </button>
          </form>
        </div>

        {/* Category Filter Strip (Single-line Horizontal Scroll) */}
        <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar sm:thin-h-scrollbar">
          {SPACE_CATEGORIES.map((cat) => {
            const active = spaceCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSpaceCategory(cat.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-sky-600 bg-sky-600 text-white shadow-xs'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-sky-400'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {filteredSpaces.length === 0 ? (
          <div className="p-8 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Aucun espace ne correspond à « {goalQuery} ».
            </p>
            <button
              type="button"
              onClick={() => {
                setGoalQuery('');
                setSpaceCategory('ALL');
              }}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
            >
              Réinitialiser le filtre
            </button>
          </div>
        ) : (
          <ModernDoubleRowRail
            itemCount={filteredSpaces.length}
            columnWidthClass="auto-cols-[265px] sm:auto-cols-[288px] lg:auto-cols-[300px]"
            ariaLabel="Espaces métiers et ateliers spécialisés sur deux lignes"
            hintText="Glissez de gauche à droite sur 2 lignes pour explorer les 24 ateliers métiers"
          >
            {filteredSpaces.map((item) => {
              const Icon = item.icon;
              const unlocked = isTargetUnlocked(item.target);
              const actionLabel =
                unlocked && item.target !== 'workforce'
                  ? 'Accéder à l’atelier'
                  : item.recruitIntent
                    ? 'Recruter & activer (1:1)'
                    : 'Ouvrir l’espace';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleOpenSpecializedSpace(item)}
                  className="snap-start h-full p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 hover:border-sky-500 hover:bg-white dark:hover:bg-slate-900 text-left flex flex-col justify-between gap-3 transition-all group shadow-2xs"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className={`p-2 rounded-lg ${item.accentClass}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                        {item.domainLabel}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-sky-700 dark:group-hover:text-sky-400 transition-colors line-clamp-1">
                      {item.title}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                      {item.subtitle}
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-xs font-medium text-sky-700 dark:text-sky-400 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
                    <span>{actionLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </button>
              );
            })}
          </ModernDoubleRowRail>
        )}
      </section>

      {readiness.persistenceMode === 'session_preview_unconfigured' && (
        <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-sm text-slate-800 dark:text-slate-200">
              <p className="font-medium">
                Mode session temporaire actif — la synchronisation cloud permanente attend l’activation administrateur
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                Les assistants fonctionnent en direct. L’enregistrement permanent s’activera dès que l’administrateur aura finalisé la liaison serveur.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-amber-400 dark:border-amber-700 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 whitespace-nowrap shrink-0"
          >
            Vérifier l’état du compte
          </button>
        </div>
      )}

      {/* Services Readiness (2x2 = 2 rows!) + Quick Actions (native 2-col Bento tiles on mobile) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        <div className="lg:col-span-7 p-4 sm:p-6 rounded-2xl sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 sm:space-y-4">
          <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
            Disponibilité de vos services de confiance
          </h2>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {[
              {
                name: 'Moteur d’intelligence opérationnelle',
                shortName: 'Moteur IA',
                ready: readiness.geminiReady,
                okText: 'Opérationnel',
                shortOk: 'Actif',
                offText: 'En attente',
              },
              {
                name: 'Portail d’identification sécurisé',
                shortName: 'Identification',
                ready: readiness.supabaseAuthReady,
                okText: 'Actif',
                shortOk: 'Actif',
                offText: 'En attente',
              },
              {
                name: 'Espace de données isolé et chiffré',
                shortName: 'Données chiffrées',
                ready: readiness.supabaseDbReady,
                okText: 'Sauvegarde continue',
                shortOk: 'Chiffré',
                offText: 'Local temp.',
              },
              {
                name: 'Coffre-fort documentaire (Médias & PDF)',
                shortName: 'Coffre PDF/Médias',
                ready: readiness.r2StorageReady,
                okText: 'Coffre actif',
                shortOk: 'Actif',
                offText: 'En attente',
              },
            ].map((svc) => (
              <div
                key={svc.name}
                className={`p-3 sm:p-3.5 rounded-xl border flex flex-col justify-between gap-2 min-w-0 ${
                  svc.ready
                    ? 'border-emerald-200/70 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20'
                    : 'border-amber-200/70 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20'
                }`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <span className="text-[11.5px] sm:text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    <span className="sm:hidden">{svc.shortName}</span>
                    <span className="hidden sm:inline">{svc.name}</span>
                  </span>
                  {svc.ready ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  )}
                </div>
                <span
                  className={`text-[10.5px] sm:text-[11px] font-medium truncate ${
                    svc.ready
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  <span className="sm:hidden">{svc.ready ? svc.shortOk : svc.offText}</span>
                  <span className="hidden sm:inline">{svc.ready ? svc.okText : svc.offText}</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 p-4 sm:p-6 rounded-2xl sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <div>
            <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
              Accès directs
            </h2>
            <p className="text-[11.5px] sm:text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Modules essentiels de gestion quotidienne.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-1 sm:space-y-2 sm:gap-0 pt-0.5">
            {[
              { id: 'agent_desk' as NavSectionId, icon: MessagesSquare, title: 'Bureau & Chat IA (1-à-1, Réunions & Suivi)', short: 'Bureau & Chat IA' },
              { id: 'workforce' as NavSectionId, icon: Building2, title: 'Entreprises, Postes, Avatars & Horaires', short: 'Postes & Équipes' },
              { id: 'missions' as NavSectionId, icon: Layers, title: 'Missions automatiques & validations humaines', short: 'Missions & Valid.' },
              { id: 'creative' as NavSectionId, icon: Clapperboard, title: 'Équipe de tournage et de production', short: 'Studio Vidéo' },
              { id: 'storage' as NavSectionId, icon: FolderArchive, title: 'Coffre-fort documentaire chiffré', short: 'Coffre chiffré' },
            ].map((step, i) => {
              const Icon = step.icon;
              const isLastOdd = i === 4;
              return (
                <button
                  key={step.title}
                  type="button"
                  onClick={() => onNavigate(step.id)}
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 sm:px-3.5 rounded-xl sm:rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 sm:bg-transparent hover:bg-slate-50 dark:hover:bg-slate-800/70 text-left text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 transition-colors active:scale-[0.98] ${
                    isLastOdd ? 'col-span-2 sm:col-span-1' : ''
                  }`}
                >
                  <span className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
                    <span className="sm:hidden text-[11.5px] font-semibold truncate">{step.short}</span>
                    <span className="hidden sm:inline truncate">{step.title}</span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400 shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <PhoneStepUpModal
        open={phoneStepUpOpen}
        organizationId={organization.id}
        reason={freeAvailability?.phoneStepUpReason}
        onClose={() => setPhoneStepUpOpen(false)}
        onVerified={async () => {
          reloadFreeAvailability();
        }}
      />
    </div>
  );
};

interface ControlRoomProps {
  uiMode: UiMode;
  auditLogs: AuditLogRecord[];
  wallet: CreditWallet;
  ledger: CreditLedgerEntry[];
}

export const ControlRoomView: React.FC<ControlRoomProps> = ({
  uiMode,
  auditLogs,
  wallet,
  ledger,
}) => {
  const [auditFilter, setAuditFilter] = useState<'all' | 'human' | 'agent' | 'system'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (auditFilter !== 'all' && log.actorType !== auditFilter) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        log.decision.toLowerCase().includes(q) ||
        log.riskClass.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditFilter, searchQuery]);

  return (
    <div className="space-y-5 sm:space-y-8 studio-enter">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4 sm:pb-5">
        <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 leading-tight">
          {uiMode === 'simple'
            ? 'Journal d’activité et suivi des crédits'
            : 'Salle de contrôle · Audit immuable & Registre financier'}
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
          Traçabilité horodatée des décisions humaines et IA, avec séparation stricte entre crédits achetés permanents et dotation mensuelle.
        </p>
      </div>

      {/* Wallet Breakdown — horizontal snap rail on mobile, 3-col grid on md+ */}
      <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 -mx-4 px-4 pb-1.5 thin-h-scrollbar md:mx-0 md:px-0 md:pb-0 md:overflow-visible md:grid md:grid-cols-3 md:gap-4">
        <div className="snap-start shrink-0 w-[68vw] max-w-[260px] md:w-auto md:max-w-none p-4 sm:p-5 rounded-2xl sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
            Crédits achetés (permanents)
          </div>
          <div className="mt-1.5 sm:mt-2 text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
            {wallet.purchasedCredits.toFixed(2)}
          </div>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
            N’expirent jamais par défaut
          </p>
        </div>
        <div className="snap-start shrink-0 w-[68vw] max-w-[260px] md:w-auto md:max-w-none p-4 sm:p-5 rounded-2xl sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
            Crédits mensuels inclus
          </div>
          <div className="mt-1.5 sm:mt-2 text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
            {wallet.monthlyIncludedCredits.toFixed(2)}
          </div>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
            Consommés en priorité avant le solde permanent
          </p>
        </div>
        <div className="snap-start shrink-0 w-[68vw] max-w-[260px] md:w-auto md:max-w-none p-4 sm:p-5 rounded-2xl sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
            Événements audités
          </div>
          <div className="mt-1.5 sm:mt-2 text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
            {auditLogs.length}
          </div>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
            Journal horodaté par organisation
          </p>
        </div>
      </div>

      {/* Audit Table with Interactive Filter */}
      <div className="rounded-2xl sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-3">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Journal de sécurité et d’exécution ({filteredLogs.length})
          </h2>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <div className="relative w-full sm:w-auto">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrer action..."
                className="w-full sm:w-44 pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(
                [
                  { id: 'all', label: 'Tous' },
                  { id: 'human', label: 'Humain' },
                  { id: 'agent', label: 'Agent IA' },
                  { id: 'system', label: 'Système' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setAuditFilter(f.id)}
                  className={`flex-1 sm:flex-none px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    auditFilter === f.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        {filteredLogs.length === 0 ? (
          <div className="p-6 sm:p-8 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Aucune action correspondante. Créez un poste ou exécutez une mission pour observer la traçabilité en direct.
          </div>
        ) : (
          <>
            {/* Mobile native cards */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {filteredLogs.map((log) => (
                <div key={log.id} className="p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {log.actorType === 'human' ? 'Humain' : log.actorType === 'agent' ? 'Agent IA' : 'Système'}
                    </span>
                    <span className="font-mono-tabular text-[10.5px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString('fr-FR')}
                    </span>
                  </div>
                  <div className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    {log.action}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400 truncate">
                      {uiMode === 'simple'
                        ? RISK_LABELS[log.riskClass]?.simple
                        : RISK_LABELS[log.riskClass]?.expert}
                    </span>
                    <span className="font-medium text-sky-700 dark:text-sky-400 whitespace-nowrap shrink-0">
                      {log.decision}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Horodatage</th>
                    <th className="py-2.5 px-4 font-medium">Acteur</th>
                    <th className="py-2.5 px-4 font-medium">Action</th>
                    <th className="py-2.5 px-4 font-medium">Risque</th>
                    <th className="py-2.5 px-4 font-medium">Décision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-4 font-mono-tabular text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString('fr-FR')}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-700 dark:text-slate-300">
                        {log.actorType === 'human' ? 'Humain' : log.actorType === 'agent' ? 'Agent IA' : 'Système'}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                        {log.action}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-400">
                        {uiMode === 'simple'
                          ? RISK_LABELS[log.riskClass]?.simple
                          : RISK_LABELS[log.riskClass]?.expert}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-medium text-slate-800 dark:text-slate-200">
                        {log.decision}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Credit Ledger Table */}
      <div className="rounded-2xl sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Registre détaillé des crédits
          </h2>
        </div>
        {ledger.length === 0 ? (
          <div className="p-6 sm:p-8 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Aucune écriture de consommation ou d’achat enregistrée.
          </div>
        ) : (
          <>
            {/* Mobile native cards */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {ledger.map((item) => (
                <div key={item.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-[13px] font-medium text-slate-900 dark:text-slate-100 truncate">
                      {item.description}
                    </div>
                    <div className="flex items-center gap-2 text-[10.5px] text-slate-500 dark:text-slate-400">
                      <span className="truncate">{item.resourceType}</span>
                      <span>·</span>
                      <span className="font-mono-tabular whitespace-nowrap">
                        {new Date(item.createdAt).toLocaleDateString('fr-FR')}
                      </span>
                    </div>
                  </div>
                  <div
                    className={`font-mono-tabular text-sm font-bold whitespace-nowrap shrink-0 ${
                      item.deltaCredits >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {item.deltaCredits >= 0 ? `+${item.deltaCredits}` : item.deltaCredits}
                  </div>
                </div>
              ))}
            </div>
            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Date</th>
                    <th className="py-2.5 px-4 font-medium">Type ressource</th>
                    <th className="py-2.5 px-4 font-medium">Libellé</th>
                    <th className="py-2.5 px-4 font-medium text-right">Variation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {ledger.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-4 font-mono-tabular text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {new Date(item.createdAt).toLocaleString('fr-FR')}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-400">
                        {item.resourceType}
                      </td>
                      <td className="py-2.5 px-4 text-slate-900 dark:text-slate-100">
                        {item.description}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono-tabular font-semibold ${
                          item.deltaCredits >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {item.deltaCredits >= 0 ? `+${item.deltaCredits}` : item.deltaCredits}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
