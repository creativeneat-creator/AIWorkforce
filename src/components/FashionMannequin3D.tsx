import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Pause,
  Play,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { FabricMappingMode, FashionGarmentCutId } from '../shared/fashionCatalog';
import {
  DEFAULT_GARMENT_SCULPT,
  type GarmentSculptParams,
} from '../shared/fashionCatalog10k';

export interface ProceduralSwatchSpec {
  id: string;
  label: string;
  origin: string;
  base: string;
  colors: string[];
  kind: 'kanvo' | 'wax' | 'kente' | 'bazin' | 'bogolan' | 'soie';
}

export const PROCEDURAL_SWATCHES: ProceduralSwatchSpec[] = [
  {
    id: 'kanvo-benin',
    label: 'Kanvo Bénin',
    origin: 'Abomey / Cotonou',
    base: '#172554',
    colors: ['#D97706', '#F8FAFC', '#0EA5E9', '#B45309'],
    kind: 'kanvo',
  },
  {
    id: 'wax-soleil',
    label: 'Wax Soleil',
    origin: 'Afrique de l’Ouest',
    base: '#9A3412',
    colors: ['#FACC15', '#0F766E', '#FEF3C7', '#1E293B'],
    kind: 'wax',
  },
  {
    id: 'kente-royal',
    label: 'Kente Royal',
    origin: 'Ghana / Côte d’Ivoire',
    base: '#14532D',
    colors: ['#EAB308', '#DC2626', '#111827', '#FDE047'],
    kind: 'kente',
  },
  {
    id: 'bazin-indigo',
    label: 'Bazin Indigo',
    origin: 'Dakar / Bamako',
    base: '#0C4A6E',
    colors: ['#38BDF8', '#E0F2FE', '#075985', '#FBBF24'],
    kind: 'bazin',
  },
  {
    id: 'bogolan-terre',
    label: 'Bogolan Terre',
    origin: 'Mali',
    base: '#451A03',
    colors: ['#F5F0E6', '#D97706', '#1C1917', '#A8A29E'],
    kind: 'bogolan',
  },
  {
    id: 'soie-emeraude',
    label: 'Soie Émeraude',
    origin: 'Haute Couture',
    base: '#064E3B',
    colors: ['#10B981', '#D4AF37', '#A7F3D0', '#022C22'],
    kind: 'soie',
  },
];

