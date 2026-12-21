import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import {
  isSafePublicAssetUrl,
  normalizeSlug,
  toPublicBusinessCard,
  type A2AMatchProposal,
  type A2AMatchResponse,
  type BusinessContactMode,
  type BusinessShowcaseItem,
  type DemandBoardRequest,
  type DemandOfferStatus,
  type DemandResponseOffer,
  type DemandStatus,
  type DemandUrgency,
  type PublicBusinessCard,
  type PublicBusinessProfile,
  type PublicDemandItem,
} from '../../src/shared/businessNetwork.ts';
import { computeUnlockedRoleCapabilities } from '../../src/shared/roleIntelligence.ts';
import { readVaultSecret, storeVaultSecret } from './vault.ts';
import { listBtpProjects, listUniversalStudioProjects } from './verticalStudiosService.ts';
import { repository } from './repository.ts';

interface BusinessNetworkRegistryState {
  profiles: Record<string, PublicBusinessProfile>;
  demands: DemandBoardRequest[];
  offers: DemandResponseOffer[];
}

const REGISTRY_TARGET_ID = 'business_network_registry_v1';
const DEFAULT_REGISTRY = (): BusinessNetworkRegistryState => ({
  profiles: {},
  demands: [],
  offers: [],
});

let memoryCache: BusinessNetworkRegistryState | null = null;
let loadPromise: Promise<BusinessNetworkRegistryState> | null = null;

function foldText(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function tokenizeQuery(input: string): string[] {
  const stopWords = new Set([
    'le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'd', 'et', 'ou', 'a', 'au', 'aux',
    'pour', 'par', 'sur', 'dans', 'avec', 'sans', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes',
    'je', 'tu', 'il', 'elle', 'nous', 'vous', 'cherche', 'trouver', 'besoin', 'recherche',
    'veux', 'voudrais', 'disponible', 'rapide', 'urgent', 'prix', 'devis', 'est', 'sont',
    'faire', 'pro', 'service', 'services', 'entreprise', 'avant', 'pres', 'chez',
  ]);
  return foldText(input)
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 2 && !stopWords.has(tok));
}

function nowIso(): string {
  return new Date().toISOString();
}

async function loadRegistry(): Promise<BusinessNetworkRegistryState> {
  if (memoryCache) return memoryCache;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const raw = await readVaultSecret({
        organizationId: 'PLATFORM_ADMIN',
        kind: 'platform_secret',
        targetId: REGISTRY_TARGET_ID,
      });
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<BusinessNetworkRegistryState>;
        const state: BusinessNetworkRegistryState = {
          profiles:
            parsed.profiles && typeof parsed.profiles === 'object' ? parsed.profiles : {},
          demands: Array.isArray(parsed.demands) ? parsed.demands : [],
          offers: Array.isArray(parsed.offers) ? parsed.offers : [],
        };
        memoryCache = state;
        return state;
      }
    } catch {
      // Fall back cleanly to empty state (zero fake rows)
    }
    const empty = DEFAULT_REGISTRY();
    memoryCache = empty;
    return empty;
  })();
  try {
    return await loadPromise;
  } finally {
    loadPromise = null;
  }
}

async function saveRegistry(state: BusinessNetworkRegistryState): Promise<void> {
  // Keep registry compact by trimming closed old demands (> 200)
  if (state.demands.length > 250) {
    state.demands = state.demands
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 200);
    const validIds = new Set(state.demands.map((d) => d.id));
    state.offers = state.offers.filter((o) => validIds.has(o.demandId));
  }
  memoryCache = state;
  await storeVaultSecret({
    organizationId: 'PLATFORM_ADMIN',
    kind: 'platform_secret',
    targetId: REGISTRY_TARGET_ID,
    plaintext: JSON.stringify(state),
  });
}

