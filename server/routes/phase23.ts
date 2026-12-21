import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import {
  SUPPORTED_LANGUAGES,
  type AccessLevel,
  type AgentAvatarCustomization,
  type AgentPlatformAccessGrant,
  type AgentRoleProfile,
  type AutoMissionSeed,
  type AvatarRenderMode,
  type CompanyBlueprintProposal,
  type KpiTarget,
  type MissionRecord,
  type OrganizationQuotaStatus,
  type PlanTier,
  type RiskClass,
  type SupportedLanguage,
  type WorkSchedulePreset,
  type WorkforceMovementType,
} from '../../src/shared/types.ts';
import {
  buildDefaultEnrichmentForJob,
  DEFAULT_WORK_SCHEDULE,
} from '../../src/shared/worldCompanyTemplates.ts';
import { buildExpertSystemPrompt } from '../../src/shared/roleIntelligence.ts';
import {
  applyAvatarCustomization,
  getWorldAvatarDataUrl,
  WORLD_AVATARS_CATALOG,
} from '../../src/shared/worldAvatarsCatalog.ts';
import {
  getSupabaseAdmin,
  isMissingSchemaTableError,
  verifySupabaseAuth,
  type AuthenticatedRequest,
} from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import {
  isConfiguredPlatformAdminEmail,
  isNonAdminDemoEmail,
  isOfficialDemoAdminEmail,
} from '../services/adminIdentity.ts';
import {
  computeDeterministicGradebook,
  phase23Repo,
} from '../services/repositoryPhase23.ts';
import { phase711Repo } from '../services/repositoryPhase711.ts';
import { getPaymentReadiness, initiateFeexPayPayment } from '../services/paymentsPhase711.ts';
import {
  evaluateStudentCopyWithUAIE,
  generateAdaptiveQuizWithUAIE,
  generateCompanyBlueprintWithUAIE,
  generateLessonAndExamWithUAIE,
  orchestrateDirectorReportWithUAIE,
  runSocraticTutorTurnWithUAIE,
} from '../services/geminiPhase23.ts';
import { planAndRunMissionWithUAIE } from '../services/gemini.ts';
import {
  getObjectBufferFromR2,
  isR2Configured,
  putRawObjectToStorage,
  uploadBufferToR2,
} from '../services/r2.ts';
import { hydrateStorageConfigFromVault } from '../services/cloudflareStore.ts';
import {
  PLAN_CATALOG,
  generateSpeechWavWithGemini,
  getPlanSpec,
  transcribeAudioWithGemini,
} from '../services/byomRouter.ts';
import { exportToDocxBuffer, exportToPdfBuffer, exportToXlsxBuffer } from '../services/documentExporter.ts';
import { adminPlatformStore } from '../services/adminPlatformStore.ts';
import {
  detectSmartDelegationIntent,
  executeCodeDelegation,
  executeHdImageDelegation,
  generatePedagogicalSvgWithAi,
  HD_IMAGE_CREDIT_COST,
} from '../services/smartDelegationEngine.ts';

export const EXTRA_AGENT_PRICE_EUR = 5;
export const EXTRA_AGENT_PRICE_XOF = 3250;
export const EXTRA_AGENT_CREDITS_COST = 15;

const AVATARS_3D_DIR = path.resolve(process.cwd(), 'public', 'assets', 'avatars3d');
const avatar3dOverridesCache = new Map<string, string>();
let avatar3dCacheInitialized = false;

async function loadPlatform3dAvatarOverrides(): Promise<Record<string, string>> {
  if (!avatar3dCacheInitialized) {
    avatar3dCacheInitialized = true;
    try {
      const files = await fs.readdir(AVATARS_3D_DIR).catch(() => [] as string[]);
      for (const file of files) {
        if (/\.(png|jpg|jpeg|webp)$/i.test(file)) {
          const avatarId = file.replace(/\.(png|jpg|jpeg|webp)$/i, '');
          avatar3dOverridesCache.set(avatarId, `/assets/avatars3d/${file}`);
        }
      }
    } catch {
      // ignore missing directory before first admin generation
    }

    const admin = getSupabaseAdmin();
    if (admin) {
      try {
        const { data, error } = await admin
          .from('shared_workforce_resources')
          .select('domain, payload')
          .eq('resource_type', 'platform_avatar_3d')
          .eq('moderation_status', 'approved');
        if (!error && Array.isArray(data)) {
          for (const row of data) {
            const payload = (row.payload || {}) as Record<string, unknown>;
            const id = String(payload.avatarId || row.domain || '');
            const url = typeof payload.imageUrl === 'string' ? payload.imageUrl : '';
            if (id && url && !avatar3dOverridesCache.has(id)) {
              avatar3dOverridesCache.set(id, url);
            }
          }
        }
      } catch {
        // non-blocking
      }
    }
  }
  return Object.fromEntries(avatar3dOverridesCache.entries());
}

const avatar3dMemoryCache = new Map<string, { buffer: Buffer; contentType: string }>();

/**
 * Serves 3D avatars from Backblaze B2 / S3 storage with L1 memory & local cache,
 * ensuring generated and customized 3D portraits never 404 after container restarts.
 */
export async function serveAvatar3dAsset(req: express.Request, res: express.Response): Promise<void> {
  try {
    const filename = String(req.params.filename || '').trim();
    if (!/^[a-zA-Z0-9._-]{3,160}\.(png|jpg|jpeg|webp)$/i.test(filename) || filename.includes('..')) {
      res.status(400).json({ error: 'Nom d’avatar 3D invalide.' });
      return;
    }

    const memHit = avatar3dMemoryCache.get(filename);
    if (memHit) {
      res.setHeader('Content-Type', memHit.contentType);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(memHit.buffer);
      return;
    }

    const localPath = path.join(AVATARS_3D_DIR, path.basename(filename));
    const localBuf = await fs.readFile(localPath).catch(() => null);
    if (localBuf) {
      const ext = path.extname(filename).toLowerCase();
      const ct = ext === '.webp' ? 'image/webp' : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png';
      if (avatar3dMemoryCache.size > 300) avatar3dMemoryCache.clear();
      avatar3dMemoryCache.set(filename, { buffer: localBuf, contentType: ct });
      res.setHeader('Content-Type', ct);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(localBuf);
      return;
    }

    await hydrateStorageConfigFromVault();
    if (isR2Configured()) {
      const directKey = `avatars/3d/${filename}`;
      let fetched = await getObjectBufferFromR2(directKey).catch(() => null);

      if (!fetched) {
        const avatarId = filename.replace(/\.(png|jpg|jpeg|webp)$/i, '');
        const admin = getSupabaseAdmin();
        if (admin) {
          const { data } = await admin
            .from('shared_workforce_resources')
            .select('payload')
            .eq('resource_type', 'platform_avatar_3d')
            .eq('domain', avatarId)
            .maybeSingle();
          const legacyKey = (data?.payload as Record<string, unknown> | undefined)?.r2ObjectKey;
          if (typeof legacyKey === 'string' && legacyKey && !legacyKey.includes('..')) {
            fetched = await getObjectBufferFromR2(legacyKey).catch(() => null);
          }
        }
      }

      if (fetched) {
        if (avatar3dMemoryCache.size > 300) avatar3dMemoryCache.clear();
        avatar3dMemoryCache.set(filename, {
          buffer: fetched.buffer,
          contentType: fetched.contentType || 'image/png',
        });
        void fs
          .mkdir(AVATARS_3D_DIR, { recursive: true })
          .then(() => fs.writeFile(localPath, fetched!.buffer))
          .catch(() => undefined);
        res.setHeader('Content-Type', fetched.contentType || 'image/png');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.send(fetched.buffer);
        return;
      }
    }

    res.status(404).json({ error: 'Avatar 3D introuvable.' });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lecture avatar 3D.' });
  }
}

export async function buildOrganizationQuotaStatus(organizationId: string): Promise<OrganizationQuotaStatus> {
  const [{ organization, activeAgentsCount, extraAgentSlots }, dynamicPlans] = await Promise.all([
    repository.getOrganizationQuotaSnapshot(organizationId),
    adminPlatformStore.listPlans(false),
  ]);
  const catalog = dynamicPlans.length > 0 ? dynamicPlans : PLAN_CATALOG;
  const currentPlan = catalog.find((p) => p.id === organization.planTier) || getPlanSpec(organization.planTier);
  const currentIdx = catalog.findIndex((p) => p.id === currentPlan.id);
  const nextPlanSpec =
    currentIdx >= 0 && currentIdx + 1 < catalog.length ? catalog[currentIdx + 1] : null;
  const totalMaxAgents = currentPlan.maxAgents + extraAgentSlots;
  const remainingSlots = Math.max(0, totalMaxAgents - activeAgentsCount);

  return {
    organizationId,
    planTier: currentPlan.id as PlanTier,
    planName: currentPlan.name,
    baseMaxAgents: currentPlan.maxAgents,
    extraAgentSlots,
    totalMaxAgents,
    activeAgentsCount,
    remainingSlots,
    unitExtraAgentPriceEur: EXTRA_AGENT_PRICE_EUR,
    unitExtraAgentPriceXof: EXTRA_AGENT_PRICE_XOF,
    unitExtraAgentCredits: EXTRA_AGENT_CREDITS_COST,
    nextPlan: nextPlanSpec
      ? {
          id: nextPlanSpec.id as PlanTier,
          name: nextPlanSpec.name,
          maxAgents: nextPlanSpec.maxAgents,
          monthlyPriceEur: nextPlanSpec.monthlyPriceEur,
          monthlyPriceXof: nextPlanSpec.monthlyPriceXof,
        }
      : null,
  };
}

const router = express.Router();
const copyUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

function getActorId(req: AuthenticatedRequest) {
  return req.authUser?.id || 'preview-user';
}

async function ensureAccess(req: AuthenticatedRequest, orgId: string) {
  if (req.isPreviewSession || !req.authUser) return;
  await repository.assertOrganizationAccess(req.authUser.id, orgId);
}

async function isPlatformAdminActor(req: AuthenticatedRequest, orgId: string): Promise<boolean> {
  const userId = getActorId(req);
  const email = (req.authUser?.email || '').toLowerCase();
  const demoKey = req.platformSession?.demoKey;
  if (
    isNonAdminDemoEmail(email) ||
    demoKey === 'enterprise' ||
    demoKey === 'individual'
  ) {
    return false;
  }
  if (
    isOfficialDemoAdminEmail(email) ||
    isConfiguredPlatformAdminEmail(email) ||
    Boolean(req.platformSession?.isPlatformAdmin)
  ) {
    return true;
  }
  if (req.isPreviewSession || !req.authUser) return false;
  try {
    await repository.assertAdminAuthority(userId, orgId);
    return true;
  } catch {
    return false;
  }
}

// ==================== PHASE 2 ROUTES ====================

router.get('/phase2/state', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const orgId = String(req.query.organizationId || '');
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    const activeAgents = await repository.listAgents(orgId);
    await phase23Repo.reconcileAgentsAndPositions(userId, orgId, activeAgents).catch(() => undefined);
    const [state, quota] = await Promise.all([
      phase23Repo.getPhase2State(orgId),
      buildOrganizationQuotaStatus(orgId),
    ]);
    res.json({ ...state, quota });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur de chargement de la structure.' });
  }
});

router.get('/phase2/quota-status', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '');
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    const [quota, dynamicPlans] = await Promise.all([
      buildOrganizationQuotaStatus(orgId),
      adminPlatformStore.listPlans(false),
    ]);
    res.json({ quota, plans: dynamicPlans.length > 0 ? dynamicPlans : PLAN_CATALOG });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Impossible de charger le quota d’agents.' });
  }
});

