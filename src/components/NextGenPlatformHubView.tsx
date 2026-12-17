import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  Brain,
  CheckCircle2,
  Clock,
  Code2,
  Database,
  Globe,
  Layers,
  Loader2,
  Network,
  Phone,
  Play,
  Plus,
  Radio,
  Search,
  Sparkles,
  Store,
  Terminal,
  UserPlus,
  Workflow,
} from 'lucide-react';
import type {
  AgentRecord,
  AgentSwarmRunRecord,
  CloudSandboxRunResult,
  MemoryGraphEdge,
  MemoryGraphNode,
  MemoryGraphNodeType,
  NextGenEconomyPolicy,
  ProactiveJobRecord,
  SemanticSearchHit,
  SupportedLanguage,
  TalentStoreListing,
  UiMode,
  VoiceCallLogRecord,
} from '../shared/types';
import { apiFetch } from '../lib/supabaseClient';
import { emitGlobalToast } from '../lib/actionConfirmBus';
import { formatCurrencyAmount, type SupportedCurrency } from '../lib/localeCurrency';
import { LiveVoiceCallModal } from './LiveVoiceCallModal';

interface NextGenPlatformHubViewProps {
  uiMode: UiMode;
  currency?: SupportedCurrency;
  language?: SupportedLanguage;
  organizationId: string;
  organizationName: string;
  agents: AgentRecord[];
  onRefreshWorkspace: () => Promise<void>;
}

type HubTab = 'swarms' | 'sandbox' | 'voice' | 'rag_graph' | 'talent_store';

interface SwarmTemplate {
  id: string;
  title: string;
  category: string;
  description: string;
  defaultObjective: string;
}