function sanitizeText(val: unknown, maxLen: number): string {
  return String(val || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function sanitizeStringArray(val: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(val)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of val) {
    const clean = sanitizeText(raw, maxLen);
    if (!clean) continue;
    const key = foldText(clean);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

function ensureUniqueSlug(
  registry: BusinessNetworkRegistryState,
  desired: string,
  organizationId: string,
): string {
  const base = normalizeSlug(desired) || `pro-${crypto.createHash('sha256').update(organizationId).digest('hex').slice(0, 6)}`;
  const existingByOther = new Set(
    Object.values(registry.profiles)
      .filter((p) => p.organizationId !== organizationId)
      .map((p) => p.slug),
  );
  if (!existingByOther.has(base)) return base;
  let counter = 2;
  while (existingByOther.has(`${base}-${counter}`)) {
    counter++;
  }
  return `${base}-${counter}`;
}

export async function getOrgBusinessProfile(
  organizationId: string,
  fallbackOrg?: { name?: string; country?: string; sector?: string },
): Promise<PublicBusinessProfile> {
  const registry = await loadRegistry();
  const existing = registry.profiles[organizationId];
  if (existing) return existing;
  const ts = nowIso();
  return {
    organizationId,
    slug: normalizeSlug(fallbackOrg?.name || '') || `pro-${crypto.createHash('sha256').update(organizationId).digest('hex').slice(0, 6)}`,
    isPublic: false,
    displayName: fallbackOrg?.name || 'Mon Entreprise',
    headline: fallbackOrg?.sector ? `${fallbackOrg.sector} · Accompagné par IA` : '',
    description: '',
    country: (fallbackOrg?.country || 'BJ').toUpperCase().slice(0, 4),
    city: '',
    serviceRadius: 'Local & à distance',
    categories: [],
    professions: [],
    studioDomains: [],
    showcaseItems: [],
    respondsViaAiAgent: true,
    activeAgentCount: 0,
    contactMode: 'ai_chat_first',
    publicPhone: '',
    publicEmail: '',
    pricingHint: '',
    availabilityNote: 'Réponse rapide via agent IA',
    createdAt: ts,
    updatedAt: ts,
  };
}

export async function upsertOrgBusinessProfile(params: {
  organizationId: string;
  userId?: string;
  userEmail?: string;
  input: Partial<PublicBusinessProfile>;
}): Promise<PublicBusinessProfile> {
  const registry = await loadRegistry();
  const prev = registry.profiles[params.organizationId];
  const ts = nowIso();

  // Sync live active agent count & unlocked studios from organization workforce
  let activeAgentCount = prev?.activeAgentCount || 0;
  let autoDomains: string[] = [];
  let autoProfessions: string[] = [];
  if (params.userId && params.userEmail) {
    try {
      const boot = await repository.getBootstrapData(params.userId, params.userEmail, params.organizationId);
      const activeAgents = (boot.agents || []).filter((a) => a.status === 'active');
      activeAgentCount = activeAgents.length;
      const caps = computeUnlockedRoleCapabilities(activeAgents);
      autoDomains = caps.unlockedVerticalDomains || [];
      autoProfessions = activeAgents
        .map((a) => sanitizeText(a.name, 60))
        .filter(Boolean)
        .slice(0, 12);
    } catch {
      // ignore if workspace fetch isn't available (e.g. unit test)
    }
  }

  const displayName = sanitizeText(params.input.displayName ?? prev?.displayName, 90) || 'Mon Entreprise';
  const rawSlug = params.input.slug ?? prev?.slug ?? displayName;
  const slug = ensureUniqueSlug(registry, rawSlug, params.organizationId);
  const contactMode: BusinessContactMode =
    params.input.contactMode === 'direct_quote' ? 'direct_quote' : 'ai_chat_first';

  const rawShowcase = Array.isArray(params.input.showcaseItems)
    ? params.input.showcaseItems
    : prev?.showcaseItems || [];
  const showcaseItems: BusinessShowcaseItem[] = rawShowcase
    .slice(0, 8)
    .map((item, idx) => ({
      id: sanitizeText(item.id, 60) || `show-${Date.now().toString(36)}-${idx}`,
      title: sanitizeText(item.title, 90) || 'Réalisation 3D',
      domain: sanitizeText(item.domain, 40) || 'btp_painting',
      summary: sanitizeText(item.summary, 280),
      imageUrl: isSafePublicAssetUrl(item.imageUrl) ? item.imageUrl!.trim() : undefined,
      priceEstimateLabel: sanitizeText(item.priceEstimateLabel, 60) || undefined,
      createdAt: sanitizeText(item.createdAt, 40) || ts,
    }));

  const publicPhone = sanitizeText(params.input.publicPhone ?? prev?.publicPhone, 40);
  const publicEmailRaw = sanitizeText(params.input.publicEmail ?? prev?.publicEmail, 120);
  const publicEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(publicEmailRaw) ? publicEmailRaw : '';

  const updated: PublicBusinessProfile = {
    organizationId: params.organizationId,
    slug,
    isPublic: Boolean(params.input.isPublic ?? prev?.isPublic ?? false),
    displayName,
    headline: sanitizeText(params.input.headline ?? prev?.headline, 140),
    description: sanitizeText(params.input.description ?? prev?.description, 1000),
    country: sanitizeText(params.input.country ?? prev?.country ?? 'BJ', 4).toUpperCase() || 'BJ',
    city: sanitizeText(params.input.city ?? prev?.city, 80),
    serviceRadius: sanitizeText(params.input.serviceRadius ?? prev?.serviceRadius ?? 'Local & à distance', 80),
    categories: sanitizeStringArray(params.input.categories ?? prev?.categories, 5, 60),
    professions: sanitizeStringArray(
      params.input.professions ?? (prev?.professions?.length ? prev.professions : autoProfessions),
      15,
      60,
    ),
    studioDomains: sanitizeStringArray(
      params.input.studioDomains ?? (autoDomains.length ? autoDomains : prev?.studioDomains),
      8,
      40,
    ),
    showcaseItems,
    respondsViaAiAgent: Boolean(params.input.respondsViaAiAgent ?? prev?.respondsViaAiAgent ?? true),
    activeAgentCount,
    contactMode,
    publicPhone: publicPhone || undefined,
    publicEmail: publicEmail || undefined,
    pricingHint: sanitizeText(params.input.pricingHint ?? prev?.pricingHint, 100) || undefined,
    availabilityNote: sanitizeText(params.input.availabilityNote ?? prev?.availabilityNote, 120) || undefined,
    createdAt: prev?.createdAt || ts,
    updatedAt: ts,
  };

  registry.profiles[params.organizationId] = updated;
  await saveRegistry(registry);
  return updated;
}

export async function listOrgExportableShowcaseProjects(
  organizationId: string,
): Promise<BusinessShowcaseItem[]> {
  const out: BusinessShowcaseItem[] = [];
  try {
    const [btpProjects, universalProjects] = await Promise.all([
      listBtpProjects(organizationId),
      listUniversalStudioProjects(organizationId),
    ]);
    for (const p of btpProjects.slice(0, 12)) {
      const thumb = p.painterState?.wallPhotoUrl || p.underlay2d?.imageDataUrl;
      out.push({
        id: `btp-${p.id}`,
        title: sanitizeText(p.name || 'Projet Architecture BTP', 90),
        domain: 'btp_painting',
        summary: `${p.city || p.country || 'BTP'} · ${(p.walls || []).length} murs · ${(p.rooms || []).length} pièces · ${(p.levels || []).length} niveau(x)`.slice(0, 220),
        imageUrl: isSafePublicAssetUrl(thumb) ? thumb : undefined,
        priceEstimateLabel: p.city ? `Zone : ${p.city}` : undefined,
        createdAt: p.updatedAt || nowIso(),
      });
    }
    for (const up of universalProjects.slice(0, 12)) {
      const logo = up.logoUrl || undefined;
      out.push({
        id: `univ-${up.id}`,
        title: sanitizeText(up.title || 'Création Studio 3D', 90),
        domain: up.domain,
        summary: sanitizeText(up.aiNotes || `Modèle 3D ${up.domain} · ${up.modelKind}`, 220),
        imageUrl: isSafePublicAssetUrl(logo) ? logo : undefined,
        priceEstimateLabel: undefined,
        createdAt: up.updatedAt || nowIso(),
      });
    }
  } catch {
    // ignore gracefully
  }
  return out;
}

function scoreBusinessMatch(
  profile: PublicBusinessProfile,
  tokens: string[],
  country?: string,
  city?: string,
  category?: string,
): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let score = 0;
  const haystack = foldText(
    [
      profile.displayName,
      profile.headline,
      profile.description,
      profile.city,
      profile.country,
      profile.categories.join(' '),
      profile.professions.join(' '),
      profile.studioDomains.join(' '),
      profile.showcaseItems.map((s) => `${s.title} ${s.summary}`).join(' '),
    ].join(' '),
  );
  const foldedCity = foldText(profile.city);
  const foldedCats = foldText(profile.categories.join(' '));
  const foldedProfs = foldText(profile.professions.join(' '));

  if (country && profile.country.toUpperCase() === country.toUpperCase()) {
    score += 18;
    reasons.push(`Présent en ${profile.country.toUpperCase()}`);
  }
  if (city) {
    const fc = foldText(city);
    if (foldedCity && (foldedCity.includes(fc) || fc.includes(foldedCity))) {
      score += 24;
      reasons.push(`Ville : ${profile.city}`);
    }
  }
  if (category) {
    const fcat = foldText(category);
    if (foldedCats.includes(fcat)) {
      score += 20;
      reasons.push(`Secteur : ${category}`);
    }
  }

  let tokenHits = 0;
  for (const tok of tokens) {
    if (foldedProfs.includes(tok)) {
      score += 20;
      tokenHits++;
    } else if (foldedCats.includes(tok)) {
      score += 14;
      tokenHits++;
    } else if (foldedCity.includes(tok)) {
      score += 18;
      tokenHits++;
    } else if (haystack.includes(tok)) {
      score += 9;
      tokenHits++;
    }
  }
  if (tokenHits > 0) {
    reasons.push(`${tokenHits} correspondance${tokenHits > 1 ? 's' : ''} sur votre besoin`);
  }
  if (profile.showcaseItems.length > 0) {
    score += 6;
    reasons.push(`${profile.showcaseItems.length} réalisation${profile.showcaseItems.length > 1 ? 's' : ''} 3D`);
  }
  if (profile.respondsViaAiAgent) {
    score += 5;
    reasons.push('Répond 24/7 via Agent IA');
  }
  return { score, reasons: Array.from(new Set(reasons)).slice(0, 4) };
}

export async function listPublicBusinesses(filters: {
  q?: string;
  country?: string;
  city?: string;
  category?: string;
  limit?: number;
}): Promise<{ businesses: PublicBusinessCard[]; totalPublic: number }> {
  const registry = await loadRegistry();
  const publicProfiles = Object.values(registry.profiles).filter((p) => p.isPublic);
  const tokens = tokenizeQuery(filters.q || '');
  const limit = Math.min(50, Math.max(1, Number(filters.limit || 24)));

  const scored = publicProfiles
    .map((p) => ({
      profile: p,
      ...scoreBusinessMatch(p, tokens, filters.country, filters.city, filters.category),
    }))
    .filter((entry) => {
      if (filters.country && entry.profile.country.toUpperCase() !== filters.country.toUpperCase()) {
        return false;
      }
      if (filters.city && !foldText(entry.profile.city).includes(foldText(filters.city))) {
        return false;
      }
      if (filters.category && !foldText(entry.profile.categories.join(' ')).includes(foldText(filters.category))) {
        return false;
      }
      if (tokens.length > 0) {
        // Must match at least one query token
        const text = foldText(
          `${entry.profile.displayName} ${entry.profile.headline} ${entry.profile.description} ${entry.profile.city} ${entry.profile.categories.join(' ')} ${entry.profile.professions.join(' ')} ${entry.profile.showcaseItems.map((s) => s.title).join(' ')}`,
        );
        return tokens.some((tok) => text.includes(tok));
      }
      return true;
    })
    .sort((a, b) => b.score - a.score || b.profile.updatedAt.localeCompare(a.profile.updatedAt))
    .slice(0, limit);

  return {
    businesses: scored.map((s) => toPublicBusinessCard(s.profile)),
    totalPublic: publicProfiles.length,
  };
}

export async function getPublicBusinessBySlug(slug: string): Promise<PublicBusinessCard | null> {
  const clean = normalizeSlug(slug);
  if (!clean) return null;
  const registry = await loadRegistry();
  const match = Object.values(registry.profiles).find((p) => p.isPublic && p.slug === clean);
  return match ? toPublicBusinessCard(match) : null;
}

export async function listPublicSlugsForSitemap(): Promise<Array<{ slug: string; updatedAt: string }>> {
  const registry = await loadRegistry();
  return Object.values(registry.profiles)
    .filter((p) => p.isPublic && p.slug)
    .map((p) => ({ slug: p.slug, updatedAt: p.updatedAt }));
}

export async function runA2aBusinessMatch(query: string): Promise<A2AMatchResponse> {
  const cleanQuery = sanitizeText(query, 400);
  const registry = await loadRegistry();
  const publicProfiles = Object.values(registry.profiles).filter((p) => p.isPublic);

  const tokens = tokenizeQuery(cleanQuery);
  const budgetMatch = cleanQuery.match(/(\d[\d\s.,]*)\s*(fcfa|xof|eur|€|usd|\$)/i);
  const budgetHint = budgetMatch ? budgetMatch[0].trim() : undefined;

  let extractedCountry: string | undefined;
  let extractedCity: string | undefined;
  const cityCountryMap: Array<[string, string, string]> = [
    ['cotonou', 'BJ', 'Cotonou'],
    ['porto-novo', 'BJ', 'Porto-Novo'],
    ['abomey-calavi', 'BJ', 'Abomey-Calavi'],
    ['calavi', 'BJ', 'Abomey-Calavi'],
    ['abidjan', 'CI', 'Abidjan'],
    ['yamoussoukro', 'CI', 'Yamoussoukro'],
    ['dakar', 'SN', 'Dakar'],
    ['lome', 'TG', 'Lomé'],
    ['douala', 'CM', 'Douala'],
    ['yaounde', 'CM', 'Yaoundé'],
    ['ouagadougou', 'BF', 'Ouagadougou'],
    ['bamako', 'ML', 'Bamako'],
    ['kinshasa', 'CD', 'Kinshasa'],
    ['casablanca', 'MA', 'Casablanca'],
    ['paris', 'FR', 'Paris'],
    ['lyon', 'FR', 'Lyon'],
    ['marseille', 'FR', 'Marseille'],
    ['bruxelles', 'BE', 'Bruxelles'],
    ['montreal', 'CA', 'Montréal'],
    ['benin', 'BJ', ''],
    ['cote d ivoire', 'CI', ''],
    ['senegal', 'SN', ''],
    ['france', 'FR', ''],
    ['togo', 'TG', ''],
    ['cameroun', 'CM', ''],
  ];
  const fq = foldText(cleanQuery);
  for (const [needle, cc, cityLabel] of cityCountryMap) {
    if (fq.includes(needle)) {
      extractedCountry = extractedCountry || cc;
      if (cityLabel && !extractedCity) extractedCity = cityLabel;
    }
  }

  const ranked = publicProfiles
    .map((profile) => {
      const { score, reasons } = scoreBusinessMatch(profile, tokens, extractedCountry, extractedCity);
      return { profile, score, reasons };
    })
    .filter((x) => (tokens.length === 0 ? true : x.score >= 14))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  let usedAiSynthesis = false;
  let aiReplies: Record<string, { preview: string; price: string; nextStep: string }> = {};

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (apiKey && ranked.length > 0) {
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const providersSummary = ranked.map((r) => ({
        slug: r.profile.slug,
        name: r.profile.displayName,
        city: r.profile.city,
        country: r.profile.country,
        professions: r.profile.professions,
        pricingHint: r.profile.pricingHint || 'Sur devis',
        availability: r.profile.availabilityNote || 'Disponible',
        headline: r.profile.headline,
      }));
      const resp = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: [
          `Tu es l'orchestrateur Agent-à-Agent (A2A) de Geniis.`,
          `Besoin client : "${cleanQuery}"`,
          `Prestataires opt-in vérifiés (NE JAMAIS INVENTER de faux nom, numéro ou adresse) : ${JSON.stringify(providersSummary)}`,
          `Pour chaque slug, rédige en français une pré-réponse concise de l'agent IA du prestataire (max 2 phrases), une fourchette indicative basée strictement sur pricingHint (ou "Sur devis après échange"), et la prochaine étape concrète.`,
          `Réponds STRICTEMENT en JSON : {"replies": {"<slug>": {"preview": "...", "price": "...", "nextStep": "..."}}}`,
        ].join('\n'),
        config: {
          responseMimeType: 'application/json',
          temperature: 0.2,
        },
      });
      const rawJson = resp.text || '';
      const parsed = JSON.parse(rawJson) as {
        replies?: Record<string, { preview?: string; price?: string; nextStep?: string }>;
      };
      if (parsed.replies && typeof parsed.replies === 'object') {
        usedAiSynthesis = true;
        for (const [slug, val] of Object.entries(parsed.replies)) {
          aiReplies[slug] = {
            preview: sanitizeText(val?.preview, 280),
            price: sanitizeText(val?.price, 80),
            nextStep: sanitizeText(val?.nextStep, 140),
          };
        }
      }
    } catch {
      // Fallback cleanly to deterministic synthesis
    }
  }

  const proposals: A2AMatchProposal[] = ranked.map(({ profile, score, reasons }) => {
    const card = toPublicBusinessCard(profile);
    const aiReply = aiReplies[profile.slug];
    const preview =
      aiReply?.preview ||
      `Bonjour, l’équipe IA de ${profile.displayName}${profile.city ? ` (${profile.city})` : ''} est disponible pour étudier votre besoin « ${cleanQuery.slice(0, 80)} ».`;
    const estimatedPriceLabel = aiReply?.price || profile.pricingHint || 'Sur devis après étude';
    const suggestedNextStep =
      aiReply?.nextStep || 'Ouvrir le chat intégré pour affiner les mesures et recevoir un devis détaillé.';
    const chatBriefPrompt = [
      `Bonjour ${profile.displayName} (profil /pro/${profile.slug}),`,
      `Je souhaite un accompagnement / devis pour le besoin suivant :`,
      `« ${cleanQuery} »`,
      budgetHint ? `Budget indicatif : ${budgetHint}.` : '',
      `Merci de me préciser vos disponibilités et votre estimation.`,
    ]
      .filter(Boolean)
      .join('\n');

    return {
      business: card,
      matchScore: Math.min(100, Math.round(score)),
      matchReasons: reasons,
      agentReplyPreview: preview,
      estimatedPriceLabel,
      suggestedNextStep,
      chatBriefPrompt,
    };
  });

  const emptyZoneHint =
    proposals.length === 0
      ? 'Aucune entreprise inscrite n’a encore activé sa vitrine publique sur cette recherche exacte. Publiez votre besoin en demande anonyme pour alerter les pros dès leur connexion, ou activez la vitrine de votre propre entreprise dans Paramètres.'
      : undefined;

  return {
    query: cleanQuery,
    extractedIntent: {
      keywords: tokens.slice(0, 8),
      country: extractedCountry,
      city: extractedCity,
      budgetHint,
    },
    proposals,
    totalPublicBusinesses: publicProfiles.length,
    usedAiSynthesis,
    emptyZoneHint,
  };
}

