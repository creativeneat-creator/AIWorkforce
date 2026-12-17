import express from 'express';
import type { DirectAiProvider, FreePoolProviderId } from '../../src/shared/types.ts';
import { verifySupabaseAuth, type AuthenticatedRequest } from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import { listByomConfigs } from '../services/byomRouter.ts';
import {
  deleteAdminAiModel,
  getAdminFinanceSummary,
  getAiModelUsageStats,
  listAdminAiModels,
  listAdminProviderConnections,
  listPublicActiveAiModels,
  saveAdminProviderConnection,
  settleSupplierReserveEntries,
  testAdminProviderConnection,
  testLivePromptOnModel,
  upsertAdminAiModel,
} from '../services/adminAiCatalogStore.ts';
import {
  getFreePoolAdminState,
  resetFreePoolUsageCounters,
  saveFreePoolGlobalConfig,
  saveFreePoolProviderConfig,
  testFreePoolProvider,
  updateFreePoolModelSpec,
} from '../services/freeAiPoolStore.ts';
import {
  applyAdminClusterAction,
  getAdminAntiAbuseRadarPayload,
  updateAntiAbuseGlobalConfig,
} from '../services/antiAbuseEngine.ts';
import { saveTwilioAdminConfig, testTwilioConnection } from '../services/twilioPhoneOtp.ts';

const router = express.Router();

function getActorId(req: AuthenticatedRequest): string {
  return req.authUser?.id || '00000000-0000-0000-0000-000000000001';
}

async function ensureAccess(req: AuthenticatedRequest, organizationId: string) {
  await repository.assertOrganizationAccess(
    getActorId(req),
    organizationId,
  );
}

// Public-to-workspace catalog (no secrets, only active models & user's BYOM configs)
router.get('/ai-models/catalog', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const organizationId = String(req.query.organizationId || '').trim();
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, organizationId);
    const [models, byomConfigs, providers] = await Promise.all([
      listPublicActiveAiModels(),
      listByomConfigs(organizationId),
      listAdminProviderConnections(),
    ]);
    const readyProviders = providers.filter((p) => p.hasKey).map((p) => p.provider);
    res.json({
      models,
      byomConfigs,
      readyProviders,
    });
  } catch (err: any) {
    res.status(err?.message?.includes('Accès') ? 403 : 500).json({
      error: err?.message || 'Erreur chargement catalogue IA.',
    });
  }
});

// Comprehensive model usage analytics & benchmark graphics data
router.get('/ai-models/stats', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const organizationId = String(req.query.organizationId || '').trim();
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, organizationId);
    const stats = await getAiModelUsageStats();
    res.json(stats);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur chargement statistiques modèles IA.' });
  }
});

// Live prompt test directly against chosen model
router.post('/ai-models/test-prompt', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, modelId, prompt } = req.body || {};
    if (!organizationId || !modelId || !prompt?.trim()) {
      res.status(400).json({ error: 'organizationId, modelId et prompt requis.' });
      return;
    }
    const orgId = String(organizationId).trim();
    await ensureAccess(req, orgId);
    const result = await testLivePromptOnModel({
      modelId: String(modelId).trim(),
      prompt: String(prompt).trim(),
      organizationId: orgId,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur test prompt modèle.' });
  }
});

// Admin-only full catalog management
router.get('/admin/ai-models', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const organizationId = String(req.query.organizationId || '').trim();
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, organizationId);
    await repository.assertAdminAuthority(getActorId(req), organizationId);
    const models = await listAdminAiModels();
    res.json({ models });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès réservé aux administrateurs.' });
  }
});

router.post('/admin/ai-models', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, ...payload } = req.body || {};
    if (!organizationId || !payload.provider || !payload.modelId || !payload.displayName) {
      res.status(400).json({ error: 'organizationId, provider, modelId et displayName requis.' });
      return;
    }
    const orgId = String(organizationId);
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(getActorId(req), orgId);
    const model = await upsertAdminAiModel(orgId, payload);
    const models = await listAdminAiModels();
    res.status(201).json({ model, models });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur enregistrement modèle IA.' });
  }
});

