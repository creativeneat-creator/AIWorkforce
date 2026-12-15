import express from 'express';
import { verifySupabaseAuth, type AuthenticatedRequest } from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import { phase46Repo } from '../services/repositoryPhase46.ts';
import { siteAutopilotEngine } from '../services/siteAutopilotEngine.ts';
import { syncWooCommerceStock } from '../services/cmsAndRuntime.ts';
import { maskSecret } from '../services/vault.ts';
import type {
  AgentSitePermissionItem,
  CmsProvider,
  SiteAutonomyLevel,
} from '../../src/shared/types.ts';

export const siteAutopilotRouter = express.Router();

async function ensureOrgAccess(req: AuthenticatedRequest, organizationId: string) {
  if (!req.isPreviewSession && req.authUser) {
    await repository.assertOrganizationAccess(req.authUser.id, organizationId);
  }
}

function getActorId(req: AuthenticatedRequest): string {
  return req.authUser?.id || 'preview-user';
}

/**
 * POST /api/agents/site-autopilot/analyze
 * Non-intrusive scan of external site + context-aware permission matrix generation
 */
siteAutopilotRouter.post(
  '/agents/site-autopilot/analyze',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const url = String(req.body?.url || '').trim();
      const agentId = req.body?.agentId ? String(req.body.agentId) : undefined;
      const organizationId = req.body?.organizationId ? String(req.body.organizationId).trim() : undefined;

      if (!url) {
        return res.status(400).json({ error: 'URL du site web requise pour l’analyse.' });
      }
      if (organizationId) {
        await ensureOrgAccess(req, organizationId);
      }

      // Resolve agent information if provided
      let agentName = 'Agent Polyvalent';
      let agentRole = 'Employé IA Opérationnel';

      if (agentId) {
        const agent = await repository.findAgentById(agentId, organizationId);
        if (agent) {
          agentName = agent.name;
          agentRole = agent.roleTitle || agent.department;
        }
      }

      // 1. Inspect website (SSRF-protected scan: tech stack, CMS, frameworks, WAF, sitemap, forms, endpoints)
      const stack = await siteAutopilotEngine.inspectWebsite(url);

      // 2. Derive tailored least-privilege permission matrix
      const permissionsMatrix = siteAutopilotEngine.derivePermissionMatrix(stack, agentRole);

      // 3. Plain-French reassuring role synthesis
      const roleSynthesis = siteAutopilotEngine.buildRoleSynthesis(
        agentName,
        agentRole,
        permissionsMatrix,
      );

      // 4. Recommended autonomy level
      const recommendedAutonomyLevel: SiteAutonomyLevel = 'assistant';

      // 5. CMS-tailored credential setup instructions (pre-filled WP deep-link or universal webhook snippet)
      const setupInstructions = siteAutopilotEngine.generateSetupInstructions(stack, agentName);

      return res.json({
        ok: true,
        payload: {
          siteUrl: stack.normalizedUrl,
          agentId: agentId || null,
          agentName,
          agentRole,
          roleSynthesis,
          stack,
          permissionsMatrix,
          recommendedAutonomyLevel,
          setupInstructions,
        },
      });
    } catch (err: any) {
      console.error('[SiteAutopilot] Analyze error:', err);
      return res.status(400).json({
        error: err?.message || 'Erreur lors de l’analyse automatique du site web.',
      });
    }
  },
);

/**
 * POST /api/agents/site-autopilot/dry-run
 * Trigger a live dry-run probe on an existing or pending connection
 */
siteAutopilotRouter.post(
  '/agents/site-autopilot/dry-run',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || req.query?.organizationId || '').trim();
      if (organizationId) {
        await ensureOrgAccess(req, organizationId);
      }
      const siteUrl = String(req.body?.siteUrl || '').trim();
      const provider = (req.body?.provider || 'wordpress') as CmsProvider;
      const username = req.body?.username ? String(req.body.username).trim() : undefined;
      const secretToken = req.body?.secretToken ? String(req.body.secretToken).trim() : undefined;
      const detectedStack = req.body?.detectedStack || { normalizedUrl: siteUrl, url: siteUrl };

      const dryRun = await siteAutopilotEngine.runDryRunProbe(
        detectedStack,
        provider,
        username,
        secretToken,
      );

      if (req.body?.connectionId && organizationId) {
        await phase46Repo.updateCmsStatus(
          organizationId,
          String(req.body.connectionId),
          dryRun.success ? 'connected' : 'error',
          dryRun.success ? null : dryRun.warningMessage || dryRun.reportSummary,
        );
      }

      return res.json({ ok: true, dryRun });
    } catch (err: any) {
      console.error('[SiteAutopilot] Dry-run error:', err);
      return res.status(400).json({
        error: err?.message || 'Erreur lors du test dry-run.',
      });
    }
  },
);

