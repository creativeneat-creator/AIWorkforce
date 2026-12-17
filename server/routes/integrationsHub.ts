import express from 'express';
import { verifySupabaseAuth, type AuthenticatedRequest } from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import {
  INTEGRATION_CATEGORIES,
  INTEGRATION_RECIPES,
  searchIntegrationsCatalog,
} from '../../src/shared/integrationsCatalog3000.ts';
import {
  connectOrgIntegration,
  disconnectOrgIntegration,
  executeIntegrationOutboundAction,
  handleInboundIntegrationWebhook,
  listConnectedIntegrations,
  listIntegrationLogs,
  testOrgIntegrationLive,
} from '../services/integrationsHubEngine.ts';
import type { IntegrationAuthProtocol } from '../../src/shared/types.ts';

const integrationsHubRouter = express.Router();

async function ensureOrgAccess(req: AuthenticatedRequest, organizationId: string) {
  if (!organizationId) {
    throw new Error('organizationId requis.');
  }
  if (!req.isPreviewSession && req.authUser) {
    await repository.assertOrganizationAccess(req.authUser.id, organizationId);
  }
}

function getRequestBaseUrl(req: express.Request): string {
  const host = req.get('x-forwarded-host') || req.get('host');
  const proto = (req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
  return host ? `${proto}://${host}` : '';
}

// Search the 3,120+ Native Integrations catalog
integrationsHubRouter.get('/integrations/catalog', verifySupabaseAuth, (req, res) => {
  const query = String(req.query.q || '').trim();
  const category = String(req.query.category || 'ALL').trim();
  const protocol = String(req.query.protocol || 'all').trim() as IntegrationAuthProtocol | 'all';
  const popularOnly = req.query.popular === 'true' || req.query.popular === '1';
  const limit = Number(req.query.limit || 48);
  const offset = Number(req.query.offset || 0);

  const result = searchIntegrationsCatalog({
    query,
    category,
    protocol,
    popularOnly,
    limit,
    offset,
  });

  res.json({
    ...result,
    categories: INTEGRATION_CATEGORIES,
  });
});

// 1-Click automation recipes
integrationsHubRouter.get('/integrations/recipes', verifySupabaseAuth, (_req, res) => {
  res.json({ recipes: INTEGRATION_RECIPES });
});

// List connected integrations for an organization
integrationsHubRouter.get('/integrations/connected', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const items = await listConnectedIntegrations(orgId);
    res.json({ items });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur chargement intégrations connectées.' });
  }
});

// List recent execution/webhook logs
integrationsHubRouter.get('/integrations/logs', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const logs = await listIntegrationLogs(orgId, 40);
    res.json({ logs });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur chargement journaux intégrations.' });
  }
});

// Connect any integration from the 3,120+ catalog in 1 step (<30 seconds)
integrationsHubRouter.post('/integrations/connect', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const catalogIdOrSlug = String(req.body?.catalogId || req.body?.slug || '').trim();
    await ensureOrgAccess(req, orgId);

    const out = await connectOrgIntegration({
      organizationId: orgId,
      catalogIdOrSlug,
      authProtocol: req.body?.authProtocol,
      baseUrl: typeof req.body?.baseUrl === 'string' ? req.body.baseUrl : undefined,
      secretToken: typeof req.body?.secretToken === 'string' ? req.body.secretToken : undefined,
      webhookOutboundUrl:
        typeof req.body?.webhookOutboundUrl === 'string' ? req.body.webhookOutboundUrl : undefined,
      requestBaseUrl: getRequestBaseUrl(req),
    });

    // Automatically run a live connection health ping when baseUrl or webhookOutboundUrl is provided
    let pingResult: { ok: boolean; statusCode: number | null; message: string } | null = null;
    if (req.body?.autoTest !== false) {
      pingResult = await testOrgIntegrationLive(orgId, out.integration.id).catch(() => null);
    }

    res.status(201).json({
      integration: (pingResult as any)?.integration || out.integration,
      inboundWebhookSecret: out.inboundWebhookSecret,
      ping: pingResult,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de connecter l’intégration.' });
  }
});

// Live connection test
integrationsHubRouter.post('/integrations/:id/test', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const integrationId = String(req.params.id || '').trim();
    await ensureOrgAccess(req, orgId);
    const result = await testOrgIntegrationLive(orgId, integrationId);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur test connexion.' });
  }
});

// Execute an outbound API/Webhook call through a connected integration
integrationsHubRouter.post('/integrations/:id/execute', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const integrationId = String(req.params.id || '').trim();
    await ensureOrgAccess(req, orgId);

    const out = await executeIntegrationOutboundAction({
      organizationId: orgId,
      integrationId,
      pathOrAction: typeof req.body?.path === 'string' ? req.body.path : undefined,
      method: req.body?.method,
      payload: req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : undefined,
    });
    res.json(out);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Échec exécution action externe.' });
  }
});

// Disconnect an integration
integrationsHubRouter.delete('/integrations/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || req.body?.organizationId || '').trim();
    const integrationId = String(req.params.id || '').trim();
    await ensureOrgAccess(req, orgId);
    const out = await disconnectOrgIntegration(orgId, integrationId);
    res.json(out);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur déconnexion intégration.' });
  }
});

// Public signed inbound webhook receiver for any of the 3,120+ connectors
integrationsHubRouter.post('/integrations/webhook/:orgId/:slug', async (req, res) => {
  try {
    const orgId = String(req.params.orgId || '').trim();
    const slug = String(req.params.slug || '').trim();
    const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
    const sig = req.get('x-geniis-signature') || '';
    const out = await handleInboundIntegrationWebhook({
      organizationId: orgId,
      slug,
      rawBody,
      signatureHeader: sig,
    });
    res.json(out);
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Webhook refusé.' });
  }
});

export { integrationsHubRouter };
