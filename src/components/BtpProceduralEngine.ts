import * as THREE from 'three';
import {
  BTP_TEXTURE_PRESETS,
  type BtpAssetCategory,
  type BtpLightElement,
  type BtpRoofElement,
  type BtpStairElement,
  type BtpTexturePresetId,
} from '../shared/btp3dCatalog';

// ============================================================================
// PROCEDURAL CANVAS PBR TEXTURE GENERATOR (0 external texture URLs)
// Supports arbitrary combinations of texture preset × custom tint hex × scale
// ============================================================================

const texturePairCache = new Map<string, { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture }>();

function hexToRgb(hex: string): [number, number, number] {
  const clean = (hex || '#e5e7eb').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [225, 225, 225];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function tintChannel(v: number, delta: number): number {
  return Math.max(0, Math.min(255, Math.round(v + delta)));
}

function rgbCss(r: number, g: number, b: number, a = 1): string {
  return `rgba(${tintChannel(r, 0)}, ${tintChannel(g, 0)}, ${tintChannel(b, 0)}, ${a})`;
}

export function getProceduralMaterialMaps(
  presetId: BtpTexturePresetId,
  overrideHex: string,
  repeatX = 2,
  repeatY = 2,
  anisotropy = 4,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughness: number; metalness: number; bumpScale: number } {
  const preset = BTP_TEXTURE_PRESETS.find((p) => p.id === presetId) || BTP_TEXTURE_PRESETS[0];
  const colorHex = overrideHex || preset.baseHex;
  const rx = Math.max(0.5, Math.round(repeatX * 2) / 2);
  const ry = Math.max(0.5, Math.round(repeatY * 2) / 2);
  const cacheKey = `${presetId}__${colorHex.toLowerCase()}__${rx}x${ry}`;

  const existing = texturePairCache.get(cacheKey);
  if (existing) {
    return {
      ...existing,
      roughness: preset.roughness,
      metalness: preset.metalness,
      bumpScale: preset.bumpScale,
    };
  }

  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const cctx = colCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const [r, g, b] = hexToRgb(colorHex);
  const [sr, sg, sb] = hexToRgb(preset.secondaryHex);

  cctx.fillStyle = rgbCss(r, g, b);
  cctx.fillRect(0, 0, size, size);
  bctx.fillStyle = 'rgb(160,160,160)';
  bctx.fillRect(0, 0, size, size);

  if (presetId === 'brique_rouge' || presetId === 'parpaing_brut' || presetId === 'pierre_taille') {
    const rows = presetId === 'brique_rouge' ? 8 : 5;
    const cols = presetId === 'brique_rouge' ? 4 : 3;
    const bh = size / rows;
    const bw = size / cols;
    const mortar = presetId === 'pierre_taille' ? 4 : 5;

    cctx.fillStyle = rgbCss(sr, sg, sb);
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = 'rgb(60,60,60)';
    bctx.fillRect(0, 0, size, size);

    for (let row = 0; row < rows; row++) {
      const offset = row % 2 === 1 ? bw * 0.5 : 0;
      for (let col = -1; col <= cols; col++) {
        const x = col * bw + offset;
        const y = row * bh;
        const jitter = ((row * 17 + col * 31) % 19) - 9;
        cctx.fillStyle = rgbCss(r + jitter, g + jitter * 0.7, b + jitter * 0.5);
        cctx.fillRect(x + mortar / 2, y + mortar / 2, bw - mortar, bh - mortar);
        bctx.fillStyle = rgbCss(195 + jitter * 2, 195 + jitter * 2, 195 + jitter * 2);
        bctx.fillRect(x + mortar / 2, y + mortar / 2, bw - mortar, bh - mortar);
      }
    }
  } else if (
    presetId === 'carrelage_marbre' ||
    presetId === 'carrelage_gris' ||
    presetId === 'carrelage_terracotta' ||
    presetId === 'mosaique_piscine' ||
    presetId === 'pave_cour'
  ) {
    const grid = presetId === 'mosaique_piscine' ? 12 : presetId === 'pave_cour' ? 6 : 4;
    const cell = size / grid;
    const grout = presetId === 'mosaique_piscine' ? 2 : 3;

    cctx.fillStyle = rgbCss(sr, sg, sb);
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = 'rgb(70,70,70)';
    bctx.fillRect(0, 0, size, size);

    for (let row = 0; row < grid; row++) {
      for (let col = 0; col < grid; col++) {
        const jitter = (((row * 29 + col * 13) % 15) - 7) * (presetId === 'mosaique_piscine' ? 2.5 : 1);
        cctx.fillStyle = rgbCss(r + jitter, g + jitter, b + jitter);
        cctx.fillRect(col * cell + grout / 2, row * cell + grout / 2, cell - grout, cell - grout);
        bctx.fillStyle = 'rgb(215,215,215)';
        bctx.fillRect(col * cell + grout / 2, row * cell + grout / 2, cell - grout, cell - grout);

        if (presetId === 'carrelage_marbre') {
          cctx.strokeStyle = rgbCss(sr, sg, sb, 0.35);
          cctx.lineWidth = 1.4;
          cctx.beginPath();
          cctx.moveTo(col * cell + 6, row * cell + cell * 0.8);
          cctx.quadraticCurveTo(col * cell + cell * 0.5, row * cell + cell * 0.4, col * cell + cell - 6, row * cell + 10);
          cctx.stroke();
        }
      }
    }
  } else if (presetId === 'parquet_chene' || presetId === 'parquet_noyer' || presetId === 'bois_lame') {
    const planks = 6;
    const pw = size / planks;
    for (let i = 0; i < planks; i++) {
      const jitter = ((i * 23) % 18) - 9;
      cctx.fillStyle = rgbCss(r + jitter, g + jitter * 0.8, b + jitter * 0.6);
      cctx.fillRect(i * pw + 1, 0, pw - 2, size);
      bctx.fillStyle = 'rgb(190,190,190)';
      bctx.fillRect(i * pw + 1, 0, pw - 2, size);
      cctx.fillStyle = rgbCss(sr, sg, sb, 0.55);
      cctx.fillRect(i * pw, 0, 2, size);
      bctx.fillStyle = 'rgb(80,80,80)';
      bctx.fillRect(i * pw, 0, 2, size);
      // Wood grain streaks
      cctx.strokeStyle = rgbCss(r - 22, g - 18, b - 12, 0.32);
      cctx.lineWidth = 1;
      for (let s = 0; s < 5; s++) {
        cctx.beginPath();
        cctx.moveTo(i * pw + 5 + s * (pw / 6), 0);
        cctx.bezierCurveTo(i * pw + 9 + s * 4, size * 0.35, i * pw + 2 + s * 5, size * 0.68, i * pw + 6 + s * (pw / 6), size);
        cctx.stroke();
      }
    }
  } else if (presetId === 'tole_bac_acier') {
    const ribs = 8;
    const rw = size / ribs;
    for (let i = 0; i < ribs; i++) {
      const grad = cctx.createLinearGradient(i * rw, 0, (i + 1) * rw, 0);
      grad.addColorStop(0, rgbCss(r - 25, g - 25, b - 25));
      grad.addColorStop(0.35, rgbCss(r + 22, g + 22, b + 22));
      grad.addColorStop(0.65, rgbCss(r, g, b));
      grad.addColorStop(1, rgbCss(r - 30, g - 30, b - 30));
      cctx.fillStyle = grad;
      cctx.fillRect(i * rw, 0, rw, size);

      const bgrad = bctx.createLinearGradient(i * rw, 0, (i + 1) * rw, 0);
      bgrad.addColorStop(0, 'rgb(70,70,70)');
      bgrad.addColorStop(0.4, 'rgb(240,240,240)');
      bgrad.addColorStop(1, 'rgb(70,70,70)');
      bctx.fillStyle = bgrad;
      bctx.fillRect(i * rw, 0, rw, size);
    }
  } else if (presetId === 'tuiles_terre') {
    const cols = 6;
    const rows = 8;
    const cw = size / cols;
    const ch = size / rows;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const j = ((row * 13 + col * 7) % 14) - 7;
        cctx.fillStyle = rgbCss(r + j, g + j * 0.6, b + j * 0.4);
        cctx.beginPath();
        cctx.arc(col * cw + cw / 2, row * ch + ch * 0.6, cw * 0.52, Math.PI, 0, false);
        cctx.lineTo((col + 1) * cw, (row + 1) * ch);
        cctx.lineTo(col * cw, (row + 1) * ch);
        cctx.closePath();
        cctx.fill();
        cctx.strokeStyle = rgbCss(sr, sg, sb, 0.7);
        cctx.lineWidth = 1.5;
        cctx.stroke();

        bctx.fillStyle = 'rgb(210,210,210)';
        bctx.fillRect(col * cw + 2, row * ch + 2, cw - 4, ch - 4);
      }
    }
  } else {
    // Crisp high-speed grain / stipple (plaster, paint, concrete, grass, gravel)
    const density = presetId === 'peinture_lisse' ? 420 : 900;
    const deltaMax = presetId === 'peinture_lisse' ? 6 : presetId === 'gravier_cour' ? 35 : 18;
    for (let i = 0; i < density; i++) {
      const px = ((i * 73) % size);
      const py = ((i * 137 + Math.floor(i / 4) * 19) % size);
      const rad = presetId === 'gravier_cour' ? 2.5 : 1.5;
      const d = ((i % 2 === 0 ? 1 : -1) * ((i * 11) % deltaMax));
      cctx.fillStyle = rgbCss(r + d, g + d, b + d, 0.55);
      cctx.fillRect(px, py, rad, rad);
      const bv = Math.max(40, Math.min(240, 145 + d * 2));
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(px, py, rad, rad);
    }
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(rx * preset.repeatScale * 0.5, ry * preset.repeatScale * 0.5);
  map.anisotropy = anisotropy;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(rx * preset.repeatScale * 0.5, ry * preset.repeatScale * 0.5);
  bumpMap.anisotropy = anisotropy;
  bumpMap.needsUpdate = true;

  if (texturePairCache.size > 160) {
    const first = texturePairCache.keys().next().value;
    if (first) {
      const dead = texturePairCache.get(first);
      dead?.map.dispose();
      dead?.bumpMap.dispose();
      texturePairCache.delete(first);
    }
  }
  texturePairCache.set(cacheKey, { map, bumpMap });
  return {
    map,
    bumpMap,
    roughness: preset.roughness,
    metalness: preset.metalness,
    bumpScale: preset.bumpScale,
  };
}