export const NextGenPlatformHubView: React.FC<NextGenPlatformHubViewProps> = ({
  uiMode,
  currency = 'XOF',
  language = 'fr',
  organizationId,
  organizationName,
  agents,
  onRefreshWorkspace,
}) => {
  const zeroCostLabel = formatCurrencyAmount(0, currency, language);
  const [activeTab, setActiveTab] = useState<HubTab>('swarms');
  const [policy, setPolicy] = useState<NextGenEconomyPolicy | null>(null);
  const [economyChoice, setEconomyChoice] = useState<'eco' | 'paid'>('eco');
  const [choiceInitialized, setChoiceInitialized] = useState(false);

  // Swarms & Queue state
  const [swarmTemplates, setSwarmTemplates] = useState<SwarmTemplate[]>([]);
  const [swarmRuns, setSwarmRuns] = useState<AgentSwarmRunRecord[]>([]);
  const [selectedSwarmId, setSelectedSwarmId] = useState('swarm-lead-to-cash');
  const [swarmObjective, setSwarmObjective] = useState('');
  const [runningSwarm, setRunningSwarm] = useState(false);

  const [proactiveJobs, setProactiveJobs] = useState<ProactiveJobRecord[]>([]);
  const [newJobTitle, setNewJobTitle] = useState('');
  const [newJobPrompt, setNewJobPrompt] = useState('');
  const [newJobCron, setNewJobCron] = useState('60');
  const [newJobAgentId, setNewJobAgentId] = useState('');

  // Sandbox state
  const [sandboxLang, setSandboxLang] = useState<'javascript' | 'python' | 'web_probe'>('javascript');
  const [sandboxTitle, setSandboxTitle] = useState('Calcul marge commerciale & TVA');
  const [sandboxCode, setSandboxCode] = useState(
    `const ventes = [125000, 89000, 340000];\nconst totalHT = ventes.reduce((a, b) => a + b, 0);\nconst tva = Math.round(totalHT * 0.18);\nconsole.log('Total HT (XOF):', totalHT, '| TVA 18%:', tva);\nreturn { totalHT, tva, totalTTC: totalHT + tva };`,
  );
  const [sandboxRuns, setSandboxRuns] = useState<CloudSandboxRunResult[]>([]);
  const [runningSandbox, setRunningSandbox] = useState(false);

  // Voice & Telephony state
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [voiceModalTab, setVoiceModalTab] = useState<'duplex' | 'twilio'>('duplex');
  const [selectedVoiceAgentId, setSelectedVoiceAgentId] = useState('');
  const [voiceCalls, setVoiceCalls] = useState<VoiceCallLogRecord[]>([]);

  // RAG & Memory Graph state
  const [ragQuery, setRagQuery] = useState('');
  const [ragHits, setRagHits] = useState<SemanticSearchHit[]>([]);
  const [searchingRag, setSearchingRag] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docContent, setDocContent] = useState('');
  const [indexingDoc, setIndexingDoc] = useState(false);
  const [graphNodes, setGraphNodes] = useState<MemoryGraphNode[]>([]);
  const [graphEdges, setGraphEdges] = useState<MemoryGraphEdge[]>([]);
  const [relSource, setRelSource] = useState('');
  const [relSourceType, setRelSourceType] = useState<MemoryGraphNodeType>('client');
  const [relName, setRelName] = useState('prefere_canal');
  const [relTarget, setRelTarget] = useState('');
  const [relTargetType, setRelTargetType] = useState<MemoryGraphNodeType>('topic');

  // Talent Store state
  const [talentListings, setTalentListings] = useState<TalentStoreListing[]>([]);
  const [talentQuery, setTalentQuery] = useState('');
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [pubTitle, setPubTitle] = useState('');
  const [pubRole, setPubRole] = useState('');
  const [pubSector, setPubSector] = useState('');
  const [pubDesc, setPubDesc] = useState('');
  const [pubPrompt, setPubPrompt] = useState('');
  const [pubPrice, setPubPrice] = useState('0');

  const loadAllHubData = useCallback(async () => {
    if (!organizationId) return;
    try {
      const [policyRes, tplRes, swarmRes, queueRes, sbxRes, callsRes, graphRes, talentRes] =
        await Promise.all([
          apiFetch<{ policy: NextGenEconomyPolicy }>(
            `/api/nextgen/economy-policy?organizationId=${encodeURIComponent(organizationId)}`,
          ),
          apiFetch<{ templates: SwarmTemplate[] }>('/api/nextgen/swarms/templates'),
          apiFetch<{ runs: AgentSwarmRunRecord[] }>(
            `/api/nextgen/swarms/runs?organizationId=${encodeURIComponent(organizationId)}`,
          ),
          apiFetch<{ jobs: ProactiveJobRecord[] }>(
            `/api/nextgen/queue?organizationId=${encodeURIComponent(organizationId)}`,
          ),
          apiFetch<{ runs: CloudSandboxRunResult[] }>(
            `/api/nextgen/sandbox/runs?organizationId=${encodeURIComponent(organizationId)}`,
          ),
          apiFetch<{ calls: VoiceCallLogRecord[] }>(
            `/api/nextgen/voice/calls?organizationId=${encodeURIComponent(organizationId)}`,
          ),
          apiFetch<{ nodes: MemoryGraphNode[]; edges: MemoryGraphEdge[] }>(
            `/api/nextgen/memory-graph?organizationId=${encodeURIComponent(organizationId)}`,
          ),
          apiFetch<{ listings: TalentStoreListing[] }>(
            `/api/nextgen/talent-store?q=${encodeURIComponent(talentQuery)}`,
          ),
        ]);
      setPolicy(policyRes.policy || null);
      if (!choiceInitialized && policyRes.policy) {
        setEconomyChoice(
          policyRes.policy.isFreePlan && !policyRes.policy.hasPersonalGeminiByomKey ? 'eco' : 'paid',
        );
        setChoiceInitialized(true);
      }
      setSwarmTemplates(tplRes.templates || []);
      setSwarmRuns(swarmRes.runs || []);
      setProactiveJobs(queueRes.jobs || []);
      setSandboxRuns(sbxRes.runs || []);
      setVoiceCalls(callsRes.calls || []);
      setGraphNodes(graphRes.nodes || []);
      setGraphEdges(graphRes.edges || []);
      setTalentListings(talentRes.listings || []);
    } catch {
      // non-blocking initial load
    }
  }, [organizationId, talentQuery, choiceInitialized]);

  useEffect(() => {
    void loadAllHubData();
  }, [loadAllHubData]);

  const handleRunSwarm = async () => {
    setRunningSwarm(true);
    try {
      const res = await apiFetch<{ run: AgentSwarmRunRecord }>('/api/nextgen/swarms/run', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          templateId: selectedSwarmId,
          objective: swarmObjective.trim() || undefined,
          mode: economyChoice === 'eco' ? 'eco_only' : 'standard_paid',
        }),
      });
      setSwarmRuns((prev) => [res.run, ...prev]);
      emitGlobalToast({
        type: 'success',
        title: 'Essaim exécuté',
        message: `Essaim « ${res.run.title} » exécuté (${res.run.creditsCharged || 0} cr.).`,
      });
      void loadAllHubData();
    } catch (err: any) {
      emitGlobalToast({
        type: 'error',
        title: 'Erreur essaim',
        message: err?.message || 'Erreur lancement essaim.',
      });
    } finally {
      setRunningSwarm(false);
    }
  };

  const handleEnqueueJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newJobTitle.trim()) return;
    try {
      const res = await apiFetch<{ job: ProactiveJobRecord }>('/api/nextgen/queue', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          agentId: newJobAgentId || null,
          jobType: 'custom_mission',
          title: newJobTitle.trim(),
          prompt: newJobPrompt.trim() || newJobTitle.trim(),
          executionMode: economyChoice === 'eco' ? 'eco_only' : 'standard_paid',
          cronMinutes: Number(newJobCron) > 0 ? Number(newJobCron) : null,
        }),
      });
      setProactiveJobs((prev) => [res.job, ...prev]);
      setNewJobTitle('');
      setNewJobPrompt('');
      emitGlobalToast({
        type: 'success',
        title: 'File proactive',
        message: 'Tâche proactive enregistrée dans la file durable.',
      });
    } catch (err: any) {
      emitGlobalToast({
        type: 'error',
        title: 'Planification impossible',
        message: err?.message || 'Impossible de planifier la tâche.',
      });
    }
  };

  const handleRunJobNow = async (jobId: string) => {
    try {
      const res = await apiFetch<{ job: ProactiveJobRecord }>(
        `/api/nextgen/queue/${encodeURIComponent(jobId)}/run-now`,
        {
          method: 'POST',
          body: JSON.stringify({ organizationId }),
        },
      );
      setProactiveJobs((prev) => prev.map((j) => (j.id === jobId ? res.job : j)));
      emitGlobalToast({
        type: 'success',
        title: 'Tâche exécutée',
        message: `Tâche « ${res.job.title} » exécutée.`,
      });
    } catch (err: any) {
      emitGlobalToast({
        type: 'error',
        title: 'Erreur exécution tâche',
        message: err?.message || 'Erreur exécution tâche proactive.',
      });
    }
  };

  const handleRunSandbox = async () => {
    setRunningSandbox(true);
    try {
      const res = await apiFetch<{ run: CloudSandboxRunResult }>('/api/nextgen/sandbox/run', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          language: sandboxLang,
          title: sandboxTitle,
          codeOrUrl: sandboxCode,
        }),
      });
      setSandboxRuns((prev) => [res.run, ...prev]);
      emitGlobalToast({
        type: res.run.status === 'completed' ? 'success' : 'error',
        title: 'Cloud Sandbox 24/7',
        message:
          res.run.status === 'completed'
            ? `Sandbox terminé en ${res.run.durationMs} ms.`
            : `Exécution ${res.run.status}`,
      });
    } catch (err: any) {
      emitGlobalToast({
        type: 'error',
        title: 'Erreur Sandbox Cloud',
        message: err?.message || 'Erreur Sandbox Cloud.',
      });
    } finally {
      setRunningSandbox(false);
    }
  };

  const handleIndexDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || !docContent.trim()) return;
    setIndexingDoc(true);
    try {
      const res = await apiFetch<{ title: string; vectorBackend: string; billingMode: string; dimensions: number }>(
        '/api/nextgen/rag/index',
        {
          method: 'POST',
          body: JSON.stringify({
            organizationId,
            title: docTitle.trim(),
            content: docContent.trim(),
            mode: economyChoice === 'eco' ? 'eco' : 'premium',
          }),
        },
      );
      setDocTitle('');
      setDocContent('');
      emitGlobalToast({
        type: 'success',
        title: 'Indexation vectorielle',
        message: `Document indexé (${res.billingMode === 'eco_zero_cost' ? `${zeroCostLabel} Éco` : res.billingMode === 'byom_zero_cost' ? `${zeroCostLabel} BYOM` : 'Crédits'}).`,
      });
    } catch (err: any) {
      emitGlobalToast({
        type: 'error',
        title: 'Erreur indexation',
        message: err?.message || 'Erreur indexation vectorielle.',
      });
    } finally {
      setIndexingDoc(false);
    }
  };

  const handleSearchRag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ragQuery.trim()) return;
    setSearchingRag(true);
    try {
      const res = await apiFetch<{ hits: SemanticSearchHit[] }>('/api/nextgen/rag/search', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          queryText: ragQuery.trim(),
          mode: economyChoice === 'eco' ? 'eco' : 'premium',
        }),
      });
      setRagHits(res.hits || []);
    } catch (err: any) {
      emitGlobalToast({
        type: 'error',
        title: 'Recherche vectorielle',
        message: err?.message || 'Erreur recherche vectorielle.',
      });
    } finally {
      setSearchingRag(false);
    }
  };

  const handleAddGraphRelation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!relSource.trim() || !relTarget.trim() || !relName.trim()) return;
    try {
      await apiFetch('/api/nextgen/memory-graph', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          sourceLabel: relSource.trim(),
          sourceType: relSourceType,
          relation: relName.trim(),
          targetLabel: relTarget.trim(),
          targetType: relTargetType,
        }),
      });
      setRelSource('');
      setRelTarget('');
      await loadAllHubData();
      emitGlobalToast({
        type: 'success',
        title: 'Graphe Mémoire',
        message: 'Relation ajoutée au Graphe Mémoire.',
      });
    } catch (err: any) {
      emitGlobalToast({
        type: 'error',
        title: 'Erreur Graphe Mémoire',
        message: err?.message || 'Erreur graphe mémoire.',
      });
    }
  };

  const handleInstallTalent = async (listing: TalentStoreListing) => {
    setInstallingId(listing.id);
    try {
      const res = await apiFetch<{ agent: AgentRecord }>(`/api/nextgen/talent-store/${listing.id}/install`, {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      emitGlobalToast({
        type: 'success',
        title: 'Talent Store',
        message: `${res.agent.name} recruté dans votre équipe !`,
      });
      await Promise.all([onRefreshWorkspace(), loadAllHubData()]);
    } catch (err: any) {
      emitGlobalToast({
        type: 'error',
        title: 'Recrutement impossible',
        message: err?.message || 'Impossible d’embaucher ce profil.',
      });
    } finally {
      setInstallingId(null);
    }
  };

  const handlePublishTalent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/nextgen/talent-store', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          authorName: organizationName,
          title: pubTitle,
          roleTitle: pubRole,
          department: 'Opérations & Conseil',
          sector: pubSector || 'Entreprise',
          description: pubDesc,
          expertSystemPrompt: pubPrompt,
          monthlyPriceEur: Number(pubPrice) || 0,
        }),
      });
      setShowPublishModal(false);
      setPubTitle('');
      setPubRole('');
      setPubDesc('');
      setPubPrompt('');
      emitGlobalToast({
        type: 'success',
        title: 'Talent Store',
        message: 'Votre profil IA a été publié sur le Talent Store.',
      });
      await loadAllHubData();
    } catch (err: any) {
      emitGlobalToast({
        type: 'error',
        title: 'Publication impossible',
        message: err?.message || 'Erreur publication.',
      });
    }
  };

  const selectedVoiceAgent = agents.find((a) => a.id === selectedVoiceAgentId) || agents[0] || null;
  const nodeById = new Map(graphNodes.map((n) => [n.id, n]));

  return (
    <div className="space-y-6 studio-enter">
      {/* Header */}
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5 space-y-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 text-xs font-semibold mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Moteurs Autonomes Nouvelle Génération · Haute Disponibilité 24/7</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            {uiMode === 'simple'
              ? 'Labo Autonomie, Voix Live & Talent Store'
              : 'Essaims Multi-Agents, Cloud Sandbox 24/7, Voix Duplex, Recherche Sémantique & Talent Store'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Exécutez vos tâches en continu 24h/24, orchestrez des essaims d’agents, appelez en audio temps réel et recrutez des profils certifiés.
          </p>
        </div>

        {/* Visible Mode Économie vs Mode Standard (Crédits) Selector */}
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
              <span>Contrôle Transparent des Coûts IA :</span>
              {policy && (
                <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono-tabular text-[11px]">
                  Forfait {policy.planName} · Solde {policy.availableCredits} cr. · Essaims aujourd’hui :{' '}
                  {policy.swarmsUsedToday}/{policy.isFreePlan ? policy.swarmsDailyFreeLimit : '∞'}
                </span>
              )}
              {policy?.hasPersonalGeminiByomKey && (
                <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[11px]">
                  Clé IA personnelle (BYOM) active ({zeroCostLabel} serveur)
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {economyChoice === 'eco'
                ? `Mode Économie (${zeroCostLabel}) actif : Voix Navigateur gratuite, recherche locale rapide, Pool Gratuit / BYOM uniquement sans bascule payante automatique.`
                : 'Mode Standard / Premium actif : Voix Live HD, recherche sémantique haute précision avec cache et essaims avec repli serveur garanti.'}
            </p>
          </div>

          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 shrink-0 self-start lg:self-auto">
            <button
              type="button"
              onClick={() => setEconomyChoice('eco')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                economyChoice === 'eco'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              Mode Économie ({zeroCostLabel})
            </button>
            <button
              type="button"
              onClick={() => setEconomyChoice('paid')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                economyChoice === 'paid'
                  ? 'bg-sky-700 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              Mode Premium (Crédits / BYOM)
            </button>
          </div>
        </div>

        {/* Segmented tabs */}
        <div className="flex flex-wrap gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl w-fit">
          {[
            { id: 'swarms', label: 'Essaims & File Proactive', icon: Workflow },
            { id: 'sandbox', label: 'Cloud Sandbox 24/7', icon: Terminal },
            { id: 'voice', label: 'Voix Duplex & Téléphone', icon: Radio },
            { id: 'rag_graph', label: 'Mémoire Graphe & Recherche', icon: Brain },
            { id: 'talent_store', label: 'Talent Store', icon: Store },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as HubTab)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: SWARMS & PROACTIVE QUEUE */}
      {activeTab === 'swarms' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Swarm launcher */}
          <div className="xl:col-span-7 space-y-4">
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Workflow className="w-4 h-4 text-sky-600" />
                  Lancer un Essaim Multi-Agents (Collaboration Automatique)
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {swarmTemplates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setSelectedSwarmId(tpl.id)}
                    className={`p-3.5 rounded-xl border text-left transition-colors ${
                      selectedSwarmId === tpl.id
                        ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/40'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                      {tpl.category}
                    </div>
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      {tpl.title}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">
                      {tpl.description}
                    </p>
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Objectif précis pour l’Essaim (optionnel)
                </label>
                <textarea
                  rows={2}
                  value={swarmObjective}
                  onChange={(e) => setSwarmObjective(e.target.value)}
                  placeholder="Ex: Préparer une offre annuelle de maintenance informatique à 1 200 000 XOF avec CGV et facture."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <button
                type="button"
                disabled={runningSwarm}
                onClick={() => void handleRunSwarm()}
                className="px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold flex items-center gap-2"
              >
                {runningSwarm ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                Exécuter l’Essaim Multi-Agents
              </button>
            </div>

            {/* Swarm history */}
            <div className="space-y-3">
              {swarmRuns.map((run) => (
                <div
                  key={run.id}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{run.title}</h3>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          run.billingMode === 'eco_zero_cost' || run.billingMode === 'byom_zero_cost'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300'
                        }`}
                      >
                        {run.billingMode === 'eco_zero_cost'
                          ? `Mode Éco · ${zeroCostLabel}`
                          : run.billingMode === 'byom_zero_cost'
                            ? 'BYOM · 0 cr.'
                            : `${run.creditsCharged || 0} cr.`}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-slate-500">
                        {(run.totalDurationMs / 1000).toFixed(1)} s
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{run.objective}</p>
                  <div className="space-y-2">
                    {run.steps.map((s) => (
                      <div
                        key={s.stepIndex}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 text-xs"
                      >
                        <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-200">
                          <span>
                            Étape {s.stepIndex} · {s.agentName} ({s.roleTitle})
                          </span>
                          <span className="text-[10px] font-mono text-emerald-600">
                            Risque {s.riskClass}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-600 dark:text-slate-400 whitespace-pre-line line-clamp-4">
                          {s.outputExcerpt}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Durable Proactive Queue */}
          <div className="xl:col-span-5 space-y-4">
            <form
              onSubmit={handleEnqueueJob}
              className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
            >
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-600" />
                File Proactive Durable (Anti-Redémarrage)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ces tâches planifiées survivent aux redémarrages serveur grâce à une file persistante sécurisée.
              </p>

              <input
                type="text"
                required
                value={newJobTitle}
                onChange={(e) => setNewJobTitle(e.target.value)}
                placeholder="Titre (ex: Veille impayés & synthèse ventes 08h)"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <textarea
                rows={2}
                value={newJobPrompt}
                onChange={(e) => setNewJobPrompt(e.target.value)}
                placeholder="Instruction détaillée exécutée automatiquement..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newJobAgentId}
                  onChange={(e) => setNewJobAgentId(e.target.value)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="">Agent auto-assigné</option>
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                <select
                  value={newJobCron}
                  onChange={(e) => setNewJobCron(e.target.value)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="15" disabled={Boolean(policy?.isFreePlan)}>
                    Toutes les 15 min {policy?.isFreePlan ? '(Pro uniquement)' : ''}
                  </option>
                  <option value="60">Toutes les heures (min. gratuit)</option>
                  <option value="1440">Tous les jours (24h)</option>
                  <option value="0">Une seule fois</option>
                </select>
              </div>
              <div className="text-[11px] text-slate-500">
                Exécution planifiée en :{' '}
                <strong className={economyChoice === 'eco' ? 'text-emerald-700 dark:text-emerald-400' : 'text-sky-700 dark:text-sky-400'}>
                  {economyChoice === 'eco'
                    ? `Mode Éco ${zeroCostLabel} (Pool Gratuit / BYOM sans repli payant)`
                    : 'Mode Standard (Crédits / BYOM)'}
                </strong>
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-amber-600 dark:hover:bg-amber-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Planifier la tâche proactive
              </button>
            </form>

            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Tâches planifiées ({proactiveJobs.length})
              </div>
              {proactiveJobs.length === 0 ? (
                <p className="text-xs text-slate-500">Aucune tâche proactive en file.</p>
              ) : (
                proactiveJobs.map((job) => (
                  <div
                    key={job.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {job.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleRunJobNow(job.id)}
                        className="px-2.5 py-1 rounded bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-semibold shrink-0"
                      >
                        Exécuter
                      </button>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Statut : <strong>{job.status}</strong> ·{' '}
                      {job.cronMinutes ? `Récurrence ${job.cronMinutes} min` : 'Ponctuel'} ·{' '}
                      <span className="font-semibold">
                        {job.executionMode === 'standard_paid' ? 'Standard' : `Éco ${zeroCostLabel}`}
                      </span>
                    </div>
                    {job.lastResultSummary && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                        {job.lastResultSummary}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CLOUD SANDBOX 24/7 */}
      {activeTab === 'sandbox' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Terminal className="w-4 h-4 text-emerald-600" />
              Exécuteur Cloud Isolé 24/7 (Sans PC local requis)
            </h2>

            <div className="flex gap-2">
              {[
                { id: 'javascript', label: 'JavaScript (Node VM)' },
                { id: 'python', label: 'Python 3 Isolé' },
                { id: 'web_probe', label: 'Inspecteur Web HTTPS' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setSandboxLang(m.id as any);
                    if (m.id === 'python') {
                      setSandboxTitle('Analyse statistique Python');
                      setSandboxCode(
                        `import statistics\ndonnees = [45000, 62000, 58000, 91000, 114000]\nprint("Moyenne:", statistics.mean(donnees))\nprint("Mediane:", statistics.median(donnees))`,
                      );
                    } else if (m.id === 'web_probe') {
                      setSandboxTitle('Audit HTML/SEO en direct');
                      setSandboxCode('https://example.com');
                    } else {
                      setSandboxTitle('Calcul marge commerciale & TVA');
                      setSandboxCode(
                        `const ventes = [125000, 89000, 340000];\nconst totalHT = ventes.reduce((a, b) => a + b, 0);\nreturn { totalHT, tva: Math.round(totalHT * 0.18) };`,
                      );
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    sandboxLang === m.id
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-800 dark:bg-emerald-950/60 dark:border-emerald-700 dark:text-emerald-200'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={sandboxTitle}
              onChange={(e) => setSandboxTitle(e.target.value)}
              placeholder="Titre de la tâche..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />

            <textarea
              rows={8}
              value={sandboxCode}
              onChange={(e) => setSandboxCode(e.target.value)}
              className="w-full p-3 font-mono text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-950 text-emerald-300"
            />

            <button
              type="button"
              disabled={runningSandbox}
              onClick={() => void handleRunSandbox()}
              className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-2"
            >
              {runningSandbox ? <Loader2 className="w-4 h-4 animate-spin" /> : <Code2 className="w-4 h-4" />}
              Exécuter dans le Cloud Sandbox
            </button>
          </div>

          <div className="lg:col-span-6 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Sorties & Journaux d’exécution ({sandboxRuns.length})
            </h3>
            {sandboxRuns.map((run) => (
              <div
                key={run.id}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900 dark:text-slate-100">{run.title}</span>
                  <span
                    className={`font-mono-tabular font-semibold ${
                      run.status === 'completed' ? 'text-emerald-600' : 'text-red-600'
                    }`}
                  >
                    {run.status} · {run.durationMs} ms · {run.runtimeEngine}
                  </span>
                </div>
                {run.stdout && (
                  <pre className="p-2.5 rounded-lg bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto whitespace-pre-wrap">
                    {run.stdout}
                  </pre>
                )}
                {run.resultJson !== undefined && run.resultJson !== null && (
                  <pre className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-mono overflow-x-auto">
                    {JSON.stringify(run.resultJson, null, 2)}
                  </pre>
                )}
                {run.stderr && (
                  <pre className="p-2.5 rounded-lg bg-red-950/80 text-red-200 text-[11px] font-mono overflow-x-auto">
                    {run.stderr}
                  </pre>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: LIVE DUPLEX VOICE & TELEPHONY */}
      {activeTab === 'voice' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Radio className="w-4 h-4 text-sky-600" />
              Appels Vocaux Full-Duplex & Téléphonie PSTN
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Parlez à vos employés IA en audio HD instantané ou déclenchez un vrai appel téléphonique vers vos clients.
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Choisir le collaborateur IA à appeler
              </label>
              <select
                value={selectedVoiceAgent?.id || ''}
                onChange={(e) => setSelectedVoiceAgentId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {agents.length === 0 ? (
                  <option value="">Collaborateur Général Geniis</option>
                ) : (
                  agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.roleTitle})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setVoiceModalTab('duplex');
                  setVoiceModalOpen(true);
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2"
              >
                <Radio className="w-4 h-4" />
                Appel Duplex Live
              </button>
              <button
                type="button"
                onClick={() => {
                  setVoiceModalTab('twilio');
                  setVoiceModalOpen(true);
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold flex items-center justify-center gap-2"
              >
                <Phone className="w-4 h-4" />
                Appel Téléphonique
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Historique des appels & transcriptions ({voiceCalls.length})
            </h3>
            {voiceCalls.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                Aucun appel vocal enregistré pour cette organisation.
              </p>
            ) : (
              <div className="space-y-2.5">
                {voiceCalls.map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {c.agentName || 'Agent Geniis'} · {c.channel === 'eco_browser_duplex' ? 'Voix Navigateur Éco' : c.channel}
                      </span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            c.billingMode === 'eco_zero_cost'
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              : c.billingMode === 'byom_zero_cost'
                                ? 'bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                                : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {c.billingMode === 'eco_zero_cost'
                            ? `${zeroCostLabel} · Éco`
                            : c.billingMode === 'byom_zero_cost'
                              ? 'BYOM · 0 cr.'
                              : `${c.creditsCharged ?? 0} cr.`}
                        </span>
                        <span className="font-mono-tabular text-slate-500">
                          {c.durationSeconds}s · {c.voiceName}
                        </span>
                      </div>
                    </div>
                    {c.transcriptExcerpt && (
                      <p className="text-slate-600 dark:text-slate-400 whitespace-pre-line line-clamp-3">
                        {c.transcriptExcerpt}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: VECTOR RAG & LONG-TERM MEMORY GRAPH */}
      {activeTab === 'rag_graph' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Vector Search & Indexing */}
          <div className="lg:col-span-6 space-y-4">
            <form
              onSubmit={handleSearchRag}
              className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
            >
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Search className="w-4 h-4 text-sky-600" />
                Recherche Documentaire ({economyChoice === 'eco' ? `Mode Éco ${zeroCostLabel} · Indexation rapide` : 'Sémantique Haute Précision'})
              </h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={ragQuery}
                  onChange={(e) => setRagQuery(e.target.value)}
                  placeholder="Posez une question sémantique sur vos documents ou clauses..."
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <button
                  type="submit"
                  disabled={searchingRag}
                  className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold"
                >
                  {searchingRag ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Rechercher'}
                </button>
              </div>
              {ragHits.length > 0 && (
                <div className="space-y-2 pt-2">
                  {ragHits.map((h) => (
                    <div
                      key={h.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                    >
                      <div className="flex items-center justify-between font-bold text-slate-900 dark:text-slate-100">
                        <span>{h.title}</span>
                        <span className="font-mono-tabular text-emerald-600">
                          {(h.similarityScore * 100).toFixed(1)}% · {h.vectorBackend}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-600 dark:text-slate-400">{h.excerpt}</p>
                    </div>
                  ))}
                </div>
              )}
            </form>

            <form
              onSubmit={handleIndexDoc}
              className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
            >
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Indexer un document ou règlement dans le vecteur RAG
              </h3>
              <input
                type="text"
                required
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Titre (ex: Grille tarifaire B2B 2026)"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <textarea
                rows={3}
                required
                value={docContent}
                onChange={(e) => setDocContent(e.target.value)}
                placeholder="Contenu détaillé à vectoriser..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                disabled={indexingDoc}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-sky-700 text-white text-xs font-semibold"
              >
                {indexingDoc ? 'Vectorisation...' : 'Indexer dans le RAG Vectoriel'}
              </button>
            </form>
          </div>

          {/* Long-Term Relational Memory Graph */}
          <div className="lg:col-span-6 space-y-4">
            <form
              onSubmit={handleAddGraphRelation}
              className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
            >
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Network className="w-4 h-4 text-indigo-600" />
                Graphe de Mémoire Relationnelle Long-Terme
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Reliez vos clients, élèves, règles et produits. Vos agents injectent automatiquement ce graphe dans chaque conversation.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={relSource}
                  onChange={(e) => setRelSource(e.target.value)}
                  placeholder="Entité source (ex: Client ACME)"
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <select
                  value={relSourceType}
                  onChange={(e) => setRelSourceType(e.target.value as MemoryGraphNodeType)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="client">Client</option>
                  <option value="student">Élève / Apprenant</option>
                  <option value="supplier">Fournisseur</option>
                  <option value="product">Produit / Service</option>
                  <option value="policy">Politique / Règle</option>
                </select>
              </div>
              <input
                type="text"
                required
                value={relName}
                onChange={(e) => setRelName(e.target.value)}
                placeholder="Relation (ex: paye_toujours_par, niveau_scolaire, remise_accordee)"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={relTarget}
                  onChange={(e) => setRelTarget(e.target.value)}
                  placeholder="Entité cible (ex: Virement Fin de Mois)"
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <select
                  value={relTargetType}
                  onChange={(e) => setRelTargetType(e.target.value as MemoryGraphNodeType)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="topic">Fait / Préférence</option>
                  <option value="policy">Règle / Tarif</option>
                  <option value="product">Produit</option>
                  <option value="agent">Collaborateur IA</option>
                </select>
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold"
              >
                Ajouter au Graphe Mémoire
              </button>
            </form>

            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Relations actives ({graphEdges.length} liens · {graphNodes.length} nœuds)
              </div>
              {graphEdges.length === 0 ? (
                <p className="text-xs text-slate-500">Aucune relation mémorisée pour le moment.</p>
              ) : (
                <div className="space-y-1.5 max-h-60 overflow-y-auto">
                  {graphEdges.map((edge) => {
                    const s = nodeById.get(edge.sourceNodeId);
                    const t = nodeById.get(edge.targetNodeId);
                    return (
                      <div
                        key={edge.id}
                        className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 text-xs flex items-center gap-2 flex-wrap"
                      >
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {s?.label || '?'}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-mono text-[11px]">
                          {edge.relation}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {t?.label || '?'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: TALENT STORE MARKETPLACE */}
      {activeTab === 'talent_store' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={talentQuery}
                onChange={(e) => setTalentQuery(e.target.value)}
                placeholder="Rechercher un profil certifié (OHADA, Closer, Prof Maths, SRE...)"
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowPublishModal(true)}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-sky-700 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Publier un Agent Expert (75% Redevances)
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {talentListings.map((item) => (
              <div
                key={item.id}
                className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-sky-700 dark:text-sky-400">
                      {item.sector} · {item.authorLocation}
                    </span>
                    <span className="font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
                      {item.monthlyPriceEur === 0 ? 'Gratuit' : `${formatCurrencyAmount(item.monthlyPriceEur, currency, language)}/mois`}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{item.description}</p>
                  <div className="text-[11px] text-slate-500">
                    Créé par <strong>{item.authorName}</strong> · ★ {item.rating.toFixed(1)} ·{' '}
                    <span className="font-mono-tabular">{item.installCount}</span> installations
                  </div>
                </div>
                <button
                  type="button"
                  disabled={installingId === item.id}
                  onClick={() => void handleInstallTalent(item)}
                  className="w-full py-2.5 px-4 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold flex items-center justify-center gap-2"
                >
                  {installingId === item.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <UserPlus className="w-3.5 h-3.5" />
                  )}
                  Embaucher en 1 clic dans {organizationName}
                </button>
              </div>
            ))}
          </div>

          {showPublishModal && (
            <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
              <form
                onSubmit={handlePublishTalent}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-3"
              >
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  Publier un Employé IA sur le Talent Store
                </h3>
                <input
                  type="text"
                  required
                  value={pubTitle}
                  onChange={(e) => setPubTitle(e.target.value)}
                  placeholder="Titre du profil (ex: Juriste Droit des Affaires OHADA)"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={pubRole}
                    onChange={(e) => setPubRole(e.target.value)}
                    placeholder="Intitulé de poste"
                    className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <input
                    type="number"
                    min="0"
                    value={pubPrice}
                    onChange={(e) => setPubPrice(e.target.value)}
                    placeholder="Tarif mensuel (réf. EUR convertie, 0 = gratuit)"
                    className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <input
                  type="text"
                  value={pubSector}
                  onChange={(e) => setPubSector(e.target.value)}
                  placeholder="Secteur cible"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <textarea
                  rows={2}
                  required
                  value={pubDesc}
                  onChange={(e) => setPubDesc(e.target.value)}
                  placeholder="Description des missions maîtrisées..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <textarea
                  rows={3}
                  required
                  value={pubPrompt}
                  onChange={(e) => setPubPrompt(e.target.value)}
                  placeholder="Instructions système & ADN métier expert..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowPublishModal(false)}
                    className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-sky-700 text-white text-xs font-semibold"
                  >
                    Publier maintenant
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      <LiveVoiceCallModal
        open={voiceModalOpen}
        onClose={() => {
          setVoiceModalOpen(false);
          void loadAllHubData();
        }}
        organizationId={organizationId}
        agent={selectedVoiceAgent}
        initialTab={voiceModalTab}
        currency={currency}
        language={language}
      />
    </div>
  );
};
