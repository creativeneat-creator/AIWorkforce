import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL } from '@ffmpeg/util';
import {
  CUT_ASPECT_SPECS,
  computeOutputDurationSec,
  getActiveSegments,
  getTemplateSpec,
  type CutTranscriptSegment,
  type VideoEditPlan,
} from '../shared/cutEngineTypes';

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoadPromise: Promise<FFmpeg> | null = null;

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines.slice(0, 4);
}

export function drawCutFrame(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  videoEl: HTMLVideoElement | null;
  logoImg?: HTMLImageElement | null;
  plan: VideoEditPlan;
  outputTimeSec: number;
  activeSegment: CutTranscriptSegment | null;
  segmentProgress: number; // 0..1
  inOutro: boolean;
  outroProgress: number; // 0..1
}) {
  const {
    ctx,
    width,
    height,
    videoEl,
    logoImg,
    plan,
    outputTimeSec,
    activeSegment,
    segmentProgress,
    inOutro,
    outroProgress,
  } = params;

  const tpl = getTemplateSpec(plan.templateId);
  const totalDur = Math.max(0.5, computeOutputDurationSec(plan));
  const globalProgress = Math.max(0, Math.min(1, outputTimeSec / totalDur));
  const unit = Math.min(width, height) / 360;

  ctx.save();
  ctx.fillStyle = plan.brand.primaryColor || tpl.defaultPrimary;
  ctx.fillRect(0, 0, width, height);

  if (inOutro) {
    // End card / CTA animated slide
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, plan.brand.primaryColor || '#0f172a');
    grad.addColorStop(1, '#020617');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    const alpha = Math.min(1, outroProgress * 2.5);
    ctx.globalAlpha = alpha;

    // Decorative accent ring
    ctx.strokeStyle = plan.brand.accentColor || tpl.defaultAccent;
    ctx.lineWidth = 4 * unit;
    ctx.beginPath();
    ctx.arc(width / 2, height * 0.42, (34 + outroProgress * 6) * unit, 0, Math.PI * 2);
    ctx.stroke();

    if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
      const sz = 52 * unit;
      ctx.save();
      roundRectPath(ctx, width / 2 - sz / 2, height * 0.42 - sz / 2, sz, sz, 14 * unit);
      ctx.clip();
      ctx.drawImage(logoImg, width / 2 - sz / 2, height * 0.42 - sz / 2, sz, sz);
      ctx.restore();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${28 * unit}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        (plan.brand.logoText || plan.brand.brandName || 'G').slice(0, 2).toUpperCase(),
        width / 2,
        height * 0.42,
      );
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${20 * unit}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    const ctaLines = wrapTextLines(ctx, plan.outroCta || 'Abonnez-vous pour la suite', width * 0.8);
    ctaLines.forEach((line, idx) => {
      ctx.fillText(line, width / 2, height * 0.56 + idx * 26 * unit);
    });

    ctx.fillStyle = plan.brand.accentColor || tpl.defaultAccent;
    ctx.font = `700 ${12 * unit}px Inter, system-ui, sans-serif`;
    ctx.fillText(plan.brand.brandName || 'Geniis', width / 2, height * 0.56 + ctaLines.length * 26 * unit + 18 * unit);

    ctx.restore();
    return;
  }

  // Draw source video with cover-crop + smooth zoom motion
  const segZoom = activeSegment?.zoomBoost ?? 1;
  const dynamicZoom = 1 + plan.zoomStrength * Math.sin(segmentProgress * Math.PI) * 0.65 + (segZoom - 1) * 0.6;
  const scaleBoost = Math.max(1, Math.min(1.22, dynamicZoom));

  if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
    const vidRatio = videoEl.videoWidth / videoEl.videoHeight;
    const canvasRatio = width / height;
    let drawW = width;
    let drawH = height;
    if (vidRatio > canvasRatio) {
      drawH = height * scaleBoost;
      drawW = drawH * vidRatio;
    } else {
      drawW = width * scaleBoost;
      drawH = drawW / vidRatio;
    }
    const dx = (width - drawW) / 2;
    const dy = (height - drawH) / 2;
    ctx.drawImage(videoEl, dx, dy, drawW, drawH);
  } else {
    // Stylized placeholder gradient when no video is loaded yet
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = `600 ${14 * unit}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('Importez une vidéo pour prévisualiser le montage', width / 2, height / 2);
  }

  // Subtle background tint for caption contrast
  if (tpl.backgroundTint) {
    ctx.fillStyle = tpl.backgroundTint;
    ctx.fillRect(0, 0, width, height);
  }

  if (tpl.showVignette) {
    const vig = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.28,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72,
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  // Brand badge (top-left)
  if (tpl.showBrandBadge && (plan.brand.brandName || logoImg)) {
    const padX = 16 * unit;
    const padY = 18 * unit;
    const badgeH = 26 * unit;
    ctx.font = `700 ${10.5 * unit}px Inter, system-ui, sans-serif`;
    const brandText = (plan.brand.brandName || '').slice(0, 22);
    const textW = ctx.measureText(brandText).width;
    const badgeW = Math.min(width * 0.55, textW + 38 * unit);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    roundRectPath(ctx, padX, padY, badgeW, badgeH, badgeH / 2);
    ctx.fill();

    if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
      ctx.save();
      roundRectPath(ctx, padX + 4 * unit, padY + 3 * unit, 20 * unit, 20 * unit, 10 * unit);
      ctx.clip();
      ctx.drawImage(logoImg, padX + 4 * unit, padY + 3 * unit, 20 * unit, 20 * unit);
      ctx.restore();
    } else {
      ctx.fillStyle = plan.brand.accentColor || tpl.defaultAccent;
      ctx.beginPath();
      ctx.arc(padX + 14 * unit, padY + badgeH / 2, 8.5 * unit, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = `900 ${9.5 * unit}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        (plan.brand.logoText || brandText || 'G').slice(0, 1).toUpperCase(),
        padX + 14 * unit,
        padY + badgeH / 2 + 0.5,
      );
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${10.5 * unit}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(brandText, padX + 29 * unit, padY + badgeH / 2 + 0.5);
  }

  // Opening Hook Banner
  if (
    tpl.showHookBanner &&
    plan.hookTitle.trim() &&
    outputTimeSec <= Math.max(0.5, plan.hookDurationSec)
  ) {
    const enter = Math.min(1, outputTimeSec / 0.28);
    const exit = outputTimeSec > plan.hookDurationSec - 0.3
      ? Math.max(0, (plan.hookDurationSec - outputTimeSec) / 0.3)
      : 1;
    const opacity = enter * exit;
    ctx.save();
    ctx.globalAlpha = opacity;
    const hookFontSize = 15 * unit;
    ctx.font = `800 ${hookFontSize}px Inter, system-ui, sans-serif`;
    const hookLines = wrapTextLines(ctx, plan.hookTitle, width * 0.78).slice(0, 2);
    const lineH = 20 * unit;
    const boxW = Math.min(
      width * 0.88,
      Math.max(...hookLines.map((l) => ctx.measureText(l).width)) + 30 * unit,
    );
    const boxH = hookLines.length * lineH + 18 * unit;
    const boxX = (width - boxW) / 2;
    const boxY = height * 0.14 - (1 - enter) * 14 * unit;

    ctx.fillStyle = plan.brand.accentColor || tpl.defaultAccent;
    roundRectPath(ctx, boxX, boxY, boxW, boxH, 12 * unit);
    ctx.fill();

    ctx.fillStyle = plan.templateId === 'news_flash' ? '#ffffff' : '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    hookLines.forEach((line, idx) => {
      ctx.fillText(line, width / 2, boxY + 9 * unit + (idx + 0.5) * lineH);
    });
    ctx.restore();
  }

  // Optional audio pulse visualizer (Podcast Pro)
  if (plan.showAudioPulse || tpl.showAudioPulse) {
    const bars = 16;
    const barW = 4.5 * unit;
    const gap = 3.5 * unit;
    const totalW = bars * barW + (bars - 1) * gap;
    const startX = (width - totalW) / 2;
    const baseY = height * 0.66;
    ctx.fillStyle = plan.brand.accentColor || tpl.defaultAccent;
    for (let i = 0; i < bars; i += 1) {
      const wave = 0.35 + 0.65 * Math.abs(Math.sin(outputTimeSec * 6.5 + i * 0.7));
      const h = (8 + wave * 24) * unit;
      roundRectPath(ctx, startX + i * (barW + gap), baseY - h / 2, barW, h, 3 * unit);
      ctx.fill();
    }
  }

  // Dynamic Caption Overlay
  const captionText = activeSegment?.text?.trim();
  if (captionText) {
    const scale = Math.max(0.8, Math.min(1.4, plan.captionFontScale || 1));
    const fontSize = (plan.aspectRatio === '16:9' ? 18 : 17) * unit * scale;
    ctx.font = `${plan.captionStyle === 'minimal' ? '600' : '800'} ${fontSize}px Inter, system-ui, sans-serif`;
    const lines = wrapTextLines(ctx, captionText, width * 0.84);
    const lineH = fontSize * 1.32;
    const totalTextH = lines.length * lineH;

    let anchorY = height * 0.74;
    if (plan.captionPosition === 'center') anchorY = height * 0.54;
    if (plan.captionPosition === 'top') anchorY = height * 0.28;
    const startY = anchorY - totalTextH / 2;

    if (plan.captionStyle === 'box_clean') {
      const boxW = Math.min(
        width * 0.9,
        Math.max(...lines.map((l) => ctx.measureText(l).width)) + 28 * unit,
      );
      ctx.fillStyle =
        plan.templateId === 'news_flash'
          ? 'rgba(15, 23, 42, 0.9)'
          : 'rgba(15, 23, 42, 0.74)';
      roundRectPath(
        ctx,
        (width - boxW) / 2,
        startY - 10 * unit,
        boxW,
        totalTextH + 20 * unit,
        12 * unit,
      );
      ctx.fill();

      if (plan.templateId === 'news_flash') {
        ctx.fillStyle = plan.brand.accentColor || '#f43f5e';
        ctx.fillRect((width - boxW) / 2, startY - 10 * unit, 5 * unit, totalTextH + 20 * unit);
      }

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      lines.forEach((line, idx) => {
        ctx.fillText(line, width / 2, startY + (idx + 0.5) * lineH);
      });
    } else if (plan.captionStyle === 'highlight_word') {
      const allWords = captionText.split(/\s+/).filter(Boolean);
      const activeIdx = Math.min(
        allWords.length - 1,
        Math.floor(segmentProgress * allWords.length),
      );
      let globalWordCounter = 0;

      lines.forEach((line, lineIdx) => {
        const lineWords = line.split(/\s+/).filter(Boolean);
        const spaceW = ctx.measureText(' ').width;
        const wordWidths = lineWords.map((w) => ctx.measureText(w).width);
        const totalLineW =
          wordWidths.reduce((s, w) => s + w, 0) + spaceW * Math.max(0, lineWords.length - 1);
        let xCursor = (width - totalLineW) / 2;
        const yCenter = startY + (lineIdx + 0.5) * lineH;

        lineWords.forEach((word, wi) => {
          const wWidth = wordWidths[wi];
          const isHighlighted = globalWordCounter === activeIdx;
          const isEmphasis =
            activeSegment?.emphasisWord &&
            word.toLowerCase().includes(activeSegment.emphasisWord.toLowerCase());

          if (isHighlighted || isEmphasis) {
            ctx.fillStyle = plan.brand.accentColor || tpl.defaultAccent;
            roundRectPath(
              ctx,
              xCursor - 4 * unit,
              yCenter - fontSize * 0.62,
              wWidth + 8 * unit,
              fontSize * 1.24,
              6 * unit,
            );
            ctx.fill();
            ctx.fillStyle = '#0f172a';
          } else {
            ctx.lineWidth = 4 * unit;
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.strokeText(word, xCursor, yCenter);
            ctx.fillStyle = '#ffffff';
          }

          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(word, xCursor, yCenter);
          xCursor += wWidth + spaceW;
          globalWordCounter += 1;
        });
      });
    } else if (plan.captionStyle === 'outline_bold') {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      lines.forEach((line, idx) => {
        const y = startY + (idx + 0.5) * lineH;
        ctx.lineWidth = 5 * unit;
        ctx.strokeStyle = '#020617';
        ctx.strokeText(line, width / 2, y);
        ctx.fillStyle = idx === lines.length - 1 ? plan.brand.accentColor || '#10b981' : '#ffffff';
        ctx.fillText(line, width / 2, y);
      });
    } else {
      // Minimal editorial
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 10 * unit;
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      lines.forEach((line, idx) => {
        ctx.fillText(line, width / 2, startY + (idx + 0.5) * lineH);
      });
      ctx.restore();
    }
  }

  // Progress bar
  if (plan.showProgressBar) {
    const barH = 5 * unit;
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(0, height - barH, width, barH);
    ctx.fillStyle = plan.brand.accentColor || tpl.defaultAccent;
    ctx.fillRect(0, height - barH, width * globalProgress, barH);
  }

  ctx.restore();
}

