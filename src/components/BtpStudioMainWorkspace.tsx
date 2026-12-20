import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Building2,
  Calculator,
  Check,
  Copy,
  ExternalLink,
  FolderOpen,
  Globe2,
  Home,
  Layers,
  Lightbulb,
  Loader2,
  Lock,
  PaintBucket,
  Plus,
  Save,
  Send,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import {
  BTP_ASSET_CATALOG,
  BTP_COUNTRY_BASELINES,
  BTP_TEXTURE_PRESETS,
  buildVillaTemplateElements,
  calculateBtpProjectBom,
  createBlankBtpProject,
  getCountryBaselinePrices,
  type BtpAssetCategory,
  type BtpBuildingProject,
  type BtpCountryMarketPrices,
  type BtpFeatureKey,
  type BtpOpeningKind,
  type BtpPipeElement,
  type BtpRoofCovering,
  type BtpRoofStyle,
  type BtpTexturePresetId,
  type BtpWallMaterialType,
  type BtpZoneType,
} from '../shared/btp3dCatalog';
import {
  BTP_PAINT_SWATCHES,
  computeEffectiveBtpFeatureCost,
  resolveEffectiveAssetTier,
  type StudioPricingMatrix,
} from '../shared/verticalStudios';
import { apiFetch } from '../lib/supabaseClient';
import { uploadStudioAssetToR2 } from '../lib/studioAssets';
import { BtpCad2DEditor } from './BtpCad2DEditor';
import { BtpScene3DViewport } from './BtpScene3DViewport';
import { BtpPainterProView } from './BtpPainterProView';

export interface BtpStudioMainWorkspaceProps {
  organizationId: string;
  pricing: StudioPricingMatrix;
  aiBusy: boolean;
  aiError: string | null;
  aiOutput: {
    text?: string;
    imageDataUrl?: string | null;
    cached?: boolean;
    creditsCharged?: number;
    notice?: string;
  } | null;
  onRunAi: (params: {
    tier: 'tier1' | 'tier2';
    mode: 'text' | 'image';
    prompt: string;
    systemContext: string;
    imageDataUrl?: string | null;
    accentHex?: string;
  }) => Promise<void>;
  onCopy: (key: string, text: string) => void;
  copiedKey: string | null;
  onShareToChat?: (text: string) => void;
  onRefreshWorkspace?: () => Promise<void> | void;
}

const ASSET_CATEGORIES: Array<{ id: BtpAssetCategory; label: string }> = [
  { id: 'salon', label: 'Salon' },
  { id: 'chambre', label: 'Chambre' },
  { id: 'cuisine', label: 'Cuisine' },
  { id: 'douche', label: 'Douche & WC' },
  { id: 'bureau', label: 'Bureau' },
  { id: 'veranda_terrasse', label: 'Véranda & Terrasse' },
  { id: 'cour_jardin', label: 'Cour & Jardin' },
  { id: 'piscine', label: 'Piscine' },
  { id: 'garage', label: 'Garage' },
  { id: 'cloture_portail', label: 'Clôture & Portail' },
];

