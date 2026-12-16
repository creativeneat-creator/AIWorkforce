import React, { useState } from 'react';
import {
  Bot,
  Briefcase,
  Building2,
  Clock,
  ShieldCheck,
  UserCircle2,
} from 'lucide-react';
import type {
  AgentRecord,
  AgentSchedule,
  CreditWallet,
  MissionRecord,
  Organization,
  PermissionPolicy,
  ProfessionDefinition,
  SkillDefinition,
  SupportedLanguage,
  UiMode,
} from '../shared/types';
import type { NavSectionId } from '../lib/i18n';
import type { SupportedCurrency } from '../lib/localeCurrency';
import { AgentsView, ProfessionsView, type CatalogRecruitIntent } from './AgentAndProfessionViews';
import { CompanyAndRecruitmentView } from './CompanyAndRecruitmentView';
import { AvatarStudioView } from './AvatarStudioView';
import { PermissionsView, SchedulesView } from './PermissionsAndSchedules';

interface WorkforceStudioProps {
  uiMode: UiMode;
  language: SupportedLanguage;
  currency?: SupportedCurrency;
  organization?: Organization;
  wallet?: CreditWallet;
  organizationId: string;
  country: string;
  agents: AgentRecord[];
  professions: ProfessionDefinition[];
  skills: SkillDefinition[];
  schedules: AgentSchedule[];
  permissions: PermissionPolicy[];
  missions: MissionRecord[];
  departmentFilter?: string | null;
  isPlatformAdmin?: boolean;
  preselectedRecruitIntent?: CatalogRecruitIntent | null;
  onClearRecruitIntent?: () => void;
  onClearDepartmentFilter?: () => void;
  onRefreshWorkspace: () => Promise<void>;
  onNavigate: (section: NavSectionId) => void;
  onOpenAgentDesk?: (agentId?: string) => void;
}

type WorkforceTab = 'company' | 'agents' | 'professions' | 'avatars' | 'governance';

export const WorkforceStudioView: React.FC<WorkforceStudioProps> = ({
  uiMode,
  language,
  currency = 'EUR',
  organization,
  wallet,
  organizationId,
  country,
  agents,
  professions,
  skills,
  schedules,
  permissions,
  missions,
  departmentFilter = null,
  isPlatformAdmin = false,
  preselectedRecruitIntent = null,
  onClearRecruitIntent,
  onClearDepartmentFilter,
  onRefreshWorkspace,
  onNavigate,
  onOpenAgentDesk,
}) => {
  const [tab, setTab] = useState<WorkforceTab>('company');
  const [localRecruitIntent, setLocalRecruitIntent] = useState<CatalogRecruitIntent | null>(null);

  React.useEffect(() => {
    if (departmentFilter || preselectedRecruitIntent) setTab('company');
  }, [departmentFilter, preselectedRecruitIntent]);

  function handleLaunchProfessionWorkspace(professionId: string) {
    if (professionId === 'sys-prof-home-tutor') {
      onNavigate('tutor');
    } else if (professionId === 'sys-prof-teacher-assistant') {
      onNavigate('teacher');
    }
  }

  function handleRecruitFromCatalog(intent: CatalogRecruitIntent) {
    setLocalRecruitIntent(intent);
    setTab('company');
  }

  const effectiveRecruitIntent = preselectedRecruitIntent || localRecruitIntent;

  const tabs: { id: WorkforceTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'company', label: 'Entreprises, Postes & Recrutement', icon: Building2 },
    { id: 'agents', label: 'Agents, Avatars & Missions', icon: Bot },
    { id: 'professions', label: 'Métiers & Qualifications', icon: Briefcase },
    { id: 'avatars', label: 'Bibliothèque 540 Avatars', icon: UserCircle2 },
    { id: 'governance', label: 'Horaires & Permissions', icon: ShieldCheck },
  ];

  return (
    <div className="space-y-6 studio-enter">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-display font-semibold text-slate-900 dark:text-slate-100">
            {uiMode === 'simple'
              ? 'Studio Entreprises, Postes & Agents IA'
              : 'Workforce Hub · Entreprises, Postes 1:1, Métiers, Avatars & Droits'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Recrutez par catégorie d’entreprise ou créez un poste directement : chaque poste déploie 1 agent, son avatar, ses horaires et ses missions automatiques (Répétiteur avec explication pédagogique des cours, Assistant enseignant, Équipe de tournage et de production, BTP, Santé, Droit…).
          </p>
        </div>
      </div>

      {/* Unified Segmented Navigation */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                active
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'company' && (
        <CompanyAndRecruitmentView
          uiMode={uiMode}
          language={language}
          currency={currency}
          organization={organization}
          wallet={wallet}
          organizationId={organizationId}
          country={country}
          agents={agents}
          missions={missions}
          schedules={schedules}
          departmentFilter={departmentFilter}
          isPlatformAdmin={isPlatformAdmin}
          preselectedRecruitIntent={effectiveRecruitIntent}
          onClearRecruitIntent={() => {
            setLocalRecruitIntent(null);
            if (onClearRecruitIntent) onClearRecruitIntent();
          }}
          onClearDepartmentFilter={onClearDepartmentFilter}
          onRefreshWorkspace={onRefreshWorkspace}
          onNavigateToMissions={() => onNavigate('missions')}
          onNavigateToPayments={() => onNavigate('payments')}
        />
      )}

      {tab === 'agents' && (
        <AgentsView
          uiMode={uiMode}
          language={language}
          currency={currency}
          country={country}
          organizationId={organizationId}
          agents={agents}
          professions={professions}
          missions={missions}
          schedules={schedules}
          isPlatformAdmin={isPlatformAdmin}
          onRefresh={onRefreshWorkspace}
          onOpenAgentDesk={onOpenAgentDesk ? (id) => onOpenAgentDesk(id) : undefined}
        />
      )}

      {tab === 'professions' && (
        <ProfessionsView
          uiMode={uiMode}
          language={language}
          organizationId={organizationId}
          professions={professions}
          skills={skills}
          isPlatformAdmin={isPlatformAdmin}
          onRefresh={onRefreshWorkspace}
          onLaunchProfessionWorkspace={handleLaunchProfessionWorkspace}
          onRecruitFromCatalog={handleRecruitFromCatalog}
        />
      )}

      {tab === 'avatars' && (
        <AvatarStudioView
          uiMode={uiMode}
          organizationId={organizationId}
          agents={agents}
        />
      )}

      {tab === 'governance' && (
        <div className="space-y-10">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
            <Clock className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
            <span>
              La disponibilité professionnelle (horaires humains, pauses, fuseaux) est séparée du budget d’exécution machine et des règles d’accès A à E.
            </span>
          </div>
          <SchedulesView
            uiMode={uiMode}
            organizationId={organizationId}
            agents={agents}
            schedules={schedules}
            onRefresh={onRefreshWorkspace}
          />
          <PermissionsView
            uiMode={uiMode}
            language={language}
            organizationId={organizationId}
            agents={agents}
            permissions={permissions}
            onRefresh={onRefreshWorkspace}
          />
        </div>
      )}
    </div>
  );
};
