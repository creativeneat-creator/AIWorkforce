import express from 'express';
import { verifySupabaseAuth, type AuthenticatedRequest } from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import {
  WHATSADS_STATE_COOKIE_NAME,
  activateAndScanBusinessDna,
  createAgentAccessRequest,
  createWhatsAdsOAuthAuthorizeUrl,
  decideWhatsAdsAutopilotProposal,
  disconnectWhatsAdsBridge,
  exchangeWhatsAdsOAuthCode,
  generateDormantStockFlash,
  generateDualStudioCreative,
  generateExpressZeroJargonLaunch,
  getRevenueHunterState,
  getWhatsAdsBaseUrl,
  getWhatsAdsCallbackUri,
  getWhatsAdsConnectionStatus,
  getWhatsAdsWebhookUri,
  listWhatsAdsAutopilotProposals,
  markWhatsAdsCampaignSubmittedFromClient,
  prepareWhatsAdsCampaignAndCheckout,
  processWhatsAdsInboundWebhook,
  recordWhatsAdsObjectionAndPivot,
  resolveAgentAccessRequest,
  retargetWhatsAdsFromSeo,
  runCompetitorDuel,
  runRevenueHunterScan,
  saveWhatsAdsTokenAndRefreshStatus,
  syncWhatsAdsCampaignStats,
  toggleOrganicActionStatus,
  updateLeadStatus,
  WHATSADS_REQUIRED_SCOPES,
} from '../services/revenueHunterAndWhatsAds.ts';
import {
  boostWhatsAdsStorefront,
  prepareWhatsAdsStorefront,
  saveStorefrontLinkFromConfirmation,
  syncWhatsAdsStorefronts,
} from '../services/whatsadsStorefrontsService.ts';

export const revenueHunterWhatsAdsRouter = express.Router();
export const whatsadsOAuthCallbackRouter = express.Router();

const STATE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/whatsads/callback',
  maxAge: 600 * 1000,
};

function renderWhatsAdsCallbackHtml(success: boolean, errorMessage?: string): string {
  const payload = success
    ? { type: 'WHATSADS_OAUTH_SUCCESS' }
    : { type: 'WHATSADS_OAUTH_ERROR', error: errorMessage || 'Échec de la connexion WhatsAds.' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Compte WhatsAds relié à Geniis. Cette fenêtre va se fermer automatiquement.'
    : errorMessage || 'Liaison WhatsAds annulée ou échouée. Vous pouvez fermer cette fenêtre.';

  return `<!doctype html>
<html lang="fr">
  <head><meta charset="utf-8" /><title>Connexion WhatsAds · Geniis</title></head>
  <body style="font-family:system-ui,sans-serif;padding:32px;text-align:center;color:#0f172a;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/?section=revenue_hunter';
        }
      })();
    </script>
    <p>${statusText.replace(/</g, '&lt;')}</p>
  </body>
</html>`;
}

async function ensureOrgAccess(req: AuthenticatedRequest, organizationId: string) {
  if (!organizationId) {
    throw new Error('organizationId requis.');
  }
  if (!req.isPreviewSession && req.authUser) {
    await repository.assertOrganizationAccess(req.authUser.id, organizationId);
  }
}

// ==================== 1. WHATSADS OAUTH2 POPUP CALLBACK (BOTH SLASH VARIANTS) ====================

const handleWhatsAdsOAuthCallback = async (req: express.Request, res: express.Response) => {
  try {
    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const oauthErr = typeof req.query.error === 'string' ? req.query.error.trim() : '';
    const cookieNonce = req.cookies?.[WHATSADS_STATE_COOKIE_NAME];

    res.clearCookie(WHATSADS_STATE_COOKIE_NAME, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/auth/whatsads/callback',
    });

    if (oauthErr) {
      res.status(400).send(renderWhatsAdsCallbackHtml(false, oauthErr));
      return;
    }
    if (!code || !state) {
      res
        .status(400)
        .send(renderWhatsAdsCallbackHtml(false, 'Paramètres OAuth WhatsAds incomplets.'));
      return;
    }

    await exchangeWhatsAdsOAuthCode({ code, state, cookieNonce });
    res.send(renderWhatsAdsCallbackHtml(true));
  } catch (err: any) {
    res
      .status(400)
      .send(renderWhatsAdsCallbackHtml(false, err?.message || 'Échec liaison WhatsAds.'));
  }
};

