import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  BookOpen,
  Brain,
  CheckCircle2,
  Database,
  FileCheck,
  FileText,
  Filter,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type {
  AgentIntelligenceCacheStats,
  AgentRecord,
  EnterpriseClause,
  EnterpriseClauseCategory,
} from '../shared/types.ts';

interface AgentGrandRagModalProps {
  organizationId: string;
  agents: AgentRecord[];
  onClose: () => void;
  onNotice?: (msg: string) => void;
}

const CATEGORY_LABELS: Record<EnterpriseClauseCategory, { label: string; icon: any; color: string }> = {
  directive_patron: {
    label: 'Directive Direction / Patron',
    icon: ShieldCheck,
    color: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
  },
  charte_ethique: {
    label: 'Charte Éthique & Valeurs',
    icon: Scale,
    color: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  },
  tarification_cgv: {
    label: 'Tarification, CGV & Remises',
    icon: Zap,
    color: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  },
  process_metier: {
    label: 'Procédure & Process Métier',
    icon: Layers,
    color: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  },
  style_communication: {
    label: 'Ton & Style de Rédaction',
    icon: BookOpen,
    color: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800',
  },
  livrable_reference: {
    label: 'Livrable Référence (Gold Standard)',
    icon: Award,
    color: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  },
};

export const AgentGrandRagModal: React.FC<AgentGrandRagModalProps> = ({
  organizationId,
  agents,
  onClose,
  onNotice,
}) => {
  const [activeTab, setActiveTab] = useState<'clauses' | 'gold_standards' | 'cache_telemetry'>('clauses');
  const [clauses, setClauses] = useState<EnterpriseClause[]>([]);
  const [cacheStats, setCacheStats] = useState<AgentIntelligenceCacheStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // New clause form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<EnterpriseClauseCategory>('directive_patron');
  const [newContent, setNewContent] = useState('');
  const [newPriority, setNewPriority] = useState<1 | 2 | 3>(1);
  const [newStrict, setNewStrict] = useState(true);
  const [newAgentTarget, setNewAgentTarget] = useState<string>('all');
  const [submitting, setSubmitting] = useState(false);

  // Filter state
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterAgent, setFilterAgent] = useState<string>('all');

  // Manual gold standard ingestion state
  const [showIngestModal, setShowIngestModal] = useState(false);
  const [ingestTitle, setIngestTitle] = useState('');
  const [ingestAgentId, setIngestAgentId] = useState(agents[0]?.id || '');
  const [ingestContent, setIngestContent] = useState('');

  // Fetch clauses and cache telemetry
  async function loadData() {
    try {
      setError(null);
      const [clausesRes, cacheRes] = await Promise.all([
        fetch(`/desk/grand-rag/clauses?organizationId=${encodeURIComponent(organizationId)}`),
        fetch(`/desk/cache/stats?organizationId=${encodeURIComponent(organizationId)}`),
      ]);

      if (!clausesRes.ok) throw new Error('Impossible de charger les directives du Grand RAG');
      if (!cacheRes.ok) throw new Error('Impossible de charger les statistiques du cache');

      const clausesData = await clausesRes.json();
      const cacheData = await cacheRes.json();

      setClauses(clausesData.clauses || []);
      setCacheStats(cacheData.stats || null);
    } catch (err: any) {
      setError(err?.message || 'Erreur de connexion au service Grand RAG.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [organizationId]);

  // Create new directive
  async function handleCreateClause(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) return;

    try {
      setSubmitting(true);
      const payload = {
        organizationId,
        title: newTitle.trim(),
        category: newCategory,
        content: newContent.trim(),
        priority: newPriority,
        strictEnforcement: newStrict,
        appliesToAllAgents: newAgentTarget === 'all',
        assignedAgentIds: newAgentTarget === 'all' ? [] : [newAgentTarget],
      };

      const res = await fetch('/desk/grand-rag/clauses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Erreur lors de la création de la directive');
      }

      setNewTitle('');
      setNewContent('');
      setShowAddForm(false);
      onNotice?.('Directive patron enregistrée et propagée à l’ensemble des agents.');
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Échec de l’enregistrement de la directive.');
    } finally {
      setSubmitting(false);
    }
  }

  // Delete directive
  async function handleDeleteClause(id: string) {
    if (!window.confirm('Voulez-vous supprimer cette directive du Grand RAG ?')) return;

    try {
      const res = await fetch(`/desk/grand-rag/clauses/${encodeURIComponent(id)}?organizationId=${encodeURIComponent(organizationId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Erreur lors de la suppression de la directive');

      setClauses((prev) => prev.filter((c) => c.id !== id));
      onNotice?.('Directive supprimée du Grand RAG.');
    } catch (err: any) {
      setError(err?.message || 'Erreur suppression directive.');
    }
  }

  // Ingest manual gold standard
  async function handleIngestGoldStandard(e: React.FormEvent) {
    e.preventDefault();
    if (!ingestTitle.trim() || !ingestContent.trim()) return;

    try {
      setSubmitting(true);
      const targetAgent = agents.find((a) => a.id === ingestAgentId) || agents[0];
      const res = await fetch('/desk/grand-rag/ingest-deliverable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId,
          deliverableTitle: ingestTitle.trim(),
          deliverableContent: ingestContent.trim(),
          agentId: targetAgent?.id || 'all',
          agentName: targetAgent?.name || 'Équipe IA',
        }),
      });

      if (!res.ok) throw new Error('Erreur lors de l’ingestion du livrable de référence');

      setIngestTitle('');
      setIngestContent('');
      setShowIngestModal(false);
      onNotice?.('Livrable de référence ingéré dans le Grand RAG (Gold Standard).');
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Échec de l’ingestion.');
    } finally {
      setSubmitting(false);
    }
  }

  // Purge intelligence cache
  async function handlePurgeCache() {
    if (!window.confirm('Vider le cache d’intelligence ? Les requêtes futures régénéreront les réponses au lieu d’utiliser le cache immédiat.')) {
      return;
    }

    try {
      setRefreshing(true);
      const res = await fetch('/desk/cache/purge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId }),
      });

      if (!res.ok) throw new Error('Erreur vidage cache');
      const data = await res.json();
      onNotice?.(`Cache d’intelligence vidé avec succès (${data.purgedCount || 0} entrées réinitialisées).`);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Erreur lors du vidage du cache.');
      setRefreshing(false);
    }
  }

  const standardClauses = clauses.filter((c) => c.category !== 'livrable_reference');
  const goldStandards = clauses.filter((c) => c.category === 'livrable_reference');

  const filteredStandardClauses = standardClauses.filter((c) => {
    if (filterCategory !== 'all' && c.category !== filterCategory) return false;
    if (filterAgent !== 'all' && !c.appliesToAllAgents && !c.assignedAgentIds.includes(filterAgent)) return false;
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-5xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between bg-gradient-to-r from-slate-50 via-white to-indigo-50/40 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/20">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-700 to-sky-500 text-white flex items-center justify-center shadow-lg shadow-indigo-500/25 shrink-0">
              <Brain className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                  Grand RAG & Moteur d’Apprentissage Patron
                </h2>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  Dual-Layer Cache Actif
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Alignement strict des agents sur les clauses de votre entreprise, auto-apprentissage par livrables validés, et élimination des coûts sur requêtes identiques.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition"
            title="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 bg-slate-50/60 dark:bg-slate-900/60">
          <div className="flex space-x-1 sm:space-x-2">
            <button
              onClick={() => setActiveTab('clauses')}
              className={`flex items-center gap-2 py-3.5 px-3 sm:px-4 text-xs sm:text-sm font-semibold border-b-2 transition ${
                activeTab === 'clauses'
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Directives & Clauses ({standardClauses.length})</span>
            </button>
            <button
              onClick={() => setActiveTab('gold_standards')}
              className={`flex items-center gap-2 py-3.5 px-3 sm:px-4 text-xs sm:text-sm font-semibold border-b-2 transition ${
                activeTab === 'gold_standards'
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Award className="w-4 h-4 text-amber-500" />
              <span>Livrables Référence ({goldStandards.length})</span>
            </button>
            <button
              onClick={() => setActiveTab('cache_telemetry')}
              className={`flex items-center gap-2 py-3.5 px-3 sm:px-4 text-xs sm:text-sm font-semibold border-b-2 transition ${
                activeTab === 'cache_telemetry'
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Zap className="w-4 h-4 text-emerald-500" />
              <span>Cache & Économies ({cacheStats?.totalHits || 0} hits)</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setRefreshing(true);
                loadData();
              }}
              disabled={refreshing}
              className="p-1.5 text-xs text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 transition"
              title="Actualiser les données"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-indigo-600' : ''}`} />
            </button>
          </div>
        </div>

        {/* Global Error Banner */}
        {error && (
          <div className="mx-5 mt-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button onClick={() => setError(null)} className="text-rose-500 hover:text-rose-700 font-bold ml-2">×</button>
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center space-y-3 text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
              <p className="text-sm">Synchronisation avec le Grand RAG de l’entreprise...</p>
            </div>
          ) : activeTab === 'clauses' ? (
            /* TAB 1: ENTERPRISE CLAUSES & DIRECTIVES */
            <div className="space-y-5">
              {/* Top Banner Action */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/60 rounded-xl p-4">
                <div>
                  <h3 className="text-sm font-bold text-indigo-950 dark:text-indigo-200 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    Tier 2 · Directives Incontournables de la Direction
                  </h3>
                  <p className="text-xs text-indigo-800/80 dark:text-indigo-300/80 mt-0.5">
                    Ces consignes sont systématiquement injectées dans le cerveau de vos agents. Ils ne peuvent ni dévier, ni répondre comme un robot lambda.
                  </p>
                </div>
                <button
                  onClick={() => setShowAddForm(!showAddForm)}
                  className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm transition shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>{showAddForm ? 'Fermer le formulaire' : 'Ajouter une directive'}</span>
                </button>
              </div>

              {/* Add Clause Form */}
              {showAddForm && (
                <form
                  onSubmit={handleCreateClause}
                  className="p-5 border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-800/90 rounded-2xl shadow-lg space-y-4 animate-in fade-in slide-in-from-top-2 duration-150"
                >
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-700">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Plus className="w-4 h-4 text-indigo-600" />
                      Nouvelle Directive Patronale ou Clause de Fonctionnement
                    </h4>
                    <span className="text-xs text-slate-400">Application immédiate au prompt système</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Intitulé de la directive *
                      </label>
                      <input
                        type="text"
                        required
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        placeholder="Ex : Plafond de remise commerciale & CGV"
                        className="w-full text-xs px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Catégorie de la règle
                      </label>
                      <select
                        value={newCategory}
                        onChange={(e) => setNewCategory(e.target.value as EnterpriseClauseCategory)}
                        className="w-full text-xs px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="directive_patron">Directive Direction / Patron</option>
                        <option value="charte_ethique">Charte Éthique & Déontologie</option>
                        <option value="tarification_cgv">Tarification, CGV & Remises</option>
                        <option value="process_metier">Procédure & Process Métier</option>
                        <option value="style_communication">Ton & Style de Rédaction</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Employé IA concerné
                      </label>
                      <select
                        value={newAgentTarget}
                        onChange={(e) => setNewAgentTarget(e.target.value)}
                        className="w-full text-xs px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="all">Tous les employés IA de l’entreprise</option>
                        {agents.map((ag) => (
                          <option key={ag.id} value={ag.id}>
                            {ag.name} ({ag.roleTitle})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Niveau de Priorité
                      </label>
                      <div className="flex items-center gap-3 pt-1">
                        <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                          <input
                            type="radio"
                            name="priority"
                            checked={newPriority === 1}
                            onChange={() => setNewPriority(1)}
                            className="text-indigo-600"
                          />
                          <span className="font-semibold text-rose-600 dark:text-rose-400">Priorité 1 (Absolue)</span>
                        </label>
                        <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                          <input
                            type="radio"
                            name="priority"
                            checked={newPriority === 2}
                            onChange={() => setNewPriority(2)}
                            className="text-indigo-600"
                          />
                          <span>Priorité 2</span>
                        </label>
                        <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                          <input
                            type="radio"
                            name="priority"
                            checked={newPriority === 3}
                            onChange={() => setNewPriority(3)}
                            className="text-indigo-600"
                          />
                          <span>Priorité 3</span>
                        </label>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Contenu de la consigne stricte *
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={newContent}
                      onChange={(e) => setNewContent(e.target.value)}
                      placeholder="Ex : Tout devis supérieur à 5 000 € requiert obligatoirement un acompte de 30% à la commande. Ne jamais accorder plus de 10% de remise sans validation expresse écrite du patron."
                      className="w-full text-xs px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newStrict}
                        onChange={(e) => setNewStrict(e.target.checked)}
                        className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
                      />
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Obligation stricte (l'agent sera sanctionné en cas de violation dans ses livrables)
                      </span>
                    </label>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddForm(false)}
                        className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                      >
                        Annuler
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-md transition disabled:opacity-50"
                      >
                        {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                        <span>Enregistrer & Propager</span>
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* Filters */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-400 flex items-center gap-1">
                    <Filter className="w-3.5 h-3.5" /> Filtrer :
                  </span>
                  <select
                    value={filterCategory}
                    onChange={(e) => setFilterCategory(e.target.value)}
                    className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                  >
                    <option value="all">Toutes les catégories</option>
                    <option value="directive_patron">Directive Direction / Patron</option>
                    <option value="charte_ethique">Charte Éthique & Valeurs</option>
                    <option value="tarification_cgv">Tarification, CGV & Remises</option>
                    <option value="process_metier">Procédure & Process Métier</option>
                    <option value="style_communication">Ton & Style de Rédaction</option>
                  </select>

                  <select
                    value={filterAgent}
                    onChange={(e) => setFilterAgent(e.target.value)}
                    className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                  >
                    <option value="all">Tous les agents cibles</option>
                    {agents.map((ag) => (
                      <option key={ag.id} value={ag.id}>
                        {ag.name}
                      </option>
                    ))}
                  </select>
                </div>

                <span className="text-xs text-slate-400">
                  {filteredStandardClauses.length} directive(s) active(s)
                </span>
              </div>

              {/* Clauses List */}
              {filteredStandardClauses.length === 0 ? (
                <div className="py-12 text-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-6 space-y-3">
                  <ShieldAlert className="w-8 h-8 mx-auto text-slate-400" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Aucune directive d’entreprise enregistrée pour ce filtre
                  </p>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Ajoutez les règles maîtresses de votre entreprise (taux de remise, clauses juridiques, ton de communication) pour que vos collaborateurs IA s’y conforment rigoureusement.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3">
                  {filteredStandardClauses.map((clause) => {
                    const catMeta = CATEGORY_LABELS[clause.category] || CATEGORY_LABELS.directive_patron;
                    const IconComp = catMeta.icon;
                    const targetAgent = clause.assignedAgentIds[0]
                      ? agents.find((a) => a.id === clause.assignedAgentIds[0])
                      : null;

                    return (
                      <div
                        key={clause.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 shadow-sm hover:border-indigo-300 dark:hover:border-indigo-700 transition space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            <span className={`p-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 shrink-0 ${catMeta.color}`}>
                              <IconComp className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">{catMeta.label}</span>
                            </span>
                            <div>
                              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                {clause.title}
                                {clause.isStrictEnforcement && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-200 dark:border-rose-900">
                                    Obligation Stricte
                                  </span>
                                )}
                                <span className="text-[10px] text-slate-400 font-normal">
                                  P{clause.priority}
                                </span>
                              </h4>
                              <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                                <span className="flex items-center gap-1">
                                  <Users className="w-3 h-3" />
                                  {clause.appliesToAllAgents
                                    ? 'Tous les employés IA'
                                    : targetAgent
                                      ? `${targetAgent.name} (${targetAgent.roleTitle})`
                                      : 'Agent spécifique'}
                                </span>
                                <span>•</span>
                                <span>Enregistré le {new Date(clause.createdAt).toLocaleDateString('fr-FR')}</span>
                              </div>
                            </div>
                          </div>

                          <button
                            onClick={() => handleDeleteClause(clause.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                            title="Supprimer cette directive"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-sans whitespace-pre-wrap">
                          {clause.content}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : activeTab === 'gold_standards' ? (
            /* TAB 2: GOLD STANDARDS & VERIFIED DELIVERABLES */
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-xl p-4">
                <div>
                  <h3 className="text-sm font-bold text-amber-950 dark:text-amber-200 flex items-center gap-2">
                    <Award className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    Tier 3 · Livrables de Référence (Gold Standards)
                  </h3>
                  <p className="text-xs text-amber-800/80 dark:text-amber-300/80 mt-0.5">
                    Tous les rapports et documents validés par vous (ou ingérés manuellement) servent de modèles parfaits que les agents imitent dans leurs futurs travaux.
                  </p>
                </div>
                <button
                  onClick={() => setShowIngestModal(true)}
                  className="px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm transition shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Ingérer un document référence</span>
                </button>
              </div>

              {/* Ingest Modal */}
              {showIngestModal && (
                <form
                  onSubmit={handleIngestGoldStandard}
                  className="p-5 border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-800/90 rounded-2xl shadow-lg space-y-4 animate-in fade-in slide-in-from-top-2 duration-150"
                >
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-700">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Award className="w-4 h-4 text-amber-600" />
                      Ingérer un Livrable / Modèle de Référence (Gold Standard)
                    </h4>
                    <span className="text-xs text-slate-400">Apprentissage continu</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Titre du livrable de référence *
                      </label>
                      <input
                        type="text"
                        required
                        value={ingestTitle}
                        onChange={(e) => setIngestTitle(e.target.value)}
                        placeholder="Ex : Rapport d’audit SEO type validé 2026"
                        className="w-full text-xs px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Agent apprenant
                      </label>
                      <select
                        value={ingestAgentId}
                        onChange={(e) => setIngestAgentId(e.target.value)}
                        className="w-full text-xs px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      >
                        {agents.map((ag) => (
                          <option key={ag.id} value={ag.id}>
                            {ag.name} ({ag.roleTitle})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Contenu ou structure du document d’excellence *
                    </label>
                    <textarea
                      required
                      rows={5}
                      value={ingestContent}
                      onChange={(e) => setIngestContent(e.target.value)}
                      placeholder="Collez ici le livrable parfait, ses rubriques types, le niveau de détail attendu ou un plan d’action exemplaire..."
                      className="w-full text-xs px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowIngestModal(false)}
                      className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-md transition disabled:opacity-50"
                    >
                      {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Award className="w-3.5 h-3.5" />}
                      <span>Ingérer dans le Grand RAG</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Gold Standards List */}
              {goldStandards.length === 0 ? (
                <div className="py-12 text-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-6 space-y-3">
                  <FileCheck className="w-8 h-8 mx-auto text-amber-500" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Aucun livrable de référence ingéré pour le moment
                  </p>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Dès que vous cliquez sur « Valider » ou « Vérifier » sur un livrable d’un agent dans le Bureau, ou via le bouton ci-dessus, il est automatiquement enregistré ici comme modèle d’excellence.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3">
                  {goldStandards.map((gold) => {
                    const assignedAgent = gold.assignedAgentIds[0]
                      ? agents.find((a) => a.id === gold.assignedAgentIds[0])
                      : null;

                    return (
                      <div
                        key={gold.id}
                        className="p-4 rounded-xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/20 dark:bg-amber-950/20 shadow-sm space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            <span className="p-1.5 rounded-lg bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-semibold flex items-center gap-1 shrink-0">
                              <Award className="w-3.5 h-3.5" />
                              <span>Gold Standard</span>
                            </span>
                            <div>
                              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                {gold.title}
                              </h4>
                              <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                                <span className="flex items-center gap-1">
                                  <Users className="w-3 h-3" />
                                  Agent référence : {assignedAgent ? `${assignedAgent.name} (${assignedAgent.roleTitle})` : 'Équipe IA'}
                                </span>
                                <span>•</span>
                                <span>Validé le {new Date(gold.createdAt).toLocaleDateString('fr-FR')}</span>
                              </div>
                            </div>
                          </div>

                          <button
                            onClick={() => handleDeleteClause(gold.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-white dark:hover:bg-slate-800 transition"
                            title="Retirer ce livrable de référence"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-amber-100 dark:border-amber-900/40 text-xs text-slate-700 dark:text-slate-300 font-mono line-clamp-4 hover:line-clamp-none transition-all">
                          {gold.content}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* TAB 3: CACHE TELEMETRY & SAVINGS */
            <div className="space-y-6">
              {/* Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30">
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5" /> Requêtes Évitées (Hits)
                  </span>
                  <p className="text-2xl font-bold text-emerald-950 dark:text-emerald-100 mt-1">
                    {cacheStats?.totalHits || 0}
                  </p>
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400">
                    Taux de hit : {cacheStats?.hitRatePercent || 0}%
                  </span>
                </div>

                <div className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 dark:bg-indigo-950/30">
                  <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" /> Jetons Économisés
                  </span>
                  <p className="text-2xl font-bold text-indigo-950 dark:text-indigo-100 mt-1">
                    {(cacheStats?.totalTokensSaved || 0).toLocaleString()}
                  </p>
                  <span className="text-[10px] text-indigo-600 dark:text-indigo-400">
                    Tokens input & output préservés
                  </span>
                </div>

                <div className="p-4 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/30">
                  <span className="text-xs font-semibold text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5" /> Entrées en Cache
                  </span>
                  <p className="text-2xl font-bold text-sky-950 dark:text-sky-100 mt-1">
                    {cacheStats?.totalEntries || 0}
                  </p>
                  <span className="text-[10px] text-sky-600 dark:text-sky-400">
                    RAM + Table PostgreSQL
                  </span>
                </div>

                <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/30">
                  <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5" /> Crédits Sauvegardés
                  </span>
                  <p className="text-2xl font-bold text-amber-950 dark:text-amber-100 mt-1">
                    {(cacheStats?.totalCreditsSaved || 0).toFixed(1)}
                  </p>
                  <span className="text-[10px] text-amber-600 dark:text-amber-400">
                    Économie budgétaire nette
                  </span>
                </div>
              </div>

              {/* Dual-Layer Architecture Explainer */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Layers className="w-4 h-4 text-indigo-600" />
                    Fonctionnement du Cache Dual-Layer Persistant & Sémantique
                  </h4>
                  <button
                    onClick={handlePurgeCache}
                    className="px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950 text-xs font-semibold flex items-center gap-1.5 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Vider le Cache d'Intelligence</span>
                  </button>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Le système intercepte chaque requête avant tout appel vers Gemini, OpenAI, Claude ou BYOM.
                  Si une question identique ou à 85%+ de similarité sémantique a déjà reçu une réponse vérifiée, celle-ci est retournée instantanément avec latence nulle et <strong>zéro crédit déduit</strong>. Même si le cache RAM redémarre, la table SQL PostgreSQL <code>agent_intelligence_cache</code> assure la persistance pérenne.
                </p>
              </div>

              {/* Recent Cache Entries */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Dernières Requêtes Mémorisées ({cacheStats?.recentEntries?.length || 0})
                  </h4>
                  <span className="text-[11px] text-slate-400">Indexées par empreinte SHA-256</span>
                </div>

                {!cacheStats?.recentEntries || cacheStats.recentEntries.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400 border border-slate-200 dark:border-slate-800 rounded-xl">
                    Aucune entrée dans le cache actuellement. Posez une question à un agent pour initialiser la mémoire vive.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {cacheStats.recentEntries.slice(0, 8).map((entry) => (
                      <div
                        key={entry.id}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-slate-900 dark:text-white truncate">
                            {entry.normalizedPrompt}
                          </p>
                          <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                            <span className="font-mono">{entry.promptHash.slice(0, 10)}...</span>
                            <span>•</span>
                            <span>{entry.tokensInput + entry.tokensOutput} tokens</span>
                            <span>•</span>
                            <span className="text-emerald-600 font-semibold">{entry.hitCount} utilisation(s)</span>
                          </div>
                        </div>

                        <span className="text-[10px] font-semibold px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                          {entry.modelId}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>Grand RAG & Moteur d’Apprentissage Actifs</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold rounded-xl transition"
          >
            Fermer
          </button>
        </div>

      </div>
    </div>
  );
};
