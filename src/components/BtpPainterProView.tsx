import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Globe2,
  Loader2,
  PaintBucket,
  Paintbrush,
  Ruler,
  Send,
  Sparkles,
  Sun,
  Upload,
  Wrench,
} from 'lucide-react';
import {
  BTP_TEXTURE_PRESETS,
  calculatePainterProBom,
  type BtpBuildingProject,
  type BtpPlacedAsset,
  type BtpTexturePresetId,
  type PainterProProjectState,
  type PainterWallSegment,
} from '../shared/btp3dCatalog';
import {
  BTP_PAINT_SWATCHES,
  buildBtpCalepinageSvg,
  calculateBtpTakeoff,
} from '../shared/verticalStudios';
import { BtpScene3DViewport } from './BtpScene3DViewport';
import { UniversalStudio3DViewport } from './UniversalStudio3DViewport';
import { uploadStudioAssetToR2 } from '../lib/studioAssets';

const PAINTER_PREVIEW_FURNITURE: BtpPlacedAsset[] = [
  { id: 'pa-sofa', levelIndex: 0, catalogId: 'sofa_l', category: 'salon', label: 'Canapé', x: -0.4, y: 0, z: 0.2, rotationDeg: 90, scale: 0.92, colorHex: '#334155' },
  { id: 'pa-tbl', levelIndex: 0, catalogId: 'coffee_table', category: 'salon', label: 'Table Basse', x: 0.6, y: 0, z: 0.2, rotationDeg: 0, scale: 0.92, colorHex: '#8C5E35' },
];

export interface BtpPainterProViewProps {
  organizationId?: string;
  project: BtpBuildingProject;
  onChangeProject: (next: BtpBuildingProject) => void;
  hdCostCredits: number;
  hdUnlocked: boolean;
  onRequestUnlockHd: () => Promise<boolean>;
  painterAiCostCredits: number;
  aiBusy: boolean;
  aiError: string | null;
  aiImageResult?: string | null;
  onRunPainterPhotoAi: (prompt: string, imageDataUrl: string | null, accentHex: string) => Promise<void>;
  onLookupCountryPrices: () => Promise<void>;
  lookupBusy: boolean;
  onCopy: (key: string, text: string) => void;
  copiedKey: string | null;
  onShareToChat?: (text: string) => void;
}

