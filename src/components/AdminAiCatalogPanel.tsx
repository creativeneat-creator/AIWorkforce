import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  Cpu,
  ExternalLink,
  KeyRound,
  Landmark,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type {
  AdminAiModelSpec,
  AdminFinanceSummary,
  AdminProviderConnectionPublic,
  AiModelPriorityTier,
  AiRoleDomain,
  DirectAiProvider,
  SupportedLanguage,
} from '../shared/types';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import {
  formatDualCreditsAndCurrency,
  formatMicroCurrencyAmount,
  type SupportedCurrency,
} from '../lib/localeCurrency';
import {
  DIRECT_AI_PROVIDERS,
  PRIORITY_TIER_LABELS,
  ROLE_DOMAIN_LABELS,
  computeModelMissionEconomics,
} from '../shared/aiModelsCatalog';

interface AdminAiCatalogPanelProps {
  organizationId: string;
  currency?: SupportedCurrency;
  language?: SupportedLanguage;
  onRefreshWorkspace: () => Promise<void>;
}

const ALL_DOMAINS: AiRoleDomain[] = [
  'coding',
  'finance_tax',
  'legal',
  'pedagogy',
  'marketing_social',
  'creative_media',
  'support_ops',
  'general',
];

function createEmptyModelDraft(): Omit<AdminAiModelSpec, 'updatedAt'> {
  return {
    id: '',
    provider: 'deepseek',
    providerLabel: 'DeepSeek Direct',
    modelId: '',
    displayName: '',
    priorityTier: 'best_value_power',
    priorityRank: 11,
    isEnabled: true,
    isDefaultPlatform: false,
    isDualBrainPrepCandidate: false,
    wholesaleInputPer1MTokensEur: 0.25,
    wholesaleOutputPer1MTokensEur: 1.0,
    markupPercent: 180,
    avgTokensPerMissionInput: 3500,
    avgTokensPerMissionOutput: 1800,
    overrideMissionPriceEur: null,
    overrideMissionCredits: null,
    eurPerCredit: 0.04,
    reliabilityByDomain: {
      coding: 92,
      finance_tax: 90,
      legal: 88,
      pedagogy: 90,
      marketing_social: 90,
      creative_media: 85,
      support_ops: 92,
      general: 91,
    },
    roleSkillsByDomain: {
      general: ['Exécution rapide & structurée'],
    },
    strengthsSummary: '',
    limitationsNote: '',
  };
}

