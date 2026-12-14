import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  Gauge,
  Globe2,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  Zap,
} from 'lucide-react';
import type {
  SeoAuditSnapshot,
  SeoCompetitorRecord,
  SeoGa4Snapshot,
  SeoKeywordOpportunity,
  SeoLocalPage,
  SeoPeriodWindow,
  SeoStrategicDecision,
  SeoWarRoomCheckStatus,
  SiteAdminSettings,
  SiteBehaviorSummary,
  SiteFaqItem,
} from '../shared/types';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import { confirmAndRunAction } from '../lib/actionConfirmBus';
import type { SiteSettingsTab } from './AdminSiteSettingsView';

interface GenuisSeoWarRoomViewProps {
  organizationId: string;
  onOpenSettingsTab: (tab: SiteSettingsTab) => void;
  onOpenLocalPagePreview?: (countryCode: string, slug: string) => void;
  onSiteContentChanged?: () => void;
}

interface OverviewPayload {
  settings: SiteAdminSettings;
  faqs: SiteFaqItem[];
  localPages: SeoLocalPage[];
  keywords: SeoKeywordOpportunity[];
  competitors: SeoCompetitorRecord[];
  ga4Snapshots: SeoGa4Snapshot[];
  behavior: SiteBehaviorSummary;
  latestAudit: SeoAuditSnapshot | null;
  liveWarRoom: {
    checks: SeoWarRoomCheckStatus[];
    decisions: SeoStrategicDecision[];
    scores: {
      globalScore: number;
      techScore: number;
      speedScore: number;
      indexabilityScore: number;
    };
  };
  migrationStatus: { ready: boolean; missingTables: string[] };
}

const COUNTRIES = [
  { code: 'BJ', label: 'Bénin (BJ)' },
  { code: 'CI', label: 'Côte d’Ivoire (CI)' },
  { code: 'FR', label: 'France (FR)' },
  { code: 'SN', label: 'Sénégal (SN)' },
  { code: 'TG', label: 'Togo (TG)' },
  { code: 'CM', label: 'Cameroun (CM)' },
  { code: 'MA', label: 'Maroc (MA)' },
  { code: 'CA', label: 'Canada (CA)' },
  { code: 'BE', label: 'Belgique (BE)' },
  { code: 'CH', label: 'Suisse (CH)' },
  { code: 'US', label: 'États-Unis (US)' },
  { code: 'GB', label: 'Royaume-Uni (GB)' },
];

const SERVICES = [
  'Équipes IA & Direction',
  'Éducation & Tutorat',
  'Finance, Droit & Conformité',
  'Ingénierie, Web & Création',
  'Commerce & Relation Client',
  'Santé & Paramédical',
];

const PERIOD_WINDOWS: { value: SeoPeriodWindow; label: string }[] = [
  { value: '7d', label: 'Temps réel · 7 jours' },
  { value: '30d', label: 'Tendance · 30 jours' },
  { value: '90d_seasonal', label: 'Saisonnalité · 90 jours' },
  { value: 'forecast_30d', label: 'Anticipation prédictive (+30j)' },
];