whatsadsOAuthCallbackRouter.get('/auth/whatsads/callback', handleWhatsAdsOAuthCallback);
whatsadsOAuthCallbackRouter.get('/auth/whatsads/callback/', handleWhatsAdsOAuthCallback);

// ==================== 2. PUBLIC SIGNED HMAC WEBHOOK FROM WHATSADS ====================

const handleInboundWhatsAdsWebhook = async (req: express.Request, res: express.Response) => {
  try {
    const organizationId = req.params.organizationId ? String(req.params.organizationId).trim() : undefined;
    const rawBody =
      (req as express.Request & { rawBody?: Buffer }).rawBody || JSON.stringify(req.body || {});
    const sig = req.get('x-whatsads-signature') || req.get('x-hub-signature-256');
    const result = await processWhatsAdsInboundWebhook({
      organizationId,
      rawBody,
      signatureHeader: sig,
      payload: req.body || {},
    });
    res.json(result);
  } catch (err: any) {
    res.status(401).json({ error: err?.message || 'Webhook WhatsAds rejeté.' });
  }
};

revenueHunterWhatsAdsRouter.post('/webhooks/whatsads', handleInboundWhatsAdsWebhook);
revenueHunterWhatsAdsRouter.post('/webhooks/whatsads/:organizationId', handleInboundWhatsAdsWebhook);

// ==================== 3. REVENUE HUNTER & ACCESS GOVERNANCE ====================

revenueHunterWhatsAdsRouter.get('/revenue-hunter/state', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const state = await getRevenueHunterState(orgId);
    res.json(state);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur chargement Chasseur Clients.' });
  }
});

revenueHunterWhatsAdsRouter.post('/revenue-hunter/activate', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const userId = req.authUser?.id || 'preview-user';
    const result = await activateAndScanBusinessDna({
      userId,
      organizationId: orgId,
      companyOfferSummary: req.body?.companyOfferSummary,
      idealCustomerProfile: req.body?.idealCustomerProfile,
      valueProposition: req.body?.valueProposition,
      targetCountries: Array.isArray(req.body?.targetCountries) ? req.body.targetCountries : undefined,
      targetCities: Array.isArray(req.body?.targetCities) ? req.body.targetCities : undefined,
      targetSectors: Array.isArray(req.body?.targetSectors) ? req.body.targetSectors : undefined,
      competitorNames: Array.isArray(req.body?.competitorNames) ? req.body.competitorNames : undefined,
      competitorUrls: Array.isArray(req.body?.competitorUrls) ? req.body.competitorUrls : undefined,
      agentDisplayName: req.body?.agentDisplayName,
      mode: req.body?.mode === 'premium' ? 'premium' : req.body?.mode === 'eco' ? 'eco' : undefined,
    });
    res.status(201).json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible d’activer l’Agent Chasseur de Clients.' });
  }
});

revenueHunterWhatsAdsRouter.post('/revenue-hunter/scan', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const userId = req.authUser?.id || 'preview-user';
    const result = await runRevenueHunterScan({
      organizationId: orgId,
      userId,
      focusTopic: typeof req.body?.focusTopic === 'string' ? req.body.focusTopic : undefined,
      companyDifficulties:
        typeof req.body?.companyDifficulties === 'string' ? req.body.companyDifficulties : undefined,
      mode: req.body?.mode === 'premium' ? 'premium' : req.body?.mode === 'eco' ? 'eco' : undefined,
    });
    res.status(201).json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur lors du scan clients & veille.' });
  }
});

revenueHunterWhatsAdsRouter.patch('/revenue-hunter/leads/:leadId', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const wonRev =
      req.body?.wonRevenueMinor !== undefined && req.body?.wonRevenueMinor !== null
        ? Number(req.body.wonRevenueMinor)
        : undefined;
    const lead = await updateLeadStatus(
      orgId,
      String(req.params.leadId),
      req.body?.status || 'contacted',
      Number.isFinite(wonRev) ? wonRev : undefined,
    );
    res.json({ lead });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur mise à jour prospect.' });
  }
});

