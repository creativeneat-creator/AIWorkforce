import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  Award,
  BriefcaseBusiness,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  FolderArchive,
  Globe2,
  LayoutGrid,
  ListChecks,
  Loader2,
  Lock,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AgentPerformanceSummary,
  AgentRecord,
  AssetCategory,
  IntegrationReadiness,
  MissionRecord,
  MissionStatus,
  MissionStep,
  OrganizationPlanRuntime,
  RiskClass,
  StorageAsset,
  SupportedLanguage,
  TriggerType,
  UiMode,
} from '../shared/types';
import { formatStorageQuotaLabel } from '../shared/planCapabilities';
import { RISK_LABELS } from '../lib/i18n';
import { extractAgentRoleProfile, findCountrySpec } from '../shared/roleIntelligence';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import { confirmAndRunAction } from '../lib/actionConfirmBus';
import { useBodyScrollLock } from '../lib/scrollLock';
import { CountrySelect } from './CountrySelect';

interface MissionsViewProps {
  uiMode: UiMode;
  language: SupportedLanguage;
  organizationId: string;
  organizationCountry?: string;
  agents: AgentRecord[];
  missions: MissionRecord[];
  onRefresh: () => Promise<void>;
}

const STATUS_LABELS: Record<MissionRecord['status'], string> = {
  awaiting_approval: 'À valider',
  completed: 'Terminée',
  running: 'En cours',
  queued: 'Planifiée',
  paused: 'En pause',
  failed: 'Échouée',
  cancelled: 'Annulée',
};

