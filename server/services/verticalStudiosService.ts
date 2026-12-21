import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import {
  ALL_STUDIO_DOMAINS,
  DEFAULT_STUDIO_PRICING_MATRIX,
  DEFAULT_WORKSHOP_ATTRIBUTION_MATRIX,
  computeEffectiveBtpFeatureCost,
  computeEffectiveTierCost,
  estimateTierXof,
  normalizeWorkshopAttributionMatrix,
  type BtpSiteRecord,
  type MedicalAppointmentRecord,
  type PharmacyStockRecord,
  type RepairTicketRecord,
  type StudioDomainId,
  type StudioPricingMatrix,
  type UniversalStudioProjectRecord,
  type UniversalStudioWorkbenchDomain,
} from '../../src/shared/verticalStudios.ts';
import {
  BTP_FEATURE_CATALOG,
  DEFAULT_BTP_FEATURE_PRICING,
  createBlankBtpProject,
  getCountryBaselinePrices,
  type BtpBuildingProject,
  type BtpCountryMarketPrices,
  type BtpFeatureKey,
  type BtpFeaturePricingMap,
} from '../../src/shared/btp3dCatalog.ts';
import { adminPlatformStore } from './adminPlatformStore.ts';
import { repository } from './repository.ts';
import { readVaultSecret, storeVaultSecret } from './vault.ts';
import { buildProceduralGraphicPngBuffer } from './documentExporter.ts';
import { resolveDeskStoredFileBuffer, verifyDeskFileSignature } from './deskFileStorage.ts';

interface OrgVerticalRecordsState {
  btpSites: BtpSiteRecord[];
  btpProjects: BtpBuildingProject[];
  btpMarketPricesCache: Record<string, BtpCountryMarketPrices>;
  repairTickets: RepairTicketRecord[];
  medicalAppointments: MedicalAppointmentRecord[];
  pharmacyStock: PharmacyStockRecord[];
  universalProjects: UniversalStudioProjectRecord[];
  aiTextCache: Record<string, { text: string; modelUsed: string; createdAt: number }>;
}

const DEFAULT_ORG_STATE = (): OrgVerticalRecordsState => ({
  btpSites: [],
  btpProjects: [],
  btpMarketPricesCache: {},
  repairTickets: [],
  medicalAppointments: [],
  pharmacyStock: [],
  universalProjects: [],
  aiTextCache: {},
});

const memoryOrgCache = new Map<string, OrgVerticalRecordsState>();

function orgTargetId(organizationId: string): string {
  const safe = crypto.createHash('sha256').update(organizationId).digest('hex').slice(0, 24);
  return `vertical_arsenal_${safe}_v1`;
}

async function loadOrgState(organizationId: string): Promise<OrgVerticalRecordsState> {
  if (memoryOrgCache.has(organizationId)) {
    return memoryOrgCache.get(organizationId)!;
  }
  try {
    const raw = await readVaultSecret({
      organizationId: 'PLATFORM_ADMIN',
      kind: 'platform_secret',
      targetId: orgTargetId(organizationId),
    });
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<OrgVerticalRecordsState>;
      const state: OrgVerticalRecordsState = {
        btpSites: Array.isArray(parsed.btpSites) ? parsed.btpSites : [],
        btpProjects: Array.isArray(parsed.btpProjects) ? parsed.btpProjects : [],
        btpMarketPricesCache:
          parsed.btpMarketPricesCache && typeof parsed.btpMarketPricesCache === 'object'
            ? parsed.btpMarketPricesCache
            : {},
        repairTickets: Array.isArray(parsed.repairTickets) ? parsed.repairTickets : [],
        medicalAppointments: Array.isArray(parsed.medicalAppointments) ? parsed.medicalAppointments : [],
        pharmacyStock: Array.isArray(parsed.pharmacyStock) ? parsed.pharmacyStock : [],
        universalProjects: Array.isArray(parsed.universalProjects) ? parsed.universalProjects : [],
        aiTextCache: parsed.aiTextCache && typeof parsed.aiTextCache === 'object' ? parsed.aiTextCache : {},
      };
      memoryOrgCache.set(organizationId, state);
      return state;
    }
  } catch {
    // fallback to clean empty state (never fake demo rows)
  }
  const empty = DEFAULT_ORG_STATE();
  memoryOrgCache.set(organizationId, empty);
  return empty;
}

async function saveOrgState(organizationId: string, state: OrgVerticalRecordsState): Promise<void> {
  // Prune AI text cache aggressively to keep encrypted vault payload compact
  const cacheEntries = Object.entries(state.aiTextCache);
  if (cacheEntries.length > 20) {
    cacheEntries.sort((a, b) => b[1].createdAt - a[1].createdAt);
    state.aiTextCache = Object.fromEntries(cacheEntries.slice(0, 20));
  }
  memoryOrgCache.set(organizationId, state);
  await storeVaultSecret({
    organizationId: 'PLATFORM_ADMIN',
    kind: 'platform_secret',
    targetId: orgTargetId(organizationId),
    plaintext: JSON.stringify(state),
  });
}