// ==================== ANONYMIZED DEMAND BOARD (REVERSE GOOGLE) ====================

export async function createDemandRequest(params: {
  organizationId: string;
  title: string;
  description: string;
  country: string;
  city?: string;
  budgetLabel?: string;
  category?: string;
  professionsNeeded?: string[];
  urgency?: DemandUrgency;
}): Promise<PublicDemandItem> {
  const title = sanitizeText(params.title, 120);
  const description = sanitizeText(params.description, 1000);
  if (!title || description.length < 8) {
    throw Object.assign(new Error('Titre et description (min. 8 caractères) requis.'), { statusCode: 400 });
  }
  const registry = await loadRegistry();
  const ts = nowIso();
  const urgency: DemandUrgency =
    params.urgency === 'urgent' || params.urgency === 'flexible' ? params.urgency : 'normal';

  const demand: DemandBoardRequest = {
    id: `dem-${crypto.randomUUID().slice(0, 12)}`,
    requesterOrgId: params.organizationId,
    title,
    description,
    country: sanitizeText(params.country || 'BJ', 4).toUpperCase() || 'BJ',
    city: sanitizeText(params.city || '', 80),
    budgetLabel: sanitizeText(params.budgetLabel || 'À préciser', 60),
    category: sanitizeText(params.category || 'Commerce, E-Commerce & Services', 60),
    professionsNeeded: sanitizeStringArray(params.professionsNeeded, 6, 50),
    urgency,
    status: 'open',
    createdAt: ts,
    updatedAt: ts,
  };
  registry.demands.unshift(demand);
  await saveRegistry(registry);

  return {
    id: demand.id,
    title: demand.title,
    description: demand.description,
    country: demand.country,
    city: demand.city,
    budgetLabel: demand.budgetLabel,
    category: demand.category,
    professionsNeeded: demand.professionsNeeded,
    urgency: demand.urgency,
    status: demand.status,
    responseCount: 0,
    isMine: true,
    hasResponded: false,
    createdAt: demand.createdAt,
    offers: [],
  };
}

