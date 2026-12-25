import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Globe2,
  Loader2,
  MessagesSquare,
  Radar,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type {
  AgentRecord,
  CmsConnection,
  DevPatchProposal,
  SeoAuditReport,
  SupportedLanguage,
  UiMode,
} from '../shared/types';
import { computeUnlockedRoleCapabilities } from '../shared/roleIntelligence';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import { confirmAndRunAction } from '../lib/actionConfirmBus';
import type {
  GenuisSeoBridgePublicStatus,
  GenuisSeoLaunchTarget,
  GenuisSeoSiteWithCmsSummary,
} from '../shared/genuisSeoBridgeTypes';
import {
  formatDeltaPct,
  getSeoScoreBadgeClasses,
  getSeoSiteCtaLabel,
  getTrackingStatusText,
} from '../lib/genuisSeoClient';

interface SeoAndDevStudioProps {
  initialTab?: 'seo' | 'dev';
  uiMode: UiMode;
  language: SupportedLanguage;
  organizationId: string;
  agents: AgentRecord[];
  isPlatformAdmin?: boolean;
  onOpenAgentDesk?: (agentId?: string) => void;
  onOpenGenuisSeo?: (payload: {
    cmsConnectionId: string;
    siteLabel: string;
    siteUrl: string;
    target: GenuisSeoLaunchTarget;
    initialTab?: 'launch' | 'snippet';
  }) => void;
}