function nowIso(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

export async function getPublicStudioPricing(): Promise<StudioPricingMatrix> {
  return adminPlatformStore.getStudioPricingMatrix();
}

export async function getStudioPricingSummaryForDomain(domain: StudioDomainId) {
  const matrix = await adminPlatformStore.getStudioPricingMatrix();
  const studio = matrix.studios[domain] || DEFAULT_STUDIO_PRICING_MATRIX.studios[domain];
  return {
    matrix,
    studio,
    tier1EffectiveCredits: computeEffectiveTierCost(studio, 'tier1'),
    tier2EffectiveCredits: computeEffectiveTierCost(studio, 'tier2'),
    tier1EstimatedXof: estimateTierXof(matrix, domain, 'tier1'),
    tier2EstimatedXof: estimateTierXof(matrix, domain, 'tier2'),
    activeMicroPacks: matrix.microPacks.filter(
      (p) => p.isActive && (!p.domains?.length || p.domains.includes(domain)),
    ),
  };
}

export function sanitizeStudioPricingInput(raw: any, current: StudioPricingMatrix): StudioPricingMatrix {
  const xofPerCreditRef = Math.max(10, Math.min(2000, Math.round(Number(raw?.xofPerCreditRef ?? current.xofPerCreditRef) || 100)));
  const eurRateXof = Math.max(300, Math.min(1200, Number(raw?.eurRateXof ?? current.eurRateXof) || 655.957));
  const usdRateXof = Math.max(300, Math.min(1200, Number(raw?.usdRateXof ?? current.usdRateXof) || 605));

  const studios: StudioPricingMatrix['studios'] = { ...current.studios };
  for (const domain of ALL_STUDIO_DOMAINS) {
    const incoming = raw?.studios?.[domain];
    const base = current.studios[domain] || DEFAULT_STUDIO_PRICING_MATRIX.studios[domain];
    if (!incoming || typeof incoming !== 'object') {
      studios[domain] = base;
      continue;
    }
    const clampCost = (v: any, fallback: number) => {
      const n = Number(v);
      if (!Number.isFinite(n)) return fallback;
      return Math.max(0, Math.min(50, Math.round(n * 100) / 100));
    };
    const promo = Math.max(0, Math.min(80, Math.round(Number(incoming.promoDiscountPercent ?? base.promoDiscountPercent) || 0)));
    studios[domain] = {
      domain,
      label: typeof incoming.label === 'string' && incoming.label.trim() ? incoming.label.trim().slice(0, 80) : base.label,
      shortLabel:
        typeof incoming.shortLabel === 'string' && incoming.shortLabel.trim()
          ? incoming.shortLabel.trim().slice(0, 28)
          : base.shortLabel,
      enabled: incoming.enabled !== false,
      tier0Label: typeof incoming.tier0Label === 'string' && incoming.tier0Label.trim() ? incoming.tier0Label.trim().slice(0, 120) : base.tier0Label,
      tier1Label: typeof incoming.tier1Label === 'string' && incoming.tier1Label.trim() ? incoming.tier1Label.trim().slice(0, 80) : base.tier1Label,
      tier1CostCredits: clampCost(incoming.tier1CostCredits, base.tier1CostCredits),
      tier2Label: typeof incoming.tier2Label === 'string' && incoming.tier2Label.trim() ? incoming.tier2Label.trim().slice(0, 80) : base.tier2Label,
      tier2CostCredits: clampCost(incoming.tier2CostCredits, base.tier2CostCredits),
      promoDiscountPercent: promo,
      promoLabel: typeof incoming.promoLabel === 'string' ? incoming.promoLabel.trim().slice(0, 40) : base.promoLabel,
      description:
        typeof incoming.description === 'string' && incoming.description.trim()
          ? incoming.description.trim().slice(0, 160)
          : base.description,
    };
  }

  let microPacks = current.microPacks;
  if (Array.isArray(raw?.microPacks)) {
    microPacks = raw.microPacks
      .slice(0, 12)
      .map((p: any, idx: number) => {
        const priceXof = Math.max(100, Math.min(500_000, Math.round(Number(p?.priceXof) || 500)));
        const priceEur =
          Number.isFinite(Number(p?.priceEur)) && Number(p.priceEur) > 0
            ? Math.round(Number(p.priceEur) * 100) / 100
            : Math.round((priceXof / eurRateXof) * 100) / 100;
        const priceUsd =
          Number.isFinite(Number(p?.priceUsd)) && Number(p.priceUsd) > 0
            ? Math.round(Number(p.priceUsd) * 100) / 100
            : Math.round((priceXof / usdRateXof) * 100) / 100;
        const credits = Math.max(1, Math.min(10000, Math.round(Number(p?.credits) * 10) / 10 || 5));
        const domainsRaw = Array.isArray(p?.domains)
          ? p.domains.filter((d: any): d is StudioDomainId => ALL_STUDIO_DOMAINS.includes(d))
          : [...ALL_STUDIO_DOMAINS];
        return {
          id: typeof p?.id === 'string' && p.id.trim() ? p.id.trim().slice(0, 48) : `micro-pack-${idx + 1}`,
          label: typeof p?.label === 'string' && p.label.trim() ? p.label.trim().slice(0, 60) : `Pack Atelier ${idx + 1}`,
          priceXof,
          priceEur,
          priceUsd,
          credits,
          highlight: typeof p?.highlight === 'string' ? p.highlight.trim().slice(0, 120) : `${credits} crédits Atelier`,
          isActive: p?.isActive !== false,
          domains: domainsRaw.length > 0 ? domainsRaw : [...ALL_STUDIO_DOMAINS],
        };
      });
  }

  const btpFeatures: BtpFeaturePricingMap = { ...DEFAULT_BTP_FEATURE_PRICING, ...(current.btpFeatures || {}) };
  if (raw?.btpFeatures && typeof raw.btpFeatures === 'object') {
    for (const meta of BTP_FEATURE_CATALOG) {
      const v = Number(raw.btpFeatures[meta.key]);
      if (Number.isFinite(v)) {
        btpFeatures[meta.key] = Math.max(0, Math.min(50, Math.round(v * 100) / 100));
      }
    }
  }

  const btpAssetOverrides: Record<string, 'free' | 'interior_pack' | 'premium_exterior'> = {
    ...(current.btpAssetOverrides || {}),
  };
  if (raw?.btpAssetOverrides && typeof raw.btpAssetOverrides === 'object') {
    for (const [k, v] of Object.entries(raw.btpAssetOverrides)) {
      if (v === 'free' || v === 'interior_pack' || v === 'premium_exterior') {
        btpAssetOverrides[String(k).slice(0, 64)] = v;
      }
    }
  }

  const workshopAttribution = normalizeWorkshopAttributionMatrix(
    raw?.workshopAttribution,
    current.workshopAttribution || DEFAULT_WORKSHOP_ATTRIBUTION_MATRIX,
  );

  return {
    xofPerCreditRef,
    eurRateXof,
    usdRateXof,
    studios,
    btpFeatures,
    btpAssetOverrides,
    microPacks,
    workshopAttribution,
    updatedAt: nowIso(),
  };
}

// ============================================================================
// CRUD — BTP & PEINTURE
// ============================================================================

export async function listBtpSites(organizationId: string): Promise<BtpSiteRecord[]> {
  const s = await loadOrgState(organizationId);
  return [...s.btpSites].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function upsertBtpSite(
  organizationId: string,
  payload: Partial<BtpSiteRecord>,
): Promise<BtpSiteRecord> {
  const state = await loadOrgState(organizationId);
  const now = nowIso();
  const existingIdx = payload.id ? state.btpSites.findIndex((x) => x.id === payload.id) : -1;
  const record: BtpSiteRecord = {
    id: existingIdx >= 0 ? state.btpSites[existingIdx].id : makeId('btp'),
    title: String(payload.title || 'Nouveau chantier').trim().slice(0, 90),
    clientName: String(payload.clientName || '').trim().slice(0, 80),
    clientPhone: String(payload.clientPhone || '').trim().slice(0, 32),
    workType: ['peinture', 'carrelage', 'enduit_facade', 'faux_plafond'].includes(String(payload.workType))
      ? (payload.workType as BtpSiteRecord['workType'])
      : 'peinture',
    swatchId: String(payload.swatchId || 'ivoire-chaud').slice(0, 40),
    netAreaM2: Math.max(0, Number(payload.netAreaM2 || 0)),
    totalQuoteXof: Math.max(0, Math.round(Number(payload.totalQuoteXof || 0))),
    depositXof: Math.max(0, Math.round(Number(payload.depositXof || 0))),
    status: ['devis', 'en_cours', 'termine'].includes(String(payload.status))
      ? (payload.status as BtpSiteRecord['status'])
      : 'devis',
    notes: String(payload.notes || '').trim().slice(0, 600),
    createdAt: existingIdx >= 0 ? state.btpSites[existingIdx].createdAt : now,
    updatedAt: now,
  };
  if (existingIdx >= 0) state.btpSites[existingIdx] = record;
  else state.btpSites.unshift(record);
  await saveOrgState(organizationId, state);
  return record;
}

export async function deleteBtpSite(organizationId: string, id: string): Promise<void> {
  const state = await loadOrgState(organizationId);
  state.btpSites = state.btpSites.filter((x) => x.id !== id);
  await saveOrgState(organizationId, state);
}

// ============================================================================
// CRUD & IA — BTP 2D↔3D ARCHITECTE + PRIX MARCHÉ PAYS + PEINTRE 3D
// ============================================================================

export async function listBtpProjects(organizationId: string): Promise<BtpBuildingProject[]> {
  const state = await loadOrgState(organizationId);
  return [...state.btpProjects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function upsertBtpProject(
  organizationId: string,
  payload: Partial<BtpBuildingProject>,
): Promise<BtpBuildingProject> {
  const state = await loadOrgState(organizationId);
  const now = nowIso();
  const existingIdx = payload.id ? state.btpProjects.findIndex((p) => p.id === payload.id) : -1;
  const base = existingIdx >= 0 ? state.btpProjects[existingIdx] : createBlankBtpProject(payload.name || 'Projet 3D', payload.country || 'Bénin');

  const sanitizeMediaUrl = (rawUrl?: string | null): string | undefined => {
    if (!rawUrl || typeof rawUrl !== 'string') return undefined;
    if (rawUrl.startsWith('/api/studios/assets/') || rawUrl.startsWith('/api/desk/files/')) {
      return rawUrl.slice(0, 4096);
    }
    // Never persist large inline base64 blobs inside encrypted Postgres vault JSON
    if (rawUrl.startsWith('data:')) {
      return undefined;
    }
    if (!rawUrl.startsWith('blob:') && rawUrl.length <= 4096) {
      return rawUrl;
    }
    return undefined;
  };

  let safeUnderlay = payload.underlay2d !== undefined ? payload.underlay2d : base.underlay2d;
  if (safeUnderlay) {
    const cleanImg = sanitizeMediaUrl(safeUnderlay.imageDataUrl);
    safeUnderlay = cleanImg ? { ...safeUnderlay, imageDataUrl: cleanImg } : null;
  }

  const incomingPainter = payload.painterState || base.painterState;
  const safePainter = incomingPainter
    ? {
        ...incomingPainter,
        wallPhotoUrl: sanitizeMediaUrl(incomingPainter.wallPhotoUrl) || null,
      }
    : base.painterState;

  const safeAssets = Array.isArray(payload.assets)
    ? payload.assets.slice(0, 200).map((a) => ({
        ...a,
        customModelUrl: sanitizeMediaUrl(a.customModelUrl),
      }))
    : base.assets;

  const project: BtpBuildingProject = {
    ...base,
    ...payload,
    id: existingIdx >= 0 ? base.id : payload.id && !payload.id.startsWith('local-') ? String(payload.id).slice(0, 48) : makeId('bim'),
    name: String(payload.name || base.name || 'Projet BTP 3D').trim().slice(0, 90),
    clientName: String(payload.clientName ?? base.clientName ?? '').trim().slice(0, 80),
    clientPhone: String(payload.clientPhone ?? base.clientPhone ?? '').trim().slice(0, 32),
    country: String(payload.country || base.country || 'Bénin').trim().slice(0, 50),
    city: String(payload.city || base.city || 'Cotonou').trim().slice(0, 50),
    plotWidthM: Math.max(4, Math.min(200, Number(payload.plotWidthM ?? base.plotWidthM) || 20)),
    plotDepthM: Math.max(4, Math.min(200, Number(payload.plotDepthM ?? base.plotDepthM) || 18)),
    levels: Array.isArray(payload.levels) && payload.levels.length > 0 ? payload.levels.slice(0, 30) : base.levels,
    walls: Array.isArray(payload.walls) ? payload.walls.slice(0, 600) : base.walls,
    columns: Array.isArray(payload.columns) ? payload.columns.slice(0, 300) : base.columns,
    openings: Array.isArray(payload.openings) ? payload.openings.slice(0, 300) : base.openings,
    rooms: Array.isArray(payload.rooms) ? payload.rooms.slice(0, 150) : base.rooms,
    roofs: Array.isArray(payload.roofs) ? payload.roofs.slice(0, 60) : base.roofs,
    stairs: Array.isArray(payload.stairs) ? payload.stairs.slice(0, 40) : base.stairs,
    pipes: Array.isArray(payload.pipes) ? payload.pipes.slice(0, 300) : base.pipes,
    assets: safeAssets,
    lights: Array.isArray(payload.lights) ? payload.lights.slice(0, 120) : base.lights,
    dimensions: Array.isArray(payload.dimensions) ? payload.dimensions.slice(0, 200) : base.dimensions,
    underlay2d: safeUnderlay || null,
    painterState: safePainter,
    unlockedFeatures: Array.isArray(payload.unlockedFeatures)
      ? Array.from(new Set(payload.unlockedFeatures))
      : base.unlockedFeatures,
    createdAt: existingIdx >= 0 ? base.createdAt : now,
    updatedAt: now,
  };

  if (existingIdx >= 0) state.btpProjects[existingIdx] = project;
  else state.btpProjects.unshift(project);

  // Cap stored BIM projects per org to 25 most recent so vault remains fast
  if (state.btpProjects.length > 25) {
    state.btpProjects = state.btpProjects.slice(0, 25);
  }
  await saveOrgState(organizationId, state);
  return project;
}

export async function deleteBtpProject(organizationId: string, id: string): Promise<void> {
  const state = await loadOrgState(organizationId);
  state.btpProjects = state.btpProjects.filter((p) => p.id !== id);
  await saveOrgState(organizationId, state);
}

export async function unlockBtpProjectFeature(params: {
  organizationId: string;
  userId: string;
  userEmail: string;
  projectId?: string;
  featureKey: BtpFeatureKey;
}): Promise<{
  ok: boolean;
  featureKey: BtpFeatureKey;
  creditsCharged: number;
  unlocked: boolean;
  notice: string;
}> {
  const summary = await getStudioPricingSummaryForDomain('btp_painting');
  if (!summary.studio.enabled) {
    throw Object.assign(new Error('Le Studio BTP & Peinture est temporairement désactivé par l’administrateur.'), {
      statusCode: 403,
      code: 'STUDIO_DISABLED',
    });
  }
  const cost = computeEffectiveBtpFeatureCost(summary.matrix, params.featureKey);
  const state = await loadOrgState(params.organizationId);
  const project = params.projectId ? state.btpProjects.find((p) => p.id === params.projectId) : undefined;

  if (project?.unlockedFeatures?.includes(params.featureKey)) {
    return {
      ok: true,
      featureKey: params.featureKey,
      creditsCharged: 0,
      unlocked: true,
      notice: 'Option déjà débloquée sur ce projet (0 crédit débité).',
    };
  }

  if (cost > 0) {
    const boot = await repository.getBootstrapData(params.userId, params.userEmail, params.organizationId);
    const available = Number(boot.wallet?.monthlyIncludedCredits || 0) + Number(boot.wallet?.purchasedCredits || 0);
    if (available < cost) {
      throw Object.assign(
        new Error(
          `Solde insuffisant (${available.toFixed(1)} cr.). L’activation de cette option requiert ${cost} cr. (défini par l’Admin).`,
        ),
        { statusCode: 402, code: 'CREDIT_INSUFFICIENT', microPacks: summary.activeMicroPacks },
      );
    }
    const featMeta = BTP_FEATURE_CATALOG.find((f) => f.key === params.featureKey);
    await repository.meterCredits(
      params.organizationId,
      'ai_reasoning',
      -cost,
      `BTP Studio Option : ${featMeta?.label || params.featureKey}`,
      `btp-feat-${params.projectId || 'session'}-${params.featureKey}`,
    );
  }

  if (project) {
    project.unlockedFeatures = Array.from(new Set([...(project.unlockedFeatures || []), params.featureKey]));
    project.updatedAt = nowIso();
    await saveOrgState(params.organizationId, state);
  }

  return {
    ok: true,
    featureKey: params.featureKey,
    creditsCharged: cost,
    unlocked: true,
    notice: cost === 0 ? 'Option offerte gratuitement par l’administrateur (0 cr.).' : `Option activée (${cost} cr.).`,
  };
}

export async function lookupBtpCountryMarketPrices(params: {
  organizationId: string;
  userId: string;
  userEmail: string;
  country: string;
  city: string;
  forceRefresh?: boolean;
}): Promise<{
  ok: boolean;
  cacheHit: boolean;
  creditsCharged: number;
  prices: BtpCountryMarketPrices;
  notice?: string;
}> {
  const summary = await getStudioPricingSummaryForDomain('btp_painting');
  if (!summary.studio.enabled) {
    throw Object.assign(new Error('Le Studio BTP est temporairement désactivé par l’administrateur.'), {
      statusCode: 403,
      code: 'STUDIO_DISABLED',
    });
  }

  const country = (params.country || 'Bénin').trim().slice(0, 50);
  const city = (params.city || 'Cotonou').trim().slice(0, 50);
  const cacheKey = `${country.toLowerCase()}__${city.toLowerCase()}`;
  const state = await loadOrgState(params.organizationId);

  const cached = state.btpMarketPricesCache[cacheKey];
  if (!params.forceRefresh && cached && Date.now() - new Date(cached.fetchedAt).getTime() < 1000 * 60 * 60 * 24 * 7) {
    return {
      ok: true,
      cacheHit: true,
      creditsCharged: 0,
      prices: cached,
      notice: `Prix marché ${country} (${city}) chargés depuis votre cache persistant (0 cr.).`,
    };
  }

  const creditCost = computeEffectiveBtpFeatureCost(summary.matrix, 'aiMarketPriceLookup');
  if (creditCost > 0) {
    const boot = await repository.getBootstrapData(params.userId, params.userEmail, params.organizationId);
    const available = Number(boot.wallet?.monthlyIncludedCredits || 0) + Number(boot.wallet?.purchasedCredits || 0);
    if (available < creditCost) {
      throw Object.assign(
        new Error(`Solde insuffisant (${available.toFixed(1)} cr.). La recherche web de prix coûte ${creditCost} cr.`),
        { statusCode: 402, code: 'CREDIT_INSUFFICIENT', microPacks: summary.activeMicroPacks },
      );
    }
  }

  const baseline = getCountryBaselinePrices(country);
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return {
      ok: true,
      cacheHit: false,
      creditsCharged: 0,
      prices: { ...baseline, city },
      notice: 'Clé IA serveur absente : barème pays de référence appliqué gratuitement (0 cr.).',
    };
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const prompt = `Recherche les prix actuels du marché de la construction BTP et peinture dans le pays "${country}" (ville "${city}").
Donne les prix unitaires moyens actuels convertis en FCFA (XOF, sachant 1 EUR = 655.957 FCFA, 1 USD ≈ 605 FCFA) pour :
- Sac de ciment 50 kg (CPJ 42.5)
- Barre de fer à béton 12m (moyenne HA8/HA10/HA12)
- Agglo / parpaing 15 cm creux (unité)
- Sable lavé (par m³)
- Gravier concassé (par m³)
- Carrelage grès cérame standard (par m²)
- Tôle bac acier / couverture (par m²)
- Pot de peinture murale 15L (ou seau 25kg/15L)
- Sous-couche impression 15L
- Sac d'enduit lissage 25 kg
- Main-d'œuvre journalière maçon qualifié
- Main-d'œuvre peintre au m²

Termine obligatoirement ta réponse par un bloc JSON valide délimité par \`\`\`json ... \`\`\` avec exactement ces clés numériques entières (en FCFA) et une note synthétique :
{
  "cementBag50kgXof": 4500,
  "rebar12mBarAvgXof": 4900,
  "aggloBlock15UnitXof": 370,
  "sandM3Xof": 12500,
  "gravelM3Xof": 22500,
  "tileM2Xof": 5800,
  "roofSheetM2Xof": 5400,
  "paintBucket15LXof": 29000,
  "primerBucket15LXof": 19500,
  "puttyBag25kgXof": 8800,
  "masonDailyLaborXof": 6500,
  "painterLaborM2Xof": 1700,
  "summaryNote": "Résumé court en français des prix relevés pour ${city}, ${country}"
}`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const rawText = String(interaction.output_text || '');
    const sources: Array<{ title: string; url: string }> = [];
    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url) {
                sources.push({ title: ann.title || ann.url, url: ann.url });
              }
            }
          }
        }
      }
    }

    const jsonMatch = rawText.match(/```json\s*([\s\S]*?)```/i) || rawText.match(/\{[\s\S]*"cementBag50kgXof"[\s\S]*\}/);
    const parsedJson = jsonMatch ? JSON.parse(jsonMatch[1] || jsonMatch[0]) : null;
    const positiveOr = (v: any, fb: number) => {
      const n = Math.round(Number(v));
      return Number.isFinite(n) && n > 50 ? n : fb;
    };

    const prices: BtpCountryMarketPrices = {
      country,
      city,
      currencyCode: baseline.currencyCode,
      xofRateFactor: 1,
      cementBag50kgXof: positiveOr(parsedJson?.cementBag50kgXof, baseline.cementBag50kgXof),
      rebar12mBarAvgXof: positiveOr(parsedJson?.rebar12mBarAvgXof, baseline.rebar12mBarAvgXof),
      aggloBlock15UnitXof: positiveOr(parsedJson?.aggloBlock15UnitXof, baseline.aggloBlock15UnitXof),
      sandM3Xof: positiveOr(parsedJson?.sandM3Xof, baseline.sandM3Xof),
      gravelM3Xof: positiveOr(parsedJson?.gravelM3Xof, baseline.gravelM3Xof),
      tileM2Xof: positiveOr(parsedJson?.tileM2Xof, baseline.tileM2Xof),
      roofSheetM2Xof: positiveOr(parsedJson?.roofSheetM2Xof, baseline.roofSheetM2Xof),
      paintBucket15LXof: positiveOr(parsedJson?.paintBucket15LXof, baseline.paintBucket15LXof),
      primerBucket15LXof: positiveOr(parsedJson?.primerBucket15LXof, baseline.primerBucket15LXof),
      puttyBag25kgXof: positiveOr(parsedJson?.puttyBag25kgXof, baseline.puttyBag25kgXof),
      masonDailyLaborXof: positiveOr(parsedJson?.masonDailyLaborXof, baseline.masonDailyLaborXof),
      painterLaborM2Xof: positiveOr(parsedJson?.painterLaborM2Xof, baseline.painterLaborM2Xof),
      sources: sources.slice(0, 6),
      summaryNote:
        typeof parsedJson?.summaryNote === 'string' && parsedJson.summaryNote.trim()
          ? parsedJson.summaryNote.trim().slice(0, 400)
          : `Prix actualisés via recherche web pour ${city} (${country}).`,
      fetchedAt: nowIso(),
      isLiveWebGrounded: true,
    };

    if (creditCost > 0) {
      await repository.meterCredits(
        params.organizationId,
        'ai_reasoning',
        -creditCost,
        `BTP Recherche Prix Pays : ${country} (${city})`,
        `btp-price-${cacheKey}-${Date.now().toString(36)}`,
      );
    }

    state.btpMarketPricesCache[cacheKey] = prices;
    await saveOrgState(params.organizationId, state);

    return {
      ok: true,
      cacheHit: false,
      creditsCharged: creditCost,
      prices,
      notice: `Prix actuels pour ${city} (${country}) récupérés et appliqués au devis.`,
    };
  } catch (err: any) {
    return {
      ok: true,
      cacheHit: false,
      creditsCharged: 0,
      prices: { ...baseline, city },
      notice: `Recherche web indisponible (${String(err?.message || '').slice(0, 70)}) : aucun crédit débité, barème pays appliqué.`,
    };
  }
}

