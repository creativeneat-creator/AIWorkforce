import crypto from 'node:crypto';
import type {
  ConnectedOrgIntegration,
  IntegrationAuthProtocol,
  IntegrationCatalogItem,
  IntegrationExecutionLog,
} from '../../src/shared/types.ts';
import {
  getIntegrationsCatalog3000,
} from '../../src/shared/integrationsCatalog3000.ts';
import { getSupabaseAdmin, isMissingSchemaTableError } from './supabase.ts';
import { deleteVaultSecret, readVaultSecret, storeVaultSecret } from './vault.ts';
import { resolveAndValidateSafeHttpsUrl } from './cmsAndRuntime.ts';
import { getAppBaseUrl } from './authSecurityStore.ts';

const memIntegrations = new Map<string, ConnectedOrgIntegration[]>();
const memIntegrationLogs = new Map<string, IntegrationExecutionLog[]>();

function mapIntegrationRow(row: any): ConnectedOrgIntegration {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    catalogId: String(row.catalog_id),
    slug: String(row.slug),
    name: String(row.name),
    category: String(row.category),
    authProtocol: (row.auth_protocol || 'api_key') as IntegrationAuthProtocol,
    baseUrl: row.base_url ?? null,
    webhookInboundUrl: String(row.webhook_inbound_url || ''),
    webhookOutboundUrl: row.webhook_outbound_url ?? null,
    status: (row.status || 'active') as ConnectedOrgIntegration['status'],
    hasSecret: Boolean(row.has_secret),
    lastTestedAt: row.last_tested_at ?? null,
    lastTestStatus: row.last_test_status ?? null,
    lastTestMessage: row.last_test_message ?? null,
    triggersCount: Number(row.triggers_count || 0),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

function mapLogRow(row: any): IntegrationExecutionLog {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    integrationId: String(row.integration_id),
    integrationName: String(row.integration_name),
    direction: row.direction as IntegrationExecutionLog['direction'],
    httpStatus: row.http_status !== null && row.http_status !== undefined ? Number(row.http_status) : null,
    success: Boolean(row.success),
    summary: String(row.summary || ''),
    durationMs: Number(row.duration_ms || 0),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export function computeWebhookSignature(secret: string, body: string): string {
  return crypto.createHmac('sha256', secret).update(body).digest('hex');
}

export function findCatalogItem(catalogIdOrSlug: string): IntegrationCatalogItem | undefined {
  const all = getIntegrationsCatalog3000();
  return all.find((c) => c.id === catalogIdOrSlug || c.slug === catalogIdOrSlug);
}

export async function listConnectedIntegrations(
  organizationId: string,
): Promise<ConnectedOrgIntegration[]> {
  if (!organizationId) return [];
  const local = memIntegrations.get(organizationId) || [];
  const byId = new Map<string, ConnectedOrgIntegration>(local.map((i) => [i.id, i]));

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin
        .from('org_integrations')
        .select('*')
        .eq('organization_id', organizationId)
        .order('updated_at', { ascending: false });
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          byId.set(String(row.id), mapIntegrationRow(row));
        }
      }
    } catch {
      // keep memory fallback
    }
  }

  return Array.from(byId.values()).sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
  );
}

export async function listIntegrationLogs(
  organizationId: string,
  limit = 40,
): Promise<IntegrationExecutionLog[]> {
  if (!organizationId) return [];
  const local = memIntegrationLogs.get(organizationId) || [];
  const byId = new Map<string, IntegrationExecutionLog>(local.map((l) => [l.id, l]));

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin
        .from('integration_execution_logs')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          byId.set(String(row.id), mapLogRow(row));
        }
      }
    } catch {
      // fallback
    }
  }

  return Array.from(byId.values())
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, limit);
}

async function appendIntegrationLog(log: IntegrationExecutionLog): Promise<void> {
  const list = memIntegrationLogs.get(log.organizationId) || [];
  list.unshift(log);
  memIntegrationLogs.set(log.organizationId, list.slice(0, 120));

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { error } = await admin.from('integration_execution_logs').insert({
        id: log.id,
        organization_id: log.organizationId,
        integration_id: log.integrationId,
        integration_name: log.integrationName,
        direction: log.direction,
        http_status: log.httpStatus ?? null,
        success: log.success,
        summary: log.summary.slice(0, 400),
        duration_ms: log.durationMs,
        created_at: log.createdAt,
      });
      if (error && !isMissingSchemaTableError(error)) {
        // non-blocking
      }
    } catch {
      // non-blocking
    }
  }
}

