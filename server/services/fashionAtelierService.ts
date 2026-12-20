import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import {
  ARTISAN_MICRO_PACKS,
  CULTURAL_FASHION_PRESETS,
  FABRIC_CATALOG,
  FASHION_ECONOMY_TIERS,
  FASHION_GARMENT_CUTS,
  FASHION_TIER_1_COST,
  FASHION_TIER_2_COST,
  calculateFabricAndCost,
  type FabricCalculationResult,
  type FashionGarmentCutId,
} from '../../src/shared/fashionCatalog.ts';
import type { GarmentSculptParams } from '../../src/shared/fashionCatalog10k.ts';
import { repository } from './repository.ts';
import { buildProceduralGraphicPngBuffer } from './documentExporter.ts';
import { getStudioPricingSummaryForDomain } from './verticalStudiosService.ts';

export interface FashionRenderRequest {
  organizationId: string;
  userId: string;
  userEmail: string;
  tier: 'tier1_fast_preview' | 'tier2_studio_hd';
  cutId: FashionGarmentCutId;
  fabricId: string;
  cultureId: string;
  occasion: string;
  sizeCode: string;
  neckline?: string;
  sleeves?: string;
  gender?: 'femme' | 'homme' | 'mixte';
  customNotes?: string;
  watermarkText?: string;
  fabricImageDataUrl?: string | null;
  confirmedPaidRender?: boolean;
  accentColor?: string;
  sculpt?: Partial<GarmentSculptParams>;
  modelRef?: string;
  modelName?: string;
  refinementInstruction?: string;
}

export interface FashionRenderResponse {
  ok: boolean;
  tier: 'tier1_fast_preview' | 'tier2_studio_hd';
  cacheHit: boolean;
  creditsCharged: number;
  imageDataUrl: string;
  mimeType: string;
  isAiGenerated: boolean;
  modelUsed: string;
  stylingNote: string;
  whatsappPitch: string;
  calculation: FabricCalculationResult;
  notice?: string;
}

// Smart textile & render cache (saves real credits & API spend when declining variants of same fabric)
const fashionRenderCache = new Map<string, {
  imageDataUrl: string;
  mimeType: string;
  isAiGenerated: boolean;
  modelUsed: string;
  stylingNote: string;
  whatsappPitch: string;
  createdAt: number;
}>();

function parseDataUrl(dataUrl?: string | null): { mimeType: string; base64: string } | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return null;
  const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const base64 = match[2].replace(/\s+/g, '');
  if (base64.length > 5_500_000) return null; // ~4MB safety cap
  return { mimeType: mime, base64 };
}

function computeRenderCacheKey(req: FashionRenderRequest, fabricHash: string): string {
  const raw = JSON.stringify({
    tier: req.tier,
    cutId: req.cutId,
    fabricId: req.fabricId,
    cultureId: req.cultureId,
    occasion: req.occasion.trim().toLowerCase(),
    sizeCode: req.sizeCode,
    neckline: req.neckline || '',
    sleeves: req.sleeves || '',
    gender: req.gender || '',
    notes: (req.customNotes || '').trim().toLowerCase(),
    refinement: (req.refinementInstruction || '').trim().toLowerCase(),
    modelRef: (req.modelRef || '').trim().toLowerCase(),
    sculpt: req.sculpt || null,
    fabricHash,
    wm: req.tier === 'tier1_fast_preview' ? (req.watermarkText || '').trim().toLowerCase() : '',
  });
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 32);
}