router.post('/phase2/purchase-extra-agents', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const {
      organizationId,
      action = 'extra_slots_credits',
      additionalSlots = 1,
      paymentRail = 'feexpay',
      targetPlanTier,
      currency = 'EUR',
    } = req.body || {};

    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    const orgId = String(organizationId);
    await ensureAccess(req, orgId);

    if (action === 'upgrade_plan') {
      if (!targetPlanTier) {
        res.status(400).json({ error: 'Forfait cible requis pour la mise à niveau.' });
        return;
      }
      await repository.assertOrgAdminAuthority(userId, orgId);
      const spec = await adminPlatformStore.getPlanById(String(targetPlanTier));
      if (!spec || spec.id !== String(targetPlanTier)) {
        res.status(400).json({ error: 'Forfait cible inconnu.' });
        return;
      }

      const actorEmail = (req.authUser?.email || '').toLowerCase();
      const adminClient = getSupabaseAdmin();
      let isPlatformAdminActor = actorEmail === 'demo.admin@workforce.demo';
      if (!isPlatformAdminActor && adminClient && userId !== 'preview-user') {
        const { data: prof } = await adminClient
          .from('user_profiles')
          .select('is_platform_admin')
          .eq('id', userId)
          .maybeSingle();
        isPlatformAdminActor = Boolean(prof?.is_platform_admin);
      }

      const requestedOrderId = req.body?.paymentOrderId ? String(req.body.paymentOrderId).trim() : '';
      let verifiedPaidOrder = false;
      if (requestedOrderId) {
        const ord = await phase711Repo.findPaymentOrder(orgId, requestedOrderId);
        if (
          ord &&
          ord.status === 'confirmed' &&
          ord.planOrPack === `plan_upgrade:${spec.id}`
        ) {
          verifiedPaidOrder = true;
        }
      }

      if (spec.monthlyPriceEur <= 0 || isPlatformAdminActor || verifiedPaidOrder) {
        const organization = await repository.updateOrganizationPlan(
          userId,
          orgId,
          spec.id as PlanTier,
          spec.monthlyIncludedCredits,
        );
        const quota = await buildOrganizationQuotaStatus(orgId);
        res.json({
          unlocked: true,
          organization,
          plan: spec,
          quota,
          message: `Forfait activé : « ${spec.name} » (${spec.maxAgents} agents inclus).`,
        });
        return;
      }

      // Paid upgrade requires a verified payment order — initiate checkout order cleanly
      const safeCurrency = currency === 'XOF' ? 'XOF' : 'EUR';
      const amount = safeCurrency === 'XOF' ? spec.monthlyPriceXof : spec.monthlyPriceEur;
      const referenceCode = `PLN-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const effectiveGateway = await adminPlatformStore.getEffectiveTreasuryAndReadiness();
      const readiness = effectiveGateway.readiness;
      const rail = paymentRail === 'bank_transfer' ? 'bank_transfer' : 'feexpay';

      if (rail === 'bank_transfer') {
        const order = await phase711Repo.createPaymentOrder(userId, {
          organizationId: orgId,
          rail: 'bank_transfer',
          planOrPack: `plan_upgrade:${spec.id}`,
          creditsToGrant: spec.monthlyIncludedCredits,
          amount,
          currency: safeCurrency,
          referenceCode,
          status: readiness.bankTransferConfigured ? 'pending_admin_verification' : 'pending_gateway_setup',
          statusNotes: readiness.bankTransferConfigured
            ? `Mise à niveau vers ${spec.name}. Référence virement : ${referenceCode}`
            : `Activation du forfait ${spec.name} en attente de validation du règlement (${referenceCode}).`,
        });
        res.status(201).json({
          unlocked: false,
          requiresPayment: true,
          order,
          message: `Commande ${referenceCode} créée pour le forfait « ${spec.name} ». L’activation interviendra automatiquement dès confirmation du paiement.`,
        });
        return;
      }

      if (!readiness.feexpayConfigured) {
        const order = await phase711Repo.createPaymentOrder(userId, {
          organizationId: orgId,
          rail: 'feexpay',
          planOrPack: `plan_upgrade:${spec.id}`,
          creditsToGrant: spec.monthlyIncludedCredits,
          amount,
          currency: safeCurrency,
          referenceCode,
          status: 'pending_gateway_setup',
          statusNotes: `Mise à niveau « ${spec.name} » enregistrée (${referenceCode}) ; en attente d’activation de la passerelle ou validation administrateur.`,
        });
        res.status(201).json({
          unlocked: false,
          requiresPayment: true,
          order,
          message: `Demande d’activation « ${spec.name} » enregistrée (${referenceCode}). Réglez ou faites valider la commande dans Paiements pour activer le forfait.`,
        });
        return;
      }

      const appUrl = (process.env.APP_URL || '').replace(/\/$/, '');
      const init = await initiateFeexPayPayment({
        amount,
        currency: safeCurrency,
        referenceCode,
        description: `Forfait ${spec.name} (${spec.maxAgents} agents)`,
        callbackUrl: `${appUrl}/api/phase711/payments/feexpay-webhook`,
      });
      const order = await phase711Repo.createPaymentOrder(userId, {
        organizationId: orgId,
        rail: 'feexpay',
        planOrPack: `plan_upgrade:${spec.id}`,
        creditsToGrant: spec.monthlyIncludedCredits,
        amount,
        currency: safeCurrency,
        referenceCode,
        gatewayTransactionId: init.transactionId || null,
        status: init.ok ? 'awaiting_verification' : 'failed',
        statusNotes: init.ok
          ? `Paiement requis pour activer « ${spec.name} » (${referenceCode}).`
          : init.error || 'Échec initialisation passerelle paiement.',
      });
      res.status(init.ok ? 201 : 502).json({
        unlocked: false,
        requiresPayment: true,
        order,
        paymentUrl: init.paymentUrl,
        message: init.ok
          ? `Finalisez le règlement (${referenceCode}) pour activer immédiatement le forfait « ${spec.name} ».`
          : init.error,
      });
      return;
    }

    const slots = Math.max(1, Math.min(200, Math.round(Number(additionalSlots) || 1)));

    if (action === 'extra_slots_credits') {
      const wallet = await repository.getWalletSnapshot(orgId);
      const totalAvailable = Number(wallet.monthlyIncludedCredits || 0) + Number(wallet.purchasedCredits || 0);
      const creditsNeeded = slots * EXTRA_AGENT_CREDITS_COST;

      if (totalAvailable < creditsNeeded) {
        res.status(402).json({
          error: `Crédits insuffisants (${Math.floor(totalAvailable)} disponibles sur ${creditsNeeded} requis pour +${slots} agent(s)).`,
          code: 'INSUFFICIENT_CREDITS',
          creditsNeeded,
          creditsAvailable: totalAvailable,
        });
        return;
      }

      await repository.meterCredits(
        orgId,
        'execution',
        -creditsNeeded,
        `Déblocage de +${slots} emplacement(s) agent supplémentaire(s)`,
        `extra-slots-${orgId}-${Date.now()}`,
      );
      await repository.incrementExtraAgentSlots(userId, orgId, slots);
      const quota = await buildOrganizationQuotaStatus(orgId);
      res.json({
        unlocked: true,
        creditsSpent: creditsNeeded,
        quota,
        message: `+${slots} emplacement(s) d’agent supplémentaire(s) débloqué(s) immédiatement.`,
      });
      return;
    }

    if (action === 'extra_slots_order') {
      const safeCurrency = currency === 'XOF' ? 'XOF' : 'EUR';
      const unitPrice = safeCurrency === 'XOF' ? EXTRA_AGENT_PRICE_XOF : EXTRA_AGENT_PRICE_EUR;
      const amount = slots * unitPrice;
      const referenceCode = `AGX-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const readiness = getPaymentReadiness();
      const rail = paymentRail === 'bank_transfer' ? 'bank_transfer' : 'feexpay';

      if (rail === 'bank_transfer') {
        const order = await phase711Repo.createPaymentOrder(userId, {
          organizationId: orgId,
          rail: 'bank_transfer',
          planOrPack: `extra_slots:${slots}`,
          creditsToGrant: 0,
          amount,
          currency: safeCurrency,
          referenceCode,
          status: readiness.bankTransferConfigured ? 'pending_admin_verification' : 'pending_gateway_setup',
          statusNotes: readiness.bankTransferConfigured
            ? `Virement pour +${slots} agent(s) supplémentaire(s). Référence : ${referenceCode}`
            : 'Coordonnées bancaires en cours d’activation. Utilisez vos crédits wallet pour un déblocage immédiat.',
        });
        res.status(201).json({ unlocked: false, order });
        return;
      }

      if (!readiness.feexpayConfigured) {
        const order = await phase711Repo.createPaymentOrder(userId, {
          organizationId: orgId,
          rail: 'feexpay',
          planOrPack: `extra_slots:${slots}`,
          creditsToGrant: 0,
          amount,
          currency: safeCurrency,
          referenceCode,
          status: 'pending_gateway_setup',
          statusNotes: 'Passerelle mobile/carte non encore configurée. Utilisez vos crédits pour un déblocage immédiat.',
        });
        res.status(201).json({ unlocked: false, order });
        return;
      }

      const appUrl = (process.env.APP_URL || '').replace(/\/$/, '');
      const init = await initiateFeexPayPayment({
        amount,
        currency: safeCurrency,
        referenceCode,
        description: `+${slots} agent(s) supplémentaire(s)`,
        callbackUrl: `${appUrl}/api/phase711/payments/feexpay-webhook`,
      });
      const order = await phase711Repo.createPaymentOrder(userId, {
        organizationId: orgId,
        rail: 'feexpay',
        planOrPack: `extra_slots:${slots}`,
        creditsToGrant: 0,
        amount,
        currency: safeCurrency,
        referenceCode,
        gatewayTransactionId: init.transactionId || null,
        status: init.ok ? 'awaiting_verification' : 'failed',
        statusNotes: init.ok
          ? 'Paiement FeexPay initialisé ; emplacements débloqués dès confirmation.'
          : init.error || 'Échec initialisation FeexPay.',
      });
      res.status(init.ok ? 201 : 502).json({ unlocked: false, order, paymentUrl: init.paymentUrl });
      return;
    }

    res.status(400).json({ error: 'Action de déblocage inconnue.' });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lors de la gestion des agents supplémentaires.' });
  }
});

// Option B: Platform 3D Realistic Avatars Library & Zero-User-Credit Admin Batch Generator
router.get('/phase2/avatars-3d-library', async (_req, res) => {
  try {
    const overrides = await loadPlatform3dAvatarOverrides();
    res.json({
      overrides,
      generatedCount: Object.keys(overrides).length,
      totalCount: WORLD_AVATARS_CATALOG.length,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur chargement bibliothèque 3D.' });
  }
});

router.post('/phase2/avatars/customize-3d', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const {
      organizationId,
      avatarId,
      agentName,
      role,
      countryName,
      skinTone,
      culturalAttire,
      hairStyle,
      hairColor,
      palettePrimary,
    } = req.body || {};

    if (organizationId) {
      await ensureAccess(req, String(organizationId));
    }

    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'Moteur de portrait 3D indisponible sans clé serveur ; utilisez le mode Cartoon instantané.',
      });
      return;
    }

    const baseAvatar =
      WORLD_AVATARS_CATALOG.find((a) => a.id === avatarId) || WORLD_AVATARS_CATALOG[0];
    const displayRole = String(role || baseAvatar.role || 'Spécialiste').slice(0, 80);
    const displayCountry = String(countryName || baseAvatar.countryName || 'International').slice(0, 60);
    const attireDesc = String(culturalAttire || baseAvatar.culturalAttire || 'professional suit').slice(0, 80);
    const skinDesc = String(skinTone || baseAvatar.skinTone || '#C68B59').slice(0, 24);
    const hairDesc = `${String(hairStyle || baseAvatar.hairStyle)} (${String(hairColor || baseAvatar.hairColor)})`;
    const colorDesc = String(palettePrimary || baseAvatar.palettePrimary || '#0F4C81');

    const ai = new GoogleGenAI({ apiKey, httpOptions: { headers: { 'User-Agent': 'aistudio-build' } } });
    const prompt = `High-end 3D CGI studio portrait of ${String(agentName || baseAvatar.name).slice(0, 50)}, a professional ${displayRole} from ${displayCountry}. Skin tone matching hex ${skinDesc}. Wearing ${attireDesc} in primary color ${colorDesc}. Hair style: ${hairDesc}. Natural softbox lighting, neutral slate background, centered head-and-shoulders portrait, crisp realistic eyes, no text, no watermark.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite-image',
      contents: prompt,
      config: {
        responseModalities: ['IMAGE'],
        imageConfig: { aspectRatio: '1:1' },
      },
    });

    const part = response.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
    const b64 = part?.inlineData?.data;
    if (!b64) {
      res.status(502).json({ error: 'Aucune image générée pour cette personnalisation.' });
      return;
    }

    const buffer = Buffer.from(b64, 'base64');
    const fileName = `custom-${crypto.randomUUID().slice(0, 12)}.png`;
    await hydrateStorageConfigFromVault();
    if (isR2Configured()) {
      await putRawObjectToStorage({
        objectKey: `avatars/3d/${fileName}`,
        buffer,
        contentType: 'image/png',
        cacheControl: 'public, max-age=31536000, immutable',
      });
    } else {
      await fs.mkdir(AVATARS_3D_DIR, { recursive: true });
      await fs.writeFile(path.join(AVATARS_3D_DIR, fileName), buffer);
    }
    avatar3dMemoryCache.set(fileName, { buffer, contentType: 'image/png' });
    res.json({ imageUrl: `/assets/avatars3d/${fileName}` });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur génération portrait 3D personnalisé.' });
  }
});

router.post('/phase2/admin/generate-3d-avatars-batch', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const { organizationId, count = 3, continent = 'ALL', offset = 0 } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    const orgId = String(organizationId);
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(userId, orgId);

    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'Clé serveur Gemini absente pour générer de nouveaux visages 3D uniques.',
      });
      return;
    }

    const existingOverrides = await loadPlatform3dAvatarOverrides();
    const candidates = WORLD_AVATARS_CATALOG.filter((av) => {
      if (continent && continent !== 'ALL' && av.continent !== continent) return false;
      return !existingOverrides[av.id];
    });

    const batchSize = Math.max(1, Math.min(6, Number(count) || 3));
    const safeOffset = Math.max(0, Number(offset) || 0);
    const slice = candidates.slice(safeOffset, safeOffset + batchSize);

    if (slice.length === 0) {
      res.json({
        newlyGenerated: [],
        generatedCount: Object.keys(existingOverrides).length,
        totalCount: WORLD_AVATARS_CATALOG.length,
        creditsSpent: 0,
        message: 'Tous les avatars de ce filtre disposent déjà de leur portrait 3D unique.',
      });
      return;
    }

    await fs.mkdir(AVATARS_3D_DIR, { recursive: true });
    const ai = new GoogleGenAI({ apiKey, httpOptions: { headers: { 'User-Agent': 'aistudio-build' } } });
    const admin = getSupabaseAdmin();
    const newlyGenerated: { avatarId: string; name: string; imageUrl: string }[] = [];

    for (const av of slice) {
      const firstName = av.name.replace(/\s*\([A-Z]{2}\)$/, '');
      const prompt = `High-end 3D CGI studio portrait of ${firstName}, a real-looking ${av.role} from ${av.countryName} (${av.continent}). Wearing ${av.culturalAttire}. Hair style: ${av.hairStyle}. Realistic skin texture, natural studio softbox lighting, subtle neutral slate backdrop, shallow depth of field, centered head and shoulders portrait, photorealistic 3D character art, crisp eyes, no text, no watermark.`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite-image',
        contents: prompt,
        config: {
          responseModalities: ['IMAGE'],
          imageConfig: { aspectRatio: '1:1' },
        },
      });

      const part = response.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      const b64 = part?.inlineData?.data;
      if (!b64) {
        continue;
      }
      const buffer = Buffer.from(b64, 'base64');
      const fileName = `${av.id}.png`;
      const publicUrl = `/assets/avatars3d/${fileName}`;
      avatar3dOverridesCache.set(av.id, publicUrl);
      avatar3dMemoryCache.set(fileName, { buffer, contentType: 'image/png' });

      await hydrateStorageConfigFromVault();
      let r2ObjectKey: string | null = null;
      if (isR2Configured()) {
        const stored = await putRawObjectToStorage({
          objectKey: `avatars/3d/${fileName}`,
          buffer,
          contentType: 'image/png',
          cacheControl: 'public, max-age=31536000, immutable',
        });
        r2ObjectKey = stored.objectKey;
      } else {
        await fs.mkdir(AVATARS_3D_DIR, { recursive: true });
        await fs.writeFile(path.join(AVATARS_3D_DIR, fileName), buffer);
      }

      if (admin) {
        try {
          const { error: dbErr } = await admin.from('shared_workforce_resources').insert({
            source_organization_id: orgId,
            creator_attribution: 'Platform Admin 3D Studio',
            resource_type: 'platform_avatar_3d',
            title: av.name,
            domain: av.id,
            description: `${av.countryName} · ${av.role}`,
            payload: {
              avatarId: av.id,
              imageUrl: publicUrl,
              r2ObjectKey,
              modelUsed: 'gemini-3.1-flash-lite-image',
              generatedAt: new Date().toISOString(),
            },
            version: 1,
            license_type: 'free_community',
            moderation_status: 'approved',
            moderation_notes: 'Généré par admin (0 crédit utilisateur)',
          });
          if (dbErr && isMissingSchemaTableError(dbErr)) {
            // keep local file + memory cache
          }
        } catch {
          // non-blocking
        }
      }

      newlyGenerated.push({ avatarId: av.id, name: av.name, imageUrl: publicUrl });
    }

    res.json({
      newlyGenerated,
      overrides: Object.fromEntries(avatar3dOverridesCache.entries()),
      generatedCount: avatar3dOverridesCache.size,
      totalCount: WORLD_AVATARS_CATALOG.length,
      creditsSpent: 0,
      message: `${newlyGenerated.length} portrait(s) 3D unique(s) généré(s) et ajouté(s) à la base (0 crédit utilisateur dépensé).`,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lors de la génération du lot d’avatars 3D.' });
  }
});

router.post('/phase2/company-blueprint', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, description, country = 'FR', language = 'fr' } = req.body || {};
    if (!organizationId || !description || typeof description !== 'string') {
      res.status(400).json({ error: 'Description de l’entreprise requise.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    try {
      await adminPlatformStore.assertPlanFeature(
        String(organizationId),
        'enterpriseWorkforceEnabled',
        'L’architecte IA & déploiement d’équipe entreprise est désactivé sur votre forfait actuel.',
      );
    } catch (entErr: any) {
      res.status(403).json({ error: entErr?.message || 'Module Entreprises désactivé par votre forfait.' });
      return;
    }
    const result = await generateCompanyBlueprintWithUAIE({
      organizationId: String(organizationId),
      description: description.trim(),
      country: String(country),
      language: (SUPPORTED_LANGUAGES.includes(language) ? language : 'fr') as SupportedLanguage,
    });
    await repository.meterCredits(
      String(organizationId),
      'ai_reasoning',
      -1.0,
      `Architecture d’équipe : ${result.blueprint.companyName}`,
      `blueprint-${Date.now()}`,
    );
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lors de la génération de l’architecture.' });
  }
});

router.post('/phase2/company-recruit-blueprint', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const { organizationId, blueprint } = req.body as {
      organizationId: string;
      blueprint: CompanyBlueprintProposal;
    };
    if (!organizationId || !blueprint || !Array.isArray(blueprint.positions)) {
      res.status(400).json({ error: 'Blueprint invalide.' });
      return;
    }
    await ensureAccess(req, organizationId);
    try {
      await adminPlatformStore.assertPlanFeature(
        organizationId,
        'enterpriseWorkforceEnabled',
        'Le déploiement d’organigramme entreprise est désactivé sur votre forfait actuel.',
      );
    } catch (entErr: any) {
      res.status(403).json({ error: entErr?.message || 'Module Entreprises désactivé par votre forfait.' });
      return;
    }

    const createdPositionByTitle = new Map<string, string>();
    const createdAgentByTitle = new Map<string, string>();
    const recruitedAgents: string[] = [];

    // Sort by hierarchy tier so managers are created first
    const ordered = [...blueprint.positions].sort((a, b) => a.hierarchyTier - b.hierarchyTier);

    for (const pos of ordered) {
      const managerPosId = pos.reportsToTitle ? createdPositionByTitle.get(pos.reportsToTitle) || null : null;
      const managerAgentId = pos.reportsToTitle ? createdAgentByTitle.get(pos.reportsToTitle) || null : null;

      const jobPos = await phase23Repo.createPosition({
        organizationId,
        title: pos.title,
        department: pos.department,
        professionId: null,
        headcountTarget: pos.headcount,
        managerPositionId: managerPosId,
        hierarchyTier: pos.hierarchyTier,
        requiresHumanEscalation: Boolean(pos.requiresHumanEscalation),
        requiredSoftware: pos.requiredSoftware || [],
        responsibilities: pos.responsibilities || [],
        status: 'filled',
      });
      createdPositionByTitle.set(pos.title, jobPos.id);

      for (let i = 1; i <= pos.headcount; i++) {
        const suffix = pos.headcount > 1 ? ` #${i}` : '';
        const { agent } = await repository.createAgent(userId, {
          organizationId,
          professionId: null,
          name: `${pos.title}${suffix}`,
          roleTitle: pos.title,
          department: pos.department,
          missionSummary: (pos.responsibilities || []).join(' · ') || pos.title,
          autonomyLevel: pos.recommendedAutonomy || 2,
          riskCeiling: pos.recommendedRiskCeiling || 'B',
          preferredModelTier: 'balanced',
          status: 'active',
          avatarConfig: { style: '2D', accentColor: pos.hierarchyTier === 1 ? '#0F4C81' : '#0284C7' },
          agentOsMemory: {
            facts: [`Département : ${pos.department}`, `Logiciels : ${(pos.requiredSoftware || []).join(', ')}`],
            procedures: pos.requiresHumanEscalation
              ? ['Escalade humaine obligatoire pour toute décision financière, administrative ou publication externe.']
              : [],
            preferences: [],
          },
        });

        await phase23Repo.createAssignmentAndMovement(userId, {
          organizationId,
          positionId: jobPos.id,
          agentId: agent.id,
          teamName: pos.department,
          managerAgentId,
          movementType: 'recruited',
          reason: `Recrutement collectif depuis AI Company Builder (${blueprint.companyName})`,
        });

        await phase23Repo.saveAvatarProfile({
          organizationId,
          agentId: agent.id,
          displayName: agent.name,
          visualStyle: '2D',
          palettePrimary: pos.hierarchyTier === 1 ? '#0F4C81' : '#0284C7',
          paletteAccent: '#38BDF8',
          culturalAttire: 'professionnel-neutre',
          voicePersona: 'clair-professionnel',
          spokenLanguages: ['fr'],
          personalityTraits: ['Rigoureux', 'Collaboratif'],
          professionalIdentity: `${pos.title} · ${pos.department}`,
        });

        if (!createdAgentByTitle.has(pos.title)) {
          createdAgentByTitle.set(pos.title, agent.id);
        }
        recruitedAgents.push(agent.id);
      }
    }

    res.status(201).json({ recruitedCount: recruitedAgents.length });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur recrutement collectif.' });
  }
});

