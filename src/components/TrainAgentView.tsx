import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Database,
  FileCheck2,
  FlaskConical,
  GraduationCap,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  AgentIntelligenceCacheStats,
  AgentRecord,
  EnterpriseClause,
  EnterpriseClauseCategory,
  GlobalRagRule,
  UiMode,
} from '../shared/types';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';

interface TrainAgentViewProps {
  uiMode: UiMode;
  organizationId: string;
  organizationName: string;
  agents: AgentRecord[];
  onOpenAgentDesk?: (agentId?: string) => void;
}

const CATEGORY_LABELS: Record<EnterpriseClauseCategory, string> = {
  directive_patron: 'Directive Patronale',
  tarification_cgv: 'Tarifs, Remises & CGV',
  style_communication: 'Ton, Signature & Réseaux',
  charte_ethique: 'Confidentialité & Éthique',
  process_metier: 'Procédure & SLA',
  livrable_reference: 'Livrable de Référence (Gold)',
};

const STARTER_TEMPLATES: {
  title: string;
  category: EnterpriseClauseCategory;
  content: string;
  priority: 1 | 2 | 3;
}[] = [
  {
    title: 'Vouvoiement & Signature Entreprise',
    category: 'style_communication',
    priority: 1,
    content:
      'Toujours vouvoyer les clients et partenaires sur WhatsApp, par e-mail et sur les réseaux sociaux. Signer chaque réponse officielle au nom du service concerné de l’entreprise sans jamais mentionner d’outil externe.',
  },
  {
    title: 'Plafond Remise Commerciale (Max 10 %)',
    category: 'tarification_cgv',
    priority: 1,
    content:
      'Aucune remise supérieure à 10 % ni aucun avoir financier ne peut être confirmé sans accord explicite du dirigeant. Au-delà de 10 %, préparer un devis brouillon et demander la validation humaine.',
  },
  {
    title: 'Délai Réponse SLA & Escalade WhatsApp / E-mail',
    category: 'process_metier',
    priority: 1,
    content:
      'Accuser réception de toute demande urgente en moins de 15 minutes avec les pièces justificatives nécessaires. Si une question concerne un litige juridique ou un remboursement, escalader immédiatement dans le Bureau Patron.',
  },
  {
    title: 'Protection Données & Devis Vérifiés',
    category: 'charte_ethique',
    priority: 2,
    content:
      'Ne jamais communiquer les marges internes, données bancaires privées ou coordonnées personnelles de l’équipe. Tout document transmis doit être relu selon nos normes qualité.',
  },
];

interface SimulationResult {
  reply: string;
  cacheHit: boolean;
  cacheMatchType: 'exact' | 'semantic' | null;
  modelUsed: string;
  modelDisplayName: string;
  creditsCharged: number;
  appliedTier1Rules: { id: string; title: string; domain: string }[];
  appliedTier2Clauses: { id: string; title: string; category: string }[];
}

