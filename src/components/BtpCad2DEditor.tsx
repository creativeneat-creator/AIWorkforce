import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass,
  DoorOpen,
  Eraser,
  Grid3X3,
  Layers,
  Lightbulb,
  Loader2,
  MousePointer2,
  PenTool,
  Pipette,
  Plus,
  Ruler,
  Sparkles,
  Square,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  BTP_ASSET_CATALOG,
  type BtpBuildingProject,
  type BtpOpeningKind,
  type BtpPipeElement,
  type BtpTexturePresetId,
  type BtpWallMaterialType,
  type BtpZoneType,
} from '../shared/btp3dCatalog';
import { uploadStudioAssetToR2 } from '../lib/studioAssets';

export type Cad2DToolId =
  | 'select'
  | 'wall'
  | 'fence'
  | 'column'
  | 'room'
  | 'opening'
  | 'stair'
  | 'pipe'
  | 'asset'
  | 'light'
  | 'dimension'
  | 'calibrate'
  | 'erase';

export interface BtpCad2DEditorProps {
  organizationId?: string;
  project: BtpBuildingProject;
  onChangeProject: (next: BtpBuildingProject) => void;
  activeWallType: BtpWallMaterialType;
  activeWallTexture: BtpTexturePresetId;
  activePaintHex: string;
  activeZoneType: BtpZoneType;
  activeOpeningKind: BtpOpeningKind;
  activePipeSystem: BtpPipeElement['system'];
  activeAssetCatalogId: string;
  aiSketchCostCredits: number;
  aiSketchBusy: boolean;
  onTriggerAiSketch: (imageDataUrl: string) => Promise<void>;
  onSelectWallOrRoom?: (kind: 'wall' | 'room' | 'asset', id: string) => void;
}

const ZONE_COLORS: Record<BtpZoneType, string> = {
  salon: 'rgba(245, 158, 11, 0.16)',
  chambre: 'rgba(139, 92, 246, 0.16)',
  cuisine: 'rgba(244, 63, 94, 0.15)',
  douche: 'rgba(14, 165, 233, 0.18)',
  bureau: 'rgba(99, 102, 241, 0.16)',
  veranda: 'rgba(217, 119, 6, 0.18)',
  terrasse: 'rgba(180, 83, 9, 0.18)',
  balcon: 'rgba(234, 179, 8, 0.18)',
  cour: 'rgba(148, 163, 184, 0.22)',
  jardin: 'rgba(34, 197, 94, 0.2)',
  piscine: 'rgba(6, 182, 212, 0.34)',
  garage: 'rgba(71, 85, 105, 0.22)',
};

const ZONE_FLOOR_DEFAULTS: Record<BtpZoneType, { tex: BtpTexturePresetId; hex: string }> = {
  salon: { tex: 'carrelage_marbre', hex: '#F3EFE6' },
  chambre: { tex: 'parquet_chene', hex: '#C89D6C' },
  cuisine: { tex: 'carrelage_gris', hex: '#CBD5E1' },
  douche: { tex: 'carrelage_marbre', hex: '#E0F2FE' },
  bureau: { tex: 'parquet_noyer', hex: '#7A502F' },
  veranda: { tex: 'carrelage_terracotta', hex: '#BC6A47' },
  terrasse: { tex: 'carrelage_terracotta', hex: '#C97B55' },
  balcon: { tex: 'carrelage_gris', hex: '#94A3B8' },
  cour: { tex: 'pave_cour', hex: '#9A8E83' },
  jardin: { tex: 'gazon_jardin', hex: '#4E8C44' },
  piscine: { tex: 'mosaique_piscine', hex: '#0EA5E9' },
  garage: { tex: 'beton_cire', hex: '#9CA3AF' },
};