export async function connectOrgIntegration(input: {
  organizationId: string;
  catalogIdOrSlug: string;
  authProtocol?: IntegrationAuthProtocol;
  baseUrl?: string;
  secretToken?: string;
  webhookOutboundUrl?: string;
  requestBaseUrl?: string;
}): Promise<{ integration: ConnectedOrgIntegration; inboundWebhookSecret: string }> {
  const item = findCatalogItem(input.catalogIdOrSlug);
  if (!item) {
    throw new Error('Connecteur introuvable dans le catalogue des 3 000+ intégrations.');
  }

  const effectiveBaseUrl = (input.baseUrl || item.baseUrl || '').trim() || null;
  if (effectiveBaseUrl) {
    await resolveAndValidateSafeHttpsUrl(effectiveBaseUrl);
  }
  const effectiveOutbound = (input.webhookOutboundUrl || '').trim() || null;
  if (effectiveOutbound) {
    await resolveAndValidateSafeHttpsUrl(effectiveOutbound);
  }

  const id = crypto.randomUUID();
  const origin = (input.requestBaseUrl || getAppBaseUrl()).replace(/\/+$/, '');
  const inboundSecret = crypto.randomBytes(24).toString('hex');
  const webhookInboundUrl = `${origin}/api/integrations/webhook/${encodeURIComponent(input.organizationId)}/${encodeURIComponent(item.slug)}`;
  const nowIso = new Date().toISOString();

  // Store API secret + inbound HMAC verification secret in AES-256-GCM vault
  const vaultSecretRef = `int_api_${id}`;
  const vaultWebhookRef = `int_wh_${item.slug}`;
  const cleanSecret = (input.secretToken || '').trim();
  if (cleanSecret) {
    await storeVaultSecret({
      organizationId: input.organizationId,
      kind: 'cms_token',
      targetId: vaultSecretRef,
      plaintext: cleanSecret,
    });
  }
  await storeVaultSecret({
    organizationId: input.organizationId,
    kind: 'cms_token',
    targetId: vaultWebhookRef,
    plaintext: inboundSecret,
  });

  const record: ConnectedOrgIntegration = {
    id,
    organizationId: input.organizationId,
    catalogId: item.id,
    slug: item.slug,
    name: item.name,
    category: item.category,
    authProtocol: input.authProtocol || item.authProtocol,
    baseUrl: effectiveBaseUrl,
    webhookInboundUrl,
    webhookOutboundUrl: effectiveOutbound,
    status: 'active',
    hasSecret: Boolean(cleanSecret),
    lastTestedAt: null,
    lastTestStatus: null,
    lastTestMessage: null,
    triggersCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const list = memIntegrations.get(input.organizationId) || [];
  list.unshift(record);
  memIntegrations.set(input.organizationId, list);

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      await admin.from('org_integrations').insert({
        id: record.id,
        organization_id: record.organizationId,
        catalog_id: record.catalogId,
        slug: record.slug,
        name: record.name,
        category: record.category,
        auth_protocol: record.authProtocol,
        base_url: record.baseUrl,
        webhook_inbound_url: record.webhookInboundUrl,
        webhook_outbound_url: record.webhookOutboundUrl,
        status: record.status,
        vault_secret_ref: vaultSecretRef,
        has_secret: record.hasSecret,
        triggers_count: 0,
        created_at: record.createdAt,
        updated_at: record.updatedAt,
      });
    } catch {
      // memory store keeps active copy
    }
  }

  return { integration: record, inboundWebhookSecret: inboundSecret };
}

async function persistIntegrationUpdate(integration: ConnectedOrgIntegration): Promise<void> {
  const list = memIntegrations.get(integration.organizationId) || [];
  const idx = list.findIndex((i) => i.id === integration.id);
  if (idx >= 0) list[idx] = integration;
  else list.unshift(integration);
  memIntegrations.set(integration.organizationId, list);

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      await admin
        .from('org_integrations')
        .update({
          status: integration.status,
          last_tested_at: integration.lastTestedAt,
          last_test_status: integration.lastTestStatus,
          last_test_message: integration.lastTestMessage,
          triggers_count: integration.triggersCount,
          updated_at: integration.updatedAt,
        })
        .eq('id', integration.id)
        .eq('organization_id', integration.organizationId);
    } catch {
      // fallback already saved
    }
  }
}

