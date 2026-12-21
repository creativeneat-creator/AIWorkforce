import crypto from 'node:crypto';
import {
  buildPublicVitrineUrl,
  formatWaOrderCode,
  hasRequiredStorefrontScopes,
  isAllowedWhatsAdsOriginUrl,
  isSafeHttpUrl,
  normalizeStorefrontSlug,
  normalizeStorefrontStatus,
  stripPrivateAffiliateFields,
  type WhatsAdsLocalOrderSummary,
  type WhatsAdsStorefrontLink,
  type WhatsAdsStorefrontPreparePayload,
  type WhatsAdsStorefrontStatus,
  type WhatsAdsStorefrontSummary,
  type WhatsAdsStorefrontsApiResponse,
} from '../../src/shared/whatsadsStorefronts.ts';
import { readVaultSecret, storeVaultSecret } from './vault.ts';
import { resolveAndValidateSafeHttpsUrl } from './cmsAndRuntime.ts';
import { getAppBaseUrl } from './authSecurityStore.ts';
import {
  computeWhatsAdsHmac,
  fetchWhatsAdsWithAuth,
  getValidWhatsAdsAccessToken,
  getWhatsAdsBaseUrl,
  getWhatsAdsCallbackUri,
  getWhatsAdsConnectionStatus,
  getWhatsAdsWebhookUri,
  prepareWhatsAdsCampaignAndCheckout,
} from './revenueHunterAndWhatsAds.ts';

interface OrgStorefrontsBucket {
  links: Record<string, WhatsAdsStorefrontLink>; // keyed by geniisBusinessId
  storefronts: Record<string, WhatsAdsStorefrontSummary>; // keyed by id (whatsadsBusinessId or slug)
  lastSyncedAt: string | null;
}

interface WhatsAdsStorefrontsRegistry {
  orgs: Record<string, OrgStorefrontsBucket>;
}

const REGISTRY_TARGET_ID = 'whatsads_storefronts_registry_v1';
const MAX_ORDERS_PER_STOREFRONT = 25;

let memoryRegistry: WhatsAdsStorefrontsRegistry | null = null;
let registryLoadPromise: Promise<WhatsAdsStorefrontsRegistry> | null = null;

function emptyBucket(): OrgStorefrontsBucket {
  return { links: {}, storefronts: {}, lastSyncedAt: null };
}

function emptyRegistry(): WhatsAdsStorefrontsRegistry {
  return { orgs: {} };
}

