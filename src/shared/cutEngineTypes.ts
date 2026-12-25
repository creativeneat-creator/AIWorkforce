export type CutAspectRatio = '9:16' | '1:1' | '16:9' | '4:5';

export type CutMotionTemplateId =
  | 'punchy_viral'
  | 'minimal_luxury'
  | 'podcast_pro'
  | 'ecommerce_boost'
  | 'edu_dynamic'
  | 'news_flash';

export type CutCaptionPosition = 'bottom' | 'center' | 'top';
export type CutCaptionStyle = 'highlight_word' | 'box_clean' | 'outline_bold' | 'minimal';
export type CutRenderEngine = 'browser' | 'desktop_companion' | 'oracle_cloud';

export interface CutAspectSpec {
  id: CutAspectRatio;
  label: string;
  platformHint: string;
  width: number;
  height: number;
  previewWidth: number;
  previewHeight: number;
}

export const CUT_ASPECT_SPECS: Record<CutAspectRatio, CutAspectSpec> = {
  '9:16': {
    id: '9:16',
    label: '9:16 Vertical',
    platformHint: 'TikTok · Reels · Shorts',
    width: 1080,
    height: 1920,
    previewWidth: 360,
    previewHeight: 640,
  },
  '4:5': {
    id: '4:5',
    label: '4:5 Portrait',
    platformHint: 'Instagram · Facebook',
    width: 1080,
    height: 1350,
    previewWidth: 400,
    previewHeight: 500,
  },
  '1:1': {
    id: '1:1',
    label: '1:1 Carré',
    platformHint: 'LinkedIn · Fil social',
    width: 1080,
    height: 1080,
    previewWidth: 440,
    previewHeight: 440,
  },
  '16:9': {
    id: '16:9',
    label: '16:9 Paysage',
    platformHint: 'YouTube · Présentation',
    width: 1920,
    height: 1080,
    previewWidth: 640,
    previewHeight: 360,
  },
};

export interface CutMotionTemplateSpec {
  id: CutMotionTemplateId;
  name: string;
  tagline: string;
  defaultPrimary: string;
  defaultAccent: string;
  captionStyle: CutCaptionStyle;
  captionPosition: CutCaptionPosition;
  zoomStrength: number; // 0 to 0.14
  showProgressBar: boolean;
  showHookBanner: boolean;
  showVignette: boolean;
  showBrandBadge: boolean;
  showAudioPulse: boolean;
  backgroundTint: string;
}