revenueHunterWhatsAdsRouter.post('/revenue-hunter/objections', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const userId = req.authUser?.id || 'preview-user';
    const result = await recordWhatsAdsObjectionAndPivot({
      organizationId: orgId,
      userId,
      topic: typeof req.body?.topic === 'string' ? req.body.topic : undefined,
      reason: typeof req.body?.reason === 'string' ? req.body.reason : undefined,
      mode: req.body?.mode === 'premium' ? 'premium' : req.body?.mode === 'eco' ? 'eco' : undefined,
    });
    res.status(201).json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur enregistrement objection & Plan B.' });
  }
});

revenueHunterWhatsAdsRouter.patch(
  '/revenue-hunter/organic-actions/:actionId',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const orgId = String(req.body?.organizationId || '').trim();
      await ensureOrgAccess(req, orgId);
      const status = req.body?.status === 'done' ? 'done' : 'ready';
      const organicPlaybook = await toggleOrganicActionStatus(orgId, String(req.params.actionId), status);
      res.json({ organicPlaybook });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Erreur mise à jour action organique.' });
    }
  },
);

revenueHunterWhatsAdsRouter.post('/revenue-hunter/competitor-duel', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const userId = req.authUser?.id || 'preview-user';
    const duel = await runCompetitorDuel({
      organizationId: orgId,
      userId,
      competitorName: String(req.body?.competitorName || 'Concurrent').trim(),
      competitorUrl: typeof req.body?.competitorUrl === 'string' ? req.body.competitorUrl : undefined,
      mode: req.body?.mode === 'premium' ? 'premium' : req.body?.mode === 'eco' ? 'eco' : undefined,
    });
    res.status(201).json({ duel });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur duel concurrentiel.' });
  }
});

revenueHunterWhatsAdsRouter.post('/revenue-hunter/dormant-stock-flash', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const userId = req.authUser?.id || 'preview-user';
    const flash = await generateDormantStockFlash({
      organizationId: orgId,
      userId,
      stockOrSlowOffer: String(req.body?.stockOrSlowOffer || '').trim(),
      discountOrBonus: typeof req.body?.discountOrBonus === 'string' ? req.body.discountOrBonus : undefined,
      city: typeof req.body?.city === 'string' ? req.body.city : undefined,
      mode: req.body?.mode === 'premium' ? 'premium' : req.body?.mode === 'eco' ? 'eco' : undefined,
    });
    res.status(201).json({ flash });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur génération offre flash stock.' });
  }
});

revenueHunterWhatsAdsRouter.post('/revenue-hunter/express-launch', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const userId = req.authUser?.id || 'preview-user';
    const express = await generateExpressZeroJargonLaunch({
      organizationId: orgId,
      userId,
      plainNeed: String(req.body?.plainNeed || '').trim(),
      cityOrArea: typeof req.body?.cityOrArea === 'string' ? req.body.cityOrArea : undefined,
      mode: req.body?.mode === 'premium' ? 'premium' : req.body?.mode === 'eco' ? 'eco' : undefined,
    });
    res.status(201).json({ express });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur mode express zéro jargon.' });
  }
});

revenueHunterWhatsAdsRouter.post('/revenue-hunter/access-requests', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const requestItem = await createAgentAccessRequest({
      organizationId: orgId,
      agentId: req.body?.agentId ?? null,
      agentName: String(req.body?.agentName || 'Agent Chasseur Clients'),
      requestedTool: String(req.body?.requestedTool || '').trim(),
      scopeDescription: String(req.body?.scopeDescription || '').trim(),
      reason: String(req.body?.reason || '').trim(),
      riskClass: req.body?.riskClass || 'C',
    });
    res.status(201).json({ request: requestItem });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur création demande d’accès.' });
  }
});

revenueHunterWhatsAdsRouter.post(
  '/revenue-hunter/access-requests/:requestId/resolve',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const orgId = String(req.body?.organizationId || '').trim();
      await ensureOrgAccess(req, orgId);
      const decision = req.body?.decision === 'approved' ? 'approved' : 'revoked';
      const requestItem = await resolveAgentAccessRequest({
        organizationId: orgId,
        requestId: String(req.params.requestId),
        decision,
        userId: req.authUser?.id || 'preview-user',
      });
      res.json({ request: requestItem });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Erreur validation demande d’accès.' });
    }
  },
);

