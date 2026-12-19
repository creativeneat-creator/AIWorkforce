import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crop,
  CreditCard,
  Download,
  FileCode2,
  Heart,
  HelpCircle,
  Layers,
  Loader2,
  RotateCcw,
  Ruler,
  Scissors,
  Search,
  Send,
  ShieldCheck,
  Sliders,
  Sparkles,
  Upload,
  Wallet,
  Wand2,
  X,
} from 'lucide-react';
import type { AgentRecord, SupportedLanguage, UiMode } from '../shared/types';
import {
  ARTISAN_MICRO_PACKS,
  BEAUTY_FACE_SHAPES,
  BEAUTY_HAIR_TYPES,
  BEAUTY_SKIN_TONES,
  CULTURAL_FASHION_PRESETS,
  FABRIC_CATALOG,
  FASHION_ECONOMY_TIERS,
  FASHION_GARMENT_CUTS,
  FASHION_NECKLINES,
  FASHION_OCCASIONS,
  FASHION_SIZE_MULTIPLIERS,
  FASHION_SLEEVES,
  FASHION_TIER_1_COST,
  FASHION_TIER_2_COST,
  buildFashionFlatPatternSvg,
  calculateFabricAndCost,
  generateVisagismPlan,
  type FabricMappingMode,
  type FashionGarmentCutId,
} from '../shared/fashionCatalog';
import {
  CATALOG_CULTURES,
  DEFAULT_GARMENT_SCULPT,
  SIGNATURE_FASHION_MODELS,
  TOTAL_CATALOG_MODELS,
  inventAvantGardeModel,
  searchFashionCatalog10k,
  type FashionModelOrigin,
  type GarmentSculptParams,
  type GeneratedFashionModel,
} from '../shared/fashionCatalog10k';
import { apiFetch } from '../lib/supabaseClient';
import {
  FashionMannequin3D,
  PROCEDURAL_SWATCHES,
} from './FashionMannequin3D';
import {
  FabricCropEditorModal,
  autoDetectFabricCrop,
  buildCleanFabricDataUrl,
  type CropInsets,
} from './FabricCropEditorModal';
import { GeneralPaymentModal } from './GeneralPaymentModal';

export type FashionAtelierTab =
  | 'styliste_3d'
  | 'catalogue_10k'
  | 'metrage_patron'
  | 'visagisme'
  | 'compcard';

export interface FashionAtelierStudioViewProps {
  organizationId: string;
  uiMode: UiMode;
  language: SupportedLanguage;
  agents: AgentRecord[];
  currency?: 'XOF' | 'EUR' | 'USD';
  initialTab?: FashionAtelierTab;
  embeddedInChat?: boolean;
  onShareToChat?: (summaryText: string) => void;
  onRefreshWorkspace?: () => Promise<void>;
}

interface FashionAiRenderResponse {
  imageDataUrl: string | null;
  mimeType?: string;
  modelUsed?: string | null;
  tier: 'tier1_fast_preview' | 'tier2_studio_hd';
  creditsCharged: number;
  cached?: boolean;
  fallbackMode?: boolean;
  notice?: string | null;
  stylingNotes?: string;
  whatsappPitch?: string;
}

interface VisagismPlan {
  hairstyles: string[];
  makeupLook: string[];
  nailArt: string[];
  careRoutine: string[];
  priceHintXof: string;
  whatsappPitch: string;
}

function resizeUploadedImageToDataUrl(file: File, maxDim = 768): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const srcW = img.naturalWidth || img.width || 1;
        const srcH = img.naturalHeight || img.height || 1;
        const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
        const w = Math.max(1, Math.round(srcW * scale));
        const h = Math.max(1, Math.round(srcH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(objectUrl);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Impossible de lire cette image. Utilisez JPEG, PNG ou WebP.'));
    };
    img.src = objectUrl;
  });
}

const MAPPING_MODES: Array<{ id: FabricMappingMode; label: string }> = [
  { id: 'plein_motif', label: 'Plein motif' },
  { id: 'bordure_bas', label: 'Bordure bas' },
  { id: 'bordure_col', label: 'Bordure col' },
  { id: 'centre_rosace', label: 'Rosace centrale' },
];

const FAVORITES_STORAGE_KEY = 'geniis:fashion-catalog-favorites-v1';

function convertXofPrice(xof: number, targetCurrency: 'XOF' | 'EUR' | 'USD'): number {
  if (targetCurrency === 'EUR') return Math.max(0.5, Math.round((xof / 655.957) * 100) / 100);
  if (targetCurrency === 'USD') return Math.max(0.5, Math.round((xof / 605) * 100) / 100);
  return Math.round(xof);
}

function formatAtelierPrice(xof: number, targetCurrency: 'XOF' | 'EUR' | 'USD'): string {
  const val = convertXofPrice(xof, targetCurrency);
  if (targetCurrency === 'EUR') return `${val.toFixed(2)} €`;
  if (targetCurrency === 'USD') return `$${val.toFixed(2)}`;
  return `${val.toLocaleString('fr-FR')} FCFA`;
}

