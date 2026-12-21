import express from 'express';
import { verifySupabaseAuth, type AuthenticatedRequest } from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import {
  createDemandRequest,
  getOrgBusinessProfile,
  getPublicBusinessBySlug,
  listDemandsForOrg,
  listOrgExportableShowcaseProjects,
  listPublicBusinesses,
  runA2aBusinessMatch,
  submitDemandOffer,
  updateDemandOfferStatus,
  updateDemandStatus,
  upsertOrgBusinessProfile,
} from '../services/businessNetworkService.ts';
import type { DemandOfferStatus, DemandStatus } from '../../src/shared/businessNetwork.ts';

const router = express.Router();

// Lightweight in-memory rate limit for public A2A matching endpoint
const a2aRateMap = new Map<string, number[]>();
function checkPublicA2aRateLimit(ip: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const maxHits = 20;
  const hits = (a2aRateMap.get(ip) || []).filter((ts) => now - ts < windowMs);
  if (hits.length >= maxHits) {
    a2aRateMap.set(ip, hits);
    return false;
  }
  hits.push(now);
  a2aRateMap.set(ip, hits);
  if (a2aRateMap.size > 1000) {
    for (const [k, v] of a2aRateMap.entries()) {
      if (v.every((t) => now - t >= windowMs)) a2aRateMap.delete(k);
    }
  }
  return true;
}

async function ensureOrgAccess(req: AuthenticatedRequest, orgId: string) {
  if (!orgId) {
    throw Object.assign(new Error('organizationId requis.'), { statusCode: 400 });
  }
  if (!req.isPreviewSession && req.authUser) {
    await repository.assertOrganizationAccess(req.authUser.id, orgId);
  }
}

// ==================== PUBLIC EXPLORER & A2A MATCHING (NO PII LEAKS) ====================

router.get('/network/public/businesses', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const country = typeof req.query.country === 'string' ? req.query.country : undefined;
    const city = typeof req.query.city === 'string' ? req.query.city : undefined;
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const limit = Number(req.query.limit || 24);
    const data = await listPublicBusinesses({ q, country, city, category, limit });
    res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lors de la recherche de professionnels.' });
  }
});

router.get('/network/public/businesses/:slug', async (req, res) => {
  try {
    const slug = String(req.params.slug || '').trim();
    const business = await getPublicBusinessBySlug(slug);
    if (!business) {
      res.status(404).json({ error: 'Vitrine professionnelle introuvable ou non publiée.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
    res.json({ business });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur chargement vitrine.' });
  }
});

router.post('/network/public/a2a-match', async (req, res) => {
  try {
    const ip = String(req.get('cf-connecting-ip') || req.get('x-forwarded-for')?.split(',')[0] || req.ip || 'anon').trim();
    if (!checkPublicA2aRateLimit(ip)) {
      res.status(429).json({ error: 'Trop de requêtes simultanées. Réessayez dans une minute.' });
      return;
    }
    const query = String(req.body?.query || '').trim();
    if (query.length < 2) {
      res.status(400).json({ error: 'Décrivez votre besoin (au moins 2 caractères).' });
      return;
    }
    const result = await runA2aBusinessMatch(query);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Matching Agent-à-Agent indisponible.' });
  }
});

// Public read-only anonymized preview of open demands (no org IDs, no contacts)
router.get('/network/public/demands', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const country = typeof req.query.country === 'string' ? req.query.country : undefined;
    const city = typeof req.query.city === 'string' ? req.query.city : undefined;
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const demands = await listDemandsForOrg({ q, country, city, category });
    res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    res.json({
      demands: demands.map((d) => ({
        ...d,
        isMine: false,
        hasResponded: false,
        offers: undefined,
      })),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Impossible de charger les demandes publiques.' });
  }
});

// ==================== AUTHENTICATED ORG SHOWCASE & DEMAND BOARD ====================

router.get('/network/profile', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    let fallbackOrg: { name?: string; country?: string; sector?: string } | undefined;
    if (req.authUser) {
      try {
        const boot = await repository.getBootstrapData(req.authUser.id, req.authUser.email || '', orgId);
        fallbackOrg = {
          name: boot.activeOrganization?.name,
          country: boot.activeOrganization?.country,
          sector: boot.activeOrganization?.sector,
        };
      } catch {
        // ignore
      }
    }
    const profile = await getOrgBusinessProfile(orgId, fallbackOrg);
    res.json({ profile });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 500)).json({ error: err?.message || 'Erreur chargement profil public.' });
  }
});

