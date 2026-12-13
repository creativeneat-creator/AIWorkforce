import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  FolderArchive,
  Loader2,
  Play,
  ShieldAlert,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import type {
  AgentRecord,
  AssetCategory,
  IntegrationReadiness,
  MissionRecord,
  StorageAsset,
  SupportedLanguage,
  TriggerType,
  UiMode,
} from '../shared/types';
import { RISK_LABELS } from '../lib/i18n';
import { apiFetch, getSupabaseBrowserClient } from '../lib/supabaseClient';

interface MissionsViewProps {
  uiMode: UiMode;
  language: SupportedLanguage;
  organizationId: string;
  agents: AgentRecord[];
  missions: MissionRecord[];
  onRefresh: () => Promise<void>;
}

export const MissionsView: React.FC<MissionsViewProps> = ({
  uiMode,
  language,
  organizationId,
  agents,
  missions,
  onRefresh,
}) => {
  const [agentId, setAgentId] = useState(agents[0]?.id || '');
  const [title, setTitle] = useState('');
  const [objective, setObjective] = useState('');
  const [triggerType, setTriggerType] = useState<TriggerType>('one_off');
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!agentId && agents[0]) setAgentId(agents[0].id);
  }, [agents, agentId]);

  async function handleRunMission(e: React.FormEvent) {
    e.preventDefault();
    if (!agentId || !title.trim() || !objective.trim()) return;
    setRunning(true);
    setError(null);
    setNotice(null);
    try {
      const agent = agents.find((a) => a.id === agentId);
      const res = await apiFetch<{ mission: MissionRecord; deduplicated: boolean }>(
        '/api/missions/run',
        {
          method: 'POST',
          body: JSON.stringify({
            organizationId,
            agentId,
            agentName: agent?.name,
            agentRole: agent?.roleTitle,
            agentAutonomy: agent?.autonomyLevel,
            agentRiskCeiling: agent?.riskCeiling,
            title: title.trim(),
            objective: objective.trim(),
            triggerType,
            language,
          }),
        },
      );
      if (res.deduplicated) {
        setNotice(
          'Déduplication active : cette mission identique existe déjà, aucune action externe dupliquée n’a été déclenchée.',
        );
      } else {
        setTitle('');
        setObjective('');
      }
      await onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Erreur lors du lancement de la mission.');
    } finally {
      setRunning(false);
    }
  }

  async function handleResolve(missionId: string, decision: 'approve' | 'cancel') {
    setError(null);
    try {
      await apiFetch(`/api/missions/${missionId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ organizationId, decision }),
      });
      await onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de la validation.');
    }
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
          {uiMode === 'simple'
            ? 'Confier une mission à un agent'
            : 'Mission Autopilot · Exécution, Déduplication & Validations'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Chaque mission est découpée en étapes vérifiables, dédupliquée contre les doublons et bloquée avant toute action externe sensible sans votre accord.
        </p>
      </div>

      <form
        onSubmit={handleRunMission}
        className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Agent assigné
            </label>
            <select
              value={agentId}
              onChange={(e) => setAgentId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {agents.length === 0 && <option value="">Créez d’abord un agent</option>}
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.roleTitle})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Titre court
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex. : Préparer la campagne lancement juin"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Déclenchement
            </label>
            <select
              value={triggerType}
              onChange={(e) => setTriggerType(e.target.value as TriggerType)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="one_off">Ponctuelle</option>
              <option value="recurring">Récurrente</option>
              <option value="conditional">Conditionnelle</option>
              <option value="continuous">Continue</option>
              <option value="multi_agent">Multi-agents</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
            Objectif détaillé et livrable attendu
          </label>
          <textarea
            rows={3}
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
            placeholder="Ex. : Analyser notre positionnement, rédiger 3 propositions d’articles et préparer le planning de publication WordPress à valider."
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
        </div>
        {notice && (
          <p className="text-sm text-sky-700 dark:text-sky-400">{notice}</p>
        )}
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={running || !agentId || !title.trim() || !objective.trim()}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center gap-2 whitespace-nowrap"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {running ? 'Exécution en cours...' : 'Exécuter la mission'}
          </button>
        </div>
      </form>

      {/* Missions history & approval actions */}
      <div className="space-y-4">
        {missions.length === 0 ? (
          <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center text-sm text-slate-500 dark:text-slate-400">
            Aucune mission lancée pour l’instant.
          </div>
        ) : (
          missions.map((mission) => {
            const agent = agents.find((a) => a.id === mission.agentId);
            const awaiting = mission.status === 'awaiting_approval';
            return (
              <div
                key={mission.id}
                className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {mission.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {agent?.name || 'Agent'} · {mission.triggerType} ·{' '}
                      {uiMode === 'simple'
                        ? RISK_LABELS[mission.riskClass]?.simple
                        : RISK_LABELS[mission.riskClass]?.expert}
                      {uiMode === 'expert' && ` · Clé dedup : ${mission.deduplicationKey.slice(0, 10)}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {awaiting ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleResolve(mission.id, 'approve')}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white inline-flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approuver
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResolve(mission.id, 'cancel')}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Bloquer
                        </button>
                      </>
                    ) : (
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {mission.status === 'completed' ? 'Terminée' : mission.status}
                      </span>
                    )}
                  </div>
                </div>

                {mission.resultSummary && (
                  <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line">
                    {mission.resultSummary}
                  </p>
                )}

                <div className="space-y-2">
                  {mission.steps.map((step) => (
                    <div
                      key={step.index}
                      className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {step.index}. {step.title}
                        </div>
                        {step.output && (
                          <p className="text-slate-600 dark:text-slate-400">{step.output}</p>
                        )}
                      </div>
                      <span className="font-medium text-slate-600 dark:text-slate-300 shrink-0">
                        {step.status === 'awaiting_approval'
                          ? 'Attente validation'
                          : step.status === 'completed'
                            ? 'Exécutée'
                            : step.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

interface StorageViewProps {
  uiMode: UiMode;
  organizationId: string;
  readiness: IntegrationReadiness;
  assets: StorageAsset[];
  onRefresh: () => Promise<void>;
}

export const StorageView: React.FC<StorageViewProps> = ({
  uiMode,
  organizationId,
  readiness,
  assets,
  onRefresh,
}) => {
  const [category, setCategory] = useState<AssetCategory>('pdf');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('organizationId', organizationId);
      formData.append('category', category);

      const headers: Record<string, string> = {};
      const supa = getSupabaseBrowserClient();
      if (supa) {
        const { data } = await supa.auth.getSession();
        if (data.session?.access_token) {
          headers.Authorization = `Bearer ${data.session.access_token}`;
        }
      }

      const res = await fetch('/api/assets/upload', {
        method: 'POST',
        headers,
        body: formData,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || 'Échec du téléversement dans le coffre sécurisé.');
      }
      await onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Erreur lors du téléversement du fichier.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleOpenSignedUrl(assetId: string) {
    setError(null);
    try {
      const data = await apiFetch<{ signedUrl: string }>(
        `/api/assets/${assetId}/signed-url?organizationId=${encodeURIComponent(organizationId)}`,
      );
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err: any) {
      setError(err?.message || 'Impossible de générer le lien temporaire.');
    }
  }

  async function handleDelete(assetId: string) {
    setError(null);
    try {
      await apiFetch(
        `/api/assets/${assetId}?organizationId=${encodeURIComponent(organizationId)}`,
        { method: 'DELETE' },
      );
      await onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Impossible de supprimer ce fichier.');
    }
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
          {uiMode === 'simple'
            ? 'Coffre fichiers, médias et documents PDF'
            : 'Coffre-fort Documentaire Chiffré · Médias, PDF & Livrables'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Stockage isolé par organisation avec empreinte d’intégrité vérifiée et accès par lien temporaire sécurisé.
        </p>
      </div>

      {!readiness.r2StorageReady && (
        <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-sm text-slate-800 dark:text-slate-200">
            <p className="font-medium">Coffre documentaire cloud en attente d’activation</p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              L’administrateur de la plateforme n’a pas encore finalisé la liaison de stockage externe sécurisé pour cet environnement.
            </p>
          </div>
        </div>
      )}

      <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="sm:w-64">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
            Catégorie du fichier
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as AssetCategory)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            <option value="pdf">Document PDF</option>
            <option value="media">Média (image, vidéo, audio)</option>
            <option value="document">Document bureautique (Word/Excel/PPT)</option>
            <option value="deliverable">Livrable agent</option>
            <option value="avatar">Avatar agent</option>
            <option value="copy">Copie scolaire / Examen</option>
          </select>
        </div>

        <label className="px-4 py-2 text-sm font-medium rounded-lg bg-sky-700 hover:bg-sky-800 text-white inline-flex items-center gap-2 cursor-pointer whitespace-nowrap">
          {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          <span>{uploading ? 'Envoi sécurisé en cours...' : 'Déposer dans le coffre'}</span>
          <input
            type="file"
            onChange={handleFileSelect}
            disabled={uploading}
            className="sr-only"
          />
        </label>
      </div>

      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {assets.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <FolderArchive className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Aucun fichier enregistré dans le coffre de cette organisation.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {assets.map((asset) => (
              <div
                key={asset.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <FileText className="w-5 h-5 text-sky-700 dark:text-sky-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {asset.filename}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                      {asset.category} · {(asset.sizeBytes / 1024).toFixed(1)} Ko · Coffre privé
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleOpenSignedUrl(asset.id)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Ouvrir
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(asset.id)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/30 text-slate-700 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Supprimer
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
