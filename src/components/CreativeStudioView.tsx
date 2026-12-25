import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clapperboard,
  CloudUpload,
  Code2,
  Download,
  FileText,
  Film,
  Globe2,
  Image as ImageIcon,
  Loader2,
  Megaphone,
  Mic,
  Palette,
  Play,
  Presentation,
  Scissors,
  Shirt,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type {
  AgentRecord,
  CreativeArtifact,
  CreativeModality,
  IntegrationReadiness,
  SupportedLanguage,
  UiMode,
} from '../shared/types';
import { apiFetch, downloadAuthenticatedBinary, isActionCancelled } from '../lib/supabaseClient';
import { confirmAndRunAction } from '../lib/actionConfirmBus';
import { FashionAtelierStudioView, type FashionAtelierTab } from './FashionAtelierStudioView';
import { MediaAiStudioPanel } from './MediaAiStudioPanel';
import { GeniisCutStudioPanel } from './GeniisCutStudioPanel';

interface CreativeStudioProps {
  uiMode: UiMode;
  language: SupportedLanguage;
  organizationId: string;
  organizationName?: string;
  readiness: IntegrationReadiness;
  agents: AgentRecord[];
  onRefreshWorkspace: () => Promise<void>;
}

const MODALITIES: {
  id: CreativeModality;
  simple: string;
  expert: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'video_storyboard', simple: 'Équipe de tournage & production', expert: 'Équipe de tournage et de production (Storyboard & SRT)', icon: Clapperboard },
  { id: 'graphic_design', simple: 'Graphisme & visuel', expert: 'Graphisme vectoriel (SVG + Calques)', icon: Palette },
  { id: 'image_svg', simple: 'Illustration & icône', expert: 'Illustration vectorielle SVG', icon: ImageIcon },
  { id: 'audio_script', simple: 'Audio & voix-off', expert: 'Script Audio, Voix & LUFS', icon: Mic },
  { id: 'presentation', simple: 'Présentation', expert: 'Deck HTML5 multi-diapositives', icon: Presentation },
  { id: 'document', simple: 'Document pro', expert: 'Document structuré Markdown/Word', icon: FileText },
  { id: 'advertising', simple: 'Contenu publicitaire', expert: 'Kit Ads A/B & Social Media', icon: Megaphone },
  { id: 'seo_audit', simple: 'SEO & référencement', expert: 'SEO Sémantique & JSON-LD', icon: Globe2 },
  { id: 'dev_code', simple: 'Code & automatisation', expert: 'Architecture Dev & Tests', icon: Code2 },
];

