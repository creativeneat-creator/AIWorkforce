import express from 'express';
import multer from 'multer';
import path from 'node:path';
import {
  ALL_STUDIO_DOMAINS,
  type StudioDomainId,
  type UniversalStudioWorkbenchDomain,
} from '../../src/shared/verticalStudios.ts';
import { verifySupabaseAuth, type AuthenticatedRequest } from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import {
  resolveDeskStoredFileBuffer,
  signDeskFileKey,
  storeDeskBinaryFile,
  verifyDeskFileSignature,
} from '../services/deskFileStorage.ts';
import {
  deleteBtpProject,
  deleteBtpSite,
  deleteMedicalAppointment,
  deletePharmacyStock,
  deleteRepairTicket,
  deleteUniversalStudioProject,
  extractBtpSketchTo3d,
  getPublicStudioPricing,
  listBtpProjects,
  listBtpSites,
  listMedicalData,
  listRepairTickets,
  listUniversalStudioProjects,
  lookupBtpCountryMarketPrices,
  runVerticalAiAssist,
  unlockBtpProjectFeature,
  upsertBtpProject,
  upsertBtpSite,
  upsertMedicalAppointment,
  upsertPharmacyStock,
  upsertRepairTicket,
  upsertUniversalStudioProject,
} from '../services/verticalStudiosService.ts';
import type { BtpFeatureKey } from '../../src/shared/btp3dCatalog.ts';

const router = express.Router();

const studioAssetUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

const STUDIO_EXT_MIME_MAP: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.obj': 'model/obj',
};

async function ensureOrgAccess(req: AuthenticatedRequest, orgId: string) {
  if (!orgId) {
    throw Object.assign(new Error('organizationId requis.'), { statusCode: 400 });
  }
  if (!req.isPreviewSession && req.authUser) {
    await repository.assertOrganizationAccess(req.authUser.id, orgId);
  }
}

// Public read of Admin-configured pricing matrix (no secrets)
router.get('/studios/pricing', async (_req, res) => {
  try {
    const pricing = await getPublicStudioPricing();
    res.json({ pricing });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Impossible de charger les tarifs ateliers.' });
  }
});

// ==================== CLOUDFLARE R2 STUDIO ASSET UPLOAD & PROXY ====================

router.post(
  '/studios/assets/upload',
  verifySupabaseAuth,
  studioAssetUpload.single('file'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const orgId = String(req.body?.organizationId || req.query.organizationId || '').trim();
      await ensureOrgAccess(req, orgId);
      const file = req.file;
      if (!file || !file.buffer || file.buffer.byteLength <= 0) {
        res.status(400).json({ error: 'Fichier requis pour le téléversement.' });
        return;
      }
      const ext = path.extname(file.originalname || '').toLowerCase();
      const mappedMime = STUDIO_EXT_MIME_MAP[ext];
      if (!mappedMime) {
        res.status(400).json({
          error: 'Format non pris en charge (acceptés : PNG, JPG, WebP, SVG, GLB, GLTF, OBJ).',
        });
        return;
      }

      const stored = await storeDeskBinaryFile({
        organizationId: orgId,
        category: 'media',
        filename: file.originalname || `studio-asset${ext}`,
        mimeType: mappedMime,
        buffer: file.buffer,
      });
      const sig = signDeskFileKey(stored.fileKey);
      const assetUrl = `/api/studios/assets/${encodeURIComponent(stored.fileKey)}?sig=${sig}`;
      res.status(201).json({
        ok: true,
        assetUrl,
        fileKey: stored.fileKey,
        storageBackend: stored.storageBackend,
        mimeType: mappedMime,
        sizeBytes: file.buffer.byteLength,
      });
    } catch (err: any) {
      res.status(Number(err?.statusCode || 400)).json({
        error: err?.message || 'Erreur lors du stockage sécurisé Cloudflare R2.',
      });
    }
  },
);

router.get('/studios/assets/:fileKey', async (req, res) => {
  try {
    const fileKey = String(req.params.fileKey || '').trim();
    const sig = String(req.query.sig || '').trim();
    if (!verifyDeskFileSignature(fileKey, sig)) {
      res.status(403).json({ error: 'Signature de fichier atelier invalide ou expirée.' });
      return;
    }
    const resolved = await resolveDeskStoredFileBuffer(fileKey);
    if (!resolved) {
      res.status(404).json({ error: 'Asset atelier introuvable.' });
      return;
    }
    const ext = path.extname(resolved.filename || '').toLowerCase();
    const contentType = STUDIO_EXT_MIME_MAP[ext] || resolved.mimeType || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.send(resolved.buffer);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lecture asset atelier.' });
  }
});