router.patch('/admin/ai-models/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, ...payload } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    const orgId = String(organizationId);
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(getActorId(req), orgId);
    const existing = (await listAdminAiModels()).find((m) => m.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Modèle introuvable.' });
      return;
    }
    const model = await upsertAdminAiModel(orgId, {
      ...existing,
      ...payload,
      id: req.params.id,
    });
    const models = await listAdminAiModels();
    res.json({ model, models });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur mise à jour modèle IA.' });
  }
});

router.delete('/admin/ai-models/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || req.body?.organizationId || '').trim();
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(getActorId(req), orgId);
    await deleteAdminAiModel(orgId, req.params.id);
    const models = await listAdminAiModels();
    res.json({ models });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur suppression modèle IA.' });
  }
});

// Admin 1st-party provider keys (encrypted vault)
router.get('/admin/ai-providers', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(getActorId(req), orgId);
    const providers = await listAdminProviderConnections();
    res.json({ providers });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès réservé aux administrateurs.' });
  }
});

router.post('/admin/ai-providers', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const {
      organizationId,
      provider,
      apiKey,
      clearKey,
      autoReserveEnabled,
      prepaidBalanceEur,
      lowBalanceThresholdEur,
      notes,
    } = req.body || {};
    if (!organizationId || !provider) {
      res.status(400).json({ error: 'organizationId et provider requis.' });
      return;
    }
    const orgId = String(organizationId);
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(getActorId(req), orgId);
    const providers = await saveAdminProviderConnection(orgId, {
      provider: provider as DirectAiProvider,
      apiKey,
      clearKey,
      autoReserveEnabled,
      prepaidBalanceEur: prepaidBalanceEur !== undefined ? Number(prepaidBalanceEur) : undefined,
      lowBalanceThresholdEur:
        lowBalanceThresholdEur !== undefined ? Number(lowBalanceThresholdEur) : undefined,
      notes,
    });
    res.json({ providers });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur sauvegarde fournisseur.' });
  }
});

router.post('/admin/ai-providers/:provider/test', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || req.query.organizationId || '').trim();
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(getActorId(req), orgId);
    const result = await testAdminProviderConnection(orgId, req.params.provider as DirectAiProvider);
    const providers = await listAdminProviderConnections();
    res.json({ ...result, providers });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur test fournisseur.' });
  }
});

// Admin Just-in-Time Financial Split Ledger
router.get('/admin/ai-finance-ledger', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(getActorId(req), orgId);
    const summary = await getAdminFinanceSummary();
    res.json(summary);
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès réservé aux administrateurs.' });
  }
});

router.post('/admin/ai-finance-ledger/settle', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, provider } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    const orgId = String(organizationId);
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(getActorId(req), orgId);
    const settled = await settleSupplierReserveEntries(orgId, provider);
    const summary = await getAdminFinanceSummary();
    res.json({ ...settled, summary });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur règlement réserve fournisseur.' });
  }
});

// ==================== ADMIN FREE AI POOL & JAUGE DE GRATUITÉ ====================

router.get('/admin/free-pool', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(getActorId(req), orgId);
    const state = await getFreePoolAdminState();
    res.json(state);
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès réservé aux administrateurs.' });
  }
});

router.put('/admin/free-pool/global', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, ...patch } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    const orgId = String(organizationId).trim();
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(getActorId(req), orgId);
    const state = await saveFreePoolGlobalConfig(patch);
    res.json(state);
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur mise à jour configuration Pool Gratuit.' });
  }
});

