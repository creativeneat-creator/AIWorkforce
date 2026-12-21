import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  ExternalLink,
  Film,
  HardDrive,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Music,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Box,
  Mic,
} from 'lucide-react';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import {
  formatDualCreditsAndCurrency,
  formatMicroCurrencyAmount,
  type SupportedCurrency,
} from '../lib/localeCurrency';
import {
  estimateMediaJobCost,
  MEDIA_DOMAIN_META,
  MEDIA_TIER_LABELS,
  type MediaAiDomain,
  type MediaAiModelSpec,
  type MediaAiProviderId,
} from '../shared/mediaAiCatalog';

interface AdminMediaProviderStatus {
  provider: MediaAiProviderId;
  label: string;
  portalUrl: string;
  envVarHint: string;
  hasKey: boolean;
  source: 'admin_vault' | 'env' | 'none';
  keyMasked: string;
}

interface AdminMediaStorageOverview {
  primaryDefault: 'backblaze_b2';
  secondaryFallback: 'cloudflare_r2';
  activeUploadProvider: 'backblaze_b2' | 'cloudflare_r2' | null;
  supabaseMediaBlocked: true;
  backblazeConfigured: boolean;
  cloudflareConfigured: boolean;
  backblazeEnabled: boolean;
  cloudflareEnabled: boolean;
  retentionDaysDefault: number;
}

interface ModelRowDraft {
  isEnabled: boolean;
  wholesaleCostEurPerUnit: string;
  markupPercent: string;
  eurPerCredit: string;
}

interface AdminMediaAiPanelProps {
  organizationId: string;
  currency?: SupportedCurrency;
  onUpdated?: () => Promise<void> | void;
}

const DOMAIN_ORDER: MediaAiDomain[] = [
  'image',
  'video',
  'avatar_lipsync',
  'model_3d',
  'music',
  'voice_edit',
];