// ==================== 4. WHATSADS OAUTH, STUDIO & NATIVE CHECKOUT BRIDGE ====================

revenueHunterWhatsAdsRouter.get('/whatsads/status', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const status = await getWhatsAdsConnectionStatus(orgId, refresh);
    res.json({ status });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur statut WhatsAds.' });
  }
});

revenueHunterWhatsAdsRouter.get('/whatsads/oauth/url', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const userId = req.authUser?.id || 'preview-user';
    const { url, nonce } = createWhatsAdsOAuthAuthorizeUrl({
      organizationId: orgId,
      userId,
      baseUrl: typeof req.query.baseUrl === 'string' ? req.query.baseUrl : undefined,
    });
    res.cookie(WHATSADS_STATE_COOKIE_NAME, nonce, STATE_COOKIE_OPTIONS);
    res.json({ url });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'OAuth2 WhatsAds indisponible.' });
  }
});

revenueHunterWhatsAdsRouter.post('/whatsads/connect-token', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const accessToken = String(req.body?.accessToken || '').trim();
    if (!accessToken) {
      res.status(400).json({ error: 'Jeton Bridge WhatsAds requis.' });
      return;
    }
    const status = await saveWhatsAdsTokenAndRefreshStatus({
      organizationId: orgId,
      authMode: 'bridge_token',
      baseUrl: typeof req.body?.baseUrl === 'string' ? req.body.baseUrl : undefined,
      accessToken,
      accountLabel: typeof req.body?.accountLabel === 'string' ? req.body.accountLabel : undefined,
    });
    res.json({ status });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible d’enregistrer la connexion WhatsAds.' });
  }
});

revenueHunterWhatsAdsRouter.post('/whatsads/disconnect', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    await disconnectWhatsAdsBridge(orgId);
    const status = await getWhatsAdsConnectionStatus(orgId, false);
    res.json({ status });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur déconnexion WhatsAds.' });
  }
});

revenueHunterWhatsAdsRouter.post('/whatsads/studio/generate', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const userId = req.authUser?.id || 'preview-user';
    const result = await generateDualStudioCreative({
      organizationId: orgId,
      userId,
      channelType: req.body?.channelType || 'whatsapp_status',
      studioSource: req.body?.studioSource || 'whatsads_ai_studio',
      creativeFormat: req.body?.creativeFormat || 'image_poster',
      productOrOffer: String(req.body?.productOrOffer || '').trim(),
      targetAudience: typeof req.body?.targetAudience === 'string' ? req.body.targetAudience : undefined,
      mode: req.body?.mode === 'premium' ? 'premium' : req.body?.mode === 'eco' ? 'eco' : undefined,
    });
    res.status(201).json({ creative: result });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur génération Studio publicitaire.' });
  }
});

revenueHunterWhatsAdsRouter.post('/whatsads/campaigns/prepare', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const result = await prepareWhatsAdsCampaignAndCheckout({
      organizationId: orgId,
      title: String(req.body?.title || 'Campagne Geniis -> WhatsAds').trim(),
      objective: typeof req.body?.objective === 'string' ? req.body.objective : 'LEAD_GENERATION',
      channelType: req.body?.channelType || 'whatsapp_status',
      billingModel: req.body?.billingModel || 'CPV',
      targetCountries: Array.isArray(req.body?.targetCountries) && req.body.targetCountries.length
        ? req.body.targetCountries
        : ['BJ'],
      targetCity: typeof req.body?.targetCity === 'string' ? req.body.targetCity : undefined,
      ageBracket: typeof req.body?.ageBracket === 'string' ? req.body.ageBracket : undefined,
      gender: typeof req.body?.gender === 'string' ? req.body.gender : undefined,
      interest: typeof req.body?.interest === 'string' ? req.body.interest : undefined,
      headline: String(req.body?.headline || '').trim(),
      bodyText: String(req.body?.bodyText || '').trim(),
      mediaUrl: typeof req.body?.mediaUrl === 'string' ? req.body.mediaUrl : undefined,
      studioSource: req.body?.studioSource || 'whatsads_ai_studio',
      aiStudioAssetId: req.body?.aiStudioAssetId || null,
    });
    res.status(201).json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur préparation campagne WhatsAds.' });
  }
});

