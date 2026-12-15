import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Bot,
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  Clapperboard,
  Clock,
  Code2,
  Download,
  FolderArchive,
  Globe2,
  GraduationCap,
  HardHat,
  Layers,
  MessagesSquare,
  Play,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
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
  Organization,
  PermissionPolicy,
  ProfessionDefinition,
  StorageAsset,
  UiMode,
} from '../shared/types';
import type { NavSectionId } from '../lib/i18n';
import { RISK_LABELS } from '../lib/i18n';
import { computeUnlockedRoleCapabilities } from '../shared/roleIntelligence';
import { apiFetch } from '../lib/supabaseClient';

interface OverviewProps {
  uiMode: UiMode;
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
}

const CONCRETE_OBJECTIVES: {
  id: string;
  title: string;
  subtitle: string;
  domainLabel: string;
  target: NavSectionId;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'company',
    title: 'Recruter pour mon entreprise',
    subtitle: 'BTP, Agence Comm, Studio, Santé, École : 1 poste = 1 agent avec missions automatiques et horaires.',
    domainLabel: 'Entreprises & Postes',
    target: 'workforce',
    icon: Building2,
  },
  {
    id: 'btp_quick',
    title: 'Créer un poste directement',
    subtitle: 'Sélection parmi 192+ métiers mondiaux, avatar éditable et démarrage immédiat sans modèle d’entreprise.',
    domainLabel: 'Création directe',
    target: 'workforce',
    icon: HardHat,
  },
  {
    id: 'tutor',
    title: 'Répétiteur scolaire adaptatif',
    subtitle: 'Explication pédagogique des cours, accompagnement socratique, photo d’exercice, quiz, voix et contrôle parental.',
    domainLabel: 'Pédagogie & Élèves',
    target: 'tutor',
    icon: GraduationCap,
  },
  {
    id: 'teacher',
    title: 'Assistant enseignant & correction',
    subtitle: 'Explication pédagogique des cours, fiches de séance, correction par lot, barème et bulletins PDF/XLSX.',
    domainLabel: 'Enseignement & Classes',
    target: 'teacher',
    icon: BookOpen,
  },
  {
    id: 'creative',
    title: 'Studio Créatif & Production',
    subtitle: 'Équipe de tournage et de production, storyboards vidéo, SVG, PPTX, Word/PDF et audio WAV.',
    domainLabel: 'Tournage & Médias',
    target: 'creative',
    icon: Clapperboard,
  },
  {
    id: 'seo',
    title: 'Audit SEO 32 points',
    subtitle: 'Analyse HTTP technique réelle, balises, sécurité et Schema.org JSON-LD.',
    domainLabel: 'Visibilité Web',
    target: 'seo_studio',
    icon: Globe2,
  },
  {
    id: 'dev',
    title: 'Atelier Développeur',
    subtitle: 'Correctifs structurés avec diff unifié, revue de risque et restauration immédiate.',
    domainLabel: 'Ingénierie Code',
    target: 'dev_studio',
    icon: Code2,
  },
  {
    id: 'regulated',
    title: 'Métiers réglementés encadrés',
    subtitle: 'Santé, Droit et Finance sous matrice de risque A à E et validation humaine stricte.',
    domainLabel: 'Conformité A→E',
    target: 'workforce',
    icon: Scale,
  },
];

