import crypto from 'node:crypto';
import {
  buildWhatsAdsUtmUrl,
  type AgentAccessRequest,
  type RevenueHunterCompetitorDuel,
  type RevenueHunterObjection,
  type RevenueHunterOrganicAction,
  type RevenueHunterProfile,
  type RevenueLeadOpportunity,
  type WhatsAdsAutopilotProposal,
  type WhatsAdsBridgeCampaign,
  type WhatsAdsChannelType,
  type WhatsAdsConnectionStatus,
  type WhatsAdsStudioRenderResult,
  type WhatsAdsWorthPrediction,
} from '../../src/shared/types.ts';
import { getSupabaseAdmin } from './supabase.ts';
import { repository } from './repository.ts';
import { readVaultSecret, storeVaultSecret, deleteVaultSecret } from './vault.ts';
import { getAppBaseUrl } from './authSecurityStore.ts';
import { resolveAndValidateSafeHttpsUrl } from './cmsAndRuntime.ts';
import { generateUnifiedAiTextOrJson } from './unifiedAiBrain.ts';
import { getNextGenEconomyPolicy } from './economyPolicy.ts';
import { fetchOrganizationMemoryDigest } from './enterpriseMemory.ts';
import { adminPlatformStore } from './adminPlatformStore.ts';

import { WHATSADS_FULL_BRIDGE_SCOPES } from '../../src/shared/whatsadsStorefronts.ts';

const DEFAULT_WHATSADS_BASE_URL = 'https://whatsads.onrender.com';
export const WHATSADS_REQUIRED_SCOPES = WHATSADS_FULL_BRIDGE_SCOPES.join(' ');
const WHATSADS_SCOPE_LIST = WHATSADS_REQUIRED_SCOPES.split(' ');
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const MAX_OAUTH_STATES = 500;

export const WHATSADS_STATE_COOKIE_NAME = 'whatsads_oauth_state_nonce';

interface PendingWhatsAdsOAuthState {
  organizationId: string;
  userId: string;
  nonceHash: string;
  codeVerifier: string;
  baseUrl: string;
  expiresAt: number;
}

const g = globalThis as typeof globalThis & {
  __whatsadsOAuthStates?: Map<string, PendingWhatsAdsOAuthState>;
  __revHunterProfiles?: Map<string, RevenueHunterProfile>;
  __revHunterLeads?: Map<string, RevenueLeadOpportunity[]>;
  __agentAccessRequests?: Map<string, AgentAccessRequest[]>;
  __whatsadsConnections?: Map<string, WhatsAdsConnectionStatus>;
  __whatsadsCampaigns?: Map<string, WhatsAdsBridgeCampaign[]>;
  __whatsadsAutopilotProposals?: Map<string, WhatsAdsAutopilotProposal[]>;
  __whatsadsTokenExpiresAt?: Map<string, number>;
};

const pendingOAuthStates: Map<string, PendingWhatsAdsOAuthState> = (g.__whatsadsOAuthStates ??= new Map<string, PendingWhatsAdsOAuthState>());
const memProfiles: Map<string, RevenueHunterProfile> = (g.__revHunterProfiles ??= new Map<string, RevenueHunterProfile>());
const memLeads: Map<string, RevenueLeadOpportunity[]> = (g.__revHunterLeads ??= new Map<string, RevenueLeadOpportunity[]>());
const memAccessRequests: Map<string, AgentAccessRequest[]> = (g.__agentAccessRequests ??= new Map<string, AgentAccessRequest[]>());
const memConnections: Map<string, WhatsAdsConnectionStatus> = (g.__whatsadsConnections ??= new Map<string, WhatsAdsConnectionStatus>());
const memCampaigns: Map<string, WhatsAdsBridgeCampaign[]> = (g.__whatsadsCampaigns ??= new Map<string, WhatsAdsBridgeCampaign[]>());
const memAutopilotProposals: Map<string, WhatsAdsAutopilotProposal[]> = (g.__whatsadsAutopilotProposals ??= new Map<string, WhatsAdsAutopilotProposal[]>());
const memTokenExpiresAt: Map<string, number> = (g.__whatsadsTokenExpiresAt ??= new Map<string, number>());

const CHANNEL_ASPECT_RATIOS: Record<WhatsAdsChannelType, string> = {
  whatsapp_status: '9:16',
  whatsapp_channel: '4:5',
  tiktok: '9:16',
  youtube: '16:9',
  facebook: '1:1',
  instagram: '4:5',
  telegram: '16:9',
  web_partner: '16:9',
};

function getWhatsAdsClientCredentials(): { clientId: string; clientSecret: string } {
  const clientSecret = (process.env['WHATSADS_CLIENT_SECRET'] || '').trim();
  const clientId =
    (process.env['WHATSADS_CLIENT_ID'] || '').trim() ||
    (clientSecret ? 'geniis_native_bridge' : '');
  return { clientId, clientSecret };
}

export function getWhatsAdsBaseUrl(): string {
  const configured = (process.env['WHATSADS_BASE_URL'] || DEFAULT_WHATSADS_BASE_URL).trim();
  return configured.replace(/\/+$/, '');
}

export function getWhatsAdsCallbackUri(): string {
  const explicit = (process.env['GENIIS_WHATSADS_CALLBACK_URL'] || '').trim();
  return explicit || `${getAppBaseUrl()}/auth/whatsads/callback`;
}

export function getWhatsAdsWebhookUri(_organizationId?: string): string {
  return `${getAppBaseUrl()}/api/webhooks/whatsads`;
}

function sha256Hex(val: string): string {
  return crypto.createHash('sha256').update(val, 'utf8').digest('hex');
}

function toBase64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function computeWhatsAdsHmac(secret: string, rawBody: string | Buffer): string {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

export function verifyWhatsAdsHmacConstantTime(
  secret: string,
  rawBody: string | Buffer,
  providedSig: string | undefined,
): boolean {
  if (!secret || !providedSig) return false;
  const trimmed = providedSig.trim();
  if (!trimmed.toLowerCase().startsWith('sha256=')) return false;
  const expectedHex = trimmed.slice(7).trim().toLowerCase();
  if (!/^[0-9a-f]+$/.test(expectedHex) || expectedHex.length % 2 !== 0) return false;
  const computedHex = computeWhatsAdsHmac(secret, rawBody);
  const a = Buffer.from(expectedHex, 'hex');
  const b = Buffer.from(computedHex, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function createWhatsAdsOAuthAuthorizeUrl(params: {
  organizationId: string;
  userId: string;
  baseUrl?: string;
}): { url: string; state: string; nonce: string } {
  const { clientId, clientSecret } = getWhatsAdsClientCredentials();
  if (!clientId || !clientSecret) {
    throw new Error(
      'OAuth2 WhatsAds non configuré côté serveur (WHATSADS_CLIENT_ID / WHATSADS_CLIENT_SECRET). Utilisez la connexion par Jeton Bridge WhatsAds ou configurez les variables d’environnement.',
    );
  }

  const now = Date.now();
  for (const [k, v] of pendingOAuthStates.entries()) {
    if (v.expiresAt <= now) pendingOAuthStates.delete(k);
  }
  while (pendingOAuthStates.size >= MAX_OAUTH_STATES) {
    const oldest = pendingOAuthStates.keys().next().value;
    if (!oldest) break;
    pendingOAuthStates.delete(oldest);
  }

  const targetBase = (params.baseUrl || getWhatsAdsBaseUrl()).replace(/\/+$/, '');
  const state = crypto.randomBytes(24).toString('hex');
  const nonce = crypto.randomBytes(24).toString('hex');
  const codeVerifier = toBase64Url(crypto.randomBytes(32));
  const codeChallenge = toBase64Url(crypto.createHash('sha256').update(codeVerifier).digest());

  pendingOAuthStates.set(state, {
    organizationId: params.organizationId,
    userId: params.userId,
    nonceHash: sha256Hex(nonce),
    codeVerifier,
    baseUrl: targetBase,
    expiresAt: now + OAUTH_STATE_TTL_MS,
  });

  const redirectUri = getWhatsAdsCallbackUri();
  const authUrl = new URL(`${targetBase}/api/v1/bridge/authorize`);
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', WHATSADS_REQUIRED_SCOPES);
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('organization_id', params.organizationId);

  return { url: authUrl.toString(), state, nonce };
}

export async function exchangeWhatsAdsOAuthCode(params: {
  code: string;
  state: string;
  cookieNonce?: string;
}): Promise<{ organizationId: string }> {
  const entry = pendingOAuthStates.get(params.state);
  if (!entry) {
    throw new Error('Jeton OAuth state invalide ou expiré.');
  }
  pendingOAuthStates.delete(params.state);

  if (entry.expiresAt <= Date.now()) {
    throw new Error('Session OAuth expirée. Relancez la connexion WhatsAds.');
  }
  if (!params.cookieNonce) {
    throw new Error('Cookie de sécurité OAuth absent.');
  }
  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(params.cookieNonce), 'utf8');
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    throw new Error('Validation CSRF OAuth échouée.');
  }

  await resolveAndValidateSafeHttpsUrl(entry.baseUrl);
  const { clientId, clientSecret } = getWhatsAdsClientCredentials();
  if (!clientId || !clientSecret) {
    throw new Error('Identifiants OAuth WhatsAds manquants côté serveur.');
  }

  const tokenResp = await fetch(`${entry.baseUrl}/api/v1/bridge/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      grant_type: 'authorization_code',
      client_id: clientId,
      client_secret: clientSecret,
      code: params.code,
      redirect_uri: getWhatsAdsCallbackUri(),
      code_verifier: entry.codeVerifier,
    }),
    signal: AbortSignal.timeout(12_000),
  });

  const tokenJson: any = await tokenResp.json().catch(() => ({}));
  if (!tokenResp.ok || !tokenJson?.access_token) {
    throw new Error(tokenJson?.error || `Échec échange OAuth WhatsAds (HTTP ${tokenResp.status}).`);
  }

  const adv = tokenJson.advertiser || {};
  const label =
    typeof adv.displayName === 'string' && adv.displayName.trim()
      ? adv.displayName.trim()
      : typeof adv.email === 'string' && adv.email.trim()
        ? adv.email.trim()
        : typeof tokenJson.account_label === 'string'
          ? tokenJson.account_label
          : undefined;

  await saveWhatsAdsTokenAndRefreshStatus({
    organizationId: entry.organizationId,
    authMode: 'oauth2',
    baseUrl: entry.baseUrl,
    accessToken: String(tokenJson.access_token),
    refreshToken: typeof tokenJson.refresh_token === 'string' ? tokenJson.refresh_token : undefined,
    expiresInSec: typeof tokenJson.expires_in === 'number' ? tokenJson.expires_in : undefined,
    scopes: Array.isArray(tokenJson.scopes)
      ? tokenJson.scopes.map(String)
      : String(tokenJson.scope || WHATSADS_REQUIRED_SCOPES).split(/\s+/).filter(Boolean),
    advertiserId: adv?.id ? String(adv.id) : undefined,
    accountLabel: label,
    initialWallet: tokenJson.wallet
      ? {
          availableMinor: Number(tokenJson.wallet.available_minor || 0),
          currency: String(tokenJson.wallet.currency || 'XOF'),
        }
      : undefined,
  });

  return { organizationId: entry.organizationId };
}

export async function refreshWhatsAdsOAuthToken(organizationId: string, baseUrl: string): Promise<string | null> {
  const { clientId, clientSecret } = getWhatsAdsClientCredentials();
  if (!clientId || !clientSecret) return null;

  const refreshToken = await readVaultSecret({
    organizationId,
    kind: 'cms_token',
    targetId: 'whatsads_bridge_refresh',
  }).catch(() => '');
  if (!refreshToken) return null;

  try {
    await resolveAndValidateSafeHttpsUrl(baseUrl);
    const resp = await fetch(`${baseUrl.replace(/\/+$/, '')}/api/v1/bridge/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        grant_type: 'refresh_token',
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const tj: any = await resp.json().catch(() => ({}));
    if (!resp.ok || !tj?.access_token) return null;

    const existing = memConnections.get(organizationId);
    await saveWhatsAdsTokenAndRefreshStatus({
      organizationId,
      authMode: 'oauth2',
      baseUrl,
      accessToken: String(tj.access_token),
      refreshToken: typeof tj.refresh_token === 'string' ? tj.refresh_token : refreshToken,
      expiresInSec: typeof tj.expires_in === 'number' ? tj.expires_in : undefined,
      scopes: tj.scope ? String(tj.scope).split(/\s+/).filter(Boolean) : existing?.scopes,
      advertiserId: tj.advertiser?.id ? String(tj.advertiser.id) : existing?.advertiserId || undefined,
      accountLabel: tj.advertiser?.displayName || tj.advertiser?.email || existing?.accountLabel || undefined,
      initialWallet: tj.wallet
        ? {
            availableMinor: Number(tj.wallet.available_minor || 0),
            currency: String(tj.wallet.currency || 'XOF'),
          }
        : undefined,
    });
    return String(tj.access_token);
  } catch {
    return null;
  }
}

export async function getValidWhatsAdsAccessToken(organizationId: string, baseUrl: string): Promise<string> {
  const token = await readVaultSecret({
    organizationId,
    kind: 'cms_token',
    targetId: 'whatsads_bridge_access',
  }).catch(() => '');
  if (!token) return '';

  const expiresAt = memTokenExpiresAt.get(organizationId);
  if (expiresAt && expiresAt - Date.now() < 60_000) {
    const refreshed = await refreshWhatsAdsOAuthToken(organizationId, baseUrl);
    if (refreshed) return refreshed;
  }
  return token;
}

export async function fetchWhatsAdsWithAuth(
  organizationId: string,
  baseUrl: string,
  path: string,
  init: RequestInit,
): Promise<globalThis.Response | null> {
  const safeBase = baseUrl.replace(/\/+$/, '');
  await resolveAndValidateSafeHttpsUrl(safeBase);
  let token = await getValidWhatsAdsAccessToken(organizationId, safeBase);
  if (!token) return null;

  const doFetch = (tok: string) =>
    fetch(`${safeBase}${path}`, {
      ...init,
      headers: {
        ...(init.headers || {}),
        Authorization: `Bearer ${tok}`,
      },
    });

  let resp = await doFetch(token);
  if (resp.status === 401) {
    const refreshed = await refreshWhatsAdsOAuthToken(organizationId, safeBase);
    if (refreshed) {
      resp = await doFetch(refreshed);
    }
  }
  return resp;
}

export async function saveWhatsAdsTokenAndRefreshStatus(input: {
  organizationId: string;
  authMode: 'oauth2' | 'bridge_token';
  baseUrl?: string;
  accessToken: string;
  refreshToken?: string;
  expiresInSec?: number;
  scopes?: string[];
  advertiserId?: string;
  accountLabel?: string;
  initialWallet?: { availableMinor: number; currency: string };
}): Promise<WhatsAdsConnectionStatus> {
  const safeBase = (input.baseUrl || getWhatsAdsBaseUrl()).replace(/\/+$/, '');
  await resolveAndValidateSafeHttpsUrl(safeBase);

  const cleanToken = input.accessToken.trim();
  if (!cleanToken) {
    throw new Error('Jeton WhatsAds vide.');
  }

  await storeVaultSecret({
    organizationId: input.organizationId,
    kind: 'cms_token',
    targetId: 'whatsads_bridge_access',
    plaintext: cleanToken,
  });

  if (input.refreshToken) {
    await storeVaultSecret({
      organizationId: input.organizationId,
      kind: 'cms_token',
      targetId: 'whatsads_bridge_refresh',
      plaintext: input.refreshToken.trim(),
    });
  }

  let tokenExpiresAtIso: string | null = null;
  if (input.expiresInSec && input.expiresInSec > 0) {
    const expiresMs = Date.now() + input.expiresInSec * 1000;
    memTokenExpiresAt.set(input.organizationId, expiresMs);
    tokenExpiresAtIso = new Date(expiresMs).toISOString();
  }

  let walletBalanceMinor = input.initialWallet?.availableMinor ?? 0;
  let currency = input.initialWallet?.currency || 'XOF';
  let resolvedLabel = input.accountLabel || 'Compte WhatsAds Connecté';
  let resolvedAdvertiserId = input.advertiserId || null;

  try {
    const walletRes = await fetch(`${safeBase}/api/v1/finance/wallet`, {
      headers: {
        Authorization: `Bearer ${cleanToken}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (walletRes.ok) {
      const wj: any = await walletRes.json().catch(() => ({}));
      if (wj?.wallet) {
        walletBalanceMinor = Number(wj.wallet.available_minor ?? walletBalanceMinor);
        currency = String(wj.wallet.currency || currency);
      }
    }
  } catch {
    // non-blocking if WhatsAds wallet endpoint is unreachable yet
  }

  if (!input.accountLabel || !resolvedAdvertiserId) {
    try {
      const meRes = await fetch(`${safeBase}/api/v1/auth/me`, {
        headers: {
          Authorization: `Bearer ${cleanToken}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(6000),
      });
      if (meRes.ok) {
        const mj: any = await meRes.json().catch(() => ({}));
        const user = mj?.user || mj?.advertiser || mj;
        if (!resolvedAdvertiserId && user?.id) {
          resolvedAdvertiserId = String(user.id);
        }
        if (user?.displayName || user?.email || user?.full_name || user?.name) {
          resolvedLabel = String(user.displayName || user.full_name || user.name || user.email);
        }
      }
    } catch {
      // non-blocking
    }
  }

  const { clientId, clientSecret } = getWhatsAdsClientCredentials();
  const nowIso = new Date().toISOString();
  const status: WhatsAdsConnectionStatus = {
    connected: true,
    authMode: input.authMode,
    baseUrl: safeBase,
    advertiserId: resolvedAdvertiserId,
    accountLabel: resolvedLabel,
    walletBalanceMinor,
    currency,
    scopes: input.scopes && input.scopes.length > 0 ? input.scopes : WHATSADS_SCOPE_LIST,
    oauthConfiguredOnServer: Boolean(clientId && clientSecret),
    hmacWebhookReady: Boolean((process.env['WHATSADS_WEBHOOK_SECRET'] || '').trim()),
    callbackUrl: getWhatsAdsCallbackUri(),
    webhookUrl: getWhatsAdsWebhookUri(input.organizationId),
    connectedAt: nowIso,
    lastSyncedAt: nowIso,
  };

  memConnections.set(input.organizationId, status);

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      await admin.from('whatsads_bridge_connections').upsert(
        {
          organization_id: input.organizationId,
          auth_mode: status.authMode,
          base_url: status.baseUrl,
          advertiser_id: status.advertiserId,
          account_label: status.accountLabel,
          wallet_balance_minor: status.walletBalanceMinor,
          currency: status.currency,
          scopes: status.scopes,
          ...(tokenExpiresAtIso ? { token_expires_at: tokenExpiresAtIso } : {}),
          connected_at: status.connectedAt,
          last_synced_at: status.lastSyncedAt,
          updated_at: nowIso,
        },
        { onConflict: 'organization_id' },
      );
    } catch {
      // non-blocking memory fallback
    }
  }

  return status;
}