export const FashionAtelierStudioView: React.FC<FashionAtelierStudioViewProps> = ({
  organizationId,
  uiMode,
  language,
  agents,
  currency = 'XOF',
  initialTab = 'styliste_3d',
  embeddedInChat = false,
  onShareToChat,
  onRefreshWorkspace,
}) => {
  const [activeTab, setActiveTab] = useState<FashionAtelierTab>(initialTab);
  const [showGuide, setShowGuide] = useState(false);
  const [activeCurrency, setActiveCurrency] = useState<'XOF' | 'EUR' | 'USD'>(currency);

  useEffect(() => {
    setActiveCurrency(currency);
  }, [currency]);

  // Sync external navigation tab hints (e.g. from Jarvis)
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Listen for Jarvis / chat direct tab switches
  useEffect(() => {
    const handler = (ev: Event) => {
      const custom = ev as CustomEvent<{ tab?: FashionAtelierTab }>;
      if (custom.detail?.tab) {
        setActiveTab(custom.detail.tab);
      }
    };
    window.addEventListener('geniis:open-fashion-tab', handler);
    return () => window.removeEventListener('geniis:open-fashion-tab', handler);
  }, []);

  // --- Shared Styliste 3D & Pagne State ---
  const [cutId, setCutId] = useState<FashionGarmentCutId>('robe_sirene');
  const [cultureId, setCultureId] = useState<string>('benin-kanvo');
  const [fabricId, setFabricId] = useState<string>('kanvo');
  const [swatchId, setSwatchId] = useState<string>('kanvo-benin');
  const [fabricImageUrl, setFabricImageUrl] = useState<string | null>(null);
  const [rawFabricImageUrl, setRawFabricImageUrl] = useState<string | null>(null);
  const [fabricCropInsets, setFabricCropInsets] = useState<CropInsets>({ top: 0, bottom: 0, left: 0, right: 0 });
  const [fabricSeamless, setFabricSeamless] = useState<boolean>(true);
  const [cropAutoNotice, setCropAutoNotice] = useState<string | null>(null);
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [fabricFileName, setFabricFileName] = useState<string | null>(null);
  const [occasion, setOccasion] = useState<string>(FASHION_OCCASIONS[0]);
  const [sizeCode, setSizeCode] = useState<string>('M');
  const [neckline, setNeckline] = useState<string>(FASHION_NECKLINES[0]);
  const [sleeves, setSleeves] = useState<string>(FASHION_SLEEVES[2]);
  const [mappingMode, setMappingMode] = useState<FabricMappingMode>('plein_motif');
  const [patternScale, setPatternScale] = useState<number>(1.2);
  const [patternOffsetY, setPatternOffsetY] = useState<number>(0.15);
  const [accentColor, setAccentColor] = useState<string>('#D4AF37');
  const [watermarkText, setWatermarkText] = useState<string>('Atelier Cotonou');
  const [customNotes, setCustomNotes] = useState<string>('');
  const [refinementDirective, setRefinementDirective] = useState<string>('');
  const [sculpt, setSculpt] = useState<GarmentSculptParams>(DEFAULT_GARMENT_SCULPT);
  const [studioPanelTab, setStudioPanelTab] = useState<'fabric_cut' | 'sculpt' | 'motif_ai'>('fabric_cut');
  const [mobileCompact3D, setMobileCompact3D] = useState<boolean>(false);
  const [activeCatalogModel, setActiveCatalogModel] = useState<GeneratedFashionModel | null>(null);

  // --- 10 800+ Catalog & Fusion State ---
  const [catSearch, setCatSearch] = useState('');
  const [catOrigin, setCatOrigin] = useState<'all' | FashionModelOrigin | 'signature' | 'favorites'>('signature');
  const [catCountry, setCatCountry] = useState('ALL');
  const [catGender, setCatGender] = useState<'all' | 'femme' | 'homme' | 'mixte'>('all');
  const [catDifficulty, setCatDifficulty] = useState<'all' | 'accessible' | 'intermediaire' | 'haute_couture'>('all');
  const [catPage, setCatPage] = useState(1);
  const [fusionA, setFusionA] = useState('BJ');
  const [fusionB, setFusionB] = useState('JP');
  const [fusionSeed, setFusionSeed] = useState(2026);
  const [inventedModel, setInventedModel] = useState<GeneratedFashionModel | null>(null);
  const [favoriteIndices, setFavoriteIndices] = useState<number[]>(() => {
    try {
      const saved = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.filter((n) => typeof n === 'number');
      }
    } catch {
      // ignore storage errors
    }
    return SIGNATURE_FASHION_MODELS.slice(0, 2).map((m) => m.index);
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favoriteIndices));
    } catch {
      // ignore storage errors
    }
  }, [favoriteIndices]);

  // --- Real Platform Payment Modal (Card / Mobile Money / Bank / Crypto) ---
  const [paymentModalPack, setPaymentModalPack] = useState<(typeof ARTISAN_MICRO_PACKS)[number] | null>(null);

  // --- Métrage & Devis Overrides ---
  const [hasMatchingPattern, setHasMatchingPattern] = useState(true);
  const [marginPercent, setMarginPercent] = useState<number>(55);
  const [customFabricPrice, setCustomFabricPrice] = useState<string>('');
  const [customLaborPrice, setCustomLaborPrice] = useState<string>('');

  // --- AI Render State (Tier 1 / Tier 2) ---
  const [renderBusyTier, setRenderBusyTier] = useState<'tier1_fast_preview' | 'tier2_studio_hd' | null>(null);
  const [confirmingHd, setConfirmingHd] = useState(false);
  const [renderResult, setRenderResult] = useState<FashionAiRenderResponse | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const capture3DRef = useRef<(() => string) | null>(null);

  // --- Visagisme State ---
  const [clientPhotoUrl, setClientPhotoUrl] = useState<string | null>(null);
  const [faceShape, setFaceShape] = useState('ovale');
  const [hairType, setHairType] = useState('tresses_protectrices');
  const [skinTone, setSkinTone] = useState('chocolat_dore');
  const [beautyOccasion, setBeautyOccasion] = useState('Mariage coutumier / Dot');
  const [outfitColors, setOutfitColors] = useState('Indigo & Or');
  const [visagismBusy, setVisagismBusy] = useState(false);
  const [visagismPlan, setVisagismPlan] = useState<VisagismPlan>(() =>
    generateVisagismPlan({
      faceShape: 'ovale',
      hairType: 'tresses_protectrices',
      skinTone: 'chocolat_dore',
      occasion: 'Mariage coutumier / Dot',
      outfitColors: 'Indigo & Or',
    }),
  );

  // --- CompCard Mannequin State ---
  const [modelName, setModelName] = useState('Aïcha K.');
  const [modelAgency, setModelAgency] = useState('Studio Éclat Cotonou');
  const [modelCategory, setModelCategory] = useState('Haute Couture · Beauté · Podium');
  const [modelCity, setModelCity] = useState('Cotonou / Paris');
  const [modelHeight, setModelHeight] = useState('1m78');
  const [modelMeasures, setModelMeasures] = useState('84 / 61 / 92');
  const [modelShoes, setModelShoes] = useState('39 EU');
  const [modelLanguages, setModelLanguages] = useState('FR · EN · Fon');
  const [modelRates, setModelRates] = useState('Sur devis · Droits à l’image inclus');
  const [modelPhotoUrl, setModelPhotoUrl] = useState<string | null>(null);
  const compCardCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const selectedCut = useMemo(
    () => FASHION_GARMENT_CUTS.find((c) => c.id === cutId) || FASHION_GARMENT_CUTS[0],
    [cutId],
  );
  const selectedCulture = useMemo(
    () => CULTURAL_FASHION_PRESETS.find((c) => c.id === cultureId) || CULTURAL_FASHION_PRESETS[0],
    [cultureId],
  );
  const selectedFabric = useMemo(
    () => FABRIC_CATALOG.find((f) => f.id === fabricId) || FABRIC_CATALOG[0],
    [fabricId],
  );

  const fashionAgentsCount = useMemo(
    () =>
      agents.filter((a) =>
        /(coutur|stylis|mode|pagne|coiff|tress|esth[ée]t|maquill|ongl|mannequin|casting|beauté|beaute)/i.test(
          `${a.roleTitle} ${a.department}`,
        ),
      ).length,
    [agents],
  );

  const calc = useMemo(
    () =>
      calculateFabricAndCost({
        cutId,
        fabricId,
        sizeCode,
        marginPercent,
        hasMatchingPattern,
        customFabricPricePerMeterXof: Number(customFabricPrice) > 0 ? Number(customFabricPrice) : undefined,
        customLaborXof: Number(customLaborPrice) > 0 ? Number(customLaborPrice) : undefined,
      }),
    [cutId, fabricId, sizeCode, marginPercent, hasMatchingPattern, customFabricPrice, customLaborPrice],
  );

  const flatPatternSvg = useMemo(
    () =>
      buildFashionFlatPatternSvg({
        cutId,
        title: selectedCut.label,
        countryLabel: selectedCulture.countryName,
        fabricLabel: selectedFabric.label,
        occasion,
        sizeCode,
        neckline,
        sleeves,
        accentColor,
        watermark: watermarkText,
        calc,
      }),
    [cutId, selectedCut, selectedCulture, selectedFabric, occasion, sizeCode, neckline, sleeves, accentColor, watermarkText, calc],
  );

  const flatPatternPreviewUrl = useMemo(
    () => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(flatPatternSvg)}`,
    [flatPatternSvg],
  );

  const defaultWhatsappPitch = useMemo(
    () =>
      `Bonjour ✨ Voici votre proposition « ${selectedCut.label} » (${selectedCulture.countryName} · ${selectedFabric.label}, taille ${sizeCode}).\n` +
      `Métrage conseillé : ${calc.metersNeeded} m (${calc.pagnes6Yards} pagne${calc.pagnes6Yards > 1 ? 's' : ''} de 6 yds).\n` +
      `Prix estimatif : ${calc.recommendedSellingPriceXof.toLocaleString('fr-FR')} FCFA (~${calc.recommendedSellingPriceEur} €) · Acompte 50 % : ${calc.recommendedDepositXof.toLocaleString('fr-FR')} FCFA.\n` +
      `Souhaitez-vous valider cette maquette pour lancer la coupe ?`,
    [selectedCut, selectedCulture, selectedFabric, sizeCode, calc],
  );

  const handleCaptureReady = useCallback((fn: () => string) => {
    capture3DRef.current = fn;
  }, []);

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard may be restricted in some preview iframes
    }
  };

  const catalogResult = useMemo(
    () =>
      searchFashionCatalog10k({
        search: catSearch,
        origin: catOrigin === 'favorites' ? 'all' : catOrigin,
        countryCode: catCountry,
        gender: catGender,
        difficulty: catDifficulty,
        favoriteIndices,
        onlyFavorites: catOrigin === 'favorites',
        page: catPage,
        pageSize: 18,
      }),
    [catSearch, catOrigin, catCountry, catGender, catDifficulty, favoriteIndices, catPage],
  );

  const toggleFavorite = (idx: number) => {
    setFavoriteIndices((prev) =>
      prev.includes(idx) ? prev.filter((item) => item !== idx) : [idx, ...prev],
    );
  };

  const applyCatalogModelTo3D = (model: GeneratedFashionModel) => {
    setActiveCatalogModel(model);
    setCutId(model.baseCutId);
    const matchedPreset = CULTURAL_FASHION_PRESETS.find((c) => c.countryCode === model.countryCode);
    if (matchedPreset) setCultureId(matchedPreset.id);
    setFabricId(model.fabricId);
    if (!fabricImageUrl) setSwatchId(model.swatchId);
    setOccasion(model.occasion);
    setNeckline(model.neckline);
    setSleeves(model.sleeves);
    setAccentColor(model.accentHex);
    setSculpt({ ...DEFAULT_GARMENT_SCULPT, ...model.sculpt });
    setCustomNotes(
      `${model.name} (${model.refCode}) — ${model.architectureLabel}. ${model.finishLabel}. ${model.story}`,
    );
    setStudioPanelTab('sculpt');
    setActiveTab('styliste_3d');
  };

  const handleFabricUpload = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    setRenderError(null);
    setCropAutoNotice(null);
    try {
      const rawDataUrl = await resizeUploadedImageToDataUrl(file, 900);
      setRawFabricImageUrl(rawDataUrl);
      setFabricFileName(file.name);

      // Smart automatic border detection & seamless cleanup on upload
      const img = new Image();
      img.onload = () => {
        const detected = autoDetectFabricCrop(img);
        setFabricCropInsets(detected);
        const cleanUrl = buildCleanFabricDataUrl(img, detected, [], true, 512);
        setFabricImageUrl(cleanUrl);
        // Already mirrored 2x2 by buildCleanFabricDataUrl — prevent double mirroring in 3D
        setFabricSeamless(false);
        const trimmedAny =
          detected.top > 0 || detected.bottom > 0 || detected.left > 0 || detected.right > 0;
        if (trimmedAny) {
          setCropAutoNotice(
            `Bordures rognées automatiquement (H:${Math.round(detected.top * 100)}% B:${Math.round(detected.bottom * 100)}% G:${Math.round(detected.left * 100)}% D:${Math.round(detected.right * 100)}%).`,
          );
        } else {
          setCropAutoNotice('Tissu prêt en raccord sans couture. Pagne incliné ou texte de bordure ? Ouvrez l’éditeur libre.');
        }
      };
      img.onerror = () => {
        setFabricImageUrl(rawDataUrl);
      };
      img.src = rawDataUrl;
    } catch (err: any) {
      setRenderError(err?.message || 'Impossible de charger la photo de pagne.');
    }
    ev.target.value = '';
  };

  const handleDownloadPatternSvg = () => {
    const blob = new Blob([flatPatternSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `patron-geniis-${cutId}-${sizeCode.toLowerCase()}.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownload3DPng = () => {
    const url = capture3DRef.current?.() || '';
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `maquette-3d-${cutId}-${selectedCulture.countryCode.toLowerCase()}.png`;
    a.click();
  };

  const handleRequestAiRender = async (
    tier: 'tier1_fast_preview' | 'tier2_studio_hd',
    confirmedPaidRender = false,
    extraRefinement?: string,
  ) => {
    setRenderBusyTier(tier);
    setRenderError(null);
    setConfirmingHd(false);
    try {
      const res = await apiFetch<FashionAiRenderResponse>('/api/fashion/render', {
        method: 'POST',
        skipConfirm: true,
        body: JSON.stringify({
          organizationId,
          tier,
          cutId,
          fabricId,
          cultureId,
          occasion,
          sizeCode,
          neckline,
          sleeves,
          gender: selectedCut.gender,
          customNotes: customNotes.trim() || undefined,
          watermarkText: tier === 'tier1_fast_preview' ? watermarkText.trim() : undefined,
          fabricImageDataUrl: fabricImageUrl || null,
          confirmedPaidRender,
          accentColor,
          sculpt,
          modelRef: activeCatalogModel?.refCode,
          modelName: activeCatalogModel?.name,
          refinementInstruction: (extraRefinement ?? refinementDirective).trim() || undefined,
        }),
      });
      setRenderResult(res);
      if (res.creditsCharged > 0 && onRefreshWorkspace) {
        await onRefreshWorkspace();
      }
    } catch (err: any) {
      setRenderError(err?.message || 'Erreur lors de la génération IA mode.');
    } finally {
      setRenderBusyTier(null);
    }
  };

  const handleRunVisagism = async () => {
    setVisagismBusy(true);
    try {
      const res = await apiFetch<{ plan: VisagismPlan }>('/api/fashion/visagism', {
        method: 'POST',
        skipConfirm: true,
        body: JSON.stringify({
          faceShape,
          hairType,
          skinTone,
          occasion: beautyOccasion,
          outfitColors,
        }),
      });
      if (res?.plan) setVisagismPlan(res.plan);
    } catch {
      setVisagismPlan(
        generateVisagismPlan({
          faceShape,
          hairType,
          skinTone,
          occasion: beautyOccasion,
          outfitColors,
        }),
      );
    } finally {
      setVisagismBusy(false);
    }
  };

  // Render live editorial CompCard onto canvas
  useEffect(() => {
    if (activeTab !== 'compcard') return;
    const canvas = compCardCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;

    const drawCard = (portraitImg: HTMLImageElement | null) => {
      // Cream couture background
      ctx.fillStyle = '#FAF8F5';
      ctx.fillRect(0, 0, W, H);

      // Left dark editorial panel (portrait area)
      const panelW = Math.round(W * 0.56);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, panelW, H);

      if (portraitImg) {
        const iw = portraitImg.naturalWidth || portraitImg.width || 1;
        const ih = portraitImg.naturalHeight || portraitImg.height || 1;
        const ratio = Math.max(panelW / iw, H / ih);
        const dw = iw * ratio;
        const dh = ih * ratio;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, panelW, H);
        ctx.clip();
        ctx.drawImage(portraitImg, (panelW - dw) / 2, (H - dh) / 2, dw, dh);
        ctx.restore();
      } else {
        // Minimal editorial silhouette placeholder
        const grad = ctx.createLinearGradient(0, 0, panelW, H);
        grad.addColorStop(0, '#1E293B');
        grad.addColorStop(1, '#0F172A');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, panelW, H);
        ctx.strokeStyle = 'rgba(212,175,55,0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(24, 24, panelW - 48, H - 48);
        ctx.fillStyle = 'rgba(248,250,252,0.75)';
        ctx.font = '600 18px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Importez un portrait photo', panelW / 2, H / 2 - 8);
        ctx.font = '400 12px system-ui, sans-serif';
        ctx.fillStyle = 'rgba(212,175,55,0.85)';
        ctx.fillText('Format vertical recommandé', panelW / 2, H / 2 + 16);
      }

      // Gold dividing stripe
      ctx.fillStyle = '#D4AF37';
      ctx.fillRect(panelW, 0, 5, H);

      // Right info column
      const rx = panelW + 34;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 11px ui-monospace, monospace';
      ctx.fillText('COMPCARD OFFICIELLE · CASTING', rx, 54);

      ctx.fillStyle = '#0F172A';
      ctx.font = '700 34px Georgia, serif';
      ctx.fillText((modelName || 'Nom du mannequin').slice(0, 22), rx, 102);

      ctx.fillStyle = '#B45309';
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.fillText((modelAgency || 'Indépendant(e)').slice(0, 34), rx, 128);

      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(rx, 150, W - rx - 30, 1.5);

      ctx.fillStyle = '#475569';
      ctx.font = '500 13px system-ui, sans-serif';
      ctx.fillText((modelCategory || '').slice(0, 36), rx, 182);
      ctx.fillText((modelCity || '').slice(0, 36), rx, 206);

      const specs = [
        ['TAILLE', modelHeight || '—'],
        ['MENSURATIONS', modelMeasures || '—'],
        ['POINTURE', modelShoes || '—'],
        ['LANGUES', modelLanguages || '—'],
      ];
      let sy = 262;
      for (const [k, v] of specs) {
        ctx.fillStyle = '#64748B';
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.fillText(k, rx, sy);
        ctx.fillStyle = '#0F172A';
        ctx.font = '700 16px system-ui, sans-serif';
        ctx.fillText(v.slice(0, 26), rx, sy + 22);
        sy += 56;
      }

      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(rx, H - 102, W - rx - 30, 1.5);
      ctx.fillStyle = '#64748B';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.fillText('CONDITIONS & DROITS À L’IMAGE', rx, H - 78);
      ctx.fillStyle = '#1E293B';
      ctx.font = '500 12px system-ui, sans-serif';
      ctx.fillText((modelRates || 'Sur devis').slice(0, 38), rx, H - 56);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 10px ui-monospace, monospace';
      ctx.fillText('GENIIS · STUDIO MANNEQUINAT (0 CRÉDIT)', rx, H - 28);
    };

    if (modelPhotoUrl) {
      const img = new Image();
      img.onload = () => drawCard(img);
      img.onerror = () => drawCard(null);
      img.src = modelPhotoUrl;
    } else {
      drawCard(null);
    }
  }, [
    activeTab,
    modelName,
    modelAgency,
    modelCategory,
    modelCity,
    modelHeight,
    modelMeasures,
    modelShoes,
    modelLanguages,
    modelRates,
    modelPhotoUrl,
  ]);

  const handleDownloadCompCard = () => {
    const c = compCardCanvasRef.current;
    if (!c) return;
    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = `compcard-${(modelName || 'mannequin').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
    a.click();
  };

  return (
    <div className={embeddedInChat ? 'space-y-4' : 'space-y-6 studio-enter'}>
      {/* Header */}
      {!embeddedInChat && (
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            {uiMode === 'simple'
              ? 'Atelier Mode 3D, Pagne, Beauté & Mannequinat'
              : 'Studio Haute Couture 3D · Patronage, Visagisme & CompCard'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Importez la photo d’un pagne ou tissu, adaptez la coupe selon la culture et le pays, puis travaillez à coût maîtrisé grâce à la cascade économique spéciale ateliers (Cotonou & international).
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span>Palier 0 : 0 crédit (3D + SVG + devis)</span>
            <span aria-hidden="true">·</span>
            <span>Palier 1 : 0,5 crédit (~50 FCFA)</span>
            <span aria-hidden="true">·</span>
            <span>Palier 2 : 2 crédits (confirmation requise)</span>
            {fashionAgentsCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{fashionAgentsCount} agent(s) mode/beauté actif(s)</span>
              </>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowGuide((g) => !g)}
          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 self-start lg:self-auto shrink-0"
        >
          <HelpCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          {showGuide ? 'Masquer le guide' : 'Guide rapide atelier'}
        </button>
      </div>
      )}

      {/* Collapsible Guided Workflow */}
      {showGuide && (
        <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 text-xs text-slate-800 dark:text-slate-200 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Comment utiliser l’Atelier sans gaspiller vos crédits</span>
            <button type="button" onClick={() => setShowGuide(false)} aria-label="Fermer le guide">
              <X className="w-4 h-4 text-slate-500" />
            </button>
          </div>
          <ol className="list-decimal list-inside space-y-1 text-slate-700 dark:text-slate-300">
            <li>
              <strong>Étape 1 (Gratuit · 0 cr.) :</strong> Photographiez le pagne/tissu de la cliente, choisissez le pays (ex. Bénin / Kanvo, Côte d’Ivoire / Kita, Sénégal / Bazin) et faites tourner le mannequin 3D à 360°.
            </li>
            <li>
              <strong>Étape 2 (Gratuit · 0 cr.) :</strong> Activez votre nom d’atelier en filigrane anti-copie, exportez la capture 3D PNG et le patron plat SVG avec métrage exact (en yards et pagnes de 6 yds).
            </li>
            <li>
              <strong>Étape 3 (Éco · 0,5 cr. ~50 FCFA) :</strong> Si la cliente veut une inspiration réaliste avant acompte, lancez un <em>Aperçu IA Éco</em>.
            </li>
            <li>
              <strong>Étape 4 (HD · 2 cr. après acompte) :</strong> Une fois l’acompte de 50 % versé, demandez le <em>Rendu Studio HD</em> sans filigrane.
            </li>
          </ol>
        </div>
      )}

      {/* Segmented Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80">
        {(
          [
            { id: 'styliste_3d', label: 'Styliste 3D & Pagne', icon: Sparkles },
            { id: 'catalogue_10k', label: `Catalogue ${TOTAL_CATALOG_MODELS.toLocaleString('fr-FR')}+`, icon: Layers },
            { id: 'metrage_patron', label: 'Métrage, Devis & SVG', icon: Ruler },
            { id: 'visagisme', label: 'Coiffure & Visagisme', icon: Heart },
            { id: 'compcard', label: 'Mannequinat & CompCard', icon: Camera },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 min-w-[140px] px-3 py-2 rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 ${
                active
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs border border-slate-200/80 dark:border-slate-700'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: STYLISTE 3D & PAGNE — Zero-Scroll Live Split Studio */}
      {activeTab === 'styliste_3d' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Compact 3-Tab Studio Inspector (Left on Desktop, Below Sticky 3D on Mobile) */}
            <div className="order-2 lg:order-1 lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              {/* Segmented Inspector Navigation */}
              <div className="grid grid-cols-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/60 p-1 gap-1">
                {(
                  [
                    { id: 'fabric_cut', label: 'Tissu & Coupe', icon: Scissors },
                    { id: 'sculpt', label: 'Sculpture 3D', icon: Sliders },
                    { id: 'motif_ai', label: 'Motif & IA', icon: Sparkles },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = studioPanelTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setStudioPanelTab(item.id);
                        if (item.id === 'sculpt' || item.id === 'motif_ai') {
                          setMobileCompact3D(true);
                        }
                      }}
                      className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-amber-300 shadow-2xs border border-slate-200/80 dark:border-slate-700'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-amber-600 dark:text-amber-400' : ''}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="p-4 space-y-4">
                {/* Active Catalog Model Banner (Always visible when attached) */}
                {activeCatalogModel && (
                  <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-[11px]">
                    <span className="truncate font-medium text-amber-900 dark:text-amber-200">
                      Modèle actif : {activeCatalogModel.name} ({activeCatalogModel.refCode})
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveCatalogModel(null)}
                      className="text-amber-700 dark:text-amber-400 hover:underline shrink-0 cursor-pointer"
                    >
                      Détacher
                    </button>
                  </div>
                )}

                {/* INSPECTOR TAB 1: TISSU & COUPE */}
                {studioPanelTab === 'fabric_cut' && (
                  <div className="space-y-4">
                    {/* Fabric Upload */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          Photo du pagne ou tissu
                        </label>
                        {fabricImageUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setFabricImageUrl(null);
                              setRawFabricImageUrl(null);
                              setFabricFileName(null);
                              setCropAutoNotice(null);
                              setFabricCropInsets({ top: 0, bottom: 0, left: 0, right: 0 });
                            }}
                            className="text-[11px] text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                          >
                            Retirer photo
                          </button>
                        )}
                      </div>
                      <label className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-amber-500 cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors">
                        <Upload className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span className="truncate">
                          {fabricFileName || 'Importer photo pagne / tissu (JPEG, PNG)'}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) => void handleFabricUpload(e)}
                          className="hidden"
                        />
                      </label>

                      {/* Cleaned Fabric Preview + Smart Border Cropper Button */}
                      {fabricImageUrl && rawFabricImageUrl && (
                        <div className="p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/20">
                          <div className="flex items-center gap-2.5">
                            <img
                              src={fabricImageUrl}
                              alt="Tissu nettoyé"
                              className="w-11 h-11 rounded-md object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <p className="text-[11px] font-medium text-emerald-900 dark:text-emerald-200 leading-tight truncate">
                                {cropAutoNotice || 'Bordures nettoyées automatiquement.'}
                              </p>
                              <button
                                type="button"
                                onClick={() => setCropModalOpen(true)}
                                className="inline-flex items-center gap-1.5 text-left text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline leading-snug cursor-pointer"
                              >
                                <Crop className="w-3.5 h-3.5 shrink-0" />
                                <span>Retoucher : 4 coins · Gomme · Lasso · Baguette</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-1.5">
                        {PROCEDURAL_SWATCHES.map((sw) => {
                          const active = !fabricImageUrl && swatchId === sw.id;
                          return (
                            <button
                              key={sw.id}
                              type="button"
                              onClick={() => {
                                setFabricImageUrl(null);
                                setFabricFileName(null);
                                setSwatchId(sw.id);
                              }}
                              className={`px-2 py-1.5 rounded-lg border text-left text-[11px] transition-colors cursor-pointer ${
                                active
                                  ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 font-semibold text-slate-900 dark:text-white'
                                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                              }`}
                            >
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="w-2.5 h-2.5 rounded-sm shrink-0 border border-black/15"
                                  style={{ backgroundColor: sw.base }}
                                />
                                <span className="truncate">{sw.label}</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Culture & Cut */}
                    <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Pays & Culture
                        </label>
                        <select
                          value={cultureId}
                          onChange={(e) => setCultureId(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        >
                          {CULTURAL_FASHION_PRESETS.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.countryName} · {c.countryCode}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Type de tissu
                        </label>
                        <select
                          value={fabricId}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            setFabricId(nextId);
                            const f = FABRIC_CATALOG.find((item) => item.id === nextId);
                            if (f && !fabricImageUrl) setSwatchId(f.defaultSwatchId);
                          }}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        >
                          {FABRIC_CATALOG.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1 col-span-2">
                        <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Coupe du modèle
                        </label>
                        <select
                          value={cutId}
                          onChange={(e) => {
                            const next = e.target.value as FashionGarmentCutId;
                            setCutId(next);
                            const spec = FASHION_GARMENT_CUTS.find((c) => c.id === next);
                            if (spec) setAccentColor(spec.defaultAccentHex);
                          }}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        >
                          {FASHION_GARMENT_CUTS.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.label} ({c.category})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Occasion
                        </label>
                        <select
                          value={occasion}
                          onChange={(e) => setOccasion(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        >
                          {FASHION_OCCASIONS.map((o) => (
                            <option key={o} value={o}>
                              {o}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Taille cliente
                        </label>
                        <select
                          value={sizeCode}
                          onChange={(e) => setSizeCode(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        >
                          {Object.entries(FASHION_SIZE_MULTIPLIERS).map(([k, s]) => (
                            <option key={k} value={k}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Encolure
                        </label>
                        <select
                          value={neckline}
                          onChange={(e) => setNeckline(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        >
                          {FASHION_NECKLINES.map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Manches
                        </label>
                        <select
                          value={sleeves}
                          onChange={(e) => setSleeves(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        >
                          {FASHION_SLEEVES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {selectedCulture.traditionLabel}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setStudioPanelTab('sculpt');
                          setMobileCompact3D(true);
                        }}
                        className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline shrink-0 cursor-pointer"
                      >
                        Ajuster en 3D →
                      </button>
                    </div>
                  </div>
                )}

                {/* INSPECTOR TAB 2: SCULPTURE 3D (Live beside sticky mannequin) */}
                {studioPanelTab === 'sculpt' && (
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 block">
                          Sculpture 3D en direct · 0 crédit
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Le mannequin reste visible pendant chaque réglage.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSculpt(DEFAULT_GARMENT_SCULPT)}
                        className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" /> Reset
                      </button>
                    </div>

                    {/* Quick Silhouette Presets */}
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { label: 'Sirène cintrée', patch: { waist: 0.78, hips: 1.15, hem: 1.38, length: 1.1 } },
                        { label: 'Évasée royale', patch: { waist: 0.85, hips: 1.1, hem: 1.5, pleats: 1.5 } },
                        { label: 'Asymétrique défilé', patch: { shoulders: 1.2, asymmetry: 0.34, collarHeight: 0.72 } },
                        { label: 'Midi chic', patch: { length: 0.76, beltWidth: 0.82, hem: 1.12 } },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setSculpt((prev) => ({ ...prev, ...preset.patch }))}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-amber-500 hover:bg-amber-50/70 dark:hover:bg-amber-950/30 transition-colors cursor-pointer"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>

                    {/* 10 Live Sculpt Sliders (Fit neatly without scrolling) */}
                    <div className="grid grid-cols-2 gap-x-3.5 gap-y-2.5 text-[11px] text-slate-600 dark:text-slate-400 pt-1">
                      {(
                        [
                          { key: 'shoulders', label: 'Épaules / Haut', min: 0.7, max: 1.35, step: 0.02, pct: true },
                          { key: 'bust', label: 'Buste', min: 0.75, max: 1.3, step: 0.02, pct: true },
                          { key: 'waist', label: 'Taille', min: 0.65, max: 1.35, step: 0.02, pct: true },
                          { key: 'hips', label: 'Hanches', min: 0.75, max: 1.4, step: 0.02, pct: true },
                          { key: 'hem', label: 'Bas / Évasement', min: 0.6, max: 1.55, step: 0.02, pct: true },
                          { key: 'length', label: 'Longueur', min: 0.62, max: 1.22, step: 0.02, pct: true },
                          { key: 'pleats', label: 'Ampleur plis', min: 0, max: 1.8, step: 0.05, pct: true },
                          { key: 'asymmetry', label: 'Asymétrie', min: -0.45, max: 0.45, step: 0.03, pct: false },
                          { key: 'collarHeight', label: 'Hauteur col', min: 0, max: 1.0, step: 0.05, pct: true },
                          { key: 'beltWidth', label: 'Ceinture', min: 0, max: 1.0, step: 0.05, pct: true },
                        ] as const
                      ).map((ctrl) => (
                        <label key={ctrl.key} className="space-y-1">
                          <span className="flex justify-between gap-1">
                            <span className="truncate">{ctrl.label}</span>
                            <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                              {ctrl.pct
                                ? `${Math.round(sculpt[ctrl.key] * 100)}%`
                                : `${Math.round(sculpt[ctrl.key] * 100)}°`}
                            </span>
                          </span>
                          <input
                            type="range"
                            min={ctrl.min}
                            max={ctrl.max}
                            step={ctrl.step}
                            value={sculpt[ctrl.key]}
                            onChange={(e) =>
                              setSculpt((prev) => ({
                                ...prev,
                                [ctrl.key]: Number(e.target.value),
                              }))
                            }
                            className="w-full accent-amber-600 cursor-pointer"
                          />
                        </label>
                      ))}
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 dark:text-slate-400">
                        {selectedCulture.signatureElements.slice(0, 42)}…
                      </span>
                      <button
                        type="button"
                        onClick={() => setStudioPanelTab('motif_ai')}
                        className="font-semibold text-amber-700 dark:text-amber-400 hover:underline shrink-0 cursor-pointer"
                      >
                        Motif & IA →
                      </button>
                    </div>
                  </div>
                )}

                {/* INSPECTOR TAB 3: MOTIF & IA */}
                {studioPanelTab === 'motif_ai' && (
                  <div className="space-y-3.5">
                    <div className="space-y-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 block">
                        Placement intelligent du motif
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {MAPPING_MODES.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setMappingMode(m.id)}
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                              mappingMode === m.id
                                ? 'border-slate-900 dark:border-amber-400 bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                                : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                        <span className="flex justify-between">
                          <span>Échelle motif</span>
                          <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                            {patternScale.toFixed(1)}×
                          </span>
                        </span>
                        <input
                          type="range"
                          min={0.6}
                          max={2.4}
                          step={0.1}
                          value={patternScale}
                          onChange={(e) => setPatternScale(Number(e.target.value))}
                          className="w-full accent-amber-600 cursor-pointer"
                        />
                      </label>
                      <label className="space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                        <span className="flex justify-between">
                          <span>Décalage vertical</span>
                          <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                            {Math.round(patternOffsetY * 100)}%
                          </span>
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={patternOffsetY}
                          onChange={(e) => setPatternOffsetY(Number(e.target.value))}
                          className="w-full accent-amber-600 cursor-pointer"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <label className="space-y-1 text-[11px] text-slate-700 dark:text-slate-300">
                        <span className="font-semibold">Broderie / bordure</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={accentColor}
                            onChange={(e) => setAccentColor(e.target.value)}
                            className="h-8 w-10 rounded border border-slate-300 dark:border-slate-700 bg-transparent cursor-pointer"
                          />
                          <span className="font-mono-tabular text-[11px]">{accentColor}</span>
                        </div>
                      </label>
                      <label className="space-y-1 text-[11px] text-slate-700 dark:text-slate-300">
                        <span className="font-semibold flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3 text-emerald-600" />
                          Filigrane anti-copie
                        </span>
                        <input
                          type="text"
                          value={watermarkText}
                          onChange={(e) => setWatermarkText(e.target.value.slice(0, 40))}
                          placeholder="Nom de votre atelier"
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </label>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                        Consignes couture pour l’IA
                      </label>
                      <textarea
                        rows={3}
                        value={customNotes}
                        onChange={(e) => setCustomNotes(e.target.value)}
                        placeholder="Détails sur mesure pour l’IA (ex. fente latérale discrète, perlage or, col montant)..."
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Sticky Live 3D Stage (Right on Desktop, Pinned Top on Mobile!) */}
            <div className="order-1 lg:order-2 lg:col-span-7 sticky top-0 z-20 self-start">
              <div className="p-3 sm:p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm space-y-2.5 shadow-sm lg:shadow-none">
                <div className="flex items-center justify-between gap-2 lg:hidden">
                  <span className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                    Aperçu 3D en direct · {selectedCut.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileCompact3D((v) => !v)}
                    className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 text-[10px] font-medium text-slate-600 dark:text-slate-300 shrink-0"
                  >
                    {mobileCompact3D ? 'Agrandir 3D' : 'Réduire 3D'}
                  </button>
                </div>

                <FashionMannequin3D
                  cutId={cutId}
                  fabricImageUrl={fabricImageUrl}
                  swatchId={swatchId}
                  mappingMode={mappingMode}
                  patternScale={patternScale}
                  patternOffsetY={patternOffsetY}
                  accentColor={accentColor}
                  watermarkText={watermarkText}
                  sculpt={sculpt}
                  seamlessMirror={fabricSeamless}
                  modelRefLabel={activeCatalogModel?.refCode}
                  compact={mobileCompact3D}
                  onCaptureReady={handleCaptureReady}
                />

                {/* 3-Tier Action Bar */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={handleDownloadPatternSvg}
                    className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-left space-y-0.5 transition-colors cursor-pointer"
                  >
                    <div className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <FileCode2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      Patron SVG + Devis
                    </div>
                    <div className="text-[10px] text-emerald-700 dark:text-emerald-400">
                      Palier 0 · Gratuit (0 cr.)
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={renderBusyTier !== null}
                    onClick={() => void handleRequestAiRender('tier1_fast_preview', false)}
                    className="px-2.5 py-2 rounded-lg bg-slate-900 dark:bg-sky-700 hover:opacity-95 disabled:opacity-50 text-left space-y-0.5 text-white transition-opacity cursor-pointer"
                  >
                    <div className="text-[11px] font-semibold flex items-center gap-1.5">
                      {renderBusyTier === 'tier1_fast_preview' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      )}
                      Aperçu IA Éco
                    </div>
                    <div className="text-[10px] text-slate-200">
                      Palier 1 · {FASHION_TIER_1_COST} cr. (~50 FCFA)
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={renderBusyTier !== null}
                    onClick={() => setConfirmingHd(true)}
                    className="px-2.5 py-2 rounded-lg bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-700 hover:to-amber-600 disabled:opacity-50 text-left space-y-0.5 text-slate-950 transition-colors cursor-pointer"
                  >
                    <div className="text-[11px] font-bold flex items-center gap-1.5">
                      {renderBusyTier === 'tier2_studio_hd' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <Camera className="w-3.5 h-3.5 shrink-0" />
                      )}
                      Rendu Studio HD
                    </div>
                    <div className="text-[10px] text-slate-900/90 font-medium">
                      Palier 2 · {FASHION_TIER_2_COST} cr. (~200 FCFA)
                    </div>
                  </button>
                </div>

                {/* Inline Explicit Confirmation for Paid HD Render */}
                {confirmingHd && (
                  <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                    <span className="text-amber-950 dark:text-amber-100">
                      Confirmer le rendu photoréaliste Studio HD sans filigrane ? Coût :{' '}
                      <strong>{FASHION_TIER_2_COST} crédits</strong>.
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmingHd(false)}
                        className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium"
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRequestAiRender('tier2_studio_hd', true)}
                        className="px-3 py-1 rounded-md bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold"
                      >
                        Confirmer ({FASHION_TIER_2_COST} cr.)
                      </button>
                    </div>
                  </div>
                )}

                {renderError && (
                  <div className="p-2.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300">
                    {renderError}
                  </div>
                )}

                {/* Quick Metric Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                  <span>
                    Métrage : <strong className="text-slate-900 dark:text-slate-100">{calc.metersNeeded} m</strong> ({calc.pagnes6Yards} pagne{calc.pagnes6Yards > 1 ? 's' : ''})
                  </span>
                  <span>
                    Vente :{' '}
                    <strong className="text-slate-900 dark:text-slate-100 font-mono-tabular">
                      {calc.recommendedSellingPriceXof.toLocaleString('fr-FR')} FCFA
                    </strong>{' '}
                    (~{calc.recommendedSellingPriceEur} €)
                  </span>
                  <button
                    type="button"
                    onClick={handleDownload3DPng}
                    className="text-sky-700 dark:text-sky-400 hover:underline font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> PNG 3D
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Below Split Studio: AI Render Result + WhatsApp Pitch */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* AI Render Result Panel */}
            {renderResult && (
              <div className="lg:col-span-7 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    Résultat IA · {renderResult.tier === 'tier2_studio_hd' ? 'Studio HD' : 'Aperçu Éco'}
                  </span>
                  <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                    {renderResult.cached
                      ? 'Servi depuis le cache · 0 cr.'
                      : `${renderResult.creditsCharged} crédit(s) débité(s)`}
                  </span>
                </div>
                {renderResult.notice && (
                  <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg px-3 py-2">
                    {renderResult.notice}
                  </p>
                )}
                {renderResult.imageDataUrl && (
                  <div className="space-y-2">
                    <img
                      src={renderResult.imageDataUrl}
                      alt={selectedCut.label}
                      className="w-full max-h-[420px] object-contain rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950"
                    />
                    <a
                      href={renderResult.imageDataUrl}
                      download={`geniis-${renderResult.tier}-${cutId}.png`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline"
                    >
                      <Download className="w-3.5 h-3.5" /> Télécharger le rendu
                    </a>
                  </div>
                )}
                {renderResult.stylingNotes && (
                  <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line">
                    {renderResult.stylingNotes}
                  </p>
                )}

                {/* Iterative Modification Bar (0 cr. local 3D OR paid AI refinement) */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <span className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 block">
                    Modifier ce modèle (gratuit en 3D ou avec l’IA)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: 'Évaser le bas (+15%)', sculptPatch: { hem: Math.min(1.55, sculpt.hem + 0.15) }, text: 'évaser davantage le bas de la tenue' },
                      { label: 'Cintrer la taille (-10%)', sculptPatch: { waist: Math.max(0.65, sculpt.waist - 0.1) }, text: 'cintrer davantage la taille' },
                      { label: 'Ajuster les hanches', sculptPatch: { hips: Math.min(1.4, sculpt.hips + 0.1) }, text: 'souligner et ajuster le galbe des hanches' },
                      { label: 'Rallonger en maxi', sculptPatch: { length: Math.min(1.22, sculpt.length + 0.1) }, text: 'rallonger la coupe jusqu’aux chevilles avec légère traîne' },
                      { label: 'Col montant royal', sculptPatch: { collarHeight: 0.85 }, text: 'ajouter un col montant sculpté brodé' },
                    ].map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => {
                          setSculpt((prev) => ({ ...prev, ...chip.sculptPatch }));
                          setRefinementDirective((prev) =>
                            prev ? `${prev}, ${chip.text}` : chip.text,
                          );
                        }}
                        className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[10px] font-medium hover:bg-amber-50 dark:hover:bg-amber-950/30"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={refinementDirective}
                      onChange={(e) => setRefinementDirective(e.target.value)}
                      placeholder="Ex. remonter la fente, ajouter manches ballon, élargir les épaules..."
                      className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      disabled={renderBusyTier !== null || !refinementDirective.trim()}
                      onClick={() => void handleRequestAiRender('tier1_fast_preview', false, refinementDirective)}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-sky-700 text-white text-xs font-semibold disabled:opacity-50 shrink-0"
                    >
                      Retoucher IA (0,5 cr.)
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Copyable WhatsApp Client Pitch */}
            <div className={`${renderResult ? 'lg:col-span-5' : 'lg:col-span-12'} p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Message WhatsApp prêt à envoyer à la cliente
                </span>
                <div className="flex items-center gap-1.5">
                  {onShareToChat && (
                    <button
                      type="button"
                      onClick={() => onShareToChat(renderResult?.whatsappPitch || defaultWhatsappPitch)}
                      className="px-2.5 py-1 rounded-md bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-[11px] font-semibold inline-flex items-center gap-1 hover:opacity-90 cursor-pointer"
                    >
                      <Send className="w-3 h-3" />
                      Envoyer au chat
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleCopyText('wa-pitch', renderResult?.whatsappPitch || defaultWhatsappPitch)}
                    className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-[11px] font-medium inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {copiedKey === 'wa-pitch' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    {copiedKey === 'wa-pitch' ? 'Copié' : 'Copier'}
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 whitespace-pre-line">
                {renderResult?.whatsappPitch || defaultWhatsappPitch}
              </p>
            </div>
          </div>

          {/* Inclusive Real Payment Methods Micro-Packs Strip (Card + Mobile Money + Bank + Crypto) */}
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Micro-packs Atelier · Carte bancaire & Mobile Money
                  </h2>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Visa, Mastercard, MTN MoMo, Moov Money, Celtiis Cash, Wave, Orange Money, Virement & Crypto · propulsé par FeexPay v2.
                </p>
              </div>
              <div className="flex items-center gap-2 self-start sm:self-auto">
                <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-0.5">
                  {(['XOF', 'EUR', 'USD'] as const).map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => setActiveCurrency(cur)}
                      className={`px-2 py-1 text-[10px] font-semibold rounded-md transition-colors ${
                        activeCurrency === cur
                          ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      {cur === 'XOF' ? 'FCFA' : cur}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {ARTISAN_MICRO_PACKS.map((pack) => (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() => setPaymentModalPack(pack)}
                  className="text-left p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-amber-500 hover:bg-amber-50/40 dark:hover:bg-amber-950/20 transition-colors space-y-1.5 group cursor-pointer"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {pack.label}
                    </span>
                    <span className="text-xs font-bold font-mono-tabular text-amber-700 dark:text-amber-400">
                      {formatAtelierPrice(pack.priceXof, activeCurrency)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                    {pack.credits} crédits · {activeCurrency === 'XOF' ? `~${pack.priceEur.toFixed(2)} €` : `${pack.priceXof.toLocaleString('fr-FR')} FCFA`}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    {pack.highlight}
                  </p>
                  <div className="pt-1 flex items-center gap-1.5 text-[11px] font-semibold text-slate-800 dark:text-amber-300 group-hover:underline">
                    <CreditCard className="w-3.5 h-3.5" />
                    Payer par Carte ou Mobile Money
                  </div>
                </button>
              ))}
            </div>

            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-1 pt-1">
              <span>{FASHION_ECONOMY_TIERS[0].badge} (3D + métrage + patron SVG + visagisme + CompCard) toujours inclus à 0 crédit.</span>
              <span>Utile à Cotonou comme à l’international et pour la diaspora.</span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CATALOGUE 10 800+ MODÈLES MONDE & CRÉATIONS INÉDITES */}
      {activeTab === 'catalogue_10k' && (
        <div className="space-y-5">
          {/* Avant-Garde 2-Culture Fusion Inventor */}
          <div className="p-4 sm:p-5 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-gradient-to-r from-amber-50/80 via-white to-slate-50 dark:from-amber-950/25 dark:via-slate-900 dark:to-slate-900 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Wand2 className="w-4 h-4 text-amber-600" />
                  Inventer un modèle inédit (Fusion 2 cultures)
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Combinez deux patrimoines vestimentaires du monde sur une architecture avant-gardiste jamais vue (0 crédit).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={fusionA}
                  onChange={(e) => setFusionA(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {CATALOG_CULTURES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.country} ({c.code})
                    </option>
                  ))}
                </select>
                <span className="text-xs font-bold text-amber-600">×</span>
                <select
                  value={fusionB}
                  onChange={(e) => setFusionB(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {CATALOG_CULTURES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.country} ({c.code})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const nextSeed = fusionSeed + 37 + Math.floor(Math.random() * 200);
                    setFusionSeed(nextSeed);
                    setInventedModel(inventAvantGardeModel(nextSeed, fusionA, fusionB));
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Générer une création inédite
                </button>
              </div>
            </div>

            {inventedModel && (
              <div className="p-3.5 rounded-lg border border-amber-300/80 dark:border-amber-700 bg-white dark:bg-slate-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-[10px] font-bold text-amber-700 dark:text-amber-400">
                      {inventedModel.refCode}
                    </span>
                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {inventedModel.name}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    {inventedModel.story}
                  </p>
                  <div className="text-[11px] text-slate-500 font-mono-tabular">
                    {inventedModel.estimatedMeters} m ({inventedModel.estimatedPagnes6Yds} pagne{inventedModel.estimatedPagnes6Yds > 1 ? 's' : ''} 6 yds) · {formatAtelierPrice(inventedModel.estimatedPriceXof, activeCurrency)}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => applyCatalogModelTo3D(inventedModel)}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400"
                  >
                    Essayer en 3D
                  </button>
                  {onShareToChat && (
                    <button
                      type="button"
                      onClick={() =>
                        onShareToChat(
                          `Création inédite ${inventedModel.refCode} : ${inventedModel.name}\n${inventedModel.story}\nMétrage estimé : ${inventedModel.estimatedMeters} m · Prix atelier : ${formatAtelierPrice(inventedModel.estimatedPriceXof, activeCurrency)}.\nPeux-tu proposer des variantes de tissus et une fiche client ?`,
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
                    >
                      Envoyer au chat
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Search & Filters */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'signature', label: `Signature & Inédits (${SIGNATURE_FASHION_MODELS.length})` },
                  { id: 'all', label: `Tous (${TOTAL_CATALOG_MODELS.toLocaleString('fr-FR')})` },
                  { id: 'classique_monde', label: 'Classiques du Monde' },
                  { id: 'inedit_geniis', label: 'Avant-Garde Geniis' },
                  { id: 'favorites', label: `Favoris (${favoriteIndices.length})` },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => {
                    setCatOrigin(pill.id);
                    setCatPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    catOrigin === pill.id
                      ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={catSearch}
                  onChange={(e) => {
                    setCatSearch(e.target.value);
                    setCatPage(1);
                    if (catOrigin === 'signature' && e.target.value.trim().length > 1) {
                      setCatOrigin('all');
                    }
                  }}
                  placeholder="Rechercher sirène, Kanvo, Japon, origami..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <select
                value={catCountry}
                onChange={(e) => {
                  setCatCountry(e.target.value);
                  setCatPage(1);
                }}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="ALL">Tous les pays (20 cultures)</option>
                {CATALOG_CULTURES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.country} — {c.heritage}
                  </option>
                ))}
              </select>

              <select
                value={catGender}
                onChange={(e) => {
                  setCatGender(e.target.value as 'all' | 'femme' | 'homme' | 'mixte');
                  setCatPage(1);
                }}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="all">Tous genres</option>
                <option value="femme">Femme</option>
                <option value="homme">Homme</option>
                <option value="mixte">Mixte / Unisexe</option>
              </select>

              <select
                value={catDifficulty}
                onChange={(e) => {
                  setCatDifficulty(e.target.value as 'all' | 'accessible' | 'intermediaire' | 'haute_couture');
                  setCatPage(1);
                }}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="all">Toutes difficultés</option>
                <option value="accessible">Accessible</option>
                <option value="intermediaire">Intermédiaire</option>
                <option value="haute_couture">Haute Couture</option>
              </select>
            </div>
          </div>

          {/* Results Summary & Grid */}
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              <strong className="text-slate-900 dark:text-slate-100 font-mono-tabular">
                {catalogResult.totalMatches.toLocaleString('fr-FR')}
              </strong>{' '}
              modèle{catalogResult.totalMatches > 1 ? 's' : ''} trouvé{catalogResult.totalMatches > 1 ? 's' : ''}
            </span>
            {catalogResult.totalMatches > catalogResult.pageSize && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={catPage <= 1}
                  onClick={() => setCatPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40"
                  aria-label="Page précédente"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono-tabular">
                  Page {catPage} / {Math.max(1, Math.ceil(catalogResult.totalMatches / catalogResult.pageSize))}
                </span>
                <button
                  type="button"
                  disabled={catPage >= Math.ceil(catalogResult.totalMatches / catalogResult.pageSize)}
                  onClick={() => setCatPage((p) => p + 1)}
                  className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40"
                  aria-label="Page suivante"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {catalogResult.items.length === 0 ? (
            <div className="p-8 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
              Aucun modèle ne correspond à ce filtre. Essayez d’élargir la recherche ou cliquez sur « Tous ».
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {catalogResult.items.map((model) => {
                const isFav = favoriteIndices.includes(model.index);
                return (
                  <div
                    key={`${model.refCode}-${model.index}`}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      {/* Color Palette Heritage Strip */}
                      <div className="h-2.5 flex w-full">
                        {model.palette.map((hex, i) => (
                          <div key={`${hex}-${i}`} className="flex-1" style={{ backgroundColor: hex }} />
                        ))}
                      </div>
                      <div className="p-3.5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-[10px] font-mono-tabular text-slate-500">
                              <span>{model.refCode}</span>
                              <span>·</span>
                              <span className={model.origin === 'inedit_geniis' ? 'text-amber-600 dark:text-amber-400 font-semibold' : ''}>
                                {model.origin === 'inedit_geniis' ? 'Inédit Geniis' : 'Classique'}
                              </span>
                            </div>
                            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug mt-0.5">
                              {model.name}
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleFavorite(model.index)}
                            aria-label={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                            className={`p-1 rounded-md shrink-0 transition-colors ${
                              isFav
                                ? 'text-rose-600 bg-rose-50 dark:bg-rose-950/40'
                                : 'text-slate-400 hover:text-rose-500'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                          </button>
                        </div>

                        <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">
                          {model.country}
                          {model.fusionCultureCountry ? ` × ${model.fusionCultureCountry}` : ''} · {model.architectureLabel} · {model.finishLabel}
                        </p>

                        <div className="flex items-center justify-between text-[11px] font-mono-tabular pt-1 border-t border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500">
                            {model.estimatedMeters} m ({model.estimatedPagnes6Yds}×6 yds)
                          </span>
                          <span className="font-bold text-amber-700 dark:text-amber-400">
                            {formatAtelierPrice(model.estimatedPriceXof, activeCurrency)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="px-3.5 pb-3.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => applyCatalogModelTo3D(model)}
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-[11px] font-semibold hover:opacity-90"
                      >
                        Essayer en 3D
                      </button>
                      {onShareToChat && (
                        <button
                          type="button"
                          onClick={() =>
                            onShareToChat(
                              `Modèle ${model.refCode} : ${model.name} (${model.country}${model.fusionCultureCountry ? ` × ${model.fusionCultureCountry}` : ''})\n` +
                                `Architecture : ${model.architectureLabel} · Finition : ${model.finishLabel}\n` +
                                `Métrage : ${model.estimatedMeters} m (${model.estimatedPagnes6Yds} pagne 6 yds) · Prix estimé : ${formatAtelierPrice(model.estimatedPriceXof, activeCurrency)}.\n` +
                                `Peux-tu m’aider à personnaliser ce modèle pour ma cliente ?`,
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                          title="Envoyer au chat"
                        >
                          <Send className="w-3.5 h-3.5 text-amber-600" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MÉTRAGE, DEVIS & PATRON SVG */}
      {activeTab === 'metrage_patron' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Scissors className="w-4 h-4 text-amber-600" />
              Paramètres de coupe & prix atelier
            </h2>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1 col-span-2">
                <span className="text-slate-600 dark:text-slate-400 font-medium">Modèle</span>
                <select
                  value={cutId}
                  onChange={(e) => setCutId(e.target.value as FashionGarmentCutId)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {FASHION_GARMENT_CUTS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-600 dark:text-slate-400 font-medium">Tissu</span>
                <select
                  value={fabricId}
                  onChange={(e) => setFabricId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {FABRIC_CATALOG.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-600 dark:text-slate-400 font-medium">Taille</span>
                <select
                  value={sizeCode}
                  onChange={(e) => setSizeCode(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {Object.entries(FASHION_SIZE_MULTIPLIERS).map(([k, s]) => (
                    <option key={k} value={k}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-600 dark:text-slate-400 font-medium">
                  Prix tissu / m (FCFA)
                </span>
                <input
                  type="number"
                  min={0}
                  value={customFabricPrice}
                  onChange={(e) => setCustomFabricPrice(e.target.value)}
                  placeholder={`${selectedFabric.pricePerMeterXof}`}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
                />
              </label>

              <label className="space-y-1">
                <span className="text-slate-600 dark:text-slate-400 font-medium">
                  Main d’œuvre (FCFA)
                </span>
                <input
                  type="number"
                  min={0}
                  value={customLaborPrice}
                  onChange={(e) => setCustomLaborPrice(e.target.value)}
                  placeholder={`${selectedCut.baseLaborXof}`}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
                />
              </label>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={hasMatchingPattern}
                onChange={(e) => setHasMatchingPattern(e.target.checked)}
                className="accent-amber-600"
              />
              Inclure marge sécurité raccord motifs pagne (+0,5 m)
            </label>

            <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-400">
              <span>Marge bénéficiaire atelier : <strong>{marginPercent} %</strong></span>
              <input
                type="range"
                min={20}
                max={150}
                step={5}
                value={marginPercent}
                onChange={(e) => setMarginPercent(Number(e.target.value))}
                className="w-full accent-amber-600"
              />
            </label>

            {/* Financial Summary */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">Métrage exact</span>
                <span className="font-mono-tabular font-semibold">{calc.metersNeeded} m · {calc.yardsNeeded} yds</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">Pagnes requis</span>
                <span className="font-mono-tabular font-semibold">
                  {calc.pagnes6Yards}×6 yds · {calc.pagnes3Yards}×3 yds · {calc.pagnes2Yards}×2 yds
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">Doublure / Laize</span>
                <span className="font-mono-tabular">{calc.liningMeters} m / {calc.fabricWidthCm} cm</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">Coût tissu + mercerie + main d’œuvre</span>
                <span className="font-mono-tabular">{calc.totalProductionCostXof.toLocaleString('fr-FR')} FCFA</span>
              </div>
              <div className="flex justify-between text-sm pt-2 border-t border-slate-200 dark:border-slate-800">
                <span className="font-semibold text-slate-900 dark:text-white">Prix vente conseillé</span>
                <span className="font-bold font-mono-tabular text-amber-700 dark:text-amber-400">
                  {calc.recommendedSellingPriceXof.toLocaleString('fr-FR')} FCFA (~{calc.recommendedSellingPriceEur} €)
                </span>
              </div>
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-medium">
                <span>Acompte 50 % à demander</span>
                <span className="font-mono-tabular">{calc.recommendedDepositXof.toLocaleString('fr-FR')} FCFA</span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
              <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">Mercerie</div>
              <ul className="text-[11px] text-slate-600 dark:text-slate-400 list-disc list-inside space-y-0.5">
                {calc.mercerie.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1 italic">
                {calc.cuttingTip}
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Fiche technique & patron plat vectoriel (0 crédit)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Imprimable sans perte de netteté pour votre table de coupe ou votre client.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {onShareToChat && (
                  <button
                    type="button"
                    onClick={() =>
                      onShareToChat(
                        `Devis Atelier · ${selectedCut.label} (${selectedFabric.label}, taille ${sizeCode})\n` +
                          `Métrage : ${calc.metersNeeded} m (${calc.yardsNeeded} yds) · ${calc.pagnes6Yards} pagne(s) de 6 yds · Doublure ${calc.liningMeters} m\n` +
                          `Prix conseillé (marge ${calc.recommendedMarginPercent}%) : ${calc.recommendedSellingPriceXof.toLocaleString('fr-FR')} FCFA (~${calc.recommendedSellingPriceEur} €) · Acompte 50% : ${calc.recommendedDepositXof.toLocaleString('fr-FR')} FCFA.\n` +
                          `Peux-tu rédiger un devis client complet et la liste de mercerie à acheter ?`,
                      )
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5 text-amber-600" />
                    Envoyer au chat
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDownloadPatternSvg}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Télécharger .SVG
                </button>
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden bg-white">
              <img
                src={flatPatternPreviewUrl}
                alt={`Patron plat ${selectedCut.label}`}
                className="w-full h-auto block"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: COIFFURE, ESTHÉTIQUE & VISAGISME */}
      {activeTab === 'visagisme' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Diagnostic morphologie & beauté (0 crédit)
            </h2>

            <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-amber-500 cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-200">
              <Upload className="w-4 h-4 text-amber-600" />
              <span>{clientPhotoUrl ? 'Remplacer la photo cliente' : 'Importer une photo cliente (aperçu local)'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    setClientPhotoUrl(await resizeUploadedImageToDataUrl(f, 640));
                  } catch {
                    // ignore invalid
                  }
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
            {clientPhotoUrl && (
              <div className="relative">
                <img
                  src={clientPhotoUrl}
                  alt="Aperçu cliente"
                  className="w-full max-h-52 object-cover rounded-lg border border-slate-200 dark:border-slate-800"
                />
                <button
                  type="button"
                  onClick={() => setClientPhotoUrl(null)}
                  className="absolute top-2 right-2 p-1 rounded-full bg-slate-900/75 text-white"
                  aria-label="Retirer photo cliente"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Forme du visage</span>
                <select
                  value={faceShape}
                  onChange={(e) => setFaceShape(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {BEAUTY_FACE_SHAPES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Nature de cheveux / prestation</span>
                <select
                  value={hairType}
                  onChange={(e) => setHairType(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {BEAUTY_HAIR_TYPES.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Carnation</span>
                <select
                  value={skinTone}
                  onChange={(e) => setSkinTone(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {BEAUTY_SKIN_TONES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Occasion</span>
                <input
                  type="text"
                  value={beautyOccasion}
                  onChange={(e) => setBeautyOccasion(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Couleurs de la tenue / pagne</span>
                <input
                  type="text"
                  value={outfitColors}
                  onChange={(e) => setOutfitColors(e.target.value)}
                  placeholder="Ex. Émeraude & Or"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>

              <button
                type="button"
                disabled={visagismBusy}
                onClick={() => void handleRunVisagism()}
                className="w-full px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold inline-flex items-center justify-center gap-2"
              >
                {visagismBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                Actualiser le plan visagisme (0 cr.)
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-slate-100">Coiffures recommandées</h3>
                <ul className="list-disc list-inside text-slate-600 dark:text-slate-300 space-y-1">
                  {visagismPlan.hairstyles.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-slate-100">Maquillage & harmonie teint</h3>
                <ul className="list-disc list-inside text-slate-600 dark:text-slate-300 space-y-1">
                  {visagismPlan.makeupLook.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-slate-100">Onglerie & manucure</h3>
                <ul className="list-disc list-inside text-slate-600 dark:text-slate-300 space-y-1">
                  {visagismPlan.nailArt.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-slate-100">Routine climat tropical</h3>
                <ul className="list-disc list-inside text-slate-600 dark:text-slate-300 space-y-1">
                  {visagismPlan.careRoutine.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-semibold text-amber-700 dark:text-amber-400">
                {visagismPlan.priceHintXof}
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">Proposition WhatsApp</span>
                  <div className="flex items-center gap-1.5">
                    {onShareToChat && (
                      <button
                        type="button"
                        onClick={() => onShareToChat(visagismPlan.whatsappPitch)}
                        className="px-2 py-1 rounded bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold inline-flex items-center gap-1"
                      >
                        <Send className="w-3 h-3" />
                        Envoyer au chat
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopyText('visagism-wa', visagismPlan.whatsappPitch)}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
                    >
                      {copiedKey === 'visagism-wa' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      {copiedKey === 'visagism-wa' ? 'Copié' : 'Copier'}
                    </button>
                  </div>
                </div>
                <p className="text-slate-600 dark:text-slate-400">{visagismPlan.whatsappPitch}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: MANNEQUINAT & COMPCARD */}
      {activeTab === 'compcard' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Générateur de CompCard Mannequin (0 crédit)
            </h2>
            <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-amber-500 cursor-pointer font-medium text-slate-700 dark:text-slate-200">
              <Upload className="w-4 h-4 text-amber-600" />
              <span>{modelPhotoUrl ? 'Changer la photo portrait' : 'Importer photo portrait casting'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    setModelPhotoUrl(await resizeUploadedImageToDataUrl(f, 1024));
                  } catch {
                    // ignore invalid
                  }
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1 col-span-2">
                <span className="font-medium text-slate-600 dark:text-slate-400">Nom / Prénom</span>
                <input
                  value={modelName}
                  onChange={(e) => setModelName(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1 col-span-2">
                <span className="font-medium text-slate-600 dark:text-slate-400">Agence / Book</span>
                <input
                  value={modelAgency}
                  onChange={(e) => setModelAgency(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1 col-span-2">
                <span className="font-medium text-slate-600 dark:text-slate-400">Spécialités</span>
                <input
                  value={modelCategory}
                  onChange={(e) => setModelCategory(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-400">Ville(s)</span>
                <input
                  value={modelCity}
                  onChange={(e) => setModelCity(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-400">Taille</span>
                <input
                  value={modelHeight}
                  onChange={(e) => setModelHeight(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-400">Mensurations</span>
                <input
                  value={modelMeasures}
                  onChange={(e) => setModelMeasures(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-400">Pointure</span>
                <input
                  value={modelShoes}
                  onChange={(e) => setModelShoes(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1 col-span-2">
                <span className="font-medium text-slate-600 dark:text-slate-400">Langues</span>
                <input
                  value={modelLanguages}
                  onChange={(e) => setModelLanguages(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1 col-span-2">
                <span className="font-medium text-slate-600 dark:text-slate-400">Tarifs & droits à l’image</span>
                <input
                  value={modelRates}
                  onChange={(e) => setModelRates(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={handleDownloadCompCard}
              className="w-full px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold inline-flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              Télécharger CompCard PNG (0 cr.)
            </button>
            {onShareToChat && (
              <button
                type="button"
                onClick={() =>
                  onShareToChat(
                    `Fiche CompCard Mannequin : ${modelName} (${modelAgency})\n` +
                      `Catégorie : ${modelCategory} · Ville : ${modelCity}\n` +
                      `Taille : ${modelHeight} · Mensurations : ${modelMeasures} · Pointure : ${modelShoes} · Langues : ${modelLanguages}\n` +
                      `Conditions : ${modelRates}\nPeux-tu rédiger un message de candidature casting / booking client ?`,
                  )
                }
                className="w-full px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold inline-flex items-center justify-center gap-2"
              >
                <Send className="w-3.5 h-3.5 text-amber-600" />
                Envoyer la fiche au chat
              </button>
            )}
          </div>

          <div className="lg:col-span-7 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <canvas
              ref={compCardCanvasRef}
              width={900}
              height={600}
              className="w-full h-auto rounded-lg border border-slate-200 dark:border-slate-700 block"
            />
          </div>
        </div>
      )}
      {/* Smart Fabric Border Crop & Exclusion Modal */}
      {rawFabricImageUrl && (
        <FabricCropEditorModal
          isOpen={cropModalOpen}
          rawImageUrl={rawFabricImageUrl}
          initialCrop={fabricCropInsets}
          initialSeamless={fabricSeamless}
          onClose={() => setCropModalOpen(false)}
          onApply={(cleanUrl, crop, seamless) => {
            setFabricImageUrl(cleanUrl);
            setFabricCropInsets(crop);
            setFabricSeamless(seamless);
            setCropAutoNotice(
              `Recadrage personnalisé appliqué${seamless ? ' · raccord sans couture actif' : ''}.`,
            );
            setCropModalOpen(false);
          }}
        />
      )}

      {/* Real Platform Payment Modal (FeexPay v2 Card / Mobile Money / Bank / Crypto) */}
      <GeneralPaymentModal
        isOpen={Boolean(paymentModalPack)}
        onClose={() => setPaymentModalPack(null)}
        organizationId={organizationId}
        defaultCurrency={activeCurrency}
        itemType="custom"
        customAmount={
          paymentModalPack
            ? convertXofPrice(paymentModalPack.priceXof, activeCurrency)
            : undefined
        }
        customLabel={paymentModalPack?.label}
        customCredits={paymentModalPack?.credits}
        customDescription={
          paymentModalPack
            ? `${paymentModalPack.highlight} — Paiement au choix par Carte bancaire (Visa, Mastercard), Mobile Money (MTN, Moov, Celtiis, Wave, Orange), Virement ou Crypto.`
            : undefined
        }
        onSuccess={() => {
          setPaymentModalPack(null);
          if (onRefreshWorkspace) {
            void onRefreshWorkspace();
          }
        }}
      />
    </div>
  );
};