export function renderProceduralFabricCanvas(swatch: ProceduralSwatchSpec, size = 256): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = swatch.base;
  ctx.fillRect(0, 0, size, size);

  if (swatch.kind === 'kanvo') {
    for (let x = 0; x < size; x += 32) {
      ctx.fillStyle = x % 64 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(217,119,6,0.14)';
      ctx.fillRect(x, 0, 28, size);
      ctx.fillStyle = swatch.colors[0];
      ctx.fillRect(x + 28, 0, 3, size);
    }
    for (let y = 0; y < size; y += 32) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(0, y, size, 2);
      for (let x = 0; x < size; x += 32) {
        ctx.fillStyle = (x + y) % 64 === 0 ? swatch.colors[0] : swatch.colors[1];
        ctx.beginPath();
        ctx.moveTo(x + 14, y + 6);
        ctx.lineTo(x + 22, y + 16);
        ctx.lineTo(x + 14, y + 26);
        ctx.lineTo(x + 6, y + 16);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = swatch.colors[2];
        ctx.fillRect(x + 12, y + 14, 4, 4);
      }
    }
  } else if (swatch.kind === 'wax') {
    for (let gy = 0; gy < size + 64; gy += 64) {
      for (let gx = 0; gx < size + 64; gx += 64) {
        const ox = gx + (Math.floor(gy / 64) % 2 === 0 ? 0 : 32);
        ctx.save();
        ctx.translate(ox, gy);
        ctx.fillStyle = swatch.colors[1];
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = swatch.colors[2];
        ctx.lineWidth = 2;
        ctx.stroke();
        for (let i = 0; i < 8; i++) {
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = i % 2 === 0 ? swatch.colors[0] : swatch.colors[2];
          ctx.beginPath();
          ctx.ellipse(14, 0, 7, 3.5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = swatch.colors[3];
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  } else if (swatch.kind === 'kente') {
    const strip = 32;
    for (let x = 0; x < size; x += strip) {
      for (let y = 0; y < size; y += 32) {
        const idx = (Math.floor(x / strip) + Math.floor(y / 32)) % 3;
        ctx.fillStyle = idx === 0 ? swatch.colors[0] : idx === 1 ? swatch.colors[1] : swatch.base;
        ctx.fillRect(x, y, strip - 2, 30);
        ctx.fillStyle = swatch.colors[2];
        ctx.fillRect(x, y + 8, strip - 2, 2);
        ctx.fillRect(x, y + 20, strip - 2, 2);
        ctx.fillStyle = swatch.colors[3];
        ctx.fillRect(x + 6, y + 14, 16, 2);
      }
    }
  } else if (swatch.kind === 'bazin') {
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, swatch.base);
    g.addColorStop(0.5, '#0284C7');
    g.addColorStop(1, '#082F49');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(224,242,254,0.22)';
    ctx.lineWidth = 2;
    for (let y = -16; y < size + 32; y += 28) {
      ctx.beginPath();
      for (let x = 0; x <= size; x += 8) {
        const dy = Math.sin((x / size) * Math.PI * 4) * 10;
        if (x === 0) ctx.moveTo(x, y + dy);
        else ctx.lineTo(x, y + dy);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = swatch.colors[3];
    ctx.globalAlpha = 0.25;
    for (let x = 16; x < size; x += 64) {
      for (let y = 16; y < size; y += 64) {
        ctx.beginPath();
        ctx.arc(x, y, 12, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  } else if (swatch.kind === 'bogolan') {
    ctx.strokeStyle = swatch.colors[0];
    ctx.lineWidth = 3;
    for (let y = 24; y < size; y += 48) {
      ctx.beginPath();
      for (let x = 0; x <= size; x += 24) {
        ctx.lineTo(x, y + ((x / 24) % 2 === 0 ? -10 : 10));
      }
      ctx.stroke();
      ctx.fillStyle = swatch.colors[1];
      for (let x = 12; x < size; x += 24) {
        ctx.beginPath();
        ctx.arc(x, y + 18, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    const g = ctx.createRadialGradient(size * 0.35, size * 0.3, 12, size * 0.5, size * 0.5, size * 0.8);
    g.addColorStop(0, swatch.colors[0]);
    g.addColorStop(0.55, swatch.base);
    g.addColorStop(1, swatch.colors[3]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(212,175,55,0.28)';
    ctx.lineWidth = 1.4;
    for (let i = -size; i < size * 2; i += 28) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }
  }
  return c;
}

/**
 * Construit une texture 2×2 tuilée (512×512 avec 4 répétitions de 256×256) pour permettre
 * un échantillonnage UV continu sans JAMAIS déborder du bord ni inverser le motif.
 */
function buildRepeat2x2Canvas(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  mirrorBase: boolean,
  unitSize = 256,
): HTMLCanvasElement {
  // First create a clean single unit tile (unitSize x unitSize)
  const unit = document.createElement('canvas');
  unit.width = unitSize;
  unit.height = unitSize;
  const uctx = unit.getContext('2d')!;

  if (mirrorBase) {
    const half = Math.round(unitSize / 2);
    const tmp = document.createElement('canvas');
    tmp.width = half;
    tmp.height = half;
    const tctx = tmp.getContext('2d')!;
    const ratio = Math.max(half / Math.max(1, srcW), half / Math.max(1, srcH));
    const dw = srcW * ratio;
    const dh = srcH * ratio;
    tctx.drawImage(source, (half - dw) / 2, (half - dh) / 2, dw, dh);
    uctx.drawImage(tmp, 0, 0);
    uctx.save();
    uctx.translate(unitSize, 0);
    uctx.scale(-1, 1);
    uctx.drawImage(tmp, 0, 0);
    uctx.restore();
    uctx.save();
    uctx.translate(0, unitSize);
    uctx.scale(1, -1);
    uctx.drawImage(tmp, 0, 0);
    uctx.restore();
    uctx.save();
    uctx.translate(unitSize, unitSize);
    uctx.scale(-1, -1);
    uctx.drawImage(tmp, 0, 0);
    uctx.restore();
  } else {
    const ratio = Math.max(unitSize / Math.max(1, srcW), unitSize / Math.max(1, srcH));
    const dw = srcW * ratio;
    const dh = srcH * ratio;
    uctx.drawImage(source, (unitSize - dw) / 2, (unitSize - dh) / 2, dw, dh);
  }

  // Stamp 2x2 copies onto 512x512 atlas so any wrapped UV [0..1) + du stays safely inside bounds
  const atlas = document.createElement('canvas');
  atlas.width = unitSize * 2;
  atlas.height = unitSize * 2;
  const actx = atlas.getContext('2d')!;
  actx.drawImage(unit, 0, 0);
  actx.drawImage(unit, unitSize, 0);
  actx.drawImage(unit, 0, unitSize);
  actx.drawImage(unit, unitSize, unitSize);
  return atlas;
}

/**
 * Calcule la couleur moyenne opaque de la texture afin d'éviter toute fuite noire
 * entre triangles ou sur les zones semi-transparentes du tissu.
 */
function sampleAverageFabricColor(canvas: HTMLCanvasElement): string {
  try {
    const sample = document.createElement('canvas');
    sample.width = 16;
    sample.height = 16;
    const sctx = sample.getContext('2d');
    if (!sctx) return '#334155';
    sctx.drawImage(canvas, 0, 0, 16, 16);
    const data = sctx.getImageData(0, 0, 16, 16).data;
    let r = 0;
    let g = 0;
    let b = 0;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 180) continue;
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
      count++;
    }
    if (count === 0) return '#334155';
    return `rgb(${Math.round(r / count)}, ${Math.round(g / count)}, ${Math.round(b / count)})`;
  } catch {
    return '#334155';
  }
}

interface GarmentProfileRing {
  y: number; // -1 (shoulders) to +1 (hem)
  rx: number; // half width X
  rz: number; // half depth Z
  pleatAmp?: number;
  pleatFreq?: number;
  isTrim?: boolean;
  isBelt?: boolean;
}

function getBaseGarmentRings(cutId: FashionGarmentCutId): GarmentProfileRing[] {
  switch (cutId) {
    case 'boubou_moderne':
      return [
        { y: -0.92, rx: 0.44, rz: 0.24 },
        { y: -0.70, rx: 0.68, rz: 0.28, pleatAmp: 0.025, pleatFreq: 8 },
        { y: -0.35, rx: 0.64, rz: 0.30, pleatAmp: 0.032, pleatFreq: 10 },
        { y: 0.05, rx: 0.56, rz: 0.32, pleatAmp: 0.036, pleatFreq: 12 },
        { y: 0.50, rx: 0.58, rz: 0.34, pleatAmp: 0.04, pleatFreq: 12 },
        { y: 0.90, rx: 0.62, rz: 0.36, pleatAmp: 0.045, pleatFreq: 12 },
        { y: 0.98, rx: 0.63, rz: 0.365, isTrim: true },
      ];
    case 'agbada_royal':
      return [
        { y: -0.94, rx: 0.52, rz: 0.28 },
        { y: -0.68, rx: 0.80, rz: 0.30, pleatAmp: 0.028, pleatFreq: 10 },
        { y: -0.32, rx: 0.72, rz: 0.34, pleatAmp: 0.04, pleatFreq: 12 },
        { y: 0.05, rx: 0.62, rz: 0.36, pleatAmp: 0.035, pleatFreq: 12 },
        { y: 0.42, rx: 0.58, rz: 0.34, pleatAmp: 0.03, pleatFreq: 10 },
        { y: 0.82, rx: 0.50, rz: 0.30, pleatAmp: 0.022, pleatFreq: 8 },
        { y: 0.95, rx: 0.47, rz: 0.285, isTrim: true },
      ];
    case 'robe_evasee':
      return [
        { y: -0.92, rx: 0.36, rz: 0.22 },
        { y: -0.66, rx: 0.38, rz: 0.25 },
        { y: -0.34, rx: 0.27, rz: 0.21, isBelt: true },
        { y: -0.02, rx: 0.40, rz: 0.30, pleatAmp: 0.024, pleatFreq: 14 },
        { y: 0.38, rx: 0.56, rz: 0.40, pleatAmp: 0.036, pleatFreq: 16 },
        { y: 0.78, rx: 0.71, rz: 0.49, pleatAmp: 0.046, pleatFreq: 16 },
        { y: 0.98, rx: 0.77, rz: 0.53, pleatAmp: 0.048, pleatFreq: 16, isTrim: true },
      ];
    case 'ensemble_deux_pieces':
      return [
        { y: -0.92, rx: 0.40, rz: 0.23 },
        { y: -0.64, rx: 0.39, rz: 0.26 },
        { y: -0.32, rx: 0.29, rz: 0.22, isBelt: true },
        { y: -0.06, rx: 0.37, rz: 0.26 },
        { y: 0.14, rx: 0.39, rz: 0.28, pleatAmp: 0.012, pleatFreq: 8 },
        { y: 0.56, rx: 0.37, rz: 0.27, pleatAmp: 0.014, pleatFreq: 8 },
        { y: 0.96, rx: 0.34, rz: 0.25, isTrim: true },
      ];
    case 'chemise_mao':
      return [
        { y: -0.88, rx: 0.46, rz: 0.25 },
        { y: -0.60, rx: 0.45, rz: 0.27 },
        { y: -0.24, rx: 0.41, rz: 0.26 },
        { y: 0.12, rx: 0.42, rz: 0.27, pleatAmp: 0.012, pleatFreq: 8 },
        { y: 0.36, rx: 0.44, rz: 0.27, isTrim: true },
      ];
    case 'tailleur_cintre':
      return [
        { y: -0.90, rx: 0.45, rz: 0.24 },
        { y: -0.62, rx: 0.43, rz: 0.27 },
        { y: -0.28, rx: 0.31, rz: 0.22, isBelt: true },
        { y: 0.02, rx: 0.40, rz: 0.27 },
        { y: 0.34, rx: 0.43, rz: 0.28, isTrim: true },
      ];
    case 'kimono_fusion':
      return [
        { y: -0.92, rx: 0.56, rz: 0.25 },
        { y: -0.62, rx: 0.62, rz: 0.28, pleatAmp: 0.02, pleatFreq: 10 },
        { y: -0.28, rx: 0.32, rz: 0.24, isBelt: true },
        { y: 0.06, rx: 0.48, rz: 0.31, pleatAmp: 0.028, pleatFreq: 12 },
        { y: 0.52, rx: 0.52, rz: 0.33, pleatAmp: 0.032, pleatFreq: 12 },
        { y: 0.96, rx: 0.55, rz: 0.35, isTrim: true },
      ];
    case 'caftan_fluide':
      return [
        { y: -0.92, rx: 0.40, rz: 0.23 },
        { y: -0.66, rx: 0.41, rz: 0.26 },
        { y: -0.32, rx: 0.30, rz: 0.23, isBelt: true },
        { y: 0.06, rx: 0.44, rz: 0.31, pleatAmp: 0.026, pleatFreq: 12 },
        { y: 0.52, rx: 0.50, rz: 0.34, pleatAmp: 0.032, pleatFreq: 12 },
        { y: 0.98, rx: 0.58, rz: 0.38, isTrim: true },
      ];
    case 'compcard_look':
      return [
        { y: -0.92, rx: 0.48, rz: 0.24 },
        { y: -0.64, rx: 0.40, rz: 0.26 },
        { y: -0.34, rx: 0.26, rz: 0.21, isBelt: true },
        { y: -0.06, rx: 0.48, rz: 0.30, pleatAmp: 0.032, pleatFreq: 12 },
        { y: 0.36, rx: 0.33, rz: 0.26 },
        { y: 0.72, rx: 0.62, rz: 0.44, pleatAmp: 0.044, pleatFreq: 14 },
        { y: 0.98, rx: 0.75, rz: 0.51, isTrim: true },
      ];
    case 'robe_sirene':
    default:
      return [
        { y: -0.92, rx: 0.37, rz: 0.22 },
        { y: -0.66, rx: 0.39, rz: 0.26 },
        { y: -0.32, rx: 0.26, rz: 0.21, isBelt: true },
        { y: 0.02, rx: 0.41, rz: 0.30 },
        { y: 0.34, rx: 0.34, rz: 0.26 },
        { y: 0.58, rx: 0.29, rz: 0.23 },
        { y: 0.80, rx: 0.48, rz: 0.35, pleatAmp: 0.032, pleatFreq: 14 },
        { y: 0.98, rx: 0.68, rz: 0.47, pleatAmp: 0.042, pleatFreq: 16, isTrim: true },
      ];
  }
}

function gaussian(v: number, center: number, sigma: number): number {
  const d = (v - center) / sigma;
  return Math.exp(-d * d);
}

/**
 * Interpole linéairement + applique les déformations de sculpture en temps réel (0 crédit)
 * sur un maillage dense et fluide.
 */
function buildSmoothSculptedRings(
  cutId: FashionGarmentCutId,
  sculpt: GarmentSculptParams,
  totalRings = 16,
): GarmentProfileRing[] {
  const base = getBaseGarmentRings(cutId);
  const topY = base[0].y;
  const botY = base[base.length - 1].y;
  const span = Math.max(0.2, botY - topY);

  // Constant harmonic pleat frequency across the entire garment prevents phase-reversal twists & black pinches
  const isFlowyCut =
    cutId === 'boubou_moderne' ||
    cutId === 'agbada_royal' ||
    cutId === 'chemise_mao' ||
    cutId === 'kimono_fusion' ||
    cutId === 'caftan_fluide';
  const constantPleatFreq = isFlowyCut ? 10 : 12;

  // Sample smoothed base curve
  const out: GarmentProfileRing[] = [];
  for (let i = 0; i < totalRings; i++) {
    const v = i / (totalRings - 1);
    const targetRawY = topY + v * span;

    // Find segment containing targetRawY
    let segIdx = 0;
    for (let j = 0; j < base.length - 1; j++) {
      if (targetRawY >= base[j].y && targetRawY <= base[j + 1].y) {
        segIdx = j;
        break;
      }
      if (j === base.length - 2) segIdx = j;
    }
    const a = base[segIdx];
    const b = base[segIdx + 1];
    const rawT = b.y === a.y ? 0 : Math.min(1, Math.max(0, (targetRawY - a.y) / (b.y - a.y)));
    // Cosine smoothstep for softer organic silhouette curvature
    const t = 0.5 - 0.5 * Math.cos(rawT * Math.PI);

    const interpRx = a.rx + (b.rx - a.rx) * t;
    const interpRz = a.rz + (b.rz - a.rz) * t;
    const interpPleat = (a.pleatAmp || 0) + ((b.pleatAmp || 0) - (a.pleatAmp || 0)) * t;

    // Sculpt multipliers smoothly blended across garment height (0=shoulders, 0.34=waist, 0.55=hips, 1=hem)
    const wShoulders = gaussian(v, 0.04, 0.14);
    const wBust = gaussian(v, 0.19, 0.13);
    const wWaist = gaussian(v, 0.34, 0.12);
    const wHips = gaussian(v, 0.54, 0.14);
    const wHem = Math.pow(Math.max(0, (v - 0.62) / 0.38), 1.35);

    const scaleFactor =
      1 +
      (sculpt.shoulders - 1) * wShoulders +
      (sculpt.bust - 1) * wBust +
      (sculpt.waist - 1) * wWaist +
      (sculpt.hips - 1) * wHips +
      (sculpt.hem - 1) * wHem;

    const clampedScale = Math.max(0.55, Math.min(1.65, scaleFactor));
    const yScaled = topY + v * span * Math.max(0.62, Math.min(1.22, sculpt.length));

    const isLooseCut = cutId === 'boubou_moderne' || cutId === 'agbada_royal' || cutId === 'chemise_mao';
    const isBeltRing =
      !isLooseCut
        ? sculpt.beltWidth > 0.12 && Math.abs(v - 0.32) < 0.024 * (0.6 + sculpt.beltWidth * 0.7)
        : sculpt.beltWidth > 0.7 && Math.abs(v - 0.34) < 0.02;

    out.push({
      y: yScaled,
      rx: interpRx * clampedScale,
      rz: interpRz * (1 + (clampedScale - 1) * 0.85),
      pleatAmp: Math.min(0.032, interpPleat * 0.78 * Math.max(0, sculpt.pleats)),
      pleatFreq: constantPleatFreq,
      isTrim: i === totalRings - 1,
      isBelt: isBeltRing,
    });
  }
  return out;
}

/**
 * Projection affine exacte d'un triangle texturé depuis une source `canvas` vers 3 sommets écran.
 * Utilise un léger recouvrement (bleed) pour éviter les micro-fissures entre triangles.
 */
function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  u2: number,
  v2: number,
) {
  const du1 = u1 - u0;
  const dv1 = v1 - v0;
  const du2 = u2 - u0;
  const dv2 = v2 - v0;
  const det = du1 * dv2 - du2 * dv1;
  if (Math.abs(det) < 0.0001) return;

  const dx1 = x1 - x0;
  const dy1 = y1 - y0;
  const dx2 = x2 - x0;
  const dy2 = y2 - y0;

  // Expand clipping triangle slightly outward from centroid to kill anti-aliasing hairline gaps
  const cx = (x0 + x1 + x2) / 3;
  const cy = (y0 + y1 + y2) / 3;
  const pad = (x: number, y: number): [number, number] => {
    const dx = x - cx;
    const dy = y - cy;
    const len = Math.hypot(dx, dy) || 1;
    return [x + (dx / len) * 0.75, y + (dy / len) * 0.75];
  };
  const [px0, py0] = pad(x0, y0);
  const [px1, py1] = pad(x1, y1);
  const [px2, py2] = pad(x2, y2);

  const a = (dx1 * dv2 - dx2 * dv1) / det;
  const c = (du1 * dx2 - du2 * dx1) / det;
  const e = x0 - a * u0 - c * v0;
  const b = (dy1 * dv2 - dy2 * dv1) / det;
  const d = (du1 * dy2 - du2 * dy1) / det;
  const f = y0 - b * u0 - d * v0;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(px0, py0);
  ctx.lineTo(px1, py1);
  ctx.lineTo(px2, py2);
  ctx.closePath();
  ctx.clip();
  ctx.transform(a, b, c, d, e, f);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

export interface FashionMannequin3DProps {
  cutId: FashionGarmentCutId;
  fabricImageUrl: string | null;
  swatchId: string;
  mappingMode: FabricMappingMode;
  patternScale: number; // 0.6 - 2.4
  patternOffsetY: number; // 0 - 1
  accentColor: string;
  watermarkText: string;
  sculpt?: GarmentSculptParams;
  seamlessMirror?: boolean;
  modelRefLabel?: string;
  compact?: boolean;
  onCaptureReady?: (captureFn: () => string) => void;
}

export const FashionMannequin3D: React.FC<FashionMannequin3DProps> = ({
  cutId,
  fabricImageUrl,
  swatchId,
  mappingMode,
  patternScale,
  patternOffsetY,
  accentColor,
  watermarkText,
  sculpt = DEFAULT_GARMENT_SCULPT,
  seamlessMirror = true,
  modelRefLabel,
  compact = false,
  onCaptureReady,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [angleY, setAngleY] = useState(0.32);
  const [autoSpin, setAutoSpin] = useState(true);
  const [zoom, setZoom] = useState(1.0);
  const dragRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });
  const fabricCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fabricAvgColorRef = useRef<string>('#334155');
  const [fabricReadyVersion, setFabricReadyVersion] = useState(0);

  // Load fabric texture (cleaned photo OR procedural swatch) & stamp onto 2x2 repeating atlas
  useEffect(() => {
    let cancelled = false;
    const commitAtlas = (atlas: HTMLCanvasElement) => {
      fabricCanvasRef.current = atlas;
      fabricAvgColorRef.current = sampleAverageFabricColor(atlas);
      setFabricReadyVersion((v) => v + 1);
    };
    if (fabricImageUrl) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (cancelled) return;
        const iw = img.naturalWidth || img.width || 1;
        const ih = img.naturalHeight || img.height || 1;
        commitAtlas(buildRepeat2x2Canvas(img, iw, ih, seamlessMirror, 256));
      };
      img.onerror = () => {
        if (cancelled) return;
        const sw = PROCEDURAL_SWATCHES.find((s) => s.id === swatchId) || PROCEDURAL_SWATCHES[0];
        const base = renderProceduralFabricCanvas(sw, 256);
        commitAtlas(buildRepeat2x2Canvas(base, 256, 256, false, 256));
      };
      img.src = fabricImageUrl;
    } else {
      const sw = PROCEDURAL_SWATCHES.find((s) => s.id === swatchId) || PROCEDURAL_SWATCHES[0];
      const base = renderProceduralFabricCanvas(sw, 256);
      commitAtlas(buildRepeat2x2Canvas(base, 256, 256, false, 256));
    }
    return () => {
      cancelled = true;
    };
  }, [fabricImageUrl, swatchId, seamlessMirror]);

  // Smooth auto-spin animation
  useEffect(() => {
    if (!autoSpin) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!dragRef.current.active) {
        setAngleY((a) => (a + dt * 0.38) % (Math.PI * 2));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoSpin]);

  // Expose PNG capture helper for WhatsApp / Tier 0 export
  useEffect(() => {
    if (!onCaptureReady) return;
    onCaptureReady(() => {
      const c = canvasRef.current;
      return c ? c.toDataURL('image/png') : '';
    });
  }, [onCaptureReady, fabricReadyVersion, cutId, angleY, zoom, watermarkText, sculpt]);

  // Render smooth perspective 3D mannequin + affine-textured continuous fabric drape
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // Warm haute-couture studio backdrop
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.34, 24, W * 0.5, H * 0.52, W * 0.78);
    bg.addColorStop(0, '#2B2926');
    bg.addColorStop(0.55, '#171614');
    bg.addColorStop(1, '#09090B');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Floor spotlight halo & studio pedestal
    const scaleBase = Math.min(W, H) * 0.41 * zoom;
    const cx = W * 0.5;
    const cy = H * 0.48;

    const floorY = cy + scaleBase * Math.max(1.02, Math.min(1.26, 0.92 + sculpt.length * 0.24));
    const floorGlow = ctx.createRadialGradient(cx, floorY, 10, cx, floorY, scaleBase * 0.96);
    floorGlow.addColorStop(0, 'rgba(212, 175, 55, 0.26)');
    floorGlow.addColorStop(0.55, 'rgba(212, 175, 55, 0.06)');
    floorGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = floorGlow;
    ctx.beginPath();
    ctx.ellipse(cx, floorY, scaleBase * 0.96, scaleBase * 0.19, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pedestal disc
    ctx.fillStyle = '#27272A';
    ctx.strokeStyle = 'rgba(212,175,55,0.48)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(cx, floorY + 6, scaleBase * 0.62, scaleBase * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Subtle mannequin pole & sculpted bronze headform
    const neckTopY = cy - scaleBase * 1.12;
    ctx.fillStyle = '#1C1917';
    ctx.fillRect(cx - 4, cy + scaleBase * 0.28, 8, floorY - (cy + scaleBase * 0.28) + 4);

    const headGrad = ctx.createRadialGradient(cx - 8, neckTopY - 22, 4, cx, neckTopY - 12, 26);
    headGrad.addColorStop(0, '#F5F5F4');
    headGrad.addColorStop(0.35, '#A8A29E');
    headGrad.addColorStop(1, '#292524');
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.ellipse(cx, neckTopY - 8, 16 * zoom, 22 * zoom, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - 7 * zoom, neckTopY + 8 * zoom, 14 * zoom, 24 * zoom);

    // Sculpted haute-couture collar stand (affected by sculpt.collarHeight)
    const collarPxH = Math.round((4 + sculpt.collarHeight * 18) * zoom);
    ctx.fillStyle = accentColor;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(cx - 16 * zoom, neckTopY + 26 * zoom - collarPxH * 0.5, 32 * zoom, collarPxH);
    ctx.globalAlpha = 1;

    // Smooth dense 3D garment rings (constant harmonic pleats prevent twisting/holes)
    const rings = buildSmoothSculptedRings(cutId, sculpt, 16);
    const segs = 56;
    const camDist = 3.2;
    const cosA = Math.cos(angleY);
    const sinA = Math.sin(angleY);

    const project = (x: number, y: number, z: number) => {
      const rx = x * cosA + z * sinA;
      const rz = -x * sinA + z * cosA;
      const p = camDist / (camDist - rz);
      return {
        sx: cx + rx * scaleBase * p,
        sy: cy + y * scaleBase * p,
        z: rz,
        p,
        nx: rx,
        nz: rz,
      };
    };

    const tex = fabricCanvasRef.current;
    const tw = tex ? tex.width : 256;
    const th = tex ? tex.height : 256;
    const avgBaseColor = fabricAvgColorRef.current || '#334155';

    interface Quad {
      p00: ReturnType<typeof project>;
      p10: ReturnType<typeof project>;
      p11: ReturnType<typeof project>;
      p01: ReturnType<typeof project>;
      u0: number;
      u1: number;
      v0: number;
      v1: number;
      avgZ: number;
      light: number;
      spec: number;
      isTrim: boolean;
      isBelt: boolean;
      isCenterAccent: boolean;
      isBackInner: boolean;
    }

    const quads: Quad[] = [];
    for (let ri = 0; ri < rings.length - 1; ri++) {
      const r0 = rings[ri];
      const r1 = rings[ri + 1];
      const v0 = ri / (rings.length - 1);
      const v1 = (ri + 1) / (rings.length - 1);
      const asymAmp0 = 0.085 * sculpt.asymmetry * (1 - v0 * 0.35);
      const asymAmp1 = 0.085 * sculpt.asymmetry * (1 - v1 * 0.35);

      for (let si = 0; si < segs; si++) {
        const t0 = (si / segs) * Math.PI * 2;
        const t1 = ((si + 1) / segs) * Math.PI * 2;

        // Smooth bounded left-right asymmetry so adjacent rings never cross or fold
        const y00 = r0.y + Math.cos(t0) * asymAmp0;
        const y10 = r0.y + Math.cos(t1) * asymAmp0;
        const y11 = r1.y + Math.cos(t1) * asymAmp1;
        const y01 = r1.y + Math.cos(t0) * asymAmp1;

        const pl0 = r0.pleatAmp ? Math.sin(t0 * (r0.pleatFreq || 12)) * r0.pleatAmp : 0;
        const pl1 = r0.pleatAmp ? Math.sin(t1 * (r0.pleatFreq || 12)) * r0.pleatAmp : 0;
        const pl2 = r1.pleatAmp ? Math.sin(t1 * (r1.pleatFreq || 12)) * r1.pleatAmp : 0;
        const pl3 = r1.pleatAmp ? Math.sin(t0 * (r1.pleatFreq || 12)) * r1.pleatAmp : 0;

        const p00 = project((r0.rx + pl0) * Math.cos(t0), y00, (r0.rz + pl0) * Math.sin(t0));
        const p10 = project((r0.rx + pl1) * Math.cos(t1), y10, (r0.rz + pl1) * Math.sin(t1));
        const p11 = project((r1.rx + pl2) * Math.cos(t1), y11, (r1.rz + pl2) * Math.sin(t1));
        const p01 = project((r1.rx + pl3) * Math.cos(t0), y01, (r1.rz + pl3) * Math.sin(t0));

        const avgNx = (p00.nx + p10.nx + p11.nx + p01.nx) * 0.25;
        const avgNz = (p00.nz + p10.nz + p11.nz + p01.nz) * 0.25;
        const nLen = Math.hypot(avgNx, avgNz) || 1;
        const nX = avgNx / nLen;
        const nZ = avgNz / nLen;

        // Cull strictly back-facing quads away from collar/hem so rear pleats can never poke forward
        const isOpenRim = ri === 0 || ri >= rings.length - 3;
        if (nZ < -0.22 && !isOpenRim) continue;

        const avgZ = (p00.z + p10.z + p11.z + p01.z) * 0.25;

        // Soft studio key light + warm rim light + smooth pleat shading (no harsh vertical stripe)
        const lDot = Math.max(0, nX * 0.42 + nZ * 0.86);
        const rimDot = Math.pow(Math.max(0, 1 - Math.abs(nZ)), 2.2) * 0.26;
        const pleatShadow = r0.pleatAmp
          ? Math.sin(((t0 + t1) * 0.5) * (r0.pleatFreq || 12)) * Math.min(0.11, r0.pleatAmp * 2.6)
          : 0;
        const light = Math.min(1.16, Math.max(0.36, 0.42 + lDot * 0.62 + rimDot + pleatShadow));
        const spec = Math.pow(Math.max(0, nX * 0.26 + nZ * 0.96), 8) * 0.1;

        const thetaMid = ((si + 0.5) / segs) * Math.PI * 2;
        const isNarrowPlacket = Math.sin(thetaMid) > 0.986;
        const isEmbroideryPlacket =
          (cutId === 'boubou_moderne' || cutId === 'agbada_royal' || cutId === 'caftan_fluide' || cutId === 'chemise_mao') &&
          ri <= 2 &&
          isNarrowPlacket;

        quads.push({
          p00,
          p10,
          p11,
          p01,
          u0: si / segs,
          u1: (si + 1) / segs,
          v0,
          v1,
          avgZ,
          light,
          spec,
          isTrim: Boolean(r1.isTrim || (mappingMode === 'bordure_col' && ri === 0)),
          isBelt: Boolean(r0.isBelt && r1.isBelt),
          isCenterAccent: isEmbroideryPlacket,
          isBackInner: nZ < -0.1,
        });
      }
    }

    quads.sort((a, b) => a.avgZ - b.avgZ);

    // Single tile unit is half of the 2x2 atlas (e.g. 256px inside 512px)
    const unitW = tw * 0.5;
    const unitH = th * 0.5;
    const wrap01 = (val: number) => ((val % 1) + 1) % 1;

    for (const q of quads) {
      if (q.isTrim || q.isBelt || q.isCenterAccent) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(q.p00.sx, q.p00.sy);
        ctx.lineTo(q.p10.sx, q.p10.sy);
        ctx.lineTo(q.p11.sx, q.p11.sy);
        ctx.lineTo(q.p01.sx, q.p01.sy);
        ctx.closePath();
        ctx.fillStyle = accentColor;
        ctx.fill();
        if (q.light < 1) {
          ctx.fillStyle = `rgba(0,0,0,${Math.min(0.55, (1 - q.light) * 0.65)})`;
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(255,250,240,${Math.min(0.2, (q.light - 1) * 0.65)})`;
          ctx.fill();
        }
        if (q.isCenterAccent) {
          ctx.strokeStyle = 'rgba(255,248,220,0.45)';
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
        ctx.restore();
        continue;
      }

      // Base opaque fabric fill prevents any hairline or alpha gap from leaking the dark backdrop
      ctx.beginPath();
      ctx.moveTo(q.p00.sx, q.p00.sy);
      ctx.lineTo(q.p10.sx, q.p10.sy);
      ctx.lineTo(q.p11.sx, q.p11.sy);
      ctx.lineTo(q.p01.sx, q.p01.sy);
      ctx.closePath();
      ctx.fillStyle = q.isBackInner ? '#18181B' : avgBaseColor;
      ctx.fill();

      if (tex && !q.isBackInner) {
        const scaleU = mappingMode === 'centre_rosace' ? patternScale * 0.85 : patternScale * 1.4;
        const scaleV = mappingMode === 'bordure_bas' && q.v1 > 0.72 ? patternScale * 0.9 : patternScale * 1.1;

        const du = Math.min(0.95, Math.max(0.002, (q.u1 - q.u0) * scaleU));
        const dv = Math.min(0.95, Math.max(0.002, (q.v1 - q.v0) * scaleV));
        const uStart = wrap01(q.u0 * scaleU);
        const vStart = wrap01((q.v0 + patternOffsetY) * scaleV);

        const tu0 = uStart * unitW;
        const tu1 = tu0 + du * unitW;
        const tv0 = vStart * unitH;
        const tv1 = tv0 + dv * unitH;

        drawTexturedTriangle(
          ctx,
          tex,
          q.p00.sx, q.p00.sy,
          q.p10.sx, q.p10.sy,
          q.p11.sx, q.p11.sy,
          tu0, tv0,
          tu1, tv0,
          tu1, tv1,
        );
        drawTexturedTriangle(
          ctx,
          tex,
          q.p00.sx, q.p00.sy,
          q.p11.sx, q.p11.sy,
          q.p01.sx, q.p01.sy,
          tu0, tv0,
          tu1, tv1,
          tu0, tv1,
        );
      }

      // Soft Lambert lighting & gentle silk sheen overlay
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(q.p00.sx, q.p00.sy);
      ctx.lineTo(q.p10.sx, q.p10.sy);
      ctx.lineTo(q.p11.sx, q.p11.sy);
      ctx.lineTo(q.p01.sx, q.p01.sy);
      ctx.closePath();
      if (q.isBackInner) {
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fill();
      } else if (q.light < 1) {
        ctx.fillStyle = `rgba(0,0,0,${Math.min(0.54, (1 - q.light) * 0.64)})`;
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(255,250,240,${Math.min(0.18, (q.light - 1) * 0.58)})`;
        ctx.fill();
      }
      if (!q.isBackInner && q.spec > 0.015) {
        ctx.fillStyle = `rgba(255,255,255,${q.spec})`;
        ctx.fill();
      }
      ctx.restore();
    }

    // Subtle collar rim highlight
    ctx.strokeStyle = 'rgba(212,175,55,0.58)';
    ctx.lineWidth = 1.6;
    const collarY = cy + rings[0].y * scaleBase;
    ctx.beginPath();
    ctx.ellipse(cx, collarY, scaleBase * 0.16, scaleBase * 0.036, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Anti-copy Watermark overlay (for WhatsApp previews before deposit)
    if (watermarkText.trim()) {
      ctx.save();
      ctx.translate(W * 0.5, H * 0.5);
      ctx.rotate(-0.3);
      ctx.font = '700 20px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.19)';
      ctx.fillText(`© ${watermarkText.trim().slice(0, 38)}`, 0, 0);
      ctx.font = '500 10px ui-monospace, monospace';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fillText('MAQUETTE PROTÉGÉE · ACOMPTE REQUIS AVANT COUPE', 0, 18);
      ctx.restore();
    }

    // Clean corner telemetry overlay (minimalist)
    const deg = Math.round((((angleY * 180) / Math.PI) % 360 + 360) % 360);
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.76)';
    ctx.textAlign = 'left';
    ctx.fillText(modelRefLabel ? `${modelRefLabel} · ${deg}°` : `360° · ${deg}°`, 14, H - 14);
    ctx.textAlign = 'right';
    ctx.fillText('SCULPTURE 3D · 0 CRÉDIT', W - 14, H - 14);
  }, [
    cutId,
    angleY,
    zoom,
    mappingMode,
    patternScale,
    patternOffsetY,
    accentColor,
    watermarkText,
    sculpt,
    modelRefLabel,
    fabricReadyVersion,
  ]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = { active: true, lastX: e.clientX };
    setAutoSpin(false);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    dragRef.current.lastX = e.clientX;
    setAngleY((a) => (a + dx * 0.014) % (Math.PI * 2));
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleDownloadSnapshot = () => {
    const c = canvasRef.current;
    if (!c) return;
    const url = c.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `geniis-3d-${cutId}.png`;
    a.click();
  };

  return (
    <div className={compact ? 'space-y-2' : 'space-y-2.5'}>
      <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-zinc-950 select-none">
        <canvas
          ref={canvasRef}
          width={560}
          height={600}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`w-full h-auto mx-auto object-contain cursor-grab active:cursor-grabbing block touch-none transition-all duration-200 ${
            compact
              ? 'max-h-[34vh] lg:max-h-[460px]'
              : 'max-h-[46vh] lg:max-h-[470px]'
          }`}
        />
        <div className="absolute top-2.5 left-3 text-[10px] sm:text-[11px] text-zinc-200/85 pointer-events-none">
          Glissez pour tourner le modèle à 360°
        </div>
      </div>

      {/* Camera & Export Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
          {[
            { label: 'Face', a: 0 },
            { label: '3/4', a: 0.65 },
            { label: 'Profil', a: Math.PI / 2 },
            { label: 'Dos', a: Math.PI },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setAutoSpin(false);
                setAngleY(preset.a);
              }}
              className="px-2.5 py-1 text-xs font-medium rounded-md text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-900 transition-colors"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAutoSpin((s) => !s)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
          >
            {autoSpin ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {autoSpin ? 'Pause' : 'Rotation'}
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.75, Math.round((z - 0.12) * 100) / 100))}
            aria-label="Dézoomer"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.32, Math.round((z + 0.12) * 100) / 100))}
            aria-label="Zoomer"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setAngleY(0.32);
              setZoom(1.0);
              setAutoSpin(true);
            }}
            aria-label="Réinitialiser la vue"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDownloadSnapshot}
            className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-semibold hover:opacity-90 inline-flex items-center gap-1.5"
          >
            <Camera className="w-3.5 h-3.5" />
            Capture 3D PNG
          </button>
        </div>
      </div>
    </div>
  );
};