function makeElId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function pointToSegmentDist(px: number, pz: number, x1: number, z1: number, x2: number, z2: number): { dist: number; t: number } {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return { dist: Math.hypot(px - x1, pz - z1), t: 0.5 };
  const t = Math.max(0.08, Math.min(0.92, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  const projX = x1 + t * dx;
  const projZ = z1 + t * dz;
  return { dist: Math.hypot(px - projX, pz - projZ), t };
}

export const BtpCad2DEditor: React.FC<BtpCad2DEditorProps> = ({
  organizationId,
  project,
  onChangeProject,
  activeWallType,
  activeWallTexture,
  activePaintHex,
  activeZoneType,
  activeOpeningKind,
  activePipeSystem,
  activeAssetCatalogId,
  aiSketchCostCredits,
  aiSketchBusy,
  onTriggerAiSketch,
  onSelectWallOrRoom,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const underlayImgRef = useRef<HTMLImageElement | null>(null);

  const [tool, setTool] = useState<Cad2DToolId>('wall');
  const [snapM, setSnapM] = useState<number>(0.5);
  const [zoom, setZoom] = useState<number>(28); // px per meter
  const [showOnionSkin, setShowOnionSkin] = useState(true);
  const [dragStartM, setDragStartM] = useState<{ x: number; z: number } | null>(null);
  const [cursorM, setCursorM] = useState<{ x: number; z: number } | null>(null);
  const [calibPt1Px, setCalibPt1Px] = useState<{ x: number; y: number } | null>(null);
  const [calibKnownMeters, setCalibKnownMeters] = useState<number>(5.0);
  const [statusMsg, setStatusMsg] = useState<string>('');

  const activeLevelIdx = project.activeLevelIndex;

  // Load underlay image element when changed
  useEffect(() => {
    if (!project.underlay2d?.imageDataUrl) {
      underlayImgRef.current = null;
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      underlayImgRef.current = img;
    };
    img.src = project.underlay2d.imageDataUrl;
  }, [project.underlay2d?.imageDataUrl]);

  const toCanvasPx = useCallback(
    (mx: number, mz: number, w: number, h: number) => ({
      px: w / 2 + mx * zoom,
      py: h / 2 + mz * zoom,
    }),
    [zoom],
  );

  const toWorldMeters = useCallback(
    (px: number, py: number, w: number, h: number, shouldSnap = true) => {
      const rawX = (px - w / 2) / zoom;
      const rawZ = (py - h / 2) / zoom;
      if (!shouldSnap || snapM <= 0) {
        return { x: Math.round(rawX * 100) / 100, z: Math.round(rawZ * 100) / 100 };
      }
      return {
        x: Math.round(rawX / snapM) * snapM,
        z: Math.round(rawZ / snapM) * snapM,
      };
    },
    [zoom, snapM],
  );

  // Render interactive 2D CAD Blueprint
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 820;
    const H = 520;
    canvas.width = W;
    canvas.height = H;

    ctx.fillStyle = '#0B1220';
    ctx.fillRect(0, 0, W, H);

    // Subtle Blueprint Grid (1m major, 0.5m minor)
    const halfW = W / 2;
    const halfH = H / 2;
    ctx.lineWidth = 1;
    for (let m = -40; m <= 40; m++) {
      const x = halfW + m * zoom;
      if (x >= 0 && x <= W) {
        ctx.strokeStyle = m === 0 ? 'rgba(56,189,248,0.35)' : m % 5 === 0 ? 'rgba(148,163,184,0.2)' : 'rgba(148,163,184,0.08)';
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      const y = halfH + m * zoom;
      if (y >= 0 && y <= H) {
        ctx.strokeStyle = m === 0 ? 'rgba(56,189,248,0.35)' : m % 5 === 0 ? 'rgba(148,163,184,0.2)' : 'rgba(148,163,184,0.08)';
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }
    }

    // Plot boundary rectangle
    const pTopL = toCanvasPx(-project.plotWidthM / 2, -project.plotDepthM / 2, W, H);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pTopL.px, pTopL.py, project.plotWidthM * zoom, project.plotDepthM * zoom);
    ctx.setLineDash([]);

    // Underlay 2D scanned plan / sketch
    if (project.underlay2d && underlayImgRef.current) {
      const img = underlayImgRef.current;
      const metersW = img.width * project.underlay2d.scaleMetersPerPixel;
      const metersH = img.height * project.underlay2d.scaleMetersPerPixel;
      const drawW = metersW * zoom;
      const drawH = metersH * zoom;
      const center = toCanvasPx(project.underlay2d.offsetX, project.underlay2d.offsetZ, W, H);
      ctx.save();
      ctx.globalAlpha = project.underlay2d.opacity;
      ctx.translate(center.px, center.py);
      ctx.rotate((project.underlay2d.rotationDeg * Math.PI) / 180);
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    }

    // Onion-skin lower floor
    if (showOnionSkin && activeLevelIdx > 0) {
      const lowerWalls = project.walls.filter((w) => w.levelIndex === activeLevelIdx - 1);
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 3;
      for (const w of lowerWalls) {
        const a = toCanvasPx(w.x1, w.z1, W, H);
        const b = toCanvasPx(w.x2, w.z2, W, H);
        ctx.beginPath();
        ctx.moveTo(a.px, a.py);
        ctx.lineTo(b.px, b.py);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Rooms / Zones for active level
    for (const r of project.rooms.filter((z) => z.levelIndex === activeLevelIdx)) {
      const tl = toCanvasPx(r.x - r.widthM / 2, r.z - r.depthM / 2, W, H);
      const rw = r.widthM * zoom;
      const rd = r.depthM * zoom;
      ctx.fillStyle = ZONE_COLORS[r.zoneType] || 'rgba(148,163,184,0.16)';
      ctx.fillRect(tl.px, tl.py, rw, rd);
      ctx.strokeStyle = 'rgba(226,232,240,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(tl.px, tl.py, rw, rd);
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '600 10.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      const area = Math.round(r.widthM * r.depthM * 10) / 10;
      ctx.fillText(`${r.label} (${area} m²)`, tl.px + rw / 2, tl.py + rd / 2 + 3);
    }
    ctx.textAlign = 'left';

    // Pipes
    for (const pipe of project.pipes.filter((p) => p.levelIndex === activeLevelIdx)) {
      const a = toCanvasPx(pipe.x1, pipe.z1, W, H);
      const b = toCanvasPx(pipe.x2, pipe.z2, W, H);
      ctx.strokeStyle =
        pipe.system === 'eau_potable'
          ? '#38BDF8'
          : pipe.system === 'evacuation_pvc'
          ? '#94A3B8'
          : pipe.system === 'electrique'
          ? '#FACC15'
          : '#34D399';
      ctx.lineWidth = 3;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.moveTo(a.px, a.py);
      ctx.lineTo(b.px, b.py);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Walls & Fences
    for (const w of project.walls.filter((x) => x.levelIndex === activeLevelIdx)) {
      const a = toCanvasPx(w.x1, w.z1, W, H);
      const b = toCanvasPx(w.x2, w.z2, W, H);
      ctx.strokeStyle = w.isFence ? '#F59E0B' : '#F8FAFC';
      ctx.lineWidth = Math.max(4, w.thicknessM * zoom);
      ctx.lineCap = 'square';
      ctx.beginPath();
      ctx.moveTo(a.px, a.py);
      ctx.lineTo(b.px, b.py);
      ctx.stroke();

      // Wall Paint Core indicator
      ctx.strokeStyle = w.paintHex || '#CBD5E1';
      ctx.lineWidth = Math.max(2, w.thicknessM * zoom * 0.45);
      ctx.beginPath();
      ctx.moveTo(a.px, a.py);
      ctx.lineTo(b.px, b.py);
      ctx.stroke();

      // Edge dimension label
      const len = Math.hypot(w.x2 - w.x1, w.z2 - w.z1);
      if (len >= 0.4) {
        const mx = (a.px + b.px) / 2;
        const my = (a.py + b.py) / 2;
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(mx - 19, my - 9, 38, 16);
        ctx.fillStyle = '#38BDF8';
        ctx.font = 'bold 9.5px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${len.toFixed(1)}m`, mx, my + 3);
      }
    }
    ctx.textAlign = 'left';

    // Openings on walls
    for (const op of project.openings.filter((o) => o.levelIndex === activeLevelIdx)) {
      const wall = project.walls.find((w) => w.id === op.wallId);
      if (!wall) continue;
      const ox = wall.x1 + (wall.x2 - wall.x1) * op.offsetRatio;
      const oz = wall.z1 + (wall.z2 - wall.z1) * op.offsetRatio;
      const ang = Math.atan2(wall.z2 - wall.z1, wall.x2 - wall.x1);
      const cp = toCanvasPx(ox, oz, W, H);
      ctx.save();
      ctx.translate(cp.px, cp.py);
      ctx.rotate(ang);
      const ow = op.widthM * zoom;
      ctx.fillStyle = op.kind.startsWith('window') ? '#38BDF8' : '#F59E0B';
      ctx.fillRect(-ow / 2, -4, ow, 8);
      if (op.kind.startsWith('door') || op.kind === 'gate_portal') {
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(-ow / 2, 0, ow, 0, Math.PI / 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Columns
    for (const c of project.columns.filter((x) => x.levelIndex === activeLevelIdx)) {
      const cp = toCanvasPx(c.x, c.z, W, H);
      ctx.fillStyle = '#E2E8F0';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.5;
      const cw = Math.max(8, c.widthM * zoom);
      ctx.fillRect(cp.px - cw / 2, cp.py - cw / 2, cw, cw);
      ctx.strokeRect(cp.px - cw / 2, cp.py - cw / 2, cw, cw);
    }

    // Stairs
    for (const st of project.stairs.filter((x) => x.levelIndex === activeLevelIdx)) {
      const sp = toCanvasPx(st.x, st.z, W, H);
      const sw = st.widthM * zoom;
      const sr = st.runM * zoom;
      ctx.save();
      ctx.translate(sp.px, sp.py);
      ctx.rotate((st.rotationDeg * Math.PI) / 180);
      ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
      ctx.strokeStyle = '#FBBF24';
      ctx.fillRect(-sw / 2, -sr / 2, sw, sr);
      ctx.strokeRect(-sw / 2, -sr / 2, sw, sr);
      for (let i = -sr / 2 + 6; i < sr / 2; i += 7) {
        ctx.beginPath();
        ctx.moveTo(-sw / 2, i);
        ctx.lineTo(sw / 2, i);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Assets
    for (const a of project.assets.filter((x) => x.levelIndex === activeLevelIdx)) {
      const ap = toCanvasPx(a.x, a.z, W, H);
      ctx.fillStyle = a.colorHex || '#10B981';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(ap.px, ap.py, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '9px system-ui, sans-serif';
      ctx.fillText(a.label.slice(0, 14), ap.px + 9, ap.py + 3);
    }

    // Lights
    for (const l of project.lights.filter((x) => x.levelIndex === activeLevelIdx)) {
      const lp = toCanvasPx(l.x, l.z, W, H);
      ctx.fillStyle = l.enabled ? '#FDE047' : '#64748B';
      ctx.beginPath();
      ctx.arc(lp.px, lp.py, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dimensions
    for (const dim of project.dimensions.filter((d) => d.levelIndex === activeLevelIdx)) {
      const a = toCanvasPx(dim.x1, dim.z1, W, H);
      const b = toCanvasPx(dim.x2, dim.z2, W, H);
      ctx.strokeStyle = '#34D399';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(a.px, a.py);
      ctx.lineTo(b.px, b.py);
      ctx.stroke();
      const len = Math.hypot(dim.x2 - dim.x1, dim.z2 - dim.z1);
      ctx.fillStyle = '#34D399';
      ctx.font = 'bold 10.5px monospace';
      ctx.fillText(`${len.toFixed(2)} m`, (a.px + b.px) / 2 + 4, (a.py + b.py) / 2 - 4);
    }

    // Active drag preview
    if (dragStartM && cursorM) {
      const a = toCanvasPx(dragStartM.x, dragStartM.z, W, H);
      const b = toCanvasPx(cursorM.x, cursorM.z, W, H);
      if (tool === 'room') {
        const x0 = Math.min(a.px, b.px);
        const y0 = Math.min(a.py, b.py);
        const rw = Math.abs(b.px - a.px);
        const rd = Math.abs(b.py - a.py);
        ctx.fillStyle = 'rgba(56,189,248,0.22)';
        ctx.strokeStyle = '#38BDF8';
        ctx.fillRect(x0, y0, rw, rd);
        ctx.strokeRect(x0, y0, rw, rd);
        const wm = Math.abs(cursorM.x - dragStartM.x);
        const dm = Math.abs(cursorM.z - dragStartM.z);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 11px monospace';
        ctx.fillText(`${wm.toFixed(1)}×${dm.toFixed(1)}m (${(wm * dm).toFixed(1)} m²)`, x0 + 6, y0 + 16);
      } else {
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 3;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(a.px, a.py);
        ctx.lineTo(b.px, b.py);
        ctx.stroke();
        ctx.setLineDash([]);
        const dist = Math.hypot(cursorM.x - dragStartM.x, cursorM.z - dragStartM.z);
        ctx.fillStyle = '#38BDF8';
        ctx.font = 'bold 11px monospace';
        ctx.fillText(`${dist.toFixed(2)} m`, (a.px + b.px) / 2 + 6, (a.py + b.py) / 2 - 6);
      }
    }

    if (tool === 'calibrate' && calibPt1Px) {
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.arc(calibPt1Px.x, calibPt1Px.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [project, activeLevelIdx, zoom, showOnionSkin, dragStartM, cursorM, tool, calibPt1Px, toCanvasPx]);

  const handlePointerEvent = (e: React.MouseEvent<HTMLCanvasElement>, phase: 'down' | 'move' | 'up') => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const px = (e.clientX - rect.left) * scaleX;
    const py = (e.clientY - rect.top) * scaleY;
    const world = toWorldMeters(px, py, canvas.width, canvas.height, true);
    setCursorM(world);

    if (tool === 'calibrate' && phase === 'down') {
      if (!calibPt1Px) {
        setCalibPt1Px({ x: px, y: py });
        setStatusMsg('Point 1 posé : cliquez maintenant sur le 2ᵉ repère de la longueur connue.');
      } else {
        const pxDist = Math.hypot(px - calibPt1Px.x, py - calibPt1Px.y);
        if (pxDist > 8 && project.underlay2d) {
          const currentMetersOnScreen = pxDist / zoom;
          const factor = calibKnownMeters / Math.max(0.05, currentMetersOnScreen);
          onChangeProject({
            ...project,
            underlay2d: {
              ...project.underlay2d,
              scaleMetersPerPixel: Math.max(0.002, Math.min(0.4, project.underlay2d.scaleMetersPerPixel * factor)),
            },
          });
          setStatusMsg(`Échelle calibrée sur ${calibKnownMeters} m ! Vous pouvez maintenant tracer les murs par-dessus.`);
        }
        setCalibPt1Px(null);
        setTool('wall');
      }
      return;
    }

    if (phase === 'down') {
      if (tool === 'column') {
        const lvl = project.levels.find((l) => l.index === activeLevelIdx);
        onChangeProject({
          ...project,
          columns: [
            ...project.columns,
            {
              id: makeElId('col'),
              levelIndex: activeLevelIdx,
              x: world.x,
              z: world.z,
              widthM: 0.25,
              depthM: 0.25,
              heightM: lvl?.ceilingHeightM || 3.0,
              shape: 'square',
              colorHex: '#CBD5E1',
            },
          ],
        });
        return;
      }
      if (tool === 'stair') {
        onChangeProject({
          ...project,
          stairs: [
            ...project.stairs,
            {
              id: makeElId('stair'),
              levelIndex: activeLevelIdx,
              style: 'straight',
              x: world.x,
              z: world.z,
              widthM: 1.1,
              runM: 3.2,
              rotationDeg: 0,
              material: 'beton',
            },
          ],
        });
        return;
      }
      if (tool === 'asset') {
        const cat = BTP_ASSET_CATALOG.find((a) => a.id === activeAssetCatalogId) || BTP_ASSET_CATALOG[0];
        onChangeProject({
          ...project,
          assets: [
            ...project.assets,
            {
              id: makeElId('ast'),
              levelIndex: activeLevelIdx,
              catalogId: cat.id,
              category: cat.category,
              label: cat.label,
              x: world.x,
              y: 0,
              z: world.z,
              rotationDeg: 0,
              scale: 1,
              colorHex: cat.defaultColorHex,
            },
          ],
        });
        return;
      }
      if (tool === 'light') {
        const lvl = project.levels.find((l) => l.index === activeLevelIdx);
        onChangeProject({
          ...project,
          lights: [
            ...project.lights,
            {
              id: makeElId('lgt'),
              levelIndex: activeLevelIdx,
              kind: 'lustre',
              x: world.x,
              y: (lvl?.ceilingHeightM || 3) - 0.25,
              z: world.z,
              colorHex: '#FFE4B5',
              intensity: 1.8,
              kelvin: 3200,
              enabled: true,
            },
          ],
        });
        return;
      }
      if (tool === 'opening') {
        let bestWall: { id: string; t: number; dist: number } | null = null;
        for (const w of project.walls.filter((x) => x.levelIndex === activeLevelIdx)) {
          const hit = pointToSegmentDist(world.x, world.z, w.x1, w.z1, w.x2, w.z2);
          if (hit.dist < 0.8 && (!bestWall || hit.dist < bestWall.dist)) {
            bestWall = { id: w.id, t: hit.t, dist: hit.dist };
          }
        }
        if (bestWall) {
          const isWin = activeOpeningKind.startsWith('window');
          const widthM =
            activeOpeningKind === 'garage_door' || activeOpeningKind === 'gate_portal'
              ? 3.0
              : activeOpeningKind === 'door_double' || activeOpeningKind === 'window_bay'
              ? 1.8
              : 1.0;
          onChangeProject({
            ...project,
            openings: [
              ...project.openings,
              {
                id: makeElId('op'),
                wallId: bestWall.id,
                levelIndex: activeLevelIdx,
                kind: activeOpeningKind,
                offsetRatio: Math.round(bestWall.t * 100) / 100,
                widthM,
                heightM: isWin ? 1.3 : 2.15,
                sillHeightM: activeOpeningKind === 'window_standard' ? 0.9 : 0,
                frameColorHex: '#334155',
              },
            ],
          });
          setStatusMsg(`Ouverture (${activeOpeningKind}) insérée dans le mur !`);
        } else {
          setStatusMsg('Cliquez plus près d’un mur existant pour insérer la porte ou fenêtre.');
        }
        return;
      }
      if (tool === 'select') {
        for (const w of project.walls.filter((x) => x.levelIndex === activeLevelIdx)) {
          const hit = pointToSegmentDist(world.x, world.z, w.x1, w.z1, w.x2, w.z2);
          if (hit.dist < 0.55) {
            onSelectWallOrRoom?.('wall', w.id);
            setStatusMsg(`Mur sélectionné (${Math.hypot(w.x2 - w.x1, w.z2 - w.z1).toFixed(2)}m) — peinture ${w.paintHex}`);
            return;
          }
        }
        for (const r of project.rooms.filter((x) => x.levelIndex === activeLevelIdx)) {
          if (Math.abs(world.x - r.x) <= r.widthM / 2 && Math.abs(world.z - r.z) <= r.depthM / 2) {
            onSelectWallOrRoom?.('room', r.id);
            setStatusMsg(`Pièce « ${r.label} » (${(r.widthM * r.depthM).toFixed(1)} m²) sélectionnée.`);
            return;
          }
        }
        return;
      }
      if (tool === 'erase') {
        const threshold = 0.65;
        const removedWalls = project.walls.filter(
          (w) => w.levelIndex === activeLevelIdx && pointToSegmentDist(world.x, world.z, w.x1, w.z1, w.x2, w.z2).dist < threshold,
        );
        if (removedWalls.length > 0) {
          const deadIds = new Set(removedWalls.map((w) => w.id));
          onChangeProject({
            ...project,
            walls: project.walls.filter((w) => !deadIds.has(w.id)),
            openings: project.openings.filter((o) => !deadIds.has(o.wallId)),
          });
          return;
        }
        const deadAsset = project.assets.find((a) => a.levelIndex === activeLevelIdx && Math.hypot(a.x - world.x, a.z - world.z) < 0.8);
        if (deadAsset) {
          onChangeProject({ ...project, assets: project.assets.filter((a) => a.id !== deadAsset.id) });
          return;
        }
        const deadCol = project.columns.find((c) => c.levelIndex === activeLevelIdx && Math.hypot(c.x - world.x, c.z - world.z) < 0.6);
        if (deadCol) {
          onChangeProject({ ...project, columns: project.columns.filter((c) => c.id !== deadCol.id) });
          return;
        }
        const deadRoom = project.rooms.find(
          (r) => r.levelIndex === activeLevelIdx && Math.abs(world.x - r.x) <= r.widthM / 2 && Math.abs(world.z - r.z) <= r.depthM / 2,
        );
        if (deadRoom) {
          onChangeProject({ ...project, rooms: project.rooms.filter((r) => r.id !== deadRoom.id) });
          return;
        }
        const deadDim = project.dimensions.find(
          (d) => d.levelIndex === activeLevelIdx && pointToSegmentDist(world.x, world.z, d.x1, d.z1, d.x2, d.z2).dist < threshold,
        );
        if (deadDim) {
          onChangeProject({ ...project, dimensions: project.dimensions.filter((d) => d.id !== deadDim.id) });
        }
        return;
      }

      if (['wall', 'fence', 'room', 'pipe', 'dimension'].includes(tool)) {
        setDragStartM(world);
      }
    }

    if (phase === 'up' && dragStartM) {
      const dist = Math.hypot(world.x - dragStartM.x, world.z - dragStartM.z);
      if (dist >= 0.35) {
        const lvl = project.levels.find((l) => l.index === activeLevelIdx);
        if (tool === 'wall' || tool === 'fence') {
          const isFence = tool === 'fence' || activeWallType === 'cloture';
          onChangeProject({
            ...project,
            walls: [
              ...project.walls,
              {
                id: makeElId('w'),
                levelIndex: activeLevelIdx,
                x1: dragStartM.x,
                z1: dragStartM.z,
                x2: world.x,
                z2: world.z,
                thicknessM: isFence ? 0.18 : activeWallType === 'placo_ba13' ? 0.1 : 0.18,
                heightM: isFence ? 2.1 : lvl?.ceilingHeightM || 3.0,
                wallType: isFence ? 'cloture' : activeWallType,
                textureId: isFence ? 'enduit_gratt' : activeWallTexture,
                paintHex: activePaintHex || '#F3EFE6',
                finish: 'mat',
                isFence,
              },
            ],
          });
        } else if (tool === 'room') {
          const rw = Math.max(0.8, Math.abs(world.x - dragStartM.x));
          const rd = Math.max(0.8, Math.abs(world.z - dragStartM.z));
          const cx = Math.round(((dragStartM.x + world.x) / 2) * 100) / 100;
          const cz = Math.round(((dragStartM.z + world.z) / 2) * 100) / 100;
          const def = ZONE_FLOOR_DEFAULTS[activeZoneType];
          onChangeProject({
            ...project,
            rooms: [
              ...project.rooms,
              {
                id: makeElId('rm'),
                levelIndex: activeLevelIdx,
                label: activeZoneType.charAt(0).toUpperCase() + activeZoneType.slice(1),
                zoneType: activeZoneType,
                x: cx,
                z: cz,
                widthM: rw,
                depthM: rd,
                floorTextureId: def.tex,
                floorColorHex: def.hex,
              },
            ],
          });
        } else if (tool === 'pipe') {
          onChangeProject({
            ...project,
            pipes: [
              ...project.pipes,
              {
                id: makeElId('pip'),
                levelIndex: activeLevelIdx,
                system: activePipeSystem,
                x1: dragStartM.x,
                y1: activePipeSystem === 'electrique' ? 2.5 : 0.35,
                z1: dragStartM.z,
                x2: world.x,
                y2: activePipeSystem === 'electrique' ? 2.5 : 0.25,
                z2: world.z,
                diameterMm: activePipeSystem === 'evacuation_pvc' ? 100 : 25,
              },
            ],
          });
        } else if (tool === 'dimension') {
          onChangeProject({
            ...project,
            dimensions: [
              ...project.dimensions,
              {
                id: makeElId('dim'),
                levelIndex: activeLevelIdx,
                x1: dragStartM.x,
                z1: dragStartM.z,
                x2: world.x,
                z2: world.z,
              },
            ],
          });
        }
      }
      setDragStartM(null);
    }
  };

  // Upload & compress 2D plan / hand sketch -> Cloudflare R2 persistent URL
  const handleUploadPlan2D = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => {
        const maxSide = 960;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const off = document.createElement('canvas');
        off.width = Math.round(img.width * scale);
        off.height = Math.round(img.height * scale);
        const octx = off.getContext('2d')!;
        octx.drawImage(img, 0, 0, off.width, off.height);
        const compressed = off.toDataURL('image/jpeg', 0.82);
        const scaleMetersPerPixel = Math.max(0.005, (project.plotWidthM * 0.85) / off.width);

        const applyUnderlayUrl = (imageUrl: string, msgSuffix = '') => {
          onChangeProject({
            ...project,
            underlay2d: {
              imageDataUrl: imageUrl,
              scaleMetersPerPixel,
              offsetX: 0,
              offsetZ: 0,
              opacity: 0.55,
              rotationDeg: 0,
            },
          });
          setStatusMsg(
            `Plan 2D / Croquis importé${msgSuffix} ! Utilisez « Calibrer échelle (2 pts) » ou « Vectorisation Auto ».`,
          );
        };

        if (organizationId) {
          off.toBlob(
            (blob) => {
              if (!blob) {
                applyUnderlayUrl(compressed);
                return;
              }
              setStatusMsg('Téléversement sécurisé Cloudflare R2 du plan 2D...');
              void uploadStudioAssetToR2(organizationId, blob, `${file.name.replace(/\.[^.]+$/, '') || 'plan-2d'}.jpg`)
                .then((uploaded) => {
                  applyUnderlayUrl(uploaded.assetUrl, ' (stocké Cloudflare R2)');
                })
                .catch(() => {
                  applyUnderlayUrl(compressed);
                });
            },
            'image/jpeg',
            0.84,
          );
        } else {
          applyUnderlayUrl(compressed);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  // Free Local Algorithmic Edge-Run Vectorizer (0 credits)
  const handleLocalAutoVectorize = () => {
    if (!project.underlay2d || !underlayImgRef.current) return;
    const img = underlayImgRef.current;
    const gw = 120;
    const gh = Math.max(40, Math.round((img.height / Math.max(1, img.width)) * gw));
    const off = document.createElement('canvas');
    off.width = gw;
    off.height = gh;
    const octx = off.getContext('2d')!;
    octx.drawImage(img, 0, 0, gw, gh);
    const data = octx.getImageData(0, 0, gw, gh).data;

    const isDark = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= gw || y >= gh) return false;
      const idx = (y * gw + x) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      return lum < 115;
    };

    const metersW = img.width * project.underlay2d.scaleMetersPerPixel;
    const metersH = img.height * project.underlay2d.scaleMetersPerPixel;
    const toMX = (gx: number) => Math.round(((gx / gw - 0.5) * metersW + project.underlay2d!.offsetX) * 4) / 4;
    const toMZ = (gy: number) => Math.round(((gy / gh - 0.5) * metersH + project.underlay2d!.offsetZ) * 4) / 4;
    const lvl = project.levels.find((l) => l.index === activeLevelIdx);
    const wallH = lvl?.ceilingHeightM || 3.0;
    const extracted: BtpBuildingProject['walls'] = [];

    // Scan horizontal runs
    for (let y = 2; y < gh - 2; y += 2) {
      let runStart = -1;
      for (let x = 0; x <= gw; x++) {
        const dark = x < gw && (isDark(x, y) || isDark(x, y - 1));
        if (dark && runStart < 0) runStart = x;
        else if (!dark && runStart >= 0) {
          if (x - runStart >= 10) {
            extracted.push({
              id: makeElId('vw'),
              levelIndex: activeLevelIdx,
              x1: toMX(runStart),
              z1: toMZ(y),
              x2: toMX(x - 1),
              z2: toMZ(y),
              thicknessM: 0.18,
              heightM: wallH,
              wallType: activeWallType,
              textureId: activeWallTexture,
              paintHex: activePaintHex || '#F3EFE6',
              finish: 'mat',
            });
          }
          runStart = -1;
        }
      }
    }
    // Scan vertical runs
    for (let x = 2; x < gw - 2; x += 2) {
      let runStart = -1;
      for (let y = 0; y <= gh; y++) {
        const dark = y < gh && (isDark(x, y) || isDark(x - 1, y));
        if (dark && runStart < 0) runStart = y;
        else if (!dark && runStart >= 0) {
          if (y - runStart >= 8) {
            extracted.push({
              id: makeElId('vw'),
              levelIndex: activeLevelIdx,
              x1: toMX(x),
              z1: toMZ(runStart),
              x2: toMX(x),
              z2: toMZ(y - 1),
              thicknessM: 0.18,
              heightM: wallH,
              wallType: activeWallType,
              textureId: activeWallTexture,
              paintHex: activePaintHex || '#F3EFE6',
              finish: 'mat',
            });
          }
          runStart = -1;
        }
      }
    }

    const capped = extracted.slice(0, 48);
    if (capped.length === 0) {
      setStatusMsg('Trait trop pâle : essayez « Extraction IA 2D→3D » ou tracez directement les murs par-dessus le calque.');
      return;
    }
    onChangeProject({ ...project, walls: [...project.walls, ...capped] });
    setStatusMsg(`${capped.length} segments détectés automatiquement en 0 crédit ! Ajustez ou gommez si besoin.`);
  };

  const addNewLevel = (position: 'above' | 'basement') => {
    const indices = project.levels.map((l) => l.index);
    const newIndex = position === 'basement' ? Math.min(0, ...indices) - 1 : Math.max(0, ...indices) + 1;
    const label = newIndex < 0 ? `Sous-sol ${Math.abs(newIndex)}` : `Étage R+${newIndex}`;
    onChangeProject({
      ...project,
      activeLevelIndex: newIndex,
      levels: [
        ...project.levels,
        {
          index: newIndex,
          name: label,
          ceilingHeightM: 3.0,
          slabThicknessM: 0.2,
          floorTextureId: 'carrelage_marbre' as const,
          floorColorHex: '#F3EFE6',
        },
      ].sort((a, b) => a.index - b.index),
    });
  };

  return (
    <div className="space-y-3">
      {/* Floors & Plan 2D Import Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-bold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 mr-1">
            <Layers className="w-3.5 h-3.5 text-sky-600" />
            Étages ({project.levels.length}) :
          </span>
          {project.levels.map((lvl) => (
            <button
              key={lvl.index}
              type="button"
              onClick={() => onChangeProject({ ...project, activeLevelIndex: lvl.index })}
              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                project.activeLevelIndex === lvl.index
                  ? 'bg-sky-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              {lvl.name}
            </button>
          ))}
          <button
            type="button"
            onClick={() => addNewLevel('above')}
            className="px-2 py-1 rounded-lg border border-dashed border-sky-400 text-sky-700 dark:text-sky-300 font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            Étage R+N
          </button>
          <button
            type="button"
            onClick={() => addNewLevel('basement')}
            className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
          >
            + Sous-sol
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <label className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-800 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-amber-400" />
            Importer Plan 2D / Croquis
            <input type="file" accept="image/*" className="hidden" onChange={handleUploadPlan2D} />
          </label>
          {project.underlay2d && (
            <>
              <button
                type="button"
                onClick={() => {
                  setCalibPt1Px(null);
                  setTool('calibrate');
                  setStatusMsg('Cliquez 2 points sur le plan dont vous connaissez la vraie longueur en mètres.');
                }}
                className="px-2.5 py-1 rounded-lg border border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
                Calibrer échelle (0 cr.)
              </button>
              <button
                type="button"
                onClick={handleLocalAutoVectorize}
                className="px-2.5 py-1 rounded-lg border border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                Vectoriser Auto (0 cr.)
              </button>
              <button
                type="button"
                disabled={aiSketchBusy}
                onClick={() => void onTriggerAiSketch(project.underlay2d!.imageDataUrl)}
                className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                {aiSketchBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                IA Plan 2D→3D ({aiSketchCostCredits === 0 ? 'Gratuit' : `${aiSketchCostCredits} cr.`})
              </button>
            </>
          )}
        </div>
      </div>

      {/* Drawing Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-[11px]">
        <div className="flex flex-wrap gap-1">
          {[
            { id: 'select', label: 'Sélect', icon: MousePointer2 },
            { id: 'wall', label: 'Mur', icon: PenTool },
            { id: 'fence', label: 'Clôture', icon: Grid3X3 },
            { id: 'column', label: 'Poteau', icon: Square },
            { id: 'room', label: 'Pièce/Zone', icon: Layers },
            { id: 'opening', label: 'Porte/Fen.', icon: DoorOpen },
            { id: 'stair', label: 'Escalier', icon: Plus },
            { id: 'pipe', label: 'Tuyau', icon: Pipette },
            { id: 'asset', label: 'Objet 3D', icon: Plus },
            { id: 'light', label: 'Lumière', icon: Lightbulb },
            { id: 'dimension', label: 'Cotation', icon: Ruler },
            { id: 'erase', label: 'Gomme', icon: Eraser },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTool(id as Cad2DToolId)}
              className={`px-2.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                tool === id
                  ? 'bg-slate-900 dark:bg-sky-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Icon className="w-3 h-3" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tool === 'calibrate' && (
            <label className="inline-flex items-center gap-1 text-amber-600 font-semibold">
              Longueur réelle (m):
              <input
                type="number"
                step="0.1"
                value={calibKnownMeters}
                onChange={(e) => setCalibKnownMeters(Math.max(0.5, Number(e.target.value)))}
                className="w-16 px-1.5 py-0.5 rounded border border-amber-400 bg-white dark:bg-slate-950 font-mono"
              />
            </label>
          )}
          <label className="inline-flex items-center gap-1 text-slate-500">
            Aimant:
            <select
              value={snapM}
              onChange={(e) => setSnapM(Number(e.target.value))}
              className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value={0.25}>0.25 m</option>
              <option value={0.5}>0.50 m</option>
              <option value={1}>1.0 m</option>
              <option value={0}>Libre</option>
            </select>
          </label>
          <label className="inline-flex items-center gap-1 text-slate-500">
            Zoom:
            <input
              type="range"
              min={14}
              max={55}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="w-20"
            />
          </label>
          <label className="inline-flex items-center gap-1 text-slate-500 cursor-pointer">
            <input type="checkbox" checked={showOnionSkin} onChange={(e) => setShowOnionSkin(e.target.checked)} />
            Calque R-1
          </label>
        </div>
      </div>

      {project.underlay2d && (
        <div className="flex flex-wrap items-center gap-3 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px]">
          <span className="font-semibold text-slate-600 dark:text-slate-300">Réglage calque 2D :</span>
          <label className="inline-flex items-center gap-1">
            Opacité
            <input
              type="range"
              min={0.1}
              max={0.95}
              step={0.05}
              value={project.underlay2d.opacity}
              onChange={(e) =>
                onChangeProject({
                  ...project,
                  underlay2d: { ...project.underlay2d!, opacity: Number(e.target.value) },
                })
              }
              className="w-20"
            />
          </label>
          <label className="inline-flex items-center gap-1">
            Échelle
            <input
              type="range"
              min={0.005}
              max={0.12}
              step={0.002}
              value={project.underlay2d.scaleMetersPerPixel}
              onChange={(e) =>
                onChangeProject({
                  ...project,
                  underlay2d: { ...project.underlay2d!, scaleMetersPerPixel: Number(e.target.value) },
                })
              }
              className="w-20"
            />
          </label>
          <button
            type="button"
            onClick={() => onChangeProject({ ...project, underlay2d: null })}
            className="text-rose-600 font-semibold ml-auto cursor-pointer"
          >
            Retirer image calque
          </button>
        </div>
      )}

      {statusMsg && (
        <div className="px-3 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-[11px] text-sky-800 dark:text-sky-200">
          {statusMsg}
        </div>
      )}

      <div className="rounded-xl overflow-hidden border border-slate-700 bg-slate-950 relative">
        <canvas
          ref={canvasRef}
          onMouseDown={(e) => handlePointerEvent(e, 'down')}
          onMouseMove={(e) => handlePointerEvent(e, 'move')}
          onMouseUp={(e) => handlePointerEvent(e, 'up')}
          className="w-full h-auto block cursor-crosshair select-none"
        />
        <div className="px-3 py-1.5 bg-slate-900 border-t border-slate-800 flex flex-wrap items-center justify-between text-[10.5px] text-slate-400">
          <span>
            Outil actif : <strong className="text-sky-400">{tool}</strong> · Grille {snapM || 'libre'} m · Terrain {project.plotWidthM}×{project.plotDepthM} m
          </span>
          {cursorM && (
            <span className="font-mono text-slate-300">
              X: {cursorM.x.toFixed(2)} m · Z: {cursorM.z.toFixed(2)} m
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