/**
 * POST /api/agents/site-autopilot/connect
 * Save connection, perform dry-run verification, encrypt credentials, and dispatch welcome task to Agent Desk
 */
siteAutopilotRouter.post(
  '/agents/site-autopilot/connect',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || req.query?.organizationId || '').trim();
      if (!organizationId) {
        return res.status(400).json({ error: 'Identifiant d’organisation requis.' });
      }
      await ensureOrgAccess(req, organizationId);

      const rawSiteUrl = String(req.body?.siteUrl || '').trim();
      if (!rawSiteUrl) {
        return res.status(400).json({ error: 'URL du site web requise.' });
      }
      const siteUrl = siteAutopilotEngine.normalizeUrl(rawSiteUrl);

      const agentId = req.body?.agentId ? String(req.body.agentId) : undefined;
      const provider = (req.body?.provider || 'wordpress') as CmsProvider;
      const label = String(req.body?.label || req.body?.siteTitle || 'Mon Site Web').trim();
      const username = req.body?.username ? String(req.body.username).trim() : null;
      const secretToken = req.body?.secretToken ? String(req.body.secretToken).trim() : '';
      const autonomyLevel = (['assistant', 'semi_autonomous', 'autopilot'].includes(
        req.body?.autonomyLevel,
      )
        ? req.body.autonomyLevel
        : 'assistant') as SiteAutonomyLevel;
      const permissionsMatrix = Array.isArray(req.body?.permissionsMatrix)
        ? (req.body.permissionsMatrix as AgentSitePermissionItem[])
        : [];
      const detectedStack = req.body?.detectedStack || {
        url: siteUrl,
        normalizedUrl: siteUrl,
        pageTitle: label,
      };

      // Resolve agent
      let agentName = 'Agent Polyvalent';
      let agentRole = 'Employé Opérationnel';
      if (agentId) {
        const agent = await repository.findAgentById(agentId, organizationId);
        if (agent) {
          agentName = agent.name;
          agentRole = agent.roleTitle || agent.department;
        }
      }

      // 1. Run live dry-run probe
      const dryRun = await siteAutopilotEngine.runDryRunProbe(
        { ...detectedStack, normalizedUrl: siteUrl },
        provider,
        username || undefined,
        secretToken || undefined,
      );

      // 2. Persist CMS connection in Postgres / Preview store + encrypt secret in Vault
      const connection = await phase46Repo.createCmsConnection(
        {
          organizationId,
          provider,
          label,
          siteUrl,
          username,
          authSecretMasked: secretToken ? maskSecret(secretToken) : null,
          status: dryRun.success ? 'connected' : 'configured',
          assignedAgentId: agentId || null,
          assignedAgentName: agentName,
          detectedStack,
          permissionsMatrix,
          autonomyLevel,
          dryRunResult: dryRun,
          lastVerifiedAt: new Date().toISOString(),
          lastError: dryRun.success ? null : dryRun.warningMessage || null,
        },
        secretToken || undefined,
      );

      await repository.recordAudit(organizationId, {
        actorType: 'human',
        actorId: getActorId(req),
        action: 'cms.autopilot.connected',
        targetType: 'cms_connection',
        targetId: connection.id,
        riskClass: autonomyLevel === 'autopilot' ? 'C' : 'B',
        decision: 'approved',
        metadata: {
          siteUrl,
          provider,
          assignedAgentId: agentId || null,
          autonomyLevel,
          writeSandboxTested: dryRun.writeSandboxTested,
        },
      });

      // 3. Dispatch automated welcome and 3 priority missions to the Agent's Desk
      if (agentId) {
        await siteAutopilotEngine.notifyAgentDesk({
          organizationId,
          agentId,
          agentName,
          agentRole,
          siteUrl,
          siteTitle: label,
          cmsLabel: detectedStack.cmsLabel || label,
          autonomyLevel,
          dryRun,
        });
      }

      return res.json({
        ok: true,
        connection,
        dryRun,
        message: `Connexion établie avec succès ! ${agentName} a vérifié ${label} et identifié 3 missions prioritaires pour aujourd’hui.`,
      });
    } catch (err: any) {
      console.error('[SiteAutopilot] Connect error:', err);
      return res.status(400).json({
        error: err?.message || 'Erreur lors de la connexion du site à l’agent.',
      });
    }
  },
);