// ============================================================================
// MULTI-PART COMPOSITE 3D ASSET BUILDER (3–12 parts, grounded at y = 0)
// ============================================================================

function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0, castShadow = true): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  return m;
}

function cyl(rt: number, rb: number, h: number, seg: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function buildCompositeAssetGroup(params: {
  catalogId: string;
  category: BtpAssetCategory;
  colorHex: string;
  highQuality: boolean;
}): THREE.Group {
  const group = new THREE.Group();
  const primaryMat = new THREE.MeshStandardMaterial({ color: params.colorHex || '#475569', roughness: 0.65, metalness: 0.05 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#7A502F', roughness: 0.58, metalness: 0.02 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.35, metalness: 0.8 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.16, metalness: 0.9 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#BAE6FD',
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.48,
  });
  const whiteCeramic = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.2, metalness: 0.04 });

  switch (params.catalogId) {
    case 'sofa_l': {
      const cushionMat = new THREE.MeshStandardMaterial({ color: params.colorHex || '#475569', roughness: 0.85 });
      group.add(box(2.4, 0.22, 0.85, cushionMat, 0, 0.22, -0.35)); // main base
      group.add(box(0.85, 0.22, 1.55, cushionMat, -0.78, 0.22, 0.0)); // chaise L
      group.add(box(2.4, 0.52, 0.18, cushionMat, 0, 0.55, -0.7)); // backrest
      group.add(box(0.18, 0.36, 0.85, cushionMat, 1.11, 0.44, -0.35)); // armrest right
      group.add(box(0.18, 0.36, 1.55, cushionMat, -1.11, 0.44, 0)); // armrest left
      // legs
      [[-1.08, -0.68], [1.08, -0.68], [-1.08, 0.68], [1.08, 0.02]].forEach(([lx, lz]) => {
        group.add(cyl(0.03, 0.02, 0.11, 8, darkMetal, lx, 0.055, lz));
      });
      break;
    }
    case 'bed_double': {
      const mattress = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.9 });
      const blanket = new THREE.MeshStandardMaterial({ color: params.colorHex || '#C9B39B', roughness: 0.88 });
      group.add(box(1.9, 0.22, 2.1, woodMat, 0, 0.2, 0)); // frame
      group.add(box(1.9, 0.95, 0.1, woodMat, 0, 0.48, -1.0)); // headboard
      group.add(box(1.76, 0.22, 1.92, mattress, 0, 0.4, 0.03)); // mattress
      group.add(box(1.78, 0.23, 1.15, blanket, 0, 0.41, 0.42)); // blanket
      group.add(box(0.65, 0.1, 0.4, whiteCeramic, -0.45, 0.55, -0.7)); // pillow 1
      group.add(box(0.65, 0.1, 0.4, whiteCeramic, 0.45, 0.55, -0.7)); // pillow 2
      break;
    }
    case 'desk_exec': {
      group.add(box(1.6, 0.06, 0.8, woodMat, 0, 0.74, 0));
      group.add(box(0.06, 0.72, 0.76, darkMetal, -0.74, 0.36, 0));
      group.add(box(0.42, 0.72, 0.76, primaryMat, 0.55, 0.36, 0));
      // monitor
      group.add(box(0.06, 0.18, 0.06, darkMetal, 0, 0.86, -0.22));
      group.add(box(0.75, 0.42, 0.04, darkMetal, 0, 1.06, -0.22));
      break;
    }
    case 'coffee_table': {
      group.add(box(1.1, 0.04, 0.65, woodMat, 0, 0.4, 0));
      group.add(box(1.0, 0.03, 0.55, glassMat, 0, 0.2, 0));
      [[-0.48, -0.26], [0.48, -0.26], [-0.48, 0.26], [0.48, 0.26]].forEach(([lx, lz]) => {
        group.add(box(0.05, 0.39, 0.05, darkMetal, lx, 0.195, lz));
      });
      break;
    }
    case 'tv_unit': {
      group.add(box(2.0, 0.42, 0.45, woodMat, 0, 0.21, 0));
      group.add(box(1.45, 0.82, 0.05, darkMetal, 0, 0.92, -0.08));
      group.add(box(0.18, 0.14, 0.18, darkMetal, 0, 0.49, -0.06));
      break;
    }
    case 'kitchen_counter':
    case 'kitchen_island': {
      const w = params.catalogId === 'kitchen_island' ? 2.0 : 2.4;
      const d = params.catalogId === 'kitchen_island' ? 0.95 : 0.65;
      group.add(box(w, 0.86, d - 0.04, primaryMat, 0, 0.43, 0));
      group.add(box(w + 0.04, 0.05, d + 0.02, whiteCeramic, 0, 0.89, 0));
      group.add(box(0.6, 0.02, 0.44, chromeMat, -0.45, 0.92, 0)); // sink basin
      group.add(cyl(0.02, 0.02, 0.26, 8, chromeMat, -0.45, 1.04, -0.18)); // tap
      group.add(box(0.6, 0.02, 0.45, darkMetal, 0.45, 0.92, 0)); // hob
      break;
    }
    case 'fridge_double': {
      const inox = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.26, metalness: 0.72 });
      group.add(box(0.45, 1.82, 0.7, inox, -0.23, 0.91, 0));
      group.add(box(0.45, 1.82, 0.7, inox, 0.23, 0.91, 0));
      group.add(box(0.03, 0.7, 0.04, chromeMat, -0.04, 1.05, 0.37));
      group.add(box(0.03, 0.7, 0.04, chromeMat, 0.04, 1.05, 0.37));
      break;
    }
    case 'dining_table': {
      group.add(box(1.75, 0.05, 1.0, woodMat, 0, 0.74, 0));
      [[-0.78, -0.42], [0.78, -0.42], [-0.78, 0.42], [0.78, 0.42]].forEach(([lx, lz]) => {
        group.add(box(0.06, 0.72, 0.06, darkMetal, lx, 0.36, lz));
      });
      // 4 chairs
      [[-0.45, -0.68, 0], [0.45, -0.68, 0], [-0.45, 0.68, Math.PI], [0.45, 0.68, Math.PI]].forEach(([cx, cz, rot]) => {
        const ch = new THREE.Group();
        ch.add(box(0.42, 0.05, 0.42, primaryMat, 0, 0.44, 0));
        ch.add(box(0.42, 0.45, 0.05, primaryMat, 0, 0.68, -0.18));
        ch.add(box(0.05, 0.44, 0.05, darkMetal, -0.18, 0.22, -0.18));
        ch.add(box(0.05, 0.44, 0.05, darkMetal, 0.18, 0.22, -0.18));
        ch.add(box(0.05, 0.44, 0.05, darkMetal, -0.18, 0.22, 0.18));
        ch.add(box(0.05, 0.44, 0.05, darkMetal, 0.18, 0.22, 0.18));
        ch.position.set(cx, 0, cz);
        ch.rotation.y = rot;
        group.add(ch);
      });
      break;
    }
    case 'shower_glass': {
      group.add(box(1.1, 0.06, 1.1, whiteCeramic, 0, 0.03, 0));
      group.add(box(0.03, 2.08, 1.08, glassMat, 0.53, 1.06, 0, false));
      group.add(box(1.08, 2.08, 0.03, glassMat, 0, 1.06, 0.53, false));
      group.add(cyl(0.02, 0.02, 1.4, 8, chromeMat, 0, 1.35, -0.45));
      group.add(cyl(0.14, 0.14, 0.03, 16, chromeMat, 0, 2.04, -0.32));
      break;
    }
    case 'wc_toilet': {
      group.add(cyl(0.16, 0.14, 0.38, 16, whiteCeramic, 0, 0.19, 0.05));
      group.add(cyl(0.21, 0.21, 0.05, 16, whiteCeramic, 0, 0.4, 0.08));
      group.add(box(0.42, 0.42, 0.18, whiteCeramic, 0, 0.58, -0.22));
      break;
    }
    case 'vanity_sink': {
      group.add(box(0.9, 0.78, 0.48, woodMat, 0, 0.39, 0));
      group.add(box(0.92, 0.05, 0.5, whiteCeramic, 0, 0.8, 0));
      group.add(box(0.84, 0.9, 0.03, chromeMat, 0, 1.4, -0.22));
      break;
    }
    case 'bathtub': {
      group.add(box(1.75, 0.56, 0.82, whiteCeramic, 0, 0.28, 0));
      group.add(box(1.52, 0.04, 0.62, new THREE.MeshStandardMaterial({ color: '#7DD3FC', roughness: 0.15 }), 0, 0.55, 0));
      group.add(cyl(0.03, 0.03, 0.25, 10, chromeMat, -0.78, 0.68, 0));
      break;
    }
    case 'palm_tree':
    case 'garden_tree': {
      const trunk = new THREE.MeshStandardMaterial({ color: '#6E4B32', roughness: 0.9 });
      const leaf = new THREE.MeshStandardMaterial({ color: params.colorHex || '#2E7D32', roughness: 0.78 });
      if (params.catalogId === 'palm_tree') {
        group.add(cyl(0.12, 0.2, 3.6, 10, trunk, 0, 1.8, 0));
        for (let i = 0; i < 7; i++) {
          const frond = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.32), leaf);
          frond.position.set(Math.cos((i * Math.PI * 2) / 7) * 0.7, 3.55, Math.sin((i * Math.PI * 2) / 7) * 0.7);
          frond.rotation.y = -(i * Math.PI * 2) / 7;
          frond.rotation.z = -0.28;
          frond.castShadow = true;
          group.add(frond);
        }
      } else {
        group.add(cyl(0.14, 0.22, 1.9, 10, trunk, 0, 0.95, 0));
        const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 1), leaf);
        canopy.position.set(0, 2.7, 0);
        canopy.castShadow = true;
        group.add(canopy);
      }
      break;
    }
    case 'pool_deck': {
      const deckMat = new THREE.MeshStandardMaterial({ color: '#E2D9CC', roughness: 0.75 });
      const waterMat = new THREE.MeshStandardMaterial({
        color: '#0EA5E9',
        roughness: 0.08,
        metalness: 0.15,
        transparent: true,
        opacity: params.highQuality ? 0.82 : 0.88,
      });
      group.add(box(6.2, 0.14, 3.7, deckMat, 0, 0.07, 0));
      group.add(box(5.4, 0.16, 2.9, waterMat, 0, 0.085, 0, false));
      // chrome ladder
      group.add(cyl(0.025, 0.025, 0.75, 8, chromeMat, -2.55, 0.4, -0.5));
      group.add(cyl(0.025, 0.025, 0.75, 8, chromeMat, -2.55, 0.4, -0.1));
      break;
    }
    case 'car_suv': {
      const bodyMat = new THREE.MeshStandardMaterial({ color: params.colorHex || '#334155', roughness: 0.24, metalness: 0.65 });
      const tireMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 });
      group.add(box(1.85, 0.62, 4.3, bodyMat, 0, 0.56, 0));
      group.add(box(1.62, 0.55, 2.25, glassMat, 0, 1.12, -0.15));
      group.add(box(1.56, 0.06, 2.15, bodyMat, 0, 1.4, -0.15));
      [[-0.86, -1.35], [0.86, -1.35], [-0.86, 1.35], [0.86, 1.35]].forEach(([wx, wz]) => {
        const wheel = cyl(0.36, 0.36, 0.24, 16, tireMat, wx, 0.36, wz);
        wheel.rotation.z = Math.PI / 2;
        group.add(wheel);
      });
      break;
    }
    case 'moto_sport': {
      const bodyMat = new THREE.MeshStandardMaterial({ color: params.colorHex || '#DC2626', roughness: 0.25, metalness: 0.6 });
      const tireMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 });
      group.add(box(0.36, 0.42, 1.35, bodyMat, 0, 0.65, 0));
      group.add(box(0.75, 0.05, 0.05, chromeMat, 0, 0.96, 0.48));
      const fw = cyl(0.3, 0.3, 0.14, 14, tireMat, 0, 0.3, 0.72);
      fw.rotation.z = Math.PI / 2;
      const rw = cyl(0.3, 0.3, 0.16, 14, tireMat, 0, 0.3, -0.72);
      rw.rotation.z = Math.PI / 2;
      group.add(fw, rw);
      break;
    }
    case 'portal_pillar': {
      const pillarMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.75 });
      group.add(box(0.45, 2.2, 0.45, pillarMat, -2.0, 1.1, 0));
      group.add(box(0.45, 2.2, 0.45, pillarMat, 2.0, 1.1, 0));
      group.add(box(3.55, 1.85, 0.08, primaryMat, 0, 0.95, 0));
      break;
    }
    case 'patio_lounger': {
      const canvas = new THREE.MeshStandardMaterial({ color: params.colorHex || '#F59E0B', roughness: 0.8, side: THREE.DoubleSide });
      group.add(box(0.75, 0.25, 1.9, woodMat, -0.45, 0.25, 0));
      group.add(cyl(0.03, 0.03, 2.3, 8, chromeMat, 0.5, 1.15, 0));
      const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.45, 8), canvas);
      canopy.position.set(0.5, 2.2, 0);
      canopy.castShadow = true;
      group.add(canopy);
      break;
    }
    default: {
      // Clean multi-part cabinet/furniture fallback
      group.add(box(1.1, 0.78, 0.55, primaryMat, 0, 0.42, 0));
      group.add(box(1.14, 0.05, 0.58, woodMat, 0, 0.83, 0));
      group.add(cyl(0.03, 0.03, 0.06, 8, darkMetal, -0.45, 0.03, -0.2));
      group.add(cyl(0.03, 0.03, 0.06, 8, darkMetal, 0.45, 0.03, 0.2));
      break;
    }
  }
  return group;
}