export const CreativeStudioView: React.FC<CreativeStudioProps> = ({
  uiMode,
  language,
  organizationId,
  organizationName,
  readiness,
  agents,
  onRefreshWorkspace,
}) => {
  const hasFashionAgent = useMemo(
    () =>
      agents.some((a) =>
        /(coutur|stylis|mode|pagne|coiff|tress|esth[ée]t|maquill|ongl|mannequin|casting|beaut[ée]|barbier)/i.test(
          `${a.roleTitle} ${a.department}`,
        ),
      ),
    [agents],
  );
  const [studioMode, setStudioMode] = useState<'media_ai' | 'cut_engine' | 'fashion_atelier' | 'production'>(() =>
    hasFashionAgent ? 'fashion_atelier' : 'media_ai',
  );
  const [fashionInitialTab, setFashionInitialTab] = useState<FashionAtelierTab>('styliste_3d');
  const [artifacts, setArtifacts] = useState<CreativeArtifact[]>([]);
  const [modality, setModality] = useState<CreativeModality>('video_storyboard');
  const [agentId, setAgentId] = useState(agents[0]?.id || '');

  useEffect(() => {
    const handler = (ev: Event) => {
      const custom = ev as CustomEvent<{ tab?: FashionAtelierTab }>;
      setStudioMode('fashion_atelier');
      if (custom.detail?.tab) {
        setFashionInitialTab(custom.detail.tab);
      }
    };
    window.addEventListener('geniis:open-fashion-tab', handler);
    return () => window.removeEventListener('geniis:open-fashion-tab', handler);
  }, []);
  const [title, setTitle] = useState('');
  const [brandTone, setBrandTone] = useState('Sobre, institutionnel, haute lisibilité');
  const [brief, setBrief] = useState('');
  const [generating, setGenerating] = useState(false);
  const [savingR2Id, setSavingR2Id] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [auditionVoice, setAuditionVoice] = useState<'Kore' | 'Aoede' | 'Charon' | 'Fenrir' | 'Puck'>('Kore');
  const [auditionText, setAuditionText] = useState(
    'Bonjour, voici un test d’intonation et de rythme pour votre production audiovisuelle.',
  );
  const [auditionLoading, setAuditionLoading] = useState(false);
  const [auditionAudioSrc, setAuditionAudioSrc] = useState<string | null>(null);
  const [auditionModeNote, setAuditionModeNote] = useState<string | null>(null);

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
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de la production créative.');
    } finally {
      setGenerating(false);
    }
  }

  function handleDownload(art: CreativeArtifact) {
    const filename = `${art.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${art.exportFormat}`;
    void confirmAndRunAction(
      {
        title: `Télécharger « ${filename} »`,
        description: 'Confirmez le téléchargement de ce fichier source sur votre appareil.',
        successMessage: `${filename} téléchargé.`,
      },
      () => {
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
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
      },
    );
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
      if (isActionCancelled(err)) return;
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
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible d’archiver dans le coffre sécurisé.');
    } finally {
      setSavingR2Id(null);
    }
  }

  async function handleVoiceAudition() {
    const sample = auditionText.trim();
    if (!sample) return;
    setAuditionLoading(true);
    setError(null);
    setAuditionAudioSrc(null);
    setAuditionModeNote(null);
    try {
      const res = await apiFetch<{ audioBase64: string; mimeType: string }>(
        '/api/phase3/tutor/tts',
        {
          method: 'POST',
          skipConfirm: true,
          body: JSON.stringify({
            organizationId,
            text: sample,
            voiceName: auditionVoice,
          }),
        },
      );
      if (res.audioBase64) {
        setAuditionAudioSrc(`data:${res.mimeType || 'audio/wav'};base64,${res.audioBase64}`);
        setAuditionModeNote(`Aperçu studio généré avec la voix ${auditionVoice} (WAV).`);
      }
    } catch {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(sample);
        utter.lang = language === 'en' ? 'en-US' : 'fr-FR';
        utter.pitch =
          auditionVoice === 'Charon' || auditionVoice === 'Fenrir' ? 0.85 : auditionVoice === 'Aoede' ? 1.1 : 1;
        window.speechSynthesis.speak(utter);
        setAuditionModeNote(
          `Clé Gemini TTS absente : lecture de test jouée via la synthèse vocale locale du navigateur (Voix ${auditionVoice}).`,
        );
      } else {
        setAuditionModeNote(
          'Synthèse vocale studio indisponible sans clé Gemini API sur cet appareil.',
        );
      }
    } finally {
      setAuditionLoading(false);
    }
  }

  return (
    <div className="space-y-6 studio-enter">
      {/* Top Studio Switcher — single-line horizontal scroll on mobile */}
      <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 max-w-full sm:w-fit">
        <button
          type="button"
          onClick={() => setStudioMode('media_ai')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
            studioMode === 'media_ai'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs border border-slate-200/80 dark:border-slate-700'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <Film className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
          Studio Média IA
        </button>
        <button
          type="button"
          onClick={() => setStudioMode('cut_engine')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
            studioMode === 'cut_engine'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs border border-slate-200/80 dark:border-slate-700'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <Scissors className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          Monteur Vidéo IA
        </button>
        <button
          type="button"
          onClick={() => setStudioMode('fashion_atelier')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
            studioMode === 'fashion_atelier'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs border border-slate-200/80 dark:border-slate-700'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <Shirt className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          Atelier Mode 3D
        </button>
        <button
          type="button"
          onClick={() => setStudioMode('production')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
            studioMode === 'production'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs border border-slate-200/80 dark:border-slate-700'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <Clapperboard className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          Storyboards & Exports
        </button>
      </div>

      {studioMode === 'media_ai' ? (
        <MediaAiStudioPanel
          organizationId={organizationId}
          uiMode={uiMode}
          agents={agents}
          onRefreshWorkspace={onRefreshWorkspace}
        />
      ) : studioMode === 'cut_engine' ? (
        <GeniisCutStudioPanel
          organizationId={organizationId}
          agents={agents}
          brandName={organizationName}
        />
      ) : studioMode === 'fashion_atelier' ? (
        <FashionAtelierStudioView
          organizationId={organizationId}
          uiMode={uiMode}
          language={language}
          agents={agents}
          initialTab={fashionInitialTab}
          onRefreshWorkspace={onRefreshWorkspace}
        />
      ) : (
        <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            {uiMode === 'simple'
              ? 'Studio créatif, équipe de tournage & production'
              : 'Atelier de Production · Équipe de Tournage, Médias & Exports'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Déployez votre équipe de tournage et de production et créez des livrables vérifiables avec fichiers sources et exports finaux (storyboards vidéo, audio WAV, SVG, présentations PPTX, Word/PDF).
          </p>
        </div>
        <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
          {artifacts.length} livrable(s) produit(s)
        </span>
      </div>

      {notice && <p className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <form
        onSubmit={handleGenerate}
        className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Clapperboard className="w-5 h-5 text-sky-700 dark:text-sky-400" />
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Atelier de commande créative & tournage
          </h2>
        </div>

        {/* Interactive Modality Selector */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {MODALITIES.map((m) => {
            const Icon = m.icon;
            const active = modality === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setModality(m.id)}
                className={`p-2.5 rounded-lg border text-left text-xs transition-colors flex items-center gap-2 ${
                  active
                    ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/30 text-sky-900 dark:text-sky-200 font-semibold'
                    : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0 text-sky-700 dark:text-sky-400" />
                <span className="truncate">{uiMode === 'simple' ? m.simple : m.expert}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Titre (ex. : Tournage spot lancement ou Deck investisseur)"
            className="sm:col-span-1 px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
          <select
            value={agentId}
            onChange={(e) => setAgentId(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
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
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
        </div>

        <textarea
          rows={3}
          value={brief}
          onChange={(e) => setBrief(e.target.value)}
          placeholder="Décrivez précisément le scénario, les plans de tournage, les dimensions ou contraintes techniques..."
          className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
        />

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={generating || !title.trim() || !brief.trim()}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center gap-2 whitespace-nowrap"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Générer source & export vérifiable
          </button>
        </div>
      </form>

      {/* Voice Audition & Pre-Shoot Test */}
      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-sky-700 dark:text-sky-400" />
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Audition & Test de Voix avant tournage (Studio Audio / Vidéo)
            </h2>
          </div>
          {activeArtifact && (
            <button
              type="button"
              onClick={() =>
                setAuditionText(
                  activeArtifact.exportContent
                    .replace(/<[^>]+>/g, ' ')
                    .replace(/\s+/g, ' ')
                    .trim()
                    .slice(0, 320),
                )
              }
              className="text-xs px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Charger l’extrait du livrable sélectionné
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <select
            value={auditionVoice}
            onChange={(e) => setAuditionVoice(e.target.value as any)}
            className="md:col-span-3 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="Kore">Kore (Claire & Posée)</option>
            <option value="Aoede">Aoede (Dynamique Studio)</option>
            <option value="Charon">Charon (Grave & Institutionnelle)</option>
            <option value="Fenrir">Fenrir (Narrative / Cinéma)</option>
            <option value="Puck">Puck (Vif & Publicitaire)</option>
          </select>
          <input
            type="text"
            value={auditionText}
            onChange={(e) => setAuditionText(e.target.value)}
            placeholder="Réplique test pour auditionner le timbre..."
            className="md:col-span-6 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <button
            type="button"
            disabled={auditionLoading || !auditionText.trim()}
            onClick={() => void handleVoiceAudition()}
            className="md:col-span-3 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            {auditionLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            Tester la voix
          </button>
        </div>
        {auditionModeNote && (
          <p className="text-xs text-slate-600 dark:text-slate-400">{auditionModeNote}</p>
        )}
        {auditionAudioSrc && <audio controls className="w-full h-9" src={auditionAudioSrc} />}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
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
      )}
    </div>
  );
};