export async function extractBtpSketchTo3d(params: {
  organizationId: string;
  userId: string;
  userEmail: string;
  imageDataUrl: string;
  plotWidthM?: number;
  plotDepthM?: number;
}): Promise<{
  ok: boolean;
  creditsCharged: number;
  walls: Array<{ x1: number; z1: number; x2: number; z2: number; wallType: string; isExterior: boolean }>;
  rooms: Array<{ label: string; zoneType: string; x: number; z: number; widthM: number; depthM: number }>;
  openings: Array<{ wallIndex: number; kind: string; offsetRatio: number; widthM: number }>;
  notice: string;
}> {
  const summary = await getStudioPricingSummaryForDomain('btp_painting');
  if (!summary.studio.enabled) {
    throw Object.assign(new Error('Le Studio BTP est temporairement désactivé par l’administrateur.'), {
      statusCode: 403,
      code: 'STUDIO_DISABLED',
    });
  }
  const parsedImg = await resolveStudioImageInline(params.imageDataUrl);
  if (!parsedImg) {
    throw Object.assign(new Error('Image du plan 2D ou croquis invalide (PNG/JPG/WebP requis).'), { statusCode: 400 });
  }

  const creditCost = computeEffectiveBtpFeatureCost(summary.matrix, 'aiSketch2dTo3d');
  if (creditCost > 0) {
    const boot = await repository.getBootstrapData(params.userId, params.userEmail, params.organizationId);
    const available = Number(boot.wallet?.monthlyIncludedCredits || 0) + Number(boot.wallet?.purchasedCredits || 0);
    if (available < creditCost) {
      throw Object.assign(
        new Error(`Solde insuffisant (${available.toFixed(1)} cr.). La conversion IA Plan 2D→3D coûte ${creditCost} cr.`),
        { statusCode: 402, code: 'CREDIT_INSUFFICIENT', microPacks: summary.activeMicroPacks },
      );
    }
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw Object.assign(
      new Error('Clé IA non configurée : utilisez l’outil gratuit de vectorisation manuelle 2D ou calibration 2 points (0 cr.).'),
      { statusCode: 503 },
    );
  }

  const plotW = Math.max(6, Math.min(80, Number(params.plotWidthM || 16)));
  const plotD = Math.max(6, Math.min(80, Number(params.plotDepthM || 14)));

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const schema = {
    type: 'object',
    properties: {
      walls: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            x1: { type: 'number' },
            z1: { type: 'number' },
            x2: { type: 'number' },
            z2: { type: 'number' },
            wallType: { type: 'string' },
            isExterior: { type: 'boolean' },
          },
          required: ['x1', 'z1', 'x2', 'z2', 'isExterior'],
        },
      },
      rooms: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            label: { type: 'string' },
            zoneType: { type: 'string' },
            x: { type: 'number' },
            z: { type: 'number' },
            widthM: { type: 'number' },
            depthM: { type: 'number' },
          },
          required: ['label', 'zoneType', 'x', 'z', 'widthM', 'depthM'],
        },
      },
      openings: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            wallIndex: { type: 'integer' },
            kind: { type: 'string' },
            offsetRatio: { type: 'number' },
            widthM: { type: 'number' },
          },
          required: ['wallIndex', 'kind', 'offsetRatio', 'widthM'],
        },
      },
    },
    required: ['walls', 'rooms', 'openings'],
  };

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: [
      {
        type: 'text',
        text: `Analyse ce plan architectural 2D ou croquis dessiné à la main et extrais la géométrie des murs, pièces et ouvertures en coordonnées métriques centrées sur (0, 0) dans un terrain de ${plotW}m × ${plotD}m (X entre -${plotW / 2} et +${plotW / 2}, Z entre -${plotD / 2} et +${plotD / 2}).
- Respecte les angles droits et alignements orthogonaux quand le dessin est rectangulaire.
- wallType parmi : agglos_15, agglos_20, cloture.
- zoneType parmi : salon, chambre, cuisine, douche, bureau, veranda, terrasse, cour, jardin, piscine, garage.
- openings.kind parmi : door_single, door_double, window_standard, window_bay, garage_door.`,
      },
      {
        type: 'image',
        data: parsedImg.base64,
        mime_type: parsedImg.mimeType,
      },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema,
    },
    store: false,
  });

  const parsedOut = JSON.parse(String(interaction.output_text || '{}'));
  const walls = Array.isArray(parsedOut.walls) ? parsedOut.walls.slice(0, 120) : [];
  const rooms = Array.isArray(parsedOut.rooms) ? parsedOut.rooms.slice(0, 40) : [];
  const openings = Array.isArray(parsedOut.openings) ? parsedOut.openings.slice(0, 80) : [];

  if (walls.length === 0) {
    return {
      ok: true,
      creditsCharged: 0,
      walls: [],
      rooms: [],
      openings: [],
      notice: 'Aucun mur détecté automatiquement sur cette image : 0 crédit débité.',
    };
  }

  if (creditCost > 0) {
    await repository.meterCredits(
      params.organizationId,
      'ai_reasoning',
      -creditCost,
      'BTP Conversion IA Plan 2D → 3D',
      `btp-sketch-${Date.now().toString(36)}`,
    );
  }

  return {
    ok: true,
    creditsCharged: creditCost,
    walls,
    rooms,
    openings,
    notice: `${walls.length} mur(s), ${rooms.length} pièce(s) et ${openings.length} ouverture(s) extraits en 3D (${creditCost} cr.).`,
  };
}