function buildFashionPrompt(req: FashionRenderRequest, isHd: boolean): string {
  const cut = FASHION_GARMENT_CUTS.find((c) => c.id === req.cutId) || FASHION_GARMENT_CUTS[0];
  const fabric = FABRIC_CATALOG.find((f) => f.id === req.fabricId) || FABRIC_CATALOG[0];
  const culture = CULTURAL_FASHION_PRESETS.find((c) => c.id === req.cultureId) || CULTURAL_FASHION_PRESETS[0];

  const qualityBlock = isHd
    ? 'Ultra-photorealistic 3D haute couture studio photography, editorial softbox lighting, crisp fabric weave micro-texture, natural drape physics, clean neutral luxury backdrop, museum-grade finish, full-length mannequin or fashion lookbook presentation, front 3/4 angle.'
    : 'Clean economical rapid fashion atelier concept render, accurate silhouette and fabric print mapping, soft daylight studio backdrop, fast preview clarity.';

  const wmLine =
    !isHd && req.watermarkText?.trim()
      ? `Include a very subtle semi-transparent diagonal watermark reading "© ${req.watermarkText.trim().slice(0, 32)}".`
      : 'No watermark, no random text, no distorted logos.';

  const sculptParts: string[] = [];
  if (req.sculpt) {
    const s = req.sculpt;
    if (s.shoulders !== undefined && Math.abs(s.shoulders - 1) > 0.05) {
      sculptParts.push(s.shoulders > 1 ? `structured wider shoulders (${Math.round(s.shoulders * 100)}%)` : `soft narrow shoulders (${Math.round(s.shoulders * 100)}%)`);
    }
    if (s.bust !== undefined && Math.abs(s.bust - 1) > 0.05) {
      sculptParts.push(s.bust > 1 ? `fuller draped bust (${Math.round(s.bust * 100)}%)` : `fitted sleek bodice (${Math.round(s.bust * 100)}%)`);
    }
    if (s.waist !== undefined && Math.abs(s.waist - 1) > 0.05) {
      sculptParts.push(s.waist < 1 ? `cinched sculpted waist (${Math.round(s.waist * 100)}%)` : `relaxed straight waist (${Math.round(s.waist * 100)}%)`);
    }
    if (s.hips !== undefined && Math.abs(s.hips - 1) > 0.05) {
      sculptParts.push(s.hips > 1 ? `curvy accentuated hips (${Math.round(s.hips * 100)}%)` : `slim tailored hips (${Math.round(s.hips * 100)}%)`);
    }
    if (s.hem !== undefined && Math.abs(s.hem - 1) > 0.05) {
      sculptParts.push(s.hem > 1 ? `flared dramatic lower hem (${Math.round(s.hem * 100)}%)` : `tapered narrow lower hem (${Math.round(s.hem * 100)}%)`);
    }
    if (s.length !== undefined && Math.abs(s.length - 1) > 0.05) {
      sculptParts.push(s.length < 0.85 ? 'midi/short elevated length' : s.length > 1.08 ? 'floor-sweeping maxi train length' : 'classic ankle length');
    }
    if (s.pleats !== undefined && Math.abs(s.pleats - 1) > 0.1) {
      sculptParts.push(s.pleats > 1 ? 'rich sculpted deep pleats' : 'minimal smooth flat drape');
    }
    if (s.asymmetry !== undefined && Math.abs(s.asymmetry) > 0.08) {
      sculptParts.push(`editorial asymmetric diagonal hemline and shoulder balance (${s.asymmetry > 0 ? 'right elevated' : 'left elevated'})`);
    }
    if (s.collarHeight !== undefined && s.collarHeight > 0.55) {
      sculptParts.push('elevated regal high-stand collar');
    }
    if (s.beltWidth !== undefined && s.beltWidth > 0.55) {
      sculptParts.push('prominent tailored waist belt accent');
    }
  }

  return [
    qualityBlock,
    req.modelName ? `Model design concept: ${req.modelName}${req.modelRef ? ` (ref ${req.modelRef})` : ''}.` : '',
    `Garment cut: ${cut.label} (${cut.silhouetteDescription}).`,
    `Target gender/body: ${req.gender || cut.gender}, size ${req.sizeCode}.`,
    `Neckline: ${req.neckline || 'balanced refined neckline'}. Sleeves: ${req.sleeves || 'harmonious tailored sleeves'}.`,
    `Occasion: ${req.occasion}.`,
    `Primary fabric: ${fabric.label} (${fabric.drapeNote}). If a fabric reference image is attached, faithfully preserve its exact colors, woven lines, medallions, borders and grain direction (smart fabric mapping, zero unwanted white photo borders).`,
    `Cultural & country heritage: ${culture.countryName} — ${culture.traditionLabel}. ${culture.promptDirective}`,
    sculptParts.length > 0 ? `Exact tailoring & silhouette adjustments: ${sculptParts.join(', ')}.` : '',
    req.accentColor ? `Secondary trim/embroidery accent color: ${req.accentColor}.` : '',
    req.customNotes?.trim() ? `Atelier custom request: ${req.customNotes.trim().slice(0, 360)}.` : '',
    req.refinementInstruction?.trim() ? `Iterative refinement requested by designer: ${req.refinementInstruction.trim().slice(0, 360)}.` : '',
    wmLine,
  ]
    .filter(Boolean)
    .join('\n');
}