router.post('/admin/free-pool/providers', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, provider, ...patch } = req.body || {};
    if (!organizationId || !provider) {
      res.status(400).json({ error: 'organizationId et provider requis.' });
      return;
    }
    const orgId = String(organizationId).trim();
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(getActorId(req), orgId);
    const state = await saveFreePoolProviderConfig(provider as FreePoolProviderId, patch);
    res.json(state);
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur sauvegarde fournisseur gratuit.' });
  }
});

router.post('/admin/free-pool/providers/:provider/test', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || req.query.organizationId || '').trim();
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(getActorId(req), orgId);
    const result = await testFreePoolProvider(req.params.provider as FreePoolProviderId);
    res.json(result);
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur test fournisseur gratuit.' });
  }
});

router.patch('/admin/free-pool/models/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, ...patch } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    const orgId = String(organizationId).trim();
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(getActorId(req), orgId);
    const state = await updateFreePoolModelSpec(req.params.id, patch);
    res.json(state);
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur mise à jour modèle gratuit.' });
  }
});

router.post('/admin/free-pool/reset-usage', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    const orgId = String(organizationId).trim();
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(getActorId(req), orgId);
    const state = await resetFreePoolUsageCounters();
    res.json(state);
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur réinitialisation jauge gratuite.' });
  }
});

// ==================== ADMIN RADAR ANTI-ABUS & TWILIO PHONE OTP ====================

router.get('/admin/anti-abuse', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(getActorId(req), orgId);
    const poolState = await getFreePoolAdminState();
    const radar = await getAdminAntiAbuseRadarPayload(poolState.global.userDailyFairUseCap);
    res.json(radar);
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès réservé aux administrateurs.' });
  }
});

router.put('/admin/anti-abuse/config', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, ...patch } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    const orgId = String(organizationId).trim();
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(getActorId(req), orgId);
    await updateAntiAbuseGlobalConfig(patch);
    const poolState = await getFreePoolAdminState();
    const radar = await getAdminAntiAbuseRadarPayload(poolState.global.userDailyFairUseCap);
    res.json(radar);
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur mise à jour bouclier anti-abus.' });
  }
});

router.put('/admin/anti-abuse/twilio', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, accountSid, authToken, fromNumber, verifyServiceSid, clearCredentials } =
      req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    const orgId = String(organizationId).trim();
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(getActorId(req), orgId);
    await saveTwilioAdminConfig({
      accountSid,
      authToken,
      fromNumber,
      verifyServiceSid,
      clearCredentials: Boolean(clearCredentials),
    });
    const poolState = await getFreePoolAdminState();
    const radar = await getAdminAntiAbuseRadarPayload(poolState.global.userDailyFairUseCap);
    res.json(radar);
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur sauvegarde configuration Twilio.' });
  }
});

router.post('/admin/anti-abuse/twilio/test', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || req.query.organizationId || '').trim();
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(getActorId(req), orgId);
    const testRes = await testTwilioConnection();
    const poolState = await getFreePoolAdminState();
    const radar = await getAdminAntiAbuseRadarPayload(poolState.global.userDailyFairUseCap);
    res.json({ ...testRes, radar });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur test connexion Twilio.' });
  }
});

router.post('/admin/anti-abuse/clusters/:clusterId/action', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, action, note } = req.body || {};
    if (!organizationId || !action) {
      res.status(400).json({ error: 'organizationId et action requis.' });
      return;
    }
    const allowedActions = [
      'whitelist',
      'unwhitelist',
      'require_phone_otp',
      'soft_degrade',
      'clear_degrade',
      'reset_cluster_quota',
    ];
    if (!allowedActions.includes(String(action))) {
      res.status(400).json({ error: 'Action cluster invalide.' });
      return;
    }
    const orgId = String(organizationId).trim();
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(getActorId(req), orgId);
    const radar = await applyAdminClusterAction(
      String(req.params.clusterId).trim(),
      action,
      note ? String(note) : undefined,
    );
    res.json(radar);
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur action sur cluster.' });
  }
});

export const adminAiModelsRouter = router;