// ==================== BTP & PEINTURE ====================

router.get('/studios/btp/sites', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const sites = await listBtpSites(orgId);
    res.json({ sites });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 500)).json({ error: err?.message || 'Erreur chargement chantiers.' });
  }
});

router.post('/studios/btp/sites', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, ...payload } = req.body || {};
    const orgId = String(organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const site = await upsertBtpSite(orgId, payload);
    res.status(201).json({ site });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 400)).json({ error: err?.message || 'Erreur sauvegarde chantier.' });
  }
});

router.delete('/studios/btp/sites/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    await deleteBtpSite(orgId, req.params.id);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 400)).json({ error: err?.message || 'Erreur suppression chantier.' });
  }
});

// ==================== BTP ARCHITECTE 2D↔3D & PEINTRE 3D ====================

router.get('/studios/btp/projects', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const projects = await listBtpProjects(orgId);
    res.json({ projects });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 500)).json({ error: err?.message || 'Erreur chargement projets 3D.' });
  }
});

router.post('/studios/btp/projects', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, project, ...rest } = req.body || {};
    const orgId = String(organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const saved = await upsertBtpProject(orgId, project || rest);
    res.status(201).json({ project: saved });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 400)).json({ error: err?.message || 'Erreur sauvegarde projet 3D.' });
  }
});

router.delete('/studios/btp/projects/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    await deleteBtpProject(orgId, req.params.id);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 400)).json({ error: err?.message || 'Erreur suppression projet 3D.' });
  }
});

router.post('/studios/btp/market-lookup', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    const orgId = String(body.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const result = await lookupBtpCountryMarketPrices({
      organizationId: orgId,
      userId: req.authUser?.id || 'preview-user',
      userEmail: req.authUser?.email || 'session@locale.privee',
      country: String(body.country || 'Bénin'),
      city: String(body.city || 'Cotonou'),
      forceRefresh: Boolean(body.forceRefresh),
    });
    res.json(result);
  } catch (err: any) {
    const status = Number(err?.statusCode || 500);
    res.status(status >= 400 && status < 600 ? status : 500).json({
      error: err?.message || 'Erreur recherche prix marché.',
      code: err?.code,
      microPacks: err?.microPacks,
    });
  }
});

router.post('/studios/btp/sketch-to-3d', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    const orgId = String(body.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const result = await extractBtpSketchTo3d({
      organizationId: orgId,
      userId: req.authUser?.id || 'preview-user',
      userEmail: req.authUser?.email || 'session@locale.privee',
      imageDataUrl: String(body.imageDataUrl || ''),
      plotWidthM: Number(body.plotWidthM || 16),
      plotDepthM: Number(body.plotDepthM || 14),
    });
    res.json(result);
  } catch (err: any) {
    const status = Number(err?.statusCode || 500);
    res.status(status >= 400 && status < 600 ? status : 500).json({
      error: err?.message || 'Erreur conversion plan 2D → 3D.',
      code: err?.code,
      microPacks: err?.microPacks,
    });
  }
});

router.post('/studios/btp/unlock-feature', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    const orgId = String(body.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const result = await unlockBtpProjectFeature({
      organizationId: orgId,
      userId: req.authUser?.id || 'preview-user',
      userEmail: req.authUser?.email || 'session@locale.privee',
      projectId: typeof body.projectId === 'string' ? body.projectId : undefined,
      featureKey: String(body.featureKey || 'hdRealisticMode') as BtpFeatureKey,
    });
    res.json(result);
  } catch (err: any) {
    const status = Number(err?.statusCode || 500);
    res.status(status >= 400 && status < 600 ? status : 500).json({
      error: err?.message || 'Erreur activation option BTP.',
      code: err?.code,
      microPacks: err?.microPacks,
    });
  }
});

// ==================== DÉPANNAGE & RÉPARATION ====================