export async function disconnectWhatsAdsBridge(organizationId: string): Promise<void> {
  memConnections.delete(organizationId);
  memTokenExpiresAt.delete(organizationId);
  await deleteVaultSecret({ organizationId, kind: 'cms_token', targetId: 'whatsads_bridge_access' }).catch(() => {});
  await deleteVaultSecret({ organizationId, kind: 'cms_token', targetId: 'whatsads_bridge_refresh' }).catch(() => {});
  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      await admin.from('whatsads_bridge_connections').delete().eq('organization_id', organizationId);
    } catch {
      // ignore
    }
  }
}

export async function getWhatsAdsConnectionStatus(
  organizationId: string,
  refreshRemote = false,
): Promise<WhatsAdsConnectionStatus> {
  let current = memConnections.get(organizationId);
  const { clientId, clientSecret } = getWhatsAdsClientCredentials();
  const oauthConfigured = Boolean(clientId && clientSecret);
  const hmacReady = Boolean((process.env['WHATSADS_WEBHOOK_SECRET'] || '').trim());

  if (!current) {
    const admin = getSupabaseAdmin();
    if (admin) {
      try {
        const { data, error } = await admin
          .from('whatsads_bridge_connections')
          .select('*')
          .eq('organization_id', organizationId)
          .maybeSingle();
        if (!error && data) {
          if (data.token_expires_at) {
            const expMs = new Date(data.token_expires_at).getTime();
            if (!Number.isNaN(expMs)) memTokenExpiresAt.set(organizationId, expMs);
          }
          if (Array.isArray(data.autopilot_proposals) && !memAutopilotProposals.has(organizationId)) {
            memAutopilotProposals.set(organizationId, data.autopilot_proposals);
          }
          current = {
            connected: data.auth_mode !== 'none',
            authMode: (data.auth_mode || 'none') as WhatsAdsConnectionStatus['authMode'],
            baseUrl: String(data.base_url || getWhatsAdsBaseUrl()),
            advertiserId: data.advertiser_id ?? null,
            accountLabel: data.account_label ?? null,
            walletBalanceMinor: Number(data.wallet_balance_minor || 0),
            currency: String(data.currency || 'XOF'),
            scopes: Array.isArray(data.scopes) ? data.scopes.map(String) : [],
            oauthConfiguredOnServer: oauthConfigured,
            hmacWebhookReady: hmacReady,
            callbackUrl: getWhatsAdsCallbackUri(),
            webhookUrl: getWhatsAdsWebhookUri(organizationId),
            connectedAt: data.connected_at ?? null,
            lastSyncedAt: data.last_synced_at ?? null,
          };
          memConnections.set(organizationId, current);
        }
      } catch {
        // fallback below
      }
    }
  }

  if (!current) {
    return {
      connected: false,
      authMode: 'none',
      baseUrl: getWhatsAdsBaseUrl(),
      advertiserId: null,
      accountLabel: null,
      walletBalanceMinor: 0,
      currency: 'XOF',
      scopes: [],
      oauthConfiguredOnServer: oauthConfigured,
      hmacWebhookReady: hmacReady,
      callbackUrl: getWhatsAdsCallbackUri(),
      webhookUrl: getWhatsAdsWebhookUri(organizationId),
      connectedAt: null,
      lastSyncedAt: null,
    };
  }

  if (refreshRemote && current.connected) {
    try {
      const wRes = await fetchWhatsAdsWithAuth(
        organizationId,
        current.baseUrl,
        '/api/v1/finance/wallet',
        { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(7000) },
      );
      if (wRes && wRes.ok) {
        const wj: any = await wRes.json().catch(() => ({}));
        if (wj?.wallet) {
          current = {
            ...current,
            walletBalanceMinor: Number(wj.wallet.available_minor || 0),
            currency: String(wj.wallet.currency || current.currency),
            lastSyncedAt: new Date().toISOString(),
          };
          memConnections.set(organizationId, current);
        }
      }
    } catch {
      // keep cached balance
    }
  }

  return {
    ...current,
    oauthConfiguredOnServer: oauthConfigured,
    hmacWebhookReady: hmacReady,
    callbackUrl: getWhatsAdsCallbackUri(),
    webhookUrl: getWhatsAdsWebhookUri(organizationId),
  };
}

// ==================== REVENUE HUNTER PROFILE, LEADS & ACCESS REQUESTS ====================

export async function getRevenueHunterState(organizationId: string): Promise<{
  profile: RevenueHunterProfile | null;
  leads: RevenueLeadOpportunity[];
  accessRequests: AgentAccessRequest[];
  whatsadsStatus: WhatsAdsConnectionStatus;
  campaigns: WhatsAdsBridgeCampaign[];
  autopilotProposals: WhatsAdsAutopilotProposal[];
  entitlement: Awaited<ReturnType<typeof adminPlatformStore.getRevenueHunterEntitlement>>;
}> {
  let profile = memProfiles.get(organizationId) || null;
  let leads = memLeads.get(organizationId) || [];
  let accessRequests = memAccessRequests.get(organizationId) || [];
  let campaigns = memCampaigns.get(organizationId) || [];

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      if (!profile) {
        const { data, error } = await admin
          .from('revenue_hunter_profiles')
          .select('*')
          .eq('organization_id', organizationId)
          .maybeSingle();
        if (!error && data) {
          profile = {
            id: String(data.id),
            organizationId: String(data.organization_id),
            activated: Boolean(data.activated),
            activeAgentId: data.active_agent_id ?? null,
            activeAgentName: data.active_agent_name ?? null,
            companyOfferSummary: String(data.company_offer_summary || ''),
            idealCustomerProfile: String(data.ideal_customer_profile || ''),
            valueProposition: String(data.value_proposition || ''),
            targetCountries: Array.isArray(data.target_countries) ? data.target_countries : [],
            targetCities: Array.isArray(data.target_cities) ? data.target_cities : [],
            targetSectors: Array.isArray(data.target_sectors) ? data.target_sectors : [],
            competitorNames: Array.isArray(data.competitor_names) ? data.competitor_names : [],
            competitorUrls: Array.isArray(data.competitor_urls) ? data.competitor_urls : [],
            businessPainPoints: Array.isArray(data.business_pain_points) ? data.business_pain_points : [],
            objections: Array.isArray(data.objections) ? data.objections : [],
            organicPlaybook: Array.isArray(data.organic_playbook) ? data.organic_playbook : [],
            competitorDuels: Array.isArray(data.competitor_duels) ? data.competitor_duels : [],
            lastScanAt: data.last_scan_at ?? null,
            createdAt: String(data.created_at),
            updatedAt: String(data.updated_at),
          };
          memProfiles.set(organizationId, profile);
        }
      }

      if (leads.length === 0) {
        const { data, error } = await admin
          .from('revenue_lead_opportunities')
          .select('*')
          .eq('organization_id', organizationId)
          .order('created_at', { ascending: false })
          .limit(40);
        if (!error && Array.isArray(data) && data.length > 0) {
          leads = data.map((r: any) => ({
            id: String(r.id),
            organizationId: String(r.organization_id),
            sourceType: r.source_type,
            leadName: String(r.lead_name),
            companyOrHandle: String(r.company_or_handle),
            channel: String(r.channel),
            country: String(r.country || 'FR'),
            city: r.city ?? null,
            intentScore: Number(r.intent_score || 80),
            needSummary: String(r.need_summary || ''),
            competitorWeakness: r.competitor_weakness ?? null,
            recommendedPitch: String(r.recommended_pitch || ''),
            recommendedWhatsAdsChannel: (r.recommended_whatsads_channel || 'whatsapp_status') as WhatsAdsChannelType,
            status: r.status || 'new',
            estimatedValueMinor: r.estimated_value_minor != null ? Number(r.estimated_value_minor) : null,
            wonRevenueMinor: r.won_revenue_minor != null ? Number(r.won_revenue_minor) : null,
            createdAt: String(r.created_at),
          }));
          memLeads.set(organizationId, leads);
        }
      }

      if (accessRequests.length === 0) {
        const { data, error } = await admin
          .from('agent_access_requests')
          .select('*')
          .eq('organization_id', organizationId)
          .order('created_at', { ascending: false })
          .limit(30);
        if (!error && Array.isArray(data) && data.length > 0) {
          accessRequests = data.map((r: any) => ({
            id: String(r.id),
            organizationId: String(r.organization_id),
            agentId: r.agent_id ?? null,
            agentName: String(r.agent_name),
            requestedTool: String(r.requested_tool),
            scopeDescription: String(r.scope_description),
            reason: String(r.reason),
            riskClass: (r.risk_class || 'C') as AgentAccessRequest['riskClass'],
            status: (r.status || 'pending') as AgentAccessRequest['status'],
            grantedByUserId: r.granted_by_user_id ?? null,
            createdAt: String(r.created_at),
            resolvedAt: r.resolved_at ?? null,
          }));
          memAccessRequests.set(organizationId, accessRequests);
        }
      }

      if (campaigns.length === 0) {
        const { data, error } = await admin
          .from('whatsads_bridge_campaigns')
          .select('*')
          .eq('organization_id', organizationId)
          .order('created_at', { ascending: false })
          .limit(30);
        if (!error && Array.isArray(data) && data.length > 0) {
          campaigns = data.map((r: any) => ({
            id: String(r.id),
            organizationId: String(r.organization_id),
            draftId: r.draft_id ?? null,
            intentId: r.intent_id ?? null,
            whatsadsCampaignId: r.whatsads_campaign_id ?? null,
            title: String(r.title),
            objective: String(r.objective || 'LEAD_GENERATION'),
            channelType: (r.channel_type || 'whatsapp_status') as WhatsAdsChannelType,
            billingModel: (r.billing_model || 'CPV') as WhatsAdsBridgeCampaign['billingModel'],
            targetCountries: Array.isArray(r.target_countries) ? r.target_countries : ['BJ'],
            targetCity: r.target_city ?? null,
            ageBracket: r.age_bracket ?? null,
            gender: r.gender ?? null,
            interest: r.interest ?? null,
            headline: String(r.headline || ''),
            bodyText: String(r.body_text || ''),
            mediaUrl: r.media_url ?? null,
            studioSource: (r.studio_source || 'whatsads_ai_studio') as WhatsAdsBridgeCampaign['studioSource'],
            aiStudioAssetId: r.ai_studio_asset_id ?? null,
            estimatedCostMinor: Number(r.estimated_cost_minor || 0),
            currency: String(r.currency || 'XOF'),
            worthPrediction: r.worth_prediction ?? null,
            status: (r.status || 'draft_prepared') as WhatsAdsBridgeCampaign['status'],
            checkoutUrl: r.checkout_url ?? null,
            whatsadsStatsUrl: r.whatsads_stats_url ?? null,
            impressions: Number(r.impressions || 0),
            worthVerifiedViews: Number(r.worth_verified_views || 0),
            clicks: Number(r.clicks || 0),
            leadsCaptured: Number(r.leads_captured || 0),
            spentMinor: Number(r.spent_minor || 0),
            lastWebhookAt: r.last_webhook_at ?? null,
            createdAt: String(r.created_at),
            updatedAt: String(r.updated_at),
          }));
          memCampaigns.set(organizationId, campaigns);
        }
      }
    } catch {
      // keep memory store
    }
  }

  const [whatsadsStatus, entitlement] = await Promise.all([
    getWhatsAdsConnectionStatus(organizationId, false),
    adminPlatformStore.getRevenueHunterEntitlement(organizationId),
  ]);
  const autopilotProposals = memAutopilotProposals.get(organizationId) || [];
  return { profile, leads, accessRequests, whatsadsStatus, campaigns, autopilotProposals, entitlement };
}

