import React, { useEffect, useMemo, useState } from 'react';
import {
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  Cpu,
  KeyRound,
  Sparkles,
} from 'lucide-react';
import type {
  AdminAiModelSpec,
  AgentAiModelPreference,
  ByomProviderConfig,
  DirectAiProvider,
  SupportedLanguage,
} from '../shared/types';
import { apiFetch } from '../lib/supabaseClient';
import {
  formatDualCreditsAndCurrency,
  type SupportedCurrency,
} from '../lib/localeCurrency';
import {
  PRIORITY_TIER_LABELS,
  ROLE_DOMAIN_LABELS,
  inferRoleDomain,
  recommendModelsForRole,
} from '../shared/aiModelsCatalog';

interface RoleAiModelSelectorProps {
  organizationId?: string;
  title: string;
  department: string;
  currency?: SupportedCurrency;
  language?: SupportedLanguage;
  value?: AgentAiModelPreference;
  onChange: (next: AgentAiModelPreference) => void;
  compact?: boolean;
}

export const RoleAiModelSelector: React.FC<RoleAiModelSelectorProps> = ({
  organizationId,
  title,
  department,
  currency = 'EUR',
  language = 'fr',
  value,
  onChange,
  compact = false,
}) => {
  const [expanded, setExpanded] = useState(
    Boolean(value?.mode && value.mode !== 'auto'),
  );
  const [catalog, setCatalog] = useState<AdminAiModelSpec[]>([]);
  const [byomConfigs, setByomConfigs] = useState<ByomProviderConfig[]>([]);
  const [readyProviders, setReadyProviders] = useState<DirectAiProvider[]>([]);
  const [loading, setLoading] = useState(false);

  const currentMode: AgentAiModelPreference['mode'] = value?.mode || 'auto';
  const monthlyMissions = Math.max(
    5,
    Math.min(500, value?.estimatedMonthlyMissions || 40),
  );
  const detectedDomain = useMemo(
    () => inferRoleDomain(title || 'Agent', department || ''),
    [title, department],
  );

  useEffect(() => {
    if (!organizationId) return;
    let cancelled = false;
    setLoading(true);
    apiFetch<{
      models: AdminAiModelSpec[];
      byomConfigs: ByomProviderConfig[];
      readyProviders: DirectAiProvider[];
    }>(`/api/ai-models/catalog?organizationId=${encodeURIComponent(organizationId)}`)
      .then((res) => {
        if (cancelled) return;
        setCatalog(res.models || []);
        setByomConfigs(res.byomConfigs || []);
        setReadyProviders(res.readyProviders || []);
      })
      .catch(() => {
        // fallback handled gracefully
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [organizationId]);

  const recommendations = useMemo(
    () => recommendModelsForRole(title || 'Agent', department || '', catalog, monthlyMissions),
    [title, department, catalog, monthlyMissions],
  );

  const topRecommended = recommendations[0] || null;
  const selectedRec = useMemo(
    () =>
      recommendations.find((r) => r.model.id === value?.catalogModelId) ||
      topRecommended,
    [recommendations, value?.catalogModelId, topRecommended],
  );

  const selectedByom = useMemo(
    () => byomConfigs.find((b) => b.id === value?.byomConfigId) || byomConfigs[0],
    [byomConfigs, value?.byomConfigId],
  );

  function updatePreference(patch: Partial<AgentAiModelPreference>) {
    onChange({
      mode: currentMode,
      estimatedMonthlyMissions: monthlyMissions,
      ...value,
      ...patch,
    });
  }

  const summaryLine = useMemo(() => {
    if (currentMode === 'user_byom') {
      return selectedByom
        ? `Clé personnelle : ${selectedByom.label} (${selectedByom.modelName}) · 0 crédit plateforme`
        : 'Votre propre clé API (BYOM) · 0 crédit plateforme';
    }
    if (currentMode === 'admin_catalog' && selectedRec) {
      return `${selectedRec.model.displayName} · Fiabilité ${selectedRec.reliabilityPercent}% · ${formatDualCreditsAndCurrency(
        selectedRec.economics.creditsPerMission,
        selectedRec.economics.clientPricePerMissionEur,
        currency,
        language,
      )} / mission`;
    }
    if (topRecommended) {
      return `Automatique (Optimal : ${topRecommended.model.displayName} · ≈ ${formatDualCreditsAndCurrency(
        topRecommended.economics.creditsPerMission,
        topRecommended.economics.clientPricePerMissionEur,
        currency,
        language,
      )} / mission)`;
    }
    return 'Automatique (Optimisé coût & qualité par la plateforme)';
  }, [currentMode, selectedByom, selectedRec, topRecommended, currency, language]);

  return (
    <div className="space-y-3 pt-2 border-t border-slate-200/80 dark:border-slate-800">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
            <Brain className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
            <span>Modèle IA conseillé pour ce poste (Optionnel — sans obligation)</span>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate mt-0.5">
            Domaine détecté : <span className="font-medium">{ROLE_DOMAIN_LABELS[detectedDomain]}</span> · {summaryLine}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium text-[11px] inline-flex items-center gap-1.5 shrink-0 self-start sm:self-center"
        >
          <span>{expanded ? 'Masquer les modèles' : 'Comparer modèles & coûts'}</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {expanded && (
        <div
          className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 ${
            compact ? 'p-3 space-y-3.5' : 'p-4 space-y-4'
          }`}
        >
          {/* Mode selector */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => updatePreference({ mode: 'auto' })}
              className={`p-3 rounded-lg border text-left transition-colors ${
                currentMode === 'auto'
                  ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/30'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-950'
              }`}
            >
              <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
                  Automatique
                </span>
                {currentMode === 'auto' && <Check className="w-3.5 h-3.5 text-sky-700" />}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Par défaut : sélectionne le meilleur rapport puissance/prix pour ce métier.
              </p>
            </button>

            <button
              type="button"
              onClick={() =>
                updatePreference({
                  mode: 'admin_catalog',
                  catalogModelId: value?.catalogModelId || topRecommended?.model.id,
                })
              }
              className={`p-3 rounded-lg border text-left transition-colors ${
                currentMode === 'admin_catalog'
                  ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/30'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-950'
              }`}
            >
              <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  Choisir un modèle
                </span>
                {currentMode === 'admin_catalog' && <Check className="w-3.5 h-3.5 text-sky-700" />}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Comparez fiabilité, compétences et coûts exacts par mission et par mois.
              </p>
            </button>

            <button
              type="button"
              onClick={() =>
                updatePreference({
                  mode: 'user_byom',
                  byomConfigId: value?.byomConfigId || byomConfigs[0]?.id,
                })
              }
              className={`p-3 rounded-lg border text-left transition-colors ${
                currentMode === 'user_byom'
                  ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/30'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-950'
              }`}
            >
              <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                  Ma clé API (BYOM)
                </span>
                {currentMode === 'user_byom' && <Check className="w-3.5 h-3.5 text-sky-700" />}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Branchez votre propre modèle & clé (0 crédit plateforme facturé).
              </p>
            </button>
          </div>

          {/* Monthly volume estimator (visible for auto & catalog) */}
          {currentMode !== 'user_byom' && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
              <div>
                <div className="font-medium text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                  <Coins className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
                  Volume mensuel estimé pour ce poste :{' '}
                  <span className="font-mono-tabular font-semibold text-sky-700 dark:text-sky-400">
                    {monthlyMissions} missions/mois
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Les modèles les plus économiques et puissants apparaissent en premier.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="range"
                  min={10}
                  max={250}
                  step={5}
                  value={monthlyMissions}
                  onChange={(e) =>
                    updatePreference({ estimatedMonthlyMissions: Number(e.target.value) || 40 })
                  }
                  className="w-28 accent-sky-700"
                />
                <input
                  type="number"
                  min={5}
                  max={500}
                  value={monthlyMissions}
                  onChange={(e) =>
                    updatePreference({
                      estimatedMonthlyMissions: Math.max(5, Math.min(500, Number(e.target.value) || 40)),
                    })
                  }
                  className="w-16 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular text-center"
                />
              </div>
            </div>
          )}

          {/* Catalog ranked recommendations */}
          {currentMode !== 'user_byom' && (
            <div className="space-y-2">
              {loading && recommendations.length === 0 ? (
                <p className="text-[11px] text-slate-500">Chargement des modèles recommandés...</p>
              ) : recommendations.length === 0 ? (
                <p className="text-[11px] text-slate-500">
                  Le moteur par défaut reste actif automatiquement.
                </p>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {recommendations.map((rec, idx) => {
                    const isSelected =
                      currentMode === 'admin_catalog'
                        ? (value?.catalogModelId || topRecommended?.model.id) === rec.model.id
                        : idx === 0;
                    const providerReady =
                      rec.model.provider === 'google' ||
                      readyProviders.includes(rec.model.provider);

                    return (
                      <div
                        key={rec.model.id}
                        onClick={() =>
                          updatePreference({
                            mode: 'admin_catalog',
                            catalogModelId: rec.model.id,
                          })
                        }
                        className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                          isSelected
                            ? 'border-sky-600 bg-sky-50/50 dark:bg-sky-950/25'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900'
                        }`}
                      >
                        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="font-mono-tabular text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                                #{idx + 1}
                              </span>
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {rec.model.displayName}
                              </span>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                · {rec.model.providerLabel} · {PRIORITY_TIER_LABELS[rec.model.priorityTier]}
                              </span>
                            </div>

                            <div className="text-[11px] text-slate-700 dark:text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                              <span>
                                Fiabilité poste :{' '}
                                <strong className="font-mono-tabular text-emerald-700 dark:text-emerald-400">
                                  {rec.reliabilityPercent}%
                                </strong>
                              </span>
                              <span className="text-slate-400">·</span>
                              <span className="text-slate-600 dark:text-slate-400">
                                Compétences : {rec.skillsForRole.slice(0, 3).join(' · ')}
                              </span>
                            </div>

                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {rec.model.strengthsSummary}
                              {!providerReady && ' (Routeur de secours actif en attendant la clé fournisseur)'}
                            </p>
                          </div>

                          <div className="shrink-0 lg:text-right border-t lg:border-t-0 pt-2 lg:pt-0 border-slate-100 dark:border-slate-800 space-y-0.5">
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              Par mission :{' '}
                              <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                                {formatDualCreditsAndCurrency(
                                  rec.economics.creditsPerMission,
                                  rec.economics.clientPricePerMissionEur,
                                  currency,
                                  language,
                                )}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              Est. / mois ({monthlyMissions}) :{' '}
                              <span className="font-mono-tabular font-semibold text-sky-700 dark:text-sky-400">
                                {formatDualCreditsAndCurrency(
                                  rec.economics.monthlyCredits,
                                  rec.economics.monthlyClientPriceEur,
                                  currency,
                                  language,
                                )}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {currentMode === 'admin_catalog' && (
                <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(value?.dualBrainEnabled)}
                    onChange={(e) => updatePreference({ dualBrainEnabled: e.target.checked })}
                    className="rounded border-slate-300 text-sky-700"
                  />
                  <span>
                    Mode économique mixte : préparation par le modèle le moins cher puis validation par le modèle choisi
                  </span>
                </label>
              )}
            </div>
          )}

          {/* User BYOM mode */}
          {currentMode === 'user_byom' && (
            <div className="space-y-2.5 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              {byomConfigs.length === 0 ? (
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Vous n’avez pas encore enregistré de clé personnelle. Ajoutez votre clé (DeepSeek, OpenAI, Mistral, Qwen, Anthropic, Cohere ou Ollama privé) dans la section{' '}
                  <strong>Modèles IA externes</strong> du menu latéral, puis revenez ici.
                </p>
              ) : (
                <div className="space-y-2">
                  <label className="block font-medium text-slate-700 dark:text-slate-300">
                    Sélectionnez votre connexion API enregistrée (0 crédit plateforme)
                  </label>
                  <select
                    value={value?.byomConfigId || byomConfigs[0]?.id || ''}
                    onChange={(e) =>
                      updatePreference({ mode: 'user_byom', byomConfigId: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    {byomConfigs.map((cfg) => (
                      <option key={cfg.id} value={cfg.id}>
                        {cfg.label} ({cfg.provider} · {cfg.modelName}) — 0 cr. plateforme
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
