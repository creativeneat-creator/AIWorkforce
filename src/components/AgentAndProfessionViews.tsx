import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Briefcase,
  Check,
  Loader2,
  Lock,
  MessagesSquare,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Target,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  AgentRecord,
  AgentRoleProfile,
  AgentSchedule,
  AgentStatus,
  AutonomyLevel,
  MissionRecord,
  ProfessionDefinition,
  RiskClass,
  SkillDefinition,
  SupportedLanguage,
  UiMode,
  WorkSchedulePreset,
} from '../shared/types';
import { AUTONOMY_LABELS, RISK_LABELS } from '../lib/i18n';
import type { SupportedCurrency } from '../lib/localeCurrency';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import { confirmAndRunAction } from '../lib/actionConfirmBus';
import { WORLD_DEPARTMENTS } from '../shared/worldWorkforceCatalog';
import { UNIFIED_JOB_POSITIONS as WORLD_JOB_POSITIONS } from '../shared/unifiedWorkforceCatalog';
import { DEFAULT_WORK_SCHEDULE } from '../shared/worldCompanyTemplates';
import { buildExpertSystemPrompt, extractAgentRoleProfile, getSuggestedPlatformGrants } from '../shared/roleIntelligence';
import { ModernDoubleRowRail } from './ModernDoubleRowRail';
import { RoleConfigFields } from './RoleConfigFields';
import { WorkScheduleEditor } from './WorkScheduleEditor';
import { trackSiteAction } from '../lib/siteTracker';

interface AgentsViewProps {
  uiMode: UiMode;
  language: SupportedLanguage;
  currency?: SupportedCurrency;
  country?: string;
  organizationId: string;
  agents: AgentRecord[];
  professions: ProfessionDefinition[];
  missions?: MissionRecord[];
  schedules?: AgentSchedule[];
  isPlatformAdmin?: boolean;
  onRefresh: () => Promise<void>;
  onOpenAgentDesk?: (agentId: string) => void;
}

