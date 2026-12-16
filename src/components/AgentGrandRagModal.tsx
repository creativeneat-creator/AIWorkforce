import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  Database,
  FileCheck,
  FileText,
  Filter,
  Globe2,
  Layers,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import { confirmAndRunAction } from '../lib/actionConfirmBus';
import type {
  AgentIntelligenceCacheStats,
  AgentRecord,
  EnterpriseClause,
  EnterpriseClauseCategory,
  SharedKnowledgePack,
} from '../shared/types.ts';

interface AgentGrandRagModalProps {
  organizationId: string;
  agents: AgentRecord[];
  isPlatformAdmin?: boolean;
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
  isPlatformAdmin = false,
  onClose,
  onNotice,
}) => {
  const [activeTab, setActiveTab] = useState<'clauses' | 'shared_packs' | 'gold_standards' | 'cache_telemetry'>('clauses');
  const [clauses, setClauses] = useState<EnterpriseClause[]>([]);
  const [sharedPacks, setSharedPacks] = useState<SharedKnowledgePack[]>([]);
  const [cacheStats, setCacheStats] = useState<AgentIntelligenceCacheStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Shared packs tab filter, resolve & admin review state
  const [packQuery, setPackQuery] = useState('');
  const [packCountryFilter, setPackCountryFilter] = useState('all');
  const [resolveFamily, setResolveFamily] = useState('pedagogy_tutor');
  const [resolveCountry, setResolveCountry] = useState('BJ');
  const [resolveLevel, setResolveLevel] = useState('');
  const [resolveSubject, setResolveSubject] = useState('');
  const [resolvingPack, setResolvingPack] = useState(false);
  const [expandedPackId, setExpandedPackId] = useState<string | null>(null);
  const [reviewingPackId, setReviewingPackId] = useState<string | null>(null);
  const [showTocScanner, setShowTocScanner] = useState(false);
  const [tocTitle, setTocTitle] = useState('');
  const [tocLevel, setTocLevel] = useState('');
  const [tocCountry, setTocCountry] = useState('BJ');
  const [tocText, setTocText] = useState('');
  const [tocFile, setTocFile] = useState<File | null>(null);
  const [tocShareCommunity, setTocShareCommunity] = useState(false);
  const [extractingToc, setExtractingToc] = useState(false);

  // New / Edit clause form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingClauseId, setEditingClauseId] = useState<string | null>(null);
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
  const [ingestAgentId, setIngestAgentId] = useState(agents[0]?.id || 'all');
  const [ingestContent, setIngestContent] = useState('');

  // Fetch clauses, mutualized shared packs and cache telemetry
  async function loadData() {
    try {
      setError(null);
      const [clausesData, cacheData, sharedPacksData] = await Promise.all([
        apiFetch<{ clauses: EnterpriseClause[] }>(
          `/api/desk/grand-rag/clauses?organizationId=${encodeURIComponent(organizationId)}`,
        ),
        apiFetch<{ stats: AgentIntelligenceCacheStats }>(
          `/api/desk/cache/stats?organizationId=${encodeURIComponent(organizationId)}`,
        ),
        apiFetch<{ packs: SharedKnowledgePack[] }>(
          `/api/shared-rag/packs?includePending=${isPlatformAdmin ? 'true' : 'false'}`,
        ).catch(() => ({ packs: [] as SharedKnowledgePack[] })),
      ]);

      setClauses(clausesData.clauses || []);
      setCacheStats(cacheData.stats || null);
      setSharedPacks(sharedPacksData.packs || []);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur de connexion au service Grand RAG.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [organizationId, isPlatformAdmin]);

  function openNewClauseForm() {
    setEditingClauseId(null);
    setNewTitle('');
    setNewCategory('directive_patron');
    setNewContent('');
    setNewPriority(1);
    setNewStrict(true);
    setNewAgentTarget('all');
    setShowAddForm(true);
  }

  function startEditClause(clause: EnterpriseClause) {
    setEditingClauseId(clause.id);
    setNewTitle(clause.title);
    setNewCategory(clause.category);
    setNewContent(clause.content);
    setNewPriority(clause.priority);
    setNewStrict(clause.isStrictEnforcement);
    setNewAgentTarget(
      clause.appliesToAllAgents || !clause.assignedAgentIds?.length
        ? 'all'
        : clause.assignedAgentIds[0],
    );
    setShowAddForm(true);
  }

  // Create or update directive
  async function handleSaveClause(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) return;

    try {
      setSubmitting(true);
      setError(null);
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

      if (editingClauseId) {
        await apiFetch(`/api/desk/grand-rag/clauses/${encodeURIComponent(editingClauseId)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        onNotice?.('Directive mise à jour et cache d’intelligence automatiquement rafraîchi.');
      } else {
        await apiFetch('/api/desk/grand-rag/clauses', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onNotice?.('Directive patron enregistrée et propagée à l’ensemble des agents.');
      }

      setEditingClauseId(null);
      setNewTitle('');
      setNewContent('');
      setShowAddForm(false);
      await loadData();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Échec de l’enregistrement de la directive.');
    } finally {
      setSubmitting(false);
    }
  }

  // Delete directive
  async function handleDeleteClause(id: string, titleLabel?: string) {
    await confirmAndRunAction(
      {
        title: 'Supprimer cette directive du Grand RAG ?',
        description: titleLabel
          ? `La directive « ${titleLabel} » sera retirée du contexte des agents et le cache associé sera réinitialisé.`
          : 'Cette directive sera retirée du contexte des agents et le cache associé sera réinitialisé.',
        confirmLabel: 'Supprimer',
        tone: 'danger',
      },
      async () => {
        try {
          await apiFetch(
            `/api/desk/grand-rag/clauses/${encodeURIComponent(id)}?organizationId=${encodeURIComponent(organizationId)}`,
            { method: 'DELETE' },
          );
          setClauses((prev) => prev.filter((c) => c.id !== id));
          onNotice?.('Directive supprimée du Grand RAG.');
        } catch (err: any) {
          if (isActionCancelled(err)) return;
          setError(err?.message || 'Erreur suppression directive.');
        }
      },
    );
  }

  // Ingest manual gold standard
  async function handleIngestGoldStandard(e: React.FormEvent) {
    e.preventDefault();
    if (!ingestTitle.trim() || !ingestContent.trim()) return;

    try {
      setSubmitting(true);
      setError(null);
      const targetAgent = ingestAgentId === 'all' ? null : agents.find((a) => a.id === ingestAgentId) || null;
      await apiFetch('/api/desk/grand-rag/ingest-deliverable', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          deliverableTitle: ingestTitle.trim(),
          deliverableContent: ingestContent.trim(),
          agentId: targetAgent?.id || undefined,
          agentName: targetAgent?.name || 'Équipe IA (Partagé)',
        }),
      });

      setIngestTitle('');
      setIngestContent('');
      setShowIngestModal(false);
      onNotice?.('Livrable de référence ingéré dans le Grand RAG (Gold Standard).');
      await loadData();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Échec de l’ingestion.');
    } finally {
      setSubmitting(false);
    }
  }

  // Purge intelligence cache
  async function handlePurgeCache() {
    await confirmAndRunAction(
      {
        title: 'Vider le Cache d’Intelligence ?',
        description:
          'Les requêtes futures régénéreront de nouvelles réponses à partir des clauses Grand RAG actuelles au lieu d’utiliser les réponses mémorisées.',
        confirmLabel: 'Vider le cache',
        tone: 'danger',
      },
      async () => {
        try {
          setRefreshing(true);
          const data = await apiFetch<{ success: boolean; purgedCount?: number }>(
            '/api/desk/cache/purge',
            {
              method: 'POST',
              body: JSON.stringify({ organizationId }),
            },
          );
          const count = Number(data?.purgedCount || 0);
          onNotice?.(`Cache d’intelligence vidé avec succès (${count} entrée(s) réinitialisée(s)).`);
          await loadData();
        } catch (err: any) {
          if (isActionCancelled(err)) return;
          setError(err?.message || 'Erreur lors du vidage du cache.');
          setRefreshing(false);
        }
      },
    );
  }

  // Resolve or auto-create a mutualized pack
  async function handleResolveSharedPack(e: React.FormEvent) {
    e.preventDefault();
    if (!resolveLevel.trim()) return;
    setResolvingPack(true);
    setError(null);
    try {
      const res = await apiFetch<{
        pack: SharedKnowledgePack;
        cacheHit: boolean;
        creditsChargedToUser: number;
      }>('/api/shared-rag/packs/resolve', {
        method: 'POST',
        skipConfirm: true,
        body: JSON.stringify({
          organizationId,
          roleFamily: resolveFamily,
          countryCode: resolveCountry.trim().toUpperCase() || 'FR',
          levelOrSector: resolveLevel.trim(),
          subject: resolveSubject.trim() || undefined,
        }),
      });
      onNotice?.(
        res.cacheHit
          ? `Pack « ${res.pack.title} » servi depuis la base mutualisée (0 crédit).`
          : `Pack « ${res.pack.title} » indexé une fois pour toute la plateforme (0 crédit facturé).`,
      );
      setResolveLevel('');
      setResolveSubject('');
      await loadData();
      setExpandedPackId(res.pack.id);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de préparer ce pack mutualisé.');
    } finally {
      setResolvingPack(false);
    }
  }

  // Extract a quick syllabus TOC (text or file)
  async function handleExtractTocQuick(e: React.FormEvent) {
    e.preventDefault();
    if (!tocText.trim() && !tocFile) return;
    setExtractingToc(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('organizationId', organizationId);
      form.append('title', tocTitle.trim() || tocFile?.name || 'Sommaire de cours');
      form.append('countryCode', tocCountry.trim().toUpperCase() || 'BJ');
      if (tocLevel.trim()) form.append('levelOrSector', tocLevel.trim());
      if (tocText.trim()) form.append('rawText', tocText.trim());
      if (tocFile) form.append('file', tocFile);
      form.append('shareToPublicCatalog', tocShareCommunity ? 'true' : 'false');

      await apiFetch('/api/shared-rag/extract-toc', {
        method: 'POST',
        skipConfirm: true,
        body: form,
      });

      onNotice?.(
        tocShareCommunity
          ? 'Sommaire structuré dans votre Grand RAG et soumis pour validation communautaire.'
          : 'Sommaire structuré et injecté dans votre Grand RAG privé (0 crédit).',
      );
      setTocTitle('');
      setTocLevel('');
      setTocText('');
      setTocFile(null);
      setShowTocScanner(false);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de l’extraction du sommaire.');
    } finally {
      setExtractingToc(false);
    }
  }

  // Admin review of community-submitted pack
  async function handleReviewPack(packId: string, decision: 'approve' | 'reject') {
    setReviewingPackId(packId);
    setError(null);
    try {
      await apiFetch(`/api/shared-rag/packs/${encodeURIComponent(packId)}/review`, {
        method: 'POST',
        skipConfirm: true,
        body: JSON.stringify({ organizationId, decision }),
      });
      onNotice?.(
        decision === 'approve'
          ? 'Pack communautaire approuvé et activé pour tous les utilisateurs.'
          : 'Contribution rejetée et archivée.',
      );
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de la modération du pack.');
    } finally {
      setReviewingPackId(null);
    }
  }

  const standardClauses = clauses.filter((c) => c.category !== 'livrable_reference');
  const goldStandards = clauses.filter((c) => c.category === 'livrable_reference');

  const filteredStandardClauses = standardClauses.filter((c) => {
    if (filterCategory !== 'all' && c.category !== filterCategory) return false;
    if (filterAgent !== 'all' && !c.appliesToAllAgents && !c.assignedAgentIds.includes(filterAgent)) return false;
    return true;
  });

  const filteredSharedPacks = sharedPacks.filter((p) => {
    if (packCountryFilter !== 'all' && p.countryCode !== packCountryFilter) return false;
    if (packQuery.trim()) {
      const q = packQuery.trim().toLowerCase();
      const hay = `${p.title} ${p.levelOrSector} ${p.summary} ${(p.chapters || []).join(' ')} ${(p.keyReferences || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const pendingPacksCount = sharedPacks.filter((p) => p.status === 'pending_review').length;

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
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-5 bg-slate-50/60 dark:bg-slate-900/60">
          <div className="flex flex-wrap items-center gap-1 sm:gap-2">
            <button
              onClick={() => setActiveTab('clauses')}
              className={`flex items-center gap-2 py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 transition whitespace-nowrap ${
                activeTab === 'clauses'
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Directives & Clauses ({standardClauses.length})</span>
            </button>
            <button
              onClick={() => setActiveTab('shared_packs')}
              className={`flex items-center gap-2 py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 transition whitespace-nowrap ${
                activeTab === 'shared_packs'
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Globe2 className="w-4 h-4 text-sky-500" />
              <span>Packs Mutualisés 0 cr. ({sharedPacks.length})</span>
              {isPlatformAdmin && pendingPacksCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-bold">
                  {pendingPacksCount} à valider
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('gold_standards')}
              className={`flex items-center gap-2 py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 transition whitespace-nowrap ${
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
              className={`flex items-center gap-2 py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 transition whitespace-nowrap ${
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
                  onClick={() => (showAddForm ? (setShowAddForm(false), setEditingClauseId(null)) : openNewClauseForm())}
                  className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm transition shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>{showAddForm ? 'Fermer le formulaire' : 'Ajouter une directive'}</span>
                </button>
              </div>

              {/* 3-Tier Pyramide Cognitive Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
                  <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    Palier 1 · Socle Métier & Normes
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Règles réglementaires du pays, garde-fous déontologiques et posture métier de chaque poste.
                  </p>
                </div>
                <div className="p-3 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20">
                  <div className="text-[11px] font-bold text-indigo-800 dark:text-indigo-300">
                    Palier 2 · Coffre Privé Entreprise
                  </div>
                  <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300/80 mt-0.5">
                    Vos clauses strictes, plafonds de remises, CGV, style maison et décisions de réunions.
                  </p>
                </div>
                <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20">
                  <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                    Palier 3 · Mémoire Agent & Gold Standards
                  </div>
                  <p className="text-[11px] text-amber-700/80 dark:text-amber-300/80 mt-0.5">
                    Vos livrables validés transformés en modèles d’excellence réutilisés automatiquement.
                  </p>
                </div>
              </div>

              {/* Add / Edit Clause Form */}
              {showAddForm && (
                <form
                  onSubmit={handleSaveClause}
                  className="p-5 border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-800/90 rounded-2xl shadow-lg space-y-4 animate-in fade-in slide-in-from-top-2 duration-150"
                >
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-700">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      {editingClauseId ? (
                        <Pencil className="w-4 h-4 text-indigo-600" />
                      ) : (
                        <Plus className="w-4 h-4 text-indigo-600" />
                      )}
                      {editingClauseId
                        ? 'Modifier la Directive Patronale'
                        : 'Nouvelle Directive Patronale ou Clause de Fonctionnement'}
                    </h4>
                    <span className="text-xs text-slate-400">Application immédiate & purge cache auto</span>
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

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditClause(clause)}
                              className="p-1.5 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                              title="Modifier cette directive"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteClause(clause.id, clause.title)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                              title="Supprimer cette directive"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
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
          ) : activeTab === 'shared_packs' ? (
            /* TAB 2: MUTUALIZED ZERO-CREDIT SHARED RAG PACKS & SCAN SOMMAIRE RAPIDE */
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900/60 rounded-xl p-4">
                <div>
                  <h3 className="text-sm font-bold text-sky-950 dark:text-sky-200 flex items-center gap-2">
                    <Globe2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    Palier 1.5 · Packs Programmes & Référentiels Mutualisés (0 crédit)
                  </h3>
                  <p className="text-xs text-sky-900/80 dark:text-sky-300/80 mt-0.5">
                    Indexés 1 fois dans la base partagée (programmes scolaires Bénin/CI/SN/FR, normes OHADA, SYSCOHADA, BTP) et servis instantanément à tous les utilisateurs sans re-scanner de manuels ni dépenser de crédits.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTocScanner((v) => !v)}
                  className="px-3 py-2 bg-sky-700 hover:bg-sky-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm transition shrink-0"
                >
                  <Upload className="w-4 h-4" />
                  <span>{showTocScanner ? 'Fermer Scan Sommaire' : 'Scan Sommaire Rapide'}</span>
                </button>
              </div>

              {showTocScanner && (
                <form
                  onSubmit={handleExtractTocQuick}
                  className="p-4 border border-sky-200 dark:border-sky-800 bg-white dark:bg-slate-800/80 rounded-2xl space-y-3"
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Extraire un sommaire (1 photo/PDF de table des matières ou texte collé)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={tocTitle}
                      onChange={(e) => setTocTitle(e.target.value)}
                      placeholder="Titre (ex. Manuel Maths 4ème Bénin)"
                      className="text-xs px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={tocCountry}
                      onChange={(e) => setTocCountry(e.target.value)}
                      placeholder="Pays (BJ, CI, SN, FR...)"
                      className="text-xs px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={tocLevel}
                      onChange={(e) => setTocLevel(e.target.value)}
                      placeholder="Classe / Niveau (ex. 4ème, 3ème, CM2)"
                      className="text-xs px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                  </div>
                  <textarea
                    rows={3}
                    value={tocText}
                    onChange={(e) => setTocText(e.target.value)}
                    placeholder="Collez ici la table des matières, la liste des chapitres ou les points clés du cahier..."
                    className="w-full text-xs px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        type="file"
                        accept=".pdf,.txt,.md,.csv,image/*"
                        onChange={(e) => setTocFile(e.target.files?.[0] || null)}
                        className="text-xs text-slate-600 dark:text-slate-300"
                      />
                      <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={tocShareCommunity}
                          onChange={(e) => setTocShareCommunity(e.target.checked)}
                          className="rounded text-sky-700"
                        />
                        Proposer au catalogue mutualisé (après validation admin)
                      </label>
                    </div>
                    <button
                      type="submit"
                      disabled={extractingToc || (!tocText.trim() && !tocFile)}
                      className="px-4 py-2 bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      {extractingToc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      Extraire & Enregistrer
                    </button>
                  </div>
                </form>
              )}

              {/* Resolve / Cache Miss Generator */}
              <form
                onSubmit={handleResolveSharedPack}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 space-y-3"
              >
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Préparer ou retrouver un pack manquant (indexé 1 fois, 0 crédit utilisateur)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                  <select
                    value={resolveFamily}
                    onChange={(e) => setResolveFamily(e.target.value)}
                    className="text-xs px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
                  >
                    <option value="pedagogy_tutor">Éducation / Répétiteur</option>
                    <option value="finance_audit">Finance / SYSCOHADA</option>
                    <option value="legal_compliance">Juridique / OHADA</option>
                    <option value="construction_btp">BTP / Ingénierie</option>
                    <option value="health_clinical">Santé / Officine</option>
                    <option value="commerce_sales">Commerce / Ventes</option>
                    <option value="marketing_comm">Marketing / Comm</option>
                    <option value="hr_ops">RH / Paie</option>
                  </select>
                  <input
                    type="text"
                    value={resolveCountry}
                    onChange={(e) => setResolveCountry(e.target.value)}
                    placeholder="Pays (BJ, CI, SN, FR)"
                    className="text-xs px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
                  />
                  <input
                    type="text"
                    value={resolveLevel}
                    onChange={(e) => setResolveLevel(e.target.value)}
                    placeholder="Classe ou secteur (ex. Terminale D)"
                    required
                    className="sm:col-span-2 text-xs px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
                  />
                  <button
                    type="submit"
                    disabled={resolvingPack || !resolveLevel.trim()}
                    className="px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    {resolvingPack ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    Auto-charger
                  </button>
                </div>
              </form>

              {/* Filter Packs */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={packQuery}
                    onChange={(e) => setPackQuery(e.target.value)}
                    placeholder="Rechercher un programme (ex. 4ème, Bénin, OHADA, SYSCOHADA, BTP)..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                  />
                </div>
                <select
                  value={packCountryFilter}
                  onChange={(e) => setPackCountryFilter(e.target.value)}
                  className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                >
                  <option value="all">Tous les pays / zones</option>
                  {Array.from(new Set(sharedPacks.map((p) => p.countryCode))).map((cc) => (
                    <option key={cc} value={cc}>
                      {cc}
                    </option>
                  ))}
                </select>
              </div>

              {/* Packs List */}
              {filteredSharedPacks.length === 0 ? (
                <div className="py-10 text-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  Aucun pack mutualisé ne correspond à ce filtre. Utilisez « Auto-charger » ci-dessus pour indexer le programme recherché.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3">
                  {filteredSharedPacks.map((pack) => {
                    const isExpanded = expandedPackId === pack.id;
                    return (
                      <div
                        key={pack.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 space-y-2"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300">
                                {pack.countryCode} · {pack.levelOrSector}
                              </span>
                              <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900">
                                0 crédit · {pack.usageCount || 0} util.
                              </span>
                              {pack.status === 'pending_review' && (
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                                  En attente de validation Admin
                                </span>
                              )}
                              {pack.status === 'rejected' && (
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                                  Rejeté
                                </span>
                              )}
                            </div>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                              {pack.title}
                            </h4>
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                              {pack.summary}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setExpandedPackId(isExpanded ? null : pack.id)}
                              className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                            >
                              {isExpanded ? 'Masquer chapitres' : `Voir programme (${pack.chapters.length})`}
                            </button>
                            {isPlatformAdmin && pack.status === 'pending_review' && (
                              <>
                                <button
                                  type="button"
                                  disabled={reviewingPackId === pack.id}
                                  onClick={() => handleReviewPack(pack.id, 'approve')}
                                  className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white"
                                >
                                  Approuver
                                </button>
                                <button
                                  type="button"
                                  disabled={reviewingPackId === pack.id}
                                  onClick={() => handleReviewPack(pack.id, 'reject')}
                                  className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                                >
                                  Rejeter
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                            {pack.chapters.length > 0 && (
                              <div>
                                <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                  Chapitres & axes indexés :
                                </div>
                                <ul className="list-disc pl-5 space-y-0.5 text-slate-600 dark:text-slate-400">
                                  {pack.chapters.map((t, idx) => (
                                    <li key={idx}>{t}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            {pack.keyReferences.length > 0 && (
                              <div>
                                <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                  Références & manuels associés :
                                </div>
                                <ul className="list-disc pl-5 space-y-0.5 text-slate-600 dark:text-slate-400">
                                  {pack.keyReferences.map((refItem, idx) => (
                                    <li key={idx}>{refItem}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        )}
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
                        <option value="all">Toute l’équipe IA (Référence partagée)</option>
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
                            type="button"
                            onClick={() => handleDeleteClause(gold.id, gold.title)}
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