// ============================================================================
// CRUD — DÉPANNAGE & RÉPARATION UNIVERSEL
// ============================================================================

export async function listRepairTickets(organizationId: string): Promise<RepairTicketRecord[]> {
  const s = await loadOrgState(organizationId);
  return [...s.repairTickets].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function upsertRepairTicket(
  organizationId: string,
  payload: Partial<RepairTicketRecord>,
): Promise<RepairTicketRecord> {
  const state = await loadOrgState(organizationId);
  const now = nowIso();
  const existingIdx = payload.id ? state.repairTickets.findIndex((x) => x.id === payload.id) : -1;
  const record: RepairTicketRecord = {
    id: existingIdx >= 0 ? state.repairTickets[existingIdx].id : makeId('rep'),
    category: ['auto', 'moto', 'cold_hvac', 'electronics', 'plumbing'].includes(String(payload.category))
      ? (payload.category as RepairTicketRecord['category'])
      : 'auto',
    clientName: String(payload.clientName || '').trim().slice(0, 80),
    clientPhone: String(payload.clientPhone || '').trim().slice(0, 32),
    equipmentLabel: String(payload.equipmentLabel || 'Équipement').trim().slice(0, 100),
    identifier: String(payload.identifier || '').trim().slice(0, 50),
    errorCode: String(payload.errorCode || '').trim().slice(0, 30),
    symptoms: String(payload.symptoms || '').trim().slice(0, 600),
    diagnosisSummary: String(payload.diagnosisSummary || '').trim().slice(0, 1200),
    status: ['diagnostic', 'devis_envoye', 'en_reparation', 'termine'].includes(String(payload.status))
      ? (payload.status as RepairTicketRecord['status'])
      : 'diagnostic',
    quotedXof: Math.max(0, Math.round(Number(payload.quotedXof || 0))),
    guaranteeDays: Math.max(0, Math.min(730, Math.round(Number(payload.guaranteeDays || 30)))),
    nextMaintenanceDate: String(payload.nextMaintenanceDate || '').slice(0, 16),
    createdAt: existingIdx >= 0 ? state.repairTickets[existingIdx].createdAt : now,
    updatedAt: now,
  };
  if (existingIdx >= 0) state.repairTickets[existingIdx] = record;
  else state.repairTickets.unshift(record);
  await saveOrgState(organizationId, state);
  return record;
}

export async function deleteRepairTicket(organizationId: string, id: string): Promise<void> {
  const state = await loadOrgState(organizationId);
  state.repairTickets = state.repairTickets.filter((x) => x.id !== id);
  await saveOrgState(organizationId, state);
}

// ============================================================================
// CRUD — MÉDICAL, SANTÉ & PHARMACIE
// ============================================================================

export async function listMedicalData(organizationId: string): Promise<{
  appointments: MedicalAppointmentRecord[];
  pharmacyStock: PharmacyStockRecord[];
}> {
  const s = await loadOrgState(organizationId);
  return {
    appointments: [...s.medicalAppointments].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    pharmacyStock: [...s.pharmacyStock].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate)),
  };
}

