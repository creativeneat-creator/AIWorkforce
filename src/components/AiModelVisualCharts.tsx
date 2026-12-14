import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Clock,
  Coins,
  Cpu,
  Layers,
  Sparkles,
  TrendingUp,
  Zap,
} from 'lucide-react';
import type {
  AiModelUsageStat,
  AiModelsCatalogStatsPayload,
  AiRoleDomain,
} from '../shared/types';
import {
  formatDualCreditsAndCurrency,
  formatMicroCurrencyAmount,
  type SupportedCurrency,
} from '../lib/localeCurrency';

interface AiModelVisualChartsProps {
  stats: AiModelsCatalogStatsPayload | null;
  currency?: SupportedCurrency;
  onSelectModel?: (modelId: string) => void;
}

const DOMAIN_ICONS_AND_TITLES: Record<AiRoleDomain, { label: string; color: string }> = {
  coding: { label: 'Programmation, Dev & Architecture', color: 'bg-emerald-500' },
  finance_tax: { label: 'Finance, Comptabilité & Fiscalité', color: 'bg-amber-500' },
  legal: { label: 'Droit, Contrats & Juridique', color: 'bg-indigo-500' },
  pedagogy: { label: 'Pédagogie, Enseignement & Répétiteur', color: 'bg-sky-500' },
  marketing_social: { label: 'Marketing, Réseaux Sociaux & SEO', color: 'bg-rose-500' },
  creative_media: { label: 'Studio Créatif, Médias & Tournage', color: 'bg-purple-500' },
  support_ops: { label: 'Support Client & Exploitation', color: 'bg-teal-500' },
  general: { label: 'Polyvalent & Opérations Générales', color: 'bg-slate-500' },
};