export async function getBrowserVideoDurationSec(file: File): Promise<number> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<number>((resolve, reject) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.src = url;
      video.onloadedmetadata = () => {
        const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 15;
        resolve(Number(dur.toFixed(2)));
      };
      video.onerror = () => reject(new Error('Impossible de lire les métadonnées de la vidéo.'));
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function extractKeyframesFromVideo(file: File, maxFrames = 5): Promise<string[]> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';
  video.src = url;

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error('Lecture de la vidéo de référence impossible.'));
    });

    const dur = Math.max(1, video.duration || 10);
    const canvas = document.createElement('canvas');
    const targetW = 480;
    const scale = targetW / Math.max(1, video.videoWidth || 480);
    canvas.width = targetW;
    canvas.height = Math.max(240, Math.round((video.videoHeight || 270) * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return [];

    const frames: string[] = [];
    for (let i = 0; i < maxFrames; i += 1) {
      const ratio = (i + 0.5) / maxFrames;
      const targetTime = Math.min(Math.max(0.1, dur - 0.1), dur * ratio);
      video.currentTime = targetTime;
      await new Promise<void>((resolve) => {
        video.onseeked = () => resolve();
        setTimeout(resolve, 1500);
      });
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      frames.push(canvas.toDataURL('image/jpeg', 0.68));
    }
    return frames;
  } finally {
    video.src = '';
    URL.revokeObjectURL(url);
  }
}