/**
 * POST /api/agents/site-autopilot/disconnect
 * Immediately revoke access, wipe vault secret, audit log, and notify agent desk
 */
siteAutopilotRouter.post(
  '/agents/site-autopilot/disconnect',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || req.query?.organizationId || '').trim();
      const connectionId = String(req.body?.connectionId || '').trim();

      if (!organizationId || !connectionId) {
        return res.status(400).json({ error: 'Identifiant d’organisation et de connexion requis.' });
      }
      await ensureOrgAccess(req, organizationId);

      const existing = await phase46Repo.findCmsConnection(organizationId, connectionId);
      await phase46Repo.deleteCmsConnection(organizationId, connectionId);

      await repository.recordAudit(organizationId, {
        actorType: 'human',
        actorId: getActorId(req),
        action: 'cms.autopilot.disconnected',
        targetType: 'cms_connection',
        targetId: connectionId,
        riskClass: 'D',
        decision: 'approved',
        metadata: {
          siteUrl: existing?.siteUrl || null,
          assignedAgentId: existing?.assignedAgentId || null,
        },
      });

      if (existing?.assignedAgentId) {
        await siteAutopilotEngine.notifyAgentDeskDisconnected({
          organizationId,
          agentId: existing.assignedAgentId,
          siteTitle: existing.label,
          siteUrl: existing.siteUrl,
        });
      }

      return res.json({
        ok: true,
        message: 'Liaison coupée immédiatement. Tous les accès de l’agent au site ont été révoqués sans impacter votre site.',
      });
    } catch (err: any) {
      console.error('[SiteAutopilot] Disconnect error:', err);
      return res.status(500).json({
        error: err?.message || 'Erreur lors de la révocation de la liaison.',
      });
    }
  },
);

/**
 * POST /api/agents/site-autopilot/connections/:id/woocommerce/sync-stock
 * Synchronize WooCommerce product stock quantities & low-stock alerts
 */
siteAutopilotRouter.post(
  '/agents/site-autopilot/connections/:id/woocommerce/sync-stock',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || req.query?.organizationId || '').trim();
      const connectionId = String(req.params.id || '').trim();
      if (!organizationId || !connectionId) {
        return res.status(400).json({ error: 'organizationId et identifiant de connexion requis.' });
      }
      await ensureOrgAccess(req, organizationId);

      const connection = await phase46Repo.findCmsConnection(organizationId, connectionId);
      if (!connection) {
        return res.status(404).json({ error: 'Connexion CMS introuvable.' });
      }
      if (connection.provider !== 'woocommerce' && connection.provider !== 'wordpress') {
        return res.status(400).json({
          error: 'La synchronisation des stocks WooCommerce est disponible uniquement sur une boutique WooCommerce/WordPress.',
        });
      }

      const secretToken = await phase46Repo.getCmsSecretToken(organizationId, connectionId);
      const syncResult = await syncWooCommerceStock({
        siteUrl: connection.siteUrl,
        username: connection.username,
        secretToken,
      });

      await repository.recordAudit(organizationId, {
        actorType: 'human',
        actorId: getActorId(req),
        action: 'cms.woocommerce.sync_stock',
        targetType: 'cms_connection',
        targetId: connectionId,
        riskClass: 'B',
        decision: syncResult.ok ? 'approved' : 'blocked',
        metadata: {
          siteUrl: connection.siteUrl,
          productsCount: syncResult.productsCount,
          lowStockCount: syncResult.lowStockCount,
        },
      });

      return res.json({
        connectionId,
        siteUrl: connection.siteUrl,
        ...syncResult,
      });
    } catch (err: any) {
      return res.status(400).json({
        error: err?.message || 'Erreur lors de la synchronisation des stocks WooCommerce.',
      });
    }
  },
);