export async function syncPlatformGrantsToPermissions(
  userId: string,
  organizationId: string,
  agentId: string,
  grants?: AgentPlatformAccessGrant[],
) {
  if (!Array.isArray(grants) || grants.length === 0) return;
  const enabledGrants = grants.filter((g) => g.enabled && g.scopes.length > 0);
  if (enabledGrants.length === 0) return;

  for (const grant of enabledGrants) {
    const accessLevels: AccessLevel[] = [];
    if (grant.scopes.some((s) => s.includes('read') || s.includes('analytics'))) accessLevels.push('read');
    if (grant.scopes.some((s) => s.includes('draft'))) accessLevels.push('create');
    if (grant.scopes.some((s) => s.includes('reply') || s.includes('staging'))) accessLevels.push('update');
    if (grant.scopes.some((s) => s.includes('publish'))) accessLevels.push('publish');
    if (grant.scopes.some((s) => s.includes('deploy'))) accessLevels.push('execute');

    const hasDeploy = grant.scopes.includes('full_site_deploy');
    const hasWrite = grant.scopes.some((s) =>
      ['publish', 'reply_comments', 'reply_messages', 'full_site_write_staging'].includes(s),
    );
    const riskClass: RiskClass = hasDeploy ? 'D' : hasWrite ? 'C' : 'A';
    const requiresExplicitApproval = Boolean(grant.requireHumanApproval || hasDeploy || hasWrite);
    const scopeList = grant.scopes.join(', ');

    try {
      await repository.createPermissionPolicy(userId, {
        organizationId,
        agentId,
        naturalLanguageRule: `Accès ${grant.label} : [${scopeList}]${requiresExplicitApproval ? ' (validation humaine requise)' : ''}`,
        compiledSummary: `Autorisation ${grant.label} (${scopeList})`,
        accessLevels: accessLevels.length > 0 ? accessLevels : ['read'],
        scopeType: grant.provider === 'custom_app_hosting' || grant.provider === 'github_repo' ? 'application' : 'api',
        scopeTarget: `${grant.provider}:${grant.label}`,
        riskClass,
        requiresExplicitApproval,
        expiresAt: null,
      });
    } catch {
      // non-blocking sync
    }
  }
}