function encodeAudioBufferToWavBase64(buffer: AudioBuffer, maxSeconds = 95): string {
  const sampleRate = 16000;
  const maxSamples = Math.min(Math.floor(buffer.duration * sampleRate), sampleRate * maxSeconds);
  const ch0 = buffer.getChannelData(0);
  const ratio = buffer.sampleRate / sampleRate;

  const pcm = new Int16Array(maxSamples);
  for (let i = 0; i < maxSamples; i += 1) {
    const srcIdx = Math.min(ch0.length - 1, Math.floor(i * ratio));
    const s = Math.max(-1, Math.min(1, ch0[srcIdx] || 0));
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }

  const byteLen = 44 + pcm.length * 2;
  const ab = new ArrayBuffer(byteLen);
  const view = new DataView(ab);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcm.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, pcm.length * 2, true);

  let offset = 44;
  for (let i = 0; i < pcm.length; i += 1) {
    view.setInt16(offset, pcm[i], true);
    offset += 2;
  }

  const bytes = new Uint8Array(ab);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

export async function extractAudioClipForTranscription(file: File, maxSeconds = 90): Promise<string> {
  const arrayBuf = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) throw new Error('AudioContext indisponible sur ce navigateur.');
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
    return encodeAudioBufferToWavBase64(decoded, maxSeconds);
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

