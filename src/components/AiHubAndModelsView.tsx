import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Box,
  CheckCircle2,
  ChevronRight,
  Coins,
  Cpu,
  ExternalLink,
  Film,
  Flame,
  HelpCircle,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Lightbulb,
  Loader2,
  Mic,
  Music,
  Play,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Zap,
} from 'lucide-react';
import type {
  AdminAiModelSpec,
  AiModelPriorityTier,
  AiModelsCatalogStatsPayload,
  AiRoleDomain,
  ByomProvider,
  ByomProviderConfig,
  DirectAiProvider,
  SupportedLanguage,
  UiMode,
  CreditWallet,
} from '../shared/types';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import {
  formatDualCreditsAndCurrency,
  formatMicroCurrencyAmount,
  type SupportedCurrency,
} from '../lib/localeCurrency';
import {
  PRIORITY_TIER_LABELS,
  ROLE_DOMAIN_LABELS,
  computeModelMissionEconomics,
} from '../shared/aiModelsCatalog';
import {
  MEDIA_DOMAIN_META,
  MEDIA_TIER_LABELS,
  estimateMediaJobCost,
  type MediaAiDomain,
  type MediaAiModelSpec,
  type MediaQualityTier,
} from '../shared/mediaAiCatalog';
import { AiModelVisualCharts } from './AiModelVisualCharts';
import { AdminAiCatalogPanel } from './AdminAiCatalogPanel';

export interface AiHubAndModelsViewProps {
  uiMode: UiMode;
  organizationId: string;
  isPlatformAdmin?: boolean;
  hideAdminTab?: boolean;
  currency?: SupportedCurrency;
  language?: SupportedLanguage;
  wallet?: CreditWallet | null;
  onRefreshWorkspace?: () => Promise<void>;
  onOpenMediaStudio?: () => void;
}