export const BtpStudioMainWorkspace: React.FC<BtpStudioMainWorkspaceProps> = ({
  organizationId,
  pricing,
  aiBusy,
  aiError,
  aiOutput,
  onRunAi,
  onCopy,
  copiedKey,
  onShareToChat,
  onRefreshWorkspace,
}) => {
  const [mainTab, setMainTab] = useState<'architect' | 'painter' | 'bom' | 'projects'>('architect');
  const [viewSplit, setViewSplit] = useState<'split' | '2d' | '3d'>('split');
  const [project, setProject] = useState<BtpBuildingProject>(() => createBlankBtpProject('Mon Projet BTP', 'Bénin'));
  const [savedProjects, setSavedProjects] = useState<BtpBuildingProject[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [savingProject, setSavingProject] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Active Inspector Palette & Structural Brush
  const [inspectorTab, setInspectorTab] = useState<'structure' | 'materials' | 'assets' | 'roof_lights'>('structure');
  const [activeWallType, setActiveWallType] = useState<BtpWallMaterialType>('agglos_15');
  const [activeWallTexture, setActiveWallTexture] = useState<BtpTexturePresetId>('enduit_gratt');
  const [activePaintHex, setActivePaintHex] = useState<string>('#F3EFE6');
  const [activeFloorTexture, setActiveFloorTexture] = useState<BtpTexturePresetId>('carrelage_marbre');
  const [activeZoneType, setActiveZoneType] = useState<BtpZoneType>('salon');
  const [activeOpeningKind, setActiveOpeningKind] = useState<BtpOpeningKind>('door_single');
  const [activePipeSystem, setActivePipeSystem] = useState<BtpPipeElement['system']>('eau_potable');
  const [activeAssetCat, setActiveAssetCat] = useState<BtpAssetCategory>('salon');
  const [activeAssetCatalogId, setActiveAssetCatalogId] = useState<string>('sofa_l');
  const [selectedWallId, setSelectedWallId] = useState<string | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);

  // 3D Mode & Gating states
  const [ultra3D, setUltra3D] = useState(false);
  const [clickPaint3D, setClickPaint3D] = useState(true);
  const [aiSketchBusy, setAiSketchBusy] = useState(false);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [unlockBusy, setUnlockBusy] = useState(false);

  // Roof generator controls
  const [roofStyle, setRoofStyle] = useState<BtpRoofStyle>('four_slope');
  const [roofCovering, setRoofCovering] = useState<BtpRoofCovering>('tuiles_terre');
  const [roofColorHex, setRoofColorHex] = useState('#AE4C31');
  const [templateFloors, setTemplateFloors] = useState(2);

  // Effective Admin Feature Costs
  const hdCost = computeEffectiveBtpFeatureCost(pricing, 'hdRealisticMode');
  const interiorPackCost = computeEffectiveBtpFeatureCost(pricing, 'assetPackInterior');
  const exteriorPackCost = computeEffectiveBtpFeatureCost(pricing, 'assetPackPremiumExterior');
  const glbImportCost = computeEffectiveBtpFeatureCost(pricing, 'glbCustomImport');
  const aiSketchCost = computeEffectiveBtpFeatureCost(pricing, 'aiSketch2dTo3d');
  const marketLookupCost = computeEffectiveBtpFeatureCost(pricing, 'aiMarketPriceLookup');
  const painterProCost = computeEffectiveBtpFeatureCost(pricing, 'painterProArsenal');
  const painterAiCost = computeEffectiveBtpFeatureCost(pricing, 'painterAiSimulation');

  const isFeatureUnlocked = useCallback(
    (key: BtpFeatureKey, cost: number) => cost === 0 || (project.unlockedFeatures || []).includes(key),
    [project.unlockedFeatures],
  );

  const requestUnlockFeature = async (key: BtpFeatureKey, cost: number): Promise<boolean> => {
    if (isFeatureUnlocked(key, cost)) return true;
    setUnlockBusy(true);
    setErrorMsg(null);
    try {
      let targetProjectId = project.id.startsWith('bim-') ? project.id : undefined;
      if (!targetProjectId) {
        const savedRes = await apiFetch<{ project: BtpBuildingProject }>('/api/studios/btp/projects', {
          method: 'POST',
          body: JSON.stringify({ organizationId, project }),
          skipConfirm: true,
        });
        if (savedRes?.project?.id) {
          targetProjectId = savedRes.project.id;
          setProject(savedRes.project);
        }
      }

      const res = await apiFetch<{ unlocked: boolean; notice: string }>('/api/studios/btp/unlock-feature', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          projectId: targetProjectId,
          featureKey: key,
        }),
      });
      if (res.unlocked) {
        setProject((prev) => ({
          ...prev,
          id: targetProjectId || prev.id,
          unlockedFeatures: Array.from(new Set([...(prev.unlockedFeatures || []), key])),
        }));
        setNotice(res.notice);
        await loadProjects();
        if (onRefreshWorkspace) void onRefreshWorkspace();
        return true;
      }
      return false;
    } catch (err: any) {
      setErrorMsg(err?.message || 'Activation impossible.');
      return false;
    } finally {
      setUnlockBusy(false);
    }
  };

  const draftStorageKey = `geniis:btp-draft-v1:${organizationId}`;

  const loadProjects = useCallback(async () => {
    setProjectsLoading(true);
    try {
      const res = await apiFetch<{ projects: BtpBuildingProject[] }>(
        `/api/studios/btp/projects?organizationId=${encodeURIComponent(organizationId)}`,
      );
      setSavedProjects(res.projects || []);
    } catch {
      // ignore initial empty load
    } finally {
      setProjectsLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as BtpBuildingProject;
        if (parsed && Array.isArray(parsed.levels) && Array.isArray(parsed.walls)) {
          setProject(parsed);
        }
      }
    } catch {
      // ignore malformed local draft
    }
  }, [draftStorageKey]);

  useEffect(() => {
    const hasMeaningfulDraft =
      project.walls.length > 0 ||
      project.rooms.length > 0 ||
      project.assets.length > 0 ||
      Boolean(project.painterState?.wallPhotoUrl) ||
      project.id.startsWith('bim-') ||
      project.name !== 'Mon Projet BTP';
    if (!hasMeaningfulDraft) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(draftStorageKey, JSON.stringify(project));
      } catch {
        // ignore storage quota errors
      }
    }, 550);
    return () => window.clearTimeout(timer);
  }, [draftStorageKey, project]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  const handleSaveProject = async () => {
    setSavingProject(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ project: BtpBuildingProject }>('/api/studios/btp/projects', {
        method: 'POST',
        body: JSON.stringify({ organizationId, project }),
      });
      setProject(res.project);
      try {
        localStorage.removeItem(draftStorageKey);
      } catch {
        // ignore
      }
      setNotice(`Projet « ${res.project.name} » sauvegardé en base sécurisée.`);
      await loadProjects();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur sauvegarde projet.');
    } finally {
      setSavingProject(false);
    }
  };

  const handleDeleteSavedProject = async (id: string) => {
    await apiFetch(
      `/api/studios/btp/projects/${encodeURIComponent(id)}?organizationId=${encodeURIComponent(organizationId)}`,
      { method: 'DELETE' },
    );
    await loadProjects();
  };

  const handleLookupCountryPrices = async (forceRefresh = true) => {
    setLookupBusy(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{
        prices: BtpCountryMarketPrices;
        notice?: string;
        creditsCharged: number;
      }>('/api/studios/btp/market-lookup', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          country: project.country,
          city: project.city,
          forceRefresh,
        }),
      });
      setProject((prev) => ({ ...prev, marketPrices: res.prices }));
      if (res.notice) setNotice(res.notice);
      if (onRefreshWorkspace && res.creditsCharged > 0) void onRefreshWorkspace();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Recherche prix marché indisponible.');
    } finally {
      setLookupBusy(false);
    }
  };

  const handleTriggerAiSketch = async (imageDataUrl: string) => {
    setAiSketchBusy(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{
        walls: Array<{ x1: number; z1: number; x2: number; z2: number; wallType: string; isExterior: boolean }>;
        rooms: Array<{ label: string; zoneType: string; x: number; z: number; widthM: number; depthM: number }>;
        openings: Array<{ wallIndex: number; kind: string; offsetRatio: number; widthM: number }>;
        notice: string;
        creditsCharged: number;
      }>('/api/studios/btp/sketch-to-3d', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          imageDataUrl,
          plotWidthM: project.plotWidthM,
          plotDepthM: project.plotDepthM,
        }),
      });

      const lvIdx = project.activeLevelIndex;
      const lvl = project.levels.find((l) => l.index === lvIdx);
      const wallH = lvl?.ceilingHeightM || 3.0;
      const nowId = Date.now().toString(36);
      const newWalls = res.walls.map((w, i) => ({
        id: `aiw-${nowId}-${i}`,
        levelIndex: lvIdx,
        x1: w.x1,
        z1: w.z1,
        x2: w.x2,
        z2: w.z2,
        thicknessM: w.isExterior ? 0.2 : 0.15,
        heightM: w.wallType === 'cloture' ? 2.1 : wallH,
        wallType: (w.wallType || 'agglos_15') as BtpWallMaterialType,
        textureId: activeWallTexture,
        paintHex: activePaintHex,
        finish: 'mat' as const,
        isFence: w.wallType === 'cloture',
      }));
      const newRooms = res.rooms.map((r, i) => ({
        id: `air-${nowId}-${i}`,
        levelIndex: lvIdx,
        label: r.label || `Pièce ${i + 1}`,
        zoneType: (r.zoneType || 'salon') as BtpZoneType,
        x: r.x,
        z: r.z,
        widthM: Math.max(1, r.widthM),
        depthM: Math.max(1, r.depthM),
        floorTextureId: activeFloorTexture,
        floorColorHex: '#F3EFE6',
      }));
      const newOpenings = res.openings
        .filter((o) => newWalls[o.wallIndex])
        .map((o, i) => ({
          id: `aio-${nowId}-${i}`,
          wallId: newWalls[o.wallIndex].id,
          levelIndex: lvIdx,
          kind: (o.kind || 'door_single') as BtpOpeningKind,
          offsetRatio: Math.max(0.12, Math.min(0.88, o.offsetRatio || 0.5)),
          widthM: Math.max(0.7, o.widthM || 1.0),
          heightM: o.kind?.startsWith('window') ? 1.3 : 2.15,
          sillHeightM: o.kind === 'window_standard' ? 0.9 : 0,
          frameColorHex: '#334155',
        }));

      setProject((prev) => ({
        ...prev,
        walls: [...prev.walls, ...newWalls],
        rooms: [...prev.rooms, ...newRooms],
        openings: [...prev.openings, ...newOpenings],
      }));
      setNotice(res.notice);
      if (onRefreshWorkspace && res.creditsCharged > 0) void onRefreshWorkspace();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Extraction IA impossible.');
    } finally {
      setAiSketchBusy(false);
    }
  };

  const handleApplyVillaTemplate = (floors: number) => {
    const built = buildVillaTemplateElements(floors);
    setProject((prev) => ({
      ...prev,
      activeLevelIndex: 0,
      ...built,
    }));
    setNotice(`Structure R+${Math.max(0, floors - 1)} (${floors} niveau(x)) générée avec murs, poteaux, dalles, escaliers, toit et plomberie !`);
  };

  const handleAddOrUpdateRoof = () => {
    const topLv = project.levels[project.levels.length - 1]?.index ?? 0;
    const xs = project.walls.flatMap((w) => [w.x1, w.x2]);
    const zs = project.walls.flatMap((w) => [w.z1, w.z2]);
    const minX = xs.length ? Math.min(...xs) : -5;
    const maxX = xs.length ? Math.max(...xs) : 5;
    const minZ = zs.length ? Math.min(...zs) : -4;
    const maxZ = zs.length ? Math.max(...zs) : 4;

    setProject((prev) => ({
      ...prev,
      showRoofs: true,
      roofs: [
        {
          id: `roof-${Date.now().toString(36)}`,
          levelIndex: topLv,
          style: roofStyle,
          covering: roofCovering,
          colorHex: roofColorHex,
          x: (minX + maxX) / 2,
          z: (minZ + maxZ) / 2,
          widthM: Math.max(4, maxX - minX + 0.4),
          depthM: Math.max(4, maxZ - minZ + 0.4),
          pitchDeg: 22,
          overhangM: 0.45,
        },
      ],
    }));
    setNotice(`Toiture (${roofStyle} · ${roofCovering}) générée sur le dernier étage !`);
  };

  const handlePlaceAssetWithGate = async (catalogId: string) => {
    const item = BTP_ASSET_CATALOG.find((a) => a.id === catalogId);
    if (!item) return;
    const effectiveTier = resolveEffectiveAssetTier(item, pricing);
    if (effectiveTier === 'interior_pack') {
      const ok = await requestUnlockFeature('assetPackInterior', interiorPackCost);
      if (!ok) return;
    } else if (effectiveTier === 'premium_exterior') {
      const ok = await requestUnlockFeature('assetPackPremiumExterior', exteriorPackCost);
      if (!ok) return;
    }
    setActiveAssetCatalogId(catalogId);
    setProject((prev) => ({
      ...prev,
      assets: [
        ...prev.assets,
        {
          id: `ast-${Date.now().toString(36)}`,
          levelIndex: prev.activeLevelIndex,
          catalogId: item.id,
          category: item.category,
          label: item.label,
          x: (Math.random() - 0.5) * 3,
          y: 0,
          z: (Math.random() - 0.5) * 3,
          rotationDeg: 0,
          scale: 1,
          colorHex: item.defaultColorHex,
        },
      ],
    }));
    setNotice(`Asset 3D « ${item.label} » ajouté au niveau actif !`);
  };

  const handleUploadCustom3DAsset = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ok = await requestUnlockFeature('glbCustomImport', glbImportCost);
    if (!ok) {
      e.target.value = '';
      return;
    }
    const ext = file.name.toLowerCase().endsWith('.obj') ? 'obj' : file.name.toLowerCase().endsWith('.gltf') ? 'gltf' : 'glb';
    setErrorMsg(null);
    try {
      const uploaded = await uploadStudioAssetToR2(organizationId, file, file.name);
      setProject((prev) => ({
        ...prev,
        assets: [
          ...prev.assets,
          {
            id: `glb-${Date.now().toString(36)}`,
            levelIndex: prev.activeLevelIndex,
            catalogId: 'custom_glb',
            category: 'custom_glb',
            label: file.name.slice(0, 28),
            x: 0,
            y: 0,
            z: 0,
            rotationDeg: 0,
            scale: 1,
            colorHex: '#94A3B8',
            customModelName: file.name,
            customModelFormat: ext,
            customModelUrl: uploaded.assetUrl,
          },
        ],
      }));
      setNotice(`Modèle 3D stocké sur Cloudflare R2 (${file.name}) et posé sur la scène !`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Téléversement du modèle 3D impossible.');
    } finally {
      e.target.value = '';
    }
  };

  const bom = useMemo(() => calculateBtpProjectBom(project), [project]);

  const whatsappBomPitch = [
    `📐 *Étude Architecture & Quantitatif BTP : ${project.name}*`,
    `📍 Pays : ${project.country} (${project.city}) · ${project.levels.length} niveau(x)`,
    `• Surface plancher : *${bom.totalFloorAreaM2} m²* | Surface murs nette : *${bom.totalWallSurfaceNetM2} m²*`,
    `• Ciment 50kg : *${bom.cementBags50kg} sacs*`,
    `• Fers à béton (12m) : *${bom.rebarBars12mTotal} barres* (Ø6:${bom.rebarBreakdown.phi6}, Ø8:${bom.rebarBreakdown.phi8}, Ø10:${bom.rebarBreakdown.phi10}, Ø12:${bom.rebarBreakdown.phi12}) + ${bom.rebarBreakdown.bindingWireKg} kg fil`,
    `• Agglos/Briques : *${bom.aggloBlocksCount} u* · Sable : ${bom.sandM3} m³ · Gravier : ${bom.gravelM3} m³`,
    `• Matériaux estimés : *${bom.materialTotalXof.toLocaleString('fr-FR')} FCFA*`,
    `• Main-d’œuvre estimée : *${bom.laborEstimateXof.toLocaleString('fr-FR')} FCFA*`,
    `✅ *Budget Global Estimé : ${bom.grandTotalXof.toLocaleString('fr-FR')} FCFA*`,
  ].join('\n');

  const currentPrices = project.marketPrices || getCountryBaselinePrices(project.country);

  const updateMarketPriceField = (field: keyof BtpCountryMarketPrices, val: number) => {
    setProject((prev) => ({
      ...prev,
      marketPrices: {
        ...(prev.marketPrices || getCountryBaselinePrices(prev.country)),
        [field]: Math.max(0, val),
      },
    }));
  };

  return (
    <div className="space-y-4">
      {/* Main Top Project Bar + Sub-mode Tabs */}
      <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              value={project.name}
              onChange={(e) => setProject({ ...project, name: e.target.value })}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-bold text-slate-900 dark:text-slate-100 w-52"
              placeholder="Nom du projet..."
            />
            <select
              value={project.country}
              onChange={(e) => {
                const c = e.target.value;
                const base = getCountryBaselinePrices(c);
                setProject({ ...project, country: c, city: base.city, marketPrices: base });
              }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
            >
              {BTP_COUNTRY_BASELINES.map((c) => (
                <option key={c.country} value={c.country}>
                  {c.country}
                </option>
              ))}
            </select>
            <input
              value={project.city}
              onChange={(e) => setProject({ ...project, city: e.target.value })}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 w-28"
              placeholder="Ville"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => handleApplyVillaTemplate(templateFloors)}
              className="px-2.5 py-1.5 rounded-lg border border-sky-300 dark:border-sky-700 bg-sky-50 dark:bg-sky-950/30 text-sky-800 dark:text-sky-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              Générer Structure R+{Math.max(0, templateFloors - 1)}
            </button>
            <select
              value={templateFloors}
              onChange={(e) => setTemplateFloors(Number(e.target.value))}
              className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
              title="Nombre d'étages du gabarit"
            >
              <option value={1}>RDC</option>
              <option value={2}>R+1</option>
              <option value={3}>R+2</option>
              <option value={4}>R+3</option>
              <option value={5}>R+4</option>
            </select>

            <button
              type="button"
              disabled={savingProject}
              onClick={() => void handleSaveProject()}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {savingProject ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Sauvegarder
            </button>
          </div>
        </div>

        {/* Navigation Pills */}
        <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
          {[
            { id: 'architect', label: 'Architecte 2D↔3D & Assets', icon: Building2 },
            {
              id: 'painter',
              label:
                painterProCost > 0 && !isFeatureUnlocked('painterProArsenal', painterProCost)
                  ? `Arsenal Peintre 3D Pro (${painterProCost} cr.)`
                  : 'Arsenal Peintre 3D Pro',
              icon: PaintBucket,
            },
            { id: 'bom', label: 'Ciment, Fers, Outils & Prix Pays', icon: Calculator },
            { id: 'projects', label: `Mes Projets (${savedProjects.length})`, icon: FolderOpen },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={async () => {
                if (id === 'painter' && !isFeatureUnlocked('painterProArsenal', painterProCost)) {
                  const ok = await requestUnlockFeature('painterProArsenal', painterProCost);
                  if (!ok) return;
                }
                setMainTab(id as typeof mainTab);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                mainTab === id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {notice && (
          <div className="px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200">
            {notice}
          </div>
        )}
        {errorMsg && (
          <div className="px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200">
            {errorMsg}
          </div>
        )}
      </div>

      {/* ================= TAB 1 : ARCHITECTE 2D↔3D BIM ================= */}
      {mainTab === 'architect' && (
        <div className="space-y-4">
          {/* View Layout Switcher & Quick Stats */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              {[
                { id: 'split', label: 'Vue Mixte 2D + 3D' },
                { id: '2d', label: 'Plan 2D CAD Plein Écran' },
                { id: '3d', label: 'Rendu 3D Plein Écran' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setViewSplit(m.id as typeof viewSplit)}
                  className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                    viewSplit === m.id
                      ? 'bg-slate-900 dark:bg-sky-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
              <span><strong>{project.walls.length}</strong> murs</span>
              <span><strong>{project.rooms.length}</strong> pièces ({bom.totalFloorAreaM2} m²)</span>
              <span><strong>{project.assets.length}</strong> objets 3D</span>
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={project.showPipesXray}
                  onChange={(e) => setProject({ ...project, showPipesXray: e.target.checked })}
                />
                Tuyaux Rayon-X
              </label>
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={project.showRoofs}
                  onChange={(e) => setProject({ ...project, showRoofs: e.target.checked })}
                />
                Afficher Toiture
              </label>
            </div>
          </div>

          {/* 2D CAD & 3D WebGL Viewports */}
          <div className={`grid gap-4 ${viewSplit === 'split' ? 'grid-cols-1 xl:grid-cols-12' : 'grid-cols-1'}`}>
            {viewSplit !== '3d' && (
              <div className={viewSplit === 'split' ? 'xl:col-span-6' : ''}>
                <BtpCad2DEditor
                  organizationId={organizationId}
                  project={project}
                  onChangeProject={setProject}
                  activeWallType={activeWallType}
                  activeWallTexture={activeWallTexture}
                  activePaintHex={activePaintHex}
                  activeZoneType={activeZoneType}
                  activeOpeningKind={activeOpeningKind}
                  activePipeSystem={activePipeSystem}
                  activeAssetCatalogId={activeAssetCatalogId}
                  aiSketchCostCredits={aiSketchCost}
                  aiSketchBusy={aiSketchBusy}
                  onTriggerAiSketch={handleTriggerAiSketch}
                  onSelectWallOrRoom={(kind, id) => {
                    if (kind === 'wall') setSelectedWallId(id);
                    if (kind === 'room') setSelectedRoomId(id);
                  }}
                />
              </div>
            )}

            {viewSplit !== '2d' && (
              <div className={viewSplit === 'split' ? 'xl:col-span-6' : ''}>
                <BtpScene3DViewport
                  project={project}
                  ultraRealisticEnabled={ultra3D}
                  hdCostCredits={hdCost}
                  hdUnlocked={isFeatureUnlocked('hdRealisticMode', hdCost)}
                  onToggleUltraRealistic={async () => {
                    if (!ultra3D && !isFeatureUnlocked('hdRealisticMode', hdCost)) {
                      const ok = await requestUnlockFeature('hdRealisticMode', hdCost);
                      if (!ok) return;
                    }
                    setUltra3D((v) => !v);
                  }}
                  clickPaintMode={clickPaint3D}
                  onToggleClickPaintMode={() => setClickPaint3D((v) => !v)}
                  onClickWallIn3D={(wallId) => {
                    setSelectedWallId(wallId);
                    if (clickPaint3D) {
                      setProject((prev) => ({
                        ...prev,
                        walls: prev.walls.map((w) =>
                          w.id === wallId
                            ? { ...w, paintHex: activePaintHex, textureId: activeWallTexture }
                            : w,
                        ),
                      }));
                    }
                  }}
                  onClickRoomIn3D={(roomId) => {
                    setSelectedRoomId(roomId);
                    if (clickPaint3D) {
                      const preset = BTP_TEXTURE_PRESETS.find((t) => t.id === activeFloorTexture);
                      setProject((prev) => ({
                        ...prev,
                        rooms: prev.rooms.map((r) =>
                          r.id === roomId
                            ? { ...r, floorTextureId: activeFloorTexture, floorColorHex: preset?.baseHex || r.floorColorHex }
                            : r,
                        ),
                      }));
                    }
                  }}
                  heightClass={viewSplit === '3d' ? 'h-[580px]' : 'h-[520px]'}
                />
              </div>
            )}
          </div>

          {/* Architectural Palette, Textures, 3D Assets, Roof & Lighting Studio */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs">
            <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
              {[
                { id: 'structure', label: 'Murs, Pièces, Ouvertures & Réseaux', icon: Layers },
                { id: 'materials', label: 'Couleurs & Textures PBR (18+ familles)', icon: PaintBucket },
                { id: 'assets', label: 'Catalogue Assets 3D & Import .GLB/.OBJ', icon: Box },
                { id: 'roof_lights', label: 'Toitures, Soleil & Éclairages', icon: Lightbulb },
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setInspectorTab(id as typeof inspectorTab)}
                  className={`px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    inspectorTab === id
                      ? 'bg-slate-900 dark:bg-sky-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {inspectorTab === 'structure' && (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold">Type de Mur à tracer</span>
                  <select
                    value={activeWallType}
                    onChange={(e) => setActiveWallType(e.target.value as BtpWallMaterialType)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="agglos_15">Agglos / Parpaing 15 cm</option>
                    <option value="agglos_20">Agglos Porteur 20 cm</option>
                    <option value="brique_rouge">Brique Rouge Terre Cuite</option>
                    <option value="beton_arme">Béton Armé Banché</option>
                    <option value="placo_ba13">Cloison Placo BA13</option>
                    <option value="pierre">Mur Pierre de Taille</option>
                    <option value="bois">Ossature / Bardage Bois</option>
                    <option value="verre">Baie / Mur Rideau Vitré</option>
                    <option value="cloture">Mur de Clôture Extérieure</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold">Pièce / Zone Extérieure</span>
                  <select
                    value={activeZoneType}
                    onChange={(e) => setActiveZoneType(e.target.value as BtpZoneType)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="salon">Salon / Séjour</option>
                    <option value="chambre">Chambre</option>
                    <option value="cuisine">Cuisine</option>
                    <option value="douche">Douche / Salle d’eau</option>
                    <option value="bureau">Bureau</option>
                    <option value="veranda">Véranda couverte</option>
                    <option value="terrasse">Terrasse</option>
                    <option value="balcon">Balcon étage</option>
                    <option value="cour">Cour pavée</option>
                    <option value="jardin">Jardin / Gazon</option>
                    <option value="piscine">Piscine</option>
                    <option value="garage">Garage</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold">Ouverture à insérer</span>
                  <select
                    value={activeOpeningKind}
                    onChange={(e) => setActiveOpeningKind(e.target.value as BtpOpeningKind)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="door_single">Porte simple (0.95m)</option>
                    <option value="door_double">Double porte entrée (1.8m)</option>
                    <option value="window_standard">Fenêtre standard (1.4m)</option>
                    <option value="window_bay">Baie vitrée panoramique (1.8m)</option>
                    <option value="garage_door">Porte de garage (3.0m)</option>
                    <option value="gate_portal">Portail clôture (3.0m)</option>
                    <option value="arch">Arche ouverte</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold">Réseau Tuyau MEP</span>
                  <select
                    value={activePipeSystem}
                    onChange={(e) => setActivePipeSystem(e.target.value as BtpPipeElement['system'])}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="eau_potable">Eau potable (Bleu Ø25mm)</option>
                    <option value="evacuation_pvc">Évacuation PVC (Gris Ø100mm)</option>
                    <option value="electrique">Gaine électrique (Jaune)</option>
                    <option value="clim">Liaison Frigo/Clim (Vert)</option>
                  </select>
                </label>

                <div className="md:col-span-4 flex flex-wrap items-center gap-4 pt-1 text-[11px] text-slate-600 dark:text-slate-300">
                  <label className="inline-flex items-center gap-1.5">
                    Largeur terrain (m):
                    <input
                      type="number"
                      min={6}
                      max={120}
                      value={project.plotWidthM}
                      onChange={(e) => setProject({ ...project, plotWidthM: Number(e.target.value) })}
                      className="w-16 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    Profondeur terrain (m):
                    <input
                      type="number"
                      min={6}
                      max={120}
                      value={project.plotDepthM}
                      onChange={(e) => setProject({ ...project, plotDepthM: Number(e.target.value) })}
                      className="w-16 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                    />
                  </label>
                  {(selectedWallId || selectedRoomId) && (
                    <span className="text-sky-700 dark:text-sky-300 font-semibold">
                      Élément actif prêt à peindre au clic en 3D ou depuis l’onglet Couleurs &amp; Textures.
                    </span>
                  )}
                </div>
              </div>
            )}

            {inspectorTab === 'materials' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold">Couleur &amp; Texture Murs (Pinceau 3D)</span>
                    <input
                      type="color"
                      value={activePaintHex}
                      onChange={(e) => setActivePaintHex(e.target.value)}
                      className="w-8 h-6 rounded border cursor-pointer"
                    />
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {BTP_PAINT_SWATCHES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setActivePaintHex(s.hex)}
                        title={s.label}
                        className={`h-7 rounded border-2 cursor-pointer ${
                          activePaintHex.toUpperCase() === s.hex.toUpperCase()
                            ? 'border-slate-950 dark:border-amber-400'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                        style={{ backgroundColor: s.hex }}
                      />
                    ))}
                  </div>
                  <select
                    value={activeWallTexture}
                    onChange={(e) => setActiveWallTexture(e.target.value as BtpTexturePresetId)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {BTP_TEXTURE_PRESETS.filter((t) => t.category === 'mur').map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <div className="font-bold">Revêtement Sols, Carrelages, Parquets &amp; Extérieurs</div>
                  <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto">
                    {BTP_TEXTURE_PRESETS.filter((t) => t.category === 'sol' || t.category === 'exterieur').map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveFloorTexture(t.id)}
                        className={`px-2 py-1.5 rounded-lg border text-left font-medium flex items-center gap-2 cursor-pointer ${
                          activeFloorTexture === t.id
                            ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/40'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <span className="w-4 h-4 rounded shrink-0 border" style={{ backgroundColor: t.baseHex }} />
                        <span className="truncate">{t.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {inspectorTab === 'assets' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1">
                    {ASSET_CATEGORIES.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setActiveAssetCat(c.id)}
                        className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                          activeAssetCat === c.id
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>

                  <label className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-amber-500 dark:text-slate-950 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Importer .GLB/.GLTF/.OBJ ({glbImportCost === 0 ? 'Gratuit' : `${glbImportCost} cr.`})
                    <input type="file" accept=".glb,.gltf,.obj" className="hidden" onChange={(e) => void handleUploadCustom3DAsset(e)} />
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {BTP_ASSET_CATALOG.filter((a) => a.category === activeAssetCat).map((item) => {
                    const effectiveTier = resolveEffectiveAssetTier(item, pricing);
                    const featKey: BtpFeatureKey | null =
                      effectiveTier === 'interior_pack'
                        ? 'assetPackInterior'
                        : effectiveTier === 'premium_exterior'
                        ? 'assetPackPremiumExterior'
                        : null;
                    const cost =
                      featKey === 'assetPackInterior'
                        ? interiorPackCost
                        : featKey === 'assetPackPremiumExterior'
                        ? exteriorPackCost
                        : 0;
                    const unlocked = featKey ? isFeatureUnlocked(featKey, cost) : true;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={unlockBusy}
                        onClick={() => void handlePlaceAssetWithGate(item.id)}
                        className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 hover:border-sky-500 text-left space-y-1 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-slate-900 dark:text-slate-100 truncate">{item.label}</span>
                          {!unlocked && <Lock className="w-3 h-3 text-amber-500 shrink-0" />}
                        </div>
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="text-slate-500">{item.defaultWidthM}×{item.defaultDepthM}m</span>
                          <span className={cost === 0 || unlocked ? 'text-emerald-600 font-bold' : 'text-amber-600 font-bold'}>
                            {cost === 0 ? 'Gratuit' : unlocked ? 'Débloqué' : `${cost} cr.`}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {inspectorTab === 'roof_lights' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div className="font-bold">Générateur de Toiture (Tuiles, Tôle, Dalle, Pergola)</div>
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={roofStyle}
                      onChange={(e) => setRoofStyle(e.target.value as BtpRoofStyle)}
                      className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="four_slope">4 Pentes (Villa)</option>
                      <option value="two_slope">2 Pentes</option>
                      <option value="one_slope">1 Pente Moderne</option>
                      <option value="flat_dalle">Toit Dalle Plate</option>
                      <option value="pergola">Pergola</option>
                    </select>
                    <select
                      value={roofCovering}
                      onChange={(e) => setRoofCovering(e.target.value as BtpRoofCovering)}
                      className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="tuiles_terre">Tuiles Terre Cuite</option>
                      <option value="tole_bac_acier">Tôle Bac Acier</option>
                      <option value="dalle_beton">Dalle Béton</option>
                      <option value="bois_pergola">Bois Pergola</option>
                    </select>
                    <input
                      type="color"
                      value={roofColorHex}
                      onChange={(e) => setRoofColorHex(e.target.value)}
                      className="w-full h-8 rounded border cursor-pointer"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddOrUpdateRoof}
                    className="w-full py-1.5 rounded-lg bg-slate-900 dark:bg-sky-700 text-white font-semibold cursor-pointer"
                  >
                    Appliquer cette toiture sur le bâtiment
                  </button>
                </div>

                <div className="space-y-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div className="font-bold inline-flex items-center gap-1.5">
                    <Sun className="w-4 h-4 text-amber-500" />
                    Soleil Temps Réel &amp; Luminaires ({project.lights.length})
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span>Heure du soleil : <strong>{project.sunHour}h</strong></span>
                      <input
                        type="range"
                        min={6}
                        max={20}
                        step={0.5}
                        value={project.sunHour}
                        onChange={(e) => setProject({ ...project, sunHour: Number(e.target.value) })}
                        className="w-full"
                      />
                    </label>
                    <label className="space-y-1">
                      <span>Azimut : <strong>{project.sunAzimuthDeg}°</strong></span>
                      <input
                        type="range"
                        min={0}
                        max={360}
                        step={15}
                        value={project.sunAzimuthDeg}
                        onChange={(e) => setProject({ ...project, sunAzimuthDeg: Number(e.target.value) })}
                        className="w-full"
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setProject((prev) => ({
                        ...prev,
                        lights: [
                          ...prev.lights,
                          {
                            id: `lgt-${Date.now().toString(36)}`,
                            levelIndex: prev.activeLevelIndex,
                            kind: 'lampadaire',
                            x: (Math.random() - 0.5) * 8,
                            y: 0,
                            z: 5.8,
                            colorHex: '#FFE4B5',
                            intensity: 2.2,
                            kelvin: 3200,
                            enabled: true,
                          },
                        ],
                      }))
                    }
                    className="w-full py-1.5 rounded-lg border border-amber-400 text-amber-700 dark:text-amber-300 font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Ajouter Lampadaire / Luminaire à la scène
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 2 : ARSENAL PEINTRE 3D PRO ================= */}
      {mainTab === 'painter' && (
        <BtpPainterProView
          organizationId={organizationId}
          project={project}
          onChangeProject={setProject}
          hdCostCredits={hdCost}
          hdUnlocked={isFeatureUnlocked('hdRealisticMode', hdCost)}
          onRequestUnlockHd={() => requestUnlockFeature('hdRealisticMode', hdCost)}
          painterAiCostCredits={painterAiCost}
          aiBusy={aiBusy}
          aiError={aiError}
          aiImageResult={aiOutput?.imageDataUrl}
          onRunPainterPhotoAi={(prompt, img, accentHex) =>
            onRunAi({
              tier: 'tier2',
              mode: 'image',
              prompt,
              systemContext: `Arsenal Peintre 3D (${project.country}).`,
              imageDataUrl: img,
              accentHex,
            })
          }
          onLookupCountryPrices={() => handleLookupCountryPrices(true)}
          lookupBusy={lookupBusy}
          onCopy={onCopy}
          copiedKey={copiedKey}
          onShareToChat={onShareToChat}
        />
      )}

      {/* ================= TAB 3 : QUANTITATIF CIMENT, FERS, OUTILS & PRIX PAYS ================= */}
      {mainTab === 'bom' && (
        <div className="space-y-4 text-xs">
          {/* Live Country Search Grounding Card */}
          <div className="p-4 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1 max-w-2xl">
              <div className="font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                <Globe2 className="w-4 h-4 text-sky-600" />
                Prix Marché Construction en Direct — {project.country} ({project.city})
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">{currentPrices.summaryNote}</p>
              {currentPrices.sources.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {currentPrices.sources.map((src, i) => (
                    <a
                      key={i}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10.5px] text-sky-700 dark:text-sky-300 underline"
                    >
                      <ExternalLink className="w-3 h-3" />
                      {src.title.slice(0, 38)}
                    </a>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={lookupBusy}
              onClick={() => void handleLookupCountryPrices(true)}
              className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {lookupBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-amber-300" />}
              Rechercher prix actuels {project.country} ({marketLookupCost === 0 ? 'Gratuit' : `${marketLookupCost} cr.`})
            </button>
          </div>

          {/* Summary KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="text-[10.5px] text-slate-500">Ciment 50 kg</div>
              <div className="text-lg font-extrabold font-mono text-slate-900 dark:text-slate-100">{bom.cementBags50kg} sacs</div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="text-[10.5px] text-slate-500">Fers à béton (12m)</div>
              <div className="text-lg font-extrabold font-mono text-slate-900 dark:text-slate-100">{bom.rebarBars12mTotal} barres</div>
              <div className="text-[10px] text-slate-500">Ø6:{bom.rebarBreakdown.phi6} Ø8:{bom.rebarBreakdown.phi8} Ø10:{bom.rebarBreakdown.phi10} Ø12:{bom.rebarBreakdown.phi12}</div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="text-[10.5px] text-slate-500">Agglos / Briques</div>
              <div className="text-lg font-extrabold font-mono text-slate-900 dark:text-slate-100">{bom.aggloBlocksCount} u</div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="text-[10.5px] text-slate-500">Sable / Gravier</div>
              <div className="text-lg font-extrabold font-mono text-slate-900 dark:text-slate-100">{bom.sandM3} / {bom.gravelM3} m³</div>
            </div>
            <div className="p-3 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30">
              <div className="text-[10.5px] text-emerald-700 dark:text-emerald-300">Budget Total Estimé</div>
              <div className="text-lg font-extrabold font-mono text-emerald-800 dark:text-emerald-200">
                {bom.grandTotalXof.toLocaleString('fr-FR')} FCFA
              </div>
            </div>
          </div>

          {/* Detailed Materials & Editable Unit Prices */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
              <h4 className="font-bold text-slate-900 dark:text-slate-100 mb-3">
                Bordereau Quantitatif &amp; Coûts Détaillés
              </h4>
              {bom.lines.length === 0 ? (
                <div className="py-8 text-center text-slate-500">
                  Tracez des murs/pièces sur le plan 2D ou cliquez sur « Générer Structure » pour obtenir le quantitatif détaillé.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-[11.5px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 pr-2">Poste</th>
                      <th className="py-2 pr-2">Qté</th>
                      <th className="py-2 pr-2">P.U. (FCFA)</th>
                      <th className="py-2 text-right">Total (FCFA)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bom.lines.map((l, idx) => (
                      <tr key={idx} className="border-b border-slate-100 dark:border-slate-800/70">
                        <td className="py-2 pr-2">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{l.item}</div>
                          <div className="text-[10px] text-slate-500">{l.category} · {l.spec}</div>
                        </td>
                        <td className="py-2 pr-2 font-mono font-bold">{l.qty} {l.unit}</td>
                        <td className="py-2 pr-2 font-mono">{l.unitPriceXof.toLocaleString('fr-FR')}</td>
                        <td className="py-2 text-right font-mono font-bold">{l.totalXof.toLocaleString('fr-FR')}</td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50 dark:bg-slate-950 font-semibold">
                      <td className="py-2 pr-2">Main-d’œuvre gros œuvre &amp; second œuvre estimée</td>
                      <td className="py-2 pr-2">—</td>
                      <td className="py-2 pr-2">{currentPrices.masonDailyLaborXof.toLocaleString('fr-FR')}/j</td>
                      <td className="py-2 text-right font-mono">{bom.laborEstimateXof.toLocaleString('fr-FR')}</td>
                    </tr>
                  </tbody>
                </table>
              )}
            </div>

            <div className="lg:col-span-4 space-y-3">
              {/* Tools Checklist */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                  <Wrench className="w-4 h-4 text-amber-500" />
                  Outillage Chantier Requis
                </h4>
                <ul className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                  {bom.toolsChecklist.map((t, i) => (
                    <li key={i} className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-1">
                      <div>
                        <div className="font-semibold text-slate-800 dark:text-slate-200">{t.name}</div>
                        <div className="text-[10px] text-slate-500">{t.purpose}</div>
                      </div>
                      <span className="font-mono font-bold text-sky-600 shrink-0">×{t.qty}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Editable Local Unit Rates */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-slate-100">Ajuster vos prix locaux ({project.country})</h4>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <label>
                    Ciment 50kg
                    <input
                      type="number"
                      value={currentPrices.cementBag50kgXof}
                      onChange={(e) => updateMarketPriceField('cementBag50kgXof', Number(e.target.value))}
                      className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                    />
                  </label>
                  <label>
                    Fer 12m (moy.)
                    <input
                      type="number"
                      value={currentPrices.rebar12mBarAvgXof}
                      onChange={(e) => updateMarketPriceField('rebar12mBarAvgXof', Number(e.target.value))}
                      className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                    />
                  </label>
                  <label>
                    Agglo 15cm
                    <input
                      type="number"
                      value={currentPrices.aggloBlock15UnitXof}
                      onChange={(e) => updateMarketPriceField('aggloBlock15UnitXof', Number(e.target.value))}
                      className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                    />
                  </label>
                  <label>
                    Peinture 15L
                    <input
                      type="number"
                      value={currentPrices.paintBucket15LXof}
                      onChange={(e) => updateMarketPriceField('paintBucket15LXof', Number(e.target.value))}
                      className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onCopy('btp-bom-quote', whatsappBomPitch)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedKey === 'btp-bom-quote' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              Copier Quantitatif &amp; Devis WhatsApp
            </button>
            {onShareToChat && (
              <button
                type="button"
                onClick={() => onShareToChat(whatsappBomPitch)}
                className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Envoyer étude au chat
              </button>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 4 : MES PROJETS SAUVEGARDÉS (0 FAKE DEMO) ================= */}
      {mainTab === 'projects' && (
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-bold text-slate-900 dark:text-slate-100">
              Projets Architecture 2D↔3D &amp; Peinture Enregistrés
            </h4>
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.removeItem(draftStorageKey);
                } catch {
                  // ignore
                }
                setProject(createBlankBtpProject('Nouveau Plan BTP', project.country));
                setMainTab('architect');
              }}
              className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Nouveau projet vierge
            </button>
          </div>

          {projectsLoading ? (
            <div className="py-8 flex justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
            </div>
          ) : savedProjects.length === 0 ? (
            <div className="py-8 text-center text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
              Aucun projet sauvegardé pour le moment. Dessinez votre plan 2D, importez un croquis ou générez une structure puis cliquez sur « Sauvegarder ».
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {savedProjects.map((p) => {
                const pbom = calculateBtpProjectBom(p);
                return (
                  <div
                    key={p.id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-slate-900 dark:text-slate-100">{p.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {p.country} ({p.city}) · {p.levels.length} niveau(x) · {pbom.totalFloorAreaM2} m² ·{' '}
                        <strong>{pbom.grandTotalXof.toLocaleString('fr-FR')} FCFA</strong>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            localStorage.removeItem(draftStorageKey);
                          } catch {
                            // ignore
                          }
                          setProject(p);
                          setMainTab('architect');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-sky-600 text-white font-semibold cursor-pointer"
                      >
                        Ouvrir 3D
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteSavedProject(p.id)}
                        aria-label="Supprimer projet"
                        className="p-1.5 rounded-lg border border-rose-200 text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