function getDomainIcon(domain: MediaAiDomain) {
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

export const AdminMediaAiPanel: React.FC<AdminMediaAiPanelProps> = ({
  organizationId,
  currency = 'EUR',
  onUpdated,
}) => {
  const [providers, setProviders] = useState<AdminMediaProviderStatus[]>([]);
  const [models, setModels] = useState<MediaAiModelSpec[]>([]);
  const [storage, setStorage] = useState<AdminMediaStorageOverview | null>(null);
  const [drafts, setDrafts] = useState<Record<string, ModelRowDraft>>({});
  const [keyInputs, setKeyInputs] = useState<Record<string, string>>({});
  const [domainFilter, setDomainFilter] = useState<MediaAiDomain | 'all'>('all');
  const [globalEurPerCredit, setGlobalEurPerCredit] = useState('0.04');
  const [loading, setLoading] = useState(false);
  const [savingModelId, setSavingModelId] = useState<string | null>(null);
  const [savingProvider, setSavingProvider] = useState<string | null>(null);
  const [cleaningUp, setCleaningUp] = useState(false);
  const [applyingRate, setApplyingRate] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function syncDrafts(list: MediaAiModelSpec[]) {
    const next: Record<string, ModelRowDraft> = {};
    for (const m of list) {
      next[m.id] = {
        isEnabled: m.isEnabled,
        wholesaleCostEurPerUnit: String(m.wholesaleCostEurPerUnit),
        markupPercent: String(m.markupPercent),
        eurPerCredit: String(m.eurPerCredit || 0.04),
      };
    }
    setDrafts(next);
  }

  async function loadConfig() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        providers: AdminMediaProviderStatus[];
        models: MediaAiModelSpec[];
        storage: AdminMediaStorageOverview;
      }>(`/api/media-studio/admin/config?organizationId=${encodeURIComponent(organizationId)}`);
      const nextModels = res.models || [];
      setProviders(res.providers || []);
      setModels(nextModels);
      setStorage(res.storage || null);
      syncDrafts(nextModels);
      const firstPaid = nextModels.find((m) => m.provider !== 'local_script');
      if (firstPaid?.eurPerCredit) {
        setGlobalEurPerCredit(String(firstPaid.eurPerCredit));
      }
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors du chargement de la configuration Studio Média IA.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadConfig();
  }, [organizationId]);

  function updateDraft(modelId: string, patch: Partial<ModelRowDraft>) {
    setDrafts((prev) => ({
      ...prev,
      [modelId]: {
        ...(prev[modelId] || {
          isEnabled: true,
          wholesaleCostEurPerUnit: '0',
          markupPercent: '0',
          eurPerCredit: '0.04',
        }),
        ...patch,
      },
    }));
  }

  function isDirty(m: MediaAiModelSpec): boolean {
    const d = drafts[m.id];
    if (!d) return false;
    return (
      d.isEnabled !== m.isEnabled ||
      Number(d.wholesaleCostEurPerUnit) !== m.wholesaleCostEurPerUnit ||
      Number(d.markupPercent) !== m.markupPercent ||
      Number(d.eurPerCredit) !== (m.eurPerCredit || 0.04)
    );
  }

  async function handleSaveProviderKey(providerId: 'fal_ai' | 'replicate') {
    const apiKey = (keyInputs[providerId] || '').trim();
    if (!apiKey) return;
    setSavingProvider(providerId);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/media-studio/admin/provider', {
        method: 'POST',
        body: JSON.stringify({ organizationId, provider: providerId, apiKey }),
      });
      setKeyInputs((prev) => ({ ...prev, [providerId]: '' }));
      setNotice(`Clé ${providerId === 'fal_ai' ? 'fal.ai' : 'Replicate'} enregistrée et chiffrée dans le coffre-fort serveur.`);
      await loadConfig();
      await onUpdated?.();
    } catch (err: any) {
      setError(err?.message || 'Impossible de sauvegarder cette clé API.');
    } finally {
      setSavingProvider(null);
    }
  }

  async function handleSaveModel(m: MediaAiModelSpec) {
    const d = drafts[m.id];
    if (!d) return;
    const wholesale = Number(d.wholesaleCostEurPerUnit);
    const markup = Number(d.markupPercent);
    const eurPerCredit = Number(d.eurPerCredit);
    if (Number.isNaN(wholesale) || wholesale < 0) {
      setError(`Coût fournisseur invalide pour ${m.shortLabel}.`);
      return;
    }
    if (Number.isNaN(markup) || markup < 0) {
      setError(`Marge (%) invalide pour ${m.shortLabel}.`);
      return;
    }
    if (Number.isNaN(eurPerCredit) || eurPerCredit < 0.005) {
      setError(`La valeur d'un crédit doit être >= 0,005 € pour ${m.shortLabel}.`);
      return;
    }
    setSavingModelId(m.id);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        model: MediaAiModelSpec;
      }>('/api/media-studio/admin/model-pricing', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          modelId: m.id,
          isEnabled: d.isEnabled,
          wholesaleCostEurPerUnit: wholesale,
          markupPercent: markup,
          eurPerCredit,
        }),
      });
      setModels((prev) => prev.map((row) => (row.id === m.id ? res.model : row)));
      updateDraft(m.id, {
        isEnabled: res.model.isEnabled,
        wholesaleCostEurPerUnit: String(res.model.wholesaleCostEurPerUnit),
        markupPercent: String(res.model.markupPercent),
        eurPerCredit: String(res.model.eurPerCredit || 0.04),
      });
      setNotice(`Tarification mise à jour pour ${m.displayName}.`);
      await onUpdated?.();
    } catch (err: any) {
      setError(err?.message || 'Mise à jour tarifaire impossible.');
    } finally {
      setSavingModelId(null);
    }
  }

  async function handleToggleEnabled(m: MediaAiModelSpec) {
    const nextEnabled = !(drafts[m.id]?.isEnabled ?? m.isEnabled);
    updateDraft(m.id, { isEnabled: nextEnabled });
    setSavingModelId(m.id);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; model: MediaAiModelSpec }>(
        '/api/media-studio/admin/model-pricing',
        {
          method: 'POST',
          body: JSON.stringify({
            organizationId,
            modelId: m.id,
            isEnabled: nextEnabled,
          }),
        },
      );
      setModels((prev) => prev.map((row) => (row.id === m.id ? res.model : row)));
      setNotice(
        `${m.displayName} ${nextEnabled ? 'activé' : 'désactivé'} dans le catalogue officiel et le Studio Média IA.`,
      );
      await onUpdated?.();
    } catch (err: any) {
      updateDraft(m.id, { isEnabled: m.isEnabled });
      setError(err?.message || 'Impossible de modifier le statut du modèle.');
    } finally {
      setSavingModelId(null);
    }
  }

  async function handleApplyGlobalEurPerCredit() {
    const rate = Number(globalEurPerCredit);
    if (Number.isNaN(rate) || rate < 0.005) {
      setError('Indiquez une valeur de crédit valide (>= 0,005 €).');
      return;
    }
    const targets = models.filter((m) => m.provider !== 'local_script');
    if (targets.length === 0) return;
    setApplyingRate(true);
    setError(null);
    setNotice(null);
    try {
      const updatedMap = new Map<string, MediaAiModelSpec>();
      for (const m of targets) {
        const res = await apiFetch<{ ok: boolean; model: MediaAiModelSpec }>(
          '/api/media-studio/admin/model-pricing',
          {
            method: 'POST',
            body: JSON.stringify({
              organizationId,
              modelId: m.id,
              eurPerCredit: rate,
            }),
          },
        );
        updatedMap.set(m.id, res.model);
      }
      const nextList = models.map((m) => updatedMap.get(m.id) || m);
      setModels(nextList);
      syncDrafts(nextList);
      setNotice(`Taux global ${rate.toFixed(3)} € / crédit appliqué à ${targets.length} modèles payants.`);
      await onUpdated?.();
    } catch (err: any) {
      setError(err?.message || 'Impossible d’appliquer le taux global.');
    } finally {
      setApplyingRate(false);
    }
  }

  async function handleCleanupExpired() {
    setCleaningUp(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; removedCount?: number; freedBytes?: number }>(
        '/api/media-studio/admin/cleanup',
        {
          method: 'POST',
          body: JSON.stringify({ organizationId }),
        },
      );
      const freedMb = res.freedBytes ? (res.freedBytes / (1024 * 1024)).toFixed(2) : '0';
      setNotice(
        `Purge terminée : ${res.removedCount ?? 0} brouillon(s) expiré(s) supprimé(s) (${freedMb} Mo libérés).`,
      );
    } catch (err: any) {
      setError(err?.message || 'Échec de la purge automatique.');
    } finally {
      setCleaningUp(false);
    }
  }

  const filteredModels = useMemo(() => {
    if (domainFilter === 'all') return models;
    return models.filter((m) => m.domain === domainFilter);
  }, [models, domainFilter]);

  const activeCount = useMemo(() => models.filter((m) => m.isEnabled).length, [models]);
  const paidCount = useMemo(
    () => models.filter((m) => m.provider !== 'local_script' && m.isEnabled).length,
    [models],
  );

  return (
    <div className="space-y-5">
      {/* Header Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Film className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            Modèles Médias, 3D & Audio · Coûts, Marges & Crédits
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Activez ou désactivez chaque modèle, ajustez le coût fournisseur, la marge (%) et la valeur en euros du crédit. Les tarifs clients se recalculent instantanément dans le catalogue officiel et le Studio Média IA.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadConfig()}
          disabled={loading}
          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 self-start shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualiser
        </button>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline shrink-0">
            Fermer
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs font-medium text-red-800 dark:text-red-300 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline shrink-0">
            Fermer
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] text-slate-500">Modèles médias actifs</div>
          <div className="font-mono-tabular text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
            {activeCount} / {models.length}
          </div>
          <div className="text-[11px] text-slate-500">
            {paidCount} payant(s) · {Math.max(0, activeCount - paidCount)} gratuit(s) (0 cr.)
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5">
          <div className="text-[11px] text-slate-500 flex items-center gap-1">
            <Coins className="w-3.5 h-3.5 text-amber-600" />
            Taux global (€ / crédit média)
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              step="0.005"
              min="0.005"
              value={globalEurPerCredit}
              onChange={(e) => setGlobalEurPerCredit(e.target.value)}
              className="w-24 px-2 py-1 text-xs font-mono-tabular rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <button
              type="button"
              onClick={() => void handleApplyGlobalEurPerCredit()}
              disabled={applyingRate || loading}
              className="px-2.5 py-1 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-[11px] font-semibold inline-flex items-center gap-1"
            >
              {applyingRate && <Loader2 className="w-3 h-3 animate-spin" />}
              Appliquer à tous
            </button>
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between gap-2">
          <div>
            <div className="text-[11px] text-slate-500 flex items-center gap-1">
              <HardDrive className="w-3.5 h-3.5 text-emerald-600" />
              <span>Stockage média & rétention</span>
            </div>
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {storage?.activeUploadProvider === 'backblaze_b2'
                ? 'Backblaze B2 (principal) · R2 sec.'
                : storage?.activeUploadProvider === 'cloudflare_r2'
                  ? 'Cloudflare R2 (secours actif)'
                  : 'Non configuré'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleCleanupExpired()}
            disabled={cleaningUp}
            className="self-start px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5"
          >
            {cleaningUp ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Trash2 className="w-3 h-3 text-slate-500" />
            )}
            Purger brouillons &gt; {storage?.retentionDaysDefault ?? 14} j
          </button>
        </div>
      </div>

      {/* API Keys Vault Section */}
      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
          <KeyRound className="w-4 h-4 text-amber-600" />
          Clés API Fournisseurs Médias (chiffrées côté serveur)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {providers.map((p) => {
            const isEditable = p.provider === 'fal_ai' || p.provider === 'replicate';
            return (
              <div
                key={p.provider}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {p.label}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono-tabular">
                      {p.hasKey ? (
                        <span className="text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Actif ({p.keyMasked} ·{' '}
                          {p.source === 'admin_vault' ? 'coffre-fort' : 'env'})
                        </span>
                      ) : (
                        <span>Non configuré · variable {p.envVarHint}</span>
                      )}
                    </div>
                  </div>
                  {p.portalUrl && (
                    <a
                      href={p.portalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] text-sky-700 dark:text-sky-400 hover:underline inline-flex items-center gap-1 shrink-0"
                    >
                      Clé <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                {isEditable && (
                  <div className="flex items-center gap-2">
                    <input
                      type="password"
                      value={keyInputs[p.provider] || ''}
                      onChange={(e) =>
                        setKeyInputs((prev) => ({ ...prev, [p.provider]: e.target.value }))
                      }
                      placeholder={
                        p.provider === 'fal_ai'
                          ? 'Nouvelle clé fal.ai (stockée chiffrée)'
                          : 'Nouveau token Replicate (stocké chiffré)'
                      }
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveProviderKey(p.provider as 'fal_ai' | 'replicate')}
                      disabled={savingProvider === p.provider || !(keyInputs[p.provider] || '').trim()}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-sky-700 hover:opacity-90 disabled:opacity-40 text-white text-xs font-semibold shrink-0 inline-flex items-center gap-1"
                    >
                      {savingProvider === p.provider ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ShieldCheck className="w-3.5 h-3.5" />
                      )}
                      Enregistrer
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Domain Filter Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setDomainFilter('all')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
            domainFilter === 'all'
              ? 'bg-sky-700 text-white border-sky-700'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50'
          }`}
        >
          Tous ({models.length})
        </button>
        {DOMAIN_ORDER.map((domain) => {
          const count = models.filter((m) => m.domain === domain).length;
          const Icon = getDomainIcon(domain);
          return (
            <button
              key={domain}
              type="button"
              onClick={() => setDomainFilter(domain)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors ${
                domainFilter === domain
                  ? 'bg-sky-700 text-white border-sky-700'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {MEDIA_DOMAIN_META[domain].shortLabel} ({count})
            </button>
          );
        })}
      </div>

      {/* Pricing & Margin Table */}
      {loading && models.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Chargement des modèles médias...
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto thin-h-scrollbar">
            <table className="w-full text-left border-collapse text-xs min-w-[820px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                  <th className="py-2.5 px-3">Modèle & Catégorie</th>
                  <th className="py-2.5 px-2">Coût fourn. (€/u)</th>
                  <th className="py-2.5 px-2">Marge (%)</th>
                  <th className="py-2.5 px-2">€/crédit</th>
                  <th className="py-2.5 px-2">Prix client estimé</th>
                  <th className="py-2.5 px-2">Réserve / Profit net</th>
                  <th className="py-2.5 px-2 text-center">Actif</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredModels.map((m) => {
                  const d = drafts[m.id] || {
                    isEnabled: m.isEnabled,
                    wholesaleCostEurPerUnit: String(m.wholesaleCostEurPerUnit),
                    markupPercent: String(m.markupPercent),
                    eurPerCredit: String(m.eurPerCredit || 0.04),
                  };
                  const isFree = m.provider === 'local_script';
                  const previewModel: MediaAiModelSpec = {
                    ...m,
                    isEnabled: d.isEnabled,
                    wholesaleCostEurPerUnit: isFree ? 0 : Math.max(0, Number(d.wholesaleCostEurPerUnit) || 0),
                    markupPercent: isFree ? 0 : Math.max(0, Number(d.markupPercent) || 0),
                    eurPerCredit: Math.max(0.005, Number(d.eurPerCredit) || 0.04),
                  };
                  const previewQuote = estimateMediaJobCost(previewModel, m.defaultUnits);
                  const dirty = isDirty(m);
                  const saving = savingModelId === m.id;
                  const unitLabel = MEDIA_DOMAIN_META[m.domain]?.unitLabel || m.unit;

                  return (
                    <tr
                      key={m.id}
                      className={`transition-colors ${
                        !d.isEnabled ? 'opacity-60 bg-slate-50/40 dark:bg-slate-950/30' : ''
                      }`}
                    >
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {m.displayName}
                        </div>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span>{MEDIA_DOMAIN_META[m.domain].shortLabel}</span>
                          <span>·</span>
                          <span className="uppercase">{MEDIA_TIER_LABELS[m.tier]}</span>
                          <span>·</span>
                          <span className="font-mono-tabular">.{m.outputFormat}</span>
                          <span>·</span>
                          <span>
                            défaut {m.defaultUnits} {unitLabel}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-2">
                        {isFree ? (
                          <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                            0 € (local)
                          </span>
                        ) : (
                          <input
                            type="number"
                            step="0.005"
                            min="0"
                            value={d.wholesaleCostEurPerUnit}
                            onChange={(e) =>
                              updateDraft(m.id, { wholesaleCostEurPerUnit: e.target.value })
                            }
                            className="w-20 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono-tabular"
                          />
                        )}
                      </td>

                      <td className="py-3 px-2">
                        {isFree ? (
                          <span className="text-[11px] text-slate-400">—</span>
                        ) : (
                          <input
                            type="number"
                            step="10"
                            min="0"
                            value={d.markupPercent}
                            onChange={(e) => updateDraft(m.id, { markupPercent: e.target.value })}
                            className="w-16 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono-tabular"
                          />
                        )}
                      </td>

                      <td className="py-3 px-2">
                        {isFree ? (
                          <span className="text-[11px] text-slate-400">—</span>
                        ) : (
                          <input
                            type="number"
                            step="0.005"
                            min="0.005"
                            value={d.eurPerCredit}
                            onChange={(e) => updateDraft(m.id, { eurPerCredit: e.target.value })}
                            className="w-16 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono-tabular"
                          />
                        )}
                      </td>

                      <td className="py-3 px-2 font-mono-tabular whitespace-nowrap">
                        {isFree ? (
                          <span className="font-bold text-emerald-700 dark:text-emerald-400">
                            Gratuit · 0 cr.
                          </span>
                        ) : (
                          <div>
                            <div className="font-bold text-sky-700 dark:text-sky-400">
                              {formatDualCreditsAndCurrency(
                                previewQuote.creditsRequired,
                                previewQuote.clientPriceEur,
                                currency,
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              pour {previewQuote.units} {unitLabel}
                            </div>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-2 font-mono-tabular whitespace-nowrap">
                        {isFree ? (
                          <span className="text-[11px] text-slate-400">0 € / 0 €</span>
                        ) : (
                          <div className="text-[11px]">
                            <div className="text-slate-600 dark:text-slate-400">
                              Rés.: {formatMicroCurrencyAmount(previewQuote.supplierReserveEur, currency)}
                            </div>
                            <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                              Net: {formatMicroCurrencyAmount(previewQuote.netProfitEur, currency)}
                            </div>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-2 text-center">
                        <input
                          type="checkbox"
                          checked={d.isEnabled}
                          disabled={saving}
                          onChange={() => void handleToggleEnabled(m)}
                          aria-label={`Activer ${m.displayName}`}
                          className="w-4 h-4 accent-sky-700 rounded cursor-pointer"
                        />
                      </td>

                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => void handleSaveModel(m)}
                          disabled={saving || !dirty}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                            dirty
                              ? 'bg-sky-700 hover:bg-sky-800 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          {saving ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Save className="w-3 h-3" />
                          )}
                          Enregistrer
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