export const MissionsView: React.FC<MissionsViewProps> = ({
  uiMode,
  language,
  organizationId,
  organizationCountry = 'FR',
  agents,
  missions,
  onRefresh,
}) => {
  const [agentId, setAgentId] = useState(agents[0]?.id || '');
  const [title, setTitle] = useState('');
  const [objective, setObjective] = useState('');
  const [triggerType, setTriggerType] = useState<TriggerType>('one_off');
  const [missionCountry, setMissionCountry] = useState(organizationCountry || 'FR');
  const [viewMode, setViewMode] = useState<'by_agent' | 'timeline'>('by_agent');
  const [statusFilter, setStatusFilter] = useState<'all' | 'awaiting_approval' | 'completed' | 'active'>('all');
  const [running, setRunning] = useState(false);
  const [busyMissionId, setBusyMissionId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Mission Edit Modal State
  const [editingMission, setEditingMission] = useState<MissionRecord | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editObjective, setEditObjective] = useState('');
  const [editAgentId, setEditAgentId] = useState('');
  const [editTriggerType, setEditTriggerType] = useState<TriggerType>('one_off');
  const [editRiskClass, setEditRiskClass] = useState<RiskClass>('B');
  const [editStatus, setEditStatus] = useState<MissionStatus>('queued');
  const [editCountry, setEditCountry] = useState(organizationCountry || 'FR');
  const [editResultSummary, setEditResultSummary] = useState('');
  const [editSteps, setEditSteps] = useState<MissionStep[]>([]);
  const [editReplan, setEditReplan] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [perfMap, setPerfMap] = useState<Record<string, AgentPerformanceSummary>>({});

  useEffect(() => {
    let cancelled = false;
    apiFetch<{ performance?: AgentPerformanceSummary[] }>(
      `/api/phase711/state?organizationId=${encodeURIComponent(organizationId)}`,
    )
      .then((res) => {
        if (!cancelled && Array.isArray(res.performance)) {
          const next: Record<string, AgentPerformanceSummary> = {};
          for (const p of res.performance) next[p.agentId] = p;
          setPerfMap(next);
        }
      })
      .catch(() => {
        // non blocking
      });
    return () => {
      cancelled = true;
    };
  }, [organizationId, agents.length, missions.length]);

  useEffect(() => {
    if (!agentId && agents[0]) setAgentId(agents[0].id);
  }, [agents, agentId]);

  useEffect(() => {
    const selected = agents.find((a) => a.id === agentId);
    const prof = extractAgentRoleProfile(selected);
    setMissionCountry(prof.interventionCountry || organizationCountry || 'FR');
  }, [agentId, agents, organizationCountry]);

  useBodyScrollLock(Boolean(editingMission));

  useEffect(() => {
    if (!editingMission) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeEditModal();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [editingMission]);

  function openEditModal(mission: MissionRecord) {
    const matchedAgent = agents.find((a) => a.id === mission.agentId);
    const prof = extractAgentRoleProfile(matchedAgent);
    setEditingMission(mission);
    setEditTitle(mission.title);
    setEditObjective(mission.objective);
    setEditAgentId(mission.agentId);
    setEditTriggerType(mission.triggerType);
    setEditRiskClass(mission.riskClass);
    setEditStatus(mission.status);
    setEditCountry(mission.interventionCountry || prof.interventionCountry || organizationCountry || 'FR');
    setEditResultSummary(mission.resultSummary || '');
    setEditSteps((mission.steps || []).map((s, idx) => ({ ...s, index: idx + 1 })));
    setEditReplan(false);
    setEditError(null);
  }

  function closeEditModal() {
    setEditingMission(null);
    setEditError(null);
    setSavingEdit(false);
  }

  const filteredMissions = useMemo(() => {
    return missions.filter((m) => {
      if (statusFilter === 'awaiting_approval') return m.status === 'awaiting_approval';
      if (statusFilter === 'completed') return m.status === 'completed';
      if (statusFilter === 'active') return m.status === 'running' || m.status === 'queued' || m.status === 'paused';
      return true;
    });
  }, [missions, statusFilter]);

  const missionsByAgent = useMemo(() => {
    const groups = new Map<string, { agent: AgentRecord | null; items: MissionRecord[] }>();
    for (const ag of agents) {
      groups.set(ag.id, { agent: ag, items: [] });
    }
    for (const m of filteredMissions) {
      const existing = groups.get(m.agentId);
      if (existing) {
        existing.items.push(m);
      } else {
        const orphanKey = m.agentId || 'unassigned';
        const orphan = groups.get(orphanKey) || { agent: null, items: [] };
        orphan.items.push(m);
        groups.set(orphanKey, orphan);
      }
    }
    return Array.from(groups.values()).filter((g) => g.items.length > 0 || g.agent !== null);
  }, [agents, filteredMissions]);

  const counts = useMemo(
    () => ({
      all: missions.length,
      awaiting: missions.filter((m) => m.status === 'awaiting_approval').length,
      completed: missions.filter((m) => m.status === 'completed').length,
      active: missions.filter((m) => m.status === 'running' || m.status === 'queued' || m.status === 'paused').length,
    }),
    [missions],
  );

  async function handleRunMission(e: React.FormEvent) {
    e.preventDefault();
    if (!agentId || !title.trim() || !objective.trim()) return;
    setRunning(true);
    setError(null);
    setNotice(null);
    try {
      const agent = agents.find((a) => a.id === agentId);
      const res = await apiFetch<{ mission: MissionRecord; deduplicated: boolean }>(
        '/api/missions/run',
        {
          method: 'POST',
          body: JSON.stringify({
            organizationId,
            agentId,
            agentName: agent?.name,
            agentRole: agent?.roleTitle,
            agentAutonomy: agent?.autonomyLevel,
            agentRiskCeiling: agent?.riskCeiling,
            title: title.trim(),
            objective: objective.trim(),
            triggerType,
            interventionCountry: missionCountry,
            language,
          }),
        },
      );
      if (res.deduplicated) {
        setNotice(
          'Déduplication active : cette mission identique existe déjà, aucune action externe dupliquée n’a été déclenchée.',
        );
      } else {
        setTitle('');
        setObjective('');
        setNotice('Mission planifiée et lancée avec contexte pays & métier.');
      }
      await onRefresh();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors du lancement de la mission.');
    } finally {
      setRunning(false);
    }
  }

  async function handleResolve(missionId: string, decision: 'approve' | 'cancel') {
    setError(null);
    try {
      await apiFetch(`/api/missions/${missionId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ organizationId, decision }),
      });
      await onRefresh();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de la validation.');
    }
  }

  async function handleTogglePause(mission: MissionRecord) {
    setBusyMissionId(mission.id);
    setError(null);
    try {
      const nextStatus: MissionStatus = mission.status === 'paused' ? 'queued' : 'paused';
      await apiFetch(`/api/missions/${mission.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ organizationId, status: nextStatus }),
      });
      setNotice(nextStatus === 'paused' ? 'Mission mise en pause.' : 'Mission reprise.');
      await onRefresh();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors du changement de statut.');
    } finally {
      setBusyMissionId(null);
    }
  }

  async function handleRerunMission(mission: MissionRecord) {
    setBusyMissionId(mission.id);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/missions/${mission.id}/rerun`, {
        method: 'POST',
        body: JSON.stringify({ organizationId, language }),
      });
      setNotice(`Mission « ${mission.title} » relancée avec le contexte actualisé.`);
      await onRefresh();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de la relance de la mission.');
    } finally {
      setBusyMissionId(null);
    }
  }

  async function handleDeleteMission(mission: MissionRecord) {
    setBusyMissionId(mission.id);
    setError(null);
    try {
      await apiFetch(
        `/api/missions/${mission.id}?orgId=${encodeURIComponent(organizationId)}`,
        { method: 'DELETE' },
      );
      setNotice(`Mission « ${mission.title} » supprimée.`);
      await onRefresh();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de la suppression de la mission.');
    } finally {
      setBusyMissionId(null);
    }
  }

  async function handlePromoteGoldStandard(mission: MissionRecord) {
    if (!mission.resultSummary?.trim()) return;
    setBusyMissionId(mission.id);
    setError(null);
    setNotice(null);
    try {
      const matchedAgent = agents.find((a) => a.id === mission.agentId);
      await apiFetch('/api/desk/grand-rag/ingest-deliverable', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          deliverableTitle: mission.title,
          deliverableContent: mission.resultSummary,
          agentId: matchedAgent?.id || undefined,
          agentName: matchedAgent?.name || 'Équipe IA',
          taskId: `mission-${mission.id}`,
        }),
      });
      setNotice(`Livrable « ${mission.title} » promu en Modèle Référence (Gold Standard) dans le Grand RAG.`);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de la promotion en Gold Standard.');
    } finally {
      setBusyMissionId(null);
    }
  }

  async function handleSaveMissionEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMission || !editTitle.trim() || !editObjective.trim()) return;
    setSavingEdit(true);
    setError(null);
    setEditError(null);
    try {
      const normalizedSteps = editSteps.map((s, idx) => ({ ...s, index: idx + 1 }));
      await apiFetch(`/api/missions/${editingMission.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          organizationId,
          title: editTitle.trim(),
          objective: editObjective.trim(),
          agentId: editAgentId,
          triggerType: editTriggerType,
          riskClass: editRiskClass,
          status: editStatus,
          interventionCountry: editCountry,
          resultSummary: editResultSummary,
          steps: normalizedSteps,
          replan: editReplan,
          language,
        }),
      });
      setNotice(
        editReplan
          ? `Mission « ${editTitle.trim()} » mise à jour et re-planifiée par l’agent.`
          : `Mission « ${editTitle.trim()} » modifiée.`,
      );
      closeEditModal();
      await onRefresh();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      const msg = err?.message || 'Impossible d’enregistrer les modifications.';
      setEditError(msg);
      setError(msg);
    } finally {
      setSavingEdit(false);
    }
  }

  function handleMoveStep(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= editSteps.length) return;
    const copy = [...editSteps];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    setEditSteps(copy.map((s, i) => ({ ...s, index: i + 1 })));
  }

  function handleAddStep() {
    setEditSteps((prev) => [
      ...prev,
      {
        index: prev.length + 1,
        title: `Nouvelle étape ${prev.length + 1}`,
        actionType: 'internal_analysis',
        riskClass: 'A',
        requiresApproval: false,
        status: 'pending',
        output: '',
      },
    ]);
  }

  function renderMissionCard(mission: MissionRecord, showAgentHeader: boolean) {
    const agent = agents.find((a) => a.id === mission.agentId);
    const awaiting = mission.status === 'awaiting_approval';
    const isBusy = busyMissionId === mission.id;
    const imgUrl = (agent?.avatarConfig as { imageUrl?: string } | undefined)?.imageUrl;
    const countrySpec = findCountrySpec(mission.interventionCountry);

    return (
      <div
        key={mission.id}
        className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3.5">
          <div className="flex items-start gap-3 min-w-0">
            {showAgentHeader && (
              imgUrl ? (
                <img
                  src={imgUrl}
                  alt={agent?.name || 'Agent'}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 flex items-center justify-center font-display font-bold text-xs shrink-0">
                  {(agent?.name || 'AG').slice(0, 2).toUpperCase()}
                </div>
              )
            )}
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                {mission.title}
              </h3>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {agent ? `${agent.name} (${agent.roleTitle})` : 'Agent assigné'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{mission.triggerType}</span>
                {mission.interventionCountry && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-400 font-medium">
                      <Globe2 className="w-3 h-3" />
                      {countrySpec?.name || mission.interventionCountry}
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>
                  {uiMode === 'simple'
                    ? RISK_LABELS[mission.riskClass]?.simple
                    : RISK_LABELS[mission.riskClass]?.expert}
                </span>
                {uiMode === 'expert' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{mission.deduplicationKey.slice(0, 10)}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {awaiting ? (
              <>
                <button
                  type="button"
                  onClick={() => handleResolve(mission.id, 'approve')}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Approuver
                </button>
                <button
                  type="button"
                  onClick={() => handleResolve(mission.id, 'cancel')}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <XCircle className="w-3.5 h-3.5" /> Bloquer
                </button>
              </>
            ) : (
              <span
                className={`text-xs font-medium inline-flex items-center gap-1 mr-1 ${
                  mission.status === 'completed'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : mission.status === 'failed' || mission.status === 'cancelled'
                      ? 'text-red-600 dark:text-red-400'
                      : mission.status === 'paused'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-sky-700 dark:text-sky-400'
                }`}
              >
                {mission.status === 'completed' ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <Clock className="w-3.5 h-3.5" />
                )}
                {STATUS_LABELS[mission.status] || mission.status}
              </span>
            )}

            <button
              type="button"
              disabled={isBusy}
              onClick={() => openEditModal(mission)}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" /> Éditer
            </button>

            {mission.status !== 'completed' && mission.status !== 'cancelled' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleTogglePause(mission)}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 whitespace-nowrap"
              >
                {mission.status === 'paused' ? (
                  <>
                    <Play className="w-3.5 h-3.5" /> Reprendre
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5" /> Pause
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleRerunMission(mission)}
              title="Relancer cette mission"
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-sky-50 dark:hover:bg-sky-950/30 text-sky-700 dark:text-sky-300 inline-flex items-center gap-1 whitespace-nowrap"
            >
              {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCw className="w-3.5 h-3.5" />}
              Relancer
            </button>

            {mission.status === 'completed' && mission.resultSummary && mission.resultSummary.trim().length >= 30 && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handlePromoteGoldStandard(mission)}
                title="Promouvoir ce livrable comme Gold Standard dans le Grand RAG"
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-amber-300 dark:border-amber-800 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-amber-700 dark:text-amber-300 inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Award className="w-3.5 h-3.5" /> Gold Standard
              </button>
            )}

            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleDeleteMission(mission)}
              title="Supprimer cette mission"
              className="p-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-red-50 dark:hover:bg-red-950/30 text-slate-500 hover:text-red-600 dark:hover:text-red-400 inline-flex items-center"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400">
          <span className="font-medium text-slate-800 dark:text-slate-200">Objectif :</span>{' '}
          {mission.objective}
        </p>

        {(mission.resultSummary?.toLowerCase().includes('credit_exhausted') ||
          mission.resultSummary?.toLowerCase().includes('crédits épuisés') ||
          mission.resultSummary?.toLowerCase().includes('non pénalisé')) && (
          <div className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-xs text-slate-700 dark:text-slate-300">
            Crédit utilisateur épuisé · Agent non pénalisé dans son score, sa ponctualité et son évaluation annuelle.
          </div>
        )}

        {mission.resultSummary && (
          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line bg-slate-50/70 dark:bg-slate-950/50 p-3 rounded-lg border border-slate-200/60 dark:border-slate-800">
            {mission.resultSummary}
          </p>
        )}

        {/* Steps Pipeline */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
          {mission.steps.map((step) => (
            <div
              key={step.index}
              className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 space-y-1 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tabular font-semibold text-sky-700 dark:text-sky-400">
                  Étape {step.index}
                </span>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {step.status === 'awaiting_approval'
                    ? 'Attente accord'
                    : step.status === 'completed'
                      ? 'Exécutée'
                      : step.status}
                </span>
              </div>
              <div className="font-medium text-slate-900 dark:text-slate-100">{step.title}</div>
              {step.output && (
                <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">
                  {step.output}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 studio-enter">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            {uiMode === 'simple'
              ? 'Missions automatiques, suivi par poste & validations'
              : 'Mission Autopilot · Groupement par Poste, Édition & Validations'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Chaque poste créé génère ses missions de départ. Modifiez librement les objectifs, le pays d’intervention, les étapes ou relancez vos agents à tout moment.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('by_agent')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              viewMode === 'by_agent'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" /> Par Poste & Agent
          </button>
          <button
            type="button"
            onClick={() => setViewMode('timeline')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              viewMode === 'timeline'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5" /> File Chronologique
          </button>
        </div>
      </div>

      <form
        onSubmit={handleRunMission}
        className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
          <Play className="w-4 h-4 text-sky-700 dark:text-sky-400" />
          Confier une nouvelle mission à un poste / agent
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Poste & Agent assigné
            </label>
            <select
              value={agentId}
              onChange={(e) => setAgentId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {agents.length === 0 && <option value="">Créez d’abord un poste ou un agent</option>}
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} · {a.roleTitle}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Titre court
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex. : Déclaration TVA & loi de finances"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Pays d’intervention
            </label>
            <CountrySelect
              value={missionCountry}
              onChange={setMissionCountry}
              showCurrency={false}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Déclenchement
            </label>
            <select
              value={triggerType}
              onChange={(e) => setTriggerType(e.target.value as TriggerType)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="one_off">Ponctuelle</option>
              <option value="recurring">Récurrente</option>
              <option value="conditional">Conditionnelle</option>
              <option value="continuous">Continue</option>
              <option value="multi_agent">Multi-agents</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
            Objectif détaillé et livrable attendu
          </label>
          <textarea
            rows={2}
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
            placeholder="Ex. : Vérifier les règles fiscales applicables dans le pays d’intervention, produire le livrable structuré et soumettre à validation humaine."
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
        </div>
        {notice && <p className="text-sm text-sky-700 dark:text-sky-400">{notice}</p>}
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={running || !agentId || !title.trim() || !objective.trim()}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center gap-2 whitespace-nowrap"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {running ? 'Exécution en cours...' : 'Exécuter la mission'}
          </button>
        </div>
      </form>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {(
            [
              { id: 'all', label: `Toutes (${counts.all})` },
              { id: 'awaiting_approval', label: `À approuver (${counts.awaiting})` },
              { id: 'active', label: `Planifiées / Actives (${counts.active})` },
              { id: 'completed', label: `Terminées (${counts.completed})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap font-mono-tabular ${
                statusFilter === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Missions Display */}
      {filteredMissions.length === 0 ? (
        <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center text-sm text-slate-500 dark:text-slate-400">
          Aucune mission correspondante pour ce filtre. Créez un poste ou lancez une nouvelle mission ci-dessus.
        </div>
      ) : viewMode === 'by_agent' ? (
        <div className="space-y-6">
          {missionsByAgent.map(({ agent, items }) => {
            if (items.length === 0) return null;
            const imgUrl = (agent?.avatarConfig as { imageUrl?: string } | undefined)?.imageUrl;
            const perf = agent ? perfMap[agent.id] : undefined;
            const remainingTasks =
              perf?.remainingUnfinishedTasks ??
              items.filter((m) => m.status !== 'completed' && m.status !== 'cancelled').length;
            const rewardLabel =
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
              <section key={agent?.id || 'unassigned'} className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-3">
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={agent?.name || 'Agent'}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 flex items-center justify-center">
                        <BriefcaseBusiness className="w-4 h-4" />
                      </div>
                    )}
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {agent ? `${agent.name} — ${agent.roleTitle}` : 'Missions générales'}
                      </div>
                      {agent && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-tabular">
                          <span>{agent.department} · {items.length} mission(s)</span>
                          <span aria-hidden="true">·</span>
                          <span>{(perf?.serviceHoursLogged ?? 0).toFixed(1)}h de service ({perf?.scheduleSummary || '09:00–18:00'})</span>
                          <span aria-hidden="true">·</span>
                          <span>{remainingTasks} non terminée(s)</span>
                          {perf?.activeTaskTitle && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-700 dark:text-slate-300 font-sans">
                                En cours : {perf.activeTaskTitle}
                              </span>
                            </>
                          )}
                          {perf && (perf.overdueTasksCount ?? 0) > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-700 dark:text-amber-400">
                                {perf.overdueTasksCount} retard(s) ({perf.totalDelayMinutes ?? 0} min)
                              </span>
                            </>
                          )}
                          {perf && (perf.creditBlockedCount ?? 0) > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-600 dark:text-slate-300">
                                {perf.creditBlockedCount} blocage crédit (non pénalisé)
                              </span>
                            </>
                          )}
                          {perf?.globalScore != null && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-sky-700 dark:text-sky-400 font-semibold">
                                Score {perf.globalScore}/100
                              </span>
                            </>
                          )}
                          {rewardLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                                <Award className="w-3 h-3" /> {rewardLabel}
                              </span>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <div className="space-y-3">
                  {items.map((m) => renderMissionCard(m, false))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredMissions.map((mission) => renderMissionCard(mission, true))}
        </div>
      )}

      {/* Centered Viewport Portal Mission Edit Modal */}
      {editingMission &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Éditer mission ${editingMission.title}`}
            onClick={closeEditModal}
            className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-sm overflow-y-auto overscroll-contain"
          >
            <form
              onSubmit={handleSaveMissionEdit}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl max-h-[90dvh] my-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden studio-enter"
            >
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                    Édition complète de la mission
                  </div>
                  <h2 className="text-base sm:text-lg font-display font-semibold text-slate-900 dark:text-slate-100">
                    {editingMission.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={closeEditModal}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Titre de la mission
                    </label>
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      required
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Poste & Agent assigné
                    </label>
                    <select
                      value={editAgentId}
                      onChange={(e) => setEditAgentId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      {agents.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} · {a.roleTitle}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Objectif détaillé & livrable attendu
                  </label>
                  <textarea
                    rows={3}
                    value={editObjective}
                    onChange={(e) => setEditObjective(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Pays d’intervention
                    </label>
                    <CountrySelect
                      value={editCountry}
                      onChange={setEditCountry}
                      showCurrency={false}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Déclenchement
                    </label>
                    <select
                      value={editTriggerType}
                      onChange={(e) => setEditTriggerType(e.target.value as TriggerType)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="one_off">Ponctuelle</option>
                      <option value="recurring">Récurrente</option>
                      <option value="conditional">Conditionnelle</option>
                      <option value="continuous">Continue</option>
                      <option value="multi_agent">Multi-agents</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Classe de risque
                    </label>
                    <select
                      value={editRiskClass}
                      onChange={(e) => setEditRiskClass(e.target.value as RiskClass)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {(['A', 'B', 'C', 'D', 'E'] as RiskClass[]).map((r) => (
                        <option key={r} value={r}>
                          Classe {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Statut
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as MissionStatus)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {(Object.keys(STATUS_LABELS) as MissionStatus[]).map((st) => (
                        <option key={st} value={st}>
                          {STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Replan toggle */}
                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editReplan}
                    onChange={(e) => setEditReplan(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-sky-700"
                  />
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
                      Re-planifier automatiquement les étapes par l’agent selon le nouvel objectif & pays
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                      Si activé (nécessite un fournisseur IA configuré), l’agent recalculera entièrement les étapes, la synthèse et les références réglementaires du pays sélectionné. Laissez décoché pour enregistrer directement vos modifications sans appel IA.
                    </p>
                  </div>
                </label>

                {!editReplan && (
                  <>
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Synthèse / Résultat actuel
                      </label>
                      <textarea
                        rows={2}
                        value={editResultSummary}
                        onChange={(e) => setEditResultSummary(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                    </div>

                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          Étapes de la mission ({editSteps.length})
                        </span>
                        <button
                          type="button"
                          onClick={handleAddStep}
                          className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 font-medium"
                        >
                          <Plus className="w-3.5 h-3.5" /> Ajouter une étape
                        </button>
                      </div>

                      <div className="space-y-2">
                        {editSteps.map((st, idx) => (
                          <div
                            key={`${idx}-${st.index}`}
                            className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono-tabular font-semibold text-sky-700 dark:text-sky-400">
                                Étape {idx + 1}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleMoveStep(idx, -1)}
                                  className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === editSteps.length - 1}
                                  onClick={() => handleMoveStep(idx, 1)}
                                  className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditSteps((prev) =>
                                      prev
                                        .filter((_, i) => i !== idx)
                                        .map((item, i) => ({ ...item, index: i + 1 })),
                                    )
                                  }
                                  className="p-1 rounded border border-slate-200 dark:border-slate-700 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <input
                                type="text"
                                value={st.title}
                                onChange={(e) =>
                                  setEditSteps((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, title: e.target.value } : item,
                                    ),
                                  )
                                }
                                placeholder="Titre de l’étape"
                                className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                              <select
                                value={st.status}
                                onChange={(e) =>
                                  setEditSteps((prev) =>
                                    prev.map((item, i) =>
                                      i === idx
                                        ? {
                                            ...item,
                                            status: e.target.value as MissionStep['status'],
                                          }
                                        : item,
                                    ),
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              >
                                <option value="pending">En attente</option>
                                <option value="awaiting_approval">Attente accord</option>
                                <option value="completed">Exécutée</option>
                                <option value="blocked">Bloquée</option>
                                <option value="skipped">Ignorée</option>
                              </select>
                            </div>
                            <input
                              type="text"
                              value={st.output || ''}
                              onChange={(e) =>
                                setEditSteps((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, output: e.target.value } : item,
                                  ),
                                )
                              }
                              placeholder="Résultat ou consigne de l’étape"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {editError && (
                <div className="mx-5 mb-3 px-3.5 py-2.5 rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 flex items-start gap-2 shrink-0">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{editError}</span>
                </div>
              )}

              <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={closeEditModal}
                  className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-5 py-2 text-xs font-semibold rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center gap-1.5"
                >
                  {savingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {editReplan ? 'Enregistrer et re-planifier' : 'Enregistrer les modifications'}
                </button>
              </div>
            </form>
          </div>,
          document.body,
        )}
    </div>
  );
};

interface StorageViewProps {
  uiMode: UiMode;
  organizationId: string;
  readiness: IntegrationReadiness;
  assets: StorageAsset[];
  planRuntime?: OrganizationPlanRuntime | null;
  onOpenPayments?: () => void;
  onRefresh: () => Promise<void>;
}

export const StorageView: React.FC<StorageViewProps> = ({
  uiMode,
  organizationId,
  readiness,
  assets,
  planRuntime = null,
  onOpenPayments,
  onRefresh,
}) => {
  const [category, setCategory] = useState<AssetCategory>('pdf');
  const [filterCat, setFilterCat] = useState<'all' | AssetCategory>('all');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signedLinkPreview, setSignedLinkPreview] = useState<{ filename: string; url: string } | null>(null);
  const [fullTextQuery, setFullTextQuery] = useState('');
  const [searchingText, setSearchingText] = useState(false);
  const [searchHits, setSearchHits] = useState<
    | {
        id: string;
        filename: string;
        category: string;
        snippet: string;
        viewUrl?: string;
        downloadUrl?: string;
        source: 'vault_asset' | 'desk_deliverable';
        createdAt: string;
      }[]
    | null
  >(null);

  const visibleAssets = useMemo(() => {
    if (filterCat === 'all') return assets;
    return assets.filter((a) => a.category === filterCat);
  }, [assets, filterCat]);

  async function handleFullTextSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = fullTextQuery.trim();
    if (!q) {
      setSearchHits(null);
      return;
    }
    setSearchingText(true);
    setError(null);
    try {
      const res = await apiFetch<{
        results: {
          id: string;
          filename: string;
          category: string;
          snippet: string;
          viewUrl?: string;
          downloadUrl?: string;
          source: 'vault_asset' | 'desk_deliverable';
          createdAt: string;
        }[];
      }>(`/api/assets/search?organizationId=${encodeURIComponent(organizationId)}&q=${encodeURIComponent(q)}`);
      setSearchHits(res.results || []);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de la recherche plein texte.');
    } finally {
      setSearchingText(false);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('organizationId', organizationId);
      formData.append('category', category);

      await apiFetch('/api/assets/upload', {
        method: 'POST',
        body: formData,
        confirmTitle: 'Déposer le fichier dans le coffre sécurisé',
        confirmDescription: `Confirmez le téléversement chiffré de « ${file.name} » (${category}).`,
        successMessage: `« ${file.name} » déposé dans le coffre documentaire.`,
      });
      await onRefresh();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors du téléversement du fichier.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleOpenSignedUrl(assetId: string) {
    setError(null);
    try {
      await confirmAndRunAction(
        {
          title: 'Ouvrir le lien sécurisé du document',
          description: 'Confirmez la génération d’un lien d’accès temporaire chiffré pour ce fichier.',
          successMessage: 'Lien sécurisé généré et document prêt à l’ouverture.',
        },
        async () => {
          const data = await apiFetch<{ signedUrl: string }>(
            `/api/assets/${assetId}/signed-url?organizationId=${encodeURIComponent(organizationId)}`,
          );
          const matchedAsset = assets.find((a) => a.id === assetId);
          setSignedLinkPreview({
            filename: matchedAsset?.filename || 'Document sécurisé',
            url: data.signedUrl,
          });
          const link = document.createElement('a');
          link.href = data.signedUrl;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.click();
        },
      );
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de générer le lien temporaire.');
    }
  }

  async function handleDelete(assetId: string) {
    setError(null);
    try {
      await apiFetch(
        `/api/assets/${assetId}?organizationId=${encodeURIComponent(organizationId)}`,
        { method: 'DELETE' },
      );
      await onRefresh();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de supprimer ce fichier.');
    }
  }

  const vaultAllowed = planRuntime ? Boolean(planRuntime.entitlements?.vaultEnabled) : true;
  const quotaMb = planRuntime?.entitlements?.storageQuotaMb ?? -1;
  const usedMb = assets.reduce((sum, a) => sum + Number(a.sizeBytes || 0), 0) / (1024 * 1024);
  const quotaPct = quotaMb > 0 ? Math.min(100, Math.round((usedMb / quotaMb) * 100)) : 0;
  const quotaBarClass =
    quotaPct >= 90
      ? 'w-full bg-rose-600'
      : quotaPct >= 75
        ? 'w-4/5 bg-amber-500'
        : quotaPct >= 50
          ? 'w-3/5 bg-sky-600'
          : quotaPct >= 25
            ? 'w-1/3 bg-sky-600'
            : quotaPct > 0
              ? 'w-1/12 bg-sky-600'
              : 'w-0 bg-sky-600';

  return (
    <div className="space-y-8 studio-enter">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            {uiMode === 'simple'
              ? 'Coffre fichiers, médias et documents PDF'
              : 'Coffre-fort Documentaire Chiffré · Médias, PDF & Livrables'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Stockage isolé par organisation avec empreinte d’intégrité vérifiée et accès par lien temporaire sécurisé.
          </p>
        </div>

        <div className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-w-[230px] space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono-tabular">
            <span className="text-slate-500 dark:text-slate-400">Quota stockage</span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {usedMb.toFixed(1)} Mo / {formatStorageQuotaLabel(quotaMb)}
            </span>
          </div>
          {quotaMb > 0 && (
            <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div className={`h-full rounded-full transition-all ${quotaBarClass}`} />
            </div>
          )}
        </div>
      </div>

      {!vaultAllowed && (
        <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Lock className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-sm text-slate-800 dark:text-slate-200">
              <p className="font-semibold">Coffre documentaire non inclus dans le forfait « {planRuntime?.planSpec?.name} »</p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                Le téléversement de nouveaux fichiers est réservé aux formules configurées avec le coffre chiffré (ou au Pass 24h).
              </p>
            </div>
          </div>
          {onOpenPayments && (
            <button
              type="button"
              onClick={onOpenPayments}
              className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shrink-0"
            >
              Débloquer ou Pass 24h
            </button>
          )}
        </div>
      )}

      {!readiness.r2StorageReady && (
        <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-sm text-slate-800 dark:text-slate-200">
            <p className="font-medium">Coffre documentaire cloud en attente d’activation</p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              L’administrateur de la plateforme n’a pas encore finalisé la liaison de stockage externe sécurisé pour cet environnement.
            </p>
          </div>
        </div>
      )}

      {signedLinkPreview && (
        <div className="p-3.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/30 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-emerald-900 dark:text-emerald-200">
            Lien temporaire prêt pour <span className="font-semibold">{signedLinkPreview.filename}</span>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={signedLinkPreview.url}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Ouvrir / Télécharger</span>
            </a>
            <button
              type="button"
              onClick={() => setSignedLinkPreview(null)}
              className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 px-2 py-1"
            >
              Fermer
            </button>
          </div>
        </div>
      )}

      <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="sm:w-72">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
            Catégorie du fichier à déposer
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as AssetCategory)}
            disabled={!vaultAllowed}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 disabled:opacity-50"
          >
            <option value="pdf">Document PDF</option>
            <option value="media">Média (image, vidéo, audio)</option>
            <option value="document">Document bureautique (Word/Excel/PPT)</option>
            <option value="deliverable">Livrable agent</option>
            <option value="avatar">Avatar agent</option>
            <option value="copy">Copie scolaire / Examen</option>
          </select>
        </div>

        <label
          className={`px-4 py-2 text-sm font-medium rounded-lg inline-flex items-center gap-2 whitespace-nowrap ${
            vaultAllowed
              ? 'bg-sky-700 hover:bg-sky-800 text-white cursor-pointer'
              : 'bg-slate-200 dark:bg-slate-800 text-slate-500 cursor-not-allowed'
          }`}
        >
          {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : vaultAllowed ? <Upload className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
          <span>{!vaultAllowed ? 'Coffre verrouillé par forfait' : uploading ? 'Envoi sécurisé en cours...' : 'Déposer dans le coffre'}</span>
          <input
            type="file"
            onChange={handleFileSelect}
            disabled={uploading || !vaultAllowed}
            className="sr-only"
          />
        </label>
      </div>

      <form
        onSubmit={handleFullTextSearch}
        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={fullTextQuery}
            onChange={(e) => {
              setFullTextQuery(e.target.value);
              if (!e.target.value.trim()) setSearchHits(null);
            }}
            placeholder="Recherche plein texte dans vos PDF, livrables et documents (ex. TVA, contrat, devis)..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="submit"
            disabled={searchingText}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 inline-flex items-center gap-1.5"
          >
            {searchingText ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            Rechercher dans les PDF
          </button>
          {searchHits !== null && (
            <button
              type="button"
              onClick={() => {
                setFullTextQuery('');
                setSearchHits(null);
              }}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            >
              Effacer
            </button>
          )}
        </div>
      </form>

      {searchHits !== null && (
        <div className="rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/40 dark:bg-sky-950/20 p-4 space-y-3">
          <div className="text-xs font-semibold text-sky-800 dark:text-sky-300">
            Résultats plein texte ({searchHits.length}) pour « {fullTextQuery} »
          </div>
          {searchHits.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Aucun document indexé ne contient ce terme. Déposez un PDF ou générez un livrable pour l’indexer automatiquement.
            </p>
          ) : (
            <div className="space-y-2">
              {searchHits.map((hit) => (
                <div
                  key={`${hit.source}-${hit.id}`}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <span>{hit.filename}</span>
                      <span className="text-[10px] font-mono-tabular px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {hit.source === 'desk_deliverable' ? 'Livrable Bureau' : hit.category}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 line-clamp-2">{hit.snippet}</p>
                  </div>
                  {hit.downloadUrl && (
                    <a
                      href={hit.downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold inline-flex items-center gap-1 shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Ouvrir
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
        {(
          [
            { id: 'all', label: `Tous (${assets.length})` },
            { id: 'pdf', label: 'PDF' },
            { id: 'media', label: 'Médias' },
            { id: 'document', label: 'Documents' },
            { id: 'deliverable', label: 'Livrables' },
            { id: 'copy', label: 'Copies' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilterCat(item.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              filterCat === item.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {visibleAssets.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <FolderArchive className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Aucun fichier enregistré dans cette catégorie pour votre organisation.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {visibleAssets.map((asset) => (
              <div
                key={asset.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
              >
                <div className="flex items-start gap-3">
                  <FileText className="w-5 h-5 text-sky-700 dark:text-sky-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {asset.filename}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                      {asset.category} · {(asset.sizeBytes / 1024).toFixed(1)} Ko · Coffre privé
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleOpenSignedUrl(asset.id)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Ouvrir
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(asset.id)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/30 text-slate-700 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Supprimer
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