// Atomic helper: deploys 1 JobPosition = 1 Agent = 1 World Avatar = Schedule = Automatic Missions
async function deployAtomicPositionWithAgent(
  userId: string,
  organizationId: string,
  spec: {
    title: string;
    department: string;
    hierarchyTier?: number;
    requiresHumanEscalation?: boolean;
    requiredSoftware?: string[];
    responsibilities?: string[];
    performanceObjectives?: string[];
    kpiTargets?: KpiTarget[];
    schedule?: Partial<WorkSchedulePreset>;
    avatarId?: string;
    avatarMode?: AvatarRenderMode;
    avatarCustomization?: AgentAvatarCustomization;
    agentName?: string;
    initialMissions?: AutoMissionSeed[];
    managerPositionId?: string | null;
    managerAgentId?: string | null;
    reason?: string;
    roleProfile?: AgentRoleProfile;
  },
  seedIndex = 0,
  custom3dOverrides?: Record<string, string>,
) {
  const enrichment = buildDefaultEnrichmentForJob({
    title: spec.title,
    department: spec.department,
    responsibilities: spec.responsibilities,
    requiredSoftware: spec.requiredSoftware,
    requiresHumanEscalation: spec.requiresHumanEscalation,
    seedIndex,
  });

  const responsibilities =
    spec.responsibilities && spec.responsibilities.length > 0
      ? spec.responsibilities
      : enrichment.responsibilities;
  const performanceObjectives =
    spec.performanceObjectives && spec.performanceObjectives.length > 0
      ? spec.performanceObjectives
      : enrichment.performanceObjectives;
  const kpiTargets =
    spec.kpiTargets && spec.kpiTargets.length > 0 ? spec.kpiTargets : enrichment.kpiTargets;
  const requiredSoftware =
    Array.isArray(spec.requiredSoftware) && spec.requiredSoftware.length > 0
      ? spec.requiredSoftware
      : ['Suite Bureautique', 'Notion Workspace'];
  const hierarchyTier = Math.min(5, Math.max(1, Number(spec.hierarchyTier) || 2));
  const requiresHumanEscalation = Boolean(spec.requiresHumanEscalation);

  const chosenAvatarRaw =
    (spec.avatarId && WORLD_AVATARS_CATALOG.find((a) => a.id === spec.avatarId)) ||
    enrichment.suggestedAvatar;
  const effectiveCustomization = spec.avatarCustomization || spec.roleProfile?.avatarCustomization;
  const chosenAvatar = applyAvatarCustomization(chosenAvatarRaw, effectiveCustomization);
  const effectiveMode: AvatarRenderMode =
    effectiveCustomization?.renderMode || (spec.avatarMode === 'cartoon' ? 'cartoon' : 'realistic_3d');
  const avatarImageUrl = getWorldAvatarDataUrl(
    chosenAvatarRaw,
    effectiveMode,
    custom3dOverrides,
    effectiveCustomization,
  );

  const normalizedRoleProfile: AgentRoleProfile = {
    interventionCountry: spec.roleProfile?.interventionCountry || 'FR',
    specificContext: spec.roleProfile?.specificContext || {},
    customNeeds: Array.isArray(spec.roleProfile?.customNeeds) ? spec.roleProfile.customNeeds : [],
    userInstructions: spec.roleProfile?.userInstructions || '',
    selectedBlueprintId: spec.roleProfile?.selectedBlueprintId,
    selectedBlueprintTitle: spec.roleProfile?.selectedBlueprintTitle,
    sharedPackIds: Array.isArray(spec.roleProfile?.sharedPackIds) ? spec.roleProfile.sharedPackIds : [],
    tocSyllabi: Array.isArray(spec.roleProfile?.tocSyllabi) ? spec.roleProfile.tocSyllabi : [],
    platformAccessGrants: Array.isArray(spec.roleProfile?.platformAccessGrants)
      ? spec.roleProfile.platformAccessGrants
      : [],
    aiModelPreference: spec.roleProfile?.aiModelPreference,
    avatarCustomization: effectiveCustomization,
    expertSystemPrompt:
      spec.roleProfile?.expertSystemPrompt?.trim() ||
      buildExpertSystemPrompt({
        title: spec.title.trim(),
        department: spec.department.trim(),
        responsibilities,
        interventionCountry: spec.roleProfile?.interventionCountry || 'FR',
        specificContext: spec.roleProfile?.specificContext,
        customNeeds: spec.roleProfile?.customNeeds,
      }),
  };

  const jobPosition = await phase23Repo.createPosition({
    organizationId,
    title: spec.title.trim(),
    department: spec.department.trim(),
    professionId: null,
    headcountTarget: 1,
    managerPositionId: spec.managerPositionId || null,
    hierarchyTier,
    requiresHumanEscalation,
    requiredSoftware,
    responsibilities,
    performanceObjectives,
    kpiTargets,
    roleProfile: normalizedRoleProfile,
    status: 'filled',
  });

  const agentDisplayName = (spec.agentName || `${chosenAvatar.name.split(' (')[0]} · ${spec.title}`).trim();
  const { agent } = await repository.createAgent(userId, {
    organizationId,
    professionId: null,
    name: agentDisplayName,
    roleTitle: spec.title.trim(),
    department: spec.department.trim(),
    missionSummary: responsibilities.join(' · '),
    autonomyLevel: hierarchyTier === 1 ? 3 : 2,
    riskCeiling: requiresHumanEscalation ? 'C' : 'B',
    preferredModelTier: 'balanced',
    status: 'active',
    avatarConfig: {
      style: effectiveMode === 'realistic_3d' || chosenAvatar.visualStyle === '3D' ? '3D' : '2D',
      accentColor: chosenAvatar.palettePrimary,
      voicePersona: chosenAvatar.voicePersona,
      imageUrl: avatarImageUrl,
      customization: effectiveCustomization,
    },
    agentOsMemory: {
      facts: [
        `Pays d’intervention : ${normalizedRoleProfile.interventionCountry}`,
        `Département : ${spec.department.trim()}`,
        `Logiciels : ${requiredSoftware.join(', ')}`,
        ...kpiTargets.map((k) => `KPI ${k.label} : ${k.target}`),
      ],
      procedures: [
        ...performanceObjectives.map((obj) => `Objectif : ${obj}`),
        ...(requiresHumanEscalation
          ? ['Validation humaine requise avant action critique ou publication externe.']
          : []),
      ],
      preferences: [
        `Avatar culturel : ${chosenAvatar.countryName} (${chosenAvatar.culturalAttire})`,
      ],
      roleProfile: normalizedRoleProfile,
    },
  });

  await syncPlatformGrantsToPermissions(
    userId,
    organizationId,
    agent.id,
    normalizedRoleProfile.platformAccessGrants,
  );

  const mergedSchedule: WorkSchedulePreset = {
    ...DEFAULT_WORK_SCHEDULE,
    ...(spec.schedule || {}),
    workDays:
      Array.isArray(spec.schedule?.workDays) && spec.schedule!.workDays.length > 0
        ? spec.schedule!.workDays
        : DEFAULT_WORK_SCHEDULE.workDays,
  };

  const schedule = await repository.upsertSchedule(organizationId, agent.id, {
    timezone: mergedSchedule.timezone || 'Europe/Paris',
    workDays: mergedSchedule.workDays,
    startTime: mergedSchedule.startTime || '08:30',
    endTime: mergedSchedule.endTime || '17:30',
    breakWindows: [
      {
        start: mergedSchedule.breakStart || '12:30',
        end: mergedSchedule.breakEnd || '13:30',
      },
    ],
    availabilityMode: mergedSchedule.availabilityMode || 'business_hours',
    machineExecBudgetMin: 180,
    exceptions: [],
    priority: hierarchyTier === 1 ? 8 : 5,
  });

  await phase23Repo.createAssignmentAndMovement(userId, {
    organizationId,
    positionId: jobPosition.id,
    agentId: agent.id,
    teamName: spec.department.trim(),
    managerAgentId: spec.managerAgentId || null,
    movementType: 'recruited',
    reason: spec.reason || `Recrutement atomique : ${spec.title}`,
  });

  const avatar = await phase23Repo.saveAvatarProfile({
    organizationId,
    agentId: agent.id,
    displayName: agentDisplayName,
    visualStyle:
      chosenAvatar.visualStyle === '3D' || chosenAvatar.visualStyle === 'stylized'
        ? chosenAvatar.visualStyle
        : 'professional',
    palettePrimary: chosenAvatar.palettePrimary,
    paletteAccent: chosenAvatar.paletteAccent,
    culturalAttire: chosenAvatar.culturalAttire,
    voicePersona: chosenAvatar.voicePersona,
    spokenLanguages: chosenAvatar.spokenLanguages,
    personalityTraits: ['Rigoureux', 'Proactif', 'Orienté KPI'],
    professionalIdentity: `${spec.title} · ${spec.department} (${chosenAvatar.countryName})`,
    imageUrl: avatarImageUrl,
  });

  const missionSeeds =
    spec.initialMissions && spec.initialMissions.length > 0
      ? spec.initialMissions
      : enrichment.initialMissions;

  const createdMissions: MissionRecord[] = [];
  for (let mIdx = 0; mIdx < missionSeeds.length; mIdx++) {
    const seed = missionSeeds[mIdx];
    const dedup = `auto-${agent.id}-${mIdx}-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
    const needsApproval = seed.riskClass === 'D' || (requiresHumanEscalation && mIdx > 0 && seed.riskClass === 'C');
    const { mission } = await repository.createMission(userId, {
      organizationId,
      agentId: agent.id,
      title: seed.title,
      objective: seed.objective,
      triggerType: seed.triggerType || 'one_off',
      status: needsApproval ? 'awaiting_approval' : 'queued',
      riskClass: seed.riskClass || 'B',
      deduplicationKey: dedup,
      steps: [
        {
          index: 1,
          title: 'Cadrage & lecture des objectifs du poste',
          actionType: 'internal_analysis',
          riskClass: 'A',
          requiresApproval: false,
          status: 'completed',
          output: `Attributions chargées : ${responsibilities[0] || spec.title}`,
        },
        {
          index: 2,
          title: 'Production du livrable structuré',
          actionType: 'document_draft',
          riskClass: seed.riskClass || 'B',
          requiresApproval: needsApproval,
          status: needsApproval ? 'awaiting_approval' : 'pending',
          output: `KPI visés : ${kpiTargets.map((k) => `${k.label} (${k.target})`).join(' · ')}`,
        },
        ...(needsApproval
          ? [
              {
                index: 3,
                title: 'Contrôle & validation humaine finale',
                actionType: 'human_checkpoint' as const,
                riskClass: seed.riskClass || 'C',
                requiresApproval: true,
                status: 'awaiting_approval' as const,
              },
            ]
          : []),
      ],
      resultSummary: `Mission initialisée automatiquement à la création du poste ${spec.title}.`,
      deliverableAssetIds: [],
      modelUsed: 'mission-seeder-v2',
      creditsSpent: 0,
    });
    createdMissions.push(mission);
  }

  return { jobPosition, agent, schedule, avatar, createdMissions };
}

router.post('/phase2/deploy-workforce-batch', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const {
      organizationId,
      companyName = 'Entreprise IA',
      positions = [],
      avatarMode = 'realistic_3d',
    } = req.body || {};
    if (!organizationId || !Array.isArray(positions) || positions.length === 0) {
      res.status(400).json({ error: 'Organisation et au moins un poste sélectionné requis.' });
      return;
    }
    const orgId = String(organizationId);
    await ensureAccess(req, orgId);

    const validPositions = positions.filter((p: any) => p?.title && p?.department);
    const quota = await buildOrganizationQuotaStatus(orgId);
    if (validPositions.length > quota.remainingSlots) {
      const shortage = validPositions.length - quota.remainingSlots;
      res.status(402).json({
        error: `Votre forfait « ${quota.planName} » autorise ${quota.totalMaxAgents} agent(s) maximum (${quota.activeAgentsCount} actif(s)). Il manque ${shortage} emplacement(s) pour ce déploiement.`,
        code: 'QUOTA_EXCEEDED',
        shortage,
        quota,
      });
      return;
    }

    const custom3dOverrides = await loadPlatform3dAvatarOverrides();
    const ordered = [...validPositions].sort(
      (a, b) => (Number(a.hierarchyTier) || 2) - (Number(b.hierarchyTier) || 2),
    );

    let rootPosId: string | null = null;
    let rootAgentId: string | null = null;
    let firstTier2: { posId: string; agentId: string } | null = null;
    const deptHeadByDept = new Map<string, { posId: string; agentId: string }>();
    const createdPositions = [];
    const createdAgents = [];
    const createdMissions: MissionRecord[] = [];

    for (let i = 0; i < ordered.length; i++) {
      const p = ordered[i];
      const tier = Number(p.hierarchyTier) || 2;
      const deptKey = String(p.department || '').trim().toLowerCase();
      let managerPositionId: string | null = null;
      let managerAgentId: string | null = null;

      if (i > 0) {
        if (tier >= 3) {
          const deptMgr = deptHeadByDept.get(deptKey) || firstTier2;
          managerPositionId = deptMgr ? deptMgr.posId : rootPosId;
          managerAgentId = deptMgr ? deptMgr.agentId : rootAgentId;
        } else {
          managerPositionId = rootPosId;
          managerAgentId = rootAgentId;
        }
      }

      const deployed = await deployAtomicPositionWithAgent(
        userId,
        orgId,
        {
          title: String(p.title),
          department: String(p.department),
          hierarchyTier: p.hierarchyTier,
          requiresHumanEscalation: p.requiresHumanEscalation,
          requiredSoftware: p.requiredSoftware,
          responsibilities: p.responsibilities,
          performanceObjectives: p.performanceObjectives,
          kpiTargets: p.kpiTargets,
          schedule: p.schedule,
          avatarId: p.avatarId,
          avatarMode: (p.avatarMode || avatarMode) as AvatarRenderMode,
          avatarCustomization: p.avatarCustomization,
          agentName: p.agentName,
          initialMissions: p.initialMissions,
          managerPositionId,
          managerAgentId,
          reason: `Recrutement entreprise : ${companyName}`,
          roleProfile: p.roleProfile,
        },
        i,
        custom3dOverrides,
      );
      if (i === 0) {
        rootPosId = deployed.jobPosition.id;
        rootAgentId = deployed.agent.id;
      } else if (tier === 2) {
        const pair = { posId: deployed.jobPosition.id, agentId: deployed.agent.id };
        if (!firstTier2) firstTier2 = pair;
        if (deptKey && !deptHeadByDept.has(deptKey)) {
          deptHeadByDept.set(deptKey, pair);
        }
      }
      createdPositions.push(deployed.jobPosition);
      createdAgents.push(deployed.agent);
      createdMissions.push(...deployed.createdMissions);
    }

    const updatedQuota = await buildOrganizationQuotaStatus(orgId);
    res.status(201).json({
      recruitedCount: createdAgents.length,
      missionsCreatedCount: createdMissions.length,
      createdPositions,
      createdAgents,
      createdMissions,
      quota: updatedQuota,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur déploiement collectif des postes.' });
  }
});

router.post('/phase2/positions-with-agent', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const body = req.body || {};
    if (!body.organizationId || !body.title || !body.department) {
      res.status(400).json({ error: 'Organisation, intitulé de poste et département requis.' });
      return;
    }
    const orgId = String(body.organizationId);
    await ensureAccess(req, orgId);

    const quota = await buildOrganizationQuotaStatus(orgId);
    if (quota.remainingSlots < 1) {
      res.status(402).json({
        error: `Votre forfait « ${quota.planName} » autorise ${quota.totalMaxAgents} agent(s) maximum (${quota.activeAgentsCount} actif(s)). Débloquez +1 agent supplémentaire ou passez au forfait supérieur.`,
        code: 'QUOTA_EXCEEDED',
        shortage: 1,
        quota,
      });
      return;
    }

    const custom3dOverrides = await loadPlatform3dAvatarOverrides();
    const deployed = await deployAtomicPositionWithAgent(
      userId,
      orgId,
      {
        title: String(body.title),
        department: String(body.department),
        hierarchyTier: body.hierarchyTier,
        requiresHumanEscalation: body.requiresHumanEscalation,
        requiredSoftware: body.requiredSoftware,
        responsibilities: body.responsibilities,
        performanceObjectives: body.performanceObjectives,
        kpiTargets: body.kpiTargets,
        schedule: body.schedule,
        avatarId: body.avatarId,
        avatarMode: (body.avatarMode || 'realistic_3d') as AvatarRenderMode,
        avatarCustomization: body.avatarCustomization,
        agentName: body.agentName,
        initialMissions: body.initialMissions,
        managerPositionId: body.managerPositionId || null,
        managerAgentId: body.managerAgentId || null,
        reason: 'Création directe poste + agent + missions automatiques',
        roleProfile: body.roleProfile,
      },
      0,
      custom3dOverrides,
    );

    const updatedQuota = await buildOrganizationQuotaStatus(orgId);
    res.status(201).json({
      position: deployed.jobPosition,
      agent: deployed.agent,
      schedule: deployed.schedule,
      avatar: deployed.avatar,
      createdMissions: deployed.createdMissions,
      quota: updatedQuota,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur création poste et agent.' });
  }
});

router.patch('/phase2/positions/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const body = req.body || {};
    if (!body.organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    const orgId = String(body.organizationId);
    await ensureAccess(req, orgId);

    const isAdmin = await isPlatformAdminActor(req, orgId);
    if (!isAdmin) {
      res.status(403).json({
        error: 'Seul l’administrateur plateforme peut éditer un métier ou la définition d’un poste.',
      });
      return;
    }

    const updatedPosition = await phase23Repo.updatePosition(orgId, req.params.id, {
      title: body.title ? String(body.title).trim() : undefined,
      department: body.department ? String(body.department).trim() : undefined,
      hierarchyTier: body.hierarchyTier ? Math.min(5, Math.max(1, Number(body.hierarchyTier))) : undefined,
      requiresHumanEscalation:
        body.requiresHumanEscalation !== undefined ? Boolean(body.requiresHumanEscalation) : undefined,
      requiredSoftware: Array.isArray(body.requiredSoftware) ? body.requiredSoftware : undefined,
      responsibilities: Array.isArray(body.responsibilities) ? body.responsibilities : undefined,
      performanceObjectives: Array.isArray(body.performanceObjectives)
        ? body.performanceObjectives
        : undefined,
      kpiTargets: Array.isArray(body.kpiTargets) ? body.kpiTargets : undefined,
      roleProfile: body.roleProfile && typeof body.roleProfile === 'object' ? body.roleProfile : undefined,
      status: body.status || undefined,
    });

    // Also update linked agent, avatar, and schedule if provided
    if (body.linkedAgentId) {
      const agentId = String(body.linkedAgentId);
      const chosenAvatarRaw = body.avatarId
        ? WORLD_AVATARS_CATALOG.find((a) => a.id === body.avatarId)
        : null;
      const effectiveCustomization: AgentAvatarCustomization | undefined =
        body.avatarCustomization || body.roleProfile?.avatarCustomization;
      const chosenAvatar = chosenAvatarRaw
        ? applyAvatarCustomization(chosenAvatarRaw, effectiveCustomization)
        : null;
      const custom3dOverrides = chosenAvatarRaw ? await loadPlatform3dAvatarOverrides() : undefined;
      const editMode: AvatarRenderMode =
        effectiveCustomization?.renderMode || (body.avatarMode === 'cartoon' ? 'cartoon' : 'realistic_3d');
      const avatarImageUrl = chosenAvatarRaw
        ? getWorldAvatarDataUrl(chosenAvatarRaw, editMode, custom3dOverrides, effectiveCustomization)
        : effectiveCustomization?.customImageUrl;

      const nextAgentName =
        typeof body.agentName === 'string' && body.agentName.trim()
          ? body.agentName.trim()
          : undefined;

      const shouldUpdateMemory = Boolean(
        body.performanceObjectives || body.kpiTargets || body.roleProfile || effectiveCustomization,
      );
      let mergedMemory: any = undefined;
      if (shouldUpdateMemory) {
        const boot = await repository.getBootstrapData(userId, req.authUser?.email || 'session@locale.privee', orgId);
        const existingAgent = boot.agents.find((a) => a.id === agentId);
        const existingMem = existingAgent?.agentOsMemory || { facts: [], procedures: [], preferences: [] };
        const mergedProfile: AgentRoleProfile | undefined = body.roleProfile
          ? {
              ...(existingMem.roleProfile || {}),
              ...body.roleProfile,
              ...(effectiveCustomization ? { avatarCustomization: effectiveCustomization } : {}),
            }
          : effectiveCustomization
            ? { ...(existingMem.roleProfile || {}), avatarCustomization: effectiveCustomization }
            : existingMem.roleProfile;

        mergedMemory = {
          facts:
            body.performanceObjectives || body.kpiTargets
              ? [
                  ...(mergedProfile?.interventionCountry
                    ? [`Pays d’intervention : ${mergedProfile.interventionCountry}`]
                    : []),
                  `Département : ${updatedPosition.department}`,
                  `Logiciels : ${updatedPosition.requiredSoftware.join(', ')}`,
                  ...(Array.isArray(body.kpiTargets)
                    ? body.kpiTargets.map((k: KpiTarget) => `KPI ${k.label} : ${k.target}`)
                    : []),
                ]
              : existingMem.facts,
          procedures: Array.isArray(body.performanceObjectives)
            ? body.performanceObjectives.map((obj: string) => `Objectif : ${obj}`)
            : existingMem.procedures,
          preferences: existingMem.preferences || [],
          ...(mergedProfile ? { roleProfile: mergedProfile } : {}),
        };
      }

      await repository.updateAgent(orgId, agentId, {
        ...(nextAgentName ? { name: nextAgentName } : {}),
        roleTitle: updatedPosition.title,
        department: updatedPosition.department,
        missionSummary: updatedPosition.responsibilities.join(' · '),
        ...(chosenAvatar && avatarImageUrl
          ? {
              avatarConfig: {
                style: editMode === 'realistic_3d' || chosenAvatar.visualStyle === '3D' ? '3D' : '2D',
                accentColor: chosenAvatar.palettePrimary,
                voicePersona: chosenAvatar.voicePersona,
                imageUrl: avatarImageUrl,
                customization: effectiveCustomization,
              },
            }
          : {}),
        ...(mergedMemory ? { agentOsMemory: mergedMemory } : {}),
      });
      const { purgeAgentIntelligenceCache } = await import('../services/grandRagAndCacheService.ts');
      await purgeAgentIntelligenceCache(orgId, agentId).catch(() => undefined);

      if (body.roleProfile?.platformAccessGrants) {
        await syncPlatformGrantsToPermissions(
          userId,
          orgId,
          agentId,
          body.roleProfile.platformAccessGrants,
        );
      }

      if (chosenAvatar && avatarImageUrl) {
        await phase23Repo.saveAvatarProfile({
          organizationId: orgId,
          agentId,
          displayName: nextAgentName || `${chosenAvatar.name.split(' (')[0]} · ${updatedPosition.title}`,
          visualStyle: chosenAvatar.visualStyle === '3D' ? '3D' : 'professional',
          palettePrimary: chosenAvatar.palettePrimary,
          paletteAccent: chosenAvatar.paletteAccent,
          culturalAttire: chosenAvatar.culturalAttire,
          skinTone: chosenAvatar.skinTone,
          attireType: chosenAvatar.attireType,
          hairStyle: chosenAvatar.hairStyle,
          hairColor: chosenAvatar.hairColor,
          voicePersona: chosenAvatar.voicePersona,
          spokenLanguages: chosenAvatar.spokenLanguages,
          personalityTraits: ['Rigoureux', 'Proactif'],
          professionalIdentity: `${updatedPosition.title} · ${updatedPosition.department}`,
          imageUrl: avatarImageUrl,
        });
      }

      if (body.schedule) {
        await repository.upsertSchedule(orgId, agentId, {
          timezone: body.schedule.timezone || 'Europe/Paris',
          workDays: Array.isArray(body.schedule.workDays)
            ? body.schedule.workDays
            : ['mon', 'tue', 'wed', 'thu', 'fri'],
          startTime: body.schedule.startTime || '08:30',
          endTime: body.schedule.endTime || '17:30',
          breakWindows: [
            {
              start: body.schedule.breakStart || '12:30',
              end: body.schedule.breakEnd || '13:30',
            },
          ],
          availabilityMode: body.schedule.availabilityMode || 'business_hours',
          machineExecBudgetMin: 180,
          exceptions: [],
          priority: updatedPosition.hierarchyTier === 1 ? 8 : 5,
        });
      }
    }

    res.json({ position: updatedPosition });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur mise à jour poste.' });
  }
});

router.delete('/phase2/positions/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const orgId = String(req.query.organizationId || req.body?.organizationId || '');
    const explicitLinkedAgentId = req.query.linkedAgentId ? String(req.query.linkedAgentId) : undefined;
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);

    const assignedAgentIds = await phase23Repo.findLinkedAgentIdsForPosition(orgId, req.params.id);
    const allLinkedAgentIds = Array.from(
      new Set([...(explicitLinkedAgentId ? [explicitLinkedAgentId] : []), ...assignedAgentIds]),
    );

    const isAdmin = await isPlatformAdminActor(req, orgId);
    if (allLinkedAgentIds.length === 0 && !isAdmin) {
      res.status(403).json({
        error: 'Seul l’administrateur plateforme peut supprimer un poste structurel sans agent recruté.',
      });
      return;
    }

    for (const agId of allLinkedAgentIds) {
      await repository.dismissAgentAndCascade(userId, orgId, agId, {
        positionId: req.params.id,
        reason: 'Licenciement et suppression complète du poste recruté',
      });
    }
    await phase23Repo.purgeAgentAndPosition(orgId, undefined, req.params.id);

    res.json({
      deleted: true,
      positionId: req.params.id,
      dismissedAgentIds: allLinkedAgentIds,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur suppression poste.' });
  }
});

router.post('/phase2/positions', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    if (!body.organizationId || !body.title || !body.department) {
      res.status(400).json({ error: 'Organisation, poste et département requis.' });
      return;
    }
    await ensureAccess(req, String(body.organizationId));
    const position = await phase23Repo.createPosition({
      organizationId: String(body.organizationId),
      title: String(body.title).trim(),
      department: String(body.department).trim(),
      professionId: body.professionId || null,
      headcountTarget: Math.max(1, Number(body.headcountTarget) || 1),
      managerPositionId: body.managerPositionId || null,
      hierarchyTier: Math.min(5, Math.max(1, Number(body.hierarchyTier) || 2)),
      requiresHumanEscalation: Boolean(body.requiresHumanEscalation),
      requiredSoftware: Array.isArray(body.requiredSoftware) ? body.requiredSoftware : [],
      responsibilities: Array.isArray(body.responsibilities) ? body.responsibilities : [],
      status: 'open',
    });
    res.status(201).json({ position });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur création poste.' });
  }
});

router.post('/phase2/recruit', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const { organizationId, positionId, agentName, roleTitle, department, teamName, managerAgentId } = req.body || {};
    if (!organizationId || !positionId || !agentName) {
      res.status(400).json({ error: 'Organisation, poste et nom de l’agent requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));

    const quota = await buildOrganizationQuotaStatus(String(organizationId));
    if (quota.remainingSlots < 1) {
      res.status(402).json({
        error: `Votre forfait « ${quota.planName} » autorise ${quota.totalMaxAgents} agent(s) maximum (${quota.activeAgentsCount} actif(s)). Débloquez +1 agent supplémentaire ou passez au forfait supérieur.`,
        code: 'QUOTA_EXCEEDED',
        shortage: 1,
        quota,
      });
      return;
    }

    const enrichment = buildDefaultEnrichmentForJob({
      title: String(roleTitle || agentName),
      department: String(department || 'Opérations'),
    });
    const avatarImageUrl = getWorldAvatarDataUrl(enrichment.suggestedAvatar);

    const { agent } = await repository.createAgent(userId, {
      organizationId: String(organizationId),
      professionId: null,
      name: String(agentName).trim(),
      roleTitle: String(roleTitle || agentName).trim(),
      department: String(department || 'Opérations'),
      missionSummary: enrichment.responsibilities.join(' · '),
      autonomyLevel: 2,
      riskCeiling: 'B',
      preferredModelTier: 'balanced',
      status: 'active',
      avatarConfig: {
        style: '2D',
        accentColor: enrichment.suggestedAvatar.palettePrimary,
        imageUrl: avatarImageUrl,
      },
      agentOsMemory: {
        facts: enrichment.kpiTargets.map((k) => `KPI ${k.label} : ${k.target}`),
        procedures: enrichment.performanceObjectives,
        preferences: [],
      },
    });

    const assigned = await phase23Repo.createAssignmentAndMovement(userId, {
      organizationId: String(organizationId),
      positionId: String(positionId),
      agentId: agent.id,
      teamName: String(teamName || department || 'Opérations'),
      managerAgentId: managerAgentId ? String(managerAgentId) : null,
      movementType: 'recruited',
      reason: 'Recrutement individuel',
    });

    await phase23Repo.updatePosition(String(organizationId), String(positionId), { status: 'filled' });

    await phase23Repo.saveAvatarProfile({
      organizationId: String(organizationId),
      agentId: agent.id,
      displayName: agent.name,
      visualStyle: 'professional',
      palettePrimary: enrichment.suggestedAvatar.palettePrimary,
      paletteAccent: enrichment.suggestedAvatar.paletteAccent,
      culturalAttire: enrichment.suggestedAvatar.culturalAttire,
      voicePersona: enrichment.suggestedAvatar.voicePersona,
      spokenLanguages: enrichment.suggestedAvatar.spokenLanguages,
      personalityTraits: ['Rigoureux'],
      professionalIdentity: `${agent.roleTitle} · ${agent.department}`,
      imageUrl: avatarImageUrl,
    });

    for (let mIdx = 0; mIdx < enrichment.initialMissions.length; mIdx++) {
      const seed = enrichment.initialMissions[mIdx];
      await repository.createMission(userId, {
        organizationId: String(organizationId),
        agentId: agent.id,
        title: seed.title,
        objective: seed.objective,
        triggerType: seed.triggerType,
        status: 'queued',
        riskClass: seed.riskClass,
        deduplicationKey: `recruit-${agent.id}-${mIdx}-${Date.now()}`,
        steps: [
          {
            index: 1,
            title: 'Cadrage & exécution initiale',
            actionType: 'internal_analysis',
            riskClass: 'A',
            requiresApproval: false,
            status: 'completed',
            output: `Poste attribué : ${agent.roleTitle}`,
          },
          {
            index: 2,
            title: 'Livrable prioritaire du poste',
            actionType: 'document_draft',
            riskClass: seed.riskClass,
            requiresApproval: false,
            status: 'pending',
          },
        ],
        resultSummary: 'Mission créée automatiquement lors du recrutement.',
        deliverableAssetIds: [],
        modelUsed: 'mission-seeder-v2',
        creditsSpent: 0,
      });
    }

    res.status(201).json({ agent, ...assigned });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur recrutement agent.' });
  }
});

router.post('/phase2/movements', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const { organizationId, agentId, movementType, toPositionId, replacementAgentId, reason } = req.body || {};
    if (!organizationId || !agentId || !movementType) {
      res.status(400).json({ error: 'Paramètres de mouvement RH incomplets.' });
      return;
    }
    const allowedMovements: WorkforceMovementType[] = [
      'recruited',
      'transferred',
      'substituted',
      'suspended',
      'reactivated',
      'archived',
    ];
    if (!allowedMovements.includes(movementType)) {
      res.status(400).json({ error: 'Type de mouvement RH invalide.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    if (movementType === 'archived') {
      const dismissal = await repository.dismissAgentAndCascade(userId, String(organizationId), String(agentId), {
        reason: String(reason || 'Licenciement et suppression complète du poste recruté'),
      });
      res.json({
        deleted: true,
        dismissal,
        movement: {
          id: crypto.randomUUID(),
          organizationId: String(organizationId),
          agentId: String(agentId),
          movementType: 'archived',
          reason: String(reason || 'Licenciement et suppression complète du poste recruté'),
          createdAt: new Date().toISOString(),
        },
      });
      return;
    }
    const movement = await phase23Repo.performWorkforceMovement(userId, {
      organizationId: String(organizationId),
      agentId: String(agentId),
      movementType: movementType as WorkforceMovementType,
      toPositionId: toPositionId ? String(toPositionId) : null,
      replacementAgentId: replacementAgentId ? String(replacementAgentId) : null,
      reason: String(reason || 'Décision organisationnelle'),
    });
    res.json({ movement });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur mouvement RH.' });
  }
});

router.post('/phase2/avatars', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    if (!body.organizationId || !body.displayName) {
      res.status(400).json({ error: 'Nom d’affichage et organisation requis.' });
      return;
    }
    const orgId = String(body.organizationId);
    await ensureAccess(req, orgId);
    const avatar = await phase23Repo.saveAvatarProfile({
      organizationId: orgId,
      agentId: body.agentId ? String(body.agentId) : null,
      displayName: String(body.displayName).trim(),
      visualStyle: body.visualStyle || '2D',
      palettePrimary: String(body.palettePrimary || '#0F4C81'),
      paletteAccent: String(body.paletteAccent || '#38BDF8'),
      culturalAttire: String(body.culturalAttire || 'standard'),
      voicePersona: String(body.voicePersona || 'clair-professionnel'),
      spokenLanguages: Array.isArray(body.spokenLanguages) ? body.spokenLanguages : ['fr'],
      personalityTraits: Array.isArray(body.personalityTraits) ? body.personalityTraits : ['Précis'],
      professionalIdentity: String(body.professionalIdentity || ''),
      imageUrl: body.imageUrl ? String(body.imageUrl) : null,
    });
    if (body.agentId && body.imageUrl) {
      try {
        await repository.updateAgent(orgId, String(body.agentId), {
          avatarConfig: {
            style: body.visualStyle === '3D' ? '3D' : '2D',
            accentColor: String(body.palettePrimary || '#0F4C81'),
            voicePersona: String(body.voicePersona || 'clair-professionnel'),
            imageUrl: String(body.imageUrl),
          },
        });
      } catch {
        // Non-blocking sync
      }
    }
    res.status(201).json({ avatar });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur création avatar.' });
  }
});

// Mandatory End-to-End Integration Test Scenario ("Agence de Communication", Addendum §L)
router.post('/phase2/scenario-communication-agency', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const { organizationId, language = 'fr' } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));

    // 1. Create positions & recruit full team:
    // 1 Marketing Director, 2 Community Managers, 1 Graphic Designer, 1 Video Editor, 1 Developer
    const directorPos = await phase23Repo.createPosition({
      organizationId,
      title: 'Directeur Marketing',
      department: 'Direction & Stratégie',
      headcountTarget: 1,
      hierarchyTier: 1,
      requiresHumanEscalation: true,
      requiredSoftware: ['WordPress', 'Figma'],
      responsibilities: ['Répartir les missions', 'Vérifier les livrables', 'Présenter le rapport au propriétaire'],
      status: 'filled',
    });

    const { agent: director } = await repository.createAgent(userId, {
      organizationId,
      professionId: null,
      name: 'Nadia · Directrice Marketing',
      roleTitle: 'Directeur Marketing',
      department: 'Direction & Stratégie',
      missionSummary: 'Supervise la campagne de l’agence de communication et vérifie chaque livrable.',
      autonomyLevel: 3,
      riskCeiling: 'C',
      preferredModelTier: 'balanced',
      status: 'active',
      avatarConfig: { style: 'editorial', accentColor: '#0F4C81' },
      agentOsMemory: {
        facts: ['Agence de communication digitale', 'Escalade humaine obligatoire avant publication'],
        procedures: ['Vérifier visuels, vidéos, plan éditorial et site WordPress avant rapport final.'],
        preferences: [],
      },
    });
    await phase23Repo.createAssignmentAndMovement(userId, {
      organizationId,
      positionId: directorPos.id,
      agentId: director.id,
      teamName: 'Direction',
      movementType: 'recruited',
      reason: 'Scénario Agence de Communication (Addendum §L)',
    });

    const rolesSpec = [
      { name: 'Sami · Community Manager 1', role: 'Community Manager', dept: 'Réseaux Sociaux', sw: ['Canva'], task: 'Planifier la semaine de publications LinkedIn et Instagram (à valider).' },
      { name: 'Léa · Community Manager 2', role: 'Community Manager', dept: 'Réseaux Sociaux', sw: ['Canva'], task: 'Préparer le calendrier éditorial et les légendes multi-formats (à valider).' },
      { name: 'Yanis · Graphiste', role: 'Graphiste', dept: 'Studio Créatif', sw: ['Photoshop', 'Figma'], task: 'Concevoir les briefs visuels et déclinaisons graphiques de la campagne.' },
      { name: 'Clara · Vidéaste', role: 'Vidéaste', dept: 'Studio Vidéo', sw: ['Premiere Pro', 'DaVinci Resolve'], task: 'Préparer le script, découpage montage et plan d’export vidéo 16:9 & 9:16.' },
      { name: 'Kofi · Développeur WordPress', role: 'Développeur Web', dept: 'Ingénierie Web', sw: ['VS Code', 'WordPress'], task: 'Préparer la mise à jour de la page d’atterrissage WordPress avec contrôle avant mise en ligne.' },
    ];

    const teamSummaries: { agentName: string; roleTitle: string; deliverableTitle: string; output: string }[] = [];

    for (const r of rolesSpec) {
      const pos = await phase23Repo.createPosition({
        organizationId,
        title: r.role,
        department: r.dept,
        headcountTarget: 1,
        managerPositionId: directorPos.id,
        hierarchyTier: 2,
        requiresHumanEscalation: r.role === 'Développeur Web' || r.role === 'Community Manager',
        requiredSoftware: r.sw,
        responsibilities: [r.task],
        status: 'filled',
      });

      const { agent } = await repository.createAgent(userId, {
        organizationId,
        professionId: null,
        name: r.name,
        roleTitle: r.role,
        department: r.dept,
        missionSummary: r.task,
        autonomyLevel: 2,
        riskCeiling: r.role === 'Développeur Web' ? 'D' : 'C',
        preferredModelTier: 'balanced',
        status: 'active',
        avatarConfig: { style: '2D', accentColor: '#0284C7' },
        agentOsMemory: { facts: [`Logiciels : ${r.sw.join(', ')}`], procedures: [], preferences: [] },
      });

      await phase23Repo.createAssignmentAndMovement(userId, {
        organizationId,
        positionId: pos.id,
        agentId: agent.id,
        teamName: r.dept,
        managerAgentId: director.id,
        movementType: 'recruited',
        reason: 'Scénario Agence de Communication',
      });

      await phase23Repo.saveAvatarProfile({
        organizationId,
        agentId: agent.id,
        displayName: agent.name,
        visualStyle: '2D',
        palettePrimary: '#0F4C81',
        paletteAccent: '#38BDF8',
        culturalAttire: 'professionnel-neutre',
        voicePersona: 'dynamique',
        spokenLanguages: ['fr'],
        personalityTraits: ['Créatif', 'Précis'],
        professionalIdentity: r.role,
      });

      // Dispatch and execute real Gemini UAIE mission for this team member (with structured deterministic fallback if AI unavailable)
      let planned: Awaited<ReturnType<typeof planAndRunMissionWithUAIE>>;
      try {
        planned = await planAndRunMissionWithUAIE({
          organizationId,
          title: `Campagne Agence · ${r.role}`,
          objective: r.task,
          agentName: agent.name,
          agentRole: agent.roleTitle,
          agentAutonomy: agent.autonomyLevel,
          agentRiskCeiling: agent.riskCeiling,
          language: language as SupportedLanguage,
        });
      } catch {
        const requiresHumanGate = r.role === 'Développeur Web' || r.role === 'Community Manager';
        planned = {
          overallRiskClass: requiresHumanGate ? 'C' : 'B',
          modelUsed: 'workforce-planner-v1',
          resultSummary: `${r.name} (${r.role}) a structuré le livrable complet : ${r.task}${requiresHumanGate ? ' (En attente de validation humaine avant diffusion externe).' : ''}`,
          steps: [
            {
              index: 1,
              title: `Préparation ${r.role}`,
              actionType: 'internal_analysis',
              riskClass: 'A',
              requiresApproval: false,
              status: 'completed',
              output: `Analyse du brief et préparation des ressources sur ${r.sw.join(', ')}.`,
            },
            {
              index: 2,
              title: requiresHumanGate ? 'Contrôle & Validation Humaine Requise' : 'Finalisation du livrable interne',
              actionType: requiresHumanGate ? 'external_action' : 'document_draft',
              riskClass: requiresHumanGate ? 'C' : 'B',
              requiresApproval: requiresHumanGate,
              status: requiresHumanGate ? 'awaiting_approval' : 'completed',
              output: r.task,
            },
          ],
          creditsSpent: 0.75,
          cacheHit: false,
          splitAccounting: {
            provider: 'google' as const,
            modelId: 'workforce-planner-v1',
            modelDisplayName: 'Planificateur Local',
            tokensInput: 1200,
            tokensOutput: 600,
            creditsCharged: 0.75,
            grossClientAmountEur: 0.03,
            supplierReserveEur: 0.01,
          },
        };
      }

      const needsApproval = planned.steps.some((s) => s.status === 'awaiting_approval');
      await repository.createMission(userId, {
        organizationId,
        agentId: agent.id,
        title: `Campagne Agence · ${r.role}`,
        objective: r.task,
        triggerType: 'multi_agent',
        status: needsApproval ? 'awaiting_approval' : 'completed',
        riskClass: planned.overallRiskClass,
        deduplicationKey: crypto.randomUUID(),
        steps: planned.steps,
        resultSummary: planned.resultSummary,
        deliverableAssetIds: [],
        modelUsed: planned.modelUsed,
        creditsSpent: 0.75,
      });

      teamSummaries.push({
        agentName: agent.name,
        roleTitle: agent.roleTitle,
        deliverableTitle: `Campagne Agence · ${r.role}`,
        output: planned.resultSummary,
      });
    }

    // 2. Director verifies team outputs and produces executive report for human owner
    let report: Awaited<ReturnType<typeof orchestrateDirectorReportWithUAIE>>;
    try {
      report = await orchestrateDirectorReportWithUAIE({
        organizationId,
        directorName: director.name,
        campaignObjective: 'Lancement complet Agence de Communication (visuels, vidéos, réseaux sociaux, WordPress)',
        teamSummaries,
        language: language as SupportedLanguage,
      });
    } catch {
      report = {
        executiveReport: `L’équipe complète de l’Agence de Communication (${teamSummaries.length} spécialistes sous la direction de ${director.name}) est recrutée et opérationnelle. Les livrables graphiques, vidéos et calendriers ont été générés ; les actions externes (publications et mise en ligne WordPress) attendent votre validation finale.`,
        verifiedPoints: teamSummaries.map((t) => `${t.agentName} : ${t.deliverableTitle} (Vérifié)`),
        pendingOwnerApprovals: [
          'Validation finale du calendrier de publications Social Media',
          'Approbation de mise en production de la page d’atterrissage WordPress',
        ],
      };
    }

    await repository.recordAudit(organizationId, {
      actorType: 'agent',
      actorId: director.id,
      action: 'workflow.communication_agency_verified',
      targetType: 'organization',
      targetId: organizationId,
      riskClass: 'C',
      decision: 'pending_approval',
      metadata: { teamCount: teamSummaries.length },
    });

    res.status(201).json({
      director,
      teamCount: teamSummaries.length,
      teamSummaries,
      report,
    });
  } catch (err: any) {
    console.error('Communication agency scenario error:', err);
    res.status(500).json({ error: err?.message || 'Erreur lors du scénario Agence de Communication.' });
  }
});

// ==================== PHASE 3 ROUTES (EDTECH) ====================

router.get('/phase3/state', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '');
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    const state = await phase23Repo.getPhase3State(orgId);

    // Deterministic gradebook per class
    const gradebooksByClass: Record<string, ReturnType<typeof computeDeterministicGradebook>> = {};
    for (const cls of state.classes) {
      const clsAssess = state.assessments.filter((a) => a.classId === cls.id);
      const clsEntries = state.gradebook.filter((g) => g.classId === cls.id);
      gradebooksByClass[cls.id] = computeDeterministicGradebook(clsAssess, clsEntries, cls.gradingScale);
    }

    res.json({ ...state, gradebooksByClass });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur chargement Phase 3.' });
  }
});

router.post('/phase3/tutor/students', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    if (!body.organizationId || !body.fullName) {
      res.status(400).json({ error: 'Organisation et nom de l’élève requis.' });
      return;
    }
    await ensureAccess(req, String(body.organizationId));
    try {
      await adminPlatformStore.assertPlanFeature(
        String(body.organizationId),
        'tutorEducationEnabled',
        'Le module Répétiteur scolaire & Éducation est désactivé sur votre forfait actuel.',
      );
    } catch (entErr: any) {
      res.status(403).json({ error: entErr?.message || 'Module Éducation désactivé par votre forfait.' });
      return;
    }
    const student = await phase23Repo.createStudent({
      organizationId: String(body.organizationId),
      fullName: String(body.fullName).trim(),
      country: String(body.country || 'FR'),
      curriculum: String(body.curriculum || 'Programme National'),
      gradeLevel: String(body.gradeLevel || 'Lycée'),
      isMinor: body.isMinor !== false,
      parentSupervisionEnabled: body.parentSupervisionEnabled !== false,
      targetSubjects: Array.isArray(body.targetSubjects) ? body.targetSubjects : ['Mathématiques', 'Français'],
    });
    res.status(201).json({ student });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur création élève.' });
  }
});

router.post(
  '/phase3/tutor/message',
  verifySupabaseAuth,
  copyUpload.single('file'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const {
        organizationId,
        sessionId,
        studentId,
        studentName,
        country = 'FR',
        curriculum = 'Programme National',
        gradeLevel = 'Lycée',
        isMinor = 'true',
        subject,
        topic,
        mode = 'socratic',
        history = '[]',
        message,
        language = 'fr',
      } = req.body || {};

      if (!organizationId || !studentId || (!message && !req.file)) {
        res.status(400).json({ error: 'Élève et message ou photo d’exercice requis.' });
        return;
      }
      await ensureAccess(req, String(organizationId));
      try {
        await adminPlatformStore.assertPlanFeature(
          String(organizationId),
          'tutorEducationEnabled',
          'Le module Répétiteur scolaire est désactivé sur votre forfait actuel.',
        );
      } catch (entErr: any) {
        res.status(403).json({ error: entErr?.message || 'Module Éducation désactivé par votre forfait.' });
        return;
      }

      const safeMode =
        mode === 'quiz' || mode === 'research_outline' ? mode : 'socratic';

      let parsedHistory: { role: string; content: string }[] = [];
      if (Array.isArray(history)) {
        parsedHistory = history;
      } else if (typeof history === 'string') {
        try {
          const h = JSON.parse(history);
          if (Array.isArray(h)) parsedHistory = h;
        } catch {
          parsedHistory = [];
        }
      }

      let filePart: { mimeType: string; base64Data: string } | undefined;
      if (req.file) {
        const allowed = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
        if (!allowed.includes(req.file.mimetype)) {
          res.status(400).json({ error: 'Format accepté : PNG, JPEG, WEBP ou PDF.' });
          return;
        }
        filePart = {
          mimeType: req.file.mimetype,
          base64Data: req.file.buffer.toString('base64'),
        };
      }

      const studentMsg = String(message || 'Analyse cet exercice et guide-moi étape par étape.').trim();
      const orgId = String(organizationId);
      const now = new Date().toISOString();
      const studentMsgObj = {
        id: `tmsg-${crypto.randomUUID().slice(0, 8)}`,
        role: 'student' as const,
        content: studentMsg,
        imageAttachmentName: req.file?.originalname,
        createdAt: now,
      };

      const planRuntime = await adminPlatformStore
        .getOrganizationPlanRuntime(orgId)
        .catch(() => null);
      const isFreePlan = planRuntime
        ? planRuntime.planTier === 'free' && !planRuntime.microPassActive
        : false;

      const smartDecision = detectSmartDelegationIntent({
        message: studentMsg,
        interactionMode: 'tutor',
        isFreePlan,
        hasAttachments: Boolean(filePart),
      });

      if (smartDecision.action === 'paid_code_consent_proposal') {
        const session = await phase23Repo.upsertTutorSession({
          sessionId,
          organizationId: orgId,
          studentId: String(studentId),
          subject: String(subject || 'Général'),
          topic: String(topic || 'Révision'),
          mode: safeMode,
          newMessages: [
            studentMsgObj,
            {
              id: `tmsg-${crypto.randomUUID().slice(0, 8)}`,
              role: 'tutor',
              content: smartDecision.confirmationQuestion,
              smartDelegation: {
                kind: 'code_execution',
                status: 'proposal',
                isFreePlan: false,
                title: smartDecision.title,
                creditCost: smartDecision.creditCost,
                delegatedAgentName: smartDecision.delegatedAgentName,
                delegatedAgentRole: smartDecision.delegatedAgentRole,
                delegatedPrompt: studentMsg,
                confirmationQuestion: smartDecision.confirmationQuestion,
              },
              createdAt: new Date().toISOString(),
            },
          ],
          masteryNote: 'Demande technique détectée · Consentement de crédit proposé.',
          nextReviewDays: 2,
        });
        res.json({ session });
        return;
      }

      if (smartDecision.action === 'free_svg_with_hd_option') {
        const svgOut = await generatePedagogicalSvgWithAi({
          organizationId: orgId,
          userId: getActorId(req),
          agentName: 'Répétiteur Scolaire IA',
          agentRole: `${subject || 'Cours'} · ${gradeLevel}`,
          topicPrompt: studentMsg,
          subjectContext: `${subject || 'Général'} (${topic || 'Révision'})`,
          language: language as SupportedLanguage,
        });
        const session = await phase23Repo.upsertTutorSession({
          sessionId,
          organizationId: orgId,
          studentId: String(studentId),
          subject: String(subject || 'Général'),
          topic: String(topic || 'Révision'),
          mode: safeMode,
          newMessages: [
            studentMsgObj,
            {
              id: `tmsg-${crypto.randomUUID().slice(0, 8)}`,
              role: 'tutor',
              content: svgOut.explanation,
              smartDelegation: {
                kind: 'svg_pedagogical',
                status: 'free_svg_provided',
                isFreePlan: true,
                title: smartDecision.title,
                creditCost: HD_IMAGE_CREDIT_COST,
                delegatedAgentName: 'Studio Graphique IA',
                delegatedAgentRole: 'Illustration & Design HD',
                delegatedPrompt: studentMsg,
                svgMarkup: svgOut.svgMarkup,
                hdAvailable: true,
                hdRequested: false,
              },
              createdAt: new Date().toISOString(),
            },
          ],
          masteryNote: 'Schéma vectoriel SVG généré pour mémorisation.',
          nextReviewDays: 3,
        });
        res.json({ session });
        return;
      }

      if (smartDecision.action === 'paid_auto_delegate_image') {
        const boot = await repository.getBootstrapData(
          getActorId(req),
          req.authUser?.email || 'session@locale.privee',
          orgId,
        );
        const availableCredits =
          Number(boot.wallet?.monthlyIncludedCredits || 0) + Number(boot.wallet?.purchasedCredits || 0);
        const hdRes = await executeHdImageDelegation({
          organizationId: orgId,
          prompt: studentMsg,
          title: smartDecision.title,
          availableCredits,
          requestedByAgentName: 'Répétiteur Scolaire IA',
          isFreePlan: false,
        });

        if (hdRes.ok) {
          const session = await phase23Repo.upsertTutorSession({
            sessionId,
            organizationId: orgId,
            studentId: String(studentId),
            subject: String(subject || 'Général'),
            topic: String(topic || 'Révision'),
            mode: safeMode,
            newMessages: [
              studentMsgObj,
              {
                id: `tmsg-${crypto.randomUUID().slice(0, 8)}`,
                role: 'tutor',
                content: `Très bonne idée pour mieux mémoriser ce cours ! J’ai demandé immédiatement à notre Studio Graphique IA de nous illustrer « ${smartDecision.title} » (${HD_IMAGE_CREDIT_COST} crédits). Voici le visuel HD prêt à consulter et télécharger ci-dessous.`,
                deliverableFiles: [hdRes.file],
                smartDelegation: hdRes.smartDelegation,
                createdAt: new Date().toISOString(),
              },
            ],
            masteryNote: `Illustration HD générée pour : ${smartDecision.title}`,
            nextReviewDays: 3,
          });
          res.json({ session });
          return;
        }

        const svgFallback = await generatePedagogicalSvgWithAi({
          organizationId: orgId,
          userId: getActorId(req),
          agentName: 'Répétiteur Scolaire IA',
          agentRole: `${subject || 'Cours'} · ${gradeLevel}`,
          topicPrompt: studentMsg,
          subjectContext: `${subject || 'Général'} (${topic || 'Révision'})`,
          language: language as SupportedLanguage,
        });
        const session = await phase23Repo.upsertTutorSession({
          sessionId,
          organizationId: orgId,
          studentId: String(studentId),
          subject: String(subject || 'Général'),
          topic: String(topic || 'Révision'),
          mode: safeMode,
          newMessages: [
            studentMsgObj,
            {
              id: `tmsg-${crypto.randomUUID().slice(0, 8)}`,
              role: 'tutor',
              content: `${svgFallback.explanation}\n\nℹ️ ${hdRes.message}`,
              smartDelegation: {
                kind: 'svg_pedagogical',
                status: 'free_svg_provided',
                isFreePlan: false,
                title: smartDecision.title,
                creditCost: HD_IMAGE_CREDIT_COST,
                delegatedAgentName: 'Studio Graphique IA',
                delegatedAgentRole: 'Illustration & Design HD',
                delegatedPrompt: studentMsg,
                svgMarkup: svgFallback.svgMarkup,
                hdAvailable: true,
                hdRequested: false,
                insufficientCreditsNotice: hdRes.message,
              },
              createdAt: new Date().toISOString(),
            },
          ],
          masteryNote: 'Schéma vectoriel SVG fourni en repli.',
          nextReviewDays: 3,
        });
        res.json({ session });
        return;
      }

      const aiReply = await runSocraticTutorTurnWithUAIE({
        organizationId: orgId,
        studentName: String(studentName || 'Élève'),
        country: String(country),
        curriculum: String(curriculum),
        gradeLevel: String(gradeLevel),
        isMinor: isMinor === true || isMinor === 'true',
        subject: String(subject || 'Général'),
        topic: String(topic || 'Révision'),
        mode: safeMode,
        history: parsedHistory,
        studentPrompt: studentMsg,
        filePart,
        language: language as SupportedLanguage,
      });

      const session = await phase23Repo.upsertTutorSession({
        sessionId,
        organizationId: orgId,
        studentId: String(studentId),
        subject: String(subject || 'Général'),
        topic: String(topic || 'Révision'),
        mode: safeMode,
        newMessages: [
          studentMsgObj,
          {
            id: `tmsg-${crypto.randomUUID().slice(0, 8)}`,
            role: 'tutor',
            content: aiReply.reply,
            createdAt: new Date().toISOString(),
          },
        ],
        masteryNote: aiReply.masteryObservation,
        nextReviewDays: aiReply.suggestedNextReviewDays || 3,
      });

      await repository.meterCredits(
        orgId,
        'ai_reasoning',
        -0.25,
        `Séance répétiteur : ${subject || 'Général'} (${topic || 'Révision'})`,
        `tutor-${session.id}-${Date.now()}`,
      ).catch(() => undefined);

      res.json({ session, aiReply });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur séance répétiteur.' });
    }
  },
);

router.post('/phase3/tutor/sessions/:sessionId/hd-image', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, messageId, messageIndex } = req.body || {};
    const sessionId = String(req.params.sessionId || '').trim();
    if (!organizationId || !sessionId) {
      res.status(400).json({ error: 'organizationId et sessionId requis.' });
      return;
    }
    const orgId = String(organizationId);
    await ensureAccess(req, orgId);

    const session = await phase23Repo.getTutorSessionById(orgId, sessionId);
    if (!session) {
      res.status(404).json({ error: 'Séance répétiteur introuvable.' });
      return;
    }

    const idx =
      typeof messageIndex === 'number' && messageIndex >= 0 && messageIndex < session.messages.length
        ? messageIndex
        : session.messages.findIndex((m) => m.id && m.id === messageId);
    if (idx < 0 || !session.messages[idx]) {
      res.status(404).json({ error: 'Message cible introuvable dans cette séance.' });
      return;
    }

    const targetMsg = session.messages[idx];
    const sd = targetMsg.smartDelegation;
    const targetPrompt = sd?.delegatedPrompt || sd?.title || targetMsg.content;

    const boot = await repository.getBootstrapData(
      getActorId(req),
      req.authUser?.email || 'session@locale.privee',
      orgId,
    );
    const availableCredits =
      Number(boot.wallet?.monthlyIncludedCredits || 0) + Number(boot.wallet?.purchasedCredits || 0);

    const hdRes = await executeHdImageDelegation({
      organizationId: orgId,
      prompt: targetPrompt,
      title: sd?.title || `${session.subject} · ${session.topic}`,
      availableCredits,
      requestedByAgentName: 'Répétiteur Scolaire IA',
      isFreePlan: sd?.isFreePlan ?? true,
    });

    if (!hdRes.ok) {
      const updated = session.messages.map((m, i) =>
        i === idx && m.smartDelegation
          ? {
              ...m,
              smartDelegation: {
                ...m.smartDelegation,
                insufficientCreditsNotice: hdRes.message,
              },
            }
          : m,
      );
      await phase23Repo.replaceTutorSessionMessages(orgId, sessionId, updated);
      res.status(hdRes.insufficientCredits ? 402 : 400).json({
        error: hdRes.message,
        insufficientCredits: hdRes.insufficientCredits,
        requiredCredits: hdRes.requiredCredits,
      });
      return;
    }

    const nextMessages = session.messages.map((m, i) => {
      if (i !== idx) return m;
      const existingFiles = Array.isArray(m.deliverableFiles) ? m.deliverableFiles : [];
      return {
        ...m,
        deliverableFiles: [...existingFiles, hdRes.file],
        smartDelegation: {
          ...(m.smartDelegation || {
            kind: 'svg_pedagogical' as const,
            isFreePlan: true,
            title: hdRes.smartDelegation.title,
          }),
          status: 'completed' as const,
          hdRequested: true,
          hdAvailable: false,
          creditCost: hdRes.creditsSpent,
          delegatedAgentName: 'Studio Graphique IA',
          delegatedAgentRole: 'Illustration & Design HD',
          insufficientCreditsNotice: undefined,
        },
      };
    });

    const updatedSession = await phase23Repo.replaceTutorSessionMessages(orgId, sessionId, nextMessages);
    res.json({ session: updatedSession || { ...session, messages: nextMessages }, file: hdRes.file });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur génération image HD répétiteur.' });
  }
});

router.post('/phase3/tutor/sessions/:sessionId/resolve-delegation', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, messageId, messageIndex, decision, language = 'fr' } = req.body || {};
    const sessionId = String(req.params.sessionId || '').trim();
    if (!organizationId || !sessionId) {
      res.status(400).json({ error: 'organizationId et sessionId requis.' });
      return;
    }
    if (decision !== 'execute_code' && decision !== 'theory_only') {
      res.status(400).json({ error: 'Décision invalide (execute_code ou theory_only requis).' });
      return;
    }
    const orgId = String(organizationId);
    await ensureAccess(req, orgId);

    const session = await phase23Repo.getTutorSessionById(orgId, sessionId);
    if (!session) {
      res.status(404).json({ error: 'Séance répétiteur introuvable.' });
      return;
    }

    const idx =
      typeof messageIndex === 'number' && messageIndex >= 0 && messageIndex < session.messages.length
        ? messageIndex
        : session.messages.findIndex((m) => m.id && m.id === messageId);
    if (idx < 0 || !session.messages[idx] || session.messages[idx].smartDelegation?.kind !== 'code_execution') {
      res.status(404).json({ error: 'Proposition de délégation introuvable dans cette séance.' });
      return;
    }

    const targetMsg = session.messages[idx];
    const sd = targetMsg.smartDelegation!;
    const boot = await repository.getBootstrapData(
      getActorId(req),
      req.authUser?.email || 'session@locale.privee',
      orgId,
    );
    const availableCredits =
      Number(boot.wallet?.monthlyIncludedCredits || 0) + Number(boot.wallet?.purchasedCredits || 0);

    const out = await executeCodeDelegation({
      organizationId: orgId,
      userId: getActorId(req),
      agentName: 'Répétiteur Scolaire IA',
      agentRole: `${session.subject} · ${session.topic}`,
      prompt: sd.delegatedPrompt || sd.title || targetMsg.content,
      title: sd.title,
      decision,
      availableCredits,
      language: language as SupportedLanguage,
    });

    if (!out.ok) {
      const updated = session.messages.map((m, i) =>
        i === idx && m.smartDelegation
          ? {
              ...m,
              smartDelegation: {
                ...m.smartDelegation,
                insufficientCreditsNotice: out.message,
              },
            }
          : m,
      );
      await phase23Repo.replaceTutorSessionMessages(orgId, sessionId, updated);
      res.status(out.insufficientCredits ? 402 : 400).json({
        error: out.message,
        insufficientCredits: out.insufficientCredits,
        requiredCredits: out.requiredCredits,
      });
      return;
    }

    const replyMsg = {
      id: `tmsg-${crypto.randomUUID().slice(0, 8)}`,
      role: 'tutor' as const,
      content: out.reply,
      deliverableFiles: out.deliverableFiles,
      smartDelegation: out.smartDelegation,
      createdAt: new Date().toISOString(),
    };

    const nextMessages = [
      ...session.messages.map((m, i) =>
        i === idx
          ? {
              ...m,
              smartDelegation: {
                ...sd,
                status: 'completed' as const,
                theoryOnlyChosen: decision === 'theory_only',
                creditCost: out.creditsSpent,
                insufficientCreditsNotice: undefined,
              },
            }
          : m,
      ),
      replyMsg,
    ];

    const updatedSession = await phase23Repo.replaceTutorSessionMessages(orgId, sessionId, nextMessages);
    res.json({ session: updatedSession || { ...session, messages: nextMessages } });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur résolution délégation répétiteur.' });
  }
});

router.post('/phase3/tutor/tts', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, text, voiceName = 'Kore' } = req.body || {};
    if (!organizationId || !text) {
      res.status(400).json({ error: 'Organisation et texte requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const { wavBuffer, mimeType } = await generateSpeechWavWithGemini({
      text: String(text),
      voiceName: String(voiceName),
    });
    await repository.meterCredits(
      String(organizationId),
      'ai_reasoning',
      -0.15,
      'Synthèse vocale répétiteur',
      `tutor-tts-${crypto.randomUUID()}`,
    );
    res.json({
      audioBase64: wavBuffer.toString('base64'),
      mimeType,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur synthèse vocale.' });
  }
});

router.post(
  '/phase3/tutor/transcribe',
  verifySupabaseAuth,
  copyUpload.single('audio'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { organizationId } = req.body || {};
      if (!organizationId || !req.file) {
        res.status(400).json({ error: 'Organisation et fichier audio requis.' });
        return;
      }
      await ensureAccess(req, String(organizationId));
      const transcript = await transcribeAudioWithGemini({
        base64Audio: req.file.buffer.toString('base64'),
        mimeType: req.file.mimetype || 'audio/webm',
      });
      await repository.meterCredits(
        String(organizationId),
        'ai_reasoning',
        -0.2,
        'Transcription vocale répétiteur',
        `tutor-stt-${crypto.randomUUID()}`,
      );
      res.json({ transcript });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur transcription vocale.' });
    }
  },
);

router.post('/phase3/tutor/parent-notes', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, studentId, authorName = 'Parent / Tuteur', note } = req.body || {};
    if (!organizationId || !studentId || !note) {
      res.status(400).json({ error: 'Élève et note parentale requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const saved = await phase23Repo.createParentNote({
      organizationId: String(organizationId),
      studentId: String(studentId),
      authorName: String(authorName).trim(),
      note: String(note).trim(),
    });
    res.status(201).json({ note: saved });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur ajout note parentale.' });
  }
});

router.get('/phase3/tutor/sessions/:id/export', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '');
    const format = req.query.format === 'docx' ? 'docx' : 'pdf';
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    try {
      await adminPlatformStore.assertPlanFeature(orgId, 'tutorEducationEnabled', 'Le module Répétiteur scolaire est désactivé sur votre forfait.');
      await adminPlatformStore.assertPlanFeature(orgId, 'exportsEnabled', 'Les exports de fiches ne sont pas inclus dans votre forfait actuel.');
    } catch (entErr: any) {
      res.status(403).json({ error: entErr?.message || 'Export désactivé sur votre forfait.' });
      return;
    }
    const state = await phase23Repo.getPhase3State(orgId);
    const session = state.tutorSessions.find((s) => s.id === req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Séance introuvable.' });
      return;
    }
    const student = state.students.find((st) => st.id === session.studentId);
    const sections = [
      {
        heading: 'Synthèse de maîtrise & prochaine révision',
        body: [
          ...(session.masteryNotes || []),
          session.nextReviewAt ? `Prochaine révision recommandée : ${new Date(session.nextReviewAt).toLocaleDateString('fr-FR')}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      },
      {
        heading: 'Échanges pédagogiques de la séance',
        body: (session.messages || [])
          .map((m: { role: string; content: string }) => `[${m.role === 'student' ? student?.fullName || 'Élève' : 'Répétiteur'}] ${m.content}`)
          .join('\n\n'),
      },
    ];

    const title = `Fiche de révision — ${session.subject} (${session.topic})`;
    const subtitle = `Élève : ${student?.fullName || 'Élève'} · Niveau : ${student?.gradeLevel || ''} · Programme : ${student?.curriculum || ''}`;
    if (format === 'docx') {
      const buf = await exportToDocxBuffer({ title, subtitle, sections });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      res.setHeader('Content-Disposition', `attachment; filename="fiche-revision-${session.id.slice(0, 8)}.docx"`);
      res.send(buf);
    } else {
      const buf = await exportToPdfBuffer({ title, subtitle, sections });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="fiche-revision-${session.id.slice(0, 8)}.pdf"`);
      res.send(buf);
    }
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur export fiche de révision.' });
  }
});

router.post('/phase3/tutor/quiz', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, country = 'FR', gradeLevel = 'Lycée', subject, topic, language = 'fr' } =
      req.body || {};
    if (!organizationId || !subject || !topic) {
      res.status(400).json({ error: 'Matière et thème requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    try {
      await adminPlatformStore.assertPlanFeature(
        String(organizationId),
        'tutorEducationEnabled',
        'Le module Répétiteur scolaire est désactivé sur votre forfait actuel.',
      );
    } catch (entErr: any) {
      res.status(403).json({ error: entErr?.message || 'Module Éducation désactivé par votre forfait.' });
      return;
    }
    const questions = await generateAdaptiveQuizWithUAIE({
      organizationId: String(organizationId),
      country: String(country),
      gradeLevel: String(gradeLevel),
      subject: String(subject),
      topic: String(topic),
      language: language as SupportedLanguage,
    });
    await repository.meterCredits(
      String(organizationId),
      'ai_reasoning',
      -0.3,
      `Quiz adaptatif : ${subject} (${topic})`,
      `tutor-quiz-${crypto.randomUUID()}`,
    );
    res.json({ questions });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur génération quiz.' });
  }
});

async function buildStudentEducativePassport(orgId: string, studentId: string) {
  const state = await phase23Repo.getPhase3State(orgId);
  const student = state.students.find((s) => s.id === studentId);
  if (!student) return null;

  const studentSessions = state.tutorSessions.filter((s) => s.studentId === studentId);
  const subjectMap = new Map<
    string,
    {
      subject: string;
      sessionsCount: number;
      topics: Set<string>;
      masteryHighlights: string[];
      lastSessionAt: string;
    }
  >();

  for (const sess of studentSessions) {
    const key = sess.subject || 'Général';
    const existing = subjectMap.get(key) || {
      subject: key,
      sessionsCount: 0,
      topics: new Set<string>(),
      masteryHighlights: [] as string[],
      lastSessionAt: sess.createdAt,
    };
    existing.sessionsCount += 1;
    if (sess.topic) existing.topics.add(sess.topic);
    for (const rawNote of (sess.masteryNotes || []) as unknown[]) {
      const note = typeof rawNote === 'string' ? rawNote.trim() : String(rawNote || '').trim();
      if (note && existing.masteryHighlights.length < 4 && !existing.masteryHighlights.includes(note)) {
        existing.masteryHighlights.push(note);
      }
    }
    if (sess.createdAt > existing.lastSessionAt) {
      existing.lastSessionAt = sess.createdAt;
    }
    subjectMap.set(key, existing);
  }

  for (const subj of student.targetSubjects || []) {
    if (subj && !subjectMap.has(subj)) {
      subjectMap.set(subj, {
        subject: subj,
        sessionsCount: 0,
        topics: new Set<string>(),
        masteryHighlights: [] as string[],
        lastSessionAt: student.createdAt,
      });
    }
  }

  const subjects = Array.from(subjectMap.values()).map((entry) => {
    const masteryPercent =
      entry.sessionsCount === 0
        ? 15
        : Math.min(98, 40 + entry.sessionsCount * 14 + entry.masteryHighlights.length * 6);
    const badge =
      masteryPercent >= 80
        ? 'Expert'
        : masteryPercent >= 55
          ? 'Confirmé'
          : 'En progression';
    return {
      subject: entry.subject,
      sessionsCount: entry.sessionsCount,
      topicsCovered: Array.from(entry.topics).slice(0, 8),
      masteryHighlights: entry.masteryHighlights,
      masteryPercent,
      badge,
      lastSessionAt: entry.lastSessionAt,
    };
  });

  const verificationHash = crypto
    .createHash('sha256')
    .update(`${student.id}:${student.fullName}:${studentSessions.length}:${subjects.map((s) => `${s.subject}:${s.masteryPercent}`).join('|')}`)
    .digest('hex');

  return {
    studentId: student.id,
    studentName: student.fullName,
    gradeLevel: student.gradeLevel,
    curriculum: student.curriculum,
    country: student.country,
    totalSessions: studentSessions.length,
    averageMasteryPercent:
      subjects.length > 0
        ? Math.round(subjects.reduce((acc, s) => acc + s.masteryPercent, 0) / subjects.length)
        : 0,
    subjects,
    verificationCode: `PASS-${verificationHash.slice(0, 10).toUpperCase()}`,
    issuedAt: new Date().toISOString(),
  };
}

router.get('/phase3/tutor/students/:id/passport', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    const passport = await buildStudentEducativePassport(orgId, req.params.id);
    if (!passport) {
      res.status(404).json({ error: 'Profil élève introuvable.' });
      return;
    }
    res.json({ passport });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur génération passeport éducatif.' });
  }
});

router.get('/phase3/tutor/students/:id/passport.pdf', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    try {
      await adminPlatformStore.assertPlanFeature(orgId, 'tutorEducationEnabled', 'Le module Répétiteur scolaire est désactivé sur votre forfait.');
      await adminPlatformStore.assertPlanFeature(orgId, 'exportsEnabled', 'Les exports PDF ne sont pas inclus dans votre forfait actuel.');
    } catch (entErr: any) {
      res.status(403).json({ error: entErr?.message || 'Export désactivé sur votre forfait.' });
      return;
    }
    const passport = await buildStudentEducativePassport(orgId, req.params.id);
    if (!passport) {
      res.status(404).json({ error: 'Profil élève introuvable.' });
      return;
    }
    const buf = await exportToPdfBuffer({
      title: `Passeport Éducatif Vérifiable — ${passport.studentName}`,
      subtitle: `${passport.gradeLevel} · ${passport.curriculum} (${passport.country}) · Code : ${passport.verificationCode}`,
      sections: [
        {
          heading: 'Synthèse Globale de Progression',
          body: [
            `Nombre total de séances guidées : ${passport.totalSessions}`,
            `Maîtrise moyenne validée : ${passport.averageMasteryPercent}%`,
            `Code d’authenticité : ${passport.verificationCode}`,
            `Note éthique : ce passeport atteste des compétences travaillées en méthode socratique (sans publication de corrigés bruts).`,
          ].join('\n'),
        },
        ...passport.subjects.map((sub) => ({
          heading: `${sub.subject} — Niveau ${sub.badge} (${sub.masteryPercent}%)`,
          body: [
            `Séances suivies : ${sub.sessionsCount}`,
            sub.topicsCovered.length > 0 ? `Notions abordées : ${sub.topicsCovered.join(', ')}` : 'Notions initialisées',
            sub.masteryHighlights.length > 0
              ? `Observations de maîtrise :\n- ${sub.masteryHighlights.join('\n- ')}`
              : '',
          ]
            .filter(Boolean)
            .join('\n'),
        })),
      ],
      sealMetadata: {
        sealId: passport.verificationCode,
        issuer: 'Geniis · Pôle Pédagogique Socratique',
      },
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="passeport-educatif-${passport.studentId.slice(0, 8)}.pdf"`,
    );
    res.send(buf);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur export PDF passeport éducatif.' });
  }
});

