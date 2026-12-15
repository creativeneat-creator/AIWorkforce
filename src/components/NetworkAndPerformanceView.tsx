import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  Share2,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AgentPerformanceSummary,
  ExpansionProposal,
  ProfessionDefinition,
  SharedWorkforceResource,
  SupportedLanguage,
  UiMode,
} from '../shared/types';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';

interface NetworkAndPerfProps {
  uiMode: UiMode;
  language: SupportedLanguage;
  organizationId: string;
  organizationName: string;
  professions: ProfessionDefinition[];
  isPlatformAdmin?: boolean;
  onRefreshWorkspace: () => Promise<void>;
}

interface Phase711PerfState {
  sharedResources: SharedWorkforceResource[];
  performance: AgentPerformanceSummary[];
}

export const NetworkAndPerformanceView: React.FC<NetworkAndPerfProps> = ({
  uiMode,
  language,
  organizationId,
  organizationName,
  professions,
  isPlatformAdmin = false,
  onRefreshWorkspace,
}) => {
  const [tab, setTab] = useState<'network' | 'performance' | 'expansion'>('network');
  const [state, setState] = useState<Phase711PerfState>({
    sharedResources: [],
    performance: [],
  });
  const [expansions, setExpansions] = useState<ExpansionProposal[]>([]);

  // Share form
  const [shareType, setShareType] = useState<'profession' | 'skill' | 'procedure'>('profession');
  const [selectedProfId, setSelectedProfId] = useState(professions[0]?.id || '');
  const [shareTitle, setShareTitle] = useState('');
  const [shareDomain, setShareDomain] = useState('Opérations');
  const [shareDesc, setShareDesc] = useState('');
  const [shareLicense, setShareLicense] = useState<'free_community' | 'organization_share'>('free_community');
  const [shareConsent, setShareConsent] = useState(false);

  // Performance review AI + Year-End Rewards
  const [reviewing, setReviewing] = useState(false);
  const [aiReview, setAiReview] = useState<{ executiveSummary: string; recommendations: string[] } | null>(
    null,
  );
  const [rewardTarget, setRewardTarget] = useState<AgentPerformanceSummary | null>(null);
  const [rewardLabel, setRewardLabel] = useState('Prime d’Excellence Or');
  const [rewardNote, setRewardNote] = useState('');
  const [savingReward, setSavingReward] = useState(false);

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadData() {
    try {
      const [res, expRes] = await Promise.all([
        apiFetch<Phase711PerfState>(
          `/api/phase711/state?organizationId=${encodeURIComponent(organizationId)}`,
        ),
        apiFetch<{ proposals: ExpansionProposal[] }>(
          `/api/phase711/expansion?organizationId=${encodeURIComponent(organizationId)}`,
        ),
      ]);
      setState({
        sharedResources: res.sharedResources || [],
        performance: res.performance || [],
      });
      setExpansions(expRes.proposals || []);
    } catch {
      // handled cleanly
    }
  }

  useEffect(() => {
    loadData();
  }, [organizationId]);

  async function handleProposeExpansion() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/phase711/expansion/propose', {
        method: 'POST',
        body: JSON.stringify({ organizationId, language }),
      });
      setNotice('Propositions d’auto-expansion générées à partir de votre activité réelle.');
      await loadData();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur analyse auto-expansion.');
    } finally {
      setBusy(false);
    }
  }

  async function handleResolveExpansion(id: string, decision: 'approved' | 'rejected') {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/phase711/expansion/${id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ organizationId, decision }),
      });
      setNotice(decision === 'approved' ? 'Proposition validée et ajoutée à votre catalogue.' : 'Proposition refusée.');
      await Promise.all([loadData(), onRefreshWorkspace()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur décision auto-expansion.');
    } finally {
      setBusy(false);
    }
  }

  async function handleShareResource(e: React.FormEvent) {
    e.preventDefault();
    if (!shareConsent || !shareTitle.trim() || !shareDesc.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const chosenProf = professions.find((p) => p.id === selectedProfId);
      await apiFetch('/api/phase711/network/share', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          creatorAttribution: organizationName,
          resourceType: shareType,
          title: shareTitle.trim(),
          domain: shareDomain.trim(),
          description: shareDesc.trim(),
          licenseType: shareLicense,
          payload: chosenProf
            ? {
                category: chosenProf.category,
                isRegulated: chosenProf.isRegulated,
                guardrailPolicy: chosenProf.guardrailPolicy,
                responsibilities: chosenProf.responsibilities,
                tasks: chosenProf.tasks,
                skillsRequired: chosenProf.skillsRequired,
                softwareRequired: chosenProf.softwareRequired,
              }
            : {},
        }),
      });
      setShareTitle('');
      setShareDesc('');
      setShareConsent(false);
      setNotice('Ressource soumise à la file de modération communautaire avec attribution créateur.');
      await loadData();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur soumission ressource.');
    } finally {
      setBusy(false);
    }
  }

  async function handleModerate(id: string, decision: 'approved' | 'rejected') {
    setError(null);
    try {
      await apiFetch(`/api/phase711/network/${id}/moderate`, {
        method: 'POST',
        body: JSON.stringify({ organizationId, decision }),
      });
      await loadData();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur modération.');
    }
  }

  async function handleInstall(id: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/phase711/network/${id}/install`, {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      setNotice('Ressource installée dans votre catalogue privé de métiers.');
      await Promise.all([loadData(), onRefreshWorkspace()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur installation.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRunPerfReview() {
    setReviewing(true);
    setError(null);
    try {
      const res = await apiFetch<{
        review: { executiveSummary: string; recommendations: string[] };
      }>('/api/phase711/performance/review', {
        method: 'POST',
        body: JSON.stringify({ organizationId, language }),
      });
      setAiReview(res.review);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur revue de performance.');
    } finally {
      setReviewing(false);
    }
  }

  async function handleToggleAgentStatus(agentId: string, currentStatus: string) {
    const next = currentStatus === 'suspended' ? 'reactivated' : 'suspended';
    setError(null);
    try {
      await apiFetch('/api/phase2/movements', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          agentId,
          movementType: next,
          reason: 'Décision depuis Performance Management',
        }),
      });
      await Promise.all([loadData(), onRefreshWorkspace()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur mise à jour statut.');
    }
  }

  async function handleGrantReward(e: React.FormEvent) {
    e.preventDefault();
    if (!rewardTarget || !rewardLabel.trim()) return;
    setSavingReward(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ performance?: AgentPerformanceSummary[] }>(
        '/api/phase711/performance/reward',
        {
          method: 'POST',
          body: JSON.stringify({
            organizationId,
            agentId: rewardTarget.agentId,
            rewardLabel: rewardLabel.trim(),
            rewardNote: rewardNote.trim() || undefined,
          }),
        },
      );
      if (Array.isArray(res.performance)) {
        setState((prev) => ({ ...prev, performance: res.performance! }));
      } else {
        await loadData();
      }
      setNotice(`Récompense « ${rewardLabel.trim()} » attribuée à ${rewardTarget.agentName}.`);
      setRewardTarget(null);
      setRewardNote('');
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible d’enregistrer la récompense.');
    } finally {
      setSavingReward(false);
    }
  }

  return (
    <div className="space-y-8 studio-enter">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            {uiMode === 'simple'
              ? 'Bibliothèque communautaire, performance réelle & auto-expansion'
              : 'Bibliothèque Partagée, Performance des Agents & Auto-Expansion IA'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            1) Installez ou partagez des modèles de postes · 2) Suivez les résultats exacts de vos agents actifs · 3) Générez des propositions d’évolution selon votre activité.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
          {[
            { id: 'network' as const, label: 'Bibliothèque Communautaire' },
            { id: 'performance' as const, label: 'Performance Agents' },
            { id: 'expansion' as const, label: 'Auto-Expansion IA' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {notice && <p className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      {tab === 'network' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleShareResource}
            className="lg:col-span-5 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
          >
            <div className="flex items-center gap-2">
              <Share2 className="w-5 h-5 text-sky-700 dark:text-sky-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Publier vers la bibliothèque communautaire
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={shareType}
                onChange={(e) => setShareType(e.target.value as any)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="profession">Métier complet</option>
                <option value="skill">Compétence</option>
                <option value="procedure">Procédure</option>
              </select>
              <select
                value={shareLicense}
                onChange={(e) => setShareLicense(e.target.value as any)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="free_community">Communautaire gratuit</option>
                <option value="organization_share">Inter-organisations</option>
              </select>
            </div>

            {professions.length > 0 && (
              <select
                value={selectedProfId}
                onChange={(e) => {
                  setSelectedProfId(e.target.value);
                  const p = professions.find((x) => x.id === e.target.value);
                  if (p) {
                    setShareTitle(p.title);
                    setShareDomain(p.domain);
                    setShareDesc(p.description);
                  }
                }}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Partir d’un métier existant (optionnel)</option>
                {professions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.domain})
                  </option>
                ))}
              </select>
            )}

            <input
              type="text"
              value={shareTitle}
              onChange={(e) => setShareTitle(e.target.value)}
              placeholder="Titre de la ressource partagée"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <input
              type="text"
              value={shareDomain}
              onChange={(e) => setShareDomain(e.target.value)}
              placeholder="Domaine (Marketing, Web, Finance...)"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <textarea
              rows={3}
              value={shareDesc}
              onChange={(e) => setShareDesc(e.target.value)}
              placeholder="Description claire des livrables et règles de sécurité..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />

            <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-400">
              <input
                type="checkbox"
                checked={shareConsent}
                onChange={(e) => setShareConsent(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                J’autorise explicitement le partage versionné avec attribution ({organizationName}) après modération.
              </span>
            </label>

            <button
              type="submit"
              disabled={busy || !shareConsent || !shareTitle.trim() || !shareDesc.trim()}
              className="w-full px-4 py-2 text-xs font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white"
            >
              Soumettre à la modération réseau
            </button>
          </form>

          <div className="lg:col-span-7 space-y-5">
            {(() => {
              const approved = state.sharedResources.filter((r) => r.moderationStatus === 'approved');
              const bySector = new Map<string, SharedWorkforceResource[]>();
              for (const r of approved) {
                const dom = r.domain || 'Général';
                const arr = bySector.get(dom) || [];
                arr.push(r);
                bySector.set(dom, arr);
              }
              const rankedSectors = Array.from(bySector.entries())
                .map(([domain, items]) => ({
                  domain,
                  totalInstalls: items.reduce((sum, i) => sum + (i.installCount || 0), 0),
                  topItems: [...items].sort((a, b) => (b.installCount || 0) - (a.installCount || 0)).slice(0, 3),
                }))
                .sort((a, b) => b.totalInstalls - a.totalInstalls)
                .slice(0, 4);

              if (rankedSectors.length === 0) return null;
              return (
                <div className="p-5 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
                      <Award className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      Palmarès des Meilleures Pratiques par Secteur
                    </h2>
                    <span className="text-[11px] font-mono-tabular text-slate-500">
                      Classé par installations réelles
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {rankedSectors.map((sec, idx) => (
                      <div
                        key={sec.domain}
                        className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            #{idx + 1} · {sec.domain}
                          </span>
                          <span className="font-mono-tabular text-[11px] text-amber-700 dark:text-amber-400 font-semibold">
                            {sec.totalInstalls} inst.
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {sec.topItems.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300"
                            >
                              <span className="truncate">{item.title}</span>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleInstall(item.id)}
                                className="px-2 py-0.5 rounded border border-sky-600 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/30 shrink-0 font-medium"
                              >
                                Installer ({item.installCount})
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Ressources partagées & modération ({state.sharedResources.length})
            </h2>
            {state.sharedResources.map((res) => (
              <div
                key={res.id}
                className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {res.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {res.resourceType} · {res.domain} · v{res.version} · Par {res.creatorAttribution}
                    </div>
                  </div>
                  <span className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
                    {res.moderationStatus} · {res.installCount} installations
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{res.description}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {isPlatformAdmin && res.moderationStatus === 'pending_review' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleModerate(res.id, 'approved')}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-700 text-white inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approuver modération
                      </button>
                      <button
                        type="button"
                        onClick={() => handleModerate(res.id, 'rejected')}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Refuser
                      </button>
                    </>
                  )}
                  {!isPlatformAdmin && res.moderationStatus === 'pending_review' && (
                    <span className="text-xs text-amber-700 dark:text-amber-400">
                      En attente de validation par la modération plateforme.
                    </span>
                  )}
                  {res.moderationStatus === 'approved' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleInstall(res.id)}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-sky-700 text-sky-800 dark:text-sky-300 dark:border-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/30 inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" /> Installer dans mon organisation
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'performance' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span>
                Compteurs strictement issus de vos missions et journaux réels (aucun indicateur estimé ou fictif).
              </span>
            </div>
            <button
              type="button"
              onClick={handleRunPerfReview}
              disabled={reviewing || state.performance.length === 0}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center gap-2"
            >
              {reviewing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Synthèse managériale intelligente
            </button>
          </div>

          {aiReview && (
            <div className="p-5 rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/20 space-y-2 text-sm">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Synthèse réelle de performance
              </div>
              <p className="text-slate-700 dark:text-slate-300">{aiReview.executiveSummary}</p>
              <ul className="list-disc pl-5 text-xs text-slate-600 dark:text-slate-400 space-y-1">
                {aiReview.recommendations.map((rec, i) => (
                  <li key={i}>{rec}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {state.performance.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Aucun agent actif à évaluer.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-3 px-4 font-medium">Agent & Poste</th>
                      <th className="py-3 px-4 font-medium">Tâche en cours & Service</th>
                      <th className="py-3 px-4 font-medium text-right">Avancement</th>
                      <th className="py-3 px-4 font-medium text-right">Ponctualité & Retards</th>
                      <th className="py-3 px-4 font-medium text-right">Score & Fin d’année</th>
                      <th className="py-3 px-4 font-medium text-right">Décisions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                    {state.performance.map((row) => {
                      const tierLabel =
                        row.annualRewardTier === 'or'
                          ? 'Palier Or'
                          : row.annualRewardTier === 'argent'
                            ? 'Palier Argent'
                            : row.annualRewardTier === 'bronze'
                              ? 'Palier Bronze'
                              : row.annualRewardTier === 'encouragement'
                                ? 'Progression'
                                : 'Non évalué';
                      return (
                        <tr key={row.agentId} className="align-top hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {row.agentName}
                            </div>
                            <div className="text-slate-500 dark:text-slate-400">
                              {row.roleTitle} · {row.department || 'Opérations'} · {row.status}
                            </div>
                            <div className="mt-0.5 text-[11px] font-mono-tabular text-slate-400">
                              Crédits consommés : {row.creditsSpent.toFixed(2)}
                            </div>
                          </td>
                          <td className="py-3 px-4 max-w-[260px]">
                            <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                              {row.activeTaskTitle || 'Disponible · Aucune tâche active'}
                            </div>
                            <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 mt-0.5">
                              <Clock className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                              {(row.serviceHoursLogged ?? 0).toFixed(1)}h loguées · {row.scheduleSummary || '09:00–18:00'}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono-tabular">
                            <div className="text-slate-900 dark:text-slate-100 font-semibold">
                              {row.completedMissions} / {row.totalMissions} terminées
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {row.inProgressTasks ?? 0} en cours · {row.remainingUnfinishedTasks ?? 0} non terminée(s)
                            </div>
                            {(row.creditBlockedCount ?? 0) > 0 && (
                              <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                                {row.creditBlockedCount} arrêt(s) crédit épuisé (non pénalisé)
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-tabular">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {row.onTimeRatePercent != null ? `${row.onTimeRatePercent}% à l’heure` : '—'}
                            </div>
                            <div
                              className={`text-[11px] ${
                                (row.overdueTasksCount ?? 0) > 0
                                  ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {(row.overdueTasksCount ?? 0) > 0
                                ? `${row.overdueTasksCount} retard(s) · ${row.totalDelayMinutes ?? 0} min`
                                : 'Aucun retard'}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
                              {row.globalScore != null ? `${row.globalScore} / 100` : 'Données insuffisantes'}
                            </div>
                            <div className="text-[11px] font-medium text-sky-700 dark:text-sky-400">
                              {tierLabel}
                              {row.hasSufficientData && row.completionRatePercent != null
                                ? ` · ${row.completionRatePercent}% achèv.`
                                : ''}
                            </div>
                            {row.grantedRewardLabel && (
                              <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                <Award className="w-3 h-3" />
                                {row.grantedRewardLabel}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex flex-col items-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setRewardTarget(row);
                                  setRewardLabel(
                                    row.grantedRewardLabel ||
                                      (row.annualRewardTier === 'or'
                                        ? 'Prime d’Excellence Or'
                                        : row.annualRewardTier === 'argent'
                                          ? 'Bonus Productivité Argent'
                                          : 'Mention Spéciale de Fin d’Année'),
                                  );
                                  setRewardNote(row.grantedRewardNote || '');
                                }}
                                className="px-2.5 py-1 rounded border border-emerald-300 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                              >
                                <Award className="w-3.5 h-3.5" /> Récompenser
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleAgentStatus(row.agentId, row.status)}
                                className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium whitespace-nowrap"
                              >
                                {row.status === 'suspended' ? 'Réactiver' : 'Suspendre'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'expansion' && (
        <div className="space-y-6">
          <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Moteur d’Auto-Expansion Contrôlée
              </div>
              <p>
                Analyse vos missions réelles et propose de nouveaux métiers ou compétences. Aucune création automatique n’est activée sans votre validation explicite.
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleProposeExpansion}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center gap-2 shrink-0"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Analyser et proposer
            </button>
          </div>

          <div className="space-y-3">
            {expansions.length === 0 ? (
              <p className="text-xs text-slate-500">Aucune proposition en attente.</p>
            ) : (
              expansions.map((exp) => (
                <div
                  key={exp.id}
                  className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                >
                  <div className="space-y-1">
                    <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {exp.title} · {exp.proposalType}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{exp.rationale}</p>
                    <div className="font-mono-tabular text-slate-500">Statut : {exp.status}</div>
                  </div>
                  {exp.status === 'pending_approval' && (
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleResolveExpansion(exp.id, 'approved')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-medium inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approuver
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleResolveExpansion(exp.id, 'rejected')}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Refuser
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
      {rewardTarget &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Récompenser ${rewardTarget.agentName}`}
            onClick={() => setRewardTarget(null)}
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
          >
            <form
              onSubmit={handleGrantReward}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl p-6 space-y-4 text-xs"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                    <Award className="w-3.5 h-3.5" /> Évaluation & Récompense Fin d’Année
                  </div>
                  <h3 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {rewardTarget.agentName} · {rewardTarget.roleTitle}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setRewardTarget(null)}
                  className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1 font-mono-tabular">
                <div>
                  Score global : <strong>{rewardTarget.globalScore ?? '—'}/100</strong> · Ponctualité :{' '}
                  <strong>{rewardTarget.onTimeRatePercent != null ? `${rewardTarget.onTimeRatePercent}%` : '—'}</strong>
                </div>
                <div>
                  {rewardTarget.completedMissions} terminées · {(rewardTarget.serviceHoursLogged ?? 0).toFixed(1)}h de service ·{' '}
                  {rewardTarget.overdueTasksCount ?? 0} retard(s)
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block font-semibold text-slate-700 dark:text-slate-300">
                  Distinctions rapides
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Prime d’Excellence Or',
                    'Bonus Productivité',
                    'Diplôme d’Honneur',
                    'Employé Modèle de l’Année',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setRewardLabel(preset)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                        rewardLabel === preset
                          ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Intitulé de la récompense
                </label>
                <input
                  type="text"
                  required
                  value={rewardLabel}
                  onChange={(e) => setRewardLabel(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Appréciation officielle de la direction (optionnel)
                </label>
                <textarea
                  rows={2}
                  value={rewardNote}
                  onChange={(e) => setRewardNote(e.target.value)}
                  placeholder="Ex. : Zéro retard sur le trimestre, livrables soignés et économie de crédits exemplaire."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRewardTarget(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={savingReward || !rewardLabel.trim()}
                  className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold inline-flex items-center gap-1.5"
                >
                  {savingReward ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Award className="w-3.5 h-3.5" />}
                  Attribuer la récompense
                </button>
              </div>
            </form>
          </div>,
          document.body,
        )}
    </div>
  );
};
