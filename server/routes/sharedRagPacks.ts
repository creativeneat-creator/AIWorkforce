import { Router } from 'express';
import multer from 'multer';
import { verifySupabaseAuth, type AuthenticatedRequest } from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import {
  extractSyllabusTocAndSave,
  listSharedKnowledgePacks,
  resolveOrCreateSharedPack,
  reviewSharedKnowledgePack,
} from '../services/sharedRagPacksService.ts';
import { purgeAgentIntelligenceCache } from '../services/grandRagAndCacheService.ts';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

async function requireOrgAccess(req: AuthenticatedRequest, orgId: string) {
  if (req.isPreviewSession || !req.authUser) return;
  await repository.assertOrganizationAccess(req.authUser.id, orgId);
}

async function requirePlatformAdmin(req: AuthenticatedRequest, orgId?: string) {
  const userId = req.authUser?.id || 'preview-user';
  const email = (req.authUser?.email || '').toLowerCase();
  const demoKey = req.platformSession?.demoKey;
  if (
    email === 'demo.entreprise@workforce.demo' ||
    email === 'demo.particulier@workforce.demo' ||
    demoKey === 'enterprise' ||
    demoKey === 'individual'
  ) {
    throw new Error('Action réservée exclusivement à l’administrateur plateforme.');
  }
  if (
    email === 'demo.admin@workforce.demo' ||
    email === 'codjiabernadette@gmail.com' ||
    Boolean(req.platformSession?.isPlatformAdmin)
  ) {
    await repository.assertAdminAuthority(userId, orgId || 'preview-org-default');
    return;
  }
  if (req.isPreviewSession || !req.authUser) {
    throw new Error('Action réservée exclusivement à l’administrateur plateforme.');
  }
  await repository.assertAdminAuthority(userId, orgId || 'preview-org-default');
}

router.get('/shared-rag/packs', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const roleFamily = typeof req.query.roleFamily === 'string' ? req.query.roleFamily : undefined;
    const countryCode = typeof req.query.countryCode === 'string' ? req.query.countryCode : undefined;
    const levelOrSector = typeof req.query.levelOrSector === 'string' ? req.query.levelOrSector : undefined;
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const rawIncludePending = req.query.includePending === 'true';
    let canIncludePending = false;

    if (rawIncludePending) {
      try {
        await requirePlatformAdmin(req);
        canIncludePending = true;
      } catch {
        canIncludePending = false;
      }
    }

    const packs = await listSharedKnowledgePacks({
      roleFamily,
      countryCode,
      levelOrSector,
      q,
      includePending: canIncludePending,
    });
    res.json({ packs });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur chargement des packs mutualisés.' });
  }
});

router.post('/shared-rag/packs/resolve', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    const organizationId = body.organizationId ? String(body.organizationId) : undefined;
    if (organizationId) {
      await requireOrgAccess(req, organizationId);
    }
    const levelOrSector = String(body.levelOrSector || '').trim();
    const countryCode = String(body.countryCode || 'FR').trim();
    if (!levelOrSector) {
      res.status(400).json({ error: 'Précisez la classe, le niveau ou le secteur pour préparer le pack.' });
      return;
    }

    const result = await resolveOrCreateSharedPack({
      organizationId,
      roleFamily: body.roleFamily,
      roleTitle: body.roleTitle,
      department: body.department,
      countryCode,
      levelOrSector,
      subject: body.subject ? String(body.subject) : undefined,
      language: body.language ? String(body.language) : 'fr',
      allowAiGeneration: body.allowAiGeneration !== false,
    });

    if (organizationId) {
      await purgeAgentIntelligenceCache(organizationId).catch(() => undefined);
    }

    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Impossible de préparer ce pack de savoirs.' });
  }
});

router.post(
  '/shared-rag/extract-toc',
  verifySupabaseAuth,
  upload.single('file'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body || {};
      const organizationId = String(body.organizationId || '').trim();
      if (!organizationId) {
        res.status(400).json({ error: 'organizationId requis.' });
        return;
      }
      await requireOrgAccess(req, organizationId);

      const title = String(body.title || req.file?.originalname || 'Sommaire de cours').trim();
      const result = await extractSyllabusTocAndSave({
        organizationId,
        agentId: body.agentId ? String(body.agentId) : undefined,
        title,
        subject: body.subject ? String(body.subject) : undefined,
        roleFamily: body.roleFamily ? String(body.roleFamily) : undefined,
        countryCode: body.countryCode ? String(body.countryCode) : undefined,
        levelOrSector: body.levelOrSector ? String(body.levelOrSector) : undefined,
        rawText: body.rawText ? String(body.rawText) : undefined,
        fileBuffer: req.file?.buffer,
        mimeType: req.file?.mimetype,
        filename: req.file?.originalname,
        shareToPublicCatalog: body.shareToPublicCatalog === true || body.shareToPublicCatalog === 'true',
      });

      await purgeAgentIntelligenceCache(organizationId, body.agentId ? String(body.agentId) : undefined).catch(
        () => undefined,
      );

      res.status(201).json(result);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur extraction sommaire.' });
    }
  },
);

router.post('/shared-rag/packs/:id/review', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const decision = req.body?.decision === 'reject' ? 'reject' : 'approve';
    await requirePlatformAdmin(req, req.body?.organizationId ? String(req.body.organizationId) : undefined);
    const pack = await reviewSharedKnowledgePack(String(req.params.id), decision);
    res.json({ pack });
  } catch (err: any) {
    const msg = err?.message || 'Erreur modération pack partagé.';
    res.status(msg.includes('administrateur') ? 403 : 400).json({ error: msg });
  }
});

export default router;