export async function upsertMedicalAppointment(
  organizationId: string,
  payload: Partial<MedicalAppointmentRecord>,
): Promise<MedicalAppointmentRecord> {
  const state = await loadOrgState(organizationId);
  const now = nowIso();
  const existingIdx = payload.id ? state.medicalAppointments.findIndex((x) => x.id === payload.id) : -1;
  const record: MedicalAppointmentRecord = {
    id: existingIdx >= 0 ? state.medicalAppointments[existingIdx].id : makeId('med'),
    patientLabel: String(payload.patientLabel || 'Patient').trim().slice(0, 80),
    phone: String(payload.phone || '').trim().slice(0, 32),
    service: String(payload.service || 'Consultation générale').trim().slice(0, 60),
    scheduledAt: String(payload.scheduledAt || now.slice(0, 16)).slice(0, 32),
    urgency: ['normal', 'prioritaire', 'urgent'].includes(String(payload.urgency))
      ? (payload.urgency as MedicalAppointmentRecord['urgency'])
      : 'normal',
    status: ['planifie', 'confirme', 'termine', 'annule'].includes(String(payload.status))
      ? (payload.status as MedicalAppointmentRecord['status'])
      : 'planifie',
    notes: String(payload.notes || '').trim().slice(0, 600),
    createdAt: existingIdx >= 0 ? state.medicalAppointments[existingIdx].createdAt : now,
  };
  if (existingIdx >= 0) state.medicalAppointments[existingIdx] = record;
  else state.medicalAppointments.unshift(record);
  await saveOrgState(organizationId, state);
  return record;
}

