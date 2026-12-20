import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Camera,
  Check,
  Copy,
  Download,
  FolderOpen,
  Hammer,
  HeartPulse,
  Layers,
  Loader2,
  Package,
  Plus,
  Save,
  Send,
  Sparkles,
  Sun,
  Trash2,
  Trees,
  Upload,
  Wrench,
} from 'lucide-react';
import {
  DEFAULT_STUDIO_PRICING_MATRIX,
  computeEffectiveTierCost,
  estimateTierXof,
  type StudioPricingMatrix,
  type UniversalStudioProjectRecord,
  type UniversalStudioWorkbenchDomain,
} from '../shared/verticalStudios';
import { apiFetch } from '../lib/supabaseClient';
import { uploadStudioAssetToR2 } from '../lib/studioAssets';
import { StudioMicroPacksBar } from './StudioMicroPacksBar';
import {
  UniversalStudio3DViewport,
  type Universal3DModelKind,
} from './UniversalStudio3DViewport';

export type Universal3DWorkbenchDomain = UniversalStudioWorkbenchDomain;

export interface StudioUniversal3DWorkbenchProps {
  organizationId: string;
  domain: Universal3DWorkbenchDomain;
  currency?: 'XOF' | 'EUR' | 'USD';
  onShareToChat?: (text: string) => void;
  onRefreshWorkspace?: () => Promise<void> | void;
}

interface PresetModelOption {
  kind: Universal3DModelKind;
  label: string;
  desc: string;
  defaultPrimary: string;
  defaultSecondary: string;
  defaultAccent: string;
}

const DOMAIN_MODELS: Record<Universal3DWorkbenchDomain, PresetModelOption[]> = {
  carpentry_metal: [
    {
      kind: 'carpentry_armoire',
      label: 'Armoire / Dressing 3D',
      desc: 'Caisson, étagères, 2 portes & poignées laiton',
      defaultPrimary: '#8C5E35',
      defaultSecondary: '#E2E8F0',
      defaultAccent: '#D4AF37',
    },
    {
      kind: 'carpentry_kitchen',
      label: 'Cuisine Équipée + Îlot',
      desc: 'Linéaire en L, plan granit, hotte & îlot central',
      defaultPrimary: '#475569',
      defaultSecondary: '#F8FAFC',
      defaultAccent: '#94A3B8',
    },
    {
      kind: 'carpentry_gate',
      label: 'Portail Ferronnerie / Alu',
      desc: 'Piliers béton, barreaux verticaux & pointes or',
      defaultPrimary: '#1E293B',
      defaultSecondary: '#CBD5E1',
      defaultAccent: '#F59E0B',
    },
  ],
  jewelry_crafts: [
    {
      kind: 'jewelry_ring',
      label: 'Bague Solitaire PBR',
      desc: 'Anneau métal précieux, griffes & gemme réfractive',
      defaultPrimary: '#F5C542',
      defaultSecondary: '#FFFBEB',
      defaultAccent: '#38BDF8',
    },
    {
      kind: 'jewelry_necklace',
      label: 'Collier & Pendentif sur Buste',
      desc: 'Mailles or/argent 18k & pierre centrale taillée',
      defaultPrimary: '#EAB308',
      defaultSecondary: '#1E293B',
      defaultAccent: '#10B981',
    },
    {
      kind: 'jewelry_bag',
      label: 'Sac Maroquinerie Cuir',
      desc: 'Corps structuré, rabat contrasté, anse & fermoir',
      defaultPrimary: '#7C2D12',
      defaultSecondary: '#B45309',
      defaultAccent: '#FBBF24',
    },
  ],
  packaging_print: [
    {
      kind: 'packaging_box',
      label: 'Boîte / Étui Carton + Gabarit',
      desc: 'Plaquage logo client & dieline découpe SVG',
      defaultPrimary: '#0F172A',
      defaultSecondary: '#F8FAFC',
      defaultAccent: '#F59E0B',
    },
    {
      kind: 'packaging_bottle',
      label: 'Flacon / Bouteille Cosmétique',
      desc: 'Verre translucide, étiquette wrap & bouchon doré',
      defaultPrimary: '#0284C7',
      defaultSecondary: '#FFFFFF',
      defaultAccent: '#D4AF37',
    },
    {
      kind: 'packaging_sign',
      label: 'Enseigne Lumineuse Façade',
      desc: 'Caisson aluminium, face imprimée & rétro-éclairage',
      defaultPrimary: '#1E293B',
      defaultSecondary: '#FEF08A',
      defaultAccent: '#0EA5E9',
    },
  ],
  landscape_staging: [
    {
      kind: 'landscape_garden',
      label: 'Jardin, Piscine & Pergola',
      desc: 'Terrasse bois, bassin eau 3D, pergola & végétation',
      defaultPrimary: '#15803D',
      defaultSecondary: '#B45309',
      defaultAccent: '#78350F',
    },
    {
      kind: 'landscape_staging',
      label: 'Home Staging Avant / Après',
      desc: 'Comparer la pièce vide vs meublée en 1 clic',
      defaultPrimary: '#0369A1',
      defaultSecondary: '#F5F5F4',
      defaultAccent: '#D97706',
    },
  ],
  cinema_events_pastry: [
    {
      kind: 'pastry_cake',
      label: 'Cake Designer Multi-Étages 3D',
      desc: '1 à 5 étages, glaçage, rubans & parts/ingrédients',
      defaultPrimary: '#FDF2F8',
      defaultSecondary: '#FBCFE8',
      defaultAccent: '#D4AF37',
    },
    {
      kind: 'cinema_stage',
      label: 'Scénographie, Scène & Tournage',
      desc: 'Pont lumière truss, faisceaux, caméra & tables gala',
      defaultPrimary: '#7C3AED',
      defaultSecondary: '#1E293B',
      defaultAccent: '#FDE047',
    },
  ],
};

