import type {
  AgentRecord,
  NavSectionId,
  OrgAbsenceDelegationMandate,
  SupportedLanguage,
} from '../shared/types';
import { detectInputLanguage } from '../shared/languageDetector';

export interface JarvisContextSnapshot {
  isAuthenticated: boolean;
  appView: 'landing' | 'auth' | 'workspace' | 'admin' | 'legal' | 'local_seo';
  userName?: string | null;
  userEmail?: string | null;
  section?: NavSectionId;
  organizationId?: string;
  organizationName?: string;
  activeAgentId?: string | null;
  activeAgentName?: string | null;
  activeAgentRole?: string | null;
  agentsCount?: number;
  absenceMandateActive?: boolean;
  pendingValidationsCount?: number;
  draftText?: string;
  creditsRemaining?: number;
}

export interface JarvisActionChip {
  id: string;
  label: string;
  kind:
    | 'navigate'
    | 'spotlight'
    | 'open_whatsads'
    | 'open_absence'
    | 'simulate_dry_run'
    | 'prefill_agent'
    | 'start_tour'
    | 'apply_macro'
    | 'open_apps';
  section?: NavSectionId;
  targetSelector?: string;
  tourSteps?: Array<{ selector: string; title: string; instruction: string; section?: NavSectionId }>;
  payload?: Record<string, any>;
}

export interface JarvisKnowledgeNode {
  id: string;
  category:
    | 'agents'
    | 'governance'
    | 'delegation'
    | 'whatsads'
    | 'desk'
    | 'billing'
    | 'integrations'
    | 'troubleshooting'
    | 'overview'
    | 'team'
    | 'studios'
    | 'automations'
    | 'control'
    | 'training'
    | 'runtime'
    | 'network'
    | 'storage'
    | 'settings';
  title: string;
  titleEn: string;
  summary: string;
  summaryEn: string;
  steps: string[];
  stepsEn: string[];
  prerequisites: string[];
  commonErrors: Array<{ symptom: string; fix: string }>;
  keywords: string[];
  synonyms: string[];
  spotlightSelector?: string;
  defaultSection?: NavSectionId;
  actionChips: JarvisActionChip[];
}

export interface JarvisExtractedSlots {
  roleHint?: string;
  scheduleStart?: string;
  scheduleEnd?: string;
  scheduleLabel?: string;
  durationMinutes?: number;
  durationLabel?: string;
  whatsAdsMention?: boolean;
  absenceIntent?: 'enable' | 'disable' | 'configure' | null;
  riskClass?: 'A' | 'B' | 'C' | 'D' | 'E';
  outputFormat?: 'pdf' | 'docx' | 'xlsx' | 'pptx' | 'png';
  rawLanguage: SupportedLanguage;
}

export interface JarvisQueryResult {
  nodeId: string;
  title: string;
  answer: string;
  detectedLanguage: SupportedLanguage;
  confidence: number;
  latencyMs: number;
  slots: JarvisExtractedSlots;
  chips: JarvisActionChip[];
  matchedRagExcerpt?: string;
  toneMode: 'reassuring' | 'standard' | 'executive';
}

export interface PromptEfficiencyReport {
  isPlatformQuestion: boolean;
  platformQuestionReason?: string;
  scorePercent: number;
  missingElements: Array<{ key: 'format' | 'deadline' | 'target' | 'goal'; label: string; insertSnippet: string }>;
  estimatedSavingsTip?: string;
}

