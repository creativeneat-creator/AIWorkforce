export const MAX_TICKET_IMAGE_BYTES = 90 * 1024; // 90 Ko (92 160 octets)
const TARGET_SAFE_BYTES = MAX_TICKET_IMAGE_BYTES - 512;

export interface CompressedImageResult {
  file: File;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  mimeType: string;
}

const ALLOWED_INPUT_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
]);

async function loadImageDimensions(file: File): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // fallback to HTMLImageElement
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Impossible de décoder cette image.'));
      el.src = objectUrl;
    });
    return {
      width: img.naturalWidth || img.width || 1,
      height: img.naturalHeight || img.height || 1,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function replaceExtension(filename: string, ext: string): string {
  const clean = filename.replace(/\.[^.]+$/, '') || 'image-support';
  return `${clean}.${ext}`;
}

export async function compressImageUnderLimit(
  file: File,
  maxBytes: number = MAX_TICKET_IMAGE_BYTES,
): Promise<CompressedImageResult> {
  const mime = (file.type || '').toLowerCase();
  if (!mime.startsWith('image/') || !ALLOWED_INPUT_MIME.has(mime)) {
    throw new Error('Format non supporté. Utilisez une image PNG, JPEG, WebP ou GIF.');
  }

  const targetCeiling = Math.min(maxBytes, TARGET_SAFE_BYTES > 0 ? Math.max(TARGET_SAFE_BYTES, maxBytes - 512) : maxBytes);
  const loaded = await loadImageDimensions(file);

  try {
    const srcW = Math.max(1, loaded.width);
    const srcH = Math.max(1, loaded.height);
    const maxDimensions = [1280, 1024, 800, 640, 480, 360, 280];
    const qualities = [0.82, 0.7, 0.58, 0.46, 0.34, 0.25];
    const formats: Array<{ mime: string; ext: string }> = [
      { mime: 'image/webp', ext: 'webp' },
      { mime: 'image/jpeg', ext: 'jpg' },
    ];

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Compression d’image indisponible dans ce navigateur.');
    }

    let bestBlob: Blob | null = null;
    let bestWidth = srcW;
    let bestHeight = srcH;
    let bestExt = 'jpg';

    for (const maxDim of maxDimensions) {
      const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
      const targetW = Math.max(1, Math.round(srcW * scale));
      const targetH = Math.max(1, Math.round(srcH * scale));
      canvas.width = targetW;
      canvas.height = targetH;

      // White backdrop avoids black edges when transparent PNG is exported as JPEG
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
      loaded.draw(ctx, targetW, targetH);

      for (const fmt of formats) {
        for (const q of qualities) {
          const blob = await canvasToBlob(canvas, fmt.mime, q);
          if (!blob || blob.size === 0) continue;
          if (!bestBlob || blob.size < bestBlob.size) {
            bestBlob = blob;
            bestWidth = targetW;
            bestHeight = targetH;
            bestExt = fmt.ext;
          }
          if (blob.size <= targetCeiling) {
            const compressedFile = new File([blob], replaceExtension(file.name, fmt.ext), {
              type: blob.type || fmt.mime,
              lastModified: Date.now(),
            });
            return {
              file: compressedFile,
              originalBytes: file.size,
              compressedBytes: compressedFile.size,
              width: targetW,
              height: targetH,
              mimeType: compressedFile.type,
            };
          }
        }
      }
    }

    if (bestBlob && bestBlob.size <= maxBytes) {
      const compressedFile = new File([bestBlob], replaceExtension(file.name, bestExt), {
        type: bestBlob.type || 'image/jpeg',
        lastModified: Date.now(),
      });
      return {
        file: compressedFile,
        originalBytes: file.size,
        compressedBytes: compressedFile.size,
        width: bestWidth,
        height: bestHeight,
        mimeType: compressedFile.type,
      };
    }

    throw new Error(
      `Impossible de compresser « ${file.name} » sous 90 Ko. Essayez une capture plus simple.`,
    );
  } finally {
    loaded.cleanup();
  }
}

