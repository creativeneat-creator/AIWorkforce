import express from 'express';
import type { DirectAiProvider } from '../../src/shared/types.ts';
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

export const adminAiModelsRouter = router;
