import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BTP_ASSET_CATALOG,
  DEFAULT_BTP_FEATURE_PRICING,
  buildVillaTemplateElements,
  calculateBtpProjectBom,
  calculatePainterProBom,
  createBlankBtpProject,
} from '../src/shared/btp3dCatalog.ts';
import {
  ALL_STUDIO_DOMAINS,
  DEFAULT_STUDIO_PRICING_MATRIX,
  computeEffectiveBtpFeatureCost,
  detectStudioDomainFromAgent,
  resolveEffectiveAssetTier,
} from '../src/shared/verticalStudios.ts';
import {
  UNIFIED_JOB_POSITIONS,
  findUnifiedJobPositionsByQuery,
} from '../src/shared/unifiedWorkforceCatalog.ts';
import { computeUnlockedRoleCapabilities } from '../src/shared/roleIntelligence.ts';
import {
  sanitizeStudioPricingInput,
  upsertBtpProject,
  upsertUniversalStudioProject,
} from '../server/services/verticalStudiosService.ts';

test('calculateBtpProjectBom computes cement, rebar Ø6-Ø12, blocks, sand/gravel and tools accurately', () => {
  const project = createBlankBtpProject('Villa R+1 Cotonou', 'Bénin');
  const template = buildVillaTemplateElements(2);
  const fullProject = { ...project, ...template };

  const bom = calculateBtpProjectBom(fullProject);

  assert.ok(bom.totalFloorAreaM2 > 100, 'Expected multi-floor area > 100 m2');
  assert.ok(bom.cementBags50kg > 150, 'Expected cement bags > 150 for 2-level villa');
  assert.ok(bom.rebarBars12mTotal > 80, 'Expected steel rebar bars > 80');
  assert.ok(bom.rebarBreakdown.phi6 > 0 && bom.rebarBreakdown.phi8 > 0 && bom.rebarBreakdown.phi10 > 0 && bom.rebarBreakdown.phi12 > 0);
  assert.ok(bom.rebarBreakdown.bindingWireKg > 0);
  assert.ok(bom.aggloBlocksCount > 1000, 'Expected agglo blocks > 1000');
  assert.ok(bom.sandM3 > 5 && bom.gravelM3 > 5);
  assert.ok(bom.toolsChecklist.some((t) => t.name.toLowerCase().includes('bétonnière')));
  assert.ok(bom.grandTotalXof > bom.materialTotalXof && bom.laborEstimateXof > 0);
});

test('calculatePainterProBom splits paint pots 20L/15L/5L, primer, putty and tools', () => {
  const project = createBlankBtpProject('Peinture Salon', 'Côte d’Ivoire');
  const result = calculatePainterProBom(project.painterState, project.marketPrices);

  assert.ok(result.totalPaintableM2 > 50);
  assert.ok(result.cansBreakdown.totalCanLiters >= result.totalLitersFinish);
  assert.ok(result.cansBreakdown.pots20L + result.cansBreakdown.pots15L + result.cansBreakdown.pots5L >= 1);
  assert.ok(result.primerLiters > 0);
  assert.ok(result.puttyKg > 0);
  assert.ok(result.toolsNeeded.some((t) => t.tool.toLowerCase().includes('rouleaux')));
  assert.ok(result.totalQuoteXof > result.materialCostXof);
});

test('computeEffectiveBtpFeatureCost & sanitizeStudioPricingInput preserve Admin free/paid switches', () => {
  const custom = sanitizeStudioPricingInput(
    {
      studios: {
        btp_painting: { promoDiscountPercent: 20, promoLabel: '-20%' },
      },
      btpFeatures: {
        hdRealisticMode: 0, // Admin marks HD 3D free
        assetPackPremiumExterior: 5, // Admin sets paid 5 cr.
        aiSketch2dTo3d: 4,
      },
    },
    DEFAULT_STUDIO_PRICING_MATRIX,
  );

  assert.equal(computeEffectiveBtpFeatureCost(custom, 'hdRealisticMode'), 0);
  assert.equal(computeEffectiveBtpFeatureCost(custom, 'assetPackPremiumExterior'), 4); // 5 * 0.8 promo
  assert.equal(computeEffectiveBtpFeatureCost(custom, 'aiSketch2dTo3d'), 3.2); // 4 * 0.8 promo
  assert.equal(custom.btpFeatures.glbCustomImport, DEFAULT_BTP_FEATURE_PRICING.glbCustomImport);
});

