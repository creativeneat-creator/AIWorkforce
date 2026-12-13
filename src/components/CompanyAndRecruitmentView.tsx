import React, { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  Loader2,
  Network,
  Play,
  ShieldAlert,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import type {
  AgentAssignment,
  AgentRecord,
  CompanyBlueprintProposal,
  JobPosition,
  MissionRecord,
  SupportedLanguage,
  UiMode,
  WorkforceMovement,
  WorkforceMovementType,
} from '../shared/types';
import { apiFetch } from '../lib/supabaseClient';

interface CompanyAndRecruitmentProps {
  uiMode: UiMode;
  language: SupportedLanguage;
  organizationId: string;
  country: string;
  agents: AgentRecord[];
  missions: MissionRecord[];
  onRefreshWorkspace: () => Promise<void>;
}

interface Phase2State {
  positions: JobPosition[];
  assignments: AgentAssignment[];
  movements: WorkforceMovement[];
}

export const CompanyAndRecruitmentView: React.FC<CompanyAndRecruitmentProps> = ({
  uiMode,
  language,
  organizationId,
  country,
  agents,
  missions,
  onRefreshWorkspace,
}) => {
  const [phase2, setPhase2] = useState<Phase2State>({ positions: [], assignments: [], movements: [] });
  const [companyDesc, setCompanyDesc] = useState('');
  const [proposal, setProposal] = useState<CompanyBlueprintProposal | null>(null);
  const [loadingBlueprint, setLoadingBlueprint] = useState(false);
  const [recruitingAll, setRecruitingAll] = useState(false);
  const [runningScenario, setRunningScenario] = useState(false);
  const [scenarioResult, setScenarioResult] = useState<{
    directorName: string;
    teamCount: number;
    executiveReport: string;
    verifiedPoints: string[];
    pendingOwnerApprovals: string[];
  } | null>(null);

  // Individual position & recruitment
  const [posTitle, setPosTitle] = useState('');
  const [posDept, setPosDept] = useState('');
  const [posTier, setPosTier] = useState(2);
  const [recruitPosId, setRecruitPosId] = useState('');
  const [recruitName, setRecruitName] = useState('');

  // HR movement controls
  const [moveAgentId, setMoveAgentId] = useState('');
  const [moveType, setMoveType] = useState<WorkforceMovementType>('transferred');
  const [moveTargetPosId, setMoveTargetPosId] = useState('');
  const [moveReplacementId, setMoveReplacementId] = useState('');
  const [moveReason, setMoveReason] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadPhase2() {
    try {
      const data = await apiFetch<Phase2State>(
        `/api/phase2/state?organizationId=${encodeURIComponent(organizationId)}`,
      );
      setPhase2(data);
      if (!recruitPosId && data.positions[0]) setRecruitPosId(data.positions[0].id);
      if (!moveTargetPosId && data.positions[0]) setMoveTargetPosId(data.positions[0].id);
    } catch {
      // handled cleanly by parent workspace
    }
  }

  useEffect(() => {
    loadPhase2();
  }, [organizationId]);

  useEffect(() => {
    if (!moveAgentId && agents[0]) setMoveAgentId(agents[0].id);
  }, [agents, moveAgentId]);

  async function handleGenerateBlueprint(e: React.FormEvent) {
    e.preventDefault();
    if (!companyDesc.trim()) return;
    setLoadingBlueprint(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ blueprint: CompanyBlueprintProposal }>(
        '/api/phase2/company-blueprint',
        {
          method: 'POST',
          body: JSON.stringify({ organizationId, description: companyDesc.trim(), country, language }),
        },
      );
      setProposal(res.blueprint);
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de la génération de l’entreprise.');
    } finally {
      setLoadingBlueprint(false);
    }
  }

  async function handleRecruitBlueprint() {
    if (!proposal) return;
    setRecruitingAll(true);
    setError(null);
    try {
      const res = await apiFetch<{ recruitedCount: number }>(
        '/api/phase2/company-recruit-blueprint',
        {
          method: 'POST',
          body: JSON.stringify({ organizationId, blueprint: proposal }),
        },
      );
      setNotice(`${res.recruitedCount} postes et agents recrutés avec organigramme, horaires et avatars.`);
      setProposal(null);
      setCompanyDesc('');
      await Promise.all([loadPhase2(), onRefreshWorkspace()]);
    } catch (err: any) {
      setError(err?.message || 'Échec du recrutement collectif.');
    } finally {
      setRecruitingAll(false);
    }
  }

  async function handleRunCommunicationAgencyScenario() {
    setRunningScenario(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{
        director: { name: string };
        teamCount: number;
        report: {
          executiveReport: string;
          verifiedPoints: string[];
          pendingOwnerApprovals: string[];
        };
      }>('/api/phase2/scenario-communication-agency', {
        method: 'POST',
        body: JSON.stringify({ organizationId, language }),
      });
      setScenarioResult({
        directorName: res.director.name,
        teamCount: res.teamCount,
        ...res.report,
      });
      await Promise.all([loadPhase2(), onRefreshWorkspace()]);
    } catch (err: any) {
      setError(err?.message || 'Erreur lors du scénario Agence de Communication.');
    } finally {
      setRunningScenario(false);
    }
  }

  async function handleCreatePosition(e: React.FormEvent) {
    e.preventDefault();
    if (!posTitle.trim() || !posDept.trim()) return;
    setError(null);
    try {
      await apiFetch('/api/phase2/positions', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          title: posTitle.trim(),
          department: posDept.trim(),
          hierarchyTier: posTier,
          requiresHumanEscalation: posTier === 1,
        }),
      });
      setPosTitle('');
      setPosDept('');
      await loadPhase2();
    } catch (err: any) {
      setError(err?.message || 'Erreur création de poste.');
    }
  }

  async function handleRecruitSingle(e: React.FormEvent) {
    e.preventDefault();
    if (!recruitPosId || !recruitName.trim()) return;
    setError(null);
    try {
      const pos = phase2.positions.find((p) => p.id === recruitPosId);
      await apiFetch('/api/phase2/recruit', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          positionId: recruitPosId,
          agentName: recruitName.trim(),
          roleTitle: pos?.title || 'Agent',
          department: pos?.department || 'Opérations',
        }),
      });
      setRecruitName('');
      await Promise.all([loadPhase2(), onRefreshWorkspace()]);
    } catch (err: any) {
      setError(err?.message || 'Erreur recrutement.');
    }
  }

  async function handleMovement(e: React.FormEvent) {
    e.preventDefault();
    if (!moveAgentId) return;
    setError(null);
    try {
      await apiFetch('/api/phase2/movements', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          agentId: moveAgentId,
          movementType: moveType,
          toPositionId: moveType === 'transferred' ? moveTargetPosId : null,
          replacementAgentId: moveType === 'substituted' ? moveReplacementId : null,
          reason: moveReason.trim() || 'Ajustement organisationnel',
        }),
      });
      setMoveReason('');
      setNotice('Mouvement RH enregistré avec conservation intégrale des documents et historiques.');
      await Promise.all([loadPhase2(), onRefreshWorkspace()]);
    } catch (err: any) {
      setError(err?.message || 'Erreur mouvement RH.');
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {uiMode === 'simple'
              ? 'Construire votre entreprise et recruter vos agents'
              : 'AI Company Builder, Recrutement Universel & Charge'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Décrivez une structure pour générer l’organigramme complet, recrutez individuellement ou collectivement, et gérez les transferts, remplacements et suspensions sans jamais perdre les livrables.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRunCommunicationAgencyScenario}
          disabled={runningScenario}
          className="px-4 py-2 text-sm font-medium rounded-lg border border-sky-700 text-sky-800 dark:text-sky-300 dark:border-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/40 inline-flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          {runningScenario ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          {runningScenario ? 'Orchestration en cours...' : 'Tester scénario Agence de Communication'}
        </button>
      </div>

      {notice && <p className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      {/* Scenario Executive Report (Addendum §L) */}
      {scenarioResult && (
        <div className="p-6 rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/20 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Rapport de direction · {scenarioResult.directorName} ({scenarioResult.teamCount} équipiers exécutés)
            </h2>
            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" /> Exécution réelle terminée
            </span>
          </div>
          <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-line">
            {scenarioResult.executiveReport}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                Livrables vérifiés par la direction
              </div>
              <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                {scenarioResult.verifiedPoints.map((pt, i) => (
                  <li key={i}>{pt}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="font-semibold text-amber-800 dark:text-amber-300 mb-1">
                Actions externes en attente d’approbation propriétaire
              </div>
              <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                {scenarioResult.pendingOwnerApprovals.map((pt, i) => (
                  <li key={i}>{pt}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* AI Company Builder */}
      <form
        onSubmit={handleGenerateBlueprint}
        className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Building2 className="w-5 h-5 text-sky-700 dark:text-sky-400" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            AI Company Builder
          </h2>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={companyDesc}
            onChange={(e) => setCompanyDesc(e.target.value)}
            placeholder="Ex. : Une agence de communication digitale avec direction marketing, graphisme, vidéo, social media et développement web"
            className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={loadingBlueprint || !companyDesc.trim()}
            className="px-4 py-2.5 text-sm font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center gap-2 whitespace-nowrap"
          >
            {loadingBlueprint ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Proposer l’organigramme
          </button>
        </div>

        {proposal && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {proposal.companyName}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">{proposal.summary}</p>
              </div>
              <button
                type="button"
                onClick={handleRecruitBlueprint}
                disabled={recruitingAll}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                {recruitingAll ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                Recruter toute l’équipe ({proposal.positions.reduce((s, p) => s + p.headcount, 0)} agents)
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {proposal.positions.map((pos, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-slate-100">
                    <span>
                      {pos.title} (×{pos.headcount})
                    </span>
                    <span>Niveau {pos.hierarchyTier}</span>
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    {pos.department}
                    {pos.reportsToTitle ? ` · Rattaché à : ${pos.reportsToTitle}` : ''}
                  </div>
                  {pos.requiresHumanEscalation && (
                    <div className="text-amber-700 dark:text-amber-400 inline-flex items-center gap-1">
                      <ShieldAlert className="w-3.5 h-3.5" /> Escalade humaine obligatoire
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </form>

      {/* Org Chart & Real Workload Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex items-center gap-2">
            <Network className="w-5 h-5 text-sky-700 dark:text-sky-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Postes, Organigramme & Charge réelle ({phase2.positions.length} postes)
            </h2>
          </div>

          {phase2.positions.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Aucun poste créé. Générez une entreprise ci-dessus, exécutez le scénario Agence de Communication ou créez un poste manuellement.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {phase2.positions.map((pos) => {
                const posAssigns = phase2.assignments.filter(
                  (a) => a.positionId === pos.id && a.status === 'active',
                );
                return (
                  <div key={pos.id} className="py-3 space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {pos.title}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                        {pos.department} · Niv. {pos.hierarchyTier} · {posAssigns.length}/{pos.headcountTarget}
                      </span>
                    </div>
                    {posAssigns.length > 0 && (
                      <div className="flex flex-wrap gap-3 text-xs text-slate-600 dark:text-slate-400">
                        {posAssigns.map((a) => {
                          const ag = agents.find((x) => x.id === a.agentId);
                          const missionCount = missions.filter((m) => m.agentId === a.agentId).length;
                          const pendingCount = missions.filter(
                            (m) => m.agentId === a.agentId && m.status === 'awaiting_approval',
                          ).length;
                          return (
                            <span key={a.id} className="font-mono-tabular">
                              {ag?.name || 'Agent'} ({missionCount} missions, {pendingCount} en attente)
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Individual Position + Recruitment + HR Lifecycle */}
        <div className="lg:col-span-5 space-y-6">
          <form
            onSubmit={handleCreatePosition}
            className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Créer un poste & Recruter
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={posTitle}
                onChange={(e) => setPosTitle(e.target.value)}
                placeholder="Intitulé du poste"
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                value={posDept}
                onChange={(e) => setPosDept(e.target.value)}
                placeholder="Département"
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <select
                value={posTier}
                onChange={(e) => setPosTier(Number(e.target.value))}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value={1}>Niveau 1 (Direction)</option>
                <option value={2}>Niveau 2 (Responsable)</option>
                <option value={3}>Niveau 3 (Opérationnel)</option>
              </select>
              <button
                type="submit"
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Créer poste
              </button>
            </div>
          </form>

          {phase2.positions.length > 0 && (
            <form
              onSubmit={handleRecruitSingle}
              className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
            >
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recruter sur un poste existant
              </h3>
              <select
                value={recruitPosId}
                onChange={(e) => setRecruitPosId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {phase2.positions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.department})
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={recruitName}
                  onChange={(e) => setRecruitName(e.target.value)}
                  placeholder="Nom de l’agent recruté"
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <button
                  type="submit"
                  className="px-3 py-2 text-xs font-medium rounded-lg bg-sky-700 text-white hover:bg-sky-800"
                >
                  Recruter
                </button>
              </div>
            </form>
          )}

          {/* HR Lifecycle Movements */}
          {agents.length > 0 && (
            <form
              onSubmit={handleMovement}
              className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
            >
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Mouvements RH (sans perte d’historique)
                </h3>
              </div>
              <select
                value={moveAgentId}
                onChange={(e) => setMoveAgentId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.status})
                  </option>
                ))}
              </select>
              <select
                value={moveType}
                onChange={(e) => setMoveType(e.target.value as WorkforceMovementType)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="transferred">Transférer vers un autre poste</option>
                <option value="substituted">Remplacer par un autre agent</option>
                <option value="suspended">Suspendre temporairement</option>
                <option value="reactivated">Réactiver</option>
                <option value="archived">Archiver (conserve les livrables)</option>
              </select>

              {moveType === 'transferred' && (
                <select
                  value={moveTargetPosId}
                  onChange={(e) => setMoveTargetPosId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {phase2.positions.map((p) => (
                    <option key={p.id} value={p.id}>
                      Nouveau poste : {p.title}
                    </option>
                  ))}
                </select>
              )}

              {moveType === 'substituted' && (
                <select
                  value={moveReplacementId}
                  onChange={(e) => setMoveReplacementId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="">Choisir le remplaçant</option>
                  {agents
                    .filter((a) => a.id !== moveAgentId)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                </select>
              )}

              <input
                type="text"
                value={moveReason}
                onChange={(e) => setMoveReason(e.target.value)}
                placeholder="Motif du mouvement"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                className="w-full px-3 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
              >
                Valider le mouvement RH
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Workforce Movement History */}
      {phase2.movements.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Historique des mouvements et affectations ({phase2.movements.length})
            </h2>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
            {phase2.movements.slice(0, 12).map((mov) => {
              const ag = agents.find((a) => a.id === mov.agentId);
              return (
                <div key={mov.id} className="px-5 py-3 flex items-center justify-between gap-4">
                  <div>
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {ag?.name || 'Agent'}
                    </span>{' '}
                    · {mov.movementType} · {mov.reason}
                  </div>
                  <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                    {new Date(mov.createdAt).toLocaleString('fr-FR')}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