export const AdminAiCatalogPanel: React.FC<AdminAiCatalogPanelProps> = ({
  organizationId,
  currency = 'EUR',
  language = 'fr',
  onRefreshWorkspace,
}) => {
  const [activeTab, setActiveTab] = useState<'providers' | 'models' | 'ledger'>('providers');
  const [providers, setProviders] = useState<AdminProviderConnectionPublic[]>([]);
  const [models, setModels] = useState<AdminAiModelSpec[]>([]);
  const [finance, setFinance] = useState<AdminFinanceSummary | null>(null);
  const [providerKeyInputs, setProviderKeyInputs] = useState<Record<string, string>>({});
  const [providerBalances, setProviderBalances] = useState<
    Record<string, { prepaidBalanceEur: string; lowBalanceThresholdEur: string }>
  >({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Model editor state
  const [showEditor, setShowEditor] = useState(false);
  const [draftModel, setDraftModel] = useState<Omit<AdminAiModelSpec, 'updatedAt'>>(
    createEmptyModelDraft,
  );
  const [skillDomain, setSkillDomain] = useState<AiRoleDomain>('coding');
  const [skillText, setSkillText] = useState('');

  function syncProviderBalanceInputs(list: AdminProviderConnectionPublic[]) {
    const next: Record<string, { prepaidBalanceEur: string; lowBalanceThresholdEur: string }> = {};
    for (const p of list) {
      next[p.provider] = {
        prepaidBalanceEur: String(p.prepaidBalanceEur ?? 0),
        lowBalanceThresholdEur: String(p.lowBalanceThresholdEur ?? 5),
      };
    }
    setProviderBalances(next);
  }

  async function loadAll() {
    setError(null);
    try {
      const [provRes, modRes, finRes] = await Promise.all([
        apiFetch<{ providers: AdminProviderConnectionPublic[] }>(
          `/api/admin/ai-providers?organizationId=${encodeURIComponent(organizationId)}`,
        ),
        apiFetch<{ models: AdminAiModelSpec[] }>(
          `/api/admin/ai-models?organizationId=${encodeURIComponent(organizationId)}`,
        ),
        apiFetch<AdminFinanceSummary>(
          `/api/admin/ai-finance-ledger?organizationId=${encodeURIComponent(organizationId)}`,
        ),
      ]);
      const provs = provRes.providers || [];
      setProviders(provs);
      syncProviderBalanceInputs(provs);
      setModels(modRes.models || []);
      setFinance(finRes);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de charger la gouvernance IA Admin.');
    }
  }

  useEffect(() => {
    loadAll();
  }, [organizationId]);

  const draftEconomics = useMemo(
    () =>
      computeModelMissionEconomics(
        { ...draftModel, updatedAt: new Date().toISOString() },
        40,
      ),
    [draftModel],
  );

  async function handleSaveProviderKey(
    provider: DirectAiProvider,
    clearKey = false,
    autoReserveEnabled?: boolean,
  ) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const balInput = providerBalances[provider];
      const prepaidBalanceEur =
        balInput && balInput.prepaidBalanceEur !== ''
          ? Math.max(0, Number(balInput.prepaidBalanceEur) || 0)
          : undefined;
      const lowBalanceThresholdEur =
        balInput && balInput.lowBalanceThresholdEur !== ''
          ? Math.max(0, Number(balInput.lowBalanceThresholdEur) || 0)
          : undefined;

      const res = await apiFetch<{ providers: AdminProviderConnectionPublic[] }>(
        '/api/admin/ai-providers',
        {
          method: 'POST',
          body: JSON.stringify({
            organizationId,
            provider,
            apiKey: clearKey ? undefined : (providerKeyInputs[provider] || '').trim() || undefined,
            clearKey,
            autoReserveEnabled,
            prepaidBalanceEur,
            lowBalanceThresholdEur,
          }),
        },
      );
      const nextProviders = res.providers || [];
      setProviders(nextProviders);
      syncProviderBalanceInputs(nextProviders);
      setProviderKeyInputs((prev) => ({ ...prev, [provider]: '' }));
      setNotice(
        clearKey
          ? `Clé API retirée pour ${provider}.`
          : `Paramètres & seuils ${provider} enregistrés dans le coffre Admin.`,
      );
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur sauvegarde paramètres fournisseur.');
    } finally {
      setBusy(false);
    }
  }

  async function handleTestProvider(provider: DirectAiProvider) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        details: string;
        providers: AdminProviderConnectionPublic[];
      }>(`/api/admin/ai-providers/${provider}/test`, {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      if (res.providers) setProviders(res.providers);
      if (res.ok) setNotice(res.details);
      else setError(res.details);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Test de connexion échoué.');
    } finally {
      setBusy(false);
    }
  }

  function startNewModel() {
    const empty = createEmptyModelDraft();
    setDraftModel(empty);
    setSkillDomain('coding');
    setSkillText('');
    setShowEditor(true);
  }

  function startEditModel(m: AdminAiModelSpec) {
    setDraftModel({ ...m });
    const firstDomain = (Object.keys(m.roleSkillsByDomain || {})[0] as AiRoleDomain) || 'coding';
    setSkillDomain(firstDomain);
    setSkillText((m.roleSkillsByDomain?.[firstDomain] || []).join('\n'));
    setShowEditor(true);
  }

  async function handleSaveModel(e: React.FormEvent) {
    e.preventDefault();
    if (!draftModel.modelId.trim() || !draftModel.displayName.trim()) {
      setError('Identifiant modèle et nom affiché requis.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const updatedSkills = {
        ...(draftModel.roleSkillsByDomain || {}),
        [skillDomain]: skillText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
      };
      const meta = DIRECT_AI_PROVIDERS.find((p) => p.provider === draftModel.provider);
      const payload = {
        ...draftModel,
        organizationId,
        providerLabel: meta?.label.split(' (')[0] || draftModel.providerLabel,
        roleSkillsByDomain: updatedSkills,
      };
      const res = draftModel.id
        ? await apiFetch<{ models: AdminAiModelSpec[] }>(
            `/api/admin/ai-models/${encodeURIComponent(draftModel.id)}`,
            { method: 'PATCH', body: JSON.stringify(payload) },
          )
        : await apiFetch<{ models: AdminAiModelSpec[] }>('/api/admin/ai-models', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
      setModels(res.models || []);
      setShowEditor(false);
      setNotice(`Modèle « ${draftModel.displayName} » enregistré et appliqué au catalogue.`);
      await onRefreshWorkspace();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible d’enregistrer ce modèle.');
    } finally {
      setBusy(false);
    }
  }

  async function handleQuickModelPatch(m: AdminAiModelSpec, patch: Partial<AdminAiModelSpec>) {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ models: AdminAiModelSpec[] }>(
        `/api/admin/ai-models/${encodeURIComponent(m.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ organizationId, ...patch }),
        },
      );
      setModels(res.models || []);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Mise à jour impossible.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteModel(id: string, name: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ models: AdminAiModelSpec[] }>(
        `/api/admin/ai-models/${encodeURIComponent(id)}?organizationId=${encodeURIComponent(organizationId)}`,
        { method: 'DELETE' },
      );
      setModels(res.models || []);
      setNotice(`Modèle « ${name} » supprimé du catalogue.`);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Suppression impossible.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSettleReserve(provider?: DirectAiProvider) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ settledCount: number; totalEur: number; summary: AdminFinanceSummary }>(
        '/api/admin/ai-finance-ledger/settle',
        {
          method: 'POST',
          body: JSON.stringify({ organizationId, provider }),
        },
      );
      setFinance(res.summary);
      await loadAll();
      setNotice(
        `${res.settledCount} écriture(s) marquée(s) provisionnée(s) (${formatMicroCurrencyAmount(
          res.totalEur,
          currency,
          language,
        )}).`,
      );
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors du marquage de règlement.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Coins className="w-5 h-5 text-sky-700 dark:text-sky-400" />
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-slate-100">
              Gouvernance IA 1re Main, Tarifs & Trésorerie Just-in-Time
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configurez vos fournisseurs directs (sans intermédiaires), vos prix compétitifs en crédits & devise locale, et suivez la séparation automatique entre réserve fournisseur et bénéfice net.
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-lg p-1 bg-slate-100 dark:bg-slate-800 text-xs gap-1 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('providers')}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              activeTab === 'providers'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Fournisseurs Directs ({providers.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('models')}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              activeTab === 'models'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Catalogue & Marges ({models.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ledger')}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              activeTab === 'ledger'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Trésorerie Just-in-Time
          </button>
        </div>
      </div>

      {providers.some((p) => p.isLowBalanceAlert) && (
        <div className="p-3.5 rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/35 text-xs text-red-900 dark:text-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">
                Alerte Seuil Critique de Solde Prépayé IA
              </div>
              <div className="text-[11px] opacity-90 mt-0.5">
                Fournisseur(s) sous le seuil critique :{' '}
                {providers
                  .filter((p) => p.isLowBalanceAlert)
                  .map(
                    (p) =>
                      `${p.label} (solde est. ${formatMicroCurrencyAmount(
                        p.remainingBalanceEur ?? 0,
                        currency,
                        language,
                      )} ≤ seuil ${formatMicroCurrencyAmount(
                        p.lowBalanceThresholdEur ?? 5,
                        currency,
                        language,
                      )})`,
                  )
                  .join(' · ')}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('providers')}
            className="px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white font-semibold text-[11px] shrink-0"
          >
            Gérer les soldes
          </button>
        </div>
      )}

      {notice && <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{notice}</p>}
      {error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}

      {/* TAB 1: 1ST-PARTY PROVIDERS */}
      {activeTab === 'providers' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          {providers.map((prov) => {
            const meta = DIRECT_AI_PROVIDERS.find((d) => d.provider === prov.provider);
            return (
              <div
                key={prov.provider}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <KeyRound className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                      {prov.label}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {meta?.competitivenessNote}
                    </div>
                  </div>
                  <a
                    href={prov.billingDashboardUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-sky-700 dark:text-sky-400 hover:underline inline-flex items-center gap-1 shrink-0"
                  >
                    Facturation directe <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular text-slate-600 dark:text-slate-400">
                  <span>
                    Statut :{' '}
                    <strong
                      className={
                        prov.status === 'verified'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : prov.hasKey
                          ? 'text-sky-700 dark:text-sky-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }
                    >
                      {prov.status === 'verified'
                        ? 'Vérifiée'
                        : prov.hasKey
                        ? `Configurée (${prov.keySource === 'env' ? 'Env' : 'Coffre'})`
                        : 'Clé requise'}
                    </strong>
                    {prov.hasKey && ` · ${prov.keyMasked}`}
                  </span>
                  <span>
                    Réserve due :{' '}
                    <strong className="text-slate-900 dark:text-slate-100">
                      {formatMicroCurrencyAmount(prov.providerReserveBalanceEur, currency, language)}
                    </strong>
                  </span>
                </div>

                {prov.lastError && (
                  <p className="text-[11px] text-red-600 dark:text-red-400">{prov.lastError}</p>
                )}

                <div className="flex flex-wrap gap-2">
                  <input
                    type="password"
                    value={providerKeyInputs[prov.provider] || ''}
                    onChange={(e) =>
                      setProviderKeyInputs((prev) => ({
                        ...prev,
                        [prov.provider]: e.target.value,
                      }))
                    }
                    placeholder={
                      prov.hasKey
                        ? 'Nouvelle clé API pour remplacer...'
                        : `Coller la clé API directe ${prov.provider}...`
                    }
                    className="flex-1 min-w-44 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                  />
                  <button
                    type="button"
                    disabled={busy || !(providerKeyInputs[prov.provider] || '').trim()}
                    onClick={() => handleSaveProviderKey(prov.provider)}
                    className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-40 text-white font-semibold"
                  >
                    Enregistrer
                  </button>
                  {prov.hasKey && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleTestProvider(prov.provider)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
                      >
                        Tester
                      </button>
                      {prov.keySource === 'admin_vault' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSaveProviderKey(prov.provider, true)}
                          className="px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          Retirer
                        </button>
                      )}
                    </>
                  )}
                </div>

                <label className="inline-flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prov.autoReserveEnabled}
                    onChange={(e) =>
                      handleSaveProviderKey(prov.provider, false, e.target.checked)
                    }
                    className="rounded border-slate-300 text-sky-700"
                  />
                  Ventilation automatique Just-in-Time du coût fournisseur vers sa réserve dédiée
                </label>

                <div className="pt-2.5 border-t border-slate-200/80 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                  <div>
                    <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                      Solde prépayé déclaré (€)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={providerBalances[prov.provider]?.prepaidBalanceEur ?? String(prov.prepaidBalanceEur ?? 0)}
                      onChange={(e) =>
                        setProviderBalances((prev) => ({
                          ...prev,
                          [prov.provider]: {
                            prepaidBalanceEur: e.target.value,
                            lowBalanceThresholdEur:
                              prev[prov.provider]?.lowBalanceThresholdEur ??
                              String(prov.lowBalanceThresholdEur ?? 5),
                          },
                        }))
                      }
                      className="w-full px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                      Seuil d’alerte critique (€)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={
                        providerBalances[prov.provider]?.lowBalanceThresholdEur ??
                        String(prov.lowBalanceThresholdEur ?? 5)
                      }
                      onChange={(e) =>
                        setProviderBalances((prev) => ({
                          ...prev,
                          [prov.provider]: {
                            prepaidBalanceEur:
                              prev[prov.provider]?.prepaidBalanceEur ??
                              String(prov.prepaidBalanceEur ?? 0),
                            lowBalanceThresholdEur: e.target.value,
                          },
                        }))
                      }
                      className="w-full px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                    />
                  </div>
                  <div className="flex flex-col items-stretch gap-1">
                    <div className="text-[10px] font-mono-tabular text-slate-500 flex items-center justify-between">
                      <span>Solde restant :</span>
                      <strong
                        className={
                          prov.isLowBalanceAlert
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }
                      >
                        {formatMicroCurrencyAmount(prov.remainingBalanceEur ?? 0, currency, language)}
                      </strong>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSaveProviderKey(prov.provider)}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium text-[11px]"
                    >
                      Enregistrer solde & seuil
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: MODEL CATALOG & PRICING */}
      {activeTab === 'models' && (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-slate-600 dark:text-slate-400">
              Classez d’abord les modèles les plus économiques et puissants (rang 1, 2, 3...) et ajustez librement vos prix fournisseurs, marges %, valeurs en crédits et fiabilité par métier.
            </p>
            <button
              type="button"
              onClick={startNewModel}
              className="px-3.5 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Ajouter un modèle 1re main
            </button>
          </div>

          {showEditor && (
            <form
              onSubmit={handleSaveModel}
              className="p-4 sm:p-5 rounded-xl border border-sky-300 dark:border-sky-800 bg-slate-50 dark:bg-slate-950 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
                <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                  {draftModel.id ? `Modifier : ${draftModel.displayName}` : 'Nouveau modèle partenaire 1re main'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowEditor(false)}
                  className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Fermer
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block font-medium mb-1">Fournisseur direct</label>
                  <select
                    value={draftModel.provider}
                    onChange={(e) =>
                      setDraftModel((d) => ({
                        ...d,
                        provider: e.target.value as DirectAiProvider,
                      }))
                    }
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    {DIRECT_AI_PROVIDERS.map((p) => (
                      <option key={p.provider} value={p.provider}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">ID technique modèle API</label>
                  <input
                    type="text"
                    required
                    value={draftModel.modelId}
                    onChange={(e) => setDraftModel((d) => ({ ...d, modelId: e.target.value }))}
                    placeholder="ex. deepseek-chat"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Nom affiché aux clients</label>
                  <input
                    type="text"
                    required
                    value={draftModel.displayName}
                    onChange={(e) => setDraftModel((d) => ({ ...d, displayName: e.target.value }))}
                    placeholder="ex. DeepSeek-V3 Économique"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-medium mb-1">Palier priorité</label>
                    <select
                      value={draftModel.priorityTier}
                      onChange={(e) =>
                        setDraftModel((d) => ({
                          ...d,
                          priorityTier: e.target.value as AiModelPriorityTier,
                        }))
                      }
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="best_value_power">Éco #1</option>
                      <option value="affordable_elite">Élite Abordable</option>
                      <option value="premium_frontier">Premium</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Rang</label>
                    <input
                      type="number"
                      min={1}
                      max={999}
                      value={draftModel.priorityRank}
                      onChange={(e) =>
                        setDraftModel((d) => ({ ...d, priorityRank: Number(e.target.value) || 1 }))
                      }
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                    />
                  </div>
                </div>
              </div>

              {/* Pricing & Margin settings */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div>
                  <label className="block font-medium mb-1">Coût In / 1M (€)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={draftModel.wholesaleInputPer1MTokensEur}
                    onChange={(e) =>
                      setDraftModel((d) => ({
                        ...d,
                        wholesaleInputPer1MTokensEur: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Coût Out / 1M (€)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={draftModel.wholesaleOutputPer1MTokensEur}
                    onChange={(e) =>
                      setDraftModel((d) => ({
                        ...d,
                        wholesaleOutputPer1MTokensEur: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Marge Admin (%)</label>
                  <input
                    type="number"
                    step="5"
                    min="0"
                    value={draftModel.markupPercent}
                    onChange={(e) =>
                      setDraftModel((d) => ({
                        ...d,
                        markupPercent: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">€/Crédit</label>
                  <input
                    type="number"
                    step="0.005"
                    min="0.005"
                    value={draftModel.eurPerCredit}
                    onChange={(e) =>
                      setDraftModel((d) => ({
                        ...d,
                        eurPerCredit: Number(e.target.value) || 0.04,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Forfait €/mission (opt.)</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    value={draftModel.overrideMissionPriceEur ?? ''}
                    onChange={(e) =>
                      setDraftModel((d) => ({
                        ...d,
                        overrideMissionPriceEur: e.target.value ? Number(e.target.value) : null,
                      }))
                    }
                    placeholder="Auto"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Forfait cr./mission (opt.)</label>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    value={draftModel.overrideMissionCredits ?? ''}
                    onChange={(e) =>
                      setDraftModel((d) => ({
                        ...d,
                        overrideMissionCredits: e.target.value ? Number(e.target.value) : null,
                      }))
                    }
                    placeholder="Auto"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                  />
                </div>
              </div>

              {/* Live economics simulator */}
              <div className="p-3 rounded-lg bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 flex flex-wrap items-center justify-between gap-3 text-[11px]">
                <span>
                  Coût fournisseur / mission :{' '}
                  <strong className="font-mono-tabular">
                    {formatMicroCurrencyAmount(
                      draftEconomics.wholesaleCostPerMissionEur,
                      currency,
                      language,
                    )}
                  </strong>
                </span>
                <span>
                  Prix client / mission :{' '}
                  <strong className="font-mono-tabular text-sky-800 dark:text-sky-300">
                    {formatDualCreditsAndCurrency(
                      draftEconomics.creditsPerMission,
                      draftEconomics.clientPricePerMissionEur,
                      currency,
                      language,
                    )}
                  </strong>
                </span>
                <span>
                  Bénéfice net / mission :{' '}
                  <strong className="font-mono-tabular text-emerald-700 dark:text-emerald-400">
                    {formatMicroCurrencyAmount(draftEconomics.netProfitPerMissionEur, currency, language)} ({draftEconomics.effectiveMarginPercent}%)
                  </strong>
                </span>
                <span>
                  Est. 40 missions/mois :{' '}
                  <strong className="font-mono-tabular">
                    {formatDualCreditsAndCurrency(
                      draftEconomics.monthlyCredits,
                      draftEconomics.monthlyClientPriceEur,
                      currency,
                      language,
                    )}
                  </strong>
                </span>
              </div>

              {/* Reliability by domain */}
              <div>
                <div className="font-medium mb-1.5">Fiabilité par métier (%)</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {ALL_DOMAINS.map((dom) => (
                    <label
                      key={dom}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                    >
                      <span className="truncate text-[11px]">{ROLE_DOMAIN_LABELS[dom].split(',')[0]}</span>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={draftModel.reliabilityByDomain[dom] ?? 90}
                        onChange={(e) =>
                          setDraftModel((d) => ({
                            ...d,
                            reliabilityByDomain: {
                              ...d.reliabilityByDomain,
                              [dom]: Math.max(1, Math.min(100, Number(e.target.value) || 90)),
                            },
                          }))
                        }
                        className="w-14 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 font-mono-tabular text-right"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="space-y-2">
                  <label className="block font-medium">Résumé des points forts (affiché au client)</label>
                  <input
                    type="text"
                    value={draftModel.strengthsSummary}
                    onChange={(e) =>
                      setDraftModel((d) => ({ ...d, strengthsSummary: e.target.value }))
                    }
                    placeholder="Ex. : Excellent pour coder à coût très réduit."
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <label className="block font-medium">Limites éventuelles (optionnel)</label>
                  <input
                    type="text"
                    value={draftModel.limitationsNote || ''}
                    onChange={(e) =>
                      setDraftModel((d) => ({ ...d, limitationsNote: e.target.value }))
                    }
                    placeholder="Ex. : Pas de génération vidéo directe."
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="font-medium">Compétences affichées pour un domaine</label>
                    <select
                      value={skillDomain}
                      onChange={(e) => {
                        const nextDom = e.target.value as AiRoleDomain;
                        setDraftModel((d) => ({
                          ...d,
                          roleSkillsByDomain: {
                            ...d.roleSkillsByDomain,
                            [skillDomain]: skillText
                              .split('\n')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          },
                        }));
                        setSkillDomain(nextDom);
                        setSkillText((draftModel.roleSkillsByDomain?.[nextDom] || []).join('\n'));
                      }}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                    >
                      {ALL_DOMAINS.map((dom) => (
                        <option key={dom} value={dom}>
                          {ROLE_DOMAIN_LABELS[dom]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    rows={3}
                    value={skillText}
                    onChange={(e) => setSkillText(e.target.value)}
                    placeholder="Une compétence par ligne..."
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="flex flex-wrap gap-4">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftModel.isEnabled}
                      onChange={(e) =>
                        setDraftModel((d) => ({ ...d, isEnabled: e.target.checked }))
                      }
                    />
                    Actif dans le catalogue client
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftModel.isDefaultPlatform}
                      onChange={(e) =>
                        setDraftModel((d) => ({ ...d, isDefaultPlatform: e.target.checked }))
                      }
                    />
                    Modèle automatique par défaut
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold"
                >
                  Enregistrer le modèle
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            {models.map((m) => {
              const econ = computeModelMissionEconomics(m, 40);
              return (
                <div
                  key={m.id}
                  className={`p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                    m.isEnabled
                      ? 'bg-white dark:bg-slate-900'
                      : 'bg-slate-50/70 dark:bg-slate-950/50 opacity-65'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tabular text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                        #{m.priorityRank}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {m.displayName}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-slate-500">
                        ({m.modelId}) · {m.providerLabel}
                      </span>
                      {m.isDefaultPlatform && (
                        <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          · Défaut Auto
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5 font-mono-tabular">
                      <span>{PRIORITY_TIER_LABELS[m.priorityTier]}</span>
                      <span>· Fournisseur: {m.wholesaleInputPer1MTokensEur}€ / {m.wholesaleOutputPer1MTokensEur}€ (1M)</span>
                      <span>· Marge: {m.markupPercent}% ({econ.effectiveMarginPercent}% net)</span>
                      <span>
                        · Client/mission:{' '}
                        <strong className="text-slate-900 dark:text-slate-100">
                          {formatDualCreditsAndCurrency(
                            econ.creditsPerMission,
                            econ.clientPricePerMissionEur,
                            currency,
                            language,
                          )}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleQuickModelPatch(m, { isEnabled: !m.isEnabled })}
                      className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {m.isEnabled ? 'Désactiver' : 'Activer'}
                    </button>
                    {!m.isDefaultPlatform && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleQuickModelPatch(m, { isDefaultPlatform: true })}
                        className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        Défaut
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => startEditModel(m)}
                      className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                    >
                      <Pencil className="w-3 h-3" /> Éditer
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDeleteModel(m.id, m.displayName)}
                      className="p-1.5 rounded text-slate-400 hover:text-red-600"
                      title="Supprimer ce modèle"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: JUST-IN-TIME SPLIT LEDGER */}
      {activeTab === 'ledger' && (
        <div className="space-y-4 text-xs">
          <div className="p-3.5 rounded-xl border border-sky-200 dark:border-sky-900 bg-sky-50/60 dark:bg-sky-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="font-semibold text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
                <Landmark className="w-4 h-4" />
                Comptabilité Just-in-Time : Zéro avance de trésorerie
              </div>
              <p className="text-[11px] text-sky-800 dark:text-sky-300">
                À chaque mission exécutée par un client, le système isole instantanément la part fournisseur (<strong>Réserve à provisionner</strong>) de votre <strong>Bénéfice Net</strong>. Vous ne rechargez le compte fournisseur qu’à partir des paiements déjà encaissés.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={busy}
                onClick={() => loadAll()}
                className="px-3 py-1.5 rounded-lg border border-sky-300 dark:border-sky-800 bg-white dark:bg-slate-900 font-medium inline-flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Actualiser
              </button>
              {(finance?.totalSupplierReservePendingEur || 0) > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSettleReserve()}
                  className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center gap-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Tout marquer provisionné
                </button>
              )}
            </div>
          </div>

          {!finance ? (
            <div className="py-6 flex items-center gap-2 text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" /> Chargement du grand livre IA...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40">
                  <div className="text-[11px] text-slate-500">Total encaissé clients ({finance.totalExecutions} exéc.)</div>
                  <div className="text-lg font-display font-bold font-mono-tabular mt-1 text-slate-900 dark:text-slate-100">
                    {formatMicroCurrencyAmount(finance.totalGrossClientEur, currency, language)}
                  </div>
                </div>
                <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/20">
                  <div className="text-[11px] text-amber-800 dark:text-amber-300">Réserve fournisseur à provisionner</div>
                  <div className="text-lg font-display font-bold font-mono-tabular mt-1 text-amber-900 dark:text-amber-200">
                    {formatMicroCurrencyAmount(finance.totalSupplierReservePendingEur, currency, language)}
                  </div>
                </div>
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40">
                  <div className="text-[11px] text-slate-500">Déjà provisionné chez fournisseurs</div>
                  <div className="text-lg font-display font-bold font-mono-tabular mt-1 text-slate-900 dark:text-slate-100">
                    {formatMicroCurrencyAmount(finance.totalSupplierSettledEur, currency, language)}
                  </div>
                </div>
                <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20">
                  <div className="text-[11px] text-emerald-800 dark:text-emerald-300">
                    Bénéfice Net Entreprise ({finance.averageMarginPercent}%)
                  </div>
                  <div className="text-lg font-display font-bold font-mono-tabular mt-1 text-emerald-800 dark:text-emerald-300">
                    {formatMicroCurrencyAmount(finance.totalNetProfitEur, currency, language)}
                  </div>
                </div>
              </div>

              {/* Per-provider breakdown */}
              <div className="space-y-2">
                <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                  Ventilation par fournisseur direct
                </h3>
                {finance.byProvider.length === 0 ? (
                  <p className="text-slate-500">Aucune exécution IA enregistrée dans le grand livre pour le moment.</p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                    {finance.byProvider.map((bp) => {
                      const meta = DIRECT_AI_PROVIDERS.find((d) => d.provider === bp.provider);
                      return (
                        <div
                          key={bp.provider}
                          className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white dark:bg-slate-900"
                        >
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                              <Cpu className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
                              {bp.label} · <span className="font-mono-tabular font-normal text-slate-500">{bp.executionsCount} exéc.</span>
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-400 font-mono-tabular mt-0.5">
                              Encaissé : {formatMicroCurrencyAmount(bp.grossClientAmountEur, currency, language)} · Réserve due :{' '}
                              <strong className="text-amber-700 dark:text-amber-400">
                                {formatMicroCurrencyAmount(bp.supplierReservePendingEur, currency, language)}
                              </strong>{' '}
                              · Bénéfice net :{' '}
                              <strong className="text-emerald-700 dark:text-emerald-400">
                                {formatMicroCurrencyAmount(bp.netProfitEur, currency, language)}
                              </strong>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {meta && (
                              <a
                                href={meta.billingDashboardUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                              >
                                Recharger <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                            {bp.supplierReservePendingEur > 0 && bp.provider !== 'byom' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleSettleReserve(bp.provider as DirectAiProvider)}
                                className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
                              >
                                Marquer provisionné
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Recent transactions */}
              {finance.recentEntries.length > 0 && (
                <div className="space-y-2">
                  <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                    Dernières opérations de répartition ({finance.recentEntries.length})
                  </h3>
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-500">
                          <th className="py-2 px-3">Date</th>
                          <th className="py-2 px-3">Agent / Modèle</th>
                          <th className="py-2 px-3">Tokens</th>
                          <th className="py-2 px-3">Client</th>
                          <th className="py-2 px-3">Part Fournisseur</th>
                          <th className="py-2 px-3">Bénéfice Net</th>
                          <th className="py-2 px-3">Statut</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {finance.recentEntries.slice(0, 20).map((entry) => (
                          <tr key={entry.id}>
                            <td className="py-2 px-3 font-mono-tabular whitespace-nowrap text-slate-500">
                              {new Date(entry.createdAt).toLocaleString()}
                            </td>
                            <td className="py-2 px-3">
                              <div className="font-medium text-slate-900 dark:text-slate-100">
                                {entry.agentName || 'Agent'}
                              </div>
                              <div className="text-slate-500 font-mono-tabular">
                                {entry.provider} · {entry.modelId}
                              </div>
                            </td>
                            <td className="py-2 px-3 font-mono-tabular text-slate-600 dark:text-slate-400">
                              {entry.tokensInput} / {entry.tokensOutput}
                            </td>
                            <td className="py-2 px-3 font-mono-tabular">
                              {formatDualCreditsAndCurrency(
                                entry.creditsCharged,
                                entry.grossClientAmountEur,
                                currency,
                                language,
                              )}
                            </td>
                            <td className="py-2 px-3 font-mono-tabular text-amber-700 dark:text-amber-400">
                              {formatMicroCurrencyAmount(entry.supplierReserveEur, currency, language)}
                            </td>
                            <td className="py-2 px-3 font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                              {formatMicroCurrencyAmount(entry.netProfitEur, currency, language)}
                            </td>
                            <td className="py-2 px-3 font-mono-tabular text-slate-500">
                              {entry.settlementStatus === 'settled_to_supplier'
                                ? 'Provisionné'
                                : entry.settlementStatus === 'byom_zero_cost'
                                ? 'BYOM (0€)'
                                : 'Réserve à régler'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
