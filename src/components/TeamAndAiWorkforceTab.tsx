import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  Globe2,
  Laptop,
  Mail,
  MessagesSquare,
  Network,
  Plus,
  Search,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  AgentAssignment,
  AgentPerformanceSummary,
  AgentRecord,
  AgentSchedule,
  CreditWallet,
  JobPosition,
  MissionRecord,
  OrganizationQuotaStatus,
  PermissionPolicy,
  ProfessionDefinition,
  TeamMemberRecord,
  TeamMemberRole,
} from '../shared/types';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import { confirmAndRunAction } from '../lib/actionConfirmBus';

interface TeamAndAiWorkforceTabProps {
  organizationId: string;
  organizationName: string;
  agents?: AgentRecord[];
  professions?: ProfessionDefinition[];
  schedules?: AgentSchedule[];
  permissions?: PermissionPolicy[];
  missions?: MissionRecord[];
  wallet?: CreditWallet;
  isPlatformAdmin?: boolean;
  onRefreshWorkspace?: () => Promise<void>;
  onNavigateToWorkforce?: () => void;
  onOpenAgentDesk?: (agentId: string) => void;
}

export const TeamAndAiWorkforceTab: React.FC<TeamAndAiWorkforceTabProps> = ({
  organizationId,
  organizationName,
  agents = [],
  schedules = [],
  permissions = [],
  missions = [],
  onRefreshWorkspace,
  onNavigateToWorkforce,
  onOpenAgentDesk,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'ai_workforce' | 'human_team'>('ai_workforce');
  const [studioViewMode, setStudioViewMode] = useState<'cards' | 'org_tree'>('cards');
  const [phase2Positions, setPhase2Positions] = useState<JobPosition[]>([]);
  const [phase2Assignments, setPhase2Assignments] = useState<AgentAssignment[]>([]);
  const [quota, setQuota] = useState<OrganizationQuotaStatus | null>(null);

  // Human team members state
  const [members, setMembers] = useState<TeamMemberRecord[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<TeamMemberRole>('manager');
  const [inviteDept, setInviteDept] = useState('Général');
  const [inviteBusy, setInviteBusy] = useState(false);

  // Filters for AI workforce
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDeptFilter, setSelectedDeptFilter] = useState<string>('all');

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [perfMap, setPerfMap] = useState<Record<string, AgentPerformanceSummary>>({});
  const [monthlyAutoExport, setMonthlyAutoExport] = useState<boolean>(() => {
    try {
      return localStorage.getItem(`uaw_hr_auto_export_${organizationId}`) === '1';
    } catch {
      return false;
    }
  });
  const [monthlyExportDay, setMonthlyExportDay] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(`uaw_hr_auto_day_${organizationId}`) || '28');
      return saved >= 1 && saved <= 28 ? saved : 28;
    } catch {
      return 28;
    }
  });

  async function loadMembers() {
    setMembersLoading(true);
    try {
      const res = await apiFetch<{ members: TeamMemberRecord[] }>(
        `/api/organizations/${encodeURIComponent(organizationId)}/members`,
      );
      setMembers(res.members || []);
    } catch {
      // non blocking
    } finally {
      setMembersLoading(false);
    }
  }

  async function loadStudioState() {
    try {
      const stateRes = await apiFetch<{
        positions?: JobPosition[];
        assignments?: AgentAssignment[];
        quota?: OrganizationQuotaStatus;
      }>(`/api/phase2/state?organizationId=${encodeURIComponent(organizationId)}`);
      setPhase2Positions(stateRes.positions || []);
      setPhase2Assignments(stateRes.assignments || []);
      if (stateRes.quota) setQuota(stateRes.quota);
    } catch {
      // non blocking
    }
  }

  useEffect(() => {
    loadMembers();
    loadStudioState();
    apiFetch<{ performance?: AgentPerformanceSummary[] }>(
      `/api/phase711/state?organizationId=${encodeURIComponent(organizationId)}`,
    )
      .then((res) => {
        if (Array.isArray(res.performance)) {
          const map: Record<string, AgentPerformanceSummary> = {};
          for (const p of res.performance) map[p.agentId] = p;
          setPerfMap(map);
        }
      })
      .catch(() => {
        // non blocking
      });
  }, [organizationId, agents.length]);

  async function handleInviteMember(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteEmail.trim() || !inviteName.trim()) return;
    setInviteBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ members: TeamMemberRecord[]; message: string }>(
        `/api/organizations/${encodeURIComponent(organizationId)}/members`,
        {
          method: 'POST',
          body: JSON.stringify({
            email: inviteEmail.trim(),
            fullName: inviteName.trim(),
            role: inviteRole,
            department: inviteDept.trim(),
          }),
        },
      );
      setMembers(res.members || []);
      setNotice(res.message || 'Collaborateur invité avec succès.');
      setInviteEmail('');
      setInviteName('');
      setInviteModalOpen(false);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de l’invitation du collaborateur.');
    } finally {
      setInviteBusy(false);
    }
  }

  async function handleRemoveMember(memberId: string) {
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ members: TeamMemberRecord[]; message: string }>(
        `/api/organizations/${encodeURIComponent(organizationId)}/members/${encodeURIComponent(memberId)}`,
        { method: 'DELETE' },
      );
      setMembers(res.members || []);
      setNotice(res.message || 'Collaborateur retiré.');
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de retirer ce membre.');
    }
  }

  async function handleUpdateMemberRole(memberId: string, role: TeamMemberRole) {
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ members: TeamMemberRecord[]; message: string }>(
        `/api/organizations/${encodeURIComponent(organizationId)}/members/${encodeURIComponent(memberId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ role }),
        },
      );
      setMembers(res.members || []);
      setNotice(res.message || 'Rôle mis à jour.');
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de modifier le rôle.');
    }
  }

  async function handleToggleAgentStatus(agent: AgentRecord) {
    setError(null);
    setNotice(null);
    const nextStatus = agent.status === 'active' ? 'paused' : 'active';
    try {
      await apiFetch(`/api/agents/${encodeURIComponent(agent.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ organizationId, status: nextStatus }),
      });
      setNotice(
        `${agent.name} est maintenant ${nextStatus === 'active' ? 'actif' : 'en pause'}.`,
      );
      if (onRefreshWorkspace) {
        await onRefreshWorkspace();
      }
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de modifier le statut de cet agent.');
    }
  }

  async function handleDismissAgent(agent: AgentRecord) {
    setError(null);
    setNotice(null);
    await confirmAndRunAction(
      {
        title: `Licencier « ${agent.name} » (${agent.roleTitle})`,
        description:
          'Cet agent et son poste recruté seront supprimés de partout dans votre espace (organigramme, bureau IA, missions, horaires). Le poste reste disponible dans le catalogue.',
        confirmLabel: 'Licencier définitivement',
        tone: 'danger',
        successMessage: `${agent.name} a été licencié et retiré de tous les espaces.`,
      },
      async () => {
        try {
          await apiFetch(
            `/api/agents/${encodeURIComponent(agent.id)}?organizationId=${encodeURIComponent(organizationId)}`,
            { method: 'DELETE' },
          );
          setNotice(`${agent.name} a été licencié et supprimé de tous les espaces.`);
          await Promise.all([
            loadStudioState(),
            onRefreshWorkspace ? onRefreshWorkspace() : Promise.resolve(),
          ]);
        } catch (err: any) {
          setError(err?.message || 'Impossible de licencier cet agent.');
        }
      },
    );
  }

  const activeStudioAgents = useMemo(
    () => agents.filter((a) => a.status !== 'archived'),
    [agents],
  );

  // Compute departments from AI agents
  const departmentsList = useMemo(() => {
    const set = new Set<string>();
    for (const a of activeStudioAgents) {
      if (a.department) set.add(a.department);
    }
    return Array.from(set).sort();
  }, [activeStudioAgents]);

  // Filtered AI agents
  const filteredAgents = useMemo(() => {
    return activeStudioAgents.filter((a) => {
      if (selectedDeptFilter !== 'all' && a.department !== selectedDeptFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = a.name.toLowerCase().includes(q);
        const matchesTitle = (a.roleTitle || '').toLowerCase().includes(q);
        const matchesDept = (a.department || '').toLowerCase().includes(q);
        const matchesCountry = (a.roleProfile?.interventionCountry || '').toLowerCase().includes(q);
        if (!matchesName && !matchesTitle && !matchesDept && !matchesCountry) return false;
      }
      return true;
    });
  }, [activeStudioAgents, searchQuery, selectedDeptFilter]);

  function handleExportHrEvaluationsCsv() {
    const headers = [
      'Identifiant',
      'Nom Collaborateur IA',
      'Poste & Métier',
      'Département',
      'Niveau Autonomie',
      'Statut',
      'Horaires de Service',
      'Jours de Travail',
      'Tâches En Cours',
      'Tâches Terminées',
      'Taux de Réussite %',
      'Retard Cumulé (min)',
      'Score de Mérite /100',
      'Prime Annuelle Estimée (€)',
    ];

    const rows = filteredAgents.map((ag) => {
      const sched = schedules.find((s) => s.agentId === ag.id);
      const perf = perfMap[ag.id];
      const tasksActive = perf?.inProgressTasks ?? 0;
      const tasksCompleted = perf?.completedMissions ?? 0;
      const completionRate = perf?.completionRatePercent ?? 0;
      const delayMinutesTotal = perf?.totalDelayMinutes ?? 0;
      const meritScore = perf?.globalScore ?? 0;
      const rewardBonus =
        perf?.grantedRewardLabel ||
        (perf?.annualRewardTier === 'or'
          ? '500 € (Excellence Or)'
          : perf?.annualRewardTier === 'argent'
            ? '300 € (Tableau Argent)'
            : perf?.annualRewardTier === 'bronze'
              ? '150 € (Mention Bronze)'
              : '0 €');
      const workHours = sched ? `${sched.startTime} - ${sched.endTime}` : '09:00 - 18:00';
      const workDays = sched?.workDays?.length ? sched.workDays.join(', ') : 'Lun - Ven';

      return [
        ag.id,
        `"${ag.name.replace(/"/g, '""')}"`,
        `"${ag.roleTitle.replace(/"/g, '""')}"`,
        `"${ag.department.replace(/"/g, '""')}"`,
        `Niveau ${ag.autonomyLevel}`,
        ag.status,
        `"${workHours}"`,
        `"${workDays}"`,
        tasksActive,
        tasksCompleted,
        `${completionRate}%`,
        delayMinutesTotal,
        `${meritScore}/100`,
        `"${rewardBonus}"`,
      ];
    });

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `evaluations_rh_agents_${organizationName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setNotice(`Exportation RH réussie (${filteredAgents.length} collaborateurs IA exportés).`);
  }

  function handleToggleMonthlyAutoExport(nextEnabled: boolean, nextDay = monthlyExportDay) {
    setMonthlyAutoExport(nextEnabled);
    setMonthlyExportDay(nextDay);
    try {
      localStorage.setItem(`uaw_hr_auto_export_${organizationId}`, nextEnabled ? '1' : '0');
      localStorage.setItem(`uaw_hr_auto_day_${organizationId}`, String(nextDay));
    } catch {
      // ignore storage errors
    }
    setNotice(
      nextEnabled
        ? `Rapport RH mensuel automatique programmé le ${nextDay} de chaque mois pour ${organizationName}.`
        : 'Rapport RH mensuel automatique désactivé.',
    );
  }

  function handleExportMonthlyConsolidatedCsv() {
    const monthLabel = new Date().toLocaleDateString('fr-FR', { year: 'numeric', month: 'long' });
    const headers = [
      'Période',
      'Organisation',
      'Collaborateur IA',
      'Poste',
      'Département',
      'Heures de Service Cumulées',
      'Missions Terminées',
      'Taux Réussite %',
      'Retards (min)',
      'Blocages Crédit (Non pénalisés)',
      'Score Mensuel /100',
      'Palier Récompense',
    ];
    const rows = filteredAgents.map((ag) => {
      const perf = perfMap[ag.id];
      return [
        `"${monthLabel}"`,
        `"${organizationName.replace(/"/g, '""')}"`,
        `"${ag.name.replace(/"/g, '""')}"`,
        `"${ag.roleTitle.replace(/"/g, '""')}"`,
        `"${(ag.department || 'Général').replace(/"/g, '""')}"`,
        (perf?.serviceHoursLogged ?? 0).toFixed(1),
        perf?.completedMissions ?? 0,
        `${perf?.completionRatePercent ?? 0}%`,
        perf?.totalDelayMinutes ?? 0,
        perf?.creditBlockedCount ?? 0,
        `${perf?.globalScore ?? 0}/100`,
        `"${perf?.grantedRewardLabel || perf?.annualRewardTier || 'Standard'}"`,
      ];
    });
    const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rapport_mensuel_rh_${organizationName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${new Date().toISOString().slice(0, 7)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setNotice(`Rapport RH mensuel consolidé (${monthLabel}) téléchargé.`);
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} className="text-emerald-600 hover:underline">
            Fermer
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs font-semibold text-red-800 dark:text-red-300 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-red-600 hover:underline">
            Fermer
          </button>
        </div>
      )}

      {/* Top Switcher: Personnel IA vs Collaborateurs Humains */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-2 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-1.5 text-xs font-medium">
          <button
            type="button"
            onClick={() => setActiveSubTab('ai_workforce')}
            className={`px-4 py-2 rounded-lg transition-colors inline-flex items-center gap-2 ${
              activeSubTab === 'ai_workforce'
                ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 font-bold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <BriefcaseBusiness className="w-4 h-4 text-sky-600" />
            <span>Équipe IA active ({activeStudioAgents.length} poste{activeStudioAgents.length > 1 ? 's' : ''})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('human_team')}
            className={`px-4 py-2 rounded-lg transition-colors inline-flex items-center gap-2 ${
              activeSubTab === 'human_team'
                ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 font-bold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <Users className="w-4 h-4 text-indigo-600" />
            <span>Collaborateurs Humains ({members.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
          {activeSubTab === 'ai_workforce' && (
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs">
              <button
                type="button"
                onClick={() => setStudioViewMode('cards')}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                  studioViewMode === 'cards'
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Fiches Studio
              </button>
              <button
                type="button"
                onClick={() => setStudioViewMode('org_tree')}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors inline-flex items-center gap-1 ${
                  studioViewMode === 'org_tree'
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Network className="w-3.5 h-3.5" />
                Organigramme
              </button>
            </div>
          )}
          {activeSubTab === 'ai_workforce' && onNavigateToWorkforce && (
            <button
              type="button"
              onClick={onNavigateToWorkforce}
              className="px-3.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Recruter un poste
            </button>
          )}
          {activeSubTab === 'human_team' && (
            <button
              type="button"
              onClick={() => setInviteModalOpen(true)}
              className="px-3.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Inviter un collaborateur
            </button>
          )}
        </div>
      </div>

      {/* ========================================================
          SUB-TAB 1: STUDIO D'ÉQUIPE IA (1 POSTE = 1 AGENT)
         ======================================================== */}
      {activeSubTab === 'ai_workforce' && (
        <div className="space-y-6">
          {/* Synchronized 1:1 Quota & Roster Strip */}
          {quota && (
            <div className="p-4 rounded-xl border border-sky-200/80 dark:border-sky-900/60 bg-sky-50/60 dark:bg-sky-950/20 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Forfait {quota.planName}
                </span>
                <span className="px-2.5 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-800 font-mono-tabular font-bold text-sky-700 dark:text-sky-300">
                  {activeStudioAgents.length} / {quota.totalMaxAgents} poste(s) occupé(s)
                </span>
                <span className="text-slate-600 dark:text-slate-400">
                  · Synchronisation stricte 1 poste = 1 agent · {Math.max(0, quota.totalMaxAgents - activeStudioAgents.length)} place(s) disponible(s)
                </span>
              </div>
              <span className="text-[11px] font-mono-tabular text-emerald-700 dark:text-emerald-400 font-semibold">
                {phase2Positions.length} fiche(s) poste synchronisée(s)
              </span>
            </div>
          )}

          {/* AI Workforce KPI Summary */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Agents Recrutés
              </div>
              <div className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
                {activeStudioAgents.length}
              </div>
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                Opérationnels & déployés
              </p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Pôles / Départements
              </div>
              <div className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
                {departmentsList.length || 1}
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                {departmentsList.slice(0, 2).join(', ') || 'Général'}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Horaires d'Astreinte
              </div>
              <div className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
                {schedules.length > 0 ? `${schedules.length} planifiés` : '24h/7j'}
              </div>
              <p className="text-[11px] text-slate-500">Continuité opérationnelle</p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Gouvernance Risque
              </div>
              <div className="text-2xl font-bold font-mono-tabular text-emerald-600 dark:text-emerald-400">
                100%
              </div>
              <p className="text-[11px] text-slate-500">Validation humaine active</p>
            </div>
          </div>

          {/* Search & Department Filters */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher un agent par nom, poste, département ou pays..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedDeptFilter}
                onChange={(e) => setSelectedDeptFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium"
              >
                <option value="all">Tous les départements ({activeStudioAgents.length})</option>
                {departmentsList.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleExportHrEvaluationsCsv}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1.5 shrink-0 shadow-sm transition-colors"
                title="Exporter le tableau consolidé des évaluations de service et primes annuelles au format Excel/CSV"
              >
                <Download className="w-3.5 h-3.5" />
                Exporter Évaluations RH & Primes
              </button>

              <button
                type="button"
                onClick={handleExportMonthlyConsolidatedCsv}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 hover:bg-sky-100 inline-flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Rapport Mensuel (.csv)
              </button>
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex flex-wrap items-center justify-between gap-3 text-xs">
            <label className="inline-flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={monthlyAutoExport}
                onChange={(e) => handleToggleMonthlyAutoExport(e.target.checked)}
                className="rounded border-slate-300 text-sky-700"
              />
              <span>Export RH mensuel automatique (rappel & préparation consolidée)</span>
            </label>
            <div className="flex items-center gap-2">
              <span className="text-slate-500 dark:text-slate-400">Jour du mois :</span>
              <select
                value={monthlyExportDay}
                onChange={(e) => handleToggleMonthlyAutoExport(monthlyAutoExport, Number(e.target.value))}
                className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
              >
                {[1, 5, 10, 15, 20, 25, 28].map((d) => (
                  <option key={d} value={d}>
                    Le {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* AI Personnel Cards Grid */}
          {filteredAgents.length === 0 ? (
            <div className="p-12 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-3">
              <BriefcaseBusiness className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Aucun agent IA ne correspond à votre recherche.
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Rendez-vous dans la section « Entreprises, Postes & Agents » pour recruter vos premiers agents spécialisés.
              </p>
            </div>
          ) : studioViewMode === 'org_tree' ? (
            <div className="space-y-4">
              {Array.from(
                new Set(filteredAgents.map((a) => a.department || 'Opérations')),
              ).map((deptName) => {
                const deptAgents = filteredAgents.filter(
                  (a) => (a.department || 'Opérations') === deptName,
                );
                return (
                  <div
                    key={deptName}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {deptName}
                        </h3>
                      </div>
                      <span className="text-xs font-mono-tabular text-slate-500">
                        {deptAgents.length} poste(s) actif(s)
                      </span>
                    </div>
                    <div className="space-y-2.5 pl-3 border-l-2 border-sky-200 dark:border-sky-900">
                      {deptAgents.map((agent) => {
                        const assign = phase2Assignments.find(
                          (as) => as.agentId === agent.id && as.status === 'active',
                        );
                        const linkedPos = assign
                          ? phase2Positions.find((p) => p.id === assign.positionId)
                          : undefined;
                        const agentMissionsCount = missions.filter((m) => m.agentId === agent.id).length;
                        return (
                          <div
                            key={agent.id}
                            className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {agent.avatarConfig?.imageUrl ? (
                                <img
                                  src={agent.avatarConfig.imageUrl}
                                  alt={agent.name}
                                  className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                                />
                              ) : (
                                <div
                                  className="w-10 h-10 rounded-xl text-white flex items-center justify-center text-xs font-bold shrink-0"
                                  style={{ backgroundColor: agent.avatarConfig?.accentColor || '#0284C7' }}
                                >
                                  {agent.name.slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                                    {agent.name}
                                  </span>
                                  <span className="text-[11px] font-mono-tabular px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300">
                                    Niv. {linkedPos?.hierarchyTier ?? agent.autonomyLevel}
                                  </span>
                                  <span className="text-xs text-slate-500">
                                    {linkedPos?.title || agent.roleTitle} · {agentMissionsCount} mission(s)
                                  </span>
                                </div>
                                <p className="text-xs text-slate-600 dark:text-slate-400 truncate max-w-xl">
                                  {agent.missionSummary}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {onOpenAgentDesk && (
                                <button
                                  type="button"
                                  onClick={() => onOpenAgentDesk(agent.id)}
                                  className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                                >
                                  <MessagesSquare className="w-3.5 h-3.5" />
                                  Bureau IA
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDismissAgent(agent)}
                                className="px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold inline-flex items-center gap-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Licencier
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredAgents.map((agent) => {
                const assignedSchedule = schedules.find((s) => s.agentId === agent.id);
                const assignedPerm = permissions.find((p) => p.agentId === agent.id);
                return (
                  <div
                    key={agent.id}
                    className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 flex flex-col justify-between hover:border-slate-300 dark:hover:border-slate-700 transition-all shadow-xs"
                  >
                    <div className="space-y-3">
                      {/* Agent Header */}
                      <div className="flex items-start gap-3">
                        {agent.avatarConfig?.imageUrl ? (
                          <img
                            src={agent.avatarConfig.imageUrl}
                            alt={agent.name}
                            className="w-14 h-14 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                          />
                        ) : (
                          <div
                            className="w-14 h-14 rounded-xl text-white flex items-center justify-center font-display font-bold text-base shrink-0"
                            style={{ backgroundColor: agent.avatarConfig?.accentColor || '#0284C7' }}
                          >
                            {agent.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                                {agent.name}
                              </h4>
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  agent.status === 'active' ? 'bg-emerald-500' : 'bg-amber-500'
                                }`}
                                title={agent.status === 'active' ? 'Agent actif' : 'Agent en pause'}
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => handleToggleAgentStatus(agent)}
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors shrink-0 ${
                                agent.status === 'active'
                                  ? 'border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-200'
                                  : 'border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200'
                              }`}
                            >
                              {agent.status === 'active' ? 'Actif' : 'En pause'}
                            </button>
                          </div>
                          <div className="text-xs font-semibold text-sky-700 dark:text-sky-400 truncate mt-0.5">
                            {agent.roleTitle}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {agent.department || 'Opérations'} · Rang N+{agent.roleProfile?.specificContext?.hierarchyTier || agent.autonomyLevel || 1}
                          </div>
                        </div>
                      </div>

                      {/* Intervention Country & Legal context */}
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 space-y-1 text-[11px]">
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                          <span className="flex items-center gap-1">
                            <Globe2 className="w-3.5 h-3.5 text-sky-600" /> Pays & Lois :
                          </span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {agent.roleProfile?.interventionCountry || 'Contexte National'}
                          </span>
                        </div>
                        {agent.roleProfile?.specificContext?.educationClassGrade && (
                          <div className="flex items-center justify-between text-slate-500">
                            <span>Classe / Niveau :</span>
                            <span className="font-semibold text-slate-700 dark:text-slate-300">
                              {agent.roleProfile.specificContext.educationClassGrade}
                            </span>
                          </div>
                        )}
                        {agent.roleProfile?.specificContext?.accountingFramework && (
                          <div className="flex items-center justify-between text-slate-500">
                            <span>Système fiscal :</span>
                            <span className="font-semibold text-slate-700 dark:text-slate-300">
                              {agent.roleProfile.specificContext.accountingFramework}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Assigned AI Model */}
                      {agent.roleProfile?.aiModelPreference && (
                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5 font-mono-tabular">
                          <Cpu className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                          <span>Moteur IA :</span>
                          <span className="font-semibold text-slate-700 dark:text-slate-300 truncate">
                            {agent.roleProfile.aiModelPreference.catalogModelId || agent.roleProfile.aiModelPreference.byomConfigId || agent.roleProfile.aiModelPreference.mode}
                          </span>
                        </div>
                      )}

                      {/* Live Performance, Service Hours, Active Task & Delays */}
                      {(() => {
                        const perf = perfMap[agent.id];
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
                                  : 'En cours d’évaluation');
                        return (
                          <div className="p-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-1 text-[11px]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-600 dark:text-slate-400 inline-flex items-center gap-1">
                                <Clock className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                                Service :
                              </span>
                              <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                                {(perf?.serviceHoursLogged ?? 0).toFixed(1)}h ·{' '}
                                {perf?.scheduleSummary ||
                                  (assignedSchedule
                                    ? `${assignedSchedule.startTime}–${assignedSchedule.endTime}`
                                    : '09:00–18:00')}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-600 dark:text-slate-400 shrink-0">Tâche en cours :</span>
                              <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                                {perf?.activeTaskTitle || 'Disponible · Aucune en attente'}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tabular text-slate-500 dark:text-slate-400">
                              <span>
                                {perf?.completedMissions ?? 0} terminée(s) · {perf?.remainingUnfinishedTasks ?? 0} non terminée(s)
                              </span>
                              {perf && (perf.overdueTasksCount ?? 0) > 0 ? (
                                <span className="text-amber-700 dark:text-amber-400 font-semibold">
                                  {perf.overdueTasksCount} retard ({perf.totalDelayMinutes ?? 0} min)
                                </span>
                              ) : (
                                <span className="text-emerald-700 dark:text-emerald-400">0 retard</span>
                              )}
                            </div>
                            {perf && (perf.creditBlockedCount ?? 0) > 0 && (
                              <div className="text-slate-600 dark:text-slate-300">
                                {perf.creditBlockedCount} blocage(s) crédit épuisé · Agent non pénalisé
                              </div>
                            )}
                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-800">
                              <span className="font-mono-tabular font-semibold text-sky-700 dark:text-sky-400">
                                Score : {perf?.globalScore != null ? `${perf.globalScore}/100` : '—'}
                              </span>
                              <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400 truncate">
                                <Award className="w-3 h-3 shrink-0" />
                                {rewardText}
                              </span>
                            </div>
                          </div>
                        );
                      })()}

                      {/* Responsibilities snippet */}
                      {agent.agentOsMemory?.facts && agent.agentOsMemory.facts.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                            Attributions clés :
                          </div>
                          <ul className="text-[11px] text-slate-600 dark:text-slate-400 list-disc list-inside space-y-0.5 line-clamp-2">
                            {agent.agentOsMemory.facts.slice(0, 2).map((r: string, i: number) => (
                              <li key={i} className="truncate">{r}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {/* Footer Tags & Direct Desk Chat */}
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-slate-500">
                        <span>
                          Autonomie : N{agent.autonomyLevel || 2}
                          {assignedSchedule ? ` · ${assignedSchedule.startTime}-${assignedSchedule.endTime}` : ''}
                        </span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          Risque : {assignedPerm?.riskClass || agent.riskCeiling || 'B'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {onOpenAgentDesk && (
                          <button
                            type="button"
                            onClick={() => onOpenAgentDesk(agent.id)}
                            className="flex-1 py-2 px-3 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/40 dark:hover:bg-sky-900/50 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <MessagesSquare className="w-3.5 h-3.5" />
                            Bureau & Chat IA
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDismissAgent(agent)}
                          title="Licencier cet agent (supprime l'agent et son poste recruté de partout)"
                          className="py-2 px-2.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold inline-flex items-center gap-1 transition-colors shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Licencier
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================
          SUB-TAB 2: COLLABORATEURS HUMAINS DE L'ÉQUIPE
         ======================================================== */}
      {activeSubTab === 'human_team' && (
        <div className="space-y-6">
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-1">
            <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Shield className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              Gouvernance Multi-Collaborateurs & Espaces Partagés
            </div>
            <p>
              Les membres de votre équipe accèdent à l'espace avec des permissions adaptées. Les propriétaires et administrateurs peuvent recruter et modifier les postes, tandis que les managers pilotent les missions et valident les actions.
            </p>
          </div>

          {/* Members Table / List */}
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Collaborateurs enregistrés ({members.length})
              </h3>
              <button
                type="button"
                onClick={() => setInviteModalOpen(true)}
                className="px-3.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Ajouter un membre
              </button>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {members.map((member) => (
                <div
                  key={member.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={member.avatarUrl || '/src/assets/images/avatar_exec_classic_1797192275768.jpg'}
                      alt={member.fullName}
                      className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                    <div>
                      <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <span>{member.fullName}</span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                            member.role === 'owner'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                              : member.role === 'admin'
                              ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {member.role === 'owner'
                            ? 'Propriétaire'
                            : member.role === 'admin'
                            ? 'Administrateur'
                            : member.role === 'manager'
                            ? 'Manager'
                            : 'Observateur'}
                        </span>
                        <span
                          className={`text-[10px] font-medium px-1.5 py-0.2 rounded ${
                            member.status === 'active'
                              ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40'
                              : 'text-amber-600 bg-amber-50 dark:bg-amber-950/40'
                          }`}
                        >
                          {member.status === 'active' ? 'Actif' : 'Invitation envoyée'}
                        </span>
                      </div>
                      <div className="text-slate-500 font-mono-tabular mt-0.5">
                        {member.email} · {member.department || 'Général'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 self-end sm:self-center">
                    <span className="text-[11px] text-slate-400 font-mono-tabular hidden md:inline">
                      Ajouté le {new Date(member.invitedAt).toLocaleDateString('fr-FR')}
                    </span>

                    {member.role !== 'owner' && (
                      <>
                        <select
                          aria-label={`Rôle de ${member.fullName}`}
                          value={member.role}
                          onChange={(e) => handleUpdateMemberRole(member.id, e.target.value as TeamMemberRole)}
                          className="px-2 py-1 text-[11px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium"
                        >
                          <option value="admin">Administrateur</option>
                          <option value="manager">Manager</option>
                          <option value="viewer">Observateur</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(member.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                          title="Retirer ce collaborateur"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          INVITATION MODAL
         ======================================================== */}
      {inviteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                Inviter un collaborateur
              </h3>
              <button
                type="button"
                onClick={() => setInviteModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 text-sm p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleInviteMember} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Nom complet du collaborateur <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="Ex. : David Kouassi"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Adresse e-mail professionnelle <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="david.kouassi@entreprise.com"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    Rôle & Niveau d'accès
                  </label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as TeamMemberRole)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium"
                  >
                    <option value="manager">Manager d'équipe</option>
                    <option value="admin">Administrateur</option>
                    <option value="viewer">Observateur (Lecture seule)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    Pôle / Département
                  </label>
                  <input
                    type="text"
                    value={inviteDept}
                    onChange={(e) => setInviteDept(e.target.value)}
                    placeholder="Ex. : Finance / Dev / RH"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300 block">
                  Permissions du rôle {inviteRole} :
                </span>
                <p>
                  {inviteRole === 'admin'
                    ? 'Accès complet aux postes, recrutement des agents, configurations techniques et validation des missions.'
                    : inviteRole === 'manager'
                    ? 'Lancement de missions, contrôle de progression et validation des livrables pour son pôle.'
                    : 'Consultation du tableau de bord, des statistiques et des rapports de missions sans droit de modification.'}
                </p>
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setInviteModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={inviteBusy || !inviteName.trim() || !inviteEmail.trim()}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white"
                >
                  {inviteBusy ? 'Envoi...' : 'Envoyer l’invitation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
