import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  Cpu,
  KeyRound,
  RotateCcw,
  ShieldAlert,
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
  const [pendingSwitch, setPendingSwitch] = useState<{
    kind: 'catalog' | 'byom';
    patch: Partial<AgentAiModelPreference>;
    targetRec?: (typeof recommendations)[number];
    risks: string[];
    severity: 'amber' | 'rose';
  } | null>(null);
  const [riskAccepted, setRiskAccepted] = useState(false);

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

  function requestModelSelection(rec: (typeof recommendations)[number], rankIdx: number) {
    // Switching to the #1 recommended model for this domain applies immediately with zero friction
    if (rankIdx === 0 || !topRecommended || rec.model.id === topRecommended.model.id) {
      setPendingSwitch(null);
      setRiskAccepted(false);
      updatePreference({
        mode: 'admin_catalog',
        catalogModelId: rec.model.id,
      });
      return;
    }

    // Already selected model: no redundant warning
    if (currentMode === 'admin_catalog' && value?.catalogModelId === rec.model.id) {
      return;
    }

    const risks: string[] = [];
    const relDiff = rec.reliabilityPercent - topRecommended.reliabilityPercent;
    const costDiffMission =
      rec.economics.creditsPerMission - topRecommended.economics.creditsPerMission;
    const costDiffMonth =
      rec.economics.monthlyCredits - topRecommended.economics.monthlyCredits;
    const providerReady =
      rec.model.provider === 'google' || readyProviders.includes(rec.model.provider);

    if (relDiff < 0) {
      risks.push(
        `Fiabilité plus faible sur ce métier : ${rec.reliabilityPercent}% au lieu de ${topRecommended.reliabilityPercent}% (${relDiff} pts). Les réponses peuvent être moins précises ou demander plus de corrections.`,
      );
    }
    if (costDiffMission > 0.01) {
      risks.push(
        `Coût plus élevé : +${costDiffMission.toFixed(2)} crédit / mission (+${costDiffMonth.toFixed(1)} cr. estimés / mois sur ${monthlyMissions} missions).`,
      );
    }
    if (rec.model.limitationsNote?.trim()) {
      risks.push(`Limites connues du modèle : ${rec.model.limitationsNote.trim()}`);
    }
    if (!providerReady) {
      risks.push(
        'Ce moteur n’est pas encore activé sur le serveur : un modèle de secours compatible prendra automatiquement le relais si besoin.',
      );
    }
    if (risks.length === 0) {
      risks.push(
        `Ce modèle n’est pas le choix #1 recommandé pour ${ROLE_DOMAIN_LABELS[detectedDomain]} (${topRecommended.model.displayName}). Les résultats peuvent varier selon vos tâches.`,
      );
    }

    const severity: 'amber' | 'rose' =
      relDiff <= -5 || costDiffMission >= 0.5 ? 'rose' : 'amber';

    setRiskAccepted(false);
    setPendingSwitch({
      kind: 'catalog',
      patch: {
        mode: 'admin_catalog',
        catalogModelId: rec.model.id,
      },
      targetRec: rec,
      risks,
      severity,
    });
  }

  function requestByomMode() {
    if (currentMode === 'user_byom') return;
    setRiskAccepted(false);
    setPendingSwitch({
      kind: 'byom',
      patch: {
        mode: 'user_byom',
        byomConfigId: value?.byomConfigId || byomConfigs[0]?.id,
      },
      risks: [
        'Qualité & fiabilité variables : le modèle connecté par votre propre clé peut être moins performant sur ce métier que le choix automatique recommandé.',
        'Facturation & disponibilité externes : les coûts, quotas et pannes éventuelles dépendent directement de votre fournisseur personnel.',
        'Responsabilité : vous assumez la confidentialité des données transmises via votre clé externe et la validation des livrables générés.',
      ],
      severity: 'amber',
    });
  }

  function confirmPendingSwitch() {
    if (!pendingSwitch || !riskAccepted) return;
    updatePreference(pendingSwitch.patch);
    setPendingSwitch(null);
    setRiskAccepted(false);
  }

  const isManualOverride =
    currentMode === 'user_byom' ||
    (currentMode === 'admin_catalog' &&
      Boolean(value?.catalogModelId) &&
      Boolean(topRecommended) &&
      value?.catalogModelId !== topRecommended?.model.id);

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
          {isManualOverride && (
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-amber-800 dark:text-amber-300">
              <span className="inline-flex items-center gap-1 font-medium">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Choix manuel hors recommandation #1 (risques assumés)
              </span>
              <button
                type="button"
                onClick={() => updatePreference({ mode: 'auto', catalogModelId: undefined })}
                className="underline hover:no-underline font-semibold inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                Revenir en automatique
              </button>
            </div>
          )}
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
              onClick={requestByomMode}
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
                        onClick={() => requestModelSelection(rec, idx)}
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

      {/* Risk & explicit acknowledgment modal when switching away from the recommended #1 model */}
      {pendingSwitch && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="model-risk-title"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
            <div
              className={`px-5 py-4 border-b flex items-start gap-3 ${
                pendingSwitch.severity === 'rose'
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/60'
                  : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/60'
              }`}
            >
              <ShieldAlert
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  pendingSwitch.severity === 'rose'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              />
              <div className="min-w-0">
                <h3
                  id="model-risk-title"
                  className="font-bold text-sm text-slate-900 dark:text-slate-100"
                >
                  Avertissement avant changement de modèle IA
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Vous quittez le modèle recommandé #1 pour{' '}
                  <strong>{ROLE_DOMAIN_LABELS[detectedDomain]}</strong>.
                </p>
              </div>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {pendingSwitch.kind === 'catalog' && pendingSwitch.targetRec && topRecommended && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/20">
                    <div className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">
                      Recommandé #1
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      {topRecommended.model.displayName}
                    </div>
                    <div className="font-mono-tabular text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                      Fiabilité : <strong>{topRecommended.reliabilityPercent}%</strong>
                      <br />
                      {formatDualCreditsAndCurrency(
                        topRecommended.economics.creditsPerMission,
                        topRecommended.economics.clientPricePerMissionEur,
                        currency,
                        language,
                      )}{' '}
                      / mission
                    </div>
                  </div>

                  <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20">
                    <div className="text-[10px] font-bold uppercase text-amber-800 dark:text-amber-400">
                      Nouveau choix
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      {pendingSwitch.targetRec.model.displayName}
                    </div>
                    <div className="font-mono-tabular text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                      Fiabilité :{' '}
                      <strong>{pendingSwitch.targetRec.reliabilityPercent}%</strong>
                      <br />
                      {formatDualCreditsAndCurrency(
                        pendingSwitch.targetRec.economics.creditsPerMission,
                        pendingSwitch.targetRec.economics.clientPricePerMissionEur,
                        currency,
                        language,
                      )}{' '}
                      / mission
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  Risques & impacts identifiés :
                </div>
                <ul className="space-y-1.5 pl-4 list-disc text-slate-600 dark:text-slate-300 leading-relaxed">
                  {pendingSwitch.risks.map((risk, idx) => (
                    <li key={idx}>{risk}</li>
                  ))}
                </ul>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={riskAccepted}
                  onChange={(e) => setRiskAccepted(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-sky-700 accent-sky-700 shrink-0"
                />
                <span className="text-slate-800 dark:text-slate-200 font-medium leading-snug">
                  J’ai compris les risques ci-dessus et j’assume ce choix de modèle pour ce poste.
                </span>
              </label>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setPendingSwitch(null);
                    setRiskAccepted(false);
                  }}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold"
                >
                  Garder le modèle recommandé
                </button>
                <button
                  type="button"
                  disabled={!riskAccepted}
                  onClick={confirmPendingSwitch}
                  className={`px-4 py-2 rounded-lg font-semibold text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors ${
                    pendingSwitch.severity === 'rose'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  Confirmer et appliquer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