export const GenuisSeoWarRoomView: React.FC<GenuisSeoWarRoomViewProps> = ({
  organizationId,
  onOpenSettingsTab,
  onOpenLocalPagePreview,
  onSiteContentChanged,
}) => {
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // GA4 Cross-Check Form
  const [ga4Days, setGa4Days] = useState(7);
  const [ga4Sessions, setGa4Sessions] = useState('');
  const [ga4Users, setGa4Users] = useState('');
  const [ga4Pageviews, setGa4Pageviews] = useState('');
  const [ga4Conversions, setGa4Conversions] = useState('');
  const [ga4Bounce, setGa4Bounce] = useState('');

  // Keyword Radar Controls
  const [radarCountry, setRadarCountry] = useState('BJ');
  const [radarService, setRadarService] = useState(SERVICES[0]);
  const [radarPeriod, setRadarPeriod] = useState<SeoPeriodWindow>('30d');
  const [radarSeed, setRadarSeed] = useState('');
  const [kwSearch, setKwSearch] = useState('');
  const [kwCountryFilter, setKwCountryFilter] = useState('ALL');
  const [kwTab, setKwTab] = useState<'pending' | 'pages_meta' | 'faq' | 'ignored' | 'all'>('pending');
  const [showCsvBox, setShowCsvBox] = useState(false);
  const [csvText, setCsvText] = useState('');

  // Competitor Spy Form
  const [compUrl, setCompUrl] = useState('');
  const [compName, setCompName] = useState('');
  const [compCountry, setCompCountry] = useState('BJ');

  // Vitals / SSR Modal Preview
  const [showVitalsDrawer, setShowVitalsDrawer] = useState(false);
  const [ssrPreviewPath, setSsrPreviewPath] = useState('/');
  const [ssrPreviewResult, setSsrPreviewResult] = useState<{
    title: string;
    description: string;
    canonical: string;
    hasJsonLd: boolean;
    hasGa4: boolean;
    hasGsc: boolean;
  } | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<OverviewPayload>(
        `/api/admin/genuis-seo/overview?organizationId=${encodeURIComponent(organizationId)}`,
      );
      setData(res);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de charger Genuis SEO War Room.');
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleToggleAutoPilot = async () => {
    if (!data) return;
    const nextVal = !data.settings.seoConfig.autoPilotMinorGaps;
    setBusyAction('autopilot');
    try {
      await apiFetch('/api/admin/site-settings', {
        method: 'PUT',
        body: JSON.stringify({
          organizationId,
          seoConfig: { ...data.settings.seoConfig, autoPilotMinorGaps: nextVal },
        }),
      });
      await loadOverview();
      setNotice(
        nextVal
          ? 'Auto-pilote activé pour les opportunités à haut potentiel.'
          : 'Auto-pilote mis en pause.',
      );
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur bascule Auto-pilote.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunFullAudit = async () => {
    setBusyAction('audit');
    setNotice(null);
    setError(null);
    try {
      await apiFetch('/api/admin/genuis-seo/audit', {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      await loadOverview();
      setNotice('Audit complet War Room exécuté et scores actualisés.');
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de l’audit complet.');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePingIndexNow = async () => {
    setBusyAction('indexnow');
    setNotice(null);
    setError(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/admin/genuis-seo/ping-indexnow', {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      setNotice(res.message);
      await loadOverview();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur ping IndexNow.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCrossGa4 = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('ga4');
    setError(null);
    try {
      await apiFetch('/api/admin/genuis-seo/ga4-snapshot', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          periodDays: ga4Days,
          sessions: Number(ga4Sessions || 0),
          users: Number(ga4Users || 0),
          pageviews: Number(ga4Pageviews || 0),
          conversions: Number(ga4Conversions || 0),
          bounceRate: Number(ga4Bounce || 0),
        }),
      });
      setNotice('Relevé GA4 croisé avec Genuis Analytics et décisions actualisées.');
      await loadOverview();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur croisement GA4.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDiscoverKeywords = async () => {
    setBusyAction('discover');
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ inserted: SeoKeywordOpportunity[]; sourcesUsed: string[] }>(
        '/api/admin/genuis-seo/keywords/discover',
        {
          method: 'POST',
          body: JSON.stringify({
            organizationId,
            countryCode: radarCountry,
            serviceCategory: radarService,
            periodWindow: radarPeriod,
            seed: radarSeed.trim(),
          }),
        },
      );
      setNotice(
        `${res.inserted.length} nouveau(x) mot(s)-clé(s) analysé(s) via ${res.sourcesUsed.join(' + ')}.`,
      );
      await loadOverview();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur analyse Radar.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleImportCsv = async () => {
    if (!csvText.trim()) return;
    setBusyAction('csv');
    setError(null);
    try {
      const res = await apiFetch<{ insertedCount: number }>('/api/admin/genuis-seo/keywords/import-csv', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          csvText,
          countryCode: radarCountry,
          serviceCategory: radarService,
        }),
      });
      setNotice(`${res.insertedCount} mot(s)-clé(s) importés depuis votre fichier Google Ads / GSC.`);
      setCsvText('');
      setShowCsvBox(false);
      await loadOverview();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur import CSV.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleKeywordAction = async (
    id: string,
    action: 'local_page' | 'meta_seo' | 'faq_seo' | 'ignore',
  ) => {
    setBusyAction(`kw-${id}`);
    setError(null);
    try {
      await apiFetch(`/api/admin/genuis-seo/keywords/${id}/action`, {
        method: 'POST',
        body: JSON.stringify({ organizationId, action }),
      });
      const label =
        action === 'local_page'
          ? 'Page locale générée et ajoutée au Sitemap XML'
          : action === 'meta_seo'
            ? 'Mot-clé injecté dans les balises Meta & JSON-LD'
            : action === 'faq_seo'
              ? 'FAQ générée et publiée sur le site'
              : 'Mot-clé archivé';
      setNotice(label);
      onSiteContentChanged?.();
      await loadOverview();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur application action mot-clé.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleAutoInjectTop = async () => {
    setBusyAction('auto_inject');
    setError(null);
    try {
      const minScore = data?.settings.seoConfig.autoPilotMinScore || 85;
      const res = await apiFetch<{ processedCount: number }>('/api/admin/genuis-seo/keywords/auto-inject', {
        method: 'POST',
        body: JSON.stringify({ organizationId, minScore }),
      });
      setNotice(`${res.processedCount} opportunité(s) ≥ ${minScore} injectée(s) automatiquement (FAQ & Pages locales).`);
      onSiteContentChanged?.();
      await loadOverview();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur auto-injection.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyTop20 = async () => {
    const top = filteredKeywords.slice(0, 20).map((k) => k.keyword).join('\n');
    try {
      await confirmAndRunAction(
        {
          title: 'Copier le Top 20 mots-clés',
          description: 'Confirmez la copie de ces mots-clés SEO dans votre presse-papiers.',
          successMessage: 'Top mots-clés copiés dans le presse-papiers.',
        },
        async () => {
          await navigator.clipboard.writeText(top);
          setNotice('Top mots-clés copiés dans le presse-papiers.');
        },
      );
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError('Copie automatique bloquée par le navigateur.');
    }
  };

  const handleAddCompetitor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!compUrl.trim()) return;
    setBusyAction('comp-add');
    setError(null);
    try {
      await apiFetch('/api/admin/genuis-seo/competitors', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          url: compUrl.trim(),
          name: compName.trim() || compUrl.trim(),
          countryCode: compCountry,
        }),
      });
      setCompUrl('');
      setCompName('');
      setNotice('Concurrent analysé : balises, forces, faiblesses et anticipation prédictive disponibles.');
      await loadOverview();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur espionnage concurrent.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRefreshCompetitor = async (id: string) => {
    setBusyAction(`comp-ref-${id}`);
    setError(null);
    try {
      await apiFetch(`/api/admin/genuis-seo/competitors/${id}/refresh`, {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      setNotice('Analyse concurrentielle réactualisée.');
      await loadOverview();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur réactualisation concurrent.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteCompetitor = async (id: string) => {
    try {
      await apiFetch(`/api/admin/genuis-seo/competitors/${id}?organizationId=${encodeURIComponent(organizationId)}`, {
        method: 'DELETE',
      });
      await loadOverview();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur suppression concurrent.');
    }
  };

  const handleInjectCounterKeyword = async (kw: string, countryCode: string) => {
    setBusyAction(`counter-${kw}`);
    try {
      await apiFetch('/api/admin/genuis-seo/keywords/discover', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          countryCode,
          serviceCategory: 'Riposte Concurrentielle',
          periodWindow: 'forecast_30d',
          seed: kw,
        }),
      });
      setNotice(`Mot-clé de riposte « ${kw} » ajouté au Radar SEO.`);
      await loadOverview();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur injection riposte.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunDecision = async (dec: SeoStrategicDecision) => {
    if (dec.actionType === 'verify_analytics' || dec.actionType === 'configure_gsc') {
      onOpenSettingsTab('analytics');
      return;
    }
    if (dec.actionType === 'ping_indexnow') {
      await handlePingIndexNow();
      return;
    }
    if (dec.actionType === 'create_faq_from_keyword' && dec.keywordId) {
      await handleKeywordAction(dec.keywordId, 'faq_seo');
      return;
    }
    if (dec.actionType === 'open_ga4_detail') {
      setShowVitalsDrawer(true);
    }
  };

  const handleTestSsr = async (testPath?: string) => {
    const p = testPath || ssrPreviewPath || '/';
    setSsrPreviewPath(p);
    try {
      const res = await apiFetch<{ metaSummary: typeof ssrPreviewResult }>('/api/admin/genuis-seo/ssr-preview', {
        method: 'POST',
        body: JSON.stringify({ organizationId, path: p }),
      });
      setSsrPreviewResult(res.metaSummary);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur test SSR.');
    }
  };

  const filteredKeywords = useMemo(() => {
    const list = data?.keywords || [];
    return list.filter((k) => {
      if (kwTab === 'pending' && k.status !== 'pending') return false;
      if (kwTab === 'pages_meta' && k.status !== 'local_page' && k.status !== 'meta_injected') return false;
      if (kwTab === 'faq' && k.status !== 'faq_created') return false;
      if (kwTab === 'ignored' && k.status !== 'ignored') return false;
      if (kwCountryFilter !== 'ALL' && k.countryCode !== kwCountryFilter) return false;
      if (kwSearch.trim() && !k.keyword.toLowerCase().includes(kwSearch.trim().toLowerCase())) return false;
      return true;
    });
  }, [data?.keywords, kwTab, kwCountryFilter, kwSearch]);

  if (loading || !data) {
    return (
      <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
        Initialisation de Genuis SEO War Room & Laboratoire Expert...
      </div>
    );
  }

  const audit = data.latestAudit;
  const scores = audit
    ? {
        globalScore: audit.globalScore,
        techScore: audit.techScore,
        speedScore: audit.speedScore,
        indexabilityScore: audit.indexabilityScore,
      }
    : data.liveWarRoom.scores;
  const latestGa4 = data.ga4Snapshots[0];
  const ga4Variance =
    latestGa4 && latestGa4.sessions > 0
      ? Math.round(((data.behavior.sessions7d - latestGa4.sessions) / latestGa4.sessions) * 100)
      : null;

  return (
    <div className="space-y-6 pb-16">
      {/* ==================== DARK COMMAND BANNER ==================== */}
      <section className="rounded-2xl bg-slate-900 text-white p-6 lg:p-7 space-y-6 shadow-xl border border-slate-800">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-emerald-400" />
              <h1 className="font-display text-xl lg:text-2xl font-bold tracking-tight">
                Genuis SEO War Room — Souveraineté, Audit Quotidien & Croisement GA4
              </h1>
            </div>
            <p className="text-xs text-slate-300">
              {data.localPages.filter((p) => p.published).length} pages locales pays×secteur indexables · SSR bots actifs · {data.faqs.filter((f) => f.published).length} FAQ Schema.org actives
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleAutoPilot}
              disabled={busyAction === 'autopilot'}
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                data.settings.seoConfig.autoPilotMinorGaps
                  ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                  : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-800'
              }`}
            >
              <input
                type="checkbox"
                readOnly
                checked={data.settings.seoConfig.autoPilotMinorGaps}
                className="rounded border-slate-500 pointer-events-none"
              />
              Auto-pilote écarts mineurs
            </button>

            <button
              type="button"
              onClick={() => setShowVitalsDrawer((s) => !s)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 text-xs font-semibold whitespace-nowrap"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Vitals & Médias
            </button>

            <button
              type="button"
              onClick={handlePingIndexNow}
              disabled={busyAction === 'indexnow'}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700 text-xs font-semibold whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5 text-emerald-400" />
              {busyAction === 'indexnow' ? 'Envoi...' : 'Ping IndexNow'}
            </button>

            <button
              type="button"
              onClick={handleRunFullAudit}
              disabled={busyAction === 'audit'}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'audit' ? 'animate-spin' : ''}`} />
              Lancer audit complet
            </button>
          </div>
        </div>

        {/* 8 Tabular KPI Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {[
            { label: 'Score Global', value: `${scores.globalScore}/100`, accent: 'text-emerald-400' },
            { label: 'Technique', value: `${scores.techScore}/100`, accent: 'text-white' },
            { label: 'Vitesse', value: `${scores.speedScore}/100`, accent: 'text-white' },
            { label: 'Indexabilité', value: `${scores.indexabilityScore}/100`, accent: 'text-white' },
            { label: 'LCP moyen', value: audit?.lcpMs ? `${audit.lcpMs}ms` : '—', accent: 'text-slate-200' },
            { label: 'INP moyen', value: audit?.inpMs ? `${audit.inpMs}ms` : '—', accent: 'text-slate-200' },
            { label: 'CLS', value: audit?.clsScore !== undefined && audit?.clsScore !== null ? String(audit.clsScore) : '0', accent: 'text-white' },
            { label: 'TTFB moyen', value: audit?.ttfbMs ? `${audit.ttfbMs}ms` : '—', accent: 'text-slate-200' },
          ].map((tile) => (
            <div
              key={tile.label}
              className="p-3.5 rounded-xl bg-slate-800/75 border border-slate-700/70 space-y-1"
            >
              <div className="text-[11px] text-slate-400 truncate">{tile.label}</div>
              <div className={`font-mono-tabular text-lg font-bold ${tile.accent}`}>{tile.value}</div>
            </div>
          ))}
        </div>

        {/* 8 Status Cards with Edit shortcuts */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {data.liveWarRoom.checks.map((chk) => (
            <div
              key={chk.id}
              className="p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/70 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-100 truncate">{chk.label}</div>
                <div className="text-[11px] text-slate-400 font-mono-tabular mt-0.5">{chk.detail}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenSettingsTab(chk.settingsTab)}
                  className="text-xs font-semibold text-sky-400 hover:text-sky-300"
                >
                  Éditer
                </button>
                {chk.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-amber-400" />
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {error && (
        <div className="p-3.5 rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {showVitalsDrawer && (
        <section className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
              <Gauge className="w-4 h-4 text-amber-600" />
              Détail Vitals, Engagement & Couverture Indexable
            </div>
            <button
              type="button"
              onClick={() => setShowVitalsDrawer(false)}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
            >
              Fermer
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Durée moyenne réelle</div>
              <div className="font-mono-tabular text-base font-bold text-slate-900 dark:text-slate-100">
                {data.behavior.avgDurationSec}s
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Pages vues Genuis (7j)</div>
              <div className="font-mono-tabular text-base font-bold text-slate-900 dark:text-slate-100">
                {data.behavior.pageviews7d}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Médias lourds détectés</div>
              <div className="font-mono-tabular text-base font-bold text-emerald-600">
                {audit?.heavyMediaCount ?? 0}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Rebond GA4 vs Genuis</div>
              <div className="font-mono-tabular text-base font-bold text-slate-900 dark:text-slate-100">
                {latestGa4 ? `${latestGa4.bounceRate}%` : 'Non importé'}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ==================== SPLIT ROW: GA4 COMPARATOR + STRATEGIC DECISIONS ==================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: GA4 vs Genuis Comparator */}
        <section className="lg:col-span-5 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-600" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Comparateur Google Analytics ↔ Genuis
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {data.settings.seoConfig.ga4MeasurementId
                ? `GA4 actif (${data.settings.seoConfig.ga4MeasurementId}). Synchronisez un relevé GA4 pour croiser les chiffres.`
                : 'GA4 reste actif en parallèle (ID non renseigné). Synchronisez un relevé GA4 pour croiser les chiffres.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
              <div className="text-xs text-slate-500 dark:text-slate-400">Sessions Genuis (7j)</div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {data.behavior.sessions7d}
              </div>
              <div className="mt-1 text-[11px] font-mono-tabular text-slate-500">
                {data.behavior.pageviews7d} vues · {data.behavior.avgDurationSec}s moy.
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
              <div className="text-xs text-slate-500 dark:text-slate-400">Dernier relevé GA4</div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-slate-100">
                {latestGa4 ? latestGa4.sessions : '—'}
              </div>
              <div className="mt-1 text-[11px] font-mono-tabular text-slate-500">
                {ga4Variance !== null ? `Écart : ${ga4Variance > 0 ? '+' : ''}${ga4Variance}%` : 'Aucun relevé importé'}
              </div>
            </div>
          </div>

          <form onSubmit={handleCrossGa4} className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Importer relevé Google Analytics
              </span>
              <select
                value={ga4Days}
                onChange={(e) => setGa4Days(Number(e.target.value))}
                className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                <option value={7}>7 jours</option>
                <option value={30}>30 jours</option>
                <option value={90}>90 jours</option>
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                min={0}
                value={ga4Sessions}
                onChange={(e) => setGa4Sessions(e.target.value)}
                placeholder="Sessions GA4"
                className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
              />
              <input
                type="number"
                min={0}
                value={ga4Users}
                onChange={(e) => setGa4Users(e.target.value)}
                placeholder="Utilisateurs GA"
                className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
              />
              <input
                type="number"
                min={0}
                value={ga4Pageviews}
                onChange={(e) => setGa4Pageviews(e.target.value)}
                placeholder="Pages vues GA4"
                className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                min={0}
                value={ga4Conversions}
                onChange={(e) => setGa4Conversions(e.target.value)}
                placeholder="Conversions GA4"
                className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
              />
              <input
                type="number"
                min={0}
                max={100}
                step="0.1"
                value={ga4Bounce}
                onChange={(e) => setGa4Bounce(e.target.value)}
                placeholder="Rebond % GA4"
                className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
              />
              <button
                type="submit"
                disabled={busyAction === 'ga4'}
                className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-sky-700 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
              >
                Croiser GA4
              </button>
            </div>
          </form>
        </section>

        {/* Right: Strategic Decisions */}
        <section className="lg:col-span-7 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-emerald-600" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Décisions Stratégiques Automatiques ({data.liveWarRoom.decisions.length})
              </h2>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Générées en direct depuis GA4 + Genuis + Vitals
            </span>
          </div>

          {data.liveWarRoom.decisions.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              Tous les indicateurs stratégiques sont au vert.
            </div>
          ) : (
            <div className="space-y-3">
              {data.liveWarRoom.decisions.map((dec) => (
                <div
                  key={dec.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      <span
                        className={`font-mono mr-2 ${
                          dec.severity === 'HIGH' ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        [{dec.severity}]
                      </span>
                      {dec.title}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{dec.description}</p>
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{dec.actionHint}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRunDecision(dec)}
                    className={`shrink-0 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      dec.actionType === 'create_faq_from_keyword'
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-slate-900 dark:bg-sky-700 hover:bg-slate-800 text-white'
                    }`}
                  >
                    {dec.actionLabel}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* ==================== KEYWORD RADAR BY COUNTRY & PERIOD ==================== */}
      <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Search className="w-4 h-4 text-emerald-600" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Laboratoire Expert SEO · Radar de Mots-Clés par Pays et Période ({data.keywords.length})
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Analyse multi-moteurs (Google Suggest, YouTube Suggest, SerpAPI, Gemini) · Filtrage pays strict · Tri opportunités pour nos services
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenSettingsTab('analytics')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Database className="w-3.5 h-3.5" />
              Google Search Console
            </button>
            <button
              type="button"
              onClick={() => setShowCsvBox((s) => !s)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Upload className="w-3.5 h-3.5" />
              Importer CSV Ads/GSC
            </button>
            <button
              type="button"
              onClick={handleCopyTop20}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Copy className="w-3.5 h-3.5" />
              Copier Top 20
            </button>
            <button
              type="button"
              onClick={handleAutoInjectTop}
              disabled={busyAction === 'auto_inject'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              <Zap className="w-3.5 h-3.5" />
              Auto-injecter ≥ {data.settings.seoConfig.autoPilotMinScore}
            </button>
          </div>
        </div>

        {showCsvBox && (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Importer un export CSV Google Ads / Search Console (colonne 1 : mot-clé, colonne 2 optionnelle : volume, colonne 3 : difficulté)
            </div>
            <textarea
              rows={4}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={'equipe agents ia cotonou,1200,24\nrepetiteur scolaire ia benin,880,19'}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCsvBox(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleImportCsv}
                disabled={busyAction === 'csv'}
                className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-sky-700 text-white text-xs font-semibold"
              >
                Importer dans le Radar
              </button>
            </div>
          </div>
        )}

        {/* Selector Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <select
            value={radarCountry}
            onChange={(e) => setRadarCountry(e.target.value)}
            className="lg:col-span-2 px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium"
          >
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            value={radarService}
            onChange={(e) => setRadarService(e.target.value)}
            className="lg:col-span-3 px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium"
          >
            {SERVICES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={radarPeriod}
            onChange={(e) => setRadarPeriod(e.target.value as SeoPeriodWindow)}
            className="lg:col-span-3 px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium"
          >
            {PERIOD_WINDOWS.map((pw) => (
              <option key={pw.value} value={pw.value}>
                {pw.label}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={radarSeed}
            onChange={(e) => setRadarSeed(e.target.value)}
            placeholder="Graine optionnelle (ex: comptable ia)"
            className="lg:col-span-2 px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          />

          <button
            type="button"
            onClick={handleDiscoverKeywords}
            disabled={busyAction === 'discover'}
            className="lg:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {busyAction === 'discover' ? 'Analyse...' : 'Découvrir'}
          </button>
        </div>

        {/* Filter Row */}
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={kwSearch}
            onChange={(e) => setKwSearch(e.target.value)}
            placeholder="Filtrer mots-clés..."
            className="w-56 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          />

          <select
            value={kwCountryFilter}
            onChange={(e) => setKwCountryFilter(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium"
          >
            <option value="ALL">Tous pays</option>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            {[
              { id: 'pending' as const, label: 'À traiter' },
              { id: 'pages_meta' as const, label: 'Pages & Meta SEO' },
              { id: 'faq' as const, label: 'FAQ' },
              { id: 'ignored' as const, label: 'Archivés' },
              { id: 'all' as const, label: 'Tous' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setKwTab(t.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  kwTab === t.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Radar Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pr-4">Mot-clé</th>
                <th className="py-2.5 px-3">Pays · Secteur · Période</th>
                <th className="py-2.5 px-3 text-right">Volume</th>
                <th className="py-2.5 px-3 text-right">Diff.</th>
                <th className="py-2.5 px-3 text-right">Opport.</th>
                <th className="py-2.5 pl-3 text-right">Intégration (FAQ ou Pages / Meta)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {filteredKeywords.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-slate-400">
                    Aucun mot-clé dans cet onglet. Cliquez sur « Découvrir » pour analyser le pays et la période choisis.
                  </td>
                </tr>
              ) : (
                filteredKeywords.slice(0, 40).map((kw) => (
                  <tr key={kw.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-950/40">
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{kw.keyword}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Source : {kw.source} · {kw.trendLabel} · {kw.recommendedAction}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                      <div className="font-mono-tabular font-medium">
                        {kw.countryCode} · {kw.periodWindow}
                      </div>
                      <div className="text-[11px] text-slate-400">{kw.serviceCategory}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {kw.volumeScore}/100
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {kw.difficultyScore}/100
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                      {kw.opportunityScore}/100
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyAction === `kw-${kw.id}`}
                          onClick={() => handleKeywordAction(kw.id, 'local_page')}
                          className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                        >
                          Page locale
                        </button>
                        <button
                          type="button"
                          disabled={busyAction === `kw-${kw.id}`}
                          onClick={() => handleKeywordAction(kw.id, 'meta_seo')}
                          className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium"
                        >
                          Meta SEO
                        </button>
                        <button
                          type="button"
                          disabled={busyAction === `kw-${kw.id}`}
                          onClick={() => handleKeywordAction(kw.id, 'faq_seo')}
                          className="px-2.5 py-1 rounded-md bg-slate-900 dark:bg-sky-700 text-white text-[11px] font-semibold"
                        >
                          FAQ SEO
                        </button>
                        {kw.status !== 'ignored' && (
                          <button
                            type="button"
                            disabled={busyAction === `kw-${kw.id}`}
                            onClick={() => handleKeywordAction(kw.id, 'ignore')}
                            className="px-2 py-1 text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          >
                            Ignorer
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* ==================== COMPETITOR SPY & PREDICTIVE ANTICIPATION ==================== */}
      <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
        <div>
          <div className="flex items-center gap-2">
            <Globe2 className="w-4 h-4 text-emerald-600" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Espionnage Concurrentiel & Anticipation Prédictive ({data.competitors.length})
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Surveillez en direct les balises Title, H1, temps TTFB, forces, faiblesses, chevauchement de mots-clés et anticipez leurs prochains mouvements (protection SSRF active).
          </p>
        </div>

        <form onSubmit={handleAddCompetitor} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            type="url"
            required
            value={compUrl}
            onChange={(e) => setCompUrl(e.target.value)}
            placeholder="https://concurrent.com"
            className="md:col-span-5 px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          />
          <input
            type="text"
            value={compName}
            onChange={(e) => setCompName(e.target.value)}
            placeholder="Nom du concurrent"
            className="md:col-span-3 px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          />
          <select
            value={compCountry}
            onChange={(e) => setCompCountry(e.target.value)}
            className="md:col-span-2 px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium"
          >
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} · {c.label.split(' (')[0]}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={busyAction === 'comp-add'}
            className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-sky-700 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            {busyAction === 'comp-add' ? 'Scan...' : 'Surveiller'}
          </button>
        </form>

        {data.competitors.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
            Aucun concurrent ajouté pour le moment. Ajoutez un domaine public HTTPS pour lancer l’analyse des forces, faiblesses et mots-clés de riposte.
          </div>
        ) : (
          <div className="space-y-4">
            {data.competitors.map((comp) => (
              <div
                key={comp.id}
                className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display font-bold text-sm text-slate-900 dark:text-slate-100">
                        {comp.name}
                      </span>
                      <span className="font-mono-tabular text-xs text-slate-500">
                        {comp.countryCode} · TTFB {comp.ttfbMs}ms · Schema {comp.hasSchema ? 'Oui' : 'Non'}
                      </span>
                    </div>
                    <div className="text-xs text-sky-700 dark:text-sky-400 font-mono truncate">{comp.url}</div>
                    {comp.lastTitle && (
                      <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        <strong>Title :</strong> {comp.lastTitle} {comp.lastH1 ? `· H1 : ${comp.lastH1}` : ''}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleRefreshCompetitor(comp.id)}
                      disabled={busyAction === `comp-ref-${comp.id}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-white dark:hover:bg-slate-800"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Ré-analyser
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCompetitor(comp.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600"
                      aria-label="Supprimer concurrent"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="p-3.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                    <div className="font-semibold text-emerald-700 dark:text-emerald-400">Forces détectées</div>
                    <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc pl-4">
                      {comp.strengths.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-3.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                    <div className="font-semibold text-amber-700 dark:text-amber-400">Faiblesses exploitables</div>
                    <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc pl-4">
                      {comp.weaknesses.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-3.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                    <div className="font-semibold text-sky-700 dark:text-sky-400">Anticipation prédictive</div>
                    <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc pl-4">
                      {comp.anticipatedMoves.map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {comp.counterKeywords.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Mots-clés de riposte prêts à injecter :
                    </span>
                    {comp.counterKeywords.map((ck) => (
                      <button
                        key={ck}
                        type="button"
                        onClick={() => handleInjectCounterKeyword(ck, comp.countryCode)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium hover:bg-emerald-500/20"
                      >
                        <Plus className="w-3 h-3" />
                        {ck}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ==================== BOTTOM SPLIT: USER BEHAVIORS + SSR BOT CRAWL TRACEABILITY ==================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: User Behaviors */}
        <section className="lg:col-span-6 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-600" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Comportements Utilisateurs : Villes, Services & Parcours
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
            <div className="space-y-2">
              <div className="font-semibold text-slate-500 dark:text-slate-400">Villes détectées (30j)</div>
              {data.behavior.cities.map((c) => (
                <div key={c.label} className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-800 dark:text-slate-200">{c.label}</span>
                  <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">{c.count}</span>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-slate-500 dark:text-slate-400">Services les plus consultés</div>
              {data.behavior.services.map((s) => (
                <div key={s.label} className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="font-mono text-slate-800 dark:text-slate-200">{s.label}</span>
                  <span className="font-mono-tabular font-semibold text-emerald-600 dark:text-emerald-400">
                    {s.count} · {s.sharePercent}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
            <div className="font-semibold text-slate-500 dark:text-slate-400">Parcours de navigation fréquents</div>
            {data.behavior.paths.length === 0 ? (
              <div className="text-slate-500">En attente de parcours multi-pages.</div>
            ) : (
              data.behavior.paths.map((p) => (
                <div key={p.flow} className="flex items-center justify-between font-mono text-slate-700 dark:text-slate-300">
                  <span>{p.flow}</span>
                  <span className="font-mono-tabular font-semibold">{p.count}</span>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Right: SSR Bots & Local Pages Indexation */}
        <section className="lg:col-span-6 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-emerald-600" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Indexation Robots SSR & Pages Locales
              </h2>
            </div>
            <button
              type="button"
              onClick={() => handleTestSsr('/secteur/bj/equipes-ia-entreprises')}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              Tester /secteur/bj/equipes-ia-entreprises <ExternalLink className="w-3 h-3" />
            </button>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
              Robots & Moteurs IA détectés (30j)
            </div>
            <div className="flex flex-wrap gap-2">
              {data.behavior.botsSummary.map((b) => (
                <div
                  key={b.botName}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{b.botName}</div>
                  <div className="text-[11px] font-mono-tabular text-emerald-600 dark:text-emerald-400">
                    {b.hits} passages
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-40 overflow-y-auto text-xs font-mono">
            {data.behavior.recentBotLogs.map((log) => (
              <div key={log.id} className="py-1.5 flex items-center justify-between gap-3">
                <span className="truncate text-slate-700 dark:text-slate-300">
                  {log.botName} · {log.path}
                </span>
                <span className="shrink-0 font-mono-tabular text-slate-500">
                  {log.httpStatus} · {log.responseMs}ms · {new Date(log.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))}
          </div>

          {ssrPreviewResult && (
            <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs space-y-1">
              <div className="font-semibold text-emerald-800 dark:text-emerald-300">
                Rendu SSR vérifié pour {ssrPreviewPath}
              </div>
              <div className="text-slate-700 dark:text-slate-300">
                <strong>Title :</strong> {ssrPreviewResult.title}
              </div>
              <div className="text-slate-600 dark:text-slate-400">
                <strong>Meta :</strong> {ssrPreviewResult.description}
              </div>
              <div className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                JSON-LD : {ssrPreviewResult.hasJsonLd ? 'Actif' : 'Non'} · GA4 : {ssrPreviewResult.hasGa4 ? 'Injecté' : 'Non configuré'} · GSC : {ssrPreviewResult.hasGsc ? 'Vérifié' : 'Non configuré'}
              </div>
            </div>
          )}

          {/* Published Local Pages */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Pages locales & secteurs actives (Sitemap XML)
            </div>
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {data.localPages.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 text-xs py-1"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {p.countryCode} · {p.serviceFocus}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 truncate">
                      /secteur/{p.countryCode.toLowerCase()}/{p.slug}
                    </div>
                  </div>
                  {onOpenLocalPagePreview && (
                    <button
                      type="button"
                      onClick={() => onOpenLocalPagePreview(p.countryCode, p.slug)}
                      className="shrink-0 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                    >
                      Ouvrir vitrine
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