test('resolveEffectiveAssetTier respects Admin per-asset free/paid overrides', () => {
  const poolAsset = BTP_ASSET_CATALOG.find((a) => a.tierCategory === 'premium_exterior');
  const sofaAsset = BTP_ASSET_CATALOG.find((a) => a.tierCategory === 'free');
  assert.ok(poolAsset && sofaAsset);

  assert.equal(resolveEffectiveAssetTier(poolAsset, DEFAULT_STUDIO_PRICING_MATRIX), 'premium_exterior');
  assert.equal(resolveEffectiveAssetTier(sofaAsset, DEFAULT_STUDIO_PRICING_MATRIX), 'free');

  const updated = sanitizeStudioPricingInput(
    {
      btpAssetOverrides: {
        [poolAsset.id]: 'free',
        [sofaAsset.id]: 'interior_pack',
      },
    },
    DEFAULT_STUDIO_PRICING_MATRIX,
  );

  assert.equal(resolveEffectiveAssetTier(poolAsset, updated), 'free');
  assert.equal(resolveEffectiveAssetTier(sofaAsset, updated), 'interior_pack');
});

test('UNIFIED_JOB_POSITIONS exposes company roles and specialized artisanal 3D roles individually', () => {
  assert.ok(UNIFIED_JOB_POSITIONS.length >= 250, `Expected >=250 unified single roles, got ${UNIFIED_JOB_POSITIONS.length}`);
  const painters = findUnifiedJobPositionsByQuery('peintre');
  assert.ok(painters.length >= 1, 'Peintre must match unified search');
  const multi = findUnifiedJobPositionsByQuery('peintre, carreleur maçon');
  assert.ok(multi.length >= 2, 'Multi-term search peintre, carreleur maçon must return matching artisans');
  const carreleurs = findUnifiedJobPositionsByQuery('peintre carreleur');
  assert.ok(carreleurs.length >= 1, 'Peintre Carreleur must be searchable as a single position');
  const menuisiers = findUnifiedJobPositionsByQuery('menuisier');
  assert.ok(menuisiers.length >= 1, 'Menuisier must be searchable individually');
  const bijoutiers = findUnifiedJobPositionsByQuery('bijoutier');
  assert.ok(bijoutiers.length >= 1, 'Bijoutier must be searchable individually');
});

