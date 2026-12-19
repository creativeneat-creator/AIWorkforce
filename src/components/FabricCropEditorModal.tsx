import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Eraser,
  Grid,
  Lasso,
  Maximize2,
  Paintbrush,
  Redo2,
  RefreshCw,
  RotateCcw,
  Scissors,
  Sparkles,
  Undo2,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface CropInsets {
  top: number; // 0..0.45
  bottom: number; // 0..0.45
  left: number; // 0..0.45
  right: number; // 0..0.45
}

export interface ExcludedRect {
  id: string;
  x: number; // normalized 0..1 relative to cropped image
  y: number;
  w: number;
  h: number;
}

export interface Point2D {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

type EditorTool = 'quad' | 'brush' | 'lasso' | 'wand' | 'edges';
type SeamlessMode = 'mirror' | 'crossfade' | 'none';
type RepairMode = 'heal' | 'transparent';

// ---------------------------------------------------------------------------
// 1. Homography (Perspective 4-Corner Flattening) Math — 100% Local
// ---------------------------------------------------------------------------
function solveLinearSystem8(A: number[][], b: number[]): number[] | null {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(M[r][col]);
      if (v > maxVal) {
        maxVal = v;
        pivot = r;
      }
    }
    if (maxVal < 1e-10) return null;
    if (pivot !== col) {
      const tmp = M[col];
      M[col] = M[pivot];
      M[pivot] = tmp;
    }
    const div = M[col][col];
    for (let c = col; c <= n; c++) M[col][c] /= div;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let c = col; c <= n; c++) M[r][c] -= factor * M[col][c];
    }
  }
  return M.map((row) => row[n]);
}

/**
 * Computes projective matrix mapping unit square [0,1]^2 -> quad [TL, TR, BR, BL]
 */
function computeUnitToQuadHomography(quad: [Point2D, Point2D, Point2D, Point2D]): number[] | null {
  const dst: Array<[number, number]> = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [u, v] = dst[i];
    const { x, y } = quad[i];
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    b.push(x);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    b.push(y);
  }
  const h = solveLinearSystem8(A, b);
  if (!h) return null;
  return [...h, 1];
}

/**
 * Warps a 4-corner tilted quad from source canvas into a straightened flat rectangle.
 */
export function flattenQuadToCanvas(
  source: HTMLCanvasElement,
  quad: [Point2D, Point2D, Point2D, Point2D],
  outW: number,
  outH: number,
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const octx = out.getContext('2d')!;
  const sctx = source.getContext('2d')!;
  const sw = source.width;
  const sh = source.height;
  const srcImg = sctx.getImageData(0, 0, sw, sh);
  const src = srcImg.data;
  const dstImg = octx.createImageData(outW, outH);
  const dst = dstImg.data;

  const H = computeUnitToQuadHomography(quad);
  if (!H) {
    octx.drawImage(source, 0, 0, outW, outH);
    return out;
  }

  for (let y = 0; y < outH; y++) {
    const v = outH > 1 ? y / (outH - 1) : 0;
    for (let x = 0; x < outW; x++) {
      const u = outW > 1 ? x / (outW - 1) : 0;
      const denom = H[6] * u + H[7] * v + 1;
      const sx = ((H[0] * u + H[1] * v + H[2]) / denom) * (sw - 1);
      const sy = ((H[3] * u + H[4] * v + H[5]) / denom) * (sh - 1);

      const di = (y * outW + x) * 4;
      if (sx < 0 || sy < 0 || sx >= sw - 1 || sy >= sh - 1) {
        dst[di] = 0;
        dst[di + 1] = 0;
        dst[di + 2] = 0;
        dst[di + 3] = 0;
        continue;
      }

      // Bilinear sampling for razor-sharp straightened motifs
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const fx = sx - x0;
      const fy = sy - y0;
      const x1 = x0 + 1;
      const y1 = y0 + 1;

      const i00 = (y0 * sw + x0) * 4;
      const i10 = (y0 * sw + x1) * 4;
      const i01 = (y1 * sw + x0) * 4;
      const i11 = (y1 * sw + x1) * 4;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      dst[di] = src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11;
      dst[di + 1] = src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11;
      dst[di + 2] = src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11;
      dst[di + 3] = src[i00 + 3] * w00 + src[i10 + 3] * w10 + src[i01 + 3] * w01 + src[i11 + 3] * w11;
    }
  }

  octx.putImageData(dstImg, 0, 0);
  return out;
}

/**
 * Heuristically detects a tight 4-corner interior quad on tilted fabric photos
 * (avoids bright white corners and soft gray drop shadows).
 */
export function autoDetectFabricQuad(img: HTMLImageElement): [Point2D, Point2D, Point2D, Point2D] {
  const sw = 128;
  const sh = 128;
  const c = document.createElement('canvas');
  c.width = sw;
  c.height = sh;
  const ctx = c.getContext('2d');
  if (!ctx) {
    return [
      { x: 0.08, y: 0.08 },
      { x: 0.92, y: 0.08 },
      { x: 0.92, y: 0.92 },
      { x: 0.08, y: 0.92 },
    ];
  }
  ctx.drawImage(img, 0, 0, sw, sh);
  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, sw, sh).data;
  } catch {
    return [
      { x: 0.08, y: 0.08 },
      { x: 0.92, y: 0.08 },
      { x: 0.92, y: 0.92 },
      { x: 0.08, y: 0.92 },
    ];
  }

  // Detect background reference color from outer 4 corners
  const corners = [
    [2, 2],
    [sw - 3, 2],
    [sw - 3, sh - 3],
    [2, sh - 3],
  ];
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const [cx, cy] of corners) {
    const idx = (cy * sw + cx) * 4;
    bgR += data[idx];
    bgG += data[idx + 1];
    bgB += data[idx + 2];
  }
  bgR /= 4;
  bgG /= 4;
  bgB /= 4;

  const isBg = (x: number, y: number) => {
    const idx = (y * sw + x) * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const a = data[idx + 3];
    if (a < 30) return true;
    const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
    const spread = Math.max(r, g, b) - Math.min(r, g, b);
    // Catch both background AND soft grey drop-shadows on white background
    if (dist < 42) return true;
    if (bgR > 210 && bgG > 210 && bgB > 210 && r > 175 && g > 175 && b > 175 && spread < 20) return true;
    return false;
  };

  // Find extremal points closest to each of the 4 image corners
  let bestTL = { x: 0.15, y: 0.15, score: Infinity };
  let bestTR = { x: 0.85, y: 0.15, score: Infinity };
  let bestBR = { x: 0.85, y: 0.85, score: Infinity };
  let bestBL = { x: 0.15, y: 0.85, score: Infinity };

  for (let y = 3; y < sh - 3; y += 2) {
    for (let x = 3; x < sw - 3; x += 2) {
      if (isBg(x, y)) continue;
      const nx = x / (sw - 1);
      const ny = y / (sh - 1);
      const sTL = nx + ny;
      const sTR = (1 - nx) + ny;
      const sBR = (1 - nx) + (1 - ny);
      const sBL = nx + (1 - ny);
      if (sTL < bestTL.score) bestTL = { x: nx, y: ny, score: sTL };
      if (sTR < bestTR.score) bestTR = { x: nx, y: ny, score: sTR };
      if (sBR < bestBR.score) bestBR = { x: nx, y: ny, score: sBR };
      if (sBL < bestBL.score) bestBL = { x: nx, y: ny, score: sBL };
    }
  }

  // Pull each corner slightly inward toward centroid (6%) to skip edge selvedge halos
  const cx = (bestTL.x + bestTR.x + bestBR.x + bestBL.x) / 4;
  const cy = (bestTL.y + bestTR.y + bestBR.y + bestBL.y) / 4;
  const pullIn = (p: { x: number; y: number }): Point2D => ({
    x: Math.min(0.98, Math.max(0.02, p.x + (cx - p.x) * 0.06)),
    y: Math.min(0.98, Math.max(0.02, p.y + (cy - p.y) * 0.06)),
  });

  const quad: [Point2D, Point2D, Point2D, Point2D] = [
    pullIn(bestTL),
    pullIn(bestTR),
    pullIn(bestBR),
    pullIn(bestBL),
  ];

  // Fallback sanity check if quad collapsed
  const minX = Math.min(...quad.map((p) => p.x));
  const maxX = Math.max(...quad.map((p) => p.x));
  const minY = Math.min(...quad.map((p) => p.y));
  const maxY = Math.max(...quad.map((p) => p.y));
  if (maxX - minX < 0.25 || maxY - minY < 0.25) {
    return [
      { x: 0.08, y: 0.08 },
      { x: 0.92, y: 0.08 },
      { x: 0.92, y: 0.92 },
      { x: 0.08, y: 0.92 },
    ];
  }
  return quad;
}