export const JARVIS_KNOWLEDGE_GRAPH: JarvisKnowledgeNode[] = [
  {
    id: 'overview',
    category: 'overview',
    title: 'Vue d’Ensemble & Tableau de Bord Opérationnel',
    titleEn: 'Overview & Operational Dashboard',
    summary:
      'L’espace Vue d’Ensemble centralise vos indicateurs clés : agents en service, missions en cours, alertes de blocage, solde de crédits et changement rapide d’organisation ou de devise (XOF, EUR, USD).',
    summaryEn:
      'The Overview centralizes key metrics: active agents, running missions, approval blockers, credit balance, organization switching, and currency (XOF, EUR, USD).',
    steps: [
      'Accédez à « Vue d’ensemble » depuis le menu principal en haut.',
      'Surveillez le récapitulatif des missions actives et des alertes de validation.',
      'Utilisez le sélecteur d’organisation ou de devises en un clic pour ajuster votre affichage.',
    ],
    stepsEn: [
      'Open "Overview" from the top sidebar.',
      'Monitor active agents, pending checkpoints, and credit burn.',
      'Switch organizations or currency (XOF, EUR, USD) with instant live recalculation.',
    ],
    prerequisites: ['Compte connecté'],
    commonErrors: [
      { symptom: 'Les données semblent incomplètes', fix: 'Vérifiez que vous avez bien sélectionné l’organisation appropriée dans le sélecteur.' },
    ],
    keywords: ['overview', 'vue d ensemble', 'tableau de bord', 'kpi', 'dashboard', 'metriques', 'devise', 'organisation', 'resume'],
    synonyms: ['accueil', 'board', 'stats', 'statistiques', 'solde'],
    spotlightSelector: '[data-jarvis-target="nav-overview"]',
    defaultSection: 'overview',
    actionChips: [
      { id: 'open-overview', label: 'Ouvrir Vue d’ensemble', kind: 'navigate', section: 'overview' },
      { id: 'spotlight-overview', label: 'Montrer la Vue d’ensemble', kind: 'spotlight', targetSelector: '[data-jarvis-target="nav-overview"]' },
    ],
  },
  {
    id: 'agent_creation',
    category: 'agents',
    title: 'Création d’un Employé IA & Métiers du Monde',
    titleEn: 'Creating an AI Employee & Global Professions',
    summary:
      'Recrutez un agent prêt à l’emploi parmi plus de 3 000 métiers (Comptable, Community Manager, Assistant de Bureau, Journaliste, Développeur...) ou générez un poste sur mesure avec horaires et qualifications personnalisés.',
    summaryEn:
      'Recruit a ready-made profession (Accountant, Community Manager, Executive Assistant, Journalist, Developer...) or design a custom role with qualifications and schedules.',
    steps: [
      'Ouvrez « Entreprises, Postes & Agents » dans le menu.',
      'Choisissez le métier ou lancez la génération de fiche de poste.',
      'Définissez les horaires (bureau, continu 24/7), la classe de risque (A à E) et le niveau d’autonomie (1 à 5).',
      'Activez l’agent pour débloquer automatiquement son Bureau & Chat IA.',
    ],
    stepsEn: [
      'Open "Companies, Positions & Agents" in the sidebar.',
      'Pick a profession or generate a custom role blueprint.',
      'Configure working hours (office hours or 24/7 continuous), risk class (A–E), and autonomy level (1–5).',
      'Activate the agent to unlock its live Agent Desk & Chat.',
    ],
    prerequisites: ['Organisation active sélectionnée'],
    commonErrors: [
      { symptom: 'Le studio spécialisé reste verrouillé', fix: 'Vérifiez que le statut de l’agent créé est bien passé sur « Actif ».' },
    ],
    keywords: [
      'creer', 'agent', 'poste', 'metier', 'recruter', 'employe', 'comptable', 'community manager',
      'assistant', 'journaliste', 'presse', 'developpeur', 'create', 'hire', 'role', 'profession',
    ],
    synonyms: ['embaucher', 'cptable', 'commu', 'nouvel agent', 'fiche de poste', 'staff', 'worker'],
    spotlightSelector: '[data-jarvis-target="nav-workforce"]',
    defaultSection: 'workforce',
    actionChips: [
      { id: 'open-workforce', label: 'Ouvrir Entreprises & Postes', kind: 'navigate', section: 'workforce' },
      { id: 'spotlight-workforce', label: 'Montrer le bouton Postes', kind: 'spotlight', targetSelector: '[data-jarvis-target="nav-workforce"]' },
    ],
  },
  {
    id: 'team',
    category: 'team',
    title: 'Mon Équipe : Organigramme & Chaîne de Supervision',
    titleEn: 'Team: Hierarchy & Direct Supervision',
    summary:
      'Structurez votre organigramme hiérarchique : nommez des managers et superviseurs (ex. Directeur Administratif supervisant le Comptable) pour valider automatiquement en votre absence.',
    summaryEn:
      'Structure your team hierarchy: designate managers (e.g. Executive Director supervising Accountant) to review and approve tasks when you are away.',
    steps: [
      'Ouvrez « Mon Équipe » dans le menu.',
      'Visualisez l’organigramme hiérarchique de vos agents.',
      'Affectez un responsable à chaque poste opérationnel pour créer une chaîne de validation sans blocage.',
    ],
    stepsEn: [
      'Open "Team" in the sidebar.',
      'Inspect the hierarchical tree of your agents.',
      'Assign a supervisor to operational roles for seamless delegation.',
    ],
    prerequisites: ['Au moins 2 agents créés'],
    commonErrors: [
      { symptom: 'L’agent ne trouve pas son superviseur', fix: 'Vérifiez que l’agent superviseur a un niveau d’autonomie d’au moins 4.' },
    ],
    keywords: ['equipe', 'organigramme', 'hierarchie', 'superviseur', 'manager', 'chaine', 'team', 'hierarchy'],
    synonyms: ['staff', 'arbre', 'subordonnes', 'responsable'],
    spotlightSelector: '[data-jarvis-target="nav-team"]',
    defaultSection: 'team',
    actionChips: [
      { id: 'open-team', label: 'Ouvrir Mon Équipe', kind: 'navigate', section: 'team' },
    ],
  },
  {
    id: 'agent_desk',
    category: 'desk',
    title: 'Bureau & Chat IA : Discussions, Livrables & Commandes Directes',
    titleEn: 'Agent Desk & Chat: Discussions, Deliverables & Direct Orders',
    summary:
      'Échangez en direct avec vos employés IA ou organisez des réunions d’équipe multi-agents. Téléchargez des livrables professionnels (PDF, Word, Excel, PowerPoint, PNG) et dictez même des ordres opérationnels directs en 51 langues.',
    summaryEn:
      'Chat directly with your AI employees or host multi-agent team meetings. Download real deliverables (PDF, Word, Excel, PowerPoint, PNG) and give operational direct orders in 51 languages.',
    steps: [
      'Sélectionnez un agent ou une réunion dans la colonne de gauche du Bureau IA.',
      'Tapez ou dictez au micro dans votre langue préférée (0 crédit consommé).',
      'Téléchargez les documents générés ou donnez des ordres d’absence directs (ex. « passe en mode absence jusqu’à vendredi et ouvre WhatsAds »).',
    ],
    stepsEn: [
      'Pick an agent or meeting thread on the left.',
      'Type or use browser microphone dictation in your language (0 credits spent).',
      'Download deliverable files or issue direct operational orders.',
    ],
    prerequisites: ['Au moins 1 agent recruté'],
    commonErrors: [
      { symptom: 'Le micro ne fonctionne pas', fix: 'Autorisez l’accès au microphone dans les réglages de votre navigateur.' },
    ],
    keywords: [
      'chat', 'bureau', 'audio', 'voix', 'micro', 'livrable', 'pdf', 'word', 'excel', 'powerpoint',
      'reunion', 'ordre', 'desk', 'voice',
    ],
    synonyms: ['discussion', 'discuter', 'parler', 'document', 'fichier'],
    spotlightSelector: '[data-jarvis-target="nav-agent_desk"]',
    defaultSection: 'agent_desk',
    actionChips: [
      { id: 'open-desk', label: 'Ouvrir Bureau & Chat IA', kind: 'navigate', section: 'agent_desk' },
    ],
  },
  {
    id: 'delegation_absence',
    category: 'delegation',
    title: 'Délégation & Absence (Voyage, Rendez-vous & Continuité)',
    titleEn: 'Delegation & Absence (Travel, Meetings & Continuity)',
    summary:
      'Activez un mandat d’absence temporaire pour confier la validation à un agent superviseur ou autoriser l’autonomie encadrée, protégé par les 4 lignes rouges inviolables et la clé d’arrêt d’urgence HALT.',
    summaryEn:
      'Activate a temporary absence mandate to delegate approvals to a supervising AI manager or allow controlled autonomy, protected by 4 strict red lines and the emergency HALT switch.',
    steps: [
      'Ouvrez « Délégation & Absence » dans le menu (ou cliquez sur le bouton Absence dans le Chat).',
      'Choisissez la portée (un agent ou toute l’équipe).',
      'Sélectionnez le mode : Superviseur Hiérarchique, Hybride par Risque ou Autopilot Encadré.',
      'Fixez la durée (ex. jusqu’à vendredi) et activez : toutes les plateformes se synchronisent en direct.',
    ],
    stepsEn: [
      'Open "Delegation & Absence" (or click Absence in the Chat).',
      'Pick scope: single agent or all agents.',
      'Select mode: Supervisor Delegation, Hybrid Risk, or Controlled Autopilot.',
      'Set duration and activate: all connected devices and chats sync immediately.',
    ],
    prerequisites: ['Au moins 1 agent actif'],
    commonErrors: [
      { symptom: 'Les appareils PC ne prennent pas le mandat', fix: 'Vérifiez que la case « Synchroniser Appareils Compagnons » est cochée dans le mandat.' },
    ],
    keywords: [
      'delegation', 'absence', 'voyage', 'rendez vous', 'rdv', 'mandat', 'superviseur',
      'hierarchique', 'conge', 'vendredi', 'halt', 'leave', 'travel',
    ],
    synonyms: ['deleguer', 'sans moi', 'quand je voyage', 'interim', 'indisponible'],
    spotlightSelector: '[data-jarvis-target="nav-delegation_absence"]',
    defaultSection: 'delegation_absence',
    actionChips: [
      { id: 'open-del', label: 'Ouvrir Délégation & Absence', kind: 'navigate', section: 'delegation_absence' },
      { id: 'sim-del', label: 'Simuler l’impact (Dry-Run)', kind: 'simulate_dry_run' },
      { id: 'spotlight-del', label: 'Localiser Délégation & Absence', kind: 'spotlight', targetSelector: '[data-jarvis-target="nav-delegation_absence"]' },
    ],
  },
  {
    id: 'absence_access_grants',
    category: 'delegation',
    title: 'Accès Missions en Absence (8 Domaines Granulaires)',
    titleEn: 'Mission Access Grants During Absence (8 Domains)',
    summary:
      'Accordez précisément les accès pour les missions en absence : Coffre & Devis, Sites Web CMS, Réseaux Sociaux, Messagerie Client, WhatsAds, Logiciels PC et SEO, avec verrouillage absolu des 4 lignes rouges.',
    summaryEn:
      'Grant granular permissions for tasks performed during your absence: Vault, CMS, Social Media, CRM Messaging, WhatsAds, Desktop Apps, and SEO with locked red lines.',
    steps: [
      'Dans « Délégation & Absence » ou la modale d’absence du Chat, activez les 8 domaines requis.',
      'Basculez chaque domaine en mode « Brouillon » ou « Exécution encadrée ».',
      'Les 4 lignes rouges (suppression de compte, mot de passe, export massif, virement) restent toujours impossibles.',
    ],
    stepsEn: [
      'Open the 8 Access Domains in Delegation & Absence or Chat modal.',
      'Toggle domains between "Draft" or "Supervised Execution".',
      'The 4 hard red lines remain permanently locked.',
    ],
    prerequisites: ['Mandat d’absence configuré'],
    commonErrors: [
      { symptom: 'L’agent ne publie pas directement', fix: 'Passez le domaine concerné de « Brouillon » à « Exécution encadrée ».' },
    ],
    keywords: ['acces', 'missions', 'domaines', 'lignes rouges', 'virement', 'suppression', 'mot de passe', 'coffre', 'permissions'],
    synonyms: ['droits', 'habilitations', 'autoriser', 'bloquer'],
    spotlightSelector: '[data-jarvis-target="nav-delegation_absence"]',
    defaultSection: 'delegation_absence',
    actionChips: [
      { id: 'open-access', label: 'Configurer les Accès Missions', kind: 'navigate', section: 'delegation_absence' },
    ],
  },
  {
    id: 'permissions_risks',
    category: 'governance',
    title: 'Validation Humaine Obligatoire & Matrice de Risques A–E',
    titleEn: 'Mandatory Human Approval & Risk Matrix A–E',
    summary:
      'Chaque action est classée de A (lecture interne 0 risque) à E (critique / financier). Les classes D et E bloquent toute exécution externe sans votre validation manuelle ou code 2FA.',
    summaryEn:
      'Actions are classified from A (read-only) to E (critical/financial). Classes D and E require explicit human approval or 2FA.',
    steps: [
      'Ouvrez « Missions & Validations » pour approuver, rejeter ou corriger une action.',
      'Ajustez les seuils de risque par agent dans « Entreprises, Postes & Agents ».',
      'Utilisez le bouton HALT en cas d’urgence pour tout stopper immédiatement.',
    ],
    stepsEn: [
      'Open "Missions & Approvals" to review pending tasks.',
      'Tune risk ceilings per agent.',
      'Use the HALT button anytime for an instant freeze.',
    ],
    prerequisites: [],
    commonErrors: [
      { symptom: 'Une mission reste bloquée en attente', fix: 'Rendez-vous dans Missions & Validations pour cliquer sur « Valider ».' },
    ],
    keywords: ['validation', 'humaine', 'classe', 'risque', 'approbation', '2fa', 'sensible', 'bloquer', 'halt', 'securite'],
    synonyms: ['accord', 'autoriser', 'confirmation', 'double validation'],
    spotlightSelector: '[data-jarvis-target="nav-missions"]',
    defaultSection: 'missions',
    actionChips: [
      { id: 'open-missions', label: 'Ouvrir Missions & Validations', kind: 'navigate', section: 'missions' },
    ],
  },
  {
    id: 'agent_training',
    category: 'agents',
    title: 'Entraînement des Agents & Mémoire OS (Faits, Procédures, Syllabi)',
    titleEn: 'Agent Training & OS Memory (Facts, Procedures, Syllabi)',
    summary:
      'Enrichissez la mémoire de travail de chaque agent avec l’historique de votre entreprise, vos procédures internes (SOP), vos chartes éditoriales et des syllabi de formation continue.',
    summaryEn:
      'Enrich each agent’s working memory with company history, standard operating procedures (SOP), style guides, and training syllabi.',
    steps: [
      'Ouvrez « Formation & Entraînement » dans le menu.',
      'Sélectionnez l’agent à former.',
      'Ajoutez des Faits, des Procédures opératoires ou importez un syllabus structuré.',
    ],
    stepsEn: [
      'Open "Training" in the sidebar.',
      'Select the agent to train.',
      'Add Facts, Procedures, or structured training syllabi.',
    ],
    prerequisites: ['Agent actif'],
    commonErrors: [
      { symptom: 'L’agent répète d’anciennes consignes', fix: 'Mettez à jour son registre « Procédures » dans sa Mémoire OS.' },
    ],
    keywords: ['entrainement', 'formation', 'memoire os', 'faits', 'procedures', 'syllabus', 'sop', 'apprentissage'],
    synonyms: ['apprendre', 'cours', 'consignes', 'regles entreprise'],
    spotlightSelector: '[data-jarvis-target="nav-agent_training"]',
    defaultSection: 'agent_training',
    actionChips: [
      { id: 'open-train', label: 'Ouvrir Formation & Entraînement', kind: 'navigate', section: 'agent_training' },
    ],
  },
  {
    id: 'control',
    category: 'control',
    title: 'Supervision & Contrôle : Télémétrie & Coupe-Circuits',
    titleEn: 'Supervision & Control: Live Telemetry & Circuit Breakers',
    summary:
      'Visualisez en temps réel l’activité de tous vos agents : consommation de mémoire, battements de cœur, file d’attente des tâches et coupe-circuit automatique en cas d’erreurs répétées.',
    summaryEn:
      'Inspect real-time telemetry for all agents: memory usage, heartbeats, task queues, and automated circuit breakers upon repeated errors.',
    steps: [
      'Ouvrez « Supervision & Activité » dans le menu.',
      'Consultez les graphiques de télémétrie en temps réel.',
      'Activez un coupe-circuit ou mettez un agent en pause si nécessaire.',
    ],
    stepsEn: [
      'Open "Supervision & Activity" in the menu.',
      'Inspect live telemetry graphs.',
      'Pause agents or activate circuit breakers when needed.',
    ],
    prerequisites: [],
    commonErrors: [
      { symptom: 'Un agent consomme trop rapidement ses crédits', fix: 'Passez-le en mode Éco ou configurez un budget quotidien plafond.' },
    ],
    keywords: ['supervision', 'telemetrie', 'activite', 'audit', 'coupe circuit', 'battement de coeur', 'control'],
    synonyms: ['monitoring', 'surveillance', 'journal', 'logs'],
    spotlightSelector: '[data-jarvis-target="nav-control"]',
    defaultSection: 'control',
    actionChips: [
      { id: 'open-control', label: 'Ouvrir Supervision & Contrôle', kind: 'navigate', section: 'control' },
    ],
  },
  {
    id: 'whatsads',
    category: 'whatsads',
    title: 'WhatsAds : Publicité Sociale, Statuts WhatsApp & Chasseur Clients',
    titleEn: 'WhatsAds: Social Ads, WhatsApp Status & Revenue Hunter',
    summary:
      'WhatsAds transforme les créations de vos agents en campagnes publicitaires virales sur Statut WhatsApp, TikTok, Instagram et Facebook, avec liens UTM traçables, estimation ROI et Plan B gratuit à 0 FCFA.',
    summaryEn:
      'WhatsAds turns your agents’ content into viral ad campaigns across WhatsApp Status, TikTok, Instagram, and Facebook with UTM links, ROI estimators, and a free 0-cost Plan B.',
    steps: [
      'Ouvrez « Chasseur Clients & WhatsAds » dans le menu.',
      'Choisissez votre canal (Statuts WhatsApp, TikTok, Instagram).',
      'Définissez votre budget max et lancez : les vues sont vérifiées avec preuve anti-fraude.',
    ],
    stepsEn: [
      'Open "Revenue Hunter & WhatsAds" in the sidebar.',
      'Pick a channel (WhatsApp Status, TikTok, Instagram).',
      'Set budget caps and launch: views are verified with anti-fraud proof.',
    ],
    prerequisites: [],
    commonErrors: [
      { symptom: 'Aucun budget publicitaire immédiat', fix: 'Activez le Plan B gratuit à 0 FCFA : diffusion organique sur les statuts de vos collaborateurs et groupes cibles.' },
    ],
    keywords: [
      'whatsads', 'publicite', 'pub', 'campagne', 'marketing', 'whatsapp', 'tiktok',
      'instagram', 'micro taches', 'utm', 'roi', 'budget', 'chasseur',
    ],
    synonyms: ['wasad', 'watads', 'watsad', 'sponsorise', 'visibilite', 'attirer des clients'],
    spotlightSelector: '[data-jarvis-target="nav-revenue_hunter"]',
    defaultSection: 'revenue_hunter',
    actionChips: [
      { id: 'open-whatsads', label: 'Ouvrir WhatsAds maintenant', kind: 'open_whatsads', section: 'revenue_hunter' },
      { id: 'spotlight-whatsads', label: 'Localiser WhatsAds', kind: 'spotlight', targetSelector: '[data-jarvis-target="nav-revenue_hunter"]' },
    ],
  },
  {
    id: 'tutor',
    category: 'studios',
    title: 'Studio Répétiteur Pédagogique : Devoirs, Quiz & Soutien Scolaire',
    titleEn: 'Tutor Studio: Homework, Quizzes & Academic Support',
    summary:
      'Conçu pour le soutien scolaire et l’enseignement individualisé : devoirs corrigés pas-à-pas, fiches de révision et quiz interactifs avec suivi des lacunes pour les parents.',
    summaryEn:
      'Designed for personalized academic tutoring: step-by-step homework help, revision sheets, and interactive quizzes with progress reports for parents.',
    steps: [
      'Activez un agent Répétiteur Pédagogique pour débloquer le Studio.',
      'Ouvrez « Studio Répétiteur » dans le menu.',
      'Renseignez la classe, la matière et générez les devoirs ou quiz.',
    ],
    stepsEn: [
      'Activate a Tutor agent to unlock the Studio.',
      'Open "Tutor Studio" in the sidebar.',
      'Set grade level, subject, and generate quizzes or study sheets.',
    ],
    prerequisites: ['Agent Répétiteur actif'],
    commonErrors: [
      { symptom: 'Le Studio Répétiteur est grisé', fix: 'Recrutez un agent ayant le métier « Répétiteur Pédagogique » dans Entreprises & Postes.' },
    ],
    keywords: ['repetiteur', 'tuteur', 'soutien scolaire', 'devoirs', 'quiz', 'eleve', 'cours', 'revisions', 'tutor'],
    synonyms: ['ecole', 'classe', 'primaire', 'college', 'lycee', 'enfants'],
    defaultSection: 'tutor',
    actionChips: [
      { id: 'open-tutor', label: 'Ouvrir Studio Répétiteur', kind: 'navigate', section: 'tutor' },
    ],
  },
  {
    id: 'teacher',
    category: 'studios',
    title: 'Studio Assistant Enseignant : Séquences Didactiques & Barèmes',
    titleEn: 'Teacher Studio: Lesson Plans & Grading Rubrics',
    summary:
      'Aide les professeurs à élaborer des plans de cours, fiches de travaux dirigés (TD), barèmes de notation et grilles de correction conformes aux programmes officiels.',
    summaryEn:
      'Helps educators design lesson plans, worksheets, grading rubrics, and exam keys compliant with official curricula.',
    steps: [
      'Activez un agent Assistant Enseignant.',
      'Ouvrez « Studio Enseignant ».',
      'Sélectionnez le niveau et générez votre séquence pédagogique complète.',
    ],
    stepsEn: [
      'Activate a Teacher Assistant agent.',
      'Open "Teacher Studio".',
      'Select grade level and generate your structured lesson plan.',
    ],
    prerequisites: ['Agent Enseignant actif'],
    commonErrors: [
      { symptom: 'Le menu Enseignant n’apparaît pas', fix: 'Recrutez un agent avec le rôle « Assistant Enseignant ».' },
    ],
    keywords: ['enseignant', 'professeur', 'plan de cours', 'sequence', 'bareme', 'evaluation', 'teacher', 'td'],
    synonyms: ['pedagogie', 'cours', 'classe', 'formateur'],
    defaultSection: 'teacher',
    actionChips: [
      { id: 'open-teacher', label: 'Ouvrir Studio Enseignant', kind: 'navigate', section: 'teacher' },
    ],
  },
  {
    id: 'creative',
    category: 'studios',
    title: 'Studio Création & Studio Média IA (Image HD, Vidéo MP4, Avatar, 3D, Musique, Montage)',
    titleEn: 'Creative & Media AI Studio (HD Image, Video MP4, Avatar, 3D, Music, Editing)',
    summary:
      'Regroupe 3 onglets : « Studio Média IA » (Flux Schnell/Pro, Ideogram V3, Gemini HD, Wan 2.1, Kling 1.6 Pro, Veo 3 Fast, LivePortrait, Kling LipSync Pro, Trellis/Tripo3D .GLB, Script Blender .py 0 cr., ACE-Step, MiniMax Music, Whisper SRT et Timeline XML Premiere/DaVinci 0 cr.), « Atelier Mode 3D » et « Storyboards & Exports » (SVG, PPTX, Word/PDF).',
    summaryEn:
      'Combines 3 tabs: "Media AI Studio" (Flux, Ideogram, Gemini HD, Wan 2.1, Kling Pro, Veo 3 Fast, LivePortrait, Kling LipSync, Trellis/Tripo3D GLB, Blender .py 0 cr., ACE-Step, MiniMax Music, Whisper SRT & Premiere/DaVinci XML 0 cr.), "3D Fashion Atelier", and "Storyboards & Exports".',
    steps: [
      'Ouvrez « Studios Créatifs » → onglet « Studio Média IA ».',
      'Choisissez une catégorie (Images HD, Vidéos IA, Avatar IA, 3D & GLB, Musique, Voix & Montage) puis un modèle Éco, Pro ou Premium.',
      'Vérifiez le devis exact affiché en crédits et en euros avant de lancer (remboursement automatique 100 % si échec).',
      'Retrouvez, prévisualisez et téléchargez vos créations directement depuis votre galerie privée sécurisée.',
    ],
    stepsEn: [
      'Open "Creative Studios" → "Media AI Studio" tab.',
      'Pick a category (HD Images, AI Video, Avatar, 3D & GLB, Music, Voice & Editing) and an Eco, Pro, or Premium model.',
      'Review the exact credit & EUR quote before generating (100% auto-refund on failure).',
      'Preview and download creations directly from your secure private gallery.',
    ],
    prerequisites: ['Aucun réglage technique requis : les scripts locaux Blender (.py) et montage Premiere/DaVinci (.xml) sont disponibles gratuitement à 0 crédit'],
    commonErrors: [
      { symptom: 'Un modèle affiche « Indisponible »', fix: 'Le service de génération est en cours d’activation ou momentanément indisponible. Aucun crédit n’est prélevé ; vous pouvez choisir un autre modèle ou un export gratuit (0 crédit).' },
      { symptom: 'Avatar IA / LipSync refusé', fix: 'Cochez la case obligatoire certifiant le consentement sur l’image et la voix utilisées, et importez votre fichier source.' },
    ],
    keywords: ['creatif', 'studio media ia', 'visuel', 'image', 'image hd', 'flux', 'ideogram', 'video', 'mp4', 'wan', 'kling', 'veo', 'avatar', 'lipsync', '3d', 'glb', 'blender', 'musique', 'chanson', 'ace-step', 'minimax', 'whisper', 'srt', 'premiere', 'davinci', 'xml', 'banniere', 'format 9:16', '1:1', '16:9'],
    synonyms: ['graphisme', 'affiche', 'flyer', 'pub', 'story', 'montage video', 'synchro labiale', 'composer chanson', 'objet 3d', 'clip ia'],
    defaultSection: 'creative',
    actionChips: [
      { id: 'open-creative', label: 'Ouvrir Studio Média IA', kind: 'navigate', section: 'creative' },
    ],
  },
  {
    id: 'seo_studio',
    category: 'studios',
    title: 'Studio SEO & Audit de Référencement Google',
    titleEn: 'SEO Studio & Google Search Audit',
    summary:
      'Analysez et optimisez les balises Title, Meta Description, structure H1-H6, maillage interne et balisage Schema.org JSON-LD pour hisser vos pages en tête des résultats de recherche.',
    summaryEn:
      'Analyze Title tags, Meta Descriptions, H1-H6 hierarchy, internal links, and Schema.org JSON-LD to boost your search rankings.',
    steps: [
      'Ouvrez « Studio SEO » dans le menu.',
      'Saisissez l’URL à analyser ou l’article à optimiser.',
      'Appliquez les recommandations techniques et téléchargez le balisage Schema.org.',
    ],
    stepsEn: [
      'Open "SEO Studio" in the sidebar.',
      'Input the URL or article to optimize.',
      'Apply technical fixes and download Schema.org markup.',
    ],
    prerequisites: [],
    commonErrors: [
      { symptom: 'Les balises OpenGraph ne s’affichent pas sur WhatsApp', fix: 'Vérifiez la présence d’une image en HTTPS avec ratio 1.91:1.' },
    ],
    keywords: ['seo', 'referencement', 'google', 'audit seo', 'meta description', 'title', 'schema.org', 'json-ld', 'sitemap', 'keywords'],
    synonyms: ['visibilite google', 'mots cles', 'positionnement', 'trafic'],
    defaultSection: 'seo_studio',
    actionChips: [
      { id: 'open-seo', label: 'Ouvrir Studio SEO', kind: 'navigate', section: 'seo_studio' },
    ],
  },
  {
    id: 'dev_studio',
    category: 'studios',
    title: 'Studio Développeur Full-Stack : Code, API & Sandbox',
    titleEn: 'Developer Studio: Code, API & Sandbox',
    summary:
      'Générez, relisez et testez des modules en TypeScript, React, Node.js, Python et SQL. Testez vos webhooks et connecteurs personnalisés dans un bac à sable sécurisé.',
    summaryEn:
      'Write, review, and test code in TypeScript, React, Node.js, Python, and SQL. Test webhooks and custom connectors in a safe sandbox.',
    steps: [
      'Ouvrez « Studio Développeur ».',
      'Choisissez le langage et décrivez le module souhaité.',
      'Exécutez les tests unitaires et intégrez le code dans votre projet.',
    ],
    stepsEn: [
      'Open "Developer Studio".',
      'Pick a language and describe the component.',
      'Run unit tests and integrate into your codebase.',
    ],
    prerequisites: [],
    commonErrors: [
      { symptom: 'Erreur de syntaxe TypeScript', fix: 'Lancez l’audit de code intégré pour corriger automatiquement les types.' },
    ],
    keywords: ['dev studio', 'developpeur', 'code', 'typescript', 'react', 'node', 'python', 'sql', 'api', 'sandbox', 'webhook'],
    synonyms: ['programmation', 'script', 'developpement', 'coder'],
    defaultSection: 'dev_studio',
    actionChips: [
      { id: 'open-dev', label: 'Ouvrir Studio Développeur', kind: 'navigate', section: 'dev_studio' },
    ],
  },
  {
    id: 'integrations',
    category: 'integrations',
    title: 'Catalogue des 3 000+ Intégrations : CMS, CRM & Messageries',
    titleEn: '3,000+ Integrations Catalog: CMS, CRM & Messaging',
    summary:
      'Connectez vos logiciels favoris en toute sécurité : WordPress REST API, WooCommerce, Shopify, WhatsApp Business API, Facebook, Instagram, FedaPay, Wave, CinetPay, Stripe et Webhooks sécurisés.',
    summaryEn:
      'Securely connect your tools: WordPress REST API, WooCommerce, Shopify, WhatsApp Business API, Facebook, Instagram, FedaPay, Wave, Stripe, and Webhooks.',
    steps: [
      'Ouvrez « Intégrations » dans le menu.',
      'Recherchez votre application parmi les 3 000 connecteurs.',
      'Cliquez sur « Connecter », saisissez les identifiants API et assignez un agent responsable.',
    ],
    stepsEn: [
      'Open "Integrations" in the sidebar.',
      'Search among 3,000+ connectors.',
      'Click "Connect", provide API credentials, and assign an agent.',
    ],
    prerequisites: [],
    commonErrors: [
      { symptom: 'Erreur de connexion webhook', fix: 'Vérifiez la clé secrète HMAC et que l’URL cible utilise le protocole HTTPS.' },
    ],
    keywords: ['integrations', 'connecteurs', '3000', 'wordpress', 'woocommerce', 'shopify', 'fedapay', 'wave', 'cinetpay', 'stripe', 'crm'],
    synonyms: ['brancher', 'lier', 'passerelle', 'api', 'webhook'],
    spotlightSelector: '[data-jarvis-target="nav-integrations"]',
    defaultSection: 'integrations',
    actionChips: [
      { id: 'open-int', label: 'Ouvrir les Intégrations', kind: 'navigate', section: 'integrations' },
    ],
  },
  {
    id: 'nextgen_hub',
    category: 'automations',
    title: 'Hub Next-Gen & Automations : Workflows Multi-Agents & Crons',
    titleEn: 'Next-Gen Hub: Multi-Agent Workflows & Crons',
    summary:
      'Créez des chaînes d’automatisation fluides : un article de presse déclenche le community manager puis la création de campagne WhatsAds. Planifiez des exécutions par calendrier ou cron récurrent.',
    summaryEn:
      'Build autonomous workflows: a published article triggers social copy and a WhatsAds boost. Schedule recurring cron runs.',
    steps: [
      'Ouvrez « Hub Next-Gen » dans le menu.',
      'Créez un nouveau workflow événementiel.',
      'Définissez l’événement déclencheur et la séquence des employés IA.',
    ],
    stepsEn: [
      'Open "Next-Gen Hub" in the sidebar.',
      'Create a new automation workflow.',
      'Define trigger event and agent sequence.',
    ],
    prerequisites: [],
    commonErrors: [
      { symptom: 'Le workflow ne se déclenche pas', fix: 'Vérifiez que le déclencheur temporel ou webhook est bien sur le statut « Actif ».' },
    ],
    keywords: ['nextgen', 'automatisations', 'flux', 'declencheurs', 'crons', 'multi agents', 'workflows', 'evenements'],
    synonyms: ['automatiser', 'scenarios', 'chaine'],
    spotlightSelector: '[data-jarvis-target="nav-nextgen_hub"]',
    defaultSection: 'nextgen_hub',
    actionChips: [
      { id: 'open-nextgen', label: 'Ouvrir Hub Next-Gen', kind: 'navigate', section: 'nextgen_hub' },
    ],
  },
  {
    id: 'runtime',
    category: 'runtime',
    title: 'Logiciels Bureau PC/Mac & Appareils Compagnons',
    titleEn: 'Desktop Software PC/Mac & Companion Devices',
    summary:
      'Téléchargez l’application bureau pour Windows, macOS ou Android. Vos agents peuvent exécuter des tâches bureautiques directement sur votre ordinateur avec point de restauration automatique avant chaque action.',
    summaryEn:
      'Download the desktop companion for Windows, macOS, or Android. Agents can perform tasks locally with automatic pre-action snapshots.',
    steps: [
      'Ouvrez « Appareils & Runtime » dans le menu.',
      'Téléchargez l’installateur adapté à votre système.',
      'Appairez via code à 6 chiffres ou QR Code sécurisé.',
    ],
    stepsEn: [
      'Open "Devices & Runtime" in the sidebar.',
      'Download the installer for your OS.',
      'Pair using a 6-digit code or QR code.',
    ],
    prerequisites: [],
    commonErrors: [
      { symptom: 'L’appareil se déconnecte', fix: 'Vérifiez que l’application bureau Geniis reste ouverte en arrière-plan.' },
    ],
    keywords: ['runtime', 'logiciel bureau', 'pc', 'mac', 'windows', 'android', 'compagnon', 'appareil', 'snapshot', 'restauration'],
    synonyms: ['ordinateur', 'telecharger app', 'installer', 'desktop'],
    spotlightSelector: '[data-jarvis-target="nav-runtime"]',
    defaultSection: 'runtime',
    actionChips: [
      { id: 'open-runtime', label: 'Ouvrir Appareils & Runtime', kind: 'navigate', section: 'runtime' },
      { id: 'open-apps', label: 'Télécharger les Apps', kind: 'open_apps' },
    ],
  },
  {
    id: 'byom',
    category: 'billing',
    title: 'Moteurs IA & Clé Personnalisée BYOM (0 Crédit Geniis)',
    titleEn: 'AI Engines & BYOM Key (0 Geniis Credits Billed)',
    summary:
      'Dans « Moteurs & Modèles IA (BYOM) », entrez votre propre clé d’API (OpenAI, Anthropic Claude, Google Gemini, Groq, Mistral ou serveur local Ollama) pour faire tourner vos agents sans payer de crédits Geniis.',
    summaryEn:
      'Under "AI Engines (BYOM)", input your own API key (OpenAI, Anthropic Claude, Google Gemini, Groq, Mistral, or local Ollama) to run agents with 0 Geniis credit deductions.',
    steps: [
      'Ouvrez « Moteurs & Modèles IA (BYOM) » dans le menu.',
      'Sélectionnez votre fournisseur et collez votre clé API personnelle.',
      'Vos agents basculent immédiatement sur votre clé : coût Geniis = 0 crédit !',
    ],
    stepsEn: [
      'Open "AI Engines (BYOM)".',
      'Select provider and paste your personal API key.',
      'Agents switch immediately: Geniis cost = 0 credits!',
    ],
    prerequisites: [],
    commonErrors: [
      { symptom: 'Erreur 401 clé invalide', fix: 'Vérifiez que votre clé fournisseur est active et dispose de crédits chez votre fournisseur.' },
    ],
    keywords: ['byom', 'cle api', 'openai', 'gemini', 'anthropic', 'mistral', 'groq', 'ollama', '0 credit', 'gratuit', 'fournisseur'],
    synonyms: ['ma propre cle', 'sans credit', 'llm personnel', 'cle privee'],
    spotlightSelector: '[data-jarvis-target="nav-byom"]',
    defaultSection: 'byom',
    actionChips: [
      { id: 'open-byom', label: 'Configurer BYOM (0 crédit)', kind: 'navigate', section: 'byom' },
    ],
  },
  {
    id: 'payments',
    category: 'billing',
    title: 'Crédits, Forfaits, Mode Éco & Pass Illimité 24h',
    titleEn: 'Credits, Plans, Eco Mode & 24h Unlimited Pass',
    summary:
      'Geniis Copilote coûte 0 crédit. Pour vos employés IA, utilisez le Forfait Gratuit avec crédits offerts, activez un Pass 24h illimité pour une journée de travail intensif, ou rechargez en FCFA (Mobile Money) et Carte bancaire.',
    summaryEn:
      'Geniis Copilot costs 0 credits. For your AI employees, use the Free Tier with earned credits, activate a 24h Unlimited Pass, or top up with Mobile Money (FCFA) or Credit Card.',
    steps: [
      'Ouvrez « Abonnements & Paiements » dans le menu.',
      'Consultez votre solde et votre historique de factures.',
      'Activez un Pass 24h ou souscrivez au forfait adapté à votre taille d’entreprise.',
    ],
    stepsEn: [
      'Open "Subscriptions & Payments".',
      'Check balance and billing history.',
      'Activate a 24h Pass or pick a monthly plan.',
    ],
    prerequisites: [],
    commonErrors: [
      { symptom: 'Paiement Mobile Money en attente', fix: 'Validez la notification USSD sur votre téléphone avec votre code secret Mobile Money.' },
    ],
    keywords: [
      'credit', 'credits', 'solde', 'forfait', 'prix', 'tarif', 'pass 24h', 'mobile money',
      'carte', 'paiement', 'facturation', 'payments', 'billing',
    ],
    synonyms: ['combien coute', 'abonnement', 'recharger', 'payer', 'pass'],
    spotlightSelector: '[data-jarvis-target="nav-payments"]',
    defaultSection: 'payments',
    actionChips: [
      { id: 'open-pay', label: 'Voir solde & forfaits', kind: 'navigate', section: 'payments' },
    ],
  },
  {
    id: 'storage',
    category: 'storage',
    title: 'Coffre Documentaire & Espace Privé Sécurisé',
    titleEn: 'Vault & Private Secure Space',
    summary:
      'Tous vos documents et créations (devis, factures, contrats, images HD, vidéos MP4, rushs jusqu’à 250 Mo, objets 3D et musiques) sont conservés dans votre espace privé, sécurisé et strictement isolé. Par sécurité, aucun détail sur notre infrastructure interne n’est divulgué.',
    summaryEn:
      'All your documents and creations are securely stored in your isolated private space. For security reasons, internal hosting infrastructure details are not disclosed.',
    steps: [
      'Ouvrez « Coffre & Fichiers » dans le menu.',
      'Importez vos documents ou retrouvez les créations et livrables produits par vos agents.',
      'Téléchargez ou supprimez vos fichiers à tout moment (les brouillons du Studio Média IA sont conservés 14 jours).',
    ],
    stepsEn: [
      'Open "Vault & Files" in the menu.',
      'Upload documents or access deliverables created by your agents.',
      'Download or delete files anytime (Studio Media drafts are kept for 14 days).',
    ],
    prerequisites: [],
    commonErrors: [
      { symptom: 'Envoi de fichier impossible', fix: 'Vérifiez le format accepté et que la taille ne dépasse pas 250 Mo, puis réessayez.' },
      { symptom: 'Fichier introuvable', fix: 'Vérifiez les filtres de catégories (Devis, Factures, Médias) ou que le brouillon n’a pas dépassé 14 jours.' },
    ],
    keywords: ['coffre', 'fichiers', 'documents', 'stockage', 'hebergement', 'securise', 'prive', 'confidentialite', '14 jours', 'rush', 'storage', 'vault'],
    synonyms: ['dossier', 'pieces jointes', 'archives', 'ou sont stockes mes fichiers'],
    spotlightSelector: '[data-jarvis-target="nav-storage"]',
    defaultSection: 'storage',
    actionChips: [
      { id: 'open-storage', label: 'Ouvrir Coffre Documentaire', kind: 'navigate', section: 'storage' },
      { id: 'open-creative-storage', label: 'Voir Studio Média IA', kind: 'navigate', section: 'creative' },
    ],
  },
  {
    id: 'settings',
    category: 'settings',
    title: 'Paramètres Entreprise, Multilingue (51 Langues) & Marque',
    titleEn: 'Company Settings, 51 Languages & Brand Identity',
    summary:
      'Personnalisez le nom commercial, la devise, le fuseau horaire, le logo avec détourage intelligent, et supervisez la traduction dynamique dans 51 langues.',
    summaryEn:
      'Customize trade name, currency, timezone, smart auto-trimmed logo, and supervise 51-language dynamic localization.',
    steps: [
      'Ouvrez « Paramètres » dans le menu.',
      'Mettez à jour les informations légales et votre identité visuelle.',
      'Enregistrez pour synchroniser sur l’ensemble de vos agents et devis.',
    ],
    stepsEn: [
      'Open "Settings" in the sidebar.',
      'Update legal details and visual branding.',
      'Save to propagate across all agents and documents.',
    ],
    prerequisites: ['Accès administrateur'],
    commonErrors: [
      { symptom: 'Le logo apparaît avec un fond blanc', fix: 'Activez l’option « Détourage intelligent du logo » dans les paramètres.' },
    ],
    keywords: ['parametres', 'settings', 'langues', 'multilingue', 'logo', 'detourage', 'devise', 'fuseau', 'marque', 'entreprise'],
    synonyms: ['configuration', 'reglages', 'profil', 'identite'],
    spotlightSelector: '[data-jarvis-target="nav-settings"]',
    defaultSection: 'settings',
    actionChips: [
      { id: 'open-settings', label: 'Ouvrir les Paramètres', kind: 'navigate', section: 'settings' },
    ],
  },
  {
    id: 'fashion_couture_3d',
    category: 'studios',
    title: 'Atelier Mode 3D, Pagne → Modèle & Patron Plat SVG',
    titleEn: '3D Fashion Atelier, Fabric Photo Mapping & Flat Pattern SVG',
    summary:
      'Importez une photo de pagne ou tissu (recadrage automatique des bordures blanches et exclusion manuelle de zones indésirables avec raccord sans couture), explorez plus de 10 800 modèles (classiques du monde, 20 pays et créations inédites Geniis avec générateur de fusion 2 cultures), sculptez en 3D à 360° (épaules, buste, taille, hanches, bas, longueur, plis, asymétrie, col, ceinture à 0 crédit), retouchez par directive IA, ajoutez un filigrane anti-copie et téléchargez le patron plat SVG gratuitement.',
    summaryEn:
      'Upload a fabric/pagne photo with automatic border trimming and manual exclusion editor, explore 10,800+ world & avant-garde models across 20 cultures, sculpt silhouettes live in 3D at 0 credits, refine with AI directives, calculate yardage, and export SVG flat patterns free.',
    steps: [
      'Ouvrez directement l’Atelier Mode 3D depuis le chat (menu « Outils » ⋮ dans l’entête de discussion ou bouton « Atelier Mode 3D & Beauté »).',
      'Importez votre photo de pagne : les bordures blanches/fonds sont rognés automatiquement. Cliquez sur « Recadrer / Exclure des zones manuellement » pour retirer un logo, une main ou un texte.',
      'Parcourez l’onglet « Catalogue 10 800+ » (classiques du monde, créations inédites et Fusion 2 cultures) puis cliquez « Essayer en 3D ».',
      'Ajustez librement le modèle en 3D à 0 crédit (épaules, buste, taille, hanches, bas/évasement, longueur, plis, asymétrie, col, ceinture) ou demandez une retouche IA (0,5 cr. Éco / 2 cr. HD).',
    ],
    stepsEn: [
      'Open the 3D Fashion Atelier from the chat header "Outils" menu or Creative Studios.',
      'Upload your fabric photo: borders are auto-trimmed; use the manual crop/exclude modal to erase unwanted marks.',
      'Browse the 10,800+ model catalog or invent a 2-culture fusion model, then test it in 3D.',
      'Sculpt silhouette proportions in 3D at 0 credits or trigger iterative AI refinements.',
    ],
    prerequisites: ['Organisation active (Palier 0 100 % local sans clé API)'],
    commonErrors: [
      { symptom: 'Une bordure blanche ou du texte apparaît sur le mannequin 3D', fix: 'Cliquez sur « Recadrer / Exclure des zones manuellement » sous la photo importée pour rogner les bords et masquer les logos avec raccord sans couture.' },
      { symptom: 'Comment modifier le bas, la taille ou les hanches sans payer ?', fix: 'Utilisez le panneau « Sculpture 3D & Ajustements (0 cr.) » : toutes les déformations en temps réel sont gratuites.' },
    ],
    keywords: [
      'pagne', 'wax', 'kanvo', 'kente', 'kita', 'bazin', 'bogolan', 'couture', 'couturier', 'styliste',
      'mode', 'haute couture', 'modele 3d', 'mannequin 3d', 'patron', 'metrage', 'robe', 'boubou',
      'agbada', 'caftan', 'kimono', 'mariage', 'dot', 'watermark', 'filigrane', 'tissu', 'fashion', '3d dress',
      '10000', '10800', 'catalogue', 'recadrer', 'bordure', 'sculpture', 'hanches', 'evaser', 'fusion',
    ],
    synonyms: ['tailleur', 'modeliste', 'drape', 'atelier couture', 'yard', 'pagnes 6 yards', 'robe sirene', 'retouche robe', 'supprimer bordure tissu'],
    spotlightSelector: '[data-jarvis-target="nav-creative"]',
    defaultSection: 'creative',
    actionChips: [
      { id: 'open-fashion-3d', label: 'Ouvrir Atelier Mode 3D', kind: 'navigate', section: 'creative' },
      { id: 'open-desk-fashion', label: 'Parler au Styliste IA', kind: 'navigate', section: 'agent_desk' },
    ],
  },
  {
    id: 'beauty_modeling',
    category: 'studios',
    title: 'Esthétique, Coiffure, Visagisme & Mannequinat (CompCard)',
    titleEn: 'Beauty, Hair, Visagism & Modeling (CompCard Studio)',
    summary:
      'Générez un diagnostic visagisme complet à 0 crédit (coiffures adaptées aux tresses, knotless, locks, cheveux naturels 4C ; maquillage selon la carnation ; onglerie ; routine climat tropical ; pitch WhatsApp) et créez des CompCards de mannequins prêtes pour casting en PNG.',
    summaryEn:
      'Generate a free visagism plan (hairstyles, skin-tone makeup, nail art, tropical care, WhatsApp pitch) and export casting-ready editorial model CompCards as PNG at 0 credits.',
    steps: [
      'Ouvrez « Studios Créatifs » > « Atelier Mode 3D, Pagne & Beauté ».',
      'Pour la beauté : sélectionnez « Coiffure & Visagisme », choisissez la forme du visage, le type de cheveux, la carnation et les couleurs de la tenue.',
      'Pour le mannequinat : sélectionnez « Mannequinat & CompCard », importez le portrait photo, renseignez taille, mensurations et droits à l’image, puis téléchargez la CompCard PNG (0 cr.).',
    ],
    stepsEn: [
      'Open "Creative Studios" > "3D Fashion Atelier".',
      'Use "Coiffure & Visagisme" for face shape, hair texture, skin tone, and occasion plans.',
      'Use "Mannequinat & CompCard" to upload a portrait and export a PNG CompCard for free.',
    ],
    prerequisites: ['Aucun crédit requis (100 % local)'],
    commonErrors: [
      { symptom: 'Le diagnostic ne propose pas de tarif', fix: 'Une fourchette indicative en FCFA (forfait mariée ou studio) est incluse automatiquement dans chaque plan visagisme.' },
    ],
    keywords: [
      'coiffure', 'tresses', 'knotless', 'locks', 'barbier', 'esthetique', 'maquillage', 'onglerie',
      'manucure', 'visagisme', 'carnation', 'mannequin', 'mannequinat', 'casting', 'compcard', 'podium',
      'salon beaute', 'hair', 'beauty', 'modeling',
    ],
    synonyms: ['coiffeuse', 'estheticienne', 'make up', 'nails', 'agence mannequin', 'book photo', 'perruque', 'lace'],
    spotlightSelector: '[data-jarvis-target="nav-creative"]',
    defaultSection: 'creative',
    actionChips: [
      { id: 'open-beauty-studio', label: 'Ouvrir Visagisme & CompCard', kind: 'navigate', section: 'creative' },
      { id: 'open-workforce-beauty', label: 'Recruter un agent Beauté/Mode', kind: 'navigate', section: 'workforce' },
    ],
  },
  {
    id: 'fashion_economy_tiers',
    category: 'billing',
    title: 'Cascade Économique Atelier (0 / 0,5 / 2 cr.) · Carte bancaire & Mobile Money',
    titleEn: 'Low-Cost 3-Tier Fashion Economy · Card & Mobile Money Micro-Packs',
    summary:
      'Accessible à Cotonou comme à l’international et pour la diaspora : travaillez en illimité à 0 crédit (Palier 0 : 3D, sculpture, catalogue 10 800+, métrage, patron SVG, visagisme, CompCard), passez au Palier 1 (0,5 cr.) pour un aperçu/retouche IA légère, et réservez le Palier 2 (2 cr., confirmation explicite) aux rendus Studio HD. Micro-packs payables librement par Carte bancaire (Visa, Mastercard), Mobile Money (MTN MoMo, Moov Money, Celtiis Cash, Wave, Orange Money), Virement ou Crypto via FeexPay v2, en FCFA, EUR ou USD.',
    summaryEn:
      'Accessible in Cotonou and worldwide: unlimited Tier 0 (0 credits), Tier 1 Economy AI preview/refine (0.5 credit), and Tier 2 Studio HD (2 credits). Pay micro-packs via Card (Visa/Mastercard), Mobile Money, Bank transfer, or Crypto in XOF/EUR/USD.',
    steps: [
      'Commencez toujours au Palier 0 (0 crédit) pour valider le pagne, la coupe, la sculpture 3D et le devis.',
      'Cliquez sur n’importe quel Micro-pack Atelier (500 / 1 000 / 2 500 FCFA, converti en EUR/USD) pour ouvrir le paiement réel.',
      'Choisissez librement entre Carte bancaire (Visa, Mastercard), Mobile Money (MTN, Moov, Celtiis, Wave, Orange), Virement ou Crypto.',
    ],
    stepsEn: [
      'Start at Tier 0 (0 credits) to validate fabric, cut, 3D sculpt, and quote.',
      'Click any micro-pack card to open the real payment modal in XOF, EUR, or USD.',
      'Choose freely between Card, Mobile Money, Bank transfer, or Crypto.',
    ],
    prerequisites: ['Aucun abonnement obligatoire pour le Palier 0'],
    commonErrors: [
      { symptom: 'Je suis à Cotonou mais je préfère payer par carte bancaire', fix: 'Cliquez sur une carte Micro-pack Atelier : l’écran de paiement réel FeexPay v2 propose Carte bancaire (Visa/Mastercard) et Mobile Money (MTN, Moov, Celtiis, Wave, Orange).' },
    ],
    keywords: [
      'cotonou', 'economie', 'pas cher', 'micro pack', 'fcfa', 'eur', 'usd', 'carte bancaire', 'visa', 'mastercard',
      'mobile money', 'feexpay', 'wave', 'mtn', 'moov', 'celtiis', 'orange money', 'virement', 'crypto',
      'palier 0', 'palier 1', 'palier 2', '0.5 credit', 'cache textile',
    ],
    synonyms: ['budget couturier', 'prix couture ia', 'mode eco', 'payer par carte', 'diaspora paiement', 'acompte client'],
    spotlightSelector: '[data-jarvis-target="nav-creative"]',
    defaultSection: 'creative',
    actionChips: [
      { id: 'open-eco-fashion', label: 'Essayer le Palier 0 Gratuit', kind: 'navigate', section: 'creative' },
      { id: 'open-payments-eco', label: 'Voir Crédits & Recharges', kind: 'navigate', section: 'payments' },
    ],
  },
  {
    id: 'media_ai_studio',
    category: 'studios',
    title: 'Studio Média IA : Modèles Éco/Pro, Devis avant Clic & Remboursement 100 %',
    titleEn: 'Media AI Studio: Eco/Pro Models, Quote & 100% Auto-Refund',
    summary:
      'Catalogue complet avec devis exact en crédits et en euros affiché avant chaque lancement, et remboursement automatique à 100 % en cas d’échec. • Images : Flux Schnell (éco/rapide), Flux Pro 1.1 (photo studio), Ideogram V3 (texte net sur affiches/logos), Gemini Studio Image HD. • Vidéos MP4 : Wan 2.1 (éco), Kling 1.6 Pro (réalisme pub), Veo 3 Fast (cinéma). • Avatars : LivePortrait (photo animée), Kling LipSync Pro (synchro labiale sur vidéo déjà tournée). • 3D : Trellis (photo → .GLB), Tripo3D v2.5 (texte → .GLB texturé), Script Blender .py (gratuit, 0 cr.). • Musique : ACE-Step (éco), MiniMax Music (studio). • Montage : sous-titres Whisper SRT et projet Premiere Pro / DaVinci (.xml, gratuit 0 cr.).',
    summaryEn:
      'Full media catalog with exact credit & EUR quote before generating and 100% automatic refund on failure.',
    steps: [
      'Allez dans « Studios Créatifs » → « Studio Média IA ».',
      'Sélectionnez la catégorie, le niveau (Éco / Pro / Premium), le format (16:9, 9:16, 1:1, 4:3) et la durée ou quantité.',
      'Consultez le devis affiché en crédits et en euros avant de cliquer sur Générer. Si un rendu échoue, 100 % des crédits sont remboursés automatiquement.',
      'Téléchargez vos fichiers prêts à l’emploi depuis la galerie privée (conservés 14 jours pour les brouillons).',
    ],
    stepsEn: [
      'Open "Creative Studios" → "Media AI Studio".',
      'Pick a category, tier, aspect ratio, and duration/quantity.',
      'Review the exact quote before clicking Generate (100% auto-refund on failure).',
      'Download finished files from your private gallery.',
    ],
    prerequisites: ['Solde de crédits suffisant pour les modèles Éco/Pro/Premium ; 0 crédit requis pour les scripts Blender .py et Premiere/DaVinci .xml'],
    commonErrors: [
      { symptom: 'Modèle temporairement indisponible', fix: 'Aucun crédit n’est prélevé tant que le service ne répond pas. Essayez un autre modèle ou un export local gratuit (0 cr.).' },
      { symptom: 'Crédits insuffisants', fix: 'Rechargez dans « Abonnements & paiements » ou choisissez un modèle Éco / un script local à 0 crédit.' },
    ],
    keywords: ['studio media ia', 'flux schnell', 'flux pro', 'ideogram v3', 'gemini hd', 'wan 2.1', 'kling 1.6', 'veo 3', 'liveportrait', 'kling lipsync', 'trellis', 'tripo3d', 'blender python', 'ace-step', 'minimax music', 'whisper srt', 'premiere xml', 'davinci', 'devis media', 'remboursement media'],
    synonyms: ['prix video ia', 'prix image hd', 'faire une chanson ia', 'generer une video', 'tarif studio media', 'cout modele video', 'cout image'],
    spotlightSelector: '[data-jarvis-target="nav-creative"]',
    defaultSection: 'creative',
    actionChips: [
      { id: 'open-media-studio-node', label: 'Ouvrir Studio Média IA', kind: 'navigate', section: 'creative' },
      { id: 'open-payments-media', label: 'Recharger des crédits', kind: 'navigate', section: 'payments' },
    ],
  },
  {
    id: 'media_ai_roles',
    category: 'studios',
    title: 'Quels modèles média pour chaque poste ? (Monteur, Graphiste, 3D, Musique, Avatar)',
    titleEn: 'Best Media AI Models by Job Role',
    summary:
      '• Monteur Vidéo / Réalisateur : Wan 2.1 (B-Roll éco), Kling 1.6 Pro (pub réaliste), Veo 3 Fast (cinéma) + Whisper SRT (sous-titres) + projet montage .xml (0 cr.) importable dans Premiere Pro / DaVinci Resolve. • Graphiste / Brand : Flux Schnell (rapide), Flux Pro 1.1 (studio photo), Ideogram V3 (texte exact sur affiches/logos), Gemini HD. • Artiste 3D / Architecte : Trellis (photo → .GLB), Tripo3D v2.5 (texte → .GLB texturé) + Script Blender .py (0 cr.) pour votre ordinateur. • Compositeur Audio : ACE-Step (éco) et MiniMax Music (studio). • Présentateur / Formateur IA : LivePortrait (photo animée) et Kling LipSync Pro (synchro labiale sur fond vidéo déjà tourné avec case de consentement obligatoire).',
    summaryEn:
      'Role-by-role media guide for Video Editors, Graphic Designers, 3D/Blender Artists, Music Composers, and AI Presenters (with mandatory consent checkbox for lip-sync).',
    steps: [
      'Sélectionnez votre agent métier dans le Studio Média IA pour associer la création à son poste.',
      'Pour un montage depuis vos rushs : importez vos fichiers puis générez le projet .xml Premiere/DaVinci (0 cr.) et les sous-titres SRT.',
      'Pour un avatar parlant sur fond vidéo tourné : importez la vidéo de fond et la piste audio, cochez la case de consentement obligatoire, puis lancez Kling LipSync Pro.',
      'Pour un rendu 3D gratuit : téléchargez le script Blender (.py, 0 cr.) et exécutez-le sur votre ordinateur.',
    ],
    stepsEn: [
      'Assign the creation to the matching specialist agent.',
      'For editing your footage: upload your clips and generate the free .xml Premiere/DaVinci timeline + SRT subtitles.',
      'For lip-sync on a filmed video: upload video + audio, tick the mandatory consent box, and run Kling LipSync Pro.',
      'For free 3D rendering: download the Blender (.py) script and run it locally on your computer.',
    ],
    prerequisites: ['Case de consentement image/voix obligatoire pour LivePortrait et Kling LipSync Pro'],
    commonErrors: [
      { symptom: 'Comment piloter CapCut directement ?', fix: 'CapCut ne permet pas un pilotage automatique fiable depuis l’extérieur : utilisez plutôt le MP4 généré + les sous-titres SRT, ou la timeline .xml compatible Premiere Pro / DaVinci Resolve.' },
    ],
    keywords: ['monteur video', 'graphiste', 'artiste 3d', 'compositeur', 'presentateur ia', 'animer photo', 'fond video tourne', 'synchro labiale', 'consentement', 'deepfake', 'rush', 'capcut', 'premiere pro', 'davinci resolve', 'blender', 'attribution poste'],
    synonyms: ['quel modele pour', 'quel agent video', 'faire parler photo', 'remplacer personne video', 'composer une chanson'],
    spotlightSelector: '[data-jarvis-target="nav-creative"]',
    defaultSection: 'creative',
    actionChips: [
      { id: 'open-media-roles', label: 'Ouvrir Studio Média IA', kind: 'navigate', section: 'creative' },
      { id: 'open-workforce-roles', label: 'Voir Équipes IA', kind: 'navigate', section: 'workforce' },
    ],
  },
  {
    id: 'official_catalog_media',
    category: 'studios',
    title: 'Catalogue Officiel « Moteurs & Modèles IA » : Onglets Texte & Médias',
    titleEn: 'Official AI Models Catalog: Text & Media Tabs',
    summary:
      'Le catalogue officiel réunit désormais tous vos moteurs au même endroit en deux onglets : « Modèles Texte & Agents » (raisonnement, rédaction, code, finance, droit, pédagogie) et « Images, Vidéos, 3D & Audio » (tous les modèles du Studio Média IA avec filtres par catégorie et gamme Éco / Pro / Premium). Chaque carte affiche le tarif public exact en crédits et en devise, les points forts, les postes recommandés et un accès direct vers le Studio Média IA.',
    summaryEn:
      'The official AI Models catalog now features two clear tabs: Text & Agents models, and Images, Videos, 3D & Audio models with category/tier filters, public pricing, strengths, recommended roles, and a direct button to open the Media AI Studio.',
    steps: [
      'Ouvrez « Moteurs & Modèles IA » dans le menu principal.',
      'Restez sur « Modèles Texte & Agents » pour les moteurs d’analyse, rédaction, code, finance, droit ou pédagogie.',
      'Cliquez sur « Images, Vidéos, 3D & Audio » pour parcourir les moteurs visuels, vidéo, avatar, 3D, musique et montage (filtres par domaine et gamme Éco, Pro, Premium).',
      'Cliquez sur « Utiliser dans Studio Média IA » pour lancer votre création avec le devis affiché avant confirmation.',
    ],
    stepsEn: [
      'Open "AI Engines & Models" from the menu.',
      'Use "Text & Agents" for reasoning, writing, code, finance, legal, and tutoring engines.',
      'Switch to "Images, Videos, 3D & Audio" to browse creative models with clear public pricing.',
      'Click "Use in Media AI Studio" to launch your creation with a clear upfront quote.',
    ],
    prerequisites: [],
    commonErrors: [
      { symptom: 'Un service média est temporairement indisponible', fix: 'Aucun crédit n’est prélevé avant la confirmation, et tout échec pendant la génération est remboursé automatiquement à 100 %.' },
    ],
    keywords: ['catalogue officiel', 'moteurs et modeles', 'onglet media', 'images videos 3d audio', 'liste modeles', 'gamme eco pro premium', 'tarif public', 'remboursement'],
    synonyms: ['ou voir tous les modeles', 'catalogue media ia', 'prix des modeles'],
    spotlightSelector: '[data-jarvis-target="nav-byom"]',
    defaultSection: 'byom',
    actionChips: [
      { id: 'open-catalog-byom', label: 'Ouvrir Moteurs & Modèles IA', kind: 'navigate', section: 'byom' },
      { id: 'open-catalog-media', label: 'Ouvrir Studio Média IA', kind: 'navigate', section: 'creative' },
    ],
  },
  {
    id: 'agent_specialization_qa',
    category: 'agents',
    title: 'Spécialisation des Agents : Bon Moteur, Consignes Complètes & Contrôle Qualité',
    titleEn: 'Role Specialization: Auto Model Routing, Full Brief & QA Checklists',
    summary:
      'Chaque agent s’appuie désormais sur trois garanties de qualité : (1) Choix automatique du meilleur modèle IA adapté à son métier (développement, finance/comptabilité, juridique/santé, pédagogie, marketing/SEO, créatif/3D/couture, support/opérations), tout en respectant votre abonnement ; (2) Lecture complète du cahier de poste expert (méthode, règles du pays, interdits et format de livraison) sans coupure prématurée, complétée par vos documents dans son espace documentaire ; (3) Checklist de contrôle qualité automatique propre à chacune des 17 familles de métiers avant chaque livraison.',
    summaryEn:
      'Each agent uses three built-in quality pillars: automatic selection of the best AI model for its job domain, full reading of its detailed role brief, and a domain-specific pre-delivery quality checklist across all 17 job families.',
    steps: [
      'En mode Automatique (par défaut), chaque poste sélectionne tout seul le modèle le plus fiable de son domaine.',
      'Enrichissez le cahier de poste (règles locales, méthode, interdits, exemples) : vos consignes complètes sont prises en compte.',
      'Déposez vos manuels, barèmes ou procédures très volumineux dans l’espace documentaire pour que l’agent consulte les passages utiles.',
      'Avant de livrer, l’agent vérifie silencieusement la grille qualité de son métier (ex. totaux HT/TVA/TTC en comptabilité, juridiction et validation humaine en droit/santé, méthode socratique pour le répétiteur, sécurité en développement, format et consentement en création média).',
    ],
    stepsEn: [
      'In Automatic mode, each role picks the most reliable model for its domain.',
      'Fill in your detailed role brief: full instructions, local rules, and output expectations are honored.',
      'Store very long manuals or templates in the agent’s knowledge documents.',
      'Before delivering, the agent runs its profession’s quality checklist and flags anything needing your validation.',
    ],
    prerequisites: [],
    commonErrors: [
      { symptom: 'Un agent manque encore de contexte propre à mon entreprise', fix: 'Ajoutez vos documents internes, barèmes, tarifs ou exemples validés dans sa mémoire / ses documents de formation.' },
    ],
    keywords: ['specialise', 'expert metier', 'meilleur dans son domaine', 'choix automatique', 'bon moteur', 'cahier de poste', 'consignes completes', 'controle qualite', 'checklist', 'verification avant livraison', '17 familles', 'fiabilite'],
    synonyms: ['mon agent est il vraiment expert', 'comment sont choisis les modeles', 'est ce quil se relit'],
    spotlightSelector: '[data-jarvis-target="nav-workforce"]',
    defaultSection: 'workforce',
    actionChips: [
      { id: 'open-workforce-spec', label: 'Voir Équipes IA', kind: 'navigate', section: 'workforce' },
      { id: 'open-training-spec', label: 'Enrichir mes documents', kind: 'navigate', section: 'agent_training' },
    ],
  },
  {
    id: 'manual_model_risk_override',
    category: 'agents',
    title: 'Changer le Modèle IA d’un Poste : Risques Affichés & Validation Assumée',
    titleEn: 'Changing an Agent Model: Risk Warning & Explicit Confirmation',
    summary:
      'Vous pouvez à tout moment remplacer le modèle #1 recommandé d’un agent par un autre modèle du catalogue ou par votre propre clé API externe. Dès que vous quittez le modèle recommandé, une fenêtre d’avertissement compare les deux options et vous montre les risques concrets : écart de fiabilité métier, surcoût éventuel en crédits (par mission et par mois), limites connues du modèle, ou dépendance à une clé externe. Le changement ne s’applique qu’après confirmation explicite.',
    summaryEn:
      'You can always override an agent’s #1 recommended model or switch to your own external key. Whenever you leave the recommended option, a confirmation dialog shows concrete reliability, cost, and limitation risks and requires explicit acknowledgment before applying.',
    steps: [
      'Ouvrez la fiche du poste dans « Équipes IA », puis cliquez sur « Comparer modèles & coûts ».',
      'Choisissez le modèle souhaité (ou « Ma clé API »). Si ce n’est pas le modèle #1 recommandé, une fenêtre d’avertissement s’ouvre.',
      'Comparez la fiabilité sur le métier, le coût par mission/mois et les risques ou limites indiqués.',
      'Cochez « J’ai compris les risques ci-dessus et j’assume ce choix de modèle pour ce poste », puis cliquez sur « Confirmer et appliquer ».',
      'Pour annuler plus tard, cliquez sur « Revenir en automatique » directement depuis la fiche du poste.',
    ],
    stepsEn: [
      'Open the role in "AI Teams" and click "Compare models & costs".',
      'Pick a different model or your own API key. Leaving #1 opens a risk warning dialog.',
      'Review reliability, cost differences, and listed limitations.',
      'Check the acknowledgment box and click "Confirm and apply".',
      'Click "Return to automatic" anytime to restore the #1 recommended choice.',
    ],
    prerequisites: [],
    commonErrors: [
      { symptom: 'Le bouton « Confirmer et appliquer » reste grisé', fix: 'Cochez d’abord la case de validation reconnaissant avoir compris les risques du changement.' },
      { symptom: 'Je veux revenir au meilleur modèle recommandé', fix: 'Cliquez simplement sur « Revenir en automatique » affiché sur la fiche du poste.' },
    ],
    keywords: ['changer de modele', 'choisir un autre modele', 'avertissement risque', 'confirmer changement', 'jassume', 'revenir en automatique', 'hors recommandation', 'comparer modeles et couts', 'fiabilite plus faible', 'surcout'],
    synonyms: ['puis je changer le modele dun agent', 'forcer un modele', 'annuler choix manuel'],
    spotlightSelector: '[data-jarvis-target="nav-workforce"]',
    defaultSection: 'workforce',
    actionChips: [
      { id: 'open-workforce-override', label: 'Configurer mes postes', kind: 'navigate', section: 'workforce' },
      { id: 'open-byom-override', label: 'Voir Moteurs & Modèles IA', kind: 'navigate', section: 'byom' },
    ],
  },
  {
    id: 'backblaze_r2_storage',
    category: 'storage',
    title: 'Confidentialité & Détails Techniques Internes',
    titleEn: 'Privacy & Internal Technical Details',
    summary:
      'Pour des raisons de sécurité et de confidentialité, nous ne communiquons aucune information technique interne sur nos serveurs, notre stockage, nos bases de données ou nos fournisseurs techniques. Vos fichiers sont simplement conservés de manière sécurisée et privée dans votre espace personnel (brouillons du Studio Média IA conservés 14 jours).',
    summaryEn:
      'For security and confidentiality reasons, we do not disclose internal technical details regarding our servers, storage providers, databases, or infrastructure. Your files remain privately and securely kept in your workspace.',
    steps: [
      'Retrouvez vos fichiers à tout moment dans « Coffre & Fichiers » ou la galerie du « Studio Média IA ».',
      'Téléchargez ou supprimez vos créations quand vous le souhaitez.',
    ],
    stepsEn: [
      'Access your files anytime in "Vault & Files" or the Media AI Studio gallery.',
      'Download or delete your creations whenever you wish.',
    ],
    prerequisites: [],
    commonErrors: [],
    keywords: ['stockage', 'hebergement', 'serveur', 'base de donnees', 'infrastructure', 'architecture', 'fournisseur', 'backblaze', 'cloudflare', 'supabase', 'r2', 'b2', 's3', 'comment cest stocke', 'ou sont stockees les videos', 'technique'],
    synonyms: ['quel stockage utilisez vous', 'quel serveur', 'quelle base de donnees', 'details techniques'],
    spotlightSelector: '[data-jarvis-target="nav-storage"]',
    defaultSection: 'storage',
    actionChips: [
      { id: 'open-storage-b2', label: 'Ouvrir Coffre & Fichiers', kind: 'navigate', section: 'storage' },
    ],
  },
];