export const CUT_MOTION_TEMPLATES: CutMotionTemplateSpec[] = [
  {
    id: 'punchy_viral',
    name: 'Punchy Viral',
    tagline: 'Rythme rapide, sous-titres surlignés et zooms dynamiques',
    defaultPrimary: '#0f172a',
    defaultAccent: '#facc15',
    captionStyle: 'highlight_word',
    captionPosition: 'center',
    zoomStrength: 0.08,
    showProgressBar: true,
    showHookBanner: true,
    showVignette: true,
    showBrandBadge: true,
    showAudioPulse: false,
    backgroundTint: 'rgba(15, 23, 42, 0.22)',
  },
  {
    id: 'minimal_luxury',
    name: 'Minimaliste Luxe',
    tagline: 'Lignes épurées, contraste doux et élégance éditoriale',
    defaultPrimary: '#111827',
    defaultAccent: '#e2e8f0',
    captionStyle: 'minimal',
    captionPosition: 'bottom',
    zoomStrength: 0.03,
    showProgressBar: false,
    showHookBanner: true,
    showVignette: true,
    showBrandBadge: true,
    showAudioPulse: false,
    backgroundTint: 'rgba(0, 0, 0, 0.28)',
  },
  {
    id: 'podcast_pro',
    name: 'Podcast Pro',
    tagline: 'Onde visuelle, cartouche intervenant et lecture fluide',
    defaultPrimary: '#0f172a',
    defaultAccent: '#38bdf8',
    captionStyle: 'box_clean',
    captionPosition: 'bottom',
    zoomStrength: 0.04,
    showProgressBar: true,
    showHookBanner: false,
    showVignette: false,
    showBrandBadge: true,
    showAudioPulse: true,
    backgroundTint: 'rgba(15, 23, 42, 0.16)',
  },
  {
    id: 'ecommerce_boost',
    name: 'E-commerce Boost',
    tagline: 'Accroche offre forte, appel à l’action net et dynamique',
    defaultPrimary: '#0c4a6e',
    defaultAccent: '#10b981',
    captionStyle: 'outline_bold',
    captionPosition: 'bottom',
    zoomStrength: 0.07,
    showProgressBar: true,
    showHookBanner: true,
    showVignette: false,
    showBrandBadge: true,
    showAudioPulse: false,
    backgroundTint: 'rgba(2, 6, 23, 0.14)',
  },
  {
    id: 'edu_dynamic',
    name: 'Éducatif Dynamique',
    tagline: 'Sous-titres structurés, idéal pour tutoriels et conseils',
    defaultPrimary: '#1e1b4b',
    defaultAccent: '#818cf8',
    captionStyle: 'box_clean',
    captionPosition: 'bottom',
    zoomStrength: 0.05,
    showProgressBar: true,
    showHookBanner: true,
    showVignette: false,
    showBrandBadge: true,
    showAudioPulse: false,
    backgroundTint: 'rgba(15, 23, 42, 0.12)',
  },
  {
    id: 'news_flash',
    name: 'Flash Actualité',
    tagline: 'Bandeau titre contrasté façon JT moderne',
    defaultPrimary: '#0f172a',
    defaultAccent: '#f43f5e',
    captionStyle: 'box_clean',
    captionPosition: 'bottom',
    zoomStrength: 0.04,
    showProgressBar: true,
    showHookBanner: true,
    showVignette: true,
    showBrandBadge: true,
    showAudioPulse: false,
    backgroundTint: 'rgba(15, 23, 42, 0.25)',
  },
];

export interface CutTranscriptSegment {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
  deleted?: boolean;
  emphasisWord?: string;
  zoomBoost?: number; // 1.0 - 1.15
  isSilence?: boolean;
}

export interface CutBrandKit {
  brandName: string;
  primaryColor: string;
  accentColor: string;
  logoText?: string;
  logoDataUrl?: string | null;
}

export interface ViralStyleDna {
  name: string;
  recommendedTemplate: CutMotionTemplateId;
  recommendedAspect: CutAspectRatio;
  pacingLabel: string;
  avgCutSec: number;
  hookFormula: string;
  captionStyle: CutCaptionStyle;
  captionPosition: CutCaptionPosition;
  accentColor: string;
  zoomStrength: number;
  visualNotes: string[];
  recommendedTips: string[];
}

export interface VideoEditPlan {
  version: 1;
  projectId: string;
  title: string;
  sourceFileName: string;
  sourceDurationSec: number;
  aspectRatio: CutAspectRatio;
  templateId: CutMotionTemplateId;
  hookTitle: string;
  hookDurationSec: number;
  outroCta: string;
  outroDurationSec: number;
  captionStyle: CutCaptionStyle;
  captionPosition: CutCaptionPosition;
  captionFontScale: number; // 0.8 - 1.4
  showProgressBar: boolean;
  showAudioPulse: boolean;
  zoomStrength: number; // 0 - 0.14
  autoRemoveSilences: boolean;
  brand: CutBrandKit;
  segments: CutTranscriptSegment[];
  socialCopy?: {
    caption: string;
    hashtags: string[];
    hookVariants: string[];
  };
  viralDna?: ViralStyleDna | null;
  engineTarget: CutRenderEngine;
  createdAt: string;
  updatedAt: string;
}

export interface CutEngineCloudStatus {
  cloudEnabled: boolean;
  cloudConfigured: boolean;
  browserExportReady: true;
  mode: 'browser_only' | 'hybrid_ready';
}