export const OverviewView: React.FC<OverviewProps> = ({
  uiMode,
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
}) => {
  const [goalQuery, setGoalQuery] = useState('');
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const [perfList, setPerfList] = useState<AgentPerformanceSummary[]>([]);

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

  const pendingApprovals = missions.filter((m) => m.status === 'awaiting_approval');
  const activeAgents = agents.filter((a) => a.status === 'active').length;
  const activePolicies = permissions.filter((p) => !p.revokedAt).length;
  const totalCredits = wallet.purchasedCredits + wallet.monthlyIncludedCredits;

  function handleCustomGoalSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = goalQuery.toLowerCase();
    if (q.includes('répétiteur') || q.includes('repetiteur') || q.includes('élève') || q.includes('devoir')) {
      onNavigate(caps.canTutor ? 'tutor' : 'workforce');
    } else if (q.includes('enseignant') || q.includes('classe') || q.includes('copie') || q.includes('bulletin')) {
      onNavigate(caps.canTeacher ? 'teacher' : 'workforce');
    } else if (q.includes('seo') || q.includes('référencement')) {
      onNavigate(caps.canSeoStudio ? 'seo_studio' : 'workforce');
    } else if (q.includes('code') || q.includes('dev') || q.includes('patch')) {
      onNavigate(caps.canDevStudio ? 'dev_studio' : 'workforce');
    } else if (q.includes('créa') || q.includes('vidéo') || q.includes('tournage') || q.includes('image') || q.includes('pdf')) {
      onNavigate(caps.canCreative ? 'creative' : 'workforce');
    } else {
      onNavigate('workforce');
    }
  }

  const workflowStages = [
    {
      step: '01',
      title: 'Entreprise ou Poste',
      detail: 'Choisissez un secteur (BTP, Agence, Studio...) ou créez un poste directement.',
      done: agents.length > 0,
      target: 'workforce' as NavSectionId,
      icon: Building2,
    },
    {
      step: '02',
      title: 'Agent, Avatar & Horaires',
      detail: '1 poste = 1 agent avec avatar mondial et plage horaire configurée.',
      done: agents.length > 0,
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
    <div className="space-y-8 studio-enter">
      {/* Executive Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-700 dark:text-slate-300">{organization.name}</span>
            <span aria-hidden="true">·</span>
            <span>{organization.sector}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              {organization.country} / {organization.currency}
            </span>
            <span aria-hidden="true">·</span>
            <span>{organization.timezone}</span>
          </div>
          <h1 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            {uiMode === 'simple'
              ? 'Pilotage de votre organisation et équipes IA'
              : 'Console de pilotage · Capital Humain, Missions & Conformité'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Supervision humaine en direct : chaque poste créé déploie son agent, son avatar, ses objectifs KPI et ses missions automatiques.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => (onOpenAgentDesk ? onOpenAgentDesk() : onNavigate('agent_desk'))}
            className="px-4 py-2.5 text-xs sm:text-sm font-medium rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/40 transition-colors whitespace-nowrap inline-flex items-center gap-2"
          >
            <MessagesSquare className="w-4 h-4" />
            Bureau & Chat IA
          </button>
          <button
            type="button"
            onClick={() => onNavigate('workforce')}
            className="px-4 py-2.5 text-xs sm:text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap inline-flex items-center gap-2"
          >
            <BriefcaseBusiness className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            Recruter / Créer un poste
          </button>
          <button
            type="button"
            onClick={() => onNavigate('missions')}
            className="px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg bg-sky-700 hover:bg-sky-800 text-white transition-colors whitespace-nowrap inline-flex items-center gap-2"
          >
            <Play className="w-4 h-4" />
            Lancer une mission
          </button>
        </div>
      </div>

      {/* Onboarding Banner (clean hairline surface, zero pill/dot clutter) */}
      {agents.length === 0 && !onboardingDismissed && (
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

      {/* Guided 4-Step Operational Chain */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Chaîne logique de déploiement
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              De la création du poste jusqu’à la validation des livrables en 4 étapes continues.
            </p>
          </div>
          <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
            {activeAgents} actif(s) · {missions.length} mission(s) · {pendingApprovals.length} à approuver
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {workflowStages.map((stage) => {
            const Icon = stage.icon;
            return (
              <button
                key={stage.step}
                type="button"
                onClick={() => onNavigate(stage.target)}
                className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-sky-500 dark:hover:border-sky-500 text-left transition-colors group space-y-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono-tabular font-semibold text-sky-700 dark:text-sky-400">
                    Étape {stage.step}
                  </span>
                  {stage.done ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Icon className="w-4 h-4 text-slate-400 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors" />
                  )}
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {stage.title}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {stage.detail}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4 Primary KPI strip (strict tabular-nums, single-elevation cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Postes & agents actifs</span>
            <Bot className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
              {activeAgents}{' '}
              <span className="text-sm font-normal text-slate-400">/ {agents.length}</span>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('workforce')}
              className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
            >
              Gérer <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {professions.length} qualifications mondiales chargées
          </p>
        </div>

        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Validations humaines</span>
            <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
              {pendingApprovals.length}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('missions')}
              className="text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline inline-flex items-center gap-1"
            >
              Examiner <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            {missions.length} mission(s) au total
          </p>
        </div>

        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Garde-fous actifs</span>
            <Scale className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
              {activePolicies}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('workforce')}
              className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
            >
              Règles <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Matrice de risque A à E active
          </p>
        </div>

        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Crédits & coffre</span>
            <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
              {totalCredits.toFixed(1)}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
            >
              Recharger <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            {assets.length} fichier(s) · {wallet.purchasedCredits.toFixed(0)} permanents
          </p>
        </div>
      </div>

      {/* Active Squad Mosaic (Live 1:1 Position = Agent = Avatar + Missions) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Équipe active et missions assignées ({agents.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Vue instantanée de vos collaborateurs IA déployés, leur avatar et le nombre de missions liées.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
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
                const rows = agents.map((ag) => {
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
              className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> Exporter Évaluations RH
            </button>
            <button
              type="button"
              onClick={() => onNavigate('workforce')}
              className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
            >
              Ouvrir le studio d’équipe <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {agents.length === 0 ? (
          <div className="py-8 text-center space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Aucun poste ni agent actif dans cette organisation pour le moment.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('workforce')}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-sky-700 hover:bg-sky-800 text-white inline-flex items-center gap-2"
            >
              <Building2 className="w-4 h-4" />
              Recruter pour mon entreprise ou créer un poste
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {agents.slice(0, 6).map((ag) => {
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
                  className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 hover:border-sky-500 text-left flex items-start gap-3.5 transition-colors"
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

      {/* Specialized Studios & Objective Launcher */}
      <section className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Espaces métiers et ateliers spécialisés
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Sélectionnez directement un espace opérationnel ou décrivez votre besoin pour être redirigé.
            </p>
          </div>
          <form onSubmit={handleCustomGoalSubmit} className="flex gap-2 w-full lg:w-auto">
            <input
              type="text"
              value={goalQuery}
              onChange={(e) => setGoalQuery(e.target.value)}
              placeholder="Ex. : BTP, répétiteur maths, tournage vidéo, SEO..."
              className="flex-1 lg:w-72 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            />
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-sky-700 text-white hover:bg-slate-800 dark:hover:bg-sky-600 transition-colors whitespace-nowrap"
            >
              Ouvrir
            </button>
          </form>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {CONCRETE_OBJECTIVES.map((item) => {
            const Icon = item.icon;
            const unlocked = isTargetUnlocked(item.target);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(unlocked ? item.target : 'workforce')}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 hover:border-sky-500 hover:bg-white dark:hover:bg-slate-900 text-left flex flex-col justify-between gap-3 transition-colors group"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="p-2 rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-400">
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {item.domainLabel}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-sky-700 dark:group-hover:text-sky-400 transition-colors">
                    {item.title}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.subtitle}
                  </p>
                </div>
                <div className="text-xs font-medium text-sky-700 dark:text-sky-400 inline-flex items-center gap-1 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
                  <span>{unlocked ? 'Accéder' : 'Créer & activer ce poste'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </button>
            );
          })}
        </div>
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

      {/* Services Readiness + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Disponibilité de vos services de confiance
          </h2>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {[
              {
                name: 'Moteur d’intelligence opérationnelle',
                ready: readiness.geminiReady,
                okText: 'Opérationnel',
                offText: 'En attente d’activation',
              },
              {
                name: 'Portail d’identification sécurisé',
                ready: readiness.supabaseAuthReady,
                okText: 'Actif',
                offText: 'En attente d’activation',
              },
              {
                name: 'Espace de données isolé et chiffré',
                ready: readiness.supabaseDbReady,
                okText: 'Sauvegarde continue',
                offText: 'Session locale temporaire',
              },
              {
                name: 'Coffre-fort documentaire (Médias & PDF)',
                ready: readiness.r2StorageReady,
                okText: 'Coffre actif',
                offText: 'En attente d’activation',
              },
            ].map((svc) => (
              <div key={svc.name} className="py-3 flex items-center justify-between gap-4 text-sm">
                <span className="font-medium text-slate-800 dark:text-slate-200">{svc.name}</span>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                    svc.ready
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {svc.ready ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                  )}
                  {svc.ready ? svc.okText : svc.offText}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Accès directs
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Ouvrez rapidement les modules essentiels de gestion quotidienne.
          </p>
          <div className="space-y-2 pt-1">
            {[
              { id: 'agent_desk' as NavSectionId, icon: MessagesSquare, title: 'Bureau & Chat IA (1-à-1, Réunions & Suivi)' },
              { id: 'workforce' as NavSectionId, icon: Building2, title: 'Entreprises, Postes, Avatars & Horaires' },
              { id: 'missions' as NavSectionId, icon: Layers, title: 'Missions automatiques & validations humaines' },
              { id: 'creative' as NavSectionId, icon: Clapperboard, title: 'Équipe de tournage et de production' },
              { id: 'storage' as NavSectionId, icon: FolderArchive, title: 'Coffre-fort documentaire chiffré' },
            ].map((step) => {
              const Icon = step.icon;
              return (
                <button
                  key={step.title}
                  type="button"
                  onClick={() => onNavigate(step.id)}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 text-left text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 transition-colors"
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
                    <span className="truncate">{step.title}</span>
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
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
    <div className="space-y-8 studio-enter">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          {uiMode === 'simple'
            ? 'Journal d’activité et suivi des crédits'
            : 'Salle de contrôle · Audit immuable & Registre financier'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Traçabilité horodatée des décisions humaines et IA, avec séparation stricte entre crédits achetés permanents et dotation mensuelle.
        </p>
      </div>

      {/* Wallet Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Crédits achetés (permanents)
          </div>
          <div className="mt-2 text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
            {wallet.purchasedCredits.toFixed(2)}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            N’expirent jamais par défaut
          </p>
        </div>
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Crédits mensuels inclus
          </div>
          <div className="mt-2 text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
            {wallet.monthlyIncludedCredits.toFixed(2)}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Consommés en priorité avant le solde permanent
          </p>
        </div>
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Événements audités
          </div>
          <div className="mt-2 text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
            {auditLogs.length}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Journal horodaté par organisation
          </p>
        </div>
      </div>

      {/* Audit Table with Interactive Filter */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Journal de sécurité et d’exécution ({filteredLogs.length})
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrer action..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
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
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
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
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Aucune action correspondante. Créez un poste ou exécutez une mission pour observer la traçabilité en direct.
          </div>
        ) : (
          <div className="overflow-x-auto">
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
        )}
      </div>

      {/* Credit Ledger Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Registre détaillé des crédits
          </h2>
        </div>
        {ledger.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Aucune écriture de consommation ou d’achat enregistrée.
          </div>
        ) : (
          <div className="overflow-x-auto">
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
        )}
      </div>
    </div>
  );
};