function cropCanvasToContent(sourceCanvas: HTMLCanvasElement): {
  dataUrl: string;
  width: number;
  height: number;
  trimmed: boolean;
} {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const ctx = sourceCanvas.getContext('2d');
  if (!ctx || w <= 2 || h <= 2) {
    return {
      dataUrl: sourceCanvas.toDataURL('image/png'),
      width: w,
      height: h,
      trimmed: false,
    };
  }

  let imgData: ImageData;
  try {
    imgData = ctx.getImageData(0, 0, w, h);
  } catch {
    return {
      dataUrl: sourceCanvas.toDataURL('image/png'),
      width: w,
      height: h,
      trimmed: false,
    };
  }

  const { data } = imgData;
  const isTransparent = (idx: number) => data[idx + 3] < 20;
  const isLightBackdrop = (idx: number) => {
    const a = data[idx + 3];
    if (a < 20) return true;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    return r >= 232 && g >= 232 && b >= 232 && maxC - minC <= 22;
  };

  // Inspect corners & edge midpoints to detect transparent or light solid outer padding
  const sampleCoords: Array<[number, number]> = [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
    [Math.floor(w / 2), 0],
    [Math.floor(w / 2), h - 1],
    [0, Math.floor(h / 2)],
    [w - 1, Math.floor(h / 2)],
  ];
  let transparentSamples = 0;
  let lightSamples = 0;
  for (const [cx, cy] of sampleCoords) {
    const idx = (cy * w + cx) * 4;
    if (isTransparent(idx)) {
      transparentSamples++;
    } else if (isLightBackdrop(idx)) {
      lightSamples++;
    }
  }
  const shouldTrimLightBg = lightSamples >= 4 && transparentSamples + lightSamples >= 6;
  const isBgPixel = (idx: number) =>
    shouldTrimLightBg ? isLightBackdrop(idx) : isTransparent(idx);

  // Flood-fill exterior background from the canvas perimeter so inner white artwork stays untouched
  const totalPixels = w * h;
  const exteriorBg = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const trySeed = (x: number, y: number) => {
    const pos = y * w + x;
    if (exteriorBg[pos]) return;
    if (isBgPixel(pos * 4)) {
      exteriorBg[pos] = 1;
      queue[tail++] = pos;
    }
  };

  for (let x = 0; x < w; x++) {
    trySeed(x, 0);
    trySeed(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    trySeed(0, y);
    trySeed(w - 1, y);
  }

  while (head < tail) {
    const pos = queue[head++];
    const x = pos % w;
    const y = (pos - x) / w;
    if (x > 0) trySeed(x - 1, y);
    if (x < w - 1) trySeed(x + 1, y);
    if (y > 0) trySeed(x, y - 1);
    if (y < h - 1) trySeed(x, y + 1);
  }

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const pos = y * w + x;
      if (exteriorBg[pos]) continue;
      if (isBgPixel(pos * 4)) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  if (maxX < minX || maxY < minY) {
    return {
      dataUrl: sourceCanvas.toDataURL('image/png'),
      width: w,
      height: h,
      trimmed: false,
    };
  }

  const pad = 2;
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const ex = Math.min(w - 1, maxX + pad);
  const ey = Math.min(h - 1, maxY + pad);
  const cropW = Math.max(1, ex - sx + 1);
  const cropH = Math.max(1, ey - sy + 1);

  const trimmed = sx > 2 || sy > 2 || ex < w - 3 || ey < h - 3;
  if (!trimmed) {
    return {
      dataUrl: sourceCanvas.toDataURL('image/png'),
      width: w,
      height: h,
      trimmed: false,
    };
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = cropW;
  outCanvas.height = cropH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    return {
      dataUrl: sourceCanvas.toDataURL('image/png'),
      width: w,
      height: h,
      trimmed: false,
    };
  }

  if (shouldTrimLightBg) {
    // Only strip exterior flood-filled background pixels inside the cropped rect so interior whites remain opaque
    const croppedImg = ctx.getImageData(sx, sy, cropW, cropH);
    const cd = croppedImg.data;
    for (let cy = 0; cy < cropH; cy++) {
      for (let cx = 0; cx < cropW; cx++) {
        const srcPos = (sy + cy) * w + (sx + cx);
        if (exteriorBg[srcPos]) {
          cd[(cy * cropW + cx) * 4 + 3] = 0;
        }
      }
    }
    outCtx.putImageData(croppedImg, 0, 0);
  } else {
    outCtx.drawImage(sourceCanvas, sx, sy, cropW, cropH, 0, 0, cropW, cropH);
  }

  return {
    dataUrl: outCanvas.toDataURL('image/png'),
    width: cropW,
    height: cropH,
    trimmed: true,
  };
}

export async function autoTrimLogoFromDataUrl(dataUrl: string): Promise<{
  dataUrl: string;
  width: number;
  height: number;
  trimmed: boolean;
}> {
  if (!dataUrl || dataUrl.startsWith('data:image/svg+xml') || /\.svg(\?|$)/i.test(dataUrl)) {
    return { dataUrl, width: 0, height: 0, trimmed: false };
  }
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    if (!dataUrl.startsWith('data:')) {
      el.crossOrigin = 'anonymous';
    }
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Impossible de charger ce logo pour le recadrage.'));
    el.src = dataUrl;
  });
  const w = img.naturalWidth || img.width || 1;
  const h = img.naturalHeight || img.height || 1;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { dataUrl, width: w, height: h, trimmed: false };
  ctx.drawImage(img, 0, 0, w, h);
  return cropCanvasToContent(canvas);
}

export async function autoTrimLogoImage(file: File): Promise<{
  dataUrl: string;
  width: number;
  height: number;
  trimmed: boolean;
}> {
  const mime = (file.type || '').toLowerCase();
  if (mime === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () =>
        typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('SVG illisible.'));
      reader.onerror = () => reject(new Error('Lecture SVG impossible.'));
      reader.readAsDataURL(file);
    });
    return { dataUrl, width: 0, height: 0, trimmed: false };
  }

  const loaded = await loadImageDimensions(file);
  try {
    const srcW = Math.max(1, loaded.width);
    const srcH = Math.max(1, loaded.height);
    const scale = Math.min(1, 1400 / Math.max(srcW, srcH));
    const w = Math.max(1, Math.round(srcW * scale));
    const h = Math.max(1, Math.round(srcH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Traitement Canvas indisponible.');
    }
    loaded.draw(ctx, w, h);
    return cropCanvasToContent(canvas);
  } finally {
    loaded.cleanup();
  }
}