async function getLoadedFfmpeg(onStatus?: (msg: string) => void): Promise<FFmpeg> {
  if (ffmpegInstance) return ffmpegInstance;
  if (ffmpegLoadPromise) return ffmpegLoadPromise;

  ffmpegLoadPromise = (async () => {
    onStatus?.('Chargement du moteur vidéo FFmpeg dans le navigateur (première utilisation)...');
    const mirrors = [
      'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm',
      'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm',
    ];
    let lastError: unknown = null;
    for (const baseURL of mirrors) {
      try {
        const ffmpeg = new FFmpeg();
        await ffmpeg.load({
          coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
          wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
        });
        ffmpegInstance = ffmpeg;
        return ffmpeg;
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError instanceof Error
      ? lastError
      : new Error('Impossible de charger le moteur FFmpeg dans le navigateur.');
  })();

  try {
    return await ffmpegLoadPromise;
  } catch (err) {
    ffmpegLoadPromise = null;
    throw err;
  }
}

export async function exportPlanToVideoBlob(params: {
  file: File;
  plan: VideoEditPlan;
  logoImg?: HTMLImageElement | null;
  preferMp4?: boolean;
  onProgress?: (pct: number, statusLabel: string) => void;
}): Promise<{ blob: Blob; ext: 'mp4' | 'webm'; usedFfmpegMp4: boolean }> {
  const { file, plan, logoImg, preferMp4 = true, onProgress } = params;
  const spec = CUT_ASPECT_SPECS[plan.aspectRatio];
  const exportWidth = Math.min(720, spec.width === 1920 ? 1280 : spec.width);
  const exportHeight = Math.round((exportWidth * spec.height) / spec.width);

  const activeSegments = getActiveSegments(plan);
  if (activeSegments.length === 0) {
    throw new Error('Toutes les séquences ont été supprimées. Réactivez au moins une séquence.');
  }

  const totalOutDur = Math.max(0.5, computeOutputDurationSec(plan));
  const canvas = document.createElement('canvas');
  canvas.width = exportWidth;
  canvas.height = exportHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Rendu graphique indisponible sur ce navigateur.');

  const sourceUrl = URL.createObjectURL(file);
  const videoEl = document.createElement('video');
  videoEl.src = sourceUrl;
  videoEl.playsInline = true;
  videoEl.crossOrigin = 'anonymous';
  videoEl.preload = 'auto';

  try {
    onProgress?.(4, 'Préparation du rendu local...');
    await new Promise<void>((resolve, reject) => {
      videoEl.onloadeddata = () => resolve();
      videoEl.onerror = () => reject(new Error('Impossible d’ouvrir la vidéo source.'));
    });

    // Capture canvas + audio stream
    const canvasStream = canvas.captureStream(30);
    let combinedStream: MediaStream = canvasStream;
    let audioCtx: AudioContext | null = null;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        audioCtx = new AudioCtx();
        const srcNode = audioCtx.createMediaElementSource(videoEl);
        const dest = audioCtx.createMediaStreamDestination();
        srcNode.connect(dest);
        combinedStream = new MediaStream([
          ...canvasStream.getVideoTracks(),
          ...dest.stream.getAudioTracks(),
        ]);
      }
    } catch {
      videoEl.muted = true;
    }

    const mimeCandidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
    const recorder = new MediaRecorder(
      combinedStream,
      mimeType ? { mimeType, videoBitsPerSecond: 3_500_000 } : undefined,
    );

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const stoppedPromise = new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
      };
    });

    recorder.start(250);
    let outputCursor = 0;

    for (let i = 0; i < activeSegments.length; i += 1) {
      const seg = activeSegments[i];
      const segDur = Math.max(0.15, seg.endSec - seg.startSec);
      videoEl.currentTime = seg.startSec;
      await new Promise<void>((resolve) => {
        videoEl.onseeked = () => resolve();
        setTimeout(resolve, 600);
      });
      if (audioCtx && audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => undefined);
      }
      await videoEl.play().catch(() => undefined);

      await new Promise<void>((resolve) => {
        const tick = () => {
          const elapsed = Math.max(0, videoEl.currentTime - seg.startSec);
          const progress = Math.min(1, elapsed / segDur);
          const currentOut = outputCursor + elapsed;

          drawCutFrame({
            ctx,
            width: exportWidth,
            height: exportHeight,
            videoEl,
            logoImg,
            plan,
            outputTimeSec: currentOut,
            activeSegment: seg,
            segmentProgress: progress,
            inOutro: false,
            outroProgress: 0,
          });

          const pct = Math.min(76, 6 + Math.round((currentOut / totalOutDur) * 70));
          onProgress?.(pct, `Rendu des séquences (${i + 1}/${activeSegments.length})...`);

          if (videoEl.currentTime >= seg.endSec - 0.04 || videoEl.ended) {
            videoEl.pause();
            resolve();
            return;
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });

      outputCursor += segDur;
    }

    // Optional outro card
    if (plan.outroCta.trim() && plan.outroDurationSec > 0.2) {
      videoEl.pause();
      const outroMs = plan.outroDurationSec * 1000;
      const startTs = performance.now();
      await new Promise<void>((resolve) => {
        const drawOutro = () => {
          const elapsedMs = performance.now() - startTs;
          const p = Math.min(1, elapsedMs / outroMs);
          drawCutFrame({
            ctx,
            width: exportWidth,
            height: exportHeight,
            videoEl: null,
            logoImg,
            plan,
            outputTimeSec: outputCursor + elapsedMs / 1000,
            activeSegment: null,
            segmentProgress: 0,
            inOutro: true,
            outroProgress: p,
          });
          onProgress?.(Math.min(82, 76 + Math.round(p * 6)), 'Ajout du carton de fin...');
          if (elapsedMs >= outroMs) {
            resolve();
            return;
          }
          requestAnimationFrame(drawOutro);
        };
        requestAnimationFrame(drawOutro);
      });
    }

    recorder.stop();
    if (audioCtx) await audioCtx.close().catch(() => undefined);
    const webmBlob = await stoppedPromise;

    if (!preferMp4) {
      onProgress?.(100, 'Vidéo WebM prête !');
      return { blob: webmBlob, ext: 'webm', usedFfmpegMp4: false };
    }

    try {
      const ffmpeg = await getLoadedFfmpeg((msg) => onProgress?.(85, msg));
      onProgress?.(88, 'Conversion MP4 universelle (FFmpeg)...');
      const webmBytes = new Uint8Array(await webmBlob.arrayBuffer());
      await ffmpeg.writeFile('input.webm', webmBytes);
      await ffmpeg.exec([
        '-i',
        'input.webm',
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        'output.mp4',
      ]);
      const mp4Data = await ffmpeg.readFile('output.mp4');
      await ffmpeg.deleteFile('input.webm').catch(() => undefined);
      await ffmpeg.deleteFile('output.mp4').catch(() => undefined);

      const uint8 = mp4Data instanceof Uint8Array ? mp4Data : new TextEncoder().encode(String(mp4Data));
      const cleanBuffer = new ArrayBuffer(uint8.byteLength);
      new Uint8Array(cleanBuffer).set(uint8);
      const mp4Blob = new Blob([cleanBuffer], { type: 'video/mp4' });
      onProgress?.(100, 'Votre vidéo MP4 est prête !');
      return { blob: mp4Blob, ext: 'mp4', usedFfmpegMp4: true };
    } catch {
      onProgress?.(100, 'Export terminé au format WebM (compatibilité navigateur).');
      return { blob: webmBlob, ext: 'webm', usedFfmpegMp4: false };
    }
  } finally {
    videoEl.pause();
    videoEl.src = '';
    URL.revokeObjectURL(sourceUrl);
  }
}

