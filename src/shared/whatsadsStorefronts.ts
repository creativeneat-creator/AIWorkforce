export type WhatsAdsStorefrontStatus = 'published' | 'draft' | 'paused';

export const WHATSADS_STOREFRONT_REQUIRED_SCOPES = [
  'wallet:read',
  'campaigns:read',
  'campaigns:write',
  'analytics:read',
  'storefronts:read',
  'storefronts:write',
] as const;

export const WHATSADS_FULL_BRIDGE_SCOPES = [
  'wallet:read',
  'ai_studio:use',
  'campaigns:write',
  'campaigns:read',
  'analytics:read',
  'storefronts:read',
  'storefronts:write',
] as const;

export interface WhatsAdsLocalOrderSummary {
  id: string;
  orderCode: string; // Formatted [WA-XXXX]
  status: string;
  amountMinor: number;
  currency: string;
  itemCount?: number;
  customerLabel?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface WhatsAdsStorefrontLink {
  geniisBusinessId: string;
  whatsadsBusinessId: string;
  vitrineSlug: string;
  vitrineUrl: string;
  status: WhatsAdsStorefrontStatus;
  businessName?: string | null;
  category?: string | null;
  city?: string | null;
  countryCode?: string | null;
  linkedAt: string;
  updatedAt: string;
}

export interface WhatsAdsStorefrontSummary {
  id: string;
  geniisBusinessId?: string | null;
  whatsadsBusinessId: string;
  name: string;
  category: string;
  city: string;
  countryCode: string;
  status: WhatsAdsStorefrontStatus;
  slug: string;
  publicUrl: string;
  manageUrl?: string | null;
  productCount: number;
  whatsappClicks: number;
  confirmedOrdersCount: number;
  recentOrders: WhatsAdsLocalOrderSummary[];
  revenueMinor: number;
  currency: string;
  logoUrl?: string | null;
  coverImageUrl?: string | null;
  tagline?: string | null;
  updatedAt: string;
}

export interface WhatsAdsStorefrontPreparePayload {
  organizationId: string;
  geniisBusinessId: string;
  businessName: string;
  category?: string;
  tagline?: string;
  description?: string;
  countryCode?: string;
  city?: string;
  addressText?: string;
  whatsappPhone?: string;
  callPhone?: string;
  logoUrl?: string;
  coverImageUrl?: string;
  currency?: string;
  returnUrl?: string;
}

export interface WhatsAdsStorefrontsApiResponse {
  storefronts: WhatsAdsStorefrontSummary[];
  links: WhatsAdsStorefrontLink[];
  connected: boolean;
  needsOAuth: boolean;
  missingScopes: string[];
  bridgeNotReady: boolean;
  whatsadsBaseUrl: string;
  callbackUrl: string;
  webhookUrl: string;
  message?: string | null;
  lastSyncedAt?: string | null;
}

const PRIVATE_AFFILIATE_KEY_PATTERN =
  /affiliate|affiliat|commission_?rate|taux_?commission|partner_?share|payout_?rate|rev_?share|margin_?rate/i;

/**
 * Recursively strips private affiliate/commission fields before exposing any
 * storefront or order payload to Geniis UI clients.
 */
export function stripPrivateAffiliateFields<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripPrivateAffiliateFields(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (PRIVATE_AFFILIATE_KEY_PATTERN.test(k)) continue;
      out[k] = stripPrivateAffiliateFields(v);
    }
    return out as T;
  }
  return value;
}

export function hasRequiredStorefrontScopes(scopes: string[] | undefined | null): {
  ok: boolean;
  missing: string[];
} {
  const granted = new Set((scopes || []).map((s) => String(s || '').trim()).filter(Boolean));
  const missing = WHATSADS_STOREFRONT_REQUIRED_SCOPES.filter((scope) => !granted.has(scope));
  return { ok: missing.length === 0, missing: [...missing] };
}

export function normalizeStorefrontStatus(raw: unknown): WhatsAdsStorefrontStatus {
  const val = String(raw || '')
    .trim()
    .toLowerCase();
  if (val === 'published' || val === 'active' || val === 'live' || val === 'publiée') {
    return 'published';
  }
  if (val === 'paused' || val === 'disabled' || val === 'suspended' || val === 'en_pause') {
    return 'paused';
  }
  return 'draft';
}

export function formatWaOrderCode(raw: unknown, fallbackId?: string): string {
  const text = String(raw || fallbackId || '')
    .trim()
    .toUpperCase()
    .replace(/^\[|\]$/g, '');
  if (!text) return '[WA-0000]';
  if (/^WA-[A-Z0-9-]+$/.test(text)) return `[${text}]`;
  const compact = text.replace(/[^A-Z0-9]/g, '').slice(-6) || '0000';
  return `[WA-${compact}]`;
}

export function normalizeStorefrontSlug(raw: unknown): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

export function buildPublicVitrineUrl(baseUrl: string, slug: string): string {
  const cleanBase = String(baseUrl || '')
    .trim()
    .replace(/\/+$/, '');
  const cleanSlug = normalizeStorefrontSlug(slug);
  if (!cleanBase || !cleanSlug) return cleanBase;
  return `${cleanBase}/vitrine/${encodeURIComponent(cleanSlug)}`;
}

export function isSafeHttpUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isAllowedWhatsAdsOriginUrl(rawUrl: string, whatsadsBaseUrl: string): boolean {
  try {
    const target = new URL(rawUrl.trim());
    const base = new URL(whatsadsBaseUrl.trim());
    if (target.protocol !== 'https:' && target.protocol !== 'http:') return false;
    return target.origin === base.origin;
  } catch {
    return false;
  }
}