export async function testOrgIntegrationLive(
  organizationId: string,
  integrationId: string,
): Promise<{
  ok: boolean;
  statusCode: number | null;
  message: string;
  integration: ConnectedOrgIntegration;
}> {
  const existing = (await listConnectedIntegrations(organizationId)).find((i) => i.id === integrationId);
  if (!existing) {
    throw new Error('Intégration connectée introuvable.');
  }

  const catalog = findCatalogItem(existing.catalogId) || findCatalogItem(existing.slug);
  const targetUrl =
    existing.webhookOutboundUrl ||
    catalog?.testEndpoint ||
    existing.baseUrl ||
    catalog?.baseUrl ||
    '';

  const startedAt = Date.now();
  let ok = false;
  let statusCode: number | null = null;
  let message = '';

  if (!targetUrl) {
    ok = true;
    message = `Canal Webhook entrant Geniis prêt (${existing.webhookInboundUrl}). Copiez cette URL dans ${existing.name}.`;
  } else {
    try {
      const safeUrl = await resolveAndValidateSafeHttpsUrl(targetUrl);
      const secret = await readVaultSecret({
        organizationId,
        kind: 'cms_token',
        targetId: `int_api_${existing.id}`,
      });
      const headers: Record<string, string> = {
        Accept: 'application/json',
        'User-Agent': 'Geniis-IntegrationsHub/2.0',
      };
      if (secret) {
        const hdr = catalog?.authHeaderName || 'Authorization';
        const prefix = catalog?.authPrefix !== undefined ? catalog.authPrefix : 'Bearer ';
        headers[hdr] = `${prefix}${secret}`;
      }

      const isWebhookPing = Boolean(existing.webhookOutboundUrl && targetUrl === existing.webhookOutboundUrl);
      const resp = await fetch(safeUrl.toString(), {
        method: isWebhookPing ? 'POST' : 'GET',
        headers: isWebhookPing ? { ...headers, 'Content-Type': 'application/json' } : headers,
        ...(isWebhookPing
          ? {
              body: JSON.stringify({
                event: 'geniis.integration.ping',
                integration: existing.slug,
                timestamp: new Date().toISOString(),
              }),
            }
          : {}),
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });

      statusCode = resp.status;
      if (resp.ok) {
        ok = true;
        message = `Connexion vérifiée en direct (HTTP ${resp.status}) sur ${safeUrl.origin}.`;
      } else if ((resp.status === 401 || resp.status === 403) && !secret) {
        ok = false;
        message = `Hôte joint (${safeUrl.origin}, HTTP ${resp.status}), mais votre jeton/clé API est requis pour authentifier les requêtes.`;
      } else {
        ok = false;
        message = `L'API distante a répondu HTTP ${resp.status} sur ${safeUrl.origin}. Vérifiez votre jeton ou URL.`;
      }
    } catch (err: any) {
      ok = false;
      message = err?.message || 'Impossible de joindre le point de terminaison distant.';
    }
  }

  const nowIso = new Date().toISOString();
  const updated: ConnectedOrgIntegration = {
    ...existing,
    status: ok ? 'active' : 'error',
    lastTestedAt: nowIso,
    lastTestStatus: ok ? 'ok' : 'error',
    lastTestMessage: message,
    updatedAt: nowIso,
  };
  await persistIntegrationUpdate(updated);

  await appendIntegrationLog({
    id: crypto.randomUUID(),
    organizationId,
    integrationId: updated.id,
    integrationName: updated.name,
    direction: 'health_ping',
    httpStatus: statusCode,
    success: ok,
    summary: message,
    durationMs: Date.now() - startedAt,
    createdAt: nowIso,
  });

  return { ok, statusCode, message, integration: updated };
}

