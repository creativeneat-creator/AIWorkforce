import React, { useState } from 'react';
import { Bot, Briefcase, Loader2, MessagesSquare, Plus, ShieldAlert, Sparkles, Target } from 'lucide-react';
import type {
  AgentRecord,
  AgentStatus,
  AutonomyLevel,
  MissionRecord,
  ProfessionDefinition,
  RiskClass,
  SkillDefinition,
  SupportedLanguage,
  UiMode,
} from '../shared/types';
import { AUTONOMY_LABELS, RISK_LABELS } from '../lib/i18n';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';

interface AgentsViewProps {
  uiMode: UiMode;
  language: SupportedLanguage;
  organizationId: string;
  agents: AgentRecord[];
  professions: ProfessionDefinition[];
  missions?: MissionRecord[];
  onRefresh: () => Promise<void>;
  onOpenAgentDesk?: (agentId: string) => void;
}

export const AgentsView: React.FC<AgentsViewProps> = ({
  uiMode,
  language,
  organizationId,
  agents,
  professions,
  missions = [],
  onRefresh,
  onOpenAgentDesk,
}) => {
  const [prompt, setPrompt] = useState('');
  const [selectedProfessionId, setSelectedProfessionId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [newFact, setNewFact] = useState('');

  const selectedAgent = agents.find((a) => a.id === selectedAgentId) || agents[0] || null;

  async function handleDesignWithUAIE(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim()) return;
    setLoading(true);
    setError(null);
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

      {/* Builder Form */}
      <form
        onSubmit={handleDesignWithUAIE}
        className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
      >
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
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading || !prompt.trim()}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {loading ? 'Conception en cours...' : 'Créer l’agent'}
          </button>
        </div>
      </form>

      {/* Agents list + Agent OS Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Effectif IA ({agents.length})
          </h2>
          {agents.length === 0 ? (
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-500 dark:text-slate-400">
              Aucun agent créé dans cette organisation. Utilisez le formulaire ci-dessus pour créer votre premier agent.
            </div>
          ) : (
            agents.map((agent) => {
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
                    <option value="archived">Statut : Archivé</option>
                  </select>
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
              Sélectionnez ou créez un agent pour inspecter son espace Agent OS.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface ProfessionsViewProps {
  uiMode: UiMode;
  language: SupportedLanguage;
  organizationId: string;
  professions: ProfessionDefinition[];
  skills: SkillDefinition[];
  onRefresh: () => Promise<void>;
  onLaunchProfessionWorkspace?: (professionId: string) => void;
}

export const ProfessionsView: React.FC<ProfessionsViewProps> = ({
  uiMode,
  language,
  organizationId,
  professions,
  skills,
  onRefresh,
  onLaunchProfessionWorkspace,
}) => {
  const [instruction, setInstruction] = useState('');
  const [domain, setDomain] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGenerateProfession(e: React.FormEvent) {
    e.preventDefault();
    if (!instruction.trim()) return;
    setLoading(true);
    setError(null);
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
      await onRefresh();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de la création du métier.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
          {uiMode === 'simple'
            ? 'Métiers et savoir-faire de la plateforme'
            : 'Universal Profession Creator & Skill Engine'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Créez librement n’importe quel métier à partir d’une description : la plateforme identifie responsabilités, tâches, logiciels, permissions et garde-fous réglementaires.
        </p>
      </div>

      <form
        onSubmit={handleGenerateProfession}
        className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Décrivez le nouveau métier à structurer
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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {professions.map((prof) => (
          <div
            key={prof.id}
            className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {prof.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {prof.domain} · {prof.category} · v{prof.version}
                </p>
              </div>
              {prof.isRegulated && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400 shrink-0">
                  <ShieldAlert className="w-3.5 h-3.5" /> Réglementé
                </span>
              )}
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">{prof.description}</p>
            {prof.guardrailPolicy && (
              <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 p-2.5 rounded-lg">
                Garde-fou obligatoire : {prof.guardrailPolicy}
              </p>
            )}
            <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <span className="font-medium text-slate-700 dark:text-slate-300">Responsabilités : </span>
                {prof.responsibilities.slice(0, 2).join(' · ')}
              </div>
              <div>
                <span className="font-medium text-slate-700 dark:text-slate-300">Logiciels : </span>
                {prof.softwareRequired.join(', ') || 'Aucun logiciel spécifique'}
              </div>
              {onLaunchProfessionWorkspace &&
                (prof.id === 'sys-prof-home-tutor' ||
                  prof.id === 'sys-prof-teacher-assistant' ||
                  prof.slug?.toLowerCase().includes('tutor') ||
                  prof.slug?.toLowerCase().includes('teacher') ||
                  prof.slug?.toLowerCase().includes('repetiteur') ||
                  prof.slug?.toLowerCase().includes('enseignant') ||
                  prof.domain?.toLowerCase().includes('educat') ||
                  prof.domain?.toLowerCase().includes('pedagog') ||
                  prof.title?.toLowerCase().includes('répétiteur') ||
                  prof.title?.toLowerCase().includes('enseignant')) && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => onLaunchProfessionWorkspace(prof.id)}
                      className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                    >
                      Ouvrir l’espace métier & pédagogique →
                    </button>
                  </div>
                )}
            </div>
          </div>
        ))}
      </div>

      {/* Skill Engine Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Compétences structurées ({skills.length})
          </h2>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {skills.map((skill) => (
            <div key={skill.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {skill.name}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {skill.category} · {skill.description}
                </div>
              </div>
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300 shrink-0">
                {uiMode === 'simple'
                  ? RISK_LABELS[skill.riskClass]?.simple
                  : RISK_LABELS[skill.riskClass]?.expert}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
