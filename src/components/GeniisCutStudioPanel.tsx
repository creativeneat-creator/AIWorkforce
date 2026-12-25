import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  FileJson,
  FileText,
  Film,
  Loader2,
  Mic,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import type { AgentRecord } from '../shared/types';
import {
  CUT_ASPECT_SPECS,
  CUT_MOTION_TEMPLATES,
  buildDefaultEditPlan,
  buildSrtFromPlan,
  computeOutputDurationSec,
  formatTimecode,
  getActiveSegments,
  getTemplateSpec,
  type CutAspectRatio,
  type CutCaptionPosition,
  type CutCaptionStyle,
  type CutEngineCloudStatus,
  type CutMotionTemplateId,
  type CutTranscriptSegment,
  type VideoEditPlan,
  type ViralStyleDna,
} from '../shared/cutEngineTypes';
import {
  buildPowerUserFfmpegCommand,
  drawCutFrame,
  exportPlanToVideoBlob,
  extractAudioClipForTranscription,
  extractKeyframesFromVideo,
  getBrowserVideoDurationSec,
} from '../lib/cutEngineRenderer';
import { apiFetch } from '../lib/supabaseClient';

interface GeniisCutStudioPanelProps {
  organizationId: string;
  agents: AgentRecord[];
  brandName?: string;
}

type CutTab = 'ai' | 'transcript' | 'style' | 'viral';

const QUICK_AI_PROMPTS = [
  {
    label: 'Viral TikTok',
    text: 'Rends la vidéo ultra dynamique pour TikTok 9:16 avec une accroche choc, sous-titres surlignés jaunes et micro-zooms.',
  },
  {
    label: 'LinkedIn Pro',
    text: 'Transforme cette vidéo en format carré 1:1 épuré, élégant et professionnel pour LinkedIn avec un ton sobre.',
  },
  {
    label: 'Promo Produit',
    text: 'Fais un montage e-commerce punchy qui met en avant l’offre dès les 2 premières secondes avec un appel à l’action clair à la fin.',
  },
  {
    label: 'Podcast & Tips',
    text: 'Passe en style Podcast Pro avec barre de progression, onde sonore et sous-titres très lisibles en bas.',
  },
];