function downloadSvg(filename: string, svgText: string) {
  const blob = new Blob([svgText], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const StudioUniversal3DWorkbench: React.FC<StudioUniversal3DWorkbenchProps> = ({
  organizationId,
  domain,
  currency = 'XOF',
  onShareToChat,
  onRefreshWorkspace,
}) => {
  const [pricing, setPricing] = useState<StudioPricingMatrix>(DEFAULT_STUDIO_PRICING_MATRIX);
  const models = DOMAIN_MODELS[domain];
  const [modelKind, setModelKind] = useState<Universal3DModelKind>(models[0].kind);
  const [primaryHex, setPrimaryHex] = useState<string>(models[0].defaultPrimary);
  const [secondaryHex, setSecondaryHex] = useState<string>(models[0].defaultSecondary);
  const [accentHex, setAccentHex] = useState<string>(models[0].defaultAccent);

  const [widthScale, setWidthScale] = useState<number>(1.0);
  const [heightScale, setHeightScale] = useState<number>(1.0);
  const [depthScale, setDepthScale] = useState<number>(1.0);
  const [explosionFactor, setExplosionFactor] = useState<number>(0);
  const [sunHour, setSunHour] = useState<number>(13);
  const [tiersCount, setTiersCount] = useState<number>(3);
  const [stagingVariant, setStagingVariant] = useState<'furnished' | 'empty'>('furnished');
  const [alloyDensity, setAlloyDensity] = useState<'gold18k' | 'silver925' | 'platinum'>('gold18k');
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [ultraHd, setUltraHd] = useState<boolean>(false);

  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiOutput, setAiOutput] = useState<{
    text?: string;
    imageDataUrl?: string | null;
    cached?: boolean;
    creditsCharged?: number;
    notice?: string;
  } | null>(null);
  const [aiNotes, setAiNotes] = useState('');
  const [copied, setCopied] = useState(false);

  // Project persistence + Cloudflare R2 logo upload
  const [projectId, setProjectId] = useState<string | null>(null);
  const [projectTitle, setProjectTitle] = useState<string>(models[0].label);
  const [savedProjects, setSavedProjects] = useState<UniversalStudioProjectRecord[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [savingProject, setSavingProject] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const loadPricing = useCallback(async () => {
    try {
      const res = await apiFetch<{ pricing: StudioPricingMatrix }>('/api/studios/pricing');
      if (res?.pricing) setPricing(res.pricing);
    } catch {
      // safe fallback already set
    }
  }, []);

  const loadSavedProjects = useCallback(async () => {
    if (!organizationId) return;
    setProjectsLoading(true);
    try {
      const res = await apiFetch<{ projects: UniversalStudioProjectRecord[] }>(
        `/api/studios/universal-projects?organizationId=${encodeURIComponent(organizationId)}&domain=${encodeURIComponent(domain)}`,
      );
      setSavedProjects(res.projects || []);
    } catch {
      // ignore initial empty load
    } finally {
      setProjectsLoading(false);
    }
  }, [organizationId, domain]);

  useEffect(() => {
    void loadPricing();
    const onUpdated = () => void loadPricing();
    window.addEventListener('geniis:studio-pricing-updated', onUpdated);
    return () => window.removeEventListener('geniis:studio-pricing-updated', onUpdated);
  }, [loadPricing]);

  useEffect(() => {
    const first = DOMAIN_MODELS[domain][0];
    setProjectId(null);
    setProjectTitle(first.label);
    setModelKind(first.kind);
    setPrimaryHex(first.defaultPrimary);
    setSecondaryHex(first.defaultSecondary);
    setAccentHex(first.defaultAccent);
    setWidthScale(1.0);
    setHeightScale(1.0);
    setDepthScale(1.0);
    setExplosionFactor(0);
    setLogoDataUrl(null);
    setAiNotes('');
    setAiOutput(null);
    setAiError(null);
    setSaveNotice(null);
    void loadSavedProjects();
  }, [domain, loadSavedProjects]);

  const handleSaveProject = async () => {
    setSavingProject(true);
    setSaveNotice(null);
    try {
      const res = await apiFetch<{ project: UniversalStudioProjectRecord }>('/api/studios/universal-projects', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          project: {
            id: projectId || undefined,
            domain,
            title: projectTitle.trim() || `${studioSpec.shortLabel} · ${modelKind}`,
            modelKind,
            primaryHex,
            secondaryHex,
            accentHex,
            widthScale,
            heightScale,
            depthScale,
            explosionFactor,
            sunHour,
            tiersCount,
            stagingVariant,
            alloyDensity,
            logoUrl: logoDataUrl,
            aiNotes,
          },
        }),
      });
      if (res?.project) {
        setProjectId(res.project.id);
        setProjectTitle(res.project.title);
        setSaveNotice(`Création « ${res.project.title} » sauvegardée.`);
        await loadSavedProjects();
      }
    } catch (err: any) {
      setAiError(err?.message || 'Sauvegarde impossible.');
    } finally {
      setSavingProject(false);
    }
  };

  const handleOpenSavedProject = (rec: UniversalStudioProjectRecord) => {
    setProjectId(rec.id);
    setProjectTitle(rec.title);
    setModelKind(rec.modelKind as Universal3DModelKind);
    setPrimaryHex(rec.primaryHex);
    setSecondaryHex(rec.secondaryHex);
    setAccentHex(rec.accentHex);
    setWidthScale(rec.widthScale);
    setHeightScale(rec.heightScale);
    setDepthScale(rec.depthScale);
    setExplosionFactor(rec.explosionFactor);
    setSunHour(rec.sunHour);
    setTiersCount(rec.tiersCount);
    setStagingVariant(rec.stagingVariant);
    setAlloyDensity(rec.alloyDensity);
    setLogoDataUrl(rec.logoUrl || null);
    setAiNotes(rec.aiNotes || '');
    setSaveNotice(`Création « ${rec.title} » chargée en 3D.`);
  };

  const handleDeleteSavedProject = async (id: string) => {
    await apiFetch(
      `/api/studios/universal-projects/${encodeURIComponent(id)}?organizationId=${encodeURIComponent(organizationId)}`,
      { method: 'DELETE' },
    );
    if (projectId === id) {
      setProjectId(null);
    }
    await loadSavedProjects();
  };

  const studioSpec =
    pricing.studios[domain] || DEFAULT_STUDIO_PRICING_MATRIX.studios[domain];
  const tier1Cost = computeEffectiveTierCost(studioSpec, 'tier1');
  const tier2Cost = computeEffectiveTierCost(studioSpec, 'tier2');
  const tier1Xof = estimateTierXof(pricing, domain, 'tier1');
  const tier2Xof = estimateTierXof(pricing, domain, 'tier2');

  const technicalSummary = useMemo(() => {
    const wCm = Math.round(120 * widthScale);
    const hCm = Math.round(180 * heightScale);
    const dCm = Math.round(60 * depthScale);

    if (domain === 'carpentry_metal') {
      const areaM2 = Math.round(((wCm * hCm * 2 + dCm * hCm * 2 + wCm * dCm * 3) / 10000) * 100) / 100;
      const boardsNeeded = Math.max(1, Math.ceil(areaM2 / 2.8));
      const linearMeters = Math.round((widthScale * 8 + heightScale * 10) * 10) / 10;
      const quoteXof = Math.round(boardsNeeded * 32000 + linearMeters * 6500);
      return {
        headline:
          modelKind === 'carpentry_gate'
            ? `Portail ~${Math.round(320 * widthScale)}×${Math.round(210 * heightScale)} cm · ${linearMeters} ml de profilés`
            : `${wCm}×${hCm}×${dCm} cm · ${areaM2} m² de panneaux (${boardsNeeded} panneau(x) 244×122)`,
        metrics: [
          { label: 'Matière principale', val: modelKind === 'carpentry_gate' ? `${linearMeters} ml acier/alu` : `${boardsNeeded} panneau(x)` },
          { label: 'Quincaillerie', val: modelKind === 'carpentry_kitchen' ? '8 charnières + 4 coulisses' : '6 charnières + serrure' },
          { label: 'Devis indicatif', val: `${quoteXof.toLocaleString('fr-FR')} FCFA` },
        ],
        pitch: `Devis Atelier 3D (${studioSpec.shortLabel}) : Dim. ${wCm}×${hCm}×${dCm} cm, ${boardsNeeded} panneau(x) / ${linearMeters} ml profilés. Estimation atelier : ${quoteXof.toLocaleString('fr-FR')} FCFA.`,
        svgLabel: 'Télécharger Feuille de Débit SVG (0 cr.)',
        svgContent: `<svg xmlns="http://www.w3.org/2000/svg" width="680" height="360" viewBox="0 0 680 360"><rect width="680" height="360" fill="#f8fafc"/><rect x="16" y="16" width="648" height="328" rx="10" fill="#fff" stroke="#cbd5e1"/><text x="32" y="46" font-family="system-ui,sans-serif" font-size="15" font-weight="700" fill="#0f172a">Feuille de débit 2D/3D · ${modelKind}</text><text x="32" y="66" font-family="monospace" font-size="11" fill="#475569">L=${wCm}cm · H=${hCm}cm · P=${dCm}cm · Surface panneaux: ${areaM2} m² (${boardsNeeded} panneaux)</text><rect x="36" y="90" width="260" height="190" fill="${primaryHex}" fill-opacity="0.22" stroke="#0f172a" stroke-width="1.5"/><line x1="166" y1="90" x2="166" y2="280" stroke="#0f172a" stroke-dasharray="4"/><text x="166" y="302" text-anchor="middle" font-family="monospace" font-size="11">Largeur totale : ${wCm} cm</text><rect x="330" y="90" width="310" height="190" rx="8" fill="#f1f5f9" stroke="#cbd5e1"/><text x="348" y="118" font-family="system-ui,sans-serif" font-size="12" font-weight="700">Nomenclature Atelier</text><text x="348" y="144" font-family="system-ui,sans-serif" font-size="11">• Panneaux/Barres : ${boardsNeeded} / ${linearMeters} ml</text><text x="348" y="168" font-family="system-ui,sans-serif" font-size="11">• Chants PVC / Peinture époxy : ${Math.ceil(linearMeters)} m</text><text x="348" y="192" font-family="system-ui,sans-serif" font-size="11">• Estimation : ${quoteXof.toLocaleString('fr-FR')} FCFA</text></svg>`,
      };
    }

    if (domain === 'jewelry_crafts') {
      const volCm3 = Math.round(0.48 * widthScale * heightScale * 100) / 100;
      const density = alloyDensity === 'platinum' ? 21.45 : alloyDensity === 'gold18k' ? 15.58 : 10.36;
      const grams = Math.round(volCm3 * density * 10) / 10;
      const gramRate = alloyDensity === 'platinum' ? 42000 : alloyDensity === 'gold18k' ? 48000 : 2500;
      const quoteXof = Math.round(grams * gramRate + 45000);
      return {
        headline:
          modelKind === 'jewelry_bag'
            ? `Sac Cuir ~${Math.round(28 * widthScale)}×${Math.round(20 * heightScale)}×${Math.round(11 * depthScale)} cm`
            : `Alliage ${alloyDensity.toUpperCase()} · Poids estimé : ${grams} g`,
        metrics: [
          { label: 'Masse / Surface', val: modelKind === 'jewelry_bag' ? `${(0.45 * widthScale * heightScale).toFixed(2)} m² cuir` : `${grams} g net` },
          { label: 'Volume / Carat', val: modelKind === 'jewelry_bag' ? 'Doublure suédine + laiton' : `${(0.75 * heightScale).toFixed(2)} ct eq.` },
          { label: 'Devis atelier', val: `${quoteXof.toLocaleString('fr-FR')} FCFA` },
        ],
        pitch: `Création Joaillerie / Maroquinerie 3D : ${modelKind}, poids estimé ${grams} g (${alloyDensity}), devis indicatif ${quoteXof.toLocaleString('fr-FR')} FCFA.`,
        svgLabel: 'Télécharger Fiche Poinçon & Patron SVG (0 cr.)',
        svgContent: `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="320" viewBox="0 0 640 320"><rect width="640" height="320" fill="#fffbeb"/><rect x="16" y="16" width="608" height="288" rx="10" fill="#fff" stroke="#f59e0b"/><text x="32" y="48" font-family="system-ui,sans-serif" font-size="15" font-weight="700" fill="#78350f">Fiche Joaillerie & Maroquinerie · ${modelKind}</text><circle cx="150" cy="170" r="${Math.round(58 * widthScale)}" fill="none" stroke="${primaryHex}" stroke-width="14"/><circle cx="150" cy="105" r="${Math.round(14 * heightScale)}" fill="${accentHex}"/><text x="270" y="130" font-family="system-ui,sans-serif" font-size="12" font-weight="700">Spécifications alliage / cuir</text><text x="270" y="156" font-family="monospace" font-size="11">Alliage : ${alloyDensity} · Poids : ${grams} g</text><text x="270" y="180" font-family="monospace" font-size="11">Estimation : ${quoteXof.toLocaleString('fr-FR')} FCFA</text></svg>`,
      };
    }

    if (domain === 'packaging_print') {
      const pW = Math.round(12 * widthScale);
      const pH = Math.round(16 * heightScale);
      const pD = Math.round(8 * depthScale);
      const sheetCm2 = Math.round((pW * 2 + pD * 2 + 2) * (pH + pD * 2 + 3));
      const unitPrintXof = Math.max(180, Math.round(sheetCm2 * 0.45));
      return {
        headline: `Gabarit ${pW} × ${pH} × ${pD} cm · Développé ~${sheetCm2} cm²`,
        metrics: [
          { label: 'Format fini', val: `${pW}×${pH}×${pD} cm` },
          { label: 'Fond perdu', val: '3 mm + rainage inclus' },
          { label: 'Coût unitaire (lot 500)', val: `~${unitPrintXof} FCFA/u` },
        ],
        pitch: `Mockup Packaging 3D (${modelKind}) : ${pW}×${pH}×${pD} cm, prêt à imprimer CMJN + dorure. Coût estimé ~${unitPrintXof} FCFA/unité par 500 pcs.`,
        svgLabel: 'Télécharger Gabarit Dieline SVG (0 cr.)',
        svgContent: `<svg xmlns="http://www.w3.org/2000/svg" width="700" height="380" viewBox="0 0 700 380"><rect width="700" height="380" fill="#f8fafc"/><text x="28" y="36" font-family="system-ui,sans-serif" font-size="14" font-weight="700">Gabarit Dieline (${pW}×${pH}×${pD} cm) — Trait plein: Coupe · Pointillé: Pli</text><rect x="80" y="120" width="120" height="160" fill="${primaryHex}" fill-opacity="0.12" stroke="#dc2626" stroke-width="1.5"/><rect x="200" y="120" width="80" height="160" fill="${secondaryHex}" fill-opacity="0.25" stroke="#0284c7" stroke-dasharray="4" stroke-width="1.5"/><rect x="280" y="120" width="120" height="160" fill="${primaryHex}" fill-opacity="0.12" stroke="#0284c7" stroke-dasharray="4" stroke-width="1.5"/><rect x="400" y="120" width="80" height="160" fill="${secondaryHex}" fill-opacity="0.25" stroke="#dc2626" stroke-width="1.5"/><rect x="80" y="65" width="120" height="55" fill="none" stroke="#dc2626" stroke-width="1.5"/><rect x="280" y="280" width="120" height="55" fill="none" stroke="#dc2626" stroke-width="1.5"/></svg>`,
      };
    }

    if (domain === 'landscape_staging') {
      const poolM3 = Math.round(4.5 * widthScale * 2.5 * depthScale * 1.4 * 10) / 10;
      const deckM2 = Math.round(14 * widthScale * depthScale);
      const quoteXof = modelKind === 'landscape_garden' ? Math.round(poolM3 * 185000 + deckM2 * 28000) : 450000;
      return {
        headline:
          modelKind === 'landscape_garden'
            ? `Bassin ~${poolM3} m³ · Terrasse ${deckM2} m² · Soleil ${sunHour}h`
            : `Home Staging 3D (${stagingVariant === 'empty' ? 'Pièce Vide' : 'Pièce Meublée'})`,
        metrics: [
          { label: modelKind === 'landscape_garden' ? 'Volume eau / Dalle' : 'Mobilier clé', val: modelKind === 'landscape_garden' ? `${poolM3} m³` : 'Canapé + Tapis + Table' },
          { label: modelKind === 'landscape_garden' ? 'Terrasse / Gazon' : 'Ensoleillement', val: modelKind === 'landscape_garden' ? `${deckM2} m²` : `${sunHour}:00` },
          { label: 'Budget estimé', val: `${quoteXof.toLocaleString('fr-FR')} FCFA` },
        ],
        pitch: `Étude Paysage / Home Staging 3D : ${modelKind === 'landscape_garden' ? `Bassin ${poolM3} m³ + terrasse ${deckM2} m²` : 'Staging complet'}, budget indicatif ${quoteXof.toLocaleString('fr-FR')} FCFA.`,
        svgLabel: 'Télécharger Plan Masse Paysage SVG (0 cr.)',
        svgContent: `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="320" viewBox="0 0 640 320"><rect width="640" height="320" fill="#ecfdf5"/><rect x="40" y="50" width="320" height="200" rx="8" fill="#bae6fd" stroke="#0284c7" stroke-width="2"/><text x="200" y="155" text-anchor="middle" font-family="system-ui,sans-serif" font-size="13" font-weight="700" fill="#0369a1">Bassin / Espace central (${poolM3} m³)</text><circle cx="480" cy="110" r="38" fill="${primaryHex}" fill-opacity="0.75"/><circle cx="510" cy="210" r="30" fill="${primaryHex}" fill-opacity="0.75"/><text x="40" y="286" font-family="monospace" font-size="11" fill="#065f46">Terrasse : ${deckM2} m² · Orientation soleil ${sunHour}h · Budget : ${quoteXof.toLocaleString('fr-FR')} FCFA</text></svg>`,
      };
    }

    // cinema_events_pastry
    const servings = tiersCount * 22;
    const flourKg = Math.round(servings * 0.045 * 10) / 10;
    const quoteXof = modelKind === 'pastry_cake' ? servings * 1800 : 850000;
    return {
      headline:
        modelKind === 'pastry_cake'
          ? `Pièce montée ${tiersCount} étage(s) · ~${servings} parts`
          : `Plateau Scéno 3D · Pont Truss + Caméra + ${Math.round(6 * widthScale)} tables`,
      metrics: [
        { label: modelKind === 'pastry_cake' ? 'Capacité / Parts' : 'Puissance Lumière', val: modelKind === 'pastry_cake' ? `${servings} personnes` : '3× LED 300W DMX' },
        { label: modelKind === 'pastry_cake' ? 'Farine / Pâte à sucre' : 'Emprise Scène', val: modelKind === 'pastry_cake' ? `${flourKg} kg farine · ${(flourKg * 1.4).toFixed(1)} kg pâte` : `${(3.4 * widthScale).toFixed(1)}×${(2.2 * depthScale).toFixed(1)} m` },
        { label: 'Devis prestation', val: `${quoteXof.toLocaleString('fr-FR')} FCFA` },
      ],
      pitch:
        modelKind === 'pastry_cake'
          ? `Cake Design 3D (${tiersCount} étages, ~${servings} parts) — Ingrédients base: ${flourKg} kg farine. Devis indicatif : ${quoteXof.toLocaleString('fr-FR')} FCFA.`
          : `Plan Scéno / Tournage 3D — Pont lumière + scène ${(3.4 * widthScale).toFixed(1)}m. Devis indicatif : ${quoteXof.toLocaleString('fr-FR')} FCFA.`,
      svgLabel: 'Télécharger Fiche Production SVG (0 cr.)',
      svgContent: `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="320" viewBox="0 0 640 320"><rect width="640" height="320" fill="#fdf2f8"/><rect x="20" y="20" width="600" height="280" rx="10" fill="#fff" stroke="#f472b6"/><text x="40" y="54" font-family="system-ui,sans-serif" font-size="15" font-weight="700" fill="#831843">Fiche Technique · ${modelKind}</text><text x="40" y="88" font-family="monospace" font-size="12">${modelKind === 'pastry_cake' ? `Étages: ${tiersCount} · Parts: ${servings} · Farine: ${flourKg} kg` : `Scène: ${(3.4 * widthScale).toFixed(1)}m · Truss DMX 3x300W`}</text><text x="40" y="120" font-family="monospace" font-size="12">Devis estimatif : ${quoteXof.toLocaleString('fr-FR')} FCFA</text></svg>`,
    };
  }, [domain, modelKind, widthScale, heightScale, depthScale, sunHour, tiersCount, stagingVariant, alloyDensity, primaryHex, secondaryHex, accentHex, studioSpec.shortLabel]);

  const runAi = async (tier: 'tier1' | 'tier2', mode: 'text' | 'image') => {
    setAiBusy(true);
    setAiError(null);
    try {
      const res = await apiFetch<{
        text?: string;
        imageDataUrl?: string | null;
        cached?: boolean;
        creditsCharged?: number;
        notice?: string;
      }>('/api/studios/ai-assist', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          domain,
          tier,
          mode,
          prompt: `${studioSpec.label} (${modelKind}). ${technicalSummary.headline}. ${aiNotes || 'Propose une fiche technique optimisée et les conseils pour économiser la matière sans perdre en qualité.'}`,
          systemContext: `Expert senior ${studioSpec.label}. Réponds avec mesures précises, économie de matériaux et message client.`,
          accentHex,
        }),
      });
      setAiOutput(res);
      if (onRefreshWorkspace) void onRefreshWorkspace();
    } catch (err: any) {
      setAiError(err?.message || 'Assistance IA indisponible (0 crédit débité).');
    } finally {
      setAiBusy(false);
    }
  };

  if (!studioSpec.enabled) {
    return (
      <div className="p-6 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-sm text-amber-900 dark:text-amber-100">
        L’atelier « {studioSpec.label} » est temporairement désactivé par l’administrateur.
      </div>
    );
  }

  return (
    <div className="space-y-4 text-xs">
      {/* Persistent Project Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
          <input
            value={projectTitle}
            onChange={(e) => setProjectTitle(e.target.value)}
            placeholder={`Nom de la création (${studioSpec.shortLabel})...`}
            className="flex-1 min-w-[180px] max-w-xs px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-bold text-slate-900 dark:text-slate-100"
          />
          {projectId && (
            <span className="px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-200 text-[10px] font-semibold">
              Enregistré
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const first = DOMAIN_MODELS[domain][0];
              setProjectId(null);
              setProjectTitle(first.label);
              setModelKind(first.kind);
              setPrimaryHex(first.defaultPrimary);
              setSecondaryHex(first.defaultSecondary);
              setAccentHex(first.defaultAccent);
              setWidthScale(1);
              setHeightScale(1);
              setDepthScale(1);
              setExplosionFactor(0);
              setLogoDataUrl(null);
              setAiNotes('');
              setSaveNotice(null);
            }}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Nouveau
          </button>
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

      {saveNotice && (
        <div className="px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200">
          {saveNotice}
        </div>
      )}

      {/* Admin Pricing Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 text-[11px] text-slate-600 dark:text-slate-300">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
            Palier 0 : 0 cr. (3D &amp; Calculs gratuits)
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Palier 1 Éco : <strong>{tier1Cost} cr.</strong> (~{tier1Xof} FCFA)
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Palier 2 Showroom HD : <strong>{tier2Cost} cr.</strong> (~{tier2Xof} FCFA)
          </span>
        </div>
        {studioSpec.promoDiscountPercent > 0 && (
          <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-[10px]">
            {studioSpec.promoLabel || `-${studioSpec.promoDiscountPercent}%`}
          </span>
        )}
      </div>

      {/* Model Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {models.map((m) => (
          <button
            key={m.kind}
            type="button"
            onClick={() => {
              setModelKind(m.kind);
              setPrimaryHex(m.defaultPrimary);
              setSecondaryHex(m.defaultSecondary);
              setAccentHex(m.defaultAccent);
            }}
            className={`text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
              modelKind === m.kind
                ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/40'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
            }`}
          >
            <div className="font-bold text-slate-900 dark:text-slate-100">{m.label}</div>
            <div className="text-[10.5px] text-slate-500 dark:text-slate-400">{m.desc}</div>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Controls */}
        <div className="lg:col-span-5 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-sky-600" />
            Paramètres 3D &amp; Matériaux (0 cr.)
          </div>

          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1">
              <span className="text-[10.5px] text-slate-500">Couleur / Matière 1</span>
              <input type="color" value={primaryHex} onChange={(e) => setPrimaryHex(e.target.value)} className="w-full h-8 rounded cursor-pointer border border-slate-300" />
            </label>
            <label className="space-y-1">
              <span className="text-[10.5px] text-slate-500">Couleur / Plan 2</span>
              <input type="color" value={secondaryHex} onChange={(e) => setSecondaryHex(e.target.value)} className="w-full h-8 rounded cursor-pointer border border-slate-300" />
            </label>
            <label className="space-y-1">
              <span className="text-[10.5px] text-slate-500">Finition / Accent</span>
              <input type="color" value={accentHex} onChange={(e) => setAccentHex(e.target.value)} className="w-full h-8 rounded cursor-pointer border border-slate-300" />
            </label>
          </div>

          <div className="space-y-2">
            <label className="block space-y-0.5">
              <div className="flex justify-between text-[11px]">
                <span>Largeur</span>
                <span className="font-mono">{Math.round(widthScale * 100)}%</span>
              </div>
              <input type="range" min={0.65} max={1.5} step={0.05} value={widthScale} onChange={(e) => setWidthScale(Number(e.target.value))} className="w-full" />
            </label>
            <label className="block space-y-0.5">
              <div className="flex justify-between text-[11px]">
                <span>Hauteur</span>
                <span className="font-mono">{Math.round(heightScale * 100)}%</span>
              </div>
              <input type="range" min={0.65} max={1.5} step={0.05} value={heightScale} onChange={(e) => setHeightScale(Number(e.target.value))} className="w-full" />
            </label>
            <label className="block space-y-0.5">
              <div className="flex justify-between text-[11px]">
                <span>Profondeur</span>
                <span className="font-mono">{Math.round(depthScale * 100)}%</span>
              </div>
              <input type="range" min={0.65} max={1.5} step={0.05} value={depthScale} onChange={(e) => setDepthScale(Number(e.target.value))} className="w-full" />
            </label>
            <label className="block space-y-0.5">
              <div className="flex justify-between text-[11px]">
                <span className="font-semibold text-amber-700 dark:text-amber-300">Vue éclatée (assemblage)</span>
                <span className="font-mono">{Math.round(explosionFactor * 100)}%</span>
              </div>
              <input type="range" min={0} max={1} step={0.05} value={explosionFactor} onChange={(e) => setExplosionFactor(Number(e.target.value))} className="w-full" />
            </label>
          </div>

          {domain === 'jewelry_crafts' && (
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold">Alliage / Calculateur de poids</span>
              <select value={alloyDensity} onChange={(e) => setAlloyDensity(e.target.value as typeof alloyDensity)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="gold18k">Or 18 carats (15,58 g/cm³)</option>
                <option value="silver925">Argent 925 (10,36 g/cm³)</option>
                <option value="platinum">Platine 950 (21,45 g/cm³)</option>
              </select>
            </label>
          )}

          {domain === 'packaging_print' && (
            <label className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-dashed border-sky-400 bg-sky-50 dark:bg-sky-950/30 text-sky-800 dark:text-sky-200 font-semibold cursor-pointer">
              {uploadingLogo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>
                {uploadingLogo
                  ? 'Envoi vers Cloudflare R2...'
                  : logoDataUrl
                    ? 'Changer le logo plaqué 3D (R2)'
                    : 'Importer logo client sur le packaging'}
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  setUploadingLogo(true);
                  try {
                    const uploaded = await uploadStudioAssetToR2(organizationId, f, f.name);
                    setLogoDataUrl(uploaded.assetUrl);
                    setSaveNotice(`Logo « ${f.name} » stocké sur Cloudflare R2.`);
                  } catch {
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === 'string') setLogoDataUrl(reader.result);
                    };
                    reader.readAsDataURL(f);
                  } finally {
                    setUploadingLogo(false);
                    e.target.value = '';
                  }
                }}
              />
            </label>
          )}

          {domain === 'landscape_staging' && modelKind === 'landscape_staging' && (
            <div className="flex gap-2">
              <button type="button" onClick={() => setStagingVariant('empty')} className={`flex-1 py-1.5 rounded-lg font-semibold border cursor-pointer ${stagingVariant === 'empty' ? 'bg-slate-900 text-white' : 'border-slate-300 dark:border-slate-700'}`}>Avant (Vide)</button>
              <button type="button" onClick={() => setStagingVariant('furnished')} className={`flex-1 py-1.5 rounded-lg font-semibold border cursor-pointer ${stagingVariant === 'furnished' ? 'bg-slate-900 text-white' : 'border-slate-300 dark:border-slate-700'}`}>Après (Meublé)</button>
            </div>
          )}

          {domain === 'landscape_staging' && (
            <label className="block space-y-0.5">
              <div className="flex justify-between text-[11px]">
                <span className="inline-flex items-center gap-1"><Sun className="w-3 h-3 text-amber-500" /> Soleil / Ombrage</span>
                <span className="font-mono">{sunHour}:00</span>
              </div>
              <input type="range" min={6} max={19} step={1} value={sunHour} onChange={(e) => setSunHour(Number(e.target.value))} className="w-full" />
            </label>
          )}

          {domain === 'cinema_events_pastry' && modelKind === 'pastry_cake' && (
            <label className="block space-y-0.5">
              <div className="flex justify-between text-[11px]">
                <span>Nombre d’étages du gâteau</span>
                <span className="font-mono">{tiersCount} étage(s)</span>
              </div>
              <input type="range" min={1} max={5} step={1} value={tiersCount} onChange={(e) => setTiersCount(Number(e.target.value))} className="w-full" />
            </label>
          )}

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="font-bold text-slate-900 dark:text-slate-100">{technicalSummary.headline}</div>
            <div className="grid grid-cols-3 gap-1.5">
              {technicalSummary.metrics.map((m) => (
                <div key={m.label} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div className="text-[9.5px] text-slate-500">{m.label}</div>
                  <div className="font-bold font-mono text-[10.5px]">{m.val}</div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => downloadSvg(`${domain}-${modelKind}.svg`, technicalSummary.svgContent)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-sky-700 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {technicalSummary.svgLabel}
              </button>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(technicalSummary.pitch);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1600);
                }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                Copier
              </button>
              {onShareToChat && (
                <button
                  type="button"
                  onClick={() => onShareToChat(technicalSummary.pitch)}
                  className="px-2.5 py-1.5 rounded-lg bg-sky-600 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Envoyer au chat
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right 3D Viewport + Optional AI */}
        <div className="lg:col-span-7 space-y-3">
          <UniversalStudio3DViewport
            config={{
              kind: modelKind,
              primaryHex,
              secondaryHex,
              accentHex,
              widthScale,
              heightScale,
              depthScale,
              explosionFactor,
              sunHour,
              tiersCount,
              ultraHd,
              logoDataUrl,
              variant: stagingVariant,
            }}
            title={studioSpec.shortLabel}
            subtitle={technicalSummary.headline}
            heightClassName="h-[380px]"
          />

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-500" />
                Assistance IA Métier (optionnelle)
              </span>
              <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer">
                <input type="checkbox" checked={ultraHd} onChange={(e) => setUltraHd(e.target.checked)} />
                Éclairage Showroom 3D HD
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                value={aiNotes}
                onChange={(e) => setAiNotes(e.target.value)}
                placeholder="Précisez votre demande (ex: optimisation de chutes, variante luxe, devis client)..."
                className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={aiBusy}
                onClick={() => void runAi('tier1', 'text')}
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-sky-700 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {aiBusy ? '...' : `Optimisation Éco (${tier1Cost} cr.)`}
              </button>
              <button
                type="button"
                disabled={aiBusy}
                onClick={() => void runAi('tier2', 'image')}
                className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
              >
                {aiBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin inline" /> : <Camera className="w-3.5 h-3.5 inline mr-1" />}
                Rendu HD ({tier2Cost} cr.)
              </button>
            </div>
            {aiError && <div className="text-rose-600">{aiError}</div>}
            {aiOutput && (
              <div className="p-3 rounded-lg bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 space-y-2">
                {aiOutput.imageDataUrl && (
                  <img src={aiOutput.imageDataUrl} alt="Rendu HD Atelier" className="w-full max-h-72 object-contain rounded-lg border border-slate-200" />
                )}
                {aiOutput.text && <div className="whitespace-pre-line text-slate-800 dark:text-slate-200">{aiOutput.text}</div>}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Saved Creations Panel (0 fake demo data) */}
      <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
            <FolderOpen className="w-4 h-4 text-sky-600" />
            Mes créations sauvegardées ({savedProjects.length})
          </span>
        </div>
        {projectsLoading ? (
          <div className="py-4 flex justify-center">
            <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
          </div>
        ) : savedProjects.length === 0 ? (
          <div className="py-4 text-center text-[11px] text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
            Aucune création sauvegardée dans cet atelier. Personnalisez votre modèle 3D et cliquez sur « Sauvegarder ».
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {savedProjects.map((rec) => (
              <div
                key={rec.id}
                className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 dark:text-slate-100 truncate">{rec.title}</div>
                  <div className="text-[10.5px] text-slate-500 truncate">
                    {rec.modelKind} · L {Math.round(rec.widthScale * 100)}% · H {Math.round(rec.heightScale * 100)}%
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleOpenSavedProject(rec)}
                    className="px-2.5 py-1 rounded-md bg-slate-900 dark:bg-sky-600 text-white font-semibold cursor-pointer"
                  >
                    Ouvrir 3D
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteSavedProject(rec.id)}
                    aria-label="Supprimer création"
                    className="p-1 rounded-md border border-rose-200 text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <StudioMicroPacksBar
        organizationId={organizationId}
        domain={domain}
        currency={currency}
        matrix={pricing}
        onRefreshWorkspace={onRefreshWorkspace}
      />
    </div>
  );
};

// ============================================================================
// JUMEAU 3D RÉPARATION UNIVERSELLE (Auto/Moto, Froid/Clim, Plomberie, Solaire)
// ============================================================================

export const RepairTwin3DPanel: React.FC = () => {
  const [kind, setKind] = useState<'repair_auto' | 'repair_hvac' | 'repair_plumbing' | 'repair_solar'>('repair_auto');
  const [explosionFactor, setExplosionFactor] = useState(0.25);

  const items: Array<{ id: typeof kind; label: string; hint: string }> = [
    { id: 'repair_auto', label: 'Moteur & Freinage Auto/Moto', hint: 'Bloc moteur, culasse, 4 cylindres & disque/étrier' },
    { id: 'repair_hvac', label: 'Froid / Clim Split & Frigo', hint: 'Split intérieur, groupe compresseur, ventilo & liaisons cuivre' },
    { id: 'repair_plumbing', label: 'Plomberie & Surpresseur', hint: 'Pompe surpresseur, collecteur, piquages & vannes d’arrêt' },
    { id: 'repair_solar', label: 'Installation Solaire Toiture', hint: 'Panneaux PV, châssis incliné & raccordement onduleur' },
  ];

  const active = items.find((i) => i.id === kind)!;

  return (
    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
          <Wrench className="w-4 h-4 text-emerald-600" />
          Jumeau Technique 3D Éclaté (0 crédit)
        </span>
        <label className="inline-flex items-center gap-2 text-[11px]">
          Vue éclatée ({Math.round(explosionFactor * 100)}%)
          <input type="range" min={0} max={1} step={0.05} value={explosionFactor} onChange={(e) => setExplosionFactor(Number(e.target.value))} className="w-28" />
        </label>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {items.map((it) => (
          <button
            key={it.id}
            type="button"
            onClick={() => setKind(it.id)}
            className={`px-2.5 py-1.5 rounded-lg font-semibold border cursor-pointer ${
              kind === it.id ? 'bg-slate-900 dark:bg-emerald-700 text-white border-transparent' : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            {it.label}
          </button>
        ))}
      </div>
      <UniversalStudio3DViewport
        config={{ kind, primaryHex: '#0284c7', secondaryHex: '#cbd5e1', accentHex: '#f59e0b', explosionFactor }}
        title={active.label}
        subtitle={active.hint}
        heightClassName="h-[290px]"
      />
    </div>
  );
};

// ============================================================================
// VISUALISEUR 3D SANTÉ, DENTAIRE & OPTIQUE (0 cr.)
// ============================================================================

export const MedicalTwin3DPanel: React.FC = () => {
  const [kind, setKind] = useState<'medical_dental' | 'medical_optic' | 'medical_anatomy'>('medical_dental');
  const [explosionFactor, setExplosionFactor] = useState(0.2);

  const items: Array<{ id: typeof kind; label: string; hint: string }> = [
    { id: 'medical_dental', label: 'Arcade Dentaire 3D', hint: 'Gencive, dents, couronnes / implants pédagogiques' },
    { id: 'medical_optic', label: 'Optique & Monture 3D', hint: 'Monture, verres correcteurs réfractifs, pont & branches' },
    { id: 'medical_anatomy', label: 'Colonne Vertébrale & Articulations', hint: 'Vertèbres, disques intervertébraux & repères kiné' },
  ];

  const active = items.find((i) => i.id === kind)!;

  return (
    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
          <HeartPulse className="w-4 h-4 text-rose-600" />
          Visualiseur Pédagogique Patient 3D (0 crédit)
        </span>
        <label className="inline-flex items-center gap-2 text-[11px]">
          Séparation / Éclaté ({Math.round(explosionFactor * 100)}%)
          <input type="range" min={0} max={1} step={0.05} value={explosionFactor} onChange={(e) => setExplosionFactor(Number(e.target.value))} className="w-28" />
        </label>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {items.map((it) => (
          <button
            key={it.id}
            type="button"
            onClick={() => setKind(it.id)}
            className={`px-2.5 py-1.5 rounded-lg font-semibold border cursor-pointer ${
              kind === it.id ? 'bg-slate-900 dark:bg-rose-700 text-white border-transparent' : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            {it.label}
          </button>
        ))}
      </div>
      <UniversalStudio3DViewport
        config={{ kind, primaryHex: '#0ea5e9', secondaryHex: '#f1f5f9', accentHex: '#f59e0b', explosionFactor }}
        title={active.label}
        subtitle={active.hint}
        heightClassName="h-[290px]"
      />
    </div>
  );
};

// Keep unused icon imports cleanly referenced if needed by consumers
export const STUDIO_WORKBENCH_ICONS = { Box, Hammer, Package, Trees };
