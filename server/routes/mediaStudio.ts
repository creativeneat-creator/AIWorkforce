import express from 'express';
import { verifySupabaseAuth, type AuthenticatedRequest } from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import { createPresignedUploadUrlS3 } from '../services/r2.ts';
import {
  cleanupExpiredMediaJobs,
  deleteMediaJob,
  executeMediaGenerationJob,
  getFreshSignedMediaUrl,
  getMediaStorageOverview,
  listEffectiveMediaModels,
  listMediaProviderStatuses,
  listOrgMediaJobs,
  saveMediaProviderKey,
  upsertMediaPricingOverride,
} from '../services/mediaAiEngine.ts';
import {
  estimateMediaJobCost,
  MEDIA_DOMAIN_META,
  ROLE_TO_MEDIA_DOMAINS,
} from '../../src/shared/mediaAiCatalog.ts';

const router = express.Router();

function getActorId(req: AuthenticatedRequest): string {
  return req.authUser?.id || '00000000-0000-0000-0000-000000000001';
}

async function ensureAccess(req: AuthenticatedRequest, organizationId: string) {
  await repository.assertOrganizationAccess(getActorId(req), organizationId);
}

// Workspace catalog + active jobs + Backblaze B2 primary / Cloudflare R2 secondary status
router.get('/media-studio/catalog', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const organizationId = String(req.query.organizationId || '').trim();
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, organizationId);
    const [models, providers, jobs] = await Promise.all([
      listEffectiveMediaModels(false),
      listMediaProviderStatuses(),
      listOrgMediaJobs(organizationId),
    ]);
    const readyProviders = providers.filter((p) => p.hasKey).map((p) => p.provider);
    res.json({
      models: models.map((m) => ({
        ...m,
        quoteDefault: estimateMediaJobCost(m, m.defaultUnits),
        providerReady: readyProviders.includes(m.provider),
      })),
      domainMeta: MEDIA_DOMAIN_META,
      roleMapping: ROLE_TO_MEDIA_DOMAINS,
      readyProviders,
      storage: getMediaStorageOverview(),
      jobs,
    });
  } catch (err: any) {
    res.status(err?.message?.includes('Accès') ? 403 : 500).json({
      error: err?.message || 'Erreur chargement Studio Média IA.',
    });
  }
});

// Live server-side quote before launching a paid job
router.post('/media-studio/quote', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, modelId, units } = req.body || {};
    if (!organizationId || !modelId) {
      res.status(400).json({ error: 'organizationId et modelId requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId).trim());
    const models = await listEffectiveMediaModels(false);
    const model = models.find((m) => m.id === String(modelId));
    if (!model) {
      res.status(404).json({ error: 'Modèle média introuvable.' });
      return;
    }
    res.json({ quote: estimateMediaJobCost(model, Number(units)) });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de calculer le devis.' });
  }
});

// Presigned direct upload URL (Browser -> Backblaze B2 primary / Cloudflare R2 secondary, 0 bytes in Supabase)
router.post('/media-studio/upload-url', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, filename, mimeType, sizeBytes } = req.body || {};
    if (!organizationId || !filename || !mimeType || !sizeBytes) {
      res.status(400).json({ error: 'organizationId, filename, mimeType et sizeBytes requis.' });
      return;
    }
    const orgId = String(organizationId).trim();
    await ensureAccess(req, orgId);
    const presigned = await createPresignedUploadUrlS3({
      organizationId: orgId,
      category: 'media',
      filename: String(filename),
      mimeType: String(mimeType),
      sizeBytes: Number(sizeBytes),
      maxBytes: 250 * 1024 * 1024,
    });
    res.json(presigned);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de générer l’URL d’envoi direct.' });
  }
});

// Execute multimedia AI generation (reserve -> generate -> B2/R2 -> finance split / auto-refund)
router.post('/media-studio/generate', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const {
      organizationId,
      agentId,
      agentName,
      modelId,
      prompt,
      title,
      aspectRatio,
      units,
      sourceImageUrl,
      sourceAudioUrl,
      sourceVideoUrl,
      consentConfirmed,
    } = req.body || {};
    const orgId = String(organizationId || '').trim();
    if (!orgId || !modelId || !String(prompt || '').trim()) {
      res.status(400).json({ error: 'organizationId, modelId et prompt requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    const job = await executeMediaGenerationJob({
      organizationId: orgId,
      agentId: agentId ? String(agentId) : null,
      agentName: agentName ? String(agentName) : null,
      modelId: String(modelId),
      prompt: String(prompt),
      title: title ? String(title) : undefined,
      aspectRatio: aspectRatio ? String(aspectRatio) : undefined,
      units: units !== undefined ? Number(units) : undefined,
      sourceImageUrl: sourceImageUrl ? String(sourceImageUrl) : undefined,
      sourceAudioUrl: sourceAudioUrl ? String(sourceAudioUrl) : undefined,
      sourceVideoUrl: sourceVideoUrl ? String(sourceVideoUrl) : undefined,
      consentConfirmed: Boolean(consentConfirmed),
    });
    res.json({ job });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur génération média IA.' });
  }
});

