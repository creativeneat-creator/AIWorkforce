import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CloudUpload,
  Download,
  Loader2,
  Palette,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import type {
  AgentRecord,
  CreativeArtifact,
  CreativeModality,
  IntegrationReadiness,
  SupportedLanguage,
  UiMode,
} from '../shared/types';
import { apiFetch, downloadAuthenticatedBinary } from '../lib/supabaseClient';

interface CreativeStudioProps {
  uiMode: UiMode;
  language: SupportedLanguage;
  organizationId: string;
  readiness: IntegrationReadiness;
  agents: AgentRecord[];
  onRefreshWorkspace: () => Promise<void>;
}

const MODALITIES: { id: CreativeModality; simple: string; expert: string }[] = [
  { id: 'graphic_design', simple: 'Graphisme & visuel', expert: 'Graphisme vectoriel (SVG + Calques)' },
  { id: 'image_svg', simple: 'Illustration & icône', expert: 'Illustration vectorielle SVG' },
  { id: 'video_storyboard', simple: 'Vidéo & montage', expert: 'Storyboard, SRT & Montage' },
  { id: 'audio_script', simple: 'Audio & voix-off', expert: 'Script Audio, Voix & LUFS' },
  { id: 'presentation', simple: 'Présentation', expert: 'Deck HTML5 multi-diapositives' },
  { id: 'document', simple: 'Document pro', expert: 'Document structuré Markdown/Word' },
  { id: 'advertising', simple: 'Contenu publicitaire', expert: 'Kit Ads A/B & Social Media' },
  { id: 'seo_audit', simple: 'SEO & référencement', expert: 'SEO Sémantique & JSON-LD' },
  { id: 'dev_code', simple: 'Code & automatisation', expert: 'Architecture Dev & Tests' },
];