test('detectStudioDomainFromAgent and computeUnlockedRoleCapabilities expose matching 3D domains', () => {
  assert.equal(detectStudioDomainFromAgent({ roleTitle: 'Styliste Pagne & Haute Couture' }), 'fashion');
  assert.equal(detectStudioDomainFromAgent({ roleTitle: 'Peintre Carreleur & Revêtements' }), 'btp_painting');
  assert.equal(detectStudioDomainFromAgent({ roleTitle: 'Mécanicien Auto & Moto Toutes Générations' }), 'repair_universal');
  assert.equal(detectStudioDomainFromAgent({ roleTitle: 'Chirurgien-Dentiste & Opticien' }), 'medical_health');
  assert.equal(detectStudioDomainFromAgent({ roleTitle: 'Menuisier Ébéniste Cuisiniste 3D' }), 'carpentry_metal');
  assert.equal(detectStudioDomainFromAgent({ roleTitle: 'Bijoutier Joaillier 3D' }), 'jewelry_crafts');
  assert.equal(detectStudioDomainFromAgent({ roleTitle: 'Designer Packaging & Enseignes 3D' }), 'packaging_print');
  assert.equal(detectStudioDomainFromAgent({ roleTitle: 'Architecte Paysagiste Piscine & Home Staging' }), 'landscape_staging');
  assert.equal(detectStudioDomainFromAgent({ roleTitle: 'Cake Designer 3D & Scénographe' }), 'cinema_events_pastry');
  assert.equal(detectStudioDomainFromAgent({ roleTitle: 'Expert-Comptable Senior' }), null);

  const caps = computeUnlockedRoleCapabilities([
    { id: 'a1', organizationId: 'o1', roleTitle: 'Peintre Carreleur', department: 'BTP', status: 'active' } as any,
    { id: 'a2', organizationId: 'o1', roleTitle: 'Menuisier Ébéniste', department: 'Artisanat', status: 'active' } as any,
    { id: 'a3', organizationId: 'o1', roleTitle: 'Bijoutier Joaillier 3D', department: 'Création', status: 'paused' } as any,
  ]);
  assert.deepEqual(caps.unlockedVerticalDomains.sort(), ['btp_painting', 'carpentry_metal']);

  assert.equal(ALL_STUDIO_DOMAINS.length, 9);
  const pricing = sanitizeStudioPricingInput(
    {
      studios: {
        carpentry_metal: { tier1CostCredits: 1, tier2CostCredits: 3, promoDiscountPercent: 25, promoLabel: '-25%' },
        jewelry_crafts: { enabled: false },
      },
    },
    DEFAULT_STUDIO_PRICING_MATRIX,
  );
  assert.equal(pricing.studios.carpentry_metal.tier2CostCredits, 3);
  assert.equal(pricing.studios.carpentry_metal.promoDiscountPercent, 25);
  assert.equal(pricing.studios.jewelry_crafts.enabled, false);
});

test('Cloudflare R2 studio asset URLs and Universal 3D projects persist cleanly', async () => {
  const orgId = `test-r2-org-${Date.now()}`;
  const r2LogoUrl = `/api/studios/assets/org_test_logo.png?sig=demohex`;
  const blank = createBlankBtpProject('Chantier Test R2', 'Bénin');
  const savedBtp = await upsertBtpProject(orgId, {
    ...blank,
    underlay2d: {
      imageDataUrl: `/api/studios/assets/plan_2d.png?sig=planhex`,
      opacity: 0.5,
      scaleMetersPerPixel: 0.04,
      offsetX: 0,
      offsetZ: 0,
      rotationDeg: 0,
    },
    painterState: {
      ...blank.painterState,
      wallPhotoUrl: `/api/studios/assets/salon_photo.jpg?sig=photohex`,
      photoOpacity: 0.72,
    },
    assets: [
      {
        id: 'glb-1',
        levelIndex: 0,
        catalogId: 'custom_glb',
        category: 'custom_glb',
        label: 'Fauteuil.glb',
        x: 1,
        y: 0,
        z: 1,
        rotationDeg: 0,
        scale: 1,
        colorHex: '#94A3B8',
        customModelUrl: `/api/studios/assets/fauteuil.glb?sig=glbhex`,
      },
    ],
  });

  assert.equal(savedBtp.underlay2d?.imageDataUrl, `/api/studios/assets/plan_2d.png?sig=planhex`);
  assert.equal(savedBtp.painterState.wallPhotoUrl, `/api/studios/assets/salon_photo.jpg?sig=photohex`);
  assert.equal(savedBtp.assets[0]?.customModelUrl, `/api/studios/assets/fauteuil.glb?sig=glbhex`);

  const savedUni = await upsertUniversalStudioProject(orgId, {
    domain: 'packaging_print',
    title: 'Boîte Parfum Luxe',
    modelKind: 'packaging_box',
    primaryHex: '#0F172A',
    secondaryHex: '#FFFFFF',
    accentHex: '#D4AF37',
    logoUrl: r2LogoUrl,
  });
  assert.equal(savedUni.logoUrl, r2LogoUrl);
  assert.equal(savedUni.title, 'Boîte Parfum Luxe');
});