// Fresh signed URL directly from Backblaze B2 / Cloudflare R2 (0 egress through Supabase)
router.get('/media-studio/jobs/:jobId/url', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const organizationId = String(req.query.organizationId || '').trim();
    const download = String(req.query.download || '') === '1';
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, organizationId);
    const result = await getFreshSignedMediaUrl(organizationId, String(req.params.jobId), download);
    res.json(result);
  } catch (err: any) {
    res.status(404).json({ error: err?.message || 'Média introuvable.' });
  }
});

router.delete('/media-studio/jobs/:jobId', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const organizationId = String(req.query.organizationId || req.body?.organizationId || '').trim();
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, organizationId);
    await deleteMediaJob(organizationId, String(req.params.jobId));
    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Suppression impossible.' });
  }
});

// --- Admin-only configuration (encrypted Vault keys, pricing markups, lifecycle purge) ---
router.get('/media-studio/admin/config', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const organizationId = String(req.query.organizationId || '').trim();
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, organizationId);
    await repository.assertAdminAuthority(getActorId(req), organizationId);
    const [providers, models] = await Promise.all([
      listMediaProviderStatuses(),
      listEffectiveMediaModels(true),
    ]);
    res.json({
      providers,
      models,
      storage: getMediaStorageOverview(),
    });
  } catch (err: any) {
    res.status(err?.message?.includes('Accès') || err?.message?.includes('Admin') ? 403 : 500).json({
      error: err?.message || 'Erreur chargement configuration admin média.',
    });
  }
});

router.post('/media-studio/admin/provider', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, provider, apiKey } = req.body || {};
    const orgId = String(organizationId || '').trim();
    if (!orgId || (provider !== 'fal_ai' && provider !== 'replicate')) {
      res.status(400).json({ error: 'organizationId et provider (fal_ai | replicate) requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(getActorId(req), orgId);
    const saved = await saveMediaProviderKey(provider, String(apiKey || ''));
    res.json({ ok: true, provider: saved });
  } catch (err: any) {
    res.status(err?.message?.includes('Accès') || err?.message?.includes('Admin') ? 403 : 400).json({
      error: err?.message || 'Impossible de sauvegarder la clé API.',
    });
  }
});

router.post('/media-studio/admin/model-pricing', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, modelId, isEnabled, wholesaleCostEurPerUnit, markupPercent, eurPerCredit } =
      req.body || {};
    const orgId = String(organizationId || '').trim();
    if (!orgId || !modelId) {
      res.status(400).json({ error: 'organizationId et modelId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(getActorId(req), orgId);
    const updated = await upsertMediaPricingOverride({
      modelId: String(modelId),
      isEnabled: typeof isEnabled === 'boolean' ? isEnabled : undefined,
      wholesaleCostEurPerUnit:
        wholesaleCostEurPerUnit !== undefined ? Number(wholesaleCostEurPerUnit) : undefined,
      markupPercent: markupPercent !== undefined ? Number(markupPercent) : undefined,
      eurPerCredit: eurPerCredit !== undefined ? Number(eurPerCredit) : undefined,
    });
    res.json({ ok: true, model: updated, quoteDefault: estimateMediaJobCost(updated) });
  } catch (err: any) {
    res.status(err?.message?.includes('Accès') || err?.message?.includes('Admin') ? 403 : 400).json({
      error: err?.message || 'Mise à jour tarifaire impossible.',
    });
  }
});

router.post('/media-studio/admin/cleanup', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(getActorId(req), orgId);
    const result = await cleanupExpiredMediaJobs(orgId);
    res.json({ ok: true, ...result });
  } catch (err: any) {
    res.status(err?.message?.includes('Accès') || err?.message?.includes('Admin') ? 403 : 400).json({
      error: err?.message || 'Nettoyage impossible.',
    });
  }
});

export default router;