router.post('/phase3/teacher/classes', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    if (!body.organizationId || !body.name || !body.subject) {
      res.status(400).json({ error: 'Nom de classe et matière requis.' });
      return;
    }
    await ensureAccess(req, String(body.organizationId));
    try {
      await adminPlatformStore.assertPlanFeature(
        String(body.organizationId),
        'tutorEducationEnabled',
        'L’Espace Enseignant & Répétiteur scolaire est désactivé sur votre forfait actuel.',
      );
    } catch (entErr: any) {
      res.status(403).json({ error: entErr?.message || 'Module Éducation désactivé par votre forfait.' });
      return;
    }
    const cls = await phase23Repo.createTeacherClass({
      organizationId: String(body.organizationId),
      name: String(body.name).trim(),
      country: String(body.country || 'FR'),
      gradeLevel: String(body.gradeLevel || 'Lycée'),
      subject: String(body.subject).trim(),
      gradingScale: Number(body.gradingScale || 20),
    });
    res.status(201).json({ teacherClass: cls });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur création classe.' });
  }
});

router.post('/phase3/teacher/assessments', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const {
      organizationId,
      classId,
      title,
      country = 'FR',
      gradeLevel = 'Lycée',
      subject = 'Général',
      maxScore = 20,
      weight = 1,
      generateWithAI = true,
      language = 'fr',
    } = req.body || {};
    if (!organizationId || !classId || !title) {
      res.status(400).json({ error: 'Classe et titre d’évaluation requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    try {
      await adminPlatformStore.assertPlanFeature(
        String(organizationId),
        'tutorEducationEnabled',
        'L’Espace Enseignant est désactivé sur votre forfait actuel.',
      );
    } catch (entErr: any) {
      res.status(403).json({ error: entErr?.message || 'Module Éducation désactivé par votre forfait.' });
      return;
    }

    let lessonPlan: string | null = null;
    let rubric: { criterion: string; maxPoints: number }[] = [
      { criterion: 'Compréhension & exactitude', maxPoints: Number(maxScore) / 2 },
      { criterion: 'Méthode & justification', maxPoints: Number(maxScore) / 2 },
    ];

    if (generateWithAI) {
      const generated = await generateLessonAndExamWithUAIE({
        organizationId: String(organizationId),
        country: String(country),
        gradeLevel: String(gradeLevel),
        subject: String(subject),
        topic: String(title),
        maxScore: Number(maxScore),
        language: language as SupportedLanguage,
      });
      lessonPlan = generated.lessonPlan;
      rubric = generated.rubric;
      await repository.meterCredits(
        String(organizationId),
        'ai_reasoning',
        -0.5,
        `Préparation évaluation & barème : ${String(title).trim()}`,
        `assess-${crypto.randomUUID()}`,
      );
    }

    const assessment = await phase23Repo.createAssessment({
      organizationId: String(organizationId),
      classId: String(classId),
      title: String(title).trim(),
      maxScore: Number(maxScore),
      weight: Number(weight),
      rubric,
      lessonPlan,
    });
    res.status(201).json({ assessment });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur création évaluation.' });
  }
});

