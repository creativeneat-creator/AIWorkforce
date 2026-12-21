import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  CheckCircle2,
  Download,
  Film,
  HardDrive,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Mic,
  Music2,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
  UserCheck,
  AlertCircle,
} from 'lucide-react';
import type { AgentRecord, UiMode } from '../shared/types';
import {
  estimateMediaJobCost,
  MEDIA_DOMAIN_META,
  MEDIA_TIER_LABELS,
  type MediaAiDomain,
  type MediaAiModelSpec,
  type MediaGenerationJobRecord,
} from '../shared/mediaAiCatalog';
import { apiFetch } from '../lib/supabaseClient';

interface MediaModelWithRuntime extends MediaAiModelSpec {
  quoteDefault?: ReturnType<typeof estimateMediaJobCost>;
  providerReady?: boolean;
}

interface StorageOverview {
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

interface AdminProviderStatus {
  provider: string;
  label: string;
  portalUrl: string;
  envVarHint: string;
  hasKey: boolean;
  source: string;
  keyMasked: string;
}

interface MediaAiStudioPanelProps {
  organizationId: string;
  uiMode: UiMode;
  agents: AgentRecord[];
  onRefreshWorkspace: () => Promise<void>;
}

const DOMAIN_ORDER: Array<{
  id: MediaAiDomain;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'image', label: 'Images HD', icon: ImageIcon },
  { id: 'video', label: 'Vidéos IA', icon: Film },
  { id: 'avatar_lipsync', label: 'Avatar IA', icon: UserCheck },
  { id: 'model_3d', label: '3D & GLB', icon: Box },
  { id: 'music', label: 'Musique', icon: Music2 },
  { id: 'voice_edit', label: 'Voix & Montage', icon: Mic },
];

const ASPECT_RATIOS = ['16:9', '9:16', '1:1', '4:3'] as const;

