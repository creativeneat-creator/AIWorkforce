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