export function getTemplateSpec(id: CutMotionTemplateId): CutMotionTemplateSpec {
  return CUT_MOTION_TEMPLATES.find((t) => t.id === id) || CUT_MOTION_TEMPLATES[0];
}

export function getActiveSegments(plan: VideoEditPlan): CutTranscriptSegment[] {
  return plan.segments
    .filter((seg) => !seg.deleted && seg.endSec > seg.startSec + 0.05)
    .sort((a, b) => a.startSec - b.startSec);
}

export function computeOutputDurationSec(plan: VideoEditPlan): number {
  const active = getActiveSegments(plan);
  const body = active.reduce((sum, seg) => sum + Math.max(0, seg.endSec - seg.startSec), 0);
  const outro = plan.outroCta.trim() ? Math.max(0, plan.outroDurationSec) : 0;
  return Number((body + outro).toFixed(2));
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function formatSrtTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(Math.min(999, ms)).padStart(3, '0')}`;
}

export function buildSrtFromPlan(plan: VideoEditPlan): string {
  const active = getActiveSegments(plan);
  let cursor = 0;
  const lines: string[] = [];
  active.forEach((seg, idx) => {
    const dur = Math.max(0.1, seg.endSec - seg.startSec);
    lines.push(String(idx + 1));
    lines.push(`${formatSrtTime(cursor)} --> ${formatSrtTime(cursor + dur)}`);
    lines.push(seg.text.trim() || '...');
    lines.push('');
    cursor += dur;
  });
  return lines.join('\n');
}

export function buildDefaultEditPlan(input: {
  sourceFileName: string;
  sourceDurationSec: number;
  brandName?: string;
}): VideoEditPlan {
  const duration = Math.max(1, Number(input.sourceDurationSec || 15));
  const chunkLen = Math.min(4.5, Math.max(2.5, duration / Math.max(2, Math.ceil(duration / 4))));
  const segments: CutTranscriptSegment[] = [];
  let cursor = 0;
  let i = 1;
  while (cursor < duration - 0.1 && i <= 60) {
    const end = Math.min(duration, Number((cursor + chunkLen).toFixed(2)));
    segments.push({
      id: `seg_${i}`,
      startSec: Number(cursor.toFixed(2)),
      endSec: end,
      text: i === 1 ? 'Accroche forte dès les 3 premières secondes' : `Séquence ${i} — ajoutez votre texte ou lancez la transcription`,
      deleted: false,
      zoomBoost: i === 1 ? 1.07 : i % 2 === 0 ? 1.04 : 1,
    });
    cursor = end;
    i += 1;
  }

  const now = new Date().toISOString();
  return {
    version: 1,
    projectId: `cut_${Date.now()}`,
    title: input.sourceFileName.replace(/\.[^.]+$/, '') || 'Mon Montage Geniis',
    sourceFileName: input.sourceFileName,
    sourceDurationSec: duration,
    aspectRatio: '9:16',
    templateId: 'punchy_viral',
    hookTitle: 'Regardez ça jusqu’à la fin',
    hookDurationSec: Math.min(3.5, duration),
    outroCta: 'Abonnez-vous pour la suite',
    outroDurationSec: 2.2,
    captionStyle: 'highlight_word',
    captionPosition: 'center',
    captionFontScale: 1,
    showProgressBar: true,
    showAudioPulse: false,
    zoomStrength: 0.07,
    autoRemoveSilences: true,
    brand: {
      brandName: input.brandName || 'Ma Marque',
      primaryColor: '#0f172a',
      accentColor: '#facc15',
      logoText: (input.brandName || 'G').slice(0, 1).toUpperCase(),
      logoDataUrl: null,
    },
    segments,
    socialCopy: {
      caption: 'Découvrez ce moment clé en format dynamique.',
      hashtags: ['#video', '#business', '#astuce', '#geniis'],
      hookVariants: [
        'L’erreur que presque tout le monde fait',
        'Voici comment passer au niveau supérieur',
        'En 30 secondes, tout devient clair',
      ],
    },
    viralDna: null,
    engineTarget: 'browser',
    createdAt: now,
    updatedAt: now,
  };
}