router.put('/network/profile', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const input = req.body?.profile || {};
    const profile = await upsertOrgBusinessProfile({
      organizationId: orgId,
      userId: req.authUser?.id,
      userEmail: req.authUser?.email,
      input,
    });
    res.json({ ok: true, profile });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 400)).json({ error: err?.message || 'Erreur sauvegarde profil public.' });
  }
});

router.get('/network/showcase-candidates', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const candidates = await listOrgExportableShowcaseProjects(orgId);
    res.json({ candidates });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 500)).json({ error: err?.message || 'Erreur chargement réalisations 3D.' });
  }
});

router.get('/network/demands', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const country = typeof req.query.country === 'string' ? req.query.country : undefined;
    const city = typeof req.query.city === 'string' ? req.query.city : undefined;
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const mineOnly = req.query.mine === 'true';
    const demands = await listDemandsForOrg({ organizationId: orgId, q, country, city, category, mineOnly });
    res.json({ demands });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 500)).json({ error: err?.message || 'Erreur chargement bourse de demandes.' });
  }
});

router.post('/network/demands', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const demand = await createDemandRequest({
      organizationId: orgId,
      title: String(req.body?.title || ''),
      description: String(req.body?.description || ''),
      country: String(req.body?.country || 'BJ'),
      city: req.body?.city ? String(req.body.city) : '',
      budgetLabel: req.body?.budgetLabel ? String(req.body.budgetLabel) : '',
      category: req.body?.category ? String(req.body.category) : undefined,
      professionsNeeded: Array.isArray(req.body?.professionsNeeded) ? req.body.professionsNeeded : [],
      urgency: req.body?.urgency,
    });
    res.status(201).json({ ok: true, demand });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 400)).json({ error: err?.message || 'Erreur publication demande.' });
  }
});

router.post('/network/demands/:demandId/respond', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const demandId = String(req.params.demandId || '').trim();
    let orgName: string | undefined;
    if (req.authUser) {
      try {
        const boot = await repository.getBootstrapData(req.authUser.id, req.authUser.email || '', orgId);
        orgName = boot.activeOrganization?.name;
      } catch {
        // ignore
      }
    }
    const offer = await submitDemandOffer({
      demandId,
      providerOrgId: orgId,
      providerFallbackName: orgName,
      message: String(req.body?.message || ''),
      estimatedPriceLabel: req.body?.estimatedPriceLabel ? String(req.body.estimatedPriceLabel) : undefined,
      estimatedDelay: req.body?.estimatedDelay ? String(req.body.estimatedDelay) : undefined,
      generatedByAgent: Boolean(req.body?.generatedByAgent),
    });
    res.status(201).json({ ok: true, offer });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 400)).json({ error: err?.message || 'Erreur envoi proposition.' });
  }
});

router.post('/network/demands/:demandId/status', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const demandId = String(req.params.demandId || '').trim();
    const rawStatus = String(req.body?.status || '');
    const status: DemandStatus =
      rawStatus === 'open' || rawStatus === 'matched' || rawStatus === 'closed' ? rawStatus : 'closed';
    const demand = await updateDemandStatus({ demandId, organizationId: orgId, status });
    res.json({ ok: true, status: demand.status });
  } catch (err: any) {
    res.status(Number(err?.statusCode || 400)).json({ error: err?.message || 'Erreur mise à jour demande.' });
  }
});

router.post(
  '/network/demands/:demandId/offers/:offerId/status',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const orgId = String(req.body?.organizationId || '').trim();
      await ensureOrgAccess(req, orgId);
      const demandId = String(req.params.demandId || '').trim();
      const offerId = String(req.params.offerId || '').trim();
      const rawStatus = String(req.body?.status || '');
      const status: DemandOfferStatus =
        rawStatus === 'accepted' || rawStatus === 'declined' ? rawStatus : 'pending';
      const offer = await updateDemandOfferStatus({
        demandId,
        offerId,
        requesterOrgId: orgId,
        status,
      });
      res.json({ ok: true, offer });
    } catch (err: any) {
      res.status(Number(err?.statusCode || 400)).json({ error: err?.message || 'Erreur traitement offre.' });
    }
  },
);

export default router;