router.get('/studios/repair/tickets', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const tickets = await listRepairTickets(orgId);
    res.json({ tickets });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 500)).json({ error: err?.message || 'Erreur chargement interventions.' });
  }
});

router.post('/studios/repair/tickets', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, ...payload } = req.body || {};
    const orgId = String(organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const ticket = await upsertRepairTicket(orgId, payload);
    res.status(201).json({ ticket });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 400)).json({ error: err?.message || 'Erreur sauvegarde intervention.' });
  }
});

router.delete('/studios/repair/tickets/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    await deleteRepairTicket(orgId, req.params.id);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 400)).json({ error: err?.message || 'Erreur suppression intervention.' });
  }
});

// ==================== MÉDICAL & PHARMACIE ====================

router.get('/studios/medical/data', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const data = await listMedicalData(orgId);
    res.json(data);
  } catch (err: any) {
    res.status(Number(err?.statusCode || 500)).json({ error: err?.message || 'Erreur chargement cabinet.' });
  }
});

router.post('/studios/medical/appointments', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, ...payload } = req.body || {};
    const orgId = String(organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const appointment = await upsertMedicalAppointment(orgId, payload);
    res.status(201).json({ appointment });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 400)).json({ error: err?.message || 'Erreur sauvegarde rendez-vous.' });
  }
});

router.delete('/studios/medical/appointments/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    await deleteMedicalAppointment(orgId, req.params.id);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 400)).json({ error: err?.message || 'Erreur suppression rendez-vous.' });
  }
});

router.post('/studios/medical/stock', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, ...payload } = req.body || {};
    const orgId = String(organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const item = await upsertPharmacyStock(orgId, payload);
    res.status(201).json({ item });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 400)).json({ error: err?.message || 'Erreur sauvegarde stock.' });
  }
});

router.delete('/studios/medical/stock/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    await deletePharmacyStock(orgId, req.params.id);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 400)).json({ error: err?.message || 'Erreur suppression stock.' });
  }
});

// ==================== UNIVERSAL 3D STUDIOS PROJECTS ====================

router.get('/studios/universal-projects', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const domainRaw = String(req.query.domain || '').trim();
    const projects = await listUniversalStudioProjects(
      orgId,
      domainRaw ? (domainRaw as UniversalStudioWorkbenchDomain) : undefined,
    );
    res.json({ projects });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 500)).json({ error: err?.message || 'Erreur chargement projets 3D.' });
  }
});

router.post('/studios/universal-projects', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, project, ...rest } = req.body || {};
    const orgId = String(organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const saved = await upsertUniversalStudioProject(orgId, project || rest);
    res.status(201).json({ project: saved });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 400)).json({ error: err?.message || 'Erreur sauvegarde création 3D.' });
  }
});

router.delete('/studios/universal-projects/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    await deleteUniversalStudioProject(orgId, req.params.id);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 400)).json({ error: err?.message || 'Erreur suppression création 3D.' });
  }
});

// ==================== UNIFIED AI ASSIST ====================

router.post('/studios/ai-assist', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    const orgId = String(body.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const domain = ALL_STUDIO_DOMAINS.includes(body.domain) ? (body.domain as StudioDomainId) : 'repair_universal';
    const tier = body.tier === 'tier2' ? 'tier2' : 'tier1';
    const mode = body.mode === 'image' ? 'image' : 'text';
    const prompt = String(body.prompt || '').trim().slice(0, 2000);
    if (!prompt) {
      res.status(400).json({ error: 'Instruction requise.' });
      return;
    }
    const result = await runVerticalAiAssist({
      organizationId: orgId,
      userId: req.authUser?.id || 'preview-user',
      userEmail: req.authUser?.email || 'session@locale.privee',
      domain,
      tier,
      mode,
      prompt,
      systemContext: String(body.systemContext || '').slice(0, 1200),
      imageDataUrl: typeof body.imageDataUrl === 'string' ? body.imageDataUrl : null,
      accentHex: typeof body.accentHex === 'string' ? body.accentHex : undefined,
    });
    res.json(result);
  } catch (err: any) {
    const status = Number(err?.statusCode || 500);
    res.status(status >= 400 && status < 600 ? status : 500).json({
      error: err?.message || 'Erreur assistance IA métier.',
      code: err?.code,
      microPacks: err?.microPacks,
    });
  }
});

export default router;