export async function deleteMedicalAppointment(organizationId: string, id: string): Promise<void> {
  const state = await loadOrgState(organizationId);
  state.medicalAppointments = state.medicalAppointments.filter((x) => x.id !== id);
  await saveOrgState(organizationId, state);
}

export async function upsertPharmacyStock(
  organizationId: string,
  payload: Partial<PharmacyStockRecord>,
): Promise<PharmacyStockRecord> {
  const state = await loadOrgState(organizationId);
  const now = nowIso();
  const existingIdx = payload.id ? state.pharmacyStock.findIndex((x) => x.id === payload.id) : -1;
  const record: PharmacyStockRecord = {
    id: existingIdx >= 0 ? state.pharmacyStock[existingIdx].id : makeId('phm'),
    productName: String(payload.productName || 'Produit').trim().slice(0, 90),
    batchCode: String(payload.batchCode || '').trim().slice(0, 40),
    quantity: Math.max(0, Math.round(Number(payload.quantity || 0))),
    minThreshold: Math.max(0, Math.round(Number(payload.minThreshold || 5))),
    expiryDate: String(payload.expiryDate || '').slice(0, 12),
    unitPriceXof: Math.max(0, Math.round(Number(payload.unitPriceXof || 0))),
    updatedAt: now,
  };
  if (existingIdx >= 0) state.pharmacyStock[existingIdx] = record;
  else state.pharmacyStock.unshift(record);
  await saveOrgState(organizationId, state);
  return record;
}