export async function generateFashionAiRender(req: FashionRenderRequest): Promise<FashionRenderResponse> {
  const isHd = req.tier === 'tier2_studio_hd';
  const pricingSummary = await getStudioPricingSummaryForDomain('fashion');
  if (!pricingSummary.studio.enabled) {
    throw Object.assign(
      new Error('L’Atelier Mode 3D est temporairement désactivé par l’administrateur.'),
      { statusCode: 403, code: 'STUDIO_DISABLED' },
    );
  }
  const creditCost = isHd ? pricingSummary.tier2EffectiveCredits : pricingSummary.tier1EffectiveCredits;

  if (isHd && !req.confirmedPaidRender) {
    throw Object.assign(
      new Error(`Confirmation explicite requise avant de lancer un rendu Studio HD (${creditCost} crédit(s)).`),
      { statusCode: 400, code: 'HD_CONFIRMATION_REQUIRED' },
    );
  }

  const cut = FASHION_GARMENT_CUTS.find((c) => c.id === req.cutId) || FASHION_GARMENT_CUTS[0];
  const fabric = FABRIC_CATALOG.find((f) => f.id === req.fabricId) || FABRIC_CATALOG[0];
  const culture = CULTURAL_FASHION_PRESETS.find((c) => c.id === req.cultureId) || CULTURAL_FASHION_PRESETS[0];

  const calc = calculateFabricAndCost({
    cutId: cut.id,
    fabricId: fabric.id,
    sizeCode: req.sizeCode,
  });

  const parsedFabric = parseDataUrl(req.fabricImageDataUrl);
  const fabricHash = parsedFabric
    ? crypto.createHash('sha256').update(parsedFabric.base64.slice(0, 64_000)).digest('hex').slice(0, 16)
    : `swatch-${req.fabricId}`;

  const cacheKey = computeRenderCacheKey(req, fabricHash);
  const cached = fashionRenderCache.get(cacheKey);
  if (cached && Date.now() - cached.createdAt < 1000 * 60 * 60 * 24 * 7) {
    return {
      ok: true,
      tier: req.tier,
      cacheHit: true,
      creditsCharged: 0,
      imageDataUrl: cached.imageDataUrl,
      mimeType: cached.mimeType,
      isAiGenerated: cached.isAiGenerated,
      modelUsed: `${cached.modelUsed} (Cache textile · 0 cr.)`,
      stylingNote: cached.stylingNote,
      whatsappPitch: cached.whatsappPitch,
      calculation: calc,
      notice: 'Résultat servi instantanément depuis votre cache textile intelligent : 0 crédit débité.',
    };
  }

  // Verify credit balance before any paid generation
  const boot = await repository.getBootstrapData(req.userId, req.userEmail, req.organizationId);
  const availableCredits =
    Number(boot.wallet?.monthlyIncludedCredits || 0) + Number(boot.wallet?.purchasedCredits || 0);

  if (creditCost > 0 && availableCredits < creditCost) {
    throw Object.assign(
      new Error(
        `Solde insuffisant (${availableCredits.toFixed(1)} cr.). Ce palier requiert ${creditCost} crédit(s). Utilisez gratuitement le Studio 3D local (0 cr.) ou activez un Micro-Pack Atelier.`,
      ),
      { statusCode: 402, code: 'CREDIT_INSUFFICIENT', microPacks: pricingSummary.activeMicroPacks },
    );
  }

  const prompt = buildFashionPrompt(req, isHd);
  const stylingNote = [
    `Coupe : ${cut.label} (${culture.countryName} — ${culture.traditionLabel})`,
    `Tissu : ${fabric.label} · ${calc.metersNeeded} m (${calc.yardsNeeded} yds · ${calc.pagnes6Yards} pagne(s) de 6 yds)`,
    `Conseil coupe : ${calc.cuttingTip}`,
    `Entretien : ${fabric.careNote}`,
  ].join('\n');

  const whatsappPitch = `Bonjour ✨ Voici la proposition *${cut.label}* (${culture.countryName}) conçue avec votre tissu *${fabric.label}* pour *${req.occasion}*.\n• Tissu nécessaire : ${calc.metersNeeded} m (${calc.pagnes6Yards} pagne${calc.pagnes6Yards > 1 ? 's' : ''} de 6 yards)\n• Prix conseillé : ${calc.recommendedSellingPriceXof.toLocaleString('fr-FR')} FCFA (~${calc.recommendedSellingPriceEur} €)\n• Acompte pour lancer la coupe : ${calc.recommendedDepositXof.toLocaleString('fr-FR')} FCFA${!isHd && req.watermarkText ? `\n(Maquette protégée © ${req.watermarkText} — rendu HD sans filigrane dès acompte)` : ''}`;

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  let imageDataUrl = '';
  let mimeType = 'image/png';
  let isAiGenerated = false;
  let modelUsed = 'atelier-local-fallback';
  let notice: string | undefined;

  if (apiKey) {
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const parts: any[] = [];
      if (parsedFabric) {
        parts.push({
          inlineData: {
            mimeType: parsedFabric.mimeType,
            data: parsedFabric.base64,
          },
        });
      }
      parts.push({ text: prompt });

      const response = await ai.models.generateContent({
        model: isHd ? 'gemini-3.1-flash-image-preview' : 'gemini-3.1-flash-lite-image',
        contents: [{ role: 'user', parts }],
        config: {
          responseModalities: ['IMAGE'],
          imageConfig: { aspectRatio: '3:4' },
        },
      });
      const imgPart = response.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      if (imgPart?.inlineData?.data) {
        mimeType = imgPart.inlineData.mimeType || 'image/png';
        imageDataUrl = `data:${mimeType};base64,${imgPart.inlineData.data}`;
        isAiGenerated = true;
        modelUsed = isHd ? 'gemini-3.1-flash-image-preview (Studio HD)' : 'gemini-3.1-flash-lite-image (Éco Data)';
      }
    } catch (err: any) {
      notice = `Rendu IA indisponible momentanément (${err?.message?.slice(0, 90) || 'erreur modèle'}). Aucun crédit n’a été débité.`;
    }
  } else {
    notice = 'Clé IA image non configurée sur cet environnement : aucun crédit débité. Utilisez le Studio 3D local gratuit (0 cr.) et la Fiche Atelier SVG.';
  }

  let actualCreditsCharged = 0;
  if (isAiGenerated) {
    await repository.meterCredits(
      req.organizationId,
      'ai_reasoning',
      -creditCost,
      `Atelier Mode 3D (${isHd ? 'Studio HD' : 'Aperçu Éco'}) : ${cut.label}`,
      `fashion-${cacheKey}`,
    );
    actualCreditsCharged = creditCost;
    fashionRenderCache.set(cacheKey, {
      imageDataUrl,
      mimeType,
      isAiGenerated,
      modelUsed,
      stylingNote,
      whatsappPitch,
      createdAt: Date.now(),
    });
    if (fashionRenderCache.size > 150) {
      const oldestKey = fashionRenderCache.keys().next().value;
      if (oldestKey) fashionRenderCache.delete(oldestKey);
    }
  } else {
    const fallbackBuf = buildProceduralGraphicPngBuffer(480, 640, req.accentColor || cut.defaultAccentHex);
    imageDataUrl = `data:image/png;base64,${fallbackBuf.toString('base64')}`;
  }

  return {
    ok: true,
    tier: req.tier,
    cacheHit: false,
    creditsCharged: actualCreditsCharged,
    imageDataUrl,
    mimeType,
    isAiGenerated,
    modelUsed,
    stylingNote,
    whatsappPitch,
    calculation: calc,
    notice,
  };
}