// ---------------------------------------------------------------------------
// 2. Backwards-Compatible Exports for Upload Auto-Crop
// ---------------------------------------------------------------------------
export function autoDetectFabricCrop(img: HTMLImageElement): CropInsets {
  const sampleW = 160;
  const sampleH = 160;
  const c = document.createElement('canvas');
  c.width = sampleW;
  c.height = sampleH;
  const ctx = c.getContext('2d');
  if (!ctx) return { top: 0, bottom: 0, left: 0, right: 0 };
  ctx.drawImage(img, 0, 0, sampleW, sampleH);

  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, sampleW, sampleH).data;
  } catch {
    return { top: 0, bottom: 0, left: 0, right: 0 };
  }

  const isEdgeBackgroundLine = (pixels: Array<[number, number, number, number]>) => {
    if (pixels.length === 0) return false;
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let nearWhite = 0;
    let nearBlack = 0;
    for (const [r, g, b, a] of pixels) {
      if (a < 25) {
        nearWhite++;
        continue;
      }
      sumR += r;
      sumG += g;
      sumB += b;
      const spread = Math.max(r, g, b) - Math.min(r, g, b);
      if (r > 225 && g > 225 && b > 225 && spread < 26) nearWhite++;
      if (r < 28 && g < 28 && b < 28 && spread < 22) nearBlack++;
    }
    const n = pixels.length;
    if (nearWhite / n > 0.62 || nearBlack / n > 0.72) return true;
    const meanR = sumR / n;
    const meanG = sumG / n;
    const meanB = sumB / n;
    let variance = 0;
    for (const [r, g, b] of pixels) {
      variance += Math.abs(r - meanR) + Math.abs(g - meanG) + Math.abs(b - meanB);
    }
    return variance / n < 18;
  };

  const getRow = (y: number) => {
    const arr: Array<[number, number, number, number]> = [];
    for (let x = 0; x < sampleW; x += 2) {
      const i = (y * sampleW + x) * 4;
      arr.push([data[i], data[i + 1], data[i + 2], data[i + 3]]);
    }
    return arr;
  };
  const getCol = (x: number) => {
    const arr: Array<[number, number, number, number]> = [];
    for (let y = 0; y < sampleH; y += 2) {
      const i = (y * sampleW + x) * 4;
      arr.push([data[i], data[i + 1], data[i + 2], data[i + 3]]);
    }
    return arr;
  };

  const maxCropRows = Math.floor(sampleH * 0.35);
  const maxCropCols = Math.floor(sampleW * 0.35);
  let top = 0;
  while (top < maxCropRows && isEdgeBackgroundLine(getRow(top))) top++;
  let bottom = 0;
  while (bottom < maxCropRows && isEdgeBackgroundLine(getRow(sampleH - 1 - bottom))) bottom++;
  let left = 0;
  while (left < maxCropCols && isEdgeBackgroundLine(getCol(left))) left++;
  let right = 0;
  while (right < maxCropCols && isEdgeBackgroundLine(getCol(sampleW - 1 - right))) right++;

  const pad = (v: number, total: number) =>
    v > 0 ? Math.min(0.38, Math.round(((v + 2) / total) * 100) / 100) : 0;

  return {
    top: pad(top, sampleH),
    bottom: pad(bottom, sampleH),
    left: pad(left, sampleW),
    right: pad(right, sampleW),
  };
}