export async function listDemandsForOrg(params: {
  organizationId?: string;
  q?: string;
  country?: string;
  city?: string;
  category?: string;
  mineOnly?: boolean;
}): Promise<PublicDemandItem[]> {
  const registry = await loadRegistry();
  const tokens = tokenizeQuery(params.q || '');

  return registry.demands
    .filter((d) => {
      if (params.mineOnly) {
        return Boolean(params.organizationId && d.requesterOrgId === params.organizationId);
      }
      if (d.status !== 'open' && d.requesterOrgId !== params.organizationId) {
        return false;
      }
      if (params.country && d.country.toUpperCase() !== params.country.toUpperCase()) return false;
      if (params.city && !foldText(d.city).includes(foldText(params.city))) return false;
      if (params.category && !foldText(d.category).includes(foldText(params.category))) return false;
      if (tokens.length > 0) {
        const hay = foldText(`${d.title} ${d.description} ${d.city} ${d.category} ${d.professionsNeeded.join(' ')}`);
        if (!tokens.some((t) => hay.includes(t))) return false;
      }
      return true;
    })
    .slice(0, 50)
    .map((d) => {
      const isMine = Boolean(params.organizationId && d.requesterOrgId === params.organizationId);
      const demandOffers = registry.offers.filter((o) => o.demandId === d.id);
      const hasResponded = Boolean(
        params.organizationId && demandOffers.some((o) => o.providerOrgId === params.organizationId),
      );
      const safeOffers = isMine
        ? demandOffers.map((o) => {
            const prov = registry.profiles[o.providerOrgId];
            return {
              ...o,
              contactRevealed:
                o.status === 'accepted' && prov
                  ? {
                      phone: prov.publicPhone,
                      email: prov.publicEmail,
                      slug: prov.slug,
                    }
                  : undefined,
            };
          })
        : undefined;

      return {
        id: d.id,
        title: d.title,
        description: d.description,
        country: d.country,
        city: d.city,
        budgetLabel: d.budgetLabel,
        category: d.category,
        professionsNeeded: d.professionsNeeded,
        urgency: d.urgency,
        status: d.status,
        responseCount: demandOffers.length,
        isMine,
        hasResponded,
        createdAt: d.createdAt,
        offers: safeOffers,
      };
    });
}