export async function activateAndScanBusinessDna(input: {
  userId: string;
  organizationId: string;
  companyOfferSummary?: string;
  idealCustomerProfile?: string;
  valueProposition?: string;
  targetCountries?: string[];
  targetCities?: string[];
  targetSectors?: string[];
  competitorNames?: string[];
  competitorUrls?: string[];
  agentDisplayName?: string;
  mode?: 'eco' | 'premium';
}): Promise<{ profile: RevenueHunterProfile; agentCreated: boolean; seededAccessRequests: AgentAccessRequest[] }> {
  const [snap, existingAgents, memoryDigest, policy] = await Promise.all([
    repository.getOrganizationQuotaSnapshot(input.organizationId),
    repository.listAgents(input.organizationId),
    fetchOrganizationMemoryDigest(input.organizationId).catch(() => ''),
    getNextGenEconomyPolicy(input.organizationId),
  ]);

  const org = snap.organization;
  const ecoOnly = input.mode === 'eco' ? true : input.mode === 'premium' ? false : policy.isFreePlan;

  let hunterAgent = existingAgents.find(
    (a) =>
      a.status !== 'archived' &&
      (a.roleTitle.toLowerCase().includes('chasseur') ||
        a.roleTitle.toLowerCase().includes('revenue hunter') ||
        a.department.toLowerCase().includes('commerciale')),
  );

  let agentCreated = false;
  if (!hunterAgent) {
    const created = await repository.createAgent(input.userId, {
      organizationId: input.organizationId,
      professionId: 'pos-com-chasseur-clients-veille-revenue-hunter',
      name: (input.agentDisplayName || 'Kaelen · Chasseur Clients IA').trim(),
      roleTitle: 'Chasseur de Clients & Veille Concurrentielle',
      department: 'Direction Commerciale, Ventes & Prospection',
      missionSummary:
        'Analyser les fondements de l’entreprise, détecter les clients prêts à acheter sur le web et les réseaux, mener la veille concurrentielle et lancer des campagnes ciblées via WhatsAds.',
      autonomyLevel: 3,
      riskCeiling: 'C',
      preferredModelTier: 'balanced',
      status: 'active',
      avatarConfig: {
        style: 'editorial',
        accentColor: '#0284c7',
        voicePersona: 'Zephyr',
      },
      agentOsMemory: {
        facts: [
          `Entreprise : ${org.name} (${org.sector}, ${org.country}/${org.currency})`,
          ...(input.companyOfferSummary ? [`Offre clé : ${input.companyOfferSummary}`] : []),
        ],
        procedures: [
          'Toujours demander l’accès à l’entreprise avant d’utiliser un nouveau compte ou canal.',
          'Préparer les annonces WhatsAds avec validation de paiement exclusivement par l’entreprise.',
        ],
        preferences: ['Priorité aux signaux d’intention chauds et à la capture concurrentielle éthique.'],
      },
    });
    hunterAgent = created.agent;
    agentCreated = true;
  }

  let offerSummary = (input.companyOfferSummary || '').trim();
  let icp = (input.idealCustomerProfile || '').trim();
  let valueProp = (input.valueProposition || '').trim();

  if (!offerSummary || !icp || !valueProp) {
    const dnaPrompt = [
      `Tu es l'Agent Chasseur de Clients & Veille Stratégique de l'entreprise "${org.name}".`,
      `Secteur: ${org.sector} | Pays: ${org.country} | Devise: ${org.currency}.`,
      memoryDigest ? `Mémoire entreprise:\n${memoryDigest.slice(0, 1200)}` : '',
      offerSummary ? `Offre indiquée: ${offerSummary}` : '',
      input.competitorNames?.length ? `Concurrents: ${input.competitorNames.join(', ')}` : '',
      `Réponds STRICTEMENT en JSON valide avec les clés: companyOfferSummary, idealCustomerProfile, valueProposition (chacune en 2 phrases percutantes et actionnables en français).`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const aiRes = await generateUnifiedAiTextOrJson({
        organizationId: input.organizationId,
        userId: input.userId,
        prompt: dnaPrompt,
        jsonMode: true,
        ecoOnly,
        operationLabel: 'Revenue Hunter · Business DNA Scanner',
      });
      const parsed = JSON.parse(aiRes.text || '{}');
      offerSummary = offerSummary || String(parsed.companyOfferSummary || '');
      icp = icp || String(parsed.idealCustomerProfile || '');
      valueProp = valueProp || String(parsed.valueProposition || '');
    } catch {
      offerSummary =
        offerSummary ||
        `${org.name} propose des services et solutions spécialisés dans le secteur ${org.sector} (${org.country}).`;
      icp =
        icp ||
        `Décideurs PME, commerçants et clients finaux basés en ${org.country} ayant un besoin immédiat et insatisfaits des délais ou prix actuels du marché.`;
      valueProp =
        valueProp ||
        `Réponse rapide, qualité vérifiable et accompagnement direct via WhatsApp et canaux digitaux.`;
    }
  }

  const nowIso = new Date().toISOString();
  const profile: RevenueHunterProfile = {
    id: memProfiles.get(input.organizationId)?.id || crypto.randomUUID(),
    organizationId: input.organizationId,
    activated: true,
    activeAgentId: hunterAgent.id,
    activeAgentName: hunterAgent.name,
    companyOfferSummary: offerSummary,
    idealCustomerProfile: icp,
    valueProposition: valueProp,
    targetCountries: input.targetCountries?.length ? input.targetCountries : [org.country || 'BJ'],
    targetCities: input.targetCities?.length ? input.targetCities : ['Cotonou', 'Paris'],
    targetSectors: input.targetSectors?.length ? input.targetSectors : [org.sector || 'Multi-activité'],
    competitorNames: input.competitorNames || [],
    competitorUrls: input.competitorUrls || [],
    lastScanAt: memProfiles.get(input.organizationId)?.lastScanAt || null,
    createdAt: memProfiles.get(input.organizationId)?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  memProfiles.set(input.organizationId, profile);

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      await admin.from('revenue_hunter_profiles').upsert(
        {
          id: profile.id,
          organization_id: profile.organizationId,
          activated: true,
          active_agent_id: profile.activeAgentId,
          active_agent_name: profile.activeAgentName,
          company_offer_summary: profile.companyOfferSummary,
          ideal_customer_profile: profile.idealCustomerProfile,
          value_proposition: profile.valueProposition,
          target_countries: profile.targetCountries,
          target_cities: profile.targetCities,
          target_sectors: profile.targetSectors,
          competitor_names: profile.competitorNames,
          competitor_urls: profile.competitorUrls,
          updated_at: nowIso,
        },
        { onConflict: 'organization_id' },
      );
    } catch {
      // keep memory fallback
    }
  }

  // Seed initial structured access requests if none exist yet so the enterprise controls every permission
  const existingReqs = memAccessRequests.get(input.organizationId) || [];
  const seededAccessRequests: AgentAccessRequest[] = [];
  if (existingReqs.length === 0) {
    const starterRequests = [
      {
        requestedTool: 'WhatsAds Bridge (Relais Pub & Studio)',
        scopeDescription: 'Préparation de brouillons pub, accès Studio IA et lecture des stats Worth',
        reason: 'Transformer automatiquement les signaux clients détectés en campagnes WhatsApp Status, TikTok et Meta prêtes à valider.',
        riskClass: 'C' as const,
      },
      {
        requestedTool: 'WhatsApp Business Cloud',
        scopeDescription: 'Réponse rapide aux prospects entrants & envoi de plaquettes PDF',
        reason: 'Contacter en moins de 2 minutes les prospects captés sur vos campagnes avant vos concurrents.',
        riskClass: 'C' as const,
      },
      {
        requestedTool: 'Veille Publique Réseaux & Concurrents',
        scopeDescription: 'Lecture des pages publiques, offres concurrentes et signaux sectoriels',
        reason: 'Identifier les clients insatisfaits de vos concurrents et détecter les pics de demande par ville.',
        riskClass: 'B' as const,
      },
    ];
    for (const r of starterRequests) {
      const created = await createAgentAccessRequest({
        organizationId: input.organizationId,
        agentId: hunterAgent.id,
        agentName: hunterAgent.name,
        ...r,
      });
      seededAccessRequests.push(created);
    }
  }

  return { profile, agentCreated, seededAccessRequests };
}

export async function createAgentAccessRequest(input: {
  organizationId: string;
  agentId?: string | null;
  agentName: string;
  requestedTool: string;
  scopeDescription: string;
  reason: string;
  riskClass?: AgentAccessRequest['riskClass'];
}): Promise<AgentAccessRequest> {
  const reqItem: AgentAccessRequest = {
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    agentId: input.agentId ?? null,
    agentName: input.agentName,
    requestedTool: input.requestedTool,
    scopeDescription: input.scopeDescription,
    reason: input.reason,
    riskClass: input.riskClass || 'C',
    status: 'pending',
    grantedByUserId: null,
    createdAt: new Date().toISOString(),
    resolvedAt: null,
  };

  const list = memAccessRequests.get(input.organizationId) || [];
  list.unshift(reqItem);
  memAccessRequests.set(input.organizationId, list);

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { error } = await admin.from('agent_access_requests').insert({
        id: reqItem.id,
        organization_id: reqItem.organizationId,
        agent_id: reqItem.agentId,
        agent_name: reqItem.agentName,
        requested_tool: reqItem.requestedTool,
        scope_description: reqItem.scopeDescription,
        reason: reqItem.reason,
        risk_class: reqItem.riskClass,
        status: reqItem.status,
        created_at: reqItem.createdAt,
      });
      if (error) {
        console.warn('[RevenueHunter] Échec sauvegarde agent_access_requests:', error.message);
      }
    } catch (err: any) {
      console.warn('[RevenueHunter] Erreur réseau agent_access_requests:', err?.message || err);
    }
  }

  return reqItem;
}

export async function resolveAgentAccessRequest(input: {
  organizationId: string;
  requestId: string;
  decision: 'approved' | 'revoked';
  userId: string;
}): Promise<AgentAccessRequest> {
  const state = await getRevenueHunterState(input.organizationId);
  const target = state.accessRequests.find((r) => r.id === input.requestId);
  if (!target) {
    throw new Error('Demande d’accès introuvable.');
  }
  const nowIso = new Date().toISOString();
  const updated: AgentAccessRequest = {
    ...target,
    status: input.decision,
    grantedByUserId: input.userId,
    resolvedAt: nowIso,
  };

  const nextList = state.accessRequests.map((r) => (r.id === input.requestId ? updated : r));
  memAccessRequests.set(input.organizationId, nextList);

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { error } = await admin
        .from('agent_access_requests')
        .update({
          status: updated.status,
          granted_by_user_id: updated.grantedByUserId,
          resolved_at: updated.resolvedAt,
        })
        .eq('id', updated.id)
        .eq('organization_id', input.organizationId);
      if (error) {
        console.warn('[RevenueHunter] Échec mise à jour agent_access_requests:', error.message);
      }
    } catch (err: any) {
      console.warn('[RevenueHunter] Erreur réseau mise à jour agent_access_requests:', err?.message || err);
    }
  }
  return updated;
}

async function saveProfileExtras(organizationId: string, profile: RevenueHunterProfile): Promise<void> {
  memProfiles.set(organizationId, profile);
  const admin = getSupabaseAdmin();
  if (!admin) return;
  try {
    await admin
      .from('revenue_hunter_profiles')
      .update({
        business_pain_points: profile.businessPainPoints || [],
        objections: profile.objections || [],
        organic_playbook: profile.organicPlaybook || [],
        competitor_duels: profile.competitorDuels || [],
        last_scan_at: profile.lastScanAt ?? null,
        updated_at: profile.updatedAt,
      })
      .eq('organization_id', organizationId);
  } catch {
    // keep in-memory state if migration columns not applied yet
  }
}