function applySeamlessTile(clean: HTMLCanvasElement, mode: SeamlessMode, outputSize: number): HTMLCanvasElement {
  if (mode === 'none') {
    const out = document.createElement('canvas');
    out.width = outputSize;
    out.height = outputSize;
    const octx = out.getContext('2d')!;
    const ratio = Math.max(outputSize / Math.max(1, clean.width), outputSize / Math.max(1, clean.height));
    const dw = clean.width * ratio;
    const dh = clean.height * ratio;
    octx.drawImage(clean, (outputSize - dw) / 2, (outputSize - dh) / 2, dw, dh);
    return out;
  }

  if (mode === 'crossfade') {
    // Seamless wrap preserving upright motif orientation via soft cosine border blend
    const base = document.createElement('canvas');
    base.width = outputSize;
    base.height = outputSize;
    const bctx = base.getContext('2d')!;
    const ratio = Math.max(outputSize / Math.max(1, clean.width), outputSize / Math.max(1, clean.height));
    const dw = clean.width * ratio;
    const dh = clean.height * ratio;
    bctx.drawImage(clean, (outputSize - dw) / 2, (outputSize - dh) / 2, dw, dh);

    const src = bctx.getImageData(0, 0, outputSize, outputSize);
    const dst = bctx.createImageData(outputSize, outputSize);
    const s = src.data;
    const d = dst.data;
    const blendW = Math.max(12, Math.floor(outputSize * 0.14));
    for (let y = 0; y < outputSize; y++) {
      for (let x = 0; x < outputSize; x++) {
        const i = (y * outputSize + x) * 4;
        const ox = (x + Math.floor(outputSize / 2)) % outputSize;
        const oy = (y + Math.floor(outputSize / 2)) % outputSize;
        const oi = (oy * outputSize + ox) * 4;
        const wx = x < blendW ? x / blendW : x > outputSize - blendW ? (outputSize - x) / blendW : 1;
        const wy = y < blendW ? y / blendW : y > outputSize - blendW ? (outputSize - y) / blendW : 1;
        const w = Math.min(1, wx * wy);
        d[i] = s[i] * w + s[oi] * (1 - w);
        d[i + 1] = s[i + 1] * w + s[oi + 1] * (1 - w);
        d[i + 2] = s[i + 2] * w + s[oi + 2] * (1 - w);
        d[i + 3] = 255;
      }
    }
    bctx.putImageData(dst, 0, 0);
    return base;
  }

  // Mirror 2x2 tile (zero seams on 3D rotation!)
  const tile = document.createElement('canvas');
  tile.width = outputSize;
  tile.height = outputSize;
  const tctx = tile.getContext('2d')!;
  const half = outputSize / 2;
  const ratio = Math.max(half / Math.max(1, clean.width), half / Math.max(1, clean.height));
  const dw = clean.width * ratio;
  const dh = clean.height * ratio;
  const qCanvas = document.createElement('canvas');
  qCanvas.width = half;
  qCanvas.height = half;
  qCanvas.getContext('2d')!.drawImage(clean, (half - dw) / 2, (half - dh) / 2, dw, dh);

  tctx.drawImage(qCanvas, 0, 0);
  tctx.save();
  tctx.translate(outputSize, 0);
  tctx.scale(-1, 1);
  tctx.drawImage(qCanvas, 0, 0);
  tctx.restore();
  tctx.save();
  tctx.translate(0, outputSize);
  tctx.scale(1, -1);
  tctx.drawImage(qCanvas, 0, 0);
  tctx.restore();
  tctx.save();
  tctx.translate(outputSize, outputSize);
  tctx.scale(-1, -1);
  tctx.drawImage(qCanvas, 0, 0);
  tctx.restore();
  return tile;
}

/**
 * Inpaints masked pixels (mask[i] === 1) cleanly from nearest surrounding unmasked fabric pixels
 * using fast iterative wave propagation (keeps color/edges smooth, zero blank holes!).
 */
function healMaskedRegion(
  imgData: ImageData,
  mask: Uint8Array,
  repairMode: RepairMode,
): ImageData {
  const { width: w, height: h, data } = imgData;
  const out = new ImageData(new Uint8ClampedArray(data), w, h);
  const od = out.data;

  if (repairMode === 'transparent') {
    for (let i = 0; i < w * h; i++) {
      if (mask[i]) {
        od[i * 4 + 3] = 0;
      }
    }
    return out;
  }

  // Copy mask into state array: 0 = valid, 1 = needs heal
  const state = new Uint8Array(mask);
  const maxPasses = 42;
  const dirs = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [1, -1], [-1, 1], [1, 1],
  ];

  // Collect global median/sample fallback for huge holes
  let validCount = 0;
  let avgR = 0;
  let avgG = 0;
  let avgB = 0;
  for (let i = 0; i < w * h; i += 17) {
    if (state[i] === 0 && od[i * 4 + 3] > 180) {
      avgR += od[i * 4];
      avgG += od[i * 4 + 1];
      avgB += od[i * 4 + 2];
      validCount++;
    }
  }
  const fbR = validCount ? avgR / validCount : 40;
  const fbG = validCount ? avgG / validCount : 40;
  const fbB = validCount ? avgB / validCount : 40;

  for (let pass = 0; pass < maxPasses; pass++) {
    const updates: Array<[number, number, number, number]> = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (state[idx] !== 1) continue;
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let cnt = 0;
        for (const [dx, dy] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const nIdx = ny * w + nx;
          if (state[nIdx] === 0) {
            sr += od[nIdx * 4];
            sg += od[nIdx * 4 + 1];
            sb += od[nIdx * 4 + 2];
            cnt++;
          }
        }
        if (cnt > 0) {
          updates.push([idx, sr / cnt, sg / cnt, sb / cnt]);
        }
      }
    }
    if (updates.length === 0) break;
    for (const [idx, r, g, b] of updates) {
      od[idx * 4] = r;
      od[idx * 4 + 1] = g;
      od[idx * 4 + 2] = b;
      od[idx * 4 + 3] = 255;
      state[idx] = 0;
    }
  }

  // Fallback for any deep unreached hole
  for (let i = 0; i < w * h; i++) {
    if (state[i] === 1) {
      od[i * 4] = fbR;
      od[i * 4 + 1] = fbG;
      od[i * 4 + 2] = fbB;
      od[i * 4 + 3] = 255;
    }
  }
  return out;
}

export function buildCleanFabricDataUrl(
  img: HTMLImageElement,
  crop: CropInsets,
  excludedRects: ExcludedRect[],
  seamlessMirror: boolean,
  outputSize = 512,
): string {
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;

  const sx = Math.floor(iw * crop.left);
  const sy = Math.floor(ih * crop.top);
  const sw = Math.max(16, Math.floor(iw * (1 - crop.left - crop.right)));
  const sh = Math.max(16, Math.floor(ih * (1 - crop.top - crop.bottom)));

  const clean = document.createElement('canvas');
  clean.width = outputSize;
  clean.height = outputSize;
  const ctx = clean.getContext('2d')!;
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outputSize, outputSize);

  if (excludedRects.length > 0) {
    const mask = new Uint8Array(outputSize * outputSize);
    for (const rect of excludedRects) {
      const rx = Math.max(0, Math.floor(rect.x * outputSize));
      const ry = Math.max(0, Math.floor(rect.y * outputSize));
      const rw = Math.max(4, Math.min(outputSize - rx, Math.floor(rect.w * outputSize)));
      const rh = Math.max(4, Math.min(outputSize - ry, Math.floor(rect.h * outputSize)));
      for (let y = ry; y < ry + rh; y++) {
        for (let x = rx; x < rx + rw; x++) {
          mask[y * outputSize + x] = 1;
        }
      }
    }
    const healed = healMaskedRegion(ctx.getImageData(0, 0, outputSize, outputSize), mask, 'heal');
    ctx.putImageData(healed, 0, 0);
  }

  return applySeamlessTile(clean, seamlessMirror ? 'mirror' : 'none', outputSize).toDataURL('image/jpeg', 0.9);
}

// ---------------------------------------------------------------------------
// 3. Precision Freehand Studio Modal
// ---------------------------------------------------------------------------
export interface FabricCropEditorModalProps {
  isOpen: boolean;
  rawImageUrl: string;
  initialCrop?: CropInsets;
  initialSeamless?: boolean;
  onClose: () => void;
  onApply: (cleanDataUrl: string, crop: CropInsets, seamless: boolean) => void;
}

interface SnapshotState {
  sourceDataUrl: string;
  mask: Uint8Array;
  w: number;
  h: number;
}