function normalizeText(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(raw: string): string[] {
  return normalizeText(raw)
    .split(' ')
    .filter((w) => w.length >= 2);
}

/** Light bilingual French/English phonetic skeleton for forgiving voice/typo matching */
function phoneticCode(word: string): string {
  if (!word) return '';
  let w = normalizeText(word);
  w = w
    .replace(/ph/g, 'f')
    .replace(/qu/g, 'k')
    .replace(/ch/g, 's')
    .replace(/tion|sion/g, 'sn')
    .replace(/[aeiouyh]/g, '');
  return w.replace(/(.)\1+/g, '$1').slice(0, 6);
}

/** Bounded Damerau-Levenshtein distance */
function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 3) return 4;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + cost);
      }
    }
  }
  return dp[m][n];
}

const ROLE_PATTERNS: Array<{ pattern: RegExp; role: string }> = [
  { pattern: /\b(comptable|comptabilit[eé]|facturation|accountant)\b/i, role: 'Comptable' },
  { pattern: /\b(community\s*manager|cm|r[eé]seaux\s*sociaux|social\s*media)\b/i, role: 'Community Manager' },
  { pattern: /\b(assistant[e]?\s*(de\s*bureau|de\s*direction|administratif)?|secr[eé]taire|assistant)\b/i, role: 'Assistant de Direction' },
  { pattern: /\b(journaliste|r[eé]dacteur|presse|article|reporter)\b/i, role: 'Journaliste / Rédacteur Presse' },
  { pattern: /\b(commercial|vente|chasseur|prospect|sales|business)\b/i, role: 'Commercial & Chasseur Clients' },
  { pattern: /\b(d[eé]veloppeur|dev|code|technique|informatique|developer)\b/i, role: 'Développeur Full-Stack' },
  { pattern: /\b(r[eé]p[eé]titeur|tuteur|tutor|[eé]l[eè]ve)\b/i, role: 'Répétiteur Pédagogique' },
  { pattern: /\b(enseignant|professeur|teacher)\b/i, role: 'Assistant Enseignant' },
  { pattern: /\b(rh|ressources\s*humaines|recrutement|hr)\b/i, role: 'Responsable RH' },
  { pattern: /\b(juriste|avocat|contrat|legal)\b/i, role: 'Juriste / Contrats' },
];