export async function executeIntegrationOutboundAction(input: {
  organizationId: string;
  integrationId: string;
  pathOrAction?: string;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH';
  payload?: Record<string, unknown>;
}): Promise<{
  ok: boolean;
  httpStatus: number | null;
  responsePreview: string;
  log: IntegrationExecutionLog;
}> {
  const existing = (await listConnectedIntegrations(input.organizationId)).find(
    (i) => i.id === input.integrationId,
  );
  if (!existing) {
    throw new Error('Intégration introuvable.');
  }

  const startedAt = Date.now();
  const rawBase = existing.webhookOutboundUrl || existing.baseUrl;
  if (!rawBase) {
    throw new Error(`Aucune URL sortante ou API configurée pour ${existing.name}.`);
  }
  const safeBase = await resolveAndValidateSafeHttpsUrl(rawBase);
  const pathPart = (input.pathOrAction || '').trim();
  const endpointUrl =
    pathPart && !existing.webhookOutboundUrl
      ? new URL(pathPart.startsWith('http') ? pathPart : pathPart, safeBase.toString()).toString()
      : safeBase.toString();
  const finalSafeUrl = await resolveAndValidateSafeHttpsUrl(endpointUrl);

  const catalog = findCatalogItem(existing.catalogId) || findCatalogItem(existing.slug);
  const secret = await readVaultSecret({
    organizationId: input.organizationId,
    kind: 'cms_token',
    targetId: `int_api_${existing.id}`,
  });

  const method = input.method || (input.payload ? 'POST' : 'GET');
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'Geniis-IntegrationsHub/2.0',
  };
  if (secret) {
    const hdr = catalog?.authHeaderName || 'Authorization';
    const prefix = catalog?.authPrefix !== undefined ? catalog.authPrefix : 'Bearer ';
    headers[hdr] = `${prefix}${secret}`;
  }

  let bodyStr: string | undefined;
  if (method !== 'GET') {
    headers['Content-Type'] = 'application/json';
    bodyStr = JSON.stringify(input.payload || { source: 'geniis', timestamp: new Date().toISOString() });
    if (secret) {
      headers['X-Geniis-Signature'] = `sha256=${computeWebhookSignature(secret, bodyStr)}`;
    }
  }

  let httpStatus: number | null = null;
  let ok = false;
  let responsePreview = '';
  try {
    const resp = await fetch(finalSafeUrl.toString(), {
      method,
      headers,
      ...(bodyStr ? { body: bodyStr } : {}),
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    httpStatus = resp.status;
    ok = resp.ok;
    const rawText = await resp.text();
    responsePreview = rawText.slice(0, 1000);
  } catch (err: any) {
    ok = false;
    responsePreview = err?.message || 'Erreur réseau sortante.';
  }

  const nowIso = new Date().toISOString();
  const updated: ConnectedOrgIntegration = {
    ...existing,
    triggersCount: existing.triggersCount + 1,
    updatedAt: nowIso,
  };
  await persistIntegrationUpdate(updated);

  const log: IntegrationExecutionLog = {
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    integrationId: existing.id,
    integrationName: existing.name,
    direction: 'outbound_action',
    httpStatus,
    success: ok,
    summary: ok
      ? `${method} ${finalSafeUrl.pathname} réussi (HTTP ${httpStatus})`
      : `Échec ${method} ${finalSafeUrl.pathname} (${httpStatus ?? 'réseau'}) : ${responsePreview.slice(0, 140)}`,
    durationMs: Date.now() - startedAt,
    createdAt: nowIso,
  };
  await appendIntegrationLog(log);

  return { ok, httpStatus, responsePreview, log };
}

export async function handleInboundIntegrationWebhook(input: {
  organizationId: string;
  slug: string;
  rawBody: string;
  signatureHeader?: string;
}): Promise<{ accepted: boolean; integrationName: string; log: IntegrationExecutionLog }> {
  const startedAt = Date.now();
  const connected = (await listConnectedIntegrations(input.organizationId)).find(
    (i) => i.slug === input.slug && i.status !== 'paused',
  );
  if (!connected) {
    throw new Error('Connecteur webhook non actif pour cette organisation.');
  }

  const expectedSecret = await readVaultSecret({
    organizationId: input.organizationId,
    kind: 'cms_token',
    targetId: `int_wh_${input.slug}`,
  });

  if (expectedSecret && process.env.ALLOW_UNSIGNED_WEBHOOKS_DEV !== 'true') {
    const cleanSig = String(input.signatureHeader || '').replace(/^sha256=/i, '').trim();
    const expectedHex = computeWebhookSignature(expectedSecret, input.rawBody || '');
    const a = Buffer.from(cleanSig, 'utf8');
    const b = Buffer.from(expectedHex, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new Error('Signature HMAC X-Geniis-Signature invalide ou absente.');
    }
  }

  const nowIso = new Date().toISOString();
  const updated: ConnectedOrgIntegration = {
    ...connected,
    triggersCount: connected.triggersCount + 1,
    updatedAt: nowIso,
  };
  await persistIntegrationUpdate(updated);

  const log: IntegrationExecutionLog = {
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    integrationId: connected.id,
    integrationName: connected.name,
    direction: 'inbound_webhook',
    httpStatus: 200,
    success: true,
    summary: `Événement entrant reçu (${input.rawBody.length} octets) et journalisé.`,
    durationMs: Date.now() - startedAt,
    createdAt: nowIso,
  };
  await appendIntegrationLog(log);

  return { accepted: true, integrationName: connected.name, log };
}

export async function disconnectOrgIntegration(
  organizationId: string,
  integrationId: string,
): Promise<{ deleted: boolean }> {
  const existing = (await listConnectedIntegrations(organizationId)).find((i) => i.id === integrationId);
  const list = memIntegrations.get(organizationId) || [];
  memIntegrations.set(
    organizationId,
    list.filter((i) => i.id !== integrationId),
  );

  await deleteVaultSecret({
    organizationId,
    kind: 'cms_token',
    targetId: `int_api_${integrationId}`,
  }).catch(() => undefined);

  if (existing) {
    await deleteVaultSecret({
      organizationId,
      kind: 'cms_token',
      targetId: `int_wh_${existing.slug}`,
    }).catch(() => undefined);
  }

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      await admin
        .from('org_integrations')
        .delete()
        .eq('id', integrationId)
        .eq('organization_id', organizationId);
    } catch {
      // non-blocking
    }
  }

  return { deleted: true };
}