export const AiHubAndModelsView: React.FC<AiHubAndModelsViewProps> = ({
  uiMode,
  organizationId,
  isPlatformAdmin = false,
  hideAdminTab = false,
  currency = 'EUR',
  language = 'fr',
  wallet,
  onRefreshWorkspace,
  onOpenMediaStudio,
}) => {
  const [activeTab, setActiveTab] = useState<'catalog' | 'media' | 'byom' | 'stats' | 'admin'>('catalog');

  // Catalog state
  const [models, setModels] = useState<AdminAiModelSpec[]>([]);
  const [readyProviders, setReadyProviders] = useState<DirectAiProvider[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDomainFilter, setSelectedDomainFilter] = useState<string>('all');
  const [selectedTierFilter, setSelectedTierFilter] = useState<string>('all');

  // Media AI Catalog state (user-safe display only)
  const [mediaModels, setMediaModels] = useState<MediaAiModelSpec[]>([]);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaSearch, setMediaSearch] = useState('');
  const [mediaDomainFilter, setMediaDomainFilter] = useState<MediaAiDomain | 'all'>('all');
  const [mediaTierFilter, setMediaTierFilter] = useState<MediaQualityTier | 'all'>('all');

  // BYOM state
  const [byomConfigs, setByomConfigs] = useState<ByomProviderConfig[]>([]);
  const [byomProvider, setByomProvider] = useState<ByomProvider>('deepseek');
  const [byomLabel, setByomLabel] = useState('');
  const [byomModelName, setByomModelName] = useState('deepseek-chat');
  const [byomEndpointUrl, setByomEndpointUrl] = useState('');
  const [byomApiKey, setByomApiKey] = useState('');
  const [byomIsDefault, setByomIsDefault] = useState(false);
  const [byomBusy, setByomBusy] = useState(false);

  // Stats state
  const [statsData, setStatsData] = useState<AiModelsCatalogStatsPayload | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);

  // Test prompt modal state
  const [testModalModel, setTestModalModel] = useState<AdminAiModelSpec | null>(null);
  const [testPrompt, setTestPrompt] = useState('Analyse les règles de gestion d’équipe et propose 3 actions prioritaires pour cette semaine.');
  const [testResult, setTestResult] = useState<{
    text: string;
    latencyMs: number;
    tokensInput: number;
    tokensOutput: number;
    provider: string;
    modelDisplayName: string;
  } | null>(null);
  const [testBusy, setTestBusy] = useState(false);

  // Notifications
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 1. Load Catalog & BYOM
  async function loadCatalog() {
    setCatalogLoading(true);
    try {
      const res = await apiFetch<{
        models: AdminAiModelSpec[];
        byomConfigs: ByomProviderConfig[];
        readyProviders: DirectAiProvider[];
      }>(`/api/ai-models/catalog?organizationId=${encodeURIComponent(organizationId)}`);
      setModels(res.models || []);
      setByomConfigs(res.byomConfigs || []);
      setReadyProviders(res.readyProviders || []);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors du chargement du catalogue des modèles IA.');
    } finally {
      setCatalogLoading(false);
    }
  }

  // 2. Load Stats
  async function loadStats() {
    setStatsLoading(true);
    try {
      const res = await apiFetch<AiModelsCatalogStatsPayload>(
        `/api/ai-models/stats?organizationId=${encodeURIComponent(organizationId)}`,
      );
      setStatsData(res);
    } catch {
      // non blocking
    } finally {
      setStatsLoading(false);
    }
  }

  // 2b. Load Media AI Catalog (images, video, avatar, 3D, music, voice/editing)
  async function loadMediaCatalog() {
    setMediaLoading(true);
    try {
      const res = await apiFetch<{
        models: MediaAiModelSpec[];
      }>(`/api/media-studio/catalog?organizationId=${encodeURIComponent(organizationId)}`);
      setMediaModels((res.models || []).filter((m) => m.isEnabled !== false));
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      // non-blocking for users visiting text catalog
    } finally {
      setMediaLoading(false);
    }
  }

  useEffect(() => {
    loadCatalog();
    loadMediaCatalog();
    loadStats();
  }, [organizationId]);

  // Handle BYOM Provider Selection
  function handleByomProviderChange(next: ByomProvider) {
    setByomProvider(next);
    if (next === 'deepseek') setByomModelName('deepseek-chat');
    else if (next === 'mistral') setByomModelName('codestral-latest');
    else if (next === 'qwen') setByomModelName('qwen-2.5-coder-32b-instruct');
    else if (next === 'openai') setByomModelName('gpt-4.1-mini');
    else if (next === 'anthropic') setByomModelName('claude-3-5-haiku-latest');
    else if (next === 'cohere') setByomModelName('command-r-plus');
    else setByomModelName('llama3.1:8b');
  }

  // Save BYOM
  async function handleSaveByom(e: React.FormEvent) {
    e.preventDefault();
    if (!byomLabel.trim() || !byomModelName.trim()) return;
    setByomBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/phase711/byom', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          provider: byomProvider,
          label: byomLabel.trim(),
          modelName: byomModelName.trim(),
          endpointUrl: byomEndpointUrl.trim() || undefined,
          apiKey: byomApiKey.trim() || undefined,
          isDefault: byomIsDefault,
        }),
      });
      setByomLabel('');
      setByomApiKey('');
      setNotice('Modèle externe chiffré et enregistré avec succès dans le coffre.');
      await loadCatalog();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de l’enregistrement du modèle externe.');
    } finally {
      setByomBusy(false);
    }
  }

  // Test BYOM
  async function handleTestByom(id: string) {
    setByomBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; details: string }>(
        `/api/phase711/byom/${id}/test`,
        {
          method: 'POST',
          body: JSON.stringify({ organizationId }),
        },
      );
      if (res.ok) setNotice(res.details);
      else setError(res.details);
      await loadCatalog();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Test du connecteur externe échoué.');
    } finally {
      setByomBusy(false);
    }
  }

  // Run Live Prompt Test on Catalog Model
  async function handleExecuteTestPrompt(e: React.FormEvent) {
    e.preventDefault();
    if (!testModalModel || !testPrompt.trim()) return;
    setTestBusy(true);
    setTestResult(null);
    setError(null);
    try {
      const res = await apiFetch<{
        text: string;
        latencyMs: number;
        tokensInput: number;
        tokensOutput: number;
        provider: string;
        modelDisplayName: string;
      }>('/api/ai-models/test-prompt', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          modelId: testModalModel.modelId,
          prompt: testPrompt.trim(),
        }),
      });
      setTestResult(res);
      // Reload stats after test
      loadStats();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Échec du test en direct sur ce modèle.');
    } finally {
      setTestBusy(false);
    }
  }

  // Filtered models
  const filteredModels = useMemo(() => {
    return models.filter((m) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = m.displayName.toLowerCase().includes(q);
        const matchesId = m.modelId.toLowerCase().includes(q);
        const matchesProvider = m.providerLabel.toLowerCase().includes(q);
        const matchesStrengths = m.strengthsSummary.toLowerCase().includes(q);
        if (!matchesName && !matchesId && !matchesProvider && !matchesStrengths) return false;
      }
      if (selectedTierFilter !== 'all' && m.priorityTier !== selectedTierFilter) {
        return false;
      }
      if (selectedDomainFilter !== 'all') {
        const domainScore = m.reliabilityByDomain?.[selectedDomainFilter as AiRoleDomain] ?? 0;
        if (domainScore < 90) return false;
      }
      return true;
    });
  }, [models, searchQuery, selectedDomainFilter, selectedTierFilter]);

  const filteredMediaModels = useMemo(() => {
    return mediaModels.filter((m) => {
      if (mediaSearch.trim()) {
        const q = mediaSearch.toLowerCase();
        const hitName = m.displayName.toLowerCase().includes(q);
        const hitDesc = m.bestForSummary.toLowerCase().includes(q);
        const hitRole = m.recommendedRoles.some((r) => r.toLowerCase().includes(q));
        const hitStrength = m.strengths.some((s) => s.toLowerCase().includes(q));
        if (!hitName && !hitDesc && !hitRole && !hitStrength) return false;
      }
      if (mediaDomainFilter !== 'all' && m.domain !== mediaDomainFilter) return false;
      if (mediaTierFilter !== 'all' && m.tier !== mediaTierFilter) return false;
      return true;
    });
  }, [mediaModels, mediaSearch, mediaDomainFilter, mediaTierFilter]);

  function getMediaDomainIcon(domain: MediaAiDomain) {
    switch (domain) {
      case 'image':
        return ImageIcon;
      case 'video':
        return Film;
      case 'avatar_lipsync':
        return UserCheck;
      case 'model_3d':
        return Box;
      case 'music':
        return Music;
      case 'voice_edit':
        return Mic;
      default:
        return Sparkles;
    }
  }

  return (
    <div className="space-y-6 studio-enter">
      {/* 1. Page Header */}
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-sky-700 dark:bg-sky-500 text-white flex items-center justify-center shrink-0">
                <Cpu className="w-4 h-4" />
              </div>
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                {uiMode === 'simple'
                  ? 'Moteurs & Modèles IA'
                  : 'Moteurs, Modèles IA & Fournisseurs Directs'}
              </h1>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
              Choisissez parmi nos modèles 1re main intégrés ultra-économiques et puissants (DeepSeek, Gemini Flash-Lite, Mistral Codestral, Qwen Coder, Claude, GPT), apportez vos propres clés externes sans consommer de crédit plateforme, et suivez les métriques en temps réel.
            </p>
          </div>

          {/* Quick Platform Status Pill */}
          <div className="flex items-center gap-2 self-start md:self-center shrink-0 text-xs px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
            <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {models.length + mediaModels.length} modèles au catalogue
              </span>
              <div className="text-[11px] text-slate-500">
                Texte, Images HD, Vidéos, 3D & Audio
              </div>
            </div>
          </div>
        </div>

        {/* 2. Unified Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 mt-6">
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
              activeTab === 'catalog'
                ? 'bg-sky-700 text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Modèles Texte & Agents ({models.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('media');
              if (mediaModels.length === 0) void loadMediaCatalog();
            }}
            className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
              activeTab === 'media'
                ? 'bg-sky-700 text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Images, Vidéos, 3D & Audio ({mediaModels.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('byom')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
              activeTab === 'byom'
                ? 'bg-sky-700 text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Apporter ma clé · Modèles Externes ({byomConfigs.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('stats');
              loadStats();
            }}
            className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
              activeTab === 'stats'
                ? 'bg-sky-700 text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Statistiques & Graphismes par Modèle</span>
          </button>

          {isPlatformAdmin && !hideAdminTab && (
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
                activeTab === 'admin'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40 border border-amber-300 dark:border-amber-800/60'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Console Fournisseurs Directs & Trésorerie (Admin)</span>
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-emerald-600 hover:underline">
            Fermer
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs font-medium text-red-800 dark:text-red-300 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-red-600 hover:underline">
            Fermer
          </button>
        </div>
      )}

      {/* ========================================================
          TAB 1: CATALOGUE OFFICIEL DES MODÈLES (POUR TOUS)
         ======================================================== */}
      {activeTab === 'catalog' && (
        <div className="space-y-6">
          {/* Filters & Search Toolbar */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex-1 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher par nom (DeepSeek, Codestral...), fournisseur ou compétence..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedTierFilter}
                onChange={(e) => setSelectedTierFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium"
              >
                <option value="all">Toutes gammes de prix</option>
                <option value="best_value_power">Ultra-Économique & Puissant</option>
                <option value="affordable_elite">Élite Accessible</option>
                <option value="premium_frontier">Frontier Haut de Gamme</option>
              </select>

              <select
                value={selectedDomainFilter}
                onChange={(e) => setSelectedDomainFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium"
              >
                <option value="all">Tous les secteurs métiers</option>
                <option value="coding">Code, Dev & Architecture</option>
                <option value="finance_tax">Finance, Comptabilité & Fiscalité</option>
                <option value="legal">Droit & Juridique</option>
                <option value="pedagogy">Pédagogie & Répétiteur</option>
                <option value="marketing_social">Marketing & SEO</option>
                <option value="creative_media">Studio Créatif & Tournage</option>
                <option value="support_ops">Support Client & Opérations</option>
              </select>
            </div>
          </div>

          {/* Pricing Model Explainer Banner */}
          <div className="p-4 rounded-xl bg-gradient-to-r from-sky-50 via-indigo-50/50 to-emerald-50 dark:from-sky-950/30 dark:via-indigo-950/20 dark:to-emerald-950/30 border border-sky-200/80 dark:border-sky-800/50 text-xs space-y-1.5">
            <div className="font-semibold text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
              <Coins className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              Politique Tarifaire Ultra-Compétitive & Tarification Directe Fournisseur
            </div>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Nous sélectionnons directement les API sources sans intermédiaires onéreux. Les modèles sont classés par priorité économique croissante. Le montant en devise locale (FCFA, EUR, USD) et en crédits est affiché en toute transparence pour chaque mission et estimé pour un usage mensuel régulier.
            </p>
          </div>

          {/* Catalog Cards Grid */}
          {catalogLoading ? (
            <div className="p-12 text-center text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin mx-auto text-sky-600" />
              <p className="mt-2 text-xs">Chargement du catalogue...</p>
            </div>
          ) : filteredModels.length === 0 ? (
            <div className="p-10 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Aucun modèle ne correspond à vos filtres.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedTierFilter('all');
                  setSelectedDomainFilter('all');
                }}
                className="mt-3 text-xs text-sky-600 font-semibold hover:underline"
              >
                Réinitialiser les filtres
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredModels.map((m) => {
                const eco = computeModelMissionEconomics(m, 40);
                const isReady = readyProviders.includes(m.provider);
                return (
                  <div
                    key={m.id}
                    className={`rounded-xl border transition-all flex flex-col justify-between ${
                      m.isDefaultPlatform
                        ? 'border-sky-300 dark:border-sky-700 bg-white dark:bg-slate-900 shadow-sm ring-1 ring-sky-200 dark:ring-sky-800'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="p-5 space-y-4">
                      {/* Top Badges */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold font-mono-tabular px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            #{m.priorityRank}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                              m.priorityTier === 'best_value_power'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                : m.priorityTier === 'affordable_elite'
                                ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200 dark:border-sky-800'
                                : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
                            }`}
                          >
                            {PRIORITY_TIER_LABELS[m.priorityTier]}
                          </span>
                          {m.isDefaultPlatform && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-sky-700 text-white">
                              Recommandé Plateforme
                            </span>
                          )}
                        </div>

                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                            isReady
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {isReady ? 'Connecté Direct' : 'Catalogue Officiel'}
                        </span>
                      </div>

                      {/* Title & Model ID */}
                      <div>
                        <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                          {m.displayName}
                        </h3>
                        <div className="text-xs text-slate-500 font-mono-tabular flex items-center gap-2 mt-0.5">
                          <span>{m.modelId}</span>
                          <span>·</span>
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {m.providerLabel}
                          </span>
                        </div>
                      </div>

                      {/* Pricing Highlight Pill */}
                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80 space-y-1">
                        <div className="text-[11px] text-slate-500 flex items-center justify-between">
                          <span>Coût par mission :</span>
                          <span className="font-mono-tabular font-bold text-slate-900 dark:text-slate-100 text-xs">
                            {formatDualCreditsAndCurrency(eco.creditsPerMission, eco.clientPricePerMissionEur, currency, language)}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 flex items-center justify-between">
                          <span>Estimation mensuelle (40 missions) :</span>
                          <span className="font-mono-tabular font-medium text-slate-700 dark:text-slate-300">
                            {formatDualCreditsAndCurrency(eco.monthlyCredits, eco.monthlyClientPriceEur, currency, language)}
                          </span>
                        </div>
                      </div>

                      {/* Strengths Summary */}
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {m.strengthsSummary}
                      </p>

                      {/* Domain Reliability Mini Badges */}
                      <div className="space-y-1.5 pt-1">
                        <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Fiabilité & Compétences Métiers :
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                          {Object.entries(m.reliabilityByDomain).slice(0, 4).map(([domain, score]) => (
                            <div
                              key={domain}
                              className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800/80 flex items-center justify-between font-mono-tabular"
                            >
                              <span className="text-slate-600 dark:text-slate-400 truncate max-w-[90px]">
                                {ROLE_DOMAIN_LABELS[domain as AiRoleDomain] || domain}
                              </span>
                              <span
                                className={`font-bold ${
                                  score >= 95
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-sky-600 dark:text-sky-400'
                                }`}
                              >
                                {score}%
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Bottom Action Card Footer */}
                    <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTestModalModel(m);
                          setTestResult(null);
                        }}
                        className="flex-1 py-2 px-3 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Tester ce modèle
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('stats');
                          loadStats();
                        }}
                        title="Voir les graphismes et statistiques de ce modèle"
                        className="py-2 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5"
                      >
                        <BarChart3 className="w-3.5 h-3.5 text-sky-600" />
                        Stats
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================
          TAB 1B: IMAGES, VIDÉOS, 3D & AUDIO (STUDIO MÉDIA IA)
         ======================================================== */}
      {activeTab === 'media' && (
        <div className="space-y-6">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col gap-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex-1 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={mediaSearch}
                  onChange={(e) => setMediaSearch(e.target.value)}
                  placeholder="Rechercher un modèle média (Flux, Kling, Veo, Trellis, Blender, chanson, monteur...)"
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={mediaTierFilter}
                  onChange={(e) => setMediaTierFilter(e.target.value as MediaQualityTier | 'all')}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium"
                >
                  <option value="all">Toutes gammes</option>
                  <option value="eco">Éco</option>
                  <option value="pro">Pro</option>
                  <option value="premium">Premium</option>
                </select>

                {onOpenMediaStudio && (
                  <button
                    type="button"
                    onClick={onOpenMediaStudio}
                    className="px-3.5 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <span>Ouvrir le Studio Média IA</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMediaDomainFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  mediaDomainFilter === 'all'
                    ? 'bg-sky-700 text-white border-sky-700'
                    : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100'
                }`}
              >
                Tout ({mediaModels.length})
              </button>
              {(['image', 'video', 'avatar_lipsync', 'model_3d', 'music', 'voice_edit'] as MediaAiDomain[]).map(
                (domain) => {
                  const Icon = getMediaDomainIcon(domain);
                  const count = mediaModels.filter((m) => m.domain === domain).length;
                  return (
                    <button
                      key={domain}
                      type="button"
                      onClick={() => setMediaDomainFilter(domain)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors ${
                        mediaDomainFilter === domain
                          ? 'bg-sky-700 text-white border-sky-700'
                          : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {MEDIA_DOMAIN_META[domain].shortLabel} ({count})
                    </button>
                  );
                },
              )}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/60 text-xs text-sky-900 dark:text-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>
              Le coût exact s’affiche toujours avant génération. Aucun crédit n’est prélevé si un service est indisponible, et toute erreur est remboursée automatiquement à 100 %.
            </span>
          </div>

          {mediaLoading ? (
            <div className="py-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              Chargement des modèles médias...
            </div>
          ) : filteredMediaModels.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
              Aucun modèle média ne correspond à votre filtre.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredMediaModels.map((m) => {
                const Icon = getMediaDomainIcon(m.domain);
                const quote = estimateMediaJobCost(m, m.defaultUnits);
                const isFree = m.provider === 'local_script' || quote.creditsRequired === 0;
                const unitLabel = MEDIA_DOMAIN_META[m.domain]?.unitLabel || m.unit;

                return (
                  <div
                    key={m.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between overflow-hidden"
                  >
                    <div className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-sky-700 dark:text-sky-400 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 leading-tight">
                              {m.displayName}
                            </h3>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {MEDIA_DOMAIN_META[m.domain].shortLabel} · .{m.outputFormat.toUpperCase()} · {m.latencyHint}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded shrink-0 ${
                            m.tier === 'premium'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              : m.tier === 'pro'
                                ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          }`}
                        >
                          {MEDIA_TIER_LABELS[m.tier]}
                        </span>
                      </div>

                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500">
                          {isFree ? 'Export local PC' : `Tarif (${quote.units} ${unitLabel})`}
                        </span>
                        <span
                          className={`font-mono-tabular text-xs font-bold ${
                            isFree
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-sky-700 dark:text-sky-400'
                          }`}
                        >
                          {isFree
                            ? 'Gratuit · 0 cr.'
                            : formatDualCreditsAndCurrency(
                                quote.creditsRequired,
                                quote.clientPriceEur,
                                currency,
                              )}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {m.bestForSummary}
                      </p>

                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Points forts :
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {m.strengths.map((s) => (
                            <span
                              key={s}
                              className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300"
                            >
                              {s}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="text-[11px] text-slate-500">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          Postes recommandés :
                        </span>{' '}
                        {m.recommendedRoles.join(', ')}
                      </div>

                      {m.requiresConsent && (
                        <div className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg px-2.5 py-1.5">
                          Confirmation de consentement image/voix requise avant lancement.
                        </div>
                      )}
                    </div>

                    <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40">
                      {onOpenMediaStudio ? (
                        <button
                          type="button"
                          onClick={onOpenMediaStudio}
                          className="w-full py-2 px-3 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <span>Utiliser dans Studio Média IA</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <div className="text-[11px] text-center text-slate-500 font-medium">
                          Disponible dans Studios Créatifs → Studio Média IA
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================
          TAB 2: APPORTER MA CLÉ · BYOM (MODÈLES EXTERNES)
         ======================================================== */}
      {activeTab === 'byom' && (
        <div className="space-y-6">
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-1">
            <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Usage Sans Crédit Plateforme · Chiffrement Coffre-Fort Côté Serveur
            </div>
            <p>
              Connectez vos clés privées DeepSeek, Mistral, Qwen, OpenAI, Anthropic, Cohere ou vos serveurs Ollama. Toutes vos clés sont stockées chiffrées côté serveur avec AES-256-GCM. Lorsque vous utilisez vos clés, aucun crédit plateforme n'est décompté.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleSaveByom}
              className="lg:col-span-5 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
            >
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-sky-700 dark:text-sky-400" />
                <h2 className="text-sm font-semibold">Ajouter un fournisseur externe</h2>
              </div>

              <select
                value={byomProvider}
                onChange={(e) => handleByomProviderChange(e.target.value as ByomProvider)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium"
              >
                <option value="deepseek">DeepSeek (API directe économique)</option>
                <option value="mistral">Mistral AI / Codestral</option>
                <option value="qwen">Alibaba Qwen (Model Studio)</option>
                <option value="openai">OpenAI (API officielle)</option>
                <option value="cohere">Cohere Direct</option>
                <option value="anthropic">Anthropic (Claude)</option>
                <option value="ollama_compatible">Ollama / Serveur privé compatible OpenAI</option>
              </select>

              <input
                type="text"
                value={byomLabel}
                onChange={(e) => setByomLabel(e.target.value)}
                placeholder="Nom de la connexion (ex. : Mon DeepSeek Perso)"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                value={byomModelName}
                onChange={(e) => setByomModelName(e.target.value)}
                placeholder="Identifiant du modèle (ex: deepseek-chat, gpt-4.1-mini...)"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
              />
              {byomProvider === 'ollama_compatible' && (
                <input
                  type="url"
                  value={byomEndpointUrl}
                  onChange={(e) => setByomEndpointUrl(e.target.value)}
                  placeholder="https://mon-endpoint-ollama.example.com/v1/chat/completions"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
                />
              )}
              <input
                type="password"
                value={byomApiKey}
                onChange={(e) => setByomApiKey(e.target.value)}
                placeholder="Clé API du fournisseur externe"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />

              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={byomIsDefault}
                  onChange={(e) => setByomIsDefault(e.target.checked)}
                />
                Définir comme modèle externe prioritaire pour mon organisation
              </label>

              <button
                type="submit"
                disabled={byomBusy || !byomLabel.trim() || !byomModelName.trim()}
                className="w-full py-2.5 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold"
              >
                {byomBusy ? 'Enregistrement sécurisé...' : 'Enregistrer dans le coffre chiffré'}
              </button>
            </form>

            <div className="lg:col-span-7 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <h3 className="text-sm font-semibold">
                Fournisseurs externes configurés ({byomConfigs.length})
              </h3>
              {byomConfigs.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 space-y-2">
                  <p>Aucun fournisseur externe configuré pour le moment.</p>
                  <p className="text-[11px] text-slate-400">
                    Le catalogue officiel intégré prend en charge automatiquement l’ensemble de vos missions.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {byomConfigs.map((cfg) => (
                    <div
                      key={cfg.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                          <Cpu className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                          {cfg.label} · {cfg.provider}
                          {cfg.isDefault && (
                            <span className="text-sky-700 dark:text-sky-400 font-bold">(Par défaut)</span>
                          )}
                        </div>
                        <div className="text-slate-500 font-mono-tabular mt-0.5">
                          Modèle : {cfg.modelName} · Clé : {cfg.keyMasked || 'Non fournie'} · Statut : {cfg.status}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={byomBusy}
                        onClick={() => handleTestByom(cfg.id)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium whitespace-nowrap"
                      >
                        Tester la connexion
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          TAB 3: STATISTIQUES & GRAPHISMES DÉTAILLÉS PAR MODÈLE
         ======================================================== */}
      {activeTab === 'stats' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Observatoire Visuel des Moteurs IA & Consommation
              </h2>
              <p className="text-xs text-slate-500">
                Suivi graphique interactif : missions exécutées, répartition des tokens In/Out, marges et indices de fiabilité métier.
              </p>
            </div>
            <button
              type="button"
              onClick={loadStats}
              disabled={statsLoading}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${statsLoading ? 'animate-spin' : ''}`} />
              Actualiser
            </button>
          </div>

          <AiModelVisualCharts
            stats={statsData}
            currency={currency}
            onSelectModel={(modelId) => {
              const matched = models.find((m) => m.modelId === modelId);
              if (matched) {
                // optional highlight
              }
            }}
          />
        </div>
      )}

      {/* ========================================================
          TAB 4: ADMINISTRATION FOURNISSEURS DIRECTS & TRÉSORERIE
         ======================================================== */}
      {activeTab === 'admin' && isPlatformAdmin && !hideAdminTab && (
        <div className="space-y-6">
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-300 space-y-1">
            <div className="font-semibold flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              Console Trésorerie Just-in-Time & Clés Directes Fournisseurs (Admin Uniquement)
            </div>
            <p>
              Configurez vos clés API directes (DeepSeek Direct, Google Vertex, Mistral Direct, Alibaba Qwen, OpenAI, Anthropic), ajustez les tarifs et pourcentages de marge du catalogue officiel, et consultez le registre de split financier en temps réel.
            </p>
          </div>

          <AdminAiCatalogPanel
            organizationId={organizationId}
            currency={currency}
            language={language}
            onRefreshWorkspace={async () => {
              await loadCatalog();
              await loadMediaCatalog();
              await loadStats();
              onRefreshWorkspace?.();
            }}
          />
        </div>
      )}

      {/* ========================================================
          MODAL: TEST EN DIRECT D'UN MODÈLE DU CATALOGUE
         ======================================================== */}
      {testModalModel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden space-y-0 animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-sky-700 text-white flex items-center justify-center font-bold text-xs">
                  <Play className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
                    Tester en direct : {testModalModel.displayName}
                  </h3>
                  <p className="text-xs text-slate-500 font-mono-tabular">
                    {testModalModel.modelId} · {testModalModel.providerLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTestModalModel(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 text-sm font-semibold p-1"
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleExecuteTestPrompt} className="p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                  <span>Prompt de test :</span>
                  <span className="text-[11px] text-slate-400 font-normal">
                    Exécute une requête réelle sur ce moteur
                  </span>
                </label>
                <textarea
                  rows={3}
                  value={testPrompt}
                  onChange={(e) => setTestPrompt(e.target.value)}
                  placeholder="Saisissez une question ou une mission de test..."
                  className="w-full p-3 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-sans leading-relaxed focus:ring-2 focus:ring-sky-500"
                />
              </div>

              {/* Quick sample buttons */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-slate-500">Exemples rapides :</span>
                <button
                  type="button"
                  onClick={() => setTestPrompt('Rédige une fonction TypeScript optimisée avec gestion d’erreurs et typage strict.')}
                  className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200"
                >
                  Code TypeScript
                </button>
                <button
                  type="button"
                  onClick={() => setTestPrompt('Explique la déductibilité de la TVA pour une facture de prestation de services en droit fiscal.')}
                  className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200"
                >
                  Droit Fiscal
                </button>
                <button
                  type="button"
                  onClick={() => setTestPrompt('Explique le théorème de Pythagore à un élève de 4e avec une métaphore bienveillante et un exemple pratique.')}
                  className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200"
                >
                  Pédagogie
                </button>
              </div>

              {/* Test Result Display */}
              {testResult && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" /> Réponse reçue avec succès
                    </span>
                    <div className="flex items-center gap-3 font-mono-tabular text-[11px] text-slate-500">
                      <span>Latence : {testResult.latencyMs} ms</span>
                      <span>Tokens In/Out : {testResult.tokensInput}/{testResult.tokensOutput}</span>
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono-tabular text-slate-800 dark:text-slate-200 whitespace-pre-wrap max-h-48 overflow-y-auto leading-relaxed">
                    {testResult.text}
                  </div>
                </div>
              )}

              {/* Footer Buttons */}
              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setTestModalModel(null)}
                  className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                >
                  Fermer
                </button>
                <button
                  type="submit"
                  disabled={testBusy || !testPrompt.trim()}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center gap-2"
                >
                  {testBusy ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Interrogation en direct...
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      Lancer la requête de test
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