function cleanText(raw: unknown, maxLen: number): string {
  return String(raw || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

async function loadRegistry(): Promise<WhatsAdsStorefrontsRegistry> {
  if (memoryRegistry) return memoryRegistry;
  if (registryLoadPromise) return registryLoadPromise;
  registryLoadPromise = (async () => {
    try {
      const raw = await readVaultSecret({
        organizationId: 'PLATFORM_ADMIN',
        kind: 'platform_secret',
        targetId: REGISTRY_TARGET_ID,
      });
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<WhatsAdsStorefrontsRegistry>;
        const state: WhatsAdsStorefrontsRegistry = {
          orgs: parsed.orgs && typeof parsed.orgs === 'object' ? parsed.orgs : {},
        };
        memoryRegistry = state;
        return state;
      }
    } catch {
      // Fall back to empty registry if vault unavailable in local dev/tests
    }
    const empty = emptyRegistry();
    memoryRegistry = empty;
    return empty;
  })();
  try {
    return await registryLoadPromise;
  } finally {
    registryLoadPromise = null;
  }
}

async function saveRegistry(registry: WhatsAdsStorefrontsRegistry): Promise<void> {
  const prevRegistry = memoryRegistry;
  memoryRegistry = registry;
  try {
    await storeVaultSecret({
      organizationId: 'PLATFORM_ADMIN',
      kind: 'platform_secret',
      targetId: REGISTRY_TARGET_ID,
      plaintext: JSON.stringify(registry),
    });
  } catch (err) {
    memoryRegistry = prevRegistry;
    console.error('[WhatsAdsStorefronts] Échec de persistance dans le coffre-fort Vault:', err);
    throw err;
  }
}

function ensureOrgBucket(registry: WhatsAdsStorefrontsRegistry, organizationId: string): OrgStorefrontsBucket {
  if (!registry.orgs[organizationId]) {
    registry.orgs[organizationId] = emptyBucket();
  }
  const bucket = registry.orgs[organizationId];
  if (!bucket.links || typeof bucket.links !== 'object') bucket.links = {};
  if (!bucket.storefronts || typeof bucket.storefronts !== 'object') bucket.storefronts = {};
  return bucket;
}

function parseNumberSafe(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeRemoteOrder(raw: any): WhatsAdsLocalOrderSummary {
  const id = cleanText(raw?.id || raw?.orderId || raw?.order_id || crypto.randomUUID(), 120);
  const codeRaw = raw?.orderCode || raw?.order_code || raw?.reference || raw?.code || id;
  const amountMinor = parseNumberSafe(
    raw?.amountMinor ??
      raw?.amount_minor ??
      raw?.totalMinor ??
      raw?.total_minor ??
      (raw?.totalAmount !== undefined ? Number(raw.totalAmount) * 100 : undefined) ??
      (raw?.amount !== undefined ? Number(raw.amount) * 100 : 0),
    0,
  );
  const nowIso = new Date().toISOString();
  return stripPrivateAffiliateFields({
    id,
    orderCode: formatWaOrderCode(codeRaw, id),
    status: cleanText(raw?.status || 'confirmed', 40).toLowerCase(),
    amountMinor: Math.max(0, Math.round(amountMinor)),
    currency: cleanText(raw?.currency || 'XOF', 10).toUpperCase(),
    itemCount: raw?.itemCount !== undefined || raw?.item_count !== undefined
      ? Math.max(1, Math.round(parseNumberSafe(raw?.itemCount ?? raw?.item_count, 1)))
      : undefined,
    customerLabel: raw?.customerLabel || raw?.customerName || raw?.customer_name
      ? cleanText(raw?.customerLabel || raw?.customerName || raw?.customer_name, 80)
      : null,
    createdAt: cleanText(raw?.createdAt || raw?.created_at || nowIso, 60) || nowIso,
    updatedAt: cleanText(raw?.updatedAt || raw?.updated_at || nowIso, 60) || nowIso,
  });
}

function normalizeStorefrontRecord(
  raw: any,
  baseUrl: string,
  existing?: WhatsAdsStorefrontSummary,
): WhatsAdsStorefrontSummary {
  const sanitized = stripPrivateAffiliateFields(raw || {});
  const nowIso = new Date().toISOString();

  const whatsadsBusinessId = cleanText(
    sanitized.whatsadsBusinessId ||
      sanitized.whatsads_business_id ||
      sanitized.businessId ||
      sanitized.business_id ||
      sanitized.id ||
      existing?.whatsadsBusinessId ||
      crypto.randomUUID(),
    120,
  );
  const geniisBusinessId = cleanText(
    sanitized.geniisBusinessId ||
      sanitized.geniis_business_id ||
      sanitized.externalBusinessId ||
      sanitized.external_business_id ||
      existing?.geniisBusinessId ||
      '',
    120,
  );
  const name = cleanText(
    sanitized.name ||
      sanitized.businessName ||
      sanitized.business_name ||
      existing?.name ||
      'Vitrine Locale',
    140,
  );
  const slug = normalizeStorefrontSlug(
    sanitized.slug ||
      sanitized.vitrineSlug ||
      sanitized.vitrine_slug ||
      existing?.slug ||
      name ||
      whatsadsBusinessId,
  );
  const rawPublicUrl = cleanText(
    sanitized.publicUrl ||
      sanitized.public_url ||
      sanitized.vitrineUrl ||
      sanitized.vitrine_url ||
      sanitized.url ||
      '',
    500,
  );
  const publicUrl = isSafeHttpUrl(rawPublicUrl)
    ? rawPublicUrl
    : buildPublicVitrineUrl(baseUrl, slug);

  const rawManageUrl = cleanText(
    sanitized.manageUrl || sanitized.manage_url || sanitized.dashboardUrl || '',
    500,
  );
  const manageUrl = isSafeHttpUrl(rawManageUrl)
    ? rawManageUrl
    : `${baseUrl.replace(/\/+$/, '')}/advertiser/storefronts/${encodeURIComponent(whatsadsBusinessId)}`;

  const stats = sanitized.stats && typeof sanitized.stats === 'object' ? sanitized.stats : sanitized;
  const rawOrders = Array.isArray(sanitized.recentOrders)
    ? sanitized.recentOrders
    : Array.isArray(sanitized.recent_orders)
      ? sanitized.recent_orders
      : Array.isArray(sanitized.orders)
        ? sanitized.orders
        : null;

  const recentOrders: WhatsAdsLocalOrderSummary[] = rawOrders
    ? rawOrders.map(normalizeRemoteOrder).slice(0, MAX_ORDERS_PER_STOREFRONT)
    : existing?.recentOrders || [];

  const confirmedOrdersCount = Math.max(
    0,
    Math.round(
      parseNumberSafe(
        stats.confirmedOrdersCount ??
          stats.confirmed_orders_count ??
          stats.ordersCount ??
          stats.orders_count ??
          existing?.confirmedOrdersCount ??
          recentOrders.filter(
            (o: WhatsAdsLocalOrderSummary) =>
              o.status === 'confirmed' || o.status === 'paid' || o.status === 'completed',
          ).length,
        0,
      ),
    ),
  );

  const revenueMinor = Math.max(
    0,
    Math.round(
      parseNumberSafe(
        stats.revenueMinor ??
          stats.revenue_minor ??
          stats.totalRevenueMinor ??
          stats.total_revenue_minor ??
          (stats.revenue !== undefined ? Number(stats.revenue) * 100 : undefined) ??
          existing?.revenueMinor ??
          0,
        0,
      ),
    ),
  );

  const productCount = Math.max(
    0,
    Math.round(
      parseNumberSafe(
        stats.productCount ?? stats.product_count ?? stats.productsCount ?? existing?.productCount ?? 0,
        0,
      ),
    ),
  );

  const whatsappClicks = Math.max(
    0,
    Math.round(
      parseNumberSafe(
        stats.whatsappClicks ?? stats.whatsapp_clicks ?? stats.clicks ?? existing?.whatsappClicks ?? 0,
        0,
      ),
    ),
  );

  return stripPrivateAffiliateFields({
    id: cleanText(sanitized.id || whatsadsBusinessId || slug, 120),
    geniisBusinessId: geniisBusinessId || null,
    whatsadsBusinessId,
    name,
    category: cleanText(sanitized.category || existing?.category || 'Commerce local', 80),
    city: cleanText(sanitized.city || existing?.city || '', 80),
    countryCode: cleanText(
      sanitized.countryCode || sanitized.country_code || existing?.countryCode || 'BJ',
      8,
    ).toUpperCase(),
    status: normalizeStorefrontStatus(sanitized.status || existing?.status || 'draft'),
    slug,
    publicUrl,
    manageUrl,
    productCount,
    whatsappClicks,
    confirmedOrdersCount,
    recentOrders,
    revenueMinor,
    currency: cleanText(sanitized.currency || existing?.currency || 'XOF', 10).toUpperCase(),
    logoUrl: isSafeHttpUrl(sanitized.logoUrl || sanitized.logo_url)
      ? cleanText(sanitized.logoUrl || sanitized.logo_url, 500)
      : existing?.logoUrl || null,
    coverImageUrl: isSafeHttpUrl(sanitized.coverImageUrl || sanitized.cover_image_url)
      ? cleanText(sanitized.coverImageUrl || sanitized.cover_image_url, 500)
      : existing?.coverImageUrl || null,
    tagline: cleanText(sanitized.tagline || existing?.tagline || '', 220) || null,
    updatedAt: cleanText(sanitized.updatedAt || sanitized.updated_at || nowIso, 60) || nowIso,
  });
}

function buildLinkFromSummary(
  geniisBusinessId: string,
  summary: WhatsAdsStorefrontSummary,
  existing?: WhatsAdsStorefrontLink,
): WhatsAdsStorefrontLink {
  const nowIso = new Date().toISOString();
  return {
    geniisBusinessId,
    whatsadsBusinessId: summary.whatsadsBusinessId,
    vitrineSlug: summary.slug,
    vitrineUrl: summary.publicUrl,
    status: summary.status,
    businessName: summary.name,
    category: summary.category,
    city: summary.city,
    countryCode: summary.countryCode,
    linkedAt: existing?.linkedAt || nowIso,
    updatedAt: nowIso,
  };
}

export async function saveStorefrontLinkFromConfirmation(input: {
  organizationId: string;
  geniisBusinessId: string;
  whatsadsBusinessId: string;
  vitrineSlug: string;
  vitrineUrl?: string;
  businessName?: string;
  category?: string;
  city?: string;
  countryCode?: string;
  status?: WhatsAdsStorefrontStatus | string;
  currency?: string;
  baseUrl?: string;
}): Promise<{ link: WhatsAdsStorefrontLink; storefront: WhatsAdsStorefrontSummary }> {
  const conn = await getWhatsAdsConnectionStatus(input.organizationId, false);
  const safeBase = (input.baseUrl || conn.baseUrl || getWhatsAdsBaseUrl()).replace(/\/+$/, '');
  const geniisBusinessId = cleanText(input.geniisBusinessId || input.organizationId, 120);
  const slug = normalizeStorefrontSlug(input.vitrineSlug || input.businessName || input.whatsadsBusinessId);
  const whatsadsBusinessId = cleanText(input.whatsadsBusinessId || slug, 120);
  if (!geniisBusinessId || !whatsadsBusinessId) {
    throw new Error('Identifiants de vitrine incomplets.');
  }

  const candidateUrl = cleanText(input.vitrineUrl || '', 500);
  const vitrineUrl =
    candidateUrl && isSafeHttpUrl(candidateUrl)
      ? candidateUrl
      : buildPublicVitrineUrl(safeBase, slug);

  const registry = await loadRegistry();
  const bucket = ensureOrgBucket(registry, input.organizationId);
  const existingStorefront =
    bucket.storefronts[whatsadsBusinessId] ||
    Object.values(bucket.storefronts).find((s) => s.slug === slug || s.geniisBusinessId === geniisBusinessId);

  const summary = normalizeStorefrontRecord(
    {
      id: existingStorefront?.id || whatsadsBusinessId,
      geniisBusinessId,
      whatsadsBusinessId,
      name: input.businessName || existingStorefront?.name || 'Vitrine Locale',
      category: input.category || existingStorefront?.category || 'Commerce local',
      city: input.city || existingStorefront?.city || '',
      countryCode: input.countryCode || existingStorefront?.countryCode || 'BJ',
      status: input.status || existingStorefront?.status || 'draft',
      slug,
      publicUrl: vitrineUrl,
      currency: input.currency || existingStorefront?.currency || conn.currency || 'XOF',
    },
    safeBase,
    existingStorefront,
  );

  bucket.storefronts[summary.id] = summary;
  const link = buildLinkFromSummary(geniisBusinessId, summary, bucket.links[geniisBusinessId]);
  bucket.links[geniisBusinessId] = link;
  await saveRegistry(registry);

  return {
    link: stripPrivateAffiliateFields(link),
    storefront: stripPrivateAffiliateFields(summary),
  };
}

export async function prepareWhatsAdsStorefront(
  input: WhatsAdsStorefrontPreparePayload & { baseUrl?: string },
): Promise<{
  ok: boolean;
  needsOAuth: boolean;
  missingScopes: string[];
  bridgeNotReady: boolean;
  code?: string;
  intentId?: string | null;
  popupUrl?: string | null;
  whatsadsBaseUrl: string;
  callbackUrl: string;
  webhookUrl: string;
  message?: string;
}> {
  const conn = await getWhatsAdsConnectionStatus(input.organizationId, false);
  const safeBase = (input.baseUrl || conn.baseUrl || getWhatsAdsBaseUrl()).replace(/\/+$/, '');
  const callbackUrl = getWhatsAdsCallbackUri();
  const webhookUrl = getWhatsAdsWebhookUri(input.organizationId);

  const scopeCheck = hasRequiredStorefrontScopes(conn.scopes);
  const token = conn.connected
    ? await getValidWhatsAdsAccessToken(input.organizationId, safeBase)
    : '';

  if (!conn.connected || !token || !scopeCheck.ok) {
    return {
      ok: false,
      needsOAuth: true,
      missingScopes: scopeCheck.missing,
      bridgeNotReady: false,
      code: !conn.connected || !token ? 'WHATSADS_OAUTH_REQUIRED' : 'WHATSADS_SCOPES_MISSING',
      whatsadsBaseUrl: safeBase,
      callbackUrl,
      webhookUrl,
      message: !conn.connected || !token
        ? 'Veuillez d’abord relier votre compte WhatsAds (OAuth2 PKCE) pour créer votre vitrine commerciale.'
        : `Permissions Vitrines Locales manquantes (${scopeCheck.missing.join(', ')}). Reconnectez WhatsAds pour les autoriser.`,
    };
  }

  await resolveAndValidateSafeHttpsUrl(safeBase);

  const appReturnBase = getAppBaseUrl().replace(/\/+$/, '');
  const safeReturnUrl =
    input.returnUrl && isSafeHttpUrl(input.returnUrl)
      ? input.returnUrl.trim()
      : `${appReturnBase}/?section=revenue_hunter&tab=storefronts`;

  const payload = {
    externalBusinessId: cleanText(input.geniisBusinessId || input.organizationId, 120),
    businessName: cleanText(input.businessName, 140),
    category: cleanText(input.category || 'Commerce local', 80),
    tagline: cleanText(input.tagline || '', 220),
    description: cleanText(input.description || '', 2000),
    countryCode: cleanText(input.countryCode || 'BJ', 8).toUpperCase(),
    city: cleanText(input.city || '', 80),
    addressText: cleanText(input.addressText || '', 240),
    whatsappPhone: cleanText(input.whatsappPhone || '', 40),
    callPhone: cleanText(input.callPhone || input.whatsappPhone || '', 40),
    logoUrl: isSafeHttpUrl(input.logoUrl) ? input.logoUrl.trim() : null,
    coverImageUrl: isSafeHttpUrl(input.coverImageUrl) ? input.coverImageUrl.trim() : null,
    currency: cleanText(input.currency || conn.currency || 'XOF', 10).toUpperCase(),
    returnUrl: safeReturnUrl,
    geniisOrganizationId: input.organizationId,
    webhookCallbackUrl: webhookUrl,
  };

  const rawBody = JSON.stringify(payload);
  const clientSecret = (process.env['WHATSADS_CLIENT_SECRET'] || '').trim();
  const sig = clientSecret ? computeWhatsAdsHmac(clientSecret, rawBody) : '';

  let resp: globalThis.Response | null = null;
  try {
    resp = await fetchWhatsAdsWithAuth(
      input.organizationId,
      safeBase,
      '/api/v1/bridge/geniis/storefronts/prepare',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(sig ? { 'X-Geniis-Signature': sig } : {}),
        },
        body: rawBody,
        signal: AbortSignal.timeout(12_000),
      },
    );
  } catch (err: any) {
    return {
      ok: false,
      needsOAuth: false,
      missingScopes: [],
      bridgeNotReady: false,
      code: 'WHATSADS_UNREACHABLE',
      whatsadsBaseUrl: safeBase,
      callbackUrl,
      webhookUrl,
      message: `WhatsAds est temporairement inaccessible (${err?.message || 'timeout'}). Réessayez dans quelques instants.`,
    };
  }

  if (!resp) {
    return {
      ok: false,
      needsOAuth: true,
      missingScopes: scopeCheck.missing,
      bridgeNotReady: false,
      code: 'WHATSADS_OAUTH_REQUIRED',
      whatsadsBaseUrl: safeBase,
      callbackUrl,
      webhookUrl,
      message: 'Session WhatsAds expirée. Veuillez reconnecter votre compte WhatsAds.',
    };
  }

  if (resp.status === 404) {
    return {
      ok: false,
      needsOAuth: false,
      missingScopes: [],
      bridgeNotReady: true,
      code: 'WHATSADS_NOT_UPDATED',
      whatsadsBaseUrl: safeBase,
      callbackUrl,
      webhookUrl,
      message:
        'WhatsAds non encore mis à jour : le module Vitrines Locales (/api/v1/bridge/geniis/storefronts/prepare) n’est pas encore déployé côté WhatsAds.',
    };
  }

  if (resp.status === 401 || resp.status === 403) {
    return {
      ok: false,
      needsOAuth: true,
      missingScopes: ['storefronts:read', 'storefronts:write'],
      bridgeNotReady: false,
      code: 'WHATSADS_SCOPE_DENIED',
      whatsadsBaseUrl: safeBase,
      callbackUrl,
      webhookUrl,
      message: 'Autorisation WhatsAds insuffisante pour créer une vitrine. Reconnectez votre compte WhatsAds avec les droits Vitrines.',
    };
  }

  const data: any = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    return {
      ok: false,
      needsOAuth: false,
      missingScopes: [],
      bridgeNotReady: false,
      code: 'WHATSADS_PREPARE_FAILED',
      whatsadsBaseUrl: safeBase,
      callbackUrl,
      webhookUrl,
      message: cleanText(data?.error || data?.message || `WhatsAds a retourné HTTP ${resp.status}.`, 240),
    };
  }

  const intentId = data?.intentId ? String(data.intentId) : data?.intent ? String(data.intent) : null;
  const candidatePopupUrl = cleanText(
    data?.popupUrl || data?.redirectUrl || data?.storefrontUrl || data?.url || '',
    1000,
  );
  let popupUrl: string | null = null;
  if (candidatePopupUrl && isAllowedWhatsAdsOriginUrl(candidatePopupUrl, safeBase)) {
    popupUrl = candidatePopupUrl;
  } else if (intentId) {
    popupUrl = `${safeBase}/bridge/storefront/new?intent=${encodeURIComponent(intentId)}`;
  } else if (candidatePopupUrl.startsWith('/')) {
    popupUrl = `${safeBase}${candidatePopupUrl}`;
  }

  if (!popupUrl) {
    return {
      ok: false,
      needsOAuth: false,
      missingScopes: [],
      bridgeNotReady: false,
      code: 'WHATSADS_MISSING_POPUP_URL',
      whatsadsBaseUrl: safeBase,
      callbackUrl,
      webhookUrl,
      message: 'WhatsAds n’a pas renvoyé d’URL de création de vitrine valide.',
    };
  }

  return {
    ok: true,
    needsOAuth: false,
    missingScopes: [],
    bridgeNotReady: false,
    intentId,
    popupUrl,
    whatsadsBaseUrl: safeBase,
    callbackUrl,
    webhookUrl,
  };
}