export const CreativeStudioView: React.FC<CreativeStudioProps> = ({
  uiMode,
  language,
  organizationId,
  readiness,
  agents,
  onRefreshWorkspace,
}) => {
  const [artifacts, setArtifacts] = useState<CreativeArtifact[]>([]);
  const [modality, setModality] = useState<CreativeModality>('graphic_design');
  const [agentId, setAgentId] = useState(agents[0]?.id || '');
  const [title, setTitle] = useState('');
  const [brandTone, setBrandTone] = useState('Sobre, institutionnel, haute lisibilité');
  const [brief, setBrief] = useState('');
  const [generating, setGenerating] = useState(false);
  const [savingR2Id, setSavingR2Id] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadArtifacts() {
    try {
      const res = await apiFetch<{ artifacts: CreativeArtifact[] }>(
        `/api/phase46/state?organizationId=${encodeURIComponent(organizationId)}`,
      );
      setArtifacts(res.artifacts || []);
      if (!selectedId && res.artifacts?.[0]) setSelectedId(res.artifacts[0].id);
    } catch {
      // handled cleanly
    }
  }

  useEffect(() => {
    loadArtifacts();
  }, [organizationId]);

  const activeArtifact =
    artifacts.find((a) => a.id === selectedId) || artifacts[0] || null;

  // Render SVG safely via Blob URL inside <img> instead of injecting raw DOM HTML
  const svgPreviewUrl = useMemo(() => {
    if (!activeArtifact || activeArtifact.exportFormat !== 'svg') return null;
    const blob = new Blob([activeArtifact.exportContent], { type: 'image/svg+xml' });
    return URL.createObjectURL(blob);
  }, [activeArtifact]);

  useEffect(() => {
    return () => {
      if (svgPreviewUrl) URL.revokeObjectURL(svgPreviewUrl);
    };
  }, [svgPreviewUrl]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !brief.trim()) return;
    setGenerating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ artifact: CreativeArtifact }>('/api/phase46/creative/generate', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          agentId: agentId || null,
          modality,
          title: title.trim(),
          brief: brief.trim(),
          brandTone: brandTone.trim(),
          language,
        }),
      });
      setTitle('');
      setBrief('');
      setSelectedId(res.artifact.id);
      await Promise.all([loadArtifacts(), onRefreshWorkspace()]);
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de la production créative.');
    } finally {
      setGenerating(false);
    }
  }

  function handleDownload(art: CreativeArtifact) {
    const mimeMap: Record<string, string> = {
      svg: 'image/svg+xml;charset=utf-8',
      html: 'text/html;charset=utf-8',
      md: 'text/markdown;charset=utf-8',
      json: 'application/json;charset=utf-8',
      txt: 'text/plain;charset=utf-8',
    };
    const blob = new Blob([art.exportContent], {
      type: mimeMap[art.exportFormat] || 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${art.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${art.exportFormat}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleBinaryExport(
    art: CreativeArtifact,
    format: 'pdf' | 'docx' | 'xlsx' | 'pptx' | 'wav',
  ) {
    setError(null);
    try {
      const safeName = art.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48) || 'livrable';
      const url = `/api/phase46/creative/${encodeURIComponent(
        art.id,
      )}/export-binary?organizationId=${encodeURIComponent(organizationId)}&format=${format}`;
      await downloadAuthenticatedBinary(url, `${safeName}.${format}`);
    } catch (err: any) {
      setError(err?.message || `Erreur export .${format}`);
    }
  }

  async function handleSaveToR2(artId: string) {
    setSavingR2Id(artId);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/phase46/creative/${artId}/save-r2`, {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      setNotice('Fichier exporté et archivé dans votre coffre documentaire sécurisé.');
      await Promise.all([loadArtifacts(), onRefreshWorkspace()]);
    } catch (err: any) {
      setError(err?.message || 'Impossible d’archiver dans le coffre sécurisé.');
    } finally {
      setSavingR2Id(null);
    }
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
          {uiMode === 'simple'
            ? 'Studio créatif, vidéo, SEO et développement'
            : 'Studio Créatif, Visibilité Web & Ingénierie'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Produisez des livrables vérifiables avec fichiers sources et exports finaux (SVG, HTML, présentations, storyboards vidéo, scripts audio, plans SEO sans métriques inventées et code).
        </p>
      </div>

      {notice && <p className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <form
        onSubmit={handleGenerate}
        className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Palette className="w-5 h-5 text-sky-700 dark:text-sky-400" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Nouvelle production créative ou technique
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={modality}
            onChange={(e) => setModality(e.target.value as CreativeModality)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            {MODALITIES.map((m) => (
              <option key={m.id} value={m.id}>
                {uiMode === 'simple' ? m.simple : m.expert}
              </option>
            ))}
          </select>
          <select
            value={agentId}
            onChange={(e) => setAgentId(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="">Agent producteur (optionnel)</option>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.roleTitle})
              </option>
            ))}
          </select>
          <input
            type="text"
            value={brandTone}
            onChange={(e) => setBrandTone(e.target.value)}
            placeholder="Ton / Charte graphique"
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Titre du livrable (ex. : Bannière lancement Q2 ou Plan SEO WordPress)"
          className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
        />

        <textarea
          rows={3}
          value={brief}
          onChange={(e) => setBrief(e.target.value)}
          placeholder="Décrivez précisément l’objectif, le public cible, les dimensions ou contraintes techniques..."
          className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
        />

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={generating || !title.trim() || !brief.trim()}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center gap-2"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Générer source & export vérifiable
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Livrables générés ({artifacts.length})
          </h3>
          {artifacts.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Aucune production pour l’instant. Lancez une création ci-dessus.
            </p>
          ) : (
            <div className="space-y-2">
              {artifacts.map((art) => (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => setSelectedId(art.id)}
                  className={`w-full text-left p-3 rounded-lg border text-xs transition-colors ${
                    activeArtifact?.id === art.id
                      ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {art.title}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 mt-0.5 flex items-center justify-between">
                    <span>
                      {art.modality} · .{art.exportFormat}
                    </span>
                    <span className="font-mono-tabular">
                      {art.verificationStatus === 'verified' ? 'Vérifié' : 'À relire'}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          {!activeArtifact ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Sélectionnez un livrable pour inspecter ses sources, sa prévisualisation et l’exporter.
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {activeArtifact.title}
                  </h3>
                  <div className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-2 mt-0.5">
                    {activeArtifact.verificationStatus === 'verified' ? (
                      <span className="text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Vérification structurelle réussie
                      </span>
                    ) : (
                      <span className="text-amber-700 dark:text-amber-400 inline-flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" /> Relecture humaine recommandée
                      </span>
                    )}
                    <span className="font-mono-tabular">Format .{activeArtifact.exportFormat}</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownload(activeArtifact)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> .{activeArtifact.exportFormat}
                  </button>
                  {(['pdf', 'docx', 'xlsx', 'pptx', 'wav'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => handleBinaryExport(activeArtifact, fmt)}
                      className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 uppercase"
                    >
                      .{fmt}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={!readiness.r2StorageReady || savingR2Id === activeArtifact.id}
                    onClick={() => handleSaveToR2(activeArtifact.id)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center gap-1.5"
                  >
                    <CloudUpload className="w-3.5 h-3.5" />
                    {activeArtifact.r2AssetId
                      ? 'Archivé au coffre'
                      : readiness.r2StorageReady
                        ? 'Archiver au coffre'
                        : 'Coffre cloud en attente'}
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
                <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  Spécification source / calques / recette technique
                </div>
                <p className="text-slate-600 dark:text-slate-400 whitespace-pre-line">
                  {activeArtifact.sourceSpec}
                </p>
              </div>

              {activeArtifact.exportFormat === 'svg' && svgPreviewUrl && (
                <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white flex items-center justify-center">
                  <img
                    src={svgPreviewUrl}
                    alt={activeArtifact.title}
                    className="max-h-[320px] w-auto object-contain"
                  />
                </div>
              )}

              {activeArtifact.exportFormat === 'html' && (
                <iframe
                  title={activeArtifact.title}
                  sandbox=""
                  srcDoc={activeArtifact.exportContent}
                  className="w-full h-[320px] rounded-lg border border-slate-200 dark:border-slate-800 bg-white"
                />
              )}

              <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 text-xs overflow-x-auto max-h-[300px] whitespace-pre-wrap font-mono-tabular">
                {activeArtifact.exportContent}
              </pre>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
