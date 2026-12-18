import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bot,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Gauge,
  Globe2,
  Image as ImageIcon,
  Layers,
  MousePointerClick,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  Wifi,
  Wrench,
  Zap,
} from 'lucide-react';
import type {
  AnalyticsPeriodWindow,
  GenuisAnalyticsReport,
  GenuisSearchConsoleReport,
  SeoAuditSnapshot,
  SeoAutoHealEvent,
  SeoCompetitorRecord,
  SeoGa4Snapshot,
  SeoGoogleTrendItem,
  SeoKeywordOpportunity,
  SeoLocalPage,
  SeoPeriodWindow,
  SeoStrategicDecision,
  SeoTrendsReport,
  SeoWarRoomCheckStatus,
  SiteAdminSettings,
  SiteBehaviorSummary,
  SiteFaqItem,
} from '../shared/types';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import { confirmAndRunAction } from '../lib/actionConfirmBus';
import type { SiteSettingsTab } from './AdminSiteSettingsView';
import {
  GenuisComparatorBarChart,
  GenuisFunnelCard,
  GenuisTimeSeriesChart,
  GenuisWorldMap,
} from './GenuisWorldMapAndCharts';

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
  analyticsReport: GenuisAnalyticsReport;
  searchConsoleReport: GenuisSearchConsoleReport;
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
  autoHealLogs?: SeoAutoHealEvent[];
  trendsReport?: SeoTrendsReport | null;
}

function getGoogleVitalAccent(
  kind: 'score' | 'lcp' | 'inp' | 'cls' | 'ttfb',
  val: number | null | undefined,
  darkBg = true,
): string {
  if (val === null || val === undefined || Number.isNaN(val)) {
    return darkBg ? 'text-slate-300' : 'text-slate-500';
  }
  if (kind === 'score') {
    if (val >= 90) return darkBg ? 'text-emerald-400' : 'text-emerald-600 dark:text-emerald-400';
    if (val >= 50) return darkBg ? 'text-amber-400' : 'text-amber-600 dark:text-amber-400';
    return darkBg ? 'text-rose-400' : 'text-rose-600 dark:text-rose-400';
  }
  if (kind === 'lcp') {
    if (val <= 2500) return darkBg ? 'text-emerald-400' : 'text-emerald-600 dark:text-emerald-400';
    if (val <= 4000) return darkBg ? 'text-amber-400' : 'text-amber-600 dark:text-amber-400';
    return darkBg ? 'text-rose-400' : 'text-rose-600 dark:text-rose-400';
  }
  if (kind === 'inp') {
    if (val <= 200) return darkBg ? 'text-emerald-400' : 'text-emerald-600 dark:text-emerald-400';
    if (val <= 500) return darkBg ? 'text-amber-400' : 'text-amber-600 dark:text-amber-400';
    return darkBg ? 'text-rose-400' : 'text-rose-600 dark:text-rose-400';
  }
  if (kind === 'cls') {
    if (val <= 0.1) return darkBg ? 'text-emerald-400' : 'text-emerald-600 dark:text-emerald-400';
    if (val <= 0.25) return darkBg ? 'text-amber-400' : 'text-amber-600 dark:text-amber-400';
    return darkBg ? 'text-rose-400' : 'text-rose-600 dark:text-rose-400';
  }
  // ttfb
  if (val <= 800) return darkBg ? 'text-emerald-400' : 'text-emerald-600 dark:text-emerald-400';
  if (val <= 1800) return darkBg ? 'text-amber-400' : 'text-amber-600 dark:text-amber-400';
  return darkBg ? 'text-rose-400' : 'text-rose-600 dark:text-rose-400';
}

type AdminSeoSubTab = 'analytics' | 'search_console' | 'comparator' | 'war_room';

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

function maskIp(ip?: string, reveal = false): string {
  if (!ip) return 'Non exposée';
  if (reveal) return ip;
  if (ip.includes('.')) {
    const parts = ip.split('.');
    if (parts.length === 4) return `${parts[0]}.${parts[1]}.xxx.xxx`;
  }
  if (ip.includes(':')) {
    const parts = ip.split(':');
    return `${parts.slice(0, 2).join(':')}:xxxx::`;
  }
  return '•••.•••';
}

