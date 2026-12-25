import express from 'express';
import type { GenuisSeoLaunchTarget } from '../../src/shared/genuisSeoBridgeTypes.ts';
import {
  createSiteLaunchToken,
  dismissNotification,
  getGenuisSeoBridgeStatus,
  getSiteTrackingSnippet,
  listEligibleSitesWithSeoSummary,
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  processGenuisSeoOutboxBatch,
  processInboundGenuisSeoWebhook,
  runAdminGlobalBackfill,
  syncSitesBatchForOrg,
  triggerRemoteSiteAudit,
  verifyInboundGenuisSeoWebhook,
} from '../services/genuisSeoBridgeService.ts';
import { isConfiguredPlatformAdminEmail, isNonAdminDemoEmail, isOfficialDemoAdminEmail } from '../services/adminIdentity.ts';
import { phase46Repo } from '../services/repositoryPhase46.ts';
import { repository } from '../services/repository.ts';
import { verifySupabaseAuth, type AuthenticatedRequest } from '../services/supabase.ts';

export const genuisSeoBridgeRouter = express.Router();

const ALLOWED_LAUNCH_TARGETS = new Set<GenuisSeoLaunchTarget>([
  'analytics',
  'search_console',
  'audit',
  'war_room',
  'setup',
]);

async function ensureOrgAccess(req: AuthenticatedRequest, organizationId: string) {
  if (!organizationId) {
    throw new Error('Identifiant d’espace requis.');
  }
  if (!req.isPreviewSession && req.authUser) {
    await repository.assertOrganizationAccess(req.authUser.id, organizationId);
  }
}

async function ensurePlatformAdmin(req: AuthenticatedRequest, orgId?: string) {
  const email = (req.authUser?.email || '').toLowerCase();
  const demoKey = req.platformSession?.demoKey;
  if (isNonAdminDemoEmail(email) || demoKey === 'enterprise' || demoKey === 'individual') {
    throw new Error('Action réservée à l’administrateur de la plateforme.');
  }
  if (
    isOfficialDemoAdminEmail(email) ||
    isConfiguredPlatformAdminEmail(email) ||
    Boolean(req.platformSession?.isPlatformAdmin)
  ) {
    await repository.assertAdminAuthority(req.authUser?.id || 'preview-user', orgId || 'preview-org-default');
    return;
  }
  if (req.isPreviewSession || !req.authUser) {
    throw new Error('Action réservée à l’administrateur de la plateforme.');
  }
  await repository.assertAdminAuthority(req.authUser.id, orgId || 'preview-org-default');
}

// ==================== 1. WEBHOOK ENTRANT SIGNÉ HMAC ====================

genuisSeoBridgeRouter.post('/webhooks/genuis-seo', async (req: express.Request, res: express.Response) => {
  try {
    const rawBody =
      (req as express.Request & { rawBody?: Buffer }).rawBody || JSON.stringify(req.body || {});
    const verification = verifyInboundGenuisSeoWebhook({
      rawBody,
      timestampHeader: req.get('x-genuis-timestamp'),
      nonceHeader: req.get('x-genuis-nonce'),
      signatureHeader: req.get('x-genuis-signature') || req.get('x-hub-signature-256'),
    });

    if (!verification.ok) {
      res.status(verification.statusCode).json({ error: verification.reason });
      return;
    }

    const result = await processInboundGenuisSeoWebhook(req.body || {});
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Événement webhook invalide.' });
  }
});

// ==================== 2. STATUT & SITES RELIÉS ====================

genuisSeoBridgeRouter.get(
  '/genuis-seo-bridge/status',
  verifySupabaseAuth,
  async (_req: AuthenticatedRequest, res) => {
    res.json({ ok: true, status: getGenuisSeoBridgeStatus() });
  },
);

genuisSeoBridgeRouter.get(
  '/genuis-seo-bridge/sites',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.query.organizationId || '').trim();
      await ensureOrgAccess(req, organizationId);
      const state = await phase46Repo.getState(organizationId);
      const sites = await listEligibleSitesWithSeoSummary(organizationId, state.cmsConnections || []);
      res.json({ ok: true, status: getGenuisSeoBridgeStatus(), sites });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Impossible de charger vos sites SEO.' });
    }
  },
);