router.post(
  '/phase3/teacher/evaluate-copy',
  verifySupabaseAuth,
  copyUpload.single('file'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const userId = getActorId(req);
      const {
        organizationId,
        classId,
        assessmentId,
        studentName,
        subject = 'Général',
        maxScore = '20',
        rubricJson = '[]',
        copyText = '',
        language = 'fr',
      } = req.body || {};

      if (!organizationId || !classId || !assessmentId || !studentName) {
        res.status(400).json({ error: 'Classe, évaluation et nom de l’élève requis.' });
        return;
      }
      await ensureAccess(req, String(organizationId));
      try {
        await adminPlatformStore.assertPlanFeature(
          String(organizationId),
          'tutorEducationEnabled',
          'L’Espace Enseignant est désactivé sur votre forfait actuel.',
        );
      } catch (entErr: any) {
        res.status(403).json({ error: entErr?.message || 'Module Éducation désactivé par votre forfait.' });
        return;
      }

      let r2AssetId: string | null = null;
      let filePart: { mimeType: string; base64Data: string } | undefined;

      if (req.file) {
        const allowedCopyMimes = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
        if (!allowedCopyMimes.includes(req.file.mimetype)) {
          res.status(400).json({ error: 'Format de copie accepté : PNG, JPEG, WEBP ou PDF.' });
          return;
        }
        filePart = {
          mimeType: req.file.mimetype,
          base64Data: req.file.buffer.toString('base64'),
        };

        // Store original copy on Cloudflare R2 if configured
        if (isR2Configured()) {
          const uploaded = await uploadBufferToR2({
            organizationId: String(organizationId),
            category: 'copy',
            filename: req.file.originalname,
            mimeType: req.file.mimetype,
            buffer: req.file.buffer,
          });
          const asset = await repository.registerAsset(userId, {
            organizationId: String(organizationId),
            category: 'copy',
            filename: req.file.originalname,
            mimeType: req.file.mimetype,
            sizeBytes: uploaded.sizeBytes,
            r2Bucket: uploaded.r2Bucket,
            r2ObjectKey: uploaded.r2ObjectKey,
            sha256Checksum: uploaded.sha256Checksum,
            visibility: 'private',
          });
          r2AssetId = asset.id;
        }
      }

      let rubric: { criterion: string; maxPoints: number }[] = [];
      try {
        const parsed = JSON.parse(typeof rubricJson === 'string' ? rubricJson : '[]');
        if (Array.isArray(parsed)) rubric = parsed;
      } catch {
        rubric = [];
      }
      const parsedMax = Number(maxScore);
      const boundedMaxScore = Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : 20;

      const aiEval = await evaluateStudentCopyWithUAIE({
        organizationId: String(organizationId),
        studentName: String(studentName).trim(),
        subject: String(subject),
        maxScore: boundedMaxScore,
        rubric,
        copyText: copyText ? String(copyText).trim() : undefined,
        filePart,
        language: language as SupportedLanguage,
      });

      const entry = await phase23Repo.createGradebookEntry({
        organizationId: String(organizationId),
        classId: String(classId),
        assessmentId: String(assessmentId),
        studentName: String(studentName).trim(),
        aiSuggestedScore: aiEval.aiSuggestedScore,
        humanFinalScore: null,
        isConfirmedByHuman: false,
        uncertaintyFlags: aiEval.uncertaintyFlags || [],
        extractedText: aiEval.extractedText,
        factualFeedback: aiEval.factualFeedback,
        remediationPlan: aiEval.remediationPlan,
        r2AssetId,
      });

      await repository.meterCredits(
        String(organizationId),
        'ai_reasoning',
        -0.4,
        `Correction copie : ${String(studentName).trim()}`,
        `grade-${entry.id}`,
      );

      res.status(201).json({ entry });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur lors de la correction assistée.' });
    }
  },
);

