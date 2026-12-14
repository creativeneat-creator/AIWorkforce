import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  Clock,
  Cpu,
  Globe2,
  Laptop,
  Mail,
  MessagesSquare,
  Plus,
  Search,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  AgentRecord,
  AgentSchedule,
  PermissionPolicy,
  ProfessionDefinition,
  TeamMemberRecord,
  TeamMemberRole,
} from '../shared/types';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';

interface TeamAndAiWorkforceTabProps {
  organizationId: string;
  organizationName: string;
  agents?: AgentRecord[];
  professions?: ProfessionDefinition[];
  schedules?: AgentSchedule[];
  permissions?: PermissionPolicy[];
  onRefreshWorkspace?: () => Promise<void>;
  onNavigateToWorkforce?: () => void;
  onOpenAgentDesk?: (agentId: string) => void;
}

export const TeamAndAiWorkforceTab: React.FC<TeamAndAiWorkforceTabProps> = ({
  organizationId,
  organizationName,
  agents = [],
  professions = [],
  schedules = [],
  permissions = [],
  onRefreshWorkspace,
  onNavigateToWorkforce,
  onOpenAgentDesk,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'ai_workforce' | 'human_team'>('ai_workforce');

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

  useEffect(() => {
    loadMembers();
  }, [organizationId]);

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

  // Compute departments from AI agents
  const departmentsList = useMemo(() => {
    const set = new Set<string>();
    for (const a of agents) {
      if (a.department) set.add(a.department);
    }
    return Array.from(set).sort();
  }, [agents]);

  // Filtered AI agents
  const filteredAgents = useMemo(() => {
    return agents.filter((a) => {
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
  }, [agents, searchQuery, selectedDeptFilter]);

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
            <span>Personnel IA de l'Entreprise ({agents.length} agents)</span>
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
          {activeSubTab === 'ai_workforce' && onNavigateToWorkforce && (
            <button
              type="button"
              onClick={onNavigateToWorkforce}
              className="px-3.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Recruter / Configurer les postes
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
          SUB-TAB 1: PERSONNEL IA DE L'ENTREPRISE
         ======================================================== */}
      {activeSubTab === 'ai_workforce' && (
        <div className="space-y-6">
          {/* AI Workforce KPI Summary */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Agents Recrutés
              </div>
              <div className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
                {agents.length}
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

            <select
              value={selectedDeptFilter}
              onChange={(e) => setSelectedDeptFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium"
            >
              <option value="all">Tous les départements ({agents.length})</option>
              {departmentsList.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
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
                        <img
                          src={agent.avatarConfig?.imageUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=128&q=80'}
                          alt={agent.name}
                          className="w-14 h-14 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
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
                      {onOpenAgentDesk && (
                        <button
                          type="button"
                          onClick={() => onOpenAgentDesk(agent.id)}
                          className="w-full py-2 px-3 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/40 dark:hover:bg-sky-900/50 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <MessagesSquare className="w-3.5 h-3.5" />
                          Ouvrir Bureau & Chat IA
                        </button>
                      )}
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
                      src={member.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=128&q=80'}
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