export const BtpPainterProView: React.FC<BtpPainterProViewProps> = ({
  organizationId,
  project,
  onChangeProject,
  hdCostCredits,
  hdUnlocked,
  onRequestUnlockHd,
  painterAiCostCredits,
  aiBusy,
  aiError,
  aiImageResult,
  onRunPainterPhotoAi,
  onLookupCountryPrices,
  lookupBusy,
  onCopy,
  copiedKey,
  onShareToChat,
}) => {
  const painter = project.painterState;
  const [selectedHex, setSelectedHex] = useState<string>(BTP_PAINT_SWATCHES[3].hex);
  const [selectedFinish, setSelectedFinish] = useState<PainterWallSegment['finish']>('velours');
  const [selectedTexture, setSelectedTexture] = useState<BtpTexturePresetId>('peinture_lisse');
  const [ultra3D, setUltra3D] = useState(false);
  const [clickPaint3D, setClickPaint3D] = useState(true);
  const [roomLightKelvin, setRoomLightKelvin] = useState<'daylight' | 'warm'>('daylight');
  const [viewMode, setViewMode] = useState<'room3d' | 'tiling3d' | 'photo'>('room3d');
  const [photoUploading, setPhotoUploading] = useState(false);
  const [aiNotes, setAiNotes] = useState('');
  const photoCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const wallPhotoUrl = painter.wallPhotoUrl || null;
  const photoOpacity = typeof painter.photoOpacity === 'number' ? painter.photoOpacity : 0.62;
  const tilingCfg = painter.tilingConfig || {
    layout: 'straight' as const,
    sizePreset: '60x60' as const,
    tileHex: '#CBD5E1',
    groutHex: '#475569',
    wastePercent: 10,
    cartonPriceXof: 14500,
    laborPerM2Xof: 2500,
  };
  const tileLayout = tilingCfg.layout;
  const tileSizePreset = tilingCfg.sizePreset;
  const tileHex = tilingCfg.tileHex;
  const groutHex = tilingCfg.groutHex;
  const tileWastePercent = tilingCfg.wastePercent;
  const tileCartonPriceXof = tilingCfg.cartonPriceXof;
  const tileLaborPerM2Xof = tilingCfg.laborPerM2Xof;

  const updatePainter = (patch: Partial<PainterProProjectState>) => {
    onChangeProject({
      ...project,
      painterState: { ...painter, ...patch },
    });
  };

  const updateTiling = (patch: Partial<NonNullable<PainterProProjectState['tilingConfig']>>) => {
    updatePainter({
      tilingConfig: { ...tilingCfg, ...patch },
    });
  };

  const [tileWcm, tileHcm] = useMemo(() => {
    const [w, h] = tileSizePreset.split('x').map(Number);
    return [w || 60, h || 60];
  }, [tileSizePreset]);

  const tilingTakeoff = useMemo(
    () =>
      calculateBtpTakeoff({
        workType: 'carrelage',
        lengthM: painter.roomLengthM || 5,
        widthOrHeightM: painter.roomWidthM || 4,
        wallCount: 1,
        openingsAreaM2: 0,
        coats: 1,
        wastePercent: tileWastePercent,
        tileWidthCm: tileWcm,
        tileHeightCm: tileHcm,
        coverageM2PerL: 10,
        unitMaterialPriceXof: tileCartonPriceXof,
        laborPricePerM2Xof: tileLaborPerM2Xof,
      }),
    [painter.roomLengthM, painter.roomWidthM, tileWastePercent, tileWcm, tileHcm, tileCartonPriceXof, tileLaborPerM2Xof],
  );

  const updateWall = (wallId: string, patch: Partial<PainterWallSegment>) => {
    updatePainter({
      walls: painter.walls.map((w) => (w.id === wallId ? { ...w, ...patch } : w)),
    });
  };

  const bom = useMemo(
    () => calculatePainterProBom(painter, project.marketPrices),
    [painter, project.marketPrices],
  );

  // Convert PainterProProjectState into a live interactive 3D BIM Room Preview
  const roomPreviewProject: BtpBuildingProject = useMemo(() => {
    const L = Math.max(2, painter.roomLengthM || 5);
    const W = Math.max(2, painter.roomWidthM || 4);
    const H = Math.max(2.2, painter.ceilingHeightM || 3);
    const [wN, wE, wS, wO] = painter.walls;
    const toFinish = (f?: PainterWallSegment['finish']) =>
      f === 'satin' || f === 'laque' ? 'satin' : f === 'velours' ? 'velours' : 'mat';

    return {
      ...project,
      name: `${project.name} · Pièce Peintre 3D`,
      plotWidthM: Math.max(10, L + 4),
      plotDepthM: Math.max(10, W + 4),
      sunHour: roomLightKelvin === 'daylight' ? 12 : 18,
      showRoofs: false,
      levels: [
        {
          index: 0,
          name: 'Pièce Peinture',
          ceilingHeightM: H,
          slabThicknessM: 0.15,
          floorTextureId: 'parquet_chene',
          floorColorHex: '#C89D6C',
        },
      ],
      rooms: [
        {
          id: 'p-room-floor',
          levelIndex: 0,
          label: 'Sol Pièce',
          zoneType: 'salon',
          x: 0,
          z: 0,
          widthM: L,
          depthM: W,
          floorTextureId: 'parquet_chene',
          floorColorHex: '#C89D6C',
        },
      ],
      walls: [
        {
          id: wN?.id || 'pw-nord',
          levelIndex: 0,
          x1: -L / 2,
          z1: -W / 2,
          x2: L / 2,
          z2: -W / 2,
          thicknessM: 0.16,
          heightM: wN?.heightM || H,
          wallType: 'agglos_15',
          textureId: selectedTexture,
          paintHex: wN?.colorHex || '#F3EFE6',
          finish: toFinish(wN?.finish),
        },
        {
          id: wE?.id || 'pw-est',
          levelIndex: 0,
          x1: L / 2,
          z1: -W / 2,
          x2: L / 2,
          z2: W / 2,
          thicknessM: 0.16,
          heightM: wE?.heightM || H,
          wallType: 'agglos_15',
          textureId: selectedTexture,
          paintHex: wE?.colorHex || '#B45D3A',
          finish: toFinish(wE?.finish),
        },
        {
          id: wS?.id || 'pw-sud',
          levelIndex: 0,
          x1: L / 2,
          z1: W / 2,
          x2: -L / 2,
          z2: W / 2,
          thicknessM: 0.16,
          heightM: wS?.heightM || H,
          wallType: 'agglos_15',
          textureId: selectedTexture,
          paintHex: wS?.colorHex || '#F3EFE6',
          finish: toFinish(wS?.finish),
        },
        {
          id: wO?.id || 'pw-ouest',
          levelIndex: 0,
          x1: -L / 2,
          z1: W / 2,
          x2: -L / 2,
          z2: -W / 2,
          thicknessM: 0.16,
          heightM: wO?.heightM || H,
          wallType: 'agglos_15',
          textureId: selectedTexture,
          paintHex: wO?.colorHex || '#F3EFE6',
          finish: toFinish(wO?.finish),
        },
      ],
      openings: [
        {
          id: 'p-op-win',
          wallId: wN?.id || 'pw-nord',
          levelIndex: 0,
          kind: 'window_standard',
          offsetRatio: 0.5,
          widthM: 1.5,
          heightM: 1.3,
          sillHeightM: 0.9,
          frameColorHex: '#334155',
        },
        {
          id: 'p-op-door',
          wallId: wS?.id || 'pw-sud',
          levelIndex: 0,
          kind: 'door_single',
          offsetRatio: 0.72,
          widthM: 0.95,
          heightM: 2.1,
          sillHeightM: 0,
          frameColorHex: '#7A502F',
        },
      ],
      columns: [],
      roofs: [],
      stairs: [],
      pipes: [],
      assets: PAINTER_PREVIEW_FURNITURE,
      lights: [
        {
          id: 'p-light-center',
          levelIndex: 0,
          kind: 'lustre',
          x: 0,
          y: H - 0.15,
          z: 0,
          colorHex: roomLightKelvin === 'daylight' ? '#F8FAFC' : '#FDE68A',
          intensity: 2.2,
          kelvin: roomLightKelvin === 'daylight' ? 5600 : 3000,
          enabled: true,
        },
      ],
      dimensions: [],
    };
  }, [
    project.name,
    painter.roomLengthM,
    painter.roomWidthM,
    painter.ceilingHeightM,
    painter.walls,
    selectedTexture,
    roomLightKelvin,
  ]);

  // Paint photo canvas preview when Photo Overlay Mode is active
  useEffect(() => {
    if (viewMode !== 'photo') return;
    const canvas = photoCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = 720;
    const H = 440;
    canvas.width = W;
    canvas.height = H;

    const paintTint = () => {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = photoOpacity;
      ctx.fillStyle = selectedHex;
      ctx.fillRect(W * 0.08, H * 0.1, W * 0.84, H * 0.68);
      ctx.restore();
    };

    if (!wallPhotoUrl) {
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(W * 0.08, H * 0.1, W * 0.84, H * 0.68);
      paintTint();
      ctx.fillStyle = '#334155';
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Importez la photo réelle de la pièce ou façade pour tester la teinte', W / 2, H - 30);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      ctx.clearRect(0, 0, W, H);
      const scale = Math.min(W / img.width, H / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
      paintTint();
    };
    img.src = wallPhotoUrl;
  }, [viewMode, wallPhotoUrl, selectedHex, photoOpacity]);

  const handleApplyToAllWalls = () => {
    updatePainter({
      walls: painter.walls.map((w) => ({ ...w, colorHex: selectedHex, finish: selectedFinish })),
    });
  };

  const handleToggleUltra3D = async () => {
    if (!ultra3D && hdCostCredits > 0 && !hdUnlocked) {
      const ok = await onRequestUnlockHd();
      if (!ok) return;
    }
    setUltra3D((v) => !v);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoUploading(true);
    try {
      if (organizationId) {
        const uploaded = await uploadStudioAssetToR2(organizationId, file, file.name);
        updatePainter({ wallPhotoUrl: uploaded.assetUrl });
        return;
      }
    } catch {
      // Fallback below if R2 upload fails
    } finally {
      setPhotoUploading(false);
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') updatePainter({ wallPhotoUrl: reader.result });
    };
    reader.readAsDataURL(file);
  };

  const whatsappPainterPitch = `Bonjour${project.clientName ? ` ${project.clientName}` : ''},\nVoici l’étude Peinture 3D pour *${project.name}* (${project.city}, ${project.country}) :\n• Surface nette à peindre : *${bom.totalPaintableM2} m²* (${bom.netWallM2} m² murs + ${bom.ceilingM2} m² plafond)\n• Conditionnement conseillé : *${bom.cansBreakdown.pots20L} pot(s) 20L, ${bom.cansBreakdown.pots15L} pot(s) 15L, ${bom.cansBreakdown.pots5L} pot(s) 5L* (${bom.cansBreakdown.totalCanLiters} L)\n• Sous-couche : ${bom.primerLiters} L · Enduit : ${bom.puttyKg} kg\n• Coût matériaux estimé : ${bom.materialCostXof.toLocaleString('fr-FR')} FCFA\n• Main-d’œuvre (${bom.estimatedDays} j estimés) : ${bom.laborCostXof.toLocaleString('fr-FR')} FCFA\n• *Total Devis : ${bom.totalQuoteXof.toLocaleString('fr-FR')} FCFA*`;

  return (
    <div className="space-y-4">
      {/* Top Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
            <PaintBucket className="w-4 h-4 text-amber-500" />
            Arsenal Peintre 3D Pro
          </span>
          <span className="text-[11px] text-slate-500">
            Cliquez directement sur un mur en 3D pour appliquer la couleur &amp; finition sélectionnées
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setViewMode('room3d')}
            className={`px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
              viewMode === 'room3d' ? 'bg-slate-900 dark:bg-sky-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
            }`}
          >
            Pièce 3D Interactive
          </button>
          <button
            type="button"
            onClick={() => setViewMode('tiling3d')}
            className={`px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
              viewMode === 'tiling3d' ? 'bg-slate-900 dark:bg-sky-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
            }`}
          >
            Calepinage Carrelage 3D
          </button>
          <button
            type="button"
            onClick={() => setViewMode('photo')}
            className={`px-2.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer ${
              viewMode === 'photo' ? 'bg-slate-900 dark:bg-sky-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            Simulation Photo + IA
          </button>
          <button
            type="button"
            onClick={() => setRoomLightKelvin((k) => (k === 'daylight' ? 'warm' : 'daylight'))}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Sun className="w-3.5 h-3.5 text-amber-500" />
            {roomLightKelvin === 'daylight' ? 'Lumière Jour 5600K' : 'Soir Chaud 3000K'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Palette & Dimensions */}
        <div className="lg:col-span-5 space-y-3">
          {/* Palette & Tool Selector */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 dark:text-slate-100">1. Couleur, Finition &amp; Outil d’application</span>
              <input
                type="color"
                value={selectedHex}
                onChange={(e) => setSelectedHex(e.target.value)}
                title="Sélecteur couleur libre"
                className="w-8 h-6 rounded cursor-pointer border border-slate-300"
              />
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {BTP_PAINT_SWATCHES.map((sw) => (
                <button
                  key={sw.id}
                  type="button"
                  onClick={() => {
                    setSelectedHex(sw.hex);
                    setSelectedFinish(sw.finish);
                  }}
                  title={`${sw.label} (${sw.finish})`}
                  className={`h-8 rounded-lg border-2 cursor-pointer transition-transform ${
                    selectedHex.toUpperCase() === sw.hex.toUpperCase()
                      ? 'border-slate-950 dark:border-amber-400 scale-105'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                  style={{ backgroundColor: sw.hex }}
                />
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-500">Finition</span>
                <select
                  value={selectedFinish}
                  onChange={(e) => setSelectedFinish(e.target.value as PainterWallSegment['finish'])}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="mat">Mat profond (plafonds/murs)</option>
                  <option value="velours">Velours lessivable</option>
                  <option value="satin">Satiné résistant</option>
                  <option value="laque">Laque brillante</option>
                  <option value="enduit">Enduit décoratif / Stucco</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[11px] text-slate-500">Texture 3D</span>
                <select
                  value={selectedTexture}
                  onChange={(e) => setSelectedTexture(e.target.value as BtpTexturePresetId)}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {BTP_TEXTURE_PRESETS.filter((t) => t.category === 'mur').map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[11px] text-slate-500">Outil d’application</span>
                <select
                  value={painter.applicationTool}
                  onChange={(e) => updatePainter({ applicationTool: e.target.value as PainterProProjectState['applicationTool'] })}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="rouleau_antigoutte">Rouleau microfibre 180mm</option>
                  <option value="pistolet_airless">Pistolet Airless Haute Pression</option>
                  <option value="brosse_effet">Brosse décorative / Taloche</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[11px] text-slate-500">Rendement (m²/L)</span>
                <input
                  type="number"
                  min={4}
                  max={18}
                  step="0.5"
                  value={painter.coverageM2PerL}
                  onChange={(e) => updatePainter({ coverageM2PerL: Number(e.target.value) })}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={handleApplyToAllWalls}
              className="w-full py-1.5 rounded-lg bg-slate-900 dark:bg-sky-700 text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Paintbrush className="w-3.5 h-3.5" />
              Peindre les 4 murs avec cette teinte
            </button>
          </div>

          {/* Wall-by-Wall Dimensions */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                <Ruler className="w-3.5 h-3.5 text-sky-600" />
                2. Dimensions Pièce &amp; Murs
              </span>
              <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={painter.paintCeiling}
                  onChange={(e) => updatePainter({ paintCeiling: e.target.checked })}
                />
                Inclure Plafond
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-0.5">
                <span className="text-[10px] text-slate-500">Longueur L (m)</span>
                <input
                  type="number"
                  step="0.1"
                  min={1.5}
                  value={painter.roomLengthM}
                  onChange={(e) => updatePainter({ roomLengthM: Number(e.target.value) })}
                  className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-slate-500">Largeur l (m)</span>
                <input
                  type="number"
                  step="0.1"
                  min={1.5}
                  value={painter.roomWidthM}
                  onChange={(e) => updatePainter({ roomWidthM: Number(e.target.value) })}
                  className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-slate-500">Hauteur H (m)</span>
                <input
                  type="number"
                  step="0.1"
                  min={2}
                  value={painter.ceilingHeightM}
                  onChange={(e) => updatePainter({ ceilingHeightM: Number(e.target.value) })}
                  className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </label>
            </div>

            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {painter.walls.map((w) => (
                <div key={w.id} className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateWall(w.id, { colorHex: selectedHex, finish: selectedFinish })}
                        title="Appliquer la couleur active à ce mur"
                        className="w-5 h-5 rounded border border-slate-400 cursor-pointer shrink-0"
                        style={{ backgroundColor: w.colorHex }}
                      />
                      <span className="font-semibold text-[11px]">{w.label}</span>
                    </div>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {Math.max(0.2, w.lengthM * w.heightM - w.openingsM2).toFixed(1)} m² net
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 text-[10.5px]">
                    <label>
                      L(m)
                      <input
                        type="number"
                        step="0.1"
                        value={w.lengthM}
                        onChange={(e) => updateWall(w.id, { lengthM: Number(e.target.value) })}
                        className="w-full px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                      />
                    </label>
                    <label>
                      H(m)
                      <input
                        type="number"
                        step="0.1"
                        value={w.heightM}
                        onChange={(e) => updateWall(w.id, { heightM: Number(e.target.value) })}
                        className="w-full px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                      />
                    </label>
                    <label>
                      Ouv.(m²)
                      <input
                        type="number"
                        step="0.2"
                        value={w.openingsM2}
                        onChange={(e) => updateWall(w.id, { openingsM2: Number(e.target.value) })}
                        className="w-full px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                      />
                    </label>
                    <label>
                      Couches
                      <input
                        type="number"
                        min={1}
                        max={4}
                        value={w.coats}
                        onChange={(e) => updateWall(w.id, { coats: Number(e.target.value) })}
                        className="w-full px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                      />
                    </label>
                  </div>
                  <div className="flex items-center gap-3 text-[10px] text-slate-500">
                    <label className="inline-flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={w.includePrimer}
                        onChange={(e) => updateWall(w.id, { includePrimer: e.target.checked })}
                      />
                      Sous-couche
                    </label>
                    <label className="inline-flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={w.includePutty}
                        onChange={(e) => updateWall(w.id, { includePutty: e.target.checked })}
                      />
                      Ratissage Enduit
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right 3D Interactive Room Viewport / Photo Mode + Exact Cans & Tools BOM */}
        <div className="lg:col-span-7 space-y-3">
          {viewMode === 'room3d' && (
            <BtpScene3DViewport
              project={roomPreviewProject}
              ultraRealisticEnabled={ultra3D}
              hdCostCredits={hdCostCredits}
              hdUnlocked={hdUnlocked}
              onToggleUltraRealistic={() => void handleToggleUltra3D()}
              clickPaintMode={clickPaint3D}
              onToggleClickPaintMode={() => setClickPaint3D((v) => !v)}
              onClickWallIn3D={(wallId) => {
                if (clickPaint3D) {
                  updateWall(wallId, { colorHex: selectedHex, finish: selectedFinish });
                }
              }}
              heightClass="h-[390px]"
            />
          )}

          {viewMode === 'tiling3d' && (
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs">
              <UniversalStudio3DViewport
                config={{
                  kind: 'btp_tile_wall',
                  primaryHex: tileHex,
                  secondaryHex: selectedHex,
                  accentHex: '#64748b',
                  groutHex,
                  variant: tileLayout,
                  tileCols: Math.max(2, Math.round(((painter.roomLengthM || 5) * 100) / Math.max(20, tileWcm) / 2)),
                  tileRows: Math.max(2, Math.round(((painter.ceilingHeightM || 3) * 100) / Math.max(20, tileHcm) / 2)),
                  widthScale: Math.max(0.7, Math.min(1.5, (painter.roomLengthM || 5) / 5)),
                  heightScale: Math.max(0.7, Math.min(1.4, (painter.ceilingHeightM || 3) / 3)),
                  depthScale: Math.max(0.7, Math.min(1.5, (painter.roomWidthM || 4) / 4)),
                }}
                title={`Calepinage 3D · ${tileSizePreset} cm (${tileLayout})`}
                subtitle={`${tilingTakeoff.primaryQty} — ${tilingTakeoff.totalQuoteXof.toLocaleString('fr-FR')} FCFA`}
                heightClassName="h-[320px]"
              />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <label className="space-y-1">
                  <span className="text-[10.5px] text-slate-500">Type de pose</span>
                  <select value={tileLayout} onChange={(e) => updateTiling({ layout: e.target.value as typeof tileLayout })} className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="straight">Pose droite</option>
                    <option value="diagonal">Pose diagonale (45°)</option>
                    <option value="herringbone">Chevrons / Bâtons rompus</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10.5px] text-slate-500">Format carreaux</span>
                  <select value={tileSizePreset} onChange={(e) => updateTiling({ sizePreset: e.target.value as typeof tileSizePreset })} className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="30x30">30 × 30 cm</option>
                    <option value="45x45">45 × 45 cm</option>
                    <option value="60x60">60 × 60 cm</option>
                    <option value="20x60">20 × 60 cm (bois/mur)</option>
                    <option value="60x120">60 × 120 cm (grès XXL)</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10.5px] text-slate-500">Teinte carreau</span>
                  <input type="color" value={tileHex} onChange={(e) => updateTiling({ tileHex: e.target.value })} className="w-full h-8 rounded cursor-pointer border border-slate-300" />
                </label>
                <label className="space-y-1">
                  <span className="text-[10.5px] text-slate-500">Couleur joint</span>
                  <input type="color" value={groutHex} onChange={(e) => updateTiling({ groutHex: e.target.value })} className="w-full h-8 rounded cursor-pointer border border-slate-300" />
                </label>
                <label className="space-y-1">
                  <span className="text-[10.5px] text-slate-500">Marge coupe (%)</span>
                  <input type="number" min={5} max={25} value={tileWastePercent} onChange={(e) => updateTiling({ wastePercent: Number(e.target.value) })} className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </label>
                <label className="space-y-1">
                  <span className="text-[10.5px] text-slate-500">Prix carton (FCFA)</span>
                  <input type="number" step={500} value={tileCartonPriceXof} onChange={(e) => updateTiling({ cartonPriceXof: Number(e.target.value) })} className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </label>
                <label className="space-y-1">
                  <span className="text-[10.5px] text-slate-500">Pose / m² (FCFA)</span>
                  <input type="number" step={250} value={tileLaborPerM2Xof} onChange={(e) => updateTiling({ laborPerM2Xof: Number(e.target.value) })} className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </label>
                <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                  <div className="text-[10px] text-emerald-700 dark:text-emerald-300">Devis Carrelage</div>
                  <div className="font-bold font-mono text-emerald-900 dark:text-emerald-200">{tilingTakeoff.totalQuoteXof.toLocaleString('fr-FR')} F</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                <span>
                  {tilingTakeoff.primaryQty} · {tilingTakeoff.secondaryItems.map((s) => `${s.qty} ${s.unit} ${s.label}`).join(' · ')}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const svg = buildBtpCalepinageSvg({
                      title: `${project.name} · Carrelage ${tileSizePreset} (${tileLayout})`,
                      lengthM: painter.roomLengthM || 5,
                      widthOrHeightM: painter.roomWidthM || 4,
                      workType: 'carrelage',
                      tileWidthCm: tileWcm,
                      tileHeightCm: tileHcm,
                      accentHex: tileHex,
                      takeoff: tilingTakeoff,
                    });
                    const blob = new Blob([svg], { type: 'image/svg+xml' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `calepinage-${tileSizePreset}.svg`;
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-sky-700 text-white font-semibold cursor-pointer"
                >
                  Télécharger Plan Calepinage SVG (0 cr.)
                </button>
              </div>
            </div>
          )}

          {viewMode === 'photo' && (
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="px-3 py-1.5 rounded-lg border border-dashed border-sky-400 bg-sky-50 dark:bg-sky-950/30 text-sky-800 dark:text-sky-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                  {photoUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  {photoUploading ? 'Stockage R2...' : wallPhotoUrl ? 'Changer photo pièce' : 'Importer photo réelle pièce'}
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => void handlePhotoUpload(e)} />
                </label>
                <label className="inline-flex items-center gap-2 text-[11px]">
                  Opacité ({Math.round(photoOpacity * 100)}%)
                  <input
                    type="range"
                    min={0.2}
                    max={0.9}
                    step={0.05}
                    value={photoOpacity}
                    onChange={(e) => updatePainter({ photoOpacity: Number(e.target.value) })}
                    className="w-24"
                  />
                </label>
              </div>
              <canvas ref={photoCanvasRef} className="w-full h-auto rounded-lg border border-slate-700 block" />
              <div className="flex flex-wrap gap-2">
                <input
                  value={aiNotes}
                  onChange={(e) => setAiNotes(e.target.value)}
                  placeholder="Consigne IA (ex: mur d'accent mat, plinthes blanches)..."
                  className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() =>
                    void onRunPainterPhotoAi(
                      `Rendu peinture intérieure réaliste couleur ${selectedHex}, finition ${selectedFinish}. ${aiNotes}`,
                      wallPhotoUrl,
                      selectedHex,
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {aiBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  Simulation IA ({painterAiCostCredits === 0 ? 'Gratuit' : `${painterAiCostCredits} cr.`})
                </button>
              </div>
              {aiError && <div className="text-rose-600 text-[11px]">{aiError}</div>}
              {aiImageResult && (
                <img src={aiImageResult} alt="Rendu IA Peinture" className="w-full rounded-lg border border-emerald-400" />
              )}
            </div>
          )}

          {/* Painter BOM Results: Cans, Primer, Putty, Tools & Live Price */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-slate-900 dark:text-slate-100">
                3. Devis Peinture Exact — Pots, Enduit, Sous-couche &amp; Outillage
              </div>
              <button
                type="button"
                disabled={lookupBusy}
                onClick={() => void onLookupCountryPrices()}
                className="px-2.5 py-1 rounded-lg border border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300 font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                {lookupBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Globe2 className="w-3 h-3" />}
                Actualiser prix {project.country}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">Surface nette</div>
                <div className="font-bold font-mono text-sm">{bom.totalPaintableM2} m²</div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">Pots requis</div>
                <div className="font-bold font-mono text-sm">
                  {bom.cansBreakdown.pots20L > 0 ? `${bom.cansBreakdown.pots20L}×20L ` : ''}
                  {bom.cansBreakdown.pots15L > 0 ? `${bom.cansBreakdown.pots15L}×15L ` : ''}
                  {bom.cansBreakdown.pots5L > 0 ? `${bom.cansBreakdown.pots5L}×5L` : ''}
                  {bom.cansBreakdown.totalCanLiters === 0 ? '0 L' : ''}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">Sous-couche / Enduit</div>
                <div className="font-bold font-mono text-sm">
                  {bom.primerLiters} L · {bom.puttyKg} kg
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                <div className="text-[10px] text-emerald-700 dark:text-emerald-300">Total Devis ({project.country})</div>
                <div className="font-bold font-mono text-sm text-emerald-800 dark:text-emerald-200">
                  {bom.totalQuoteXof.toLocaleString('fr-FR')} FCFA
                </div>
              </div>
            </div>

            {/* By-Color Mix Breakdown */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="font-semibold text-[11px] text-slate-700 dark:text-slate-300">Répartition par Teinte :</div>
                {bom.cansBreakdown.byColor.map((c, idx) => (
                  <div key={idx} className="flex items-center justify-between text-[11px]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 rounded border border-slate-400" style={{ backgroundColor: c.hex }} />
                      <span>{c.netM2} m² ({c.liters} L)</span>
                    </span>
                    <strong className="font-mono text-sky-700 dark:text-sky-300">{c.suggestedCans}</strong>
                  </div>
                ))}
              </div>

              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="font-semibold text-[11px] text-slate-700 dark:text-slate-300 inline-flex items-center gap-1">
                  <Wrench className="w-3 h-3 text-amber-600" />
                  Outillage complet requis :
                </div>
                <ul className="space-y-0.5 text-[10.5px] text-slate-600 dark:text-slate-300">
                  {bom.toolsNeeded.map((t, i) => (
                    <li key={i}>
                      • <strong>{t.qty}×</strong> {t.tool}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onCopy('painter-bom', whatsappPainterPitch)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedKey === 'painter-bom' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                Copier devis Peintre WhatsApp
              </button>
              {onShareToChat && (
                <button
                  type="button"
                  onClick={() => onShareToChat(whatsappPainterPitch)}
                  className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Envoyer au chat
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