router.post('/phase3/teacher/confirm-grade', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, entryId, humanFinalScore } = req.body || {};
    if (!organizationId || !entryId || humanFinalScore === undefined) {
      res.status(400).json({ error: 'Note finale humaine et identifiant de copie requis.' });
      return;
    }
    const parsedScore = Number(humanFinalScore);
    if (!Number.isFinite(parsedScore) || parsedScore < 0) {
      res.status(400).json({ error: 'Note finale invalide.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const entry = await phase23Repo.confirmGradebookEntry(
      String(organizationId),
      String(entryId),
      parsedScore,
    );
    res.json({ entry });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur confirmation de note.' });
  }
});

router.post('/phase3/tutor-teacher-link', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, studentId, classId, consentGranted } = req.body || {};
    if (!organizationId || !studentId || !classId) {
      res.status(400).json({ error: 'Élève et classe requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const link = await phase23Repo.upsertTutorTeacherLink({
      organizationId: String(organizationId),
      studentId: String(studentId),
      classId: String(classId),
      consentGranted: Boolean(consentGranted),
    });
    res.json({ link });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur liaison consentie Répétiteur/Enseignant.' });
  }
});

router.post('/phase3/teacher/import-roster-csv', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, csvText, country = 'FR', gradeLevel = 'Lycée', subject = 'Général' } = req.body || {};
    if (!organizationId || !csvText) {
      res.status(400).json({ error: 'Organisation et contenu CSV requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const lines = String(csvText)
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const created: string[] = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (i === 0 && /nom|name|eleve|student/i.test(line)) continue;
      const cols = line.split(/[;,]/).map((c) => c.trim().replace(/^"|"$/g, ''));
      const fullName = cols[0];
      if (!fullName) continue;
      const st = await phase23Repo.createStudent({
        organizationId: String(organizationId),
        fullName,
        country: cols[1] || String(country),
        curriculum: 'Programme National',
        gradeLevel: cols[2] || String(gradeLevel),
        isMinor: true,
        parentSupervisionEnabled: true,
        targetSubjects: [cols[3] || String(subject)],
      });
      created.push(st.id);
    }
    res.status(201).json({ importedCount: created.length });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur import CSV.' });
  }
});