export async function submitDemandOffer(params: {
  demandId: string;
  providerOrgId: string;
  providerFallbackName?: string;
  message: string;
  estimatedPriceLabel?: string;
  estimatedDelay?: string;
  generatedByAgent?: boolean;
}): Promise<DemandResponseOffer> {
  const message = sanitizeText(params.message, 800);
  if (message.length < 6) {
    throw Object.assign(new Error('Votre proposition doit contenir au moins 6 caractères.'), { statusCode: 400 });
  }
  const registry = await loadRegistry();
  const demand = registry.demands.find((d) => d.id === params.demandId);
  if (!demand) {
    throw Object.assign(new Error('Demande introuvable.'), { statusCode: 404 });
  }
  if (demand.status !== 'open') {
    throw Object.assign(new Error('Cette demande n’est plus ouverte aux réponses.'), { statusCode: 409 });
  }
  if (demand.requesterOrgId === params.providerOrgId) {
    throw Object.assign(new Error('Vous ne pouvez pas répondre à votre propre demande.'), { statusCode: 400 });
  }

  const profile = registry.profiles[params.providerOrgId];
  const providerName = profile?.displayName || sanitizeText(params.providerFallbackName, 90) || 'Professionnel Geniis';
  const providerSlug = profile?.isPublic ? profile.slug : '';

  const offer: DemandResponseOffer = {
    id: `off-${crypto.randomUUID().slice(0, 12)}`,
    demandId: demand.id,
    providerOrgId: params.providerOrgId,
    providerSlug,
    providerName,
    message,
    estimatedPriceLabel: sanitizeText(params.estimatedPriceLabel || profile?.pricingHint || 'Sur devis', 60),
    estimatedDelay: sanitizeText(params.estimatedDelay || 'Sous 24-48h', 60),
    generatedByAgent: Boolean(params.generatedByAgent),
    status: 'pending',
    createdAt: nowIso(),
  };

  registry.offers.unshift(offer);
  demand.updatedAt = nowIso();
  await saveRegistry(registry);
  return offer;
}