export const FabricCropEditorModal: React.FC<FabricCropEditorModalProps> = ({
  isOpen,
  rawImageUrl,
  initialCrop,
  initialSeamless = true,
  onClose,
  onApply,
}) => {
  const workCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseImageRef = useRef<HTMLImageElement | null>(null);

  const [workSize, setWorkSize] = useState({ w: 512, h: 512 });
  const [tool, setTool] = useState<EditorTool>('quad');
  const [zoom, setZoom] = useState(1);
  const [showGrid, setShowGrid] = useState(true);
  const [rotationDeg, setRotationDeg] = useState(0);

  // Classic 4-edge crop (secondary fallback)
  const [crop, setCrop] = useState<CropInsets>(
    initialCrop || { top: 0, bottom: 0, left: 0, right: 0 },
  );

  // 4-Corner Perspective Quad
  const [quad, setQuad] = useState<[Point2D, Point2D, Point2D, Point2D]>([
    { x: 0.08, y: 0.08 },
    { x: 0.92, y: 0.08 },
    { x: 0.92, y: 0.92 },
    { x: 0.08, y: 0.92 },
  ]);
  const draggingCornerRef = useRef<number | null>(null);

  // Brush & Eraser settings
  const [brushSize, setBrushSize] = useState(26);
  const [brushMode, setBrushMode] = useState<'erase' | 'restore'>('erase');
  const isDrawingBrushRef = useRef(false);
  const lastBrushPtRef = useRef<Point2D | null>(null);

  // Lasso Polygon
  const [lassoMode, setLassoMode] = useState<'keep_inside' | 'remove_inside'>('remove_inside');
  const [lassoPts, setLassoPts] = useState<Point2D[]>([]);

  // Magic Wand
  const [wandTolerance, setWandTolerance] = useState(34);
  const [wandGlobal, setWandGlobal] = useState(false);

  // Mask & Output options
  const maskRef = useRef<Uint8Array>(new Uint8Array(0));
  const [maskVersion, setMaskVersion] = useState(0);
  const [hasMaskedPixels, setHasMaskedPixels] = useState(false);
  const [repairMode, setRepairMode] = useState<RepairMode>('heal');
  const [seamlessMode, setSeamlessMode] = useState<SeamlessMode>(initialSeamless ? 'mirror' : 'crossfade');
  const [autoTrimOutput, setAutoTrimOutput] = useState(true);
  const [previewUrl, setPreviewUrl] = useState('');
  const [statusHint, setStatusHint] = useState<string>(
    'Glissez les 4 coins dorés sur un pan propre du pagne incliné, puis cliquez « Redresser à plat ».',
  );

  // Undo / Redo Stacks
  const undoStackRef = useRef<SnapshotState[]>([]);
  const redoStackRef = useRef<SnapshotState[]>([]);
  const [historyCounts, setHistoryCounts] = useState({ undo: 0, redo: 0 });

  const syncHistoryCounts = () => {
    setHistoryCounts({
      undo: undoStackRef.current.length,
      redo: redoStackRef.current.length,
    });
  };

  const countMask = (m: Uint8Array) => {
    let c = 0;
    for (let i = 0; i < m.length; i += 4) if (m[i]) c++;
    return c > 0;
  };

  const pushSnapshot = useCallback(() => {
    const wc = workCanvasRef.current;
    if (!wc) return;
    undoStackRef.current.push({
      sourceDataUrl: wc.toDataURL('image/png'),
      mask: new Uint8Array(maskRef.current),
      w: wc.width,
      h: wc.height,
    });
    if (undoStackRef.current.length > 18) undoStackRef.current.shift();
    redoStackRef.current = [];
    syncHistoryCounts();
  }, []);

  const restoreSnapshot = (snap: SnapshotState) => {
    const wc = workCanvasRef.current;
    if (!wc) return;
    const img = new Image();
    img.onload = () => {
      wc.width = snap.w;
      wc.height = snap.h;
      const ctx = wc.getContext('2d')!;
      ctx.clearRect(0, 0, snap.w, snap.h);
      ctx.drawImage(img, 0, 0, snap.w, snap.h);
      maskRef.current = new Uint8Array(snap.mask);
      setWorkSize({ w: snap.w, h: snap.h });
      setHasMaskedPixels(countMask(maskRef.current));
      setMaskVersion((v) => v + 1);
    };
    img.src = snap.sourceDataUrl;
  };

  const handleUndo = () => {
    const wc = workCanvasRef.current;
    const prev = undoStackRef.current.pop();
    if (!prev || !wc) return;
    redoStackRef.current.push({
      sourceDataUrl: wc.toDataURL('image/png'),
      mask: new Uint8Array(maskRef.current),
      w: wc.width,
      h: wc.height,
    });
    syncHistoryCounts();
    restoreSnapshot(prev);
  };

  const handleRedo = () => {
    const wc = workCanvasRef.current;
    const next = redoStackRef.current.pop();
    if (!next || !wc) return;
    undoStackRef.current.push({
      sourceDataUrl: wc.toDataURL('image/png'),
      mask: new Uint8Array(maskRef.current),
      w: wc.width,
      h: wc.height,
    });
    syncHistoryCounts();
    restoreSnapshot(next);
  };

  const loadBaseImageIntoWorkspace = useCallback((img: HTMLImageElement, rotDeg = 0) => {
    const wc = workCanvasRef.current;
    if (!wc) return;
    const iw = img.naturalWidth || img.width || 1;
    const ih = img.naturalHeight || img.height || 1;
    const maxDim = 560;
    const scale = Math.min(1, maxDim / Math.max(iw, ih));
    const w = Math.max(64, Math.round(iw * scale));
    const h = Math.max(64, Math.round(ih * scale));
    wc.width = w;
    wc.height = h;
    const ctx = wc.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);
    if (rotDeg !== 0) {
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate((rotDeg * Math.PI) / 180);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.restore();
    } else {
      ctx.drawImage(img, 0, 0, w, h);
    }
    maskRef.current = new Uint8Array(w * h);
    setWorkSize({ w, h });
    setHasMaskedPixels(false);
    setLassoPts([]);
    setMaskVersion((v) => v + 1);
  }, []);

  // Initialize modal when opened
  useEffect(() => {
    if (!isOpen || !rawImageUrl) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      baseImageRef.current = img;
      undoStackRef.current = [];
      redoStackRef.current = [];
      syncHistoryCounts();
      setRotationDeg(0);
      setZoom(1);
      loadBaseImageIntoWorkspace(img, 0);
      const detectedQuad = autoDetectFabricQuad(img);
      setQuad(detectedQuad);
      setCrop(initialCrop || { top: 0, bottom: 0, left: 0, right: 0 });
      setStatusHint(
        'Astuce : pour un pagne incliné, placez les 4 coins sur le tissu (sans texte ni coin blanc) puis cliquez « Redresser à plat ».',
      );
    };
    img.src = rawImageUrl;
  }, [isOpen, rawImageUrl, initialCrop, loadBaseImageIntoWorkspace]);

  // Draw mask overlay + interactive guides on top overlay canvas
  useEffect(() => {
    const oc = overlayCanvasRef.current;
    const wc = workCanvasRef.current;
    if (!oc || !wc || !isOpen) return;
    const w = wc.width;
    const h = wc.height;
    if (w === 0 || h === 0) return;
    if (oc.width !== w) oc.width = w;
    if (oc.height !== h) oc.height = h;
    const ctx = oc.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);

    // Paint excluded mask tint (semi-transparent coral/red hatching feel)
    const mask = maskRef.current;
    if (mask.length === w * h) {
      const ov = ctx.createImageData(w, h);
      const d = ov.data;
      for (let i = 0; i < w * h; i++) {
        if (mask[i]) {
          const stripe = ((i % w) + Math.floor(i / w)) % 12 < 3;
          d[i * 4] = stripe ? 255 : 225;
          d[i * 4 + 1] = stripe ? 105 : 29;
          d[i * 4 + 2] = stripe ? 130 : 72;
          d[i * 4 + 3] = stripe ? 165 : 115;
        }
      }
      ctx.putImageData(ov, 0, 0);
    }

    // Subtle alignment grid
    if (showGrid) {
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo((w * i) / 4, 0);
        ctx.lineTo((w * i) / 4, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, (h * i) / 4);
        ctx.lineTo(w, (h * i) / 4);
        ctx.stroke();
      }
    }

    // Quad overlay
    if (tool === 'quad') {
      // Dim outside quad
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.moveTo(quad[0].x * w, quad[0].y * h);
      ctx.lineTo(quad[1].x * w, quad[1].y * h);
      ctx.lineTo(quad[2].x * w, quad[2].y * h);
      ctx.lineTo(quad[3].x * w, quad[3].y * h);
      ctx.closePath();
      ctx.fillStyle = 'rgba(2, 6, 23, 0.56)';
      ctx.fill('evenodd');
      ctx.restore();

      // Perspective inner sub-grid
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.42)';
      ctx.lineWidth = 1;
      for (const t of [0.33, 0.67]) {
        const lx = quad[0].x + (quad[3].x - quad[0].x) * t;
        const ly = quad[0].y + (quad[3].y - quad[0].y) * t;
        const rx = quad[1].x + (quad[2].x - quad[1].x) * t;
        const ry = quad[1].y + (quad[2].y - quad[1].y) * t;
        ctx.beginPath();
        ctx.moveTo(lx * w, ly * h);
        ctx.lineTo(rx * w, ry * h);
        ctx.stroke();

        const tx = quad[0].x + (quad[1].x - quad[0].x) * t;
        const ty = quad[0].y + (quad[1].y - quad[0].y) * t;
        const bx = quad[3].x + (quad[2].x - quad[3].x) * t;
        const by = quad[3].y + (quad[2].y - quad[3].y) * t;
        ctx.beginPath();
        ctx.moveTo(tx * w, ty * h);
        ctx.lineTo(bx * w, by * h);
        ctx.stroke();
      }

      // Quad border
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(quad[0].x * w, quad[0].y * h);
      ctx.lineTo(quad[1].x * w, quad[1].y * h);
      ctx.lineTo(quad[2].x * w, quad[2].y * h);
      ctx.lineTo(quad[3].x * w, quad[3].y * h);
      ctx.closePath();
      ctx.stroke();

      // 4 draggable numbered handles
      const labels = ['1', '2', '3', '4'];
      quad.forEach((p, idx) => {
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, 12, 0, Math.PI * 2);
        ctx.fillStyle = '#F59E0B';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#0F172A';
        ctx.stroke();
        ctx.fillStyle = '#0F172A';
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labels[idx], p.x * w, p.y * h + 0.5);
      });
    }

    // Lasso Polygon overlay
    if (tool === 'lasso' && lassoPts.length > 0) {
      ctx.strokeStyle = lassoMode === 'keep_inside' ? '#10B981' : '#F43F5E';
      ctx.fillStyle = lassoMode === 'keep_inside' ? 'rgba(16,185,129,0.22)' : 'rgba(244,63,94,0.24)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(lassoPts[0].x * w, lassoPts[0].y * h);
      for (let i = 1; i < lassoPts.length; i++) {
        ctx.lineTo(lassoPts[i].x * w, lassoPts[i].y * h);
      }
      if (lassoPts.length >= 3) ctx.closePath();
      ctx.fill();
      ctx.stroke();

      lassoPts.forEach((p, i) => {
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, i === 0 ? 7 : 4.5, 0, Math.PI * 2);
        ctx.fillStyle = i === 0 ? '#FFFFFF' : '#F59E0B';
        ctx.fill();
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });
    }

    // Classic 4-edge crop overlay
    if (tool === 'edges') {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.58)';
      ctx.fillRect(0, 0, w, crop.top * h);
      ctx.fillRect(0, (1 - crop.bottom) * h, w, crop.bottom * h);
      ctx.fillRect(0, crop.top * h, crop.left * w, (1 - crop.top - crop.bottom) * h);
      ctx.fillRect((1 - crop.right) * w, crop.top * h, crop.right * w, (1 - crop.top - crop.bottom) * h);
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2;
      ctx.strokeRect(
        crop.left * w,
        crop.top * h,
        (1 - crop.left - crop.right) * w,
        (1 - crop.top - crop.bottom) * h,
      );
    }
  }, [isOpen, tool, quad, lassoPts, lassoMode, crop, showGrid, maskVersion, workSize]);

  // Build final cleaned texture canvas
  const buildFinalCanvas = useCallback(
    (outputSize = 512): HTMLCanvasElement | null => {
      const wc = workCanvasRef.current;
      if (!wc || wc.width === 0 || wc.height === 0) return null;
      const w = wc.width;
      const h = wc.height;
      const ctx = wc.getContext('2d')!;
      let rawImg = ctx.getImageData(0, 0, w, h);
      let activeMask = maskRef.current.length === w * h ? maskRef.current : new Uint8Array(w * h);

      // Apply classic 4-edge crop if adjusted
      let sx = 0;
      let sy = 0;
      let sw = w;
      let sh = h;
      if (crop.top > 0 || crop.bottom > 0 || crop.left > 0 || crop.right > 0) {
        sx = Math.floor(w * crop.left);
        sy = Math.floor(h * crop.top);
        sw = Math.max(16, Math.floor(w * (1 - crop.left - crop.right)));
        sh = Math.max(16, Math.floor(h * (1 - crop.top - crop.bottom)));
      }

      // Auto tight trim to kept (unmasked) bounding box if enabled
      if (autoTrimOutput) {
        let minX = sx + sw;
        let maxX = sx;
        let minY = sy + sh;
        let maxY = sy;
        let found = false;
        for (let y = sy; y < sy + sh; y++) {
          for (let x = sx; x < sx + sw; x++) {
            const idx = y * w + x;
            if (!activeMask[idx] && rawImg.data[idx * 4 + 3] > 30) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
              found = true;
            }
          }
        }
        if (found && maxX - minX > 24 && maxY - minY > 24) {
          sx = minX;
          sy = minY;
          sw = maxX - minX + 1;
          sh = maxY - minY + 1;
        }
      }

      // Extract cropped image + cropped mask
      const tmp = document.createElement('canvas');
      tmp.width = Math.min(outputSize, sw);
      tmp.height = Math.min(outputSize, sh);
      const tctx = tmp.getContext('2d')!;
      const subData = ctx.getImageData(sx, sy, sw, sh);
      const subMask = new Uint8Array(sw * sh);
      for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
          subMask[y * sw + x] = activeMask[(sy + y) * w + (sx + x)] || (subData.data[(y * sw + x) * 4 + 3] < 20 ? 1 : 0);
        }
      }
      const healed = healMaskedRegion(subData, subMask, repairMode);
      const fullSub = document.createElement('canvas');
      fullSub.width = sw;
      fullSub.height = sh;
      fullSub.getContext('2d')!.putImageData(healed, 0, 0);

      // Apply seamless tile mode
      const out = applySeamlessTile(fullSub, seamlessMode, outputSize);
      void tctx;
      void rawImg;
      return out;
    },
    [crop, autoTrimOutput, repairMode, seamlessMode],
  );

  // Refresh live preview whenever mask/settings change
  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      const c = buildFinalCanvas(340);
      if (c) setPreviewUrl(c.toDataURL('image/jpeg', 0.88));
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isOpen, maskVersion, workSize, crop, autoTrimOutput, repairMode, seamlessMode, buildFinalCanvas]);

  if (!isOpen) return null;

  const getRelPoint = (ev: React.PointerEvent<HTMLCanvasElement>): Point2D => {
    const r = ev.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (ev.clientX - r.left) / Math.max(1, r.width))),
      y: Math.min(1, Math.max(0, (ev.clientY - r.top) / Math.max(1, r.height))),
    };
  };

  const paintBrushStroke = (from: Point2D, to: Point2D) => {
    const wc = workCanvasRef.current;
    if (!wc) return;
    const w = wc.width;
    const h = wc.height;
    const mask = maskRef.current;
    if (mask.length !== w * h) return;

    const r = Math.max(3, Math.round((brushSize / 560) * Math.max(w, h)));
    const dist = Math.hypot((to.x - from.x) * w, (to.y - from.y) * h);
    const steps = Math.max(1, Math.ceil(dist / Math.max(2, r * 0.35)));
    const val = brushMode === 'erase' ? 1 : 0;

    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = Math.round((from.x + (to.x - from.x) * t) * (w - 1));
      const cy = Math.round((from.y + (to.y - from.y) * t) * (h - 1));
      const r2 = r * r;
      for (let dy = -r; dy <= r; dy++) {
        const ny = cy + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -r; dx <= r; dx++) {
          const nx = cx + dx;
          if (nx < 0 || nx >= w) continue;
          if (dx * dx + dy * dy <= r2) {
            mask[ny * w + nx] = val;
          }
        }
      }
    }
    setHasMaskedPixels(countMask(mask));
    setMaskVersion((v) => v + 1);
  };

  const runMagicWandAt = (pt: Point2D) => {
    const wc = workCanvasRef.current;
    if (!wc) return;
    const w = wc.width;
    const h = wc.height;
    const ctx = wc.getContext('2d')!;
    const data = ctx.getImageData(0, 0, w, h).data;
    const mask = maskRef.current;
    if (mask.length !== w * h) return;

    const sx = Math.min(w - 1, Math.max(0, Math.round(pt.x * (w - 1))));
    const sy = Math.min(h - 1, Math.max(0, Math.round(pt.y * (h - 1))));
    const sIdx = (sy * w + sx) * 4;
    const targetR = data[sIdx];
    const targetG = data[sIdx + 1];
    const targetB = data[sIdx + 2];
    const tolDist = wandTolerance * 2.1;

    pushSnapshot();

    if (wandGlobal) {
      let removed = 0;
      for (let i = 0; i < w * h; i++) {
        const d = Math.hypot(data[i * 4] - targetR, data[i * 4 + 1] - targetG, data[i * 4 + 2] - targetB);
        if (d <= tolDist) {
          mask[i] = 1;
          removed++;
        }
      }
      setStatusHint(`Baguette magique : ${Math.round((removed / (w * h)) * 100)}% de la zone similaire supprimée.`);
    } else {
      // Flood-fill BFS from clicked point
      const visited = new Uint8Array(w * h);
      const qx = new Int32Array(w * h);
      const qy = new Int32Array(w * h);
      let head = 0;
      let tail = 0;
      qx[tail] = sx;
      qy[tail] = sy;
      tail++;
      visited[sy * w + sx] = 1;
      let removed = 0;

      while (head < tail) {
        const cx = qx[head];
        const cy = qy[head];
        head++;
        const idx = cy * w + cx;
        mask[idx] = 1;
        removed++;
        const neighbors = [
          [cx - 1, cy],
          [cx + 1, cy],
          [cx, cy - 1],
          [cx, cy + 1],
        ];
        for (const [nx, ny] of neighbors) {
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const nIdx = ny * w + nx;
          if (visited[nIdx]) continue;
          visited[nIdx] = 1;
          const di = nIdx * 4;
          const dist = Math.hypot(data[di] - targetR, data[di + 1] - targetG, data[di + 2] - targetB);
          if (dist <= tolDist) {
            qx[tail] = nx;
            qy[tail] = ny;
            tail++;
          }
        }
      }
      // Subtle 1px halo dilation to kill white anti-aliased fringes
      const copy = new Uint8Array(mask);
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const idx = y * w + x;
          if (!copy[idx] && (copy[idx - 1] || copy[idx + 1] || copy[idx - w] || copy[idx + w])) {
            mask[idx] = 1;
          }
        }
      }
      setStatusHint(`Baguette magique : fond connecté supprimé (${Math.round((removed / (w * h)) * 100)}%).`);
    }

    setHasMaskedPixels(countMask(mask));
    setMaskVersion((v) => v + 1);
  };

  const applyLassoPolygon = () => {
    const wc = workCanvasRef.current;
    if (!wc || lassoPts.length < 3) return;
    const w = wc.width;
    const h = wc.height;
    pushSnapshot();

    const polyCanvas = document.createElement('canvas');
    polyCanvas.width = w;
    polyCanvas.height = h;
    const pctx = polyCanvas.getContext('2d')!;
    pctx.fillStyle = '#ffffff';
    pctx.beginPath();
    pctx.moveTo(lassoPts[0].x * w, lassoPts[0].y * h);
    for (let i = 1; i < lassoPts.length; i++) {
      pctx.lineTo(lassoPts[i].x * w, lassoPts[i].y * h);
    }
    pctx.closePath();
    pctx.fill();
    const pData = pctx.getImageData(0, 0, w, h).data;
    const mask = maskRef.current;

    for (let i = 0; i < w * h; i++) {
      const inside = pData[i * 4 + 3] > 128;
      if (lassoMode === 'keep_inside') {
        if (!inside) mask[i] = 1;
      } else if (inside) {
        mask[i] = 1;
      }
    }
    setLassoPts([]);
    setHasMaskedPixels(countMask(mask));
    setMaskVersion((v) => v + 1);
    setStatusHint(
      lassoMode === 'keep_inside'
        ? 'Lasso appliqué : seul l’intérieur du polygone est conservé.'
        : 'Lasso appliqué : l’intérieur de la zone a été exclu et réparé.',
    );
  };

  const applyFlattenQuad = () => {
    const wc = workCanvasRef.current;
    if (!wc) return;
    pushSnapshot();
    const flat = flattenQuadToCanvas(wc, quad, 512, 512);
    wc.width = 512;
    wc.height = 512;
    const ctx = wc.getContext('2d')!;
    ctx.clearRect(0, 0, 512, 512);
    ctx.drawImage(flat, 0, 0);
    maskRef.current = new Uint8Array(512 * 512);
    setWorkSize({ w: 512, h: 512 });
    setCrop({ top: 0, bottom: 0, left: 0, right: 0 });
    setHasMaskedPixels(false);
    setQuad([
      { x: 0.02, y: 0.02 },
      { x: 0.98, y: 0.02 },
      { x: 0.98, y: 0.98 },
      { x: 0.02, y: 0.98 },
    ]);
    setTool('brush');
    setMaskVersion((v) => v + 1);
    setStatusHint('Pagne redressé à plat ! Utilisez maintenant le Pinceau Gomme ou la Baguette magique pour retirer un dernier texte ou défaut.');
  };

  const handleCanvasPointerDown = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getRelPoint(ev);
    if (tool === 'quad') {
      // Grab closest corner handle within comfortable touch radius
      let bestIdx = -1;
      let bestDist = 0.09;
      quad.forEach((c, i) => {
        const d = Math.hypot(pt.x - c.x, pt.y - c.y);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      });
      if (bestIdx >= 0) {
        draggingCornerRef.current = bestIdx;
        ev.currentTarget.setPointerCapture(ev.pointerId);
      }
    } else if (tool === 'brush') {
      pushSnapshot();
      isDrawingBrushRef.current = true;
      lastBrushPtRef.current = pt;
      paintBrushStroke(pt, pt);
      ev.currentTarget.setPointerCapture(ev.pointerId);
    } else if (tool === 'wand') {
      runMagicWandAt(pt);
    } else if (tool === 'lasso') {
      if (lassoPts.length >= 3 && Math.hypot(pt.x - lassoPts[0].x, pt.y - lassoPts[0].y) < 0.045) {
        applyLassoPolygon();
      } else {
        setLassoPts((prev) => [...prev, pt]);
      }
    }
  };

  const handleCanvasPointerMove = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getRelPoint(ev);
    if (tool === 'quad' && draggingCornerRef.current !== null) {
      const idx = draggingCornerRef.current;
      setQuad((prev) => {
        const next: [Point2D, Point2D, Point2D, Point2D] = [...prev] as [Point2D, Point2D, Point2D, Point2D];
        next[idx] = { x: Math.min(0.99, Math.max(0.01, pt.x)), y: Math.min(0.99, Math.max(0.01, pt.y)) };
        return next;
      });
    } else if (tool === 'brush' && isDrawingBrushRef.current && lastBrushPtRef.current) {
      paintBrushStroke(lastBrushPtRef.current, pt);
      lastBrushPtRef.current = pt;
    }
  };

  const handleCanvasPointerUp = () => {
    draggingCornerRef.current = null;
    isDrawingBrushRef.current = false;
    lastBrushPtRef.current = null;
  };

  const handleRotateChange = (deg: number) => {
    setRotationDeg(deg);
    if (baseImageRef.current) {
      loadBaseImageIntoWorkspace(baseImageRef.current, deg);
    }
  };

  const handleResetAll = () => {
    if (!baseImageRef.current) return;
    pushSnapshot();
    setRotationDeg(0);
    setCrop({ top: 0, bottom: 0, left: 0, right: 0 });
    loadBaseImageIntoWorkspace(baseImageRef.current, 0);
    setQuad(autoDetectFabricQuad(baseImageRef.current));
    setLassoPts([]);
    setStatusHint('Photo réinitialisée. Tous vos outils de précision sont prêts.');
  };

  const handleApplyFinal = () => {
    const outCanvas = buildFinalCanvas(512);
    if (!outCanvas) return;
    const dataUrl = outCanvas.toDataURL('image/jpeg', 0.92);
    // Already tiled according to user's seamlessMode ('mirror' | 'crossfade' | 'none')
    onApply(dataUrl, crop, false);
    onClose();
  };

  const toolButtons: Array<{ id: EditorTool; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'quad', label: '4 Coins libres', icon: Maximize2 },
    { id: 'brush', label: 'Pinceau Gomme', icon: Paintbrush },
    { id: 'lasso', label: 'Lasso libre', icon: Lasso },
    { id: 'wand', label: 'Baguette magique', icon: Wand2 },
    { id: 'edges', label: '4 Bords', icon: Scissors },
  ];

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[94vh] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Scissors className="w-4 h-4 text-amber-600 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                Studio Précision Pagne — Redressement & Suppression libre (0 cr.)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {statusHint}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tool Bar */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1">
            {toolButtons.map((t) => {
              const Icon = t.icon;
              const active = tool === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTool(t.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    active
                      ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <button
              type="button"
              disabled={historyCounts.undo === 0}
              onClick={handleUndo}
              title="Annuler"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-40"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={historyCounts.redo === 0}
              onClick={handleRedo}
              title="Rétablir"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-40"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowGrid((g) => !g)}
              title="Grille d’alignement"
              className={`p-1.5 rounded-lg border ${
                showGrid
                  ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Math.round((z - 0.35) * 100) / 100))}
              title="Dézoomer"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.75, Math.round((z + 0.35) * 100) / 100))}
              title="Zoomer"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetAll}
              className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium inline-flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" /> Reset
            </button>
          </div>
        </div>

        {/* Main Body */}
        <div className="overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Interactive Canvas */}
          <div className="lg:col-span-7 space-y-3">
            <div
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-[repeating-conic-gradient(#1e293b_0%_25%,#0f172a_0%_50%)] bg-[length:20px_20px] overflow-auto max-h-[430px] flex items-center justify-center p-2"
            >
              <div
                className="relative inline-block origin-center select-none"
                style={{
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top center',
                }}
              >
                <canvas
                  ref={workCanvasRef}
                  className="block max-w-full max-h-[395px] h-auto w-auto rounded-md"
                />
                <canvas
                  ref={overlayCanvasRef}
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={handleCanvasPointerUp}
                  onPointerCancel={handleCanvasPointerUp}
                  className={`absolute inset-0 w-full h-full touch-none rounded-md ${
                    tool === 'quad'
                      ? 'cursor-move'
                      : tool === 'brush' || tool === 'lasso' || tool === 'wand'
                        ? 'cursor-crosshair'
                        : 'cursor-default'
                  }`}
                />
              </div>
            </div>

            {/* Active Tool Sub-Controls */}
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 space-y-2.5 text-xs">
              {tool === 'quad' && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-slate-600 dark:text-slate-300 text-[11px]">
                    Placez les poignées <strong>1, 2, 3, 4</strong> sur un pan droit ou incliné du tissu (sans blanc ni texte).
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => baseImageRef.current && setQuad(autoDetectFabricQuad(baseImageRef.current))}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium inline-flex items-center gap-1"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                      Auto-coins
                    </button>
                    <button
                      type="button"
                      onClick={applyFlattenQuad}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-[11px] inline-flex items-center gap-1 hover:bg-amber-400"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Redresser à plat
                    </button>
                  </div>
                </div>
              )}

              {tool === 'brush' && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setBrushMode('erase')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 ${
                        brushMode === 'erase'
                          ? 'bg-rose-600 text-white'
                          : 'border border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      <Eraser className="w-3 h-3" /> Effacer / Exclure
                    </button>
                    <button
                      type="button"
                      onClick={() => setBrushMode('restore')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 ${
                        brushMode === 'restore'
                          ? 'bg-emerald-600 text-white'
                          : 'border border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      <RotateCcw className="w-3 h-3" /> Restaurer
                    </button>
                  </div>
                  <label className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                    <span>Taille : <strong className="font-mono-tabular">{brushSize}px</strong></span>
                    <input
                      type="range"
                      min={6}
                      max={64}
                      value={brushSize}
                      onChange={(e) => setBrushSize(Number(e.target.value))}
                      className="w-28 accent-amber-600"
                    />
                  </label>
                </div>
              )}

              {tool === 'lasso' && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setLassoMode('remove_inside')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                        lassoMode === 'remove_inside'
                          ? 'bg-rose-600 text-white'
                          : 'border border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      Supprimer l’intérieur
                    </button>
                    <button
                      type="button"
                      onClick={() => setLassoMode('keep_inside')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                        lassoMode === 'keep_inside'
                          ? 'bg-emerald-600 text-white'
                          : 'border border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      Garder l’intérieur
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {lassoPts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setLassoPts([])}
                        className="px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-[11px]"
                      >
                        Effacer tracé
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={lassoPts.length < 3}
                      onClick={applyLassoPolygon}
                      className="px-3 py-1 rounded-md bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-[11px] font-semibold disabled:opacity-40"
                    >
                      Appliquer ({lassoPts.length} pts)
                    </button>
                  </div>
                </div>
              )}

              {tool === 'wand' && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[11px] text-slate-600 dark:text-slate-300">
                    Cliquez sur le blanc, une ombre grise ou une bande unie pour l’effacer.
                  </span>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-1.5 text-[11px]">
                      <input
                        type="checkbox"
                        checked={wandGlobal}
                        onChange={(e) => setWandGlobal(e.target.checked)}
                        className="accent-amber-600"
                      />
                      Toute l’image
                    </label>
                    <label className="flex items-center gap-2 text-[11px]">
                      <span>Tolérance : <strong className="font-mono-tabular">{wandTolerance}</strong></span>
                      <input
                        type="range"
                        min={5}
                        max={85}
                        value={wandTolerance}
                        onChange={(e) => setWandTolerance(Number(e.target.value))}
                        className="w-24 accent-amber-600"
                      />
                    </label>
                  </div>
                </div>
              )}

              {tool === 'edges' && (
                <div className="grid grid-cols-2 gap-3 text-[11px] text-slate-600 dark:text-slate-400">
                  {(
                    [
                      { k: 'top', label: 'Rogner haut' },
                      { k: 'bottom', label: 'Rogner bas' },
                      { k: 'left', label: 'Rogner gauche' },
                      { k: 'right', label: 'Rogner droite' },
                    ] as const
                  ).map(({ k, label }) => (
                    <label key={k} className="space-y-0.5">
                      <div className="flex justify-between">
                        <span>{label}</span>
                        <span className="font-mono-tabular">{Math.round(crop[k] * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={0.42}
                        step={0.01}
                        value={crop[k]}
                        onChange={(e) => setCrop((prev) => ({ ...prev, [k]: Number(e.target.value) }))}
                        className="w-full accent-amber-600"
                      />
                    </label>
                  ))}
                </div>
              )}

              {/* Rotation fine accessible for any tilted fabric */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-400">
                <span className="shrink-0">Rotation fine : <strong className="font-mono-tabular">{rotationDeg}°</strong></span>
                <input
                  type="range"
                  min={-45}
                  max={45}
                  step={1}
                  value={rotationDeg}
                  onChange={(e) => handleRotateChange(Number(e.target.value))}
                  className="flex-1 accent-amber-600"
                />
                {rotationDeg !== 0 && (
                  <button
                    type="button"
                    onClick={() => handleRotateChange(0)}
                    className="text-amber-700 dark:text-amber-400 hover:underline shrink-0"
                  >
                    0°
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right Live Output Preview & Repair Settings */}
          <div className="lg:col-span-5 space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Aperçu final envoyé au mannequin 3D
                </span>
                {hasMaskedPixels && (
                  <button
                    type="button"
                    onClick={() => {
                      pushSnapshot();
                      maskRef.current = new Uint8Array(workSize.w * workSize.h);
                      setHasMaskedPixels(false);
                      setMaskVersion((v) => v + 1);
                    }}
                    className="text-[11px] text-rose-600 dark:text-rose-400 hover:underline"
                  >
                    Effacer masque
                  </button>
                )}
              </div>
              <div className="aspect-square rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt="Aperçu tissu nettoyé et redressé"
                    className="w-full h-full object-cover block"
                  />
                )}
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="space-y-1">
                <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                  Zones supprimées (texte, ombres, plis)
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRepairMode('heal')}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium ${
                      repairMode === 'heal'
                        ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 font-semibold text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    Cicatrisation motif
                  </button>
                  <button
                    type="button"
                    onClick={() => setRepairMode('transparent')}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium ${
                      repairMode === 'transparent'
                        ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 font-semibold text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    Supprimer brut
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                  Raccord sans couture (360° 3D)
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'mirror', label: 'Miroir 2×2' },
                      { id: 'crossfade', label: 'Fondu doux' },
                      { id: 'none', label: 'Original' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSeamlessMode(m.id)}
                      className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium ${
                        seamlessMode === m.id
                          ? 'border-slate-900 dark:border-amber-400 bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={autoTrimOutput}
                  onChange={(e) => setAutoTrimOutput(e.target.checked)}
                  className="accent-amber-600"
                />
                Recadrer automatiquement sur la zone de tissu restante
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleApplyFinal}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90"
              >
                <Check className="w-3.5 h-3.5" />
                Appliquer au modèle 3D
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