export async function runRevenueHunterScan(input: {
  organizationId: string;
  userId: string;
  focusTopic?: string;
  companyDifficulties?: string;
  mode?: 'eco' | 'premium';
}): Promise<{
  leads: RevenueLeadOpportunity[];
  competitorNotes: string;
  organicActions: RevenueHunterOrganicAction[];
}> {
  const [state, policy, memoryDigest] = await Promise.all([
    getRevenueHunterState(input.organizationId),
    getNextGenEconomyPolicy(input.organizationId),
    fetchOrganizationMemoryDigest(input.organizationId).catch(() => ''),
  ]);

  let profile = state.profile;
  if (!profile) {
    const init = await activateAndScanBusinessDna({
      userId: input.userId,
      organizationId: input.organizationId,
      mode: input.mode,
    });
    profile = init.profile;
  }

  const painList = [...(profile.businessPainPoints || [])];
  if (input.companyDifficulties?.trim()) {
    const cleanDiff = input.companyDifficulties.trim().slice(0, 260);
    if (!painList.includes(cleanDiff)) painList.unshift(cleanDiff);
  }

  // Probe public competitor URLs safely (SSRF-protected) when provided
  const competitorSnippets: string[] = [];
  for (const rawUrl of (profile.competitorUrls || []).slice(0, 2)) {
    try {
      await resolveAndValidateSafeHttpsUrl(rawUrl);
      const r = await fetch(rawUrl, {
        headers: { 'User-Agent': 'GeniisRevenueHunter/1.0' },
        signal: AbortSignal.timeout(5000),
      });
      if (r.ok) {
        const html = await r.text();
        const title = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() || '';
        const desc = html.match(/name=["']description["'][^>]*content=["']([^"']+)["']/i)?.[1]?.trim() || '';
        competitorSnippets.push(`${rawUrl} -> Titre: ${title} | Desc: ${desc}`);
      }
    } catch {
      // skip unreachable competitor URL safely
    }
  }

  const activeObjectionsText = (profile.objections || [])
    .filter((o) => o.status === 'active_pivot')
    .slice(0, 4)
    .map((o) => `- Refus pub récent ("${o.topic}") : ${o.reason} | Condition relance : ${o.relanceCondition}`)
    .join('\n');

  const ecoOnly = input.mode === 'eco' ? true : input.mode === 'premium' ? false : policy.isFreePlan;
  const prompt = [
    `Tu es l'Agent Chasseur de Clients & Veille Concurrentielle ULTRA-REDOUTABLE.`,
    `Tu analyses simultanément : (1) les difficultés de l'entreprise, (2) les failles des concurrents, (3) les signaux acheteurs chauds sur le terrain et les réseaux.`,
    `Offre entreprise: ${profile.companyOfferSummary}`,
    `Client idéal (ICP): ${profile.idealCustomerProfile}`,
    `Proposition de valeur: ${profile.valueProposition}`,
    `Pays ciblés: ${profile.targetCountries.join(', ')} | Villes: ${profile.targetCities.join(', ')}`,
    painList.length ? `Difficultés actuelles signalées par l'entreprise:\n- ${painList.slice(0, 4).join('\n- ')}` : '',
    profile.competitorNames.length ? `Concurrents surveillés: ${profile.competitorNames.join(', ')}` : '',
    competitorSnippets.length ? `Signaux web concurrents:\n${competitorSnippets.join('\n')}` : '',
    activeObjectionsText ? `Objections pub actives (respecter les refus pub et privilégier le Plan B organique sur ces points):\n${activeObjectionsText}` : '',
    memoryDigest ? `Mémoire entreprise:\n${memoryDigest.slice(0, 700)}` : '',
    input.focusTopic ? `Objectif prioritaire du scan: ${input.focusTopic}` : '',
    `Génère au format JSON STRICT :`,
    `{`,
    `  "competitorNotes": "diagnostic stratégique ultra-lucide en 2 phrases (difficulté détectée + angle d'attaque concurrentiel)",`,
    `  "opportunities": [ { "sourceType": "intent_signal|competitor_intercept|social_radar", "leadName": "Profil / Segment cible précis", "companyOrHandle": "Canal / Communauté ou Concurrent source", "channel": "WhatsApp Status|TikTok|Facebook|LinkedIn|Google Maps", "country": "BJ", "city": "Cotonou", "intentScore": 89, "estimatedValueMinor": 45000, "needSummary": "Besoin urgent identifié", "competitorWeakness": "Point faible concurrent exploitable", "recommendedPitch": "Message d'approche direct prêt à envoyer", "recommendedWhatsAdsChannel": "whatsapp_status|tiktok|facebook|instagram|telegram|youtube" } ],`,
    `  "organicActions": [ { "title": "Action gratuite à 0 FCFA", "channel": "WhatsApp Direct|Groupes Locaux|Relance Anciens Clients|SEO Google Maps", "actionScript": "Script exact prêt à copier et envoyer aujourd'hui", "expectedImpact": "Ex: 3 à 6 clients potentiels sans budget pub" } ]`,
    `}`,
    `Génère 4 opportunités + 2 actions organiques 0 FCFA.`,
  ]
    .filter(Boolean)
    .join('\n');

  let parsedOpportunities: any[] = [];
  let parsedOrganic: any[] = [];
  let competitorNotes = '';

  try {
    const ai = await generateUnifiedAiTextOrJson({
      organizationId: input.organizationId,
      userId: input.userId,
      prompt,
      jsonMode: true,
      ecoOnly,
      operationLabel: 'Revenue Hunter · Diagnostic & Prospection Ultra-Redoutable',
    });
    const parsed = JSON.parse(ai.text || '{}');
    competitorNotes = String(parsed.competitorNotes || '');
    if (Array.isArray(parsed.opportunities)) parsedOpportunities = parsed.opportunities;
    if (Array.isArray(parsed.organicActions)) parsedOrganic = parsed.organicActions;
  } catch {
    competitorNotes =
      'Diagnostic Chasseur : captez immédiatement les demandes urgentes locales et les clients frustrés par les délais concurrents, tout en relançant vos contacts dormants à 0 FCFA.';
    parsedOpportunities = [
      {
        sourceType: 'competitor_intercept',
        leadName: 'Acheteurs récents insatisfaits des délais de livraison',
        companyOrHandle: profile.competitorNames[0] || 'Commentaires publics concurrents',
        channel: 'Facebook & WhatsApp Status',
        country: profile.targetCountries[0] || 'BJ',
        city: profile.targetCities[0] || 'Cotonou',
        intentScore: 91,
        estimatedValueMinor: 50000,
        needSummary: `Prospects cherchant une alternative fiable dans le secteur ${profile.targetSectors[0] || 'services'}.`,
        competitorWeakness: 'Délais de réponse longs et manque de transparence tarifaire.',
        recommendedPitch: `Bonjour ! Nous garantissons ${profile.valueProposition.slice(0, 120)} — réponse immédiate et devis clair aujourd’hui.`,
        recommendedWhatsAdsChannel: 'whatsapp_status',
      },
      {
        sourceType: 'intent_signal',
        leadName: 'PME & porteurs de projets en phase de lancement',
        companyOrHandle: 'Communautés Telegram & TikTok Business',
        channel: 'TikTok & Telegram',
        country: profile.targetCountries[0] || 'BJ',
        city: profile.targetCities[0] || 'Cotonou',
        intentScore: 86,
        estimatedValueMinor: 35000,
        needSummary: 'Demande active de prestataires clés en main avec preuve sociale locale.',
        competitorWeakness: 'Offres concurrentes trop rigides pour les PME.',
        recommendedPitch: `Découvrez comment obtenir un résultat rapide sans friction grâce à notre offre dédiée.`,
        recommendedWhatsAdsChannel: 'tiktok',
      },
    ];
    parsedOrganic = [
      {
        title: 'Relance directe de 10 anciens prospects/clients WhatsApp (0 FCFA)',
        channel: 'WhatsApp Direct',
        actionScript: `Bonjour [Prénom], nous ouvrons 5 créneaux prioritaires cette semaine sur ${profile.companyOfferSummary.slice(0, 80)} avec livraison rapide. Souhaitez-vous que je vous réserve une place ?`,
        expectedImpact: '2 à 4 réponses chaudes dès aujourd’hui sans budget pub',
      },
      {
        title: 'Post preuve sociale & offre flash dans 3 groupes locaux',
        channel: 'Facebook Groupes / Statut WhatsApp',
        actionScript: `Disponible aujourd’hui à ${profile.targetCities[0] || 'votre ville'} : ${profile.valueProposition.slice(0, 110)}. Écrivez "DEVIS" en message privé pour votre tarif immédiat.`,
        expectedImpact: 'Visibilité organique ciblée 0 FCFA',
      },
    ];
  }

  const validChannels: WhatsAdsChannelType[] = [
    'whatsapp_status',
    'whatsapp_channel',
    'tiktok',
    'youtube',
    'facebook',
    'instagram',
    'telegram',
    'web_partner',
  ];

  const createdLeads: RevenueLeadOpportunity[] = parsedOpportunities.slice(0, 6).map((item) => {
    const chRaw = String(item.recommendedWhatsAdsChannel || 'whatsapp_status') as WhatsAdsChannelType;
    return {
      id: crypto.randomUUID(),
      organizationId: input.organizationId,
      sourceType:
        item.sourceType === 'competitor_intercept' || item.sourceType === 'social_radar'
          ? item.sourceType
          : 'intent_signal',
      leadName: String(item.leadName || 'Segment prospect identifié').slice(0, 160),
      companyOrHandle: String(item.companyOrHandle || 'Radar Social & Web').slice(0, 140),
      channel: String(item.channel || 'WhatsApp Status').slice(0, 80),
      country: String(item.country || profile!.targetCountries[0] || 'BJ').slice(0, 8),
      city: item.city ? String(item.city).slice(0, 80) : null,
      intentScore: Math.max(50, Math.min(99, Number(item.intentScore || 85))),
      needSummary: String(item.needSummary || '').slice(0, 400),
      competitorWeakness: item.competitorWeakness ? String(item.competitorWeakness).slice(0, 300) : null,
      recommendedPitch: String(item.recommendedPitch || '').slice(0, 500),
      recommendedWhatsAdsChannel: validChannels.includes(chRaw) ? chRaw : 'whatsapp_status',
      status: 'new',
      estimatedValueMinor: Math.max(0, Math.round(Number(item.estimatedValueMinor || 25000))),
      wonRevenueMinor: 0,
      createdAt: new Date().toISOString(),
    };
  });

  const nowIso = new Date().toISOString();
  const organicActions: RevenueHunterOrganicAction[] = parsedOrganic.slice(0, 4).map((item) => ({
    id: crypto.randomUUID(),
    title: String(item.title || 'Action prospection directe 0 FCFA').slice(0, 160),
    channel: String(item.channel || 'WhatsApp Direct').slice(0, 80),
    actionScript: String(item.actionScript || '').slice(0, 600),
    expectedImpact: String(item.expectedImpact || 'Acquisition directe sans budget pub').slice(0, 180),
    status: 'ready',
    createdAt: nowIso,
  }));

  const existing = memLeads.get(input.organizationId) || [];
  memLeads.set(input.organizationId, [...createdLeads, ...existing].slice(0, 50));

  profile = {
    ...profile,
    businessPainPoints: painList.slice(0, 8),
    organicPlaybook: [...organicActions, ...(profile.organicPlaybook || [])].slice(0, 15),
    lastScanAt: nowIso,
    updatedAt: nowIso,
  };
  await saveProfileExtras(input.organizationId, profile);

  const admin = getSupabaseAdmin();
  if (admin && createdLeads.length > 0) {
    try {
      await admin.from('revenue_lead_opportunities').insert(
        createdLeads.map((l) => ({
          id: l.id,
          organization_id: l.organizationId,
          source_type: l.sourceType,
          lead_name: l.leadName,
          company_or_handle: l.companyOrHandle,
          channel: l.channel,
          country: l.country,
          city: l.city,
          intent_score: l.intentScore,
          need_summary: l.needSummary,
          competitor_weakness: l.competitorWeakness,
          recommended_pitch: l.recommendedPitch,
          recommended_whatsads_channel: l.recommendedWhatsAdsChannel,
          status: l.status,
          estimated_value_minor: l.estimatedValueMinor || 0,
          won_revenue_minor: l.wonRevenueMinor || 0,
          created_at: l.createdAt,
        })),
      );
    } catch {
      // keep memory store
    }
  }

  return { leads: createdLeads, competitorNotes, organicActions };
}

export async function updateLeadStatus(
  organizationId: string,
  leadId: string,
  status: RevenueLeadOpportunity['status'],
  wonRevenueMinor?: number,
): Promise<RevenueLeadOpportunity> {
  const state = await getRevenueHunterState(organizationId);
  const list: RevenueLeadOpportunity[] = [...state.leads];
  const idx = list.findIndex((l: RevenueLeadOpportunity) => l.id === leadId);
  if (idx < 0) throw new Error('Opportunité introuvable.');

  const resolvedWonRevenue =
    status === 'won'
      ? Math.max(0, Math.round(Number(wonRevenueMinor ?? list[idx].wonRevenueMinor ?? list[idx].estimatedValueMinor ?? 0)))
      : list[idx].wonRevenueMinor ?? 0;

  const updated = { ...list[idx], status, wonRevenueMinor: resolvedWonRevenue };
  list[idx] = updated;
  memLeads.set(organizationId, list);
  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      await admin
        .from('revenue_lead_opportunities')
        .update({ status, won_revenue_minor: resolvedWonRevenue })
        .eq('id', leadId)
        .eq('organization_id', organizationId);
    } catch {
      // ignore
    }
  }
  return updated;
}

export async function recordWhatsAdsObjectionAndPivot(input: {
  organizationId: string;
  userId: string;
  topic?: string;
  reason?: string;
  mode?: 'eco' | 'premium';
}): Promise<{
  objection: RevenueHunterObjection;
  organicActions: RevenueHunterOrganicAction[];
  hunterMessage: string;
}> {
  const [state, policy] = await Promise.all([
    getRevenueHunterState(input.organizationId),
    getNextGenEconomyPolicy(input.organizationId),
  ]);
  let profile = state.profile;
  if (!profile) {
    const init = await activateAndScanBusinessDna({
      userId: input.userId,
      organizationId: input.organizationId,
      mode: input.mode,
    });
    profile = init.profile;
  }

  const topic = (input.topic || 'Campagne publicitaire WhatsAds').trim().slice(0, 140);
  const reason = (input.reason || 'Pas de budget publicitaire pour le moment').trim().slice(0, 260);
  const ecoOnly = input.mode === 'eco' ? true : input.mode === 'premium' ? false : policy.isFreePlan;

  let parsedOrganic: any[] = [];
  let relanceCondition = 'Dès qu’un concurrent lance une promo ou que 5+ prospects chauds demandent l’offre.';
  let hunterMessage =
    'Compris Patron : je mets la publicité payante en pause sur cette proposition, mais je ne m’arrête jamais de chasser. Voici 3 actions gratuites (0 FCFA) prêtes dès maintenant !';

  try {
    const ai = await generateUnifiedAiTextOrJson({
      organizationId: input.organizationId,
      userId: input.userId,
      prompt: [
        `Le patron vient de dire NON à la publicité payante sur "${topic}" (Raison : "${reason}").`,
        `Entreprise : ${profile.companyOfferSummary} | Cible : ${profile.idealCustomerProfile} | Villes : ${profile.targetCities.join(', ')}`,
        `En tant que Chasseur de Clients implacable, tu RESPECTES son refus sur la pub payante, mais tu bascules IMMEDIATEMENT sur un Plan B 100% GRATUIT (0 FCFA) pour continuer à lui ramener des clients cette semaine.`,
        `Retourne un JSON STRICT :`,
        `{ "hunterMessage": "Réponse courte et déterminée (2 phrases)", "relanceCondition": "Condition factuelle précise à surveiller avant de reproposer une micro-pub plus tard", "organicActions": [ { "title": "Action 0 FCFA", "channel": "WhatsApp Direct|Relance Devis|Groupes Locaux|Google Maps/SEO", "actionScript": "Message complet prêt à copier/envoyer", "expectedImpact": "Impact réaliste" } ] }`,
      ].join('\n'),
      jsonMode: true,
      ecoOnly,
      operationLabel: 'Revenue Hunter · Pivot Plan B 0 FCFA',
    });
    const parsed = JSON.parse(ai.text || '{}');
    if (parsed.hunterMessage) hunterMessage = String(parsed.hunterMessage);
    if (parsed.relanceCondition) relanceCondition = String(parsed.relanceCondition);
    if (Array.isArray(parsed.organicActions)) parsedOrganic = parsed.organicActions;
  } catch {
    parsedOrganic = [
      {
        title: 'Relance WhatsApp 1-à-1 des contacts tièdes (0 FCFA)',
        channel: 'WhatsApp Direct',
        actionScript: `Bonjour ! Nous avons une disponibilité immédiate cette semaine pour ${profile.companyOfferSummary.slice(0, 90)}. Voulez-vous un devis rapide aujourd’hui ?`,
        expectedImpact: '2 à 5 retours rapides sans dépenser 1 FCFA en pub',
      },
      {
        title: 'Message de parrainage clients satisfaits (0 FCFA)',
        channel: 'WhatsApp / SMS',
        actionScript: `Merci encore pour votre confiance ! Si vous connaissez un collègue ou proche qui a besoin de ${profile.companyOfferSummary.slice(0, 70)}, transmettez-lui ce message : nous lui offrons un avantage VIP de votre part.`,
        expectedImpact: '1 à 3 prospects ultra-chauds par recommandation',
      },
      {
        title: 'Publication Statut WhatsApp & Groupes locaux (0 FCFA)',
        channel: 'Statut WhatsApp & Communautés',
        actionScript: `Offre du jour (${profile.targetCities[0] || 'local'}) : ${profile.valueProposition.slice(0, 120)}. Répondez "INFO" ici pour recevoir les tarifs en 1 minute.`,
        expectedImpact: 'Visibilité gratuite auprès de votre réseau existant',
      },
    ];
  }

  const nowIso = new Date().toISOString();
  const organicActions: RevenueHunterOrganicAction[] = parsedOrganic.slice(0, 3).map((a) => ({
    id: crypto.randomUUID(),
    title: String(a.title || 'Action Chasseur 0 FCFA').slice(0, 160),
    channel: String(a.channel || 'WhatsApp Direct').slice(0, 80),
    actionScript: String(a.actionScript || '').slice(0, 600),
    expectedImpact: String(a.expectedImpact || 'Acquisition directe gratuite').slice(0, 180),
    status: 'ready',
    createdAt: nowIso,
  }));

  const objection: RevenueHunterObjection = {
    id: crypto.randomUUID(),
    topic,
    reason,
    relanceCondition,
    status: 'active_pivot',
    organicActionsCount: organicActions.length,
    createdAt: nowIso,
  };

  profile = {
    ...profile,
    objections: [objection, ...(profile.objections || [])].slice(0, 15),
    organicPlaybook: [...organicActions, ...(profile.organicPlaybook || [])].slice(0, 20),
    updatedAt: nowIso,
  };
  await saveProfileExtras(input.organizationId, profile);

  return { objection, organicActions, hunterMessage };
}

export async function toggleOrganicActionStatus(
  organizationId: string,
  actionId: string,
  status: 'ready' | 'done',
): Promise<RevenueHunterOrganicAction[]> {
  const state = await getRevenueHunterState(organizationId);
  if (!state.profile) throw new Error('Activez d’abord l’Agent Chasseur.');
  const nextList = (state.profile.organicPlaybook || []).map((item) =>
    item.id === actionId ? { ...item, status } : item,
  );
  const updatedProfile: RevenueHunterProfile = {
    ...state.profile,
    organicPlaybook: nextList,
    updatedAt: new Date().toISOString(),
  };
  await saveProfileExtras(organizationId, updatedProfile);
  return nextList;
}

export async function runCompetitorDuel(input: {
  organizationId: string;
  userId: string;
  competitorName: string;
  competitorUrl?: string;
  mode?: 'eco' | 'premium';
}): Promise<RevenueHunterCompetitorDuel> {
  const [state, policy] = await Promise.all([
    getRevenueHunterState(input.organizationId),
    getNextGenEconomyPolicy(input.organizationId),
  ]);
  let profile = state.profile;
  if (!profile) {
    const init = await activateAndScanBusinessDna({
      userId: input.userId,
      organizationId: input.organizationId,
      mode: input.mode,
    });
    profile = init.profile;
  }

  let scrapedSnippet = '';
  if (input.competitorUrl?.trim()) {
    try {
      await resolveAndValidateSafeHttpsUrl(input.competitorUrl.trim());
      const r = await fetch(input.competitorUrl.trim(), {
        headers: { 'User-Agent': 'GeniisCompetitorDuel/1.0' },
        signal: AbortSignal.timeout(6000),
      });
      if (r.ok) {
        const html = await r.text();
        const title = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() || '';
        const desc = html.match(/name=["']description["'][^>]*content=["']([^"']+)["']/i)?.[1]?.trim() || '';
        scrapedSnippet = `Page analysée (${input.competitorUrl}) : Titre="${title}" | Description="${desc}"`;
      }
    } catch {
      // safe fallback
    }
  }

  const ecoOnly = input.mode === 'eco' ? true : input.mode === 'premium' ? false : policy.isFreePlan;
  let duelPayload: any = {};

  try {
    const ai = await generateUnifiedAiTextOrJson({
      organizationId: input.organizationId,
      userId: input.userId,
      prompt: [
        `Tu prépares un DUEL CONCURRENTIEL CHIRURGICAL pour battre "${input.competitorName}".`,
        `Notre offre : ${profile.companyOfferSummary} | Valeur : ${profile.valueProposition} | Cible : ${profile.idealCustomerProfile}`,
        scrapedSnippet || `Concurrent ciblé : ${input.competitorName}`,
        `Génère un JSON STRICT :`,
        `{ "detectedWeaknesses": "2 faiblesses commerciales ou UX fréquentes de ce concurrent", "counterOffer": "Contre-offre irrésistible qui capture ses clients mécontents sans casser la marge", "adHeadline": "Accroche choc WhatsAds (<70 car.)", "adBody": "Texte d'annonce WhatsAds percutant avec appel à l'action WhatsApp", "recommendedChannel": "whatsapp_status|tiktok|facebook|instagram" }`,
      ].join('\n'),
      jsonMode: true,
      ecoOnly,
      operationLabel: 'Revenue Hunter · Duel Concurrentiel 1-Lien',
    });
    duelPayload = JSON.parse(ai.text || '{}');
  } catch {
    duelPayload = {
      detectedWeaknesses: 'Délais de réponse lents, peu de flexibilité sur les petites commandes et manque d’accompagnement direct.',
      counterOffer: 'Devis clair en 5 min sur WhatsApp + livraison prioritaire garantie + satisfaction suivie.',
      adHeadline: `Marre d’attendre ? Passez au service express garanti`,
      adBody: `Vous cherchez une alternative plus rapide et fiable que ${input.competitorName} ? Écrivez-nous sur WhatsApp pour votre offre immédiate.`,
      recommendedChannel: 'whatsapp_status',
    };
  }

  const validChannels: WhatsAdsChannelType[] = ['whatsapp_status', 'whatsapp_channel', 'tiktok', 'facebook', 'instagram', 'youtube', 'telegram', 'web_partner'];
  const recCh = String(duelPayload.recommendedChannel || 'whatsapp_status') as WhatsAdsChannelType;

  const duel: RevenueHunterCompetitorDuel = {
    id: crypto.randomUUID(),
    competitorName: input.competitorName.trim() || 'Concurrent ciblé',
    competitorUrl: input.competitorUrl?.trim() || null,
    detectedWeaknesses: String(duelPayload.detectedWeaknesses || ''),
    counterOffer: String(duelPayload.counterOffer || ''),
    adHeadline: String(duelPayload.adHeadline || `Alternative supérieure à ${input.competitorName}`).slice(0, 120),
    adBody: String(duelPayload.adBody || '').slice(0, 500),
    recommendedChannel: validChannels.includes(recCh) ? recCh : 'whatsapp_status',
    createdAt: new Date().toISOString(),
  };

  profile = {
    ...profile,
    competitorDuels: [duel, ...(profile.competitorDuels || [])].slice(0, 10),
    updatedAt: duel.createdAt,
  };
  await saveProfileExtras(input.organizationId, profile);
  return duel;
}

export async function generateDormantStockFlash(input: {
  organizationId: string;
  userId: string;
  stockOrSlowOffer: string;
  discountOrBonus?: string;
  city?: string;
  mode?: 'eco' | 'premium';
}): Promise<{
  title: string;
  headline: string;
  bodyText: string;
  channelType: WhatsAdsChannelType;
  targetCity: string;
  organicPitch: string;
}> {
  const [state, policy] = await Promise.all([
    getRevenueHunterState(input.organizationId),
    getNextGenEconomyPolicy(input.organizationId),
  ]);
  const ecoOnly = input.mode === 'eco' ? true : input.mode === 'premium' ? false : policy.isFreePlan;
  const city = (input.city || state.profile?.targetCities?.[0] || 'Cotonou').trim();
  const bonus = (input.discountOrBonus || '-20% pendant 48h ou livraison offerte').trim();

  try {
    const ai = await generateUnifiedAiTextOrJson({
      organizationId: input.organizationId,
      userId: input.userId,
      prompt: [
        `Transforme ce stock dormant ou service sous-vendu en OFFRE FLASH 48H rentable pour générer du cash immédiat.`,
        `Produit / Stock : ${input.stockOrSlowOffer}`,
        `Avantage / Remise : ${bonus} | Ville : ${city}`,
        `Retourne un JSON STRICT :`,
        `{ "title": "Titre interne campagne", "headline": "Accroche choc 48h (<70 car.)", "bodyText": "Texte pub WhatsAds urgent et rassurant avec CTA WhatsApp", "channelType": "whatsapp_status|facebook|tiktok", "organicPitch": "Message gratuit à envoyer aux anciens clients sur WhatsApp" }`,
      ].join('\n'),
      jsonMode: true,
      ecoOnly,
      operationLabel: 'Revenue Hunter · Stock Dormant -> Cash 48h',
    });
    const p = JSON.parse(ai.text || '{}');
    return {
      title: String(p.title || `Offre Flash 48h · ${input.stockOrSlowOffer}`).slice(0, 120),
      headline: String(p.headline || `Déstockage Express 48h : ${bonus}`).slice(0, 100),
      bodyText: String(p.bodyText || `Profitez de ${input.stockOrSlowOffer} (${bonus}) uniquement pendant 48h à ${city}. Commandez vite sur WhatsApp !`),
      channelType: (['whatsapp_status', 'facebook', 'tiktok', 'instagram'].includes(p.channelType) ? p.channelType : 'whatsapp_status') as WhatsAdsChannelType,
      targetCity: city,
      organicPitch: String(p.organicPitch || `Bonjour ! Offre Flash 48h exceptionnelle sur ${input.stockOrSlowOffer} (${bonus}). Quantité limitée !`),
    };
  } catch {
    return {
      title: `Offre Flash 48h · ${input.stockOrSlowOffer}`,
      headline: `Flash 48h à ${city} : ${bonus}`,
      bodyText: `${input.stockOrSlowOffer} disponible en quantité limitée à ${city} avec ${bonus}. Réservez directement sur WhatsApp !`,
      channelType: 'whatsapp_status',
      targetCity: city,
      organicPitch: `Bonjour ! Offre Flash 48h sur ${input.stockOrSlowOffer} (${bonus}) à ${city}. Répondez "FLASH" pour réserver !`,
    };
  }
}

export async function generateExpressZeroJargonLaunch(input: {
  organizationId: string;
  userId: string;
  plainNeed: string;
  cityOrArea?: string;
  mode?: 'eco' | 'premium';
}): Promise<{
  title: string;
  headline: string;
  bodyText: string;
  channelType: WhatsAdsChannelType;
  targetCity: string;
  freePitch: string;
  simpleAdvice: string;
}> {
  const [state, policy] = await Promise.all([
    getRevenueHunterState(input.organizationId),
    getNextGenEconomyPolicy(input.organizationId),
  ]);
  const ecoOnly = input.mode === 'eco' ? true : input.mode === 'premium' ? false : policy.isFreePlan;
  const city = (input.cityOrArea || state.profile?.targetCities?.[0] || 'Votre ville').trim();

  try {
    const ai = await generateUnifiedAiTextOrJson({
      organizationId: input.organizationId,
      userId: input.userId,
      prompt: [
        `Un particulier ou commerçant te décrit son activité sans aucun jargon marketing :`,
        `"${input.plainNeed}" (Zone : ${city})`,
        `Prépare-lui en langage ULTRA SIMPLE (zéro terme technique comme CPV/CPC/ROI) :`,
        `JSON STRICT :`,
        `{ "title": "Nom simple de l'annonce", "headline": "Accroche directe pour attirer des clients (<65 car.)", "bodyText": "Texte chaleureux et convaincant qui donne envie d'écrire sur WhatsApp", "channelType": "whatsapp_status|tiktok|facebook", "freePitch": "Texte gratuit à poster dès aujourd'hui en statut WhatsApp", "simpleAdvice": "1 conseil pratique en 1 phrase simple pour convertir les premiers appels" }`,
      ].join('\n'),
      jsonMode: true,
      ecoOnly,
      operationLabel: 'Revenue Hunter · Express Zéro Jargon',
    });
    const p = JSON.parse(ai.text || '{}');
    return {
      title: String(p.title || `Clients Express · ${city}`).slice(0, 100),
      headline: String(p.headline || `Service disponible aujourd’hui à ${city}`).slice(0, 90),
      bodyText: String(p.bodyText || `${input.plainNeed} à ${city}. Réponse rapide et devis gratuit sur WhatsApp !`),
      channelType: (['whatsapp_status', 'tiktok', 'facebook', 'instagram'].includes(p.channelType) ? p.channelType : 'whatsapp_status') as WhatsAdsChannelType,
      targetCity: city,
      freePitch: String(p.freePitch || `${input.plainNeed} sur ${city} — écrivez-moi en privé maintenant pour réserver !`),
      simpleAdvice: String(p.simpleAdvice || 'Ajoutez 1 photo réelle de votre travail ou produit et répondez en moins de 5 minutes sur WhatsApp.'),
    };
  } catch {
    return {
      title: `Clients Express · ${city}`,
      headline: `${input.plainNeed.slice(0, 48)} à ${city}`,
      bodyText: `${input.plainNeed} sur ${city}. Contact direct sur WhatsApp pour commander ou réserver dès aujourd’hui !`,
      channelType: 'whatsapp_status',
      targetCity: city,
      freePitch: `${input.plainNeed} à ${city} — places disponibles cette semaine, écrivez-moi directement !`,
      simpleAdvice: 'Publiez aussi ce texte dans votre Statut WhatsApp et demandez à 5 proches de le partager.',
    };
  }
}

// ==================== DUAL-STUDIO & WHATSADS CAMPAIGN BRIDGE ====================

function buildSvgCreativePoster(params: {
  headline: string;
  bodyText: string;
  channelType: WhatsAdsChannelType;
  aspectRatio: string;
}): string {
  const w = params.aspectRatio === '9:16' ? 540 : params.aspectRatio === '4:5' ? 640 : 800;
  const h = params.aspectRatio === '9:16' ? 960 : params.aspectRatio === '4:5' ? 800 : 450;
  const safeHead = params.headline.replace(/[<>&"']/g, '').slice(0, 68);
  const safeBody = params.bodyText.replace(/[<>&"']/g, '').slice(0, 140);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#064e3b"/>
        <stop offset="55%" stop-color="#0f172a"/>
        <stop offset="100%" stop-color="#0284c7"/>
      </linearGradient>
    </defs>
    <rect width="${w}" height="${h}" fill="url(#bg)"/>
    <rect x="36" y="36" width="${w - 72}" height="${h - 72}" rx="28" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2"/>
    <text x="64" y="108" fill="#34d399" font-family="Plus Jakarta Sans, sans-serif" font-size="22" font-weight="700">WHATSADS · ${params.channelType.toUpperCase()}</text>
    <foreignObject x="64" y="145" width="${w - 128}" height="${Math.round(h * 0.42)}">
      <div xmlns="http://www.w3.org/1999/xhtml" style="color:#ffffff;font-family:Plus Jakarta Sans,sans-serif;font-size:${w < 600 ? 36 : 42}px;font-weight:800;line-height:1.18;">${safeHead}</div>
    </foreignObject>
    <foreignObject x="64" y="${Math.round(h * 0.56)}" width="${w - 128}" height="${Math.round(h * 0.25)}">
      <div xmlns="http://www.w3.org/1999/xhtml" style="color:#e2e8f0;font-family:DM Sans,sans-serif;font-size:22px;line-height:1.45;">${safeBody}</div>
    </foreignObject>
    <rect x="64" y="${h - 130}" width="260" height="56" rx="14" fill="#10b981"/>
    <text x="194" y="${h - 94}" text-anchor="middle" fill="#022c22" font-family="Plus Jakarta Sans, sans-serif" font-size="20" font-weight="700">DÉCOUVRIR L'OFFRE</text>
  </svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

export async function generateDualStudioCreative(input: {
  organizationId: string;
  userId: string;
  channelType: WhatsAdsChannelType;
  studioSource: 'whatsads_ai_studio' | 'geniis_agent_creative';
  creativeFormat: 'image_poster' | 'product_animation' | 'video_ad';
  productOrOffer: string;
  targetAudience?: string;
  mode?: 'eco' | 'premium';
}): Promise<WhatsAdsStudioRenderResult> {
  const aspectRatio = CHANNEL_ASPECT_RATIOS[input.channelType] || '9:16';
  const [policy, conn] = await Promise.all([
    getNextGenEconomyPolicy(input.organizationId),
    getWhatsAdsConnectionStatus(input.organizationId, false),
  ]);
  const ecoOnly = input.mode === 'eco' ? true : input.mode === 'premium' ? false : policy.isFreePlan;

  let headline = input.productOrOffer.slice(0, 60);
  let bodyText = `Offre ciblée pour ${input.targetAudience || 'vos futurs clients'} sur ${input.channelType}.`;
  let visualPrompt = `Publicité haute conversion (${aspectRatio}) pour ${input.productOrOffer}`;

  try {
    const ai = await generateUnifiedAiTextOrJson({
      organizationId: input.organizationId,
      userId: input.userId,
      prompt: [
        `Tu es Directeur Artistique Publicitaire pour le canal ${input.channelType} (format ${aspectRatio}, type ${input.creativeFormat}).`,
        `Produit/Offre: ${input.productOrOffer}`,
        input.targetAudience ? `Cible: ${input.targetAudience}` : '',
        `Réponds en JSON STRICT: { "headline": "accroche max 55 car.", "bodyText": "texte publicitaire persuasif max 140 car.", "visualPrompt": "prompt créatif détaillé adapté au format ${aspectRatio}" }`,
      ]
        .filter(Boolean)
        .join('\n'),
      jsonMode: true,
      ecoOnly,
      operationLabel: 'WhatsAds Dual-Studio · Copy & Direction Artistique',
    });
    const parsed = JSON.parse(ai.text || '{}');
    headline = String(parsed.headline || headline).slice(0, 80);
    bodyText = String(parsed.bodyText || bodyText).slice(0, 220);
    visualPrompt = String(parsed.visualPrompt || visualPrompt).slice(0, 500);
  } catch {
    // resilient local fallback copy above
  }

  // If WhatsAds is connected and studioSource is whatsads_ai_studio, attempt direct WhatsAds AI Studio render
  if (input.studioSource === 'whatsads_ai_studio' && conn.connected) {
    try {
      const bridgeBody = JSON.stringify({
        channelType: input.channelType,
        format: input.creativeFormat,
        aspectRatio,
        productOrOffer: input.productOrOffer,
        targetAudience: input.targetAudience || '',
        prompt: visualPrompt,
        headline,
        bodyText,
        geniisOrganizationId: input.organizationId,
      });
      const secret = (process.env['WHATSADS_CLIENT_SECRET'] || '').trim();
      const sig = secret ? computeWhatsAdsHmac(secret, bridgeBody) : '';

      const studioResp = await fetchWhatsAdsWithAuth(
        input.organizationId,
        conn.baseUrl,
        '/api/v1/bridge/geniis/studio/generate',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(sig ? { 'X-Geniis-Signature': sig } : {}),
          },
          body: bridgeBody,
          signal: AbortSignal.timeout(15_000),
        },
      );

      if (studioResp && studioResp.ok) {
        const sj: any = await studioResp.json().catch(() => ({}));
        const nextHead = sj?.headline ? String(sj.headline) : headline;
        const nextBody = sj?.bodyText ? String(sj.bodyText) : bodyText;
        const nextRatio = sj?.aspectRatio ? String(sj.aspectRatio) : aspectRatio;
        return {
          source: 'whatsads_ai_studio',
          assetId: sj?.assetId || sj?.asset?.id || null,
          mediaUrl: sj?.mediaUrl || sj?.previewUrl || sj?.asset?.url || null,
          previewSvgDataUrl: buildSvgCreativePoster({
            headline: nextHead,
            bodyText: nextBody,
            channelType: input.channelType,
            aspectRatio: nextRatio,
          }),
          adaptedAspectRatio: nextRatio,
          channelType: input.channelType,
          headline: nextHead,
          bodyText: nextBody,
          visualPrompt,
          message: 'Création générée nativement par le Studio IA WhatsAds au format du réseau choisi.',
        };
      }
    } catch {
      // fallback cleanly to blueprint preview below
    }
  }

  return {
    source: 'geniis_studio_blueprint',
    assetId: null,
    mediaUrl: null,
    previewSvgDataUrl: buildSvgCreativePoster({
      headline,
      bodyText,
      channelType: input.channelType,
      aspectRatio,
    }),
    adaptedAspectRatio: aspectRatio,
    channelType: input.channelType,
    headline,
    bodyText,
    visualPrompt,
    message:
      input.studioSource === 'whatsads_ai_studio'
        ? `Maquette prête (format ${aspectRatio}). Connectez votre compte WhatsAds (OAuth 1 clic) pour lancer le rendu direct dans le Studio IA WhatsAds.`
        : `Visuel & script publicitaire Geniis prêts au format natif ${aspectRatio} (${input.channelType}).`,
  };
}

export async function prepareWhatsAdsCampaignAndCheckout(input: {
  organizationId: string;
  title: string;
  objective?: string;
  channelType: WhatsAdsChannelType;
  billingModel?: 'CPV' | 'CPC' | 'CPA';
  targetCountries: string[];
  targetCity?: string;
  ageBracket?: string;
  gender?: string;
  interest?: string;
  headline: string;
  bodyText: string;
  mediaUrl?: string;
  targetUrl?: string;
  externalRef?: string;
  studioSource: 'whatsads_ai_studio' | 'geniis_agent_creative';
  aiStudioAssetId?: string | null;
}): Promise<{
  campaign: WhatsAdsBridgeCampaign;
  pricingResolved: boolean;
  bridgeMode: 'whatsads_native_bridge' | 'whatsads_draft_fallback' | 'local_preview';
  warning?: string;
}> {
  const conn = await getWhatsAdsConnectionStatus(input.organizationId, false);
  const safeBase = (conn.baseUrl || getWhatsAdsBaseUrl()).replace(/\/+$/, '');
  await resolveAndValidateSafeHttpsUrl(safeBase);

  let draftId: string | null = null;
  let intentId: string | null = null;
  let checkoutUrl: string | null = buildWhatsAdsUtmUrl({
    baseUrl: safeBase,
    path: '/advertiser/campaigns/new',
    organizationId: input.organizationId,
    agentRole: 'revenue_hunter',
  });
  let estimatedCostMinor = 0;
  let currency = conn.currency || 'XOF';
  let worthPrediction: WhatsAdsWorthPrediction | null = null;
  let pricingResolved = false;
  let bridgeMode: 'whatsads_native_bridge' | 'whatsads_draft_fallback' | 'local_preview' = 'local_preview';
  let warning: string | undefined;

  const token = conn.connected
    ? await getValidWhatsAdsAccessToken(input.organizationId, safeBase)
    : '';

  // 1) Resolve real WhatsAds pricing publicly or via token
  try {
    const priceResp = await fetch(`${safeBase}/api/v1/campaigns/pricing/resolve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        countryCode: input.targetCountries[0] || 'BJ',
        targetCountries: input.targetCountries,
        billingCurrency: currency,
        city: input.targetCity || '',
        ageBracket: input.ageBracket || 'all',
        gender: input.gender || 'all',
        interest: input.interest || '',
        channelType: input.channelType,
        billingModel: input.billingModel || 'CPV',
        isAgency: false,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (priceResp.ok) {
      const pj: any = await priceResp.json().catch(() => ({}));
      const resolvedVal = Number(
        pj?.recommendedBudgetMinor || pj?.effectiveRateMinor || pj?.unitPriceMinor || 0,
      );
      if (resolvedVal > 0) {
        estimatedCostMinor = resolvedVal;
        currency = String(pj?.currency || currency);
        pricingResolved = true;
      }
    }
  } catch {
    // non-blocking
  }

  // 2) Attempt native WhatsAds Bridge prepare-campaign endpoint
  if (token) {
    const bridgePayload = {
      title: input.title,
      objective: input.objective || 'traffic',
      channelType: input.channelType,
      billingModel: input.billingModel || 'CPV',
      targetCountries: input.targetCountries,
      city: input.targetCity || '',
      ageBracket: input.ageBracket || 'all',
      gender: input.gender || 'all',
      interest: input.interest || '',
      creative: {
        headline: input.headline,
        bodyText: input.bodyText,
        mediaUrl: input.mediaUrl || null,
        aiStudioAssetId: input.aiStudioAssetId || null,
      },
      ...(input.targetUrl ? { targetUrl: input.targetUrl } : {}),
      ...(input.externalRef ? { externalRef: input.externalRef } : {}),
      geniisOrganizationId: input.organizationId,
      webhookCallbackUrl: getWhatsAdsWebhookUri(input.organizationId),
    };

    try {
      const raw = JSON.stringify(bridgePayload);
      const secret = (process.env['WHATSADS_CLIENT_SECRET'] || '').trim();
      const sig = secret ? computeWhatsAdsHmac(secret, raw) : '';

      const resp = await fetchWhatsAdsWithAuth(
        input.organizationId,
        safeBase,
        '/api/v1/bridge/geniis/prepare-campaign',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(sig ? { 'X-Geniis-Signature': sig } : {}),
          },
          body: raw,
          signal: AbortSignal.timeout(12_000),
        },
      );

      if (resp && resp.ok) {
        const bj: any = await resp.json().catch(() => ({}));
        draftId = bj?.draftId ? String(bj.draftId) : null;
        intentId = bj?.intentId ? String(bj.intentId) : null;
        checkoutUrl = bj?.checkoutUrl
          ? String(bj.checkoutUrl)
          : intentId
            ? `${safeBase}/bridge/checkout?intent=${encodeURIComponent(intentId)}`
            : draftId
              ? `${safeBase}/bridge/checkout?draftId=${encodeURIComponent(draftId)}`
              : checkoutUrl;
        if (bj?.estimatedCostMinor) estimatedCostMinor = Number(bj.estimatedCostMinor);
        if (bj?.currency) currency = String(bj.currency);
        if (bj?.worthPrediction && typeof bj.worthPrediction === 'object') {
          worthPrediction = {
            estimatedViews: Number(bj.worthPrediction.estimatedViews || 0),
            estimatedClicks: Number(bj.worthPrediction.estimatedClicks || 0),
            confidenceScore: Number(bj.worthPrediction.confidenceScore || 0),
          };
        }
        bridgeMode = 'whatsads_native_bridge';
      } else {
        // Fallback: try creating a standard draft directly on WhatsAds /api/v1/campaigns/drafts
        const draftResp = await fetchWhatsAdsWithAuth(
          input.organizationId,
          safeBase,
          '/api/v1/campaigns/drafts',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'WhatsAds-SPA',
            },
            body: JSON.stringify({
              mode: 'quick',
              current_step: 3,
              payload: {
                title: input.title,
                objective: input.objective || 'traffic',
                channelType: input.channelType,
                billingModel: input.billingModel || 'CPV',
                targetCountries: input.targetCountries,
                headline: input.headline,
                bodyText: input.bodyText,
                mediaUrl: input.mediaUrl || null,
              },
            }),
            signal: AbortSignal.timeout(10_000),
          },
        );
        if (draftResp && draftResp.ok) {
          const dj: any = await draftResp.json().catch(() => ({}));
          draftId = dj?.draft?.id || dj?.id || null;
          if (draftId) {
            checkoutUrl = `${safeBase}/advertiser/campaigns/new?draftId=${encodeURIComponent(draftId)}`;
          }
          bridgeMode = 'whatsads_draft_fallback';
        } else {
          warning = `WhatsAds a répondu HTTP ${resp?.status || 502}. Vérifiez la liaison WhatsAds puis réessayez.`;
        }
      }
    } catch (err: any) {
      warning = `Connexion WhatsAds indisponible pour ce brouillon (${err?.message || 'timeout'}).`;
    }
  } else {
    warning =
      'WhatsAds non connecté : brouillon enregistré dans Geniis. Connectez WhatsAds pour pré-remplir et payer directement avec votre solde WhatsAds.';
  }

  const nowIso = new Date().toISOString();
  const campaign: WhatsAdsBridgeCampaign = {
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    draftId,
    intentId,
    whatsadsCampaignId: null,
    title: input.title,
    objective: input.objective || 'traffic',
    channelType: input.channelType,
    billingModel: input.billingModel || 'CPV',
    targetCountries: input.targetCountries,
    targetCity: input.targetCity || null,
    ageBracket: input.ageBracket || null,
    gender: input.gender || null,
    interest: input.interest || null,
    headline: input.headline,
    bodyText: input.bodyText,
    mediaUrl: input.mediaUrl || null,
    studioSource: input.studioSource,
    aiStudioAssetId: input.aiStudioAssetId || null,
    estimatedCostMinor,
    currency,
    worthPrediction,
    status: 'draft_prepared',
    checkoutUrl,
    whatsadsStatsUrl: buildWhatsAdsUtmUrl({
      baseUrl: safeBase,
      path: '/advertiser/campaigns',
      organizationId: input.organizationId,
      agentRole: 'revenue_hunter',
    }),
    impressions: 0,
    worthVerifiedViews: 0,
    clicks: 0,
    leadsCaptured: 0,
    spentMinor: 0,
    lastWebhookAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const list = memCampaigns.get(input.organizationId) || [];
  list.unshift(campaign);
  memCampaigns.set(input.organizationId, list);

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      await admin.from('whatsads_bridge_campaigns').insert({
        id: campaign.id,
        organization_id: campaign.organizationId,
        draft_id: campaign.draftId,
        intent_id: campaign.intentId,
        title: campaign.title,
        objective: campaign.objective,
        channel_type: campaign.channelType,
        billing_model: campaign.billingModel,
        target_countries: campaign.targetCountries,
        target_city: campaign.targetCity,
        age_bracket: campaign.ageBracket,
        gender: campaign.gender,
        interest: campaign.interest,
        headline: campaign.headline,
        body_text: campaign.bodyText,
        media_url: campaign.mediaUrl,
        studio_source: campaign.studioSource,
        ai_studio_asset_id: campaign.aiStudioAssetId,
        estimated_cost_minor: campaign.estimatedCostMinor,
        currency: campaign.currency,
        worth_prediction: campaign.worthPrediction,
        status: campaign.status,
        checkout_url: campaign.checkoutUrl,
        whatsads_stats_url: campaign.whatsadsStatsUrl,
        created_at: campaign.createdAt,
        updated_at: campaign.updatedAt,
      });
    } catch {
      // keep memory store
    }
  }

  return { campaign, pricingResolved, bridgeMode, warning };
}

export async function markWhatsAdsCampaignSubmittedFromClient(input: {
  organizationId: string;
  localCampaignId: string;
  whatsadsCampaignId?: string;
  status?: WhatsAdsBridgeCampaign['status'];
}): Promise<WhatsAdsBridgeCampaign> {
  const state = await getRevenueHunterState(input.organizationId);
  const target = state.campaigns.find((c) => c.id === input.localCampaignId);
  if (!target) throw new Error('Campagne bridge introuvable.');

  const conn = await getWhatsAdsConnectionStatus(input.organizationId, false);
  const safeBase = (conn.baseUrl || getWhatsAdsBaseUrl()).replace(/\/+$/, '');
  const nextWaId = input.whatsadsCampaignId || target.whatsadsCampaignId;
  const nowIso = new Date().toISOString();

  const updated: WhatsAdsBridgeCampaign = {
    ...target,
    whatsadsCampaignId: nextWaId,
    status: input.status || 'submitted_for_approval',
    whatsadsStatsUrl: nextWaId
      ? buildWhatsAdsUtmUrl({
          baseUrl: safeBase,
          path: `/advertiser/campaigns/${encodeURIComponent(nextWaId)}`,
          organizationId: input.organizationId,
          agentRole: 'revenue_hunter',
        })
      : target.whatsadsStatsUrl,
    updatedAt: nowIso,
  };

  const nextList = state.campaigns.map((c) => (c.id === updated.id ? updated : c));
  memCampaigns.set(input.organizationId, nextList);

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      await admin
        .from('whatsads_bridge_campaigns')
        .update({
          whatsads_campaign_id: updated.whatsadsCampaignId,
          status: updated.status,
          whatsads_stats_url: updated.whatsadsStatsUrl,
          updated_at: nowIso,
        })
        .eq('id', updated.id)
        .eq('organization_id', input.organizationId);
    } catch {
      // ignore
    }
  }

  return updated;
}

export async function syncWhatsAdsCampaignStats(
  organizationId: string,
  localCampaignId: string,
): Promise<WhatsAdsBridgeCampaign> {
  const state = await getRevenueHunterState(organizationId);
  const target = state.campaigns.find((c) => c.id === localCampaignId);
  if (!target) throw new Error('Campagne introuvable.');

  const conn = await getWhatsAdsConnectionStatus(organizationId, false);
  if (!conn.connected || !target.whatsadsCampaignId) {
    return target;
  }

  const safeBase = (conn.baseUrl || getWhatsAdsBaseUrl()).replace(/\/+$/, '');

  try {
    const resp = await fetchWhatsAdsWithAuth(
      organizationId,
      safeBase,
      `/api/v1/bridge/geniis/campaigns/${encodeURIComponent(target.whatsadsCampaignId)}/stats`,
      { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8000) },
    );
    if (resp && resp.ok) {
      const sj: any = await resp.json().catch(() => ({}));
      const nowIso = new Date().toISOString();
      const updated: WhatsAdsBridgeCampaign = {
        ...target,
        status: (sj.status || target.status) as WhatsAdsBridgeCampaign['status'],
        impressions: Number(sj.impressions ?? target.impressions),
        worthVerifiedViews: Number(sj.worthVerifiedViews ?? sj.verifiedViews ?? target.worthVerifiedViews),
        clicks: Number(sj.clicks ?? target.clicks),
        leadsCaptured: Number(sj.leadsCaptured ?? target.leadsCaptured),
        spentMinor: Number(sj.spentMinor ?? target.spentMinor),
        lastWebhookAt: nowIso,
        updatedAt: nowIso,
      };
      const nextList = state.campaigns.map((c) => (c.id === updated.id ? updated : c));
      memCampaigns.set(organizationId, nextList);

      const admin = getSupabaseAdmin();
      if (admin) {
        try {
          await admin
            .from('whatsads_bridge_campaigns')
            .update({
              status: updated.status,
              impressions: updated.impressions,
              worth_verified_views: updated.worthVerifiedViews,
              clicks: updated.clicks,
              leads_captured: updated.leadsCaptured,
              spent_minor: updated.spentMinor,
              last_webhook_at: updated.lastWebhookAt,
              updated_at: nowIso,
            })
            .eq('id', updated.id)
            .eq('organization_id', organizationId);
        } catch {
          // ignore
        }
      }
      return updated;
    }
  } catch {
    // keep current snapshot
  }
  return target;
}

async function persistAutopilotProposals(
  organizationId: string,
  proposals: WhatsAdsAutopilotProposal[],
): Promise<void> {
  memAutopilotProposals.set(organizationId, proposals);
  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      await admin
        .from('whatsads_bridge_connections')
        .update({
          autopilot_proposals: proposals,
          updated_at: new Date().toISOString(),
        })
        .eq('organization_id', organizationId);
    } catch {
      // ignore if column pending migration
    }
  }
}

export async function listWhatsAdsAutopilotProposals(
  organizationId: string,
  status = 'pending_approval',
): Promise<WhatsAdsAutopilotProposal[]> {
  const conn = await getWhatsAdsConnectionStatus(organizationId, false);
  const cached = memAutopilotProposals.get(organizationId) || [];

  if (!conn.connected) {
    return status ? cached.filter((p) => p.status === status) : cached;
  }

  const safeBase = (conn.baseUrl || getWhatsAdsBaseUrl()).replace(/\/+$/, '');
  try {
    const qs = new URLSearchParams({ geniisOrganizationId: organizationId });
    if (status) qs.set('status', status);
    const resp = await fetchWhatsAdsWithAuth(
      organizationId,
      safeBase,
      `/api/v1/bridge/geniis/autopilot/proposals?${qs.toString()}`,
      { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10_000) },
    );
    if (resp && resp.ok) {
      const data: any = await resp.json().catch(() => ({}));
      const rawList = Array.isArray(data)
        ? data
        : Array.isArray(data?.proposals)
          ? data.proposals
          : [];
      const mapped: WhatsAdsAutopilotProposal[] = rawList.map((p: any) => ({
        id: String(p.id || p.proposalId || crypto.randomUUID()),
        campaignId: p.campaignId ? String(p.campaignId) : null,
        campaignTitle: p.campaignTitle ? String(p.campaignTitle) : null,
        proposalType: String(p.proposalType || p.type || 'optimization'),
        summary: String(p.summary || p.title || p.message || 'Optimisation Autopilot proposée'),
        reason: p.reason ? String(p.reason) : null,
        recommendedAction: p.recommendedAction || p.action ? String(p.recommendedAction || p.action) : null,
        estimatedImpact: p.estimatedImpact ? String(p.estimatedImpact) : null,
        status: (p.status || 'pending_approval') as WhatsAdsAutopilotProposal['status'],
        createdAt: String(p.createdAt || new Date().toISOString()),
        decidedAt: p.decidedAt ? String(p.decidedAt) : null,
      }));
      // Merge with any locally recorded proposals not yet returned
      const mergedMap = new Map<string, WhatsAdsAutopilotProposal>();
      for (const item of cached) mergedMap.set(item.id, item);
      for (const item of mapped) mergedMap.set(item.id, item);
      const merged = Array.from(mergedMap.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      await persistAutopilotProposals(organizationId, merged);
      return status ? merged.filter((p) => p.status === status) : merged;
    }
  } catch {
    // fallback cleanly to cached webhook/local proposals
  }

  return status ? cached.filter((p) => p.status === status) : cached;
}

export async function decideWhatsAdsAutopilotProposal(input: {
  organizationId: string;
  proposalId: string;
  decision: 'approved' | 'rejected';
  actorId?: string;
  note?: string;
}): Promise<{ proposal: WhatsAdsAutopilotProposal; remoteSynced: boolean }> {
  const conn = await getWhatsAdsConnectionStatus(input.organizationId, false);
  const safeBase = (conn.baseUrl || getWhatsAdsBaseUrl()).replace(/\/+$/, '');
  let remoteSynced = false;

  if (conn.connected) {
    try {
      const body = JSON.stringify({
        decision: input.decision,
        actorId: input.actorId || 'geniis_supervisor',
        note:
          input.note ||
          (input.decision === 'approved'
            ? 'Optimisation approuvée par l’agent superviseur Geniis'
            : 'Proposition refusée depuis Geniis'),
      });
      const resp = await fetchWhatsAdsWithAuth(
        input.organizationId,
        safeBase,
        `/api/v1/bridge/geniis/autopilot/proposals/${encodeURIComponent(input.proposalId)}/decide`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
          signal: AbortSignal.timeout(10_000),
        },
      );
      if (resp && resp.ok) {
        remoteSynced = true;
      }
    } catch {
      // fall back to local decision state
    }
  }

  const nowIso = new Date().toISOString();
  const list = memAutopilotProposals.get(input.organizationId) || [];
  let updatedProposal = list.find((p) => p.id === input.proposalId);
  if (updatedProposal) {
    updatedProposal = {
      ...updatedProposal,
      status: input.decision,
      decidedAt: nowIso,
    };
    const nextList = list.map((p) => (p.id === input.proposalId ? updatedProposal! : p));
    await persistAutopilotProposals(input.organizationId, nextList);
  } else {
    updatedProposal = {
      id: input.proposalId,
      proposalType: 'optimization',
      summary: 'Décision Autopilot enregistrée',
      status: input.decision,
      createdAt: nowIso,
      decidedAt: nowIso,
    };
    await persistAutopilotProposals(input.organizationId, [updatedProposal, ...list]);
  }

  return { proposal: updatedProposal, remoteSynced };
}

export async function retargetWhatsAdsFromSeo(input: {
  organizationId: string;
  segment?: string;
  targetChannel?: WhatsAdsChannelType;
}): Promise<{
  ok: boolean;
  message: string;
  campaign?: WhatsAdsBridgeCampaign | null;
  checkoutUrl?: string | null;
}> {
  const conn = await getWhatsAdsConnectionStatus(input.organizationId, false);
  if (!conn.connected) {
    throw new Error('Connectez d’abord votre compte WhatsAds (OAuth 1 clic ou Jeton Bridge) pour activer le reciblage SEO.');
  }
  const safeBase = (conn.baseUrl || getWhatsAdsBaseUrl()).replace(/\/+$/, '');
  const segment = (input.segment || 'hot_buyers').trim();
  const targetChannel: WhatsAdsChannelType = input.targetChannel || 'whatsapp_status';

  const resp = await fetchWhatsAdsWithAuth(
    input.organizationId,
    safeBase,
    '/api/v1/bridge/geniis/retarget-from-seo',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        geniisOrganizationId: input.organizationId,
        segment,
        targetChannel,
      }),
      signal: AbortSignal.timeout(12_000),
    },
  );

  if (!resp) {
    throw new Error('Jeton WhatsAds absent. Reconnectez votre compte WhatsAds.');
  }
  const rj: any = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(rj?.error || `Échec du reciblage SEO WhatsAds (HTTP ${resp.status}).`);
  }

  let createdCampaign: WhatsAdsBridgeCampaign | null = null;
  const waCampaignId = rj?.campaignId || rj?.campaign?.id ? String(rj?.campaignId || rj?.campaign?.id) : null;
  const checkoutUrl = rj?.checkoutUrl ? String(rj.checkoutUrl) : null;

  if (waCampaignId || rj?.draftId || checkoutUrl) {
    const nowIso = new Date().toISOString();
    createdCampaign = {
      id: crypto.randomUUID(),
      organizationId: input.organizationId,
      draftId: rj?.draftId ? String(rj.draftId) : null,
      intentId: rj?.intentId ? String(rj.intentId) : null,
      whatsadsCampaignId: waCampaignId,
      title: String(rj?.title || `Reciblage SEO (${segment}) · ${targetChannel}`),
      objective: 'retargeting',
      channelType: targetChannel,
      billingModel: 'CPV',
      targetCountries: ['BJ'],
      headline: String(rj?.headline || 'Offre ciblée visiteurs chauds'),
      bodyText: String(rj?.bodyText || 'Reciblage automatique depuis les visiteurs chauds identifiés par WhatsAds SEO.'),
      studioSource: 'whatsads_ai_studio',
      estimatedCostMinor: Number(rj?.estimatedCostMinor || 0),
      currency: String(rj?.currency || conn.currency || 'XOF'),
      worthPrediction: rj?.worthPrediction ?? null,
      status: checkoutUrl ? 'draft_prepared' : 'submitted_for_approval',
      checkoutUrl,
      whatsadsStatsUrl: buildWhatsAdsUtmUrl({
        baseUrl: safeBase,
        path: waCampaignId ? `/advertiser/campaigns/${encodeURIComponent(waCampaignId)}` : '/advertiser/campaigns',
        organizationId: input.organizationId,
        agentRole: 'seo_retargeting',
      }),
      impressions: 0,
      worthVerifiedViews: 0,
      clicks: 0,
      leadsCaptured: 0,
      spentMinor: 0,
      lastWebhookAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const existing = memCampaigns.get(input.organizationId) || [];
    memCampaigns.set(input.organizationId, [createdCampaign, ...existing]);
  }

  return {
    ok: true,
    message: String(rj?.message || `Reciblage automatique lancé pour le segment « ${segment} » sur ${targetChannel}.`),
    campaign: createdCampaign,
    checkoutUrl,
  };
}

async function resolveOrganizationForWebhook(
  explicitOrgId: string | undefined,
  payload: any,
): Promise<string | null> {
  const fromArgOrBody = (
    explicitOrgId ||
    payload?.geniisOrganizationId ||
    payload?.organizationId ||
    ''
  )
    .toString()
    .trim();
  if (fromArgOrBody) return fromArgOrBody;

  const waId = payload?.campaignId ? String(payload.campaignId) : null;
  const draftId = payload?.draftId ? String(payload.draftId) : null;
  const intentId = payload?.intentId ? String(payload.intentId) : null;

  for (const [orgId, camps] of memCampaigns.entries()) {
    if (
      camps.some(
        (c) =>
          (waId && c.whatsadsCampaignId === waId) ||
          (draftId && c.draftId === draftId) ||
          (intentId && c.intentId === intentId),
      )
    ) {
      return orgId;
    }
  }

  const admin = getSupabaseAdmin();
  if (admin && (waId || draftId || intentId)) {
    try {
      let query = admin.from('whatsads_bridge_campaigns').select('organization_id').limit(1);
      if (waId) query = query.eq('whatsads_campaign_id', waId);
      else if (draftId) query = query.eq('draft_id', draftId);
      else if (intentId) query = query.eq('intent_id', intentId);
      const { data } = await query.maybeSingle();
      if (data?.organization_id) return String(data.organization_id);
    } catch {
      // ignore
    }
  }
  try {
    const { findOrganizationIdForStorefrontWebhook } = await import('./whatsadsStorefrontsService.ts');
    const matchedOrg = await findOrganizationIdForStorefrontWebhook(payload);
    if (matchedOrg) return matchedOrg;
  } catch {
    // ignore
  }
  return null;
}

export async function processWhatsAdsInboundWebhook(params: {
  organizationId?: string;
  rawBody: string | Buffer;
  signatureHeader?: string;
  payload: any;
}): Promise<{
  accepted: boolean;
  event: string;
  updatedCampaignId?: string;
  updatedStorefrontId?: string;
}> {
  const secret = (process.env['WHATSADS_WEBHOOK_SECRET'] || process.env['WHATSADS_CLIENT_SECRET'] || '').trim();
  const allowUnsignedDev =
    process.env['ALLOW_UNSIGNED_WEBHOOKS_DEV'] === 'true' && process.env['NODE_ENV'] !== 'production';

  if (secret) {
    if (!verifyWhatsAdsHmacConstantTime(secret, params.rawBody, params.signatureHeader)) {
      throw new Error('Signature HMAC WhatsAds invalide.');
    }
  } else if (!allowUnsignedDev) {
    throw new Error('WHATSADS_WEBHOOK_SECRET non configuré côté serveur.');
  }

  const eventType = String(params.payload?.event || '').trim();
  const orgId = await resolveOrganizationForWebhook(params.organizationId, params.payload);
  if (!orgId) {
    return { accepted: true, event: eventType };
  }

  if (eventType.startsWith('storefront.') || eventType.startsWith('local_order.')) {
    const { handleWhatsAdsStorefrontWebhookEvent } = await import('./whatsadsStorefrontsService.ts');
    const conn = await getWhatsAdsConnectionStatus(orgId, false);
    const result = await handleWhatsAdsStorefrontWebhookEvent({
      organizationId: orgId,
      eventType,
      payload: params.payload || {},
      baseUrl: conn.baseUrl || getWhatsAdsBaseUrl(),
    });
    return {
      accepted: true,
      event: eventType,
      updatedStorefrontId: result.updatedStorefrontId,
    };
  }

  const whatsadsCampaignId = params.payload?.campaignId ? String(params.payload.campaignId) : null;
  const draftId = params.payload?.draftId ? String(params.payload.draftId) : null;
  const intentId = params.payload?.intentId ? String(params.payload.intentId) : null;
  const nowIso = new Date().toISOString();

  // Handle Autopilot events
  if (eventType === 'campaign.autopilot_proposal' || eventType === 'campaign.autopilot_applied') {
    const rawProp = params.payload?.proposal || params.payload || {};
    const proposalId = String(rawProp.id || rawProp.proposalId || crypto.randomUUID());
    const current = memAutopilotProposals.get(orgId) || [];
    const nextItem: WhatsAdsAutopilotProposal = {
      id: proposalId,
      campaignId: whatsadsCampaignId || (rawProp.campaignId ? String(rawProp.campaignId) : null),
      campaignTitle: rawProp.campaignTitle ? String(rawProp.campaignTitle) : null,
      proposalType: String(rawProp.proposalType || rawProp.type || 'optimization'),
      summary: String(rawProp.summary || rawProp.title || rawProp.message || 'Ajustement Autopilot détecté'),
      reason: rawProp.reason ? String(rawProp.reason) : null,
      recommendedAction: rawProp.recommendedAction ? String(rawProp.recommendedAction) : null,
      estimatedImpact: rawProp.estimatedImpact ? String(rawProp.estimatedImpact) : null,
      status: eventType === 'campaign.autopilot_applied' ? 'applied' : 'pending_approval',
      createdAt: String(rawProp.createdAt || nowIso),
      decidedAt: eventType === 'campaign.autopilot_applied' ? nowIso : null,
    };
    const nextList = [nextItem, ...current.filter((p) => p.id !== proposalId)].slice(0, 50);
    await persistAutopilotProposals(orgId, nextList);
    return { accepted: true, event: eventType };
  }

  const state = await getRevenueHunterState(orgId);
  const conn = state.whatsadsStatus;
  const safeBase = (conn.baseUrl || getWhatsAdsBaseUrl()).replace(/\/+$/, '');

  // Handle automatic retargeted campaign creation / event
  if (eventType === 'campaign.retargeted') {
    const existingRetarget = state.campaigns.find(
      (c) => whatsadsCampaignId && c.whatsadsCampaignId === whatsadsCampaignId,
    );
    if (!existingRetarget) {
      const camp: WhatsAdsBridgeCampaign = {
        id: crypto.randomUUID(),
        organizationId: orgId,
        draftId,
        intentId,
        whatsadsCampaignId,
        title: String(params.payload?.title || 'Campagne Reciblage Automatique SEO'),
        objective: 'retargeting',
        channelType: (params.payload?.channelType || params.payload?.targetChannel || 'whatsapp_status') as WhatsAdsChannelType,
        billingModel: 'CPV',
        targetCountries: ['BJ'],
        headline: String(params.payload?.headline || 'Relance visiteurs chauds WhatsAds'),
        bodyText: String(params.payload?.bodyText || 'Campagne de reciblage automatique déclenchée par WhatsAds.'),
        studioSource: 'whatsads_ai_studio',
        estimatedCostMinor: Number(params.payload?.estimatedCostMinor || 0),
        currency: String(params.payload?.currency || conn.currency || 'XOF'),
        status: 'submitted_for_approval',
        whatsadsStatsUrl: buildWhatsAdsUtmUrl({
          baseUrl: safeBase,
          path: whatsadsCampaignId
            ? `/advertiser/campaigns/${encodeURIComponent(whatsadsCampaignId)}`
            : '/advertiser/campaigns',
          organizationId: orgId,
          agentRole: 'seo_retargeting',
        }),
        impressions: 0,
        worthVerifiedViews: 0,
        clicks: 0,
        leadsCaptured: 0,
        spentMinor: 0,
        lastWebhookAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      memCampaigns.set(orgId, [camp, ...state.campaigns]);
      return { accepted: true, event: eventType, updatedCampaignId: camp.id };
    }
  }

  const match = state.campaigns.find(
    (c) =>
      (whatsadsCampaignId && c.whatsadsCampaignId === whatsadsCampaignId) ||
      (draftId && c.draftId === draftId) ||
      (intentId && c.intentId === intentId),
  );

  if (match) {
    let nextStatus = match.status;
    if (eventType === 'campaign.submitted') nextStatus = 'submitted_for_approval';
    if (eventType === 'campaign.approved') nextStatus = 'approved';
    if (eventType === 'campaign.rejected') nextStatus = 'rejected';
    if (eventType === 'campaign.paused') nextStatus = 'paused';
    if (eventType === 'campaign.retargeted' && match.status === 'draft_prepared') {
      nextStatus = 'submitted_for_approval';
    }

    const stats = params.payload?.stats || params.payload || {};
    const nextWaId = whatsadsCampaignId || match.whatsadsCampaignId;
    const updated: WhatsAdsBridgeCampaign = {
      ...match,
      whatsadsCampaignId: nextWaId,
      status: nextStatus,
      whatsadsStatsUrl: nextWaId
        ? buildWhatsAdsUtmUrl({
            baseUrl: safeBase,
            path: `/advertiser/campaigns/${encodeURIComponent(nextWaId)}`,
            organizationId: orgId,
            agentRole: 'revenue_hunter',
          })
        : match.whatsadsStatsUrl,
      impressions: Number(stats.impressions ?? match.impressions),
      worthVerifiedViews: Number(stats.worthVerifiedViews ?? match.worthVerifiedViews),
      clicks: Number(stats.clicks ?? match.clicks),
      leadsCaptured: Number(stats.leadsCaptured ?? match.leadsCaptured),
      spentMinor: Number(stats.spentMinor ?? match.spentMinor),
      lastWebhookAt: nowIso,
      updatedAt: nowIso,
    };

    const nextList = state.campaigns.map((c) => (c.id === updated.id ? updated : c));
    memCampaigns.set(orgId, nextList);

    const admin = getSupabaseAdmin();
    if (admin) {
      try {
        await admin
          .from('whatsads_bridge_campaigns')
          .update({
            whatsads_campaign_id: updated.whatsadsCampaignId,
            status: updated.status,
            whatsads_stats_url: updated.whatsadsStatsUrl,
            impressions: updated.impressions,
            worth_verified_views: updated.worthVerifiedViews,
            clicks: updated.clicks,
            leads_captured: updated.leadsCaptured,
            spent_minor: updated.spentMinor,
            last_webhook_at: updated.lastWebhookAt,
            updated_at: nowIso,
          })
          .eq('id', updated.id);
      } catch {
        // ignore
      }
    }
    return { accepted: true, event: eventType, updatedCampaignId: updated.id };
  }

  return { accepted: true, event: eventType };
}