export const AgentsView: React.FC<AgentsViewProps> = ({
  uiMode,
  language,
  currency = 'EUR',
  country = 'FR',
  organizationId,
  agents,
  professions,
  missions = [],
  schedules = [],
  onRefresh,
  onOpenAgentDesk,
}) => {
  const [builderMode, setBuilderMode] = useState<'assistant' | 'ai'>('assistant');
  const [prompt, setPrompt] = useState('');
  const [selectedProfessionId, setSelectedProfessionId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [dismissingId, setDismissingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [newFact, setNewFact] = useState('');

  // Zero-credit Assistant builder state (50+ roles per job + Shared RAG + context slots)
  const [manualName, setManualName] = useState('Professeur Alex');
  const [manualTitle, setManualTitle] = useState('Répétiteur avec explication pédagogique des cours');
  const [manualDept, setManualDept] = useState('Éducation & Pédagogie');
  const [manualMission, setManualMission] = useState(
    'Accompagner l’apprenant pas à pas selon le programme officiel et le niveau réel.',
  );
  const [manualRoleProfile, setManualRoleProfile] = useState<AgentRoleProfile>(() => ({
    interventionCountry: country || 'FR',
    specificContext: {},
    customNeeds: [],
    expertSystemPrompt: buildExpertSystemPrompt({
      title: 'Répétiteur avec explication pédagogique des cours',
      department: 'Éducation & Pédagogie',
      interventionCountry: country || 'FR',
    }),
    platformAccessGrants: getSuggestedPlatformGrants(
      'Répétiteur avec explication pédagogique des cours',
      'Éducation & Pédagogie',
    ),
  }));

  const [manualSchedule, setManualSchedule] = useState<WorkSchedulePreset>(() => ({
    ...DEFAULT_WORK_SCHEDULE,
  }));

  // Selected agent Role DNA, Schedule & RAG inline editor
  const [editingInspectorRole, setEditingInspectorRole] = useState(false);
  const [inspectorAgentName, setInspectorAgentName] = useState('');
  const [inspectorRoleProfile, setInspectorRoleProfile] = useState<AgentRoleProfile>({
    interventionCountry: country || 'FR',
    specificContext: {},
    customNeeds: [],
  });
  const [inspectorSchedule, setInspectorSchedule] = useState<WorkSchedulePreset>(() => ({
    ...DEFAULT_WORK_SCHEDULE,
  }));
  const [savingInspectorRole, setSavingInspectorRole] = useState(false);

  const visibleAgents = useMemo(() => agents.filter((a) => a.status !== 'archived'), [agents]);
  const selectedAgent =
    visibleAgents.find((a) => a.id === selectedAgentId) || visibleAgents[0] || null;
  const selectedAgentSchedule = useMemo(
    () => (selectedAgent ? schedules.find((s) => s.agentId === selectedAgent.id) : undefined),
    [schedules, selectedAgent?.id],
  );

  React.useEffect(() => {
    if (!selectedAgent) {
      setEditingInspectorRole(false);
      return;
    }
    setInspectorAgentName(selectedAgent.name || '');
    const existing = extractAgentRoleProfile(selectedAgent);
    setInspectorRoleProfile({
      ...existing,
      interventionCountry: existing.interventionCountry || country || 'FR',
      specificContext: existing.specificContext || {},
      customNeeds: existing.customNeeds || [],
      expertSystemPrompt:
        existing.expertSystemPrompt ||
        buildExpertSystemPrompt({
          title: selectedAgent.roleTitle,
          department: selectedAgent.department,
          interventionCountry: existing.interventionCountry || country || 'FR',
        }),
    });
    const foundSched = schedules.find((s) => s.agentId === selectedAgent.id);
    setInspectorSchedule(
      foundSched
        ? {
            timezone: foundSched.timezone || 'Europe/Paris',
            workDays:
              Array.isArray(foundSched.workDays) && foundSched.workDays.length > 0
                ? foundSched.workDays
                : ['mon', 'tue', 'wed', 'thu', 'fri'],
            startTime: foundSched.startTime || '08:30',
            endTime: foundSched.endTime || '17:30',
            breakStart: foundSched.breakWindows?.[0]?.start || '12:30',
            breakEnd: foundSched.breakWindows?.[0]?.end || '13:30',
            availabilityMode: foundSched.availabilityMode || 'business_hours',
          }
        : { ...DEFAULT_WORK_SCHEDULE },
    );
  }, [selectedAgent?.id, country, schedules]);

  function applyWorldPositionPreset(posTitle: string) {
    const found = WORLD_JOB_POSITIONS.find((p) => p.title === posTitle);
    const nextTitle = found?.title || posTitle;
    const nextDept = found?.department || manualDept || 'Opérations';
    setManualTitle(nextTitle);
    setManualDept(nextDept);
    setManualRoleProfile((prev) => ({
      ...prev,
      selectedBlueprintId: undefined,
      selectedBlueprintTitle: undefined,
      expertSystemPrompt: buildExpertSystemPrompt({
        title: nextTitle,
        department: nextDept,
        responsibilities: found?.responsibilities,
        interventionCountry: prev.interventionCountry || country || 'FR',
        specificContext: prev.specificContext,
      }),
      platformAccessGrants: getSuggestedPlatformGrants(nextTitle, nextDept),
    }));
  }

  async function handleCreateWithRoleDna(e: React.FormEvent) {
    e.preventDefault();
    if (!manualName.trim() || !manualTitle.trim()) return;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const prof = professions.find(
        (p) => p.title.toLowerCase() === manualTitle.trim().toLowerCase(),
      );
      const res = await apiFetch<{ agent: AgentRecord }>('/api/agents', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          professionId: prof?.id || null,
          name: manualName.trim(),
          roleTitle: manualTitle.trim(),
          department: manualDept.trim() || 'Opérations',
          missionSummary:
            manualMission.trim() ||
            manualRoleProfile.selectedBlueprintTitle ||
            `${manualTitle.trim()} (${manualRoleProfile.interventionCountry})`,
          autonomyLevel: 3,
          riskCeiling: 'B',
          roleProfile: manualRoleProfile,
          schedule: manualSchedule,
        }),
      });
      setNotice(
        `Agent « ${res.agent.name} » créé sans appel IA (0 crédit) avec ses horaires, son Rôle DNA et son RAG mutualisé.`,
      );
      trackSiteAction({
        eventType: 'agent_created',
        actionLabel: `Agent créé : ${res.agent.roleTitle || res.agent.name}`,
        goalName: 'agent_created',
        serviceName: 'workforce',
      });
      await onRefresh();
      setSelectedAgentId(res.agent.id);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de créer l’agent.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveInspectorRoleProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAgent) return;
    setSavingInspectorRole(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/agents/${encodeURIComponent(selectedAgent.id)}/role-profile`, {
        method: 'PATCH',
        body: JSON.stringify({
          organizationId,
          name: inspectorAgentName.trim() || selectedAgent.name,
          roleProfile: inspectorRoleProfile,
          schedule: inspectorSchedule,
        }),
      });
      setNotice(
        `Rôle DNA, horaires (${inspectorSchedule.startTime}–${inspectorSchedule.endTime}), contexte et RAG de « ${inspectorAgentName.trim() || selectedAgent.name} » enregistrés (0 crédit).`,
      );
      setEditingInspectorRole(false);
      await onRefresh();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de sauvegarder le rôle DNA.');
    } finally {
      setSavingInspectorRole(false);
    }
  }

  async function handleDesignWithUAIE(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim()) return;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const prof = professions.find((p) => p.id === selectedProfessionId);
      const res = await apiFetch<{ agent: AgentRecord }>('/api/agents/design-and-create', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          prompt: prompt.trim(),
          professionId: prof?.id || null,
          professionTitle: prof?.title || undefined,
          language,
        }),
      });
      setPrompt('');
      trackSiteAction({
        eventType: 'agent_created',
        actionLabel: `Agent UAIE créé : ${res.agent.roleTitle || res.agent.name}`,
        goalName: 'agent_created',
        serviceName: 'workforce',
      });
      await onRefresh();
      setSelectedAgentId(res.agent.id);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de concevoir l’agent.');
    } finally {
      setLoading(false);
    }
  }

  async function handleUpdateAgent(
    agent: AgentRecord,
    patch: Partial<Pick<AgentRecord, 'status' | 'autonomyLevel' | 'riskCeiling' | 'agentOsMemory'>>,
  ) {
    setError(null);
    try {
      await apiFetch(`/api/agents/${agent.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ organizationId, ...patch }),
      });
      await onRefresh();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Échec de mise à jour.');
    }
  }

  async function handleDismissAgent(agent: AgentRecord) {
    setError(null);
    await confirmAndRunAction(
      {
        title: `Licencier « ${agent.name} » (${agent.roleTitle})`,
        description:
          'Cet agent recruté et son poste déployé seront supprimés de partout dans votre espace (organigramme, bureau IA, missions et horaires) sans jamais supprimer le métier du catalogue.',
        confirmLabel: 'Licencier définitivement',
        tone: 'danger',
        successMessage: `${agent.name} a été licencié et retiré de tous les modules.`,
      },
      async () => {
        setDismissingId(agent.id);
        try {
          await apiFetch(
            `/api/agents/${encodeURIComponent(agent.id)}?organizationId=${encodeURIComponent(organizationId)}`,
            { method: 'DELETE' },
          );
          if (selectedAgentId === agent.id) setSelectedAgentId(null);
          await onRefresh();
        } catch (err: any) {
          setError(err?.message || 'Impossible de licencier cet agent.');
        } finally {
          setDismissingId(null);
        }
      },
    );
  }

  async function handleAddMemoryFact(agent: AgentRecord) {
    if (!newFact.trim()) return;
    const updatedMemory = {
      ...agent.agentOsMemory,
      facts: [...(agent.agentOsMemory?.facts || []), newFact.trim()],
    };
    setNewFact('');
    await handleUpdateAgent(agent, { agentOsMemory: updatedMemory });
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
          {uiMode === 'simple'
            ? 'Créer et superviser vos agents IA'
            : 'Constructeur d’Agents & Mémoire Métier'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Décrivez le poste souhaité en langage courant : la plateforme configure l’agent, sa mémoire persistante, son autonomie et ses limites de risque.
        </p>
      </div>

      {/* Builder Section: 0-Credit Role DNA Studio OR AI Design */}
      <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setBuilderMode('assistant')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors ${
                builderMode === 'assistant'
                  ? 'bg-sky-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Assistant Rôle DNA 50+ & RAG (0 crédit · sans IA)
            </button>
            <button
              type="button"
              onClick={() => setBuilderMode('ai')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors ${
                builderMode === 'ai'
                  ? 'bg-sky-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              Conception libre par IA
            </button>
          </div>
          <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
            {builderMode === 'assistant'
              ? 'Fonctionne 100% hors IA · 50+ rôles experts par poste'
              : 'Génère automatiquement le profil via votre fournisseur IA'}
          </span>
        </div>

        {notice && (
          <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-300">
            {notice}
          </div>
        )}
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

        {builderMode === 'assistant' ? (
          <form onSubmit={handleCreateWithRoleDna} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Poste du catalogue (50+ rôles chacun)
                </label>
                <select
                  value={
                    WORLD_JOB_POSITIONS.some((p) => p.title === manualTitle) ? manualTitle : '__custom__'
                  }
                  onChange={(e) => {
                    if (e.target.value !== '__custom__') {
                      applyWorldPositionPreset(e.target.value);
                    }
                  }}
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  <option value="__custom__">— Choisir un poste type ou saisir librement —</option>
                  {WORLD_JOB_POSITIONS.map((pos) => (
                    <option key={pos.id} value={pos.title}>
                      {pos.title} ({pos.department})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Intitulé exact du poste
                </label>
                <input
                  type="text"
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  required
                  placeholder="Ex. : Répétiteur particulier, Comptable SYSCOHADA..."
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Nom de l’agent
                </label>
                <input
                  type="text"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  required
                  placeholder="Ex. : Professeur Alex, Monsieur Kofi..."
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Département / Pôle
                </label>
                <input
                  type="text"
                  value={manualDept}
                  onChange={(e) => setManualDept(e.target.value)}
                  placeholder="Ex. : Éducation & Pédagogie"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Mission courte affichée sur la carte
                </label>
                <input
                  type="text"
                  value={manualMission}
                  onChange={(e) => setManualMission(e.target.value)}
                  placeholder="Résumé rapide de la mission principale"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <RoleConfigFields
              organizationId={organizationId}
              agentName={manualName}
              currency={currency}
              language={language}
              title={manualTitle || 'Spécialiste'}
              department={manualDept || 'Opérations'}
              defaultCountry={country}
              value={manualRoleProfile}
              onChange={setManualRoleProfile}
              compact
            />

            <WorkScheduleEditor
              value={manualSchedule}
              onChange={setManualSchedule}
              countryCode={manualRoleProfile.interventionCountry}
              compact
            />

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={loading || !manualName.trim() || !manualTitle.trim()}
                className="px-4 py-2.5 text-sm font-semibold rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                {loading ? 'Création en cours...' : 'Créer l’agent avec ce Rôle DNA (0 crédit)'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleDesignWithUAIE} className="space-y-4">
            <div className="flex flex-col md:flex-row gap-4">
              <div className="flex-1">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Décrivez l’agent à créer
                </label>
                <input
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Ex. : Un responsable marketing qui coordonne les campagnes et vérifie chaque publication avant mise en ligne"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-2 focus:outline-sky-600"
                />
              </div>
              <div className="md:w-72">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Métier de référence (optionnel)
                </label>
                <select
                  value={selectedProfessionId}
                  onChange={(e) => setSelectedProfessionId(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  <option value="">Détection automatique du métier</option>
                  {professions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={loading || !prompt.trim()}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {loading ? 'Conception en cours...' : 'Créer l’agent via IA'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Agents list + Agent OS Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Effectif IA ({visibleAgents.length})
          </h2>
          {visibleAgents.length === 0 ? (
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-500 dark:text-slate-400">
              Aucun agent créé dans cette organisation. Utilisez le formulaire ci-dessus pour créer votre premier agent.
            </div>
          ) : (
            visibleAgents.map((agent) => {
              const isSelected = selectedAgent?.id === agent.id;
              return (
                <button
                  key={agent.id}
                  type="button"
                  onClick={() => setSelectedAgentId(agent.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors ${
                    isSelected
                      ? 'border-sky-600 bg-sky-50/50 dark:bg-sky-950/30 dark:border-sky-500'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {agent.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {agent.roleTitle} · {agent.department}
                      </div>
                    </div>
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {agent.status === 'active' ? 'Actif' : agent.status}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                    {agent.missionSummary}
                  </p>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-7">
          {selectedAgent ? (
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div className="flex items-center gap-3">
                  {selectedAgent.avatarConfig?.imageUrl ? (
                    <img
                      src={selectedAgent.avatarConfig.imageUrl}
                      alt={selectedAgent.name}
                      className="w-12 h-12 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-sky-700 text-white flex items-center justify-center font-display font-semibold shrink-0">
                      {selectedAgent.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <h3 className="text-lg font-display font-semibold text-slate-900 dark:text-slate-100">
                      {selectedAgent.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {selectedAgent.roleTitle} · {selectedAgent.department} · Version {selectedAgent.version}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {onOpenAgentDesk && (
                    <button
                      type="button"
                      onClick={() => onOpenAgentDesk(selectedAgent.id)}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-sky-700 hover:bg-sky-800 text-white inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <MessagesSquare className="w-3.5 h-3.5" />
                      Bureau & Chat IA
                    </button>
                  )}
                  <select
                    value={selectedAgent.status}
                    onChange={(e) =>
                      handleUpdateAgent(selectedAgent, { status: e.target.value as AgentStatus })
                    }
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="active">Statut : Actif</option>
                    <option value="paused">Statut : En pause</option>
                    <option value="suspended">Statut : Suspendu</option>
                  </select>
                  <button
                    type="button"
                    disabled={dismissingId === selectedAgent.id}
                    onClick={() => handleDismissAgent(selectedAgent)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {dismissingId === selectedAgent.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    Licencier
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Niveau d’autonomie (1 à 5)
                  </label>
                  <select
                    value={selectedAgent.autonomyLevel}
                    onChange={(e) =>
                      handleUpdateAgent(selectedAgent, {
                        autonomyLevel: Number(e.target.value) as AutonomyLevel,
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    {[1, 2, 3, 4, 5].map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {uiMode === 'simple'
                          ? AUTONOMY_LABELS[lvl].simple
                          : AUTONOMY_LABELS[lvl].expert}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Plafond de risque autorisé
                  </label>
                  <select
                    value={selectedAgent.riskCeiling}
                    onChange={(e) =>
                      handleUpdateAgent(selectedAgent, {
                        riskCeiling: e.target.value as RiskClass,
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    {(['A', 'B', 'C', 'D', 'E'] as RiskClass[]).map((rc) => (
                      <option key={rc} value={rc}>
                        {uiMode === 'simple' ? RISK_LABELS[rc].simple : RISK_LABELS[rc].expert}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Role DNA Studio (50+ roles), Context Fields & Mutualized Shared RAG */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                      Rôle DNA (50+ modèles), Horaires, Classe/Secteur & RAG Mutualisé
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {inspectorRoleProfile.selectedBlueprintTitle
                        ? `Modèle actif : ${inspectorRoleProfile.selectedBlueprintTitle}`
                        : 'Ajustez le rôle expert, les horaires de service, le niveau scolaire ou secteur et les packs (0 crédit).'}
                      {selectedAgentSchedule
                        ? ` · Horaires : ${selectedAgentSchedule.startTime}–${selectedAgentSchedule.endTime} (${selectedAgentSchedule.workDays.length}j/sem)`
                        : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingInspectorRole((v) => !v)}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/60 inline-flex items-center gap-1.5"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    {editingInspectorRole ? 'Fermer l’éditeur' : 'Configurer rôle, horaires & RAG'}
                  </button>
                </div>

                {editingInspectorRole && (
                  <form
                    onSubmit={handleSaveInspectorRoleProfile}
                    className="p-4 rounded-xl border border-sky-200 dark:border-sky-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-4"
                  >
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Nom de l’agent
                      </label>
                      <input
                        type="text"
                        value={inspectorAgentName}
                        onChange={(e) => setInspectorAgentName(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <WorkScheduleEditor
                      value={inspectorSchedule}
                      onChange={setInspectorSchedule}
                      countryCode={inspectorRoleProfile.interventionCountry}
                      compact
                    />
                    <RoleConfigFields
                      organizationId={organizationId}
                      agentId={selectedAgent.id}
                      agentName={inspectorAgentName}
                      currency={currency}
                      language={language}
                      title={selectedAgent.roleTitle}
                      department={selectedAgent.department}
                      defaultCountry={country}
                      value={inspectorRoleProfile}
                      onChange={setInspectorRoleProfile}
                      compact
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingInspectorRole(false)}
                        className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                      >
                        Annuler
                      </button>
                      <button
                        type="submit"
                        disabled={savingInspectorRole}
                        className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center gap-1.5"
                      >
                        {savingInspectorRole ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        {savingInspectorRole ? 'Enregistrement...' : 'Enregistrer rôle, horaires & RAG (0 crédit)'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Agent OS Persistent Memory */}
              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {uiMode === 'simple' ? 'Mémoire et consignes permanentes' : 'Agent OS · Mémoire & Procédures'}
                </h4>
                <div className="space-y-2">
                  {(selectedAgent.agentOsMemory?.facts || []).map((fact, idx) => (
                    <div
                      key={idx}
                      className="text-xs px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300"
                    >
                      {fact}
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newFact}
                    onChange={(e) => setNewFact(e.target.value)}
                    placeholder="Ajouter une règle ou connaissance métier mémorisée..."
                    className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddMemoryFact(selectedAgent)}
                    className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Ajouter
                  </button>
                </div>
              </div>

              {/* Linked Auto-Missions */}
              {(() => {
                const agentMissions = missions.filter((m) => m.agentId === selectedAgent.id);
                return (
                  <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Target className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                      Missions actives & automatiques ({agentMissions.length})
                    </h4>
                    {agentMissions.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Aucune mission rattachée pour le moment.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-200 dark:divide-slate-800">
                        {agentMissions.slice(0, 5).map((m) => (
                          <div key={m.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-slate-100">
                                {m.title}
                              </div>
                              <div className="text-slate-600 dark:text-slate-400 line-clamp-2">
                                {m.objective}
                              </div>
                            </div>
                            <span className="font-mono-tabular text-[11px] text-slate-600 dark:text-slate-400 shrink-0">
                              {m.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          ) : (
            <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center text-sm text-slate-500 dark:text-slate-400">
              <Bot className="w-7 h-7 mx-auto mb-2 text-slate-400" />
              Sélectionnez ou créez un agent pour inspecter son espace Agent OS.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export interface CatalogRecruitIntent {
  title: string;
  department: string;
  responsibilities: string[];
  requiredSoftware: string[];
  requiresHumanEscalation: boolean;
  hierarchyTier?: number;
  scheduleStart?: string;
  scheduleEnd?: string;
}

interface UnifiedProfessionCard {
  id: string;
  source: 'profession_record' | 'world_catalog';
  title: string;
  domain: string;
  department: string;
  category: string;
  description: string;
  isRegulated: boolean;
  guardrailPolicy?: string | null;
  responsibilities: string[];
  softwareRequired: string[];
  version?: number;
  hierarchyTier?: number;
  slug?: string;
  rawProfession?: ProfessionDefinition;
}

interface ProfessionsViewProps {
  uiMode: UiMode;
  language: SupportedLanguage;
  organizationId: string;
  professions: ProfessionDefinition[];
  skills: SkillDefinition[];
  isPlatformAdmin?: boolean;
  onRefresh: () => Promise<void>;
  onLaunchProfessionWorkspace?: (professionId: string) => void;
  onRecruitFromCatalog?: (intent: CatalogRecruitIntent) => void;
}

export const ProfessionsView: React.FC<ProfessionsViewProps> = ({
  uiMode,
  language,
  organizationId,
  professions,
  skills,
  isPlatformAdmin = false,
  onRefresh,
  onLaunchProfessionWorkspace,
  onRecruitFromCatalog,
}) => {
  const [instruction, setInstruction] = useState('');
  const [domain, setDomain] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<string>('ALL');

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 3) return;
    const t = window.setTimeout(() => {
      trackSiteAction({
        eventType: 'internal_search',
        actionLabel: `Recherche métier : ${q}`,
        utmTerm: q,
        serviceName: 'professions',
      });
    }, 900);
    return () => window.clearTimeout(t);
  }, [searchQuery]);

  // Admin inline edit state for ProfessionDefinition records
  const [editingProf, setEditingProf] = useState<ProfessionDefinition | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDomain, setEditDomain] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editRegulated, setEditRegulated] = useState(false);
  const [editGuardrail, setEditGuardrail] = useState('');
  const [savingProfEdit, setSavingProfEdit] = useState(false);

  const unifiedCatalog = useMemo<UnifiedProfessionCard[]>(() => {
    const items: UnifiedProfessionCard[] = [];
    const seenTitles = new Set<string>();

    for (const p of professions) {
      const norm = p.title.trim().toLowerCase();
      seenTitles.add(norm);
      items.push({
        id: p.id,
        source: 'profession_record',
        title: p.title,
        domain: p.domain,
        department: p.domain,
        category: p.category,
        description: p.description,
        isRegulated: p.isRegulated,
        guardrailPolicy: p.guardrailPolicy,
        responsibilities: p.responsibilities || [],
        softwareRequired: p.softwareRequired || [],
        version: p.version,
        slug: p.slug,
        rawProfession: p,
      });
    }

    for (const w of WORLD_JOB_POSITIONS) {
      const norm = w.title.trim().toLowerCase();
      if (seenTitles.has(norm)) continue;
      seenTitles.add(norm);
      items.push({
        id: `catalog-${w.id}`,
        source: 'world_catalog',
        title: w.title,
        domain: w.domain,
        department: w.department,
        category: w.sector,
        description:
          w.responsibilities.slice(0, 2).join(' · ') ||
          `Poste spécialisé ${w.domain} (${w.sector}).`,
        isRegulated: w.requiresHumanEscalation,
        guardrailPolicy: w.requiresHumanEscalation
          ? 'Validation humaine requise pour les actions critiques ou réglementées.'
          : null,
        responsibilities: w.responsibilities || [],
        softwareRequired: w.requiredSoftware || [],
        hierarchyTier: w.hierarchyTier,
      });
    }

    return items;
  }, [professions]);

  const filteredCatalog = useMemo(() => {
    const norm = (val: string) =>
      (val || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[,;/\\|.+()&'"’\-_]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const q = norm(searchQuery);
    const tokens = q ? q.split(/\s+/).filter((t) => t.length >= 2) : [];
    return unifiedCatalog.filter((item) => {
      if (selectedFilter === 'MASTER' && item.source !== 'profession_record') return false;
      if (selectedFilter === 'REGULATED' && !item.isRegulated) return false;
      if (
        selectedFilter !== 'ALL' &&
        selectedFilter !== 'MASTER' &&
        selectedFilter !== 'REGULATED'
      ) {
        if (item.department !== selectedFilter && !item.domain.includes(selectedFilter)) {
          return false;
        }
      }
      if (!q) return true;
      const haystack = norm(
        [
          item.title,
          item.domain,
          item.department,
          item.category,
          item.description,
          ...item.responsibilities,
          ...item.softwareRequired,
        ].join(' '),
      );
      if (tokens.length <= 1) return haystack.includes(q);
      return tokens.some((tok) => haystack.includes(tok));
    });
  }, [unifiedCatalog, searchQuery, selectedFilter]);

  async function handleGenerateProfession(e: React.FormEvent) {
    e.preventDefault();
    if (!instruction.trim()) return;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/professions/generate', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          instruction: instruction.trim(),
          domain: domain.trim() || undefined,
          language,
          save: true,
        }),
      });
      setInstruction('');
      setDomain('');
      setNotice('Nouvelle fiche métier structurée et ajoutée.');
      await onRefresh();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de la création du métier.');
    } finally {
      setLoading(false);
    }
  }

  function startEditProfession(prof: ProfessionDefinition) {
    setEditingProf(prof);
    setEditTitle(prof.title);
    setEditDomain(prof.domain);
    setEditCategory(prof.category);
    setEditDesc(prof.description);
    setEditRegulated(prof.isRegulated);
    setEditGuardrail(prof.guardrailPolicy || '');
  }

  async function handleSaveProfessionEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingProf || !isPlatformAdmin) return;
    setSavingProfEdit(true);
    setError(null);
    try {
      await apiFetch(`/api/professions/${encodeURIComponent(editingProf.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          organizationId,
          title: editTitle.trim(),
          domain: editDomain.trim(),
          category: editCategory.trim(),
          description: editDesc.trim(),
          isRegulated: editRegulated,
          guardrailPolicy: editGuardrail.trim() || null,
        }),
      });
      setNotice(`Fiche métier « ${editTitle.trim()} » mise à jour par l’administrateur.`);
      setEditingProf(null);
      await onRefresh();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de modifier cette fiche métier.');
    } finally {
      setSavingProfEdit(false);
    }
  }

  async function handleDeleteProfession(prof: ProfessionDefinition) {
    if (!isPlatformAdmin) return;
    setError(null);
    await confirmAndRunAction(
      {
        title: `Supprimer la fiche métier « ${prof.title} » (Admin)`,
        description:
          'Action administrateur : cette fiche métier sera retirée du référentiel actif. Les fiches système peuvent être restaurées à tout moment.',
        confirmLabel: 'Supprimer la fiche',
        tone: 'danger',
        successMessage: `Fiche métier « ${prof.title} » supprimée.`,
      },
      async () => {
        try {
          await apiFetch(
            `/api/professions/${encodeURIComponent(prof.id)}?organizationId=${encodeURIComponent(organizationId)}`,
            { method: 'DELETE' },
          );
          await onRefresh();
        } catch (err: any) {
          setError(err?.message || 'Impossible de supprimer la fiche métier.');
        }
      },
    );
  }

  async function handleRestoreDefaultProfessions() {
    if (!isPlatformAdmin) return;
    setError(null);
    try {
      await apiFetch('/api/professions/restore-defaults', {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      setNotice('Toutes les fiches métiers système ont été restaurées.');
      await onRefresh();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de restaurer les fiches système.');
    }
  }

  const isSpecialPedagogy = (item: UnifiedProfessionCard) =>
    item.id === 'sys-prof-home-tutor' ||
    item.id === 'sys-prof-teacher-assistant' ||
    item.slug?.toLowerCase().includes('tutor') ||
    item.slug?.toLowerCase().includes('teacher') ||
    item.title.toLowerCase().includes('répétiteur') ||
    item.title.toLowerCase().includes('enseignant');

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-display font-semibold text-slate-900 dark:text-slate-100">
            {uiMode === 'simple'
              ? `Métiers & Qualifications mondiales (${unifiedCatalog.length})`
              : `Référentiel Universel · ${unifiedCatalog.length} Métiers, Qualifications & Fiches Maîtres`}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Explorez l’ensemble des métiers de la plateforme alignés sur 2 lignes avec défilement horizontal. Un poste recruté = 1 agent dédié ; le catalogue reste protégé et intact.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300">
            <Lock className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            {isPlatformAdmin ? 'Mode Admin · Édition & Catalogue ouverts' : 'Catalogue protégé · Lecture & Recrutement'}
          </span>
          {isPlatformAdmin && (
            <button
              type="button"
              onClick={handleRestoreDefaultProfessions}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-xs font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restaurer fiches système
            </button>
          )}
        </div>
      </div>

      {/* Create custom profession form */}
      <form
        onSubmit={handleGenerateProfession}
        className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Créer une nouvelle fiche métier sur mesure
            </label>
            <input
              type="text"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder="Ex. : Conseiller agricole pour suivi météo et plan d’irrigation durable"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Secteur (optionnel)
            </label>
            <input
              type="text"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="Ex. : Agriculture, Santé, Commerce..."
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        {notice && <p className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading || !instruction.trim()}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Briefcase className="w-4 h-4" />}
            {loading ? 'Analyse en cours...' : 'Générer la fiche métier'}
          </button>
        </div>
      </form>

      {/* Admin Edit Modal */}
      {isPlatformAdmin && editingProf && (
        <form
          onSubmit={handleSaveProfessionEdit}
          className="p-5 rounded-xl border-2 border-amber-400 dark:border-amber-700 bg-amber-50/40 dark:bg-amber-950/20 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Édition Administrateur · {editingProf.title}
            </h3>
            <button
              type="button"
              onClick={() => setEditingProf(null)}
              className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-medium mb-1">Titre du métier</label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Domaine</label>
              <input
                type="text"
                value={editDomain}
                onChange={(e) => setEditDomain(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Catégorie</label>
              <input
                type="text"
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="text-xs">
            <label className="block font-medium mb-1">Description</label>
            <textarea
              rows={2}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={editRegulated}
                onChange={(e) => setEditRegulated(e.target.checked)}
              />
              <span>Métier réglementé (garde-fou strict A→E)</span>
            </label>
            {editRegulated && (
              <input
                type="text"
                value={editGuardrail}
                onChange={(e) => setEditGuardrail(e.target.value)}
                placeholder="Politique de garde-fou obligatoire..."
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            )}
            <button
              type="submit"
              disabled={savingProfEdit}
              className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <Check className="w-3.5 h-3.5" />
              {savingProfEdit ? 'Enregistrement...' : 'Enregistrer'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Department Rail Filter + 2-Row Horizontal Professions Carousel */}
      <section className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Bibliothèque complète des métiers & qualifications ({filteredCatalog.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Affichage moderne sur 2 lignes avec défilement horizontal de gauche à droite · {WORLD_DEPARTMENTS.length} départements internationaux.
            </p>
          </div>
          <div className="relative w-full lg:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un métier, logiciel, secteur..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Horizontal Department Filter Strip */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 thin-h-scrollbar">
          {[
            { id: 'ALL', label: `Tous (${unifiedCatalog.length})` },
            { id: 'MASTER', label: `Fiches Maîtres (${professions.length})` },
            { id: 'REGULATED', label: 'Réglementés A→E' },
            ...WORLD_DEPARTMENTS.map((d) => ({ id: d.name, label: `${d.code} · ${d.name.split(',')[0].split('&')[0].trim()}` })),
          ].map((chip) => {
            const active = selectedFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setSelectedFilter(chip.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors border shrink-0 ${
                  active
                    ? 'bg-sky-700 border-sky-700 text-white shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-sky-400'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {filteredCatalog.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-sm text-slate-500">
            Aucun métier ne correspond à « {searchQuery} ».
          </div>
        ) : (
          <ModernDoubleRowRail
            itemCount={filteredCatalog.length}
            ariaLabel="Catalogue des métiers et qualifications sur 2 lignes"
            hintText={`${filteredCatalog.length} qualifications · Faites glisser de gauche à droite`}
          >
            {filteredCatalog.map((item) => (
              <article
                key={item.id}
                className="snap-start h-full p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-sky-500 hover:bg-white dark:hover:bg-slate-900 transition-all flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="inline-block text-[10px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400 truncate max-w-full">
                        {item.department}
                      </span>
                      <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2 mt-0.5">
                        {item.title}
                      </h3>
                    </div>
                    {item.isRegulated ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 shrink-0">
                        <ShieldAlert className="w-3 h-3" /> A→E
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono-tabular px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                        {item.category}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                    {item.description}
                  </p>

                  {item.guardrailPolicy && (
                    <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1.5 rounded-lg line-clamp-2">
                      {item.guardrailPolicy}
                    </p>
                  )}

                  <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-1 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                    {item.responsibilities.length > 0 && (
                      <div className="line-clamp-1">
                        <span className="font-medium text-slate-700 dark:text-slate-300">Missions : </span>
                        {item.responsibilities.slice(0, 2).join(' · ')}
                      </div>
                    )}
                    <div className="line-clamp-1">
                      <span className="font-medium text-slate-700 dark:text-slate-300">Logiciels : </span>
                      {item.softwareRequired.join(', ') || 'Suite standard'}
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {onRecruitFromCatalog && (
                      <button
                        type="button"
                        onClick={() =>
                          onRecruitFromCatalog({
                            title: item.title,
                            department: item.department,
                            responsibilities: item.responsibilities,
                            requiredSoftware: item.softwareRequired,
                            requiresHumanEscalation: item.isRegulated,
                            hierarchyTier: item.hierarchyTier || 2,
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                      >
                        <UserPlus className="w-3 h-3" />
                        Recruter (1:1)
                      </button>
                    )}
                    {onLaunchProfessionWorkspace &&
                      item.source === 'profession_record' &&
                      isSpecialPedagogy(item) && (
                        <button
                          type="button"
                          onClick={() => onLaunchProfessionWorkspace(item.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 text-[11px] font-semibold hover:bg-sky-100 transition-colors"
                        >
                          Atelier →
                        </button>
                      )}
                  </div>

                  {isPlatformAdmin && item.rawProfession && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditProfession(item.rawProfession!)}
                        title="Éditer cette fiche métier (Admin)"
                        className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProfession(item.rawProfession!)}
                        title="Supprimer cette fiche métier (Admin)"
                        className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-700 dark:text-red-300"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </ModernDoubleRowRail>
        )}
      </section>

      {/* Skill Engine 2-Row Rail */}
      <section className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100">
              Compétences & Qualifications transverses ({skills.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Savoir-faire certifiés associés aux postes et soumis à la matrice de risque A→E.
            </p>
          </div>
        </div>
        <ModernDoubleRowRail
          itemCount={skills.length}
          columnWidthClass="auto-cols-[270px] sm:auto-cols-[310px]"
          ariaLabel="Compétences structurées sur 2 lignes"
          hintText={`${skills.length} compétences · Défilement horizontal`}
        >
          {skills.map((skill) => (
            <div
              key={skill.id}
              className="snap-start h-full p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 flex flex-col justify-between gap-2"
            >
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                  {skill.category}
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {skill.name}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">
                  {skill.description}
                </p>
              </div>
              <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                {uiMode === 'simple'
                  ? RISK_LABELS[skill.riskClass]?.simple
                  : RISK_LABELS[skill.riskClass]?.expert}
              </div>
            </div>
          ))}
        </ModernDoubleRowRail>
      </section>
    </div>
  );
};