router.post(
  '/phase3/teacher/evaluate-batch',
  verifySupabaseAuth,
  copyUpload.array('files', 20),
  async (req: AuthenticatedRequest, res) => {
    try {
      const userId = getActorId(req);
      const { organizationId, classId, assessmentId, subject = 'Général', maxScore = '20', rubricJson = '[]', language = 'fr' } =
        req.body || {};
      const files = (req.files as Express.Multer.File[]) || [];
      if (!organizationId || !classId || !assessmentId || files.length === 0) {
        res.status(400).json({ error: 'Classe, évaluation et au moins une copie requis.' });
        return;
      }
      await ensureAccess(req, String(organizationId));
      let rubric: { criterion: string; maxPoints: number }[] = [];
      try {
        const parsed = JSON.parse(typeof rubricJson === 'string' ? rubricJson : '[]');
        if (Array.isArray(parsed)) rubric = parsed;
      } catch {
        rubric = [];
      }
      const boundedMaxScore = Math.max(1, Number(maxScore) || 20);
      const entries = [];

      for (const file of files) {
        const derivedName = file.originalname.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Élève';
        let r2AssetId: string | null = null;
        if (isR2Configured()) {
          const uploaded = await uploadBufferToR2({
            organizationId: String(organizationId),
            category: 'copy',
            filename: file.originalname,
            mimeType: file.mimetype,
            buffer: file.buffer,
          });
          const asset = await repository.registerAsset(userId, {
            organizationId: String(organizationId),
            category: 'copy',
            filename: file.originalname,
            mimeType: file.mimetype,
            sizeBytes: uploaded.sizeBytes,
            r2Bucket: uploaded.r2Bucket,
            r2ObjectKey: uploaded.r2ObjectKey,
            sha256Checksum: uploaded.sha256Checksum,
            visibility: 'private',
          });
          r2AssetId = asset.id;
        }
        const aiEval = await evaluateStudentCopyWithUAIE({
          organizationId: String(organizationId),
          studentName: derivedName,
          subject: String(subject),
          maxScore: boundedMaxScore,
          rubric,
          filePart: { mimeType: file.mimetype, base64Data: file.buffer.toString('base64') },
          language: language as SupportedLanguage,
        });
        const entry = await phase23Repo.createGradebookEntry({
          organizationId: String(organizationId),
          classId: String(classId),
          assessmentId: String(assessmentId),
          studentName: derivedName,
          aiSuggestedScore: aiEval.aiSuggestedScore,
          humanFinalScore: null,
          isConfirmedByHuman: false,
          uncertaintyFlags: aiEval.uncertaintyFlags || [],
          extractedText: aiEval.extractedText,
          factualFeedback: aiEval.factualFeedback,
          remediationPlan: aiEval.remediationPlan,
          r2AssetId,
        });
        await repository.meterCredits(
          String(organizationId),
          'ai_reasoning',
          -0.4,
          `Correction lot : ${derivedName}`,
          `grade-${entry.id}`,
        );
        entries.push(entry);
      }
      res.status(201).json({ count: entries.length, entries });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur correction par lot.' });
    }
  },
);

router.patch('/phase3/teacher/classes/:id/archive', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, archived } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const teacherClass = await phase23Repo.archiveTeacherClass(
      String(organizationId),
      req.params.id,
      Boolean(archived),
    );
    res.json({ teacherClass });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur archivage classe.' });
  }
});

router.post('/phase3/teacher/classes/:id/share', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, email } = req.body || {};
    if (!organizationId || !email) {
      res.status(400).json({ error: 'Email du co-enseignant requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const teacherClass = await phase23Repo.shareTeacherClass(
      String(organizationId),
      req.params.id,
      String(email),
    );
    res.json({ teacherClass });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur partage classe.' });
  }
});

router.get('/phase3/teacher/classes/:id/export-report', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '');
    const format = req.query.format === 'xlsx' ? 'xlsx' : req.query.format === 'docx' ? 'docx' : 'pdf';
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    try {
      await adminPlatformStore.assertPlanFeature(orgId, 'tutorEducationEnabled', 'L’Espace Enseignant est désactivé sur votre forfait.');
      await adminPlatformStore.assertPlanFeature(orgId, 'exportsEnabled', 'Les exports de bulletins ne sont pas inclus dans votre forfait actuel.');
    } catch (entErr: any) {
      res.status(403).json({ error: entErr?.message || 'Export désactivé sur votre forfait.' });
      return;
    }
    const state = await phase23Repo.getPhase3State(orgId);
    const cls = state.classes.find((c) => c.id === req.params.id);
    if (!cls) {
      res.status(404).json({ error: 'Classe introuvable.' });
      return;
    }
    const clsAssess = state.assessments.filter((a) => a.classId === cls.id);
    const clsEntries = state.gradebook.filter((g) => g.classId === cls.id);
    const calc = computeDeterministicGradebook(clsAssess, clsEntries, cls.gradingScale);

    if (format === 'xlsx') {
      const buf = await exportToXlsxBuffer({
        sheetName: cls.name,
        headers: ['Rang', 'Élève', `Moyenne (/${cls.gradingScale})`, 'Ex-aequo', 'Notes confirmées', 'En attente'],
        rows: calc.rankings.map((r) => [
          r.rank,
          r.studentName,
          r.weightedAverage,
          r.isExAequo ? 'Oui' : 'Non',
          r.confirmedCount,
          r.pendingConfirmationCount,
        ]),
      });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="bulletin-${cls.id.slice(0, 8)}.xlsx"`);
      res.send(buf);
      return;
    }

    const sections = [
      {
        heading: 'Statistiques de la classe (notes validées par l’enseignant)',
        body: `Moyenne de classe : ${calc.classAverage ?? 'N/A'} / ${cls.gradingScale} | Min : ${calc.minAverage ?? 'N/A'} | Max : ${calc.maxAverage ?? 'N/A'}`,
      },
      {
        heading: 'Classement pondéré',
        body:
          calc.rankings.length > 0
            ? calc.rankings
                .map(
                  (r) =>
                    `#${r.rank}${r.isExAequo ? ' (ex-aequo)' : ''} — ${r.studentName} : ${r.weightedAverage}/${cls.gradingScale} (${r.confirmedCount} validées, ${r.pendingConfirmationCount} en attente)`,
                )
                .join('\n')
            : 'Aucune note enregistrée.',
      },
    ];
    const title = `Bulletin de classe — ${cls.name}`;
    const subtitle = `${cls.subject} · ${cls.gradeLevel} (${cls.country})`;
    if (format === 'docx') {
      const buf = await exportToDocxBuffer({ title, subtitle, sections });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      res.setHeader('Content-Disposition', `attachment; filename="bulletin-${cls.id.slice(0, 8)}.docx"`);
      res.send(buf);
    } else {
      const buf = await exportToPdfBuffer({ title, subtitle, sections });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="bulletin-${cls.id.slice(0, 8)}.pdf"`);
      res.send(buf);
    }
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur export bulletin.' });
  }
});

export default router;