export function buildRoofMeshGroup(
  roof: BtpRoofElement,
  baseElevationM: number,
  anisotropy: number,
): THREE.Group {
  const grp = new THREE.Group();
  const presetId: BtpTexturePresetId =
    roof.covering === 'tuiles_terre'
      ? 'tuiles_terre'
      : roof.covering === 'tole_bac_acier'
      ? 'tole_bac_acier'
      : roof.covering === 'bois_pergola'
      ? 'bois_lame'
      : 'beton_cire';

  const maps = getProceduralMaterialMaps(presetId, roof.colorHex, roof.widthM / 2, roof.depthM / 2, anisotropy);
  const roofMat = new THREE.MeshStandardMaterial({
    map: maps.map,
    bumpMap: maps.bumpMap,
    bumpScale: maps.bumpScale,
    roughness: maps.roughness,
    metalness: maps.metalness,
    side: THREE.DoubleSide,
  });

  const w = roof.widthM + roof.overhangM * 2;
  const d = roof.depthM + roof.overhangM * 2;

  if (roof.style === 'flat_dalle') {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, d), roofMat);
    slab.position.set(roof.x, baseElevationM + 0.1, roof.z);
    slab.castShadow = true;
    slab.receiveShadow = true;
    grp.add(slab);
    // Acroterion parapet rim
    const rimMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.7 });
    const hRim = 0.45;
    grp.add(box(w, hRim, 0.16, rimMat, roof.x, baseElevationM + 0.35, roof.z - d / 2 + 0.08));
    grp.add(box(w, hRim, 0.16, rimMat, roof.x, baseElevationM + 0.35, roof.z + d / 2 - 0.08));
    grp.add(box(0.16, hRim, d, rimMat, roof.x - w / 2 + 0.08, baseElevationM + 0.35, roof.z));
    grp.add(box(0.16, hRim, d, rimMat, roof.x + w / 2 - 0.08, baseElevationM + 0.35, roof.z));
  } else if (roof.style === 'pergola') {
    const beams = Math.max(4, Math.floor(w / 0.55));
    for (let i = 0; i <= beams; i++) {
      const bx = roof.x - w / 2 + (i / beams) * w;
      grp.add(box(0.08, 0.16, d, roofMat, bx, baseElevationM + 0.08, roof.z));
    }
    grp.add(box(w, 0.18, 0.12, roofMat, roof.x, baseElevationM + 0.08, roof.z - d / 2));
    grp.add(box(w, 0.18, 0.12, roofMat, roof.x, baseElevationM + 0.08, roof.z + d / 2));
  } else if (roof.style === 'four_slope') {
    const h = Math.max(0.7, (Math.min(w, d) / 2) * Math.tan((Math.min(42, roof.pitchDeg) * Math.PI) / 180));
    const pyramid = new THREE.ConeGeometry(Math.SQRT1_2 * Math.max(w, d), h, 4);
    pyramid.rotateY(Math.PI / 4);
    const mesh = new THREE.Mesh(pyramid, roofMat);
    mesh.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
    mesh.position.set(roof.x, baseElevationM + h / 2, roof.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    grp.add(mesh);
  } else if (roof.style === 'two_slope') {
    const h = Math.max(0.7, (d / 2) * Math.tan((Math.min(42, roof.pitchDeg) * Math.PI) / 180));
    const shape = new THREE.Shape();
    shape.moveTo(-d / 2, 0);
    shape.lineTo(0, h);
    shape.lineTo(d / 2, 0);
    shape.closePath();
    const geom = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
    geom.rotateY(Math.PI / 2);
    geom.translate(-w / 2, 0, 0);
    const mesh = new THREE.Mesh(geom, roofMat);
    mesh.position.set(roof.x, baseElevationM, roof.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    grp.add(mesh);
  } else {
    // one_slope
    const h = Math.max(0.6, d * Math.tan((Math.min(35, roof.pitchDeg) * Math.PI) / 180));
    const shape = new THREE.Shape();
    shape.moveTo(-d / 2, 0);
    shape.lineTo(-d / 2, h);
    shape.lineTo(d / 2, 0);
    shape.closePath();
    const geom = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
    geom.rotateY(Math.PI / 2);
    geom.translate(-w / 2, 0, 0);
    const mesh = new THREE.Mesh(geom, roofMat);
    mesh.position.set(roof.x, baseElevationM, roof.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    grp.add(mesh);
  }

  return grp;
}

export function buildStairGroup(stair: BtpStairElement, baseY: number, floorHeight: number): THREE.Group {
  const grp = new THREE.Group();
  const matColor = stair.material === 'bois' ? '#9E6E3E' : stair.material === 'metal' ? '#334155' : '#CBD5E1';
  const mat = new THREE.MeshStandardMaterial({
    color: matColor,
    roughness: stair.material === 'metal' ? 0.35 : 0.72,
    metalness: stair.material === 'metal' ? 0.65 : 0.05,
  });
  const steps = Math.max(8, Math.round(floorHeight / 0.19));
  const stepH = floorHeight / steps;

  if (stair.style === 'spiral') {
    const r = Math.max(0.7, stair.widthM * 0.9);
    grp.add(cyl(0.08, 0.08, floorHeight, 12, mat, 0, floorHeight / 2, 0));
    for (let i = 0; i < steps; i++) {
      const ang = (i / steps) * Math.PI * 1.75;
      const tread = box(r, stepH * 0.6, 0.28, mat, Math.cos(ang) * (r * 0.5), (i + 0.5) * stepH, Math.sin(ang) * (r * 0.5));
      tread.rotation.y = -ang;
      grp.add(tread);
    }
  } else {
    const stepD = stair.runM / steps;
    for (let i = 0; i < steps; i++) {
      const tread = box(stair.widthM, stepH, stepD * 1.05, mat, 0, (i + 0.5) * stepH, -stair.runM / 2 + (i + 0.5) * stepD);
      grp.add(tread);
    }
  }

  grp.position.set(stair.x, baseY, stair.z);
  grp.rotation.y = (stair.rotationDeg * Math.PI) / 180;
  return grp;
}

export function buildLightFixtureGroup(light: BtpLightElement, baseY: number, enableRealLight: boolean): THREE.Group {
  const grp = new THREE.Group();
  const housingMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.3, metalness: 0.75 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: light.colorHex || '#FFE4B5',
    emissive: new THREE.Color(light.enabled ? (light.colorHex || '#FFE4B5') : '#111827'),
    emissiveIntensity: light.enabled ? 2.2 : 0.1,
    roughness: 0.2,
  });

  if (light.kind === 'lampadaire') {
    grp.add(cyl(0.05, 0.08, 2.8, 10, housingMat, 0, 1.4, 0));
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), bulbMat);
    head.position.set(0, 2.85, 0);
    grp.add(head);
    grp.position.set(light.x, baseY, light.z);
  } else if (light.kind === 'lustre') {
    grp.add(cyl(0.02, 0.02, 0.35, 8, housingMat, 0, 0.18, 0));
    grp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.18, 16), bulbMat));
    grp.position.set(light.x, baseY + light.y, light.z);
  } else {
    grp.add(cyl(0.12, 0.12, 0.04, 14, housingMat, 0, 0, 0));
    grp.add(cyl(0.09, 0.09, 0.05, 14, bulbMat, 0, -0.01, 0));
    grp.position.set(light.x, baseY + light.y, light.z);
  }

  if (enableRealLight && light.enabled) {
    const pt = new THREE.PointLight(light.colorHex || '#FFE4B5', light.intensity * 1.6, 12, 1.6);
    pt.position.set(0, light.kind === 'lampadaire' ? 2.7 : -0.15, 0);
    grp.add(pt);
  }

  return grp;
}