export async function updateDemandStatus(params: {
  demandId: string;
  organizationId: string;
  status: DemandStatus;
}): Promise<DemandBoardRequest> {
  const registry = await loadRegistry();
  const demand = registry.demands.find((d) => d.id === params.demandId);
  if (!demand) {
    throw Object.assign(new Error('Demande introuvable.'), { statusCode: 404 });
  }
  if (demand.requesterOrgId !== params.organizationId) {
    throw Object.assign(new Error('Accès refusé à cette demande.'), { statusCode: 403 });
  }
  demand.status = params.status;
  demand.updatedAt = nowIso();
  await saveRegistry(registry);
  return demand;
}

export async function updateDemandOfferStatus(params: {
  demandId: string;
  offerId: string;
  requesterOrgId: string;
  status: DemandOfferStatus;
}): Promise<DemandResponseOffer> {
  const registry = await loadRegistry();
  const demand = registry.demands.find((d) => d.id === params.demandId);
  if (!demand) {
    throw Object.assign(new Error('Demande introuvable.'), { statusCode: 404 });
  }
  if (demand.requesterOrgId !== params.requesterOrgId) {
    throw Object.assign(new Error('Seul l’auteur de la demande peut valider une offre.'), { statusCode: 403 });
  }
  const offer = registry.offers.find((o) => o.id === params.offerId && o.demandId === params.demandId);
  if (!offer) {
    throw Object.assign(new Error('Offre introuvable.'), { statusCode: 404 });
  }
  offer.status = params.status;
  if (params.status === 'accepted') {
    demand.status = 'matched';
    const prov = registry.profiles[offer.providerOrgId];
    if (prov) {
      offer.contactRevealed = {
        phone: prov.publicPhone,
        email: prov.publicEmail,
        slug: prov.slug,
      };
    }
  }
  demand.updatedAt = nowIso();
  await saveRegistry(registry);
  return offer;
}