export const AiModelVisualCharts: React.FC<AiModelVisualChartsProps> = ({
  stats,
  currency = 'EUR',
  onSelectModel,
}) => {
  const [selectedModelId, setSelectedModelId] = useState<string>('');
  const [chartViewMode, setChartViewMode] = useState<'volume' | 'tokens' | 'margins' | 'benchmark'>('volume');

  const models = stats?.modelStats || [];

  const activeModel = useMemo(() => {
    if (!models.length) return null;
    return models.find((m) => m.modelId === selectedModelId) || models[0];
  }, [models, selectedModelId]);

  const maxMissions = useMemo(() => {
    return Math.max(1, ...models.map((m) => m.missionsCount));
  }, [models]);

  const maxTokens = useMemo(() => {
    return Math.max(1, ...models.map((m) => m.totalTokens));
  }, [models]);

  if (!stats || models.length === 0) {
    return (
      <div className="p-8 text-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <Activity className="w-8 h-8 text-slate-400 mx-auto animate-pulse" />
        <p className="mt-2 text-sm text-slate-500">Chargement des statistiques et graphismes des modèles...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 1. Global KPI Header Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Missions Exécutées</span>
            <Activity className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
            {stats.totalMissions.toLocaleString()}
          </div>
          <p className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-medium">
            <CheckCircle2 className="w-3 h-3" /> 100% routées et tracées
          </p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Jetons (Tokens) Totaux</span>
            <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
            {(stats.totalTokensInput + stats.totalTokensOutput).toLocaleString()}
          </div>
          <p className="text-[11px] text-slate-500 font-mono-tabular truncate">
            In: {stats.totalTokensInput.toLocaleString()} · Out: {stats.totalTokensOutput.toLocaleString()}
          </p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Volume Facturé</span>
            <Coins className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="text-xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
            {formatMicroCurrencyAmount(stats.totalClientSpendEur, currency)}
          </div>
          <p className="text-[11px] text-slate-500 font-mono-tabular">
            Réserve Fournisseurs : {formatMicroCurrencyAmount(stats.totalSupplierCostEur, currency)}
          </p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Bénéfice Net Plateforme</span>
            <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-xl font-bold font-mono-tabular text-emerald-600 dark:text-emerald-400">
            {formatMicroCurrencyAmount(stats.totalProfitEur, currency)}
          </div>
          <p className="text-[11px] text-slate-500 font-medium">
            Marge bénéficiaire moyenne : <span className="font-semibold text-slate-800 dark:text-slate-200">{stats.averageMarginPercent}%</span>
          </p>
        </div>
      </div>

      {/* 2. Chart View Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-2 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
          <button
            type="button"
            onClick={() => setChartViewMode('volume')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              chartViewMode === 'volume'
                ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 font-semibold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Volume & Répartition des Missions
          </button>
          <button
            type="button"
            onClick={() => setChartViewMode('tokens')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              chartViewMode === 'tokens'
                ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 font-semibold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Consommation Tokens (Input vs Output)
          </button>
          <button
            type="button"
            onClick={() => setChartViewMode('margins')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              chartViewMode === 'margins'
                ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 font-semibold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Économie & Marges Just-in-Time
          </button>
          <button
            type="button"
            onClick={() => setChartViewMode('benchmark')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              chartViewMode === 'benchmark'
                ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 font-semibold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Benchmark Fiabilité par Métier
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500">Inspecter :</span>
          <select
            value={activeModel?.modelId || ''}
            onChange={(e) => {
              setSelectedModelId(e.target.value);
              onSelectModel?.(e.target.value);
            }}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold font-mono-tabular"
          >
            {models.map((m) => (
              <option key={m.modelId} value={m.modelId}>
                {m.displayName} ({m.providerLabel})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 3. Main Graphic Views */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Side: Active Graph Container (8 cols) */}
        <div className="lg:col-span-8 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          {chartViewMode === 'volume' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Distribution des Requêtes & Part de Marché par Modèle
                  </h3>
                  <p className="text-xs text-slate-500">
                    Volume relatif de missions assignées à chaque moteur IA
                  </p>
                </div>
                <span className="text-xs font-mono-tabular text-slate-500">
                  {stats.totalMissions} missions au total
                </span>
              </div>

              <div className="space-y-3 pt-2">
                {models.map((m) => {
                  const widthPercent = Math.max(4, Math.round((m.missionsCount / maxMissions) * 100));
                  const isSelected = activeModel?.modelId === m.modelId;
                  return (
                    <div
                      key={m.modelId}
                      onClick={() => {
                        setSelectedModelId(m.modelId);
                        onSelectModel?.(m.modelId);
                      }}
                      className={`p-2.5 rounded-lg cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-sky-50 dark:bg-sky-950/40 ring-1 ring-sky-300 dark:ring-sky-700'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <div className="flex items-center gap-2 font-medium">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {m.displayName}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {m.providerLabel}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 font-mono-tabular text-slate-600 dark:text-slate-400">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {m.missionsCount} missions
                          </span>
                          <span className="text-sky-600 dark:text-sky-400 font-bold">
                            {m.sharePercent}%
                          </span>
                        </div>
                      </div>

                      {/* Visual Progress Bar */}
                      <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            m.priorityTier === 'best_value_power'
                              ? 'bg-emerald-500'
                              : m.priorityTier === 'affordable_elite'
                              ? 'bg-sky-500'
                              : 'bg-indigo-500'
                          }`}
                          style={{ width: `${widthPercent}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {chartViewMode === 'tokens' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Consommation de Jetons : Jetons d'Entrée vs Jetons de Sortie
                  </h3>
                  <p className="text-xs text-slate-500">
                    Volume de texte analysé (Prompt In) vs généré (Réponse Out)
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-sky-500" /> Entrée (In)
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-emerald-500" /> Sortie (Out)
                  </span>
                </div>
              </div>

              <div className="space-y-3 pt-2">
                {models.map((m) => {
                  const inputWidth = Math.max(3, Math.round((m.tokensInput / maxTokens) * 100));
                  const outputWidth = Math.max(2, Math.round((m.tokensOutput / maxTokens) * 100));
                  const isSelected = activeModel?.modelId === m.modelId;
                  return (
                    <div
                      key={m.modelId}
                      onClick={() => {
                        setSelectedModelId(m.modelId);
                        onSelectModel?.(m.modelId);
                      }}
                      className={`p-2.5 rounded-lg cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-sky-50 dark:bg-sky-950/40 ring-1 ring-sky-300 dark:ring-sky-700'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {m.displayName}
                        </span>
                        <span className="font-mono-tabular text-slate-500">
                          Total: {m.totalTokens.toLocaleString()} tokens
                        </span>
                      </div>

                      {/* Stacked comparison bar */}
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="w-12 text-[10px] text-slate-500 font-mono-tabular">In</span>
                          <div className="flex-1 h-2 rounded bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-sky-500 rounded"
                              style={{ width: `${inputWidth}%` }}
                            />
                          </div>
                          <span className="w-16 text-[10px] text-right font-mono-tabular text-slate-600 dark:text-slate-400">
                            {m.tokensInput.toLocaleString()}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-12 text-[10px] text-slate-500 font-mono-tabular">Out</span>
                          <div className="flex-1 h-2 rounded bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded"
                              style={{ width: `${outputWidth}%` }}
                            />
                          </div>
                          <span className="w-16 text-[10px] text-right font-mono-tabular text-slate-600 dark:text-slate-400">
                            {m.tokensOutput.toLocaleString()}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {chartViewMode === 'margins' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Modèle Économique & Ventilation Financière Just-in-Time
                  </h3>
                  <p className="text-xs text-slate-500">
                    Répartition du tarif facturé : Réserve Fournisseur vs Bénéfice Net
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-amber-500" /> Réserve Fournisseur
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-emerald-500" /> Bénéfice Net
                  </span>
                </div>
              </div>

              <div className="space-y-3 pt-2">
                {models.map((m) => {
                  const supplierShare = m.grossClientEur > 0 ? Math.round((m.supplierReserveEur / m.grossClientEur) * 100) : 35;
                  const profitShare = Math.max(0, 100 - supplierShare);
                  const isSelected = activeModel?.modelId === m.modelId;
                  return (
                    <div
                      key={m.modelId}
                      onClick={() => {
                        setSelectedModelId(m.modelId);
                        onSelectModel?.(m.modelId);
                      }}
                      className={`p-2.5 rounded-lg cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-sky-50 dark:bg-sky-950/40 ring-1 ring-sky-300 dark:ring-sky-700'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {m.displayName}
                          </span>
                          <span className="text-[10px] font-mono-tabular px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold">
                            +{m.marginPercent}% marge
                          </span>
                        </div>
                        <div className="font-mono-tabular text-xs">
                          <span className="text-slate-500">Total : </span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {formatMicroCurrencyAmount(m.grossClientEur, currency)}
                          </span>
                        </div>
                      </div>

                      {/* Segmented bar for financial split */}
                      <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                        <div
                          className="h-full bg-amber-500 transition-all duration-300"
                          title={`Fournisseur: ${formatMicroCurrencyAmount(m.supplierReserveEur, currency)} (${supplierShare}%)`}
                          style={{ width: `${supplierShare}%` }}
                        />
                        <div
                          className="h-full bg-emerald-500 transition-all duration-300"
                          title={`Bénéfice Net: ${formatMicroCurrencyAmount(m.netProfitEur, currency)} (${profitShare}%)`}
                          style={{ width: `${profitShare}%` }}
                        />
                      </div>

                      <div className="flex justify-between items-center text-[10px] text-slate-500 mt-1 font-mono-tabular">
                        <span>Fournisseur direct : {formatMicroCurrencyAmount(m.supplierReserveEur, currency)}</span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          Net Entreprise : {formatMicroCurrencyAmount(m.netProfitEur, currency)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {chartViewMode === 'benchmark' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Benchmark de Fiabilité par Domaine Professionnel
                </h3>
                <p className="text-xs text-slate-500">
                  Scores calibrés selon les exigences réelles de chaque secteur métier
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                {stats.domainBenchmarks.map((bench) => {
                  const meta = DOMAIN_ICONS_AND_TITLES[bench.domain] || {
                    label: bench.label,
                    color: 'bg-sky-500',
                  };
                  return (
                    <div
                      key={bench.domain}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {bench.label}
                        </span>
                        <span className="font-mono-tabular font-bold text-sky-600 dark:text-sky-400">
                          {bench.avgReliability}%
                        </span>
                      </div>

                      <div className="w-full h-2 rounded-full bg-slate-200 dark:border-slate-700 bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full ${meta.color} transition-all duration-500`}
                          style={{ width: `${bench.avgReliability}%` }}
                        />
                      </div>

                      <div className="text-[11px] text-slate-500 flex items-center justify-between">
                        <span>Moteur recommandé :</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {bench.topModelName}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right Side: Deep-Dive Model Card Inspector (4 cols) */}
        {activeModel && (
          <div className="lg:col-span-4 p-5 rounded-xl border border-sky-200 dark:border-sky-900/60 bg-gradient-to-b from-sky-50/50 to-white dark:from-sky-950/20 dark:to-slate-900 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                  Fiche Graphique Modèle
                </span>
                <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {activeModel.displayName}
                </h4>
                <p className="text-xs text-slate-500 font-mono-tabular">
                  {activeModel.modelId} · {activeModel.providerLabel}
                </p>
              </div>
              <span
                className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                  activeModel.priorityTier === 'best_value_power'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : activeModel.priorityTier === 'affordable_elite'
                    ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                    : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300'
                }`}
              >
                {activeModel.priorityTier === 'best_value_power'
                  ? 'Ultra-Économique'
                  : activeModel.priorityTier === 'affordable_elite'
                  ? 'Élite Accessible'
                  : 'Frontier Haut de Gamme'}
              </span>
            </div>

            {/* Quick Metrics Grid */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-0.5">
                <div className="text-[10px] text-slate-500 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-sky-500" /> Latence Moyenne
                </div>
                <div className="font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
                  {activeModel.avgLatencyMs} ms
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-0.5">
                <div className="text-[10px] text-slate-500 flex items-center gap-1">
                  <Zap className="w-3 h-3 text-amber-500" /> Taux de Réussite
                </div>
                <div className="font-mono-tabular font-bold text-emerald-600 dark:text-emerald-400">
                  {activeModel.successRatePercent}%
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-0.5">
                <div className="text-[10px] text-slate-500">Missions Exécutées</div>
                <div className="font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
                  {activeModel.missionsCount}
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-0.5">
                <div className="text-[10px] text-slate-500">Marge Unitaire</div>
                <div className="font-mono-tabular font-bold text-emerald-600 dark:text-emerald-400">
                  +{activeModel.marginPercent}%
                </div>
              </div>
            </div>

            {/* Domain Radar / Rating Bars for this model */}
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-between">
                <span>Fiabilité par Domaine Métier</span>
                <span className="text-[10px] text-slate-500">Score / 100</span>
              </div>
              <div className="space-y-1.5 text-xs">
                {Object.entries(activeModel.reliabilityByDomain).map(([domainKey, score]) => {
                  const domain = domainKey as AiRoleDomain;
                  const label = DOMAIN_ICONS_AND_TITLES[domain]?.label || domainKey;
                  return (
                    <div key={domainKey} className="space-y-0.5">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-600 dark:text-slate-400 truncate max-w-[170px]">{label}</span>
                        <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                          {score}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full ${
                            score >= 95
                              ? 'bg-emerald-500'
                              : score >= 90
                              ? 'bg-sky-500'
                              : 'bg-amber-500'
                          }`}
                          style={{ width: `${score}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