export async function deletePharmacyStock(organizationId: string, id: string): Promise<void> {
  const state = await loadOrgState(organizationId);
  state.pharmacyStock = state.pharmacyStock.filter((x) => x.id !== id);
  await saveOrgState(organizationId, state);
}

// ============================================================================
// CRUD — PROJETS STUDIOS 3D UNIVERSELS (Menuiserie, Bijoux, Packaging, Paysage, Scéno)
// ============================================================================

const UNIVERSAL_DOMAINS: UniversalStudioWorkbenchDomain[] = [
  'carpentry_metal',
  'jewelry_crafts',
  'packaging_print',
  'landscape_staging',
  'cinema_events_pastry',
];

export async function listUniversalStudioProjects(
  organizationId: string,
  domain?: UniversalStudioWorkbenchDomain,
): Promise<UniversalStudioProjectRecord[]> {
  const s = await loadOrgState(organizationId);
  return s.universalProjects
    .filter((p) => !domain || p.domain === domain)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function upsertUniversalStudioProject(
  organizationId: string,
  payload: Partial<UniversalStudioProjectRecord>,
): Promise<UniversalStudioProjectRecord> {
  const state = await loadOrgState(organizationId);
  const now = nowIso();
  const domain = UNIVERSAL_DOMAINS.includes(payload.domain as UniversalStudioWorkbenchDomain)
    ? (payload.domain as UniversalStudioWorkbenchDomain)
    : 'carpentry_metal';
  const existingIdx = payload.id ? state.universalProjects.findIndex((p) => p.id === payload.id) : -1;
  const existing = existingIdx >= 0 ? state.universalProjects[existingIdx] : null;
  const cleanLogoUrl =
    payload.logoUrl &&
    typeof payload.logoUrl === 'string' &&
    (payload.logoUrl.startsWith('/api/studios/assets/') ||
      payload.logoUrl.startsWith('/api/desk/files/') ||
      payload.logoUrl.startsWith('https://') ||
      (payload.logoUrl.startsWith('data:image/') && payload.logoUrl.length <= 4096))
      ? payload.logoUrl.slice(0, 4096)
      : payload.logoUrl === null
      ? null
      : existing?.logoUrl || null;

  const record: UniversalStudioProjectRecord = {
    id: existing ? existing.id : makeId('usp'),
    domain,
    title: String(payload.title || existing?.title || 'Création Atelier 3D').trim().slice(0, 90),
    modelKind: String(payload.modelKind || existing?.modelKind || 'carpentry_armoire').slice(0, 48),
    primaryHex: String(payload.primaryHex || existing?.primaryHex || '#0284c7').slice(0, 16),
    secondaryHex: String(payload.secondaryHex || existing?.secondaryHex || '#e2e8f0').slice(0, 16),
    accentHex: String(payload.accentHex || existing?.accentHex || '#f59e0b').slice(0, 16),
    widthScale: Math.max(0.5, Math.min(2, Number(payload.widthScale ?? existing?.widthScale ?? 1) || 1)),
    heightScale: Math.max(0.5, Math.min(2, Number(payload.heightScale ?? existing?.heightScale ?? 1) || 1)),
    depthScale: Math.max(0.5, Math.min(2, Number(payload.depthScale ?? existing?.depthScale ?? 1) || 1)),
    explosionFactor: Math.max(0, Math.min(1, Number(payload.explosionFactor ?? existing?.explosionFactor ?? 0) || 0)),
    sunHour: Math.max(6, Math.min(20, Number(payload.sunHour ?? existing?.sunHour ?? 13) || 13)),
    tiersCount: Math.max(1, Math.min(5, Math.round(Number(payload.tiersCount ?? existing?.tiersCount ?? 3) || 3))),
    stagingVariant: payload.stagingVariant === 'empty' ? 'empty' : payload.stagingVariant === 'furnished' ? 'furnished' : existing?.stagingVariant || 'furnished',
    alloyDensity:
      payload.alloyDensity === 'silver925' || payload.alloyDensity === 'platinum' || payload.alloyDensity === 'gold18k'
        ? payload.alloyDensity
        : existing?.alloyDensity || 'gold18k',
    logoUrl: cleanLogoUrl,
    aiNotes: String(payload.aiNotes ?? existing?.aiNotes ?? '').trim().slice(0, 800),
    createdAt: existing ? existing.createdAt : now,
    updatedAt: now,
  };

  if (existingIdx >= 0) state.universalProjects[existingIdx] = record;
  else state.universalProjects.unshift(record);
  if (state.universalProjects.length > 50) {
    state.universalProjects = state.universalProjects.slice(0, 50);
  }
  await saveOrgState(organizationId, state);
  return record;
}

export async function deleteUniversalStudioProject(organizationId: string, id: string): Promise<void> {
  const state = await loadOrgState(organizationId);
  state.universalProjects = state.universalProjects.filter((p) => p.id !== id);
  await saveOrgState(organizationId, state);
}

// ============================================================================
// REAL SERVER-SIDE AI EXECUTION WITH ADMIN PRICING & PERSISTENT CACHE
// ============================================================================

function parseImageDataUrl(dataUrl?: string | null): { mimeType: string; base64: string } | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const m = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!m) return null;
  const base64 = m[2].replace(/\s+/g, '');
  if (base64.length > 5_500_000) return null;
  return { mimeType: m[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : m[1].toLowerCase(), base64 };
}

async function resolveStudioImageInline(urlOrData?: string | null): Promise<{ mimeType: string; base64: string } | null> {
  const direct = parseImageDataUrl(urlOrData);
  if (direct) return direct;
  if (!urlOrData || typeof urlOrData !== 'string') return null;
  if (urlOrData.startsWith('/api/studios/assets/') || urlOrData.startsWith('/api/desk/files/')) {
    try {
      const u = new URL(urlOrData, 'http://localhost');
      const encoded = u.pathname.split('/').pop() || '';
      const fileKey = decodeURIComponent(encoded);
      const sig = u.searchParams.get('sig') || '';
      if (!verifyDeskFileSignature(fileKey, sig)) return null;
      const stored = await resolveDeskStoredFileBuffer(fileKey);
      if (!stored || !stored.mimeType.startsWith('image/')) return null;
      if (stored.buffer.byteLength > 4_000_000) return null;
      return {
        mimeType: stored.mimeType === 'image/jpg' ? 'image/jpeg' : stored.mimeType,
        base64: stored.buffer.toString('base64'),
      };
    } catch {
      return null;
    }
  }
  return null;
}

