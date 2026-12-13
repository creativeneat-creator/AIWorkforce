import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Bot,
  Briefcase,
  Building2,
  CheckCircle2,
  Code2,
  FolderArchive,
  Globe2,
  GraduationCap,
  Palette,
  Play,
  Scale,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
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
  onNavigate: (section: NavSectionId) => void;
}

const CONCRETE_OBJECTIVES: {
  id: string;
  title: string;
  subtitle: string;
  metierTag: string;
  target: NavSectionId;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'tutor',
    title: 'Répétiteur scolaire adaptatif',
    subtitle: 'Accompagnement socratique, photo d’exercice, quiz, voix et contrôle parental.',
    metierTag: 'Métier Pédagogie',
    target: 'tutor',
    icon: GraduationCap,
  },
  {
    id: 'teacher',
    title: 'Assistant enseignant & correction',
    subtitle: 'Séquences de cours, correction de copies par lot, barème et bulletins PDF/XLSX.',
    metierTag: 'Métier Enseignement',
    target: 'teacher',
    icon: BookOpen,
  },
  {
    id: 'company',
    title: 'Créer une entreprise ou équipe IA',
    subtitle: 'Organigramme complet, création d’agents, qualifications, horaires et accès.',
    metierTag: 'Studio Agents & Équipes',
    target: 'workforce',
    icon: Building2,
  },
  {
    id: 'creative',
    title: 'Studio Créatif & Exports',
    subtitle: 'Visuels SVG, présentations PPTX, documents Word/PDF et synthèse audio WAV.',
    metierTag: 'Production Médias',
    target: 'creative',
    icon: Palette,
  },
  {
    id: 'seo',
    title: 'Audit SEO 32 points',
    subtitle: 'Analyse HTTP technique réelle, balises, sécurité et Schema.org JSON-LD.',
    metierTag: 'Référencement Web',
    target: 'seo_studio',
    icon: Globe2,
  },
  {
    id: 'dev',
    title: 'Atelier Développeur',
    subtitle: 'Correctifs structurés avec diff unifié, tests et restauration immédiate.',
    metierTag: 'Ingénierie Code',
    target: 'dev_studio',
    icon: Code2,
  },
  {
    id: 'regulated',
    title: 'Métier réglementé Santé / Droit',
    subtitle: 'Assistants administratifs et veille juridique sous validation humaine stricte.',
    metierTag: 'Garde-fous renforcés',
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
  onNavigate,
}) => {
  const [goalQuery, setGoalQuery] = useState('');
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);

  const pendingApprovals = missions.filter((m) => m.status === 'awaiting_approval');
  const activeAgents = agents.filter((a) => a.status === 'active').length;
  const activePolicies = permissions.filter((p) => !p.revokedAt).length;
  const totalCredits = wallet.purchasedCredits + wallet.monthlyIncludedCredits;

  function handleCustomGoalSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = goalQuery.toLowerCase();
    if (q.includes('répétiteur') || q.includes('repetiteur') || q.includes('élève') || q.includes('devoir')) {
      onNavigate('tutor');
    } else if (q.includes('enseignant') || q.includes('classe') || q.includes('copie') || q.includes('bulletin')) {
      onNavigate('teacher');
    } else if (q.includes('seo') || q.includes('référencement')) {
      onNavigate('seo_studio');
    } else if (q.includes('code') || q.includes('dev') || q.includes('patch')) {
      onNavigate('dev_studio');
    } else if (q.includes('créa') || q.includes('vidéo') || q.includes('image') || q.includes('pdf')) {
      onNavigate('creative');
    } else {
      onNavigate('workforce');
    }
  }

  return (
    <div className="space-y-8">
      {/* Live Operational Ticker Bar */}
      <div className="rounded-xl border border-sky-500/30 dark:border-sky-500/20 bg-gradient-to-r from-sky-500/10 via-indigo-500/10 to-emerald-500/10 p-3 sm:px-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
          </span>
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200 tracking-wide uppercase">
            Réseau d’IA Opérationnelle Actif
          </span>
          <span className="hidden md:inline text-slate-400 dark:text-slate-600">|</span>
          <span className="hidden md:inline text-xs text-slate-600 dark:text-slate-300 truncate max-w-lg">
            Supervision humaine en temps réel · Chiffrement de bout en bout · Zéro revente de données
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-300">
          <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/80 border border-sky-400/30">
            {organization.country} · {organization.currency}
          </span>
        </div>
      </div>

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              {organization.sector}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {organization.timezone}
            </span>
          </div>
          <h1 className="mt-1.5 text-2xl lg:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            {uiMode === 'simple'
              ? 'Tableau de bord de votre main-d’œuvre IA'
              : 'Console de pilotage · Organisation & Métiers'}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('workforce')}
            className="px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-sky-500/50 hover:shadow-md transition-all whitespace-nowrap"
          >
            Créer un agent & métier
          </button>
          <button
            type="button"
            onClick={() => onNavigate('missions')}
            className="px-4 py-2.5 text-xs sm:text-sm font-bold rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white shadow-md shadow-sky-500/25 hover:shadow-sky-500/40 hover:scale-105 active:scale-95 transition-all whitespace-nowrap inline-flex items-center gap-2"
          >
            <Play className="w-4 h-4 animate-pulse" />
            Lancer une mission
          </button>
        </div>
      </div>

      {agents.length === 0 && !onboardingDismissed && (
        <div className="p-5 rounded-2xl border border-sky-300/60 dark:border-sky-800/60 bg-gradient-to-r from-sky-50/90 to-indigo-50/70 dark:from-sky-950/40 dark:to-indigo-950/30 flex items-start justify-between gap-4 shadow-sm">
          <div className="space-y-1.5">
            <div className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-sky-500" />
              Bienvenue dans votre espace {organization.name}
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 max-w-2xl leading-relaxed">
              Choisissez ci-dessous l’atelier ou le métier que vous souhaitez activer (Répétiteur adaptatif, assistant enseignant, entreprise IA, studio créatif ou audit web). Vos collaborateurs IA sont prêts à être configurés et chaque mission critique restera soumise à votre accord.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOnboardingDismissed(true)}
            aria-label="Fermer l’aide de démarrage"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-sky-100 dark:hover:bg-sky-900/50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Concrete Objective & Métier Selector (User selects exact purpose on the Dashboard) */}
      <section className="p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white/90 dark:bg-slate-900/90 backdrop-blur shadow-sm space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-600 dark:text-sky-400 mb-1">
              <span>ESPACES MÉTIERS & ATELIERS SPÉCIALISÉS</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Que souhaitez-vous faire aujourd’hui ?
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Sélectionnez directement un métier ou un atelier opérationnel pour ouvrir son espace de travail.
            </p>
          </div>
          <form onSubmit={handleCustomGoalSubmit} className="flex gap-2 w-full lg:w-auto">
            <input
              type="text"
              value={goalQuery}
              onChange={(e) => setGoalQuery(e.target.value)}
              placeholder="Décrire votre besoin (ex. répétiteur maths, audit site, agence...)"
              className="flex-1 lg:w-72 px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            />
            <button
              type="submit"
              className="px-4 py-2 text-xs font-bold rounded-xl bg-slate-900 dark:bg-sky-600 text-white hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors whitespace-nowrap shadow-sm"
            >
              Ouvrir
            </button>
          </form>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {CONCRETE_OBJECTIVES.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.target)}
                className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 hover:border-sky-500 hover:shadow-[0_0_20px_rgba(14,165,233,0.18)] hover:bg-white dark:hover:bg-slate-900 text-left flex flex-col justify-between gap-4 transition-all duration-300 transform hover:-translate-y-1 group"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="p-2 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 group-hover:scale-110 transition-transform">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {item.metierTag}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                    {item.title}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.subtitle}
                  </p>
                </div>
                <div className="text-xs font-bold text-sky-600 dark:text-sky-400 inline-flex items-center gap-1.5 pt-2 border-t border-slate-200/60 dark:border-slate-800/60">
                  <span>Accéder à l’atelier</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Infrastructure readiness (clean user-facing wording) */}
      {readiness.persistenceMode === 'session_preview_unconfigured' && (
        <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-sm text-slate-800 dark:text-slate-200">
              <p className="font-medium">
                Mode session temporaire actif — la synchronisation cloud permanente attend l’activation administrateur
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                Les assistants travaillent en direct. L’enregistrement permanent et le coffre documentaire s’activeront dès que l’administrateur aura finalisé la liaison serveur.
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

      {/* 4 Primary KPI figures with High-Impact Glowing Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-500/50 hover:shadow-[0_0_20px_rgba(14,165,233,0.15)] transition-all transform hover:-translate-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            <span>Agents actifs</span>
            <Bot className="w-4 h-4 text-sky-500" />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between">
            <span className="text-3xl font-extrabold font-mono-tabular text-slate-900 dark:text-slate-100">
              {activeAgents} <span className="text-base font-normal text-slate-400">/ {agents.length}</span>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('workforce')}
              className="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
            >
              Gérer <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {professions.length} métiers mondiaux configurables
          </p>
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/50 hover:shadow-[0_0_20px_rgba(245,158,11,0.15)] transition-all transform hover:-translate-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            <span>Validations humaines</span>
            <ShieldCheck className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between">
            <span className="text-3xl font-extrabold font-mono-tabular text-slate-900 dark:text-slate-100">
              {pendingApprovals.length}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('missions')}
              className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline inline-flex items-center gap-1"
            >
              Examiner <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {missions.length} missions enregistrées
          </p>
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-500/50 hover:shadow-[0_0_20px_rgba(99,102,241,0.15)] transition-all transform hover:-translate-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            <span>Garde-fous actifs</span>
            <Scale className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between">
            <span className="text-3xl font-extrabold font-mono-tabular text-slate-900 dark:text-slate-100">
              {activePolicies}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('workforce')}
              className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
            >
              Gérer <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Matrice de risque A à E hermétique
          </p>
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-500/50 hover:shadow-[0_0_20px_rgba(16,185,129,0.15)] transition-all transform hover:-translate-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            <span>Crédits disponibles</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between">
            <span className="text-3xl font-extrabold font-mono-tabular text-slate-900 dark:text-slate-100">
              {totalCredits.toFixed(1)}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('storage')}
              className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
            >
              Coffre <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {assets.length} fichiers sécurisés · {wallet.purchasedCredits.toFixed(0)} permanents
          </p>
        </div>
      </div>

      {/* Real integration status table + quick workflow shortcuts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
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
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Mise en route rapide de votre équipe
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Déployez vos premiers agents sous contrôle humain en quatre étapes claires.
          </p>
          <div className="space-y-2 pt-2">
            {[
              { id: 'workforce' as NavSectionId, icon: Briefcase, title: '1. Créer ou choisir un métier et ses qualifications' },
              { id: 'workforce' as NavSectionId, icon: Bot, title: '2. Recruter un agent ou bâtir une entreprise IA' },
              { id: 'workforce' as NavSectionId, icon: ShieldCheck, title: '3. Définir ses accès et horaires de travail' },
              { id: 'storage' as NavSectionId, icon: FolderArchive, title: '4. Déposer vos PDF & médias dans le coffre chiffré' },
            ].map((step) => {
              const Icon = step.icon;
              return (
                <button
                  key={step.title}
                  type="button"
                  onClick={() => onNavigate(step.id)}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 text-left text-sm font-medium text-slate-800 dark:text-slate-200 transition-colors"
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
  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
          {uiMode === 'simple'
            ? 'Journal d’activité et suivi des crédits'
            : 'Salle de contrôle · Audit & Financial Ledger'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Traçabilité immuable des décisions humaines et IA, séparation stricte entre crédits achetés (sans expiration) et dotation mensuelle.
        </p>
      </div>

      {/* Wallet Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Crédits achetés (permanents)
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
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
          <div className="mt-2 text-2xl font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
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
          <div className="mt-2 text-2xl font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
            {auditLogs.length}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Journal horodaté par organisation
          </p>
        </div>
      </div>

      {/* Audit Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Journal de sécurité et d’exécution
          </h2>
        </div>
        {auditLogs.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Aucune action enregistrée pour le moment. Créez un agent ou exécutez une mission pour observer la traçabilité en direct.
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
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-mono-tabular text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString('fr-FR')}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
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
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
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
                  <tr key={item.id}>
                    <td className="py-2.5 px-4 font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                      {new Date(item.createdAt).toLocaleString('fr-FR')}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-400">
                      {item.resourceType}
                    </td>
                    <td className="py-2.5 px-4 text-slate-900 dark:text-slate-100">
                      {item.description}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono-tabular font-medium ${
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