export function buildPowerUserFfmpegCommand(plan: VideoEditPlan): string {
  const spec = CUT_ASPECT_SPECS[plan.aspectRatio];
  const active = getActiveSegments(plan);
  const safeIn = `"${plan.sourceFileName.replace(/"/g, '')}"`;
  const safeOut = `"${(plan.title || 'montage').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${plan.aspectRatio.replace(':', 'x')}.mp4"`;
  if (active.length === 0) return `ffmpeg -i ${safeIn} -vf "scale=${spec.width}:${spec.height}" ${safeOut}`;

  const filters = active
    .map(
      (s, i) =>
        `[0:v]trim=start=${s.startSec}:end=${s.endSec},setpts=PTS-STARTPTS[v${i}];[0:a]atrim=start=${s.startSec}:end=${s.endSec},asetpts=PTS-STARTPTS[a${i}]`,
    )
    .join(';');
  const concatInputs = active.map((_, i) => `[v${i}][a${i}]`).join('');
  return `ffmpeg -i ${safeIn} -filter_complex "${filters};${concatInputs}concat=n=${active.length}:v=1:a=1[vcat][acat];[vcat]scale=${spec.width}:${spec.height}:force_original_aspect_ratio=increase,crop=${spec.width}:${spec.height}[vout]" -map "[vout]" -map "[acat]" -c:v libx264 -preset fast -pix_fmt yuv420p -c:a aac ${safeOut}`;
}