export async function syncWhatsAdsStorefronts(
  organizationId: string,
  options?: { syncRemote?: boolean },
): Promise<WhatsAdsStorefrontsApiResponse> {
  const conn = await getWhatsAdsConnectionStatus(organizationId, false);
  const safeBase = (conn.baseUrl || getWhatsAdsBaseUrl()).replace(/\/+$/, '');
  const callbackUrl = getWhatsAdsCallbackUri();
  const webhookUrl = getWhatsAdsWebhookUri(organizationId);
  const scopeCheck = hasRequiredStorefrontScopes(conn.scopes);

  const registry = await loadRegistry();
  const bucket = ensureOrgBucket(registry, organizationId);

  let bridgeNotReady = false;
  let needsOAuth = !conn.connected || !scopeCheck.ok;
  let message: string | null = null;

  const shouldSyncRemote = options?.syncRemote !== false && conn.connected;

  if (shouldSyncRemote) {
    try {
      await resolveAndValidateSafeHttpsUrl(safeBase);
      const resp = await fetchWhatsAdsWithAuth(
        organizationId,
        safeBase,
        '/api/v1/bridge/geniis/storefronts',
        {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(10_000),
        },
      );

      if (!resp) {
        needsOAuth = true;
        message = 'Reliez votre compte WhatsAds pour synchroniser vos vitrines commerciales.';
      } else if (resp.status === 404) {
        bridgeNotReady = true;
        needsOAuth = false;
        message =
          'WhatsAds non encore mis à jour : l’endpoint GET /api/v1/bridge/geniis/storefronts n’est pas encore déployé côté WhatsAds. Les liaisons locales et événements webhook restent actifs.';
      } else if (resp.status === 401 || resp.status === 403) {
        needsOAuth = true;
        message = 'Reconnectez votre compte WhatsAds pour autoriser les droits storefronts:read / storefronts:write.';
      } else if (resp.ok) {
        const body: any = await resp.json().catch(() => ({}));
        const remoteList: any[] = Array.isArray(body)
          ? body
          : Array.isArray(body?.storefronts)
            ? body.storefronts
            : Array.isArray(body?.items)
              ? body.items
              : Array.isArray(body?.data)
                ? body.data
                : [];

        for (const item of remoteList) {
          const tempId = cleanText(
            item?.id || item?.whatsadsBusinessId || item?.whatsads_business_id || item?.businessId || '',
            120,
          );
          const existing = tempId ? bucket.storefronts[tempId] : undefined;
          const normalized = normalizeStorefrontRecord(item, safeBase, existing);
          bucket.storefronts[normalized.id] = normalized;
          if (normalized.geniisBusinessId) {
            bucket.links[normalized.geniisBusinessId] = buildLinkFromSummary(
              normalized.geniisBusinessId,
              normalized,
              bucket.links[normalized.geniisBusinessId],
            );
          }
        }
        bucket.lastSyncedAt = new Date().toISOString();
        needsOAuth = false;
        await saveRegistry(registry);
      } else {
        message = `Synchronisation WhatsAds indisponible (HTTP ${resp.status}).`;
      }
    } catch (err: any) {
      message = `Impossible de contacter WhatsAds pour le moment (${err?.message || 'timeout'}).`;
    }
  } else if (!conn.connected) {
    message = 'Reliez votre compte WhatsAds (OAuth2 PKCE) pour synchroniser vos vitrines locales.';
  } else if (!scopeCheck.ok) {
    message = `Autorisations manquantes : ${scopeCheck.missing.join(', ')}. Reconnectez WhatsAds pour activer les vitrines.`;
  }

  const storefronts = Object.values(bucket.storefronts)
    .map((sf) => stripPrivateAffiliateFields(sf))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const links = Object.values(bucket.links)
    .map((lk) => stripPrivateAffiliateFields(lk))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return {
    storefronts,
    links,
    connected: conn.connected,
    needsOAuth,
    missingScopes: scopeCheck.missing,
    bridgeNotReady,
    whatsadsBaseUrl: safeBase,
    callbackUrl,
    webhookUrl,
    message,
    lastSyncedAt: bucket.lastSyncedAt,
  };
}