revenueHunterWhatsAdsRouter.post(
  '/whatsads/campaigns/:campaignId/confirm-submitted',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const orgId = String(req.body?.organizationId || '').trim();
      await ensureOrgAccess(req, orgId);
      const campaign = await markWhatsAdsCampaignSubmittedFromClient({
        organizationId: orgId,
        localCampaignId: String(req.params.campaignId),
        whatsadsCampaignId: typeof req.body?.whatsadsCampaignId === 'string' ? req.body.whatsadsCampaignId : undefined,
        status: req.body?.status,
      });
      res.json({ campaign });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Erreur confirmation soumission WhatsAds.' });
    }
  },
);

revenueHunterWhatsAdsRouter.post(
  '/whatsads/campaigns/:campaignId/sync-stats',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const orgId = String(req.body?.organizationId || '').trim();
      await ensureOrgAccess(req, orgId);
      const campaign = await syncWhatsAdsCampaignStats(orgId, String(req.params.campaignId));
      res.json({ campaign });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Erreur synchronisation stats WhatsAds.' });
    }
  },
);

// ==================== 5. AUTOPILOT CAMPAIGN PROPOSALS & SEO HOT-BUYER RETARGETING ====================

revenueHunterWhatsAdsRouter.get(
  '/whatsads/autopilot/proposals',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const orgId = String(req.query.organizationId || '').trim();
      await ensureOrgAccess(req, orgId);
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : 'pending_approval';
      const proposals = await listWhatsAdsAutopilotProposals(orgId, status);
      res.json({ proposals });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Erreur chargement propositions Autopilot.' });
    }
  },
);

revenueHunterWhatsAdsRouter.post(
  '/whatsads/autopilot/proposals/:proposalId/decide',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const orgId = String(req.body?.organizationId || '').trim();
      await ensureOrgAccess(req, orgId);
      const decision = req.body?.decision === 'rejected' ? 'rejected' : 'approved';
      const result = await decideWhatsAdsAutopilotProposal({
        organizationId: orgId,
        proposalId: String(req.params.proposalId),
        decision,
        actorId: typeof req.body?.actorId === 'string' ? req.body.actorId : req.authUser?.id || 'geniis_supervisor',
        note: typeof req.body?.note === 'string' ? req.body.note : undefined,
      });
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Erreur validation proposition Autopilot.' });
    }
  },
);

revenueHunterWhatsAdsRouter.post(
  '/whatsads/retarget-from-seo',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const orgId = String(req.body?.organizationId || '').trim();
      await ensureOrgAccess(req, orgId);
      const result = await retargetWhatsAdsFromSeo({
        organizationId: orgId,
        segment: typeof req.body?.segment === 'string' ? req.body.segment : 'hot_buyers',
        targetChannel: req.body?.targetChannel || 'whatsapp_status',
      });
      res.status(201).json(result);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Erreur lors du reciblage SEO WhatsAds.' });
    }
  },
);

// ==================== 6. WHATSADS VITRINES LOCALES BRIDGE (OAUTH2 PKCE + WEBHOOK HMAC) ====================

revenueHunterWhatsAdsRouter.get('/whatsads/bridge-info', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = typeof req.query.organizationId === 'string' ? req.query.organizationId.trim() : '';
    if (orgId) {
      await ensureOrgAccess(req, orgId);
    }
    res.json({
      whatsadsBaseUrl: getWhatsAdsBaseUrl(),
      callbackUrl: getWhatsAdsCallbackUri(),
      webhookUrl: getWhatsAdsWebhookUri(orgId || undefined),
      requiredScopes: WHATSADS_REQUIRED_SCOPES.split(/\s+/).filter(Boolean),
      oauthConfigured: Boolean(
        (process.env['WHATSADS_CLIENT_SECRET'] || '').trim() &&
          ((process.env['WHATSADS_CLIENT_ID'] || '').trim() || (process.env['WHATSADS_CLIENT_SECRET'] || '').trim()),
      ),
      hmacWebhookReady: Boolean((process.env['WHATSADS_WEBHOOK_SECRET'] || '').trim()),
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur informations Bridge WhatsAds.' });
  }
});