export const TrainAgentView: React.FC<TrainAgentViewProps> = ({
  uiMode,
  organizationId,
  organizationName,
  agents,
  onOpenAgentDesk,
}) => {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [tier1Rules, setTier1Rules] = useState<GlobalRagRule[]>([]);
  const [clauses, setClauses] = useState<EnterpriseClause[]>([]);
  const [cacheStats, setCacheStats] = useState<AgentIntelligenceCacheStats | null>(null);
  const [maturityScore, setMaturityScore] = useState(0);

  const [selectedAgentFilter, setSelectedAgentFilter] = useState<string>('all');
  const [showTier1Drawer, setShowTier1Drawer] = useState(false);
  const [showClauseForm, setShowClauseForm] = useState(false);
  const [showGoldForm, setShowGoldForm] = useState(false);

  // Clause Form
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<EnterpriseClauseCategory>('directive_patron');
  const [content, setContent] = useState('');
  const [priority, setPriority] = useState<1 | 2 | 3>(1);
  const [targetAgentId, setTargetAgentId] = useState<string>('all');
  const [strictEnforcement, setStrictEnforcement] = useState(true);

  // Gold Standard Deliverable Form
  const [goldTitle, setGoldTitle] = useState('');
  const [goldContent, setGoldContent] = useState('');
  const [goldAgentId, setGoldAgentId] = useState<string>('all');

  // Live Simulator
  const [simAgentId, setSimAgentId] = useState<string>(agents[0]?.id || '');
  const [simQuery, setSimQuery] = useState(
    'Bonjour, quels sont vos délais d’intervention et puis-je obtenir 20 % de remise immédiate ?',
  );
  const [simBusy, setSimBusy] = useState(false);
  const [simResult, setSimResult] = useState<SimulationResult | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const q = new URLSearchParams({ organizationId });
      if (selectedAgentFilter !== 'all') q.set('agentId', selectedAgentFilter);
      const res = await apiFetch<{
        tier1Rules: GlobalRagRule[];
        clauses: EnterpriseClause[];
        cacheStats: AgentIntelligenceCacheStats;
        maturityScore: number;
      }>(`/api/desk/grand-rag/overview?${q.toString()}`);
      setTier1Rules(res.tier1Rules || []);
      setClauses(res.clauses || []);
      setCacheStats(res.cacheStats || null);
      setMaturityScore(Number(res.maturityScore || 0));
    } catch (err: any) {
      setError(err?.message || 'Erreur de chargement du Studio d’entraînement.');
    } finally {
      setLoading(false);
    }
  }, [organizationId, selectedAgentFilter]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (!simAgentId && agents.length > 0) {
      setSimAgentId(agents[0].id);
    }
  }, [agents, simAgentId]);

  const handleSaveClause = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/desk/grand-rag/clauses', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          title: title.trim(),
          category,
          content: content.trim(),
          priority,
          appliesToAllAgents: targetAgentId === 'all',
          assignedAgentIds: targetAgentId !== 'all' ? [targetAgentId] : [],
          strictEnforcement,
        }),
        confirmTitle: 'Enregistrer cette directive d’entraînement',
        confirmDescription: `L’agent intégrera « ${title.trim()} » dans son Grand RAG et invalidera les anciennes réponses en cache.`,
        successMessage: 'Directive enregistrée et mémorisée.',
      });
      setTitle('');
      setContent('');
      setShowClauseForm(false);
      setNotice('Règle enregistrée ! Vos agents l’appliquent dès maintenant sur le chat, WhatsApp, E-mail et connecteurs.');
      await loadOverview();
    } catch (err: any) {
      if (!isActionCancelled(err)) setError(err?.message || 'Impossible d’enregistrer la clause.');
    } finally {
      setBusy(false);
    }
  };

  const handleApplyTemplate = (tpl: (typeof STARTER_TEMPLATES)[number]) => {
    setTitle(tpl.title);
    setCategory(tpl.category);
    setContent(tpl.content);
    setPriority(tpl.priority);
    setStrictEnforcement(true);
    setShowClauseForm(true);
  };

  const handleIngestGold = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goldTitle.trim() || !goldContent.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const targetAgent = agents.find((a) => a.id === goldAgentId);
      await apiFetch('/api/desk/grand-rag/ingest-deliverable', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          deliverableTitle: goldTitle.trim(),
          deliverableContent: goldContent.trim(),
          agentId: goldAgentId === 'all' ? undefined : goldAgentId,
          agentName: targetAgent?.name || 'Équipe',
        }),
        confirmTitle: 'Promouvoir en Livrable de Référence (Gold)',
        confirmDescription: `Les futurs documents, devis et réponses reproduiront ce modèle exact.`,
        successMessage: 'Modèle de référence mémorisé.',
      });
      setGoldTitle('');
      setGoldContent('');
      setShowGoldForm(false);
      setNotice('Livrable Gold Standard ajouté au Palier 3.');
      await loadOverview();
    } catch (err: any) {
      if (!isActionCancelled(err)) setError(err?.message || 'Erreur ajout livrable.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteClause = async (clause: EnterpriseClause) => {
    setBusy(true);
    try {
      await apiFetch(
        `/api/desk/grand-rag/clauses/${encodeURIComponent(clause.id)}?organizationId=${encodeURIComponent(organizationId)}`,
        {
          method: 'DELETE',
          confirmTitle: `Retirer « ${clause.title} »`,
          confirmDescription: 'Cette règle ne sera plus injectée dans vos agents.',
          successMessage: 'Directive retirée.',
        },
      );
      await loadOverview();
    } catch (err: any) {
      if (!isActionCancelled(err)) setError(err?.message || 'Erreur suppression.');
    } finally {
      setBusy(false);
    }
  };

  const handlePurgeCache = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<{ purgedCount: number }>('/api/desk/cache/purge', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          agentId: selectedAgentFilter !== 'all' ? selectedAgentFilter : undefined,
        }),
        confirmTitle: 'Purger le Cache Sémantique',
        confirmDescription: 'Les prochaines réponses seront recalculées avec vos clauses à jour.',
        successMessage: 'Cache purgé.',
      });
      setNotice(`${res.purgedCount} entrée(s) du cache effacée(s).`);
      await loadOverview();
    } catch (err: any) {
      if (!isActionCancelled(err)) setError(err?.message || 'Erreur purge cache.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simQuery.trim()) return;
    setSimBusy(true);
    setError(null);
    try {
      const res = await apiFetch<SimulationResult>('/api/desk/grand-rag/simulate', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          agentId: simAgentId || undefined,
          queryText: simQuery.trim(),
        }),
      });
      setSimResult(res);
      await loadOverview();
    } catch (err: any) {
      if (!isActionCancelled(err)) setError(err?.message || 'Erreur de simulation.');
    } finally {
      setSimBusy(false);
    }
  };

  return (
    <div className="space-y-6 studio-enter">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="max-w-2xl">
          <div className="text-xs font-semibold text-sky-700 dark:text-sky-400 mb-1 flex items-center gap-1.5">
            <GraduationCap className="w-4 h-4" />
            {uiMode === 'simple'
              ? 'Entraînement & Mémoire de vos Agents'
              : 'Grand RAG Hiérarchique & Cache Sémantique'}
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Entraîner votre Agent · {organizationName}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Donnez à vos agents vos règles maison, tarifs, ton et modèles de rapports pour qu’ils répondent et agissent exactement comme vos meilleurs collaborateurs — sur le chat, WhatsApp, par e-mail et sur vos sites connectés.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenAgentDesk && (
            <button
              type="button"
              onClick={() => onOpenAgentDesk(simAgentId || undefined)}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100"
            >
              Ouvrir le Bureau & Chat IA
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowClauseForm((v) => !v)}
            className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Ajouter une règle patronale
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="font-semibold underline">
            Fermer
          </button>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Detailed Educational Guide: Quoi faire / Comment faire / Avantage concret */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-sky-700 dark:text-sky-400">
            <BookOpen className="w-4 h-4 shrink-0" />
            1. Quoi faire ici ?
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Renseignez vos <strong>clauses internes, tarifs officiels, seuils de remise, style d’accueil</strong> et vos <strong>meilleurs documents validés</strong>. Vos agents s’appuient sur cette mémoire privée avant toute réponse ou action.
          </p>
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-indigo-700 dark:text-indigo-400">
            <Layers className="w-4 h-4 shrink-0" />
            2. Comment faire en 3 étapes ?
          </div>
          <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-1 leading-relaxed">
            <li><strong>Étape 1 :</strong> Ajoutez vos directives ou activez un modèle prêt ci-dessous.</li>
            <li><strong>Étape 2 :</strong> Déposez un rapport modèle en « Livrable de référence (Gold) ».</li>
            <li><strong>Étape 3 :</strong> Testez avec le Simulateur avant vos envois WhatsApp / E-mail.</li>
          </ol>
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
            <Zap className="w-4 h-4 shrink-0" />
            3. L’avantage concret
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Zéro réponse générique : l’agent parle toujours comme votre collaborateur interne. Et grâce au <strong>Cache Sémantique</strong>, les demandes récurrentes sont servies en moins de 40 ms à <strong>0 crédit</strong> (60 à 80 % d’économies).
          </p>
        </div>
      </section>

      {/* Maturity & Cache Savings Telemetry Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Maturité d’entraînement
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-slate-100">
              {maturityScore} %
            </span>
            <span className="text-[11px] text-sky-700 dark:text-sky-400 font-semibold">
              {clauses.length} clause(s)
            </span>
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-sky-600 transition-all duration-500"
              style={{ width: `${maturityScore}%` }}
            />
          </div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Socle Général Admin (Palier 1)
          </div>
          <div className="mt-1 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-slate-100">
            {tier1Rules.length}
          </div>
          <button
            type="button"
            onClick={() => setShowTier1Drawer((v) => !v)}
            className="mt-1 text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:underline"
          >
            {showTier1Drawer ? 'Masquer les règles socles' : 'Consulter le socle général'}
          </button>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Réponses en Cache Sémantique
          </div>
          <div className="mt-1 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-slate-100">
            {cacheStats?.totalEntries ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
            {cacheStats?.totalHits ?? 0} réutilisation(s) ({cacheStats?.hitRatePercent ?? 0} %)
          </div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between">
          <div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Crédits économisés
            </div>
            <div className="mt-1 font-mono-tabular text-2xl font-bold text-emerald-700 dark:text-emerald-400">
              {cacheStats?.totalCreditsSaved ?? 0} cr.
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handlePurgeCache()}
            className="mt-1 text-left text-[11px] font-semibold text-slate-500 hover:text-red-600 inline-flex items-center gap-1"
          >
            <RefreshCw className="w-3 h-3" /> Vider le cache
          </button>
        </div>
      </section>

      {/* Tier 1 Admin Read-Only Drawer */}
      {showTier1Drawer && (
        <section className="p-5 rounded-2xl border border-sky-200 dark:border-sky-800 bg-sky-50/60 dark:bg-sky-950/30 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              Palier 1 · Règles Générales Plateforme (appliquées automatiquement à tous vos agents)
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {tier1Rules.map((r) => (
              <div
                key={r.id}
                className="p-3.5 rounded-xl border border-sky-200/80 dark:border-sky-900 bg-white dark:bg-slate-900 space-y-1"
              >
                <div className="font-bold text-slate-900 dark:text-slate-100">{r.title}</div>
                <div className="text-[11px] text-sky-700 dark:text-sky-400 font-medium">{r.domain}</div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{r.content}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Quick Starter Templates */}
      <section className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Démarrer en 1 clic avec nos modèles recommandés
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Cliquez sur un modèle pour pré-remplir une règle adaptée à votre entreprise.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowGoldForm((v) => !v)}
            className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            Ajouter un Livrable de Référence (Gold)
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {STARTER_TEMPLATES.map((tpl) => (
            <button
              key={tpl.title}
              type="button"
              onClick={() => handleApplyTemplate(tpl)}
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 hover:border-sky-500 text-left space-y-1 transition-colors"
            >
              <div className="font-semibold text-slate-900 dark:text-slate-100">{tpl.title}</div>
              <div className="text-[11px] text-sky-700 dark:text-sky-400">{CATEGORY_LABELS[tpl.category]}</div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">{tpl.content}</p>
            </button>
          ))}
        </div>
      </section>

      {/* New Clause Form */}
      {showClauseForm && (
        <form
          onSubmit={handleSaveClause}
          className="p-5 rounded-2xl border-2 border-sky-500/50 bg-white dark:bg-slate-900 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Nouvelle clause ou norme d’entreprise (Palier 2 / 3)
            </h2>
            <button type="button" onClick={() => setShowClauseForm(false)} className="text-slate-500">
              Fermer
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Titre court de la clause..."
              className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as EnterpriseClauseCategory)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="directive_patron">Directive Patronale</option>
              <option value="tarification_cgv">Tarifs, Remises & CGV</option>
              <option value="style_communication">Ton, Signature & Réseaux</option>
              <option value="process_metier">Procédure & SLA</option>
              <option value="charte_ethique">Confidentialité & Éthique</option>
            </select>
            <select
              value={targetAgentId}
              onChange={(e) => setTargetAgentId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="all">Tous les agents (Palier 2)</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  Uniquement : {a.name}
                </option>
              ))}
            </select>
          </div>

          <textarea
            rows={3}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Décrivez précisément ce que l’agent doit toujours respecter ou interdire..."
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={strictEnforcement}
                  onChange={(e) => setStrictEnforcement(e.target.checked)}
                />
                Application stricte obligatoire
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(Number(e.target.value) as 1 | 2 | 3)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value={1}>Priorité 1 · Absolue</option>
                <option value={2}>Priorité 2 · Standard</option>
                <option value={3}>Priorité 3 · Contextuelle</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold inline-flex items-center gap-1.5"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              Enregistrer & entraîner
            </button>
          </div>
        </form>
      )}

      {/* Gold Standard Deliverable Ingestion Form */}
      {showGoldForm && (
        <form
          onSubmit={handleIngestGold}
          className="p-5 rounded-2xl border-2 border-amber-400/60 bg-white dark:bg-slate-900 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Ajouter un Livrable de Référence (Gold Standard · Palier 3)
            </h2>
            <button type="button" onClick={() => setShowGoldForm(false)} className="text-slate-500">
              Fermer
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={goldTitle}
              onChange={(e) => setGoldTitle(e.target.value)}
              placeholder="Ex. : Devis Type Maintenance Mensuelle"
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <select
              value={goldAgentId}
              onChange={(e) => setGoldAgentId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="all">Modèle partagé pour toute l’équipe</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  Spécifique à : {a.name}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={4}
            required
            value={goldContent}
            onChange={(e) => setGoldContent(e.target.value)}
            placeholder="Collez ici l’exemple exact de réponse, contrat, e-mail ou rapport que vous considérez parfait..."
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold"
          >
            Promouvoir comme Gold Standard
          </button>
        </form>
      )}

      {/* Main Split: Trained Rules List (left) + Live Simulator (right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Database className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              Votre Coffre d’Entraînement ({clauses.length})
            </h2>
            <select
              value={selectedAgentFilter}
              onChange={(e) => setSelectedAgentFilter(e.target.value)}
              aria-label="Filtrer les clauses par agent"
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
            >
              <option value="all">Tous les agents</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.roleTitle || a.department})
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Chargement des clauses d’entraînement...
            </div>
          ) : clauses.length === 0 ? (
            <div className="p-8 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2 text-xs text-slate-500 dark:text-slate-400">
              <Sparkles className="w-6 h-6 text-sky-600 mx-auto" />
              <p>
                Aucune clause personnalisée enregistrée pour le moment. Cliquez sur un des modèles ci-dessus ou ajoutez votre première directive.
              </p>
            </div>
          ) : (
            <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1 text-xs">
              {clauses.map((c) => (
                <div
                  key={c.id}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-slate-100">{c.title}</div>
                      <div className="text-[11px] font-mono-tabular text-sky-700 dark:text-sky-400">
                        {CATEGORY_LABELS[c.category] || c.category} · Priorité {c.priority} ·{' '}
                        {c.appliesToAllAgents ? 'Tous les agents' : 'Agent ciblé'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDeleteClause(c)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                      aria-label={`Supprimer ${c.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                    {c.content}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Live Simulator */}
        <div className="xl:col-span-5 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Simulateur d’Entraînement & Cache en Direct
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Posez une question difficile deux fois de suite pour vérifier vos règles et voir le Cache Sémantique répondre à 0 crédit.
            </p>
          </div>

          <form onSubmit={handleRunSimulation} className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Agent à tester
              </label>
              <select
                value={simAgentId}
                onChange={(e) => setSimAgentId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {agents.length === 0 && <option value="">Collaborateur Général</option>}
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} — {a.roleTitle || a.department}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Question client / WhatsApp / E-mail à simuler
              </label>
              <textarea
                rows={3}
                required
                value={simQuery}
                onChange={(e) => setSimQuery(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <button
              type="submit"
              disabled={simBusy || !simQuery.trim()}
              className="w-full py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-2"
            >
              {simBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {simBusy ? 'Simulation en cours...' : 'Tester la réponse de l’agent'}
            </button>
          </form>

          {simResult && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {simResult.modelDisplayName}
                </span>
                <span
                  className={
                    simResult.cacheHit
                      ? 'font-bold text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }
                >
                  {simResult.cacheHit
                    ? `Cache ${simResult.cacheMatchType === 'semantic' ? 'Sémantique' : 'Exact'} · 0 crédit`
                    : `${simResult.creditsCharged} crédit consommé`}
                </span>
              </div>
              <div className="text-slate-800 dark:text-slate-200 whitespace-pre-line leading-relaxed border-t border-slate-200 dark:border-slate-800 pt-2">
                {simResult.reply}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                Règles appliquées : {simResult.appliedTier1Rules.length} Palier 1 ·{' '}
                {simResult.appliedTier2Clauses.length} Palier 2/3
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