export const GeniisCutStudioPanel: React.FC<GeniisCutStudioPanelProps> = ({
  organizationId,
  agents,
  brandName,
}) => {
  const [activeTab, setActiveTab] = useState<CutTab>('ai');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoObjectUrl, setVideoObjectUrl] = useState<string | null>(null);
  const [logoImg, setLogoImg] = useState<HTMLImageElement | null>(null);
  const [cloudStatus, setCloudStatus] = useState<CutEngineCloudStatus>({
    cloudEnabled: false,
    cloudConfigured: false,
    browserExportReady: true,
    mode: 'browser_only',
  });

  const brandNameEditedRef = useRef(false);
  const [plan, setPlan] = useState<VideoEditPlan>(() =>
    buildDefaultEditPlan({
      sourceFileName: 'ma-video.mp4',
      sourceDurationSec: 20,
      brandName: brandName || 'Ma Marque',
    }),
  );

  useEffect(() => {
    const nextBrand = (brandName || '').trim();
    if (!nextBrand || brandNameEditedRef.current) return;
    setPlan((prev) =>
      prev.brand.brandName === nextBrand
        ? prev
        : { ...prev, brand: { ...prev.brand, brandName: nextBrand } },
    );
  }, [brandName]);

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [playOutputSec, setPlayOutputSec] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hiddenVideoRef = useRef<HTMLVideoElement | null>(null);
  const playbackRafRef = useRef<number | null>(null);
  const playClockRef = useRef<{ lastTs: number; outSec: number; segIdx: number }>({
    lastTs: 0,
    outSec: 0,
    segIdx: 0,
  });

  // AI / Transcript / Style DNA / Export states
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiSummary, setAiSummary] = useState<string | null>(null);

  const [transcribing, setTranscribing] = useState(false);
  const [dnaRefFile, setDnaRefFile] = useState<File | null>(null);
  const [dnaNote, setDnaNote] = useState('');
  const [dnaBusy, setDnaBusy] = useState(false);

  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportLabel, setExportLabel] = useState('');
  const [lastExportUrl, setLastExportUrl] = useState<string | null>(null);
  const [lastExportName, setLastExportName] = useState<string | null>(null);

  const [copiedCli, setCopiedCli] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const editorAgent = useMemo(
    () =>
      agents.find((a) => /vid[ée]o|monteur|cr[ée]atif|motion|m[ée]dia|marketing/i.test(`${a.roleTitle} ${a.department}`)) ||
      agents[0] ||
      null,
    [agents],
  );

  const activeSegments = useMemo(() => getActiveSegments(plan), [plan]);
  const outputDuration = useMemo(() => computeOutputDurationSec(plan), [plan]);
  const aspectSpec = CUT_ASPECT_SPECS[plan.aspectRatio];

  useEffect(() => {
    apiFetch<{ ok: boolean; status: CutEngineCloudStatus }>('/api/cut-engine/status')
      .then((res) => {
        if (res?.status) setCloudStatus(res.status);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    return () => {
      if (videoObjectUrl) URL.revokeObjectURL(videoObjectUrl);
      if (lastExportUrl) URL.revokeObjectURL(lastExportUrl);
      if (playbackRafRef.current) cancelAnimationFrame(playbackRafRef.current);
    };
  }, []);

  useEffect(() => {
    if (!plan.brand.logoDataUrl) {
      setLogoImg(null);
      return;
    }
    const img = new Image();
    img.src = plan.brand.logoDataUrl;
    img.onload = () => setLogoImg(img);
  }, [plan.brand.logoDataUrl]);

  // Helper to resolve which segment corresponds to an output timeline second
  function resolveAtOutputTime(outSec: number): {
    seg: CutTranscriptSegment | null;
    segIdx: number;
    segProgress: number;
    sourceSec: number;
    inOutro: boolean;
    outroProgress: number;
  } {
    let cursor = 0;
    for (let i = 0; i < activeSegments.length; i += 1) {
      const seg = activeSegments[i];
      const dur = Math.max(0.1, seg.endSec - seg.startSec);
      if (outSec < cursor + dur) {
        const local = Math.max(0, outSec - cursor);
        return {
          seg,
          segIdx: i,
          segProgress: Math.min(1, local / dur),
          sourceSec: Math.min(seg.endSec, seg.startSec + local),
          inOutro: false,
          outroProgress: 0,
        };
      }
      cursor += dur;
    }
    if (plan.outroCta.trim() && plan.outroDurationSec > 0.1) {
      const outroElapsed = Math.max(0, outSec - cursor);
      return {
        seg: null,
        segIdx: -1,
        segProgress: 0,
        sourceSec: activeSegments[activeSegments.length - 1]?.endSec || 0,
        inOutro: true,
        outroProgress: Math.min(1, outroElapsed / Math.max(0.2, plan.outroDurationSec)),
      };
    }
    const last = activeSegments[activeSegments.length - 1] || null;
    return {
      seg: last,
      segIdx: activeSegments.length - 1,
      segProgress: 1,
      sourceSec: last?.endSec || 0,
      inOutro: false,
      outroProgress: 0,
    };
  }

  // Paint single frame whenever paused or plan changes
  useEffect(() => {
    if (isPlaying) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const info = resolveAtOutputTime(playOutputSec);
    const vid = hiddenVideoRef.current;
    if (vid && !info.inOutro && videoObjectUrl && Math.abs(vid.currentTime - info.sourceSec) > 0.12) {
      try {
        vid.currentTime = info.sourceSec;
      } catch {
        // ignore seek before metadata
      }
    }

    drawCutFrame({
      ctx,
      width: canvas.width,
      height: canvas.height,
      videoEl: vid,
      logoImg,
      plan,
      outputTimeSec: playOutputSec,
      activeSegment: info.seg,
      segmentProgress: info.segProgress,
      inOutro: info.inOutro,
      outroProgress: info.outroProgress,
    });
  }, [plan, playOutputSec, isPlaying, logoImg, videoObjectUrl, aspectSpec.id]);

  // Smooth real-time preview loop skipping deleted segments
  useEffect(() => {
    if (!isPlaying) {
      if (playbackRafRef.current) cancelAnimationFrame(playbackRafRef.current);
      hiddenVideoRef.current?.pause();
      return;
    }

    const total = Math.max(0.5, outputDuration);
    const startAt = playOutputSec >= total - 0.08 ? 0 : playOutputSec;
    playClockRef.current = { lastTs: performance.now(), outSec: startAt, segIdx: -1 };

    const loop = (nowTs: number) => {
      const dt = Math.min(0.1, (nowTs - playClockRef.current.lastTs) / 1000);
      playClockRef.current.lastTs = nowTs;
      const nextOut = playClockRef.current.outSec + dt;

      if (nextOut >= total) {
        playClockRef.current.outSec = total;
        setPlayOutputSec(total);
        setIsPlaying(false);
        hiddenVideoRef.current?.pause();
        return;
      }

      playClockRef.current.outSec = nextOut;
      const info = resolveAtOutputTime(nextOut);
      const vid = hiddenVideoRef.current;

      if (vid && videoObjectUrl) {
        if (info.inOutro) {
          if (!vid.paused) vid.pause();
        } else {
          if (info.segIdx !== playClockRef.current.segIdx || Math.abs(vid.currentTime - info.sourceSec) > 0.35) {
            try {
              vid.currentTime = info.sourceSec;
            } catch {
              // ignore
            }
          }
          if (vid.paused) {
            void vid.play().catch(() => undefined);
          }
        }
      }

      playClockRef.current.segIdx = info.segIdx;

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        drawCutFrame({
          ctx,
          width: canvas.width,
          height: canvas.height,
          videoEl: vid,
          logoImg,
          plan,
          outputTimeSec: nextOut,
          activeSegment: info.seg,
          segmentProgress: info.segProgress,
          inOutro: info.inOutro,
          outroProgress: info.outroProgress,
        });
      }

      setPlayOutputSec(nextOut);
      playbackRafRef.current = requestAnimationFrame(loop);
    };

    playbackRafRef.current = requestAnimationFrame(loop);
    return () => {
      if (playbackRafRef.current) cancelAnimationFrame(playbackRafRef.current);
      hiddenVideoRef.current?.pause();
    };
  }, [isPlaying, outputDuration, plan, logoImg, videoObjectUrl]);

  async function handleSelectVideo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setNotice(null);
    setIsPlaying(false);

    if (videoObjectUrl) URL.revokeObjectURL(videoObjectUrl);
    const nextUrl = URL.createObjectURL(file);
    setVideoFile(file);
    setVideoObjectUrl(nextUrl);
    setPlayOutputSec(0);

    try {
      const dur = await getBrowserVideoDurationSec(file);
      setPlan((prev) => {
        const fresh = buildDefaultEditPlan({
          sourceFileName: file.name,
          sourceDurationSec: dur,
          brandName: prev.brand.brandName,
        });
        return {
          ...fresh,
          aspectRatio: prev.aspectRatio,
          templateId: prev.templateId,
          brand: prev.brand,
        };
      });
      setNotice(`Vidéo « ${file.name} » chargée en local (${formatTimecode(dur)}). Aucun fichier lourd envoyé sur un serveur.`);
    } catch (err: any) {
      setError(err?.message || 'Format vidéo non pris en charge par votre navigateur.');
    }
  }

  function handleSelectLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_200_000) {
      setError('Utilisez un logo de moins de 1,2 Mo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPlan((prev) => ({
          ...prev,
          brand: { ...prev.brand, logoDataUrl: reader.result as string },
          updatedAt: new Date().toISOString(),
        }));
      }
    };
    reader.readAsDataURL(file);
  }

  function applyTemplate(templateId: CutMotionTemplateId) {
    const spec = getTemplateSpec(templateId);
    setPlan((prev) => ({
      ...prev,
      templateId,
      captionStyle: spec.captionStyle,
      captionPosition: spec.captionPosition,
      zoomStrength: spec.zoomStrength,
      showProgressBar: spec.showProgressBar,
      showAudioPulse: spec.showAudioPulse,
      brand: {
        ...prev.brand,
        accentColor: spec.defaultAccent,
      },
      updatedAt: new Date().toISOString(),
    }));
  }

  function applyViralDna(dna: ViralStyleDna) {
    setPlan((prev) => ({
      ...prev,
      templateId: dna.recommendedTemplate,
      aspectRatio: dna.recommendedAspect,
      captionStyle: dna.captionStyle,
      captionPosition: dna.captionPosition,
      zoomStrength: dna.zoomStrength,
      brand: {
        ...prev.brand,
        accentColor: dna.accentColor,
      },
      viralDna: dna,
      updatedAt: new Date().toISOString(),
    }));
    setNotice(`Style viral « ${dna.name} » appliqué instantanément !`);
  }

  async function handleGenerateAiPlan() {
    if (!aiPrompt.trim()) {
      setError('Écrivez vos instructions de montage pour l’agent.');
      return;
    }
    setAiBusy(true);
    setError(null);
    setNotice(null);
    setAiSummary(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        planPatch: Partial<VideoEditPlan> & { accentColor?: string };
        directorSummary: string;
        modelDisplayName: string;
      }>('/api/cut-engine/generate-plan', {
        method: 'POST',
        skipConfirm: true,
        body: JSON.stringify({
          organizationId,
          agentName: editorAgent?.name || 'Monteur Vidéo IA',
          instruction: aiPrompt.trim(),
          sourceDurationSec: plan.sourceDurationSec,
          brandName: plan.brand.brandName,
          currentTemplateId: plan.templateId,
          currentAspect: plan.aspectRatio,
          segments: plan.segments,
        }),
      });
      const patch = res.planPatch || {};
      setPlan((prev) => ({
        ...prev,
        title: patch.title || prev.title,
        aspectRatio: patch.aspectRatio || prev.aspectRatio,
        templateId: patch.templateId || prev.templateId,
        hookTitle: patch.hookTitle !== undefined ? patch.hookTitle : prev.hookTitle,
        hookDurationSec: patch.hookDurationSec ?? prev.hookDurationSec,
        outroCta: patch.outroCta !== undefined ? patch.outroCta : prev.outroCta,
        captionStyle: patch.captionStyle || prev.captionStyle,
        captionPosition: patch.captionPosition || prev.captionPosition,
        zoomStrength: patch.zoomStrength ?? prev.zoomStrength,
        showProgressBar: patch.showProgressBar ?? prev.showProgressBar,
        showAudioPulse: patch.showAudioPulse ?? prev.showAudioPulse,
        segments: patch.segments && patch.segments.length > 0 ? patch.segments : prev.segments,
        socialCopy: patch.socialCopy || prev.socialCopy,
        brand: {
          ...prev.brand,
          accentColor: patch.accentColor || prev.brand.accentColor,
        },
        updatedAt: new Date().toISOString(),
      }));
      setPlayOutputSec(0);
      setAiSummary(`${res.directorSummary} (${res.modelDisplayName})`);
    } catch (err: any) {
      setError(err?.message || 'Impossible de générer le plan de montage.');
    } finally {
      setAiBusy(false);
    }
  }

  async function handleTranscribeVideo() {
    if (!videoFile) {
      setError('Importez d’abord une vidéo pour lancer la transcription automatique.');
      return;
    }
    setTranscribing(true);
    setError(null);
    setNotice(null);
    try {
      const audioDataUrl = await extractAudioClipForTranscription(videoFile, 90);
      const res = await apiFetch<{ ok: boolean; segments: CutTranscriptSegment[] }>(
        '/api/cut-engine/transcribe',
        {
          method: 'POST',
          skipConfirm: true,
          body: JSON.stringify({
            organizationId,
            audioDataUrl,
            durationSec: plan.sourceDurationSec,
            language: 'fr',
          }),
        },
      );
      if (res.segments?.length > 0) {
        setPlan((prev) => ({
          ...prev,
          segments: res.segments,
          updatedAt: new Date().toISOString(),
        }));
        setPlayOutputSec(0);
        const autoCutCount = res.segments.filter((s) => s.deleted).length;
        setNotice(
          `${res.segments.length} séquences transcrites${autoCutCount > 0 ? ` · ${autoCutCount} silence(s) coupé(s) automatiquement` : ''}. Cliquez une phrase pour la couper ou la modifier !`,
        );
      }
    } catch (err: any) {
      setError(err?.message || 'Transcription indisponible pour cette vidéo.');
    } finally {
      setTranscribing(false);
    }
  }

  async function handleAnalyzeViralStyle() {
    if (!dnaRefFile && !dnaNote.trim()) {
      setError('Ajoutez une vidéo de référence ou décrivez le style viral souhaité.');
      return;
    }
    setDnaBusy(true);
    setError(null);
    setNotice(null);
    try {
      let keyframesBase64: string[] = [];
      let refDurationSec = 0;
      if (dnaRefFile) {
        refDurationSec = await getBrowserVideoDurationSec(dnaRefFile).catch(() => 0);
        keyframesBase64 = await extractKeyframesFromVideo(dnaRefFile, 5).catch(() => []);
      }
      const res = await apiFetch<{ ok: boolean; viralDna: ViralStyleDna }>(
        '/api/cut-engine/analyze-style',
        {
          method: 'POST',
          skipConfirm: true,
          body: JSON.stringify({
            organizationId,
            keyframesBase64,
            referenceNote: dnaNote.trim(),
            referenceDurationSec: refDurationSec,
          }),
        },
      );
      if (res.viralDna) {
        applyViralDna(res.viralDna);
      }
    } catch (err: any) {
      setError(err?.message || 'Analyse du style viral impossible.');
    } finally {
      setDnaBusy(false);
    }
  }

  async function handleExport(preferMp4: boolean) {
    if (!videoFile) {
      setError('Importez d’abord une vidéo pour lancer l’export.');
      return;
    }
    setIsPlaying(false);
    setExporting(true);
    setExportProgress(2);
    setExportLabel('Initialisation du moteur local...');
    setError(null);
    setNotice(null);

    try {
      const result = await exportPlanToVideoBlob({
        file: videoFile,
        plan,
        logoImg,
        preferMp4,
        onProgress: (pct, lbl) => {
          setExportProgress(pct);
          setExportLabel(lbl);
        },
      });
      if (lastExportUrl) URL.revokeObjectURL(lastExportUrl);
      const dlUrl = URL.createObjectURL(result.blob);
      const safeName = `${(plan.title || 'montage').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 42)}-${plan.aspectRatio.replace(':', 'x')}.${result.ext}`;
      setLastExportUrl(dlUrl);
      setLastExportName(safeName);

      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = safeName;
      a.click();

      setNotice(
        result.usedFfmpegMp4
          ? `Vidéo MP4 (${safeName}) exportée gratuitement sur votre appareil !`
          : `Vidéo (${safeName}) exportée gratuitement sur votre appareil.`,
      );
    } catch (err: any) {
      setError(err?.message || 'L’export vidéo a échoué.');
    } finally {
      setExporting(false);
    }
  }

  function downloadTextFile(filename: string, content: string, mime: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function updateSegment(id: string, patch: Partial<CutTranscriptSegment>) {
    setPlan((prev) => ({
      ...prev,
      segments: prev.segments.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      updatedAt: new Date().toISOString(),
    }));
  }

  function addManualSegment() {
    const lastEnd = plan.segments[plan.segments.length - 1]?.endSec ?? 0;
    const startSec = Math.min(Math.max(0, lastEnd), Math.max(0, plan.sourceDurationSec - 1));
    const endSec = Math.min(plan.sourceDurationSec, Number((startSec + 3).toFixed(2)));
    if (endSec <= startSec) return;
    setPlan((prev) => ({
      ...prev,
      segments: [
        ...prev.segments,
        {
          id: `seg_${Date.now()}`,
          startSec: Number(startSec.toFixed(2)),
          endSec,
          text: 'Nouvelle séquence',
          deleted: false,
          zoomBoost: 1.03,
        },
      ],
      updatedAt: new Date().toISOString(),
    }));
  }

  async function handleCopyCli() {
    try {
      await navigator.clipboard.writeText(buildPowerUserFfmpegCommand(plan));
      setCopiedCli(true);
      setTimeout(() => setCopiedCli(false), 2000);
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-5">
      {/* Header banner */}
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
            <Scissors className="w-3.5 h-3.5" />
            Geniis Cut Engine · Monteur Vidéo IA
          </div>
          <h2 className="font-display text-xl font-bold leading-tight">
            Montez vos vidéos virales sans logiciel lourd ni frais de rendu
          </h2>
          <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
            Prévisualisation instantanée, coupe par le texte, clonage de style viral et export MP4 directement sur votre appareil — prêt à basculer sur le Cloud dès que vous en avez besoin.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[11px] font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            Export MP4 navigateur gratuit
          </span>
          {cloudStatus.mode === 'hybrid_ready' && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300 text-[11px] font-semibold">
              Relais Cloud actif
            </span>
          )}
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Hidden source video element driving canvas & audio */}
      <video
        ref={hiddenVideoRef}
        src={videoObjectUrl || undefined}
        playsInline
        preload="auto"
        className="hidden"
      />

      {/* Main 2-column studio */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT STAGE: LIVE PREVIEW & EXPORT */}
        <div className="xl:col-span-5 space-y-4">
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-950 flex flex-col items-center gap-4">
            {/* Aspect switcher */}
            <div className="w-full flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {(Object.keys(CUT_ASPECT_SPECS) as CutAspectRatio[]).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setPlan((p) => ({ ...p, aspectRatio: ratio }))}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                      plan.aspectRatio === ratio
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-mono-tabular text-slate-400">
                {formatTimecode(playOutputSec)} / {formatTimecode(outputDuration)}
              </span>
            </div>

            {/* Canvas Stage */}
            <div className="w-full flex items-center justify-center rounded-xl bg-black/50 p-2 min-h-[280px]">
              <canvas
                ref={canvasRef}
                width={aspectSpec.previewWidth}
                height={aspectSpec.previewHeight}
                className="max-h-[440px] max-w-full w-auto h-auto rounded-lg shadow-2xl"
              />
            </div>

            {/* Scrubber & transport */}
            <div className="w-full space-y-2.5">
              <input
                type="range"
                min={0}
                max={Math.max(0.5, outputDuration)}
                step={0.05}
                value={Math.min(playOutputSec, outputDuration)}
                onChange={(e) => {
                  setIsPlaying(false);
                  setPlayOutputSec(Number(e.target.value));
                }}
                className="w-full accent-indigo-500 cursor-pointer"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsPlaying((p) => !p)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-slate-900 text-xs font-bold hover:bg-slate-100 transition-colors"
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {isPlaying ? 'Pause' : 'Lire'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setPlayOutputSec(0);
                    }}
                    title="Revenir au début"
                    className="p-2 rounded-xl bg-slate-800 text-slate-200 hover:bg-slate-700"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>

                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600/20 border border-indigo-400/40 text-indigo-200 text-xs font-semibold hover:bg-indigo-600/35 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {videoFile ? 'Changer la vidéo' : 'Importer une vidéo'}
                  <input
                    type="file"
                    accept="video/*"
                    onChange={handleSelectVideo}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Export card */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                Exportation ({activeSegments.length} séquence{activeSegments.length > 1 ? 's' : ''} retenue{activeSegments.length > 1 ? 's' : ''})
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                {aspectSpec.platformHint}
              </span>
            </div>

            {exporting && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-indigo-700 dark:text-indigo-300 font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {exportLabel}
                  </span>
                  <span className="font-mono-tabular">{exportProgress}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 transition-all duration-200"
                    style={{ width: `${exportProgress}%` }}
                  />
                </div>
                <p className="text-[10px] text-amber-700 dark:text-amber-300">
                  Gardez cet onglet ouvert pendant l’export local pour éviter le ralentissement du navigateur.
                </p>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={exporting || !videoFile}
                onClick={() => void handleExport(true)}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white text-xs font-semibold shadow-xs transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Exporter en MP4 gratuit
              </button>
              <button
                type="button"
                disabled={exporting || !videoFile}
                onClick={() => void handleExport(false)}
                className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap"
              >
                WebM rapide
              </button>
            </div>

            {lastExportUrl && lastExportName && (
              <a
                href={lastExportUrl}
                download={lastExportName}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                <Check className="w-3.5 h-3.5" />
                Retélécharger {lastExportName}
              </a>
            )}

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `${plan.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'sous-titres'}.srt`,
                    buildSrtFromPlan(plan),
                    'text/plain;charset=utf-8',
                  )
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <FileText className="w-3.5 h-3.5" />
                Sous-titres .SRT
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `${plan.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'projet'}-plan.json`,
                    JSON.stringify(plan, null, 2),
                    'application/json;charset=utf-8',
                  )
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <FileJson className="w-3.5 h-3.5" />
                Projet universel
              </button>
              <button
                type="button"
                onClick={() => void handleCopyCli()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {copiedCli ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedCli ? 'Commande copiée' : 'Commande FFmpeg PC'}
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT CONTROLS: 4 CRISP TABS */}
        <div className="xl:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900">
            {(
              [
                { id: 'ai', label: 'Montage IA', icon: Sparkles },
                { id: 'transcript', label: 'Texte & Coupes', icon: Mic },
                { id: 'style', label: 'Style & Marque', icon: Palette },
                { id: 'viral', label: 'ADN Viral', icon: Wand2 },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`flex-1 min-w-[110px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeTab === t.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* TAB 1 : MONTAGE IA */}
          {activeTab === 'ai' && (
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Parlez à votre agent monteur vidéo
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Décrivez le rendu souhaité : format, rythme, accroche, style des sous-titres et habillage.
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_AI_PROMPTS.map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => setAiPrompt(q.text)}
                    className="px-2.5 py-1 rounded-full border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 text-[11px] font-medium hover:bg-indigo-100 dark:hover:bg-indigo-950/50"
                  >
                    + {q.label}
                  </button>
                ))}
              </div>

              <textarea
                rows={4}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Ex. : Rends ma vidéo nerveuse pour TikTok 9:16, mets une accroche choc en haut, coupe les temps morts et surligne les mots clés en jaune..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 leading-relaxed"
              />

              <button
                type="button"
                disabled={aiBusy}
                onClick={() => void handleGenerateAiPlan()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold shadow-xs"
              >
                {aiBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {aiBusy ? 'Conception du montage...' : 'Appliquer le montage IA'}
              </button>

              {aiSummary && (
                <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/20 text-xs text-emerald-900 dark:text-emerald-200">
                  <strong>Note du monteur :</strong> {aiSummary}
                </div>
              )}

              {plan.socialCopy && (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2.5">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Film className="w-3.5 h-3.5 text-indigo-600" />
                    Kit de publication prêt à copier
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300">{plan.socialCopy.caption}</p>
                  {plan.socialCopy.hashtags.length > 0 && (
                    <div className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">
                      {plan.socialCopy.hashtags.join(' ')}
                    </div>
                  )}
                  {plan.socialCopy.hookVariants.length > 0 && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Variantes d’accroche (cliquez pour utiliser) :
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {plan.socialCopy.hookVariants.map((h, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setPlan((p) => ({ ...p, hookTitle: h }))}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] text-slate-700 dark:text-slate-300 hover:border-indigo-500"
                          >
                            {h}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 2 : TEXTE & COUPES (MAGIC TRANSCRIPT) */}
          {activeTab === 'transcript' && (
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Coupe par le texte (Magic Transcript)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Coupez une phrase ici : elle disparaît automatiquement de la prévisualisation et du MP4 final.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={transcribing || !videoFile}
                    onClick={() => void handleTranscribeVideo()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    {transcribing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mic className="w-3.5 h-3.5" />}
                    {transcribing ? 'Transcription...' : 'Transcrire'}
                  </button>
                  <button
                    type="button"
                    onClick={addManualSegment}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Ajouter
                  </button>
                </div>
              </div>

              <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                {plan.segments.map((seg) => (
                  <div
                    key={seg.id}
                    className={`p-3 rounded-xl border text-xs transition-colors space-y-2 ${
                      seg.deleted
                        ? 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 opacity-60'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                        <input
                          type="number"
                          step={0.1}
                          min={0}
                          max={plan.sourceDurationSec}
                          value={seg.startSec}
                          onChange={(e) => updateSegment(seg.id, { startSec: Number(e.target.value) })}
                          className="w-16 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-transparent"
                        />
                        <span>→</span>
                        <input
                          type="number"
                          step={0.1}
                          min={0}
                          max={plan.sourceDurationSec}
                          value={seg.endSec}
                          onChange={(e) => updateSegment(seg.id, { endSec: Number(e.target.value) })}
                          className="w-16 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-transparent"
                        />
                        {seg.isSilence && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-[10px]">
                            Silence
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => updateSegment(seg.id, { deleted: !seg.deleted })}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                          seg.deleted
                            ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {seg.deleted ? <Eye className="w-3 h-3" /> : <Trash2 className="w-3 h-3" />}
                        {seg.deleted ? 'Restaurer' : 'Couper'}
                      </button>
                    </div>
                    <input
                      type="text"
                      value={seg.text}
                      onChange={(e) => updateSegment(seg.id, { text: e.target.value })}
                      className={`w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent text-xs ${
                        seg.deleted ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'
                      }`}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3 : STYLE & MARQUE */}
          {activeTab === 'style' && (
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Modèles Motion Design
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {CUT_MOTION_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl.id)}
                      className={`p-3 rounded-xl border text-left transition-colors space-y-1 ${
                        plan.templateId === tpl.id
                          ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/30'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {tpl.name}
                        </span>
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white shadow-xs"
                          style={{ backgroundColor: tpl.defaultAccent }}
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                        {tpl.tagline}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Accroche (début de vidéo)
                  </label>
                  <input
                    type="text"
                    value={plan.hookTitle}
                    onChange={(e) => setPlan((p) => ({ ...p, hookTitle: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Carton de fin (appel à l’action)
                  </label>
                  <input
                    type="text"
                    value={plan.outroCta}
                    onChange={(e) => setPlan((p) => ({ ...p, outroCta: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Style de sous-titres
                  </label>
                  <select
                    value={plan.captionStyle}
                    onChange={(e) =>
                      setPlan((p) => ({ ...p, captionStyle: e.target.value as CutCaptionStyle }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  >
                    <option value="highlight_word">Mot surligné (Viral)</option>
                    <option value="box_clean">Cartouche propre</option>
                    <option value="outline_bold">Contour épais</option>
                    <option value="minimal">Éditorial épuré</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Position des sous-titres
                  </label>
                  <select
                    value={plan.captionPosition}
                    onChange={(e) =>
                      setPlan((p) => ({ ...p, captionPosition: e.target.value as CutCaptionPosition }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  >
                    <option value="center">Centre</option>
                    <option value="bottom">Bas</option>
                    <option value="top">Haut</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Intensité du zoom ({Math.round(plan.zoomStrength * 100)} %)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={0.14}
                    step={0.01}
                    value={plan.zoomStrength}
                    onChange={(e) => setPlan((p) => ({ ...p, zoomStrength: Number(e.target.value) }))}
                    className="w-full accent-indigo-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Taille des sous-titres ({Math.round(plan.captionFontScale * 100)} %)
                  </label>
                  <input
                    type="range"
                    min={0.8}
                    max={1.35}
                    step={0.05}
                    value={plan.captionFontScale}
                    onChange={(e) => setPlan((p) => ({ ...p, captionFontScale: Number(e.target.value) }))}
                    className="w-full accent-indigo-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Nom de marque
                  </label>
                  <input
                    type="text"
                    value={plan.brand.brandName}
                    onChange={(e) => {
                      brandNameEditedRef.current = true;
                      setPlan((p) => ({ ...p, brand: { ...p.brand, brandName: e.target.value } }));
                    }}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Couleur d’accent
                  </label>
                  <input
                    type="color"
                    value={plan.brand.accentColor}
                    onChange={(e) =>
                      setPlan((p) => ({ ...p, brand: { ...p.brand, accentColor: e.target.value } }))
                    }
                    className="w-full h-8 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Logo (optionnel)
                  </label>
                  <label className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center justify-center gap-1.5 text-[11px] font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                    <Upload className="w-3 h-3" />
                    {plan.brand.logoDataUrl ? 'Changer' : 'Importer'}
                    <input type="file" accept="image/*" onChange={handleSelectLogo} className="hidden" />
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 dark:text-slate-300">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={plan.showProgressBar}
                    onChange={(e) => setPlan((p) => ({ ...p, showProgressBar: e.target.checked }))}
                  />
                  Barre de progression
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={plan.showAudioPulse}
                    onChange={(e) => setPlan((p) => ({ ...p, showAudioPulse: e.target.checked }))}
                  />
                  Onde sonore animée
                </label>
              </div>
            </div>
          )}

          {/* TAB 4 : ADN VIRAL */}
          {activeTab === 'viral' && (
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Cloner l’ADN d’une vidéo qui cartonne
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Importez une vidéo inspirante (seules 5 images légères sont analysées, jamais la vidéo complète) ou décrivez un style : Geniis reproduit automatiquement le rythme, les couleurs et les sous-titres.
                </p>
              </div>

              <label className="block p-4 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500 text-center cursor-pointer transition-colors">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                  <Upload className="w-4 h-4" />
                  {dnaRefFile ? dnaRefFile.name : 'Choisir une vidéo de référence (optionnel)'}
                </span>
                <input
                  type="file"
                  accept="video/*"
                  onChange={(e) => setDnaRefFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>

              <textarea
                rows={3}
                value={dnaNote}
                onChange={(e) => setDnaNote(e.target.value)}
                placeholder="Ex. : Style interview entrepreneur moderne, coupes rapides, sous-titres centrés surlignés vert émeraude..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />

              <button
                type="button"
                disabled={dnaBusy}
                onClick={() => void handleAnalyzeViralStyle()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold shadow-xs"
              >
                {dnaBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                {dnaBusy ? 'Analyse en cours...' : 'Extraire & appliquer l’ADN Viral'}
              </button>

              {plan.viralDna && (
                <div className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/20 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      Recette active : {plan.viralDna.name}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold">
                      {plan.viralDna.pacingLabel} · ~{plan.viralDna.avgCutSec}s/plan
                    </span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">
                    <strong>Formule d’accroche :</strong> {plan.viralDna.hookFormula}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 list-disc pl-4">
                      {plan.viralDna.visualNotes.map((n, i) => (
                        <li key={i}>{n}</li>
                      ))}
                    </ul>
                    <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 list-disc pl-4">
                      {plan.viralDna.recommendedTips.map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