genuisSeoBridgeRouter.post(
  '/genuis-seo-bridge/sync-all',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || '').trim();
      await ensureOrgAccess(req, organizationId);
      const state = await phase46Repo.getState(organizationId);
      const result = await syncSitesBatchForOrg(organizationId, state.cmsConnections || []);
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Synchronisation impossible pour le moment.' });
    }
  },
);

genuisSeoBridgeRouter.get(
  '/genuis-seo-bridge/sites/:cmsId/snippet',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.query.organizationId || '').trim();
      await ensureOrgAccess(req, organizationId);
      const conn = await phase46Repo.findCmsConnection(organizationId, req.params.cmsId);
      if (!conn) {
        res.status(404).json({ error: 'Site introuvable dans cet espace.' });
        return;
      }
      const snippet = await getSiteTrackingSnippet(organizationId, conn);
      res.json({ ok: true, snippet });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Impossible de récupérer le code de suivi.' });
    }
  },
);

genuisSeoBridgeRouter.post(
  '/genuis-seo-bridge/sites/:cmsId/audit',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || '').trim();
      await ensureOrgAccess(req, organizationId);
      const conn = await phase46Repo.findCmsConnection(organizationId, req.params.cmsId);
      if (!conn) {
        res.status(404).json({ error: 'Site introuvable dans cet espace.' });
        return;
      }
      const auditType = req.body?.auditType === 'full_war_room' ? 'full_war_room' : 'express';
      const result = await triggerRemoteSiteAudit(organizationId, conn, auditType);
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Impossible de lancer l’audit SEO.' });
    }
  },
);

genuisSeoBridgeRouter.post(
  '/genuis-seo-bridge/sites/:cmsId/launch',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || '').trim();
      await ensureOrgAccess(req, organizationId);
      const conn = await phase46Repo.findCmsConnection(organizationId, req.params.cmsId);
      if (!conn) {
        res.status(404).json({ error: 'Site introuvable dans cet espace.' });
        return;
      }
      const rawTarget = String(req.body?.target || 'analytics').trim() as GenuisSeoLaunchTarget;
      const target: GenuisSeoLaunchTarget = ALLOWED_LAUNCH_TARGETS.has(rawTarget) ? rawTarget : 'analytics';
      const launch = await createSiteLaunchToken({
        organizationId,
        userId: req.authUser?.id || 'preview-user',
        userEmail: req.authUser?.email || undefined,
        connection: conn,
        target,
      });
      res.json(launch);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Impossible d’ouvrir Genuis SEO.' });
    }
  },
);

// ==================== 3. ADMIN : BACKFILL & FILE D'ATTENTE ====================

genuisSeoBridgeRouter.post(
  '/genuis-seo-bridge/admin/backfill',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      await ensurePlatformAdmin(req, String(req.body?.organizationId || '').trim() || undefined);
      const backfill = await runAdminGlobalBackfill();
      const flushed = await processGenuisSeoOutboxBatch(25);
      res.json({ ...backfill, outboxFlushed: flushed });
    } catch (err: any) {
      res.status(403).json({ error: err?.message || 'Accès refusé.' });
    }
  },
);

// ==================== 4. CENTRE DE NOTIFICATIONS UTILISATEUR ====================

genuisSeoBridgeRouter.get(
  '/genuis-seo-bridge/notifications',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.query.organizationId || '').trim();
      await ensureOrgAccess(req, organizationId);
      const limit = Number(req.query.limit || 25);
      const payload = await listUserNotifications(organizationId, Number.isFinite(limit) ? limit : 25);
      res.json({ ok: true, ...payload });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Impossible de charger les notifications.' });
    }
  },
);

genuisSeoBridgeRouter.patch(
  '/genuis-seo-bridge/notifications/:id/read',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || req.query.organizationId || '').trim();
      await ensureOrgAccess(req, organizationId);
      await markNotificationRead(organizationId, req.params.id);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Impossible de mettre à jour la notification.' });
    }
  },
);

genuisSeoBridgeRouter.post(
  '/genuis-seo-bridge/notifications/read-all',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || '').trim();
      await ensureOrgAccess(req, organizationId);
      await markAllNotificationsRead(organizationId);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Impossible de tout marquer comme lu.' });
    }
  },
);

genuisSeoBridgeRouter.delete(
  '/genuis-seo-bridge/notifications/:id',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || req.query.organizationId || '').trim();
      await ensureOrgAccess(req, organizationId);
      await dismissNotification(organizationId, req.params.id);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Impossible de masquer la notification.' });
    }
  },
);