export const SeoAndDevStudioView: React.FC<SeoAndDevStudioProps> = ({
  initialTab = 'seo',
  uiMode,
  language,
  organizationId,
  agents,
  isPlatformAdmin = false,
  onOpenAgentDesk,
  onOpenGenuisSeo,
}) => {
  const caps = computeUnlockedRoleCapabilities(agents, isPlatformAdmin);
  const [tab, setTab] = useState<'seo' | 'dev'>(
    initialTab === 'dev' && caps.canDevStudio
      ? 'dev'
      : caps.canSeoStudio
        ? 'seo'
        : 'dev',
  );
  useEffect(() => {
    if (initialTab === 'seo' && caps.canSeoStudio) setTab('seo');
    else if (initialTab === 'dev' && caps.canDevStudio) setTab('dev');
  }, [initialTab, caps.canSeoStudio, caps.canDevStudio]);

  const techAgents = React.useMemo(() => {
    const matched = agents.filter((a) =>
      /dev|d[ée]velopp|ing[ée]nieur|web|seo|tech|code|logiciel|programm|site|it/i.test(
        `${a.roleTitle} ${a.department}`,
      ),
    );
    return matched.length > 0 ? matched : agents;
  }, [agents]);

  const [connectedSites, setConnectedSites] = useState<CmsConnection[]>([]);

  // SEO Crawler state
  const [seoUrl, setSeoUrl] = useState('https://');
  const [audits, setAudits] = useState<SeoAuditReport[]>([]);
  const [selectedAuditId, setSelectedAuditId] = useState<string | null>(null);
  const [runningAudit, setRunningAudit] = useState(false);

  // Dev Patch Studio state
  const [patches, setPatches] = useState<DevPatchProposal[]>([]);
  const [selectedPatchId, setSelectedPatchId] = useState<string | null>(null);
  const [agentId, setAgentId] = useState(techAgents[0]?.id || '');
  const [showAdvancedCode, setShowAdvancedCode] = useState(uiMode === 'expert');
  const [filePath, setFilePath] = useState('site-vitrine / page-tarifs');
  const [originalContent, setOriginalContent] = useState(
    `// Optionnel : collez ici un extrait technique si vous souhaitez un diff ligne par ligne.\nexport function calculateTotal(price: number, qty: number) {\n  return price * qty;\n}`,
  );
  const [instruction, setInstruction] = useState('');
  const [generatingPatch, setGeneratingPatch] = useState(false);

  useEffect(() => {
    setShowAdvancedCode(uiMode === 'expert');
  }, [uiMode]);

  useEffect(() => {
    if (!agentId || !techAgents.some((a) => a.id === agentId)) {
      setAgentId(techAgents[0]?.id || '');
    }
  }, [techAgents]);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [bridgeStatus, setBridgeStatus] = useState<GenuisSeoBridgePublicStatus | null>(null);
  const [bridgeSites, setBridgeSites] = useState<GenuisSeoSiteWithCmsSummary[]>([]);
  const [syncingBridge, setSyncingBridge] = useState(false);

  async function loadAll() {
    try {
      const requests: Promise<any>[] = [
        apiFetch<{ cmsConnections: CmsConnection[] }>(
          `/api/phase46/state?organizationId=${encodeURIComponent(organizationId)}`,
        ).catch(() => ({ cmsConnections: [] })),
        caps.canSeoStudio
          ? apiFetch<{ audits: SeoAuditReport[] }>(
              `/api/phase46/seo/audits?organizationId=${encodeURIComponent(organizationId)}`,
            ).catch(() => ({ audits: [] }))
          : Promise.resolve({ audits: [] }),
        caps.canDevStudio
          ? apiFetch<{ patches: DevPatchProposal[] }>(
              `/api/phase46/dev/patches?organizationId=${encodeURIComponent(organizationId)}`,
            ).catch(() => ({ patches: [] }))
          : Promise.resolve({ patches: [] }),
        apiFetch<{
          ok: boolean;
          status: GenuisSeoBridgePublicStatus;
          sites: GenuisSeoSiteWithCmsSummary[];
        }>(`/api/genuis-seo-bridge/sites?organizationId=${encodeURIComponent(organizationId)}`).catch(
          () => ({ ok: false, status: null, sites: [] }),
        ),
      ];
      const [runtimeRes, seoRes, devRes, bridgeRes] = await Promise.all(requests);
      const userSites = (runtimeRes.cmsConnections || []).filter((c: CmsConnection) =>
        ['wordpress', 'shopify', 'webflow', 'ghost', 'woocommerce', 'prestashop', 'custom_app_hosting', 'github_repo', 'custom_rest'].includes(c.provider),
      );
      setConnectedSites(userSites);
      setBridgeStatus(bridgeRes?.status || null);
      setBridgeSites(bridgeRes?.sites || []);
      setAudits(seoRes.audits || []);
      if (!selectedAuditId && seoRes.audits?.[0]) setSelectedAuditId(seoRes.audits[0].id);
      setPatches(devRes.patches || []);
      if (!selectedPatchId && devRes.patches?.[0]) setSelectedPatchId(devRes.patches[0].id);
    } catch {
      // handled gracefully
    }
  }

  async function handleSyncAllSitesToGenuisSeo() {
    setSyncingBridge(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(
        '/api/genuis-seo-bridge/sync-all',
        {
          method: 'POST',
          skipConfirm: true,
          body: JSON.stringify({ organizationId }),
        },
      );
      setNotice(res.message);
      await loadAll();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Synchronisation impossible pour le moment.');
    } finally {
      setSyncingBridge(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [organizationId, caps.canSeoStudio, caps.canDevStudio]);

  const activeAudit = audits.find((a) => a.id === selectedAuditId) || audits[0] || null;
  const activePatch = patches.find((p) => p.id === selectedPatchId) || patches[0] || null;

  async function handleRunSeoAudit(e: React.FormEvent) {
    e.preventDefault();
    if (!seoUrl.trim() || seoUrl.trim() === 'https://') return;
    setRunningAudit(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ audit: SeoAuditReport }>('/api/phase46/seo/audit', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          targetUrl: seoUrl.trim(),
          language,
        }),
      });
      setSelectedAuditId(res.audit.id);
      setNotice(`Audit SEO terminé (${res.audit.checks.length} points analysés en direct).`);
      await loadAll();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible d’auditer cette URL.');
    } finally {
      setRunningAudit(false);
    }
  }

  async function handleProposePatch(e: React.FormEvent) {
    e.preventDefault();
    if (!filePath.trim() || !originalContent.trim() || !instruction.trim()) return;
    setGeneratingPatch(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ patch: DevPatchProposal }>('/api/phase46/dev/propose-patch', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          agentId: agentId || null,
          filePath: filePath.trim(),
          originalContent,
          instruction: instruction.trim(),
          language,
        }),
      });
      setSelectedPatchId(res.patch.id);
      setNotice('Correctif et diff unifié préparés avec revue de risque.');
      await loadAll();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de générer le correctif.');
    } finally {
      setGeneratingPatch(false);
    }
  }

  async function handlePatchAction(id: string, action: 'apply' | 'revert') {
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/phase46/dev/patches/${id}/${action}`, {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      setNotice(action === 'apply' ? 'Correctif marqué comme appliqué.' : 'Point de restauration rétabli.');
      await loadAll();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur mise à jour patch.');
    }
  }

  return (
    <div className="space-y-8 studio-enter">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            {tab === 'seo'
              ? uiMode === 'simple'
                ? 'Audit SEO technique réel (32 points)'
                : 'Technical SEO Crawler · 32 Checks & Schema.org JSON-LD'
              : uiMode === 'simple'
                ? 'Atelier Développeur, Diff & Restauration'
                : 'Developer Patch Studio · Diff Unifié, Analyse Risques & Rollback'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {tab === 'seo'
              ? 'Cet espace analyse uniquement vos propres sites web et applications connectées (jamais les données globales de la plateforme).'
              : 'Atelier réservé à vos dépôts et applications connectées : diff unifié, revue de risque et restauration immédiate.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenAgentDesk && (
            <button
              type="button"
              onClick={() => onOpenAgentDesk(agentId || techAgents[0]?.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/30 text-sky-800 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/40 whitespace-nowrap"
            >
              <MessagesSquare className="w-3.5 h-3.5" /> Discuter dans le Bureau IA
            </button>
          )}
          {(caps.canSeoStudio || caps.canDevStudio) && (
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
              {caps.canSeoStudio && (
                <button
                  type="button"
                  onClick={() => setTab('seo')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    tab === 'seo'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Globe2 className="w-3.5 h-3.5" /> Audit SEO (Vos Sites)
                </button>
              )}
              {caps.canDevStudio && (
                <button
                  type="button"
                  onClick={() => setTab('dev')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    tab === 'dev'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Code2 className="w-3.5 h-3.5" /> Atelier Technique
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {notice && <p className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      {tab === 'seo' && (
        <div className="space-y-6">
          {/* Bandeau Genuis SEO — Trafic gratuit & Audits Pro */}
          <div className="p-5 rounded-2xl border border-indigo-200 dark:border-indigo-900/60 bg-gradient-to-br from-indigo-50/80 via-white to-sky-50/70 dark:from-indigo-950/35 dark:via-slate-900 dark:to-sky-950/25 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1 max-w-2xl">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  Genuis SEO · Analytics &amp; Search Console
                </div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                  Ne devinez plus qui visite votre site. Pilotez votre croissance.
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Accédez librement à Genuis Analytics et Genuis Search Console : visiteurs en direct, pages les plus rentables, visibilité Google &amp; moteurs IA, et audits pro prêts à appliquer.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {bridgeSites.length > 0 && (
                  <button
                    type="button"
                    onClick={handleSyncAllSitesToGenuisSeo}
                    disabled={syncingBridge}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-50 dark:hover:bg-indigo-950/40 disabled:opacity-50 whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingBridge ? 'animate-spin' : ''}`} />
                    {syncingBridge ? 'Synchronisation...' : 'Synchroniser mes sites'}
                  </button>
                )}
                {bridgeStatus?.mode !== 'connected' && (
                  <span className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    Liaison automatique prête
                  </span>
                )}
              </div>
            </div>

            {bridgeSites.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {bridgeSites.map((site) => {
                  const link = site.link;
                  const tracking = getTrackingStatusText(link);
                  const delta = formatDeltaPct(link?.visitsDeltaPct);
                  return (
                    <div
                      key={site.cmsConnectionId}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {site.label}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono-tabular">
                            {site.siteUrl}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${getSeoScoreBadgeClasses(link?.globalScore)}`}
                        >
                          {typeof link?.globalScore === 'number' ? `SEO ${link.globalScore}/100` : 'Pré-audit'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full ${tracking.dotClass}`} />
                          {tracking.label}
                        </span>
                        <span className="font-mono-tabular">
                          {typeof link?.visits7d === 'number' ? `${link.visits7d} visites / 7j` : 'Trafic prêt'}
                          {delta ? ` (${delta})` : ''}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenGenuisSeo?.({
                              cmsConnectionId: site.cmsConnectionId,
                              siteLabel: site.label,
                              siteUrl: site.siteUrl,
                              target: link?.trackingStatus === 'tracking_active' ? 'war_room' : 'setup',
                            })
                          }
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold whitespace-nowrap"
                        >
                          <Sparkles className="w-3 h-3" />
                          {getSeoSiteCtaLabel(link)}
                        </button>
                        <button
                          type="button"
                          title="Ouvrir Genuis Analytics"
                          onClick={() =>
                            onOpenGenuisSeo?.({
                              cmsConnectionId: site.cmsConnectionId,
                              siteLabel: site.label,
                              siteUrl: site.siteUrl,
                              target: 'analytics',
                            })
                          }
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <BarChart3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Ouvrir Genuis Search Console"
                          onClick={() =>
                            onOpenGenuisSeo?.({
                              cmsConnectionId: site.cmsConnectionId,
                              siteLabel: site.label,
                              siteUrl: site.siteUrl,
                              target: 'search_console',
                            })
                          }
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Radar className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {connectedSites.length > 0 && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 mr-1">
                Pré-remplir l’audit express (32 points) :
              </span>
              {connectedSites.map((site) => (
                <button
                  key={site.id}
                  type="button"
                  onClick={() => setSeoUrl(site.siteUrl)}
                  className="px-2.5 py-1 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-sky-500 text-slate-800 dark:text-slate-200"
                >
                  {site.label} ({site.siteUrl})
                </button>
              ))}
            </div>
          )}
          <form
            onSubmit={handleRunSeoAudit}
            className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row gap-3"
          >
            <input
              type="url"
              required
              value={seoUrl}
              onChange={(e) => setSeoUrl(e.target.value)}
              placeholder="https://votre-site-client.com"
              className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
            />
            <button
              type="submit"
              disabled={runningAudit}
              className="px-5 py-2.5 text-sm font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              {runningAudit ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe2 className="w-4 h-4" />}
              Lancer l’audit réel (32 points)
            </button>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <h2 className="text-sm font-semibold">Audits effectués ({audits.length})</h2>
              {audits.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Saisissez une URL HTTPS ci-dessus pour inspecter ses 32 critères techniques réels.
                </p>
              ) : (
                <div className="space-y-2">
                  {audits.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setSelectedAuditId(a.id)}
                      className={`w-full text-left p-3 rounded-lg border text-xs transition-colors ${
                        activeAudit?.id === a.id
                          ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/30'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="font-mono-tabular font-semibold truncate">{a.targetUrl}</div>
                      <div className="mt-1 flex items-center justify-between text-slate-500 dark:text-slate-400 font-mono-tabular">
                        <span>HTTP {a.httpStatus}</span>
                        <span>Score {a.scorePercent}/100</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-8 space-y-5">
              {!activeAudit ? (
                <div className="p-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center text-sm text-slate-500">
                  Sélectionnez ou exécutez un audit pour consulter les 32 vérifications et le JSON-LD suggéré.
                </div>
              ) : (
                <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
                    <div>
                      <div className="text-base font-semibold font-mono-tabular break-all">
                        {activeAudit.targetUrl}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-tabular">
                        Statut HTTP {activeAudit.httpStatus} · {activeAudit.checks.length} contrôles · Score technique {activeAudit.scorePercent}/100
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                    {activeAudit.summary}
                  </p>

                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                    {activeAudit.checks.map((chk) => (
                      <div
                        key={chk.id}
                        className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs bg-white dark:bg-slate-900"
                      >
                        <div className="space-y-0.5">
                          <div className="font-medium text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                            {chk.status === 'pass' ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            ) : chk.status === 'warn' ? (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                            )}
                            <span>{chk.label}</span>
                            <span className="text-slate-400">· {chk.category}</span>
                          </div>
                          <div className="text-slate-500 dark:text-slate-400 pl-5">
                            {chk.recommendation}
                          </div>
                        </div>
                        <div className="font-mono-tabular text-[11px] text-slate-700 dark:text-slate-300 pl-5 sm:pl-0 shrink-0">
                          {chk.observedValue}
                        </div>
                      </div>
                    ))}
                  </div>

                  {activeAudit.jsonLdSuggested && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">Schema.org JSON-LD suggéré</span>
                        <button
                          type="button"
                          onClick={() => {
                            void confirmAndRunAction(
                              {
                                title: 'Copier le Schema.org JSON-LD',
                                description: 'Confirmez la copie du bloc JSON-LD dans votre presse-papiers.',
                                successMessage: 'JSON-LD copié dans le presse-papiers.',
                              },
                              async () => {
                                await navigator.clipboard.writeText(activeAudit.jsonLdSuggested || '');
                                setNotice('JSON-LD copié dans le presse-papiers.');
                              },
                            );
                          }}
                          className="inline-flex items-center gap-1 text-xs text-sky-700 dark:text-sky-400 hover:underline"
                        >
                          <Copy className="w-3.5 h-3.5" /> Copier
                        </button>
                      </div>
                      <pre className="p-3 rounded-lg bg-slate-950 text-slate-100 text-[11px] overflow-x-auto font-mono-tabular">
                        {activeAudit.jsonLdSuggested}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'dev' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleProposePatch}
            className="lg:col-span-5 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
          >
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {uiMode === 'simple'
                  ? 'Demander une amélioration technique sécurisée'
                  : 'Proposer un correctif & diff unifié'}
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Expliquez ce que vous voulez modifier ou corriger : l’employé technique prépare la proposition et vérifie les risques avant toute application.
              </p>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Employé technique assigné
              </label>
              <select
                value={agentId}
                onChange={(e) => setAgentId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Sélection automatique (Spécialiste technique)</option>
                {techAgents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} — {a.roleTitle}
                  </option>
                ))}
              </select>
            </div>

            {connectedSites.length > 0 && (
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Projet / Site concerné
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {connectedSites.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setFilePath(s.label)}
                      className={`px-2.5 py-1 text-xs rounded-lg border transition-colors ${
                        filePath === s.label
                          ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/30 text-sky-800 dark:text-sky-300 font-medium'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Ce que vous voulez faire (en français simple)
              </label>
              <textarea
                rows={4}
                required
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                placeholder="Ex. : Vérifier le formulaire de commande pour empêcher les quantités négatives et ajouter une remise fidélité de 10%."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="border-t border-slate-100 dark:border-slate-800 pt-2">
              <button
                type="button"
                onClick={() => setShowAdvancedCode((v) => !v)}
                className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 inline-flex items-center gap-1"
              >
                {showAdvancedCode ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                {showAdvancedCode
                  ? 'Masquer le code source avancé'
                  : 'Code source avancé (optionnel pour développeurs)'}
              </button>

              {showAdvancedCode && (
                <div className="mt-3 space-y-2">
                  <input
                    type="text"
                    value={filePath}
                    onChange={(e) => setFilePath(e.target.value)}
                    placeholder="Nom du module ou chemin du fichier (ex. src/utils/pricing.ts)"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
                  />
                  <textarea
                    rows={5}
                    value={originalContent}
                    onChange={(e) => setOriginalContent(e.target.value)}
                    placeholder="Code source actuel (optionnel)..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono-tabular"
                  />
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={generatingPatch || !instruction.trim()}
              className="w-full py-2.5 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2"
            >
              {generatingPatch ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {uiMode === 'simple'
                ? 'Préparer la proposition & contrôler les risques'
                : 'Générer le diff & analyse 12 points'}
            </button>

            {patches.length > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="text-xs font-semibold">Propositions récentes ({patches.length})</div>
                {patches.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPatchId(p.id)}
                    className={`w-full text-left p-2.5 rounded-lg border text-xs ${
                      activePatch?.id === p.id
                        ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/30'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="font-semibold truncate">{p.title}</div>
                    <div className="font-mono-tabular text-[11px] text-slate-500">
                      {p.filePath} · {p.status}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </form>

          <div className="lg:col-span-7 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            {!activePatch ? (
              <div className="py-12 text-center space-y-3 text-sm text-slate-500 dark:text-slate-400">
                <p>
                  Décrivez votre besoin à gauche pour obtenir une proposition claire avec contrôle de sécurité avant toute modification.
                </p>
                {onOpenAgentDesk && (
                  <button
                    type="button"
                    onClick={() => onOpenAgentDesk(agentId || techAgents[0]?.id)}
                    className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                  >
                    <MessagesSquare className="w-3.5 h-3.5 text-sky-600" />
                    Ou discuter en direct dans le Bureau & Chat IA
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                  <div>
                    <h3 className="text-base font-semibold">{activePatch.title}</h3>
                    <div className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                      {activePatch.filePath} · Statut : {activePatch.status}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handlePatchAction(activePatch.id, 'apply')}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Appliquer
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePatchAction(activePatch.id, 'revert')}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Restaurer (Rollback)
                    </button>
                  </div>
                </div>

                {activePatch.testResult && (
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                    <div className="font-semibold inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
                      Revue de risque & commande de vérification :{' '}
                      <span className="font-mono-tabular">{activePatch.testCommand}</span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{activePatch.testResult}</p>
                  </div>
                )}

                <div className="rounded-lg bg-slate-950 p-4 overflow-x-auto font-mono-tabular text-xs space-y-0.5">
                  {activePatch.unifiedDiff.split('\n').map((line, i) => {
                    const color = line.startsWith('+') && !line.startsWith('+++')
                      ? 'text-emerald-400 bg-emerald-950/40'
                      : line.startsWith('-') && !line.startsWith('---')
                        ? 'text-rose-400 bg-rose-950/40'
                        : 'text-slate-300';
                    return (
                      <div key={i} className={`px-1 whitespace-pre ${color}`}>
                        {line}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