revenueHunterWhatsAdsRouter.get('/whatsads/storefronts', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const syncParam = String(req.query.sync ?? '1').trim().toLowerCase();
    const syncRemote = syncParam !== '0' && syncParam !== 'false';
    const result = await syncWhatsAdsStorefronts(orgId, { syncRemote });
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur chargement vitrines WhatsAds.' });
  }
});

revenueHunterWhatsAdsRouter.post('/whatsads/storefronts/prepare', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const businessName = String(req.body?.businessName || '').trim();
    if (!businessName) {
      res.status(400).json({ error: 'Le nom de l’entreprise est requis.' });
      return;
    }
    const result = await prepareWhatsAdsStorefront({
      organizationId: orgId,
      geniisBusinessId: String(req.body?.geniisBusinessId || orgId).trim(),
      businessName,
      category: typeof req.body?.category === 'string' ? req.body.category : undefined,
      tagline: typeof req.body?.tagline === 'string' ? req.body.tagline : undefined,
      description: typeof req.body?.description === 'string' ? req.body.description : undefined,
      countryCode: typeof req.body?.countryCode === 'string' ? req.body.countryCode : undefined,
      city: typeof req.body?.city === 'string' ? req.body.city : undefined,
      addressText: typeof req.body?.addressText === 'string' ? req.body.addressText : undefined,
      whatsappPhone: typeof req.body?.whatsappPhone === 'string' ? req.body.whatsappPhone : undefined,
      callPhone: typeof req.body?.callPhone === 'string' ? req.body.callPhone : undefined,
      logoUrl: typeof req.body?.logoUrl === 'string' ? req.body.logoUrl : undefined,
      coverImageUrl: typeof req.body?.coverImageUrl === 'string' ? req.body.coverImageUrl : undefined,
      currency: typeof req.body?.currency === 'string' ? req.body.currency : undefined,
      returnUrl: typeof req.body?.returnUrl === 'string' ? req.body.returnUrl : undefined,
      baseUrl: typeof req.body?.baseUrl === 'string' ? req.body.baseUrl : undefined,
    });
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur préparation vitrine WhatsAds.' });
  }
});

revenueHunterWhatsAdsRouter.post('/whatsads/storefronts/link', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const saved = await saveStorefrontLinkFromConfirmation({
      organizationId: orgId,
      geniisBusinessId: String(req.body?.geniisBusinessId || orgId).trim(),
      whatsadsBusinessId: String(req.body?.whatsadsBusinessId || '').trim(),
      vitrineSlug: String(req.body?.vitrineSlug || req.body?.slug || '').trim(),
      vitrineUrl: typeof req.body?.vitrineUrl === 'string' ? req.body.vitrineUrl : undefined,
      businessName: typeof req.body?.businessName === 'string' ? req.body.businessName : undefined,
      category: typeof req.body?.category === 'string' ? req.body.category : undefined,
      city: typeof req.body?.city === 'string' ? req.body.city : undefined,
      countryCode: typeof req.body?.countryCode === 'string' ? req.body.countryCode : undefined,
      status: typeof req.body?.status === 'string' ? req.body.status : undefined,
      currency: typeof req.body?.currency === 'string' ? req.body.currency : undefined,
      baseUrl: typeof req.body?.baseUrl === 'string' ? req.body.baseUrl : undefined,
    });
    res.status(201).json(saved);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de persister la liaison vitrine WhatsAds.' });
  }
});

revenueHunterWhatsAdsRouter.post(
  '/whatsads/storefronts/:id/boost',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const orgId = String(req.body?.organizationId || '').trim();
      await ensureOrgAccess(req, orgId);
      const result = await boostWhatsAdsStorefront({
        organizationId: orgId,
        storefrontId: String(req.params.id || '').trim(),
        storefrontName: typeof req.body?.storefrontName === 'string' ? req.body.storefrontName : undefined,
        slug: typeof req.body?.slug === 'string' ? req.body.slug : undefined,
        countryCode: typeof req.body?.countryCode === 'string' ? req.body.countryCode : undefined,
        city: typeof req.body?.city === 'string' ? req.body.city : undefined,
        targetUrl: typeof req.body?.targetUrl === 'string' ? req.body.targetUrl : undefined,
      });
      res.status(201).json(result);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Erreur préparation du boost de vitrine WhatsAds.' });
    }
  },
);
