import crypto from 'node:crypto';
import type { CmsConnection } from '../../src/shared/types.ts';
import {
  isEligibleSeoWebsiteProvider,
  isLikelyPublicWebsiteUrl,
  type GenuisSeoBridgePublicStatus,
  type GenuisSeoDeepLinks,
  type GenuisSeoLaunchResponse,
  type GenuisSeoLaunchTarget,
  type GenuisSeoSiteLinkRecord,
  type GenuisSeoSiteWithCmsSummary,
  type GenuisSeoTrackingSnippetPayload,
  type GenuisSeoTrackingStatus,
  type GenuisSeoWebhookEventPayload,
  type UserNotificationCategory,
  type UserNotificationCtaAction,
  type UserNotificationRecord,
  type UserNotificationSeverity,
} from '../../src/shared/genuisSeoBridgeTypes.ts';
import { assertSafeExternalHttpsUrl } from './cmsAndRuntime.ts';
import { getSupabaseAdmin, isMissingSchemaTableError } from './supabase.ts';

interface OutboxRecord {
  id: string;
  organizationId: string;
  cmsConnectionId: string;
  eventType: 'sync_upsert' | 'sync_disconnect';
  idempotencyKey: string;
  payloadJson: Record<string, any>;
  status: 'pending' | 'failed_retry' | 'delivered' | 'dead';
  attempts: number;
  maxAttempts: number;
  nextRetryAt: string;
  lastError: string | null;
  deliveredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const memLinks = new Map<string, GenuisSeoSiteLinkRecord>();
const memOutbox = new Map<string, OutboxRecord>();
const memNotifications = new Map<string, UserNotificationRecord>();
const seenWebhookNonces = new Map<string, number>();

const RETRY_DELAYS_MS = [
  60_000,          // 1 min
  5 * 60_000,      // 5 min
  15 * 60_000,     // 15 min
  60 * 60_000,     // 1 h
  6 * 60 * 60_000, // 6 h
];

let outboxTimer: ReturnType<typeof setInterval> | null = null;
let outboxTickRunning = false;

export function isGenuisSeoBridgeEnabled(): boolean {
  const raw = String(process.env.GENUIS_SEO_BRIDGE_ENABLED || '').trim().toLowerCase();
  return raw === 'true' || raw === '1' || raw === 'yes';
}

function getGenuisSeoBaseUrl(): string | null {
  const raw = String(process.env.GENUIS_SEO_BASE_URL || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (process.env.NODE_ENV === 'production' && parsed.protocol !== 'https:') return null;
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function getBridgeKeyId(): string {
  return String(process.env.GENUIS_SEO_BRIDGE_KEY_ID || 'geniis-v1').trim();
}

function getBridgeSecret(): string {
  return String(process.env.GENUIS_SEO_BRIDGE_SECRET || '').trim();
}

function getWebhookSecret(): string {
  return String(process.env.GENUIS_SEO_WEBHOOK_SECRET || '').trim();
}

export function isGenuisSeoRemoteConfigured(): boolean {
  return Boolean(getGenuisSeoBaseUrl() && getBridgeSecret());
}

export function getGenuisSeoBridgeStatus(): GenuisSeoBridgePublicStatus {
  const enabled = isGenuisSeoBridgeEnabled();
  const configured = isGenuisSeoRemoteConfigured();
  const webhookReady = Boolean(getWebhookSecret());
  const mode = !enabled ? 'disabled' : configured ? 'connected' : 'standby';
  return { enabled, configured, webhookReady, mode };
}

function assertSafeRemoteUrl(rawUrl: string): string {
  const parsed = assertSafeExternalHttpsUrl(rawUrl);
  return parsed.toString();
}

function validateLaunchUrlAgainstBase(candidateUrl: string): string | null {
  const baseUrl = getGenuisSeoBaseUrl();
  if (!baseUrl) return null;
  try {
    const expectedOrigin = new URL(baseUrl).origin;
    const parsed = new URL(candidateUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.origin !== expectedOrigin) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function buildSignedBridgeHeaders(rawBody: string): Record<string, string> {
  const secret = getBridgeSecret();
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomUUID();
  const signingInput = `${timestamp}.${nonce}.${rawBody}`;
  const signature = crypto.createHmac('sha256', secret).update(signingInput, 'utf8').digest('hex');

  return {
    'Content-Type': 'application/json',
    'X-Genuis-Bridge-Version': '1',
    'X-Genuis-Key-Id': getBridgeKeyId(),
    'X-Genuis-Timestamp': timestamp,
    'X-Genuis-Nonce': nonce,
    'X-Genuis-Signature': `sha256=${signature}`,
  };
}

function pruneSeenNonces() {
  const now = Date.now();
  if (seenWebhookNonces.size < 2000) return;
  for (const [key, expiresAt] of seenWebhookNonces.entries()) {
    if (expiresAt <= now) seenWebhookNonces.delete(key);
  }
}

export function verifyInboundGenuisSeoWebhook(params: {
  rawBody: string | Buffer;
  timestampHeader?: string;
  nonceHeader?: string;
  signatureHeader?: string;
}): { ok: true } | { ok: false; reason: string; statusCode: number } {
  const secret = getWebhookSecret();
  if (!secret) {
    return {
      ok: false,
      reason: 'Récepteur webhook Genuis SEO non configuré sur ce serveur.',
      statusCode: 503,
    };
  }

  const timestamp = String(params.timestampHeader || '').trim();
  const nonce = String(params.nonceHeader || '').trim();
  const sigHeader = String(params.signatureHeader || '').trim();

  if (!timestamp || !nonce || !sigHeader) {
    return { ok: false, reason: 'En-têtes de signature incomplets.', statusCode: 401 };
  }

  const tsNum = Number(timestamp);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(tsNum) || Math.abs(nowSec - tsNum) > 300) {
    return { ok: false, reason: 'Horodatage expiré ou invalide.', statusCode: 401 };
  }

  if (nonce.length < 8 || nonce.length > 128) {
    return { ok: false, reason: 'Identifiant unique invalide.', statusCode: 401 };
  }

  const nonceExpires = seenWebhookNonces.get(nonce);
  if (nonceExpires && nonceExpires > Date.now()) {
    return { ok: false, reason: 'Requête déjà traitée (rejeu détecté).', statusCode: 409 };
  }

  const rawText = Buffer.isBuffer(params.rawBody) ? params.rawBody.toString('utf8') : String(params.rawBody || '');
  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${nonce}.${rawText}`, 'utf8')
    .digest('hex');

  const providedHex = sigHeader.startsWith('sha256=') ? sigHeader.slice(7).trim() : sigHeader;
  if (!/^[a-f0-9]{64}$/i.test(providedHex)) {
    return { ok: false, reason: 'Format de signature invalide.', statusCode: 401 };
  }

  const a = Buffer.from(expectedHex, 'hex');
  const b = Buffer.from(providedHex, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, reason: 'Signature invalide.', statusCode: 401 };
  }

  pruneSeenNonces();
  seenWebhookNonces.set(nonce, Date.now() + 10 * 60_000);
  return { ok: true };
}

function mapLinkRow(row: any): GenuisSeoSiteLinkRecord {
  return {
    id: row.id,
    organizationId: row.organization_id,
    cmsConnectionId: row.cms_connection_id,
    genuisSeoSiteId: row.genuis_seo_site_id || null,
    siteUrl: row.site_url,
    provider: row.provider,
    label: row.label || '',
    trackingKey: row.tracking_key || null,
    trackingStatus: (row.tracking_status || 'pending_verification') as GenuisSeoTrackingStatus,
    trackingSnippetInstalled: Boolean(row.tracking_snippet_installed),
    globalScore: row.global_score === null || row.global_score === undefined ? null : Number(row.global_score),
    techScore: row.tech_score === null || row.tech_score === undefined ? null : Number(row.tech_score),
    speedScore: row.speed_score === null || row.speed_score === undefined ? null : Number(row.speed_score),
    indexabilityScore:
      row.indexability_score === null || row.indexability_score === undefined
        ? null
        : Number(row.indexability_score),
    geoAiScore: row.geo_ai_score === null || row.geo_ai_score === undefined ? null : Number(row.geo_ai_score),
    lastLcpMs: row.last_lcp_ms === null || row.last_lcp_ms === undefined ? null : Number(row.last_lcp_ms),
    lastInpMs: row.last_inp_ms === null || row.last_inp_ms === undefined ? null : Number(row.last_inp_ms),
    lastClsScore: row.last_cls_score === null || row.last_cls_score === undefined ? null : Number(row.last_cls_score),
    lastTtfbMs: row.last_ttfb_ms === null || row.last_ttfb_ms === undefined ? null : Number(row.last_ttfb_ms),
    visits7d: row.visits_7d === null || row.visits_7d === undefined ? null : Number(row.visits_7d),
    visitsDeltaPct:
      row.visits_delta_pct === null || row.visits_delta_pct === undefined ? null : Number(row.visits_delta_pct),
    openCriticalIssues: Number(row.open_critical_issues || 0),
    syncStatus: row.sync_status || 'pending',
    lastSyncedAt: row.last_synced_at || null,
    lastAuditAt: row.last_audit_at || null,
    lastError: row.last_error || null,
    deepLinks: (row.deep_links_json || {}) as GenuisSeoDeepLinks,
    updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
  };
}

function mapNotificationRow(row: any): UserNotificationRecord {
  return {
    id: row.id,
    organizationId: row.organization_id,
    userId: row.user_id || null,
    category: (row.category || 'seo') as UserNotificationCategory,
    severity: (row.severity || 'info') as UserNotificationSeverity,
    title: row.title,
    body: row.body,
    ctaLabel: row.cta_label || null,
    ctaAction: (row.cta_action_json || null) as UserNotificationCtaAction | null,
    readAt: row.read_at || null,
    dismissedAt: row.dismissed_at || null,
    createdAt: row.created_at || new Date().toISOString(),
  };
}

function buildProviderTrackingGuide(provider: string): { cmsLabel: string; steps: string[] } {
  const p = provider.toLowerCase();
  if (p === 'wordpress' || p === 'woocommerce') {
    return {
      cmsLabel: p === 'woocommerce' ? 'WooCommerce / WordPress' : 'WordPress',
      steps: [
        'Dans votre tableau de bord WordPress, ouvrez « Extensions » ou « Apparence → Éditeur de thème » (ou WPCode / Insert Headers and Footers).',
        'Collez le code de suivi juste avant la balise </head> de votre site.',
        'Enregistrez et videz votre cache : dès le premier visiteur, votre suivi passera automatiquement en direct.',
      ],
    };
  }
  if (p === 'shopify') {
    return {
      cmsLabel: 'Shopify',
      steps: [
        'Dans Shopify, ouvrez « Boutique en ligne → Thèmes → Modifier le code ».',
        'Ouvrez le fichier layout/theme.liquid et collez le code de suivi avant la balise </head>.',
        'Enregistrez : vos visites et performances s’activeront automatiquement.',
      ],
    };
  }
  if (p === 'webflow') {
    return {
      cmsLabel: 'Webflow',
      steps: [
        'Ouvrez les paramètres du projet dans Webflow, puis l’onglet « Custom Code ».',
        'Collez le code de suivi dans la zone « Head Code ».',
        'Publiez votre site pour lancer la collecte en temps réel.',
      ],
    };
  }
  if (p === 'prestashop') {
    return {
      cmsLabel: 'PrestaShop',
      steps: [
        'Ajoutez le code de suivi dans le header de votre thème (ou via votre module de balises personnalisé).',
        'Videz le cache Smarty puis rechargez votre boutique.',
        'La détection se fera automatiquement dès le premier chargement.',
      ],
    };
  }
  if (p === 'ghost') {
    return {
      cmsLabel: 'Ghost',
      steps: [
        'Dans Ghost Admin, rendez-vous dans « Settings → Code Injection ».',
        'Collez le code de suivi dans le bloc « Site Header » et cliquez sur « Save ».',
        'Votre suivi démarre immédiatement sur toutes vos pages.',
      ],
    };
  }
  return {
    cmsLabel: 'Site web / Application',
    steps: [
      'Copiez le code de suivi ci-dessus et placez-le dans la section <head> de toutes vos pages publiques.',
      'Déployez la modification puis ouvrez une page de votre site.',
      'Genuis SEO détectera automatiquement le signal et passera le suivi en « Actif ».',
    ],
  };
}

async function upsertLinkRecord(patch: {
  organizationId: string;
  cmsConnectionId: string;
  siteUrl: string;
  provider: string;
  label: string;
  genuisSeoSiteId?: string | null;
  trackingKey?: string | null;
  trackingStatus?: GenuisSeoTrackingStatus;
  trackingSnippetInstalled?: boolean;
  globalScore?: number | null;
  techScore?: number | null;
  speedScore?: number | null;
  indexabilityScore?: number | null;
  geoAiScore?: number | null;
  lastLcpMs?: number | null;
  lastInpMs?: number | null;
  lastClsScore?: number | null;
  lastTtfbMs?: number | null;
  visits7d?: number | null;
  visitsDeltaPct?: number | null;
  openCriticalIssues?: number;
  syncStatus?: GenuisSeoSiteLinkRecord['syncStatus'];
  lastSyncedAt?: string | null;
  lastAuditAt?: string | null;
  lastError?: string | null;
  deepLinks?: GenuisSeoDeepLinks;
}): Promise<GenuisSeoSiteLinkRecord> {
  const now = new Date().toISOString();
  const existing = memLinks.get(patch.cmsConnectionId);
  const merged: GenuisSeoSiteLinkRecord = {
    id: existing?.id || crypto.randomUUID(),
    organizationId: patch.organizationId,
    cmsConnectionId: patch.cmsConnectionId,
    genuisSeoSiteId: patch.genuisSeoSiteId !== undefined ? patch.genuisSeoSiteId : existing?.genuisSeoSiteId || null,
    siteUrl: patch.siteUrl || existing?.siteUrl || '',
    provider: patch.provider || existing?.provider || 'custom_rest',
    label: patch.label || existing?.label || '',
    trackingKey: patch.trackingKey !== undefined ? patch.trackingKey : existing?.trackingKey || null,
    trackingStatus: patch.trackingStatus || existing?.trackingStatus || 'pending_verification',
    trackingSnippetInstalled:
      patch.trackingSnippetInstalled !== undefined
        ? patch.trackingSnippetInstalled
        : existing?.trackingSnippetInstalled || false,
    globalScore: patch.globalScore !== undefined ? patch.globalScore : existing?.globalScore ?? null,
    techScore: patch.techScore !== undefined ? patch.techScore : existing?.techScore ?? null,
    speedScore: patch.speedScore !== undefined ? patch.speedScore : existing?.speedScore ?? null,
    indexabilityScore:
      patch.indexabilityScore !== undefined ? patch.indexabilityScore : existing?.indexabilityScore ?? null,
    geoAiScore: patch.geoAiScore !== undefined ? patch.geoAiScore : existing?.geoAiScore ?? null,
    lastLcpMs: patch.lastLcpMs !== undefined ? patch.lastLcpMs : existing?.lastLcpMs ?? null,
    lastInpMs: patch.lastInpMs !== undefined ? patch.lastInpMs : existing?.lastInpMs ?? null,
    lastClsScore: patch.lastClsScore !== undefined ? patch.lastClsScore : existing?.lastClsScore ?? null,
    lastTtfbMs: patch.lastTtfbMs !== undefined ? patch.lastTtfbMs : existing?.lastTtfbMs ?? null,
    visits7d: patch.visits7d !== undefined ? patch.visits7d : existing?.visits7d ?? null,
    visitsDeltaPct:
      patch.visitsDeltaPct !== undefined ? patch.visitsDeltaPct : existing?.visitsDeltaPct ?? null,
    openCriticalIssues:
      patch.openCriticalIssues !== undefined ? patch.openCriticalIssues : existing?.openCriticalIssues || 0,
    syncStatus: patch.syncStatus || existing?.syncStatus || 'pending',
    lastSyncedAt: patch.lastSyncedAt !== undefined ? patch.lastSyncedAt : existing?.lastSyncedAt || null,
    lastAuditAt: patch.lastAuditAt !== undefined ? patch.lastAuditAt : existing?.lastAuditAt || null,
    lastError: patch.lastError !== undefined ? patch.lastError : existing?.lastError || null,
    deepLinks: patch.deepLinks !== undefined ? patch.deepLinks : existing?.deepLinks || {},
    updatedAt: now,
  };
  memLinks.set(patch.cmsConnectionId, merged);

  const admin = getSupabaseAdmin();
  if (!admin) return merged;

  const dbRow: Record<string, any> = {
    organization_id: merged.organizationId,
    cms_connection_id: merged.cmsConnectionId,
    genuis_seo_site_id: merged.genuisSeoSiteId,
    site_url: merged.siteUrl,
    provider: merged.provider,
    label: merged.label,
    tracking_key: merged.trackingKey,
    tracking_status: merged.trackingStatus,
    tracking_snippet_installed: merged.trackingSnippetInstalled,
    global_score: merged.globalScore,
    tech_score: merged.techScore,
    speed_score: merged.speedScore,
    indexability_score: merged.indexabilityScore,
    geo_ai_score: merged.geoAiScore,
    last_lcp_ms: merged.lastLcpMs,
    last_inp_ms: merged.lastInpMs,
    last_cls_score: merged.lastClsScore,
    last_ttfb_ms: merged.lastTtfbMs,
    visits_7d: merged.visits7d,
    visits_delta_pct: merged.visitsDeltaPct,
    open_critical_issues: merged.openCriticalIssues,
    sync_status: merged.syncStatus,
    last_synced_at: merged.lastSyncedAt,
    last_audit_at: merged.lastAuditAt,
    last_error: merged.lastError,
    deep_links_json: merged.deepLinks,
    updated_at: now,
  };

  const { data, error } = await admin
    .from('genuis_seo_site_links')
    .upsert(dbRow, { onConflict: 'cms_connection_id' })
    .select('*')
    .maybeSingle();

  if (error) {
    if (!isMissingSchemaTableError(error)) {
      console.warn('[GenuisSeoBridge] Erreur upsert genuis_seo_site_links:', error.message);
    }
    return merged;
  }
  if (data) {
    const mapped = mapLinkRow(data);
    memLinks.set(mapped.cmsConnectionId, mapped);
    return mapped;
  }
  return merged;
}

export async function listSiteLinksForOrg(organizationId: string): Promise<GenuisSeoSiteLinkRecord[]> {
  const admin = getSupabaseAdmin();
  if (admin) {
    const { data, error } = await admin
      .from('genuis_seo_site_links')
      .select('*')
      .eq('organization_id', organizationId)
      .order('updated_at', { ascending: false });

    if (!error && data) {
      const mapped = data.map(mapLinkRow);
      for (const item of mapped) memLinks.set(item.cmsConnectionId, item);
      return mapped;
    }
  }
  return Array.from(memLinks.values()).filter((l) => l.organizationId === organizationId);
}

export async function getSiteLink(
  organizationId: string,
  cmsConnectionId: string,
): Promise<GenuisSeoSiteLinkRecord | null> {
  const admin = getSupabaseAdmin();
  if (admin) {
    const { data, error } = await admin
      .from('genuis_seo_site_links')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('cms_connection_id', cmsConnectionId)
      .maybeSingle();
    if (!error && data) {
      const mapped = mapLinkRow(data);
      memLinks.set(mapped.cmsConnectionId, mapped);
      return mapped;
    }
  }
  const hit = memLinks.get(cmsConnectionId);
  return hit && hit.organizationId === organizationId ? hit : null;
}

export async function createUserNotification(input: {
  organizationId: string;
  userId?: string | null;
  category?: UserNotificationCategory;
  severity?: UserNotificationSeverity;
  title: string;
  body: string;
  ctaLabel?: string | null;
  ctaAction?: UserNotificationCtaAction | null;
  dedupKey?: string | null;
}): Promise<UserNotificationRecord | null> {
  const cleanTitle = String(input.title || '').trim().slice(0, 180);
  const cleanBody = String(input.body || '').trim().slice(0, 800);
  if (!cleanTitle || !cleanBody) return null;

  if (input.dedupKey) {
    for (const existing of memNotifications.values()) {
      if (
        existing.organizationId === input.organizationId &&
        existing.createdAt &&
        existing.title === cleanTitle &&
        existing.body === cleanBody
      ) {
        return existing;
      }
    }
  }

  const record: UserNotificationRecord = {
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    userId: input.userId || null,
    category: input.category || 'seo',
    severity: input.severity || 'info',
    title: cleanTitle,
    body: cleanBody,
    ctaLabel: input.ctaLabel || null,
    ctaAction: input.ctaAction || null,
    readAt: null,
    dismissedAt: null,
    createdAt: new Date().toISOString(),
  };

  const admin = getSupabaseAdmin();
  if (admin) {
    const payload = {
      organization_id: record.organizationId,
      user_id: record.userId,
      category: record.category,
      severity: record.severity,
      title: record.title,
      body: record.body,
      cta_label: record.ctaLabel,
      cta_action_json: record.ctaAction || null,
      dedup_key: input.dedupKey || null,
    };
    const { data, error } = await admin
      .from('user_notifications')
      .insert(payload)
      .select('*')
      .maybeSingle();

    if (!error && data) {
      const mapped = mapNotificationRow(data);
      memNotifications.set(mapped.id, mapped);
      return mapped;
    }
    if (error?.code === '23505') {
      // Déjà créé via dedup_key
      return null;
    }
    if (error && !isMissingSchemaTableError(error)) {
      console.warn('[GenuisSeoBridge] Erreur insert user_notifications:', error.message);
    }
  }

  memNotifications.set(record.id, record);
  if (memNotifications.size > 400) {
    const oldestKey = memNotifications.keys().next().value;
    if (oldestKey) memNotifications.delete(oldestKey);
  }
  return record;
}

export async function listUserNotifications(
  organizationId: string,
  limit = 25,
): Promise<{ notifications: UserNotificationRecord[]; unreadCount: number }> {
  const safeLimit = Math.max(1, Math.min(100, limit));
  const admin = getSupabaseAdmin();
  if (admin) {
    const { data, error } = await admin
      .from('user_notifications')
      .select('*')
      .eq('organization_id', organizationId)
      .is('dismissed_at', null)
      .order('created_at', { ascending: false })
      .limit(safeLimit);

    if (!error && data) {
      const items = data.map(mapNotificationRow);
      for (const item of items) memNotifications.set(item.id, item);
      const unreadCount = items.filter((n) => !n.readAt).length;
      return { notifications: items, unreadCount };
    }
  }

  const items = Array.from(memNotifications.values())
    .filter((n) => n.organizationId === organizationId && !n.dismissedAt)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, safeLimit);
  return {
    notifications: items,
    unreadCount: items.filter((n) => !n.readAt).length,
  };
}

export async function markNotificationRead(organizationId: string, notificationId: string): Promise<void> {
  const now = new Date().toISOString();
  const mem = memNotifications.get(notificationId);
  if (mem && mem.organizationId === organizationId) {
    mem.readAt = mem.readAt || now;
  }
  const admin = getSupabaseAdmin();
  if (!admin) return;
  await admin
    .from('user_notifications')
    .update({ read_at: now })
    .eq('organization_id', organizationId)
    .eq('id', notificationId)
    .then(() => undefined, () => undefined);
}

export async function markAllNotificationsRead(organizationId: string): Promise<void> {
  const now = new Date().toISOString();
  for (const n of memNotifications.values()) {
    if (n.organizationId === organizationId && !n.readAt) n.readAt = now;
  }
  const admin = getSupabaseAdmin();
  if (!admin) return;
  await admin
    .from('user_notifications')
    .update({ read_at: now })
    .eq('organization_id', organizationId)
    .is('read_at', null)
    .then(() => undefined, () => undefined);
}

export async function dismissNotification(organizationId: string, notificationId: string): Promise<void> {
  const now = new Date().toISOString();
  const mem = memNotifications.get(notificationId);
  if (mem && mem.organizationId === organizationId) {
    mem.dismissedAt = now;
  }
  const admin = getSupabaseAdmin();
  if (!admin) return;
  await admin
    .from('user_notifications')
    .update({ dismissed_at: now })
    .eq('organization_id', organizationId)
    .eq('id', notificationId)
    .then(() => undefined, () => undefined);
}

async function callGenuisSeoBridgeApi<T = any>(
  method: 'GET' | 'POST',
  apiPath: string,
  bodyObj?: Record<string, any>,
): Promise<T> {
  const baseUrl = getGenuisSeoBaseUrl();
  if (!baseUrl || !getBridgeSecret()) {
    throw new Error('Pont Genuis SEO en attente de configuration serveur.');
  }
  const targetUrl = `${baseUrl}${apiPath.startsWith('/') ? apiPath : `/${apiPath}`}`;
  const rawBody = method === 'POST' ? JSON.stringify(bodyObj || {}) : '';
  const headers = buildSignedBridgeHeaders(rawBody);

  const response = await fetch(targetUrl, {
    method,
    headers,
    body: method === 'POST' ? rawBody : undefined,
    signal: AbortSignal.timeout(10_000),
  });

  const text = await response.text();
  let parsed: any = null;
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { raw: text.slice(0, 200) };
  }

  if (!response.ok) {
    throw new Error(parsed?.error || `Genuis SEO HTTP ${response.status}`);
  }
  return parsed as T;
}

async function enqueueOutboxEvent(input: {
  organizationId: string;
  cmsConnectionId: string;
  eventType: 'sync_upsert' | 'sync_disconnect';
  idempotencyKey: string;
  payloadJson: Record<string, any>;
}): Promise<OutboxRecord> {
  const now = new Date().toISOString();
  const record: OutboxRecord = {
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    cmsConnectionId: input.cmsConnectionId,
    eventType: input.eventType,
    idempotencyKey: input.idempotencyKey,
    payloadJson: input.payloadJson,
    status: 'pending',
    attempts: 0,
    maxAttempts: 8,
    nextRetryAt: now,
    lastError: null,
    deliveredAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const admin = getSupabaseAdmin();
  if (admin) {
    const { data, error } = await admin
      .from('genuis_seo_outbox')
      .upsert(
        {
          organization_id: record.organizationId,
          cms_connection_id: record.cmsConnectionId,
          event_type: record.eventType,
          idempotency_key: record.idempotencyKey,
          payload_json: record.payloadJson,
          status: record.status,
          attempts: 0,
          max_attempts: record.maxAttempts,
          next_retry_at: now,
          updated_at: now,
        },
        { onConflict: 'idempotency_key' },
      )
      .select('*')
      .maybeSingle();

    if (!error && data) {
      const mapped: OutboxRecord = {
        id: data.id,
        organizationId: data.organization_id,
        cmsConnectionId: data.cms_connection_id,
        eventType: data.event_type,
        idempotencyKey: data.idempotency_key,
        payloadJson: data.payload_json || {},
        status: data.status,
        attempts: Number(data.attempts || 0),
        maxAttempts: Number(data.max_attempts || 8),
        nextRetryAt: data.next_retry_at,
        lastError: data.last_error || null,
        deliveredAt: data.delivered_at || null,
        createdAt: data.created_at,
        updatedAt: data.updated_at,
      };
      memOutbox.set(mapped.id, mapped);
      return mapped;
    }
  }

  memOutbox.set(record.id, record);
  return record;
}

async function markOutboxResult(
  item: OutboxRecord,
  ok: boolean,
  errorMessage?: string | null,
): Promise<void> {
  const now = new Date();
  const nextAttempts = item.attempts + 1;
  const isDead = !ok && nextAttempts >= item.maxAttempts;
  const delayMs = RETRY_DELAYS_MS[Math.min(nextAttempts - 1, RETRY_DELAYS_MS.length - 1)];
  const nextRetryIso = new Date(now.getTime() + delayMs).toISOString();

  item.attempts = nextAttempts;
  item.status = ok ? 'delivered' : isDead ? 'dead' : 'failed_retry';
  item.lastError = ok ? null : String(errorMessage || 'Erreur réseau').slice(0, 400);
  item.deliveredAt = ok ? now.toISOString() : null;
  item.nextRetryAt = ok ? item.nextRetryAt : nextRetryIso;
  item.updatedAt = now.toISOString();
  memOutbox.set(item.id, item);

  const admin = getSupabaseAdmin();
  if (!admin) return;
  await admin
    .from('genuis_seo_outbox')
    .update({
      status: item.status,
      attempts: item.attempts,
      last_error: item.lastError,
      delivered_at: item.deliveredAt,
      next_retry_at: item.nextRetryAt,
      updated_at: item.updatedAt,
    })
    .eq('id', item.id)
    .then(() => undefined, () => undefined);
}

async function deliverOutboxItem(item: OutboxRecord): Promise<boolean> {
  if (!isGenuisSeoBridgeEnabled() || !isGenuisSeoRemoteConfigured()) {
    return false;
  }
  try {
    const res = await callGenuisSeoBridgeApi<any>('POST', '/api/bridge/v1/sync-site', item.payloadJson);

    if (item.eventType === 'sync_upsert') {
      await upsertLinkRecord({
        organizationId: item.organizationId,
        cmsConnectionId: item.cmsConnectionId,
        siteUrl: item.payloadJson?.site?.siteUrl || '',
        provider: item.payloadJson?.site?.provider || 'custom_rest',
        label: item.payloadJson?.site?.label || '',
        genuisSeoSiteId: res?.genuisSeoSiteId || null,
        trackingKey: res?.trackingKey || null,
        trackingStatus: (res?.trackingStatus || 'pending_verification') as GenuisSeoTrackingStatus,
        syncStatus: 'synced',
        lastSyncedAt: new Date().toISOString(),
        lastError: null,
        deepLinks: (res?.deepLinks || {}) as GenuisSeoDeepLinks,
      });
    } else {
      await upsertLinkRecord({
        organizationId: item.organizationId,
        cmsConnectionId: item.cmsConnectionId,
        siteUrl: item.payloadJson?.site?.siteUrl || '',
        provider: item.payloadJson?.site?.provider || 'custom_rest',
        label: item.payloadJson?.site?.label || '',
        syncStatus: 'disconnected',
        lastSyncedAt: new Date().toISOString(),
        lastError: null,
      });
    }

    await markOutboxResult(item, true);
    return true;
  } catch (err: any) {
    const msg = err?.message || 'Échec synchronisation Genuis SEO';
    await upsertLinkRecord({
      organizationId: item.organizationId,
      cmsConnectionId: item.cmsConnectionId,
      siteUrl: item.payloadJson?.site?.siteUrl || '',
      provider: item.payloadJson?.site?.provider || 'custom_rest',
      label: item.payloadJson?.site?.label || '',
      syncStatus: 'failed',
      lastError: msg.slice(0, 300),
    });
    await markOutboxResult(item, false, msg);
    return false;
  }
}

export async function processGenuisSeoOutboxBatch(maxItems = 10): Promise<{
  processed: number;
  delivered: number;
  failed: number;
}> {
  if (!isGenuisSeoBridgeEnabled() || !isGenuisSeoRemoteConfigured() || outboxTickRunning) {
    return { processed: 0, delivered: 0, failed: 0 };
  }
  outboxTickRunning = true;
  let processed = 0;
  let delivered = 0;
  let failed = 0;

  try {
    const nowIso = new Date().toISOString();
    let dueItems: OutboxRecord[] = [];
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('genuis_seo_outbox')
        .select('*')
        .in('status', ['pending', 'failed_retry'])
        .lte('next_retry_at', nowIso)
        .order('next_retry_at', { ascending: true })
        .limit(maxItems);

      if (!error && data) {
        dueItems = data.map((row: any) => ({
          id: row.id,
          organizationId: row.organization_id,
          cmsConnectionId: row.cms_connection_id,
          eventType: row.event_type,
          idempotencyKey: row.idempotency_key,
          payloadJson: row.payload_json || {},
          status: row.status,
          attempts: Number(row.attempts || 0),
          maxAttempts: Number(row.max_attempts || 8),
          nextRetryAt: row.next_retry_at,
          lastError: row.last_error || null,
          deliveredAt: row.delivered_at || null,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        }));
      }
    }

    if (dueItems.length === 0) {
      dueItems = Array.from(memOutbox.values())
        .filter((i) => (i.status === 'pending' || i.status === 'failed_retry') && i.nextRetryAt <= nowIso)
        .slice(0, maxItems);
    }

    for (const item of dueItems) {
      processed += 1;
      const ok = await deliverOutboxItem(item);
      if (ok) delivered += 1;
      else failed += 1;
    }
  } finally {
    outboxTickRunning = false;
  }

  return { processed, delivered, failed };
}

export function startGenuisSeoOutboxWorker(intervalMs = 60_000): void {
  if (!isGenuisSeoBridgeEnabled() || outboxTimer) return;
  const safeInterval = Math.max(30_000, intervalMs);
  outboxTimer = setInterval(() => {
    void processGenuisSeoOutboxBatch(10).catch(() => undefined);
  }, safeInterval);
  outboxTimer.unref();
}

export function stopGenuisSeoOutboxWorker(): void {
  if (outboxTimer) {
    clearInterval(outboxTimer);
    outboxTimer = null;
  }
}

/**
 * Hook unique appelé depuis repositoryPhase46.createCmsConnection.
 * Totalement non-bloquant : ne fait jamais échouer l'ajout du site sur Geniis.
 */
export async function handleCmsConnectionCreatedForSeo(connection: CmsConnection): Promise<void> {
  if (!isEligibleSeoWebsiteProvider(connection.provider)) return;
  if (!isLikelyPublicWebsiteUrl(connection.siteUrl)) return;

  let safeUrl = connection.siteUrl.trim();
  try {
    safeUrl = assertSafeRemoteUrl(safeUrl);
  } catch {
    return;
  }

  const enabled = isGenuisSeoBridgeEnabled();
  const configured = isGenuisSeoRemoteConfigured();
  const siteLabel = connection.label?.trim() || safeUrl;

  // Créer ou mettre à jour la fiche locale de lien (jamais bloquante)
  await upsertLinkRecord({
    organizationId: connection.organizationId,
    cmsConnectionId: connection.id,
    siteUrl: safeUrl,
    provider: connection.provider,
    label: siteLabel,
    syncStatus: enabled && configured ? 'pending' : 'feature_disabled',
    trackingStatus: 'pending_verification',
  });

  // Notification d'accueil accrocheuse & sans jargon technique
  await createUserNotification({
    organizationId: connection.organizationId,
    category: 'site_sync',
    severity: 'success',
    title: enabled ? 'Votre site est prêt dans Genuis SEO' : 'Suivi gratuit de trafic bientôt actif',
    body: enabled
      ? `${siteLabel} vient d’être préparé pour Genuis Analytics et Genuis Search Console. Suivez vos visiteurs gratuitement et découvrez vos premières opportunités de visibilité sur Google et les IA.`
      : `${siteLabel} est bien enregistré. Dès l’ouverture de Genuis SEO, votre site y sera ajouté automatiquement pour suivre votre trafic gratuitement et lancer vos audits pro.`,
    ctaLabel: enabled ? 'Activer mon suivi gratuit' : 'Voir mon espace SEO',
    ctaAction: enabled
      ? { type: 'launch_genuis_seo', cmsConnectionId: connection.id, target: 'setup' }
      : { type: 'navigate_section', section: 'seo_studio' },
    dedupKey: `site_welcome:${connection.id}`,
  });

  if (!enabled) return;

  const dayKey = new Date().toISOString().slice(0, 10);
  const payloadJson = {
    action: 'upsert',
    idempotencyKey: `sync_${connection.organizationId}_${connection.id}_${dayKey}`,
    organization: {
      externalOrgId: connection.organizationId,
    },
    site: {
      externalSiteId: connection.id,
      label: siteLabel,
      siteUrl: safeUrl,
      provider: connection.provider,
      detectedCms: connection.detectedStack?.detectedCms || connection.provider,
    },
  };

  const outboxItem = await enqueueOutboxEvent({
    organizationId: connection.organizationId,
    cmsConnectionId: connection.id,
    eventType: 'sync_upsert',
    idempotencyKey: payloadJson.idempotencyKey,
    payloadJson,
  });

  if (configured) {
    // Tentative immédiate en tâche de fond (sans ralentir la création CMS)
    void deliverOutboxItem(outboxItem).catch(() => undefined);
  }
}

/**
 * Hook unique appelé depuis repositoryPhase46.deleteCmsConnection.
 * Totalement non-bloquant.
 */
export async function handleCmsConnectionDeletedForSeo(
  organizationId: string,
  cmsConnectionId: string,
): Promise<void> {
  const existing = await getSiteLink(organizationId, cmsConnectionId);
  if (!existing) return;

  await upsertLinkRecord({
    organizationId,
    cmsConnectionId,
    siteUrl: existing.siteUrl,
    provider: existing.provider,
    label: existing.label,
    syncStatus: 'disconnected',
    lastError: null,
  });

  if (!isGenuisSeoBridgeEnabled()) return;

  const outboxItem = await enqueueOutboxEvent({
    organizationId,
    cmsConnectionId,
    eventType: 'sync_disconnect',
    idempotencyKey: `disc_${organizationId}_${cmsConnectionId}_${Date.now()}`,
    payloadJson: {
      action: 'disconnect',
      organization: { externalOrgId: organizationId },
      site: {
        externalSiteId: cmsConnectionId,
        siteUrl: existing.siteUrl,
        provider: existing.provider,
        label: existing.label,
      },
    },
  });

  if (isGenuisSeoRemoteConfigured()) {
    void deliverOutboxItem(outboxItem).catch(() => undefined);
  }
}

export async function listEligibleSitesWithSeoSummary(
  organizationId: string,
  cmsConnections: CmsConnection[],
): Promise<GenuisSeoSiteWithCmsSummary[]> {
  const eligible = cmsConnections.filter(
    (c) => isEligibleSeoWebsiteProvider(c.provider) && isLikelyPublicWebsiteUrl(c.siteUrl),
  );
  if (eligible.length === 0) return [];

  const links = await listSiteLinksForOrg(organizationId);
  const linkByCmsId = new Map<string, GenuisSeoSiteLinkRecord>();
  for (const l of links) linkByCmsId.set(l.cmsConnectionId, l);

  // Rafraîchissement batch non-bloquant si pont actif et données > 5 min
  if (isGenuisSeoBridgeEnabled() && isGenuisSeoRemoteConfigured()) {
    const staleIds = eligible
      .filter((c) => {
        const l = linkByCmsId.get(c.id);
        if (!l || l.syncStatus !== 'synced') return false;
        const ageMs = Date.now() - new Date(l.updatedAt || 0).getTime();
        return ageMs > 5 * 60_000;
      })
      .map((c) => c.id);

    if (staleIds.length > 0) {
      try {
        const batchRes = await callGenuisSeoBridgeApi<{ summaries?: any[] }>(
          'POST',
          '/api/bridge/v1/sites-summaries',
          { externalOrgId: organizationId, externalSiteIds: staleIds },
        );
        for (const s of batchRes?.summaries || []) {
          if (!s?.externalSiteId) continue;
          const base = linkByCmsId.get(s.externalSiteId);
          if (!base) continue;
          const updated = await upsertLinkRecord({
            organizationId,
            cmsConnectionId: s.externalSiteId,
            siteUrl: base.siteUrl,
            provider: base.provider,
            label: base.label,
            trackingStatus: s.trackingStatus || base.trackingStatus,
            trackingSnippetInstalled: s.trackingStatus === 'tracking_active',
            globalScore: s.scores?.globalScore ?? base.globalScore,
            techScore: s.scores?.techScore ?? base.techScore,
            speedScore: s.scores?.speedScore ?? base.speedScore,
            indexabilityScore: s.scores?.indexabilityScore ?? base.indexabilityScore,
            geoAiScore: s.scores?.geoAiScore ?? base.geoAiScore,
            visits7d: s.visits7d ?? base.visits7d,
            visitsDeltaPct: s.visitsDeltaPct ?? base.visitsDeltaPct,
            openCriticalIssues:
              typeof s.openCriticalIssues === 'number' ? s.openCriticalIssues : base.openCriticalIssues,
          });
          linkByCmsId.set(s.externalSiteId, updated);
        }
      } catch {
        // Cache local conservé en cas d'indisponibilité temporaire
      }
    }
  }

  return eligible.map((c) => ({
    cmsConnectionId: c.id,
    label: c.label,
    siteUrl: c.siteUrl,
    provider: c.provider,
    cmsStatus: c.status,
    link: linkByCmsId.get(c.id) || null,
  }));
}

export async function syncSitesBatchForOrg(
  organizationId: string,
  cmsConnections: CmsConnection[],
): Promise<{
  ok: boolean;
  mode: 'live' | 'standby';
  eligibleCount: number;
  synced: number;
  queued: number;
  skipped: number;
  message: string;
}> {
  const eligible = cmsConnections.filter(
    (c) => isEligibleSeoWebsiteProvider(c.provider) && isLikelyPublicWebsiteUrl(c.siteUrl),
  );
  if (eligible.length === 0) {
    return {
      ok: true,
      mode: isGenuisSeoBridgeEnabled() && isGenuisSeoRemoteConfigured() ? 'live' : 'standby',
      eligibleCount: 0,
      synced: 0,
      queued: 0,
      skipped: cmsConnections.length,
      message: 'Aucun site web public éligible trouvé dans cet espace.',
    };
  }

  const enabled = isGenuisSeoBridgeEnabled();
  const configured = isGenuisSeoRemoteConfigured();
  let synced = 0;
  let queued = 0;

  if (enabled && configured) {
    const chunks: CmsConnection[][] = [];
    for (let i = 0; i < eligible.length; i += 100) {
      chunks.push(eligible.slice(i, i + 100));
    }

    for (const chunk of chunks) {
      try {
        const res = await callGenuisSeoBridgeApi<{ results?: any[] }>(
          'POST',
          '/api/bridge/v1/sync-batch',
          {
            organization: { externalOrgId: organizationId },
            sites: chunk.map((c) => ({
              externalSiteId: c.id,
              label: c.label,
              siteUrl: c.siteUrl,
              provider: c.provider,
              detectedCms: c.detectedStack?.detectedCms || c.provider,
            })),
          },
        );
        for (const r of res?.results || []) {
          const conn = chunk.find((c) => c.id === r.externalSiteId);
          if (!conn) continue;
          if (r.ok) {
            synced += 1;
            await upsertLinkRecord({
              organizationId,
              cmsConnectionId: conn.id,
              siteUrl: conn.siteUrl,
              provider: conn.provider,
              label: conn.label,
              genuisSeoSiteId: r.genuisSeoSiteId || null,
              trackingKey: r.trackingKey || null,
              trackingStatus: (r.trackingStatus || 'pending_verification') as GenuisSeoTrackingStatus,
              syncStatus: 'synced',
              lastSyncedAt: new Date().toISOString(),
              lastError: null,
              deepLinks: (r.deepLinks || {}) as GenuisSeoDeepLinks,
            });
          } else {
            queued += 1;
            await handleCmsConnectionCreatedForSeo(conn);
          }
        }
      } catch {
        for (const conn of chunk) {
          queued += 1;
          await handleCmsConnectionCreatedForSeo(conn);
        }
      }
    }

    return {
      ok: true,
      mode: 'live',
      eligibleCount: eligible.length,
      synced,
      queued,
      skipped: Math.max(0, cmsConnections.length - eligible.length),
      message: `${synced} site(s) synchronisé(s) avec Genuis SEO${queued > 0 ? ` · ${queued} mis en file d’attente.` : '.'}`,
    };
  }

  for (const conn of eligible) {
    await upsertLinkRecord({
      organizationId,
      cmsConnectionId: conn.id,
      siteUrl: conn.siteUrl,
      provider: conn.provider,
      label: conn.label,
      syncStatus: 'feature_disabled',
      trackingStatus: 'pending_verification',
    });
    queued += 1;
  }

  return {
    ok: true,
    mode: 'standby',
    eligibleCount: eligible.length,
    synced: 0,
    queued,
    skipped: Math.max(0, cmsConnections.length - eligible.length),
    message: `${eligible.length} site(s) prêt(s) pour la liaison automatique dès l’activation de Genuis SEO.`,
  };
}

export async function createSiteLaunchToken(params: {
  organizationId: string;
  userId: string;
  userEmail?: string;
  connection: CmsConnection;
  target: GenuisSeoLaunchTarget;
}): Promise<GenuisSeoLaunchResponse> {
  if (!isGenuisSeoBridgeEnabled() || !isGenuisSeoRemoteConfigured()) {
    return {
      ok: true,
      ready: false,
      mode: 'standby',
      target: params.target,
      message:
        'La connexion directe à Genuis SEO sera activée dès la mise en ligne de la plateforme. Votre site est déjà préparé pour y être relié automatiquement.',
    };
  }

  const res = await callGenuisSeoBridgeApi<{
    launchUrl?: string;
    expiresInSec?: number;
  }>('POST', '/api/bridge/v1/launch-token', {
    externalOrgId: params.organizationId,
    externalUserId: params.userId,
    userEmail: params.userEmail || undefined,
    externalSiteId: params.connection.id,
    siteUrl: params.connection.siteUrl,
    target: params.target,
  });

  const validatedUrl = res?.launchUrl ? validateLaunchUrlAgainstBase(res.launchUrl) : null;
  if (!validatedUrl) {
    throw new Error('Lien d’ouverture Genuis SEO invalide.');
  }

  return {
    ok: true,
    ready: true,
    mode: 'live',
    target: params.target,
    launchUrl: validatedUrl,
    expiresInSec: Number(res.expiresInSec || 60),
  };
}

export async function getSiteTrackingSnippet(
  organizationId: string,
  connection: CmsConnection,
): Promise<GenuisSeoTrackingSnippetPayload> {
  const guide = buildProviderTrackingGuide(connection.provider);
  const existing = await getSiteLink(organizationId, connection.id);

  if (isGenuisSeoBridgeEnabled() && isGenuisSeoRemoteConfigured()) {
    try {
      const res = await callGenuisSeoBridgeApi<{
        trackingKey?: string;
        trackingStatus?: GenuisSeoTrackingStatus;
        trackingSnippet?: string;
        guideSteps?: string[];
      }>('GET', `/api/bridge/v1/tracking-snippet/${encodeURIComponent(connection.id)}`);

      if (res?.trackingSnippet) {
        return {
          cmsConnectionId: connection.id,
          siteUrl: connection.siteUrl,
          provider: connection.provider,
          trackingKey: res.trackingKey || existing?.trackingKey || null,
          trackingStatus: res.trackingStatus || existing?.trackingStatus || 'pending_verification',
          snippetHtml: res.trackingSnippet,
          guideSteps: Array.isArray(res.guideSteps) && res.guideSteps.length > 0 ? res.guideSteps : guide.steps,
          cmsLabel: guide.cmsLabel,
          ready: true,
        };
      }
    } catch {
      // Fallback ci-dessous
    }
  }

  const baseUrl = getGenuisSeoBaseUrl() || 'https://seo.genuis.app';
  const placeholderKey = existing?.trackingKey || 'A_ACTIVER_DES_OUVERTURE';
  return {
    cmsConnectionId: connection.id,
    siteUrl: connection.siteUrl,
    provider: connection.provider,
    trackingKey: existing?.trackingKey || null,
    trackingStatus: existing?.trackingStatus || 'pending_verification',
    snippetHtml: existing?.trackingKey
      ? `<script async defer src="${baseUrl}/t.js" data-site="${existing.trackingKey}"></script>`
      : `<script async defer src="${baseUrl}/t.js" data-site="${placeholderKey}"></script>`,
    guideSteps: guide.steps,
    cmsLabel: guide.cmsLabel,
    ready: Boolean(existing?.trackingKey && isGenuisSeoBridgeEnabled() && isGenuisSeoRemoteConfigured()),
    message:
      existing?.trackingKey && isGenuisSeoBridgeEnabled()
        ? undefined
        : 'Votre site est déjà préparé. Le code définitif d’activation sera généré automatiquement dès l’ouverture du service Genuis SEO.',
  };
}

export async function triggerRemoteSiteAudit(
  organizationId: string,
  connection: CmsConnection,
  auditType: 'express' | 'full_war_room' = 'express',
): Promise<{ ok: boolean; ready: boolean; queued: boolean; message: string }> {
  if (!isGenuisSeoBridgeEnabled() || !isGenuisSeoRemoteConfigured()) {
    return {
      ok: true,
      ready: false,
      queued: false,
      message:
        'L’audit pro Genuis SEO sera déclenché automatiquement dès que la plateforme sera reliée. Vous pouvez déjà lancer l’audit express intégré ci-dessous.',
    };
  }

  await callGenuisSeoBridgeApi('POST', '/api/bridge/v1/run-audit', {
    externalOrgId: organizationId,
    externalSiteId: connection.id,
    siteUrl: connection.siteUrl,
    auditType,
  });

  return {
    ok: true,
    ready: true,
    queued: true,
    message: `Audit ${auditType === 'full_war_room' ? 'pro complet' : 'express'} lancé pour ${connection.label}. Vous serez notifié dès qu’il est prêt.`,
  };
}

export async function processInboundGenuisSeoWebhook(
  payload: GenuisSeoWebhookEventPayload,
): Promise<{ ok: true; notificationCreated: boolean }> {
  const orgId = String(payload?.externalOrgId || '').trim();
  const cmsId = String(payload?.externalSiteId || '').trim();
  if (!orgId || !cmsId || !payload?.type) {
    throw new Error('Événement webhook incomplet.');
  }

  const existing = await getSiteLink(orgId, cmsId);
  const siteLabel = payload.siteLabel || existing?.label || payload.siteUrl || 'votre site';
  const siteUrl = payload.siteUrl || existing?.siteUrl || '';
  const provider = existing?.provider || 'custom_rest';
  const nowIso = new Date().toISOString();

  await upsertLinkRecord({
    organizationId: orgId,
    cmsConnectionId: cmsId,
    genuisSeoSiteId: payload.genuisSeoSiteId || existing?.genuisSeoSiteId || null,
    siteUrl,
    provider,
    label: siteLabel,
    trackingStatus:
      payload.type === 'tracking.verified' ? 'tracking_active' : existing?.trackingStatus || 'pending_verification',
    trackingSnippetInstalled:
      payload.type === 'tracking.verified' ? true : existing?.trackingSnippetInstalled || false,
    globalScore: payload.scores?.globalScore ?? existing?.globalScore ?? null,
    techScore: payload.scores?.techScore ?? existing?.techScore ?? null,
    speedScore: payload.scores?.speedScore ?? existing?.speedScore ?? null,
    indexabilityScore: payload.scores?.indexabilityScore ?? existing?.indexabilityScore ?? null,
    geoAiScore: payload.scores?.geoAiScore ?? existing?.geoAiScore ?? null,
    lastLcpMs: payload.vitals?.lcpMs ?? existing?.lastLcpMs ?? null,
    lastInpMs: payload.vitals?.inpMs ?? existing?.lastInpMs ?? null,
    lastClsScore: payload.vitals?.clsScore ?? existing?.lastClsScore ?? null,
    lastTtfbMs: payload.vitals?.ttfbMs ?? existing?.lastTtfbMs ?? null,
    visits7d: payload.visits7d ?? existing?.visits7d ?? null,
    visitsDeltaPct: payload.visitsDeltaPct ?? existing?.visitsDeltaPct ?? null,
    openCriticalIssues:
      typeof payload.openCriticalIssues === 'number'
        ? payload.openCriticalIssues
        : existing?.openCriticalIssues || 0,
    syncStatus: 'synced',
    lastSyncedAt: nowIso,
    lastAuditAt: payload.type === 'audit.completed' ? nowIso : existing?.lastAuditAt || null,
    lastError: null,
  });

  const dedupBase = payload.eventId ? `wh:${payload.eventId}` : undefined;
  let notifCreated = false;

  if (payload.type === 'tracking.verified') {
    const n = await createUserNotification({
      organizationId: orgId,
      category: 'seo',
      severity: 'success',
      title: 'C’est parti ! Votre trafic est en direct',
      body: `Nous venons de capter vos premiers visiteurs sur ${siteLabel}. Vos statistiques détaillées, origines géographiques et performances s’affichent désormais librement.`,
      ctaLabel: 'Voir mes visiteurs',
      ctaAction: { type: 'launch_genuis_seo', cmsConnectionId: cmsId, target: 'analytics' },
      dedupKey: dedupBase || `tracking_verified:${cmsId}`,
    });
    notifCreated = Boolean(n);
  } else if (payload.type === 'audit.completed') {
    const score = payload.scores?.globalScore;
    const issues = payload.openCriticalIssues || 0;
    const n = await createUserNotification({
      organizationId: orgId,
      category: 'seo',
      severity: issues > 0 ? 'warning' : 'success',
      title: `Audit SEO prêt pour ${siteLabel}`,
      body:
        typeof score === 'number'
          ? `Score global : ${score}/100${issues > 0 ? ` · ${issues} point(s) prioritaire(s) détecté(s) pour booster votre référencement.` : ' · Votre base technique est solide.'}`
          : `Votre nouveau diagnostic complet est disponible dans Genuis SEO.`,
      ctaLabel: issues > 0 ? 'Voir le diagnostic' : 'Ouvrir mon rapport',
      ctaAction: { type: 'launch_genuis_seo', cmsConnectionId: cmsId, target: 'war_room' },
      dedupKey: dedupBase,
    });
    notifCreated = Boolean(n);
  } else if (payload.type === 'alert.score_drop') {
    const prev = payload.previousGlobalScore;
    const next = payload.scores?.globalScore;
    const n = await createUserNotification({
      organizationId: orgId,
      category: 'seo',
      severity: 'critical',
      title: `Alerte visibilité sur ${siteLabel}`,
      body:
        typeof prev === 'number' && typeof next === 'number'
          ? `Votre score SEO est passé de ${prev} à ${next}/100. Corrigez les points bloquants rapidement pour protéger votre trafic.`
          : `Nous avons détecté des freins qui ralentissent le référencement de ${siteLabel}.`,
      ctaLabel: 'Corriger les freins',
      ctaAction: { type: 'launch_genuis_seo', cmsConnectionId: cmsId, target: 'war_room' },
      dedupKey: dedupBase,
    });
    notifCreated = Boolean(n);
  } else if (payload.type === 'alert.crawl_errors') {
    const count = Number(payload.errorCount || payload.openCriticalIssues || 0);
    const n = await createUserNotification({
      organizationId: orgId,
      category: 'seo',
      severity: 'warning',
      title: `Pages en erreur détectées sur ${siteLabel}`,
      body: `${count > 0 ? `${count} page(s)` : 'Plusieurs pages'} rencontrent un souci d’accès pour vos visiteurs et les moteurs de recherche.`,
      ctaLabel: 'Voir les pages',
      ctaAction: { type: 'launch_genuis_seo', cmsConnectionId: cmsId, target: 'search_console' },
      dedupKey: dedupBase,
    });
    notifCreated = Boolean(n);
  } else if (payload.type === 'alert.downtime') {
    const n = await createUserNotification({
      organizationId: orgId,
      category: 'seo',
      severity: 'critical',
      title: `${siteLabel} semble temporairement inaccessible`,
      body: `Nos vérifications ne parviennent pas à joindre votre site. Vérifiez son hébergement pour éviter toute perte de visiteurs.`,
      ctaLabel: 'Vérifier le site',
      ctaAction: { type: 'launch_genuis_seo', cmsConnectionId: cmsId, target: 'audit' },
      dedupKey: dedupBase,
    });
    notifCreated = Boolean(n);
  } else if (payload.type === 'weekly.digest') {
    const visits = payload.visits7d ?? 0;
    const delta = payload.visitsDeltaPct;
    const score = payload.scores?.globalScore;
    const deltaText =
      typeof delta === 'number' ? ` (${delta >= 0 ? '+' : ''}${Math.round(delta)} %)` : '';
    const n = await createUserNotification({
      organizationId: orgId,
      category: 'seo',
      severity: 'info',
      title: `Votre résumé trafic de la semaine`,
      body: `${siteLabel} a reçu ${visits} visiteur(s)${deltaText}${typeof score === 'number' ? ` · Score SEO ${score}/100.` : '.'} ${payload.topActionHint || 'Découvrez vos prochaines actions rapides pour attirer encore plus de clients.'}`,
      ctaLabel: 'Ouvrir mon rapport',
      ctaAction: { type: 'launch_genuis_seo', cmsConnectionId: cmsId, target: 'analytics' },
      dedupKey: dedupBase,
    });
    notifCreated = Boolean(n);
  }

  return { ok: true, notificationCreated: notifCreated };
}

export async function runAdminGlobalBackfill(): Promise<{
  ok: boolean;
  organizationsCount: number;
  synced: number;
  queued: number;
  message: string;
}> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    return {
      ok: true,
      organizationsCount: 0,
      synced: 0,
      queued: 0,
      message: 'Rattrapage global indisponible hors base de données persistante.',
    };
  }

  const { data, error } = await admin
    .from('cms_connections')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500);

  if (error || !data) {
    throw new Error(error?.message || 'Impossible de charger les sites existants.');
  }

  const byOrg = new Map<string, CmsConnection[]>();
  for (const row of data) {
    const conn: CmsConnection = {
      id: row.id,
      organizationId: row.organization_id,
      provider: row.provider,
      label: row.label,
      siteUrl: row.site_url,
      status: row.status,
      createdAt: row.created_at,
      detectedStack: row.detected_stack || null,
    };
    const arr = byOrg.get(conn.organizationId) || [];
    arr.push(conn);
    byOrg.set(conn.organizationId, arr);
  }

  let totalSynced = 0;
  let totalQueued = 0;
  for (const [orgId, conns] of byOrg.entries()) {
    const res = await syncSitesBatchForOrg(orgId, conns);
    totalSynced += res.synced;
    totalQueued += res.queued;
  }

  return {
    ok: true,
    organizationsCount: byOrg.size,
    synced: totalSynced,
    queued: totalQueued,
    message: `Rattrapage terminé sur ${byOrg.size} espace(s) : ${totalSynced} synchronisé(s), ${totalQueued} en attente.`,
  };
}
