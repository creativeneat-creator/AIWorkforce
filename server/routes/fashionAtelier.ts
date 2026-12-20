import express from 'express';
import {
  buildFashionFlatPatternSvg,
  calculateFabricAndCost,
  FASHION_GARMENT_CUTS,
  generateVisagismPlan,
  type FashionGarmentCutId,
} from '../../src/shared/fashionCatalog.ts';
import { verifySupabaseAuth, type AuthenticatedRequest } from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import {
  generateFashionAiRender,
  getFashionCatalogBundleDynamic,
} from '../services/fashionAtelierService.ts';

const router = express.Router();

function isValidCutId(id: string): id is FashionGarmentCutId {
  return FASHION_GARMENT_CUTS.some((c) => c.id === id);
}

router.get('/fashion/catalog', async (_req, res) => {
  try {
    res.json(await getFashionCatalogBundleDynamic());
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur chargement catalogue mode.' });
  }
});

router.post('/fashion/calculate', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    const cutId = isValidCutId(String(body.cutId || '')) ? (body.cutId as FashionGarmentCutId) : 'robe_sirene';
    const result = calculateFabricAndCost({
      cutId,
      fabricId: String(body.fabricId || 'wax'),
      sizeCode: String(body.sizeCode || 'M'),
      marginPercent: body.marginPercent !== undefined ? Number(body.marginPercent) : undefined,
      hasMatchingPattern: body.hasMatchingPattern !== false,
      customFabricPricePerMeterXof:
        body.customFabricPricePerMeterXof !== undefined ? Number(body.customFabricPricePerMeterXof) : undefined,
      customLaborXof: body.customLaborXof !== undefined ? Number(body.customLaborXof) : undefined,
    });
    res.json({ calculation: result });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur calcul métrage.' });
  }
});

router.post('/fashion/flat-pattern-svg', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    const cutId = isValidCutId(String(body.cutId || '')) ? (body.cutId as FashionGarmentCutId) : 'robe_sirene';
    const calc = calculateFabricAndCost({
      cutId,
      fabricId: String(body.fabricId || 'wax'),
      sizeCode: String(body.sizeCode || 'M'),
      marginPercent: body.marginPercent !== undefined ? Number(body.marginPercent) : undefined,
    });
    const svg = buildFashionFlatPatternSvg({
      cutId,
      title: typeof body.title === 'string' ? body.title.slice(0, 60) : undefined,
      countryLabel: String(body.countryLabel || 'Bénin').slice(0, 40),
      fabricLabel: String(body.fabricLabel || 'Wax').slice(0, 40),
      occasion: String(body.occasion || 'Cérémonie').slice(0, 40),
      sizeCode: String(body.sizeCode || 'M').slice(0, 12),
      neckline: typeof body.neckline === 'string' ? body.neckline : undefined,
      sleeves: typeof body.sleeves === 'string' ? body.sleeves : undefined,
      accentColor: typeof body.accentColor === 'string' ? body.accentColor : undefined,
      primaryColor: typeof body.primaryColor === 'string' ? body.primaryColor : undefined,
      watermark: typeof body.watermark === 'string' ? body.watermark : undefined,
      calc,
    });
    res.json({ svg, calculation: calc, creditsCharged: 0 });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de générer la fiche atelier SVG.' });
  }
});

router.post('/fashion/render', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    const organizationId = String(body.organizationId || '').trim();
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    const userId = req.authUser?.id || 'preview-user';
    const userEmail = req.authUser?.email || 'session@locale.privee';
    if (!req.isPreviewSession && req.authUser) {
      await repository.assertOrganizationAccess(userId, organizationId);
    }

    const tier =
      body.tier === 'tier2_studio_hd' ? 'tier2_studio_hd' : 'tier1_fast_preview';
    const cutId = isValidCutId(String(body.cutId || '')) ? (body.cutId as FashionGarmentCutId) : 'robe_sirene';

    const result = await generateFashionAiRender({
      organizationId,
      userId,
      userEmail,
      tier,
      cutId,
      fabricId: String(body.fabricId || 'wax'),
      cultureId: String(body.cultureId || 'benin-kanvo'),
      occasion: String(body.occasion || 'Mariage coutumier / Dot').slice(0, 80),
      sizeCode: String(body.sizeCode || 'M').slice(0, 12),
      neckline: typeof body.neckline === 'string' ? body.neckline.slice(0, 60) : undefined,
      sleeves: typeof body.sleeves === 'string' ? body.sleeves.slice(0, 60) : undefined,
      gender: ['femme', 'homme', 'mixte'].includes(body.gender) ? body.gender : undefined,
      customNotes: typeof body.customNotes === 'string' ? body.customNotes.slice(0, 400) : undefined,
      watermarkText: typeof body.watermarkText === 'string' ? body.watermarkText.slice(0, 45) : undefined,
      fabricImageDataUrl: typeof body.fabricImageDataUrl === 'string' ? body.fabricImageDataUrl : null,
      confirmedPaidRender: Boolean(body.confirmedPaidRender),
      accentColor: typeof body.accentColor === 'string' ? body.accentColor : undefined,
      sculpt: body.sculpt && typeof body.sculpt === 'object' ? body.sculpt : undefined,
      modelRef: typeof body.modelRef === 'string' ? body.modelRef.slice(0, 60) : undefined,
      modelName: typeof body.modelName === 'string' ? body.modelName.slice(0, 120) : undefined,
      refinementInstruction:
        typeof body.refinementInstruction === 'string' ? body.refinementInstruction.slice(0, 400) : undefined,
    });

    res.json(result);
  } catch (err: any) {
    const status = Number(err?.statusCode || 500);
    res.status(status >= 400 && status < 600 ? status : 500).json({
      error: err?.message || 'Erreur lors de la génération mode.',
      code: err?.code,
      microPacks: err?.microPacks,
    });
  }
});

router.post('/fashion/visagism', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    const plan = generateVisagismPlan({
      faceShape: String(body.faceShape || 'ovale'),
      hairType: String(body.hairType || 'crepus_4c'),
      skinTone: String(body.skinTone || 'chocolat_dore'),
      occasion: String(body.occasion || 'Mariage / Soirée').slice(0, 80),
      outfitColors: typeof body.outfitColors === 'string' ? body.outfitColors.slice(0, 60) : undefined,
    });
    res.json({ plan, creditsCharged: 0 });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur diagnostic visagisme.' });
  }
});

export default router;