export async function boostWhatsAdsStorefront(input: {
  organizationId: string;
  storefrontId: string;
  storefrontName?: string;
  slug?: string;
  countryCode?: string;
  city?: string;
  targetUrl?: string;
}) {
  const conn = await getWhatsAdsConnectionStatus(input.organizationId, false);
  const safeBase = (conn.baseUrl || getWhatsAdsBaseUrl()).replace(/\/+$/, '');
  const registry = await loadRegistry();
  const bucket = ensureOrgBucket(registry, input.organizationId);
  const sf =
    bucket.storefronts[input.storefrontId] ||
    Object.values(bucket.storefronts).find(
      (item) => item.whatsadsBusinessId === input.storefrontId || item.slug === input.storefrontId,
    );

  const name = cleanText(input.storefrontName || sf?.name || 'Ma Vitrine', 120);
  const slug = normalizeStorefrontSlug(input.slug || sf?.slug || input.storefrontId);
  const countryCode = cleanText(input.countryCode || sf?.countryCode || 'BJ', 8).toUpperCase();
  const city = cleanText(input.city || sf?.city || '', 80);
  const resolvedTargetUrl =
    input.targetUrl && isSafeHttpUrl(input.targetUrl)
      ? input.targetUrl.trim()
      : sf?.publicUrl && isSafeHttpUrl(sf.publicUrl)
        ? sf.publicUrl
        : buildPublicVitrineUrl(safeBase, slug);

  const externalRef = `geniis_storefront:${cleanText(sf?.id || input.storefrontId, 120)}`;
  const title = `Promo ${name}`;

  const result = await prepareWhatsAdsCampaignAndCheckout({
    organizationId: input.organizationId,
    title,
    objective: 'storefront_traffic',
    channelType: 'whatsapp_status',
    billingModel: 'CPV',
    targetCountries: [countryCode || 'BJ'],
    targetCity: city || undefined,
    headline: `${name} — Découvrez notre vitrine`,
    bodyText: city
      ? `Commandez directement en ligne et sur WhatsApp auprès de ${name} à ${city}.`
      : `Commandez directement en ligne et sur WhatsApp auprès de ${name}.`,
    mediaUrl: sf?.coverImageUrl || sf?.logoUrl || undefined,
    targetUrl: resolvedTargetUrl,
    externalRef,
    studioSource: 'whatsads_ai_studio',
  });

  return {
    ...result,
    targetUrl: resolvedTargetUrl,
    externalRef,
    title,
  };
}

