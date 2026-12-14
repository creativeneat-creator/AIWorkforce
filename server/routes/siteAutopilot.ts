import express from 'express';
import { verifySupabaseAuth, type AuthenticatedRequest } from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import { repositoryPhase46 } from '../services/repositoryPhase46.ts';
import { siteAutopilotEngine } from '../services/siteAutopilotEngine.ts';
import { maskSecret } from '../services/vault.ts';
import type {
  AgentSitePermissionItem,
  CmsProvider,
  SiteAutonomyLevel,
} from '../../src/shared/types.ts';

export const siteAutopilotRouter = express.Router();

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
      const organizationId = req.body?.organizationId ? String(req.body.organizationId) : undefined;

      if (!url) {
        return res.status(400).json({ error: 'URL du site web requise pour l’analyse.' });
      }

      // Resolve agent information if provided
      let agentName = 'Agent Polyvalent';
      let agentRole = 'Employé IA Opérationnel';

      if (agentId) {
        const agent = await repository.findAgentById(agentId);
        if (agent) {
          agentName = agent.displayName;
          agentRole = agent.roleTitle || agent.systemRole;
        }
      }

      // 1. Inspect website (tech stack, CMS, frameworks, WAF, sitemap, endpoints)
      const stack = await siteAutopilotEngine.inspectWebsite(url);

      // 2. Derive tailored least-privilege permission matrix
      const permissionsMatrix = siteAutopilotEngine.derivePermissionMatrix(stack, agentRole);

      // 3. Recommended autonomy level
      const recommendedAutonomyLevel: SiteAutonomyLevel = 'assistant';

      // 4. CMS-tailored credential setup instructions
      const setupInstructions = siteAutopilotEngine.generateSetupInstructions(stack, agentName);

      return res.json({
        ok: true,
        payload: {
          siteUrl: stack.normalizedUrl,
          agentId: agentId || null,
          agentName,
          agentRole,
          stack,
          permissionsMatrix,
          recommendedAutonomyLevel,
          setupInstructions,
        },
      });
    } catch (err: any) {
      console.error('[SiteAutopilot] Analyze error:', err);
      return res.status(500).json({
        error: err?.message || 'Erreur lors de l’analyse automatique du site web.',
      });
    }
  },
);

/**
 * POST /api/agents/site-autopilot/connect
 * Save connection, perform dry-run verification, encrypt credentials, and dispatch welcome task to Agent Desk!
 */
siteAutopilotRouter.post(
  '/agents/site-autopilot/connect',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || req.organizationId || '').trim();
      if (!organizationId) {
        return res.status(400).json({ error: 'Identifiant d’organisation requis.' });
      }

      const siteUrl = String(req.body?.siteUrl || '').trim();
      if (!siteUrl) {
        return res.status(400).json({ error: 'URL du site web requise.' });
      }

      const agentId = req.body?.agentId ? String(req.body.agentId) : undefined;
      const provider = (req.body?.provider || 'wordpress') as CmsProvider;
      const label = String(req.body?.label || req.body?.siteTitle || 'Mon Site Web').trim();
      const username = req.body?.username ? String(req.body.username).trim() : null;
      const secretToken = req.body?.secretToken ? String(req.body.secretToken).trim() : '';
      const autonomyLevel = (req.body?.autonomyLevel || 'assistant') as SiteAutonomyLevel;
      const permissionsMatrix = (req.body?.permissionsMatrix || []) as AgentSitePermissionItem[];
      const detectedStack = req.body?.detectedStack || {};

      // Resolve agent
      let agentName = 'Agent Polyvalent';
      let agentRole = 'Employé Opérationnel';
      if (agentId) {
        const agent = await repository.findAgentById(agentId);
        if (agent) {
          agentName = agent.displayName;
          agentRole = agent.roleTitle || agent.systemRole;
        }
      }

      // 1. Run live dry-run probe
      const dryRun = await siteAutopilotEngine.runDryRunProbe(
        detectedStack,
        provider,
        username || undefined,
        secretToken || undefined,
      );

      // 2. Persist CMS connection in Postgres
      const connection = await repositoryPhase46.createCmsConnection(
        {
          organizationId,
          provider,
          label,
          siteUrl,
          username,
          authSecretMasked: secretToken ? maskSecret(secretToken) : null,
          status: 'connected',
          assignedAgentId: agentId || null,
          assignedAgentName: agentName,
          detectedStack,
          permissionsMatrix,
          autonomyLevel,
          dryRunResult: dryRun,
          lastVerifiedAt: new Date().toISOString(),
          lastError: null,
        },
        secretToken || undefined,
      );

      // 3. Dispatch automated welcome and mission plan to the Agent's Desk!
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
        message: `Site « ${label} » relié avec succès à l'agent ${agentName} (Mode ${autonomyLevel}).`,
      });
    } catch (err: any) {
      console.error('[SiteAutopilot] Connect error:', err);
      return res.status(500).json({
        error: err?.message || 'Erreur lors de la connexion du site à l’agent.',
      });
    }
  },
);

/**
 * POST /api/agents/site-autopilot/dry-run
 * Trigger an instant dry-run probe on an existing or pending connection
 */
siteAutopilotRouter.post(
  '/agents/site-autopilot/dry-run',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || req.organizationId || '').trim();
      const siteUrl = String(req.body?.siteUrl || '').trim();
      const provider = (req.body?.provider || 'wordpress') as CmsProvider;
      const username = req.body?.username ? String(req.body.username).trim() : undefined;
      const secretToken = req.body?.secretToken ? String(req.body.secretToken).trim() : undefined;
      const detectedStack = req.body?.detectedStack || {};

      const dryRun = await siteAutopilotEngine.runDryRunProbe(
        detectedStack,
        provider,
        username,
        secretToken,
      );

      if (req.body?.connectionId) {
        await repositoryPhase46.updateCmsStatus(
          organizationId,
          String(req.body.connectionId),
          'connected',
          dryRun.reportSummary,
        );
      }

      return res.json({ ok: true, dryRun });
    } catch (err: any) {
      console.error('[SiteAutopilot] Dry-run error:', err);
      return res.status(500).json({
        error: err?.message || 'Erreur lors du test dry-run.',
      });
    }
  },
);

/**
 * POST /api/agents/site-autopilot/disconnect
 * Safely disconnect site and notify agent desk
 */
siteAutopilotRouter.post(
  '/agents/site-autopilot/disconnect',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || req.organizationId || '').trim();
      const connectionId = String(req.body?.connectionId || '').trim();

      if (!connectionId) {
        return res.status(400).json({ error: 'Identifiant de connexion requis.' });
      }

      await repositoryPhase46.deleteCmsConnection(organizationId, connectionId);

      return res.json({
        ok: true,
        message: 'Liaison révoquée immédiatement. L’agent n’a plus aucun accès au site.',
      });
    } catch (err: any) {
      console.error('[SiteAutopilot] Disconnect error:', err);
      return res.status(500).json({
        error: err?.message || 'Erreur lors de la déconnexion.',
      });
    }
  },
);