export const MediaAiStudioPanel: React.FC<MediaAiStudioPanelProps> = ({
  organizationId,
  agents,
  onRefreshWorkspace,
}) => {
  const [domain, setDomain] = useState<MediaAiDomain>('image');
  const [models, setModels] = useState<MediaModelWithRuntime[]>([]);
  const [jobs, setJobs] = useState<MediaGenerationJobRecord[]>([]);
  const [storage, setStorage] = useState<StorageOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedModelId, setSelectedModelId] = useState<string>('');
  const [selectedAgentId, setSelectedAgentId] = useState<string>(agents[0]?.id || '');
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<string>('16:9');
  const [units, setUnits] = useState<number>(1);
  const [sourceImageUrl, setSourceImageUrl] = useState('');
  const [sourceAudioUrl, setSourceAudioUrl] = useState('');
  const [sourceVideoUrl, setSourceVideoUrl] = useState('');
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [uploadingSource, setUploadingSource] = useState<'image' | 'audio' | 'video' | null>(null);
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Admin modal/section state (only populated if user is admin)
  const [showAdmin, setShowAdmin] = useState(false);
  const [adminAllowed, setAdminAllowed] = useState(false);
  const [adminProviders, setAdminProviders] = useState<AdminProviderStatus[]>([]);
  const [adminModels, setAdminModels] = useState<MediaAiModelSpec[]>([]);
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({});
  const [savingAdmin, setSavingAdmin] = useState<string | null>(null);
  const [cleanupResult, setCleanupResult] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingUploadKind = useRef<'image' | 'audio' | 'video'>('image');

  const loadCatalog = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        models: MediaModelWithRuntime[];
        storage: StorageOverview;
        jobs: MediaGenerationJobRecord[];
      }>(`/api/media-studio/catalog?organizationId=${encodeURIComponent(organizationId)}`);
      setModels(res.models || []);
      setStorage(res.storage || null);
      setJobs(res.jobs || []);
    } catch (err: any) {
      setError(err?.message || 'Erreur de chargement du Studio Média IA.');
    } finally {
      setLoading(false);
    }
  };

  const tryLoadAdminConfig = async () => {
    try {
      const res = await apiFetch<{
        providers: AdminProviderStatus[];
        models: MediaAiModelSpec[];
      }>(`/api/media-studio/admin/config?organizationId=${encodeURIComponent(organizationId)}`);
      setAdminProviders(res.providers || []);
      setAdminModels(res.models || []);
      setAdminAllowed(true);
    } catch {
      setAdminAllowed(false);
    }
  };

  useEffect(() => {
    void loadCatalog();
    void tryLoadAdminConfig();
  }, [organizationId]);

  const domainModels = useMemo(
    () => models.filter((m) => m.domain === domain),
    [models, domain],
  );

  useEffect(() => {
    if (domainModels.length === 0) return;
    if (!domainModels.some((m) => m.id === selectedModelId)) {
      const preferred = domainModels.find((m) => m.isDefaultForDomain) || domainModels[0];
      setSelectedModelId(preferred.id);
      setUnits(preferred.defaultUnits);
    }
  }, [domainModels, selectedModelId]);

  const activeModel = useMemo(
    () => domainModels.find((m) => m.id === selectedModelId) || domainModels[0] || null,
    [domainModels, selectedModelId],
  );

  const liveQuote = useMemo(
    () => (activeModel ? estimateMediaJobCost(activeModel, units) : null),
    [activeModel, units],
  );

  const handleSelectModel = (m: MediaModelWithRuntime) => {
    setSelectedModelId(m.id);
    setUnits(m.defaultUnits);
    setError(null);
  };

  const triggerDirectUpload = (kind: 'image' | 'audio' | 'video') => {
    pendingUploadKind.current = kind;
    if (fileInputRef.current) {
      fileInputRef.current.accept =
        kind === 'image' ? 'image/*' : kind === 'audio' ? 'audio/*' : 'video/*';
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFileSelected = async (file: File | null) => {
    if (!file) return;
    const kind = pendingUploadKind.current;
    setUploadingSource(kind);
    setError(null);
    setNotice(null);
    try {
      const presigned = await apiFetch<{
        provider: 'backblaze_b2' | 'cloudflare_r2';
        uploadUrl: string;
        objectKey: string;
        mimeType: string;
      }>('/api/media-studio/upload-url', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          filename: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
        }),
      });

      const putResp = await fetch(presigned.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': presigned.mimeType },
        body: file,
      });
      if (!putResp.ok) {
        throw new Error(`Envoi direct échoué (HTTP ${putResp.status}).`);
      }

      const publicHint = presigned.uploadUrl.split('?')[0];
      if (kind === 'image') setSourceImageUrl(publicHint);
      if (kind === 'audio') setSourceAudioUrl(publicHint);
      if (kind === 'video') setSourceVideoUrl(publicHint);

      setNotice(
        `Fichier envoyé directement sur ${
          presigned.provider === 'backblaze_b2' ? 'Backblaze B2 (principal)' : 'Cloudflare R2 (secondaire)'
        } — 0 octet dans Supabase.`,
      );
    } catch (err: any) {
      setError(
        err?.message ||
          'Envoi direct indisponible. Vérifiez la configuration Backblaze B2 / Cloudflare R2 dans Administration.',
      );
    } finally {
      setUploadingSource(null);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeModel) return;
    if (!prompt.trim()) {
      setError('Décrivez précisément ce que vous souhaitez créer.');
      return;
    }
    setGenerating(true);
    setError(null);
    setNotice(null);
    try {
      const agent = agents.find((a) => a.id === selectedAgentId);
      const res = await apiFetch<{ job: MediaGenerationJobRecord }>('/api/media-studio/generate', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          agentId: agent?.id || null,
          agentName: agent?.name || 'Studio Média IA',
          modelId: activeModel.id,
          prompt: prompt.trim(),
          title: title.trim() || undefined,
          aspectRatio,
          units,
          sourceImageUrl: sourceImageUrl.trim() || undefined,
          sourceAudioUrl: sourceAudioUrl.trim() || undefined,
          sourceVideoUrl: sourceVideoUrl.trim() || undefined,
          consentConfirmed,
        }),
      });
      setJobs((prev) => [res.job, ...prev]);
      setNotice(
        res.job.creditsCharged > 0
          ? `Création prête (${res.job.filename}) · ${res.job.creditsCharged} cr. débités · stockée sur ${
              res.job.storage.provider === 'backblaze_b2'
                ? 'Backblaze B2'
                : res.job.storage.provider === 'cloudflare_r2'
                  ? 'Cloudflare R2'
                  : 'téléchargement direct'
            }.`
          : `Script local prêt (${res.job.filename}) · 0 crédit consommé.`,
      );
      setPrompt('');
      setTitle('');
      await onRefreshWorkspace();
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de la génération.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadJob = async (job: MediaGenerationJobRecord) => {
    try {
      const res = await apiFetch<{ url: string; filename: string }>(
        `/api/media-studio/jobs/${encodeURIComponent(job.id)}/url?organizationId=${encodeURIComponent(
          organizationId,
        )}&download=1`,
      );
      const a = document.createElement('a');
      a.href = res.url;
      a.download = res.filename || job.filename;
      a.rel = 'noopener noreferrer';
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err: any) {
      setError(err?.message || 'Impossible de récupérer le lien signé.');
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    try {
      await apiFetch(
        `/api/media-studio/jobs/${encodeURIComponent(jobId)}?organizationId=${encodeURIComponent(organizationId)}`,
        { method: 'DELETE' },
      );
      setJobs((prev) => prev.filter((j) => j.id !== jobId));
    } catch (err: any) {
      setError(err?.message || 'Suppression impossible.');
    }
  };

  const handleSaveProviderKey = async (provider: string) => {
    setSavingAdmin(`key-${provider}`);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/media-studio/admin/provider', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          provider,
          apiKey: keyDrafts[provider] || '',
        }),
      });
      setKeyDrafts((prev) => ({ ...prev, [provider]: '' }));
      setNotice(`Clé ${provider === 'fal_ai' ? 'fal.ai' : 'Replicate'} enregistrée dans le coffre chiffré.`);
      await Promise.all([loadCatalog(), tryLoadAdminConfig()]);
    } catch (err: any) {
      setError(err?.message || 'Échec enregistrement clé.');
    } finally {
      setSavingAdmin(null);
    }
  };

  const handleUpdateModelPricing = async (
    model: MediaAiModelSpec,
    patch: { isEnabled?: boolean; wholesaleCostEurPerUnit?: number; markupPercent?: number },
  ) => {
    setSavingAdmin(`model-${model.id}`);
    try {
      await apiFetch('/api/media-studio/admin/model-pricing', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          modelId: model.id,
          ...patch,
        }),
      });
      await Promise.all([loadCatalog(), tryLoadAdminConfig()]);
    } catch (err: any) {
      setError(err?.message || 'Échec mise à jour tarif.');
    } finally {
      setSavingAdmin(null);
    }
  };

  const handleCleanupExpired = async () => {
    setSavingAdmin('cleanup');
    setCleanupResult(null);
    try {
      const res = await apiFetch<{ deletedCount: number }>('/api/media-studio/admin/cleanup', {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      setCleanupResult(`${res.deletedCount} brouillon(s) expiré(s) supprimé(s) de Backblaze B2 / Cloudflare R2.`);
      await loadCatalog();
    } catch (err: any) {
      setError(err?.message || 'Nettoyage impossible.');
    } finally {
      setSavingAdmin(null);
    }
  };

  const activeStorageLabel = storage?.activeUploadProvider === 'backblaze_b2'
    ? 'Backblaze B2 (principal)'
    : storage?.activeUploadProvider === 'cloudflare_r2'
      ? 'Cloudflare R2 (secours actif)'
      : 'Backblaze B2 (non configuré)';

  return (
    <div className="space-y-4 sm:space-y-6 studio-enter">
      {/* Hidden presigned upload input */}
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={(e) => void handleFileSelected(e.target.files?.[0] || null)}
      />

      {/* Compact Native Header + Storage Priority Badge */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="min-w-0">
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 leading-tight">
            Studio Média IA · Image, Vidéo, 3D & Musique
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Modèles puissants et économiques facturés selon votre marge, avec stockage externe 0 Mo dans Supabase.
          </p>
        </div>

        <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 whitespace-nowrap">
            <HardDrive className="w-3.5 h-3.5 shrink-0" />
            <span>{activeStorageLabel}</span>
            <span className="opacity-70">· R2 sec.</span>
          </span>
          {adminAllowed && (
            <button
              type="button"
              onClick={() => setShowAdmin((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap transition-colors ${
                showAdmin
                  ? 'border-sky-600 bg-sky-600 text-white'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Admin clés & tarifs</span>
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Admin Keys & Pricing Drawer */}
      {adminAllowed && showAdmin && (
        <div className="p-4 sm:p-5 rounded-2xl border border-sky-200 dark:border-sky-900/70 bg-sky-50/40 dark:bg-slate-900 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Administration · Fournisseurs média & marges
              </h2>
            </div>
            <button
              type="button"
              onClick={handleCleanupExpired}
              disabled={savingAdmin === 'cleanup'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
            >
              {savingAdmin === 'cleanup' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>Purger brouillons +14j</span>
            </button>
          </div>
          {cleanupResult && (
            <p className="text-[11px] text-emerald-700 dark:text-emerald-400">{cleanupResult}</p>
          )}

          {/* Encrypted API keys */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {adminProviders
              .filter((p) => p.provider === 'fal_ai' || p.provider === 'replicate')
              .map((p) => (
                <div
                  key={p.provider}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {p.label.split(' (')[0]}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md whitespace-nowrap ${
                        p.hasKey
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {p.hasKey ? `Actif · ${p.keyMasked}` : 'À configurer'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="password"
                      value={keyDrafts[p.provider] || ''}
                      onChange={(e) =>
                        setKeyDrafts((prev) => ({ ...prev, [p.provider]: e.target.value }))
                      }
                      placeholder={`Clé ${p.envVarHint} (coffre chiffré serveur)`}
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveProviderKey(p.provider)}
                      disabled={savingAdmin === `key-${p.provider}`}
                      className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      {savingAdmin === `key-${p.provider}` ? '...' : 'Sauver'}
                    </button>
                  </div>
                </div>
              ))}
          </div>

          {/* Model pricing overrides — compact horizontal scroll on mobile */}
          <div className="overflow-x-auto thin-h-scrollbar rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
            <table className="w-full text-left text-xs min-w-[580px]">
              <thead className="bg-slate-50 dark:bg-slate-900 text-[11px] text-slate-500">
                <tr>
                  <th className="py-2 px-3 font-medium">Modèle</th>
                  <th className="py-2 px-2 font-medium">Coût (€/u)</th>
                  <th className="py-2 px-2 font-medium">Marge %</th>
                  <th className="py-2 px-2 font-medium">Crédits client</th>
                  <th className="py-2 px-3 font-medium text-right">Actif</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {adminModels.map((m) => {
                  const q = estimateMediaJobCost(m, m.defaultUnits);
                  return (
                    <tr key={m.id}>
                      <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {m.shortLabel}{' '}
                        <span className="text-[10px] text-slate-500">({m.unit})</span>
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          step="0.005"
                          min="0"
                          defaultValue={m.wholesaleCostEurPerUnit}
                          onBlur={(e) => {
                            const v = Number(e.target.value);
                            if (!Number.isNaN(v) && v !== m.wholesaleCostEurPerUnit) {
                              void handleUpdateModelPricing(m, { wholesaleCostEurPerUnit: v });
                            }
                          }}
                          className="w-20 px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono-tabular"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          step="10"
                          min="0"
                          defaultValue={m.markupPercent}
                          onBlur={(e) => {
                            const v = Number(e.target.value);
                            if (!Number.isNaN(v) && v !== m.markupPercent) {
                              void handleUpdateModelPricing(m, { markupPercent: v });
                            }
                          }}
                          className="w-16 px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono-tabular"
                        />
                      </td>
                      <td className="py-2 px-2 font-mono-tabular text-sky-700 dark:text-sky-400 font-semibold whitespace-nowrap">
                        {q.creditsRequired} cr. / {q.units} {m.unit}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <input
                          type="checkbox"
                          checked={m.isEnabled}
                          onChange={(e) =>
                            void handleUpdateModelPricing(m, { isEnabled: e.target.checked })
                          }
                          className="accent-sky-600"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Domain selector — single-line horizontal scroll on mobile */}
      <div className="flex flex-nowrap overflow-x-auto no-scrollbar gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80">
        {DOMAIN_ORDER.map((d) => {
          const Icon = d.icon;
          const active = domain === d.id;
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => setDomain(d.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-2xs border border-slate-200/80 dark:border-slate-700'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{d.label}</span>
            </button>
          );
        })}
      </div>

      {/* Model Cards — horizontal snap rail on mobile, grid on md+ */}
      {loading ? (
        <div className="p-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Chargement du catalogue média IA…</span>
        </div>
      ) : (
        <div className="flex overflow-x-auto snap-x snap-mandatory gap-2.5 pb-1.5 thin-h-scrollbar md:grid md:grid-cols-2 lg:grid-cols-4 md:gap-3 md:overflow-visible">
          {domainModels.map((m) => {
            const q = estimateMediaJobCost(m, m.defaultUnits);
            const selected = activeModel?.id === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleSelectModel(m)}
                className={`snap-start shrink-0 w-[74vw] max-w-[270px] md:w-auto md:max-w-none p-3.5 rounded-2xl border text-left transition-all flex flex-col justify-between gap-2 ${
                  selected
                    ? 'border-sky-600 bg-sky-50/60 dark:bg-sky-950/30 ring-1 ring-sky-500/30'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded whitespace-nowrap ${
                        m.tier === 'premium'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : m.tier === 'pro'
                            ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                            : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {MEDIA_TIER_LABELS[m.tier]}
                    </span>
                    <span className="font-mono-tabular text-[11px] font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {q.creditsRequired === 0 ? '0 cr.' : `${q.creditsRequired} cr.`}
                    </span>
                  </div>
                  <div className="text-[13px] font-bold text-slate-900 dark:text-slate-100 leading-snug">
                    {m.shortLabel}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                    {m.bestForSummary}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-1 text-[10.5px] pt-1 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 whitespace-nowrap">{m.latencyHint}</span>
                  <span
                    className={`font-semibold whitespace-nowrap ${
                      m.providerReady
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {m.providerReady ? 'Prêt' : 'Clé requise'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Creation Form */}
      {activeModel && (
        <form
          onSubmit={handleGenerate}
          className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {MEDIA_DOMAIN_META[domain].label} · {activeModel.displayName}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Idéal pour : {activeModel.recommendedRoles.join(', ')}
              </p>
            </div>
            <span className="text-[10.5px] font-medium px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 whitespace-nowrap">
              Sortie : .{activeModel.outputFormat.toUpperCase()}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Nom du projet (ex. : Spot Lancement Produit)"
              className="px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <select
              value={selectedAgentId}
              onChange={(e) => setSelectedAgentId(e.target.value)}
              className="px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            >
              <option value="">Studio Média IA (général)</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} — {a.roleTitle}
                </option>
              ))}
            </select>
          </div>

          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={
              domain === 'music'
                ? 'Décrivez le style musical (ex. : Afrobeat positif, tempo 110 BPM) et écrivez vos paroles…'
                : domain === 'voice_edit'
                  ? 'Décrivez les scènes du montage ou collez le brief pour la timeline Premiere Pro / DaVinci…'
                  : 'Décrivez précisément la scène, lumière, mouvement, style, cadrage et rendu souhaités…'
            }
            className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 resize-y"
          />

          {/* Dynamic source media uploads (direct to Backblaze B2 / Cloudflare R2) */}
          {(activeModel.requiresSourceImage ||
            activeModel.requiresSourceAudio ||
            activeModel.requiresSourceVideo) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {activeModel.requiresSourceImage && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="url"
                    value={sourceImageUrl}
                    onChange={(e) => setSourceImageUrl(e.target.value)}
                    placeholder="URL image source HTTPS ou envoi direct →"
                    className="flex-1 min-w-0 px-2.5 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    onClick={() => triggerDirectUpload('image')}
                    disabled={uploadingSource === 'image'}
                    className="px-2.5 py-2 rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-xs font-semibold text-sky-700 dark:text-sky-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    {uploadingSource === 'image' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <UploadCloud className="w-3.5 h-3.5" />
                    )}
                    <span>Photo</span>
                  </button>
                </div>
              )}
              {activeModel.requiresSourceVideo && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="url"
                    value={sourceVideoUrl}
                    onChange={(e) => setSourceVideoUrl(e.target.value)}
                    placeholder="URL vidéo fond tourné HTTPS ou envoi →"
                    className="flex-1 min-w-0 px-2.5 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    onClick={() => triggerDirectUpload('video')}
                    disabled={uploadingSource === 'video'}
                    className="px-2.5 py-2 rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-xs font-semibold text-sky-700 dark:text-sky-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    {uploadingSource === 'video' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <UploadCloud className="w-3.5 h-3.5" />
                    )}
                    <span>Vidéo</span>
                  </button>
                </div>
              )}
              {activeModel.requiresSourceAudio && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="url"
                    value={sourceAudioUrl}
                    onChange={(e) => setSourceAudioUrl(e.target.value)}
                    placeholder="URL audio HTTPS ou envoi direct →"
                    className="flex-1 min-w-0 px-2.5 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    onClick={() => triggerDirectUpload('audio')}
                    disabled={uploadingSource === 'audio'}
                    className="px-2.5 py-2 rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-xs font-semibold text-sky-700 dark:text-sky-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    {uploadingSource === 'audio' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <UploadCloud className="w-3.5 h-3.5" />
                    )}
                    <span>Audio</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Controls row: Aspect Ratio + Units/Duration */}
          <div className="flex flex-wrap items-center gap-3">
            {(domain === 'image' || domain === 'video') && (
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                {ASPECT_RATIOS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setAspectRatio(r)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                      aspectRatio === r
                        ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            )}

            {activeModel.maxUnits > activeModel.minUnits && (
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span className="whitespace-nowrap">
                  {activeModel.unit === 'second'
                    ? 'Durée'
                    : activeModel.unit === 'minute'
                      ? 'Minutes'
                      : 'Quantité'}{' '}
                  : <strong className="font-mono-tabular">{units}</strong> {MEDIA_DOMAIN_META[domain].unitLabel}
                </span>
                <input
                  type="range"
                  min={activeModel.minUnits}
                  max={activeModel.maxUnits}
                  value={units}
                  onChange={(e) => setUnits(Number(e.target.value))}
                  className="accent-sky-600 w-24 sm:w-32"
                />
              </label>
            )}
          </div>

          {/* Mandatory Consent Checkbox for Avatar / LipSync */}
          {activeModel.requiresConsent && (
            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 cursor-pointer">
              <input
                type="checkbox"
                checked={consentConfirmed}
                onChange={(e) => setConsentConfirmed(e.target.checked)}
                className="mt-0.5 accent-amber-600 shrink-0"
              />
              <span className="leading-snug">
                <ShieldCheck className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />
                Je certifie disposer de l’autorisation explicite de la personne représentée pour animer son image et/ou sa voix.
              </span>
            </label>
          )}

          {/* Live Quote + Submit Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              {liveQuote && liveQuote.creditsRequired > 0 ? (
                <>
                  Devis avant lancement :{' '}
                  <strong className="font-mono-tabular text-sky-700 dark:text-sky-400">
                    {liveQuote.creditsRequired} crédits ({liveQuote.clientPriceEur.toFixed(2)} €)
                  </strong>{' '}
                  <span className="text-[11px] text-slate-500">· Remboursé à 100 % si échec</span>
                </>
              ) : (
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                  Gratuit · 0 crédit consommé (fichier prêt pour votre PC)
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={generating || !prompt.trim()}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-700 hover:to-indigo-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shadow-sm transition-all active:scale-95"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Génération en cours…</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {liveQuote && liveQuote.creditsRequired > 0
                      ? `Générer (${liveQuote.creditsRequired} cr.)`
                      : 'Générer le fichier'}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Generated Creations Gallery */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
            Galerie des créations ({jobs.length})
          </h2>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Rétention brouillons : {storage?.retentionDaysDefault || 14} j. sur B2 / R2
          </span>
        </div>

        {jobs.length === 0 ? (
          <div className="p-6 sm:p-8 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Aucune création média pour l’instant. Lancez votre premier visuel HD, plan vidéo, avatar, objet 3D, chanson ou projet Premiere/Blender ci-dessus.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {jobs.map((job) => (
              <div
                key={job.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col"
              >
                {job.signedUrl && job.outputMimeType.startsWith('image/') && (
                  <img
                    src={job.signedUrl}
                    alt={job.filename}
                    className="w-full h-40 object-cover bg-slate-100 dark:bg-slate-950"
                    loading="lazy"
                  />
                )}
                {job.signedUrl && job.outputMimeType.startsWith('video/') && (
                  <video
                    src={job.signedUrl}
                    controls
                    preload="metadata"
                    className="w-full h-40 bg-black object-cover"
                  />
                )}
                {job.signedUrl && job.outputMimeType.startsWith('audio/') && (
                  <div className="p-3 bg-slate-50 dark:bg-slate-950">
                    <audio src={job.signedUrl} controls className="w-full h-9" />
                  </div>
                )}

                <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-bold px-2 py-0.5 rounded bg-sky-500/10 text-sky-700 dark:text-sky-300 truncate">
                        {job.modelDisplayName}
                      </span>
                      <span className="text-[10.5px] font-mono-tabular text-slate-500 shrink-0">
                        .{job.outputFormat.toUpperCase()}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2">
                      {job.prompt}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-[10.5px] text-slate-500 truncate">
                      {job.creditsCharged} cr. ·{' '}
                      {job.storage.provider === 'backblaze_b2'
                        ? 'B2'
                        : job.storage.provider === 'cloudflare_r2'
                          ? 'R2'
                          : 'Local'}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {job.storage.objectKey && (
                        <button
                          type="button"
                          onClick={() => void handleDownloadJob(job)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                          aria-label="Télécharger"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDeleteJob(job.id)}
                        className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 dark:text-red-400"
                        aria-label="Supprimer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