export async function findOrganizationIdForStorefrontWebhook(payload: any): Promise<string | null> {
  const sfData = payload?.storefront || payload?.business || payload || {};
  const waId = cleanText(
    sfData.whatsadsBusinessId || sfData.whatsads_business_id || sfData.businessId || sfData.business_id || '',
    120,
  );
  const geniisId = cleanText(
    sfData.geniisBusinessId || sfData.geniis_business_id || sfData.externalBusinessId || sfData.external_business_id || '',
    120,
  );
  const slug = normalizeStorefrontSlug(sfData.slug || sfData.vitrineSlug || sfData.vitrine_slug || '');

  const registry = await loadRegistry();
  for (const [orgId, bucket] of Object.entries(registry.orgs)) {
    if (geniisId && bucket.links[geniisId]) return orgId;
    if (
      Object.values(bucket.storefronts).some(
        (sf) =>
          (waId && sf.whatsadsBusinessId === waId) ||
          (geniisId && sf.geniisBusinessId === geniisId) ||
          (slug && sf.slug === slug),
      )
    ) {
      return orgId;
    }
  }
  return null;
}

export async function handleWhatsAdsStorefrontWebhookEvent(params: {
  organizationId: string;
  eventType: string;
  payload: any;
  baseUrl?: string;
}): Promise<{ updatedStorefrontId?: string }> {
  const safeBase = (params.baseUrl || getWhatsAdsBaseUrl()).replace(/\/+$/, '');
  const registry = await loadRegistry();
  const bucket = ensureOrgBucket(registry, params.organizationId);
  const eventType = params.eventType.trim().toLowerCase();
  const body = params.payload || {};

  if (eventType.startsWith('storefront.')) {
    const rawSf = body.storefront || body.business || body.data || body;
    const keyCandidates = [
      cleanText(rawSf?.id || rawSf?.whatsadsBusinessId || rawSf?.whatsads_business_id || '', 120),
      cleanText(rawSf?.businessId || rawSf?.business_id || '', 120),
    ].filter(Boolean);
    const slugCandidate = normalizeStorefrontSlug(rawSf?.slug || rawSf?.vitrineSlug || rawSf?.vitrine_slug || '');
    const existing =
      keyCandidates.map((k) => bucket.storefronts[k]).find(Boolean) ||
      Object.values(bucket.storefronts).find((sf) => slugCandidate && sf.slug === slugCandidate);

    if (eventType === 'storefront.deleted') {
      if (existing) {
        delete bucket.storefronts[existing.id];
        if (existing.geniisBusinessId) delete bucket.links[existing.geniisBusinessId];
        await saveRegistry(registry);
        return { updatedStorefrontId: existing.id };
      }
      return {};
    }

    let forcedStatus: WhatsAdsStorefrontStatus | undefined;
    if (eventType === 'storefront.published') forcedStatus = 'published';
    if (eventType === 'storefront.paused') forcedStatus = 'paused';
    if (eventType === 'storefront.draft') forcedStatus = 'draft';

    const normalized = normalizeStorefrontRecord(
      forcedStatus ? { ...rawSf, status: forcedStatus } : rawSf,
      safeBase,
      existing,
    );
    bucket.storefronts[normalized.id] = normalized;
    const linkBusinessId = normalized.geniisBusinessId || params.organizationId;
    bucket.links[linkBusinessId] = buildLinkFromSummary(
      linkBusinessId,
      normalized,
      bucket.links[linkBusinessId],
    );
    await saveRegistry(registry);
    return { updatedStorefrontId: normalized.id };
  }

  if (eventType.startsWith('local_order.')) {
    const rawOrder = body.order || body.localOrder || body.data || body;
    const waBizId = cleanText(
      body.whatsadsBusinessId ||
        body.businessId ||
        body.storefrontId ||
        rawOrder?.whatsadsBusinessId ||
        rawOrder?.businessId ||
        rawOrder?.storefrontId ||
        '',
      120,
    );
    const slugCandidate = normalizeStorefrontSlug(
      body.slug || body.vitrineSlug || rawOrder?.slug || rawOrder?.vitrineSlug || '',
    );

    const existing =
      (waBizId && bucket.storefronts[waBizId]) ||
      Object.values(bucket.storefronts).find(
        (sf) =>
          (waBizId && (sf.whatsadsBusinessId === waBizId || sf.id === waBizId)) ||
          (slugCandidate && sf.slug === slugCandidate),
      );

    if (!existing) {
      return {};
    }

    const order = normalizeRemoteOrder(rawOrder);
    if (eventType === 'local_order.confirmed' && order.status === 'pending') {
      order.status = 'confirmed';
    }
    if (eventType === 'local_order.cancelled') {
      order.status = 'cancelled';
    }

    const prevMatch = existing.recentOrders.find((o) => o.id === order.id || o.orderCode === order.orderCode);
    const wasConfirmed =
      prevMatch && (prevMatch.status === 'confirmed' || prevMatch.status === 'paid' || prevMatch.status === 'completed');
    const isNowConfirmed =
      eventType === 'local_order.confirmed' ||
      order.status === 'confirmed' ||
      order.status === 'paid' ||
      order.status === 'completed';

    const nextOrders = [
      order,
      ...existing.recentOrders.filter((o) => o.id !== order.id && o.orderCode !== order.orderCode),
    ].slice(0, MAX_ORDERS_PER_STOREFRONT);

    let nextConfirmedCount = existing.confirmedOrdersCount;
    let nextRevenueMinor = existing.revenueMinor;

    if (isNowConfirmed && !wasConfirmed) {
      nextConfirmedCount += 1;
      nextRevenueMinor += order.amountMinor;
    } else if (wasConfirmed && eventType === 'local_order.cancelled') {
      nextConfirmedCount = Math.max(0, nextConfirmedCount - 1);
      nextRevenueMinor = Math.max(0, nextRevenueMinor - (prevMatch?.amountMinor || order.amountMinor));
    }

    const updated: WhatsAdsStorefrontSummary = stripPrivateAffiliateFields({
      ...existing,
      recentOrders: nextOrders,
      confirmedOrdersCount: nextConfirmedCount,
      revenueMinor: nextRevenueMinor,
      updatedAt: new Date().toISOString(),
    });

    bucket.storefronts[updated.id] = updated;
    await saveRegistry(registry);
    return { updatedStorefrontId: updated.id };
  }

  return {};
}