export async function runVerticalAiAssist(params: {
  organizationId: string;
  userId: string;
  userEmail: string;
  domain: StudioDomainId;
  tier: 'tier1' | 'tier2';
  mode: 'text' | 'image';
  prompt: string;
  systemContext: string;
  imageDataUrl?: string | null;
  accentHex?: string;
}): Promise<{
  ok: boolean;
  cacheHit: boolean;
  creditsCharged: number;
  text: string;
  imageDataUrl?: string;
  isAiGenerated: boolean;
  modelUsed: string;
  notice?: string;
}> {
  const summary = await getStudioPricingSummaryForDomain(params.domain);
  if (!summary.studio.enabled) {
    throw Object.assign(
      new Error(`Cet atelier (${summary.studio.label}) est temporairement désactivé par l’administrateur.`),
      { statusCode: 403, code: 'STUDIO_DISABLED' },
    );
  }
  const creditCost =
    params.tier === 'tier2' ? summary.tier2EffectiveCredits : summary.tier1EffectiveCredits;

  const imgParsed = await resolveStudioImageInline(params.imageDataUrl);
  const hashSrc = JSON.stringify({
    d: params.domain,
    t: params.tier,
    m: params.mode,
    p: params.prompt.trim().toLowerCase(),
    ih: imgParsed ? crypto.createHash('sha256').update(imgParsed.base64.slice(0, 64000)).digest('hex').slice(0, 16) : '',
  });
  const cacheKey = crypto.createHash('sha256').update(hashSrc).digest('hex').slice(0, 28);

  const state = await loadOrgState(params.organizationId);
  if (params.mode === 'text' && state.aiTextCache[cacheKey]) {
    const cached = state.aiTextCache[cacheKey];
    return {
      ok: true,
      cacheHit: true,
      creditsCharged: 0,
      text: cached.text,
      isAiGenerated: true,
      modelUsed: `${cached.modelUsed} (Cache persistant · 0 cr.)`,
      notice: 'Réponse servie depuis votre cache intelligent persistant : 0 crédit débité.',
    };
  }

  const boot = await repository.getBootstrapData(params.userId, params.userEmail, params.organizationId);
  const availableCredits =
    Number(boot.wallet?.monthlyIncludedCredits || 0) + Number(boot.wallet?.purchasedCredits || 0);

  if (creditCost > 0 && availableCredits < creditCost) {
    throw Object.assign(
      new Error(
        `Solde insuffisant (${availableCredits.toFixed(1)} cr.). Ce palier coûte ${creditCost} cr. Utilisez gratuitement les outils du Palier 0 (0 cr.) ou choisissez un Micro-Pack Atelier.`,
      ),
      { statusCode: 402, code: 'CREDIT_INSUFFICIENT', microPacks: summary.activeMicroPacks },
    );
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return {
      ok: true,
      cacheHit: false,
      creditsCharged: 0,
      text: '',
      imageDataUrl:
        params.mode === 'image'
          ? `data:image/png;base64,${buildProceduralGraphicPngBuffer(480, 360, params.accentHex || '#0284c7').toString('base64')}`
          : undefined,
      isAiGenerated: false,
      modelUsed: 'server-ai-unconfigured',
      notice: 'Clé IA non configurée sur ce serveur : aucun crédit n’a été débité. Tous les outils Palier 0 (calculateurs, SVG, suivi, simulateur local) restent 100 % gratuits.',
    };
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const parts: any[] = [];
    if (imgParsed) {
      parts.push({ inlineData: { mimeType: imgParsed.mimeType, data: imgParsed.base64 } });
    }
    parts.push({ text: `${params.systemContext}\n\n${params.prompt}` });

    if (params.mode === 'image') {
      const modelId =
        params.tier === 'tier2' ? 'gemini-3.1-flash-image-preview' : 'gemini-3.1-flash-lite-image';
      const resp = await ai.models.generateContent({
        model: modelId,
        contents: [{ role: 'user', parts }],
        config: {
          responseModalities: ['IMAGE'],
          imageConfig: { aspectRatio: '4:3' },
        },
      });
      const imgPart = resp.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      if (imgPart?.inlineData?.data) {
        if (creditCost > 0) {
          await repository.meterCredits(
            params.organizationId,
            'ai_reasoning',
            -creditCost,
            `${summary.studio.shortLabel} (${params.tier === 'tier2' ? 'HD' : 'Éco'})`,
            `vs-${cacheKey}`,
          );
        }
        return {
          ok: true,
          cacheHit: false,
          creditsCharged: creditCost,
          text: 'Rendu visuel généré.',
          imageDataUrl: `data:${imgPart.inlineData.mimeType || 'image/png'};base64,${imgPart.inlineData.data}`,
          isAiGenerated: true,
          modelUsed: modelId,
        };
      }
      return {
        ok: true,
        cacheHit: false,
        creditsCharged: 0,
        text: '',
        isAiGenerated: false,
        modelUsed: modelId,
        notice: 'Aucune image retournée par le modèle : 0 crédit débité.',
      };
    }

    const modelId = params.tier === 'tier2' ? 'gemini-2.5-pro' : 'gemini-2.5-flash';
    const resp = await ai.models.generateContent({
      model: modelId,
      contents: [{ role: 'user', parts }],
    });
    const outText = (resp.text || '').trim();
    if (!outText) {
      return {
        ok: true,
        cacheHit: false,
        creditsCharged: 0,
        text: '',
        isAiGenerated: false,
        modelUsed: modelId,
        notice: 'Réponse vide du modèle : 0 crédit débité.',
      };
    }

    if (creditCost > 0) {
      await repository.meterCredits(
        params.organizationId,
        'ai_reasoning',
        -creditCost,
        `${summary.studio.shortLabel} (${params.tier === 'tier2' ? 'Expert' : 'Éco'})`,
        `vs-${cacheKey}`,
      );
    }

    state.aiTextCache[cacheKey] = { text: outText, modelUsed: modelId, createdAt: Date.now() };
    await saveOrgState(params.organizationId, state);

    return {
      ok: true,
      cacheHit: false,
      creditsCharged: creditCost,
      text: outText,
      isAiGenerated: true,
      modelUsed: modelId,
    };
  } catch (err: any) {
    return {
      ok: true,
      cacheHit: false,
      creditsCharged: 0,
      text: '',
      isAiGenerated: false,
      modelUsed: 'error-no-charge',
      notice: `Service IA temporairement indisponible (${String(err?.message || '').slice(0, 80)}). Aucun crédit débité.`,
    };
  }
}