export function getFashionCatalogBundle() {
  return {
    tiers: FASHION_ECONOMY_TIERS,
    microPacks: ARTISAN_MICRO_PACKS,
    cuts: FASHION_GARMENT_CUTS,
    cultures: CULTURAL_FASHION_PRESETS,
    fabrics: FABRIC_CATALOG,
  };
}

export async function getFashionCatalogBundleDynamic() {
  const summary = await getStudioPricingSummaryForDomain('fashion');
  return {
    tiers: FASHION_ECONOMY_TIERS.map((t) => {
      if (t.key === 'tier1_fast_preview') {
        return {
          ...t,
          creditCost: summary.tier1EffectiveCredits,
          estimatedXof: `~ ${summary.tier1EstimatedXof.toLocaleString('fr-FR')} FCFA`,
          badge: `${summary.tier1EffectiveCredits} crédit`,
        };
      }
      if (t.key === 'tier2_studio_hd') {
        return {
          ...t,
          creditCost: summary.tier2EffectiveCredits,
          estimatedXof: `~ ${summary.tier2EstimatedXof.toLocaleString('fr-FR')} FCFA`,
          badge: `${summary.tier2EffectiveCredits} crédits · Confirmation`,
        };
      }
      return t;
    }),
    microPacks: summary.activeMicroPacks,
    pricingMatrix: summary.matrix,
    cuts: FASHION_GARMENT_CUTS,
    cultures: CULTURAL_FASHION_PRESETS,
    fabrics: FABRIC_CATALOG,
  };
}