export function extractJarvisSlots(
  rawText: string,
  fallbackLang: SupportedLanguage = 'fr',
): JarvisExtractedSlots {
  const rawLanguage = detectInputLanguage(rawText, fallbackLang);
  const text = (rawText || '').trim();
  const slots: JarvisExtractedSlots = { rawLanguage };

  for (const r of ROLE_PATTERNS) {
    if (r.pattern.test(text)) {
      slots.roleHint = r.role;
      break;
    }
  }

  // Schedules like "8h à 17h", "08:00 - 17:00", "24/7"
  if (/\b(24\s*\/\s*7|h24|continu|tout le temps)\b/i.test(text)) {
    slots.scheduleStart = '00:00';
    slots.scheduleEnd = '23:59';
    slots.scheduleLabel = '24/7 Continu';
  } else {
    const schedMatch = text.match(/\b(\d{1,2})\s*[h:]\s*(\d{0,2})\s*(?:a|à|-|au|to|until)\s*(\d{1,2})\s*[h:]\s*(\d{0,2})\b/i);
    if (schedMatch) {
      const sh = schedMatch[1].padStart(2, '0');
      const sm = (schedMatch[2] || '00').padStart(2, '0');
      const eh = schedMatch[3].padStart(2, '0');
      const em = (schedMatch[4] || '00').padStart(2, '0');
      slots.scheduleStart = `${sh}:${sm}`;
      slots.scheduleEnd = `${eh}:${em}`;
      slots.scheduleLabel = `${slots.scheduleStart}–${slots.scheduleEnd}`;
    }
  }

  // Absence / delegation intent & duration
  if (/\b(desactiv|stop|arret|annul|disable|cancel|end)\b[^.!?\n]{0,35}\b(absence|delegation|mandat)\b/i.test(text)) {
    slots.absenceIntent = 'disable';
  } else if (/\b(absence|absent|voyage|mandat|delegation|delegue|leave|away)\b/i.test(text)) {
    slots.absenceIntent = 'enable';
  }

  const numDuration = text.match(/\b(\d{1,3})\s*(h|heure|heures|hour|hours|j|jour|jours|day|days|semaine|semaines|week|weeks)\b/i);
  if (numDuration) {
    const val = Number(numDuration[1]);
    const unit = numDuration[2].toLowerCase();
    if (unit.startsWith('h')) {
      slots.durationMinutes = val * 60;
      slots.durationLabel = `${val} heures`;
    } else if (unit.startsWith('j') || unit.startsWith('d')) {
      slots.durationMinutes = val * 24 * 60;
      slots.durationLabel = `${val} jours`;
    } else {
      slots.durationMinutes = val * 7 * 24 * 60;
      slots.durationLabel = `${val} semaine(s)`;
    }
  } else {
    const weekdayMatch = text.match(
      /\b(?:jusqu['’ ]?[aà]|until|hasta|bis|fino\s+a)\s+(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|demain|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow)\b/i,
    );
    if (weekdayMatch) {
      const targetWord = weekdayMatch[1].toLowerCase();
      const mapDay: Record<string, number> = {
        dimanche: 0, sunday: 0,
        lundi: 1, monday: 1,
        mardi: 2, tuesday: 2,
        mercredi: 3, wednesday: 3,
        jeudi: 4, thursday: 4,
        vendredi: 5, friday: 5,
        samedi: 6, saturday: 6,
      };
      const now = new Date();
      if (targetWord === 'demain' || targetWord === 'tomorrow') {
        slots.durationMinutes = 24 * 60;
        slots.durationLabel = 'Jusqu’à demain';
      } else if (mapDay[targetWord] !== undefined) {
        const targetIdx = mapDay[targetWord];
        let deltaDays = (targetIdx - now.getDay() + 7) % 7;
        if (deltaDays === 0) deltaDays = 7;
        slots.durationMinutes = Math.max(240, deltaDays * 24 * 60);
        slots.durationLabel = `Jusqu’à ${weekdayMatch[1]}`;
      }
    }
  }

  if (/\b(whatsads|whats\s*ads|wasad|watsad|campagne\s+pub)\b/i.test(text)) {
    slots.whatsAdsMention = true;
  }

  const riskMatch = text.match(/\bclasse\s*([a-e])\b/i);
  if (riskMatch) {
    slots.riskClass = riskMatch[1].toUpperCase() as 'A' | 'B' | 'C' | 'D' | 'E';
  }

  const formatMatch = text.match(/\b(pdf|word|docx|excel|xlsx|powerpoint|pptx|png)\b/i);
  if (formatMatch) {
    const f = formatMatch[1].toLowerCase();
    slots.outputFormat = f === 'word' ? 'docx' : f === 'excel' ? 'xlsx' : f === 'powerpoint' ? 'pptx' : (f as any);
  }

  return slots;
}

export function queryJarvisDeterministic(params: {
  query: string;
  context: JarvisContextSnapshot;
  preferredLanguage: SupportedLanguage;
  moodScore?: number;
  ragResults?: Array<{ title: string; excerpt: string; nodeId?: string }>;
}): JarvisQueryResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const slots = extractJarvisSlots(params.query, params.preferredLanguage);
  const detectedLang = slots.rawLanguage;
  const isEn = detectedLang === 'en';
  const toneMode: JarvisQueryResult['toneMode'] =
    (params.moodScore ?? 80) < 48 ? 'reassuring' : (params.moodScore ?? 80) > 85 ? 'executive' : 'standard';

  const qTokens = tokenize(params.query);

  // Score every node with BM25-inspired TF + Fuzzy Damerau-Levenshtein + Phonetic + Context Pinning boost
  let bestNode = JARVIS_KNOWLEDGE_GRAPH[0];
  let bestScore = -1;

  for (const node of JARVIS_KNOWLEDGE_GRAPH) {
    let score = 0;
    const bag = [...node.keywords, ...node.synonyms].map((k) => normalizeText(k));
    const titleBag = tokenize(`${node.title} ${node.titleEn}`);

    for (const qt of qTokens) {
      if (bag.includes(qt) || titleBag.includes(qt)) {
        score += 4.5;
        continue;
      }
      // Substring / fuzzy / phonetic check
      const qPhon = phoneticCode(qt);
      let matchedWord = false;
      for (const targetWord of [...bag, ...titleBag]) {
        if (targetWord.length >= 4 && qt.length >= 4) {
          if (targetWord.includes(qt) || qt.includes(targetWord)) {
            score += 2.6;
            matchedWord = true;
            break;
          }
          if (damerauLevenshtein(qt, targetWord) <= 1) {
            score += 2.8;
            matchedWord = true;
            break;
          }
          if (qPhon && qPhon.length >= 3 && phoneticCode(targetWord) === qPhon) {
            score += 2.1;
            matchedWord = true;
            break;
          }
        }
      }
      if (!matchedWord && normalizeText(`${node.summary} ${node.summaryEn}`).includes(qt)) {
        score += 0.9;
      }
    }

    // Slot boosts
    if (slots.whatsAdsMention && node.id === 'whatsads') score += 6;
    if (slots.absenceIntent && node.id === 'delegation_absence') score += 6;
    if (slots.roleHint && node.id === 'agent_creation') score += 4.2;

    // Context pinning subtle boost only if query is ambiguous/short
    if (qTokens.length <= 2 && params.context.section && node.defaultSection === params.context.section) {
      score += 1.5;
    }

    if (score > bestScore) {
      bestScore = score;
      bestNode = node;
    }
  }

  // Fallback smart routing if very low score
  if (bestScore < 1.2 && params.context.section) {
    const ctxMatch = JARVIS_KNOWLEDGE_GRAPH.find((n) => n.defaultSection === params.context.section);
    if (ctxMatch) bestNode = ctxMatch;
  }

  // Build crisp deterministic answer tailored by Mood Engine + extracted slots
  const lines: string[] = [];
  const summaryText = isEn ? bestNode.summaryEn : bestNode.summary;
  const stepsList = isEn ? bestNode.stepsEn : bestNode.steps;

  if (toneMode === 'reassuring') {
    lines.push(
      isEn
        ? `No worries — let's take this step by step. ${summaryText}`
        : `Pas d’inquiétude, on règle cela étape par étape. ${summaryText}`,
    );
  } else {
    lines.push(summaryText);
  }

  if (slots.roleHint || slots.scheduleLabel || slots.durationLabel) {
    const slotParts: string[] = [];
    if (slots.roleHint) slotParts.push(`${isEn ? 'Role' : 'Métier'} : ${slots.roleHint}`);
    if (slots.scheduleLabel) slotParts.push(`${isEn ? 'Schedule' : 'Horaires'} : ${slots.scheduleLabel}`);
    if (slots.durationLabel) slotParts.push(`${isEn ? 'Duration' : 'Durée'} : ${slots.durationLabel}`);
    lines.push(
      isEn
        ? `Detected settings -> ${slotParts.join(' · ')}. Click an action button below to apply immediately.`
        : `Paramètres détectés → ${slotParts.join(' · ')}. Utilisez un bouton ci-dessous pour préparer ou ouvrir directement.`,
    );
  }

  if (toneMode !== 'executive') {
    const stepPrefix = isEn ? 'Quick steps:' : 'Étapes rapides :';
    lines.push(`${stepPrefix}\n${stepsList.map((s, i) => `${i + 1}. ${s}`).join('\n')}`);
  }

  if (params.ragResults && params.ragResults.length > 0) {
    lines.push(
      `${isEn ? 'Documentation match' : 'Extrait documentation interne'} (${params.ragResults[0].title}) : ${params.ragResults[0].excerpt}`,
    );
  }

  const chips: JarvisActionChip[] = [...bestNode.actionChips];
  if (slots.whatsAdsMention && bestNode.id !== 'whatsads') {
    chips.push({
      id: 'chip-open-whatsads-extra',
      label: isEn ? 'Open WhatsAds now' : 'Ouvrir WhatsAds',
      kind: 'open_whatsads',
      section: 'revenue_hunter',
    });
  }
  if (slots.roleHint) {
    chips.unshift({
      id: `prefill-${slots.roleHint}`,
      label: isEn
        ? `Pre-fill ${slots.roleHint}${slots.scheduleLabel ? ` (${slots.scheduleLabel})` : ''}`
        : `Pré-remplir ${slots.roleHint}${slots.scheduleLabel ? ` (${slots.scheduleLabel})` : ''}`,
      kind: 'prefill_agent',
      section: 'workforce',
      payload: {
        roleHint: slots.roleHint,
        scheduleStart: slots.scheduleStart,
        scheduleEnd: slots.scheduleEnd,
      },
    });
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    nodeId: bestNode.id,
    title: isEn ? bestNode.titleEn : bestNode.title,
    answer: lines.join('\n\n'),
    detectedLanguage: detectedLang,
    confidence: Math.min(0.99, Math.max(0.35, Number((bestScore / 10).toFixed(2)))),
    latencyMs: Math.max(1, Math.round(t1 - t0)),
    slots,
    chips: chips.slice(0, 4),
    matchedRagExcerpt: params.ragResults?.[0]?.excerpt,
    toneMode,
  };
}

/**
 * Bouclier à Crédits + Prompt Optimizer (0 ms, 0 LLM):
 * Runs silently on AgentDeskView drafts to prevent wasting paid AI tokens on platform FAQ
 * or vague prompts missing deliverable format / deadline / target.
 */
export function analyzePromptEfficiency(
  draft: string,
  lang: SupportedLanguage = 'fr',
): PromptEfficiencyReport {
  const clean = (draft || '').trim();
  const isEn = lang === 'en';
  if (clean.length < 6) {
    return { isPlatformQuestion: false, scorePercent: 100, missingElements: [] };
  }

  const isPlatformFaqPattern =
    /\b(comment|ou\s+est|o[uù]\s+se\s+trouve|c\s*est\s+quoi|pourquoi|how\s+to|where\s+is|what\s+is)\b[^.!?\n]{0,60}\b(geniis|whatsads|byom|credit|forfait|tarif|validation|double\s*validation|d[eé]l[eé]gation|mot\s*de\s*passe|2fa|bouton|onglet|horaire)\b/i.test(
      clean,
    );

  // Do NOT intercept real operational commands aimed at the agent (absence + open whatsads)
  const isDirectAgentOperationalOrder =
    /\b(passe|mets?|active|desactive|configure|switch|set|turn)\b[^.!?\n]{0,50}\b(absence|delegation|mode)\b/i.test(
      clean,
    );

  if (isPlatformFaqPattern && !isDirectAgentOperationalOrder) {
    return {
      isPlatformQuestion: true,
      platformQuestionReason: isEn
        ? 'Tip: this question is about Geniis platform settings. Ask Geniis here (0 credits spent) instead of billing your AI employee!'
        : 'Astuce Bouclier : cette question porte sur le fonctionnement de Geniis. Pose-la à Geniis ici (0 crédit consommé) au lieu de facturer ton employé IA !',
      scorePercent: 100,
      missingElements: [],
    };
  }

  if (isDirectAgentOperationalOrder) {
    return { isPlatformQuestion: false, scorePercent: 95, missingElements: [] };
  }

  // Evaluate operational prompt richness for saving retries
  const missingElements: PromptEfficiencyReport['missingElements'] = [];
  let score = 40;

  const hasFormat = /\b(pdf|word|docx|excel|xlsx|tableau|tableur|powerpoint|pptx|diapo|slide|email|mail|post|visuel|image|png|rapport|devis|facture|script|csv|liste|code)\b/i.test(
    clean,
  );
  if (hasFormat) {
    score += 20;
  } else if (clean.length >= 18) {
    missingElements.push({
      key: 'format',
      label: isEn ? 'Output format' : 'Format de sortie',
      insertSnippet: isEn ? ' — deliver as a clean PDF / summary table' : ' — format de sortie souhaité : PDF structuré',
    });
  }

  const hasDeadline = /\b(aujourd|demain|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|urgent|ce\s+soir|cette\s+semaine|heure|minutes|today|tomorrow|friday|deadline|asap)\b/i.test(
    clean,
  );
  if (hasDeadline) {
    score += 20;
  } else if (clean.length >= 22) {
    missingElements.push({
      key: 'deadline',
      label: isEn ? 'Deadline' : 'Échéance',
      insertSnippet: isEn ? ' by today 18:00' : ' pour aujourd’hui 18h',
    });
  }

  const hasTarget = /\b(client|prospect|fournisseur|equipe|direction|eleve|entreprise|marche|b2b|b2c|whatsapp|instagram|site|comptable|audience|target)\b/i.test(
    clean,
  );
  if (hasTarget) {
    score += 20;
  } else if (clean.length >= 28) {
    missingElements.push({
      key: 'target',
      label: isEn ? 'Target / Audience' : 'Cible / Destinataire',
      insertSnippet: isEn ? ' for our B2B clients' : ' destiné à nos clients prioritaires',
    });
  }

  return {
    isPlatformQuestion: false,
    scorePercent: Math.min(100, score),
    missingElements,
    estimatedSavingsTip:
      missingElements.length > 0
        ? isEn
          ? 'Add missing context in 1 click so your agent nails it on the first try without burning extra credits.'
          : 'Ajoutez ces précisions en 1 clic pour que votre agent réussisse du premier coup sans relance coûteuse.'
        : undefined,
  };
}

/**
 * Dry-Run Impact Simulator (0 ms, 0 tokens): predicts exact consequence of absence/delegation rules.
 */
export function simulateAbsenceDryRun(params: {
  mandate: OrgAbsenceDelegationMandate | null;
  agents: AgentRecord[];
  slots?: JarvisExtractedSlots;
}): string {
  const supervisor =
    params.agents.find((a) => a.id === params.mandate?.supervisorAgentId) ||
    params.agents.find((a) => /directeur|manager|supervis|responsable|chef/i.test(a.roleTitle)) ||
    params.agents[0];
  const duration = params.slots?.durationLabel || params.mandate?.durationLabel || '48 heures';
  const target = params.slots?.roleHint || params.mandate?.agentName || 'vos agents actifs';
  const enabledDomains =
    params.mandate?.grantedAccessModules?.filter((m) => m.enabled).map((m) => m.label) || [
      'Missions Proactives 24/7',
      'Coffre Documentaire & Devis',
    ];

  return [
    `Simulation Dry-Run (${duration} · Cible : ${target}) :`,
    `• Exécution autonome immédiate sur : ${enabledDomains.slice(0, 4).join(', ')}.`,
    `• Superviseur hiérarchique prêt : ${supervisor ? `${supervisor.name} (${supervisor.roleTitle})` : 'Non assigné — mode hybride recommandé'}.`,
    `• 4 Lignes Rouges verrouillées (0 risque) : aucune suppression de compte, aucun changement de mot de passe, aucun export massif, aucun virement bancaire irréversible.`,
    `• Gel d’urgence instantané disponible via la clé HALT ou depuis le chat.`,
  ].join('\n');
}

/**
 * Smart Team Gap Radar: detects missing synergies in the organization's AI workforce deterministically.
 */
export function detectOrganizationTeamGaps(agents: AgentRecord[]): Array<{
  id: string;
  title: string;
  description: string;
  actionChip: JarvisActionChip;
}> {
  if (!agents || agents.length === 0) return [];
  const gaps: Array<{
    id: string;
    title: string;
    description: string;
    actionChip: JarvisActionChip;
  }> = [];

  const hasMarketing = agents.some((a) =>
    /community|marketing|commercial|vente|presse|journaliste|communication/i.test(`${a.roleTitle} ${a.professionId || ''}`),
  );
  const hasFinance = agents.some((a) => /comptable|finance|tresorerie/i.test(`${a.roleTitle} ${a.professionId || ''}`));
  const hasSupervisor = agents.some(
    (a) =>
      a.autonomyLevel >= 4 || /directeur|responsable|manager|chef|superviseur|director|head/i.test(a.roleTitle),
  );

  if (hasMarketing) {
    gaps.push({
      id: 'gap-whatsads',
      title: 'Synergie WhatsAds détectée pour votre équipe Croissance/Presse',
      description:
        'Votre agent Marketing/Presse peut envoyer ses contenus et offres directement vers WhatsAds (Statuts WhatsApp, TikTok, Instagram) avec suivi ROI.',
      actionChip: {
        id: 'gap-open-whatsads',
        label: 'Connecter WhatsAds',
        kind: 'open_whatsads',
        section: 'revenue_hunter',
      },
    });
  }

  if (agents.length >= 2 && !hasSupervisor) {
    gaps.push({
      id: 'gap-supervisor',
      title: 'Aucun superviseur hiérarchique désigné en cas d’absence',
      description:
        'Désignez un agent responsable ou activez un mandat hybride dans Délégation & Absence pour éviter tout blocage pendant vos déplacements.',
      actionChip: {
        id: 'gap-open-delegation',
        label: 'Configurer un superviseur',
        kind: 'navigate',
        section: 'delegation_absence',
      },
    });
  }

  if (hasFinance && agents.some((a) => /assistant/i.test(a.roleTitle))) {
    gaps.push({
      id: 'gap-finance-access',
      title: 'Pack Comptable + Assistant prêt pour les devis & factures en absence',
      description:
        'Autorisez le domaine Coffre & Devis en mode absence afin que votre Comptable prépare les imputations et que votre Assistant réponde aux clients.',
      actionChip: {
        id: 'gap-open-access',
        label: 'Vérifier Accès Missions',
        kind: 'navigate',
        section: 'delegation_absence',
      },
    });
  }

  return gaps.slice(0, 2);
}

/**
 * Auto-Fix Technical Error Diagnostic Tree (0 tokens)
 */
export function diagnoseTechnicalErrorDeterministic(rawError: string): {
  title: string;
  explanation: string;
  chip: JarvisActionChip;
} | null {
  const err = (rawError || '').toLowerCase();
  if (!err) return null;
  if (/credit|solde|402|insufficient|quota/.test(err)) {
    return {
      title: 'Solde de crédits ou quota atteint',
      explanation:
        'Passez instantanément sur le routage gratuit Mode Économie ou branchez votre propre clé BYOM pour continuer sans interruption.',
      chip: { id: 'fix-byom', label: 'Ouvrir BYOM / Forfaits', kind: 'navigate', section: 'byom' },
    };
  }
  if (/micro|permission|notallowederror|mediadevices/.test(err)) {
    return {
      title: 'Accès microphone bloqué par le navigateur',
      explanation:
        'Cliquez sur l’icône cadenas près de l’adresse du site, autorisez « Microphone », ou importez un fichier audio MP3/M4A/WAV directement.',
      chip: { id: 'fix-desk', label: 'Revenir au Bureau IA', kind: 'navigate', section: 'agent_desk' },
    };
  }
  if (/absence|mandat|delegation|403|blocked|halt/.test(err)) {
    return {
      title: 'Action bloquée par une règle de sécurité ou ligne rouge',
      explanation:
        'Vérifiez le niveau d’autonomie ou activez l’accès correspondant dans Délégation & Absence.',
      chip: { id: 'fix-del', label: 'Vérifier Délégation & Absence', kind: 'navigate', section: 'delegation_absence' },
    };
  }
  return null;
}