function formatDuration(sec: number): string {
  if (!sec || sec <= 0) return '0s';
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
}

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
  const [activeSubTab, setActiveSubTab] = useState<AdminSeoSubTab>('analytics');

  // Genuis Analytics Filters & Controls
  const [analyticsPeriod, setAnalyticsPeriod] = useState<AnalyticsPeriodWindow>('7d');
  const [analyticsStartDate, setAnalyticsStartDate] = useState<string>(() =>
    new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10),
  );
  const [analyticsEndDate, setAnalyticsEndDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [analyticsCountry, setAnalyticsCountry] = useState<string>('ALL');
  const [revealIps, setRevealIps] = useState<boolean>(false);

  // GA4 Cross-Check Form
  const [ga4Days, setGa4Days] = useState(7);
  const [ga4Sessions, setGa4Sessions] = useState('');
  const [ga4Users, setGa4Users] = useState('');
  const [ga4Pageviews, setGa4Pageviews] = useState('');
  const [ga4Conversions, setGa4Conversions] = useState('');
  const [ga4Bounce, setGa4Bounce] = useState('');
  const [ga4AvgDuration, setGa4AvgDuration] = useState('');
  const [ga4TopCountry, setGa4TopCountry] = useState('');

  // Google Search Console Cross-Check Form
  const [gscDays, setGscDays] = useState(7);
  const [gscClicks, setGscClicks] = useState('');
  const [gscImpressions, setGscImpressions] = useState('');
  const [gscCtr, setGscCtr] = useState('');
  const [gscAvgPos, setGscAvgPos] = useState('');
  const [gscIndexedPages, setGscIndexedPages] = useState('');
  const [gscTopQuery, setGscTopQuery] = useState('');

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

  // Google Trends live state
  const [trendsReport, setTrendsReport] = useState<SeoTrendsReport | null>(null);
  const [trendsCountry, setTrendsCountry] = useState<string>('FR');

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
      const qs = new URLSearchParams({
        organizationId,
        period: analyticsPeriod,
        country: analyticsCountry,
      });
      if (analyticsPeriod === 'custom') {
        if (analyticsStartDate) qs.set('startDate', analyticsStartDate);
        if (analyticsEndDate) qs.set('endDate', analyticsEndDate);
      }
      const res = await apiFetch<OverviewPayload>(`/api/admin/genuis-seo/overview?${qs.toString()}`);
      setData(res);
      if (res.trendsReport) {
        setTrendsReport(res.trendsReport);
      }
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de charger Genuis Analytics & SEO War Room.');
    } finally {
      setLoading(false);
    }
  }, [organizationId, analyticsPeriod, analyticsCountry, analyticsStartDate, analyticsEndDate]);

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
      setNotice('Audit complet PageSpeed + Sondes dynamiques exécuté et scores actualisés.');
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de l’audit complet.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleAutoHealAll = async () => {
    setBusyAction('autoheal');
    setNotice(null);
    setError(null);
    try {
      const res = await apiFetch<{
        audit: SeoAuditSnapshot;
        healedEvents: SeoAutoHealEvent[];
      }>('/api/admin/genuis-seo/auto-heal', {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      await loadOverview();
      onSiteContentChanged?.();
      const repairedCount = res.healedEvents?.length ?? 0;
      setNotice(
        repairedCount > 0
          ? `${repairedCount} anomalie(s) SEO/technique auto-corrigée(s) · Score global : ${res.audit.globalScore}/100.`
          : `Système vérifié : aucune anomalie résiduelle (${res.audit.globalScore}/100).`,
      );
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de l’auto-réparation SEO.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleResetRum = async () => {
    setBusyAction('reset_rum');
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ clearedCount: number; audit: SeoAuditSnapshot }>(
        '/api/admin/genuis-seo/reset-rum',
        {
          method: 'POST',
          body: JSON.stringify({ organizationId }),
        },
      );
      await loadOverview();
      setNotice(
        `${res.clearedCount} mesure(s) RUM historiques purgées. Les capteurs calculent désormais le p75 sur vos nouvelles visites optimisées.`,
      );
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de la purge des métriques RUM.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleFetchTrends = async (refresh = true) => {
    setBusyAction('trends');
    setError(null);
    setNotice(null);
    try {
      const qs = new URLSearchParams({
        organizationId,
        countryCode: trendsCountry,
        serviceCategory: radarService,
        refresh: refresh ? '1' : '0',
      });
      const res = await apiFetch<{ trendsReport: SeoTrendsReport }>(
        `/api/admin/genuis-seo/trends?${qs.toString()}`,
      );
      setTrendsReport(res.trendsReport);
      setNotice(
        `Google Trends actualisé (${res.trendsReport.countryCode}) : ${res.trendsReport.domainItems.length} signal(aux) métier + ${res.trendsReport.countryRisingItems.length} tendance(s) nationale(s).`,
      );
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de charger Google Trends.');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePromoteTrend = async (
    item: SeoGoogleTrendItem,
    mode: 'local_page' | 'faq_seo' | 'meta_seo',
  ) => {
    setBusyAction(`trend-${item.id}`);
    setError(null);
    try {
      await apiFetch('/api/admin/genuis-seo/trends/promote', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          title: item.title,
          countryCode: item.countryCode || trendsCountry,
          serviceCategory: item.sectorMatch || radarService,
          mode,
        }),
      });
      setTrendsReport((prev) =>
        prev
          ? {
              ...prev,
              domainItems: prev.domainItems.map((d) =>
                d.id === item.id ? { ...d, alreadyCovered: true } : d,
              ),
              countryRisingItems: prev.countryRisingItems.map((d) =>
                d.id === item.id ? { ...d, alreadyCovered: true } : d,
              ),
            }
          : prev,
      );
      onSiteContentChanged?.();
      await loadOverview();
      const modeLabel =
        mode === 'local_page'
          ? 'Page locale SEO publiée + Sitemap + IndexNow notifié'
          : mode === 'faq_seo'
            ? 'Entrée FAQ structurée JSON-LD publiée + IndexNow notifié'
            : 'Mot-clé injecté dans Meta SEO & JSON-LD';
      setNotice(`Tendance « ${item.title} » convertie : ${modeLabel}.`);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de la transformation de la tendance.');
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
          avgDurationSec: ga4AvgDuration ? Number(ga4AvgDuration) : undefined,
          topCountry: ga4TopCountry.trim() || undefined,
        }),
      });
      setNotice('Relevé GA4 croisé avec Genuis Analytics et comparatif actualisé.');
      await loadOverview();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur croisement GA4.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCrossGsc = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('gsc');
    setError(null);
    try {
      await apiFetch('/api/admin/genuis-seo/gsc-snapshot', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          periodDays: gscDays,
          clicks: Number(gscClicks || 0),
          impressions: Number(gscImpressions || 0),
          ctrPercent: Number(gscCtr || 0),
          avgPosition: Number(gscAvgPos || 0),
          indexedPages: Number(gscIndexedPages || 0),
          topQuery: gscTopQuery.trim() || undefined,
        }),
      });
      setNotice('Relevé Google Search Console enregistré et comparé à Genuis Search Console.');
      await loadOverview();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur enregistrement relevé Google Search Console.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportAnalyticsCsv = () => {
    if (!data?.analyticsReport) return;
    const rows = data.analyticsReport.recentVisits;
    const header = [
      'Date',
      'Type',
      'Action',
      'Chemin',
      'Pays',
      'Region',
      'Ville',
      'Quartier',
      'IP',
      'FAI',
      'Connexion',
      'Navigateur',
      'OS',
      'Appareil',
      'Langue',
      'Devise',
      'Duree_sec',
      'Scroll_pct',
      'Cible',
      'Objectif',
      'Age',
    ];
    const escapeCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      header.join(','),
      ...rows.map((r) =>
        [
          r.createdAt,
          r.eventType,
          r.actionLabel || '',
          r.path,
          r.countryCode,
          r.region || '',
          r.city,
          r.district || '',
          revealIps ? r.ipAddress || '' : maskIp(r.ipAddress, false),
          r.isp || '',
          r.connectionType || '',
          r.browser || '',
          r.os || '',
          r.deviceType || '',
          r.language || '',
          r.currency || '',
          r.durationSec,
          r.scrollDepth,
          r.targetAudience || '',
          r.goalName || '',
          r.ageRange || '',
        ]
          .map(escapeCell)
          .join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `genuis-analytics-${analyticsPeriod}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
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
      setActiveSubTab('comparator');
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
        Initialisation de Genuis Analytics, Search Console & SEO War Room...
      </div>
    );
  }

  const audit = data.latestAudit;
  const analytics = data.analyticsReport;
  const gscLocal = data.searchConsoleReport;
  const rum = gscLocal.rum;
  const scores = audit
    ? {
        globalScore: audit.globalScore,
        techScore: audit.techScore,
        speedScore: audit.speedScore,
        indexabilityScore: audit.indexabilityScore,
      }
    : data.liveWarRoom.scores;
  const latestGa4 = data.ga4Snapshots[0];
  const latestGsc = gscLocal.gscSnapshots[0];
  const ga4Variance =
    latestGa4 && latestGa4.sessions > 0
      ? Math.round(((analytics.totals.sessions - latestGa4.sessions) / latestGa4.sessions) * 100)
      : null;

  const subTabs: { id: AdminSeoSubTab; label: string; icon: React.ReactNode; meta?: string }[] = [
    {
      id: 'analytics',
      label: 'Genuis Analytics (Temps Réel)',
      icon: <Activity className="w-4 h-4" />,
      meta: `${analytics.totals.sessions} sess.`,
    },
    {
      id: 'search_console',
      label: 'Genuis Search Console',
      icon: <Search className="w-4 h-4" />,
      meta: `${gscLocal.crawlers.totalBotHits} crawls`,
    },
    {
      id: 'comparator',
      label: 'Comparateur Google (GA4 & GSC)',
      icon: <BarChart3 className="w-4 h-4" />,
    },
    {
      id: 'war_room',
      label: 'War Room, Décisions & Radar SEO',
      icon: <Zap className="w-4 h-4" />,
      meta: `${scores.globalScore}/100`,
    },
  ];

  return (
    <div className="space-y-6 pb-16">
      {/* ==================== DARK COMMAND BANNER ==================== */}
      <section className="rounded-2xl bg-slate-900 text-white p-6 lg:p-7 space-y-5 shadow-xl border border-slate-800">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <Sparkles className="w-5 h-5 text-emerald-400" />
              <h1 className="font-display text-xl lg:text-2xl font-bold tracking-tight">
                Genuis Analytics, Search Console & SEO War Room
              </h1>
              {(audit?.allGreenPass ||
                (scores.globalScore >= 95 &&
                  scores.techScore >= 95 &&
                  scores.speedScore >= 90 &&
                  scores.indexabilityScore >= 95)) && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[11px] font-bold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  100% VERT GOOGLE
                </span>
              )}
            </div>
            <p className="text-xs text-slate-300">
              Données 100% réelles sans simulation · {analytics.totals.uniqueVisitors} visiteur(s) unique(s) · {analytics.totals.pageviews} vue(s) · {analytics.totals.actions} action(s) · {gscLocal.crawlers.totalBotHits} passage(s) robots · {data.localPages.filter((p) => p.published).length} pages locales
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
              onClick={handleAutoHealAll}
              disabled={busyAction === 'autoheal'}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-400/50 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-xs font-bold transition-colors whitespace-nowrap"
            >
              <Wrench className={`w-3.5 h-3.5 ${busyAction === 'autoheal' ? 'animate-spin' : ''}`} />
              {busyAction === 'autoheal' ? 'Réparation...' : 'Auto-Corriger 100% Vert'}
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

        {/* 8 Tabular KPI Tiles (Google Core Web Vitals Thresholds: Green / Amber / Rose) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {(() => {
            const lcpVal = rum.avgLcpMs ?? audit?.lcpMs ?? null;
            const inpVal = rum.avgInpMs ?? audit?.inpMs ?? null;
            const clsVal = rum.avgClsScore ?? audit?.clsScore ?? null;
            const ttfbVal = rum.avgTtfbMs ?? audit?.ttfbMs ?? null;
            return [
              {
                label: 'Score Global',
                value: `${scores.globalScore}/100`,
                hint: 'Cible ≥ 90',
                accent: getGoogleVitalAccent('score', scores.globalScore, true),
              },
              {
                label: 'Technique',
                value: `${scores.techScore}/100`,
                hint: 'Meta · Schema · SSR',
                accent: getGoogleVitalAccent('score', scores.techScore, true),
              },
              {
                label: 'Vitesse',
                value: `${scores.speedScore}/100`,
                hint: 'CWV & Assets',
                accent: getGoogleVitalAccent('score', scores.speedScore, true),
              },
              {
                label: 'Indexabilité',
                value: `${scores.indexabilityScore}/100`,
                hint: 'Sitemap · Robots · llms',
                accent: getGoogleVitalAccent('score', scores.indexabilityScore, true),
              },
              {
                label: 'LCP réel',
                value: lcpVal !== null ? `${lcpVal}ms` : '—',
                hint: 'Vert ≤ 2 500ms',
                accent: getGoogleVitalAccent('lcp', lcpVal, true),
              },
              {
                label: 'INP réel',
                value: inpVal !== null ? `${inpVal}ms` : '—',
                hint: 'Vert ≤ 200ms',
                accent: getGoogleVitalAccent('inp', inpVal, true),
              },
              {
                label: 'CLS réel',
                value: clsVal !== null ? String(clsVal) : '—',
                hint: 'Vert ≤ 0.100',
                accent: getGoogleVitalAccent('cls', clsVal, true),
              },
              {
                label: 'TTFB réel',
                value: ttfbVal !== null ? `${ttfbVal}ms` : '—',
                hint: 'Vert ≤ 800ms',
                accent: getGoogleVitalAccent('ttfb', ttfbVal, true),
              },
            ];
          })().map((tile) => (
            <div
              key={tile.label}
              className="p-3.5 rounded-xl bg-slate-800/75 border border-slate-700/70 space-y-1"
            >
              <div className="text-[11px] text-slate-400 truncate">{tile.label}</div>
              <div className={`font-mono-tabular text-lg font-bold ${tile.accent}`}>{tile.value}</div>
              <div className="text-[10px] text-slate-400 truncate">{tile.hint}</div>
            </div>
          ))}
        </div>

        {/* Sub-Tab Switcher inside War Room */}
        <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-800">
          {subTabs.map((t) => {
            const active = activeSubTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  React.startTransition(() => {
                    setActiveSubTab(t.id);
                  });
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-700/70'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
                {t.meta && (
                  <span className={`font-mono-tabular text-[11px] ${active ? 'text-sky-100' : 'text-slate-400'}`}>
                    · {t.meta}
                  </span>
                )}
              </button>
            );
          })}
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
              Détail Vitals RUM, Engagement & Couverture Indexable
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetRum}
                disabled={busyAction === 'reset_rum'}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
                title="Purger les métriques RUM collectées avant les optimisations WebP & INP pour recalculer un score p75 neuf"
              >
                <Trash2 className="w-3.5 h-3.5 text-amber-500" />
                <span>Purger anciens RUM</span>
              </button>
              <button
                type="button"
                onClick={() => setShowVitalsDrawer(false)}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
              >
                Fermer
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Durée moyenne réelle</div>
              <div className="font-mono-tabular text-base font-bold text-slate-900 dark:text-slate-100">
                {formatDuration(analytics.totals.avgDurationSec)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Pages vues Genuis</div>
              <div className="font-mono-tabular text-base font-bold text-slate-900 dark:text-slate-100">
                {analytics.totals.pageviews}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Médias lourds détectés</div>
              <div className="font-mono-tabular text-base font-bold text-emerald-600">
                {audit?.heavyMediaCount ?? 0}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Taux de rebond réel</div>
              <div className="font-mono-tabular text-base font-bold text-slate-900 dark:text-slate-100">
                {analytics.totals.bounceRatePct}%
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ==================== TAB 1: GENUIS ANALYTICS (100% REAL-TIME SURGICAL) ==================== */}
      {activeSubTab === 'analytics' && (
        <div className="space-y-6">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-2">
              {([
                { id: '1h', label: '1 heure (Direct)' },
                { id: '01d', label: '01 jour (Aujourd’hui)' },
                { id: '24h', label: '24h glissantes' },
                { id: '7d', label: '7 jours' },
                { id: '30d', label: '30 jours' },
                { id: '90d', label: '90 jours' },
                { id: '1y', label: '1 an' },
                { id: 'all', label: 'Tout' },
                { id: 'custom', label: 'Plage personnalisée' },
              ] as const).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setAnalyticsPeriod(p.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    analyticsPeriod === p.id
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {p.label}
                </button>
              ))}

              {analyticsPeriod === 'custom' && (
                <div className="flex flex-wrap items-center gap-2 pl-1">
                  <input
                    type="date"
                    value={analyticsStartDate}
                    onChange={(e) => setAnalyticsStartDate(e.target.value)}
                    aria-label="Date de début"
                    className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                  />
                  <span className="text-xs text-slate-400">→</span>
                  <input
                    type="date"
                    value={analyticsEndDate}
                    onChange={(e) => setAnalyticsEndDate(e.target.value)}
                    aria-label="Date de fin"
                    className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                  />
                </div>
              )}

              <select
                value={analyticsCountry}
                onChange={(e) => setAnalyticsCountry(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium"
              >
                <option value="ALL">Tous les pays</option>
                {analytics.countriesMap.map((c) => (
                  <option key={c.countryCode} value={c.countryCode}>
                    {c.countryName} ({c.countryCode}) — {c.visits}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setRevealIps((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {revealIps ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {revealIps ? 'Masquer IP' : 'Révéler IP complètes'}
              </button>
              <button
                type="button"
                onClick={handleExportAnalyticsCsv}
                disabled={analytics.recentVisits.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" />
                Exporter CSV
              </button>
              <button
                type="button"
                onClick={() => void loadOverview()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-sky-700 text-white text-xs font-semibold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Actualiser
              </button>
            </div>
          </div>

          {/* 8 Complete Real-Time KPI Summary Cards */}
          {(() => {
            const prev = analytics.previousTotals;
            const formatDelta = (curr: number, prevVal?: number) => {
              if (prevVal === undefined || prevVal === null) return null;
              if (prevVal === 0) return curr > 0 ? '+100%' : '0%';
              const pct = Math.round(((curr - prevVal) / prevVal) * 100);
              return `${pct >= 0 ? '+' : ''}${pct}%`;
            };
            const kpiCards = [
              {
                label: 'Impressions réelles',
                val: String(analytics.totals.impressions),
                sub: 'Affichages sections & offres',
                delta: formatDelta(analytics.totals.impressions, prev?.impressions),
              },
              {
                label: 'Visites (Sessions)',
                val: String(analytics.totals.visits),
                sub: `Engagement : ${analytics.totals.engagementRatePct}% · Rebond : ${analytics.totals.bounceRatePct}%`,
                delta: formatDelta(analytics.totals.visits, prev?.visits),
              },
              {
                label: 'Visiteurs uniques',
                val: String(analytics.totals.uniqueVisitors),
                sub: `Nouveaux : ${analytics.totals.newVisitors}`,
                delta: formatDelta(analytics.totals.uniqueVisitors, prev?.uniqueVisitors),
              },
              {
                label: 'Visiteurs revenus',
                val: String(analytics.totals.returningVisitors),
                sub: `Taux retour : ${analytics.totals.returningRatePct}%`,
                delta: null,
              },
              {
                label: 'Pages consultées',
                val: String(analytics.totals.pageviews),
                sub: `Scroll moy. : ${analytics.totals.avgScrollDepth}%`,
                delta: formatDelta(analytics.totals.pageviews, prev?.pageviews),
              },
              {
                label: 'Actions trackées',
                val: String(analytics.totals.actions),
                sub: `Sessions engagées : ${analytics.totals.engagedSessions}`,
                delta: formatDelta(analytics.totals.actions, prev?.actions),
              },
              {
                label: 'Temps moyen / page',
                val: formatDuration(analytics.totals.avgDurationSec),
                sub: 'Mesure sendBeacon réelle',
                delta: null,
              },
              {
                label: 'Objectifs & Conversions',
                val: String(analytics.totals.conversions),
                sub: `Taux : ${analytics.totals.conversionRatePct}%`,
                delta: formatDelta(analytics.totals.conversions, prev?.conversions),
              },
            ];
            return (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 xl:grid-cols-8 gap-3">
                {kpiCards.map((card) => (
                  <div
                    key={card.label}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {card.label}
                      </span>
                      {card.delta && (
                        <span
                          className={`text-[10px] font-mono-tabular font-bold px-1.5 py-0.5 rounded ${
                            card.delta.startsWith('-')
                              ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          }`}
                        >
                          {card.delta}
                        </span>
                      )}
                    </div>
                    <div className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-slate-100">
                      {card.val}
                    </div>
                    <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 truncate" title={card.sub}>
                      {card.sub}
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}

          {/* World Map + TimeSeries / Funnel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7">
              <GenuisWorldMap
                countries={analytics.countriesMap}
                selectedCountry={analyticsCountry}
                onSelectCountry={(cc) => setAnalyticsCountry(cc)}
              />
            </div>
            <div className="lg:col-span-5 space-y-6">
              <GenuisTimeSeriesChart buckets={analytics.timeseries} />
              <GenuisFunnelCard funnel={analytics.funnel} />
            </div>
          </div>

          {/* Impressions, Objectifs, Parcours de Navigation & Fidélité Visiteurs */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Impressions & CTR sur site
              </div>
              {analytics.impressionsBreakdown.length === 0 ? (
                <div className="text-xs text-slate-500">
                  Aucune impression enregistrée sur la période.
                </div>
              ) : (
                <div className="space-y-2 text-xs max-h-56 overflow-y-auto">
                  {analytics.impressionsBreakdown.slice(0, 8).map((imp) => (
                    <div
                      key={imp.targetKey}
                      className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800"
                    >
                      <span className="truncate text-slate-800 dark:text-slate-200" title={imp.label}>
                        {imp.label}
                      </span>
                      <span className="font-mono-tabular font-semibold text-sky-700 dark:text-sky-400 shrink-0">
                        {imp.impressions} ({imp.ctrPct}% CTR)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Objectifs Atteints (Détail)
              </div>
              {analytics.goalsBreakdown.length === 0 ? (
                <div className="text-xs text-slate-500">
                  Aucun objectif converti sur la période.
                </div>
              ) : (
                <div className="space-y-2 text-xs max-h-56 overflow-y-auto">
                  {analytics.goalsBreakdown.map((g) => (
                    <div
                      key={g.goalName}
                      className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800"
                    >
                      <span className="truncate text-slate-800 dark:text-slate-200" title={g.label}>
                        {g.label}
                      </span>
                      <span className="font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                        {g.completions} ({g.conversionRatePct}%)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Parcours de Navigation Réels
              </div>
              {analytics.navigationFlows.length === 0 ? (
                <div className="text-xs text-slate-500">
                  Aucune transition inter-pages enregistrée.
                </div>
              ) : (
                <div className="space-y-2 text-xs max-h-56 overflow-y-auto">
                  {analytics.navigationFlows.slice(0, 8).map((f) => (
                    <div
                      key={f.flow}
                      className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800"
                    >
                      <span className="truncate font-mono text-[11px] text-slate-700 dark:text-slate-300" title={f.flow}>
                        {f.flow}
                      </span>
                      <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                        {f.count}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Fidélité : Nouveaux vs Revenus
              </div>
              <div className="space-y-2.5 text-xs">
                {analytics.visitorLoyalty.map((item) => (
                  <div key={item.label} className="space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-700 dark:text-slate-300">{item.label}</span>
                      <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                        {item.count} ({item.sharePercent}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          item.label.includes('récurrents') ? 'bg-emerald-500' : 'bg-sky-500'
                        }`}
                        style={{ width: `${Math.min(100, item.sharePercent)}%` }}
                      />
                    </div>
                  </div>
                ))}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500">
                  Engagement sessions : <strong className="text-slate-800 dark:text-slate-200">{analytics.totals.engagedSessions}/{analytics.totals.sessions}</strong> ({analytics.totals.engagementRatePct}%)
                </div>
              </div>
            </div>
          </div>

          {/* Geo Hierarchy (Pays, Région, Ville, Quartier) + Pages & Temps Exact */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-6 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Globe2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Géolocalisation Chirurgicale : Pays, Ville & Quartier
                  </h2>
                </div>
                <span className="text-[11px] text-slate-500 font-mono-tabular">
                  {analytics.geoHierarchy.length} zone(s)
                </span>
              </div>

              {analytics.geoHierarchy.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  Aucune visite géographique enregistrée pour le moment.
                </div>
              ) : (
                <div className="overflow-x-auto max-h-80 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 uppercase">
                        <th className="py-2 pr-3">Pays / Région</th>
                        <th className="py-2 px-2">Ville</th>
                        <th className="py-2 px-2">Quartier / Zone</th>
                        <th className="py-2 px-2 text-right">Visites</th>
                        <th className="py-2 pl-2 text-right">Durée moy.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {analytics.geoHierarchy.map((g, idx) => (
                        <tr key={`${g.countryCode}-${g.city}-${g.district}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-950/40">
                          <td className="py-2 pr-3">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {g.countryName} ({g.countryCode})
                            </div>
                            <div className="text-[11px] text-slate-500">{g.region}</div>
                          </td>
                          <td className="py-2 px-2 text-slate-800 dark:text-slate-200">{g.city}</td>
                          <td className="py-2 px-2 text-slate-600 dark:text-slate-400">{g.district}</td>
                          <td className="py-2 px-2 text-right font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                            {g.visits}
                          </td>
                          <td className="py-2 pl-2 text-right font-mono-tabular text-emerald-700 dark:text-emerald-400">
                            {formatDuration(g.avgDurationSec)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="lg:col-span-6 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Pages Consultées & Temps Exact Passé par Page
                  </h2>
                </div>
                <span className="text-[11px] text-slate-500 font-mono-tabular">
                  {analytics.pagesBreakdown.length} URL(s)
                </span>
              </div>

              {analytics.pagesBreakdown.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  Aucune page consultée enregistrée sur la période.
                </div>
              ) : (
                <div className="overflow-x-auto max-h-80 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 uppercase">
                        <th className="py-2 pr-3">Page</th>
                        <th className="py-2 px-2 text-right">Vues</th>
                        <th className="py-2 px-2 text-right">Temps moy.</th>
                        <th className="py-2 px-2 text-right">Scroll</th>
                        <th className="py-2 px-2 text-right">Sorties</th>
                        <th className="py-2 pl-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {analytics.pagesBreakdown.map((pg) => (
                        <tr key={pg.path} className="hover:bg-slate-50 dark:hover:bg-slate-950/40">
                          <td className="py-2 pr-3 font-mono text-slate-900 dark:text-slate-100 truncate max-w-[170px]" title={pg.path}>
                            {pg.path}
                          </td>
                          <td className="py-2 px-2 text-right font-mono-tabular font-semibold">{pg.pageviews}</td>
                          <td className="py-2 px-2 text-right font-mono-tabular text-sky-700 dark:text-sky-400 font-semibold">
                            {formatDuration(pg.avgDurationSec)}
                          </td>
                          <td className="py-2 px-2 text-right font-mono-tabular text-slate-600 dark:text-slate-400">
                            {pg.avgScrollDepth}%
                          </td>
                          <td className="py-2 px-2 text-right font-mono-tabular text-amber-700 dark:text-amber-400">
                            {pg.exitRatePct}%
                          </td>
                          <td className="py-2 pl-2 text-right font-mono-tabular text-emerald-700 dark:text-emerald-400">
                            {pg.actions}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          {/* Tech, Connection, Actions, Targets & Ages */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* Actions Trackées */}
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                <MousePointerClick className="w-4 h-4 text-sky-600" />
                Actions Réelles Trackées
              </div>
              {analytics.actionsBreakdown.length === 0 ? (
                <div className="text-xs text-slate-500">Aucune action cliquée enregistrée pour l’instant.</div>
              ) : (
                <div className="space-y-2 text-xs">
                  {analytics.actionsBreakdown.slice(0, 8).map((a) => (
                    <div key={`${a.eventType}-${a.actionLabel}`} className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="truncate text-slate-800 dark:text-slate-200" title={a.actionLabel}>
                        {a.actionLabel}
                      </span>
                      <span className="font-mono-tabular font-semibold text-sky-700 dark:text-sky-400 shrink-0">
                        {a.count}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Navigateurs, OS & Appareils */}
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Navigateurs, OS & Appareils
              </div>
              <div className="space-y-3 text-xs">
                <div>
                  <div className="text-[11px] font-semibold text-slate-500 mb-1">Navigateurs</div>
                  {analytics.browsers.length === 0 ? (
                    <span className="text-slate-400">—</span>
                  ) : (
                    analytics.browsers.slice(0, 4).map((b) => (
                      <div key={b.label} className="flex justify-between py-0.5">
                        <span>{b.label}</span>
                        <span className="font-mono-tabular font-semibold">{b.count} ({b.sharePercent}%)</span>
                      </div>
                    ))
                  )}
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="text-[11px] font-semibold text-slate-500 mb-1">Systèmes & Appareils</div>
                  {analytics.operatingSystems.slice(0, 4).map((o) => (
                    <div key={o.label} className="flex justify-between py-0.5">
                      <span>{o.label}</span>
                      <span className="font-mono-tabular font-semibold">{o.count} ({o.sharePercent}%)</span>
                    </div>
                  ))}
                  {analytics.devices.slice(0, 3).map((d) => (
                    <div key={d.label} className="flex justify-between py-0.5 text-slate-500">
                      <span className="capitalize">Support : {d.label}</span>
                      <span className="font-mono-tabular">{d.sharePercent}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Connexions & Latence */}
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                <Wifi className="w-4 h-4 text-emerald-600" />
                Connexion, Débit & Latence RTT
              </div>
              {analytics.connections.length === 0 ? (
                <div className="text-xs text-slate-500">En attente de mesures réseau réelles.</div>
              ) : (
                <div className="space-y-2 text-xs">
                  {analytics.connections.map((cn) => (
                    <div key={cn.label} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-0.5">
                      <div className="flex justify-between font-semibold text-slate-900 dark:text-slate-100">
                        <span className="uppercase">{cn.label}</span>
                        <span className="font-mono-tabular">{cn.count} visites</span>
                      </div>
                      <div className="text-[11px] font-mono-tabular text-slate-500">
                        Débit : {cn.avgDownlinkMbps !== null ? `${cn.avgDownlinkMbps} Mbps` : 'N/D'} · RTT : {cn.avgRttMs !== null ? `${cn.avgRttMs}ms` : 'N/D'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Cibles, Sources & Âges réels */}
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Cibles, Sources & Âges (Réels)
              </div>
              <div className="space-y-3 text-xs">
                <div>
                  <div className="text-[11px] font-semibold text-slate-500 mb-1">Cibles qualifiées</div>
                  {analytics.targets.slice(0, 4).map((t) => (
                    <div key={t.label} className="flex justify-between py-0.5">
                      <span className="truncate">{t.label}</span>
                      <span className="font-mono-tabular font-semibold">{t.sharePercent}%</span>
                    </div>
                  ))}
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="text-[11px] font-semibold text-slate-500 mb-1">Sources / Référents</div>
                  {analytics.referrers.slice(0, 3).map((r) => (
                    <div key={r.label} className="flex justify-between py-0.5">
                      <span className="truncate">{r.label}</span>
                      <span className="font-mono-tabular font-semibold">{r.count}</span>
                    </div>
                  ))}
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="text-[11px] font-semibold text-slate-500 mb-1">Tranches d’âge (déclarées uniquement)</div>
                  {analytics.ageRanges.slice(0, 4).map((ag) => (
                    <div key={ag.label} className="flex justify-between py-0.5">
                      <span>{ag.label}</span>
                      <span className="font-mono-tabular font-semibold">{ag.count} ({ag.sharePercent}%)</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Surgical Live Log Table */}
          <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  Journal Chirurgical des Visites & Actions Récentes ({analytics.recentVisits.length})
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Chaque ligne correspond à une requête HTTP réelle enregistrée en direct (aucune donnée simulée).
                </p>
              </div>
            </div>

            {analytics.recentVisits.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                Aucune visite enregistrée pour cette période. Naviguez sur le site ou cliquez sur un bouton pour observer la télémétrie en direct.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 uppercase">
                      <th className="py-2 pr-3">Heure</th>
                      <th className="py-2 px-2">Type & Action</th>
                      <th className="py-2 px-2">Page</th>
                      <th className="py-2 px-2">Pays · Ville · Quartier</th>
                      <th className="py-2 px-2">Adresse IP</th>
                      <th className="py-2 px-2">Appareil & Connexion</th>
                      <th className="py-2 px-2 text-right">Durée · Scroll</th>
                      <th className="py-2 pl-2">Cible · Objectif · Âge</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {analytics.recentVisits.map((ev) => (
                      <tr key={ev.id} className="hover:bg-slate-50 dark:hover:bg-slate-950/40">
                        <td className="py-2 pr-3 font-mono-tabular text-slate-500 whitespace-nowrap">
                          {new Date(ev.createdAt).toLocaleTimeString('fr-FR', {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </td>
                        <td className="py-2 px-2 whitespace-nowrap">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {ev.actionLabel || ev.eventType}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">{ev.eventType}</div>
                        </td>
                        <td className="py-2 px-2 font-mono text-slate-800 dark:text-slate-200 max-w-[150px] truncate" title={ev.path}>
                          {ev.path}
                        </td>
                        <td className="py-2 px-2">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {ev.countryName} ({ev.countryCode}) · {ev.city}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {ev.region} · {ev.district}
                          </div>
                        </td>
                        <td className="py-2 px-2 font-mono-tabular text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          <div>{maskIp(ev.ipAddress, revealIps)}</div>
                          {ev.isp && <div className="text-[11px] font-sans text-slate-500">{ev.isp}</div>}
                        </td>
                        <td className="py-2 px-2 whitespace-nowrap">
                          <div className="text-slate-800 dark:text-slate-200">
                            {ev.browser} · {ev.os} ({ev.deviceType})
                          </div>
                          <div className="text-[11px] font-mono-tabular text-slate-500">
                            {ev.connectionType || 'Inconnu'}
                            {ev.downlinkMbps ? ` · ${ev.downlinkMbps}Mbps` : ''}
                            {ev.rttMs ? ` · ${ev.rttMs}ms` : ''}
                            {ev.screenResolution ? ` · ${ev.screenResolution}` : ''}
                            {ev.language ? ` · ${ev.language}` : ''}
                            {ev.currency ? ` · ${ev.currency}` : ''}
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right font-mono-tabular whitespace-nowrap">
                          <div className="font-semibold text-sky-700 dark:text-sky-400">
                            {formatDuration(ev.durationSec)}
                          </div>
                          <div className="text-[11px] text-slate-500">{ev.scrollDepth}% scroll</div>
                        </td>
                        <td className="py-2 pl-2 text-[11px] text-slate-600 dark:text-slate-400">
                          <div>{ev.targetAudience}</div>
                          <div>
                            {ev.goalName ? `Objectif : ${ev.goalName}` : 'Navigation'} · Âge : {ev.ageRange}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB 2: GENUIS SEARCH CONSOLE (100% REAL) ==================== */}
      {activeSubTab === 'search_console' && (
        <div className="space-y-6">
          {/* RUM Core Web Vitals Cards (Strict Google Thresholds) */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              {
                label: 'Échantillons RUM réels',
                value: String(rum.sampleCount),
                hint: 'PerformanceObserver session-window',
                colorClass: 'text-slate-900 dark:text-slate-100',
              },
              {
                label: 'LCP moyen réel',
                value: rum.avgLcpMs !== null ? `${rum.avgLcpMs} ms` : '—',
                hint: 'Vert Google ≤ 2 500 ms',
                colorClass: getGoogleVitalAccent('lcp', rum.avgLcpMs, false),
              },
              {
                label: 'INP moyen réel',
                value: rum.avgInpMs !== null ? `${rum.avgInpMs} ms` : '—',
                hint: 'Vert Google ≤ 200 ms',
                colorClass: getGoogleVitalAccent('inp', rum.avgInpMs, false),
              },
              {
                label: 'CLS réel',
                value: rum.avgClsScore !== null ? String(rum.avgClsScore) : '—',
                hint: 'Vert Google ≤ 0.100',
                colorClass: getGoogleVitalAccent('cls', rum.avgClsScore, false),
              },
              {
                label: 'TTFB moyen réel',
                value: rum.avgTtfbMs !== null ? `${rum.avgTtfbMs} ms` : '—',
                hint: 'Vert Google ≤ 800 ms',
                colorClass: getGoogleVitalAccent('ttfb', rum.avgTtfbMs, false),
              },
            ].map((item) => (
              <div
                key={item.label}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1"
              >
                <div className="text-xs text-slate-500 dark:text-slate-400">{item.label}</div>
                <div className={`font-mono-tabular text-xl font-bold ${item.colorClass}`}>
                  {item.value}
                </div>
                <div className="text-[11px] text-slate-400">{item.hint}</div>
              </div>
            ))}
          </div>

          {/* Google PageSpeed Insights v5 (4 Scores) + Chrome UX Report (CrUX 28j) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-6 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Gauge className="w-4 h-4 text-emerald-600" />
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Google PageSpeed Insights (4 Catégories) & Opportunités
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleRunFullAudit}
                  disabled={busyAction === 'audit'}
                  className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  Actualiser PSI
                </button>
              </div>

              {audit?.pageSpeed ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { label: 'Performance', val: audit.pageSpeed.categories.performance },
                      { label: 'SEO', val: audit.pageSpeed.categories.seo },
                      { label: 'Accessibilité', val: audit.pageSpeed.categories.accessibility },
                      { label: 'Bonnes prat.', val: audit.pageSpeed.categories.bestPractices },
                    ].map((cat) => (
                      <div
                        key={cat.label}
                        className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-center space-y-1"
                      >
                        <div className="text-[11px] text-slate-500">{cat.label}</div>
                        <div className={`font-mono-tabular text-lg font-bold ${getGoogleVitalAccent('score', cat.val, false)}`}>
                          {cat.val !== null ? `${cat.val}/100` : '—'}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Source : <span className="font-mono">{audit.pageSpeed.source}</span> · Stratégie : {audit.pageSpeed.strategy}
                    {audit.pageSpeed.reason ? ` — ${audit.pageSpeed.reason}` : ''}
                  </div>
                  {audit.pageSpeed.opportunities.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Pistes d’accélération détectées par Lighthouse :
                      </div>
                      {audit.pageSpeed.opportunities.slice(0, 4).map((opp) => (
                        <div key={opp.id} className="flex items-center justify-between text-xs py-1">
                          <span className="text-slate-700 dark:text-slate-300 truncate pr-2">{opp.title}</span>
                          <span className="font-mono-tabular text-amber-600 dark:text-amber-400 shrink-0">
                            {opp.savingsMs ? `-${opp.savingsMs}ms` : opp.displayValue || 'À optimiser'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-5 text-center text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  Lancez un audit complet pour récupérer les 4 scores Google PageSpeed Insights (Performance, SEO, Accessibilité, Bonnes pratiques).
                </div>
              )}
            </section>

            <section className="lg:col-span-6 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wifi className="w-4 h-4 text-sky-600" />
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Données Terrain Google (Chrome UX Report · CrUX 28j)
                  </h2>
                </div>
                <span className="text-[11px] font-mono text-slate-500">
                  {audit?.cruxField?.source || 'local_rum_fallback'}
                </span>
              </div>

              {audit?.cruxField ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {[
                      { label: 'LCP p75', val: audit.cruxField.lcpP75Ms !== null ? `${audit.cruxField.lcpP75Ms}ms` : '—', cls: getGoogleVitalAccent('lcp', audit.cruxField.lcpP75Ms, false) },
                      { label: 'INP p75', val: audit.cruxField.inpP75Ms !== null ? `${audit.cruxField.inpP75Ms}ms` : '—', cls: getGoogleVitalAccent('inp', audit.cruxField.inpP75Ms, false) },
                      { label: 'CLS p75', val: audit.cruxField.clsP75 !== null ? String(audit.cruxField.clsP75) : '—', cls: getGoogleVitalAccent('cls', audit.cruxField.clsP75, false) },
                      { label: 'FCP p75', val: audit.cruxField.fcpP75Ms !== null ? `${audit.cruxField.fcpP75Ms}ms` : '—', cls: 'text-slate-800 dark:text-slate-200' },
                      { label: 'TTFB p75', val: audit.cruxField.ttfbP75Ms !== null ? `${audit.cruxField.ttfbP75Ms}ms` : '—', cls: getGoogleVitalAccent('ttfb', audit.cruxField.ttfbP75Ms, false) },
                    ].map((m) => (
                      <div key={m.label} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                        <div className="text-[11px] text-slate-500">{m.label}</div>
                        <div className={`font-mono-tabular text-sm font-bold ${m.cls}`}>{m.val}</div>
                      </div>
                    ))}
                  </div>
                  {audit.cruxField.goodSharePct && (audit.cruxField.goodSharePct.lcp !== null || audit.cruxField.goodSharePct.inp !== null) && (
                    <div className="text-xs text-emerald-700 dark:text-emerald-400 font-mono-tabular">
                      Part d’expériences Vertes Google : LCP {audit.cruxField.goodSharePct.lcp ?? '—'}% · INP {audit.cruxField.goodSharePct.inp ?? '—'}% · CLS {audit.cruxField.goodSharePct.cls ?? '—'}%
                    </div>
                  )}
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {audit.cruxField.reason || `Origine analysée : ${audit.cruxField.originUrl || 'locale'}`}
                  </div>
                </div>
              ) : (
                <div className="p-5 text-center text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  Les données terrain Chrome CrUX (p75 sur 28 jours) apparaissent ici après l’audit dès que le domaine public possède suffisamment de trafic Chrome (sinon le RUM temps réel fait foi).
                </div>
              )}
            </section>
          </div>

          {/* Dynamic Technical Audit Probes & Self-Healing Log */}
          <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Audit Technique Dynamique & Auto-Réparation Continue des Anomalies
                  </h2>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Sondes HTTP automatiques (/ , /robots.txt, /sitemap.xml, /llms.txt, pages locales, balises SSR & RUM) + réparation immédiate sans polluer les statistiques Googlebot.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAutoHealAll}
                disabled={busyAction === 'autoheal'}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0"
              >
                <Wrench className="w-3.5 h-3.5" />
                {busyAction === 'autoheal' ? 'Réparation...' : 'Scanner & Auto-Réparer'}
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7 space-y-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Résultats des sondes live ({audit?.dynamicChecks?.length || 0})
                </div>
                {!audit?.dynamicChecks?.length ? (
                  <div className="p-4 text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                    Cliquez sur « Scanner & Auto-Réparer » pour exécuter les sondes HTTP et techniques en direct.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-xl px-3">
                    {audit.dynamicChecks.map((probe) => (
                      <div key={probe.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                            <span className="truncate">{probe.label}</span>
                            <span className="font-mono text-[10px] text-slate-400">{probe.path}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{probe.detail}</div>
                        </div>
                        <div className="shrink-0 flex items-center gap-2 font-mono-tabular text-[11px]">
                          {probe.ttfbMs !== undefined && <span className="text-slate-400">{probe.ttfbMs}ms</span>}
                          <span
                            className={`px-2 py-0.5 rounded-md font-bold ${
                              probe.status === 'pass'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : probe.status === 'healed'
                                  ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                  : probe.status === 'warn'
                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {probe.status === 'pass'
                              ? 'VERT'
                              : probe.status === 'healed'
                                ? 'AUTO-RÉPARÉ'
                                : probe.status === 'warn'
                                  ? 'ATTENTION'
                                  : 'ERREUR'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 space-y-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-emerald-600" />
                  Journal d’auto-réparation ({(data.autoHealLogs || audit?.autoHealedEvents || []).length})
                </div>
                {(data.autoHealLogs || audit?.autoHealedEvents || []).length === 0 ? (
                  <div className="p-4 text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                    Aucune anomalie n’a nécessité d’auto-réparation récente.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {(data.autoHealLogs || audit?.autoHealedEvents || []).slice(0, 12).map((ev) => (
                      <div
                        key={ev.id}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">{ev.title}</span>
                          <span className="text-[10px] font-mono text-slate-400">
                            {new Date(ev.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400">{ev.actionTaken}</div>
                        {(ev.beforeValue || ev.afterValue) && (
                          <div className="text-[10px] font-mono text-slate-500 truncate">
                            {ev.beforeValue || '—'} → {ev.afterValue || '—'}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Crawlers & AI Bots */}
            <section className="lg:col-span-6 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bot className="w-4 h-4 text-emerald-600" />
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Journal des Robots d’Indexation & Moteurs IA
                  </h2>
                </div>
                <span className="font-mono-tabular text-xs text-slate-500">
                  {gscLocal.crawlers.totalBotHits} hits · {gscLocal.crawlers.avgResponseMs}ms moy. · {gscLocal.crawlers.error4xx5xxCount} err.
                </span>
              </div>

              {gscLocal.crawlers.byBot.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  Aucun robot d’exploration (Googlebot, Bingbot, GPTBot, ClaudeBot...) n’a encore interrogé ce serveur.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {gscLocal.crawlers.byBot.map((b) => (
                    <div
                      key={b.botName}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                    >
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{b.botName}</div>
                      <div className="font-mono-tabular text-xs text-emerald-700 dark:text-emerald-400">
                        {b.hits} passage(s) · {b.avgResponseMs}ms
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto text-xs font-mono">
                {gscLocal.crawlers.recentLogs.map((log) => (
                  <div key={log.id} className="py-2 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-slate-900 dark:text-slate-100 font-semibold">
                        {log.botName} · {log.path}
                      </div>
                      {log.ipAddress && (
                        <div className="text-[11px] text-slate-400">IP : {maskIp(log.ipAddress, revealIps)}</div>
                      )}
                    </div>
                    <span className="shrink-0 font-mono-tabular text-slate-500">
                      HTTP {log.httpStatus} · {log.responseMs}ms ·{' '}
                      {new Date(log.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Right: URL Coverage + SSR Tester + Entry Queries */}
            <section className="lg:col-span-6 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  Couverture des URLs, Erreurs 404 & Test SSR
                </h2>
                <button
                  type="button"
                  onClick={() => handleTestSsr('/')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                >
                  Tester rendu SSR `/` <ExternalLink className="w-3 h-3" />
                </button>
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
                    JSON-LD : {ssrPreviewResult.hasJsonLd ? 'Actif' : 'Non'} · GA4 :{' '}
                    {ssrPreviewResult.hasGa4 ? 'Injecté' : 'Non configuré'} · GSC :{' '}
                    {ssrPreviewResult.hasGsc ? 'Vérifié' : 'Non configuré'}
                  </div>
                </div>
              )}

              <div className="overflow-x-auto max-h-60 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 uppercase">
                      <th className="py-2 pr-2">URL</th>
                      <th className="py-2 px-2">Statut</th>
                      <th className="py-2 px-2 text-right">Vues</th>
                      <th className="py-2 px-2 text-right">Bots</th>
                      <th className="py-2 pl-2 text-right">Vitals RUM (LCP · INP · CLS · TTFB)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {gscLocal.urlCoverage.map((u) => (
                      <tr key={u.path} className="hover:bg-slate-50 dark:hover:bg-slate-950/40">
                        <td className="py-2 pr-2 font-mono text-slate-900 dark:text-slate-100 truncate max-w-[170px]" title={u.path}>
                          {u.path}
                        </td>
                        <td className="py-2 px-2 whitespace-nowrap font-medium">
                          {u.status === 'error_404' ? (
                            <span className="text-rose-600 dark:text-rose-400">Erreur {u.lastHttpStatus}</span>
                          ) : u.status === 'crawled' ? (
                            <span className="text-emerald-700 dark:text-emerald-400">Explorée robot</span>
                          ) : u.status === 'indexed_ready' ? (
                            <span className="text-sky-700 dark:text-sky-400">Visite humaine</span>
                          ) : (
                            <span className="text-slate-400">Dans Sitemap</span>
                          )}
                        </td>
                        <td className="py-2 px-2 text-right font-mono-tabular">{u.humanViews}</td>
                        <td className="py-2 px-2 text-right font-mono-tabular">{u.botHits}</td>
                        <td className="py-2 pl-2 text-right font-mono-tabular text-[11px] text-slate-500 whitespace-nowrap">
                          {u.avgLcpMs || u.avgInpMs !== null || u.avgClsScore !== null || u.avgTtfbMs
                            ? `${u.avgLcpMs ? `${u.avgLcpMs}ms` : '—'} · ${u.avgInpMs !== null ? `${u.avgInpMs}ms` : '—'} · ${u.avgClsScore !== null ? u.avgClsScore : '—'} · ${u.avgTtfbMs ? `${u.avgTtfbMs}ms` : '—'}`
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Requêtes d’entrée captées en direct (utm_term / moteurs)
                </div>
                {gscLocal.entryQueries.length === 0 ? (
                  <div className="text-xs text-slate-500">
                    Aucune requête UTM/moteur captée sur les sessions actuelles.
                  </div>
                ) : (
                  <div className="space-y-1.5 text-xs">
                    {gscLocal.entryQueries.map((q) => (
                      <div key={`${q.query}-${q.source}`} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {q.query} <span className="text-slate-400">({q.source})</span>
                        </span>
                        <span className="font-mono-tabular text-slate-600 dark:text-slate-300">
                          {q.visits} vis. · {formatDuration(q.avgDurationSec)} · {q.conversions} conv.
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: COMPARATOR (GENUIS vs GOOGLE ANALYTICS 4 & SEARCH CONSOLE) ==================== */}
      {activeSubTab === 'comparator' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Genuis Analytics vs GA4 */}
          <section className="lg:col-span-6 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
            <div>
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-600" />
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Comparateur : Genuis Analytics ↔ Google Analytics 4 (GA4)
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {data.settings.seoConfig.ga4MeasurementId
                  ? `Tag GA4 actif (${data.settings.seoConfig.ga4MeasurementId}). Mesurez l’écart réel lié aux bloqueurs de scripts.`
                  : 'Aucun ID GA4 configuré (réglage disponible dans Paramètres > Analytics). Importez un relevé GA4 pour croiser les chiffres.'}
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 uppercase">
                    <th className="py-2 pr-3">Indicateur</th>
                    <th className="py-2 px-3 text-right">Genuis Analytics</th>
                    <th className="py-2 px-3 text-right">Google Analytics 4</th>
                    <th className="py-2 pl-3 text-right">Écart</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-tabular">
                  <tr>
                    <td className="py-2.5 pr-3 font-sans font-medium">Sessions</td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-700 dark:text-emerald-400">
                      {analytics.totals.sessions}
                    </td>
                    <td className="py-2.5 px-3 text-right">{latestGa4 ? latestGa4.sessions : '—'}</td>
                    <td className="py-2.5 pl-3 text-right">
                      {ga4Variance !== null ? `${ga4Variance > 0 ? '+' : ''}${ga4Variance}%` : '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-sans font-medium">Visiteurs / Utilisateurs</td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-700 dark:text-emerald-400">
                      {analytics.totals.uniqueVisitors}
                    </td>
                    <td className="py-2.5 px-3 text-right">{latestGa4 ? latestGa4.users : '—'}</td>
                    <td className="py-2.5 pl-3 text-right">
                      {latestGa4 ? `${analytics.totals.uniqueVisitors - latestGa4.users}` : '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-sans font-medium">Pages vues</td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-700 dark:text-emerald-400">
                      {analytics.totals.pageviews}
                    </td>
                    <td className="py-2.5 px-3 text-right">{latestGa4 ? latestGa4.pageviews : '—'}</td>
                    <td className="py-2.5 pl-3 text-right">
                      {latestGa4 ? `${analytics.totals.pageviews - latestGa4.pageviews}` : '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-sans font-medium">Conversions / Objectifs</td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-700 dark:text-emerald-400">
                      {analytics.totals.conversions}
                    </td>
                    <td className="py-2.5 px-3 text-right">{latestGa4 ? latestGa4.conversions : '—'}</td>
                    <td className="py-2.5 pl-3 text-right">
                      {latestGa4 ? `${analytics.totals.conversions - latestGa4.conversions}` : '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-sans font-medium">Durée moyenne</td>
                    <td className="py-2.5 px-3 text-right font-bold">{formatDuration(analytics.totals.avgDurationSec)}</td>
                    <td className="py-2.5 px-3 text-right">
                      {latestGa4?.avgDurationSec ? formatDuration(latestGa4.avgDurationSec) : '—'}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      {latestGa4?.avgDurationSec
                        ? `${analytics.totals.avgDurationSec - latestGa4.avgDurationSec}s`
                        : '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-sans font-medium">Taux de rebond</td>
                    <td className="py-2.5 px-3 text-right font-bold">{analytics.totals.bounceRatePct}%</td>
                    <td className="py-2.5 px-3 text-right">{latestGa4 ? `${latestGa4.bounceRate}%` : '—'}</td>
                    <td className="py-2.5 pl-3 text-right">
                      {latestGa4 ? `${(analytics.totals.bounceRatePct - latestGa4.bounceRate).toFixed(1)} pts` : '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-sans font-medium">Top Pays</td>
                    <td className="py-2.5 px-3 text-right font-sans font-bold">
                      {analytics.countriesMap[0]
                        ? `${analytics.countriesMap[0].countryName} (${analytics.countriesMap[0].countryCode})`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-sans">
                      {latestGa4?.topCountry || '—'}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-sans">
                      {latestGa4?.topCountry && analytics.countriesMap[0]
                        ? analytics.countriesMap[0].countryName.toLowerCase().includes(latestGa4.topCountry.toLowerCase()) ||
                          analytics.countriesMap[0].countryCode.toLowerCase() === latestGa4.topCountry.toLowerCase()
                          ? 'Aligné'
                          : 'Écart'
                        : '—'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <GenuisComparatorBarChart
              title="Comparaison visuelle : Genuis Analytics vs GA4"
              googleLabel="GA4"
              items={[
                { label: 'Sessions', genuisValue: analytics.totals.sessions, googleValue: latestGa4 ? latestGa4.sessions : null },
                { label: 'Utilisateurs', genuisValue: analytics.totals.uniqueVisitors, googleValue: latestGa4 ? latestGa4.users : null },
                { label: 'Pages vues', genuisValue: analytics.totals.pageviews, googleValue: latestGa4 ? latestGa4.pageviews : null },
                { label: 'Conversions', genuisValue: analytics.totals.conversions, googleValue: latestGa4 ? latestGa4.conversions : null },
              ]}
            />

            <form onSubmit={handleCrossGa4} className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Importer relevé officiel Google Analytics 4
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
                  placeholder="Utilisateurs GA4"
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
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input
                  type="number"
                  min={0}
                  value={ga4Conversions}
                  onChange={(e) => setGa4Conversions(e.target.value)}
                  placeholder="Conversions"
                  className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.1"
                  value={ga4Bounce}
                  onChange={(e) => setGa4Bounce(e.target.value)}
                  placeholder="Rebond %"
                  className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
                <input
                  type="number"
                  min={0}
                  value={ga4AvgDuration}
                  onChange={(e) => setGa4AvgDuration(e.target.value)}
                  placeholder="Durée moy. (s)"
                  className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
                <input
                  type="text"
                  value={ga4TopCountry}
                  onChange={(e) => setGa4TopCountry(e.target.value)}
                  placeholder="Top Pays (ex. BJ)"
                  className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={busyAction === 'ga4'}
                className="w-full px-3 py-2 rounded-lg bg-slate-900 dark:bg-sky-700 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
              >
                Croiser GA4 avec Genuis Analytics
              </button>
            </form>
          </section>

          {/* Right: Genuis Search Console vs Google Search Console */}
          <section className="lg:col-span-6 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
            <div>
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-sky-600" />
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Comparateur : Genuis Search Console ↔ Google Search Console
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {data.settings.seoConfig.gscPropertyUrl
                  ? `Propriété GSC déclarée : ${data.settings.seoConfig.gscPropertyUrl}`
                  : 'Comparez nos logs serveur Googlebot/LCP en direct avec vos clics, impressions et indexation Google Search Console.'}
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 uppercase">
                    <th className="py-2 pr-3">Signal SEO</th>
                    <th className="py-2 px-3 text-right">Genuis Search Console</th>
                    <th className="py-2 pl-3 text-right">Google Search Console</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-tabular">
                  <tr>
                    <td className="py-2.5 pr-3 font-sans font-medium">Pages couvertes / indexées</td>
                    <td className="py-2.5 px-3 text-right font-bold text-sky-700 dark:text-sky-400">
                      {gscLocal.urlCoverage.filter((u) => u.status !== 'error_404').length}
                    </td>
                    <td className="py-2.5 pl-3 text-right">{latestGsc ? latestGsc.indexedPages : '—'}</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-sans font-medium">Passages robots vs Impressions</td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-700 dark:text-emerald-400">
                      {gscLocal.crawlers.totalBotHits} crawls
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      {latestGsc ? `${latestGsc.impressions.toLocaleString('fr-FR')} impr.` : '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-sans font-medium">Visites organiques / UTM vs Clics GSC</td>
                    <td className="py-2.5 px-3 text-right font-bold">
                      {gscLocal.entryQueries.reduce((a, q) => a + q.visits, 0)} vis.
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      {latestGsc ? `${latestGsc.clicks} clics (${latestGsc.ctrPercent}%)` : '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-sans font-medium">Vitesse réelle LCP vs Position moyenne</td>
                    <td className="py-2.5 px-3 text-right">
                      {rum.avgLcpMs ? `${rum.avgLcpMs}ms` : '—'}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      {latestGsc ? `Pos. ${latestGsc.avgPosition}` : '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-sans font-medium">Top requête détectée</td>
                    <td className="py-2.5 px-3 text-right truncate max-w-[140px]">
                      {gscLocal.entryQueries[0]?.query || '—'}
                    </td>
                    <td className="py-2.5 pl-3 text-right truncate max-w-[140px]">
                      {latestGsc?.topQuery || '—'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <GenuisComparatorBarChart
              title="Comparaison visuelle : Genuis Search Console vs GSC"
              googleLabel="Google Search Console"
              items={[
                {
                  label: 'Pages couvertes / indexées',
                  genuisValue: gscLocal.urlCoverage.filter((u) => u.status !== 'error_404').length,
                  googleValue: latestGsc ? latestGsc.indexedPages : null,
                },
                {
                  label: 'Crawls bots vs Impressions',
                  genuisValue: gscLocal.crawlers.totalBotHits,
                  googleValue: latestGsc ? latestGsc.impressions : null,
                },
                {
                  label: 'Visites requêtes vs Clics GSC',
                  genuisValue: gscLocal.entryQueries.reduce((a, q) => a + q.visits, 0),
                  googleValue: latestGsc ? latestGsc.clicks : null,
                },
              ]}
            />

            <form onSubmit={handleCrossGsc} className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Importer relevé Google Search Console
                </span>
                <select
                  value={gscDays}
                  onChange={(e) => setGscDays(Number(e.target.value))}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value={7}>7 jours</option>
                  <option value={28}>28 jours</option>
                  <option value={90}>90 jours</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  min={0}
                  value={gscClicks}
                  onChange={(e) => setGscClicks(e.target.value)}
                  placeholder="Clics GSC"
                  className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
                <input
                  type="number"
                  min={0}
                  value={gscImpressions}
                  onChange={(e) => setGscImpressions(e.target.value)}
                  placeholder="Impressions GSC"
                  className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
                <input
                  type="number"
                  min={0}
                  step="0.1"
                  value={gscCtr}
                  onChange={(e) => setGscCtr(e.target.value)}
                  placeholder="CTR % GSC"
                  className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  min={0}
                  step="0.1"
                  value={gscAvgPos}
                  onChange={(e) => setGscAvgPos(e.target.value)}
                  placeholder="Position moy."
                  className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
                <input
                  type="number"
                  min={0}
                  value={gscIndexedPages}
                  onChange={(e) => setGscIndexedPages(e.target.value)}
                  placeholder="Pages indexées"
                  className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
                <button
                  type="submit"
                  disabled={busyAction === 'gsc'}
                  className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
                >
                  Croiser GSC
                </button>
              </div>
              <input
                type="text"
                value={gscTopQuery}
                onChange={(e) => setGscTopQuery(e.target.value)}
                placeholder="Principale requête Google Search Console (optionnel)"
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </form>
          </section>
        </div>
      )}

      {/* ==================== TAB 4: WAR ROOM, DECISIONS & KEYWORD RADAR ==================== */}
      {activeSubTab === 'war_room' && (
        <div className="space-y-6">
          {/* 8 Status Cards with Edit shortcuts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {data.liveWarRoom.checks.map((chk) => (
              <div
                key={chk.id}
                className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">{chk.label}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular mt-0.5">{chk.detail}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenSettingsTab(chk.settingsTab)}
                    className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    Éditer
                  </button>
                  {chk.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-amber-500" />
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Strategic Decisions */}
          <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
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

          {/* GOOGLE TRENDS LIVE RADAR */}
          <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    Radar Google Trends Temps Réel · Tendances Domaine & Pays
                  </h2>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Flux Google Trends officiel (RSS temps réel + signaux en hausse Google Suggest) filtrés pour nos 199+ métiers IA, avec conversion en 1 clic vers Page locale, FAQ JSON-LD ou Meta SEO.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  value={trendsCountry}
                  onChange={(e) => setTrendsCountry(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => handleFetchTrends(true)}
                  disabled={busyAction === 'trends'}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'trends' ? 'animate-spin' : ''}`} />
                  {busyAction === 'trends' ? 'Synchronisation...' : 'Actualiser Google Trends'}
                </button>
              </div>
            </div>

            {!trendsReport ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                <div>Cliquez sur « Actualiser Google Trends » pour analyser les requêtes montantes réelles dans le pays cible.</div>
                {data.autoHealLogs && data.autoHealLogs.length > 0 && (
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                    Dernière auto-réparation technique : {data.autoHealLogs[0].title} ({data.autoHealLogs[0].actionTaken})
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>
                    Sources : {trendsReport.sourcesUsed.join(' + ') || 'Google Trends RSS'} · Pays : {trendsReport.countryCode}
                  </span>
                  <span>
                    Mis à jour : {new Date(trendsReport.fetchedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                {trendsReport.warnings.length > 0 && (
                  <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{trendsReport.warnings.join(' · ')}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-7 space-y-2.5">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Tendances pertinentes pour nos domaines ({trendsReport.domainItems.length})
                    </div>
                    {trendsReport.domainItems.map((item) => (
                      <div
                        key={item.id}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                            <span>{item.title}</span>
                            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-mono">
                              {item.velocityBadge} · {item.relevanceScore}/100
                            </span>
                            {item.alreadyCovered && (
                              <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10px]">
                                Déjà couvert
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {item.sectorMatch} · {item.suggestedAngle}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busyAction === `trend-${item.id}`}
                            onClick={() => handlePromoteTrend(item, 'local_page')}
                            className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                          >
                            Page locale
                          </button>
                          <button
                            type="button"
                            disabled={busyAction === `trend-${item.id}`}
                            onClick={() => handlePromoteTrend(item, 'faq_seo')}
                            className="px-2.5 py-1 rounded-md bg-slate-900 dark:bg-sky-700 text-white text-[11px] font-semibold"
                          >
                            FAQ SEO
                          </button>
                          <button
                            type="button"
                            disabled={busyAction === `trend-${item.id}`}
                            onClick={() => handlePromoteTrend(item, 'meta_seo')}
                            className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium"
                          >
                            Meta
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="lg:col-span-5 space-y-2.5">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Buzz national Google Trends ({trendsReport.countryRisingItems.length})
                    </div>
                    {trendsReport.countryRisingItems.length === 0 ? (
                      <div className="p-4 text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                        Aucune tendance nationale brute retournée par le flux RSS pour ce pays à cet instant.
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-80 overflow-y-auto">
                        {trendsReport.countryRisingItems.map((item) => (
                          <div
                            key={item.id}
                            className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {item.title}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {item.approxTraffic ? `Volume : ${item.approxTraffic} · ` : ''}
                                {item.relatedArticleTitle || item.sectorMatch}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={busyAction === `trend-${item.id}`}
                              onClick={() => handlePromoteTrend(item, 'faq_seo')}
                              className="shrink-0 px-2 py-1 rounded border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 text-[11px] font-semibold"
                            >
                              + FAQ
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* KEYWORD RADAR */}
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

          {/* COMPETITOR SPY */}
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

          {/* Local Pages Quick Openers */}
          <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Pages locales & secteurs actives (Sitemap XML)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {data.localPages.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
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
          </section>
        </div>
      )}
    </div>
  );
};
